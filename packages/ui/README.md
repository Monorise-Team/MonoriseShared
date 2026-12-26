# @monorise-team/ui

Komponenty React w wyglądzie „Moonlight glass” z desktopowego Aven (ADR-0091), zbudowane na Radix i Tailwind CSS 4.

## Użycie w aplikacji

Załaduj style po Tailwind CSS 4 i owiń aplikację w `ThemeProvider`:

```css
@import "tailwindcss";
@import "@monorise-team/ui/styles.css";
```

```tsx
import { AppShell, Button, Card, ThemeProvider, TooltipProvider } from "@monorise-team/ui";
```

Przed pierwszym malowaniem (np. w `<head>`) wstaw `appearanceInitScript` (domyślny motyw `mono`) albo `createAppearanceInitScript({ theme })` dla produktu z własnym motywem domyślnym, żeby strona od razu miała właściwy tryb, motyw, tapetę i skalę tekstu.

W aplikacji renderowanej na serwerze (Next.js) skrypt jest obowiązkowy, a `<html>` dostaje `suppressHydrationWarning`, bo skrypt zmienia jego klasy, atrybuty i zmienne przed hydratacją. Produkt podaje swój motyw (`productThemes` z `@monorise-team/tokens`, udostępniony też z `@monorise-team/ui` razem z `productNames`, `productSlugs`, `themeNames` i typami `ProductSlug` i `ThemeName`) na `<html>`, w `createAppearanceInitScript` i w `ThemeProvider`:

```tsx
import { createAppearanceInitScript, productThemes, ThemeProvider } from "@monorise-team/ui";

<html lang="pl" className="dark" data-theme={productThemes.kivotasks} suppressHydrationWarning>
  <head>
    <script dangerouslySetInnerHTML={{ __html: createAppearanceInitScript({ theme: productThemes.kivotasks }) }} />
  </head>
  <body>
    <ThemeProvider defaultTheme={productThemes.kivotasks}>{children}</ThemeProvider>
  </body>
</html>;
```

`ThemeProvider` przyjmuje opcjonalny prop `defaultTheme`: służy on jako motyw podczas renderowania na serwerze, gdy w `localStorage` nie ma zapisanego wyboru, oraz jako wartość przywracana przez przycisk „Przywróć domyślne” w `AppearanceControls`. Funkcje `normalizeAppearance` i `readAppearance` przyjmują opcjonalny argument `defaults`.

`ThemeProvider` renderuje na serwerze i podczas hydratacji wygląd domyślny, a zapisany zaraz po niej, więc HTML z serwera zgadza się z pierwszym renderem w przeglądarce. `AppBackdrop` bez własnych ustawień nie zależy od zapisanego wyglądu: tapetę, tryb tła, przyciemnienie i rozmycie wybiera CSS z `data-theme`, `data-backdrop` i zmiennych `--mr-wallpaper-*` na `<html>`. Zmiana wyglądu w jednej karcie przechodzi do pozostałych kart aplikacji.

## Szklane karty i warstwy

- `AppShell` i `AppBackdrop`: układ pływających kart z odstępem `10 px` nad tłem.
- `Card`: powierzchnie `side` (pasek boczny), `middle` (lista; w trybie ciemnym podnosi kontrast `text-tertiary` do `#b9ccd5`), `reading` (treść), `strong` (narzędzia) oraz `float` (okna i dymki).
- Okna (`Dialog`, `ConfirmDialog`), menu (`Menu`) i dymki (`Tooltip`) renderują się w portalu poza kartami i korzystają ze skali warstw `--mr-z-*` z `@monorise-team/tokens`.

## Wygląd i ustawienia (`ThemeProvider`, `useTheme`)

Ustawienia zapisują się w `localStorage` pod kluczem `monorise-appearance` (starsze zapisy bez nowych pól uzupełniane są wartościami domyślnymi):

- `mode`: `"light" | "dark" | "system"` (domyślnie `"dark"`)
- `theme`: `"mono" | "moonlight" | "amethyst" | "emerald" | "ruby" | "gold"` (domyślnie `"mono"` albo `defaultTheme` przekazany do `ThemeProvider`)
- `backdrop`: `"wallpaper" | "gradient"` (domyślnie `"wallpaper"`; gradienty CSS służą też jako tło zastępcze podczas ładowania zdjęcia)
- `wallpaperDim`: `0–80` (%) — przyciemnienie w trybie ciemnym albo rozjaśnienie w trybie jasnym (domyślnie `0`)
- `wallpaperBlur`: `0–24` (px) — rozmycie tapety z lekkim powiększeniem `1.06`, żeby krawędzie były ostre (domyślnie `0`)
- `fontScale`: `"small" | "default" | "large" | "xlarge"` (82%, 100%, 118%, 136%; domyślnie `"default"`)
- `density`: `"compact" | "default" | "spacious"` (odstępy wierszy `ListItem`; domyślnie `"default"`)
- `reduceMotion`: wyłącza animacje niezależnie od ustawień systemu
- `glass`: wyłącza rozmycie szkła i tapety (`no-glass`; działa też przy `prefers-reduced-transparency: reduce`)

