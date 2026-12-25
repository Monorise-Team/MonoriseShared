# @monorise-team/testing

Wspólna biblioteka testów zgodności produktów Monorise z Core (ADR-0046, ADR-0075). Zapewnia testowego wystawcę kluczy i tokenów EdDSA, atrapę MonoriseCore (JWKS, OAuth `client_credentials`, `/core/v1/me`, migawkę uprawnień, katalog pracowników, jednostek i kalendarz dni wolnych firmy, rejestrację manifestów, kanał i publikację zdarzeń oraz wpisy audytu produktów), budowniczych danych firmy, gotowe testy kontraktu produktu (dla Vitesta i dowolnego innego runnera), test izolacji firm (RLS) oraz budowniczych zdarzeń z katalogu `@monorise-team/events`.

`vitest` jest opcjonalną zależnością równorzędną (`peerDependenciesMeta.vitest.optional = true`) i jest importowany leniwie wyłącznie w `defineProductContractTests` oraz `defineTenantIsolationTests`. Pozostałe funkcje działają bez Vitesta.

## Zakres sprawdzeń względem kontraktu produktu (ADR-0046)

| Obszar / obowiązek                                                       | Stan                      | Co sprawdza biblioteka                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Obowiązek 1** — logowanie i uprawnienia (`@monorise-team/permissions`) | **gotowe**                | Każda chroniona trasa odrzuca: brak tokenu (`401 UNAUTHENTICATED`), token dla innego odbiorcy (`aud`), obcy klucz, token wygasły, innego wystawcę (`iss`), brak `org_id` oraz poprawny token osoby bez uprawnienia w migawce (`403 PERMISSION_DENIED`).              |
| **Obowiązek 2** — reakcja na zdarzenia z Core                            | **częściowo / planowane** | Dziś dostępny jest budowniczy koperty `organization.permissions.changed` (`buildPermissionsChangedEvent`) do testowania odbiorców. Pełny zestaw zdarzeń (dezaktywacja, koniec umowy, anonimizacja) dojdzie wraz z nadawcami w Core.                                  |
| **Obowiązek 3** — eksport, usunięcie firmy i anonimizacja (ADR-0041)     | **planowane**             | Zostanie dodane, gdy produkty wdrożą endpointy i zadania eksportu oraz anonimizacji.                                                                                                                                                                                 |
| **Obowiązek 4** — wspólny dziennik zdarzeń (ADR-0039)                    | **planowane**             | Zostanie dodane, gdy produkty zaczną wysyłać `audit.entry.recorded`.                                                                                                                                                                                                 |
| **Obowiązek 5** — dostęp wsparcia Monorise za zgodą klienta (ADR-0119)   | **gotowe**                | Z opcją `support`: operator loguje się przez trasy produktu, żadna trasa nie zmienia danych (`403 PERMISSION_DENIED`), każdy odczyt trafia do dziennika firmy, bez działającego dziennika nie ma danych (`503`), a token wsparcia w nagłówku jest odrzucany (`401`). |
| **Obowiązek 6** — dostęp firmy i konta do produktu (ADR-0051)            | **gotowe**                | Każda chroniona trasa odrzuca z `403 PRODUCT_ACCESS_REQUIRED` osobę z firmy bez aktywnego `Entitlement` oraz konto bez aktywnego `AppAccess`.                                                                                                                        |
| **Obowiązek 7** — opis OpenAPI 3.1 (ADR-0044)                            | **gotowe**                | Wersja `3.1.x`, unikalne `operationId`, `security` na operacjach niepublicznych, koperta `{ data, meta: { requestId }, error }` na sukcesach, wspólny schemat błędu przez `$ref` z `code` i `message`, oraz `limit`, `cursor` i `meta.nextCursor` na listach.        |
| **Koperta błędu** (ADR-0044)                                             | **gotowe**                | Każda odmowa z obowiązków 1 i 6 (oraz osobno `checkErrorEnvelope`) musi mieć kształt `{ data: null, meta: { requestId }, error: { code, message, details: [] } }`.                                                                                                   |
| **Separacja firm / RLS** (ADR-0037)                                      | **gotowe**                | `checkTenantIsolation` i `defineTenantIsolationTests` zapisują wiersze jako firma A i sprawdzają, że firma A je widzi, a firma B nigdy ich nie odczyta.                                                                                                              |

