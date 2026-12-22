import { createWriteStream, type WriteStream } from "node:fs";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { Readable } from "node:stream";
import { ZipFile } from "yazl";

import {
  CRLF,
  CSV_SEPARATOR,
  formatCsvCell,
  formatCsvHeader,
  formatJsonCell,
  UTF8_BOM,
  type ExportValue,
} from "./csv.js";
import { createPathRegistry, normalizeFolderPath } from "./paths.js";
import { buildReadme, type ReadmeTableEntry } from "./readme.js";

const DEFAULT_MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024;
const MAX_ENTRIES_PER_ARCHIVE = 50_000;
const TEMP_FILE_MODE = 0o600;

export interface ExportColumn<T> {
  /** Klucz w JSON, np. "createdAt". */
  readonly key: string;
  /** Nagłówek w CSV po polsku, np. "Data utworzenia". */
  readonly label: string;
  readonly value: (row: T) => ExportValue;
}

export interface ExportTable<T> {
  /** Nazwa pliku bez rozszerzenia, np. "zadania" -> zadania.csv i zadania.json. */
  readonly name: string;
  /** Jedno zdanie do README.txt, np. "Zadania ze wszystkich zespołów". */
  readonly description: string;
  readonly columns: readonly ExportColumn<T>[];
  readonly rows: Iterable<T> | AsyncIterable<T>;
}

export interface ExportFile {
  /** Ścieżka w archiwum, np. "zalaczniki/KIVO-12/umowa.pdf". */
  readonly path: string;
  readonly data: Uint8Array;
}

export interface ExportWriter {
  addTable<T>(table: ExportTable<T>): Promise<void>;
  addFile(file: ExportFile): Promise<void>;
  /** Opis folderu z plikami do README.txt, np. describeFolder("zalaczniki", "Załączniki zadań"). */
  describeFolder(folder: string, description: string): void;
}

export interface ExportArchive {
  /** Kolejny numer archiwum, od 1. */
  readonly number: number;
  /** Plik tymczasowy; znika, gdy skończy się `onArchive`. */
  readonly path: string;
  readonly sizeBytes: number;
}

export interface WriteExportOptions {
  /** Nazwa aplikacji do README.txt, np. "KivoTasks". */
  readonly title: string;
  readonly collect: (writer: ExportWriter) => Promise<void>;
  /** Odbiera gotowe archiwum, np. wysyła je do Core. */
  readonly onArchive: (archive: ExportArchive) => Promise<void>;
  /** Po przekroczeniu zaczyna się następne archiwum. Domyślnie 1 GiB. */
  readonly maxArchiveBytes?: number;
  /** Domyślnie `os.tmpdir()`. */
  readonly tempDirectory?: string;
  readonly signal?: AbortSignal;
  readonly now?: () => Date;
}

interface ManagedWriteStream {
  readonly stream: WriteStream;
  write(chunk: string): Promise<void>;
  close(): Promise<void>;
  destroy(): void;
}

function createManagedWriteStream(filePath: string): ManagedWriteStream {
  const stream = createWriteStream(filePath, { encoding: "utf8", mode: TEMP_FILE_MODE });
  let streamError: unknown = null;
  let hasError = false;

  stream.on("error", (err) => {
    if (!hasError) {
      hasError = true;
      streamError = err;
    }
  });

  function write(chunk: string): Promise<void> {
    if (hasError) return Promise.reject(streamError);
    if (stream.write(chunk)) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        stream.off("drain", onDrain);
        stream.off("error", onError);
        stream.off("close", onClose);
      };
      const onDrain = () => {
        cleanup();
        resolve();
      };
      const onError = (err: unknown) => {
        cleanup();
        reject(err);
      };
      const onClose = () => {
        cleanup();
        if (hasError) reject(streamError);
        else resolve();
      };
      stream.once("drain", onDrain);
      stream.once("error", onError);
      stream.once("close", onClose);
    });
  }

  function close(): Promise<void> {
    if (hasError) return Promise.reject(streamError);
    if (stream.writableFinished) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        stream.off("finish", onFinish);
        stream.off("error", onError);
      };
      const onFinish = () => {
        cleanup();
        resolve();
      };
      const onError = (err: unknown) => {
        cleanup();
        reject(err);
      };
      stream.once("finish", onFinish);
      stream.once("error", onError);
      stream.end();
    });
  }

  function destroy(): void {
    if (!stream.destroyed) {
      stream.destroy();
    }
  }

  return { stream, write, close, destroy };
}

