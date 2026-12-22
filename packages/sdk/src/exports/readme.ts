import { CRLF, UTF8_BOM } from "./csv.js";

export interface ReadmeTableEntry {
  readonly csvPath: string;
  readonly jsonPath: string;
  readonly description: string;
}

export interface ReadmeInput {
  readonly title: string;
  readonly exportedAt: Date;
  readonly archiveNumber: number;
  readonly isMultiArchive: boolean;
  readonly tables: readonly ReadmeTableEntry[];
  readonly files: readonly string[];
  readonly folderDescriptions: ReadonlyMap<string, string>;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  dateStyle: "long",
  timeStyle: "short",
});

function findMatchingFolder(filePath: string, folderDescriptions: ReadonlyMap<string, string>): string | null {
  const lowerFile = filePath.toLowerCase();
  let bestMatch: string | null = null;
  for (const folder of folderDescriptions.keys()) {
    const prefix = `${folder.toLowerCase()}/`;
    if (lowerFile.startsWith(prefix)) {
      if (bestMatch === null || folder.length > bestMatch.length) {
        bestMatch = folder;
      }
    }
  }
  return bestMatch;
}

function formatFileCount(count: number): string {
  if (count === 1) return "1 plik";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} pliki`;
  }
  return `${count} plików`;
}

export function buildReadme(input: ReadmeInput): Buffer {
  const lines: string[] = [
    `Eksport danych firmy: ${input.title}`,
    `Data eksportu: ${DATE_FORMATTER.format(input.exportedAt)} (Europe/Warsaw)`,
  ];

  if (input.isMultiArchive) {
    lines.push(`Archiwum ${input.archiveNumber} (część większego eksportu)`);
  }

  lines.push(
    "",
    "Jak otworzyć pliki CSV:",
    "Pliki CSV są zapisane w kodowaniu UTF-8 ze znacznikiem BOM, separatorem pól jest średnik (;), a końce wierszy to CRLF.",
    "Można je otworzyć bezpośrednio w polskim programie Excel lub w innym arkuszu kalkulacyjnym (wybierając kodowanie UTF-8 i separator średnik).",
    "",
    "Zawartość tego archiwum:",
  );

  const folderCounts = new Map<string, number>();
  const looseFiles: string[] = [];

  for (const filePath of input.files) {
    const folder = findMatchingFolder(filePath, input.folderDescriptions);
    if (folder !== null) {
      folderCounts.set(folder, (folderCounts.get(folder) ?? 0) + 1);
    } else {
      looseFiles.push(filePath);
    }
  }

  const contentLines: string[] = [];

  for (const table of input.tables) {
    contentLines.push(`- ${table.csvPath}, ${table.jsonPath}: ${table.description}`);
  }

  const sortedFolders = [...folderCounts.entries()].sort(([a], [b]) => a.localeCompare(b, "pl"));
  for (const [folder, count] of sortedFolders) {
    const description = input.folderDescriptions.get(folder) ?? "";
    contentLines.push(`- ${folder}/ (${formatFileCount(count)}): ${description}`);
  }

  for (const filePath of looseFiles) {
    contentLines.push(`- ${filePath}`);
  }

  if (contentLines.length === 0) {
    lines.push("Brak danych do eksportu.");
  } else {
    lines.push(...contentLines);
  }

  return Buffer.from(`${UTF8_BOM}${lines.join(CRLF)}${CRLF}`, "utf8");
}
