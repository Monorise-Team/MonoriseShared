import { randomBytes } from "node:crypto";
import { uuidv7 } from "@monorise-team/events";

/**
 * Faktury za Monorise w atrapie Core (ADR-0127). W prawdziwym Core dodaje je zespół Monorise z plików XML, UPO i PDF;
 * tutaj test podaje same dane, a atrapa liczy sumy, stan płatności i powiązania korekt.
 */

export type FakeInvoiceVatRate = "23" | "8" | "5" | "0" | "zw" | "np" | "oo";

export interface FakeInvoiceVatLine {
  readonly vatRate: FakeInvoiceVatRate;
  readonly netMinor: number;
  readonly vatMinor: number;
}

export interface AddFakeInvoiceInput {
  /** Domyślnie `CORRECTION`, gdy podano `corrects`, a w pozostałych przypadkach `INVOICE`. */
  kind?: "INVOICE" | "CORRECTION";
  number?: string;
  /** Domyślnie losowy numer z poprawną budową i sumą kontrolną. */
  ksefNumber?: string;
  /** Daty jako `RRRR-MM-DD`; domyślnie dzisiaj, a termin 14 dni później. */
  issueDate?: string;
  periodFrom?: string | null;
  periodTo?: string | null;
  dueDate?: string | null;
  currency?: string;
  /** Netto i VAT w groszach według stawek; domyślnie 1000 zł netto i 23% VAT. W korekcie to różnica, także ujemna. */
  vatLines?: readonly FakeInvoiceVatLine[];
  buyerTaxId?: string;
  /** Poprawiane faktury, np. `[acmeInvoice]`; atrapa sama znajduje te, które są w Core. */
  corrects?: readonly { readonly number: string; readonly ksefNumber: string | null }[];
  correctionReason?: string | null;
  paidDate?: string | null;
  /** Treść pliku PDF; domyślnie krótki przykładowy plik. */
  pdf?: Uint8Array;
}

/** Faktura w takim kształcie, w jakim podaje ją Core. */
export interface FakeInvoice {
  readonly id: string;
  readonly kind: "INVOICE" | "CORRECTION";
  readonly number: string;
  readonly ksefNumber: string;
  readonly verificationUrl: string;
  readonly issueDate: string;
  readonly periodFrom: string | null;
  readonly periodTo: string | null;
  readonly dueDate: string | null;
  readonly currency: string;
  readonly netMinor: number;
  readonly vatMinor: number;
  readonly grossMinor: number;
  readonly vatLines: readonly FakeInvoiceVatLine[];
  readonly seller: { readonly name: string; readonly taxId: string };
  readonly buyer: { readonly name: string; readonly taxId: string };
  readonly bankAccount: string | null;
  readonly corrects: readonly {
    readonly number: string;
    readonly ksefNumber: string | null;
    readonly invoiceId: string | null;
  }[];
  readonly correctionReason: string | null;
  readonly paidDate: string | null;
  readonly paymentStatus: "DUE" | "OVERDUE" | "PAID" | "NOTHING_DUE";
  readonly amountDueMinor: number;
  readonly createdAt: string;
}

type StoredInvoice = Omit<FakeInvoice, "corrects" | "paymentStatus" | "amountDueMinor"> & {
  readonly organizationId: string;
  readonly corrects: readonly { readonly number: string; readonly ksefNumber: string | null }[];
  readonly pdf: Uint8Array;
};

/** Zmyślone numery z poprawną sumą kontrolną. */
const SELLER = { name: "Monorise (przykład)", taxId: "1111111111" };
const BUYER_TAX_ID = "1234563218";
const BANK_ACCOUNT = "PL61109010140000071219812874";
const PAYMENT_DAYS = 14;

const polishDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", dateStyle: "short" });

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Numer KSeF z sumą kontrolną CRC-8 (wielomian 0x07), jak wystawia go KSeF. */
function createKsefNumber(issueDate: string): string {
  const base = `${SELLER.taxId}-${issueDate.replaceAll("-", "")}-${randomBytes(6).toString("hex").toUpperCase()}`;
  let crc = 0;
  for (const byte of Buffer.from(base, "ascii")) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : crc << 1;
  }
  return `${base}-${crc.toString(16).toUpperCase().padStart(2, "0")}`;
}

