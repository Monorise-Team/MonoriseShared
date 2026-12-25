# @monorise-team/events

Wspólna biblioteka zdarzeń Monorise: koperta komunikatu, definicje i katalog zdarzeń, wzorzec outbox oraz odbiorca odporny na duplikaty, opóźnienia i zmianę kolejności. Decyzje: ADR-0045 (EventBridge, SQS i outbox) oraz `05-integration/events.md`.

Przykład: Owner Acme dezaktywuje Annę w Portalu. Core w jednej transakcji zapisuje zmianę konta oraz zdarzenie `organization.account.deactivated` w tabeli `OutboxEvent`. Osobny proces (relay) wysyła je na szynę zdarzeń. Kolejka TimoTime dostarcza to samo zdarzenie dwa razy, a chwilę później spóźnione starsze zdarzenie z niższą wersją zasobu. Odbiorca w TimoTime zapisuje przetworzone identyfikatory w `ProcessedEvent`, porównuje `resourceVersion` i wykonuje dezaktywację dokładnie raz.

## Definiowanie zdarzeń i katalogu

Każde zdarzenie ma nazwę w formacie `<obszar>.<zasób>.<zdarzenie>`, numer wersji schematu danych oraz schemat `data` (obiekt Zod). Pole `data` trzyma tylko minimum potrzebne odbiorcom, bez danych wrażliwych.

```ts
import { z } from "zod";
import { defineEvent, defineEventCatalog } from "@monorise-team/events";

export const accountDeactivated = defineEvent({
  type: "organization.account.deactivated",
  version: 1,
  data: z.object({
    employeeId: z.uuid(),
  }),
});

export const catalog = defineEventCatalog([accountDeactivated]);
```

Katalog rozróżnia trzy przypadki przy odczycie komunikatu (`catalog.parse`):

- znany typ i znana wersja: zwraca `{ status: "known", event, definition }` ze sprawdzonym `data`,
- nieznany typ: zwraca `{ status: "unknown", envelope }`, który odbiorca może bezpiecznie pominąć,
- znany typ, ale nieznana wersja: rzuca `UnsupportedEventVersionError`, żeby komunikat trafił na kolejkę błędów (DLQ), zamiast zostać po cichu pominięty.

## Zdarzenia skierowane (ADR-0128)

Zwykłe zdarzenie produktu dostaje każda aplikacja firmy. Gdy dane mają zobaczyć tylko wybrane aplikacje, typ zdarzenia ma stałą listę odbiorców:

```ts
export const kivotasksProjectChanged = defineEvent({
  type: "kivotasks.project.changed",
  version: 1,
  recipients: ["hirahr", "fynrafinance"],
  data: z.strictObject({ projectId: z.uuid(), name: z.string() /* … */ }),
});
```

- `create` samo wpisuje odbiorców do pola `recipients` koperty. `parse` odrzuca kopertę z inną listą, a kopertę bez listy przyjmuje, bo kanał Core jej nie powtarza.
- Tabela outbox nie ma kolumny z odbiorcami. `fromOutboxRecord` i `createOutboxRelay` dopisują ich według typu, a `toOutboxRecord` odrzuca zdarzenie skierowane, którego ta biblioteka nie zna.
- `toPublishableProductEvent(envelope)` zamienia kopertę na dane dla `publishProductEvents` z `@monorise-team/sdk`, razem z odbiorcami.
- Core przyjmuje zdarzenie skierowane tylko z odbiorcami z biblioteki i jeszcze raz sprawdza jego dane. Pomagają w tym `directedEventRecipients(type)`, `findProductEvent(type, version)` i lista `productEvents`.
- Najpierw wdrażamy Core z nową wersją biblioteki, potem produkt, który wysyła nowe zdarzenie skierowane.

## Zapis do outboxa w jednej transakcji

Nadawca zapisuje zmianę domenową i wiersz `OutboxEvent` w tej samej transakcji bazy danych. Tabela `OutboxEvent` nie ma kolumn `source` ani `traceId`: `source` podaje proces wysyłający.

