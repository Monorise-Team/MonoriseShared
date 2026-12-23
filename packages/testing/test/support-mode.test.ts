import { createHash } from "node:crypto";
import type { SupportViewEntry } from "@monorise-team/auth";
import { createWebAuth, memorySessionStore } from "@monorise-team/auth/next";
import { can } from "@monorise-team/permissions";
import { beforeEach, describe, expect, it } from "vitest";
import {
  checkSupportMode,
  CORE_AUDIT_WRITE_SCOPE,
  CORE_PERMISSIONS_REGISTER_SCOPE,
  createFakeCore,
  defineProductContractTests,
  type FakeCore,
  type ProductContractBaseConfig,
} from "../src/index.js";

const ISSUER = "https://auth.support.test";
const CORE_API = "https://api.support.test";
const APP = "https://timo-time.support.test";
const CLIENT = { client_id: "timotime-web", client_secret: "sekret-timotime" };
const HOUR = 60 * 60_000;

const product = (key: string) => ({ key, clientId: `${key}-web`, clientSecret: `sekret-${key}` });

const ROUTES = [
  { method: "GET", path: "/api/v1/me", summary: "Zalogowana osoba" },
  { method: "GET", path: "/api/v1/entries", summary: "Wpisy czasu" },
  { method: "GET", path: "/api/v1/months/{month}", summary: "Miesiąc" },
  { method: "POST", path: "/api/v1/entries", summary: "Nowy wpis" },
];

async function createCore(now?: () => Date): Promise<FakeCore> {
  return createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    products: [product("timotime"), product("kivotasks")],
    ...(now ? { now } : {}),
  });
}

