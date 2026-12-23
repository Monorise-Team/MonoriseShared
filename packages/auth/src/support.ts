import type { AuthContext } from "./claims.js";
import { AuthUnavailableError, SupportModeError } from "./errors.js";

/**
 * Tryb wsparcia (ADR-0119): operator Monorise ogląda dane firmy za zgodą Ownera. Produkt oddaje wtedy dane
 * tylko do odczytu, a każdy widok trafia do dziennika firmy, zanim operator zobaczy dane.
 */

/** Trasa API produktu z jego katalogu tras (tego, z którego powstaje OpenAPI). */
export interface SupportRoute {
  readonly method: string;
  /** Ścieżka z parametrami w klamrach, np. `/api/v1/team/{employeeId}/entries`. */
  readonly path: string;
  /** Polska nazwa widoku; tak Owner zobaczy go w dzienniku. */
  readonly summary: string;
}

/** Gotowy wpis do `POST /core/v1/organizations/{organizationId}/audit-log`. */
export interface SupportViewEntry {
  readonly organizationId: string;
  /** `<produkt>.support.viewed`. */
  readonly action: string;
  readonly resourceType: "support_view";
  /** Trasa bez wartości parametrów, np. `/api/v1/team/{employeeId}/entries`. */
  readonly resourceId: string;
  /** Identyfikator wejścia operatora; Core zamienia go na operatora i numer zgody. */
  readonly actorAccountId: string;
  /** Nazwa widoku (`view`) oraz identyfikatory i daty z adresu; bez wpisanego tekstu. */
  readonly metadata: Readonly<Record<string, string>>;
}

export interface SupportModeOptions {
  /** Klucz produktu w Core, np. `timotime`. */
  product: string;
  /** Katalog tras API produktu. Trasa spoza katalogu jest w trybie wsparcia niedostępna. */
  routes: readonly SupportRoute[];
  /** Ścieżki z katalogu, które nie pokazują danych firmy (np. `/api/v1/me`), więc nie trafiają do dziennika. */
  skip?: readonly string[];
  /** Zapisuje widok w dzienniku firmy w Core. Gdy rzuci błąd, produkt nie oddaje danych (503). */
  record: (entry: SupportViewEntry) => Promise<void>;
  /** Ten sam widok trafia do dziennika najwyżej raz na tyle sekund (domyślnie 900). */
  repeatAfterSeconds?: number;
}

export interface SupportGuard {
  /** Przepuszcza tylko odczyt trasy z katalogu i przed oddaniem danych zapisuje go w dzienniku. */
  check(request: Request, context: AuthContext): Promise<void>;
}

const DEFAULT_REPEAT_AFTER_SECONDS = 15 * 60;
const MAX_REMEMBERED_VIEWS = 5_000;
const PRODUCT_KEY = /^[a-z][a-z0-9]*$/;
/** Wartości z zapytania, które wolno zapisać: identyfikator, dzień, miesiąc, tydzień, rok albo znacznik czasu. */
const RECORDABLE_QUERY =
  /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}(?:-(?:W\d{2}|\d{2}(?:-\d{2}(?:T[\d:.]{5,12}Z)?)?))?)$/i;
const RECORDABLE_NAME = /^(?!cursor$)[a-z]{1,40}$/i;
const RECORDABLE_PATH = /^[\w.-]{1,64}$/;

interface CompiledRoute {
  readonly path: string;
  readonly summary: string;
  readonly segments: readonly string[];
  readonly parameters: number;
  readonly skipped: boolean;
}

const segmentsOf = (path: string) => path.split("/").filter(Boolean);
const parameterOf = (segment: string) => /^\{(.+)\}$/.exec(segment)?.[1] ?? null;

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function matches(route: CompiledRoute, segments: readonly string[]): boolean {
  return (
    route.segments.length === segments.length &&
    route.segments.every((segment, index) => parameterOf(segment) !== null || segment === segments[index])
  );
}

