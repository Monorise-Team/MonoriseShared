# @monorise-team/tokens

Tokeny wyglądu Monorise: system „Moonlight glass” z desktopowego Aven (ADR-0091), zgodny 1:1 z wartościami `aven-mail`. Jedno źródło wartości (`src/values.ts`) dla CSS i dla Expo.

## Przeglądarka i komputer (Tailwind CSS 4)

```css
@import "tailwindcss";
@import "@monorise-team/tokens/tokens.css";
@import "@monorise-team/tokens/tailwind.css";
```

- Tryb ciemny: klasa `dark` na `<html>`; motyw: `<html data-theme="moonlight">` (`mono`, `moonlight`, `amethyst`, `emerald`, `ruby`, `gold`).
- Domyślne motywy produktów (`src/products.generated.ts`, synchronizowane z `MonoriseAssets`): `productSlugs`, `productThemes` (`avenmail`: `moonlight`, `fynrafinance`: `emerald`, `hirahr`: `amethyst`, `kivotasks`: `ruby`, `timotime`: `gold`) oraz `productNames`. Globalny `defaultTheme` to `mono` (używany w Portalu, logowaniu Core i Toolboxie).
- Skala tekstu: atrybut `data-font-scale` (albo klasa `font-scale-*`) na `<html>`: `small` (82%), `default` (100%), `large` (118%), `xlarge` (136%).
- Gęstość wierszy list: `data-density` na `<html>`: `compact`, `default`, `spacious` (zmienne `--mr-row-px`, `--mr-row-py`, `--mr-row-avatar`).
- Kolory: `bg-bg-primary`, `text-text-secondary`, `border-border-primary`, `bg-accent text-accent-fg`, `text-accent-strong`, `hover:bg-sidebar-hover`, `text-sidebar-active`, `rounded-card`, `gap-card`, `shadow-card`.
- Wykresy: `--mr-chart-1`…`--mr-chart-8` (osiem kolorów serii w stałej kolejności, w obu trybach sprawdzone pod kątem daltonizmu i kontrastu), `--mr-chart-muted` (szary dla tła porównania), `--mr-chart-grid` i `--mr-chart-axis`; w trybie jasnym kolory 2–5 mają kontrast poniżej 3:1, więc wykres zawsze ma legendę albo widok tabeli.
- Kolory etykiet i statusów, które wybierają osoby (`labelColors`: `blue`, `cyan`, `teal`, `orange`, `pink`, `purple`), to tekst albo ikona na karcie w trybie jasnym i ciemnym; zielony, żółty i czerwony biorą się z `success`, `warning` i `danger`.
- Warstwy `z-index`: `--mr-z-base` (0), `--mr-z-sticky` (10), `--mr-z-dropdown` (40), `--mr-z-overlay` (50), `--mr-z-modal` (60), `--mr-z-popover` (70), `--mr-z-toast` (80), `--mr-z-tooltip` (90).
- Ograniczony ruch: ustawienie systemu albo klasa `reduce-motion` na `<html>`.

## Expo i React Native

```ts
import { resolveColors, resolveEffect, shape, motion, zIndex, density, fontScale } from "@monorise-team/tokens";

const colors = resolveColors("dark", "moonlight");
// colors["bg-primary"] → "rgba(10, 22, 34, 0.96)"
// colors["accent-strong"] → "#67d5e5"

resolveEffect("card-shadow", "dark", "moonlight"); // "0 10px 30px rgba(0, 0, 0, 0.22)"
resolveEffect("backdrop-veil", "dark", "ruby", { width: 402, height: 874 }); // welon tapety w pikselach ekranu
```
