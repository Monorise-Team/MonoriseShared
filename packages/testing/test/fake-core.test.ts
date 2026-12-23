import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { uuidv7 } from "@monorise-team/events";
import { can, permissionSnapshotSchema, scopeOf } from "@monorise-team/permissions";
import { describe, expect, it } from "vitest";
import {
  CORE_DIRECTORY_READ_SCOPE,
  CORE_PERMISSIONS_READ_SCOPE,
  CORE_PERMISSIONS_REGISTER_SCOPE,
  checkErrorEnvelope,
  createFakeCore,
  type FakeCoreOperation,
} from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";

async function fetchMachineToken(
  fakeCore: Awaited<ReturnType<typeof createFakeCore>>,
  scope: string,
  overrides: { clientId?: string; clientSecret?: string; resource?: string } = {},
): Promise<string> {
  const response = await fakeCore.fetch(`${ISSUER}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: overrides.clientId ?? "timotime-web",
      client_secret: overrides.clientSecret ?? "sekret-timotime",
      resource: overrides.resource ?? CORE_API,
      scope,
    }),
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    access_token: string;
    token_type: string;
    expires_in: number;
    scope: string;
  };
  expect(body.token_type).toBe("Bearer");
  expect(body.expires_in).toBe(300);
  expect(body.scope).toBe(scope);
  return body.access_token;
}

describe("createFakeCore — OAuth, JWKS i /core/v1/me", () => {
  it("udostępnia JWKS i wydaje token maszynowy client_credentials tylko dla poprawnych danych i zakresów", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [
        {
          key: "timotime",
          clientId: "timotime-web",
          clientSecret: "sekret-timotime",
        },
      ],
    });

    const jwksRes = await core.fetch(`${ISSUER}/api/auth/jwks`);
    expect(jwksRes.status).toBe(200);
    expect(await jwksRes.json()).toEqual(core.issuer.jwks);

    // Błędny sekret -> 401 invalid_client
    const badSecret = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "timotime-web",
        client_secret: "zly-sekret",
        resource: CORE_API,
        scope: CORE_PERMISSIONS_READ_SCOPE,
      }),
    });
    expect(badSecret.status).toBe(401);
    expect((await badSecret.json()) as { error: string }).toMatchObject({ error: "invalid_client" });

    // Błędny zasób -> 400 invalid_target
    const badResource = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "timotime-web",
        client_secret: "sekret-timotime",
        resource: "https://inna-usluga.test",
        scope: CORE_PERMISSIONS_READ_SCOPE,
      }),
    });
    expect(badResource.status).toBe(400);
    expect((await badResource.json()) as { error: string }).toMatchObject({ error: "invalid_target" });

    // Niedozwolony zakres -> 400 invalid_scope
    const badScope = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "timotime-web",
        client_secret: "sekret-timotime",
        resource: CORE_API,
        scope: "core:admin.all",
      }),
    });
    expect(badScope.status).toBe(400);
    expect((await badScope.json()) as { error: string }).toMatchObject({ error: "invalid_scope" });

    const token = await fetchMachineToken(core, `${CORE_PERMISSIONS_READ_SCOPE} ${CORE_DIRECTORY_READ_SCOPE}`);
    expect(token.split(".")).toHaveLength(3);
  });

  it("obsługuje GET /core/v1/me dla aktywnego konta i odrzuca konto DEACTIVATED oraz token maszynowy", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    const anna = acme.addEmployee({
      firstName: "Anna",
      lastName: "Nowak",
      email: "anna@acme.test",
      jobTitle: "Specjalistka",
      isOwner: true,
    });
    const marek = acme.addEmployee({
      firstName: "Marek",
      lastName: "Wyłączony",
      accountStatus: "DEACTIVATED",
    });

    const annaToken = await acme.signUserToken(anna.accountId, { audience: CORE_API });
    const meRes = await core.fetch(`${CORE_API}/core/v1/me`, {
      headers: { Authorization: `Bearer ${annaToken}` },
    });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { data: unknown; meta: { requestId: string }; error: null };
    expect(meBody.error).toBeNull();
    expect(meBody.meta.requestId).toMatch(/^req_/);
    expect(meBody.data).toEqual({
      account: { id: anna.accountId, email: "anna@acme.test", status: "ACTIVE", isOwner: true },
      employee: {
        id: anna.employeeId,
        accountId: anna.accountId,
        accountStatus: "ACTIVE",
        firstName: "Anna",
        lastName: "Nowak",
        workEmail: "anna@acme.test",
        jobTitle: "Specjalistka",
        status: "ACTIVE",
      },
      organization: { id: acme.id, name: "Acme", status: "ACTIVE" },
      apps: { products: [], portal: true },
    });

    const marekToken = await acme.signUserToken(marek.accountId, { audience: CORE_API });
    const deactivatedRes = await core.fetch(`${CORE_API}/core/v1/me`, {
      headers: { Authorization: `Bearer ${marekToken}` },
    });
    expect(deactivatedRes.status).toBe(401);
    expect(((await deactivatedRes.json()) as { error: { code: string } }).error.code).toBe("ACCOUNT_DEACTIVATED");

    const machineToken = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE);
    const machineOnMe = await core.fetch(`${CORE_API}/core/v1/me`, {
      headers: { Authorization: `Bearer ${machineToken}` },
    });
    expect(machineOnMe.status).toBe(401);
  });

  it("wylicza pole apps w GET /core/v1/me dla Jana, Anny (Owner) i Ewy zgodnie z regułami Core (ADR-0118)", async () => {
    const now = new Date("2026-06-01T12:00:00Z");
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      now: () => now,
      products: [
        { key: "avenmail", clientId: "avenmail-web", clientSecret: "sekret-avenmail" },
        { key: "hirahr", clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
        { key: "kivotasks", clientId: "kivotasks-web", clientSecret: "sekret-kivotasks" },
        { key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" },
      ],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("timotime");
    acme.grantEntitlement("kivotasks");
    acme.grantEntitlement("hirahr");
    acme.grantEntitlement("avenmail", { status: "ENDED" });

    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", isOwner: true });
    const jan = acme.addEmployee({
      firstName: "Jan",
      lastName: "Kowalski",
      products: ["timotime", "kivotasks", "avenmail", "hirahr"],
    });
    acme.revokeAppAccess(jan.accountId, "hirahr");
    const ewa = acme.addEmployee({ firstName: "Ewa", lastName: "Zielińska", products: ["timotime"] });

    const getApps = async (accountId: string) => {
      const token = await acme.signUserToken(accountId, { audience: CORE_API });
      const res = await core.fetch(`${CORE_API}/core/v1/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { data: { apps: { products: string[]; portal: boolean } } };
      return body.data.apps;
    };

    expect(await getApps(jan.accountId)).toEqual({ products: ["kivotasks", "timotime"], portal: false });
    expect(await getApps(anna.accountId)).toEqual({ products: ["hirahr", "kivotasks", "timotime"], portal: true });
    expect(await getApps(ewa.accountId)).toEqual({ products: ["timotime"], portal: false });

    const archivedCoreRole = acme.addRole({
      name: "Stara rola Core",
      product: null,
      permissions: ["core.employees.manage"],
      archivedAt: new Date("2026-01-01T00:00:00Z"),
    });
    const activeCoreRole = acme.addRole({
      name: "Administrator Core",
      product: null,
      permissions: ["core.employees.manage"],
    });

    acme.assignRole({ accountId: ewa.accountId, roleId: archivedCoreRole.id, scope: { type: "ORGANIZATION" } });
    expect((await getApps(ewa.accountId)).portal).toBe(false);

    acme.assignRole({
      accountId: ewa.accountId,
      roleId: activeCoreRole.id,
      scope: { type: "ORGANIZATION" },
      validUntil: "2026-06-01T12:00:00Z",
    });
    expect((await getApps(ewa.accountId)).portal).toBe(false);

    acme.assignRole({
      accountId: ewa.accountId,
      roleId: activeCoreRole.id,
      scope: { type: "ORGANIZATION" },
      validFrom: "2026-06-02T00:00:00Z",
    });
    expect((await getApps(ewa.accountId)).portal).toBe(false);

    acme.assignRole({
      accountId: ewa.accountId,
      roleId: activeCoreRole.id,
      scope: { type: "ORGANIZATION" },
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: "2027-01-01T00:00:00Z",
    });
    expect((await getApps(ewa.accountId)).portal).toBe(true);
  });
});

