/**
 * Logowanie aplikacji na telefon i komputer (ADR-0050, ADR-0124). Osobna ścieżka, żeby aplikacja nie pakowała
 * bibliotek serwera: tu wystarcza `fetch`.
 */
export {
  createAppSession,
  SessionExpiredError,
  type AppSession,
  type AppTokens,
  type SignInOptions,
  type SignInProvider,
  type TokenStore,
} from "./app-session.js";
export { createAppSignIn, SignInCancelledError, type AppSignInOptions, type AppSignInPlatform } from "./app-sign-in.js";
export { AuthError, OAuthError } from "./errors.js";
