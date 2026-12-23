import type { ComponentType } from "react";
import { AppSwitcherSection } from "./AppSwitcherSection";
import { ButtonsSection } from "./ButtonsSection";
import { ChartsSection } from "./ChartsSection";
import { CommandsSection } from "./CommandsSection";
import { DataDisplaySection } from "./DataDisplaySection";
import { FormsSection } from "./FormsSection";
import { FoundationsSection } from "./FoundationsSection";
import { IconsSection } from "./IconsSection";
import { MobileSection } from "./MobileSection";
import { NavigationSection } from "./NavigationSection";
import { OverlaysExtraSection } from "./OverlaysExtraSection";
import { OverlaysSection } from "./OverlaysSection";
import { ShellSection } from "./ShellSection";

export interface PlaygroundSection {
  id: string;
  title: string;
  Component: ComponentType;
}

/** Jedna lista sekcji katalogu: nowy dział wymaga pliku w `src/sections/` i jednego wpisu tutaj. */
export const SECTIONS: PlaygroundSection[] = [
  { id: "foundations", title: "Fundamenty i tokeny", Component: FoundationsSection },
  { id: "icons", title: "Ikony", Component: IconsSection },
  { id: "buttons", title: "Przyciski", Component: ButtonsSection },
  { id: "forms", title: "Formularze i przełączniki", Component: FormsSection },
  { id: "navigation", title: "Nawigacja", Component: NavigationSection },
  { id: "app-switcher", title: "Przełącznik aplikacji", Component: AppSwitcherSection },
  { id: "data-display", title: "Dane i stany", Component: DataDisplaySection },
  { id: "charts", title: "Wykresy", Component: ChartsSection },
  { id: "overlays", title: "Okna i podpowiedzi", Component: OverlaysSection },
  { id: "overlays-extra", title: "Menu kontekstowe, powiadomienia i błędy", Component: OverlaysExtraSection },
  { id: "shell", title: "Szkielet i ustawienia", Component: ShellSection },
  { id: "mobile", title: "Aplikacja na telefon", Component: MobileSection },
  { id: "commands", title: "Paleta poleceń i skróty", Component: CommandsSection },
];
