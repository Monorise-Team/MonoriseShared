import { CoreApiError, createCoreClient, createDataDeletions } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import {
  CORE_AUDIT_WRITE_SCOPE,
  CORE_DATA_REQUESTS_WRITE_SCOPE,
  CORE_DIRECTORY_READ_SCOPE,
  CORE_EVENTS_READ_SCOPE,
  createFakeCore,
} from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const DAY = 24 * 60 * 60 * 1000;
const KIVOTASKS = { key: "kivotasks", name: "KivoTasks", clientId: "kivotasks-web", clientSecret: "sekret-kivotasks" };
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };
const FYNRA = { key: "fynrafinance", name: "FynraFinance", clientId: "fynra-web", clientSecret: "sekret-fynra" };
const SCOPES = [
  CORE_DATA_REQUESTS_WRITE_SCOPE,
  CORE_AUDIT_WRITE_SCOPE,
  CORE_DIRECTORY_READ_SCOPE,
  CORE_EVENTS_READ_SCOPE,
];

/** Acme ma KivoTasks, a HiraHR wyłączyła rok temu. Z FynraFinance nigdy nie korzystała. */
async function setup() {
  let currentTime = new Date("2026-12-23T10:00:00.000Z");
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    now: () => currentTime,
    products: [KIVOTASKS, HIRAHR, FYNRA].map((product) => ({ ...product, scopes: SCOPES })),
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("kivotasks");
  acme.grantEntitlement("hirahr", {
    startsAt: new Date(currentTime.getTime() - 500 * DAY),
    endsAt: new Date(currentTime.getTime() - 365 * DAY),
  });
  const client = (clientId: string, scope = SCOPES.join(" ")) =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () => core.issuer.signMachineToken({ clientId, scope, audience: CORE_API, now: currentTime }),
    });
  const advance = (ms: number) => {
    currentTime = new Date(currentTime.getTime() + ms);
  };
  return { core, acme, client, advance };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — usunięcie danych firmy (ADR-0120)", () => {
  it("zleca usunięcie każdej aplikacji, z której firma korzystała, i zapisuje potwierdzenia", async () => {
    const { core, acme, client, advance } = await setup();
    const request = core.requestDataDeletion(acme.id);
    expect(request).toMatchObject({
      kind: "ORGANIZATION_DELETION",
      employeeId: null,
      products: [{ product: "hirahr" }, { product: "kivotasks" }],
    });
    expect(() => core.requestDataDeletion(acme.id)).toThrow("już zlecone");

    // Zdarzenie dociera także do aplikacji wyłączonej rok temu, a do nieużywanej nie
    const eventsOf = async ({ key, clientId }: typeof HIRAHR) =>
      (await client(clientId).listProductEvents({ path: { productKey: key } })).items.map(({ type }) => type);
    expect(await eventsOf(HIRAHR)).toEqual(["organization.data_deletion.requested"]);
    expect(await eventsOf(KIVOTASKS)).toEqual(["organization.data_deletion.requested"]);
    expect(await eventsOf(FYNRA)).toEqual([]);

    // Nieudane usunięcie nie jest potwierdzone i wraca po końcu dzierżawy
    const deleted: string[] = [];
    let broken = true;
    const deletions = createDataDeletions({
      core: client(KIVOTASKS.clientId),
      productKey: "kivotasks",
      deleteCompany: async ({ organizationId }) => {
        if (broken) throw new Error("magazyn nie działa");
        deleted.push(organizationId);
      },
    });
    await deletions.runOnce();
    broken = false;
    await deletions.runOnce();
    expect(deleted).toEqual([]);
    advance(31 * 60 * 1000);
    await deletions.runOnce();
    expect(deleted).toEqual([acme.id]);
    expect(core.dataRequests(acme.id)).toMatchObject([
      {
        products: [
          { product: "hirahr", status: "PENDING" },
          { product: "kivotasks", status: "COMPLETED" },
        ],
      },
    ]);
  });

  it("odmawia bez zakresu, cudzemu produktowi i przy zatrzymaniu danych", async () => {
    const { core, acme, client } = await setup();
    const { id: requestId } = core.requestDataDeletion(acme.id);
    const claim = (clientId: string, scope?: string) =>
      client(clientId, scope).claimProductDataDeletion({ path: { productKey: "kivotasks" } });
    expect(await statusOf(claim(KIVOTASKS.clientId, CORE_AUDIT_WRITE_SCOPE))).toBe(403);
    expect(await statusOf(claim(HIRAHR.clientId))).toBe(403);
    expect(await claim(KIVOTASKS.clientId)).toMatchObject({ organizationId: acme.id, requestId, attempt: 1 });
    expect(await claim(KIVOTASKS.clientId)).toBeNull();
    const retained = client(KIVOTASKS.clientId).completeProductDataRequest({
      path: { organizationId: acme.id, requestId, productKey: "kivotasks" },
      body: { retention: { reason: "ACCOUNTING_DOCUMENTS", until: "2030-12-31" } },
    });
    expect(await statusOf(retained)).toBe(422);
  });

  it("po końcu dostępu otwiera katalog tylko na czas przygotowania części eksportu", async () => {
    const { core, acme, client, advance } = await setup();
    acme.addEmployee({ firstName: "Anna", lastName: "Nowak", email: "anna@acme.test" });
    for (const entitlement of acme.data.entitlements.values())
      entitlement.endsAt = new Date("2026-12-23T09:00:00.000Z");
    const kivotasks = client(KIVOTASKS.clientId);
    const directory = () =>
      kivotasks.listProductDirectoryEmployees({
        path: { productKey: "kivotasks" },
        query: { organizationId: acme.id },
      });
    expect(await statusOf(directory())).toBe(403);
    core.requestDataExport(acme.id);
    expect(await statusOf(directory())).toBe(403);
    await kivotasks.claimProductDataExport({ path: { productKey: "kivotasks" } });
    expect((await directory()).items).toMatchObject([{ firstName: "Anna" }]);
    advance(31 * 60 * 1000);
    expect(await statusOf(directory())).toBe(403);
  });
});