```ts
import { toOutboxRecord } from "@monorise-team/events";

await prisma.$transaction(async (tx) => {
  const account = await tx.account.update({
    where: { id: accountId },
    data: { active: false, version: { increment: 1 } },
  });

  const envelope = accountDeactivated.create({
    source: "core",
    organizationId: account.organizationId,
    resourceType: "account",
    resourceId: account.id,
    resourceVersion: account.version,
    data: { employeeId: account.employeeId },
  });

  await tx.outboxEvent.create({ data: toOutboxRecord(envelope) });
});
```

## Wysyłka z outboxa (relay)

`createOutboxRelay` pobiera porcję niewysłanych wierszy, składa z nich koperty, przekazuje je w tej samej kolejności do `publish` i oznacza jako wysłane tylko te identyfikatory, które zostały przyjęte.

```ts
import { createOutboxRelay } from "@monorise-team/events";

const relay = createOutboxRelay({
  source: "core",
  batchSize: 100,
  fetchPending: (limit) =>
    // Przy wielu instancjach blokuj wiersze w bazie, np. SELECT ... FOR UPDATE SKIP LOCKED
    fetchPendingOutboxRows(limit),
  publish: (envelopes) => publisher.publish(envelopes),
  markPublished: (ids, publishedAt) => markOutboxRowsPublished(ids, publishedAt),
});

const summary = await relay.runOnce();
```

- Równoczesne wywołania `runOnce()` na jednym obiekcie relay współdzielą bieżący przebieg (single flight).
- Koordynacja między wieloma procesami lub kontenerami należy do produktu (np. `FOR UPDATE SKIP LOCKED` w `fetchPending`).
- Częściowy błąd wysyłki (`publish` zwraca `{ failedIds }`) zostawia nieudane wiersze jako niewysłane. Wyjątek z `publish` nie oznacza żadnego wiersza i przerywa przebieg. Uszkodzony wiersz trafia do `summary.failed`, a reszta partii idzie dalej.

## Odbiorca (`ProcessedEvent` i wersja zasobu)

Odbiorca nigdy nie zakłada dostarczenia dokładnie raz ani zachowania kolejności. Sprawdzenie duplikatu, sprawdzenie wersji zasobu, obsługa zdarzenia oraz zapis do `ProcessedEvent` wykonują się w jednym wywołaniu `transaction`, więc produkt może zamknąć je w jednej transakcji bazy.

```ts
import { createEventConsumer, parseQueueMessageBody } from "@monorise-team/events";

const consumer = createEventConsumer({
  consumer: "timotime",
  catalog,
  transaction: (work) => prisma.$transaction(work),
  processed: {
    isProcessed: async (tx, name, eventId) =>
      Boolean(await tx.processedEvent.findUnique({ where: { consumer_eventId: { consumer: name, eventId } } })),
    markProcessed: async (tx, name, eventId, processedAt) => {
      await tx.processedEvent.create({ data: { consumer: name, eventId, processedAt } });
    },
  },
  resourceVersions: {
    get: async (tx, resourceType, resourceId) => {
      if (resourceType !== "account") return null;
      const row = await tx.account.findUnique({ where: { id: resourceId }, select: { version: true } });
      return row?.version ?? null;
    },
  },
  handlers: {
    "organization.account.deactivated": async (event, { tx }) => {
      await tx.account.update({
        where: { id: event.resourceId },
        data: { active: false, version: event.resourceVersion },
      });
    },
  },
});

// W workerze SQS:
const outcome = await consumer.handle(parseQueueMessageBody(sqsMessage.Body));
```

Wynik `handle` to `"processed"`, `"duplicate"`, `"stale"` (starsza albo równa wersja zasobu, zapisana w `ProcessedEvent`) albo `"ignored"` (nieznany typ lub brak obsługi, bez zapytań do bazy). Gdy funkcja obsługi rzuci błąd, zdarzenie nie zostaje oznaczone jako przetworzone, a błąd wraca do kolejki (ponowienie, potem DLQ).

## Katalog zdarzeń Core (ADR-0105, ADR-0107, ADR-0127)

`coreEvents` zawiera zdarzenia Core przyjęte w ADR-0105, ADR-0107 i ADR-0127, każde z gotową definicją:

