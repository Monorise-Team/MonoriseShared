import { beforeEach, describe, expect, it } from "vitest";
import {
  createTokenVerifier,
  SUPPORT_ACCESS_ENDED,
  SupportModeError,
  type SupportModeOptions,
  type SupportViewEntry,
} from "../src/index.js";
import { createWebAuth, memorySessionStore, type WebAuth } from "../src/next.js";
import {
  APP,
  CLIENT_ID,
  CLIENT_SECRET,
  CORE_API,
  createFakeCore,
  EMPLOYEE_ID,
  ISSUER,
  OPERATOR_ID,
  ORGANIZATION_ID,
  RESOURCE,
  SECRET,
  SUPPORT_ENTRY_ID,
  SUPPORT_GRANT_ID,
  type FakeCore,
} from "./fake-core.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const JAN = "01936f4e-b444-7c3d-9e2f-0a1b2c3d4e04";

const ROUTES = [
  { method: "GET", path: "/api/v1/me", summary: "Zalogowana osoba" },
  { method: "GET", path: "/api/v1/entries", summary: "Wpisy czasu" },
  { method: "POST", path: "/api/v1/entries", summary: "Nowy wpis czasu" },
  { method: "GET", path: "/api/v1/team/{employeeId}/months/{month}", summary: "Miesiąc osoby z zespołu" },
  { method: "GET", path: "/api/v1/entries/{entryId}", summary: "Wpis czasu" },
  { method: "GET", path: "/api/v1/entries/archived", summary: "Archiwum wpisów" },
  { method: "POST", path: "/api/v1/exports", summary: "Eksport" },
];

let core: FakeCore;
let clock: number;
let entries: SupportViewEntry[];
let journalDown: boolean;
let store: ReturnType<typeof memorySessionStore>;

const supportOptions = (): SupportModeOptions => ({
  product: "avenmail",
  routes: ROUTES,
  skip: ["/api/v1/me"],
  record: async (entry) => {
    if (journalDown) throw new Error("dziennik nie działa");
    entries.push(entry);
  },
});

function setup(
  support: SupportModeOptions | undefined = supportOptions(),
  mode: "store" | "cookie" = "store",
): WebAuth {
  const base = {
    issuer: ISSUER,
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    appUrl: APP,
    resources: [RESOURCE, CORE_API] as [string, string],
    secret: SECRET,
    keys: core.keys,
    fetch: core.fetch,
    now: () => clock,
    support,
  };
  return mode === "store" ? createWebAuth({ ...base, store }) : createWebAuth({ ...base, session: { mode: "cookie" } });
}

beforeEach(async () => {
  core = await createFakeCore();
  store = memorySessionStore();
  clock = Date.now();
  entries = [];
  journalDown = false;
  core.state.supportUntil = clock + 48 * HOUR;
});

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0] ?? "")
    .filter((pair) => !pair.endsWith("="))
    .join("; ");

async function signIn(auth: WebAuth) {
  const start = await auth.signIn(new Request(`${APP}/api/auth/sign-in`));
  const back = core.approve(start.headers.get("location") ?? "");
  const done = await auth.callback(new Request(back, { headers: { cookie: cookiesOf(start) } }));
  return { location: done.headers.get("location") ?? "", cookie: cookiesOf(done) };
}

const ask = (cookie: string, path: string, init: RequestInit = {}) =>
  new Request(`${APP}${path}`, { ...init, headers: { cookie, origin: APP, ...(init.headers as object) } });

