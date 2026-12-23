/**
 * Powiadomienia push w aplikacji na telefon (ADR-0124). Osobna ścieżka (`@monorise-team/mobile/push`), żeby
 * aplikacja bez powiadomień nie musiała instalować `expo-notifications`. Wysyła je Core, a tu telefon tylko pyta
 * o zgodę, zapisuje się w Core i otwiera ekran z dotkniętego powiadomienia.
 */
import type { AppSession } from "@monorise-team/auth/app";
import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { isRunningInExpoGo } from "expo";
import * as Crypto from "expo-crypto";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { createSecureTokenStore } from "./token-store.js";

/**
 * Zgoda na powiadomienia w telefonie: `ask` można jeszcze zapytać, `blocked` włączy je już tylko osoba
 * w ustawieniach systemu, a `unavailable` oznacza, że ta wersja aplikacji ich nie obsługuje.
 */
export type PushState = "on" | "ask" | "blocked" | "unavailable";

export interface PushOptions {
  session: AppSession;
  /** Adres Core API, np. `https://api.monorise.studio`; ten sam, który aplikacja podaje w `resources` logowania. */
  coreApiUrl: string;
  /** Projekt aplikacji w Expo (`extra.eas.projectId` w `app.config.ts`). Bez niego powiadomień nie ma. */
  projectId: string | undefined;
  /** Nazwa kanału widoczna w ustawieniach Androida, np. „Powiadomienia”. */
  channelName: string;
  /** Wpis w systemowym sejfie, osobny dla każdej aplikacji, np. `kivotasks.push-device`. */
  storageKey: string;
  /** Błędy zapisu telefonu. Aplikacja działa dalej, a następne otwarcie spróbuje ponownie. */
  onError?: (error: unknown) => void;
}

export interface PushNotifications {
  /** Stan zgody; po powrocie z ustawień systemu sprawdź go ponownie. */
  state(): Promise<PushState>;
  /** Pyta o zgodę w oknie systemu i zapisuje telefon. Najpierw wyjaśnij, po co (Apple 4.5.4). */
  enable(): Promise<PushState>;
  /** Usuwa telefon z Core i kończy sesję. Używaj zamiast `session.signOut`. */
  signOut(): Promise<void>;
  /**
   * Ścieżka z dotkniętego powiadomienia, np. `/issues/MAG-12`, także gdy to ono uruchomiło aplikację. Zwraca
   * funkcję odpinającą.
   */
  onOpen(listener: (path: string) => void): () => void;
}

/** Kanał Androida, na który Core wysyła powiadomienia. */
export const PUSH_CHANNEL_ID = "default";

/** Przy ponownym otwarciu w ciągu godziny nie zapisujemy telefonu drugi raz. */
const REGISTER_EVERY_MS = 60 * 60 * 1000;
/** iPhone bez sieci może nigdy nie odpowiedzieć na prośbę o identyfikator. */
const STEP_TIMEOUT_MS = 30_000;
/** Tyle najwyżej czeka wylogowanie, np. przy słabym zasięgu. */
const SIGN_OUT_TIMEOUT_MS = 3_000;
/** Wpis w sejfie, zanim poznamy numer telefonu w Core. */
const REGISTERING = "registering";

const PLATFORMS: Partial<Record<string, "IOS" | "ANDROID">> = { ios: "IOS", android: "ANDROID" };

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Powiadomienia: przekroczony czas odpowiedzi.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Tylko ścieżka w aplikacji, nigdy pełny adres. */
const isAppPath = (value: unknown): value is string => typeof value === "string" && /^\/(?![/\\])/.test(value);

/**
 * Powiadomienia aplikacji. Utwórz je raz, obok sesji. Od tej chwili telefon sam zapisuje się w Core przy każdym
 * otwarciu aplikacji i po zalogowaniu (gdy jest zgoda), a po końcu sesji przestaje dostawać powiadomienia.
 */
