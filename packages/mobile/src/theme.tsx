import { resolveColors, shape, themes, type Mode, type ThemeName } from "@monorise-team/tokens";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

/** Kolory ekranów na telefonie, wzięte z tych samych tokenów co w przeglądarce (ADR-0091). */
export interface MobileColors {
  /** Pełne tło ekranu; telefon nie ma tapety pod szkłem. */
  screen: string;
  card: string;
  cardBorder: string;
  /** Tło przycisku drugiego planu, pola i wiersza. */
  control: string;
  separator: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  /** Tło przycisku, który coś kończy albo usuwa. */
  danger: string;
  onDanger: string;
  /** Tekst błędu na tle ekranu i karty. */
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
}

const rgb = (channels: string): string => `rgb(${channels.split(" ").join(", ")})`;

/** Motyw telefonu dla podanego trybu; poza komponentami, np. dla ikony albo ekranu startowego. */
export function mobileTheme(name: ThemeName, mode: Mode): MobileTheme {
  const values = resolveColors(mode, name);
  const color = (token: string): string => {
    const value = values[token];
    if (value === undefined) throw new Error(`Nieznany kolor tokenów: ${token}`);
    return value;
  };
  const { tint } = themes[name];
  return {
    name,
    mode,
    colors: {
      screen: rgb(mode === "dark" ? tint.dark : tint.light),
      card: color("bg-secondary"),
      cardBorder: color(mode === "dark" ? "card-border" : "border-primary"),
      control: color("bg-tertiary"),
      separator: color("border-secondary"),
      text: color("text-primary"),
      textSecondary: color("text-secondary"),
      textMuted: color("text-tertiary"),
      accent: color("accent"),
      onAccent: color("accent-fg"),
      danger: color("danger-solid"),
      onDanger: "#ffffff",
      dangerText: color(mode === "dark" ? "danger-hover" : "danger-solid-hover"),
      success: color("success"),
      warning: color("warning"),
    },
    radius: { card: shape["card-radius"], row: shape["row-radius"], control: shape["control-radius"] },
    gap: shape["card-gap"],
  };
}

/** Wybór osoby: jak w telefonie albo na stałe jasny lub ciemny. */
export type ModePreference = "system" | Mode;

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
