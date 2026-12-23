import {
  middleTextTertiary,
  resolveColors,
  resolveEffect,
  shape,
  themes,
  type Mode,
  type ThemeName,
} from "@monorise-team/tokens";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme, type TextStyle } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

/** Kolory ekranów na telefonie, wzięte z tych samych tokenów co w przeglądarce (ADR-0091). */
export interface MobileColors {
  /** Kolor pod tapetą, widoczny zanim się wczyta. */
  screen: string;
  /** Szkło karty nad rozmytą tapetą. */
  card: string;
  /** Karta tam, gdzie telefon nie rozmywa tła (Android 11 i starsze). */
  cardOpaque: string;
  cardBorder: string;
  /** Obrys przycisku, pola i komunikatu. */
  border: string;
  /** Tło pola, etykiety i szkieletu wczytywania. */
  control: string;
  /** Tło wybranej pozycji, np. zakładki. */
  selected: string;
  /** Tło dotkniętego wiersza. */
  pressed: string;
  separator: string;
  /** Arkusz od dołu ekranu; nieprzezroczysty, bo pod spodem jest tekst, a nie tapeta. */
  sheet: string;
  /** Przyciemnienie ekranu pod arkuszem. */
  overlay: string;
  /** Gałka włącznika. */
  knob: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  /** Akcent jako tekst albo ikona na karcie. */
  accentText: string;
  onAccent: string;
  /** Tło przycisku, który coś kończy albo usuwa. */
  danger: string;
  onDanger: string;
  /** Tekst błędu na karcie. */
  dangerText: string;
  success: string;
  warning: string;
}

export interface MobileTheme {
  name: ThemeName;
  mode: Mode;
  colors: MobileColors;
  radius: { card: number; row: number; control: number };
  /** Odstęp między kartami i od brzegu ekranu. */
  gap: number;
  /** Rozmycie tła pod kartą w punktach. */
  blur: number;
  /** Nasycenie kolorów pod kartą; 1 to bez zmian. */
  saturation: number;
  /** Cień karty (`boxShadow`). */
  shadow: string;
  /** Cień tekstu na szkle; w trybie jasnym pusty. */
  textShadow: TextStyle;
}

const rgb = (channels: string): string => `rgb(${channels.split(" ").join(", ")})`;

/** Ten sam kolor bez przezroczystości: `rgba(254, 247, 248, 0.97)` → `rgb(254, 247, 248)`. */
const opaque = (value: string): string => value.replace(/^rgba\((.+), [\d.]+\)$/, "rgb($1)");

/** `0 1px 3px rgba(…)` z tokenów jako styl tekstu React Native. */
function textShadowStyle(value: string): TextStyle {
  const parts = /^([\d.]+)(?:px)? ([\d.]+)(?:px)? ([\d.]+)px (rgba?\([^)]+\))/.exec(value);
  if (!parts) return {};
  return {
    textShadowOffset: { width: Number(parts[1]), height: Number(parts[2]) },
    textShadowRadius: Number(parts[3]),
    textShadowColor: parts[4],
  };
}

/** Motyw telefonu dla podanego trybu; poza komponentami, np. dla ikony albo ekranu startowego. */
export function mobileTheme(name: ThemeName, mode: Mode): MobileTheme {
  const values = resolveColors(mode, name);
  const color = (token: string): string => {
    const value = values[token];
    if (value === undefined) throw new Error(`Nieznany kolor tokenów: ${token}`);
    return value;
  };
  const { tint } = themes[name];
  const glass = resolveEffect("surface-reading-filter", mode, name);
  return {
    name,
    mode,
    colors: {
      screen: rgb(mode === "dark" ? tint.dark : tint.light),
      card: color("surface-phone"),
      cardOpaque: color("surface-float"),
      cardBorder: color("card-border"),
      border: color("border-primary"),
      control: color("bg-tertiary"),
      selected: color("bg-selected"),
      pressed: color("row-hover"),
      separator: color("border-secondary"),
      sheet: opaque(color("bg-primary")),
      overlay: color("overlay"),
      knob: "#ffffff",
      text: color("text-primary"),
      textSecondary: color("text-secondary"),
      textMuted: middleTextTertiary[mode],
      accent: color("accent"),
      accentText: color("accent-strong"),
      onAccent: color("accent-fg"),
      danger: color("danger-solid"),
      onDanger: "#ffffff",
      dangerText: mode === "dark" ? themes.ruby.accent.dark.link : color("danger-solid-hover"),
      success: color("success"),
      warning: color("warning"),
    },
    radius: { card: shape["card-radius"], row: shape["row-radius"], control: shape["control-radius"] },
    gap: shape["card-gap"],
    blur: Number(/blur\((\d+)px\)/.exec(glass)?.[1] ?? 0),
    saturation: Number(/saturate\((\d+)%\)/.exec(glass)?.[1] ?? 100) / 100,
    shadow: resolveEffect("card-shadow", mode, name),
    textShadow: textShadowStyle(resolveEffect("text-shadow-panel", mode, name)),
  };
}

/** Wybór osoby: jak w telefonie albo na stałe jasny lub ciemny. */
export type ModePreference = "system" | Mode;

/** Wygląd wybrany w ustawieniach aplikacji. */
export interface MobileAppearance {
  theme: ThemeName;
  mode: ModePreference;
}

const ThemeContext = createContext<MobileTheme | null>(null);

export interface MobileThemeProviderProps {
  /** Motyw produktu, np. `productThemes.kivotasks` z `@monorise-team/tokens`. */
  theme: ThemeName;
  mode?: ModePreference;
  children: ReactNode;
}

/** Motyw i bezpieczne marginesy ekranu dla całej aplikacji. Umieść raz, w korzeniu aplikacji. */
export function MobileThemeProvider({ theme, mode = "system", children }: MobileThemeProviderProps) {
  const system = useColorScheme();
  const resolved: Mode = mode === "system" ? (system === "light" ? "light" : "dark") : mode;
  const value = useMemo(() => mobileTheme(theme, resolved), [theme, resolved]);
  return (
    <SafeAreaProvider>
      <ThemeContext value={value}>{children}</ThemeContext>
    </SafeAreaProvider>
  );
}

export function useMobileTheme(): MobileTheme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("Brak <MobileThemeProvider> nad tym ekranem.");
  return theme;
}
