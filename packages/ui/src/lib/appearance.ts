import {
  defaultDensity,
  defaultFontScale,
  defaultMode,
  defaultTheme,
  densityNames,
  fontScaleNames,
  themeNames,
  type Density,
  type FontScale,
  type ThemeName,
} from "@monorise-team/tokens";

/** Tryb wybrany przez użytkownika; „system” idzie za ustawieniem systemu. */
export type ModePreference = "light" | "dark" | "system";

/** Rodzaj tła aplikacji: tapeta motywu albo zastępczy gradient CSS. */
export type BackdropMode = "wallpaper" | "gradient";

export const backdropModes = ["wallpaper", "gradient"] as const satisfies readonly BackdropMode[];
export const defaultBackdrop: BackdropMode = "wallpaper";
export const WALLPAPER_DIM_MAX = 80;
export const WALLPAPER_BLUR_MAX = 24;

export type { Density, FontScale };

export interface Appearance {
  mode: ModePreference;
  theme: ThemeName;
  /** Tło pod kartami: tapeta motywu (domyślnie) albo zastępczy gradient CSS. */
  backdrop: BackdropMode;
  /** Przyciemnienie (w ciemnym trybie) albo rozjaśnienie (w jasnym) tapety w procentach (0–80). */
  wallpaperDim: number;
  /** Rozmycie tapety w pikselach (0–24). */
  wallpaperBlur: number;
  /** Skala rozmiaru tekstu na `<html>`. */
  fontScale: FontScale;
  /** Gęstość wierszy list. */
  density: Density;
  /** Ogranicz ruch niezależnie od systemu. */
  reduceMotion: boolean;
  /** Wyłącz szkło (backdrop-filter) na słabszych komputerach. */
  glass: boolean;
}

export const APPEARANCE_STORAGE_KEY = "monorise-appearance";