## Szybki start: produkt Next.js BFF (np. TimoTime)

Produkt z warstwą BFF (ADR-0050) często wywołuje Core po adresie URL (`CORE_AUTH_URL`, `CORE_API_URL`) i przyjmuje zarówno tokeny `Authorization: Bearer` (aplikacja mobilna), jak i ciasteczko sesji BFF.

```ts
import { afterAll, beforeAll } from "vitest";
import {
  createFakeCore,
  defineProductContractTests,
  defineTenantIsolationTests,
  type FakeCore,
  type FakeCoreServerHandle,
} from "@monorise-team/testing";

let fakeCore: FakeCore;
let coreServer: FakeCoreServerHandle;

beforeAll(async () => {
  fakeCore = await createFakeCore({
    products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-testowy" }],
  });
  coreServer = await fakeCore.listen();

  process.env.CORE_AUTH_URL = coreServer.url;
  process.env.CORE_API_URL = coreServer.url;
  process.env.TIMOTIME_CORE_JWKS = JSON.stringify(fakeCore.issuer.jwks);
});

afterAll(async () => {
  await coreServer.close();
});

await defineProductContractTests({
  productKey: "timotime",
  audience: "http://time.localhost:3300",
  fakeCore: () => fakeCore,
  // Handler mapujący Web Request na trasy Route Handler Next.js
  handler: (request) => dispatchNextRoute(request),
  // Opcjonalnie dla tras wymagających sesji BFF zamiast Bearer:
  createSession: async ({ accessToken, coreAccessToken }) => ({
    cookie: await issueTestSessionCookie({ accessToken, coreAccessToken }),
  }),
  routes: [
    { method: "GET", path: "/api/v1/time/entries" },
    { method: "POST", path: "/api/v1/time/start", body: { kind: "WORK" } },
    { method: "GET", path: "/api/v1/team/entries" },
  ],
  openApi: () => buildProductOpenApiDocument(),
});

await defineTenantIsolationTests({
  seedAsTenant: (organizationId) => seedTimeEntry(organizationId),
  readAsTenant: (organizationId) => readTimeEntriesWithRls(organizationId),
  cleanup: ({ tenantAId, tenantBId }) => cleanupTenants([tenantAId, tenantBId]),
});
```

## Szybki start: produkt Fastify (API z Bearer JWT)

Dla serwera Fastify możesz przekazać `baseUrl` uruchomionego serwera albo cienki wrapper `handler` korzystający z `app.inject`:

```ts
import { createFakeCore, defineProductContractTests } from "@monorise-team/testing";

const fakeCore = await createFakeCore({
  issuer: "https://auth.monorise.test",
  coreApiUrl: "https://api.monorise.test",
  products: [{ key: "avenmail", clientId: "avenmail-web", clientSecret: "sekret-aven" }],
});

const app = buildAvenServer({
  issuer: fakeCore.issuerUrl,
  keys: fakeCore.issuer.localJWKSet,
  coreApiUrl: fakeCore.coreApiUrl,
  coreFetch: fakeCore.fetch,
});

await defineProductContractTests({
  productKey: "avenmail",
  audience: "https://aven.monorise.test",
  fakeCore,
  handler: async (request) => {
    const url = new URL(request.url);
    const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.text();
    const res = await app.inject({
      method: request.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
      url: `${url.pathname}${url.search}`,
      headers: Object.fromEntries(request.headers.entries()),
      payload: body,
    });
    return new Response(res.rawPayload, {
      status: res.statusCode,
      headers: res.headers as Record<string, string>,
    });
  },
  routes: [
    { method: "GET", path: "/api/v1/mailboxes" },
    { method: "POST", path: "/api/v1/messages", body: { subject: "Test" } },
  ],
  openApi: () => buildAvenOpenApiDocument(),
});
```

## Przykład budowania danych firmy Acme

Budowniczy w `fakeCore.organization(...)` pozwala opisać strukturę jednostek, dostęp firmy (`Entitlement`), dostęp kont do aplikacji (`AppAccess`), role i ich przypisania w zakresie jednostki lub zasobu:

