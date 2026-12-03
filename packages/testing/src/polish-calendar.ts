/**
 * Polskie dni ustawowo wolne od pracy dla atrapy MonoriseCore (ADR-0107):
 * 10 stałych świąt (w tym Wigilia Bożego Narodzenia od 2025 roku) oraz 4 święta ruchome
 * zależne od Niedzieli Wielkanocnej (algorytm Meeusa/Jonesa/Butchera).
 */

export type CalendarDayKind = "STATUTORY" | "COMPANY_DAY_OFF";

export interface StatutoryHoliday {
  readonly date: string;
  readonly name: string;
  readonly kind: "STATUTORY";
}

export interface FakeCalendarDay {
  readonly date: string;
  readonly name: string;
  readonly kind: CalendarDayKind;
  readonly id?: string;
}

export interface FakeCompanyCalendar {
  readonly year: number;
  readonly days: readonly FakeCalendarDay[];
}

const FIXED_HOLIDAYS: readonly (readonly [month: number, day: number, name: string, fromYear?: number])[] = [
  [1, 1, "Nowy Rok"],
  [1, 6, "Święto Trzech Króli"],
  [5, 1, "Święto Pracy"],
  [5, 3, "Święto Konstytucji 3 Maja"],
  [8, 15, "Wniebowzięcie Najświętszej Maryi Panny"],
  [11, 1, "Wszystkich Świętych"],
  [11, 11, "Narodowe Święto Niepodległości"],
  [12, 24, "Wigilia Bożego Narodzenia", 2025],
  [12, 25, "Pierwszy dzień Bożego Narodzenia"],
  [12, 26, "Drugi dzień Bożego Narodzenia"],
];

function formatDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Niedziela Wielkanocna w kalendarzu gregoriańskim (algorytm Meeusa/Jonesa/Butchera) jako `RRRR-MM-DD`. */
export function easterSunday(year: number): string {
  if (!Number.isInteger(year) || year < 1583) {
    throw new RangeError(`Rok musi być liczbą całkowitą >= 1583 (otrzymano: ${String(year)})`);
  }
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return formatDate(year, month, day);
}

/**
 * Zwraca posortowaną po dacie listę polskich dni ustawowo wolnych od pracy w zadanym roku
 * (13 dni do 2024 roku włącznie, 14 dni od 2025 roku z Wigilią Bożego Narodzenia).
 */
export function polishStatutoryHolidays(year: number): readonly StatutoryHoliday[] {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new RangeError(`Rok kalendarza musi być liczbą całkowitą z zakresu 2000–2100 (otrzymano: ${String(year)})`);
  }

  const days: StatutoryHoliday[] = [];
  for (const [month, day, name, fromYear] of FIXED_HOLIDAYS) {
    if (fromYear !== undefined && year < fromYear) continue;
    days.push({
      date: formatDate(year, month, day),
      name,
      kind: "STATUTORY",
    });
  }

  const easter = easterSunday(year);
  days.push(
    { date: easter, name: "Niedziela Wielkanocna", kind: "STATUTORY" },
    { date: addDays(easter, 1), name: "Poniedziałek Wielkanocny", kind: "STATUTORY" },
    { date: addDays(easter, 49), name: "Zielone Świątki", kind: "STATUTORY" },
    { date: addDays(easter, 60), name: "Boże Ciało", kind: "STATUTORY" },
  );

  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return days;
}