describe("createFakeCore — migawka uprawnień zgodna z regułami Core", () => {
  it("odwzorowuje reguły Entitlement, AppAccess, Owner, filtrowania produktu, jednostek ARCHIVED oraz INVITED/DEACTIVATED", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [
        { key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" },
        { key: "kivotasks", clientId: "kivotasks-web", clientSecret: "sekret-kivotasks" },
      ],
    });

    // Scenariusz firmy Acme: Oddział Kraków -> Magazyn Kraków, Oddział Warszawa, archiwalny zespół
    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    const krakow = acme.addUnit({ name: "Oddział Kraków", type: "BRANCH" });
    const magazyn = acme.addUnit({ name: "Magazyn Kraków", type: "TEAM", parentId: krakow.id });
    const warszawa = acme.addUnit({ name: "Oddział Warszawa", type: "BRANCH" });
    const archiwalny = acme.addUnit({
      name: "Stary Magazyn",
      type: "TEAM",
      parentId: krakow.id,
      status: "ARCHIVED",
    });

    acme.grantEntitlement("timotime");

    const owner = acme.addEmployee({ firstName: "Ewa", lastName: "Właścicielka", isOwner: true });
    const jan = acme.addEmployee({
      firstName: "Jan",
      lastName: "Kowalski",
      unitIds: [krakow.id],
      products: ["timotime"],
    });
    const bezAplikacji = acme.addEmployee({
      firstName: "Piotr",
      lastName: "BezAplikacji",
      unitIds: [warszawa.id],
      products: [],
    });
    const zaproszony = acme.addEmployee({
      firstName: "Karol",
      lastName: "Zaproszony",
      accountStatus: "INVITED",
      products: ["timotime"],
    });
    const wylaczony = acme.addEmployee({
      firstName: "Zofia",
      lastName: "Wyłączona",
      accountStatus: "DEACTIVATED",
      products: ["timotime"],
    });

    const kierownikRole = acme.addRole({
      name: "Kierownik",
      product: "timotime",
      permissions: ["timotime.entries.read", "timotime.entries.approve", "timotime.entries.legacy"],
    });
    const archivedRole = acme.addRole({
      name: "Stara rola",
      product: "timotime",
      permissions: ["timotime.reports.export"],
      archivedAt: new Date("2026-01-01T00:00:00Z"),
    });
    const otherProductRole = acme.addRole({
      name: "Zadania",
      product: "kivotasks",
      permissions: ["kivotasks.tasks.read"],
    });
    const coreRole = acme.addRole({
      name: "Admin Core",
      product: null,
      permissions: ["core.employees.manage"],
    });

    core.deprecatePermission("timotime", "timotime.entries.legacy");

    acme.assignRole({
      accountId: jan.accountId,
      roleId: kierownikRole.id,
      scope: { type: "UNIT", unitId: krakow.id },
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: "2027-01-01T00:00:00Z",
    });
    acme.assignRole({
      accountId: jan.accountId,
      roleId: archivedRole.id,
      scope: { type: "ORGANIZATION" },
    });
    acme.assignRole({
      accountId: jan.accountId,
      roleId: otherProductRole.id,
      scope: { type: "ORGANIZATION" },
    });
    acme.assignRole({
      accountId: jan.accountId,
      roleId: coreRole.id,
      scope: { type: "ORGANIZATION" },
    });
    acme.assignRole({
      accountId: zaproszony.accountId,
      roleId: kierownikRole.id,
      scope: { type: "ORGANIZATION" },
    });
    acme.assignRole({
      accountId: wylaczony.accountId,
      roleId: kierownikRole.id,
      scope: { type: "ORGANIZATION" },
    });

    const machineToken = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE);
    const getSnapshot = async (orgId: string, accountId: string) => {
      const res = await core.fetch(
        `${CORE_API}/core/v1/products/timotime/permission-snapshot?organizationId=${orgId}&accountId=${accountId}`,
        { headers: { Authorization: `Bearer ${machineToken}` } },
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { data: unknown };
      return permissionSnapshotSchema.parse(body.data);
    };

    // 1. Jan: ma timotime, tylko aktywne uprawnienia timotime (bez legacy, bez archivedRole, bez kivotasks, bez core)
    const janSnap = await getSnapshot(acme.id, jan.accountId);
    expect(janSnap.products).toEqual(["timotime"]);
    expect(janSnap.grants.map((g) => g.permission).sort()).toEqual([
      "timotime.entries.approve",
      "timotime.entries.read",
    ]);
    // Jednostki obejmują też ARCHIVED
    expect(janSnap.units.map((u) => u.id)).toContain(archiwalny.id);
    expect(
      can(janSnap, "timotime.entries.read", { unitIds: [magazyn.id] }, { now: new Date("2026-06-01T00:00:00Z") }),
    ).toBe(true);
    expect(
      can(janSnap, "timotime.entries.read", { unitIds: [archiwalny.id] }, { now: new Date("2026-06-01T00:00:00Z") }),
    ).toBe(true);
    expect(
      can(janSnap, "timotime.entries.read", { unitIds: [warszawa.id] }, { now: new Date("2026-06-01T00:00:00Z") }),
    ).toBe(false);
    expect(scopeOf(janSnap, "timotime.entries.read", { now: new Date("2026-06-01T00:00:00Z") })).toEqual({
      type: "LIMITED",
      unitIds: [krakow.id, magazyn.id, archiwalny.id].sort(),
      resourceIds: [],
    });

    // 2. Owner z aktywnym Entitlement dostaje produkt nawet bez jawnego AppAccess
    const ownerSnap = await getSnapshot(acme.id, owner.accountId);
    expect(ownerSnap.isOwner).toBe(true);
    expect(ownerSnap.products).toEqual(["timotime"]);

    // 3. Konto bez AppAccess -> puste products
    const noAppSnap = await getSnapshot(acme.id, bezAplikacji.accountId);
    expect(noAppSnap.products).toEqual([]);

    // 4. INVITED i DEACTIVATED -> puste products i puste grants, ale drzewo jednostek zostaje
    for (const inactive of [zaproszony, wylaczony]) {
      const snap = await getSnapshot(acme.id, inactive.accountId);
      expect(snap.products).toEqual([]);
      expect(snap.grants).toEqual([]);
      expect(snap.units.length).toBe(4);
    }

    // 5. Firma bez Entitlement -> nawet Owner ma puste products
    const noPlanOrg = core.organization({ name: "BezPlanu", domain: "bezplanu.test" });
    const noPlanOwner = noPlanOrg.addEmployee({ firstName: "Adam", lastName: "Nowy", isOwner: true });
    const noPlanSnap = await getSnapshot(noPlanOrg.id, noPlanOwner.accountId);
    expect(noPlanSnap.isOwner).toBe(true);
    expect(noPlanSnap.products).toEqual([]);

    // 6. Klient innego produktu nie może czytać migawki timotime -> 403 PERMISSION_DENIED
    const kivoToken = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE, {
      clientId: "kivotasks-web",
      clientSecret: "sekret-kivotasks",
    });
    const forbidden = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/permission-snapshot?organizationId=${acme.id}&accountId=${jan.accountId}`,
      { headers: { Authorization: `Bearer ${kivoToken}` } },
    );
    expect(forbidden.status).toBe(403);
    expect(((await forbidden.json()) as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
  });
});

describe("createFakeCore — katalog (stronicowanie, filtry), rejestracja manifestów i serwer HTTP", () => {
  it("stronicuje /directory/unit-members i /directory/employees z kursorem oraz obsługuje powtarzalne filtry", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const seeded = core.seedOrganization({
      name: "Acme",
      domain: "acme.test",
      entitlements: ["timotime"],
      units: [
        { key: "krakow", name: "Oddział Kraków", type: "BRANCH" },
        { key: "magazyn", name: "Magazyn Kraków", type: "TEAM", parentKey: "krakow" },
        { key: "warszawa", name: "Oddział Warszawa", type: "BRANCH" },
      ],
      employees: [
        { key: "anna", firstName: "Anna", lastName: "Nowak", jobTitle: "Kierowniczka", unitKeys: ["magazyn"] },
        { key: "jan", firstName: "Jan", lastName: "Kowalski", unitKeys: ["krakow"] },
        { key: "piotr", firstName: "Piotr", lastName: "Zieliński", unitKeys: ["warszawa"] },
        { key: "bezKonta", firstName: "Tomasz", lastName: "Magazynier", createAccount: false, unitKeys: ["magazyn"] },
      ],
    });

    const token = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);
    const orgId = seeded.organization.id;

    // Stronicowanie wszystkich pracowników po 2 na stronę
    const collectedEmployees: { id: string; firstName: string; workEmail?: unknown; jobTitle?: unknown }[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const qs = new URLSearchParams({ organizationId: orgId, limit: "2" });
      if (cursor) qs.set("cursor", cursor);
      const res = await core.fetch(`${CORE_API}/core/v1/products/timotime/directory/employees?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        data: { id: string; firstName: string; workEmail?: unknown; jobTitle?: unknown }[];
        meta: { nextCursor: string | null };
      };
      collectedEmployees.push(...body.data);
      cursor = body.meta.nextCursor;
      pages += 1;
    } while (cursor !== null);

    expect(pages).toBe(2);
    expect(collectedEmployees).toHaveLength(4);
    // Minimalne dane pracownika — bez workEmail i jobTitle
    for (const emp of collectedEmployees) {
      expect(emp.workEmail).toBeUndefined();
      expect(emp.jobTitle).toBeUndefined();
    }

    // Powtarzalny filtr unitId
    const krakowId = seeded.units.krakow!.id;
    const magazynId = seeded.units.magazyn!.id;
    const membersRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/unit-members?organizationId=${orgId}&unitId=${krakowId}&unitId=${magazynId}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(membersRes.status).toBe(200);
    const membersBody = (await membersRes.json()) as { data: { employeeId: string; accountId: string | null }[] };
    expect(membersBody.data).toHaveLength(3);
    expect(membersBody.data.some((m) => m.accountId === null)).toBe(true);

    // Niepoprawny kursor -> 422 VALIDATION_FAILED
    const badCursor = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/employees?organizationId=${orgId}&cursor=niepoprawny!`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(badCursor.status).toBe(422);
    expect(((await badCursor.json()) as { error: { code: string } }).error.code).toBe("VALIDATION_FAILED");

    // Brak Entitlement -> 403 PERMISSION_DENIED
    const otherOrg = core.organization({ name: "BrakPlanu" });
    const noEntRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/employees?organizationId=${otherOrg.id}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(noEntRes.status).toBe(403);
    expect(((await noEntRes.json()) as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
  });

  it("rejestruje manifest uprawnień i szablonów ról idempotentnie i zapisuje historię rejestracji", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const token = await fetchMachineToken(core, CORE_PERMISSIONS_REGISTER_SCOPE);

    const firstPermRes = await core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        { key: "timotime.entries.read", description: "Podgląd wpisów" },
        { key: "timotime.entries.approve", description: "Zatwierdzanie wpisów" },
      ]),
    });
    expect(firstPermRes.status).toBe(200);
    expect(((await firstPermRes.json()) as { data: unknown }).data).toEqual({
      added: ["timotime.entries.approve", "timotime.entries.read"],
      updated: [],
      deprecated: [],
      restored: [],
      unchanged: 0,
    });

    const secondPermRes = await core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.entries.read", description: "Podgląd wpisów zespołu" }]),
    });
    expect(secondPermRes.status).toBe(200);
    expect(((await secondPermRes.json()) as { data: unknown }).data).toEqual({
      added: [],
      updated: ["timotime.entries.read"],
      deprecated: ["timotime.entries.approve"],
      restored: [],
      unchanged: 0,
    });

    // Szablon z wycofanym uprawnieniem -> 422
    const badTemplate = await core.fetch(`${CORE_API}/core/v1/products/timotime/role-templates`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.manager", name: "Kierownik", permissions: ["timotime.entries.approve"] }]),
    });
    expect(badTemplate.status).toBe(422);

    // Poprawny szablon
    const okTemplate = await core.fetch(`${CORE_API}/core/v1/products/timotime/role-templates`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.manager", name: "Kierownik", permissions: ["timotime.entries.read"] }]),
    });
    expect(okTemplate.status).toBe(200);
    expect(((await okTemplate.json()) as { data: unknown }).data).toEqual({
      added: ["timotime.manager"],
      updated: [],
      archived: [],
      restored: [],
      unchanged: 0,
    });

    expect(core.registrations.permissions).toHaveLength(2);

    // Oznaczenie MFA z manifestu (ADR-0117): zmiana samego `mfa` to aktualizacja, brak pola to `false`
    const mfaOn = await core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.entries.read", description: "Podgląd wpisów zespołu", mfa: true }]),
    });
    expect(((await mfaOn.json()) as { data: { updated: string[] } }).data.updated).toEqual(["timotime.entries.read"]);
    expect(core.registrations.permissions[2]?.manifest[0]).toEqual({
      key: "timotime.entries.read",
      description: "Podgląd wpisów zespołu",
      mfa: true,
    });
    const mfaOff = await core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.entries.read", description: "Podgląd wpisów zespołu" }]),
    });
    expect(((await mfaOff.json()) as { data: { updated: string[] } }).data.updated).toEqual(["timotime.entries.read"]);
    // Tak samo oznaczenie dla trybu wsparcia (ADR-0119), ale nigdy razem z MFA
    const registerSupport = (flags: object) =>
      core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify([{ key: "timotime.entries.read", description: "Podgląd wpisów zespołu", ...flags }]),
      });
    const supportOn = (await (await registerSupport({ support: true })).json()) as { data: { updated: string[] } };
    expect(supportOn.data.updated).toEqual(["timotime.entries.read"]);
    expect((await registerSupport({ support: true, mfa: true })).status).toBe(422);
    const supportOff = (await (await registerSupport({})).json()) as { data: { updated: string[] } };
    expect(supportOff.data.updated).toEqual(["timotime.entries.read"]);

    const badMfa = await core.fetch(`${CORE_API}/core/v1/products/timotime/permissions`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ key: "timotime.entries.read", description: "Podgląd", mfa: "tak" }]),
    });
    expect(badMfa.status).toBe(422);
    expect(core.registrations.roleTemplates).toHaveLength(1);
    expect(core.registrations.roleTemplates[0]?.templates[0]?.key).toBe("timotime.manager");
  });

  it("uruchamia serwer HTTP przez listen(), synchronizuje adresy i obsługuje żądania Node HTTP", async () => {
    const core = await createFakeCore({
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-http" }],
    });
    const server = await core.listen();

    /** Pomocnik wywołujący bezpośrednio listener `request` serwera `node:http` (działa też bez połączeń TCP loopback). */
    const dispatchHttp = (options: { method: string; url: string; headers?: Record<string, string>; body?: string }) =>
      new Promise<{ status: number; headers: Record<string, string>; body: string }>((resolve, reject) => {
        const req = Readable.from(
          options.body ? [Buffer.from(options.body, "utf8")] : [],
        ) as unknown as IncomingMessage;
        req.method = options.method;
        req.url = options.url;
        req.headers = Object.fromEntries(Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));

        const resHeaders: Record<string, string> = {};
        const chunks: Buffer[] = [];
        const res = new EventEmitter() as unknown as ServerResponse;
        res.statusCode = 200;
        res.setHeader = ((name: string, value: string | number | readonly string[]) => {
          resHeaders[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value);
          return res;
        }) as ServerResponse["setHeader"];
        res.end = ((chunk?: unknown) => {
          if (chunk !== undefined) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          resolve({
            status: res.statusCode,
            headers: resHeaders,
            body: Buffer.concat(chunks).toString("utf8"),
          });
          return res;
        }) as ServerResponse["end"];

        try {
          server.server.emit("request", req, res);
        } catch (error) {
          reject(error);
        }
      });

    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(server.port).toBeGreaterThan(0);
      expect(server.server.listening).toBe(true);
      expect(core.issuerUrl).toBe(server.url);
      expect(core.coreApiUrl).toBe(server.url);

      const jwksRes = await dispatchHttp({ method: "GET", url: "/api/auth/jwks" });
      expect(jwksRes.status).toBe(200);
      expect(JSON.parse(jwksRes.body)).toEqual(core.issuer.jwks);

      const tokenRes = await dispatchHttp({
        method: "POST",
        url: "/api/auth/oauth2/token",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: "timotime-web",
          client_secret: "sekret-http",
          resource: server.url,
          scope: CORE_PERMISSIONS_READ_SCOPE,
        }).toString(),
      });
      expect(tokenRes.status).toBe(200);
      const { access_token: token } = JSON.parse(tokenRes.body) as { access_token: string };

      const org = core.organization({ name: "Acme HTTP", domain: "http.test" });
      org.grantEntitlement("timotime");
      const emp = org.addEmployee({ firstName: "Anna", lastName: "HTTP", products: ["timotime"] });

      const snapRes = await dispatchHttp({
        method: "GET",
        url: `/core/v1/products/timotime/permission-snapshot?organizationId=${org.id}&accountId=${emp.accountId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(snapRes.status).toBe(200);
      const snapBody = JSON.parse(snapRes.body) as { data: { products: string[] } };
      expect(snapBody.data.products).toEqual(["timotime"]);

      const notFound = await dispatchHttp({ method: "GET", url: `/core/v1/unknown-${uuidv7()}` });
      expect(notFound.status).toBe(404);
    } finally {
      await server.close();
      expect(server.server.listening).toBe(false);
    }
  });

  it("odpowiada przez prawdziwy fetch na 127.0.0.1, gdy środowisko pozwala na loopback TCP", async (ctx) => {
    const core = await createFakeCore({
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-http" }],
    });
    const server = await core.listen();

    try {
      let jwksRes: Response;
      try {
        jwksRes = await fetch(`${server.url}/api/auth/jwks`);
      } catch (error) {
        const cause = error instanceof Error ? (error.cause as { code?: string } | undefined) : undefined;
        if (cause?.code === "EPERM") {
          ctx.skip();
          return;
        }
        throw error;
      }
      expect(jwksRes.status).toBe(200);
      expect(await jwksRes.json()).toEqual(core.issuer.jwks);
    } finally {
      await server.close();
    }
  });
});

