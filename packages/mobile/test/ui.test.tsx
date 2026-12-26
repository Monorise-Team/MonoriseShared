import { AuthError, SignInCancelledError } from "@monorise-team/auth/app";
import { labelColors, modes, themeNames } from "@monorise-team/tokens";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AppearanceControls,
  Button,
  ListItem,
  mobileTheme,
  MobileThemeProvider,
  NoticeCard,
  OptionItem,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Sheet,
  SignInCard,
  SwitchColumnsHeader,
  SwitchColumnsItem,
  SwitchItem,
  TabBar,
  TextField,
  ToastProvider,
  useToast,
  type ToastOptions,
} from "../src/ui.js";
import { androidBlur } from "../src/glass.js";

// W przeglądarce nie ma przycisków systemu; tu widać, jaki kolor dostają od ekranu.
vi.mock("expo-navigation-bar", () => ({
  NavigationBar: ({ style }: { style: string }) => <i data-testid="navigation-bar">{style}</i>,
}));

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
    "%s (%s): teksty czytelne na karcie",
    (name, mode) => {
      const { colors } = mobileTheme(name, mode);
      const [r, g, b] = parse(colors.screen);
      const card = over(colors.card, [r, g, b]);
      for (const text of [colors.text, colors.textSecondary, colors.textMuted, colors.dangerText, colors.accentText]) {
        expect(contrast(over(text, card), card)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(over(colors.onDanger, card), over(colors.danger, card))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(over(colors.onAccent, card), over(colors.accent, card))).toBeGreaterThanOrEqual(4.5);
      for (const [name, color] of Object.entries(labelColors)) {
        expect(contrast(over(color[mode], card), card), name).toBeGreaterThanOrEqual(4.5);
      }
      expect(colors.sheet).toMatch(/^rgb\(/); // tekst spod arkusza nie prześwituje
      const sheet = over(colors.sheet, card);
      expect(contrast(over(colors.textMuted, sheet), sheet)).toBeGreaterThanOrEqual(4.5);
      const selected = over(colors.selected, card);
      expect(contrast(over(colors.accentText, selected), selected)).toBeGreaterThanOrEqual(3);
    },
  );

  it("bierze rozmycie, cień karty i cień tekstu z tokenów", () => {
    expect(mobileTheme("gold", "dark")).toMatchObject({
      blur: 10,
      saturation: 1.25,
      shadow: "0 10px 30px rgba(0, 0, 0, 0.22)",
      textShadow: { textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
    });
    expect(mobileTheme("gold", "light")).toMatchObject({ blur: 28, saturation: 1.6, textShadow: {} });
  });

  it.each([
    [28, 2.625],
    [10, 2.625],
    [28, 3.5],
  ])("rozmywa na Androidzie tak samo jak CSS: %d punktów przy gęstości %d", (blur, density) => {
    const { intensity, blurReductionFactor } = androidBlur(blur, density);
    // Biblioteka pod `expo-blur` mnoży promień przez 4, a Android liczy z niego odchylenie standardowe.
    const deviation = 0.57735 * (intensity / blurReductionFactor) * 4 + 0.5;
    expect(deviation / density).toBeCloseTo(blur, 3);
    expect(intensity).toBe(1);
  });

  it.each([
    ["dark", "light"],
    ["light", "dark"],
  ] as const)("w trybie %s przyciski systemu na dole są %s", (mode, style) => {
    render(
      <MobileThemeProvider theme="gold" mode={mode}>
        <Screen>{null}</Screen>
      </MobileThemeProvider>,
    );
    expect(screen.getByTestId("navigation-bar").textContent).toBe(style);
  });

  it("bez rozmycia w tokenie nie dzieli przez zero", () => {
    expect(androidBlur(0, 2).blurReductionFactor).toBe(4);
  });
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
    show(<SignInCard product="kivotasks" onSignIn={onSignIn} />);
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
    show(<SignInCard product="kivotasks" onSignIn={() => Promise.reject(error)} />);
    start();
    expect((await screen.findByRole("alert")).textContent).toContain(text);
  });

  it("nie proponuje kodu QR, gdy telefon nie ma skanera", () => {
    show(<SignInCard product="timotime" onSignIn={() => Promise.resolve()} />);
    expect(screen.queryByRole("button", { name: "Zaloguj kodem QR" })).toBeNull();
  });

  it("loguje treścią zeskanowanego kodu, a zamknięty skaner niczego nie zmienia", async () => {
    const onSignIn = vi.fn(() => Promise.resolve());
    const onScanQrCode = vi.fn<() => Promise<string | null>>().mockResolvedValueOnce(null);
    show(<SignInCard product="timotime" onSignIn={onSignIn} onScanQrCode={onScanQrCode} />);
    const scan = () => fireEvent.click(screen.getByRole("button", { name: "Zaloguj kodem QR" }));
    scan();
    await act(async () => undefined);
    expect(onSignIn).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();

    onScanQrCode.mockResolvedValueOnce("https://auth.example.test/qr#kod");
    scan();
    await waitFor(() =>
      expect(onSignIn).toHaveBeenCalledExactlyOnceWith({ qrCode: "https://auth.example.test/qr#kod" }),
    );
  });

  it("nie blokuje przycisków, gdy iPhone nie powie o zsunięciu okna skanera", async () => {
    const onSignIn = vi.fn(() => Promise.resolve());
    const onScanQrCode = vi.fn(() => new Promise<string | null>(() => undefined));
    show(<SignInCard product="timotime" onSignIn={onSignIn} onScanQrCode={onScanQrCode} />);
    fireEvent.click(screen.getByRole("button", { name: "Zaloguj kodem QR" }));
    await act(async () => undefined);
    fireEvent.click(screen.getByRole("button", { name: "Zaloguj kodem QR" }));
    expect(onScanQrCode).toHaveBeenCalledTimes(2);
    start();
    await waitFor(() => expect(onSignIn).toHaveBeenCalledOnce());
  });

  it("pokazuje komunikat skanera, np. bez zgody na aparat", async () => {
    const denied = new AuthError("PERMISSION_DENIED", "Aplikacja nie ma dostępu do aparatu.");
    show(
      <SignInCard product="timotime" onSignIn={() => Promise.resolve()} onScanQrCode={() => Promise.reject(denied)} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Zaloguj kodem QR" }));
    expect((await screen.findByRole("alert")).textContent).toContain("nie ma dostępu do aparatu");
  });
});

