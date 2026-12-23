# @monorise-team/auth

Logowanie produktów Monorise przez MonoriseCore (`auth.monorise.studio`): sprawdzanie tokenów, OAuth 2.1 z PKCE, sesje BFF w Next.js i wtyczka Fastify. Decyzje: ADR-0022 (OAuth i osobne sesje aplikacji), ADR-0023 (kontrakt tokenu), ADR-0050 (BFF), ADR-0098 (sesja BFF w zaszyfrowanym ciasteczku dla aplikacji bez bazy), ADR-0037 (firma zawsze z tokenu).

Przykład: Anna (Owner firmy Acme) loguje się w AvenMail (produkt z bazą) — przeglądarka dostaje ciasteczko z losowym identyfikatorem, a tokeny z Core leżą zaszyfrowane w bazie AvenMail. Gdy Anna wchodzi do MonorisePortal (aplikacja bez własnej bazy), jej tokeny i dane sesji są zaszyfrowane w jednym ciasteczku `HttpOnly` i nie da się ich odczytać ze skryptów. Ta sama Anna w aplikacji na telefon loguje się przez przeglądarkę systemową i wysyła do API produktu token z Core.

| Import                         | Do czego                                                                                           |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `@monorise-team/auth`          | sprawdzanie tokenów (`createTokenVerifier`), kontekst firmy, funkcje OAuth niezależne od platformy |
| `@monorise-team/auth/next`     | sesje BFF: logowanie, powrót z Core, wylogowanie, `withAuth`, `authenticate` i obsługa `proxy.ts`  |
| `@monorise-team/auth/fastify`  | wtyczka Fastify (`request.authenticate()`), np. dla Core API                                       |
| `@monorise-team/auth/app`      | logowanie i sesja aplikacji na telefon i komputer (`createAppSignIn`, `createAppSession`)          |
| `@monorise-team/auth/operator` | sesja operatora Monorise, tylko dla MonoriseAdmin (`createOperatorAuth`)                           |

## Wybór trybu sesji BFF

`createWebAuth` wymaga podania dokładnie jednego z dwóch trybów sesji (przekazanie obu naraz albo żadnego rzuca błąd przy starcie):

| Tryb                                               | Kiedy wybrać                                                  | Gdzie leżą tokeny z Core                                                    |
| -------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `store` (albo `session: { mode: "store", store }`) | Produkty z własną bazą danych (TimoTime, AvenMail) — ADR-0050 | Zaszyfrowane w tabeli sesji w bazie produktu; ciasteczko ma tylko losowe ID |
| `session: { mode: "cookie" }`                      | Aplikacje bez własnej bazy (MonorisePortal) — ADR-0098        | Zaszyfrowane (AES-256-GCM) bezpośrednio w ciasteczku sesji `HttpOnly`       |

## Aplikacja Next.js z bazą danych (`store`, ADR-0050)

Klient musi być zarejestrowany w Core (lokalnie `pnpm oauth:seed` w MonoriseCore) z adresem powrotu `<appUrl>/api/auth/callback`. Logowanie od razu obejmuje wszystkie API z `resources`; o token dla API spoza tej listy Core później odmówi.

```ts
// src/server/auth.ts
import { createWebAuth } from "@monorise-team/auth/next";

export const auth = createWebAuth({
  issuer: process.env.CORE_AUTH_URL!, // http://localhost:3100
  clientId: "avenmail-web",
  clientSecret: process.env.AVEN_OAUTH_CLIENT_SECRET,
  appUrl: process.env.AVEN_APP_URL!, // http://aven-mail.localhost:3000
  resources: [process.env.AVEN_API_URL!, process.env.CORE_API_URL!], // pierwsze: API produktu
  secret: process.env.AVEN_SESSION_SECRET!, // wygeneruj: openssl rand -base64 32
  store: sessionStore, // SessionStore na tabeli sesji produktu
});
```