```ts
import { createFakeCore } from "@monorise-team/testing";

const fakeCore = await createFakeCore({
  issuer: "https://auth.monorise.test",
  coreApiUrl: "https://api.monorise.test",
  products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
});

const acme = fakeCore.organization({ name: "Acme", domain: "acme.test" });

const krakow = acme.addUnit({ name: "Oddział Kraków", type: "BRANCH" });
const magazyn = acme.addUnit({ name: "Magazyn Kraków", type: "TEAM", parentId: krakow.id });
const warszawa = acme.addUnit({ name: "Oddział Warszawa", type: "BRANCH" });

acme.grantEntitlement("timotime");

const anna = acme.addEmployee({
  firstName: "Anna",
  lastName: "Nowak",
  email: "anna@acme.test",
  unitIds: [magazyn.id],
  products: ["timotime"],
});

const jan = acme.addEmployee({
  firstName: "Jan",
  lastName: "Kowalski",
  email: "jan@acme.test",
  unitIds: [krakow.id],
  products: ["timotime"],
});

const piotr = acme.addEmployee({
  firstName: "Piotr",
  lastName: "Zieliński",
  email: "piotr@acme.test",
  unitIds: [warszawa.id],
  products: ["timotime"],
});

const kierownik = acme.addRole({
  name: "Kierownik",
  product: "timotime",
  permissions: ["timotime.entries.read", "timotime.entries.approve"],
});

acme.assignRole({
  accountId: jan.accountId,
  roleId: kierownik.id,
  scope: { type: "UNIT", unitId: krakow.id },
});

// Podpisany token Jana dla API produktu (z org_id, employee_id i authz_rev z atrapy Core)
const janToken = await acme.signUserToken(jan.accountId, {
  audience: "https://time.monorise.test",
});

// Ten sam token po drugim składniku logowania (pole `mfa`, ADR-0117; domyślnie `false`, `null` pomija pole)
const janMfaToken = await acme.signUserToken(jan.accountId, { audience: "https://time.monorise.test", mfa: true });
```

Rejestracja manifestu przyjmuje `mfa: true` jak Core (ADR-0117): zmiana samego oznaczenia liczy się jako `updated`, brak pola oznacza `false`, a `fakeCore.registrations.permissions` zapisuje manifest z tym polem.

`GET /core/v1/me` zwraca też pole `apps` (`products` i `portal`) wyliczone na podstawie aktywnych `Entitlement`, `AppAccess`, roli Ownera oraz aktywnych przypisań ról z uprawnieniem `core.*` (ADR-0118).

Ten sam scenariusz można zapisać deklaratywnie przez `fakeCore.seedOrganization({ name: "Acme", ... })`.

## Symulacja awarii, stronicowanie katalogu i liczniki wywołań

Atrapa Core potrafi na żądanie zwracać błędy (`500`, `502`, `503`, `504`, `429` z nagłówkiem `Retry-After`), opóźniać odpowiedzi (`delayMs`) albo zrywać połączenie (`networkError: true`), a także dzielić odpowiedzi katalogu (`/directory/employees` i `/directory/unit-members`) na mniejsze strony.

```ts
import { createFakeCore } from "@monorise-team/testing";

const fakeCore = await createFakeCore({
  issuer: "https://auth.monorise.test",
  coreApiUrl: "https://api.monorise.test",
  products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
  directoryPageSize: 2, // katalog zwraca najwyżej 2 pozycje na stronę z nextCursor
});

const acme = fakeCore.organization({ name: "Acme", domain: "acme.test" });
acme.grantEntitlement("timotime");
const anna = acme.addEmployee({
  firstName: "Anna",
  lastName: "Nowak",
  email: "anna@acme.test",
  products: ["timotime"],
});

// 1. Pierwsze pobranie migawki zapisuje uprawnienia Anny w pamięci podręcznej produktu
const initial = await timotimePermissions.loadForAccount(acme.id, anna.accountId);
expect(initial.products).toEqual(["timotime"]);

// 2. Kolejne wywołanie migawki odpowie raz 503 SERVICE_UNAVAILABLE
fakeCore.failNext("permissionSnapshot", { status: 503 });

// Produkt utrzymuje poprzednią migawkę z pamięci podręcznej zamiast zwracać pustą listę
const fallback = await timotimePermissions.loadForAccount(acme.id, anna.accountId);
expect(fallback.products).toEqual(["timotime"]);
expect(fakeCore.calls("permissionSnapshot")).toBe(2);

// Czyszczenie między testami
fakeCore.clearFaults();
fakeCore.resetCalls();
```