describe("tryb wsparcia (ADR-0119)", () => {
  it("bez opcji `support` logowanie operatora kończy się błędem", async () => {
    const auth = createWebAuth({
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      appUrl: APP,
      resources: [RESOURCE],
      secret: SECRET,
      store,
      keys: core.keys,
      fetch: core.fetch,
    });
    const { location, cookie } = await signIn(auth);
    expect(location).toBe(`${APP}/?auth_error=failed`);
    expect(cookie).toBe("");
    expect(store.size).toBe(0);
  });

  it("daje operatorowi kontekst ze zgodą, bez pracownika firmy", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    const { context, session, via } = await auth.authenticate(ask(cookie, "/api/v1/entries"));
    expect(via).toBe("session");
    expect(context).toMatchObject({
      accountId: SUPPORT_ENTRY_ID,
      organizationId: ORGANIZATION_ID,
      employeeId: SUPPORT_ENTRY_ID,
      mfa: true,
      support: { grantId: SUPPORT_GRANT_ID, operatorId: OPERATOR_ID },
    });
    expect(session?.support?.expiresAt.getTime()).toBe(Math.floor(core.state.supportUntil! / 1000) * 1000);
    expect(session?.profile).toEqual({ email: null, name: "Zespół Monorise" });
  });

  it("zwykła osoba nie ma pola `support`, a jej odczyt nie trafia do dziennika wsparcia", async () => {
    core.state.supportUntil = null;
    const auth = setup();
    const { cookie } = await signIn(auth);
    const { context, session } = await auth.authenticate(ask(cookie, "/api/v1/entries", { method: "POST" }));
    expect(context.employeeId).toBe(EMPLOYEE_ID);
    expect("support" in context).toBe(false);
    expect("support" in session!).toBe(false);
    expect(entries).toEqual([]);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS"])("nie przepuszcza %s", async (method) => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    const request = ask(cookie, "/api/v1/entries", { method });
    await expect(auth.authenticate(request)).rejects.toBeInstanceOf(SupportModeError);
    let called = false;
    const response = await auth.withAuth(ask(cookie, "/api/v1/entries", { method }), () => {
      called = true;
      return new Response("zapisane");
    });
    expect(called).toBe(false);
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
    expect(entries).toEqual([]);
  });

  it("nie przepuszcza trasy spoza katalogu ani takiej, która jest tylko do zapisu", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    for (const path of ["/api/integrations/callback", "/api/v1/exports", "/api/v1/entries/a/b"]) {
      await expect(auth.authenticate(ask(cookie, path))).rejects.toBeInstanceOf(SupportModeError);
    }
    expect(entries).toEqual([]);
  });

  it("zapisuje widok z osobą i miesiącem, a wpisanego tekstu nie", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    await auth.authenticate(
      ask(cookie, `/api/v1/team/${JAN}/months/2026-11?from=2026-11-01&q=Nowak&cursor=${JAN}&view=2026`),
    );
    expect(entries).toEqual([
      {
        organizationId: ORGANIZATION_ID,
        action: "avenmail.support.viewed",
        resourceType: "support_view",
        resourceId: "/api/v1/team/{employeeId}/months/{month}",
        actorAccountId: SUPPORT_ENTRY_ID,
        metadata: { view: "Miesiąc osoby z zespołu", employeeId: JAN, month: "2026-11", from: "2026-11-01" },
      },
    ]);
  });

  it("wybiera trasę bez parametru przed trasą z parametrem i pomija ścieżki z `skip`", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    await auth.authenticate(ask(cookie, "/api/v1/entries/archived", { method: "HEAD" }));
    await auth.authenticate(ask(cookie, "/api/v1/me"));
    expect(entries.map((entry) => entry.metadata.view)).toEqual(["Archiwum wpisów"]);
  });

  it("ten sam widok zapisuje raz na 15 minut, a widok innej osoby osobno", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    const view = (id: string) => auth.authenticate(ask(cookie, `/api/v1/team/${id}/months/2026-11`));
    await Promise.all([view(JAN), view(JAN)]);
    await view(EMPLOYEE_ID);
    expect(entries).toHaveLength(2);
    clock += 14 * MINUTE;
    await view(JAN);
    expect(entries).toHaveLength(2);
    clock += MINUTE;
    await view(JAN);
    expect(entries).toHaveLength(3);
  });

  it("bez wpisu w dzienniku nie oddaje danych i próbuje ponownie przy następnym żądaniu", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    journalDown = true;
    const handler = () => new Response("dane firmy");
    const refused = await auth.withAuth(ask(cookie, "/api/v1/entries"), handler);
    expect(refused.status).toBe(503);
    expect(await refused.text()).not.toContain("dane firmy");
    journalDown = false;
    expect((await auth.withAuth(ask(cookie, "/api/v1/entries"), handler)).status).toBe(200);
    expect(entries).toHaveLength(1);
  });

  it("nie oddaje sesji wsparcia przez `getSession`, bo te funkcje nie prowadzą dziennika", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    expect(await auth.getSession(ask(cookie, "/"))).toBeNull();
    expect(await auth.getSessionFromCookie(cookie.split("=")[1])).toBeNull();
  });

  it("odrzuca token wsparcia w nagłówku Authorization i poza sesją przeglądarki", async () => {
    const auth = setup();
    const token = await core.token();
    const request = new Request(`${APP}/api/v1/entries`, { headers: { authorization: `Bearer ${token}` } });
    await expect(auth.authenticate(request)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    const verify = createTokenVerifier({ issuer: ISSUER, audience: RESOURCE, keys: core.keys });
    await expect(verify(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    // Token z polami wsparcia i pracownikiem naraz nie przejdzie jako token pracownika.
    const mixed = await core.token({ claims: { employee_id: EMPLOYEE_ID } });
    await expect(verify(mixed)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it.each([
    ["bez operatora", { act: undefined }],
    ["bez końca zgody", { support_exp: undefined }],
    ["z pracownikiem firmy", { employee_id: EMPLOYEE_ID }],
    ["bez drugiego składnika", { mfa: false }],
  ])("nie zakłada sesji z tokenem wsparcia %s", async (_name, claims) => {
    const auth = setup();
    const original = core.fetch;
    const token = await core.token({ claims });
    const broken = createWebAuth({
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      appUrl: APP,
      resources: [RESOURCE],
      secret: SECRET,
      store,
      keys: core.keys,
      support: supportOptions(),
      fetch: async (input, init) => {
        const response = await original(input, init);
        if (!String(input).endsWith("/token")) return response;
        return Response.json({ ...((await response.json()) as object), access_token: token });
      },
    });
    expect((await signIn(auth)).location).toBe(`${APP}/`);
    expect((await signIn(broken)).location).toBe(`${APP}/?auth_error=failed`);
  });

  it.each(["store", "cookie"] as const)("kończy sesję razem ze zgodą (tryb %s)", async (mode) => {
    core.state.supportUntil = clock + HOUR;
    const auth = setup(supportOptions(), mode);
    const { cookie } = await signIn(auth);
    const { session } = await auth.authenticate(ask(cookie, "/api/v1/entries"));
    expect(session?.expiresAt.getTime()).toBeLessThanOrEqual(clock + HOUR);
    clock += HOUR;
    await expect(auth.authenticate(ask(cookie, "/api/v1/entries"))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("po odwołaniu zgody kończy sesję przy najbliższym odświeżeniu, bez powtórki", async () => {
    const auth = setup();
    const { cookie } = await signIn(auth);
    core.state.refreshError = { error: "invalid_grant", description: SUPPORT_ACCESS_ENDED };
    clock += 5 * MINUTE;
    await expect(auth.authenticate(ask(cookie, "/api/v1/entries"))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(core.calls.refresh).toBe(1);
    expect(store.size).toBe(0);
    expect(entries).toEqual([]);
  });

  it("odmowa w trybie ciasteczka odsyła świeże ciasteczko, więc sesja działa dalej", async () => {
    const auth = setup(supportOptions(), "cookie");
    const { cookie } = await signIn(auth);
    clock += 5 * MINUTE;
    const refused = await auth.withAuth(ask(cookie, "/api/v1/entries", { method: "POST" }), () => new Response("ok"));
    expect(refused.status).toBe(403);
    const fresh = cookiesOf(refused);
    expect(fresh).toContain("__Host-monorise-session=");
    expect((await setup(supportOptions(), "cookie").authenticate(ask(fresh, "/api/v1/entries"))).via).toBe("session");
  });

  it("sesja wsparcia przestaje działać, gdy produkt wyłączy ten tryb", async () => {
    const { cookie } = await signIn(setup());
    const without = createWebAuth({
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      appUrl: APP,
      resources: [RESOURCE],
      secret: SECRET,
      store,
      keys: core.keys,
      fetch: core.fetch,
    });
    await expect(without.authenticate(ask(cookie, "/api/v1/entries"))).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    expect(store.size).toBe(0);
  });

  it("nie pozwala wystartować ze złą konfiguracją", () => {
    expect(() => setup({ ...supportOptions(), product: "Aven Mail" })).toThrow("support.product");
    expect(() => setup({ ...supportOptions(), skip: ["/api/v1/nieznana"] })).toThrow("support.skip");
    expect(() => setup({ ...supportOptions(), repeatAfterSeconds: -1 })).toThrow("repeatAfterSeconds");
  });
});