describe("createFakeCore — wstrzykiwanie awarii (failNext, clearFaults) i liczniki wywołań", () => {
  it("symuluje błędy 500, 502, 503, 504 i 429 z Retry-After w standardowej kopercie błędu", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("timotime");
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", products: ["timotime"] });
    const token = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE);
    const snapshotUrl = `${CORE_API}/core/v1/products/timotime/permission-snapshot?organizationId=${acme.id}&accountId=${anna.accountId}`;

    const cases: { status: 500 | 502 | 503 | 504; expectedCode: string }[] = [
      { status: 500, expectedCode: "INTERNAL_ERROR" },
      { status: 502, expectedCode: "SERVICE_UNAVAILABLE" },
      { status: 503, expectedCode: "SERVICE_UNAVAILABLE" },
      { status: 504, expectedCode: "SERVICE_UNAVAILABLE" },
    ];

    for (const item of cases) {
      core.failNext("permissionSnapshot", { status: item.status });
      const res = await core.fetch(snapshotUrl, { headers: { Authorization: `Bearer ${token}` } });
      const check = await checkErrorEnvelope(res, {
        expectedStatus: item.status,
        expectedCode: item.expectedCode,
        requireEmptyDetails: true,
      });
      expect(check.passed).toBe(true);
    }

    // 429 z nagłówkiem Retry-After
    core.failNext("permissionSnapshot", { status: 429, retryAfterSeconds: 30 });
    const rateLimited = await core.fetch(snapshotUrl, { headers: { Authorization: `Bearer ${token}` } });
    expect(rateLimited.headers.get("retry-after")).toBe("30");
    const rateCheck = await checkErrorEnvelope(rateLimited, {
      expectedStatus: 429,
      expectedCode: "RATE_LIMITED",
      requireEmptyDetails: true,
    });
    expect(rateCheck.passed).toBe(true);

    // Kolejne wywołanie po wyczerpaniu awarii odpowiada poprawnie
    const okRes = await core.fetch(snapshotUrl, { headers: { Authorization: `Bearer ${token}` } });
    expect(okRes.status).toBe(200);
    expect(core.calls("permissionSnapshot")).toBe(6);
    expect(core.calls.permissionSnapshot).toBe(6);
  });

  it("obsługuje delayMs oraz kolejkuje awarie z times w kolejności FIFO na wybranej operacji", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    core.failNext("jwks", { status: 503 }, { times: 2 });
    core.failNext("jwks", { status: 429, retryAfterSeconds: 5 });
    core.failNext("jwks", { delayMs: 40 });

    // Inna operacja nie jest objęta awarią kolejkowaną dla jwks
    const healthRes = await core.fetch(`${CORE_API}/core/v1/health`);
    expect(healthRes.status).toBe(200);
    expect(core.calls("health")).toBe(1);

    const first = await core.fetch(`${ISSUER}/api/auth/jwks`);
    const second = await core.fetch(`${ISSUER}/api/auth/jwks`);
    const third = await core.fetch(`${ISSUER}/api/auth/jwks`);
    expect(first.status).toBe(503);
    expect(second.status).toBe(503);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBe("5");

    const startedAt = Date.now();
    const delayed = await core.fetch(`${ISSUER}/api/auth/jwks`);
    const elapsedMs = Date.now() - startedAt;
    expect(delayed.status).toBe(200);
    expect(elapsedMs).toBeGreaterThanOrEqual(30);
    expect(await delayed.json()).toEqual(core.issuer.jwks);

    expect(core.calls("jwks")).toBe(4);
  });

  it("symuluje networkError jako TypeError w fetch i zrywa gniazdo w serwerze HTTP listen()", async () => {
    const core = await createFakeCore({
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    core.failNext("jwks", { networkError: true });
    await expect(core.fetch(`${core.issuerUrl}/api/auth/jwks`)).rejects.toBeInstanceOf(TypeError);
    expect(core.calls("jwks")).toBe(1);

    // Kolejne żądanie już działa
    const okRes = await core.fetch(`${core.issuerUrl}/api/auth/jwks`);
    expect(okRes.status).toBe(200);
    expect(core.calls("jwks")).toBe(2);

    // Serwer HTTP zrywa gniazdo przy networkError
    const server = await core.listen();
    try {
      core.failNext("jwks", { networkError: true });
      const destroyed = await new Promise<boolean>((resolve) => {
        const req = Readable.from([]) as unknown as IncomingMessage;
        req.method = "GET";
        req.url = "/api/auth/jwks";
        req.headers = {};
        let socketDestroyed = false;
        (req as unknown as { socket: { destroy: () => void } }).socket = {
          destroy: () => {
            socketDestroyed = true;
            resolve(true);
          },
        };

        const res = new EventEmitter() as unknown as ServerResponse;
        res.statusCode = 200;
        res.setHeader = (() => res) as ServerResponse["setHeader"];
        res.end = (() => {
          resolve(socketDestroyed);
          return res;
        }) as ServerResponse["end"];

        server.server.emit("request", req, res);
      });
      expect(destroyed).toBe(true);
      expect(core.calls("jwks")).toBe(3);
    } finally {
      await server.close();
    }
  });

  it("czyści kolejki przez clearFaults() i reset(), zeruje liczniki przez resetCalls() i waliduje parametry", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    core.failNext("jwks", { status: 503 }, { times: 3 });
    core.clearFaults();

    const okAfterClear = await core.fetch(`${ISSUER}/api/auth/jwks`);
    expect(okAfterClear.status).toBe(200);
    expect(core.calls("jwks")).toBe(1);

    core.resetCalls();
    const ops: FakeCoreOperation[] = [
      "jwks",
      "token",
      "health",
      "me",
      "permissionSnapshot",
      "directoryUnitMembers",
      "directoryEmployees",
      "directoryCalendar",
      "registerPermissions",
      "registerRoleTemplates",
      "listProductEvents",
      "publishProductEvents",
      "createProductAuditEntry",
    ];
    for (const op of ops) {
      expect(core.calls(op)).toBe(0);
    }

    // reset() usuwa też zakolejkowane awarie
    core.failNext("health", { status: 500 });
    core.reset();
    const okAfterReset = await core.fetch(`${CORE_API}/core/v1/health`);
    expect(okAfterReset.status).toBe(200);
    expect(core.calls("health")).toBe(1);

    // Walidacja błędnych parametrów
    expect(() => core.failNext("jwks", { status: 500 }, { times: 0 })).toThrow(RangeError);
    expect(() => core.failNext("jwks", { delayMs: -1 })).toThrow(RangeError);
    expect(() => core.failNext("jwks", { status: 429, retryAfterSeconds: -5 })).toThrow(RangeError);
    expect(() => core.setDirectoryPageSize(0)).toThrow(RangeError);
    await expect(createFakeCore({ directoryPageSize: -2 })).rejects.toThrow(RangeError);
  });
});