async function machineCall(core: FakeCore, scope: string, method: string, path: string, body: unknown) {
  const response = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "client_credentials", ...CLIENT, resource: CORE_API, scope }),
  });
  const { access_token: token } = (await response.json()) as { access_token: string };
  return core.fetch(`${CORE_API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

interface ExampleOptions {
  /** Produkt bez trybu wsparcia. */
  withoutSupport?: boolean;
  /** Produkt, który połyka błąd dziennika. */
  swallowJournalErrors?: boolean;
  /** Produkt, który nie pyta biblioteki o żądania zmieniające dane. */
  unguardedWrites?: boolean;
}

/** Mały produkt na prawdziwym `createWebAuth`, połączony z atrapą Core jak TimoTime. */
function createExampleProduct(core: FakeCore, options: ExampleOptions = {}) {
  const record = async ({ organizationId, ...entry }: SupportViewEntry) => {
    const path = `/core/v1/organizations/${organizationId}/audit-log`;
    const response = await machineCall(core, CORE_AUDIT_WRITE_SCOPE, "POST", path, entry);
    if (!response.ok && !options.swallowJournalErrors) throw new Error(`Core odpowiedział ${response.status}`);
  };
  const auth = createWebAuth({
    issuer: ISSUER,
    clientId: CLIENT.client_id,
    clientSecret: CLIENT.client_secret,
    appUrl: APP,
    resources: [APP],
    secret: "sekret-sesji-do-testow-dluzszy-niz-32-znaki",
    store: memorySessionStore(),
    keys: core.issuer.localJWKSet,
    fetch: core.fetch,
    ...(options.withoutSupport
      ? {}
      : { support: { product: "timotime", routes: ROUTES, skip: ["/api/v1/me"], record } }),
  });
  return async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/auth/sign-in") return auth.signIn(request);
    if (pathname === "/api/auth/callback") return auth.callback(request);
    if (options.unguardedWrites && request.method === "POST" && !request.headers.has("authorization")) {
      return Response.json({ data: { id: "wpis" }, meta: { requestId: "req_1" }, error: null }, { status: 201 });
    }
    return auth.withAuth(request, () => Response.json({ data: [], meta: { requestId: "req_1" }, error: null }));
  };
}

const contractConfig = (core: FakeCore, options?: ExampleOptions): ProductContractBaseConfig => ({
  productKey: "timotime",
  audience: APP,
  baseUrl: APP,
  fakeCore: core,
  handler: createExampleProduct(core, options),
  routes: [
    { method: "GET", path: "/api/v1/me" },
    { method: "GET", path: "/api/v1/entries" },
    { method: "GET", path: "/api/v1/months/2026-11" },
    { method: "POST", path: "/api/v1/entries", body: { kind: "WORK" } },
  ],
  support: { skip: ["/api/v1/me"] },
});

describe("checkSupportMode", () => {
  it("przepuszcza produkt, który tylko pokazuje dane i prowadzi dziennik", async () => {
    const core = await createCore();
    expect(await checkSupportMode(contractConfig(core))).toEqual({ passed: true, violations: [] });
    expect(core.auditEntries().map(({ actorType, resourceId, metadata }) => [actorType, resourceId, metadata])).toEqual(
      [
        ["OPERATOR", "/api/v1/entries", { view: "Wpisy czasu" }],
        ["OPERATOR", "/api/v1/months/{month}", { view: "Miesiąc", month: "2026-11" }],
      ],
    );
  });

  it.each<[string, ExampleOptions, string[]]>([
    ["bez trybu wsparcia", { withoutSupport: true }, ["support.sign_in"]],
    ["który połyka błąd dziennika", { swallowJournalErrors: true }, ["support.journal_down"]],
    ["który pozwala operatorowi zmieniać dane", { unguardedWrites: true }, ["support.write"]],
  ])("wykrywa produkt %s", async (_name, options, prefixes) => {
    const { passed, violations } = await checkSupportMode(contractConfig(await createCore(), options));
    expect(passed).toBe(false);
    for (const prefix of prefixes) expect(violations.some(({ rule }) => rule.startsWith(prefix))).toBe(true);
  });
});

const contractCore = await createCore();
await defineProductContractTests({
  ...contractConfig(contractCore),
  suiteName: "E2E: tryb wsparcia w defineProductContractTests",
  // Bez migawki uprawnień: ten przykład sprawdza tylko tryb wsparcia.
  routes: contractConfig(contractCore).routes.map((route) => ({
    ...route,
    skipPermissionCheck: true,
    skipProductAccessCheck: true,
  })),
});

describe("createFakeCore — wejście operatora (ADR-0119)", () => {
  let core: FakeCore;
  let clock: Date;

  beforeEach(async () => {
    clock = new Date("2026-12-23T10:00:00.000Z");
    core = await createCore(() => clock);
  });

  function company(name: string, domain: string) {
    const org = core.organization({ name, domain });
    org.grantEntitlement("timotime");
    org.grantEntitlement("kivotasks");
    const owner = org.addEmployee({ firstName: "Anna", lastName: "Nowak", isOwner: true, products: ["timotime"] });
    return { org, owner };
  }

  const AUTHORIZE = new URL(`${ISSUER}/api/auth/oauth2/authorize`);
  const VERIFIER = "weryfikator-do-testow";

  async function exchange(entryId: string, clientId = CLIENT.client_id) {
    const url = new URL(AUTHORIZE);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${APP}/api/auth/callback`,
      code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
      resource: APP,
      scope: "openid offline_access",
      state: "stan",
    }).toString();
    const back = new URL(core.approveSupportSignIn(entryId, url.toString()));
    return token({
      grant_type: "authorization_code",
      code: back.searchParams.get("code") ?? "",
      code_verifier: VERIFIER,
      redirect_uri: `${APP}/api/auth/callback`,
      client_id: clientId,
      client_secret: `sekret-${clientId.replace("-web", "")}`,
    });
  }

  async function token(form: Record<string, string>) {
    const response = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      body: new URLSearchParams(form),
    });
    return { status: response.status, body: (await response.json()) as Record<string, string> };
  }
  const refresh = (refreshToken: string) =>
    token({ grant_type: "refresh_token", refresh_token: refreshToken, ...CLIENT });
  const ended = { status: 400, body: { error: "invalid_grant", error_description: "support_access_ended" } };

  it("migawka ma tylko uprawnienia z `support` w całej firmie, do końca zgody i tylko w tej aplikacji", async () => {
    const { org } = company("Acme", "acme.test");
    const manifest = [
      { key: "timotime.entries.read", description: "Oglądanie wpisów", support: true },
      { key: "timotime.entries.write", description: "Zmiana wpisów" },
    ];
    const path = "/core/v1/products/timotime/permissions";
    expect((await machineCall(core, CORE_PERMISSIONS_REGISTER_SCOPE, "PUT", path, manifest)).status).toBe(200);
    const grant = core.grantSupportAccess(org.id, { products: ["timotime"], durationHours: 2 });
    const entry = core.enterSupport(grant.id, { product: "timotime" });

    const snapshot = core.buildPermissionSnapshot("timotime", org.id, entry.id);
    expect(snapshot).toMatchObject({ accountId: entry.id, isOwner: false, authzRevision: 0, products: ["timotime"] });
    expect(snapshot.grants).toEqual([
      { permission: "timotime.entries.read", scope: { type: "ORGANIZATION" }, validUntil: grant.expiresAt },
    ]);
    expect(can(snapshot, "timotime.entries.read", undefined, { now: clock })).toBe(true);
    expect(can(snapshot, "timotime.entries.write", undefined, { now: clock })).toBe(false);
    expect(core.buildPermissionSnapshot("kivotasks", org.id, entry.id)).toMatchObject({ products: [], grants: [] });

    clock = new Date(clock.getTime() + 2 * HOUR);
    expect(core.buildPermissionSnapshot("timotime", org.id, entry.id)).toMatchObject({ products: [], grants: [] });
  });

  it("tokeny dostaje tylko aplikacja z wejścia i tylko dopóki zgoda działa", async () => {
    const { org } = company("Acme", "acme.test");
    const grant = core.grantSupportAccess(org.id, { products: ["timotime", "kivotasks"] });
    const entry = core.enterSupport(grant.id, { product: "timotime" });

    expect(await exchange(entry.id, "kivotasks-web")).toEqual(ended);
    const signedIn = await exchange(entry.id);
    expect(signedIn.status).toBe(200);
    const refreshed = await refresh(signedIn.body.refresh_token ?? "");
    expect(refreshed.status).toBe(200);
    // Token odświeżania jest jednorazowy.
    expect(await refresh(signedIn.body.refresh_token ?? "")).toMatchObject({ body: { error: "invalid_grant" } });

    core.revokeSupportAccess(grant.id);
    expect(await refresh(refreshed.body.refresh_token ?? "")).toEqual(ended);
    expect(await exchange(entry.id)).toEqual(ended);
  });

  it("na logowanie po wejściu jest 5 minut", async () => {
    const { org } = company("Acme", "acme.test");
    const grant = core.grantSupportAccess(org.id, { products: ["timotime"] });
    const entry = core.enterSupport(grant.id, { product: "timotime" });
    clock = new Date(clock.getTime() + 5 * 60_000 + 1);
    expect(await exchange(entry.id)).toEqual(ended);
  });

  it("nie wpuszcza bez działającej zgody ani do aplikacji spoza zgody", () => {
    const { org } = company("Acme", "acme.test");
    const grant = core.grantSupportAccess(org.id, { products: ["timotime"] });
    expect(() => core.enterSupport(grant.id, { product: "kivotasks" })).toThrow("nie obejmuje");
    core.revokeSupportAccess(grant.id);
    expect(() => core.enterSupport(grant.id, { product: "timotime" })).toThrow("nie działa");
    expect(() => core.grantSupportAccess(org.id, { products: ["hirahr"] })).toThrow();
  });

  it("wpis z identyfikatorem wejścia jest wpisem operatora, ale tylko w jego firmie", async () => {
    const acme = company("Acme", "acme.test");
    const beta = company("Beta", "beta.test");
    const grant = core.grantSupportAccess(acme.org.id, { products: ["timotime"] });
    const entry = core.enterSupport(grant.id, { product: "timotime" });
    const write = (organizationId: string, actorAccountId: string) =>
      machineCall(core, CORE_AUDIT_WRITE_SCOPE, "POST", `/core/v1/organizations/${organizationId}/audit-log`, {
        action: "timotime.support.viewed",
        resourceType: "support_view",
        resourceId: "/api/v1/entries",
        actorAccountId,
      });

    expect((await write(acme.org.id, entry.id)).status).toBe(201);
    expect((await write(beta.org.id, entry.id)).status).toBe(422);
    expect((await write(acme.org.id, acme.owner.accountId)).status).toBe(201);
    const [operator, person] = core.auditEntries();
    expect(operator).toMatchObject({
      actorType: "OPERATOR",
      actorAccountId: null,
      actorOperatorId: entry.operatorId,
      supportAccessGrantId: grant.id,
    });
    expect(person).toMatchObject({ actorType: "PRODUCT", actorAccountId: acme.owner.accountId });
    expect(person).not.toHaveProperty("supportAccessGrantId");
  });
});
