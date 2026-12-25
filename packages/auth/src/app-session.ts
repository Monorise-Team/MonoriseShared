/**
 * Sesja aplikacji na telefon i komputer: tokeny z MonoriseCore bez serwera aplikacji (ADR-0050, ADR-0124).
 * Token odświeżania leży w systemowym sejfie (`TokenStore`), a krótkie tokeny dostępu, osobne dla każdego API,
 * tylko w pamięci. Logowanie przez przeglądarkę systemową dostarcza `SignInProvider`. Przeglądarka tego nie
 * używa, bo tam sesję prowadzi serwer (`@monorise-team/auth/next`).
 */

/** Tokeny z jednej odpowiedzi Core. */
export interface AppTokens {
  accessToken: string;
  /** Koniec ważności tokenu dostępu (milisekundy od 1970). */
  expiresAt: number;
  refreshToken: string;
}

/** Systemowy sejf na token odświeżania: Keychain, Keystore albo Credential Manager. */
export interface TokenStore {
  read(): Promise<string | null>;
  /** `null` usuwa token z sejfu. */
  write(refreshToken: string | null): Promise<void>;
}

export interface SignInOptions {
  /**
   * Treść kodu QR zeskanowanego z ekranu komputera (ADR-0126). Bez niej osoba loguje się zwykle: hasłem albo
   * kluczem dostępu.
   */
  qrCode?: string;
}

/** Rozmowa z Core; gotowa implementacja to `createAppSignIn`. */
export interface SignInProvider {
  /** Ekran logowania Core w przeglądarce systemowej, potem wymiana kodu na tokeny głównego API. */
  signIn(options?: SignInOptions): Promise<AppTokens>;
  /** Nowe tokeny, domyślnie dla głównego API; gdy Core kończy sesję, rzuca `SessionExpiredError`. */
  refresh(refreshToken: string, resource?: string): Promise<AppTokens>;
  /** Unieważnienie tokenu odświeżania w Core. */
  revoke(refreshToken: string): Promise<void>;
}

/** Core nie przedłuża sesji (wyłączone konto, unieważnione tokeny, brak drugiego składnika): trzeba się zalogować. */
export class SessionExpiredError extends Error {
  constructor(message = "Sesja wygasła. Zaloguj się ponownie.") {
    super(message);
    this.name = "SessionExpiredError";
  }
}

export interface AppSession {
  /**
   * Ważny token dostępu albo `null`, gdy nikt nie jest zalogowany. Bez parametru to token głównego API produktu
   * (pasuje do `getToken` klienta API), a z `resource` token innego API, np. Core API.
   */
  accessToken(resource?: string): Promise<string | null>;
  signIn(options?: SignInOptions): Promise<void>;
  /** Kończy sesję w aplikacji od razu, a token odświeżania unieważnia w Core w tle. */
  signOut(): Promise<void>;
  isSignedIn(): Promise<boolean>;
  /** Zalogowanie i wylogowanie, także gdy sesję zakończy Core; zwraca funkcję odpinającą. */
  subscribe(listener: (signedIn: boolean) => void): () => void;
}

/** Token odświeżamy, gdy zostało mu mniej niż 30 sekund. */
const REFRESH_MARGIN_MS = 30_000;

/** Klucz tokenu głównego API w pamięci (żadne API nie ma pustego adresu). */
const MAIN = "";

