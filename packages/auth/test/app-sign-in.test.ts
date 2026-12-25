import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAppSession, createAppSignIn, SessionExpiredError, SignInCancelledError } from "../src/app.js";
import { CORE_API, createFakeCore, ISSUER, RESOURCE } from "./fake-core.js";

const CLIENT_ID = "avenmail-mobile";
const REDIRECT = "avenmail://oauth/callback";

type Core = Awaited<ReturnType<typeof createFakeCore>>;

async function setup(back: (url: string, core: Core) => string | null = (url, core) => core.approve(url)) {
  const core = await createFakeCore({ clients: { [CLIENT_ID]: "" } });
  const opened: URL[] = [];
  const signIn = createAppSignIn({
    issuer: ISSUER,
    clientId: CLIENT_ID,
    redirectUri: REDIRECT,
    resources: [RESOURCE, CORE_API],
    fetch: core.fetch,
    platform: {
      openSignIn: async (url) => {
        opened.push(new URL(url));
        return back(url, core);
      },
      randomBytes: (size) => new Uint8Array(randomBytes(size)),
      sha256: async (data) => new Uint8Array(createHash("sha256").update(data).digest()),
    },
  });
  return { core, opened, signIn };
}

const change = (url: string, edit: (query: URLSearchParams) => void) => {
  const result = new URL(url);
  edit(result.searchParams);
  return result.toString();
};

describe("logowanie aplikacji na telefon", () => {
  it("loguje przez Core z PKCE i pobiera osobne tokeny dla API produktu i Core API", async () => {
    const { core, opened, signIn } = await setup();
    let saved: string | null = null;
    const session = createAppSession(signIn, {
      read: async () => saved,
      write: async (value) => {
        saved = value;
      },
    });
    await session.signIn();
    const main = await session.accessToken();
    const coreToken = await session.accessToken(CORE_API);
    expect(main).toEqual(expect.any(String));
    expect(coreToken).toEqual(expect.any(String));
    expect(coreToken).not.toBe(main);
    expect(core.calls).toMatchObject({ token: 1, refresh: 1 });

    const query = opened[0]?.searchParams;
    expect(query?.getAll("resource")).toEqual([RESOURCE, CORE_API]);
    expect(query?.get("code_challenge_method")).toBe("S256");
    expect(query?.get("redirect_uri")).toBe(REDIRECT);
    // Przeglądarka telefonu pamięta poprzednią osobę, więc zawsze pytamy o konto.
    expect(query?.get("prompt")).toBe("select_account");

    await session.signOut();
    await expect.poll(() => core.calls.revoke).toBe(1);
  });

  it("z kodem QR z komputera otwiera logowanie z kodem po # i loguje jak zwykle", async () => {
    const { core, opened, signIn } = await setup();
    const code = "a-B_9".repeat(9).slice(0, 43);
    const tokens = await signIn.signIn({ qrCode: `${ISSUER}/qr#${code}` });
    expect(tokens.accessToken).toEqual(expect.any(String));
    expect(core.calls.token).toBe(1);

    const url = opened[0]!;
    // Część po # nie idzie na serwer, więc kod nie trafi do logów.
    expect(url.hash).toBe(`#qr=${code}`);
    expect(url.search).not.toContain(code);
    // Konto wskazuje komputer, a `login` nie pozwala wejść bez pytania na konto zapamiętane w telefonie.
    expect(url.searchParams.get("prompt")).toBe("login");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it.each([
    ["zwykłego kodu QR", "https://acme.example.test/menu"],
    ["kodu z podobnej domeny", `${ISSUER}.zly.example.test/qr#${"a".repeat(43)}`],
    ["kodu z innego środowiska", `https://auth.inne.example.test/qr#${"a".repeat(43)}`],
    ["samego kodu bez adresu", "a".repeat(43)],
    ["za krótkiego kodu", `${ISSUER}/qr#${"a".repeat(42)}`],
    ["kodu z dopisanym parametrem", `${ISSUER}/qr#${"a".repeat(43)}&prompt=none`],
    ["pustej treści", ""],
  ])("nie otwiera logowania dla %s", async (_name, qrCode) => {
    const { opened, signIn } = await setup();
    await expect(signIn.signIn({ qrCode })).rejects.toThrow("To nie jest kod logowania Monorise");
    expect(opened).toHaveLength(0);
  });

  it("każde logowanie ma nowy state, nonce i skrót PKCE", async () => {
    const { opened, signIn } = await setup();
    await signIn.signIn();
    await signIn.signIn();
    for (const name of ["state", "nonce", "code_challenge"]) {
      const [first, second] = opened.map((url) => url.searchParams.get(name));
      expect(first).toHaveLength(43);
      expect(first).not.toBe(second);
    }
  });

  it.each([
    ["zamknięte okno", () => null],
    [
      "odmowę na ekranie logowania",
      (url: string, core: Core) =>
        change(core.approve(url), (query) => {
          query.delete("code");
          query.set("error", "access_denied");
        }),
    ],
  ])("rozpoznaje %s jako przerwane logowanie", async (_name, back) => {
    const { core, signIn } = await setup(back);
    await expect(signIn.signIn()).rejects.toBeInstanceOf(SignInCancelledError);
    expect(core.calls.token).toBe(0);
  });

  it.each([
    ["cudzy state", (url: string, core: Core) => core.approve(url, { state: "inny" }), "nie pasuje do tego logowania"],
    [
      "innego wystawcę",
      (url: string, core: Core) => core.approve(url, { iss: "https://zly.example.test" }),
      "nie pochodzi z Monorise",
    ],
    [
      "obcy adres powrotu",
      (url: string, core: Core) => core.approve(url).replace("avenmail://", "inna://"),
      "nieznany adres",
    ],
    [
      "podobny adres powrotu",
      (url: string, core: Core) => core.approve(url).replace("/callback", "/callback-inny"),
      "nieznany adres",
    ],
    [
      "błąd bez kodu",
      (url: string, core: Core) =>
        change(core.approve(url), (query) => {
          query.delete("code");
          query.set("error", "server_error");
        }),
      "Nie udało się zalogować",
    ],
  ])("odrzuca %s, zanim wymieni kod", async (_name, back, message) => {
    const { core, signIn } = await setup(back);
    await expect(signIn.signIn()).rejects.toThrow(message);
    expect(core.calls.token).toBe(0);
  });

  it("odrzuca tokeny z innym nonce i od razu je unieważnia", async () => {
    // Core widzi inny nonce niż aplikacja, czyli kod pochodzi z cudzego logowania.
    const { core, signIn } = await setup((url, fake) =>
      fake.approve(change(url, (query) => query.set("nonce", "z-innego-logowania"))),
    );
    await expect(signIn.signIn()).rejects.toThrow("Tokeny nie pasują");
    expect(core.calls.revoke).toBe(1);
  });

  it("odróżnia koniec sesji od chwilowej awarii Core", async () => {
    const { core, signIn } = await setup();
    const { refreshToken } = await signIn.signIn();
    core.state.refreshError = { error: "server_error", status: 503 };
    await expect(signIn.refresh(refreshToken)).rejects.not.toBeInstanceOf(SessionExpiredError);
    core.state.refreshError = null;
    core.state.down = true;
    await expect(signIn.refresh(refreshToken)).rejects.toThrow("fetch failed");
    core.state.down = false;
    core.state.accountDeactivated = true;
    await expect(signIn.refresh(refreshToken)).rejects.toBeInstanceOf(SessionExpiredError);
  });
});
