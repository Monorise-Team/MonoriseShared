/**
 * Adresy aplikacji internetowych Monorise: lokalnie, na serwerach testowych i na produkcji (ADR-0118, ADR-0125).
 *
 * @typedef {"portal" | "avenmail" | "fynrafinance" | "hirahr" | "kivotasks" | "timotime"} MonoriseAppKey
 * @typedef {"local" | "staging" | "production"} MonoriseAppEnvironment
 * @typedef {Readonly<Record<MonoriseAppKey, string>>} MonoriseAppUrlMap
 * @typedef {{
 *   environment?: MonoriseAppEnvironment;
 *   overrides?: Partial<Record<MonoriseAppKey, string>>;
 * }} MonoriseAppUrlOptions
 * @typedef {MonoriseAppUrlOptions & {
 *   loginHint?: string | null;
 *   returnTo?: string;
 * }} MonoriseAppSwitchUrlOptions
 */

/** Domyślne adresy bazowe (origin) aplikacji internetowych Monorise. */
export const MONORISE_APP_URLS = Object.freeze({
  local: Object.freeze({
    portal: "http://portal.localhost:3400",
    avenmail: "http://aven-mail.localhost:3000",
    fynrafinance: "http://fynrafinance.localhost:3700",
    hirahr: "http://hirahr.localhost:3600",
    kivotasks: "http://kivotasks.localhost:3500",
    timotime: "http://timo-time.localhost:3300",
  }),
  staging: Object.freeze({
    portal: "https://portal.staging.monorise.studio",
    avenmail: "https://aven-mail.staging.monorise.studio",
    fynrafinance: "https://fynrafinance.staging.monorise.studio",
    hirahr: "https://hirahr.staging.monorise.studio",
    kivotasks: "https://kivotasks.staging.monorise.studio",
    timotime: "https://timo-time.staging.monorise.studio",
  }),
  production: Object.freeze({
    portal: "https://portal.monorise.studio",
    avenmail: "https://aven-mail.monorise.studio",
    fynrafinance: "https://fynrafinance.monorise.studio",
    hirahr: "https://hirahr.monorise.studio",
    kivotasks: "https://kivotasks.monorise.studio",
    timotime: "https://timo-time.monorise.studio",
  }),
});

const APP_KEYS = new Set(Object.keys(MONORISE_APP_URLS.production));

/** Dokładne adresy aplikacji i logowania na serwerach; przedrostek ani końcówka nazwy nie wystarczą. */
const SERVER_ENVIRONMENTS = new Map([
  ...Object.values(MONORISE_APP_URLS.staging).map((origin) => [origin, "staging"]),
  ["https://auth.staging.monorise.studio", "staging"],
  ...Object.values(MONORISE_APP_URLS.production).map((origin) => [origin, "production"]),
  ["https://auth.monorise.studio", "production"],
]);

/**
 * Rozpoznaje środowisko po adresie otwartej aplikacji albo logowania Monorise. Nieznany adres (np. podgląd)
 * i tekst, który nie jest adresem, dają `null`: aplikacja nie pokazuje wtedy linków do pozostałych.
 *
 * @param {string | URL} url Adres strony, `window.location.origin` albo adres aplikacji z ustawień serwera.
 * @returns {MonoriseAppEnvironment | null}
 */
export function monoriseAppEnvironment(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const { hostname, origin } = parsed;
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1") return "local";
  return SERVER_ENVIRONMENTS.get(origin) ?? null;
}

/**
 * Sprawdza i normalizuje opcjonalne nadpisanie adresu aplikacji.
 * Akceptuje wyłącznie bezwzględne adresy `http:` lub `https:` bez danych logowania, parametrów zapytania
 * i fragmentu oraz usuwa końcowy ukośnik.
 *
 * @param {unknown} value
 * @returns {string | undefined}
 */
function normalizeOverrideUrl(value) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return undefined;
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return undefined;
  }
}

/**
 * Zwraca adres bazowy aplikacji Monorise dla wskazanego środowiska lub nadpisania.
 * Nieprawidłowe nadpisania są ignorowane, a nieznane klucze aplikacji zwracają `undefined`.
 *
 * @param {string} app Klucz aplikacji (np. `"kivotasks"` albo `"portal"`).
 * @param {MonoriseAppUrlOptions} [options] Środowisko (domyślnie `"production"`) i opcjonalne nadpisania.
 * @returns {string | undefined}
 */
export function monoriseAppUrl(app, options = {}) {
  if (typeof app !== "string" || !APP_KEYS.has(app)) return undefined;
  const { environment = "production", overrides } = options ?? {};
  if (overrides && Object.hasOwn(overrides, app)) {
    const overridden = normalizeOverrideUrl(overrides[app]);
    if (overridden) return overridden;
  }
  if (typeof environment !== "string" || !Object.hasOwn(MONORISE_APP_URLS, environment)) return undefined;
  return MONORISE_APP_URLS[environment][app];
}

/**
 * Buduje adres przejścia do innej aplikacji Monorise przez jej trasę logowania `/api/auth/sign-in`
 * z parametrem `returnTo` (domyślnie `"/"`) i opcjonalnym `login_hint`.
 *
 * @param {string} app Klucz docelowej aplikacji (np. `"kivotasks"` albo `"portal"`).
 * @param {MonoriseAppSwitchUrlOptions} [options] Środowisko, nadpisania, `loginHint` i `returnTo`.
 * @returns {string | undefined}
 */
export function monoriseAppSwitchUrl(app, options = {}) {
  const origin = monoriseAppUrl(app, options);
  if (!origin) return undefined;
  const url = new URL(`${origin}/api/auth/sign-in`);
  const target = typeof options?.returnTo === "string" && options.returnTo.length > 0 ? options.returnTo : "/";
  url.searchParams.set("returnTo", target);
  const hint = typeof options?.loginHint === "string" ? options.loginHint.trim() : "";
  if (hint.length > 0) url.searchParams.set("login_hint", hint);
  return url.toString();
}