```ts
// src/app/api/auth/sign-in/route.ts   (GET ?returnTo=/skrzynka)
// „Przełącz konto” (ADR-0116): /api/auth/sign-in?prompt=select_account&returnTo=/skrzynka
// Wskazanie konta: ?login_hint=anna%40beta.com (zalogowane w Core wybiera się samo, inne wpisuje adres)
export const GET = (request: Request) => auth.signIn(request);
// src/app/api/auth/callback/route.ts
export const GET = (request: Request) => auth.callback(request);
// src/app/api/auth/sign-out/route.ts  (tylko POST z adresu aplikacji)
export const POST = (request: Request) => auth.signOut(request);
```

```ts
// trasa API: przeglądarka (ciasteczko) albo aplikacja na telefon i komputer (Authorization: Bearer)
const result = await auth.authenticate(request);
result.context.organizationId; // firma zawsze z tokenu albo sesji
if (result.via === "session") {
  await result.session.accessToken(process.env.CORE_API_URL); // token dla Core API
}

// Server Component
const session = await auth.getSessionFromCookie((await cookies()).get(auth.cookieName)?.value);
```

## Aplikacja Next.js bez bazy (`session: { mode: "cookie" }`, ADR-0098)

W aplikacjach bez własnej bazy (np. MonorisePortal, MonoriseAdmin) nie przekazuj `store` — wybierz `session: { mode: "cookie" }`. Trasy `sign-in`, `callback` i `sign-out` wyglądają tak samo jak w trybie `store`.

```ts
// src/server/auth.ts
import { createWebAuth } from "@monorise-team/auth/next";

export const auth = createWebAuth({
  issuer: process.env.CORE_AUTH_URL!,
  clientId: "portal-web",
  clientSecret: process.env.PORTAL_OAUTH_CLIENT_SECRET,
  appUrl: process.env.PORTAL_APP_URL!,
  resources: [process.env.CORE_API_URL!],
  secret: process.env.PORTAL_SESSION_SECRET!, // wygeneruj: openssl rand -base64 32
  session: { mode: "cookie" },
});
```

### Trasy API: zalecany wzorzec `auth.withAuth`

Gdy token dostępu wygasa, `authenticate(request)` oraz `session.accessToken(resource)` odświeżają go w Core (Core obraca wtedy token odświeżania). Jeśli trasa zwróci błąd albo rzuci wyjątek bez odesłania nowego ciasteczka, przeglądarka zostanie ze starym tokenem odświeżania. Dlatego zalecanym sposobem pisania tras API jest `auth.withAuth` — zawsze dołącza najnowsze ciasteczko sesji do odpowiedzi, również na ścieżkach błędu (`AuthError`, `AuthUnavailableError` i własne `onError`):

```ts
// src/app/api/me/route.ts
import { auth } from "@/server/auth";

export const GET = (request: Request) =>
  auth.withAuth(request, async (result) => {
    const coreToken = result.via === "session" ? await result.session.accessToken() : null;
    // Wywołaj Core API z coreToken...
    return Response.json({ data: { accountId: result.context.accountId } });
  });
```

Jeśli korzystasz bezpośrednio z `auth.authenticate(request)`, zawsze przekaż wynik do `applySessionCookies(response, result)` i **zwróć odpowiedź zwróconą przez funkcję** (na odpowiedziach z niemutowalnymi nagłówkami, takich jak `Response.redirect()` czy wynik `fetch()`, funkcja tworzy nową kopię `Response` z dołączonym `Set-Cookie`, a dla istniejącego ciasteczka tej samej nazwy podmienia je bez duplikowania):

```ts
const result = await auth.authenticate(request);
const response = Response.redirect(new URL("/pulpit", request.url));
return applySessionCookies(response, result);
```

### Wzorzec dla Server Components (`proxy.ts`)

Server Components w Next.js nie mogą ustawiać nagłówka `Set-Cookie`, więc w trybie `cookie` metoda `getSessionFromCookie(value)` domyślnie ma `refresh: false` i **nie wywołuje Core** (zwraca `null`, jeśli token główny wygasł, a `accessToken()` rzuca `AuthError UNAUTHENTICATED`, gdy token dla zasobu wygasł lub nie ma go w ciasteczku). Przekazanie `{ refresh: true }` służy wyłącznie miejscom, w których sam zapisujesz `session.setCookies` do odpowiedzi (np. Route Handler lub Server Action).

