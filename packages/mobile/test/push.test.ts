import { randomUUID } from "node:crypto";
import type { AppTokens } from "@monorise-team/auth/app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CORE = "https://api.example.test";
const HOUR = 60 * 60 * 1000;

/** Telefon: system, sejf, stan aplikacji i sieć. */
const phone = vi.hoisted(() => ({
  os: "ios",
  expoGo: false,
  permission: { status: "undetermined", granted: false, canAskAgain: true },
  answer: "granted",
  expoToken: async (): Promise<string> => "ExponentPushToken[telefon]",
  unregisterFails: false,
  vault: new Map<string, string>(),
  calls: [] as string[],
  lastResponse: null as unknown,
  onResponse: undefined as ((response: unknown) => void) | undefined,
  onAppState: [] as ((state: string) => void)[],
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
  AppState: {
    currentState: "active",
    addEventListener: (_event: string, listener: (state: string) => void) => {
      phone.onAppState.push(listener);
      return { remove: () => undefined };
    },
  },
}));
vi.mock("expo", () => ({ isRunningInExpoGo: () => phone.expoGo }));
vi.mock("expo-crypto", () => ({ randomUUID }));
vi.mock("expo-linking", () => ({}));
vi.mock("expo-web-browser", () => ({}));
vi.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "tylko-ten-telefon",
  getItemAsync: async (key: string) => phone.vault.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void phone.vault.set(key, value),
  deleteItemAsync: async (key: string) => void phone.vault.delete(key),
}));
vi.mock("expo-notifications", () => ({
  DEFAULT_ACTION_IDENTIFIER: "dotknięcie",
  AndroidImportance: { HIGH: 6 },
  setNotificationHandler: () => undefined,
  getPermissionsAsync: async () => phone.permission,
  requestPermissionsAsync: async () => {
    phone.calls.push("pytanie o zgodę");
    if (phone.permission.canAskAgain) {
      const granted = phone.answer === "granted";
      phone.permission = { status: phone.answer, granted, canAskAgain: granted };
    }
    return phone.permission;
  },
  setNotificationChannelAsync: async (id: string, { name }: { name: string }) =>
    void phone.calls.push(`kanał ${id}: ${name}`),
  getExpoPushTokenAsync: async () => ({ type: "expo", data: await phone.expoToken() }),
  dismissAllNotificationsAsync: async () => void phone.calls.push("czysty ekran"),
  setAutoServerRegistrationEnabledAsync: async (enabled: boolean) => void phone.calls.push(`automat ${enabled}`),
  unregisterForNotificationsAsync: async () => {
    phone.calls.push("wyrejestrowanie");
    if (phone.unregisterFails) throw new Error("Brak sieci");
  },
  addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => {
    phone.onResponse = listener;
    return { remove: () => (phone.onResponse = undefined) };
  },
  getLastNotificationResponse: () => phone.lastResponse,
  clearLastNotificationResponse: () => (phone.lastResponse = null),
}));

const { createAppSession, createSecureTokenStore } = await import("../src/index.js");
const { createPushNotifications } = await import("../src/push.js");

interface CoreRequest {
  method: string;
  path: string;
  authorization: string | null;
  idempotencyKey: string | null;
  body: unknown;
}

let requests: CoreRequest[] = [];
let online = true;
let errors: unknown[] = [];

const reply = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function core(address: string, init: RequestInit = {}): Promise<Response> {
  if (!online) throw new TypeError("Brak sieci");
  const headers = new Headers(init.headers);
  requests.push({
    method: init.method!,
    path: new URL(address).pathname,
    authorization: headers.get("authorization"),
    idempotencyKey: headers.get("idempotency-key"),
    body: init.body ? JSON.parse(String(init.body)) : undefined,
  });
  phone.calls.push(`Core ${init.method}`);
  if (init.method === "DELETE") return reply(204, null);
  const now = "2026-12-23T10:00:00.000Z";
  const data = { id: "telefon-1", platform: "IOS", createdAt: now, lastSeenAt: now };
  return reply(200, { data, meta: { requestId: "r" }, error: null });
}

