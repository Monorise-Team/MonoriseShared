import { SessionExpiredError, type AppTokens, type SignInProvider } from "./app-session.js";
import { AuthError, OAuthError } from "./errors.js";
import {
  authorizeUrl,
  base64url,
  exchangeCode,
  refreshTokens,
  revokeToken,
  type ClientOptions,
  type TokenResponse,
} from "./oauth.js";

/** To, co zależy od urządzenia: przeglądarka systemowa i kryptografia. Dla Expo daje to `@monorise-team/mobile`. */
export interface AppSignInPlatform {
  /**
   * Otwiera ekran logowania w przeglądarce systemowej (RFC 8252) i czeka na powrót do aplikacji. Zwraca pełny
   * adres powrotu albo `null`, gdy osoba zamknęła okno.
   */
  openSignIn(url: string, redirectUri: string): Promise<string | null>;
  /** Bajty z bezpiecznego generatora systemu. */
  randomBytes(size: number): Uint8Array;
  sha256(data: Uint8Array): Promise<Uint8Array>;
}

export interface AppSignInOptions {
  /** Adres logowania Core, np. `https://auth.monorise.studio`. */
  issuer: string;
  /** Klient publiczny z Core, np. `timotime-mobile`; aplikacja na urządzeniu nie ma sekretu. */
  clientId: string;
  /** Adres powrotu zarejestrowany w Core, np. `timotime://oauth/callback`. */
  redirectUri: string;
  /** API, do których aplikacja dostanie tokeny. Pierwsze to główne API produktu. */
  resources: readonly [string, ...string[]];
  platform: AppSignInPlatform;
  /** Własny fetch (testy). */
  fetch?: typeof fetch;
  now?: () => number;
}

/** Osoba zamknęła ekran logowania. To nie jest błąd, więc aplikacja nie musi pokazywać komunikatu. */
export class SignInCancelledError extends Error {
  constructor(message = "Logowanie zostało przerwane.") {
    super(message);
    this.name = "SignInCancelledError";
  }
}

/** Odmowy odświeżenia, po których sesji już nie będzie: unieważniony token, usunięte konto, odebrane zakresy. */
const SESSION_ENDED: ReadonlySet<string> = new Set(["invalid_grant", "invalid_request", "invalid_scope"]);

/** Losowe wartości i weryfikator PKCE są w ASCII, więc każdy znak to jeden bajt. */
const asciiBytes = (value: string): Uint8Array => Uint8Array.from(value, (char) => char.charCodeAt(0));

/** Kod z Core: 32 losowe bajty w base64url. */
const QR_CODE = /^[\w-]{43}$/;

/**
 * Sam kod z treści zeskanowanego QR albo `null`, gdy to nie jest kod tego Core. Core koduje adres
 * `<adres logowania>/qr#<kod>`. Porównujemy cały początek adresu, więc kod z podobnej domeny nie przejdzie.
 */
function qrSignInCode(scanned: string, issuer: string): string | null {
  const prefix = `${issuer.replace(/\/+$/, "")}/qr#`;
  if (!scanned.startsWith(prefix)) return null;
  const code = scanned.slice(prefix.length);
  return QR_CODE.test(code) ? code : null;
}

const refused = (message: string, cause?: unknown): AuthError =>
  new AuthError("UNAUTHENTICATED", message, cause === undefined ? undefined : { cause });

/** Pola tokenu ID. Podpisu nie sprawdzamy: token przyszedł wprost z Core po TLS (OIDC Core, 3.1.3.7). */
function idTokenClaims(idToken: string): { iss?: unknown; aud?: unknown; nonce?: unknown } {
  try {
    const payload = (idToken.split(".")[1] ?? "").replaceAll("-", "+").replaceAll("_", "/");
    const claims: unknown = JSON.parse(atob(payload));
    return typeof claims === "object" && claims !== null ? claims : {};
  } catch {
    return {};
  }
}

