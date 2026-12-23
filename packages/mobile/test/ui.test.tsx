import { AuthError, SignInCancelledError } from "@monorise-team/auth/app";
import { modes, themeNames } from "@monorise-team/tokens";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, mobileTheme, MobileThemeProvider, SignInCard } from "../src/ui.js";

afterEach(cleanup);

const show = (children: ReactNode) =>
  render(
    <MobileThemeProvider theme="ruby" mode="dark">
      {children}
    </MobileThemeProvider>,
  );

/** Kolor `#rrggbb`, `rgb(...)` albo `rgba(...)` jako składowe 0–255 i krycie. */
function parse(color: string): [number, number, number, number] {
  if (color.startsWith("#")) {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [number, number, number];
    return [r, g, b, 1];
  }
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a];
}

/** Kolor po nałożeniu na nieprzezroczyste tło. */
function over(color: string, background: [number, number, number]): [number, number, number] {
  const [r, g, b, a] = parse(color);
  return [r * a + background[0] * (1 - a), g * a + background[1] * (1 - a), b * a + background[2] * (1 - a)];
}

/** Kontrast dwóch kolorów według WCAG 2.2. */
function contrast(first: [number, number, number], second: [number, number, number]): number {
  const [light, dark] = [first, second]
    .map((color) => {
      const [r, g, b] = color.map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe("motyw telefonu", () => {
  it.each(themeNames.flatMap((name) => modes.map((mode) => [name, mode] as const)))(
    "%s (%s): teksty czytelne na ekranie i na karcie",
    (name, mode) => {
      const { colors } = mobileTheme(name, mode);
      const [r, g, b, alpha] = parse(colors.screen);
      expect(alpha).toBe(1);
      const background: [number, number, number] = [r, g, b];
      const card = over(colors.card, background);
      for (const surface of [background, card]) {
        for (const text of [colors.text, colors.textSecondary, colors.textMuted, colors.dangerText]) {
          expect(contrast(over(text, surface), surface)).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(over(colors.onDanger, background), over(colors.danger, background))).toBeGreaterThanOrEqual(4.5);
      const control = over(colors.control, card);
      expect(contrast(over(colors.text, control), control)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe("przycisk", () => {
  it("nie reaguje, gdy trwa praca, i mówi o tym czytnikowi ekranu", () => {
    const onPress = vi.fn();
    show(<Button label="Zapisz" busy onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Zapisz" });
    fireEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("ekran logowania", () => {
  const start = () => fireEvent.click(screen.getByRole("button", { name: "Zaloguj się kontem Monorise" }));

  it("po zamknięciu przeglądarki wraca bez komunikatu o błędzie", async () => {
    const onSignIn = vi.fn(() => Promise.reject(new SignInCancelledError()));
    show(<SignInCard product="KivoTasks" onSignIn={onSignIn} />);
    expect(screen.getByRole("heading", { name: "Zaloguj się do KivoTasks" })).toBeTruthy();
    start();
    await waitFor(() => expect(screen.getByRole("button", { name: "Zaloguj się kontem Monorise" })).toBeTruthy());
    expect(onSignIn).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["odmowie Core", new AuthError("UNAUTHENTICATED", "Odpowiedź logowania nie pochodzi z Monorise."), "nie pochodzi"],
    ["braku sieci", new TypeError("Network request failed"), "Brak połączenia z Monorise"],
  ])("mówi o %s prostym zdaniem", async (_name, error, text) => {
    show(<SignInCard product="KivoTasks" onSignIn={() => Promise.reject(error)} />);
    start();
    expect((await screen.findByRole("alert")).textContent).toContain(text);
  });
});