describe("createFakeCore — stronicowanie katalogu (directoryPageSize)", () => {
  it("dzieli /directory/employees na strony po directoryPageSize, respektuje mniejszy limit i wspiera setDirectoryPageSize", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      directoryPageSize: 2,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const seeded = core.seedOrganization({
      name: "Acme",
      domain: "acme.test",
      entitlements: ["timotime"],
      employees: [
        { key: "e1", firstName: "Anna", lastName: "Nowak" },
        { key: "e2", firstName: "Jan", lastName: "Kowalski" },
        { key: "e3", firstName: "Piotr", lastName: "Zieliński" },
        { key: "e4", firstName: "Ewa", lastName: "Wiśniewska" },
        { key: "e5", firstName: "Karol", lastName: "Lewandowski" },
      ],
    });
    const token = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);
    const orgId = seeded.organization.id;

    // 5 pracowników przy directoryPageSize: 2 -> 3 strony (2, 2, 1), ostatnia z nextCursor: null
    const pageSizes: number[] = [];
    const collectedIds: string[] = [];
    let cursor: string | null = null;
    do {
      const qs = new URLSearchParams({ organizationId: orgId });
      if (cursor) qs.set("cursor", cursor);
      const res = await core.fetch(`${CORE_API}/core/v1/products/timotime/directory/employees?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        data: { id: string }[];
        meta: { nextCursor: string | null };
      };
      pageSizes.push(body.data.length);
      collectedIds.push(...body.data.map((e) => e.id));
      cursor = body.meta.nextCursor;
    } while (cursor !== null);

    expect(pageSizes).toEqual([2, 2, 1]);
    expect(new Set(collectedIds).size).toBe(5);
    expect(core.calls("directoryEmployees")).toBe(3);

    // limit większy niż directoryPageSize jest ograniczany do directoryPageSize (min)
    const cappedRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/employees?organizationId=${orgId}&limit=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const cappedBody = (await cappedRes.json()) as { data: unknown[]; meta: { nextCursor: string | null } };
    expect(cappedBody.data).toHaveLength(2);
    expect(cappedBody.meta.nextCursor).not.toBeNull();

    // limit mniejszy niż directoryPageSize obowiązuje (min)
    const smallerRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/employees?organizationId=${orgId}&limit=1`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const smallerBody = (await smallerRes.json()) as { data: unknown[]; meta: { nextCursor: string | null } };
    expect(smallerBody.data).toHaveLength(1);
    expect(smallerBody.meta.nextCursor).not.toBeNull();

    // Wyłączenie directoryPageSize przywraca jedną stronę z wszystkimi pracownikami
    core.setDirectoryPageSize(undefined);
    const allRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/employees?organizationId=${orgId}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const allBody = (await allRes.json()) as { data: unknown[]; meta: { nextCursor: string | null } };
    expect(allBody.data).toHaveLength(5);
    expect(allBody.meta.nextCursor).toBeNull();
  });

  it("stronicuje /directory/unit-members według directoryPageSize", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      directoryPageSize: 2,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const seeded = core.seedOrganization({
      name: "Acme",
      domain: "acme.test",
      entitlements: ["timotime"],
      units: [{ key: "krakow", name: "Oddział Kraków", type: "BRANCH" }],
      employees: [
        { key: "e1", firstName: "Anna", lastName: "Nowak", unitKeys: ["krakow"] },
        { key: "e2", firstName: "Jan", lastName: "Kowalski", unitKeys: ["krakow"] },
        { key: "e3", firstName: "Piotr", lastName: "Zieliński", unitKeys: ["krakow"] },
        { key: "e4", firstName: "Ewa", lastName: "Wiśniewska", unitKeys: ["krakow"] },
        { key: "e5", firstName: "Karol", lastName: "Lewandowski", unitKeys: ["krakow"] },
      ],
    });
    const token = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);
    const orgId = seeded.organization.id;

    const pageSizes: number[] = [];
    const memberEmployeeIds: string[] = [];
    let cursor: string | null = null;
    do {
      const qs = new URLSearchParams({ organizationId: orgId });
      if (cursor) qs.set("cursor", cursor);
      const res = await core.fetch(`${CORE_API}/core/v1/products/timotime/directory/unit-members?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        data: { employeeId: string }[];
        meta: { nextCursor: string | null };
      };
      pageSizes.push(body.data.length);
      memberEmployeeIds.push(...body.data.map((m) => m.employeeId));
      cursor = body.meta.nextCursor;
    } while (cursor !== null);

    expect(pageSizes).toEqual([2, 2, 1]);
    expect(new Set(memberEmployeeIds).size).toBe(5);
    expect(core.calls("directoryUnitMembers")).toBe(3);
  });

  it("zwraca dane firmy i jednostki dla serwera produktu z odmowami jak w Core", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      directoryPageSize: 2,
      products: [
        { key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" },
        { key: "hirahr", clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
      ],
    });
    const { organization, units } = core.seedOrganization({
      name: "Acme",
      domain: "acme.test",
      defaultWorkSchedule: { "1": 480, "2": 480 },
      entitlements: ["timotime"],
      units: [
        { key: "krakow", name: "Oddział Kraków", type: "BRANCH" },
        { key: "magazyn", name: "Magazyn Kraków", type: "TEAM", parentKey: "krakow" },
        { key: "stary", name: "Stary oddział", type: "BRANCH", status: "ARCHIVED" },
      ],
    });
    const other = core.seedOrganization({
      name: "Beta",
      domain: "beta.test",
      units: [{ key: "biuro", name: "Biuro", type: "DEPARTMENT" }],
    });
    const token = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);
    const read = async (path: string, query: Record<string, string>, bearer = token) => {
      const res = await core.fetch(`${CORE_API}/core/v1/products/${path}?${new URLSearchParams(query).toString()}`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      const body = (await res.json()) as { data: unknown; meta: { nextCursor?: string | null } };
      return { status: res.status, ...body };
    };
    const organizationId = organization.id;

    expect((await read("timotime/directory/organization", { organizationId })).data).toEqual({
      id: organizationId,
      name: "Acme",
      status: "ACTIVE",
      timeZone: "Europe/Warsaw",
      defaultWorkSchedule: { "1": 480, "2": 480 },
    });

    const first = await read("timotime/directory/units", { organizationId });
    expect(first.data).toHaveLength(2);
    const second = await read("timotime/directory/units", { organizationId, cursor: first.meta.nextCursor! });
    expect(second.meta.nextCursor).toBeNull();
    const all = [...(first.data as { id: string }[]), ...(second.data as { id: string }[])];
    expect(all.map(({ id }) => id).sort()).toEqual([units.krakow!.id, units.magazyn!.id, units.stary!.id].sort());
    expect(all.find(({ id }) => id === units.magazyn!.id)).toEqual({
      id: units.magazyn!.id,
      parentId: units.krakow!.id,
      name: "Magazyn Kraków",
      type: "TEAM",
      status: "ACTIVE",
    });
    expect((await read("timotime/directory/units", { organizationId, status: "ARCHIVED" })).data).toMatchObject([
      { id: units.stary!.id },
    ]);
    expect((await read("timotime/directory/units", { organizationId, status: "GONE" })).status).toBe(422);

    const wrongScope = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE);
    for (const route of ["organization", "units"]) {
      const path = `timotime/directory/${route}`;
      expect((await read(path, { organizationId }, wrongScope)).status).toBe(403);
      expect((await read(`hirahr/directory/${route}`, { organizationId })).status).toBe(403);
      expect((await read(path, { organizationId: other.organization.id })).status).toBe(403);
      expect((await read(path, { organizationId: "01936f4e-5000-7000-8000-000000000099" })).status).toBe(404);
    }
    expect(core.calls("directoryUnits")).toBe(8);
  });
});
