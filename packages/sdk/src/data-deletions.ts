import { combineSignal, createBackgroundLoop } from "./background-loop.js";
import type { CoreClient } from "./client.js";

const DEFAULT_INTERVAL_MS = 5 * 60_000;
const DEFAULT_TIMEOUT_MS = 10_000;

/** Zlecenie usunięcia danych firmy odebrane z Core. */
export interface DataDeletionJob {
  readonly organizationId: string;
  /** Numer zlecenia z `organization.data_deletion.requested` (`data.requestId`). */
  readonly requestId: string;
  readonly attempt: number;
}

export interface DataDeletionsOptions {
  /** Klient Core z tokenem maszynowym produktu (zakres `core:data_requests.write`). */
  readonly core: Pick<CoreClient, "claimProductDataDeletion" | "completeProductDataRequest">;
  /** Klucz produktu, np. `"kivotasks"`. */
  readonly productKey: string;
  /**
   * Usuwa wszystkie dane firmy z produktu: pliki, wiersze i kopie. Core potwierdza to jako całość, więc niczego nie
   * wolno zostawić, także danych, które firma musi przechowywać (dostała je w eksporcie). Zlecenie może przyjść drugi
   * raz, więc brak danych to sukces. `signal` przerywa pracę, gdy proces się zatrzymuje.
   */
  readonly deleteCompany: (job: DataDeletionJob, signal: AbortSignal) => Promise<void>;
  /** Wywoływane po każdym błędzie. Zlecenie wraca z Core, gdy minie jego dzierżawa (30 minut). */
  readonly onError?: (error: unknown, job: DataDeletionJob | null) => void;
  /** Co ile pytać Core bez zdarzenia. Domyślnie 5 minut. */
  readonly intervalMs?: number;
  /** Najdłuższe oczekiwanie na odpowiedź Core. Domyślnie 10 sekund. */
  readonly timeoutMs?: number;
}

export interface DataDeletions {
  /** Odbiera i wykonuje zlecenia, dopóki Core je ma. Nie rzuca błędów. */
  runOnce(): Promise<void>;
  /** Sprawdza od razu, np. po zdarzeniu `organization.data_deletion.requested`. */
  wake(): void;
  /** Uruchamia sprawdzanie w tle. Zwrócona funkcja przerywa także trwające usuwanie. */
  start(): () => void;
}

/**
 * Usuwanie danych firmy po stronie produktu, gdy skończyła się jej umowa (ADR-0120). Odbiera zlecenia z Core, woła
 * `deleteCompany` i potwierdza je dopiero po udanym usunięciu. Bez potwierdzenia Core nie usunie firmy u siebie.
 */
export function createDataDeletions(options: DataDeletionsOptions): DataDeletions {
  const { core, productKey, deleteCompany, onError } = options;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function execute(stopSignal: AbortSignal | undefined): Promise<void> {
    const jobSignal = stopSignal ?? new AbortController().signal;
    while (!stopSignal?.aborted) {
      let job: DataDeletionJob | null = null;
      try {
        const claimed = await core.claimProductDataDeletion({
          path: { productKey },
          signal: combineSignal(stopSignal, timeoutMs),
        });
        if (claimed === null || stopSignal?.aborted) return;
        const { organizationId, requestId, attempt } = claimed;
        job = { organizationId, requestId, attempt };
        await deleteCompany(job, jobSignal);
        await core.completeProductDataRequest({
          path: { organizationId, requestId, productKey },
          body: { retention: null },
          signal: combineSignal(stopSignal, timeoutMs),
        });
      } catch (error) {
        if (stopSignal?.aborted) return;
        onError?.(error, job);
        // Bez odpowiedzi Core kończymy przebieg; błąd jednej firmy nie wstrzymuje następnych
        if (job === null) return;
      }
    }
  }

  return createBackgroundLoop(execute, options.intervalMs ?? DEFAULT_INTERVAL_MS);
}
