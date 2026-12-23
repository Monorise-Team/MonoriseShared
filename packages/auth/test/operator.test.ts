import { beforeEach, describe, expect, it } from "vitest";
import { createTokenVerifier } from "../src/index.js";
import { createWebAuth } from "../src/next.js";
import { createOperatorAuth, type OperatorAuth, type OperatorSession } from "../src/operator.js";
import { createOperatorVerifier } from "../src/verifier.js";
import {
  CLIENT_ID,
  CLIENT_SECRET,
  createFakeCore,
  EMPLOYEE_ID,
  ISSUER,
  OPERATOR_ID,
  ORGANIZATION_ID,
  SECRET,
  SUPPORT_GRANT_ID,
  type FakeCore,
} from "./fake-core.js";

const ADMIN_CLIENT = "monorise-admin";
const ADMIN_SECRET = "sekret-panelu-do-testow";
const ADMIN = "https://admin.example.test";
const AUDIENCE = "https://api.example.test/core/admin/v1";
const SESSION = "__Host-monorise-operator";
const HOUR = 60 * 60_000;

let core: FakeCore;
let clock: number;
let auth: OperatorAuth;

beforeEach(async () => {
  clock = Date.now();
  core = await createFakeCore({ now: () => clock, clients: { [ADMIN_CLIENT]: ADMIN_SECRET } });
  core.state.operator = true;
  auth = createOperatorAuth({
    issuer: ISSUER,
    clientId: ADMIN_CLIENT,
    clientSecret: ADMIN_SECRET,
    appUrl: ADMIN,
    audience: AUDIENCE,
    secret: SECRET,
    afterSignOut: "/signed-out",
    errorPath: "/signed-out",
    keys: core.keys,
    fetch: core.fetch,
    now: () => clock,
  });
});

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0]!)
    .filter((pair) => !pair.endsWith("="))
    .join("; ");

/** Pełne logowanie; `previous` to ciasteczko sesji, która trwa jeszcze w tej przeglądarce. */
async function signIn(
  target: Pick<OperatorAuth, "signIn" | "callback"> = auth,
  previous: string | null = null,
): Promise<Response> {
  const start = await target.signIn(new Request(`${ADMIN}/api/auth/sign-in?returnTo=/firmy`));
  const back = core.approve(start.headers.get("location")!);
  const cookie = [cookiesOf(start), previous].filter(Boolean).join("; ");
  return target.callback(new Request(back, { headers: { cookie } }));
}