| Zdarzenie                                                                        | Zasób          | `data`                                                    |
| -------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------- |
| `organizationUpdated`                                                            | `organization` | `{ changed }` (`name`, `timeZone`, `defaultWorkSchedule`) |
| `organizationCalendarUpdated`                                                    | `organization` | `{ year }` (rok 2000–2100, ADR-0107)                      |
| `organizationUnitCreated`, `organizationUnitUpdated`, `organizationUnitArchived` | `unit`         | `{ name, type, parentId, status }`                        |
| `organizationUnitMemberAdded`                                                    | `unit`         | `{ employeeId, role, previousRole }`                      |
| `organizationUnitMemberRemoved`                                                  | `unit`         | `{ employeeId, role }`                                    |
| `organizationEmployeeCreated`, `organizationEmployeeUpdated`                     | `employee`     | `{ status, changed }`                                     |
| `organizationEmployeeAnonymized`                                                 | `employee`     | `{ requestId, accountId }` (`accountId: null` bez konta)  |
| `organizationDataExportRequested`                                                | `data_export`  | `{ exportId }` (eksport danych firmy, ADR-0120)           |
| `organizationDataDeletionRequested`                                              | `data_request` | `{ requestId }` (koniec umowy firmy, ADR-0120)            |
| `organizationAccountInvited`, `…Activated`, `…Deactivated`, `…Reactivated`       | `account`      | `{ employeeId, authzRevision }`                           |
| `organizationAppAccessGranted`, `organizationAppAccessRevoked`                   | `account`      | `{ productKey, authzRevision }`                           |
| `billingInvoiceCreated`                                                          | `invoice`      | `{ kind }` (`INVOICE` albo `CORRECTION`, ADR-0127)        |

Zasady:

- **Minimum danych.** Zdarzenia nie niosą imion, nazwisk ani adresów e-mail. Szczegóły produkt czyta z katalogu Core.
- **Faktura za Monorise.** Zdarzenie dostaje każda aplikacja firmy, więc nie ma w nim kwot, NIP ani numerów. Fakturę z Core czyta tylko FynraFinance.
- **Nowa osoba albo zmiana roli.** `organizationUnitMemberAdded` przychodzi w obu przypadkach. `previousRole: null` oznacza nową osobę w dziale, a rola (np. `MEMBER`) zmianę roli. Zdarzenia sprzed ADR-0123 nie mają tego pola.
- **Kolejność wersji.** Jedna zmiana może dać kilka zdarzeń z tą samą wersją zasobu, dlatego kolejność wersji obowiązuje w obrębie jednego typu zdarzenia i zasobu. `ResourceVersionStore.get` dostaje typ zdarzenia jako czwarty argument.

## Katalog zdarzeń HiraHR (ADR-0105, K-05, ADR-0123, K-07 i ADR-0128, K-19)

`hirahrEvents` zawiera zdarzenia nieobecności, zatrudnienia i sum kosztów pracy publikowane przez HiraHR przez kanał Core.

Nieobecności (K-05), odbierane przez TimoTime oraz KivoTasks:

| Zdarzenie                | Typ                        | Zasób     | `data`                                                                            |
| ------------------------ | -------------------------- | --------- | --------------------------------------------------------------------------------- |
| `hirahrAbsenceApproved`  | `hirahr.absence.approved`  | `absence` | `{ employeeId, startDate, endDate }` (daty włącznie `YYYY-MM-DD`, `end >= start`) |
| `hirahrAbsenceCancelled` | `hirahr.absence.cancelled` | `absence` | `{ employeeId, startDate, endDate }` (daty odwołanej nieobecności)                |

- **Minimum danych.** Koperta zawiera wyłącznie identyfikator pracownika z Core oraz zakres dat — nigdy rodzaju nieobecności (np. zwolnienia lekarskiego), imion, nazwisk ani adresów e-mail. Nadmiarowe pola są odrzucane (`strictObject`).
- **Konwencja koperty.** `source: "hirahr"`, `resourceType: "absence"`, `resourceId` to identyfikator nieobecności w HiraHR, a `resourceVersion` rośnie przy każdej zmianie tej nieobecności. Odbiorcy zapisują nieobecność (upsert) przy `approved` i usuwają przy `cancelled`, porządkując wersje w ramach `(type, resource)`.

Zatrudnienie (K-07), odbierane przez KivoTasks do list zadań przy przyjęciu i odejściu:

