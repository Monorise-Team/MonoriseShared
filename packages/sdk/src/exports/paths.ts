const MAX_SEGMENT_LENGTH = 150;
// Nazwa tabeli otrzymuje rozszerzenia .csv oraz .json (maksymalnie 5 znaków).
const MAX_TABLE_STEM_LENGTH = MAX_SEGMENT_LENGTH - 5;
const INVALID_CHARS = /[\\:*?"<>|]/;
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
const TRAILING_DOTS_AND_SPACES = /[. ]+$/;

function replaceControlAndInvalidChars(segment: string): string {
  let result = "";
  for (let i = 0; i < segment.length; i += 1) {
    const code = segment.charCodeAt(i);
    const char = segment[i] ?? "";
    if (code <= 0x1f || code === 0x7f || INVALID_CHARS.test(char)) {
      result += "_";
    } else {
      result += char;
    }
  }
  return result;
}

function splitExtension(segment: string): { stem: string; ext: string } {
  const dot = segment.lastIndexOf(".");
  if (dot <= 0) return { stem: segment, ext: "" };
  return { stem: segment.slice(0, dot), ext: segment.slice(dot) };
}

function truncateSegment(segment: string, maxLength: number): string {
  if (segment.length <= maxLength) return segment;
  const { stem, ext } = splitExtension(segment);
  if (ext.length === 0 || ext.length >= maxLength) {
    return segment.slice(0, maxLength).replace(TRAILING_DOTS_AND_SPACES, "") || "_";
  }
  return `${stem.slice(0, maxLength - ext.length)}${ext}`;
}

function normalizeSegment(raw: string): string | null {
  // NFC: „ó” zapisane jako jeden albo dwa znaki to na macOS ta sama nazwa pliku.
  let segment = replaceControlAndInvalidChars(raw.normalize("NFC")).replace(TRAILING_DOTS_AND_SPACES, "");
  if (segment.length === 0) return null;
  if (WINDOWS_RESERVED_NAME.test(segment)) {
    segment = `_${segment}`;
  }
  return truncateSegment(segment, MAX_SEGMENT_LENGTH);
}

export function normalizePathSegments(raw: string): string[] {
  const parts = raw.replace(/\\/g, "/").split("/");
  const normalized: string[] = [];
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") continue;
    const segment = normalizeSegment(part);
    if (segment !== null) {
      normalized.push(segment);
    }
  }
  return normalized;
}

export function normalizeFolderPath(rawFolder: string): string {
  return normalizePathSegments(rawFolder).join("/");
}

export interface PathRegistry {
  allocateFilePath(rawPath: string): string;
  allocateTablePaths(rawName: string): { csvPath: string; jsonPath: string };
}

export function createPathRegistry(): PathRegistry {
  // Plik README.txt w katalogu głównym każdego archiwum jest zarezerwowany dla opisu eksportu.
  const usedPaths = new Set<string>(["readme.txt"]);

  function allocateFilePath(rawPath: string): string {
    const segments = normalizePathSegments(rawPath);
    if (segments.length === 0) segments.push("plik");

    const fileName = segments.pop() ?? "plik";
    const dirPrefix = segments.length > 0 ? `${segments.join("/")}/` : "";
    const { stem, ext } = splitExtension(fileName);

    let index = 1;
    while (true) {
      const suffix = index === 1 ? "" : ` (${index})`;
      const maxStemLength = Math.max(0, MAX_SEGMENT_LENGTH - ext.length - suffix.length);
      const baseStem = stem.length > maxStemLength ? stem.slice(0, maxStemLength) : stem;
      const candidateName = `${baseStem}${suffix}${ext}`;
      const candidatePath = `${dirPrefix}${candidateName}`;
      const key = candidatePath.toLowerCase();
      if (!usedPaths.has(key)) {
        usedPaths.add(key);
        return candidatePath;
      }
      index += 1;
    }
  }

  function allocateTablePaths(rawName: string): { csvPath: string; jsonPath: string } {
    const segments = normalizePathSegments(rawName);
    if (segments.length === 0) segments.push("tabela");

    const rawBaseName = segments.pop() ?? "tabela";
    const dirPrefix = segments.length > 0 ? `${segments.join("/")}/` : "";

    let index = 1;
    while (true) {
      const suffix = index === 1 ? "" : ` (${index})`;
      const maxStemLength = Math.max(1, MAX_TABLE_STEM_LENGTH - suffix.length);
      const baseStem = rawBaseName.length > maxStemLength ? rawBaseName.slice(0, maxStemLength) : rawBaseName;
      const candidateBase = `${dirPrefix}${baseStem}${suffix}`;
      const csvPath = `${candidateBase}.csv`;
      const jsonPath = `${candidateBase}.json`;
      const csvKey = csvPath.toLowerCase();
      const jsonKey = jsonPath.toLowerCase();
      if (!usedPaths.has(csvKey) && !usedPaths.has(jsonKey)) {
        usedPaths.add(csvKey);
        usedPaths.add(jsonKey);
        return { csvPath, jsonPath };
      }
      index += 1;
    }
  }

  return {
    allocateFilePath,
    allocateTablePaths,
  };
}
