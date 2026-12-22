import { CoreApiError, createCoreClient, createStorageLimit } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import { CORE_AUDIT_WRITE_SCOPE, CORE_USAGE_REPORT_SCOPE, createFakeCore } from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const KIVOTASKS = { key: "kivotasks", name: "KivoTasks", clientId: "kivotasks-web", clientSecret: "sekret-kivotasks" };
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };
const GB = 1024 ** 3;

/** Atrapa Core z KivoTasks (z zakresem `core:usage.report`), HiraHR i firmą Acme. */
async function setup() {
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    products: [{ ...KIVOTASKS, scopes: [CORE_USAGE_REPORT_SCOPE, CORE_AUDIT_WRITE_SCOPE] }, HIRAHR],
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("kivotasks");
  const client = (scope: string) =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () => core.issuer.signMachineToken({ clientId: KIVOTASKS.clientId, scope, audience: CORE_API }),
    });
  const report = (used: number, productKey = "kivotasks", organizationId = acme.id, scope = CORE_USAGE_REPORT_SCOPE) =>
    client(scope).reportProductUsage({
      path: { productKey, organizationId },
      body: { limitKey: "storage.bytes", used },
    });
  return { core, acme, sdk: client(CORE_USAGE_REPORT_SCOPE), report };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — wspólny limit miejsca na pliki (ADR-0121)", () => {
  it("sumuje pliki produktów firmy i podaje limit ze stanem", async () => {
    const { core, acme, report } = await setup();
    core.setProductUsage(acme.id, "hirahr", 3 * GB);
    expect(await report(4 * GB)).toEqual({ limitKey: "storage.bytes", used: 7 * GB, limit: 10 * GB, state: "OK" });
    expect(await report(5 * GB)).toMatchObject({ used: 8 * GB, state: "WARNING" });
    core.setStorageLimit(acme.id, 8 * GB);
    expect(await report(5 * GB)).toMatchObject({ limit: 8 * GB, state: "EXCEEDED" });
    expect(core.productUsage(acme.id, "kivotasks")).toBe(5 * GB);
    expect(core.calls("reportProductUsage")).toBe(3);

    core.reset();
    expect(core.productUsage(acme.id, "kivotasks")).toBeNull();
  });

  it("odmawia bez zakresu, cudzemu produktowi, firmie bez produktu i nieznanej firmie", async () => {
    const { core, acme, report } = await setup();
    const globex = core.organization({ name: "Globex", domain: "globex.test" });
    expect(await statusOf(report(1, "kivotasks", acme.id, CORE_AUDIT_WRITE_SCOPE))).toBe(403);
    expect(await statusOf(report(1, "hirahr"))).toBe(403);
    expect(await statusOf(report(1, "kivotasks", globex.id))).toBe(403);
    expect(await statusOf(report(1, "kivotasks", crypto.randomUUID()))).toBe(404);
    expect(await statusOf(report(-1))).toBe(422);
  });

  it("działa z pomocnikiem limitu z SDK, także przy awarii Core", async () => {
    const { core, acme, sdk } = await setup();
    core.setProductUsage(acme.id, "hirahr", 9 * GB);
    const options = { core: sdk, productKey: "kivotasks", measure: async () => GB / 2 };
    expect(await createStorageLimit(options).allowance(acme.id)).toEqual({
      quotaBytes: GB,
      limitBytes: 10 * GB,
      otherProductsBytes: 9 * GB,
    });
    core.failNext("reportProductUsage", { status: 503 });
    expect(await createStorageLimit(options).allowance(acme.id)).toBeNull();
  });
});
