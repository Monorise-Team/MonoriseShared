# @monorise-team/sdk

Typowany klient Core API Monorise generowany z opisu OpenAPI (`openapi/core-api.json` z repozytorium MonoriseCore). Produkty webowe, desktopowe (Tauri), mobilne (Expo) i serwery produktów wywołują Core wyłącznie przez tę bibliotekę. Klient używa wyłącznie standardowego `fetch`, bez zależności od Node.js.

Biblioteka podąża ściśle za opisem Core API: zawiera tylko te typy i metody, które istnieją w kodzie MonoriseCore. Nie dodaje własnych endpointów ani nie obsługuje logowania ani odświeżania tokenów (tym zajmuje się `@monorise-team/auth`).

## Dostępne operacje

Wszystkie metody pochodzą bezpośrednio z `openapi/core-api.json` (etapy 1–3 dziedziny Core i zaproszenia):

- **System (publiczne, bez tokenu)**: `getHealth`, `getOpenApi`
- **Konto, firma i pracownicy**: `getMe`, `getOrganization`, `transferOrganizationOwner`, `listEmployees`, `createEmployee`
- **MFA (ADR-0117)**: `setOrganizationMfaRequirement` (wymóg MFA od wszystkich, tylko Owner), `resetEmployeeMfa` (reset drugiego składnika osoby, Owner albo `core.employees.manage` w jej zakresie); `listEmployees` zwraca `mfa: { enabled, required }` (typ `EmployeeMfa`) tylko dla osób, którymi wywołujący może zarządzać, a `Organization.mfaRequiredForAll` pokazuje wymóg firmy
- **Zaproszenia pracowników**: `listInvitations`, `createInvitation`, `resendInvitation`, `revokeInvitation`
- **Struktura firmy**: `listUnits`, `createUnit`, `updateUnit`, `listUnitMembers`, `putUnitMember`, `deleteUnitMember`
- **Uprawnienia i role**: `listPermissions`, `listRoles`, `getRole`, `createRole`, `updateRole`, `archiveRole`, `listRoleAssignments`, `createRoleAssignment`, `deleteRoleAssignment`
- **Dostęp do aplikacji**: `listEntitlements`, `listAppAccess`, `grantAppAccess`, `revokeAppAccess`
- **Produkty (token maszynowy OAuth 2.1 `client_credentials`)**: `registerProductPermissions`, `registerProductRoleTemplates`, `getProductPermissionSnapshot`, `listProductDirectoryUnits`, `listProductDirectoryEmployees`, `listProductDirectoryUnitMembers`, `getProductDirectoryCalendar` (kalendarz dni wolnych firmy: święta ustawowe i dni wolne firmy, ADR-0107), `listProductEvents` (kanał zdarzeń Core, zakres `core:events.read`, ADR-0100; kursor to numer ostatnio przetworzonego zdarzenia, a pobiera go `createEventFeedPoller` z `@monorise-team/events`), `publishProductEvents` (wysyłka zdarzeń produktu do kanału Core, zakres `core:events.publish`, ADR-0105; typ z prefiksem klucza produktu, idempotencja po `id` zdarzenia) i `createProductAuditEntry` (wpis produktu w dzienniku zdarzeń firmy, zakres `core:audit.write`, ADR-0105); tylko produkt kadrowy: `createHrEmployee` i `updateHrEmployee` (zatrudnienie i zmiana pracownika, zakres `core:employees.sync`, ADR-0106)
- **Miejsce na pliki firmy (ADR-0121)**: `getOrganizationUsage` (token użytkownika: Owner i osoby z `core.organization.manage` w zakresie całej firmy; suma, limit i podział na produkty) oraz `reportProductUsage` (token maszynowy z zakresem `core:usage.report`; produkty z plikami używają go przez `createStorageLimit`)
- **Faktury za Monorise (ADR-0127)**: `getBillingProfile`, `updateBillingProfile`, `listInvoices`, `getInvoice` i `createInvoiceDownload` (token użytkownika z `core.billing.read` albo `core.billing.manage` w zakresie całej firmy) oraz `getProductInvoice` (token maszynowy z zakresem `core:invoices.read`, który ma tylko FynraFinance; odpowiedź zawiera link do PDF ważny 5 minut)
- **Usunięcie danych osoby (ADR-0120)**: `anonymizeEmployee` i `listDataRequests` (token użytkownika: Owner i osoby z `core.employees.manage` w zakresie całej firmy) oraz `completeProductDataRequest` (token maszynowy z zakresem `core:data_requests.write`; produkty używają go przez `createPersonRemovals`)
- **Eksport danych firmy (ADR-0120)**: `createDataExport`, `listDataExports` i `createDataExportDownload` (token użytkownika: wyłącznie Owner firmy) oraz `claimProductDataExport`, `createProductDataExportFile` i `completeProductDataExport` (token maszynowy z zakresem `core:data_requests.write`; produkty używają ich przez `createDataExports` z `@monorise-team/sdk/exports`)
- **Usunięcie danych firmy (ADR-0120)**: `claimProductDataDeletion` i `completeProductDataRequest` z `retention: null` (token maszynowy z zakresem `core:data_requests.write`; produkty używają ich przez `createDataDeletions`)
- **Dostęp serwisowy zespołu Monorise (ADR-0119)**: `createSupportAccessGrant`, `listSupportAccessGrants` i `revokeSupportAccessGrant` (token użytkownika: wyłącznie Owner firmy). Owner daje czasowy wgląd w wybrane aplikacje, od 1 godziny do 7 dni. Lista pokazuje też dostęp awaryjny (`kind: "EMERGENCY"`), którego Owner nie może odwołać.