describe("ekran", () => {
  it("ma tapetę motywu, której czytnik ekranu nie widzi", () => {
    const { container } = show(
      <Screen>
        <NoticeCard
          product="kivotasks"
          heading="Brak dostępu do KivoTasks"
          person="Jan Kowalski · Acme"
          tone="warning"
          message="Poproś o dostęp osobę, która zarządza firmą."
          actions={[{ label: "Odśwież", onPress: () => undefined }]}
        />
      </Screen>,
    );
    expect(container.innerHTML).toContain("ruby");
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Poproś o dostęp");
    expect(screen.getByRole("button", { name: "Odśwież" })).toBeTruthy();
  });

  it("dolny pasek mówi, która zakładka jest wybrana i ile jest nieprzeczytanych", () => {
    const onChange = vi.fn();
    const icon = () => null;
    show(
      <TabBar
        active="tasks"
        onChange={onChange}
        tabs={[
          { key: "tasks", label: "Zadania", icon },
          { key: "inbox", label: "Skrzynka", icon, count: 120 },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: "Zadania" }).getAttribute("aria-selected")).toBe("true");
    const inbox = screen.getByRole("tab", { name: "Skrzynka, 120" });
    expect(inbox.textContent).toContain("99+");
    fireEvent.click(inbox);
    expect(onChange).toHaveBeenCalledWith("inbox");
  });

  it("wiersz bez akcji nie udaje przycisku", () => {
    show(<ListItem title="Praca" meta="3 min" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("w trakcie zaznaczania wiersz jest polem wyboru", () => {
    const onPress = vi.fn();
    const row = (selected?: boolean) => <ListItem title="Faktura" selected={selected} onPress={onPress} />;
    show(row());
    expect(screen.getByRole("button", { name: "Faktura" }).getAttribute("aria-checked")).toBeNull();
    cleanup();
    show(row(false));
    expect(screen.getByRole("checkbox", { name: "Faktura" }).getAttribute("aria-checked")).toBe("false");
    cleanup();
    show(row(true));
    fireEvent.click(screen.getByRole("checkbox", { name: "Faktura" }));
    expect(screen.getByRole("checkbox", { name: "Faktura" }).getAttribute("aria-checked")).toBe("true");
    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe("krótkie komunikaty", () => {
  function Trigger({ options }: { options: ToastOptions }) {
    const { toast } = useToast();
    return <Button label={`Pokaż: ${options.title}`} onPress={() => toast(options)} />;
  }
  const showToasts = (...all: ToastOptions[]) => {
    show(
      <ToastProvider>
        {all.map((options) => (
          <Trigger key={options.title} options={options} />
        ))}
      </ToastProvider>,
    );
    for (const { title } of all) fireEvent.click(screen.getByRole("button", { name: `Pokaż: ${title}` }));
  };
  const messages = () => screen.queryAllByRole("status").map((item) => item.textContent);

  it("akcja działa raz i zamyka komunikat", async () => {
    const onPress = vi.fn();
    showToasts({ title: "Przeniesiono do Archiwum", action: { label: "Cofnij", onPress } });
    expect(messages()).toEqual(["Przeniesiono do Archiwum"]);
    fireEvent.click(screen.getByRole("button", { name: "Cofnij" }));
    expect(onPress).toHaveBeenCalledOnce();
    await waitFor(() => expect(messages()).toEqual([]));
  });

  it("znika sam, a bez limitu czasu czeka na zamknięcie", async () => {
    showToasts(
      { title: "Zapisano", duration: 20 },
      { title: "Nie wysłano", description: "Brak połączenia.", tone: "danger", duration: Infinity },
    );
    await waitFor(() => expect(messages()).toEqual([]));
    expect(screen.getByRole("alert").textContent).toContain("Brak połączenia.");
    fireEvent.click(screen.getByRole("button", { name: "Zamknij komunikat" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("nowy o tym samym identyfikatorze zastępuje poprzedni", () => {
    showToasts({ title: "Wysyłanie…", id: "send" }, { title: "Zapisano" }, { title: "Wysłano", id: "send" });
    expect(messages()).toEqual(["Zapisano", "Wysłano"]);
  });
});

describe("nagłówek ekranu", () => {
  it("ma powrót i przyciski z nazwami", () => {
    const onBack = vi.fn();
    show(
      <ScreenHeader title="MAG-12" onBack={onBack}>
        <Button label="Zapisz" size="sm" onPress={() => undefined} />
      </ScreenHeader>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Wróć" }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "MAG-12" })).toBeTruthy();
  });
});

describe("pola i wybór", () => {
  it("pole tekstowe ma nazwę i podaje wpisany tekst", () => {
    const onChangeText = vi.fn();
    show(<TextField label="Komentarz" multiline value="" onChangeText={onChangeText} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Komentarz" }), { target: { value: "Gotowe" } });
    expect(onChangeText).toHaveBeenCalledWith("Gotowe");
  });

  it("przełącznik mówi, co jest wybrane", () => {
    const onChange = vi.fn();
    show(
      <SegmentedControl
        label="Filtr skrzynki"
        value="unread"
        onChange={onChange}
        options={[
          { key: "unread", label: "Nieprzeczytane" },
          { key: "all", label: "Wszystkie" },
        ]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Filtr skrzynki" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Nieprzeczytane" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Wszystkie" }));
    expect(onChange).toHaveBeenCalledWith("all");
  });

  it("włącznik działa z całego wiersza, a obowiązkowy nie reaguje", () => {
    const onChange = vi.fn();
    show(
      <>
        <SwitchItem title="Wzmianki" value={false} onChange={onChange} />
        <SwitchItem title="Bezpieczeństwo" badge="Obowiązkowe" value disabled onChange={onChange} />
      </>,
    );
    fireEvent.click(screen.getByRole("switch", { name: "Wzmianki" }));
    fireEvent.click(screen.getByRole("switch", { name: "Bezpieczeństwo. Obowiązkowe" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("w kolumnach każdy włącznik działa osobno i czyta nazwę ustawienia z nazwą kolumny", () => {
    const onChange = vi.fn();
    const columns = [
      { key: "email", label: "E-mail" },
      { key: "phone", label: "Telefon" },
    ] as const;
    show(
      <>
        <SwitchColumnsHeader columns={columns} />
        <SwitchColumnsItem
          title="Wzmianki"
          columns={columns}
          values={{ email: false, phone: true }}
          onChange={onChange}
        />
        <SwitchColumnsItem
          title="Bezpieczeństwo"
          badge="Obowiązkowe"
          columns={columns}
          values={{ email: true, phone: null }}
          disabled
          onChange={onChange}
        />
      </>,
    );
    const names = screen.getAllByRole("switch").map((item) => item.getAttribute("aria-label"));
    expect(names).toEqual(["Wzmianki, E-mail", "Wzmianki, Telefon", "Bezpieczeństwo, E-mail. Obowiązkowe"]);
    fireEvent.click(screen.getByRole("switch", { name: "Wzmianki, Telefon" }));
    fireEvent.click(screen.getByRole("switch", { name: /Bezpieczeństwo/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("phone", false);
  });

  it("arkusz pokazuje wybraną opcję i zamyka się krzyżykiem", () => {
    const onClose = vi.fn();
    const onPick = vi.fn();
    const sheet = (open: boolean) => (
      <Sheet open={open} title="Zmień status" onClose={onClose}>
        <OptionItem label="Do zrobienia" selected onPress={onPick} />
        <OptionItem label="W toku" onPress={onPick} />
      </Sheet>
    );
    show(sheet(false));
    expect(screen.queryByRole("radio")).toBeNull();
    cleanup();
    show(sheet(true));
    expect(screen.getByRole("radio", { name: "Do zrobienia" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "W toku" }));
    expect(onPick).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Zamknij" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("wygląd zmienia motyw i tryb osobno", () => {
    const onChange = vi.fn();
    show(<AppearanceControls appearance={{ theme: "ruby", mode: "system" }} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Ruby" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Gold" }));
    expect(onChange).toHaveBeenLastCalledWith({ theme: "gold", mode: "system" });
    fireEvent.click(screen.getByRole("radio", { name: "Ciemny" }));
    expect(onChange).toHaveBeenLastCalledWith({ theme: "ruby", mode: "dark" });
  });
});