function recordedValues(route: CompiledRoute, segments: readonly string[], query: URLSearchParams) {
  const values: Record<string, string> = {};
  for (const [name, value] of query) {
    if (RECORDABLE_NAME.test(name) && RECORDABLE_QUERY.test(value)) values[name] = value;
  }
  route.segments.forEach((segment, index) => {
    const name = parameterOf(segment);
    const value = name === null ? null : decode(segments[index] ?? "");
    if (name !== null && value !== null && RECORDABLE_PATH.test(value)) values[name] = value;
  });
  return values;
}

export function createSupportGuard(options: SupportModeOptions, now: () => number): SupportGuard {
  if (!PRODUCT_KEY.test(options.product)) {
    throw new Error("Tryb wsparcia wymaga klucza produktu z Core w `support.product`, np. `timotime`");
  }
  const repeatAfterMs = (options.repeatAfterSeconds ?? DEFAULT_REPEAT_AFTER_SECONDS) * 1000;
  if (!Number.isFinite(repeatAfterMs) || repeatAfterMs < 0) {
    throw new Error("Parametr `support.repeatAfterSeconds` musi być nieujemną liczbą");
  }

  const skip = new Set(options.skip);
  // Mniej parametrów wygrywa: `/issues/archived` przed `/issues/{issueId}`.
  const routes = options.routes
    .filter((route) => route.method.toUpperCase() === "GET")
    .map((route): CompiledRoute => {
      const segments = segmentsOf(route.path);
      return {
        path: route.path,
        summary: route.summary,
        segments,
        parameters: segments.filter((segment) => parameterOf(segment) !== null).length,
        skipped: skip.has(route.path),
      };
    })
    .sort((a, b) => a.parameters - b.parameters);
  for (const path of skip) {
    if (!routes.some((route) => route.path === path)) {
      throw new Error(`Ścieżki ${path} z \`support.skip\` nie ma wśród tras GET w \`support.routes\``);
    }
  }

  /** Kiedy ostatnio zapisano dany widok; w trakcie zapisu inne żądania czekają na jego wynik. */
  const views = new Map<string, { at: number; saved: Promise<void> }>();

  function remember(key: string, saved: Promise<void>): void {
    const at = now();
    for (const [other, view] of views) {
      if (at - view.at < repeatAfterMs && views.size < MAX_REMEMBERED_VIEWS) break;
      views.delete(other);
    }
    views.delete(key);
    views.set(key, { at, saved });
  }

  return {
    async check(request, context) {
      if (!context.support) return;
      const method = request.method.toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        throw new SupportModeError("Tryb wsparcia pozwala tylko oglądać dane");
      }
      const url = new URL(request.url);
      const segments = segmentsOf(url.pathname);
      const route = routes.find((candidate) => matches(candidate, segments));
      if (!route) throw new SupportModeError("Ten widok nie jest dostępny w trybie wsparcia");
      if (route.skipped) return;

      const values = recordedValues(route, segments, url.searchParams);
      const key = JSON.stringify([context.accountId, route.path, Object.entries(values).sort()]);
      const known = views.get(key);
      if (!known || now() - known.at >= repeatAfterMs) {
        const entry: SupportViewEntry = {
          organizationId: context.organizationId,
          action: `${options.product}.support.viewed`,
          resourceType: "support_view",
          resourceId: route.path,
          actorAccountId: context.accountId,
          metadata: { ...values, view: route.summary },
        };
        // `async`, żeby także błąd rzucony od razu przez `record` był odrzuconą obietnicą.
        remember(key, (async () => options.record(entry))());
      }
      const view = views.get(key);
      try {
        await view?.saved;
      } catch (error) {
        if (views.get(key) === view) views.delete(key);
        throw new AuthUnavailableError("Nie udało się zapisać widoku w dzienniku firmy", { cause: error });
      }
    },
  };
}
