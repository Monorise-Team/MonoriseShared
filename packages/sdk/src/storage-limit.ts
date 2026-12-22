import type { CoreClient } from "./client.js";
import { CoreApiError } from "./errors.js";

const STORAGE_LIMIT_KEY = "storage.bytes";
const DEFAULT_REFRESH_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 3_000;
const MAX_RETRY_MS = 60 * 60_000;

/** Ile miejsca firmy może zająć ten produkt (ADR-0121). */
export interface StorageAllowance {
  /** Łączny rozmiar plików firmy, jaki może mieć ten produkt: limit firmy minus pliki w innych produktach. */
  readonly quotaBytes: number;
  /** Limit całej firmy, wspólny dla wszystkich produktów. */
  readonly limitBytes: number;
  /** Pliki firmy w innych produktach. */
  readonly otherProductsBytes: number;
}

export interface StorageLimitOptions {
  /** Klient Core z tokenem maszynowym produktu (zakres `core:usage.report`). */
  readonly core: Pick<CoreClient, "reportProductUsage">;
  /** Klucz produktu, np. `"kivotasks"`. */
  readonly productKey: string;
  /** Suma rozmiarów plików firmy w tym produkcie, policzona z bazy produktu. */
  readonly measure: (organizationId: string) => Promise<number>;
  /** Wywoływane po nieudanym raporcie, np. żeby zapisać ostrzeżenie w logu. */
  readonly onError?: (error: unknown, organizationId: string) => void;
  /** Jak długo pamiętamy stan firmy i co ile najczęściej wysyłamy raport. Domyślnie `60_000` (1 minuta). */
  readonly refreshMs?: number;
  /** Najdłuższe oczekiwanie na odpowiedź Core. Domyślnie `3_000`. */
  readonly timeoutMs?: number;
  /** Zegar w milisekundach (np. do testów). Domyślnie `Date.now`. */
  readonly now?: () => number;
}

export interface StorageLimit {
  /**
   * Przydział produktu sprawdzany przed przyjęciem pliku. `null` oznacza, że Core nie odpowiada: produkt przyjmuje
   * wtedy plik, bo ważniejsze jest, żeby praca nie stanęła.
   */
  allowance(organizationId: string): Promise<StorageAllowance | null>;
  /** Zgłasza Core nową sumę po dodaniu albo usunięciu pliku. Nie czeka na wynik i nie rzuca błędów. */
  changed(organizationId: string): void;
  /** Przelicza i zgłasza po kolei wskazane firmy (raz na dobę w procesie w tle produktu). */
  reportAll(organizationIds: Iterable<string> | AsyncIterable<string>): Promise<void>;
}

interface CompanyState {
  allowance: StorageAllowance | null;
  refreshedAt: number;
  /** Nieudane raporty z rzędu: każdy wydłuża przerwę przed następną próbą. */
  failures: number;
  /** Jest zmiana, której Core jeszcze nie zna. */
  pending: boolean;
  flight: Promise<StorageAllowance | null> | null;
  timer: ReturnType<typeof setTimeout> | null;
}

/** Odmowa Core (np. brak zakresu) nie minie sama, więc nie ponawiamy jej do następnej zmiany plików. */
function isRefusal(error: unknown): boolean {
  return error instanceof CoreApiError && error.status < 500 && error.status !== 429;
}

/**
 * Wspólny limit miejsca na pliki firmy po stronie produktu (ADR-0121).
 *
 * Produkt zgłasza Core sumę swoich plików i w odpowiedzi dostaje stan całej firmy. Pomocnik pamięta ten stan najwyżej
 * minutę, wysyła najwyżej jeden raport na minutę na firmę i ponawia go, gdy Core wróci po awarii. Ostateczne
 * sprawdzenie („moje pliki + nowy plik <= `quotaBytes`”) robi produkt pod blokadą we własnej bazie.
 */
export function createStorageLimit(options: StorageLimitOptions): StorageLimit {
  const { core, productKey, measure, onError } = options;
  const refreshMs = options.refreshMs ?? DEFAULT_REFRESH_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const companies = new Map<string, CompanyState>();

  function stateOf(organizationId: string): CompanyState {
    let state = companies.get(organizationId);
    if (!state) {
      state = { allowance: null, refreshedAt: -Infinity, failures: 0, pending: false, flight: null, timer: null };
      companies.set(organizationId, state);
    }
    return state;
  }

  async function report(organizationId: string, state: CompanyState): Promise<StorageAllowance | null> {
    if (state.timer !== null) clearTimeout(state.timer);
    state.timer = null;
    // Zmiana zgłoszona w trakcie raportu ustawi tę flagę ponownie i pójdzie w następnym
    state.pending = false;
    try {
      const used = await measure(organizationId);
      const status = await core.reportProductUsage({
        path: { productKey, organizationId },
        body: { limitKey: STORAGE_LIMIT_KEY, used },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const otherProductsBytes = Math.max(0, status.used - used);
      state.allowance = {
        quotaBytes: Math.max(0, status.limit - otherProductsBytes),
        limitBytes: status.limit,
        otherProductsBytes,
      };
      state.failures = 0;
    } catch (error) {
      state.allowance = null;
      state.failures += 1;
      if (!isRefusal(error)) state.pending = true;
      onError?.(error, organizationId);
    }
    state.refreshedAt = now();
    return state.allowance;
  }

  function refresh(organizationId: string, state: CompanyState): Promise<StorageAllowance | null> {
    state.flight ??= report(organizationId, state).finally(() => {
      state.flight = null;
      if (state.pending) schedule(organizationId, state);
    });
    return state.flight;
  }

  function schedule(organizationId: string, state: CompanyState): void {
    if (state.flight !== null || state.timer !== null) return;
    const pause = Math.min(refreshMs * 2 ** state.failures, Math.max(refreshMs, MAX_RETRY_MS));
    const delay = Math.max(0, state.refreshedAt + pause - now());
    const timer = setTimeout(() => {
      state.timer = null;
      void refresh(organizationId, state);
    }, delay);
    // W Node.js oczekujący raport nie może wstrzymywać zamknięcia procesu
    (timer as { unref?: () => void }).unref?.();
    state.timer = timer;
  }

  return {
    async allowance(organizationId) {
      const state = stateOf(organizationId);
      if (state.flight === null && now() - state.refreshedAt < refreshMs) return state.allowance;
      return refresh(organizationId, state);
    },
    changed(organizationId) {
      const state = stateOf(organizationId);
      state.pending = true;
      schedule(organizationId, state);
    },
    async reportAll(organizationIds) {
      for await (const organizationId of organizationIds) {
        await refresh(organizationId, stateOf(organizationId));
      }
    },
  };
}
