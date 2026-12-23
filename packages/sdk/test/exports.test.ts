import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import yauzl from "yauzl";

import { writeExport, type ExportArchive } from "../src/exports/index.js";

interface ReadZipEntry {
  readonly fileName: string;
  readonly compressionMethod: number;
  readonly data: Buffer;
}

async function readZip(filePath: string): Promise<ReadZipEntry[]> {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true }, (openErr, zipfile) => {
      if (openErr) {
        reject(openErr);
        return;
      }

      const entries: ReadZipEntry[] = [];
      zipfile.on("error", reject);
      zipfile.on("end", () => resolve(entries));
      zipfile.on("entry", (entry) => {
        zipfile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr) {
            reject(streamErr);
            return;
          }
          const chunks: Buffer[] = [];
          stream.on("data", (chunk: Buffer) => chunks.push(chunk));
          stream.on("error", reject);
          stream.on("end", () => {
            entries.push({
              fileName: entry.fileName,
              compressionMethod: entry.compressionMethod,
              data: Buffer.concat(chunks),
            });
            zipfile.readEntry();
          });
        });
      });

      zipfile.readEntry();
    });
  });
}

async function countZipFilesRecursive(dir: string): Promise<number> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let count = 0;
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += await countZipFilesRecursive(fullPath);
    } else if (entry.name.endsWith(".zip")) {
      count += 1;
    }
  }
  return count;
}

function collectImports(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const specifier = match[1];
      if (specifier !== undefined) {
        specifiers.push(specifier);
      }
    }
  }
  return specifiers;
}

