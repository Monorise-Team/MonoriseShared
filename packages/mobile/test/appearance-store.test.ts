import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAppearanceStore } from "../src/appearance-store.js";

const saved = new Map<string, string>();
vi.mock("expo-secure-store", () => ({
  getItem: (key: string) => {
    const value = saved.get(key) ?? null;
    if (value === "nieczytelny") throw new Error("Could not decrypt the value");
    return value;
  },
  setItem: (key: string, value: string) => void saved.set(key, value),
}));

beforeEach(() => saved.clear());

describe("zapamiętany wygląd", () => {
  const defaults = { theme: "ruby", mode: "system" } as const;
  const store = createAppearanceStore("kivotasks.appearance", defaults);

  it("przed pierwszym wyborem jest domyślny, a potem ten z ustawień", () => {
    expect(store.read()).toEqual(defaults);
    store.write({ theme: "gold", mode: "dark" });
    expect(store.read()).toEqual({ theme: "gold", mode: "dark" });
  });

  it.each([
    ["nieczytelny", defaults],
    ["{", defaults],
    ["null", defaults],
    ['{"theme":"nieznany","mode":"dark"}', { theme: "ruby", mode: "dark" }],
  ])("wpis %s nie psuje aplikacji", (value, expected) => {
    saved.set("kivotasks.appearance", value);
    expect(store.read()).toEqual(expected);
  });
});