export function createPushNotifications(options: PushOptions): PushNotifications {
  const { session, coreApiUrl, projectId, channelName, onError } = options;
  const platform = PLATFORMS[Platform.OS];
  if (!platform || !projectId || isRunningInExpoGo()) {
    return {
      state: async () => "unavailable",
      enable: async () => "unavailable",
      signOut: () => session.signOut(),
      onOpen: () => () => undefined,
    };
  }

  const core = createCoreClient({ baseUrl: coreApiUrl, getAccessToken: () => session.accessToken(coreApiUrl) });
  /** Numer telefonu w Core. Wpis jest, dopóki telefon może dostawać powiadomienia. */
  const device = createSecureTokenStore(options.storageKey);
  /** Rośnie przy zalogowaniu i wylogowaniu, żeby spóźniony zapis nie dotyczył poprzedniej osoby. */
  let generation = 0;
  let registeredAt = -Infinity;
  // Zapis i usuwanie idą po kolei, bo dotyczą tego samego telefonu.
  let queue: Promise<unknown> = Promise.resolve();

  function enqueue(task: () => Promise<void>): Promise<void> {
    const run = queue.then(task).catch((error: unknown) => onError?.(error));
    queue = run;
    return run;
  }

  async function state(): Promise<PushState> {
    // Nie `granted`: Android zostawia tam zgodę także wtedy, gdy powiadomienia wyłączono w ustawieniach.
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === "granted") return "on";
    return canAskAgain ? "ask" : "blocked";
  }

  async function prepareChannel(): Promise<void> {
    if (platform !== "ANDROID") return;
    await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
      name: channelName,
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  /** Wyrejestrowuje telefon w systemie, więc działa też bez dostępu do Core. */
  async function silence(): Promise<void> {
    registeredAt = -Infinity;
    // Powiadomienia tej osoby nie zostają na ekranie, gdy telefon weźmie ktoś inny.
    await Notifications.dismissAllNotificationsAsync();
    // Najpierw to, bo inaczej Expo przy następnym uruchomieniu samo zarejestrowałoby telefon z powrotem.
    await Notifications.setAutoServerRegistrationEnabledAsync(false);
    // Android potrzebuje do tego sieci. Po błędzie wpis zostaje i próbę powtórzy następne otwarcie aplikacji.
    await withTimeout(Notifications.unregisterForNotificationsAsync(), STEP_TIMEOUT_MS);
    await device.write(null);
  }

  async function register(): Promise<void> {
    if (Date.now() - registeredAt < REGISTER_EVERY_MS) return;
    const started = generation;
    if ((await device.read()) === null) await device.write(REGISTERING);
    await prepareChannel();
    const { data: token } = await withTimeout(
      Notifications.getExpoPushTokenAsync({ projectId: projectId! }),
      STEP_TIMEOUT_MS,
    );
    // Po wylogowaniu w trakcie telefon wyrejestruje zadanie, które czeka już w kolejce.
    if (started !== generation) return;
    const saved = await withTimeout(
      core.registerMyPushDevice({
        body: { token, platform: platform! },
        // React Native nie ma Web Crypto, z którego klient Core sam tworzy ten klucz.
        headers: { "Idempotency-Key": Crypto.randomUUID() },
      }),
      STEP_TIMEOUT_MS,
    );
    await device.write(saved.id);
    if (started === generation) registeredAt = Date.now();
  }

  /** Usuwa telefon z Core, dopóki osoba jest jeszcze zalogowana. */
  async function unregister(): Promise<void> {
    const deviceId = await device.read();
    if (deviceId === null || deviceId === REGISTERING) return;
    try {
      await withTimeout(core.removeMyPushDevice({ path: { deviceId } }), STEP_TIMEOUT_MS);
    } catch (error) {
      // Telefonu już tam nie ma, np. po 30 dniach bez otwarcia aplikacji.
      if (!(error instanceof CoreApiError && error.status === 404)) throw error;
    }
    registeredAt = -Infinity;
    await device.write(null);
  }

  const sync = (): Promise<void> =>
    enqueue(async () => {
      if (!(await session.isSignedIn())) {
        // Poprzednie wylogowanie nie zdążyło wyrejestrować telefonu, np. bez zasięgu.
        if ((await device.read()) !== null) await silence();
      } else if ((await state()) === "on") await register();
      else await unregister();
    });

  // Przy otwartej aplikacji powiadomienie pokazuje się bez dźwięku.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  session.subscribe((signedIn) => {
    generation += 1;
    registeredAt = -Infinity;
    if (signedIn) void sync();
    else void enqueue(silence);
  });
  AppState.addEventListener("change", (next) => {
    if (next === "active") void sync();
  });
  // W tle sejf może być zablokowany, więc wtedy czekamy na otwarcie aplikacji.
  if (AppState.currentState === "active") void sync();

  return {
    state,
    async enable() {
      // Android 13 i nowszy pyta o zgodę dopiero, gdy aplikacja ma kanał.
      await prepareChannel();
      await Notifications.requestPermissionsAsync();
      void sync();
      return state();
    },
    async signOut() {
      await withTimeout(enqueue(unregister), SIGN_OUT_TIMEOUT_MS).catch(() => undefined);
      await session.signOut();
    },
    onOpen(listener) {
      let last: string | undefined;
      const open = ({ actionIdentifier, notification }: Notifications.NotificationResponse) => {
        // Powiadomienie, które uruchomiło aplikację, może przyjść drugi raz do nasłuchu.
        const key = `${notification.request.identifier}:${notification.date}`;
        if (key === last) return;
        last = key;
        Notifications.clearLastNotificationResponse();
        const path = notification.request.content.data?.path;
        if (actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && isAppPath(path)) listener(path);
      };
      const subscription = Notifications.addNotificationResponseReceivedListener(open);
      const first = Notifications.getLastNotificationResponse();
      if (first) open(first);
      return () => subscription.remove();
    },
  };
}
