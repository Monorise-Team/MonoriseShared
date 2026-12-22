import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import { CORE_AUDIT_WRITE_SCOPE, CORE_DATA_REQUESTS_WRITE_SCOPE, createFakeCore } from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const TIMOTIME = { key: "timotime", name: "TimoTime", clientId: "timotime-web", clientSecret: "sekret-timotime" };
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };
const RECORDS = { reason: "WORKING_TIME_RECORDS", until: "2036-12-31" } as const;

/** Acme z TimoTime i HiraHR oraz Jan Kowalski z kontem, jednostką i dostępem do TimoTime. */
async function setup() {
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    now: () => new Date("2026-12-22T10:00:00Z"),
    products: [{ ...TIMOTIME, scopes: [CORE_DATA_REQUESTS_WRITE_SCOPE, CORE_AUDIT_WRITE_SCOPE] }, HIRAHR],
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("timotime");
  acme.grantEntitlement("hirahr");
  const unit = acme.addUnit({ name: "Biuro" });
  const jan = acme.addEmployee({
    firstName: "Jan",
    lastName: "Kowalski",
    email: "jan@acme.test",
    products: ["timotime"],
    unitIds: [unit.id],
  });
  const confirm = (
    requestId: string,
    options: { retention?: typeof RECORDS | null; until?: string; productKey?: string; scope?: string } = {},
  ) =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () =>
        core.issuer.signMachineToken({
          clientId: TIMOTIME.clientId,
          scope: options.scope ?? CORE_DATA_REQUESTS_WRITE_SCOPE,
          audience: CORE_API,
        }),
    }).completeProductDataRequest({
      path: { organizationId: acme.id, requestId, productKey: options.productKey ?? "timotime" },
      body: { retention: options.until ? { ...RECORDS, until: options.until } : (options.retention ?? null) },
    });
  return { core, acme, jan, confirm };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — usunięcie danych osoby (ADR-0120)", () => {
  it("czyści dane Jana, zleca to produktom i zapisuje ich potwierdzenia", async () => {
    const { core, acme, jan, confirm } = await setup();
    const request = core.anonymizeEmployee(acme.id, jan.employeeId);

    expect(acme.data.employees.get(jan.employeeId)).toMatchObject({
      firstName: "Usunięta osoba",
      lastName: "#1",
      workEmail: null,
      status: "ANONYMIZED",
    });
    expect(acme.data.accounts.get(jan.accountId)).toMatchObject({ status: "DEACTIVATED" });
    expect(JSON.stringify([...acme.data.accounts.values()])).not.toContain("jan@acme.test");
    expect(acme.data.unitMemberships.size).toBe(0);
    expect([...acme.data.appAccesses.values()].map(({ status }) => status)).toEqual(["REVOKED"]);
    expect(core.publishedEvents()).toMatchObject([
      {
        type: "organization.employee.anonymized",
        resourceId: jan.employeeId,
        data: { requestId: request.id, accountId: jan.accountId },
      },
    ]);

    expect(await confirm(request.id, { retention: RECORDS })).toMatchObject({ id: request.id, status: "PENDING" });
    expect(core.dataRequests(acme.id)).toMatchObject([
      {
        products: [
          { product: "hirahr", status: "PENDING", retention: null },
          { product: "timotime", status: "COMPLETED", retention: RECORDS },
        ],
      },
    ]);
    core.reset();
    expect(core.dataRequests(acme.id)).toEqual([]);
  });

  it("odmawia bez zakresu, cudzemu produktowi, dla nieznanego zlecenia i z datą z przeszłości", async () => {
    const { core, acme, jan, confirm } = await setup();
    const { id } = core.anonymizeEmployee(acme.id, jan.employeeId);
    expect(await statusOf(confirm(id, { scope: CORE_AUDIT_WRITE_SCOPE }))).toBe(403);
    expect(await statusOf(confirm(id, { productKey: "hirahr" }))).toBe(403);
    expect(await statusOf(confirm(crypto.randomUUID()))).toBe(404);
    expect(await statusOf(confirm(id, { until: "2026-12-21" }))).toBe(422);
    expect(() => core.anonymizeEmployee(acme.id, jan.employeeId)).toThrow("już usunięte");
  });
});