/** Aplikacja uruchomiona od nowa na tym samym telefonie. */
function openApp(person = "Jan") {
  phone.onAppState = [];
  const who = { person };
  const tokens = (): AppTokens => ({
    accessToken: `token ${who.person}`,
    refreshToken: `odświeżanie ${who.person}`,
    expiresAt: Date.now() + 5 * 60_000,
  });
  const session = createAppSession(
    {
      signIn: async () => tokens(),
      refresh: async () => {
        if (!online) throw new TypeError("Brak sieci");
        return tokens();
      },
      revoke: async () => void phone.calls.push("koniec sesji w Core"),
    },
    createSecureTokenStore("kivotasks.refresh-token"),
  );
  const push = createPushNotifications({
    session,
    coreApiUrl: CORE,
    projectId: "projekt",
    channelName: "Powiadomienia",
    storageKey: "kivotasks.push-device",
    onError: (error) => errors.push(error),
  });
  return { who, session, push };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const returnToApp = async () => {
  phone.onAppState.forEach((listener) => listener("active"));
  await settle();
};
const allow = () => (phone.permission = { status: "granted", granted: true, canAskAgain: true });
const savedPhone = () => phone.vault.get("kivotasks.push-device") ?? null;
const methods = () => requests.map(({ method }) => method);

beforeEach(() => {
  Object.assign(phone, {
    os: "ios",
    expoGo: false,
    permission: { status: "undetermined", granted: false, canAskAgain: true },
    answer: "granted",
    expoToken: async () => "ExponentPushToken[telefon]",
    unregisterFails: false,
    lastResponse: null,
  });
  phone.vault.clear();
  phone.calls = [];
  requests = [];
  errors = [];
  online = true;
  vi.stubGlobal("fetch", core);
  // React Native nie ma Web Crypto
  vi.stubGlobal("crypto", undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("zgoda i zapis telefonu", () => {
  it("nie zapisuje telefonu bez zgody, a po niej zapisuje go tokenem osoby", async () => {
    const { session, push } = openApp();
    await session.signIn();
    await settle();
    expect(await push.state()).toBe("ask");
    expect(requests).toEqual([]);

    expect(await push.enable()).toBe("on");
    await settle();
    expect(requests).toEqual([
      {
        method: "POST",
        path: "/core/v1/me/push-devices",
        authorization: "Bearer token Jan",
        idempotencyKey: expect.stringMatching(/^[\da-f-]{36}$/),
        body: { token: "ExponentPushToken[telefon]", platform: "IOS" },
      },
    ]);
    expect(savedPhone()).toBe("telefon-1");
    expect(errors).toEqual([]);
  });

  it("po odmowie odsyła do ustawień systemu", async () => {
    phone.answer = "denied";
    const { session, push } = openApp();
    await session.signIn();
    expect(await push.enable()).toBe("blocked");
    await settle();
    expect(requests).toEqual([]);
  });

  it("na Androidzie tworzy kanał, zanim zapyta o zgodę", async () => {
    phone.os = "android";
    const { session, push } = openApp();
    await session.signIn();
    await push.enable();
    await settle();
    expect(phone.calls.slice(0, 2)).toEqual(["kanał default: Powiadomienia", "pytanie o zgodę"]);
    expect(requests[0]!.body).toMatchObject({ platform: "ANDROID" });
  });

  it("odświeża zapis przy otwarciu aplikacji, ale najwyżej raz na godzinę", async () => {
    allow();
    const { session } = openApp();
    await session.signIn();
    await settle();
    await returnToApp();
    expect(methods()).toEqual(["POST"]);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + HOUR);
    await returnToApp();
    expect(methods()).toEqual(["POST", "POST"]);
  });

  it("usuwa telefon z Core, gdy powiadomienia wyłączono w ustawieniach systemu, i zapisuje go po włączeniu", async () => {
    allow();
    const { session, push } = openApp();
    await session.signIn();
    await settle();
    // Tak odpowiada Android: zgoda jest, ale powiadomienia są wyłączone
    phone.permission = { status: "denied", granted: true, canAskAgain: false };
    await returnToApp();
    expect(await push.state()).toBe("blocked");
    expect(requests.at(-1)).toMatchObject({ method: "DELETE", path: "/core/v1/me/push-devices/telefon-1" });
    expect(savedPhone()).toBeNull();
    allow();
    await returnToApp();
    expect(methods()).toEqual(["POST", "DELETE", "POST"]);
  });

  it("po błędzie próbuje ponownie przy następnym otwarciu", async () => {
    allow();
    const { session } = openApp();
    await session.signIn();
    online = false;
    await settle();
    await returnToApp();
    expect(errors.length).toBeGreaterThan(0);
    online = true;
    await returnToApp();
    expect(savedPhone()).toBe("telefon-1");
  });

  it("bez projektu Expo i w Expo Go nie ma powiadomień, a wylogowanie działa", async () => {
    allow();
    phone.expoGo = true;
    const { session, push } = openApp();
    await session.signIn();
    await settle();
    expect(await push.enable()).toBe("unavailable");
    await push.signOut();
    expect(await session.isSignedIn()).toBe(false);
    expect(requests).toEqual([]);
  });
});

describe("koniec sesji", () => {
  it("usuwa telefon z Core przed końcem sesji i wyrejestrowuje go w systemie", async () => {
    allow();
    const { session, push } = openApp();
    await session.signIn();
    await settle();
    phone.calls = [];
    await push.signOut();
    await settle();
    expect(phone.calls).toEqual([
      "Core DELETE",
      "koniec sesji w Core",
      "czysty ekran",
      // Bez tego Expo zarejestrowałoby telefon przy następnym uruchomieniu
      "automat false",
      "wyrejestrowanie",
    ]);
    expect(requests.at(-1)!.authorization).toBe("Bearer token Jan");
    expect(savedPhone()).toBeNull();
  });

  it("po wylogowaniu bez sieci wyrejestrowuje telefon przy następnym otwarciu", async () => {
    allow();
    const { session, push } = openApp();
    await session.signIn();
    await settle();
    online = false;
    phone.unregisterFails = true;
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + HOUR);
    await push.signOut();
    await settle();
    expect(await session.isSignedIn()).toBe(false);
    expect(savedPhone()).toBe("telefon-1");

    online = true;
    phone.unregisterFails = false;
    phone.calls = [];
    openApp();
    await settle();
    expect(phone.calls).toContain("wyrejestrowanie");
    expect(savedPhone()).toBeNull();
    phone.calls = [];
    openApp();
    await settle();
    expect(phone.calls).toEqual([]);
  });

  it("wyrejestrowuje telefon także wtedy, gdy sesję zakończy Core", async () => {
    allow();
    const { session } = openApp();
    await session.signIn();
    await settle();
    await session.signOut();
    await settle();
    expect(phone.calls).toContain("wyrejestrowanie");
  });

  it("nie czeka z wylogowaniem na iPhone'a bez odpowiedzi", async () => {
    allow();
    phone.expoToken = () => new Promise(() => undefined);
    vi.useFakeTimers();
    const { session, push } = openApp();
    await session.signIn();
    let done = false;
    void push.signOut().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(2_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(true);
    expect(await session.isSignedIn()).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(phone.calls).toContain("wyrejestrowanie");
    expect(savedPhone()).toBeNull();
  });
});

describe("zmiana osoby na telefonie", () => {
  it("zapisuje telefon na osobę, która się zalogowała", async () => {
    allow();
    const { who, session, push } = openApp();
    await session.signIn();
    await settle();
    await push.signOut();
    who.person = "Ewa";
    await session.signIn();
    await settle();
    expect(requests.map(({ method, authorization }) => `${method} ${authorization}`)).toEqual([
      "POST Bearer token Jan",
      "DELETE Bearer token Jan",
      "POST Bearer token Ewa",
    ]);
  });

  it("nie zapisuje telefonu, gdy wylogowanie wyprzedzi odpowiedź systemu", async () => {
    allow();
    let answer: (token: string) => void = () => undefined;
    phone.expoToken = () => new Promise((resolve) => (answer = resolve));
    const { session } = openApp();
    await session.signIn();
    await settle();
    await session.signOut();
    answer("ExponentPushToken[telefon]");
    await settle();
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
    expect(savedPhone()).toBeNull();
  });
});

describe("dotknięte powiadomienie", () => {
  const response = (path: unknown, identifier = "p1", actionIdentifier = "dotknięcie") => ({
    actionIdentifier,
    notification: { date: 1, request: { identifier, content: { data: { path } } } },
  });

  it("otwiera ścieżkę raz, także gdy powiadomienie uruchomiło aplikację", () => {
    phone.lastResponse = response("/issues/MAG-12");
    const { push } = openApp();
    const opened: string[] = [];
    const stop = push.onOpen((path) => opened.push(path));
    phone.onResponse!(response("/issues/MAG-12"));
    expect(opened).toEqual(["/issues/MAG-12"]);
    expect(phone.lastResponse).toBeNull();
    phone.onResponse!(response("/issues/MAG-13", "p2"));
    expect(opened).toEqual(["/issues/MAG-12", "/issues/MAG-13"]);
    stop();
    expect(phone.onResponse).toBeUndefined();
  });

  it("pomija wszystko, co nie jest ścieżką w aplikacji", () => {
    const { push } = openApp();
    const listener = vi.fn();
    push.onOpen(listener);
    ["https://zly.example", "//zly.example", "/\\zly.example", "", undefined, 5].forEach((path, index) =>
      phone.onResponse!(response(path, `zla-${index}`)),
    );
    phone.onResponse!(response("/issues/MAG-12", "odrzucone", "inna akcja"));
    expect(listener).not.toHaveBeenCalled();
  });
});
