# @monorise-team/mobile

Wspólne części aplikacji Monorise na telefon (Expo, iPhone i Android): logowanie kontem Monorise (także kodem QR), systemowy sejf, motyw i podstawowe elementy ekranów. Decyzje: ADR-0050 (osobne sesje aplikacji), ADR-0091 (wygląd z tokenów), ADR-0110 (aplikacje na telefon), ADR-0124 (KivoTasks na telefonie) i ADR-0126 (logowanie kodem QR).

Przykład: Jan z Acme otwiera KivoTasks na telefonie. Aplikacja pokazuje ekran logowania Monorise w przeglądarce systemowej, Jan wybiera konto i wraca do aplikacji. Hasła aplikacja nigdy nie widzi.

| Import                          | Do czego                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@monorise-team/mobile`         | logowanie w Expo (`createExpoSignIn`), sejf (`createSecureTokenStore`), sesja (`createAppSession`) i zapamiętany wygląd (`createAppearanceStore`) |
| `@monorise-team/mobile/ui`      | motyw (`MobileThemeProvider`, `useMobileTheme`) i elementy ekranów w wyglądzie wersji webowej                                                     |
| `@monorise-team/mobile/scanner` | skaner kodu QR do logowania (`createQrScanner`)                                                                                                   |
| `@monorise-team/mobile/push`    | powiadomienia push (`createPushNotifications`): zgoda, zapis telefonu w Core i otwarcie ekranu z powiadomienia                                    |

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

## Logowanie kodem QR

Na nowym telefonie Jan nie musi wpisywać hasła (ADR-0126). Na komputerze otwiera swoje konto Monorise i wybiera „Zaloguj telefon”, a w aplikacji „Zaloguj kodem QR”. Po zeskanowaniu wpisuje na komputerze numer z telefonu, a na telefonie wybiera „Kontynuuj”.

```tsx
import { createQrScanner } from "@monorise-team/mobile/scanner";

export const scanQrCode = createQrScanner();

<SignInCard product="kivotasks" onSignIn={session.signIn} onScanQrCode={scanQrCode} />;
```

Potrzebne są `npx expo install expo-camera` i ustawienia w `app.config.ts`:

```ts
plugins: [
  [
    "expo-camera",
    {
      cameraPermission: "KivoTasks używa aparatu tylko do zeskanowania kodu QR przy logowaniu.",
      microphonePermission: false,
      recordAudioAndroid: false,
    },
  ],
],
android: { blockedPermissions: ["android.permission.CAMERA"] },
```

- **Przekaż `session.signIn` bez opakowania** (albo `(options) => session.signIn(options)`). Karta podaje w nim treść kodu, a `() => session.signIn()` by ją zgubiło i otworzyło zwykłe logowanie.
- **Tylko kod swojego Core.** Aplikacja sprawdza adres w kodzie. Kod z innej strony albo innego środowiska odrzuca, zanim cokolwiek otworzy.
- **Kod nie trafia do logów.** Idzie w adresie po `#`, a reszta logowania (PKCE, `state`, `nonce`) jest taka sama jak zwykle.
- **iPhone** pyta o aparat dopiero po stuknięciu przycisku. **Android** nie pyta, bo skanuje aplikacja Google, więc naszej aplikacji zgoda na aparat nie jest potrzebna.
- **Bez skanera systemowego** (np. Android bez usług Google) `createQrScanner` zwraca `undefined`, a karta nie pokazuje przycisku. W symulatorze iPhone'a przycisk jest, ale skaner się nie otworzy, bo symulator nie ma aparatu.

## Powiadomienia push

Powiadomienia wysyła Core (ADR-0124), a aplikacja zapisuje w nim telefon. Przykład: Ewa przypisuje Janowi zadanie, a Jan widzi na telefonie „Nowe zadanie dla Ciebie: MAG-12”. Dotknięcie otwiera to zadanie.