Najważniejsze metody i opcje:

- Zdarzenia skierowane (ADR-0128) działają jak w Core: `publishProductEvents` przyjmuje je tylko z odbiorcami i danymi zgodnymi z `@monorise-team/events` (inaczej `422`), a kanał daje je tylko odbiorcom. `fakeCore.publishedEvents()` pokazuje też `recipients`, żeby test nadawcy mógł je sprawdzić.
- `fakeCore.failNext(operation, fault, { times })` — kolejkuje awarię dla jednej operacji (`"jwks"`, `"token"`, `"health"`, `"me"`, `"permissionSnapshot"`, `"directoryOrganization"`, `"directoryUnits"`, `"directoryUnitMembers"`, `"directoryEmployees"`, `"directoryCalendar"`, `"registerPermissions"`, `"registerRoleTemplates"`, `"listProductEvents"`, `"publishProductEvents"`, `"createProductAuditEntry"`, `"createHrEmployee"`, `"updateHrEmployee"`, `"listProductResourceRoles"`, `"createProductResourceRole"`, `"deleteProductResourceRole"`, `"deleteProductResourceRoles"`, `"reportProductUsage"`, `"completeProductDataRequest"`, `"createDataExport"`, `"listDataExports"`, `"createDataExportDownload"`, `"claimProductDataExport"`, `"createProductDataExportFile"`, `"completeProductDataExport"`, `"createSupportAccessGrant"`, `"listSupportAccessGrants"`, `"revokeSupportAccessGrant"`). Domyślnie `times = 1`; kolejne wywołania `failNext` dla tej samej operacji wykonują się w kolejności dodania.
- `fakeCore.clearFaults()` — usuwa wszystkie zakolejkowane awarie (`fakeCore.reset()` również je czyści).
- `directoryPageSize` w `createFakeCore(...)` oraz `fakeCore.setDirectoryPageSize(size)` — ogranicza rozmiar strony dla `directory/units`, `directory/unit-members` i `directory/employees` (jeśli klient poda mniejszy `limit`, obowiązuje mniejsza z dwóch wartości). Bez tej opcji zachowanie jest takie jak dotychczas.
- `fakeCore.calls(operation)` (oraz dla zgodności wstecz `fakeCore.calls.<operation>`) — zwraca liczbę żądań, które dotarły do danej operacji, łącznie z żądaniami z wstrzykniętą awarią; `fakeCore.resetCalls()` zeruje liczniki.

## Kanał zdarzeń, publikacja zdarzeń i audyt produktów (ADR-0105)

Atrapa Core obsługuje endpointy integracji między aplikacjami z ADR-0105 (tokeny maszynowe z zakresami `core:events.read`, `core:events.publish` i `core:audit.write`):

- `GET /core/v1/products/{productKey}/events?cursor=&limit=` — zwraca stronę kanału z rosnącym numerem `sequence` (domyślnie `limit = 100`, maks. `500`, `meta.nextCursor` ustawiany tylko dla pełnej strony). Produkt nie widzi własnych zdarzeń (`source === productKey`) ani firm bez aktywnego `Entitlement`.
- `POST /core/v1/products/{productKey}/events` — przyjmuje 1–50 kopert o typie z prefiksem `{productKey}.`, zapewnia idempotentność po `id` (ta sama treść = duplikat, inna = `409 CONFLICT`), zwraca `202 { accepted, duplicates }` i dopisuje przyjęte zdarzenia do kanału z `source = productKey`.
- `POST /core/v1/organizations/{organizationId}/audit-log` — zapisuje wpis audytu produktu (akcja z prefiksem klucza produktu, obsługa `Idempotency-Key`) i zwraca `201 { id, createdAt }`.
- Metody pomocnicze na `fakeCore`: `appendEvent(envelope)`, `emitCalendarUpdated(organizationId, year, options?)`, `publishedEvents()`, `resetEvents()`, `auditEntries()` oraz `resetAuditEntries()` (`fakeCore.reset()` czyści wszystkie).

