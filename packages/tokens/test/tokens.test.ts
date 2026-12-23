import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  accentVariables,
  avatarColor,
  density,
  densityNames,
  fontScale,
  fontScaleNames,
  initials,
  middleTextTertiary,
  productSlugs,
  productThemes,
  resolveColors,
  resolveEffect,
  semantic,
  themeNames,
  themes,
  zIndex,
} from "../src/index.js";

const RGBA = /^rgba?\(\d+, \d+, \d+(, [\d.]+)?\)$|^#[0-9a-f]{6}$/i;

function luminance(hex: string): number {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(hex.replace("#", "").slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe("tokens", () => {
  it("oba tryby mają te same nazwy kolorów", () => {
    expect(Object.keys(semantic.dark).sort()).toEqual(Object.keys(semantic.light).sort());
  });

  it.each(themeNames.flatMap((theme) => (["light", "dark"] as const).map((mode) => [theme, mode] as const)))(
    "%s w trybie %s rozwiązuje się do konkretnych kolorów",
    (theme, mode) => {
      const colors = resolveColors(mode, theme);
      for (const [name, value] of Object.entries(colors)) {
        expect(value, name).not.toContain("var(");
        expect(value, name).not.toContain("color-mix");
        expect(value, name).toMatch(RGBA);
      }
      expect(colors["accent-strong"]).toBe(themes[theme].accent[mode].accentStrong);
      expect(colors["sidebar-active"]).toBe(themes[theme].accent[mode].accent);
      expect(colors["sidebar-hover"]).toBeTruthy();
    },
  );

  it.each(themeNames.flatMap((theme) => (["light", "dark"] as const).map((mode) => [theme, mode] as const)))(
    "tekst na akcencie %s (%s) ma kontrast co najmniej 4,5:1",
    (theme, mode) => {
      const accent = themes[theme].accent[mode];
      expect(contrast(accent.accent, accent.accentFg)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(["light", "dark"] as const)(
    "biały tekst na czerwonym przycisku (%s) ma kontrast co najmniej 4,5:1",
    (mode) => {
      expect(contrast(semantic[mode]["danger-solid"]!, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("welon tapety na telefonie ma piksele i ciemnieje nad księżycem", () => {
    const veil = resolveEffect("backdrop-veil", "dark", "ruby", { width: 402, height: 874 });
    // Telefon przycina tapetę z boków: środek to 50% szerokości minus 14,5% wysokości
    expect(veil).toContain("circle at 74px 12%");
    expect(veil).toContain("0.45) 175px, transparent 350px");
    expect(resolveEffect("backdrop-veil", "dark", "ruby", { width: 1920, height: 1000 })).toContain("at 787px 12%");
    expect(veil).not.toMatch(/v[hw]|max\(|min\(/);
    // React Native odrzuca cały gradient, gdy zero nie ma jednostki
    expect(veil).not.toMatch(/\) 0,/);
    expect(resolveEffect("backdrop-veil", "light", "ruby")).toContain("rgba(252, 240, 242, 0.3)");
  });

  it("osoba ma ten sam kolor i inicjały w przeglądarce i na telefonie", () => {
    expect(avatarColor("Jan@acme.test")).toBe(avatarColor("jan@acme.test"));
    expect(initials("Jan Kowalski")).toBe("JK");
    expect(initials("anna.nowak@acme.test")).toBe("AN");
  });

  it("wartości kolorów zgadzają się 1:1 z aven-mail", () => {
    expect(themes.emerald.accent.light).toMatchObject({
      accent: "#14b886",
      accentHover: "#047857",
      accentStrong: "#047857",
      accentFg: "#022c22",
      selected: "rgba(20, 184, 134, 0.18)",
    });
    expect(themes.amethyst.accent.light.selected).toBe("rgba(237, 233, 254, 0.65)");
    expect(themes.amethyst.accent.dark.selected).toBe("rgba(46, 16, 101, 0.55)");
    expect(themes.amethyst.accent.dark.link).toBe("#a78bfa");
    expect(semantic.light.warning).toBe("#d97706");
    expect(semantic.light.success).toBe("#059669");
    expect(semantic.light.danger).toBe("#dc2626");
    expect(semantic.dark.danger).toBe("#dc2626");
    expect(middleTextTertiary.dark).toBe("#b9ccd5");
  });

  it("zmienne akcentu mają przedrostek --mr- i zawierają --mr-accent-strong", () => {
    for (const theme of themeNames) {
      for (const mode of ["light", "dark"] as const) {
        const vars = accentVariables(theme, mode);
        expect(vars).toHaveProperty("--mr-accent");
        expect(vars["--mr-accent-strong"]).toBe(themes[theme].accent[mode].accentStrong);
      }
    }
  });

  it("eksportuje skalę z-index, gęstość i skalę tekstu dla Expo i CSS", () => {
    expect(zIndex).toEqual({
      base: 0,
      sticky: 10,
      dropdown: 40,
      overlay: 50,
      modal: 60,
      popover: 70,
      toast: 80,
      tooltip: 90,
    });
    expect(density.compact).toEqual({ rowPaddingX: 12, rowPaddingY: 6, avatarSize: 28 });
    expect(density.default).toEqual({ rowPaddingX: 16, rowPaddingY: 12, avatarSize: 36 });
    expect(density.spacious).toEqual({ rowPaddingX: 16, rowPaddingY: 16, avatarSize: 40 });
    expect(fontScale).toEqual({ small: 0.82, default: 1, large: 1.18, xlarge: 1.36 });
  });

  it("wygenerowany CSS zawiera każdy motyw, kolor, z-index, gęstość i skalę tekstu", () => {
    const css = readFileSync(join(import.meta.dirname, "../dist/tokens.css"), "utf8");
    for (const theme of themeNames) expect(css).toContain(`:root.dark[data-theme="${theme}"]`);
    for (const name of Object.keys(semantic.light)) expect(css).toContain(`--mr-${name}:`);
    expect(css).toContain("--mr-accent-strong:");
    expect(css).toContain("--mr-middle-text-tertiary: #b9ccd5;");
    for (const [layer, level] of Object.entries(zIndex)) {
      expect(css).toContain(`--mr-z-${layer}: ${level};`);
    }
    for (const name of densityNames) {
      expect(css).toContain(`:root[data-density="${name}"]`);
    }
    for (const name of fontScaleNames) {
      expect(css).toContain(`:root[data-font-scale="${name}"]`);
      expect(css).toContain(`font-size: ${Math.round(fontScale[name] * 100)}%;`);
    }
    const tailwind = readFileSync(join(import.meta.dirname, "../dist/tailwind.css"), "utf8");
    for (const name of Object.keys(semantic.light)) expect(tailwind).toContain(`--color-${name}: var(--mr-${name});`);
    expect(tailwind).toContain("--color-accent-strong: var(--mr-accent-strong);");
  });

  it("każdy domyślny motyw produktu w productThemes należy do themeNames", () => {
    expect(productSlugs.length).toBeGreaterThan(0);
    for (const slug of productSlugs) {
      expect(themeNames).toContain(productThemes[slug]);
    }
  });
});
