import { openAsBlob } from "node:fs";
import type { CoreClient } from "../client.js";
import { writeExport, type ExportWriter } from "./archive.js";

const DEFAULT_INTERVAL_MS = 5 * 60_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 30 * 60_000;
const UPLOAD_RETRY_DELAYS_MS = [1_000, 4_000] as const;

/** Trzy operacje maszynowe Core potrzebne pętli eksportu danych firmy (ADR-0120). */
export type DataExportsCore = Pick<
  CoreClient,
  "claimProductDataExport" | "createProductDataExportFile" | "completeProductDataExport"
>;

/** Część eksportu odebrana z Core. */
export interface DataExportJob {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly exportId: string;
  readonly attempt: number;
}

export interface DataExportsOptions {
  /** Klient Core z tokenem maszynowym produktu (zakres `core:data_requests.write`). */
  readonly core: DataExportsCore;
  readonly productKey: string;
  /** Nazwa aplikacji do README.txt, np. "KivoTasks". */
  readonly title: string;
  /** Oddaje wszystkie dane jednej firmy. `signal` przerywa pracę, gdy proces się zatrzymuje. */
  readonly collect: (writer: ExportWriter, job: DataExportJob, signal: AbortSignal) => Promise<void>;
  /** Wywoływane po każdym błędzie. Część wraca z Core, gdy minie jej dzierżawa (30 minut). */
  readonly onError?: (error: unknown, job: DataExportJob | null) => void;
  /** Co ile pytać Core bez zdarzenia. Domyślnie 5 minut. */
  readonly intervalMs?: number;
  /** Najdłuższe oczekiwanie na odpowiedź Core. Domyślnie 10 sekund. */
  readonly timeoutMs?: number;
  /** Najdłuższa wysyłka jednego archiwum. Domyślnie 30 minut. */
  readonly uploadTimeoutMs?: number;
  readonly maxArchiveBytes?: number;
  readonly tempDirectory?: string;
  /** Wysyłka plików, np. w testach. Domyślnie `globalThis.fetch`. */
  readonly fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

export interface DataExports {
  /** Odbiera i wykonuje części, dopóki Core je ma. Nie rzuca błędów. */
  runOnce(): Promise<void>;
  /** Sprawdza od razu, np. po zdarzeniu `organization.data_export.requested`. */
  wake(): void;
  /** Uruchamia sprawdzanie w tle. Zwrócona funkcja przerywa także trwający eksport. */
  start(): () => void;
}

function combineSignal(stopSignal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return stopSignal ? AbortSignal.any([stopSignal, timeout]) : timeout;
}

function waitAbortable(delayMs: number, signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function buildUploadHeaders(uploadHeaders: Readonly<Record<string, string>>): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(uploadHeaders)) {
    // `openAsBlob` sam ustawia dokładny rozmiar wysyłanego pliku.
    if (key.toLowerCase() === "content-length") continue;
    headers[key] = value;
  }
  return headers;
}

async function uploadArchive(input: {
  fetchFn: (input: string, init?: RequestInit) => Promise<Response>;
  uploadUrl: string;
  uploadHeaders: Readonly<Record<string, string>>;
  archivePath: string;
  uploadTimeoutMs: number;
  stopSignal: AbortSignal | undefined;
}): Promise<void> {
  const { fetchFn, uploadUrl, uploadHeaders, archivePath, uploadTimeoutMs, stopSignal } = input;
  const headers = buildUploadHeaders(uploadHeaders);

  for (let attempt = 0; attempt <= UPLOAD_RETRY_DELAYS_MS.length; attempt += 1) {
    if (stopSignal?.aborted) {
      throw stopSignal.reason;
    }

    const body = await openAsBlob(archivePath);
    let response: Response;
    try {
      response = await fetchFn(uploadUrl, {
        method: "PUT",
        headers,
        body,
        signal: combineSignal(stopSignal, uploadTimeoutMs),
      });
    } catch {
      if (stopSignal?.aborted) {
        throw stopSignal.reason;
      }
      const delayMs = UPLOAD_RETRY_DELAYS_MS[attempt];
      if (delayMs !== undefined) {
        await waitAbortable(delayMs, stopSignal);
        continue;
      }
      // Nie przekazujemy oryginalnego błędu ani `cause`, bo mogą zawierać tajny adres wysyłki.
      throw new Error("Data export archive upload failed");
    }

    await response.body?.cancel().catch(() => undefined);
    if (response.ok) {
      return;
    }

    const status = response.status;
    if (status >= 500 && status < 600) {
      const delayMs = UPLOAD_RETRY_DELAYS_MS[attempt];
      if (delayMs !== undefined) {
        await waitAbortable(delayMs, stopSignal);
        continue;
      }
    }

    throw new Error(`Data export archive upload failed (HTTP ${status})`);
  }
}