## Dane firmy i jednostki dla serwera produktu

Atrapa Core obsługuje trasy katalogu tokenem maszynowym z zakresem `core:directory.read` i z tymi samymi odmowami co Core (cudzy klient albo firma bez `Entitlement` to `403`, nieznana firma to `404`). Przydają się w trybie wsparcia (ADR-0119), w którym nie ma tokenu osoby:

- `GET /core/v1/products/{productKey}/directory/organization?organizationId=` zwraca `{ id, name, status, timeZone, defaultWorkSchedule }`. Strefę (domyślnie `Europe/Warsaw`) i domyślny grafik ustawia się w `fakeCore.organization({ ..., timeZone, defaultWorkSchedule })` albo w `seedOrganization`.
- `GET /core/v1/products/{productKey}/directory/units?organizationId=&status=` zwraca stronę jednostek `{ id, parentId, name, type, status }`.

## Kalendarz dni wolnych firmy (ADR-0107)

Atrapa Core obsługuje endpoint katalogowy `GET /core/v1/products/{productKey}/directory/calendar?organizationId=&year=` (token maszynowy z zakresem `core:directory.read`, aktywny `Entitlement` firmy dla produktu, rok całkowity z zakresu `2000–2100`, operacja `"directoryCalendar"` w `calls` i `failNext`):

- Zwraca `{ year, days }`, gdzie `days` jest posortowaną po dacie listą polskich świąt ustawowych (`kind: "STATUTORY"`, z Wigilią od 2025 roku oraz ruchomą Wielkanocą, Zielonymi Świątkami i Bożym Ciałem) połączoną z dniami wolnymi firmy (`kind: "COMPANY_DAY_OFF"`, z polem `id`).
- Dni wolne firmy dodaje się przez `acme.addDayOff({ date: "2026-08-14", name: "Dzień wolny za 15 sierpnia" })` (zwraca rekord z `id`) albo w `seedOrganization({ ..., daysOff: [...] })`, a usuwa przez `acme.removeDayOff(id)`.
- Zdarzenie `organization.calendar.updated` można dopisać do kanału atrapy przez `acme.emitCalendarUpdated(2026)` albo `fakeCore.emitCalendarUpdated(acme.id, 2026)` (używa `appendEvent`), a samą kopertę zbudować funkcją `buildCalendarUpdatedEvent`.
- Czyste pomocniki `easterSunday(year)` i `polishStatutoryHolidays(year)` są również eksportowane bezpośrednio z paczki.

## Zatrudnianie i zmiany kadrowe z produktu kadrowego (ADR-0106)

Atrapa Core obsługuje trasy kadrowe tak jak Core (token maszynowy z zakresem `core:employees.sync`, aktywny `Entitlement` firmy dla produktu, operacje `"createHrEmployee"` i `"updateHrEmployee"` w `calls` i `failNext`). Zakresu `CORE_EMPLOYEES_SYNC_SCOPE` nie ma wśród domyślnych: produkt kadrowy dostaje go jawnie, np. `{ key: "hirahr", ..., scopes: [CORE_EMPLOYEES_SYNC_SCOPE, CORE_AUDIT_WRITE_SCOPE] }`.

- `POST /core/v1/organizations/{organizationId}/hr/employees` — tworzy pracownika bez konta (imię, nazwisko, stanowisko, grafik, opcjonalny służbowy e-mail tylko w zweryfikowanej domenie firmy: inaczej `422 EMAIL_DOMAIN_NOT_ALLOWED`, adres już używany w firmie: `409`), obsługuje `Idempotency-Key` i zwraca `201` z pracownikiem.
- `PATCH /core/v1/organizations/{organizationId}/hr/employees/{employeeId}` — zmienia imię, nazwisko, stanowisko, grafik i status (`ACTIVE`/`FORMER`); nieznany pracownik `404`, zanonimizowany `409`. Zmiana bez efektu niczego nie zapisuje.
- Każda zmiana podnosi `version` pracownika (`acme.data.employees.get(id)`), dopisuje do kanału `organization.employee.created` albo `organization.employee.updated` (`data: { status, changed }`) i wpis `employee.created` / `employee.updated` w `fakeCore.auditEntries()` (`actorType: "PRODUCT"`).
- Grafik pracownika (`workSchedule`) można też ustawić w `acme.addEmployee({ ..., workSchedule })` i w `seedOrganization`.