```ts
import { createPushNotifications } from "@monorise-team/mobile/push";

export const push = createPushNotifications({
  session,
  coreApiUrl: "https://api.monorise.studio",
  projectId: Constants.expoConfig?.extra?.eas?.projectId,
  channelName: "Powiadomienia",
  storageKey: "kivotasks.push-device",
});

await push.enable(); // okno systemu z pytaniem o zgodę
const stop = push.onOpen((path) => openScreen(path)); // np. "/issue/MAG-12"
await push.signOut(); // zamiast session.signOut()
```

Potrzebne są `npx expo install expo-notifications`, wtyczka w `app.config.ts` (`["expo-notifications", { defaultChannel: "default", icon, color }]`; `icon` to `app.png.notification` z `@monorise-team/ui/icons/manifest.json`, bo Android pokazuje samą sylwetkę ikony) i klient aplikacji zapisany w Core jako `phoneClientId` produktu.

- **Utwórz je raz, obok sesji.** Telefon sam zapisuje się w Core po zalogowaniu i przy otwarciu aplikacji (najwyżej raz na godzinę), o ile jest zgoda.
- **Zgoda** (`push.state()`): `on`, `ask` (można zapytać), `blocked` (włączy ją tylko osoba w ustawieniach systemu, `Linking.openSettings()`) albo `unavailable` (Expo Go albo brak projektu Expo). Zanim zapytasz, wyjaśnij po co. Aplikacja musi działać także bez zgody.
- **Wylogowanie** usuwa telefon z Core i wyrejestrowuje go w systemie, więc kolejna osoba nie zobaczy cudzych powiadomień. Bez sieci iPhone przestaje je dostawać od razu, a Android przy następnym otwarciu aplikacji z siecią.
- **Ścieżkę z powiadomienia** aplikacja zamienia na ekran sama i pomija te, których nie zna.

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
| `ListItem`, `Separator`, `EmptyState`, `Skeleton`                           | listy (także z zaznaczaniem wierszy), puste stany i szkielety wczytywania                                  |
| `ToastProvider`, `useToast`                                                 | krótki komunikat nad dolnym paskiem, np. „Przeniesiono do Archiwum” z „Cofnij”                             |
| `AppText`, `Button`, `IconButton`, `Badge`, `IconLabel`, `Avatar`, `Banner` | teksty, przyciski (także małe, `size="sm"`), etykiety, ikona z tekstem, osoby i komunikaty                 |
| `TextField`, `SegmentedControl`, `SwitchItem`                               | pole tekstowe, wybór jednej z kilku krótkich opcji, wiersz z włącznikiem                                   |
| `SwitchColumnsHeader`, `SwitchColumnsItem`                                  | nazwy kolumn i wiersz z osobnym włącznikiem w każdej, np. „E-mail” i „Telefon”                             |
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
- `ToastProvider` umieść raz, w `MobileThemeProvider`, wokół nawigacji. `toast({ id: "send", … })` zastępuje komunikat o tym samym `id`, a `duration: Infinity` zostawia go do zamknięcia (np. błąd, na który ktoś ma zareagować). Ekran otwarty jako okno systemu (`fullScreenModal`) zasłania komunikaty, więc błąd z takiego ekranu pokaż w nim.
- Zaznaczanie na liście: `onLongPress` w `ListItem` je zaczyna, a podane `selected` (`true` albo `false`) zamienia wiersze w pola wyboru.
- Kolory etykiet i statusów, które wybierają osoby, bierz z `labelColors` w `@monorise-team/tokens`.
- Własne widoki biorą kolory z `useMobileTheme().colors`, a odstępy i zaokrąglenia z `gap` i `radius`, nigdy z wartości wpisanych na sztywno.
- `SignInCard` milczy, gdy osoba sama zamknie ekran logowania, a przy błędzie pokazuje jedno proste zdanie.
- Elementy obejrzysz bez telefonu w katalogu komponentów (`pnpm dev`, sekcja „Aplikacja na telefon”): rysuje je react-native-web.