Odświeżanie przed renderowaniem strony odbywa się w `proxy.ts`: `auth.getSession(request)` ma szerszy zapas wyprzedzający (`proxyRefreshMarginSeconds`, domyślnie **120 s**, wobec **30 s** w `refreshMarginSeconds` dla `authenticate()`), dzięki czemu nawigacja odświeża ciasteczko zawczasu. `forwardSessionCookie` przekazuje świeże ciasteczko do Server Componentu w tym samym żądaniu, a `applySessionCookies` odsyła je przeglądarce:

```ts
// src/proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import { applySessionCookies, forwardSessionCookie } from "@monorise-team/auth/next";
import { auth } from "@/server/auth";

export async function proxy(request: NextRequest) {
  const session = await auth.getSession(request);
  const headers = forwardSessionCookie(request, session);
  const response = NextResponse.next({ request: { headers } });
  return applySessionCookies(response, session);
}
```

> **Uwaga (CSRF):** `auth.getSession(request)` **nie sprawdza CSRF** — używaj go tylko do odczytu (np. nawigacji w `proxy.ts`). W trasach zmieniających stan (`POST`, `PATCH`, `DELETE`) zawsze używaj `auth.withAuth()` albo `auth.authenticate()`.

W Server Component odczytujesz już świeżą sesję bez odpytywania Core:

```ts
// src/app/page.tsx
import { cookies } from "next/headers";
import { auth } from "@/server/auth";

const session = await auth.getSessionFromCookie((await cookies()).get(auth.cookieName)?.value);
```

## Bezpieczeństwo, odświeżanie i ograniczenia