| Zdarzenie                  | Typ                          | Zasób        | `data`                                                         |
| -------------------------- | ---------------------------- | ------------ | -------------------------------------------------------------- |
| `hirahrEmploymentStarting` | `hirahr.employment.starting` | `employment` | `{ employeeId, startDate, cancelled }` (pierwszy dzień pracy)  |
| `hirahrEmploymentEnding`   | `hirahr.employment.ending`   | `employment` | `{ employeeId, lastDay, cancelled }` (ostatni dzień, włącznie) |

- **Minimum danych.** Koperta zawiera wyłącznie identyfikator pracownika z Core, datę i znacznik wycofania, nigdy rodzaju umowy, stanowiska, wynagrodzenia, powodu odejścia ani imion i nazwisk. Nadmiarowe pola są odrzucane (`strictObject`).
- **Konwencja koperty.** `source: "hirahr"`, `resourceType: "employment"`, `resourceId` to identyfikator zatrudnienia w HiraHR, a `resourceVersion` rośnie z każdym zdarzeniem o tym zatrudnieniu. Jedno zatrudnienie to ciągły okres pracy, także z kilkoma umowami. Zmiana daty nie zmienia identyfikatora, a osoba zatrudniona ponownie dostaje nowy.
- **Zmiana daty i wycofanie.** Zmiana daty to kolejne zdarzenie z nową datą. `cancelled: true` odwołuje wcześniej ogłoszony start albo koniec (np. po usunięciu albo przedłużeniu umowy) i niesie datę, która już nie obowiązuje.

Koszty pracy (K-19), zdarzenie skierowane tylko do FynraFinance:

| Zdarzenie                       | Typ                                 | Zasób              | `data`                                                                                                           |
| ------------------------------- | ----------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `hirahrLaborCostMonthPublished` | `hirahr.labor_cost.month_published` | `labor_cost_month` | `{ month, revision, part, parts, currency, amountMinor, employeeCount, missingCount, units, projects }` (grosze) |

- **Najmniej trzy osoby.** Każda kwota to suma co najmniej `HIRAHR_LABOR_COST_MIN_PEOPLE` osób. Schemat odrzuca mniejszą grupę, dane osób i każdą walutę poza złotym. To jedyny wyjątek od zasady, że wynagrodzenia nie trafiają do zdarzeń.
- **Wiersze.** `units` to koszt osób samej jednostki, bez podległych (`unitId: null` = cała firma). `projects` to projekty (`PROJECT`), małe projekty razem (`OTHER_PROJECTS`) i reszta czasu (`OUTSIDE_PROJECTS`). Oba zestawy sumują się do `amountMinor`. `includesSmaller` mówi, że wiersz obejmuje też grupy zbyt małe, żeby pokazać je osobno.
- **Części.** Duża firma nie mieści się w 16 KB jednego zdarzenia. HiraHR dzieli miesiąc przez `splitHirahrLaborCostMonth(month)`, a FynraFinance składa go przez `joinHirahrLaborCostMonth(parts)`, które zwraca `null`, dopóki brakuje części.
- **Konwencja koperty.** `source: "hirahr"`, `resourceId` z `hirahrLaborCostMonthResourceId(month, part)` (`<YYYY-MM>:<część>`), `resourceVersion` równe `revision`. Najwyższa pełna wersja zastępuje poprzednie w całości.

## Katalog zdarzeń KivoTasks (ADR-0115, K-09 i K-10 oraz ADR-0128, K-19)

`kivotasksEvents` zawiera dzienną sumę czasu na zadaniach publikowaną przez KivoTasks przez kanał Core i odbieraną przez TimoTime do porównania z obecnością:

| Zdarzenie                           | Typ                                      | Zasób          | `data`                                                                       |
| ----------------------------------- | ---------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| `kivotasksTimeLogDailyTotalChanged` | `kivotasks.time_log.daily_total_changed` | `employee_day` | `{ employeeId, date, minutes }` (dzień `YYYY-MM-DD` w strefie firmy, 0–1440) |