const request = (cookie: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  new Request(`${ADMIN}/api/companies`, { ...init, headers: { cookie, ...init.headers } });

describe("createOperatorAuth", () => {
  it("signs the operator in without any company and keeps the session for 12 hours at most", async () => {
    const response = await signIn();
    expect(response.headers.get("location")).toBe(`${ADMIN}/firmy`);
    const cookie = cookiesOf(response);
    expect(cookie.startsWith(`${SESSION}=`)).toBe(true);

    const session = (await auth.getSession(request(cookie)))!;
    expect(session.operator).toEqual({ id: OPERATOR_ID, name: "Ola Nowak", email: "ola@monorise.test" });
    expect(session.expiresAt.getTime()).toBe(clock + 12 * HOUR);
    // Pustej firmy z wnętrza biblioteki nie widać na zewnątrz
    expect(Object.keys(session).sort()).toEqual(["accessToken", "expiresAt", "operator", "setCookies"]);
    await expect(session.accessToken()).resolves.toEqual(expect.any(String));

    clock += 12 * HOUR;
    await expect(auth.getSession(request(cookie))).resolves.toBeNull();
  });

  it("accepts only an operator token issued for this application", async () => {
    const refused: [string, () => void][] = [
      ["konto osoby z firmy", () => (core.state.operator = false)],
      [
        "operator w trybie wsparcia",
        () => {
          core.state.operator = false;
          core.state.supportUntil = clock + HOUR;
        },
      ],
    ];
    for (const [name, arrange] of refused) {
      core.state.operator = true;
      core.state.supportUntil = null;
      arrange();
      const response = await signIn();
      expect(response.headers.get("location"), name).toBe(`${ADMIN}/signed-out?auth_error=failed`);
      expect(cookiesOf(response), name).toBe("");
    }
  });

  it.each([
    ["org_id", { org_id: ORGANIZATION_ID }],
    ["employee_id", { employee_id: EMPLOYEE_ID }],
    ["support_grant_id", { support_grant_id: SUPPORT_GRANT_ID }],
    ["act", { act: { sub: OPERATOR_ID } }],
    ["cudze azp", { azp: "timotime-web" }],
    ["brak imienia", { operator_name: " " }],
  ])("refuses an operator token with %s", async (_name, claims) => {
    const verify = createOperatorVerifier({ issuer: ISSUER, audience: AUDIENCE, keys: core.keys }, ADMIN_CLIENT);
    const token = { audience: AUDIENCE, clientId: ADMIN_CLIENT };

    await expect(verify(await core.token(token))).resolves.toMatchObject({ accountId: OPERATOR_ID });
    await expect(verify(await core.token({ ...token, claims }))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("never opens a product session with an operator token", async () => {
    const product = createWebAuth({
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      appUrl: ADMIN,
      resources: [AUDIENCE],
      secret: SECRET,
      session: { mode: "cookie" },
      keys: core.keys,
      fetch: core.fetch,
      now: () => clock,
    });
    const response = await signIn(product);
    expect(response.headers.get("location")).toBe(`${ADMIN}/?auth_error=failed`);

    const verify = createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, keys: core.keys });
    await expect(verify(await core.token({ audience: AUDIENCE }))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("refreshes the token in withAuth and refuses other origins and bearer tokens", async () => {
    const cookie = cookiesOf(await signIn());
    const names: string[] = [];
    const handler = async (session: OperatorSession) => {
      names.push(session.operator.name);
      await session.accessToken();
      return new Response("ok");
    };

    clock += 5 * 60_000;
    const refreshed = await auth.withAuth(request(cookie), handler);
    expect(refreshed.status).toBe(200);
    expect(core.calls.refresh).toBe(1);
    expect(cookiesOf(refreshed)).toMatch(new RegExp(`^${SESSION}=`));

    const post = (origin: string) =>
      auth.withAuth(request(cookiesOf(refreshed), { method: "POST", headers: { origin } }), handler);
    expect((await post("https://zly.example.test")).status).toBe(403);
    expect((await post(ADMIN)).status).toBe(200);

    const bearer = `Bearer ${await core.token({ audience: AUDIENCE, clientId: ADMIN_CLIENT })}`;
    expect((await auth.withAuth(request("", { headers: { authorization: bearer } }), handler)).status).toBe(401);
    expect(names).toEqual(["Ola Nowak", "Ola Nowak"]);
  });

  it("ends the session at once when the operator login ended it", async () => {
    const cookie = cookiesOf(await signIn());
    core.state.refreshError = { error: "invalid_grant", description: "operator_session_ended" };
    clock += 5 * 60_000;

    await expect(auth.getSession(request(cookie))).resolves.toBeNull();
    expect(core.calls.refresh).toBe(1);
  });

  it("signs out of the operator login too and says when that failed", async () => {
    const signOut = (cookie: string, origin = ADMIN) =>
      auth.signOut(new Request(`${ADMIN}/api/auth/sign-out`, { method: "POST", headers: { cookie, origin } }));
    const first = cookiesOf(await signIn());

    expect((await signOut(first, "https://zly.example.test")).status).toBe(403);
    expect(core.calls.endSession).toBe(0);

    const done = await signOut(first);
    expect(done.headers.get("location")).toBe(`${ADMIN}/signed-out`);
    expect(core.calls).toMatchObject({ revoke: 1, endSession: 1 });
    // Ponowne logowanie korzysta z sesji w logowaniu operatorów, więc nie może jej zakończyć
    const second = cookiesOf(await signIn(auth, cookiesOf(await signIn())));
    expect(core.calls.endSession).toBe(1);

    core.state.endSessionFails = true;
    const partial = await signOut(second);
    expect(partial.headers.get("location")).toBe(`${ADMIN}/signed-out?auth_error=sign_out`);
    expect(partial.headers.getSetCookie()[0]).toContain(`${SESSION}=; `);
  });
});
