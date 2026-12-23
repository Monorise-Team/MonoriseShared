import { describe, expect, it } from "vitest";
import { createAppSession, SessionExpiredError, type AppTokens, type SignInProvider } from "../src/app.js";

const MINUTE = 60_000;
const CORE_API = "https://api.example.test";

function setup(options: { stored?: string } = {}) {
  let clock = 1_000_000;
  let saved: string | null = options.stored ?? null;
  let signIns = 0;
  let writeError: Error | null = null;
  let answer: () => Promise<void> = () => Promise.resolve();
  const refreshes: { refreshToken: string; resource: string | undefined }[] = [];
  const revoked: string[] = [];
  const changes: boolean[] = [];
  const tokens = (name: string): AppTokens => ({
    accessToken: `dostep-${name}`,
    refreshToken: `odswiezanie-${name}`,
    expiresAt: clock + 5 * MINUTE,
  });
  const provider: SignInProvider = {
    signIn: async () => tokens(`logowanie-${++signIns}`),
    refresh: async (refreshToken, resource) => {
      refreshes.push({ refreshToken, resource });
      const name = `${refreshes.length}${resource ? "-core" : ""}`;
      await answer();
      return tokens(name);
    },
    revoke: async (token) => {
      revoked.push(token);
    },
  };
  const session = createAppSession(
    provider,
    {
      read: async () => saved,
      write: async (value) => {
        if (writeError) throw writeError;
        saved = value;
      },
    },
    () => clock,
  );
  session.subscribe((signedIn) => changes.push(signedIn));
  return {
    session,
    refreshes,
    revoked,
    changes,
    advance: (ms: number) => {
      clock += ms;
    },
    failRefresh: (error: Error) => {
      answer = () => Promise.reject(error);
    },
    /** Wstrzymuje odpowiedź Core, żeby coś zdążyło się wydarzyć w trakcie odświeżania. */
    holdRefresh: () => {
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      answer = () => held;
      return () => release();
    },
    failWrites: (error: Error | null) => {
      writeError = error;
    },
    saved: () => saved,
    unlock: (value: string) => {
      saved = value;
    },
  };
}

describe("sesja aplikacji na telefon", () => {
  it("po zalogowaniu podaje token, a w sejfie zostawia tylko token odświeżania", async () => {
    const { session, saved, changes, refreshes } = setup();
    expect(await session.accessToken()).toBeNull();
    await session.signIn();
    expect(await session.accessToken()).toBe("dostep-logowanie-1");
    expect(saved()).toBe("odswiezanie-logowanie-1");
    expect(changes).toEqual([true]);
    expect(refreshes).toEqual([]);
  });

  it("po ponownym uruchomieniu aplikacji pobiera token dostępu tokenem z sejfu", async () => {
    const { session, saved, refreshes } = setup({ stored: "odswiezanie-z-wczoraj" });
    expect(await session.isSignedIn()).toBe(true);
    expect(await session.accessToken()).toBe("dostep-1");
    expect(refreshes).toEqual([{ refreshToken: "odswiezanie-z-wczoraj", resource: undefined }]);
    expect(saved()).toBe("odswiezanie-1");
  });

  it("gdy sejf był chwilowo niedostępny, sprawdza go ponownie", async () => {
    const { session, unlock } = setup();
    expect(await session.isSignedIn()).toBe(false);
    unlock("odswiezanie-z-wczoraj");
    expect(await session.isSignedIn()).toBe(true);
  });

  it("nowe logowanie unieważnia poprzednią sesję najnowszym tokenem", async () => {
    const { session, advance, holdRefresh, refreshes, revoked, saved } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    const release = holdRefresh();
    const pending = session.accessToken();
    await expect.poll(() => refreshes.length).toBe(1);
    const again = session.signIn();
    release();
    await Promise.all([pending, again]);
    expect(revoked).toEqual(["odswiezanie-1"]);
    expect(saved()).toBe("odswiezanie-logowanie-2");
  });

  it("równoczesne żądania dzielą jedno odświeżenie, a różne API odświeżają się po kolei", async () => {
    const { session, refreshes, advance } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    const answers = await Promise.all([
      session.accessToken(),
      session.accessToken(),
      session.accessToken(CORE_API),
      session.accessToken(CORE_API),
    ]);
    expect(answers).toEqual(["dostep-1", "dostep-1", "dostep-2-core", "dostep-2-core"]);
    // Drugie odświeżenie używa już nowego tokenu, bo powrót starego unieważniłby całą sesję.
    expect(refreshes).toEqual([
      { refreshToken: "odswiezanie-logowanie-1", resource: undefined },
      { refreshToken: "odswiezanie-1", resource: CORE_API },
    ]);
    expect(await session.accessToken(CORE_API)).toBe("dostep-2-core");
  });

  it("gdy Core kończy sesję, wylogowuje i czyści sejf", async () => {
    const { session, advance, failRefresh, saved, changes } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    failRefresh(new SessionExpiredError());
    expect(await session.accessToken()).toBeNull();
    expect(saved()).toBeNull();
    expect(changes).toEqual([true, false]);
  });

  it("przy braku sieci zostawia sesję, żeby spróbować ponownie", async () => {
    const { session, advance, failRefresh, saved } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    failRefresh(new TypeError("Network request failed"));
    await expect(session.accessToken()).rejects.toThrow("Network request failed");
    expect(saved()).toBe("odswiezanie-logowanie-1");
    expect(await session.isSignedIn()).toBe(true);
  });

  it("wylogowanie czyści sejf i unieważnia najnowszy token odświeżania", async () => {
    const { session, saved, revoked, changes } = setup();
    await session.signIn();
    await session.accessToken(CORE_API);
    await session.signOut();
    expect(saved()).toBeNull();
    expect(await session.accessToken()).toBeNull();
    expect(revoked).toEqual(["odswiezanie-1-core"]);
    expect(changes).toEqual([true, false]);
  });

  it("wylogowanie w trakcie odświeżania nie przywraca sesji i unieważnia spóźnione tokeny", async () => {
    const { session, advance, holdRefresh, refreshes, saved, revoked, changes } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    const release = holdRefresh();
    const pending = session.accessToken();
    await expect.poll(() => refreshes.length).toBe(1);
    await session.signOut();
    release();
    expect(await pending).toBeNull();
    expect(await session.isSignedIn()).toBe(false);
    expect(saved()).toBeNull();
    expect(revoked).toEqual(["odswiezanie-logowanie-1", "odswiezanie-1"]);
    expect(changes).toEqual([true, false]);
  });

  it("nieudany zapis w sejfie przy logowaniu nie zostawia sesji na pół", async () => {
    const { session, failWrites, revoked, changes } = setup();
    failWrites(new Error("Sejf niedostępny"));
    await expect(session.signIn()).rejects.toThrow("Sejf niedostępny");
    expect(await session.isSignedIn()).toBe(false);
    expect(revoked).toEqual(["odswiezanie-logowanie-1"]);
    expect(changes).toEqual([]);
  });

  it("nieudany zapis przy odświeżeniu nie przerywa pracy", async () => {
    const { session, advance, failWrites } = setup();
    await session.signIn();
    advance(6 * MINUTE);
    failWrites(new Error("Sejf niedostępny"));
    expect(await session.accessToken()).toBe("dostep-1");
  });
});