### Operatorzy Monorise (`@monorise-team/sdk/admin`)

Osobny klient wejścia administracyjnego Core (`/core/admin/v1`), tylko dla MonoriseAdmin. Główny klient nie ma tych operacji, a Core przyjmuje tu wyłącznie token operatora (`session.accessToken()` z `@monorise-team/auth/operator`).

```ts
import { createCoreAdminClient } from "@monorise-team/sdk/admin";

const core = createCoreAdminClient({
  baseUrl: "https://api.monorise.studio",
  getAccessToken: () => session.accessToken(),
});
const { items } = await core.listOrganizations({ query: { search: "Acme" } });
```

- **Firmy**: `listOrganizations`, `getOrganization`, `resetOwnerMfa` (reset MFA Ownera po sprawdzeniu tożsamości)
- **Dostęp serwisowy**: `listActiveSupportAccess`, `listOrganizationSupportAccess`, `createSupportAccessEntry` (jednorazowy bilet; klient nigdy nie ponawia tego żądania, żeby nie zapisać dwóch wejść), `endSupportAccess`
- **Faktury za Monorise (ADR-0127)**: `getBillingProfile`, `updateBillingProfile`, `previewInvoice` (sprawdza pliki XML, UPO i PDF bez zapisu), `addInvoice`, `listOrganizationInvoices`, `updateInvoicePayment` (data wpłaty albo jej cofnięcie), `createInvoiceDownload` i `listRetainedInvoices` (faktury firm, których danych już nie ma). Błędy plików wracają w `details` z polem `xml`, `upo`, `pdf` albo `billingProfile`.
- **Dostęp awaryjny**: `listEmergencyAccessRequests`, `createEmergencyAccessRequest`, `approveEmergencyAccessRequest` (inny operator niż ten, który prosi), `rejectEmergencyAccessRequest`

## Przykład: dane zalogowanego konta i firmy

AvenMail pokazuje Annie z firmy Acme jej imię i nazwę firmy. Wywołuje `core.getMe()` z tokenem Anny i dostaje gotowe, typowane dane — bez ręcznego rozpakowywania koperty `{ data, meta, error }`:

```ts
import { createCoreClient } from "@monorise-team/sdk";

const core = createCoreClient({
  baseUrl: "https://api.monorise.studio",
  getAccessToken: () => session.accessToken,
});

const me = await core.getMe();
console.log(me.employee.firstName); // "Anna"
console.log(me.organization.name); // "Acme"
```

Adres `baseUrl` wskazuje serwer (np. `http://localhost:3200` lokalnie albo `https://api.monorise.studio` produkcyjnie) — ścieżki operacji zawierają już `/core/v1`.

Operacje publiczne (`getHealth()`, `getOpenApi()`) nigdy nie wywołują `getAccessToken` ani nie wysyłają nagłówka `Authorization`. Operacje chronione (zarówno tokenem użytkownika, jak i tokenem maszynowym produktu) rzucają `CoreApiMissingTokenError` jeszcze przed wysłaniem żądania, gdy tokenu brakuje. `getOpenApi()` zwraca surowy dokument OpenAPI (zgodnie ze specyfikacją nie jest owinięty w kopertę), a operacje zwracające `204 No Content` (`deleteUnitMember`, `archiveRole`, `deleteRoleAssignment`, `revokeAppAccess`, `revokeInvitation`) zwracają `void`.

