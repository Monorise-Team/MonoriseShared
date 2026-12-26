// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("style szkła", () => {
  it("mają wersję -webkit- przed standardową, bo inaczej Lightning CSS wyrzuca standardową", () => {
    const declarations = [...styles.matchAll(/^\s*(-webkit-)?backdrop-filter: (.+);$/gm)];
    expect(declarations.length).toBeGreaterThan(10);
    for (let index = 0; index < declarations.length; index += 2) {
      const [prefixed, standard] = [declarations[index], declarations[index + 1]];
      expect([prefixed?.[1], standard?.[1]]).toEqual(["-webkit-", undefined]);
      expect(standard?.[2]).toBe(prefixed?.[2]);
    }
  });
});
