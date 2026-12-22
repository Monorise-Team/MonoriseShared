import type { CoreClient } from "./client.js";
import type { components } from "./generated/openapi.js";

type DataRetention = NonNullable<components["schemas"]["CompleteDataRequest"]["retention"]>;

const DEFAULT_INTERVAL_MS = 15_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RETRY_MS = 60 * 60_000;

/** Usunięcie danych osoby wykonane w produkcie na zlecenie Core (ADR-0120). */
export interface PersonRemoval {
  /** Numer zlecenia z `organization.employee.anonymized` (`data.requestId`). */
  readonly requestId: string;
  readonly organizationId: string;
  readonly employeeId: string;
  /** Dane zostawione z mocy prawa i ostatni dzień ich przechowywania albo `null`, gdy niczego nie zostawiono. */
  readonly retention: DataRetention | null;
}

/** Zapis zleceń w bazie produktu. Zlecenie dopisuje odbiorca zdarzenia, w transakcji usuwania danych. */
export interface PersonRemovalStore {
  /** Zlecenia z danymi, których ostatni dzień przechowywania był przed `today` (RRRR-MM-DD). */
  listExpired(today: string): Promise<readonly PersonRemoval[]>;
  /**
   * Usuwa zatrzymane dane i w tej samej transakcji zapisuje, że nic już nie zostało, a Core tego jeszcze nie wie.
   * Dwa procesy mogą wywołać to naraz, więc powtórka nie może niczego zepsuć.
   */
  purge(removal: PersonRemoval): Promise<void>;
  /** Zlecenia, których obecnego wyniku Core jeszcze nie zna. */
  listUnconfirmed(): Promise<readonly PersonRemoval[]>;
  /** Zapisuje, że Core zna wynik `removal.retention`. Gdy wynik zdążył się zmienić, nie zapisuje niczego. */
  markConfirmed(removal: PersonRemoval): Promise<void>;
}

export interface PersonRemovalsOptions {
  /** Klient Core z tokenem maszynowym produktu (zakres `core:data_requests.write`). */
  readonly core: Pick<CoreClient, "completeProductDataRequest">;
  /** Klucz produktu, np. `"kivotasks"`. */
  readonly productKey: string;
  readonly store: PersonRemovalStore;
  /** Wywoływane po każdym błędzie, np. żeby zapisać ostrzeżenie w logu. Zlecenie jest potem ponawiane. */
  readonly onError?: (error: unknown, removal: PersonRemoval | null) => void;
  /** Co ile sprawdzać zlecenia i ile czekać przed pierwszym ponowieniem. Domyślnie `15_000` (15 sekund). */
  readonly intervalMs?: number;
  /** Najdłuższe oczekiwanie na odpowiedź Core. Domyślnie `10_000`. */
  readonly timeoutMs?: number;
  /** Zegar w milisekundach (np. do testów). Domyślnie `Date.now`. */
  readonly now?: () => number;
}

export interface PersonRemovals {
  /** Usuwa dane po terminie i potwierdza w Core wszystkie gotowe zlecenia. Nie rzuca błędów. */
  runOnce(): Promise<void>;
  /** Uruchamia sprawdzanie w tle i zwraca funkcję, która je zatrzymuje. */
  start(): () => void;
}

/**
 * Domyka usuwanie danych osób po stronie produktu (ADR-0120): potwierdza zlecenia w Core, ponawia potwierdzenia, które
 * nie dotarły, i usuwa dane zatrzymane z mocy prawa, gdy minie ich termin. Same dane usuwa produkt.
 *
 * Zlecenie, którego nie udało się domknąć, wraca po coraz dłuższej przerwie (najwyżej godzinie) i nie wstrzymuje innych.
 */
export function createPersonRemovals(options: PersonRemovalsOptions): PersonRemovals {
  const { core, productKey, store, onError } = options;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const retries = new Map<string, { failures: number; at: number }>();
  let flight: Promise<void> | null = null;

  async function attempt(removal: PersonRemoval, work: () => Promise<void>): Promise<void> {
    const retry = retries.get(removal.requestId);
    if (retry && retry.at > now()) return;
    try {
      await work();
      retries.delete(removal.requestId);
    } catch (error) {
      const failures = (retry?.failures ?? 0) + 1;
      const pause = Math.min(intervalMs * 2 ** (failures - 1), Math.max(intervalMs, MAX_RETRY_MS));
      retries.set(removal.requestId, { failures, at: now() + pause });
      onError?.(error, removal);
    }
  }

  async function execute(): Promise<void> {
    try {
      // Najpierw dane po terminie: Core nie przyjmie potwierdzenia z datą, która już minęła
      const today = new Date(now()).toISOString().slice(0, 10);
      for (const removal of await store.listExpired(today)) {
        await attempt(removal, () => store.purge(removal));
      }
      for (const removal of await store.listUnconfirmed()) {
        await attempt(removal, async () => {
          await core.completeProductDataRequest({
            path: { organizationId: removal.organizationId, requestId: removal.requestId, productKey },
            body: { retention: removal.retention },
            signal: AbortSignal.timeout(timeoutMs),
          });
          await store.markConfirmed(removal);
        });
      }
    } catch (error) {
      onError?.(error, null);
    }
  }

  function runOnce(): Promise<void> {
    flight ??= execute().finally(() => {
      flight = null;
    });
    return flight;
  }

  return {
    runOnce,
    start() {
      let timer: ReturnType<typeof setTimeout> | null = null;
      let stopped = false;
      const loop = async () => {
        await runOnce();
        if (stopped) return;
        timer = setTimeout(() => void loop(), intervalMs);
        // W Node.js oczekiwanie na następne sprawdzenie nie może wstrzymywać zamknięcia procesu
        (timer as { unref?: () => void }).unref?.();
      };
      void loop();
      return () => {
        stopped = true;
        if (timer !== null) clearTimeout(timer);
      };
    },
  };
}