## Stronicowanie list

Operacje listowe (np. `listUnits`, `listEmployees`, `listUnitMembers`, `listRoles`, `listAppAccess`, `listProductDirectoryEmployees`) zachowują kursor następnej strony z `meta.nextCursor` i zwracają obiekt `{ items, nextCursor }`:

```ts
import { createCoreClient, paginate } from "@monorise-team/sdk";

const core = createCoreClient({
  baseUrl: "https://api.monorise.studio",
  getAccessToken: () => session.accessToken,
});

// Pojedyncza strona:
const firstPage = await core.listUnits({ query: { status: "ACTIVE", limit: 50 } });
console.log(firstPage.items.length, firstPage.nextCursor);

// Wszystkie elementy ze wszystkich stron (automatycznie podąża za nextCursor aż do null):
for await (const unit of paginate(core.listUnits, { query: { status: "ACTIVE", limit: 50 } })) {
  console.log(unit.name);
}

// Operacje z wymaganymi parametrami ścieżki lub zapytania:
for await (const member of paginate(core.listUnitMembers, { path: { unitId }, query: { limit: 100 } })) {
  console.log(member.employee.firstName, member.role);
}
```

Operacje niebędące listami (`getMe`, `getOrganization`, `createUnit`, `getProductPermissionSnapshot` itd.) zwracają bezpośrednio zawartość pola `data`.

## Przykład: serwer produktu z tokenem maszynowym

Serwer TimoTime pobiera migawkę uprawnień Jana z firmy Acme, używając tokenu maszynowego `client_credentials` (zakres `core:permissions.read`), i łączy klienta SDK z pamięcią podręczną `createPermissionCache` z `@monorise-team/permissions`:

```ts
import { can, createPermissionCache } from "@monorise-team/permissions";
import { createCoreClient } from "@monorise-team/sdk";

const core = createCoreClient({
  baseUrl: process.env.CORE_API_URL!,
  getAccessToken: () => getCoreMachineToken("core:permissions.read"),
});

const permissionCache = createPermissionCache({
  load: ({ organizationId, accountId }) =>
    core.getProductPermissionSnapshot({
      path: { productKey: "timotime" },
      query: { organizationId, accountId },
    }),
});

// Przy żądaniu Jana do TimoTime:
const snapshot = await permissionCache.get({
  organizationId: janSession.organizationId,
  accountId: janSession.accountId,
  authzRevision: janSession.authzRevision,
});

const canApprove = can(snapshot, "timotime.entries.approve", {
  unitIds: [annaUnitId],
});
```

Ten sam klient z odpowiednim tokenem maszynowym obsługuje też rejestrację manifestu przy wdrożeniu (`registerProductPermissions`, `registerProductRoleTemplates` z zakresem `core:permissions.register`) oraz katalog (`listProductDirectoryEmployees`, `listProductDirectoryUnitMembers` z zakresem `core:directory.read` i powtarzalnymi filtrami `employeeId` / `unitId`).

## Przykład: wspólny limit miejsca na pliki

Firma ma jeden limit na pliki we wszystkich produktach (ADR-0121). Przykład: Acme ma 10 GB, HiraHR i FynraFinance trzymają razem 4,2 GB, więc KivoTasks może trzymać łącznie 5,8 GB. `createStorageLimit` zna ten przydział i sam zgłasza zmiany do Core:

```ts
import { createStorageLimit } from "@monorise-team/sdk";

export const storageLimit = createStorageLimit({
  core: createCoreClient({ baseUrl, getAccessToken: () => getCoreMachineToken("core:usage.report") }),
  productKey: "kivotasks",
  measure: (organizationId) => sumAttachmentSizes(organizationId), // suma z bazy produktu
  onError: (error, organizationId) => log.warn({ organizationId, error }, "Raport zużycia nie dotarł do Core"),
});

// Przed przyjęciem pliku (null = Core nie odpowiada, więc przyjmujemy plik):
const allowance = await storageLimit.allowance(organizationId);
const fits = allowance === null || usedInThisProduct + file.size <= allowance.quotaBytes;

// Po dodaniu albo usunięciu pliku (nie czeka na Core i nie rzuca błędów):
storageLimit.changed(organizationId);

// Raz na dobę w procesie w tle, dla każdej firmy z plikami:
await storageLimit.reportAll(organizationIds);
```