## Tapety

Paczka zawiera sześć tapet doliny odpowiadających motywom (`@monorise-team/ui/wallpapers/{mono,moonlight,amethyst,emerald,ruby,gold}.jpg`, adresy w `WALLPAPER_URLS`). W trybie jasnym zdjęcie jest wypłowione do pastelu pod jasnym szkłem, a w trybie ciemnym ma delikatne przyciemnienie nad księżycem i paskiem tytułu.

Tapety przychodzą z repozytorium `Monorise-Team/MonoriseAssets` (`wallpapers/`) razem z ikonami: synchronizacja kopiuje je do `assets/wallpapers/` i generuje `src/brand/wallpapers.generated.ts`. Zdjęcia doliny pochodzą z projektu `aven-mail` właściciela i mogą być używane przez aplikacje Monorise (zdjęcia: Monorise Team); tapety nowych motywów (ruby, gold) MonoriseAssets przebarwia ze zdjęcia Moonlight.

## Ikony i znaki marki

Ikony produktów (AvenMail, FynraFinance, HiraHR, KivoTasks, TimoTime) oraz znaki marki Monorise trafiają do paczki z repozytorium `Monorise-Team/MonoriseAssets` (podgląd: https://monorise-team.github.io/monorise-assets/) za pomocą skryptu `packages/ui/scripts/sync-assets.mjs` i codziennego workflow `.github/workflows/sync-assets.yml`. Ręcznie: `node packages/ui/scripts/sync-assets.mjs ../MonoriseAssets`. Surowe pliki SVG, PNG i `manifest.json` są udostępniane pod eksportem `@monorise-team/ui/icons/*`.

- `ProductIcon`: obrazek `<img>` ikony produktu (`variant`: `"brand"` albo nazwa motywu, domyślnie `"brand"`; `size`: domyślnie `32`; `alt`: domyślnie nazwa produktu).
- `ThemedProductIcon`: ikona produktu w kolorach motywu wybranego w aplikacji (np. TimoTime w motywie Ruby), do menu bocznego i nagłówka. Wariant wybiera CSS z `data-theme` na `<html>` (jak tapetę), więc ikona zmienia się od razu ze zmianą motywu i nie miga po odświeżeniu; bez `data-theme` pokazuje `brand`. `size` domyślnie `32`, `alt` domyślnie nazwa produktu, `alt=""` ukrywa ozdobną ikonę przed czytnikami ekranu.
- `MonoriseMark`: znak marki (`mark`: `"monorise" | "monorise-portal" | "monorise-toolbox"`, `tone`: `"dark" | "light" | "mark"`, `size`: domyślnie `32`).
- `AdaptiveMonoriseMark`: znak marki (`mark` jak w `MonoriseMark`) w kaflu jasnym w trybie jasnym i ciemnym w trybie ciemnym, do menu bocznego Portalu i innych aplikacji Monorise. Kafel wybiera CSS z klasy `dark` na `<html>`, więc znak nie miga po odświeżeniu. Znaki Monorise nie mają wariantów motywów kolorystycznych (decyzja właściciela z 18.12.2026).
- `MonoriseWordmark`: baner „Monorise Team” (`tone`: `"dark" | "light"`, `height`: domyślnie `32`, proporcja 500:128).
- `ProductFavicon` i `MonoriseFavicon`: tagi `<link>` (ikona SVG i `apple-touch-icon` PNG 180 px), które React 19 przenosi do `<head>`.
- `productIconUrl(product, variant?)`: adres SVG ikony produktu (obok map `PRODUCT_ICON_URLS`, `PRODUCT_ICON_PNG_URLS`, `MONORISE_MARK_URLS`, `MONORISE_MARK_PNG_URLS`, `MONORISE_WORDMARK_URLS`).
- PNG są w rozmiarach 180, 512 i 1024 px (`PRODUCT_ICON_PNG_URLS[product][1024]`).
- Ikona aplikacji na telefon: w `icons/manifest.json` każdy produkt ma pole `app` z PNG 1024 px pełnego kwadratu (`png.icon`, iOS), przezroczystego pierwszego planu (`png.foreground`, adaptacyjna ikona Androida), ikonę powiadomień Androida (`png.notification`, 96 px, biały kafel z literą) i `backgroundColor`. Aplikacja Expo czyta je w `app.config.ts` z `@monorise-team/ui/icons/manifest.json` i podaje pliki przez `require.resolve("@monorise-team/ui/icons/<ścieżka>")`, więc ikona zmienia się razem z wersją bibliotek.

```tsx
import { MonoriseMark, ProductFavicon, ProductIcon, ThemedProductIcon } from "@monorise-team/ui";

<ProductFavicon product="kivotasks" />
<ProductIcon product="kivotasks" size={28} />
<ThemedProductIcon product="kivotasks" size={32} alt="" />
<MonoriseMark mark="monorise-portal" tone="dark" size={32} />
```

## Okna i powiadomienia

Komponenty nakładek i powiadomień renderują się w portalu na `document.body` i korzystają ze skali warstw `--mr-z-*` oraz szklanych powierzchni `.mr-menu` i `.mr-float`:

- **Menu kontekstowe (`ContextMenu`) i podmenu (`MenuSub`)**: otwierane prawym przyciskiem myszy w miejscu kursora, z ikonami, skrótami (`Kbd`), wariantem `danger`, polami wyboru oraz zagnieżdżonymi podmenu (dostępnymi także w `Menu` przez `MenuSub`, `MenuSubTrigger`, `MenuSubContent`).

```tsx
<ContextMenu>
  <ContextMenuTrigger asChild>
    <ListItem title="Anna Kowalska" subtitle="Faktura za listopad" />
  </ContextMenuTrigger>
  <ContextMenuContent>
    <ContextMenuItem icon={<Star />} shortcut="S" onSelect={onStar}>
      Oznacz gwiazdką
    </ContextMenuItem>
    <ContextMenuSub>
      <ContextMenuSubTrigger>Etykieta</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        <ContextMenuItem onSelect={onLabel}>Faktury</ContextMenuItem>
      </ContextMenuSubContent>
    </ContextMenuSub>
    <ContextMenuSeparator />
    <ContextMenuItem danger onSelect={onDelete}>
      Usuń
    </ContextMenuItem>
  </ContextMenuContent>
</ContextMenu>
```

- **Powiadomienia (`ToastProvider`, `useToast`)**: pływające komunikaty w prawym dolnym rogu (`position="bottom-right"`), w lewym (`position="bottom-left"`, gdy prawy róg zajmuje np. okno pisania) albo na dole pośrodku (`position="bottom-center"`), z tonami `neutral | success | warning | danger`, akcją i opcjonalnym paskiem odliczania (`progress: true`). Działają też nad otwartym oknem i go nie zamykają.

```tsx
const { toast, dismiss } = useToast();
const id = toast({
  title: "Wysyłanie wiadomości…",
  progress: true,
  action: { label: "Cofnij", onClick: () => dismiss(id) },
});
```

- **Baner (`Banner`)**: wbudowany pasek statusu z ikoną, treścią, opcjonalnym przyciskiem działania i przyciskiem zamknięcia (`role="alert"` dla `warning` i `danger`, `role="status"` dla pozostałych).
- **Okno wprowadzania (`InputDialog`)**: okno oparte na `Dialog` z pojedynczym polem, fokusem i zaznaczeniem tekstu przy otwarciu, zatwierdzaniem klawiszem `Enter` i walidacją (`validate`).
- **Wybór daty i godziny (`DateTimePickerDialog`)**: szybkie podpowiedzi („Później dzisiaj”, „Jutro rano”, „W ten weekend”, „W przyszłym tygodniu”) oraz pola daty i godziny zwracające `Date`, z polskimi etykietami `pl-PL` i możliwością ich nadpisania.
- **Granica błędu (`ErrorBoundary`)**: przechwytuje błędy renderowania i wyświetla szklaną kartę z przyciskiem „Spróbuj ponownie”, opcjonalnym rozwinięciem szczegółów, wywołaniem `onError` i własnym `fallback`.

## Szkielet aplikacji i ustawienia

- `SidebarShell`, `SidebarCollapseButton`, `SidebarAccordion`: zwijany pasek boczny (`w-60` ↔ `w-16`, automatycznie zwijany poniżej 760 px z ukryciem przycisku zwijania), sekcje z animacją `grid-rows-[0fr]` / `grid-rows-[1fr]` i skracaniem listy do pierwszych `N` pozycji przyciskiem „Pokaż więcej”. Z opcją `resizable` (albo obiektem `{ storageKey, defaultSize, minSize, maxSize }`) pasek boczny można poszerzać i zwężać przez przeciąganie przerwy obok karty. Zwinięte `SidebarItem` i `SidebarLink` zachowują etykietę dla czytników ekranu i pokazują ją w dymku.
- `AppSwitcher`: przełącznik aplikacji w nagłówku (ADR-0118). Wyświetla produkty z `apps.products` w stałej kolejności `productSlugs` (siatka 3 kolumn z `ProductIcon`) oraz „Panel firmy” na dole (z `AdaptiveMonoriseMark`), gdy `apps.portal` jest `true`. Bieżąca aplikacja ma `aria-current="page"` i nie jest linkiem; pozostałe to zwykłe linki `<a href>` otwierane w tej samej karcie. Gdy po odfiltrowaniu zostaje mniej niż 2 pozycje, komponent nie renderuje nic.

```tsx
import { monoriseAppSwitchUrl } from "@monorise-team/config/apps";
import { AppSwitcher } from "@monorise-team/ui";

<AppSwitcher
  apps={me.apps}
  current="timotime"
  hrefFor={(app) =>
    monoriseAppSwitchUrl(app, {
      environment: process.env.NODE_ENV === "production" ? "production" : "local",
      loginHint: me.account.email,
    })
  }
/>;
```

- `SupportBanner`: pasek „Tryb wsparcia Monorise, tylko odczyt, do 25 grudnia 18:00” dla operatora, który ogląda dane firmy za zgodą Ownera (ADR-0119). Nie da się go zamknąć. W `AppShell` podaj go jako `titleBar`, a w `action` przycisk wyjścia: `<AppShell titleBar={me.support ? <SupportBanner expiresAt={me.support.expiresAt} action={<SignOutButton />} /> : undefined}>`.
- `ResizableSplitPane`: dwa panele rozdzielone uchwytem w przerwie `--mr-card-gap` (`10 px`), z obsługą wskaźnika (mysz, rysik, dotyk), klawiatury (±16 px, z `Shift` ±64 px, `Home`/`End`, `Enter`), podwójnego kliknięcia (reset), limitów oraz opcjonalnym zapisem w `localStorage` (`storageKey`). Obsługuje `orientation="horizontal"` i `"vertical"`.
- `ResizeHandle` i `useResizablePanel`: samodzielny uchwyt w przerwie między pływającymi kartami (`gap-card`, bez zmiany odstępu) dla dowolnej karty w układzie aplikacji. `useResizablePanel` zwraca `panelRef`, `panelStyle` (tylko zmienną `--mr-panel-size`, więc reguły mediów mogą ją nadpisać) oraz `handleProps`. Podczas przeciągania rozmiar zmienia się bezpośrednio w DOM i zapisuje po puszczeniu wskaźnika, a klawisz `Escape` cofa zmianę. Gdy `localStorage` jest niedostępny, rozmiar działa w pamięci.

```tsx
const { panelRef, panelStyle, handleProps } = useResizablePanel<HTMLDivElement>({
  defaultSize: 320,
  minSize: 220,
  maxSize: 520,
  storageKey: "mail.list-width",
});

<AppShell>
  <SidebarShell resizable footer={<SidebarCollapseButton />}>
    …
  </SidebarShell>
  <Card ref={panelRef} style={panelStyle} className="w-(--mr-panel-size) shrink-0">
    …
  </Card>
  <ResizeHandle {...handleProps} label="Zmień szerokość listy" />
  <Card className="min-w-0 flex-1">…</Card>
</AppShell>;
```

- `TitleBar` (`title`) i `WindowControls`: wyśrodkowany tytuł na środku paska tytułu oraz przyciski okna (`46 px`) dla `platform="windows" | "linux"` (na `"mac"` nie renderują się).
- `SettingsLayout`, `SettingSection`, `SettingRow`, `SettingToggleRow`: układ ustawień oparty o `@container` (pionowa nawigacja `w-48` przełącza się w CSS poniżej 640 px na poziomy pasek) oraz wiersze z etykietą, opisem i `Switch`. Pozycja `items` z `href` jest linkiem (działa bez JavaScriptu i w nowej karcie), a `description` to zdanie pod tytułem sekcji, np. kogo dotyczy zmiana. `surface="none"` wstawia układ bez własnej karty w treść aplikacji, która ma już kartę.
- `AppearanceControls`: gotowy zestaw kontrolek oparty o `useTheme()` (karty 6 motywów, tryb Jasny/Ciemny/System, tło Zdjęcie/Gradient, przyciemnienie 0–80%, rozmycie 0–24 px, skala tekstu, gęstość, ruch i szkło) z domyślnymi polskimi napisami i możliwością nadpisania przez `labels`. Przycisk „Przywróć domyślne” wraca do `defaultTheme` z `ThemeProvider`.

````tsx
<AppShell
  titleBar={
    <TitleBar title="Acme · Poczta">
      <WindowControls platform="windows" onMinimize={onMin} onMaximize={onMax} onClose={onClose} />
    </TitleBar>
  }
>
  <SidebarShell footer={<SidebarCollapseButton />}>
    <SidebarNav>
      <SidebarItem icon={<Inbox />} label="Odebrane" count={3} active />
      <SidebarAccordion title="Etykiety" visibleCount={2}>
        <SidebarItem icon={<Tag />} label="Klienci" />
        <SidebarItem icon={<Tag />} label="Faktury" />
        <SidebarItem icon={<Tag />} label="Zespół" />
      </SidebarAccordion>
    </SidebarNav>
  </SidebarShell>
  <ResizableSplitPane storageKey="mail-split" primary={<ListCard />} secondary={<ReadingCard />} />
</AppShell>

## Wykresy

Proste wykresy SVG bez zewnętrznej biblioteki, w kolorach `--mr-chart-*` z tokenów:

- `StatTile`: jedna liczba z opisem (zamiast wykresu z jednym słupkiem), np. „Otwarte zadania: 39”.
- `BarList`: poziome słupki z nazwą i liczbą w każdym wierszu, jednym kolorem (porównanie wielkości). Z `onSelect` wiersze są przyciskami, np. przejście do listy z filtrem.
- `LineChart`: linie albo warstwy (`area`) dla zmian w czasie. Oś Y od zera z równymi podziałkami (`niceScale`), cienka siatka, linia pionowa z dymkiem przy myszy i strzałkach z klawiatury, legenda dla dwóch i więcej serii, przełącznik „Tabela” z tymi samymi liczbami. `null` w wartościach to przerwa w linii.

Kolor idzie za serią (`color: 1`…`8` albo `"muted"`), a nie za jej miejscem, więc po filtrowaniu seria zachowuje barwę. Teksty (`labels`) są domyślnie po polsku.

```tsx
<LineChart
  label="Zadania utworzone i zamknięte tygodniowo"
  categories={["25 lis", "2 gru", "9 gru"]}
  categoryTitles={["Tydzień od 25 listopada", "Tydzień od 2 grudnia", "Tydzień od 9 grudnia"]}
  series={[
    { key: "created", label: "Utworzone", values: [15, 14, 6], color: 1 },
    { key: "completed", label: "Zamknięte", values: [11, 11, 4], color: 2 },
  ]}
/>
```

## Paleta poleceń i skróty

Komponenty i hooki do obsługi skrótów klawiszowych (wzór 1:1 z desktopowego Aven):

- `CommandPalette` i `useCommandPalette`: okno szybkiego wyszukiwania na Radix Dialog (`mr-float`, warstwa `--mr-z-modal`), z sekcjami, podpowiedziami `Kbd`, filtrowaniem bez rozróżniania polskich znaków (np. `"zapros"` znajduje `"Zaproś osobę"`), nawigacją strzałkami/`Home`/`End`/`Enter` oraz opcjonalnym asynchronicznym `onSearch` (wyniki przed poleceniami, a z `searchResultsPosition="end"` pod nimi). `useCommandPalette({ slash: true })` otwiera paletę przez `mod+k` (⌘K na Apple, Ctrl+K na Windows/Linux) oraz `/` poza polami tekstowymi.
- `ShortcutsHelp`: okno dialogowe ze ściągą skrótów podzieloną na kategorie (`bindShortcut` włącza otwieranie przez `?`).
- `ShortcutRecorder`: przycisk nagrywania skrótu (pojedynczego akordu lub sekwencji dwóch klawiszy) z walidacją konfliktów i skrótów zastrzeżonych; `Escape` anuluje, `Backspace` czyści skrót.
- `useHotkeys` oraz `lib/shortcuts`: obsługa pojedynczych klawiszy, akordów (`"mod+k"`, `"shift+?"`) i sekwencji w oknie 1 s (`"g i"`), automatycznie pomijająca zdarzenia w polach tekstowych bez `allowInInputs`.

```tsx
const palette = useCommandPalette({ slash: true });

<CommandPalette
  open={palette.open}
  onOpenChange={palette.onOpenChange}
  groups={[
    {
      id: "firma",
      label: "Firma",
      items: [{ id: "pracownicy", label: "Lista pracowników", shortcut: "g p", onSelect: () => {} }],
    },
  ]}
/>;
````