/**
 * Logowanie aplikacji na telefon i komputer kontem Monorise: ekran logowania Core w przeglądarce systemowej,
 * powrót do aplikacji i wymiana kodu na tokeny. Sprawdza `state`, `iss`, `nonce` i PKCE. Zawsze pokazuje wybór
 * konta (ADR-0116), bo przeglądarka telefonu pamięta poprzednią osobę: gdy Jan odda telefon Ewie, jej logowanie
 * nie może po cichu otworzyć konta Jana. Z kodem QR konto wskazuje komputer, więc zamiast wyboru konta jest
 * `prompt=login`, a sam kod idzie po `#`, czyli nie trafia na serwer ani do logów.
 */
export function createAppSignIn(options: AppSignInOptions): SignInProvider {
  const { issuer, clientId, redirectUri, resources, platform } = options;
  const now = options.now ?? Date.now;
  const client: ClientOptions = { issuer, clientId, ...(options.fetch ? { fetch: options.fetch } : {}) };
  const random = () => base64url(platform.randomBytes(32));

  function toTokens(response: TokenResponse, previousRefreshToken?: string): AppTokens {
    const refreshToken = response.refresh_token ?? previousRefreshToken;
    if (!refreshToken) throw refused("Core nie wydał tokenu odświeżania.");
    return { accessToken: response.access_token, refreshToken, expiresAt: now() + response.expires_in * 1000 };
  }

  return {
    async signIn({ qrCode } = {}) {
      const code = qrCode === undefined ? undefined : qrSignInCode(qrCode, issuer);
      if (code === null) {
        throw refused(
          "To nie jest kod logowania Monorise. Na komputerze otwórz swoje konto Monorise i wybierz „Zaloguj telefon”.",
        );
      }
      const verifier = random();
      const state = random();
      const nonce = random();
      const url = authorizeUrl({
        issuer,
        clientId,
        redirectUri,
        state,
        nonce,
        codeChallenge: base64url(await platform.sha256(asciiBytes(verifier))),
        resources: [...resources],
        prompt: code ? "login" : "select_account",
      });
      const address = code ? `${url.toString()}#qr=${code}` : url.toString();
      const returned = await platform.openSignIn(address, redirectUri);
      if (returned === null) throw new SignInCancelledError();
      if (returned.split(/[?#]/, 1)[0] !== redirectUri) throw refused("Logowanie wróciło pod nieznany adres.");

      const query = new URL(returned).searchParams;
      if (query.get("state") !== state) throw refused("Odpowiedź nie pasuje do tego logowania. Spróbuj ponownie.");
      // RFC 9207: odpowiedź musi pochodzić z Core.
      if (query.get("iss") !== issuer) throw refused("Odpowiedź logowania nie pochodzi z Monorise.");
      if (query.get("error") === "access_denied") throw new SignInCancelledError();
      const authorizationCode = query.get("code");
      if (!authorizationCode)
        throw refused("Nie udało się zalogować. Spróbuj ponownie.", query.get("error") ?? undefined);

      const response = await exchangeCode({
        ...client,
        code: authorizationCode,
        redirectUri,
        codeVerifier: verifier,
        resource: resources[0],
      });
      const claims = idTokenClaims(response.id_token ?? "");
      if (claims.iss !== issuer || claims.aud !== clientId || claims.nonce !== nonce) {
        if (response.refresh_token) {
          await revokeToken({ ...client, token: response.refresh_token, hint: "refresh_token" }).catch(() => undefined);
        }
        throw refused("Tokeny nie pasują do tego logowania. Spróbuj ponownie.");
      }
      return toTokens(response);
    },

    async refresh(refreshToken, resource = resources[0]) {
      try {
        return toTokens(await refreshTokens({ ...client, refreshToken, resource }), refreshToken);
      } catch (error) {
        if (error instanceof OAuthError && SESSION_ENDED.has(error.error)) throw new SessionExpiredError();
        throw error;
      }
    },

    revoke: (refreshToken) => revokeToken({ ...client, token: refreshToken, hint: "refresh_token" }),
  };
}