- Stan firmy jest w pamięci najwyżej minutę, a raport wychodzi najwyżej raz na minutę na firmę.
- Gdy Core nie odpowiada w 3 sekundy, `allowance` zwraca `null`. Raport jest ponawiany coraz rzadziej, najpóźniej co godzinę.
- Porównanie `usedInThisProduct + file.size` z `quotaBytes` produkt robi pod blokadą we własnej bazie, żeby dwa pliki wgrane naraz nie przekroczyły limitu.

## Przykład: usunięcie danych osoby

Gdy firma usunie dane osoby, Core wysyła `organization.employee.anonymized` i czeka na każdy produkt (ADR-0120). Odbiorca zdarzenia w jednej transakcji usuwa dane u siebie i zapisuje zlecenie. Resztę robi `createPersonRemovals`:

```ts
import { createPersonRemovals } from "@monorise-team/sdk";

const removals = createPersonRemovals({
  core: createCoreClient({ baseUrl, getAccessToken: () => getCoreMachineToken("core:data_requests.write") }),
  productKey: "timotime",
  store: personRemovalStore, // cztery zapytania do bazy produktu
  onError: (error, removal) => log.warn({ requestId: removal?.requestId, error }, "Zlecenie wróci później"),
});
const stop = removals.start();
```

- Zlecenie bez zatrzymanych danych (`retention: null`) jest w Core od razu gotowe.
- Przykład: TimoTime zostawia ewidencję czasu Jana do 31.12.2036 (`{ reason: "WORKING_TIME_RECORDS", until: "2036-12-31" }`). Dzień później pomocnik wywołuje `store.purge`, a potem zgłasza Core, że nic już nie zostało.
- Gdy Core nie odpowiada, zlecenie wraca po 15 sekundach, potem coraz rzadziej, najpóźniej co godzinę.

## Usunięcie danych firmy

Po końcu umowy i 30 dniach na pobranie danych Core wysyła `organization.data_deletion.requested` do każdego produktu, z którego firma kiedykolwiek korzystała, i czeka na potwierdzenia (ADR-0120). Przykład: umowa Acme się skończyła, KivoTasks usuwa jej zadania i załączniki, a `createDataDeletions` potwierdza to w Core:

```ts
import { createDataDeletions } from "@monorise-team/sdk";

const deletions = createDataDeletions({
  core: createCoreClient({ baseUrl, getAccessToken: () => getCoreMachineToken("core:data_requests.write") }),
  productKey: "kivotasks",
  deleteCompany: async ({ organizationId }, signal) => {
    await deleteCompanyFiles(organizationId, signal); // najpierw pliki, potem wiersze z ich adresami
    await deleteCompanyRows(organizationId);
  },
  onError: (error, job) => log.warn({ requestId: job?.requestId, error }, "Usunięcie firmy wróci później"),
});
const stop = deletions.start(); // `deletions.wake()` w obsłudze `organization.data_deletion.requested`
```

- `deleteCompany` usuwa wszystko, także dane, które firma musi przechowywać: dostała je w eksporcie. Zlecenie może przyjść drugi raz, więc brak danych to sukces.
- Core dostaje potwierdzenie dopiero po udanym usunięciu. Po błędzie zlecenie wraca, gdy minie dzierżawa (30 minut).
- Zdarzenie tylko przyspiesza pracę. Bez niego pomocnik pyta Core co 5 minut.

## Eksport danych firmy

Podścieżka `@monorise-team/sdk/exports` działa wyłącznie w Node.js (na serwerze). Pakuje eksport firmy do archiwów ZIP z plikami CSV (UTF-8 z BOM, średnik, CRLF), JSON i `README.txt` po polsku:

```ts
import { writeExport } from "@monorise-team/sdk/exports";

await writeExport({
  title: "KivoTasks",
  collect: async (writer) => {
    writer.describeFolder("zalaczniki", "Załączniki zadań");
    await writer.addTable({
      name: "zadania",
      description: "Zadania ze wszystkich zespołów",
      columns: [
        { key: "key", label: "Klucz", value: (row) => row.key },
        { key: "title", label: "Tytuł", value: (row) => row.title },
      ],
      rows: streamTasks(organizationId),
    });
  },
  onArchive: async (archive) => {
    await uploadExportPart(archive.number, archive.path, archive.sizeBytes);
  },
});
```