- **Minimum danych.** Koperta zawiera wyłącznie identyfikator pracownika z Core, dzień i liczbę minut, nigdy numerów, tytułów ani notatek zadań, projektów czy zespołów. Nadmiarowe pola są odrzucane (`strictObject`).
- **Konwencja koperty.** `source: "kivotasks"`, `resourceType: "employee_day"`, `resourceId` z `kivotasksEmployeeDayResourceId(employeeId, date)` (`<employeeId>:<YYYY-MM-DD>`), a `resourceVersion` rośnie przy każdej zmianie sumy tej osoby w tym dniu. Odbiorcy zapisują ostatnią sumę (upsert), porządkując wersje w ramach `(type, resource)`; `minutes: 0` oznacza, że osoba nie ma już czasu na zadaniach w tym dniu.

Projekty i czas na projektach (K-19), zdarzenia skierowane:

| Zdarzenie                             | Typ                                        | Do                   | Zasób            | `data`                                          |
| ------------------------------------- | ------------------------------------------ | -------------------- | ---------------- | ----------------------------------------------- |
| `kivotasksProjectChanged`             | `kivotasks.project.changed`                | HiraHR, FynraFinance | `project`        | `{ projectId, name, status, archived }`         |
| `kivotasksTimeLogProjectMonthChanged` | `kivotasks.time_log.project_month_changed` | HiraHR               | `employee_month` | `{ employeeId, month, projects, otherMinutes }` |

- **Projekt.** Tylko nazwa i stan, bez opisu, osób, zespołów i terminów. Każde zdarzenie zastępuje poprzedni stan projektu.
- **Miesiąc osoby.** `projects` to minuty na każdym projekcie (`{ projectId, minutes }`, najwyżej 200 projektów), a `otherMinutes` to czas na zadaniach bez projektu. Pierwsze zdarzenie wychodzi po końcu miesiąca, następne po każdej późniejszej zmianie, i zawsze zastępują cały miesiąc. `resourceId` z `kivotasksEmployeeMonthResourceId(employeeId, month)`. Bez zadań, notatek i dni.

## Katalog zdarzeń TimoTime (ADR-0122, K-11)

`timotimeEvents` zawiera zatwierdzone miesiące czasu pracy publikowane przez TimoTime przez kanał Core i odbierane przez HiraHR do ewidencji czasu pracy:

| Zdarzenie                   | Typ                           | Zasób       | `data`                                          |
| --------------------------- | ----------------------------- | ----------- | ----------------------------------------------- |
| `timotimeTimesheetApproved` | `timotime.timesheet.approved` | `timesheet` | `{ employeeId, month, revision, days, totals }` |
| `timotimeTimesheetReopened` | `timotime.timesheet.reopened` | `timesheet` | `{ employeeId, month, revision }`               |

- **Dni.** `days` zawiera każdy dzień miesiąca po kolei: `date`, `workMinutes`, `normMinutes`, `overtimeMinutes`, `nightMinutes`, `dayOff` i `absent`. `totals` musi zgadzać się z dniami; nadawca i odbiorca liczą je przez `timotimeTimesheetTotals(days)`.
- **Minimum danych.** Koperta zawiera wyłącznie identyfikator pracownika z Core, miesiąc i sumy dzienne, nigdy pojedynczych wpisów, notatek, lokalizacji, rodzaju nieobecności, nazwisk ani powodu ponownego otwarcia. Nadmiarowe pola są odrzucane (`strictObject`).
- **Konwencja koperty.** `source: "timotime"`, `resourceType: "timesheet"`, `resourceId` z `timotimeTimesheetResourceId(employeeId, month)` (`<employeeId>:<YYYY-MM>`). `resourceVersion` rośnie przy każdym zdarzeniu tego miesiąca, wspólnie dla obu typów, więc odbiorca trzyma stan o najwyższej wersji.
- **Ponowne otwarcie.** `reopened` niesie `revision` zatwierdzenia, które przestaje obowiązywać. Kolejne `approved` ma wyższe `revision` i zastępuje poprzednie w całości.

## Odświeżanie pamięci uprawnień (`organization.permissions.changed`)

Biblioteka eksportuje gotową definicję `organizationPermissionsChanged` oraz katalog `coreEvents`. Po otrzymaniu zdarzenia produkt czyści pamięć podręczną uprawnień z `@monorise-team/permissions` dla wskazanej firmy:

