import { coreEvents } from "@monorise-team/events";
import { CoreApiError, createCoreClient, type ProductInvoice } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import { CORE_AUDIT_WRITE_SCOPE, CORE_INVOICES_READ_SCOPE, createFakeCore } from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const FYNRA = {
  key: "fynrafinance",
  name: "FynraFinance",
  clientId: "fynrafinance-web",
  clientSecret: "sekret-fynrafinance",
  scopes: [CORE_INVOICES_READ_SCOPE, CORE_AUDIT_WRITE_SCOPE],
};
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };

async function setup() {
  let now = new Date("2026-12-28T10:00:00.000Z");
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    products: [FYNRA, HIRAHR],
    now: () => now,
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("fynrafinance");
  const read = async (
    invoiceId: string,
    { organizationId = acme.id, productKey = "fynrafinance", scope = CORE_INVOICES_READ_SCOPE } = {},
  ): Promise<ProductInvoice> =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () => core.issuer.signMachineToken({ clientId: FYNRA.clientId, scope, audience: CORE_API, now }),
    }).getProductInvoice({ path: { productKey, organizationId, invoiceId } });
  return { core, acme, read, setNow: (value: string) => (now = new Date(value)) };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — faktury za Monorise (ADR-0127)", () => {
  it("wysyła zdarzenie bez kwot i daje serwerowi produktu fakturę z plikiem PDF", async () => {
    const { core, acme, read, setNow } = await setup();
    const invoice = core.addInvoice(acme.id, { number: "FV 12/2026", pdf: new TextEncoder().encode("%PDF Acme") });
    const [event] = core.publishedEvents();
    expect(coreEvents.parse(event)).toMatchObject({
      status: "known",
      event: { type: "billing.invoice.created", resourceId: invoice.id, data: { kind: "INVOICE" } },
    });

    const { pdf, ...read1 } = await read(invoice.id);
    expect(read1).toEqual(invoice);
    expect(read1).toMatchObject({
      number: "FV 12/2026",
      issueDate: "2026-12-28",
      dueDate: "2027-01-11",
      grossMinor: 123_000,
      paymentStatus: "DUE",
      amountDueMinor: 123_000,
      corrects: [],
    });
    const file = await core.fetch(pdf.url);
    expect(file.headers.get("content-type")).toBe("application/pdf");
    expect(await file.text()).toBe("%PDF Acme");

    setNow("2027-01-12T10:00:00.000Z");
    expect((await core.fetch(pdf.url)).status).toBe(403);
    expect(await read(invoice.id)).toMatchObject({ paymentStatus: "OVERDUE" });
    expect(core.calls("getProductInvoice")).toBe(2);
  });

  it("łączy korektę z fakturą i obniża kwotę do zapłaty", async () => {
    const { core, acme, read } = await setup();
    const invoice = core.addInvoice(acme.id);
    const correction = core.addInvoice(acme.id, {
      corrects: [invoice],
      vatLines: [{ vatRate: "23", netMinor: -20_000, vatMinor: -4_600 }],
    });
    expect(await read(correction.id)).toMatchObject({
      kind: "CORRECTION",
      grossMinor: -24_600,
      paymentStatus: "NOTHING_DUE",
      corrects: [{ number: invoice.number, ksefNumber: invoice.ksefNumber, invoiceId: invoice.id }],
    });
    expect(await read(invoice.id)).toMatchObject({ amountDueMinor: 98_400, paymentStatus: "DUE" });
    expect(() => core.addInvoice(acme.id, { ksefNumber: invoice.ksefNumber })).toThrow(/jest już/);
  });

  it("odmawia bez zakresu, cudzemu produktowi, firmie bez dostępu i przy fakturze innej firmy", async () => {
    const { core, acme, read } = await setup();
    const { id } = core.addInvoice(acme.id);
    const globex = core.organization({ name: "Globex", domain: "globex.test" });
    expect(await statusOf(read(id, { scope: CORE_AUDIT_WRITE_SCOPE }))).toBe(403);
    expect(await statusOf(read(id, { productKey: "hirahr" }))).toBe(403);
    expect(await statusOf(read(id, { organizationId: globex.id }))).toBe(403);
    globex.grantEntitlement("fynrafinance");
    expect(await statusOf(read(id, { organizationId: globex.id }))).toBe(404);
    acme.endEntitlement("fynrafinance");
    expect(await statusOf(read(id))).toBe(403);

    core.reset();
    expect(core.publishedEvents()).toEqual([]);
  });
});
