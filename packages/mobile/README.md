# @monorise-team/mobile

Wspólne części aplikacji Monorise na telefon (Expo, iPhone i Android): logowanie kontem Monorise, systemowy sejf, motyw i podstawowe elementy ekranów. Decyzje: ADR-0050 (osobne sesje aplikacji), ADR-0091 (wygląd z tokenów), ADR-0110 (aplikacje na telefon) i ADR-0124 (KivoTasks na telefonie).

Przykład: Jan z Acme otwiera KivoTasks na telefonie. Aplikacja pokazuje ekran logowania Monorise w przeglądarce systemowej, Jan wybiera konto i wraca do aplikacji. Hasła aplikacja nigdy nie widzi.

| Import                     | Do czego                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `@monorise-team/mobile`    | logowanie w Expo (`createExpoSignIn`), sejf (`createSecureTokenStore`) i sesja (`createAppSession`)  |
| `@monorise-team/mobile/ui` | motyw (`MobileThemeProvider`, `useMobileTheme`) i elementy: ekran, karta, tekst, przycisk, logowanie |

Paczka ma `expo`, `react-native`, `react-native-safe-area-context` i moduły `expo-*` jako zależności równorzędne: zainstaluj je w aplikacji w wersjach swojego SDK (`npx expo install expo-crypto expo-linking expo-secure-store expo-web-browser react-native-safe-area-context`).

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
import { productNames, productThemes } from "@monorise-team/tokens";

export function App() {
  return (
    <MobileThemeProvider theme={productThemes.kivotasks}>
      <Screen>
        <SignInCard product={productNames.kivotasks} onSignIn={() => session.signIn()} />
      </Screen>
    </MobileThemeProvider>
  );
}
```

- `MobileThemeProvider` bierze tryb jasny albo ciemny z telefonu; `mode="light"` i `mode="dark"` ustawiają go na stałe.
- Własne widoki biorą kolory z `useMobileTheme().colors`, nigdy z wartości wpisanych na sztywno.
- `SignInCard` milczy, gdy osoba sama zamknie ekran logowania, a przy błędzie pokazuje jedno proste zdanie.
- Elementy obejrzysz bez telefonu w katalogu komponentów (`pnpm dev`, sekcja „Aplikacja na telefon”): rysuje je react-native-web.

Zapis telefonu do powiadomień push dojdzie w kolejnych etapach ADR-0124.