## Gotowe role produktu na zasobie (ADR-0109)

Atrapa Core obsługuje maszynowe endpointy przypisywania gotowych ról produktu w zakresie `RESOURCE` (token maszynowy z zakresem `CORE_RESOURCE_ROLES_WRITE_SCOPE`, tj. `core:resource_roles.write` — nie należy do domyślnych zakresów i trzeba go podać w `scopes`; aktywny `Entitlement` firmy dla produktu; operacje `"listProductResourceRoles"`, `"createProductResourceRole"`, `"deleteProductResourceRole"` i `"deleteProductResourceRoles"` w `calls` i `failNext`):

- `GET /core/v1/organizations/{organizationId}/products/{productKey}/resource-roles?resourceId=` — zwraca do 50 przypisań danego produktu dla wskazanego `resourceId`, posortowanych po `createdAt`, a następnie `id` (`nextCursor: null`).
- `POST /core/v1/organizations/{organizationId}/products/{productKey}/resource-roles` — nadaje aktywny szablon roli produktu w zakresie `RESOURCE` aktywnemu kontu z aktywnym `AppAccess` (brak daje `409 APP_ACCESS_REQUIRED`), pilnuje formatu `resourceId`, daty `validUntil` w przyszłości, duplikatów oraz limitu 50 przypisań na zasób i obsługuje `Idempotency-Key`.
- `DELETE /core/v1/organizations/{organizationId}/products/{productKey}/resource-roles/{assignmentId}?actorAccountId=` oraz `DELETE .../resource-roles?resourceId=&actorAccountId=` — odbiera pojedyncze albo wszystkie przypisania produktu na zasobie (`204`).
- Przypisania są wliczane do `permissionSnapshot` z zakresem `{ type: "RESOURCE", resourceId }` (z poszanowaniem `validUntil`), a każda zmiana podbija `authzRevision` docelowego konta, dopisuje `organization.permissions.changed` do kanału zdarzeń i wpis `role.assigned` / `role.revoked` (`actorType: "PRODUCT"`) do `fakeCore.auditEntries()`.

## Wspólny limit miejsca na pliki (ADR-0121)

Atrapa Core obsługuje raport zużycia `PUT /core/v1/products/{productKey}/usage/{organizationId}` (token maszynowy z zakresem `CORE_USAGE_REPORT_SCOPE`, tj. `core:usage.report`, którego nie ma wśród domyślnych; operacja `"reportProductUsage"` w `calls` i `failNext`). Zwraca sumę plików firmy, limit i stan `OK`, `WARNING` od 80% albo `EXCEEDED` od 100%. E-maili nie wysyła.

- `fakeCore.setStorageLimit(acme.id, bytes)` zmienia limit firmy (domyślnie 10 GB).
- `fakeCore.setProductUsage(acme.id, "hirahr", bytes)` ustawia pliki w innym produkcie, np. żeby sprawdzić odmowę w KivoTasks.
- `fakeCore.productUsage(acme.id, "kivotasks")` zwraca ostatnią zgłoszoną sumę albo `null`.
- Brak odpowiedzi Core: `fakeCore.failNext("reportProductUsage", { networkError: true })`. Produkt ma wtedy przyjąć plik.

## Faktury za Monorise (ADR-0127)

`fakeCore.addInvoice(acme.id)` dodaje firmie fakturę jak zespół Monorise w MonoriseAdmin i dopisuje `billing.invoice.created` do kanału zdarzeń. Bez drugiego argumentu to faktura na 1000 zł netto i 23% VAT z terminem za 14 dni. Można podać m.in. `vatLines`, `currency`, `dueDate`, `paidDate` i treść `pdf`.

- Korekta: `fakeCore.addInvoice(acme.id, { corrects: [invoice], vatLines: [{ vatRate: "23", netMinor: -20_000, vatMinor: -4_600 }] })`. Kwoty korekty są różnicą.
- Serwer produktu czyta fakturę przez `getProductInvoice` z SDK, czyli `GET /core/v1/products/{productKey}/invoices/{organizationId}/{invoiceId}` (token maszynowy z zakresem `CORE_INVOICES_READ_SCOPE`, tj. `core:invoices.read`, którego nie ma wśród domyślnych; operacja `"getProductInvoice"` w `calls` i `failNext`). Link do PDF działa 5 minut według zegara atrapy i pobiera się go przez `fakeCore.fetch`.
- Plików XML i UPO atrapa nie ma, a tras Portalu i operatorów nie obsługuje.