```ts
import { coreEvents, createEventConsumer } from "@monorise-team/events";

const permissionsConsumer = createEventConsumer({
  consumer: "timotime",
  catalog: coreEvents,
  processed,
  handlers: {
    "organization.permissions.changed": async (event) => {
      if (event.organizationId) {
        await permissionsCache.invalidate({ organizationId: event.organizationId });
      }
    },
  },
});
```

## Pobieranie zdarzeń z kanału Core (bez AWS)

Zanim produkty przejdą na docelową szynę AWS EventBridge i kolejki SQS, mogą pobierać zdarzenia z numerowanego kanału HTTP Core (`GET /core/v1/products/{product}/events`). Każde zdarzenie ma rosnący numer porządkowy `sequence`, a `createEventFeedPoller` pobiera kolejne strony po zapisanym kursorze, przekazuje zdarzenia po kolei do `createEventConsumer` (który dalej pilnuje `ProcessedEvent` i `resourceVersion`) i zapisuje kursor w bazie produktu po każdym zdarzeniu.

Docelowym transportem pozostają EventBridge i SQS z ADR-0045 — dlatego `createEventFeedPoller` używa tego samego `EventConsumer` i po przełączeniu na kolejkę zmienia się tylko źródło komunikatów.

```ts
import { coreEvents, createEventConsumer, createEventFeedPoller } from "@monorise-team/events";

const consumer = createEventConsumer({
  consumer: "timotime",
  catalog: coreEvents,
  processed,
  handlers: {
    "organization.permissions.changed": async (event) => {
      if (event.organizationId) {
        await permissionsCache.invalidate({ organizationId: event.organizationId });
      }
    },
  },
});

const poller = createEventFeedPoller({
  consumer,
  limit: 100,
  cursor: {
    load: async () => {
      const row = await prisma.eventFeedCursor.findUnique({ where: { id: "core" } });
      return row?.sequence ?? null;
    },
    save: async (sequence) => {
      await prisma.eventFeedCursor.upsert({
        where: { id: "core" },
        create: { id: "core", sequence },
        update: { sequence },
      });
    },
  },
  // Token serwerowy z zakresem core:events.read; kursor w Core to numer ostatnio przetworzonego zdarzenia.
  fetchPage: (after, limit) =>
    core.listProductEvents({
      path: { productKey: "timotime" },
      query: { ...(after ? { cursor: after } : {}), limit },
    }),
  onError: (error) => {
    logger.error({ error }, "Core event feed poll failed");
  },
});

const stop = poller.start();
```

- `runOnce()` działa w trybie single flight (równoległe wywołania współdzielą jeden przebieg) i zwraca podsumowanie z licznikami wyników (`processed`, `duplicate`, `stale`, `ignored`), liczbą stron, końcowym kursorem i flagą `caughtUp`.
- Błąd obsługi zdarzenia lub zapisu kursora natychmiast przerywa przebieg, nie przesuwa kursora dalej i pozwala ponowić nieudane zdarzenie w kolejnym przebiegu.
- `start()` uruchamia pierwszy przebieg od razu, a kolejny po upływie `intervalMs` od zakończenia poprzedniego; błędy przekazuje do `onError` bez przerywania pętli, a zwrócona funkcja `stop()` zatrzymuje kolejne przebiegi.

## Testy lokalne

Do testów i pracy lokalnej służy `createInMemoryEventBus()`: implementuje `EventPublisher`, rozsyła każdą kopertę po serializacji JSON do wszystkich subskrybentów (`subscribe`), a zdarzenie skierowane tylko do subskrybentów nazwanych kluczem jednego z odbiorców, i dostarcza je deterministycznie po wywołaniu `flush()`.

## Poza zakresem tej paczki

- Klienci AWS EventBridge i SQS, wywołania HTTP do Core (dostarczane przez `fetchPage` i `@monorise-team/sdk`) oraz infrastruktura kolejek i archiwum.
- Modele Prisma dla `OutboxEvent`, `ProcessedEvent` i kursora kanału w bazach poszczególnych produktów.
- Schematy `data` dla pozostałych zdarzeń z katalogu (powstaną razem z ich nadawcami w Core i produktach).
