import type { JWTVerifyGetKey } from "jose";
import type { OperatorContext } from "./claims.js";
import { AuthError } from "./errors.js";
import { createOperatorVerifier } from "./verifier.js";
import { createSessions, type Session, type WithAuthOptions } from "./web-auth.js";

/**
 * Sesja operatora Monorise w MonoriseAdmin (ADR-0025, ADR-0119). Osobne wejście paczki, bo operator nie jest osobą
 * z żadnej firmy: loguje się na innym serwerze i dostaje inny token. Sesja leży w zaszyfrowanym ciasteczku, jak
 * w Portalu (ADR-0098).
 */

export { applySessionCookies, forwardSessionCookie } from "./web-auth.js";

/** Tyle żyje sesja w logowaniu operatorów; potem trzeba znowu użyć klucza dostępu. */
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

export interface OperatorAuthOptions {
  /** Adres logowania operatorów (nie logowania klientów), lokalnie `http://operators.localhost:3110`. */
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Adres MonoriseAdmin w przeglądarce, lokalnie `http://admin.localhost:3800`. */
  appUrl: string;
  /** Wejście administracyjne Core, jedyny odbiorca tokenów, np. `http://localhost:3200/core/admin/v1`. */
  audience: string;
  /** Sekret do szyfrowania ciasteczka: 32 losowe bajty; przy wymianie `[nowy, stary]`. */
  secret: string | string[];
  /** Dokąd wrócić po wylogowaniu. Domyślnie `/`. */
  afterSignOut?: string;
  /**
   * Dokąd wrócić po błędzie, z parametrem `auth_error`. Domyślnie `/`. `sign_out` oznacza, że zamknęła się tylko
   * sesja aplikacji, a logowanie operatorów nie odpowiedziało, więc jego sesja może jeszcze trwać.
   */
  errorPath?: string;
  /** Klucze do sprawdzania tokenów, własny fetch i zegar (testy). */
  keys?: JWTVerifyGetKey;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface Operator {
  /** Konto w logowaniu operatorów; nie jest kontem w żadnej firmie. */
  id: string;
  name: string;
  email: string | null;
}

export interface OperatorSession {
  readonly operator: Operator;
  readonly expiresAt: Date;
  /** Token do `createCoreAdminClient` z `@monorise-team/sdk/admin`. */
  accessToken(): Promise<string>;
  /** Nagłówki `Set-Cookie` po odświeżeniu tokenów; `withAuth` i `applySessionCookies` dołączają je do odpowiedzi. */
  readonly setCookies: readonly string[];
}

export interface OperatorAuth {
  /** `GET`: przejście do logowania operatorów; parametr `returnTo` to ścieżka w aplikacji. */
  signIn(request: Request): Promise<Response>;
  /** `GET /api/auth/callback`: powrót z logowania operatorów. */
  callback(request: Request): Promise<Response>;
  /** `POST`: kończy sesję aplikacji i sesję w logowaniu operatorów, więc następne wejście wymaga klucza. */
  signOut(request: Request): Promise<Response>;
  /** Sesja w `proxy.ts`, odświeżona z wyprzedzeniem. Nie sprawdza CSRF: do tras API służy `withAuth`. */
  getSession(request: Request): Promise<OperatorSession | null>;
  /** Sesja w Server Component, bez odświeżania (strona nie zapisze ciasteczka). */
  getSessionFromCookie(value: string | undefined): Promise<OperatorSession | null>;
  /**
   * Trasa API: sprawdza sesję i pochodzenie żądania (CSRF), uruchamia `handler` i dołącza odświeżone ciasteczko.
   * Token w nagłówku `Authorization` jest odrzucany, bo MonoriseAdmin działa tylko w przeglądarce.
   */
  withAuth(
    request: Request,
    handler: (session: OperatorSession) => Response | Promise<Response>,
    options?: WithAuthOptions,
  ): Promise<Response>;
  readonly cookieName: string;
}

function toOperatorSession(session: Session): OperatorSession {
  // `createOperatorVerifier` zawsze daje kontekst operatora, a ciasteczko szyfruje i odczytuje tylko ta biblioteka
  const { accountId, operatorName } = session.context as OperatorContext;
  return {
    operator: { id: accountId, name: operatorName, email: session.profile.email },
    expiresAt: session.expiresAt,
    accessToken: () => session.accessToken(),
    get setCookies() {
      return session.setCookies;
    },
  };
}

export function createOperatorAuth(options: OperatorAuthOptions): OperatorAuth {
  const secure = new URL(options.appUrl).protocol === "https:";
  const sessions = createSessions(
    {
      issuer: options.issuer,
      clientId: options.clientId,
      clientSecret: options.clientSecret,
      appUrl: options.appUrl,
      resources: [options.audience],
      secret: options.secret,
      session: { mode: "cookie" },
      cookieName: secure ? "__Host-monorise-operator" : "monorise-operator",
      sessionMaxAge: SESSION_MAX_AGE_SECONDS,
      ...(options.afterSignOut === undefined ? {} : { afterSignOut: options.afterSignOut }),
      ...(options.errorPath === undefined ? {} : { errorPath: options.errorPath }),
      ...(options.keys === undefined ? {} : { keys: options.keys }),
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      ...(options.now === undefined ? {} : { now: options.now }),
    },
    {
      sessionVerifier: (audience, keys) =>
        createOperatorVerifier({ issuer: options.issuer, audience, keys }, options.clientId),
      bearerVerifier: () => () =>
        Promise.reject(new AuthError("UNAUTHENTICATED", "MonoriseAdmin przyjmuje tylko sesję z przeglądarki")),
      endLoginSession: true,
    },
  );
  const wrap = (session: Session | null) => (session ? toOperatorSession(session) : null);

  return {
    signIn: sessions.signIn,
    callback: sessions.callback,
    signOut: sessions.signOut,
    getSession: async (request) => wrap(await sessions.getSession(request)),
    getSessionFromCookie: async (value) => wrap(await sessions.getSessionFromCookie(value)),
    withAuth: (request, handler, withAuthOptions) =>
      sessions.withAuth(
        request,
        (authenticated) => {
          if (authenticated.via !== "session") throw new AuthError("UNAUTHENTICATED", "Brak sesji operatora");
          return handler(toOperatorSession(authenticated.session));
        },
        withAuthOptions,
      ),
    cookieName: sessions.cookieName,
  };
}