## Usunięcie danych osoby (ADR-0120)

`fakeCore.anonymizeEmployee(acme.id, jan.employeeId)` robi to co „Usuń dane osoby” w Core: zamienia Jana na „Usunięta osoba #1”, wyłącza konto z rolami i dostępem, wypisuje z jednostek i dopisuje `organization.employee.anonymized` z numerem zlecenia do kanału zdarzeń. Innych zdarzeń (np. o wyłączeniu konta) nie wysyła.

Potwierdzenie produktu przyjmuje `PUT /core/v1/organizations/{organizationId}/data-requests/{requestId}/products/{productKey}` (token maszynowy z zakresem `CORE_DATA_REQUESTS_WRITE_SCOPE`, tj. `core:data_requests.write`, którego nie ma wśród domyślnych; operacja `"completeProductDataRequest"` w `calls` i `failNext`). Produkt, który nie dostał zlecenia, ma `404`, a data końca przechowywania z przeszłości `422`.

Test produktu: usuń dane Jana, odbierz zdarzenie, uruchom `runOnce()` z `createPersonRemovals` i sprawdź `fakeCore.dataRequests(acme.id)`, np. `[{ product: "timotime", status: "COMPLETED", retention: { reason: "WORKING_TIME_RECORDS", until: "2036-12-31" } }]`.

## Eksport danych firmy (ADR-0120)

Atrapa Core obsługuje pełny przepływ eksportu danych firmy (bez terminów 24 h i bez wysyłania e-maili):

- Trasy Ownera (wyłącznie Owner firmy, pozostali dostają `403`): `POST /core/v1/data-exports` (raz na 24 godziny na firmę, potem `409`; dopisuje `organization.data_export.requested` do kanału), `GET /core/v1/data-exports` oraz `POST /core/v1/data-exports/{exportId}/files/{fileId}/download`.
- Trasy maszynowe produktu (token z zakresem `CORE_DATA_REQUESTS_WRITE_SCOPE`, tj. `core:data_requests.write`, którego nie ma wśród domyślnych): `POST /core/v1/products/{productKey}/data-exports/claim` (dzierżawa 30 minut według zegara atrapy), `POST /core/v1/organizations/{organizationId}/data-exports/{exportId}/products/{productKey}/files` oraz `PUT /core/v1/organizations/{organizationId}/data-exports/{exportId}/products/{productKey}`.
- Wysyłka (`PUT`) i pobieranie (`GET`) archiwów odbywa się przez ten sam handler `fakeCore.fetch` pod losowym tokenem w adresie atrapy. Wysyłka zapisuje bajty ZIP i odrzuca inny rozmiar kodem `403`.
- Pomocniki: `fakeCore.requestDataExport(acme.id)` zakłada eksport z częścią samego Core (`product: null`, nazwa „Firma i pracownicy”) i częścią każdego produktu firmy, `fakeCore.completeCoreDataExportPart(exportId)` oznacza część Core jako ukończoną, a `fakeCore.dataExports(acme.id)` zwraca części z plikami oraz ich zapisanymi bajtami ZIP.
- Po końcu dostępu katalog firmy jest otwarty tylko wtedy, gdy produkt trzyma zarezerwowaną, nieukończoną część eksportu.

`fakeCore.requestDataDeletion(acme.id)` kończy umowę Acme i od razu zleca usunięcie jej danych: wyłącza aplikacje i wysyła `organization.data_deletion.requested` do każdego produktu, z którego Acme kiedykolwiek korzystała, także wyłączonego rok temu. Produkt odbiera zlecenie przez `claimProductDataDeletion`, a `fakeCore.dataRequests(acme.id)` pokazuje potwierdzenia.

## Zgody na dostęp serwisowy (ADR-0119)

