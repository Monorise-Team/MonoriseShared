import { themeNames } from "@monorise-team/tokens";
import * as SecureStore from "expo-secure-store";
import type { MobileAppearance, ModePreference } from "./theme.js";

const MODES: readonly ModePreference[] = ["system", "light", "dark"];

export interface AppearanceStore {
  /** Wybrany wygląd; odczyt od razu, żeby aplikacja nie mignęła innym motywem przy starcie. */
  read(): MobileAppearance;
  write(appearance: MobileAppearance): void;
}

/**
 * Wygląd wybrany w ustawieniach aplikacji, zapamiętany w telefonie.
 *
 * @param key nazwa wpisu, osobna dla każdej aplikacji, np. `kivotasks.appearance`
 * @param defaults wygląd przed pierwszym wyborem, np. motyw z `productThemes`
 */
export function createAppearanceStore(key: string, defaults: MobileAppearance): AppearanceStore {
  return {
    read() {
      try {
        const saved = JSON.parse(SecureStore.getItem(key) ?? "{}") as Partial<MobileAppearance> | null;
        return {
          theme: themeNames.find((name) => name === saved?.theme) ?? defaults.theme,
          mode: MODES.find((mode) => mode === saved?.mode) ?? defaults.mode,
        };
      } catch {
        // Nieczytelny wpis, np. po odtworzeniu telefonu z kopii: zostaje wygląd domyślny
        return defaults;
      }
    },
    write(appearance) {
      try {
        SecureStore.setItem(key, JSON.stringify(appearance));
      } catch {
        // Wygląd działa do zamknięcia aplikacji, tylko się nie zapamięta
      }
    },
  };
}