- **Sekret sesji:** musi mieć co najmniej **32 losowe bajty** wygenerowane np. przez `openssl rand -base64 32` — nigdy nie używaj hasła ani frazy wpisanej z klawiatury. Przy wymianie podaj `secret: [nowy, stary]`, a po 30 dniach sam nowy; nowy klucz szyfruje nowe i odświeżane sesje, a stary nadal otwiera istniejące ciasteczka i wiersze bazy.
- **Sesje w bazie (`store`):** `SessionStore` zapisuje skrót identyfikatora z ciasteczka, konto, firmę, koniec ważności i zaszyfrowane dane (AES-256-GCM, klucz wyprowadzony z `secret` pod celem `"session"`). Po dezaktywacji konta usuń jego sesje po `accountId`. `memorySessionStore()` służy tylko testom.
- **Sesje w ciasteczku (`cookie`) i wiązanie z aplikacją:** dane sesji i tokeny są szyfrowane kluczem wyprowadzonym przez HKDF-SHA-256 (`AES-256-GCM`) związanym z `issuer`, `clientId`, originem `appUrl` oraz nazwą ciasteczka (`cookieName`), a dodatkowo sprawdzane jest `clientId` w odczytanym kontekście. Ciasteczko jednej aplikacji nie otworzy się w innej, nawet jeśli dzielą sekret. To samo wiązanie dotyczy ciasteczka transakcji OAuth (w obu trybach — wdrożenie tej zmiany unieważnia wyłącznie logowania będące w trakcie powrotu z Core, które użytkownik po prostu ponawia).
- **Flagi i nazwa ciasteczka:** `HttpOnly`, `SameSite=Lax`, `Path=/`, a na HTTPS dodatkowo `Secure` i wymagany przedrostek `__Host-` (na HTTP przedrostki `__Host-` i `__Secure-` są zabronione; w nazwie niedozwolone są `;`, `=`, białe znaki i znaki sterujące). Podrobione, uszkodzone, przeterminowane, zbyt długie (> 8192 znaków) lub zaszyfrowane obcym kluczem ciasteczko jest traktowane jak brak sesji (bez wycieku wyjątku).
- **Limit rozmiaru ciasteczka:** domyślny limit zaszyfrowanej wartości to **3800 bajtów** (z zapasem poniżej limitu 4096 bajtów w przeglądarkach; w praktyce mieści 1–2 aktywne zasoby w `resources`, limit można zmienić przez `session.maxCookieBytes`). Przy przekroczeniu limitu na logowaniu rzucany jest czytelny błąd (a wydany token odświeżania jest sprzątany w Core). Przy przekroczeniu limitu po rotacji podczas odświeżania biblioteka najpierw zrzuca tokeny innych zasobów (zostawiając żądany i główny, a w ostateczności sam żądany), żeby nie zgubić obróconego tokenu odświeżania; błąd rzuca dopiero, gdy nawet pojedynczy zasób się nie mieści.
- **Odświeżanie, rotacja i równoczesne żądania:** token dostępu żyje 5 minut, więc co kilka minut Core potwierdza, że konto może dalej pracować (w trybie `cookie` dezaktywacja konta lub wylogowanie w Core zadziałają najpóźniej po wygaśnięciu bieżącego tokenu dostępu). W ramach jednego procesu równoczesne żądania jednej sesji są kolejkowane i korzystają z krótkiej pamięci podręcznej (30 s), a `setCookies` zawsze odczytuje najnowsze ciasteczko sesji w procesie — spóźniona odpowiedź nie nadpisze w przeglądarce nowszego obróconego ciasteczka. Między osobnymi procesami (np. równoczesne wywołania w osobnych instancjach serverless) Core zwraca tę samą odpowiedź odświeżenia w oknie `refreshTokenReuseInterval` (20 s; jednorazowa powtórka po ~100 ms pokrywa ~5 ms lukę zapisu w Core). Poza tym oknem (lub gdy okno wynosi 0 s) ponowne użycie starego tokenu odświeżania unieważnia całą rodzinę tokenów tej aplikacji dla konta (RFC 9700) i kończy się czystym `401 UNAUTHENTICATED` — użytkownik musi się wtedy zalogować ponownie.
- **Błędy i nagłówek `Authorization`:** błędy OAuth `invalid_grant` (także `mfa_required`, bez powtórki), `invalid_request` (usunięte konto) i `invalid_scope` (obcięte zakresy) przy odświeżaniu kończą sesję (`null` / `AuthError UNAUTHENTICATED` 401). Błędy konfiguracji klienta (`invalid_client`, `unauthorized_client`, `invalid_target`) oraz niedostępność Core dają `AuthUnavailableError` (503) — surowy `OAuthError` nigdy nie ucieka z `getSession()` ani `authenticate()`. Jeśli żądanie zawiera niepusty, lecz niepoprawny nagłówek `Authorization` (np. `Basic …` albo puste `Bearer `), `authenticate()` od razu odrzuca je kodem 401 zamiast wracać do ciasteczka.
- **Bezpieczeństwo logowania i wylogowania:** PKCE, `state`, `nonce` i parametr `iss` (RFC 9207) przy każdym logowaniu; `returnTo` tylko jako ścieżka w aplikacji; zmiany przez ciasteczko (`POST`, `PATCH`, `DELETE`) tylko z adresu aplikacji (CSRF). Przy ponownym logowaniu poprzednia niewygasła sesja przeglądarki jest usuwana i jej token odświeżania jest unieważniany w Core **przed** wymianą kodu na nowe tokeny, żeby ewentualna rotacja starej sesji nie unieważniła nowo wydanej rodziny tokenów. Wygasłych sesji nie unieważniamy ponownie w Core.

## Serwer Fastify

```ts
import { monoriseAuth } from "@monorise-team/auth/fastify";

await app.register(monoriseAuth, { issuer: "https://auth.monorise.studio", audience: "https://api.monorise.studio" });
app.get("/v1/me", async (request) => {
  const context = await request.authenticate(); // AuthError 401 bez ważnego tokenu
});
```

## Drugi składnik logowania (MFA, ADR-0117)

