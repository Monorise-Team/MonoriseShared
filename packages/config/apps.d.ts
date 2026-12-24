export type MonoriseAppKey = "portal" | "avenmail" | "fynrafinance" | "hirahr" | "kivotasks" | "timotime";

export type MonoriseAppEnvironment = "local" | "staging" | "production";

export type MonoriseAppUrlMap = Readonly<Record<MonoriseAppKey, string>>;

export interface MonoriseAppUrlOptions {
  /** Środowisko adresów domyślnych (domyślnie `"production"`). */
  environment?: MonoriseAppEnvironment;
  /** Opcjonalne nadpisania adresów aplikacji (np. dla środowisk podglądu). */
  overrides?: Partial<Record<MonoriseAppKey, string>>;
}

export interface MonoriseAppSwitchUrlOptions extends MonoriseAppUrlOptions {
  /** Adres e-mail aktywnego konta przekazywany jako `login_hint`. */
  loginHint?: string | null;
  /** Ścieżka powrotu w docelowej aplikacji (domyślnie `"/"`). */
  returnTo?: string;
}

/** Domyślne adresy bazowe (origin) aplikacji internetowych Monorise. */
export declare const MONORISE_APP_URLS: Readonly<Record<MonoriseAppEnvironment, MonoriseAppUrlMap>>;

/**
 * Rozpoznaje środowisko po adresie otwartej aplikacji albo logowania Monorise. Nieznany adres (np. podgląd)
 * i tekst, który nie jest adresem, dają `null`.
 */
export declare function monoriseAppEnvironment(url: string | URL): MonoriseAppEnvironment | null;

/**
 * Zwraca adres bazowy aplikacji Monorise dla wskazanego środowiska lub nadpisania.
 * Nieprawidłowe nadpisania są ignorowane, a nieznane klucze aplikacji zwracają `undefined`.
 */
export declare function monoriseAppUrl(app: string, options?: MonoriseAppUrlOptions): string | undefined;

/**
 * Buduje adres przejścia do innej aplikacji Monorise przez jej trasę logowania `/api/auth/sign-in`
 * z parametrem `returnTo` (domyślnie `"/"`) i opcjonalnym `login_hint`.
 */
export declare function monoriseAppSwitchUrl(app: string, options?: MonoriseAppSwitchUrlOptions): string | undefined;