Aby produkt nie pisał własnej pętli odbioru, wysyłki i ponowień, służy `createDataExports`. Przykład: Anna zleca eksport firmy Acme, Core publikuje `organization.data_export.requested`, odbiorca zdarzeń budzi pętlę przez `wake()`, a ta pakuje dane KivoTasks, wysyła archiwa i potwierdza część w Core:

```ts
import { coreEvents, createEventConsumer } from "@monorise-team/events";
import { createCoreClient } from "@monorise-team/sdk";
import { createDataExports } from "@monorise-team/sdk/exports";

const exportsLoop = createDataExports({
  core: createCoreClient({
    baseUrl: process.env.CORE_API_URL!,
    getAccessToken: () => getCoreMachineToken("core:data_requests.write"),
  }),
  productKey: "kivotasks",
  title: "KivoTasks",
  collect: async (writer, job, signal) => {
    writer.describeFolder("zalaczniki", "Załączniki zadań");
    await writer.addTable({
      name: "zadania",
      description: `Zadania firmy ${job.organizationName}`,
      columns: [
        { key: "key", label: "Klucz", value: (row) => row.key },
        { key: "title", label: "Tytuł", value: (row) => row.title },
      ],
      rows: streamTasks(job.organizationId, signal),
    });
  },
  onError: (error, job) => {
    log.warn({ exportId: job?.exportId, error }, "Eksport wróci po wygaśnięciu dzierżawy");
  },
});

const stopExports = exportsLoop.start();

const consumer = createEventConsumer({
  consumer: "kivotasks",
  catalog: coreEvents,
  processed,
  handlers: {
    "organization.data_export.requested": async () => {
      exportsLoop.wake();
    },
  },
});
```

- `createDataExports` pyta Core bez zdarzenia co 5 minut i zwalnia proces do zamknięcia (`unref`).
- Wysyłka każdego archiwum odbywa się przez `openAsBlob`, z ponawianiem błędu sieci lub odpowiedzi `5xx` (łącznie 3 próby, przerwy 1 s i 4 s). Odpowiedź `4xx` nie jest ponawiana, a adres wysyłki nigdy nie trafia do treści błędu ani jego `cause`.
- Zwrócona funkcja `stopExports()` zatrzymuje zegar, przerywa trwający eksport przez `signal` i nie wywołuje `onError` dla tego przerwania.

Główny punkt wejścia `@monorise-team/sdk` nie importuje tego modułu i pozostaje wolny od zależności Node.js.

## Klucz idempotentności i ponawianie żądań

Każde żądanie `POST` dostaje automatycznie nagłówek `Idempotency-Key` z nowym identyfikatorem UUID v4. Jeśli wywołanie poda własny klucz w `headers` (w opcjach klienta albo pojedynczego wywołania, niezależnie od wielkości liter w nazwie nagłówka), klient zachowuje ten klucz. Żądania `GET`, `PUT`, `PATCH` i `DELETE` nie dostają automatycznego klucza.

Core API zapamiętuje wynik dla klucza od MonoriseCore#30; wcześniej nagłówek jest pomijany, więc ponawianie `POST` może utworzyć drugi rekord. Do tego czasu nie włączaj `retry` dla operacji tworzących.

Gdy opcja `retry` jest włączona, klient ponawia żądania z tym samym `Idempotency-Key`. Przykład: Anna dodaje pracownika w firmie Acme na słabym zasięgu mobilnym; pierwsza odpowiedź ginie po drodze, SDK ponawia żądanie z tym samym kluczem, a Core zwraca zapisany wynik (z nagłówkiem `Idempotency-Replayed: true`, który SDK traktuje jak zwykły sukces) — w firmie powstaje tylko jeden pracownik.

```ts
import { createCoreClient } from "@monorise-team/sdk";

const core = createCoreClient({
  baseUrl: "https://api.monorise.studio",
  getAccessToken: () => session.accessToken,
  retry: {
    attempts: 3, // łączna liczba prób wraz z pierwszą (domyślnie 3, maks. 5)
    baseDelayMs: 300, // baza wykładniczego odstępu z losowym rozrzutem (domyślnie 300 ms)
    maxDelayMs: 5000, // górny limit odstępu i nagłówka Retry-After (domyślnie 5000 ms)
  },
});

// Własny klucz dla konkretnego wywołania (np. zapisany w formularzu):
const employee = await core.createEmployee({
  body: { firstName: "Jan", lastName: "Nowak", workEmail: "jan@acme.test" },
  headers: { "Idempotency-Key": formSubmissionId },
});

// Wyłączenie ponawiania dla pojedynczego wywołania:
const health = await core.getHealth({ retry: false });
```