Atrapa Core obsługuje zgody Ownera na wgląd zespołu Monorise: `POST` i `GET /core/v1/support-access` oraz `DELETE /core/v1/support-access/{grantId}`. Reguły są jak w Core: tylko Owner (`403` dla pozostałych), od 1 do 168 godzin (domyślnie 48), tylko aplikacje z aktywnym dostępem firmy (`422`). Po terminie zgoda jest od razu `EXPIRED` według zegara atrapy, a zakończonej nie da się odwołać (`409`).

`fakeCore.grantEmergencyAccess(acme.id, { products, reason, requestedBy, approvedBy })` zakłada dostęp awaryjny bez zgody Ownera: najwyżej 24 godziny, z powodem i dwiema osobami z zespołu Monorise. Owner widzi go na liście jako `EMERGENCY`, ale nie może go odwołać (`409`). Kończy go tylko operator: `fakeCore.revokeSupportAccess(grant.id, { operator: "Piotr Zieliński" })`. Tras operatorów (`/core/admin/v1`) atrapa nie ma.

`fakeCore.supportAccessGrants(acme.id)` zwraca zgody firmy od najnowszych. E-maili i wpisów w dzienniku Core atrapa nie tworzy.

### Tryb wsparcia w produkcie

Produkt z opcją `support` w `createWebAuth` włącza sprawdzenie całego trybu jednym polem:

```ts
await defineProductContractTests({
  // …
  // `handler` obsługuje też `/api/auth/sign-in` i `/api/auth/callback`.
  support: { skip: ["/api/v1/me"] },
});
```

Bez Vitesta to samo robi `checkSupportMode(config)`. Do własnych testów służą pomocniki:

```ts
const grant = fakeCore.grantSupportAccess(acme.id, { products: ["timotime"], durationHours: 2 });
const entry = fakeCore.enterSupport(grant.id, { product: "timotime" });
// Adres z przekierowania `GET /api/auth/sign-in` produktu zamień na adres powrotu z kodem.
const callbackUrl = fakeCore.approveSupportSignIn(entry.id, signInResponse.headers.get("location")!);
fakeCore.revokeSupportAccess(grant.id); // następne odświeżenie sesji operatora się nie uda
```

- Tokeny (`authorization_code`, `refresh_token`) atrapa wydaje tylko operatorowi, tylko klientowi aplikacji z wejścia i tylko dopóki zgoda działa. Na zalogowanie po wejściu jest 5 minut, jak w Core.
- Jedno wejście działa najwyżej 12 godzin, nawet gdy zgoda trwa dłużej. Potem operator wchodzi od nowa.
- `fakeCore.buildPermissionSnapshot("timotime", acme.id, entry.id)` ma tylko uprawnienia z `support: true`, w całej firmie, z `validUntil` równym końcowi dostępu.
- Wpis produktu z `actorAccountId` równym `entry.id` ma w `fakeCore.auditEntries()` `actorType: "OPERATOR"`, `actorOperatorId` i `supportAccessGrantId`.
- `fakeCore.issuer.signSupportToken(…)` podpisuje sam token wsparcia.

## Użycie bez Vitesta i pomocniki niskopoziomowe

Każde sprawdzenie jest dostępne jako zwykła funkcja asynchroniczna zwracająca `{ passed, violations }`:

- `checkAuthentication(config)` — obowiązek 1,
- `checkSupportMode(config)` — obowiązek 5,
- `checkProductAccess(config)` — obowiązek 6,
- `checkOpenApiDocument(documentOrLoader, options)` — obowiązek 7,
- `checkErrorEnvelope(response, options)` — format koperty błędu,
- `checkTenantIsolation(options)` — izolacja firm (ADR-0037),
- `createTestIssuer({ issuer })` — klucze Ed25519, `jwks`, `signUserToken`, `signSupportToken`, `signOperatorToken` (operator Monorise, ADR-0025), `signMachineToken` oraz `invalid` (`expired`, `wrongAudience`, `foreignKey`, `wrongIssuer`, `missingOrgId`),
- `buildPermissionsChangedEvent({ organizationId, accountId, authzRevision })` — koperta zdarzenia `organization.permissions.changed` zgodna z `@monorise-team/events`,
- `buildCalendarUpdatedEvent({ organizationId, year })` — koperta zdarzenia `organization.calendar.updated` (ADR-0107) zgodna z `@monorise-team/events`.