export function createAppSession(
  provider: SignInProvider,
  store: TokenStore,
  now: () => number = Date.now,
): AppSession {
  /** `undefined`: jeszcze nic nie wiemy, `null`: ktoś się wylogował. */
  let refreshToken: string | null | undefined;
  let loading: Promise<string | null> | undefined;
  const accessTokens = new Map<string, { value: string; expiresAt: number }>();
  /** Rośnie przy zalogowaniu i wylogowaniu, żeby spóźniona odpowiedź Core nie wróciła do zakończonej sesji. */
  let generation = 0;
  // Core przy odświeżeniu wydaje nowy token odświeżania, a powrót starego unieważnia całą rodzinę tokenów.
  // Dlatego odświeżenia wszystkich API idą po kolei, a nie równocześnie.
  let refreshing: Promise<unknown> = Promise.resolve();
  // Zapisy do sejfu też po kolei, żeby wylogowanie nie przegrało z wcześniejszym zapisem.
  let writing: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(signedIn: boolean) => void>();
  const notify = (signedIn: boolean) => listeners.forEach((listener) => listener(signedIn));

  async function current(): Promise<string | null> {
    if (refreshToken !== undefined) return refreshToken;
    loading ??= store.read().finally(() => {
      loading = undefined;
    });
    const stored = await loading;
    // W trakcie odczytu ktoś mógł się zalogować albo wylogować.
    // Pustego sejfu nie zapamiętujemy: przy zablokowanym telefonie system mógł chwilowo odmówić odczytu.
    if (refreshToken === undefined && stored !== null) refreshToken = stored;
    return refreshToken ?? null;
  }

  function persist(value: string | null): Promise<void> {
    const write = writing.then(() => store.write(value));
    writing = write.catch(() => undefined);
    return write;
  }

  function begin(tokens: AppTokens | null): void {
    generation++;
    refreshToken = tokens?.refreshToken ?? null;
    accessTokens.clear();
    if (tokens) accessTokens.set(MAIN, { value: tokens.accessToken, expiresAt: tokens.expiresAt });
  }

  function fresh(key: string): string | null {
    const entry = accessTokens.get(key);
    return entry && entry.expiresAt - now() > REFRESH_MARGIN_MS ? entry.value : null;
  }

  async function refresh(resource: string | undefined): Promise<string | null> {
    const key = resource ?? MAIN;
    const token = await current();
    if (!token) return null;
    // Poprzednie odświeżenie w kolejce mogło już pobrać ten token.
    const ready = fresh(key);
    if (ready) return ready;

    const started = generation;
    let next: AppTokens;
    try {
      next = await provider.refresh(token, resource);
    } catch (error) {
      // Brak sieci albo awaria Core: sesja zostaje, a kolejne żądanie spróbuje ponownie.
      if (!(error instanceof SessionExpiredError)) throw error;
      if (started === generation) {
        begin(null);
        notify(false);
        await persist(null);
      }
      return null;
    }
    if (started !== generation) {
      // Wylogowanie w trakcie odświeżania: nowe tokeny nie należą już do żadnej sesji.
      void provider.revoke(next.refreshToken).catch(() => undefined);
      return null;
    }
    refreshToken = next.refreshToken;
    accessTokens.set(key, { value: next.accessToken, expiresAt: next.expiresAt });
    // Nieudany zapis nie przerywa pracy: sesja działa w pamięci, najwyżej po restarcie trzeba się zalogować.
    await persist(next.refreshToken).catch(() => undefined);
    return next.accessToken;
  }

  return {
    async accessToken(resource) {
      if (!(await current())) return null;
      const ready = fresh(resource ?? MAIN);
      if (ready) return ready;
      const run = refreshing.then(() => refresh(resource));
      refreshing = run.catch(() => undefined);
      return run;
    },
    async signIn(options) {
      const tokens = await provider.signIn(options);
      // Najpierw koniec trwającego odświeżenia: unieważnienie tokenu już obróconego kończy w Core wszystkie sesje osoby.
      await refreshing;
      const previous = await current();
      begin(tokens);
      if (previous) void provider.revoke(previous).catch(() => undefined);
      try {
        await persist(tokens.refreshToken);
      } catch (error) {
        // Bez zapisu w sejfie sesja zniknęłaby po restarcie bez śladu, więc od razu mówimy, że się nie udało.
        begin(null);
        void provider.revoke(tokens.refreshToken).catch(() => undefined);
        throw error;
      }
      notify(true);
    },
    async signOut() {
      const token = await current();
      begin(null);
      notify(false);
      if (token) void provider.revoke(token).catch(() => undefined);
      await persist(null);
    },
    async isSignedIn() {
      return (await current()) !== null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
