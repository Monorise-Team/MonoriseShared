# @monorise-team/mobile

Wspólne części aplikacji Monorise na telefon (Expo, iPhone i Android): logowanie kontem Monorise, systemowy sejf, motyw i podstawowe elementy ekranów. Decyzje: ADR-0050 (osobne sesje aplikacji), ADR-0091 (wygląd z tokenów), ADR-0110 (aplikacje na telefon) i ADR-0124 (KivoTasks na telefonie).

Przykład: Jan z Acme otwiera KivoTasks na telefonie. Aplikacja pokazuje ekran logowania Monorise w przeglądarce systemowej, Jan wybiera konto i wraca do aplikacji. Hasła aplikacja nigdy nie widzi.

| Import                     | Do czego                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@monorise-team/mobile`    | logowanie w Expo (`createExpoSignIn`), sejf (`createSecureTokenStore`), sesja (`createAppSession`) i zapamiętany wygląd (`createAppearanceStore`) |
| `@monorise-team/mobile/ui` | motyw (`MobileThemeProvider`, `useMobileTheme`) i elementy ekranów w wyglądzie wersji webowej                                                     |

Paczka ma `expo`, `react-native` i poniższe moduły jako zależności równorzędne: zainstaluj je w aplikacji w wersjach swojego SDK (`npx expo install expo-blur expo-crypto expo-linking expo-navigation-bar expo-secure-store expo-web-browser react-native-safe-area-context react-native-svg`, a do tego `lucide-react-native`).

## Logowanie

Klient publiczny aplikacji (np. `kivotasks-mobile`) musi być zarejestrowany w Core z adresem powrotu `<scheme>://oauth/callback`; ten sam `scheme` wpisz w `app.config.ts`.

```ts
import { createAppSession, createExpoSignIn, createSecureTokenStore } from "@monorise-team/mobile";

export const session = createAppSession(
  createExpoSignIn({
    issuer: "https://auth.monorise.studio",
    clientId: "kivotasks-mobile",
    scheme: "kivotasks",
    // Pierwsze jest API produktu, dalej Core API
    resources: ["https://kivotasks.monorise.studio", "https://api.monorise.studio"],
  }),
  createSecureTokenStore("kivotasks.refresh-token"),
);

const token = await session.accessToken(); // API produktu
const coreToken = await session.accessToken("https://api.monorise.studio"); // Core API
```

- **Jedno konto naraz.** Ekran logowania zawsze pyta o konto, bo przeglądarka telefonu pamięta poprzednią osobę. Gdy Jan odda telefon Ewie, nie wejdzie ona po cichu na konto Jana.
- **W sejfie leży tylko token odświeżania**, dostępny przy odblokowanym ekranie i wyłącznie na tym telefonie. Tokeny dostępu (5 minut) zostają w pamięci.
- **Wylogowanie** działa od razu, także bez sieci, a token odświeżania unieważnia w Core w tle.
- **Koniec sesji w Core** (wyłączone konto, nowe hasło) kończy sesję przy najbliższym odświeżeniu, czyli najpóźniej po 5 minutach. Aplikacja dowiaduje się o tym przez `session.subscribe`. Brak sieci sesji nie kończy.

## Ekrany

```tsx
import { MobileThemeProvider, Screen, SignInCard } from "@monorise-team/mobile/ui";
import { productThemes } from "@monorise-team/tokens";

export function App() {
  return (
    <MobileThemeProvider theme={productThemes.kivotasks}>
      <Screen>
        <SignInCard product="kivotasks" onSignIn={() => session.signIn()} />
      </Screen>
    </MobileThemeProvider>
  );
}
```

Ekrany wyglądają jak wersja webowa: tapeta motywu z tym samym welonem, szklane karty, akcent motywu i ikony lucide. Wartości pochodzą z tych samych tokenów, a ten sam kod działa na iPhonie i Androidzie.

