import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import yauzl from "yauzl";

import { createDataExports, type DataExportJob, type DataExportsCore } from "../src/exports/index.js";

const ACME_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const EXPORT_1 = "01936f50-1111-7a2b-8c3d-4e5f6a7b8c9d";
const EXPORT_2 = "01936f50-2222-7a2b-8c3d-4e5f6a7b8c9d";
const SECRET_UPLOAD_URL = "https://storage.internal.test/upload/super-secret-signature-token";

interface StubJob {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly exportId: string;
  readonly attempt: number;
}

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function readZipEntryNames(data: Buffer): Promise<string[]> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(data, { lazyEntries: true }, (openErr, zipfile) => {
      if (openErr) {
        reject(openErr);
        return;
      }
      const names: string[] = [];
      zipfile.on("error", reject);
      zipfile.on("end", () => resolve(names));
      zipfile.on("entry", (entry) => {
        names.push(entry.fileName);
        zipfile.readEntry();
      });
      zipfile.readEntry();
    });
  });
}

function makeStubCore(initialQueue: StubJob[]) {
  const queue = [...initialQueue];
  const registered: {
    organizationId: string;
    exportId: string;
    productKey: string;
    attempt: number;
    sizeBytes: number;
  }[] = [];
  const completed: { organizationId: string; exportId: string; productKey: string; attempt: number }[] = [];
  let fileCounter = 0;

  const core: DataExportsCore = {
    claimProductDataExport: vi.fn(async () => {
      const next = queue.shift();
      if (!next) return null;
      return {
        ...next,
        leaseUntil: "2026-12-22T12:30:00.000Z",
      };
    }),
    createProductDataExportFile: vi.fn(async (input) => {
      fileCounter += 1;
      registered.push({
        organizationId: input.path.organizationId,
        exportId: input.path.exportId,
        productKey: input.path.productKey,
        attempt: input.body.attempt,
        sizeBytes: input.body.sizeBytes,
      });
      return {
        id: `01936f51-0000-7a2b-8c3d-${String(fileCounter).padStart(12, "0")}`,
        uploadUrl: `${SECRET_UPLOAD_URL}-${fileCounter}`,
        uploadHeaders: {
          "Content-Type": "application/zip",
          "Content-Length": String(input.body.sizeBytes),
          "X-Custom-Header": "monorise",
        },
        expiresAt: "2026-12-22T13:00:00.000Z",
      };
    }),
    completeProductDataExport: vi.fn(async (input) => {
      completed.push({
        organizationId: input.path.organizationId,
        exportId: input.path.exportId,
        productKey: input.path.productKey,
        attempt: input.body.attempt,
      });
      return { completedAt: "2026-12-22T12:05:00.000Z" };
    }),
  };

  return { core, queue, registered, completed };
}

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const causeText = error.cause !== undefined ? errorText(error.cause) : "";
  return `${error.message}\n${error.stack ?? ""}\n${causeText}`;
}