- **`session.mfa` i `context.mfa`** (`true` albo `false`): czy sesja Core, z której pochodzi token, przeszła drugi składnik (kod z aplikacji, kod zapasowy, klucz dostępu albo zaufane urządzenie). Token bez pola i sesja zapisana przed tą wersją dają `false`.
- **Wymusza Core, nie produkt.** Gdy konto musi mieć MFA (Owner, uprawnienie oznaczone `mfa: true` w `definePermissions`, wymóg całej firmy), a sesja go nie przeszła, Core odmawia odświeżenia tokenu: `invalid_grant` z opisem `mfa_required` (`MFA_REQUIRED`). Biblioteka kończy wtedy sesję od razu, bez powtórki, a przy następnym logowaniu Core prosi o drugi składnik albo o jego ustawienie. Przykład: Anna dostaje w HiraHR rolę z `hirahr.sensitive.read` w trakcie sesji bez MFA; najpóźniej po 5 minutach HiraHR wysyła ją do logowania.
- **Obrona w głąb (opcjonalnie):** przy najbardziej wrażliwych operacjach produkt może dodatkowo wymagać `context.mfa === true` i odpowiedzieć 403, gdy go nie ma.

## Tryb wsparcia (ADR-0119)

Operator Monorise wchodzi do aplikacji za zgodą Ownera i ogląda dane firmy tylko do odczytu. Produkt włącza to opcją `support`; bez niej biblioteka odrzuca tokeny wsparcia już przy logowaniu.

```ts
export const auth = createWebAuth({
  // …
  support: {
    product: "timotime",
    // Katalog tras produktu, ten sam, z którego powstaje OpenAPI (`method`, `path` z `{parametrami}`, `summary`).
    routes: ROUTE_LIST,
    // Trasy, które nie pokazują danych firmy.
    skip: ["/api/v1/me"],
    // Wpis w dzienniku firmy w Core (`core:audit.write`). Musi rzucić błąd, gdy zapis się nie udał.
    record: (entry) => recordAuditEntry(entry, { required: true }),
  },
});
```

- **`session.support` i `context.support`** (`{ grantId, operatorId, expiresAt }`) mówią, że to operator. `accountId` i `employeeId` to wtedy identyfikator wejścia, a nie osoby z firmy, więc nie zapisuj ich jako autora ani właściciela danych. `expiresAt` podaj do `SupportBanner` z `@monorise-team/ui`.
- **Tylko odczyt.** `authenticate()` i `withAuth()` przepuszczają `GET` i `HEAD` tras z katalogu. Każde inne żądanie operatora kończy się `SupportModeError` (`AuthError` z kodem `PERMISSION_DENIED`, 403). Trasa `GET` spoza katalogu, np. powrót z logowania w GitHubie, też jest zablokowana.
- **Dziennik.** Zanim trasa zwróci dane, biblioteka woła `record` z wpisem `<produkt>.support.viewed`: szablon trasy, jej opis oraz identyfikatory i daty z adresu. Tekst z wyszukiwarki nie trafia do dziennika. Ten sam widok zapisuje najwyżej raz na 15 minut (`repeatAfterSeconds`). Gdy zapis się nie uda, operator nie dostaje danych (`AuthUnavailableError`, 503).
- **Koniec.** Sesja trwa najwyżej do końca zgody. Gdy Owner odwoła zgodę, Core odmawia odświeżenia (`support_access_ended`, `SUPPORT_ACCESS_ENDED`) i sesja kończy się najpóźniej po 5 minutach.
- **Czego nie obejmuje.** `getSession()` i `getSessionFromCookie()` zwracają dla operatora `null`, bo nie zapisują dziennika. Token wsparcia w nagłówku `Authorization` i w serwerze Fastify zawsze jest odrzucany.

Uprawnienia operatora daje migawka z Core: tylko te z `support: true` w manifeście produktu. Cały tryb sprawdza `support` w `defineProductContractTests` z `@monorise-team/testing`.

## Operatorzy Monorise (tylko MonoriseAdmin, ADR-0025)

Operator nie jest osobą z żadnej firmy: loguje się kluczem dostępu na osobnym serwerze (`apps/operator-auth` w MonoriseCore) i dostaje inny token. Dlatego ma osobne wejście w bibliotece, a produkty dalej używają `createWebAuth`.

