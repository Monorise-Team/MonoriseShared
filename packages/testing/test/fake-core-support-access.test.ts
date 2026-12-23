import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import { createFakeCore } from "../src/index.js";

const CORE_API = "https://api.core.test";
const HOUR = 60 * 60 * 1000;
const product = (key: string, name: string) => ({
  key,
  name,
  clientId: `${key}-web`,
  clientSecret: `sekret-${key}`,
});

async function setup() {
  let currentTime = new Date("2026-12-23T10:00:00.000Z");
  const core = await createFakeCore({
    issuer: "https://auth.core.test",
    coreApiUrl: CORE_API,
    now: () => currentTime,
    products: [product("timotime", "TimoTime"), product("kivotasks", "KivoTasks"), product("hirahr", "HiraHR")],
  });
  const company = (name: string, domain: string, firstName: string) => {
    const organization = core.organization({ name, domain });
    organization.grantEntitlement("timotime");
    organization.grantEntitlement("kivotasks");
    const owner = organization.addEmployee({
      firstName,
      lastName: "Nowak",
      email: `${firstName.toLowerCase()}@${domain}`,
      isOwner: true,
    });
    const clientFor = (accountId: string) =>
      createCoreClient({
        baseUrl: CORE_API,
        fetch: core.fetch,
        getAccessToken: () => organization.signUserToken(accountId, { audience: CORE_API, now: currentTime }),
      });
    return { organization, owner, client: clientFor(owner.accountId), clientFor };
  };
  const acme = company("Acme", "acme.test", "Anna");
  const jan = acme.organization.addEmployee({ firstName: "Jan", lastName: "Kowalski", email: "jan@acme.test" });
  return {
    core,
    acme,
    beta: company("Beta", "beta.test", "Olga"),
    member: acme.clientFor(jan.accountId),
    advanceHours: (hours: number) => {
      currentTime = new Date(currentTime.getTime() + hours * HOUR);
    },
  };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — zgody na dostęp serwisowy (ADR-0119)", () => {
  it("Anna udziela dostępu i go odwołuje, a Jan i Olga z innej firmy nie mają do tego prawa", async () => {
    const { core, acme, beta, member } = await setup();
    const body = { products: ["timotime", "kivotasks"], durationHours: 48, reason: "Zgłoszenie 123" };
    const grant = await acme.client.createSupportAccessGrant({ body, headers: { "Idempotency-Key": "zgoda-1" } });
    expect(grant).toMatchObject({
      kind: "CONSENT",
      status: "ACTIVE",
      products: [
        { key: "kivotasks", name: "KivoTasks" },
        { key: "timotime", name: "TimoTime" },
      ],
      reason: "Zgłoszenie 123",
      startsAt: "2026-12-23T10:00:00.000Z",
      expiresAt: "2026-12-25T10:00:00.000Z",
      grantedBy: { accountId: acme.owner.accountId, name: "Anna Nowak" },
      revokedBy: null,
    });
    const replayed = await acme.client.createSupportAccessGrant({ body, headers: { "Idempotency-Key": "zgoda-1" } });
    expect(replayed.id).toBe(grant.id);

    const path = { grantId: grant.id };
    expect(await statusOf(member.listSupportAccessGrants())).toBe(403);
    expect(await statusOf(member.createSupportAccessGrant({ body }))).toBe(403);
    expect(await statusOf(member.revokeSupportAccessGrant({ path }))).toBe(403);
    expect((await beta.client.listSupportAccessGrants()).items).toEqual([]);
    expect(await statusOf(beta.client.revokeSupportAccessGrant({ path }))).toBe(404);

    await acme.client.revokeSupportAccessGrant({ path });
    expect(await statusOf(acme.client.revokeSupportAccessGrant({ path }))).toBe(409);
    expect(core.supportAccessGrants(acme.organization.id)).toMatchObject([
      { id: grant.id, status: "REVOKED", revokedBy: { name: "Anna Nowak" } },
    ]);
    expect(core.calls("revokeSupportAccessGrant")).toBe(4);
  });

  it("odrzuca czas spoza zakresu i aplikację, do której firma nie ma dostępu", async () => {
    const { acme } = await setup();
    for (const body of [
      { products: ["timotime"], durationHours: 0 },
      { products: ["timotime"], durationHours: 169 },
      { products: [], durationHours: 48 },
      { products: ["timotime", "hirahr"], durationHours: 48 },
    ]) {
      expect(await statusOf(acme.client.createSupportAccessGrant({ body }))).toBe(422);
    }
  });

  it("dostęp awaryjny pokazuje dwie osoby z zespołu, a kończy go tylko operator", async () => {
    const { core, acme } = await setup();
    const emergency = { products: ["timotime"], reason: "Trwa atak na konta firmy", requestedBy: "Ola Nowak" };
    const grant = core.grantEmergencyAccess(acme.organization.id, { ...emergency, approvedBy: "Piotr Zieliński" });
    expect(() => core.grantEmergencyAccess(acme.organization.id, { ...emergency, approvedBy: "Ola Nowak" })).toThrow(
      "inny operator",
    );

    expect((await acme.client.listSupportAccessGrants()).items).toMatchObject([
      {
        kind: "EMERGENCY",
        status: "ACTIVE",
        expiresAt: "2026-12-24T10:00:00.000Z",
        grantedBy: null,
        emergency: { requestedBy: "Ola Nowak", approvedBy: "Piotr Zieliński" },
      },
    ]);
    expect(await statusOf(acme.client.revokeSupportAccessGrant({ path: { grantId: grant.id } }))).toBe(409);

    core.revokeSupportAccess(grant.id, { operator: "Piotr Zieliński" });
    expect((await acme.client.listSupportAccessGrants()).items).toMatchObject([
      { status: "REVOKED", revokedBy: null, revokedByOperator: "Piotr Zieliński" },
    ]);
  });

  it("jedno wejście operatora działa najwyżej 12 godzin, choć zgoda trwa dłużej", async () => {
    const { core, acme, advanceHours } = await setup();
    const grant = core.grantSupportAccess(acme.organization.id, { products: ["timotime"], durationHours: 48 });
    const entry = core.enterSupport(grant.id, { product: "timotime" });
    const snapshot = () => core.buildPermissionSnapshot("timotime", acme.organization.id, entry.id);

    advanceHours(11);
    expect(snapshot().products).toEqual(["timotime"]);
    advanceHours(1);
    expect(snapshot().products).toEqual([]);
    // Zgoda dalej działa, więc operator może wejść ponownie
    expect(core.enterSupport(grant.id, { product: "timotime" }).id).not.toBe(entry.id);
  });

  it("zgoda po terminie jest od razu wygasła, a lista idzie stronami od najnowszych", async () => {
    const { acme, advanceHours } = await setup();
    const grant = (durationHours: number) =>
      acme.client.createSupportAccessGrant({ body: { products: ["timotime"], durationHours } });
    const short = await grant(1);
    const long = await grant(24);
    advanceHours(1);
    expect(await statusOf(acme.client.revokeSupportAccessGrant({ path: { grantId: short.id } }))).toBe(409);

    const first = await acme.client.listSupportAccessGrants({ query: { limit: 1 } });
    expect(first.items).toMatchObject([{ id: long.id, status: "ACTIVE" }]);
    const second = await acme.client.listSupportAccessGrants({ query: { limit: 1, cursor: first.nextCursor! } });
    expect(second).toMatchObject({ items: [{ id: short.id, status: "EXPIRED" }], nextCursor: null });
  });
});