describe("createDataExports (ADR-0120)", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sdk-data-exports-test-"));
  });

  afterEach(async () => {
    vi.useRealTimers();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("uploads two ZIP archives with exact sizes, strips Content-Length, confirms, and shares concurrent runOnce", async () => {
    const stub = makeStubCore([{ organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_1, attempt: 2 }]);
    const uploads: { url: string; method: string | undefined; headers: Record<string, string>; bytes: Buffer }[] = [];

    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      const body = init?.body as Blob;
      const bytes = Buffer.from(await body.arrayBuffer());
      uploads.push({
        url: input,
        method: init?.method,
        headers: (init?.headers ?? {}) as Record<string, string>,
        bytes,
      });
      return new Response(null, { status: 200 });
    });

    const exporter = createDataExports({
      core: stub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      maxArchiveBytes: 200,
      tempDirectory: tempDir,
      fetch: fetchMock,
      collect: async (writer, job) => {
        expect(job).toEqual({
          organizationId: ACME_ID,
          organizationName: "Acme",
          exportId: EXPORT_1,
          attempt: 2,
        });
        await writer.addFile({ path: "a.bin", data: Buffer.alloc(150, 1) });
        await writer.addFile({ path: "b.bin", data: Buffer.alloc(150, 2) });
      },
    });

    await Promise.all([exporter.runOnce(), exporter.runOnce()]);

    expect(stub.registered).toHaveLength(2);
    expect(stub.registered.map((item) => item.attempt)).toEqual([2, 2]);
    expect(stub.registered.map((item) => item.productKey)).toEqual(["kivotasks", "kivotasks"]);
    expect(uploads).toHaveLength(2);
    expect(uploads[0]!.bytes.byteLength).toBe(stub.registered[0]!.sizeBytes);
    expect(uploads[1]!.bytes.byteLength).toBe(stub.registered[1]!.sizeBytes);

    for (const upload of uploads) {
      expect(upload.method).toBe("PUT");
      expect(upload.headers["Content-Type"]).toBe("application/zip");
      expect(upload.headers["X-Custom-Header"]).toBe("monorise");
      const headerKeys = Object.keys(upload.headers).map((key) => key.toLowerCase());
      expect(headerKeys).not.toContain("content-length");
    }

    expect(await readZipEntryNames(uploads[0]!.bytes)).toEqual(["a.bin", "README.txt"]);
    expect(await readZipEntryNames(uploads[1]!.bytes)).toEqual(["b.bin", "README.txt"]);
    expect(stub.completed).toEqual([
      { organizationId: ACME_ID, exportId: EXPORT_1, productKey: "kivotasks", attempt: 2 },
    ]);
    expect(await fs.readdir(tempDir)).toEqual([]);
    // Dwa wywołania claim: jedno zwróciło zlecenie, drugie null.
    expect(stub.core.claimProductDataExport).toHaveBeenCalledTimes(2);
  });

  it("reports a failing collect and continues to the next job; a failing claim stops the run", async () => {
    const stub = makeStubCore([
      { organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_1, attempt: 1 },
      { organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_2, attempt: 1 },
    ]);
    const errors: { error: unknown; job: DataExportJob | null }[] = [];
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));

    const exporter = createDataExports({
      core: stub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      tempDirectory: tempDir,
      fetch: fetchMock,
      onError: (error, job) => errors.push({ error, job }),
      collect: async (writer, job) => {
        if (job.exportId === EXPORT_1) {
          throw new Error("db read failed");
        }
        await writer.addFile({ path: "ok.txt", data: Buffer.from("ok") });
      },
    });

    await exporter.runOnce();

    expect(errors).toHaveLength(1);
    expect(errors[0]!.job?.exportId).toBe(EXPORT_1);
    expect((errors[0]!.error as Error).message).toBe("db read failed");
    expect(stub.completed).toEqual([
      { organizationId: ACME_ID, exportId: EXPORT_2, productKey: "kivotasks", attempt: 1 },
    ]);
    expect(await fs.readdir(tempDir)).toEqual([]);

    const claimError = new Error("core down");
    vi.mocked(stub.core.claimProductDataExport).mockRejectedValueOnce(claimError);
    await exporter.runOnce();
    expect(errors).toHaveLength(2);
    expect(errors[1]).toEqual({ error: claimError, job: null });
  });

  it("retries 5xx and network errors up to 3 attempts, does not retry 403, and never leaks uploadUrl", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    // 1. 503 -> network error -> 200 succeeds on the 3rd attempt with 1 s and 4 s pauses.
    const retryStub = makeStubCore([
      { organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_1, attempt: 1 },
    ]);
    let retryAttempt = 0;
    const retryFetch = vi.fn(async () => {
      retryAttempt += 1;
      if (retryAttempt === 1) return new Response("unavailable", { status: 503 });
      if (retryAttempt === 2) throw new TypeError(`fetch failed for ${SECRET_UPLOAD_URL}`);
      return new Response(null, { status: 200 });
    });
    const retryErrors: unknown[] = [];
    const retryExporter = createDataExports({
      core: retryStub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      tempDirectory: tempDir,
      fetch: retryFetch,
      onError: (error) => retryErrors.push(error),
      collect: async (writer) => {
        await writer.addFile({ path: "ok.txt", data: Buffer.from("data") });
      },
    });

    const retryRun = retryExporter.runOnce();
    // `vi.waitFor` sam przesuwa zegar po 50 ms, stąd zapas przed końcem każdej przerwy
    await vi.waitFor(() => expect(retryFetch).toHaveBeenCalledTimes(1));
    await vi.advanceTimersByTimeAsync(900);
    expect(retryFetch).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(retryFetch).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(3_800);
    expect(retryFetch).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(retryFetch).toHaveBeenCalledTimes(3));
    await retryRun;

    expect(retryFetch).toHaveBeenCalledTimes(3);
    expect(retryErrors).toEqual([]);
    expect(retryStub.completed).toHaveLength(1);

    // 2. 403 is not retried and never leaks the secret upload URL.
    const forbiddenStub = makeStubCore([
      { organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_2, attempt: 1 },
    ]);
    const forbiddenFetch = vi.fn(async () => new Response(`denied ${SECRET_UPLOAD_URL}`, { status: 403 }));
    const forbiddenErrors: unknown[] = [];
    const forbiddenExporter = createDataExports({
      core: forbiddenStub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      tempDirectory: tempDir,
      fetch: forbiddenFetch,
      onError: (error) => forbiddenErrors.push(error),
      collect: async (writer) => {
        await writer.addFile({ path: "ok.txt", data: Buffer.from("data") });
      },
    });

    await forbiddenExporter.runOnce();
    expect(forbiddenFetch).toHaveBeenCalledTimes(1);
    expect(forbiddenErrors).toHaveLength(1);
    expect(forbiddenErrors[0]).toBeInstanceOf(Error);
    expect((forbiddenErrors[0] as Error).message).toContain("403");
    expect((forbiddenErrors[0] as Error).cause).toBeUndefined();
    expect(errorText(forbiddenErrors[0])).not.toContain(SECRET_UPLOAD_URL);
    expect(forbiddenStub.completed).toHaveLength(0);

    // 3. Exhausted network error never leaks the secret upload URL or original fetch error.
    const netStub = makeStubCore([
      { organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_1, attempt: 1 },
    ]);
    const netFetch = vi.fn(async () => {
      throw new TypeError(`network error for ${SECRET_UPLOAD_URL}`);
    });
    const netErrors: unknown[] = [];
    const netExporter = createDataExports({
      core: netStub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      tempDirectory: tempDir,
      fetch: netFetch,
      onError: (error) => netErrors.push(error),
      collect: async (writer) => {
        await writer.addFile({ path: "ok.txt", data: Buffer.from("data") });
      },
    });

    const netRun = netExporter.runOnce();
    await vi.waitFor(() => expect(netFetch).toHaveBeenCalledTimes(1));
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.waitFor(() => expect(netFetch).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(4_000);
    await netRun;

    expect(netFetch).toHaveBeenCalledTimes(3);
    expect(netErrors).toHaveLength(1);
    expect((netErrors[0] as Error).cause).toBeUndefined();
    expect(errorText(netErrors[0])).not.toContain(SECRET_UPLOAD_URL);
  });

  it("aborts a running export on stop, leaves no temp files, and does not call onError", async () => {
    const stub = makeStubCore([{ organizationId: ACME_ID, organizationName: "Acme", exportId: EXPORT_1, attempt: 1 }]);
    const started = createDeferred();
    const aborted = createDeferred();
    const errors: unknown[] = [];

    const exporter = createDataExports({
      core: stub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      intervalMs: 60_000,
      tempDirectory: tempDir,
      onError: (error) => errors.push(error),
      collect: async (writer, _job, signal) => {
        await writer.addFile({ path: "partial.txt", data: Buffer.from("partial") });
        started.resolve();
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              aborted.resolve();
              reject(signal.reason);
            },
            { once: true },
          );
        });
      },
    });

    const stop = exporter.start();
    await started.promise;
    stop();
    await aborted.promise;

    // Czekamy chwilę, żeby `writeExport` posprzątał katalog tymczasowy w bloku `finally`.
    await vi.waitFor(async () => expect(await fs.readdir(tempDir)).toEqual([]));
    expect(errors).toEqual([]);
    expect(stub.completed).toEqual([]);
  });

  it("handles wake before start, while waiting, during a run, and after stop", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    const stub = makeStubCore([]);
    const runStarted = createDeferred();
    const allowFinish = createDeferred();
    let claimCount = 0;

    vi.mocked(stub.core.claimProductDataExport).mockImplementation(async () => {
      claimCount += 1;
      if (claimCount === 1) {
        return {
          organizationId: ACME_ID,
          organizationName: "Acme",
          exportId: EXPORT_1,
          attempt: 1,
          leaseUntil: "2026-12-22T12:30:00.000Z",
        };
      }
      return null;
    });

    const exporter = createDataExports({
      core: stub.core,
      productKey: "kivotasks",
      title: "KivoTasks",
      intervalMs: 5 * 60_000,
      tempDirectory: tempDir,
      fetch: vi.fn(async () => new Response(null, { status: 200 })),
      collect: async (writer) => {
        await writer.addFile({ path: "a.txt", data: Buffer.from("a") });
        runStarted.resolve();
        await allowFinish.promise;
      },
    });

    // Przed start() nic nie robi.
    exporter.wake();
    expect(claimCount).toBe(0);

    const stop = exporter.start();
    await runStarted.promise;
    expect(claimCount).toBe(1);

    // W trakcie przebiegu planuje natychmiastowe ponowne sprawdzenie po jego zakończeniu.
    exporter.wake();
    allowFinish.resolve();

    // Przebieg 1 kończy na claim #2 (null), a wywołanie wake() wymusza od razu claim #3 (null).
    await vi.waitFor(() => expect(claimCount).toBe(3));

    // Podczas oczekiwania na timer wake() uruchamia sprawdzenie od razu.
    exporter.wake();
    await vi.waitFor(() => expect(claimCount).toBe(4));

    stop();
    exporter.wake();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(claimCount).toBe(4);
  });
});