```ts
import { createOperatorAuth } from "@monorise-team/auth/operator";
import { createCoreAdminClient } from "@monorise-team/sdk/admin";

export const auth = createOperatorAuth({
  issuer: "http://operators.localhost:3110",
  clientId: "monorise-admin",
  clientSecret: process.env.OPERATOR_CLIENT_SECRET!,
  appUrl: "http://admin.localhost:3800",
  audience: "http://localhost:3200/core/admin/v1",
  secret: process.env.SESSION_SECRET!,
  afterSignOut: "/signed-out",
  errorPath: "/signed-out",
});

export const GET = (request: Request) =>
  auth.withAuth(request, async (session) => {
    const core = createCoreAdminClient({
      baseUrl: "http://localhost:3200",
      getAccessToken: () => session.accessToken(),
    });
    return Response.json(await core.listOrganizations());
  });
```

- **`session.operator`** ma `id`, `name` i `email`. Firmy ani pracownika w tej sesji nie ma.
- **Tylko token operatora.** Token z firmą (`org_id`), pracownikiem, trybem wsparcia albo wydany innej aplikacji (`azp`) jest odrzucany, także przy logowaniu. W drugą stronę `createWebAuth`, `createTokenVerifier` i wtyczka Fastify odrzucają token operatora.
- **Sesja** jest zawsze w zaszyfrowanym ciasteczku i trwa najwyżej 12 godzin, tak jak w logowaniu operatorów. Gdy tamta sesja się skończy albo konto zostanie wyłączone, dostęp kończy się najpóźniej po 5 minutach.
- **Wylogowanie** (`POST`) kończy też sesję w logowaniu operatorów, więc następne wejście wymaga klucza. Gdy tamten serwer nie odpowie, biblioteka wraca na `errorPath` z `auth_error=sign_out`: aplikacja jest wylogowana, ale sesja logowania może jeszcze trwać.
- **Nagłówek `Authorization`** jest odrzucany (401), a zmiany działają tylko z adresu aplikacji (CSRF).

## Aplikacje na komputer i telefon

Logują się przez przeglądarkę systemową (RFC 8252) jako klienci publiczni, bez sekretu, a token odświeżania trzymają w systemowym sejfie (Keychain, Keystore). W Expo użyj gotowego [`@monorise-team/mobile`](../mobile). Inna platforma (np. Tauri) podaje do `@monorise-team/auth/app` trzy funkcje i sejf:

```ts
import { createAppSession, createAppSignIn } from "@monorise-team/auth/app";

const signIn = createAppSignIn({
  issuer: "https://auth.monorise.studio",
  clientId: "avenmail-desktop",
  redirectUri: "avenmail://oauth/callback",
  resources: ["https://avenmail.monorise.studio", "https://api.monorise.studio"],
  platform: { openSignIn, randomBytes, sha256 },
});
const session = createAppSession(signIn, { read, write });
```

- Logowanie sprawdza `state`, `iss`, `nonce` i PKCE, zawsze pokazuje wybór konta (`prompt=select_account`, ADR-0116) i przyjmuje powrót tylko pod własny adres. Zamknięte okno to `SignInCancelledError`, czyli nie błąd do pokazania.
- `session.accessToken()` podaje token API produktu, a `session.accessToken(resource)` token innego API. Odświeżenia idą po kolei, bo Core przy każdym wymienia token odświeżania, a powrót starego unieważnia całą sesję.
- Sesja kończy się tylko po wylogowaniu albo odmowie Core (`SessionExpiredError`). Brak sieci jej nie kończy.
- Wylogowanie w trakcie odświeżania nie przywraca sesji: spóźnione tokeny są od razu unieważniane.

## Ograniczenia

- Tokeny OAuth z Core nie mają na razie pola `amr` (metody logowania): biblioteka logowania w Core traktuje je jako zastrzeżone, więc `context.methods` jest pustą listą. Drugi składnik logowania przekazuje pole `mfa` (niżej).
- Tryb `cookie` wymaga przesyłania odświeżonego ciasteczka przez `auth.withAuth` (albo `applySessionCookies`) w trasach API i przez `proxy.ts` dla Server Components; pominięcie tego kroku po rotacji tokenu odświeżania przerwie sesję przy kolejnym odświeżeniu.