describe("writeExport", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sdk-exports-test-"));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("writes CSV and JSON for one table with quoting, formula protection, types, BOM and CRLF", async () => {
    const captured: { archive: ExportArchive; entries: ReadZipEntry[] }[] = [];
    const sampleDate = new Date("2026-06-15T10:30:00.000Z");

    interface Row {
      text: string | null | undefined;
      amount: number;
      big: bigint;
      active: boolean;
      createdAt: Date;
    }

    const rows: Row[] = [
      {
        text: 'Zażółć; "gęślą" jaźń\nŁódź',
        amount: 12.5,
        big: 9007199254740993123n,
        active: true,
        createdAt: sampleDate,
      },
      {
        text: "=SUM(A1:A2)",
        amount: -5,
        big: -42n,
        active: false,
        createdAt: sampleDate,
      },
      {
        text: "+123",
        amount: -0,
        big: 0n,
        active: true,
        createdAt: sampleDate,
      },
      {
        text: "-cmd",
        amount: 100,
        big: 1n,
        active: false,
        createdAt: sampleDate,
      },
      {
        text: "@mention",
        amount: 0.25,
        big: 2n,
        active: true,
        createdAt: sampleDate,
      },
      {
        text: "\tleading tab",
        amount: 1,
        big: 3n,
        active: false,
        createdAt: sampleDate,
      },
      {
        text: "\rleading cr",
        amount: 2,
        big: 4n,
        active: true,
        createdAt: sampleDate,
      },
      {
        text: " spacja ",
        amount: 3,
        big: 5n,
        active: false,
        createdAt: sampleDate,
      },
      {
        text: null,
        amount: 4,
        big: 6n,
        active: true,
        createdAt: sampleDate,
      },
      {
        text: undefined,
        amount: 5,
        big: 7n,
        active: false,
        createdAt: sampleDate,
      },
    ];

    const result = await writeExport({
      title: "KivoTasks",
      tempDirectory: tempDir,
      now: () => sampleDate,
      collect: async (writer) => {
        writer.describeFolder("zalaczniki", "Załączniki zadań");
        await writer.addTable({
          name: "zadania",
          description: "Zadania ze wszystkich zespołów",
          columns: [
            { key: "text", label: "Treść", value: (r) => r.text },
            { key: "amount", label: "Kwota", value: (r) => r.amount },
            { key: "big", label: "Numer", value: (r) => r.big },
            { key: "active", label: "Aktywne", value: (r) => r.active },
            { key: "createdAt", label: "Data utworzenia", value: (r) => r.createdAt },
          ],
          rows,
        });
        await writer.addTable({
          name: "puste",
          description: "Pusta tabela",
          columns: [{ key: "id", label: "ID", value: (r: { id: string }) => r.id }],
          rows: [],
        });
        await writer.addFile({
          path: "zalaczniki/umowa.pdf",
          data: Buffer.from("pdf-bytes"),
        });
      },
      onArchive: async (archive) => {
        captured.push({ archive, entries: await readZip(archive.path) });
      },
    });

    expect(result.archives).toBe(1);
    expect(captured).toHaveLength(1);

    const entries = captured[0]!.entries;
    expect(entries.map((e) => e.fileName)).toEqual([
      "zadania.csv",
      "zadania.json",
      "puste.csv",
      "puste.json",
      "zalaczniki/umowa.pdf",
      "README.txt",
    ]);

    const byName = new Map(entries.map((e) => [e.fileName, e]));
    // Tabele i README są kompresowane (deflate = 8), pliki z addFile bez kompresji (store = 0).
    expect(byName.get("zadania.csv")?.compressionMethod).toBe(8);
    expect(byName.get("zadania.json")?.compressionMethod).toBe(8);
    expect(byName.get("README.txt")?.compressionMethod).toBe(8);
    expect(byName.get("zalaczniki/umowa.pdf")?.compressionMethod).toBe(0);

    const csvText = byName.get("zadania.csv")!.data.toString("utf8");
    expect(csvText.startsWith("\uFEFF")).toBe(true);
    expect(csvText.endsWith("\r\n")).toBe(true);

    const csvLines = csvText.slice(1, -2).split("\r\n");
    expect(csvLines[0]).toBe("Treść;Kwota;Numer;Aktywne;Data utworzenia");
    expect(csvLines[1]).toBe(`"Zażółć; ""gęślą"" jaźń\nŁódź";12,5;9007199254740993123;tak;2026-06-15T10:30:00.000Z`);
    expect(csvLines[2]).toBe("'=SUM(A1:A2);-5;-42;nie;2026-06-15T10:30:00.000Z");
    expect(csvLines[3]).toBe("'+123;0;0;tak;2026-06-15T10:30:00.000Z");
    expect(csvLines[4]).toBe("'-cmd;100;1;nie;2026-06-15T10:30:00.000Z");
    expect(csvLines[5]).toBe("'@mention;0,25;2;tak;2026-06-15T10:30:00.000Z");
    expect(csvLines[6]).toBe(`'\tleading tab;1;3;nie;2026-06-15T10:30:00.000Z`);
    expect(csvLines[7]).toBe(`"'\rleading cr";2;4;tak;2026-06-15T10:30:00.000Z`);
    expect(csvLines[8]).toBe(`" spacja ";3;5;nie;2026-06-15T10:30:00.000Z`);
    expect(csvLines[9]).toBe(";4;6;tak;2026-06-15T10:30:00.000Z");
    expect(csvLines[10]).toBe(";5;7;nie;2026-06-15T10:30:00.000Z");

    const jsonData = JSON.parse(byName.get("zadania.json")!.data.toString("utf8")) as unknown[];
    expect(jsonData[0]).toEqual({
      text: 'Zażółć; "gęślą" jaźń\nŁódź',
      amount: 12.5,
      big: "9007199254740993123",
      active: true,
      createdAt: "2026-06-15T10:30:00.000Z",
    });
    expect(jsonData[1]).toEqual({
      text: "=SUM(A1:A2)",
      amount: -5,
      big: "-42",
      active: false,
      createdAt: "2026-06-15T10:30:00.000Z",
    });
    expect(jsonData[8]).toMatchObject({ text: null });
    expect(jsonData[9]).toMatchObject({ text: null });

    expect(byName.get("puste.csv")!.data.toString("utf8")).toBe("\uFEFFID\r\n");
    expect(JSON.parse(byName.get("puste.json")!.data.toString("utf8"))).toEqual([]);

    const readmeText = byName.get("README.txt")!.data.toString("utf8");
    expect(readmeText.startsWith("\uFEFF")).toBe(true);
    expect(readmeText).toContain("\r\n");
    expect(readmeText).toContain("KivoTasks");
    expect(readmeText).toContain("15 czerwca 2026");
    expect(readmeText).not.toContain("Archiwum ");
    expect(readmeText).toContain("zadania.csv, zadania.json: Zadania ze wszystkich zespołów");
    expect(readmeText).toContain("zalaczniki/ (1 plik): Załączniki zadań");
    expect(readmeText).toContain("UTF-8");
    expect(readmeText).toContain("średnik");

    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  it("creates one archive with README.txt when there are no entries", async () => {
    const captured: ReadZipEntry[][] = [];
    const result = await writeExport({
      title: "TimoTime",
      tempDirectory: tempDir,
      collect: async () => undefined,
      onArchive: async (archive) => {
        captured.push(await readZip(archive.path));
      },
    });

    expect(result.archives).toBe(1);
    expect(captured).toHaveLength(1);
    expect(captured[0]!.map((e) => e.fileName)).toEqual(["README.txt"]);
    expect(captured[0]![0]!.data.toString("utf8")).not.toContain("Archiwum ");
    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  it("splits archives by maxArchiveBytes, keeps csv+json together, and keeps only one zip on disk", async () => {
    const archives: { number: number; sizeBytes: number; names: string[]; readme: string; zipCount: number }[] = [];

    const result = await writeExport({
      title: "FynraFinance",
      tempDirectory: tempDir,
      maxArchiveBytes: 220,
      collect: async (writer) => {
        await writer.addFile({ path: "a.bin", data: Buffer.alloc(150, 1) });
        await writer.addTable({
          name: "wydatki",
          description: "Wydatki firmy",
          columns: [{ key: "title", label: "Tytuł", value: (r: { title: string }) => r.title }],
          rows: [{ title: "Faktura 1" }, { title: "Faktura 2" }],
        });
        await writer.addFile({ path: "huge.bin", data: Buffer.alloc(400, 2) });
        await writer.addFile({ path: "last.bin", data: Buffer.alloc(50, 3) });
      },
      onArchive: async (archive) => {
        const zipCount = await countZipFilesRecursive(tempDir);
        const entries = await readZip(archive.path);
        const last = entries.at(-1)!;
        archives.push({
          number: archive.number,
          sizeBytes: archive.sizeBytes,
          names: entries.map((e) => e.fileName),
          readme: last.data.toString("utf8"),
          zipCount,
        });
      },
    });

    expect(result.archives).toBe(4);
    expect(archives.map((a) => a.number)).toEqual([1, 2, 3, 4]);
    expect(archives.every((a) => a.zipCount === 1)).toBe(true);
    expect(archives.every((a) => a.sizeBytes > 0)).toBe(true);

    expect(archives[0]!.names).toEqual(["a.bin", "README.txt"]);
    expect(archives[1]!.names).toEqual(["wydatki.csv", "wydatki.json", "README.txt"]);
    expect(archives[2]!.names).toEqual(["huge.bin", "README.txt"]);
    expect(archives[3]!.names).toEqual(["last.bin", "README.txt"]);

    for (const archive of archives) {
      expect(archive.readme).toContain(`Archiwum ${archive.number}`);
    }

    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  it("normalizes hostile paths, Windows reserved names, long segments, and case-insensitive duplicates", async () => {
    const allNames: string[] = [];
    const longSegment = `${"a".repeat(180)}.pdf`;

    await writeExport({
      title: "HiraHR",
      tempDirectory: tempDir,
      maxArchiveBytes: 60,
      collect: async (writer) => {
        await writer.addFile({ path: "../../etc/passwd", data: Buffer.alloc(40, 1) });
        await writer.addFile({ path: "C:\\x\\plik?.pdf", data: Buffer.alloc(40, 2) });
        await writer.addFile({ path: "CON.txt", data: Buffer.alloc(10, 3) });
        await writer.addFile({ path: "dir/NUL", data: Buffer.alloc(10, 4) });
        await writer.addFile({ path: "README.txt", data: Buffer.alloc(10, 5) });
        await writer.addFile({ path: "docs/Umowa.pdf", data: Buffer.alloc(40, 6) });
        await writer.addFile({ path: "DOCS/umowa.PDF", data: Buffer.alloc(40, 7) });
        await writer.addFile({ path: longSegment, data: Buffer.alloc(10, 8) });
      },
      onArchive: async (archive) => {
        const entries = await readZip(archive.path);
        for (const entry of entries) {
          if (entry.fileName !== "README.txt") {
            allNames.push(entry.fileName);
          }
        }
      },
    });

    expect(allNames).toContain("etc/passwd");
    expect(allNames).toContain("C_/x/plik_.pdf");
    expect(allNames).toContain("_CON.txt");
    expect(allNames).toContain("dir/_NUL");
    expect(allNames).toContain("README (2).txt");
    expect(allNames).toContain("docs/Umowa.pdf");
    expect(allNames).toContain("DOCS/umowa (2).PDF");

    const truncated = allNames.find((name) => name.endsWith(".pdf") && name.startsWith("aaa"));
    expect(truncated).toBeDefined();
    expect(truncated!.length).toBeLessThanOrEqual(150);

    for (const name of allNames) {
      expect(name.startsWith("/")).toBe(false);
      expect(name.split("/").includes("..")).toBe(false);
    }

    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  it("cleans up the temp directory after errors in collect, onArchive, row iterator, and abort", async () => {
    await expect(
      writeExport({
        title: "Acme",
        tempDirectory: tempDir,
        collect: async (writer) => {
          await writer.addFile({ path: "a.txt", data: Buffer.from("hello") });
          throw new Error("collect failed");
        },
        onArchive: async () => undefined,
      }),
    ).rejects.toThrow("collect failed");
    expect(await fs.readdir(tempDir)).toEqual([]);

    await expect(
      writeExport({
        title: "Acme",
        tempDirectory: tempDir,
        collect: async (writer) => {
          await writer.addFile({ path: "a.txt", data: Buffer.from("hello") });
        },
        onArchive: async () => {
          throw new Error("upload failed");
        },
      }),
    ).rejects.toThrow("upload failed");
    expect(await fs.readdir(tempDir)).toEqual([]);

    async function* failingRows() {
      yield { id: 1 };
      throw new Error("iterator failed");
    }

    await expect(
      writeExport({
        title: "Acme",
        tempDirectory: tempDir,
        collect: async (writer) => {
          await writer.addTable({
            name: "items",
            description: "Items",
            columns: [{ key: "id", label: "ID", value: (r: { id: number }) => r.id }],
            rows: failingRows(),
          });
        },
        onArchive: async () => undefined,
      }),
    ).rejects.toThrow("iterator failed");
    expect(await fs.readdir(tempDir)).toEqual([]);

    const controller = new AbortController();
    const abortReason = new Error("user cancelled");

    async function* abortingRows() {
      yield { id: 1 };
      controller.abort(abortReason);
      yield { id: 2 };
    }

    await expect(
      writeExport({
        title: "Acme",
        tempDirectory: tempDir,
        signal: controller.signal,
        collect: async (writer) => {
          await writer.addTable({
            name: "items",
            description: "Items",
            columns: [{ key: "id", label: "ID", value: (r: { id: number }) => r.id }],
            rows: abortingRows(),
          });
        },
        onArchive: async () => undefined,
      }),
    ).rejects.toBe(abortReason);
    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  it("releases file contents as soon as they are in the archive", async () => {
    setFlagsFromString("--expose-gc");
    const collectGarbage = runInNewContext("gc") as () => void;
    const fileBytes = 4 * 1024 * 1024;
    const files = 25;
    const names: string[] = [];
    collectGarbage();
    const before = process.memoryUsage().arrayBuffers;
    let retained = 0;

    await writeExport({
      title: "KivoTasks",
      tempDirectory: tempDir,
      collect: async (writer) => {
        for (let i = 0; i < files; i += 1) {
          await writer.addFile({ path: `zalaczniki/${i}.bin`, data: new Uint8Array(fileBytes).fill(i) });
        }
        await writer.addFile({ path: "zalaczniki/pusty.txt", data: new Uint8Array() });
        collectGarbage();
        retained = process.memoryUsage().arrayBuffers - before;
      },
      onArchive: async (archive) => {
        for (const entry of await readZip(archive.path)) {
          names.push(entry.fileName);
          const number = /(\d+)\.bin$/.exec(entry.fileName)?.[1];
          if (number === undefined) continue;
          expect(entry.data.byteLength).toBe(fileBytes);
          expect(entry.data[fileBytes - 1]).toBe(Number(number));
        }
      },
    });

    expect(names).toHaveLength(files + 2);
    // W strumieniach jest naraz kilka ostatnich plików (stała liczba), a nie wszystkie.
    expect(retained).toBeLessThan((files * fileBytes) / 2);
    // Pakuje 100 MB, więc na obciążonym CI nie mieści się w domyślnych 5 sekundach
  }, 30_000);

  it("keeps the main SDK entry free of Node.js and exports imports", async () => {
    const srcRoot = path.resolve(import.meta.dirname, "../src");
    const entryFile = path.join(srcRoot, "index.ts");
    const visited = new Set<string>();
    const queue: string[] = [entryFile];

    while (queue.length > 0) {
      const currentFile = queue.pop()!;
      if (visited.has(currentFile)) continue;
      visited.add(currentFile);

      const content = await fs.readFile(currentFile, "utf8");
      for (const specifier of collectImports(content)) {
        expect(specifier.startsWith("node:")).toBe(false);
        expect(specifier).not.toBe("yazl");
        expect(specifier).not.toContain("/exports");
        expect(specifier).not.toBe("./exports");

        if (specifier.startsWith(".")) {
          const resolved = path.resolve(path.dirname(currentFile), specifier).replace(/\.js$/, ".ts");
          queue.push(resolved);
        }
      }
    }

    expect(visited.size).toBeGreaterThan(1);
  });
});