| Element                                                                     | Do czego                                                                                                   |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `Screen`                                                                    | cały ekran: tapeta, marginesy bezpieczne i pasek stanu                                                     |
| `Card`                                                                      | szklana karta; z `fill` zajmuje resztę ekranu i przycina przewijaną listę                                  |
| `TabBar`                                                                    | dolny pasek zakładek z ikonami i licznikiem (odpowiednik paska bocznego)                                   |
| `SignInCard`, `LoadingCard`, `NoticeCard`, `ProductCard`                    | karta na środku ekranu z ikoną i nazwą produktu: logowanie, wczytywanie, brak dostępu albo za stara wersja |
| `ScreenHeader`, `SectionHeader`                                             | nagłówek ekranu z powrotem i akcjami, nagłówek grupy z liczbą pozycji                                      |
| `ListItem`, `Separator`, `EmptyState`, `Skeleton`                           | listy, puste stany i szkielety wczytywania                                                                 |
| `AppText`, `Button`, `IconButton`, `Badge`, `IconLabel`, `Avatar`, `Banner` | teksty, przyciski (także małe, `size="sm"`), etykiety, ikona z tekstem, osoby i komunikaty                 |
| `TextField`, `SegmentedControl`, `SwitchItem`                               | pole tekstowe, wybór jednej z kilku krótkich opcji, wiersz z włącznikiem                                   |
| `Sheet`, `OptionItem`                                                       | arkusz od dołu ekranu i opcja do wyboru, np. zmiana statusu                                                |
| `AppearanceControls`                                                        | ustawienia wyglądu: motyw z tapetą i tryb                                                                  |
| `ProductIcon`, `ProductTitle`                                               | ikona produktu w kolorach motywu, także z nazwą                                                            |

```tsx
import { Button, Card, Screen, TabBar } from "@monorise-team/mobile/ui";
import ListTodo from "lucide-react-native/icons/list-todo";

<Screen style={{ padding: 10, gap: 10 }}>
  <Card fill>{/* ScrollView albo FlatList */}</Card>
  <TabBar tabs={[{ key: "tasks", label: "Zadania", icon: ListTodo }]} active="tasks" onChange={setTab} />
</Screen>;
```

- Ikony importuj pojedynczo z `lucide-react-native/icons/<nazwa>`, bo import z głównej paczki dołącza do aplikacji cały zestaw.
- Na liście używaj jednej karty z przewijaną treścią, a nie osobnej karty na każdy wiersz: każda karta rozmywa tło osobno.
- Android 11 i starsze nie rozmywają tła, więc karta jest tam prawie nieprzezroczysta. Od Androida 12 siła rozmycia i nasycenie są przeliczone z tego samego tokenu co w przeglądarce (`src/glass.ts`).
- `Screen` ustawia też kolor przycisków systemu na dole Androida. Żeby pasek był przezroczysty, dodaj w `app.config.ts` aplikacji `plugins: [["expo-navigation-bar", { enforceContrast: false }]]`.
- `MobileThemeProvider` bierze tryb jasny albo ciemny z telefonu; `mode="light"` i `mode="dark"` ustawiają go na stałe.
- Wygląd wybrany w ustawieniach pamięta `createAppearanceStore("kivotasks.appearance", { theme: productThemes.kivotasks, mode: "system" })`. Odczyt jest natychmiastowy, więc aplikacja nie miga innym motywem przy starcie.
- `Sheet` otwiera się nad całym ekranem i zamyka tłem, krzyżykiem albo gestem powrotu Androida. Nie otwieraj jednego arkusza z drugiego.
- Kolory etykiet i statusów, które wybierają osoby, bierz z `labelColors` w `@monorise-team/tokens`.
- Własne widoki biorą kolory z `useMobileTheme().colors`, a odstępy i zaokrąglenia z `gap` i `radius`, nigdy z wartości wpisanych na sztywno.
- `SignInCard` milczy, gdy osoba sama zamknie ekran logowania, a przy błędzie pokazuje jedno proste zdanie.
- Elementy obejrzysz bez telefonu w katalogu komponentów (`pnpm dev`, sekcja „Aplikacja na telefon”): rysuje je react-native-web.

Zapis telefonu do powiadomień push dojdzie w kolejnych etapach ADR-0124.