export function createFakeInvoices(getNow: () => Date) {
  const stored = new Map<string, StoredInvoice>();

  function describe({ organizationId, pdf: _pdf, ...invoice }: StoredInvoice): FakeInvoice {
    const others = [...stored.values()].filter((entry) => entry.organizationId === organizationId);
    // Jak w Core kwotę do zapłaty obniża korekta jednej faktury w tej samej walucie
    const reduction = others
      .filter(
        ({ grossMinor, currency, corrects }) =>
          grossMinor < 0 &&
          currency === invoice.currency &&
          corrects.length === 1 &&
          corrects[0]!.ksefNumber === invoice.ksefNumber,
      )
      .reduce((sum, { grossMinor }) => sum - grossMinor, 0);
    const amountDueMinor = invoice.paidDate === null ? Math.max(0, invoice.grossMinor - reduction) : 0;
    const overdue = invoice.dueDate !== null && invoice.dueDate < polishDate.format(getNow());
    return {
      ...invoice,
      corrects: invoice.corrects.map(({ number, ksefNumber }) => ({
        number,
        ksefNumber,
        invoiceId: others.find((entry) => ksefNumber !== null && entry.ksefNumber === ksefNumber)?.id ?? null,
      })),
      paymentStatus:
        invoice.paidDate !== null ? "PAID" : amountDueMinor === 0 ? "NOTHING_DUE" : overdue ? "OVERDUE" : "DUE",
      amountDueMinor,
    };
  }

  function find(organizationId: string, invoiceId: string): StoredInvoice | undefined {
    const invoice = stored.get(invoiceId);
    return invoice?.organizationId === organizationId ? invoice : undefined;
  }

  function add(organization: { id: string; name: string }, input: AddFakeInvoiceInput): FakeInvoice {
    const now = getNow();
    const issueDate = input.issueDate ?? polishDate.format(now);
    const kind = input.kind ?? (input.corrects ? "CORRECTION" : "INVOICE");
    const corrects = (input.corrects ?? []).map(({ number, ksefNumber }) => ({ number, ksefNumber }));
    if ((kind === "CORRECTION") !== corrects.length > 0) {
      throw new Error("Poprawiane faktury (corrects) podaje się tylko przy korekcie i tam są wymagane");
    }
    const vatLines = (input.vatLines ?? [{ vatRate: "23", netMinor: 100_000, vatMinor: 23_000 }]).map((line) => ({
      ...line,
    }));
    const netMinor = vatLines.reduce((sum, line) => sum + line.netMinor, 0);
    const vatMinor = vatLines.reduce((sum, line) => sum + line.vatMinor, 0);
    const grossMinor = netMinor + vatMinor;
    const ksefNumber = input.ksefNumber ?? createKsefNumber(issueDate);
    if ([...stored.values()].some((entry) => entry.ksefNumber === ksefNumber)) {
      throw new Error(`Faktura z numerem KSeF ${ksefNumber} jest już w atrapie Core`);
    }
    const invoice: StoredInvoice = {
      id: uuidv7(),
      organizationId: organization.id,
      kind,
      number: input.number ?? `FV/${stored.size + 1}/${issueDate.slice(0, 4)}`,
      ksefNumber,
      verificationUrl: `https://qr-test.ksef.mf.gov.pl/invoice/${SELLER.taxId}/${issueDate.split("-").reverse().join("-")}/${randomBytes(32).toString("base64url")}`,
      issueDate,
      periodFrom: input.periodFrom ?? null,
      periodTo: input.periodTo ?? null,
      dueDate: input.dueDate === undefined ? (grossMinor > 0 ? addDays(issueDate, PAYMENT_DAYS) : null) : input.dueDate,
      currency: input.currency ?? "PLN",
      netMinor,
      vatMinor,
      grossMinor,
      vatLines,
      seller: SELLER,
      buyer: { name: organization.name, taxId: input.buyerTaxId ?? BUYER_TAX_ID },
      bankAccount: BANK_ACCOUNT,
      corrects,
      correctionReason: input.correctionReason ?? null,
      paidDate: input.paidDate ?? null,
      createdAt: now.toISOString(),
      pdf: new Uint8Array(input.pdf ?? new TextEncoder().encode(`%PDF-1.7\n% ${ksefNumber}\n%%EOF\n`)),
    };
    stored.set(invoice.id, invoice);
    return describe(invoice);
  }

  return {
    add,
    /** Faktura razem z treścią PDF albo `null`, gdy ta firma jej nie ma. */
    get(organizationId: string, invoiceId: string): { invoice: FakeInvoice; pdf: Uint8Array } | null {
      const found = find(organizationId, invoiceId);
      return found ? { invoice: describe(found), pdf: found.pdf } : null;
    },
    reset(): void {
      stored.clear();
    },
  };
}