/**
 * Strumień jednej wartości, który po odczytaniu nie trzyma już danych. `yazl` pamięta strumień każdego pliku do końca
 * archiwum, więc zwykły `Readable.from([data])` zatrzymałby w pamięci wszystkie załączniki.
 */
function createReleasingStream(data: Buffer): Readable {
  let pending: Buffer | null = data;
  return new Readable({
    read() {
      const chunk = pending;
      pending = null;
      if (chunk !== null && chunk.byteLength > 0) this.push(chunk);
      this.push(null);
    },
  });
}

interface CurrentArchive {
  readonly number: number;
  readonly archivePath: string;
  readonly zipfile: ZipFile;
  readonly outStream: WriteStream;
  readonly completion: Promise<void>;
  entryCount: number;
  uncompressedBytes: number;
  readonly tables: ReadmeTableEntry[];
  readonly files: string[];
  readonly tempFilesToDelete: string[];
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw signal.reason;
  }
}

async function unlinkQuietly(filePaths: readonly string[]): Promise<void> {
  for (const filePath of filePaths) {
    await fs.rm(filePath, { force: true }).catch(() => undefined);
  }
}

export async function writeExport(options: WriteExportOptions): Promise<{ archives: number }> {
  const maxArchiveBytes = options.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES;
  if (!Number.isFinite(maxArchiveBytes) || maxArchiveBytes <= 0) {
    throw new RangeError("maxArchiveBytes must be a positive finite number");
  }

  const exportedAt = (options.now ?? (() => new Date()))();
  const baseTempDir = options.tempDirectory ?? os.tmpdir();
  const workDir = await fs.mkdtemp(path.join(baseTempDir, "monorise-export-"));
  const paths = createPathRegistry();
  const folderDescriptions = new Map<string, string>();

  let current: CurrentArchive | null = null;
  let finishedArchives = 0;
  let nextTempId = 1;

  function openArchive(): CurrentArchive {
    const number = finishedArchives + 1;
    const archivePath = path.join(workDir, `archive-${number}.zip`);
    const zipfile = new ZipFile();
    const outStream = createWriteStream(archivePath, { mode: TEMP_FILE_MODE });

    let settled = false;
    const completion = new Promise<void>((resolve, reject) => {
      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        if (!outStream.destroyed) outStream.destroy();
        reject(err);
      };
      zipfile.on("error", fail);
      zipfile.outputStream.on("error", fail);
      outStream.on("error", fail);
      outStream.on("finish", () => {
        if (settled) return;
        settled = true;
        resolve();
      });
    });

    // Zapobiega nieobsłużonemu odrzuceniu w przypadku błędu przed wywołaniem finishArchive.
    completion.catch(() => undefined);
    zipfile.outputStream.pipe(outStream);

    const archive: CurrentArchive = {
      number,
      archivePath,
      zipfile,
      outStream,
      completion,
      entryCount: 0,
      uncompressedBytes: 0,
      tables: [],
      files: [],
      tempFilesToDelete: [],
    };
    current = archive;
    return archive;
  }

  async function ensureCapacity(entryCount: number, entryBytes: number): Promise<CurrentArchive> {
    if (
      current !== null &&
      current.entryCount > 0 &&
      (current.uncompressedBytes + entryBytes > maxArchiveBytes ||
        current.entryCount + entryCount > MAX_ENTRIES_PER_ARCHIVE)
    ) {
      await finishArchive(true);
    }
    return current ?? openArchive();
  }

  async function finishArchive(hasMore: boolean): Promise<void> {
    const archive = current;
    if (archive === null) return;

    throwIfAborted(options.signal);

    const readmeBuffer = buildReadme({
      title: options.title,
      exportedAt,
      archiveNumber: archive.number,
      isMultiArchive: hasMore || archive.number > 1,
      tables: archive.tables,
      files: archive.files,
      folderDescriptions,
    });

    archive.zipfile.addBuffer(readmeBuffer, "README.txt", { compress: true, mtime: exportedAt });
    archive.zipfile.end();
    await archive.completion;
    current = null;
    await unlinkQuietly(archive.tempFilesToDelete);

    const { size } = await fs.stat(archive.archivePath);
    throwIfAborted(options.signal);

    try {
      await options.onArchive({
        number: archive.number,
        path: archive.archivePath,
        sizeBytes: size,
      });
    } finally {
      await fs.rm(archive.archivePath, { force: true }).catch(() => undefined);
    }

    finishedArchives += 1;
  }

  function destroyCurrentArchive(): void {
    if (current === null) return;
    const archive = current;
    current = null;
    archive.zipfile.outputStream.unpipe(archive.outStream);
    archive.outStream.destroy();
    const output = archive.zipfile.outputStream as { destroy?: () => void };
    if (typeof output.destroy === "function") {
      output.destroy();
    }
  }

  const writer: ExportWriter = {
    async addTable<T>(table: ExportTable<T>): Promise<void> {
      throwIfAborted(options.signal);

      const { csvPath, jsonPath } = paths.allocateTablePaths(table.name);
      const tableId = nextTempId;
      nextTempId += 1;
      const csvTempPath = path.join(workDir, `table-${tableId}.csv`);
      const jsonTempPath = path.join(workDir, `table-${tableId}.json`);

      const csvWriter = createManagedWriteStream(csvTempPath);
      const jsonWriter = createManagedWriteStream(jsonTempPath);
      let transferred = false;

      try {
        const labels = table.columns.map((column) => column.label);
        await csvWriter.write(`${UTF8_BOM}${formatCsvHeader(labels)}${CRLF}`);
        await jsonWriter.write("[");

        let isFirstRow = true;
        for await (const row of table.rows) {
          throwIfAborted(options.signal);

          const csvCells: string[] = [];
          const jsonRecord: Record<string, string | number | boolean | null> = Object.create(null);
          for (const column of table.columns) {
            const rawValue = column.value(row);
            csvCells.push(formatCsvCell(rawValue));
            jsonRecord[column.key] = formatJsonCell(rawValue);
          }

          await csvWriter.write(`${csvCells.join(CSV_SEPARATOR)}${CRLF}`);
          const prefix = isFirstRow ? "\n" : ",\n";
          isFirstRow = false;
          await jsonWriter.write(`${prefix}${JSON.stringify(jsonRecord)}`);
        }

        throwIfAborted(options.signal);
        await jsonWriter.write(isFirstRow ? "]\n" : "\n]\n");

        await Promise.all([csvWriter.close(), jsonWriter.close()]);

        const [csvStat, jsonStat] = await Promise.all([fs.stat(csvTempPath), fs.stat(jsonTempPath)]);
        const totalBytes = csvStat.size + jsonStat.size;

        const archive = await ensureCapacity(2, totalBytes);
        throwIfAborted(options.signal);

        archive.zipfile.addFile(csvTempPath, csvPath, { compress: true, mtime: exportedAt });
        archive.zipfile.addFile(jsonTempPath, jsonPath, { compress: true, mtime: exportedAt });
        archive.tempFilesToDelete.push(csvTempPath, jsonTempPath);
        archive.tables.push({ csvPath, jsonPath, description: table.description });
        archive.entryCount += 2;
        archive.uncompressedBytes += totalBytes;
        transferred = true;
      } finally {
        if (!transferred) {
          csvWriter.destroy();
          jsonWriter.destroy();
          await unlinkQuietly([csvTempPath, jsonTempPath]);
        }
      }
    },

    async addFile(file: ExportFile): Promise<void> {
      throwIfAborted(options.signal);

      const archivePath = paths.allocateFilePath(file.path);
      const buffer = Buffer.from(file.data);
      const archive = await ensureCapacity(1, buffer.byteLength);
      throwIfAborted(options.signal);

      const source = createReleasingStream(buffer);
      const consumed = new Promise<void>((resolve, reject) => {
        source.once("end", resolve);
        source.once("error", reject);
      });
      // Załączniki użytkowników zwykle są już skompresowane (np. PDF, JPEG, DOCX).
      archive.zipfile.addReadStream(source, archivePath, {
        compress: false,
        mtime: exportedAt,
        size: buffer.byteLength,
      });
      // Czekamy, aż plik trafi do archiwum: w pamięci jest najwyżej jeden, niezależnie od liczby załączników.
      await Promise.race([consumed, archive.completion]);
      archive.files.push(archivePath);
      archive.entryCount += 1;
      archive.uncompressedBytes += buffer.byteLength;
    },

    describeFolder(folder: string, description: string): void {
      const normalized = normalizeFolderPath(folder);
      if (normalized.length > 0) {
        folderDescriptions.set(normalized, description);
      }
    },
  };

  try {
    throwIfAborted(options.signal);
    await options.collect(writer);
    throwIfAborted(options.signal);

    if (current !== null) {
      await finishArchive(false);
    } else if (finishedArchives === 0) {
      openArchive();
      await finishArchive(false);
    }

    return { archives: finishedArchives };
  } finally {
    destroyCurrentArchive();
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
