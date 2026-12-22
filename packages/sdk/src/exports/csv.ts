/** Wartość pola: tekst od ludzi albo wartość z systemu. */
export type ExportValue = string | number | bigint | boolean | Date | null | undefined;

export const UTF8_BOM = "\uFEFF";
export const CSV_SEPARATOR = ";";
export const CRLF = "\r\n";

const NEEDS_QUOTES = /[";\r\n]|^\s|\s$/;
// Znaki, od których arkusz kalkulacyjny może zacząć formułę.
const FORMULA_START = /^[=+\-@\t\r]/;

function quoteCsvField(value: string): string {
  return NEEDS_QUOTES.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function formatCsvHeader(labels: readonly string[]): string {
  return labels.map((label) => quoteCsvField(label)).join(CSV_SEPARATOR);
}

export function formatCsvCell(value: ExportValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    if (value === "") return "";
    const safe = FORMULA_START.test(value) ? `'${value}` : value;
    return quoteCsvField(safe);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    if (Object.is(value, -0)) return "0";
    return String(value).replace(".", ",");
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "boolean") {
    return value ? "tak" : "nie";
  }
  return value.toISOString();
}

export function formatJsonCell(value: ExportValue): string | number | boolean | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (value === undefined) return null;
  return value;
}