interface BackgroundSession {
  stopped: boolean;
  readonly controller: AbortController;
  timer: ReturnType<typeof setTimeout> | null;
  runningStep: boolean;
  wakePending: boolean;
}

/**
 * Wspólna pętla eksportu danych firmy po stronie produktu (ADR-0120).
 * Odbiera kolejne części z Core, pakuje je przez `writeExport`, wysyła archiwa i potwierdza część.
 */
export function createDataExports(options: DataExportsOptions): DataExports {
  const { core, productKey, title, collect, onError, maxArchiveBytes, tempDirectory } = options;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const uploadTimeoutMs = options.uploadTimeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS;
  const fetchFn = options.fetch ?? ((input: string, init?: RequestInit) => globalThis.fetch(input, init));

  let flight: Promise<void> | null = null;
  let activeSession: BackgroundSession | null = null;

  async function execute(stopSignal: AbortSignal | undefined): Promise<void> {
    const jobSignal = stopSignal ?? new AbortController().signal;

    while (!stopSignal?.aborted) {
      let claimed;
      try {
        claimed = await core.claimProductDataExport({
          path: { productKey },
          signal: combineSignal(stopSignal, timeoutMs),
        });
      } catch (error) {
        if (stopSignal?.aborted) return;
        onError?.(error, null);
        return;
      }

      if (claimed === null || stopSignal?.aborted) {
        return;
      }

      const job: DataExportJob = {
        organizationId: claimed.organizationId,
        organizationName: claimed.organizationName,
        exportId: claimed.exportId,
        attempt: claimed.attempt,
      };

      try {
        await writeExport({
          title,
          ...(maxArchiveBytes !== undefined ? { maxArchiveBytes } : {}),
          ...(tempDirectory !== undefined ? { tempDirectory } : {}),
          signal: jobSignal,
          collect: (writer) => collect(writer, job, jobSignal),
          onArchive: async (archive) => {
            const upload = await core.createProductDataExportFile({
              path: {
                organizationId: job.organizationId,
                exportId: job.exportId,
                productKey,
              },
              body: {
                attempt: job.attempt,
                sizeBytes: archive.sizeBytes,
              },
              signal: combineSignal(stopSignal, timeoutMs),
            });
            await uploadArchive({
              fetchFn,
              uploadUrl: upload.uploadUrl,
              uploadHeaders: upload.uploadHeaders,
              archivePath: archive.path,
              uploadTimeoutMs,
              stopSignal,
            });
          },
        });

        await core.completeProductDataExport({
          path: {
            organizationId: job.organizationId,
            exportId: job.exportId,
            productKey,
          },
          body: { attempt: job.attempt },
          signal: combineSignal(stopSignal, timeoutMs),
        });
      } catch (error) {
        if (stopSignal?.aborted) return;
        onError?.(error, job);
      }
    }
  }

  function runWithSignal(stopSignal: AbortSignal | undefined): Promise<void> {
    flight ??= execute(stopSignal).finally(() => {
      flight = null;
    });
    return flight;
  }

  function runOnce(): Promise<void> {
    return runWithSignal(activeSession?.controller.signal);
  }

  function scheduleNext(session: BackgroundSession): void {
    if (session.stopped) return;
    session.timer = setTimeout(() => {
      session.timer = null;
      void runSessionStep(session);
    }, intervalMs);
    // W Node.js oczekiwanie na następne sprawdzenie nie może wstrzymywać zamknięcia procesu.
    (session.timer as { unref?: () => void }).unref?.();
  }

  async function runSessionStep(session: BackgroundSession): Promise<void> {
    if (session.stopped || session.runningStep) return;
    session.runningStep = true;
    try {
      do {
        session.wakePending = false;
        await runWithSignal(session.controller.signal);
      } while (!session.stopped && session.wakePending);
    } finally {
      session.runningStep = false;
    }
    scheduleNext(session);
  }

  function wake(): void {
    const session = activeSession;
    if (session === null || session.stopped) return;
    if (session.runningStep) {
      session.wakePending = true;
      return;
    }
    if (session.timer !== null) {
      clearTimeout(session.timer);
      session.timer = null;
    }
    void runSessionStep(session);
  }

  return {
    runOnce,
    wake,
    start() {
      const session: BackgroundSession = {
        stopped: false,
        controller: new AbortController(),
        timer: null,
        runningStep: false,
        wakePending: false,
      };
      activeSession = session;
      void runSessionStep(session);
      return () => {
        if (session.stopped) return;
        session.stopped = true;
        if (session.timer !== null) {
          clearTimeout(session.timer);
          session.timer = null;
        }
        if (activeSession === session) {
          activeSession = null;
        }
        session.controller.abort();
      };
    },
  };
}