export const defaultAppearance: Appearance = {
  mode: defaultMode,
  theme: defaultTheme,
  backdrop: defaultBackdrop,
  wallpaperDim: 0,
  wallpaperBlur: 0,
  fontScale: defaultFontScale,
  density: defaultDensity,
  reduceMotion: false,
  glass: true,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Uzupełnia brakujące lub błędne pola wyglądu wartościami domyślnymi (zgodność ze starszym zapisem). */
export function normalizeAppearance(parsed: Partial<Appearance>, defaults: Appearance = defaultAppearance): Appearance {
  return {
    mode: parsed.mode === "light" || parsed.mode === "dark" || parsed.mode === "system" ? parsed.mode : defaults.mode,
    theme: themeNames.includes(parsed.theme as ThemeName) ? (parsed.theme as ThemeName) : defaults.theme,
    backdrop: parsed.backdrop === "gradient" || parsed.backdrop === "wallpaper" ? parsed.backdrop : defaults.backdrop,
    wallpaperDim: clampInt(parsed.wallpaperDim, 0, WALLPAPER_DIM_MAX, defaults.wallpaperDim),
    wallpaperBlur: clampInt(parsed.wallpaperBlur, 0, WALLPAPER_BLUR_MAX, defaults.wallpaperBlur),
    fontScale: fontScaleNames.includes(parsed.fontScale as FontScale)
      ? (parsed.fontScale as FontScale)
      : defaults.fontScale,
    density: densityNames.includes(parsed.density as Density) ? (parsed.density as Density) : defaults.density,
    reduceMotion: typeof parsed.reduceMotion === "boolean" ? parsed.reduceMotion : defaults.reduceMotion,
    glass: typeof parsed.glass === "boolean" ? parsed.glass : defaults.glass,
  };
}

/** Czyta zapisany wygląd; uszkodzony albo niedostępny zapis daje wygląd domyślny. */
export function readAppearance(
  storage: Pick<Storage, "getItem"> | undefined,
  defaults: Appearance = defaultAppearance,
): Appearance {
  try {
    const raw = storage?.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Appearance>;
    if (!parsed || typeof parsed !== "object") return defaults;
    return normalizeAppearance(parsed, defaults);
  } catch {
    return defaults;
  }
}

export function resolveMode(mode: ModePreference, systemDark: boolean): "light" | "dark" {
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
}

/** Powiększenie rozmytej tapety, żeby nie było widać jej brzegów (jak w aven-mail). */
export const WALLPAPER_BLUR_SCALE = 1.06;

/**
 * Ustawia klasy i atrybuty na <html>: `dark`, `data-theme`, `data-backdrop`, `data-font-scale`, `data-density`,
 * `reduce-motion`, `no-glass`, oraz zmienne tapety `--mr-wallpaper-dim`, `--mr-wallpaper-blur`, `--mr-wallpaper-scale`.
 */
export function applyAppearance(
  root: HTMLElement,
  appearance: Pick<Appearance, "mode" | "theme" | "reduceMotion" | "glass"> & Partial<Appearance>,
  systemDark: boolean,
): void {
  const normalized = normalizeAppearance(appearance);
  const dark = resolveMode(normalized.mode, systemDark) === "dark";
  root.classList.toggle("dark", dark);
  root.classList.toggle("reduce-motion", normalized.reduceMotion);
  root.classList.toggle("no-glass", !normalized.glass);
  root.dataset.theme = normalized.theme;
  root.dataset.backdrop = normalized.backdrop;
  root.dataset.fontScale = normalized.fontScale;
  root.dataset.density = normalized.density;
  root.style.setProperty("--mr-wallpaper-dim", String(normalized.wallpaperDim / 100));
  root.style.setProperty("--mr-wallpaper-blur", `${normalized.wallpaperBlur}px`);
  root.style.setProperty("--mr-wallpaper-scale", normalized.wallpaperBlur > 0 ? String(WALLPAPER_BLUR_SCALE) : "1");
}

export interface AppearanceInitScriptOptions {
  /** Domyślny motyw aplikacji, gdy użytkownik jeszcze nie zapisał własnego wyboru (np. `productThemes.kivotasks`). */
  theme?: ThemeName;
}

/**
 * Buduje skrypt startowy do wstawienia w <head> przed pierwszym malowaniem (np. w layout.tsx Next.js),
 * żeby strona nie mignęła złym trybem, motywem, tapetą ani rozmiarem tekstu. Robi to samo co `applyAppearance`,
 * bez Reacta. Opcja `theme` ustawia domyślny motyw aplikacji (zamiast globalnego `mono`).
 */
export function createAppearanceInitScript(options?: AppearanceInitScriptOptions): string {
  const fallbackTheme = options?.theme && themeNames.includes(options.theme) ? options.theme : defaultTheme;
  return `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(
    APPEARANCE_STORAGE_KEY,
  )})||"{}")}catch(e){a={}}if(!a||typeof a!=="object")a={};var m=a.mode||${JSON.stringify(defaultMode)};var d=m==="system"?matchMedia("(prefers-color-scheme: dark)").matches:m==="dark";var r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("reduce-motion",a.reduceMotion===true);r.classList.toggle("no-glass",a.glass===false);r.dataset.theme=${JSON.stringify(
    themeNames,
  )}.indexOf(a.theme)>=0?a.theme:${JSON.stringify(fallbackTheme)};r.dataset.backdrop=a.backdrop==="gradient"?"gradient":"wallpaper";r.dataset.fontScale=${JSON.stringify(
    fontScaleNames,
  )}.indexOf(a.fontScale)>=0?a.fontScale:${JSON.stringify(defaultFontScale)};r.dataset.density=${JSON.stringify(
    densityNames,
  )}.indexOf(a.density)>=0?a.density:${JSON.stringify(
    defaultDensity,
  )};function n(v,x){return typeof v==="number"&&isFinite(v)?Math.max(0,Math.min(x,Math.round(v))):0}var w=n(a.wallpaperDim,${WALLPAPER_DIM_MAX}),b=n(a.wallpaperBlur,${WALLPAPER_BLUR_MAX}),s=r.style;s.setProperty("--mr-wallpaper-dim",String(w/100));s.setProperty("--mr-wallpaper-blur",b+"px");s.setProperty("--mr-wallpaper-scale",b>0?"${WALLPAPER_BLUR_SCALE}":"1");})();`;
}

/**
 * Skrypt do wstawienia w <head> przed pierwszym malowaniem z domyślnym motywem `mono`.
 * Dla produktu z własnym motywem użyj `createAppearanceInitScript({ theme: productThemes.<produkt> })`.
 */
export const appearanceInitScript = createAppearanceInitScript();
