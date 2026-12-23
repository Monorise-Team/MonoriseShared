import { createHash, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const openAuthSessionAsync = vi.hoisted(() => vi.fn());
const items = vi.hoisted(() => new Map<string, { value: string; options: unknown }>());
const vault = vi.hoisted(() => ({ broken: false }));

vi.mock("expo-web-browser", () => ({ openAuthSessionAsync }));
vi.mock("expo-linking", () => ({
  createURL: (path: string, { scheme }: { scheme: string }) => `${scheme}://${path}`,
}));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  getRandomValues: (target: Uint8Array) => {
    target.set(randomBytes(target.length));
    return target;
  },
  digest: async (_algorithm: string, data: Uint8Array) =>
    new Uint8Array(createHash("sha256").update(data).digest()).buffer,
}));
vi.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "tylko-ten-telefon",
  getItemAsync: async (key: string) => {
    if (vault.broken) throw new Error("Nie można odszyfrować wpisu");
    return items.get(key)?.value ?? null;
  },
  setItemAsync: async (key: string, value: string, options: unknown) => {
    items.set(key, { value, options });
  },
  deleteItemAsync: async (key: string) => {
    items.delete(key);
  },
}));

const { createExpoSignIn, createSecureTokenStore, SignInCancelledError } = await import("../src/index.js");

const signIn = createExpoSignIn({
  issuer: "https://auth.example.test",
  clientId: "kivotasks-mobile",
  scheme: "kivotasks",
  resources: ["https://kivo.example.test", "https://api.example.test"],
});

beforeEach(() => {
  openAuthSessionAsync.mockReset();
  items.clear();
  vault.broken = false;
});

describe("logowanie w Expo", () => {
  it("otwiera ekran logowania Core w przeglądarce systemowej i czeka na adres aplikacji", async () => {
    openAuthSessionAsync.mockResolvedValue({ type: "cancel" });
    await expect(signIn.signIn()).rejects.toBeInstanceOf(SignInCancelledError);
    const [address, redirect] = openAuthSessionAsync.mock.calls[0] as [string, string];
    expect(redirect).toBe("kivotasks://oauth/callback");
    const url = new URL(address);
    expect(url.origin).toBe("https://auth.example.test");
    expect(url.searchParams.get("client_id")).toBe("kivotasks-mobile");
    expect(url.searchParams.get("redirect_uri")).toBe("kivotasks://oauth/callback");
    // SHA-256 w base64url ma zawsze 43 znaki.
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
  });

  it("nie przyjmuje powrotu z cudzym state", async () => {
    openAuthSessionAsync.mockResolvedValue({
      type: "success",
      url: "kivotasks://oauth/callback?code=kod&state=inny&iss=https%3A%2F%2Fauth.example.test",
    });
    await expect(signIn.signIn()).rejects.toThrow("nie pasuje do tego logowania");
  });
});

describe("sejf telefonu", () => {
  const store = createSecureTokenStore("kivotasks.refresh-token");

  it("trzyma token tylko na tym telefonie i usuwa go przy wylogowaniu", async () => {
    await store.write("odswiezanie");
    expect(items.get("kivotasks.refresh-token")).toEqual({
      value: "odswiezanie",
      options: { keychainAccessible: "tylko-ten-telefon" },
    });
    expect(await store.read()).toBe("odswiezanie");
    await store.write(null);
    expect(await store.read()).toBeNull();
  });

  it("nieczytelny wpis oznacza ponowne logowanie, a nie błąd aplikacji", async () => {
    vault.broken = true;
    expect(await store.read()).toBeNull();
  });
});