Zasady ponawiania:

- Domyślnie `retry` jest wyłączone (`false`) — każde wywołanie wysyła dokładnie jedno żądanie. Opcja `retry` na pojedynczym wywołaniu nadpisuje ustawienie klienta.
- Ponawiane są wyłącznie żądania `GET` oraz `POST` z nagłówkiem `Idempotency-Key`. Metody `PUT`, `PATCH` i `DELETE` nigdy nie są ponawiane.
- Ponawianie działa wyłącznie przy błędzie sieci (gdy `fetch` odrzuca z powodu innego niż `AbortSignal`) oraz przy kodach `429`, `502`, `503` i `504`. Pozostałe błędy `4xx` (w tym `409 CONFLICT`) nigdy nie są ponawiane.
- Dla `429` i `503` klient szanuje nagłówek `Retry-After` (sekundy lub data HTTP, z limitem `maxDelayMs`); w pozostałych przypadkach stosuje wykładnicze opóźnienie z losowym rozrzutem.
- Przerwanie sygnałem `AbortSignal` natychmiast kończy oczekiwanie na kolejną próbę i odrzuca obietnicę z powodem przerwania. Po wyczerpaniu prób klient rzuca ten sam typ błędu co pojedyncze nieudane wywołanie (`CoreApiError`, `CoreApiUnavailableError` lub `CoreApiProtocolError`).

## Obsługa błędów

Klient rozróżnia błędy zwrócone przez Core, błędy połączenia i niezgodność odpowiedzi z kontraktem:

```ts
import {
  CoreApiError,
  CoreApiMissingTokenError,
  CoreApiProtocolError,
  CoreApiUnavailableError,
} from "@monorise-team/sdk";

try {
  const me = await core.getMe();
  return me;
} catch (error) {
  if (error instanceof CoreApiError) {
    // Błąd w kopercie Core: np. error.code === "UNAUTHENTICATED", "ACCOUNT_DEACTIVATED" lub "VALIDATION_FAILED"
    // Dostępne pola: error.status, error.code, error.message, error.details, error.requestId
    if (error.code === "ACCOUNT_DEACTIVATED") {
      return { reason: "deactivated", requestId: error.requestId };
    }
    throw error;
  }
  if (error instanceof CoreApiUnavailableError) {
    // Brak połączenia z Core (błąd sieci, DNS, przerwane żądanie) — nie wylogowuj użytkownika
    return { reason: "unavailable" };
  }
  if (error instanceof CoreApiProtocolError) {
    // Odpowiedź niezgodna z opisem OpenAPI (np. HTML z bramki zamiast JSON lub brak koperty)
    throw error;
  }
  if (error instanceof CoreApiMissingTokenError) {
    // Wywołano operację chronioną bez tokenu dostępu
    throw error;
  }
  throw error;
}
```

Komunikaty błędów są po angielsku i nigdy nie zawierają tokenu dostępu.

## Aktualizacja po zmianach w Core API

Core ma dwa opisy: dla firm i produktów (`openapi/core-api.json`, kod w `src/generated/`) i dla operatorów (`openapi/core-admin-api.json`, kod w `src/admin/generated/`). Lokalne kopie i pliki generowane są zatwierdzane w repozytorium. Zwykły build i `pnpm check` nie łączą się z siecią — testy sprawdzają jedynie, czy pliki generowane zgadzają się z lokalnymi kopiami.

Gdy w MonoriseCore pojawi się nowy endpoint lub zmieni się schemat:

```bash
# Pobiera oba opisy z gałęzi dev MonoriseCore (wymaga dostępu do GitHuba / tokenu GitHuba)
# i generuje typy oraz tabelę operacji:
pnpm --filter @monorise-team/sdk sync

# Albo z gałęzi prod:
pnpm --filter @monorise-team/sdk sync -- --ref prod

# Regeneracja wyłącznie z lokalnej kopii (działa bez sieci):
pnpm --filter @monorise-team/sdk generate
```

Nie edytuj plików w `src/generated/` ani `src/admin/generated/` ręcznie — każda zmiana musi pochodzić z opisu w `openapi/`.

## Poza zakresem tej paczki

- Logowanie, OAuth 2.1, sesje BFF i odświeżanie tokenów (`@monorise-team/auth`).
- Nowe endpointy Core (dodawane najpierw w MonoriseCore, potem synchronizowane przez `sync`).
- Testy zgodności produktów (`@monorise-team/testing`).
