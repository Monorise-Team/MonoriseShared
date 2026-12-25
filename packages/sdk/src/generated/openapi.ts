/* eslint-disable */
/**
 * Generated from packages/sdk/openapi/core-api.json. Do not edit by hand.
 * Regenerate with: pnpm --filter @monorise-team/sdk generate
 * Sync from MonoriseCore: pnpm --filter @monorise-team/sdk sync
 */
export interface paths {
    "/core/v1/app-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista wpisów dostępu kont do aplikacji
         * @description Owner oraz konta z uprawnieniem `core.app_access.manage` (w dowolnym zakresie) widzą wszystkie wpisy firmy; pozostałe aktywne konta widzą wyłącznie własne wpisy. Domyślnie zwraca tylko aktywne dostępy.
         */
        get: operations["listAppAccess"];
        put?: never;
        /**
         * Włącz aplikację pracownikowi
         * @description Włącza kontu dostęp do produktu, do którego firma ma aktywny `Entitlement` (ADR-0035); także kontu `INVITED`, które użyje aplikacji po aktywacji (ADR-0118), ale nie wyłączonemu. Wymaga roli Ownera albo uprawnienia `core.app_access.manage` obejmującego jednostki pracownika (dla pracownika bez jednostek — w zakresie całej firmy).
         */
        post: operations["grantAppAccess"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/app-access/{appAccessId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Wyłącz aplikację pracownikowi
         * @description Oznacza dostęp konta do aplikacji jako `REVOKED` (z zachowaniem historii), podbija `authzRevision` i zapisuje zdarzenie `organization.permissions.changed`. Wymaga roli Ownera albo `core.app_access.manage` obejmującego jednostki pracownika.
         */
        delete: operations["revokeAppAccess"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/audit-log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Dziennik zdarzeń firmy
         * @description Zwraca stronicowaną listę wpisów centralnego dziennika zdarzeń firmy od najnowszych (`createdAt DESC, id DESC`), z oknem retencji 730 dni (ADR-0039, ADR-0041). Wymaga uprawnienia `core.audit.read` w zakresie całej firmy (`ORGANIZATION`) albo roli Ownera. Wrażliwe pola w `metadata` (tokeny, sekrety, hasła, skróty) są usuwane przed zwrotem.
         */
        get: operations["listAuditLog"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/data-exports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista eksportów danych firmy
         * @description Zwraca stronicowaną listę eksportów danych firmy od najnowszych (ADR-0120). Dostępne wyłącznie dla Ownera firmy. Lista plików zawiera tylko pliki bieżącej próby ukończonych części.
         */
        get: operations["listDataExports"];
        put?: never;
        /**
         * Zleć eksport danych firmy
         * @description Zleca eksport wszystkich danych firmy (ADR-0120). Dostępne wyłącznie dla Ownera firmy (`403` dla pozostałych, także z `core.organization.manage`). Firma może zlecić kolejny eksport po 24 godzinach (`409 CONFLICT` z datą w strefie `Europe/Warsaw`). Zakłada część samego Core oraz po jednej części dla każdego produktu firmy (dostęp aktywny albo zakończony w ostatnich 90 dniach) i publikuje `organization.data_export.requested`.
         */
        post: operations["createDataExport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/data-exports/{exportId}/files/{fileId}/download": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wystaw adres pobrania pliku eksportu
         * @description Zwraca krótkotrwały adres pobrania (5 minut, załącznik) dla pliku z bieżącej próby ukończonej części eksportu w statusie `PARTIAL` albo `READY` przed `expiresAt` (ADR-0120). Dostępne wyłącznie dla Ownera firmy. Operacja nie używa `Idempotency-Key`, żeby wygasający link nie trafił do pamięci powtórzeń.
         */
        post: operations["createDataExportDownload"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/data-requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Zlecenia usunięcia danych
         * @description Zwraca stronicowaną listę zleceń usunięcia danych osób od najnowszych, ze stanem każdego produktu (ADR-0120). `retention` mówi, które dane produkt zostawił z mocy prawa i do kiedy. Wymaga roli Ownera albo `core.employees.manage` w zakresie całej firmy.
         */
        get: operations["listDataRequests"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/employees": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista pracowników firmy
         * @description Zwraca stronicowaną listę pracowników firmy wynikającej z tokenu dostępu (kolejność utworzenia). Pole `mfa` (czy konto ma drugi składnik i czy musi go mieć, ADR-0117) jest wypełnione tylko dla pracowników, którymi wywołujący może zarządzać (Owner albo `core.employees.manage` w zakresie pracownika); dla pozostałych i dla pracowników bez konta ma wartość `null`.
         */
        get: operations["listEmployees"];
        put?: never;
        /**
         * Dodaj pracownika
         * @description Tworzy pracownika firmy (może istnieć bez konta, ADR-0031). Opcjonalny służbowy adres e-mail (`workEmail`) jest normalizowany, musi należeć do zweryfikowanej domeny firmy (nigdy darmowej skrzynki) i być unikalny w firmie. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["createEmployee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/employees/{employeeId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Zmień dane pracownika
         * @description Aktualizuje imię, nazwisko, stanowisko, harmonogram pracy (`workSchedule`: minuty pracy w dni tygodnia ISO `"1"`..`"7"`, wartości całkowite `0–1440`, albo `null` do wyczyszczenia) i — wyłącznie dla pracownika bez konta logowania — służbowy adres e-mail (`workEmail`, w zweryfikowanej domenie firmy i unikalny w firmie). Zmiana imienia lub nazwiska pracownika z kontem aktualizuje również nazwę konta logowania; zmiana albo wyczyszczenie `workEmail` dla pracownika z kontem oraz edycja pracownika w statusie `ANONYMIZED` zwracają `409 CONFLICT`. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera.
         */
        patch: operations["updateEmployee"];
        trace?: never;
    };
    "/core/v1/employees/{employeeId}/anonymize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Usuń dane osoby
         * @description Nieodwracalnie usuwa dane osoby, która już nie pracuje (ADR-0120). Core zastępuje imię i nazwisko wpisem „Usunięta osoba #1” (numer rośnie w firmie), czyści e-mail, stanowisko, wymiar pracy, zaproszenia i treść powiadomień, usuwa hasło, MFA, sesje, role, dostęp do aplikacji i przynależność do jednostek, ustawia status `ANONYMIZED` i wysyła `organization.employee.anonymized` z `requestId` i `accountId`. Identyfikatory pracownika i konta zostają, żeby historia dalej się zgadzała. Każdy produkt, z którego firma korzysta albo korzystała w ostatnich 90 dniach, robi u siebie to samo i potwierdza zlecenie. Wymaga roli Ownera albo `core.employees.manage` w zakresie całej firmy oraz wpisania imienia i nazwiska (`422`, gdy się nie zgadza). Odrzuca (`409 CONFLICT`) Ownera, osobę z aktywnym kontem, osobę już usuniętą i osobę, która nadal pracuje według HiraHR (gdy firma z niego korzysta).
         */
        post: operations["anonymizeEmployee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/employees/{employeeId}/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wyłącz konto pracownika
         * @description Blokuje logowanie konta pracownika (`Account.status = DEACTIVATED`), usuwa wszystkie jego sesje logowania oraz tokeny dostępu i odświeżania OAuth (także obrócone w 20-sekundowym oknie powtórki), cofa ewentualne oczekujące zaproszenia tego konta, podbija `authzRevision`, emituje zdarzenie `organization.permissions.changed` i zapisuje wpis audytu `account.deactivated`. Status zatrudnienia pracownika (`Employee.status`), przypisania ról, członkostwa w jednostkach i dostępy do aplikacji (`AppAccess`) pozostają zachowane. Operacja jest idempotentna w skutkach: ponowne wywołanie dla już wyłączonego konta zwraca bieżący stan bez kolejnego zdarzenia ani podbicia `authzRevision`. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera; odrzuca (`409 CONFLICT`) konto Ownera, własne konto wywołującego, pracownika bez konta, konto `INVITED` oraz pracownika `ANONYMIZED`.
         */
        post: operations["deactivateEmployee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/employees/{employeeId}/mfa/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zresetuj MFA pracownika
         * @description Reset drugiego składnika logowania, np. gdy osoba zgubiła telefon i kody zapasowe (ADR-0117). Usuwa aplikację z kodami, kody zapasowe, klucze dostępu i zaufane urządzenia konta, wyłącza drugi krok logowania, usuwa wszystkie sesje logowania oraz tokeny dostępu i odświeżania OAuth, zapisuje wpis `account.mfa.reset` w dzienniku firmy i wysyła osobie wiadomość z kategorii `security`. Przy następnym logowaniu osoba ustawia MFA od nowa, jeśli jest wymagane. Wymaga roli Ownera albo uprawnienia `core.employees.manage` w zakresie tego pracownika (jego jednostki albo cała firma). Odrzuca (`409 CONFLICT`) własne konto wywołującego, konto Ownera (jego MFA resetuje zespół Monorise, ADR-0119), pracownika bez konta, konto `INVITED` oraz pracownika `ANONYMIZED`.
         */
        post: operations["resetEmployeeMfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/employees/{employeeId}/reactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Przywróć konto pracownika
         * @description Włącza ponownie wyłączone konto pracownika (`Account.status = ACTIVE`, czyści `deactivatedAt`), podbija `authzRevision`, emituje zdarzenie `organization.permissions.changed` i zapisuje wpis audytu `account.reactivated`. Zachowane przypisania ról i dostępy do aplikacji (`AppAccess`) od razu wracają do działania. Operacja jest idempotentna w skutkach: ponowne wywołanie dla już aktywnego konta zwraca bieżący stan bez kolejnego zdarzenia ani podbicia `authzRevision`. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera; odrzuca (`409 CONFLICT`) konto Ownera, własne konto wywołującego, pracownika bez konta, konto `INVITED` oraz pracownika `ANONYMIZED`.
         */
        post: operations["reactivateEmployee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/entitlements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista dostępów firmy do produktów
         * @description Zwraca stronicowaną, wyłącznie do odczytu listę dostępów firmy do produktów (Entitlements), dostępną dla każdego aktywnego konta firmy.
         */
        get: operations["listEntitlements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sprawdź stan Core API
         * @description Publiczny punkt kontrolny do sprawdzania dostępności usługi. Nie wymaga tokenu dostępu.
         */
        get: operations["getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/invitations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista zaproszeń pracowników firmy
         * @description Zwraca stronicowaną listę zaproszeń pracowników firmy (wygasłe wiersze `PENDING` są raportowane jako `EXPIRED`) wraz ze stanem wysyłki e-maila (`delivery` z najnowszego zadania w kolejce `mail_outbox`, bez wewnętrznych błędów SMTP), opcjonalnie filtrowaną statusem. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera.
         */
        get: operations["listInvitations"];
        put?: never;
        /**
         * Zaproś pracownika e-mailem
         * @description Tworzy konto `INVITED` (dla nowego pracownika albo wskazanego `employeeId` bez konta), zaproszenie ważne 7 dni oraz zadanie wysyłki wiadomości e-mail w transakcyjnej kolejce `mail_outbox` (`delivery.status = PENDING`, ADR-0021). Wiadomość jest wysyłana po zatwierdzeniu transakcji przez worker z automatycznymi ponowieniami, więc błąd SMTP nie wycofuje zaproszenia; jednorazowy token powstaje dopiero w chwili wysyłki. Adres musi należeć do zweryfikowanej domeny firmy. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera. Opcjonalnie w tej samej transakcji (ADR-0118): członkostwo w jednostkach (`unitIds`, wymaga `core.structure.manage` dla jednostki), wymiar pracy (`workSchedule`), dostęp do aplikacji (`apps`, wymaga `core.app_access.manage`) i role (`roleAssignments`, wymaga `core.roles.assign` i reguły delegowania). Błąd w którejś sekcji wycofuje całe zaproszenie, a `details[].field` wskazuje sekcję (np. `403` z polem `apps`).
         */
        post: operations["createInvitation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/invitations/{invitationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Cofnij oczekujące zaproszenie
         * @description Zmienia status oczekującego zaproszenia z `PENDING` na `REVOKED` i anuluje jego oczekujące zadania wysyłki w kolejce `mail_outbox` (`CANCELLED`). Konto pozostaje w statusie `INVITED`, a zaproszenie można później wysłać ponownie. Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera.
         */
        delete: operations["revokeInvitation"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/invitations/{invitationId}/resend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wyślij ponownie zaproszenie pracownika
         * @description Natychmiast unieważnia poprzedni link aktywacyjny dla zaproszenia `PENDING`, `EXPIRED` albo `REVOKED`, ustawia nowy 7-dniowy termin ważności i status `PENDING`, anuluje poprzednie oczekujące zadania w kolejce `mail_outbox` oraz kolejkuje nową wysyłkę wiadomości e-mail (`delivery.status = PENDING`). Wymaga uprawnienia `core.employees.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["resendInvitation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz dane zalogowanego konta, pracownika i firmy
         * @description Zwraca konto (wraz z informacją `isOwner`), przypisanego pracownika (z `workSchedule` oraz wyliczonym `effectiveWorkSchedule`), skrócone dane firmy (`timeZone`, `defaultWorkSchedule`) oraz `apps` do przełącznika aplikacji (ADR-0118): klucze produktów z aktywnym dostępem (Owner: wszystkie produkty firmy) i `portal`, gdy osoba może otworzyć Portal (Owner albo choć jedno uprawnienie `core.*`).
         */
        get: operations["getMe"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/me/notification-preferences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista ustawień powiadomień zalogowanego użytkownika
         * @description Zwraca kategorie powiadomień kanału logowania (zawsze włączone, bez możliwości wyłączenia), kategorię `billing` tylko dla Ownera (bez możliwości wyłączenia) i osób z `core.organization.manage` oraz kategorie produktów, do których bieżąca firma ma aktywny `Entitlement`, wraz z bieżącym stanem dla konta: `enabled` dla e-maila i `pushEnabled` dla telefonu (brak zapisu oznacza włączone, `null` kategorię bez powiadomień push).
         */
        get: operations["listMyNotificationPreferences"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/me/notification-preferences/{category}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Zmień ustawienie kategorii powiadomień
         * @description Włącza albo wyłącza opcjonalną kategorię powiadomień zalogowanego konta w bieżącej firmie, osobno dla e-maila (`enabled`) i telefonu (`pushEnabled`); pominięte pole zostaje bez zmian. Każda zmiana zapisuje wpis `notification.preference_changed` w dzienniku zdarzeń. Zwraca `422 VALIDATION_FAILED` dla nieznanych kategorii, kategorii obowiązkowych (np. `security`, `account`) i `pushEnabled` w kategorii bez push.
         */
        put: operations["updateMyNotificationPreference"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/me/push-devices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zapisz telefon do powiadomień push
         * @description Zapisuje telefon zalogowanej osoby albo odświeża jego ostatnie użycie; aplikacja woła to przy każdym otwarciu. Osoba, firma i aplikacja pochodzą z tokenu, a zapisać telefon może tylko aplikacja na telefon (`403 PERMISSION_DENIED`) z trwającym logowaniem (`401 UNAUTHENTICATED`). Telefon zapisany wcześniej na inną osobę przechodzi na tę, która się na nim zalogowała. Znika po wylogowaniu, wyłączeniu konta, resecie hasła albo MFA i po 30 dniach bez otwarcia aplikacji (ADR-0124).
         */
        post: operations["registerMyPushDevice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/me/push-devices/{deviceId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Usuń telefon z powiadomień push
         * @description Usuwa telefon zalogowanej osoby, np. przy wylogowaniu z aplikacji. Cudzy i nieistniejący telefon dają `404 NOT_FOUND` (ADR-0124).
         */
        delete: operations["removeMyPushDevice"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/notifications/unsubscribe/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Strona potwierdzenia wypisania z kategorii powiadomień
         * @description Publiczna strona HTML otwierana po kliknięciu linku wypisania w stopce wiadomości e-mail. Żądanie `GET` nigdy nie zmienia ustawień (chroni przed automatycznym otwieraniem linków przez skanery poczty): wyświetla nazwę kategorii i firmy oraz formularz z przyciskiem wysyłającym `POST` na ten sam adres. Nieprawidłowy, zmanipulowany albo nieaktywny link zwraca neutralną stronę HTML ze statusem `404`.
         */
        get: operations["getUnsubscribeNotificationPage"];
        put?: never;
        /**
         * Jednoklikowe wypisanie z kategorii powiadomień (RFC 8058)
         * @description Publiczny endpoint jednoklikowego wypisania (RFC 8058 `List-Unsubscribe-Post: List-Unsubscribe=One-Click`; przyjmuje `application/x-www-form-urlencoded`, `multipart/form-data` lub puste żądanie). Nie wymaga tokenu dostępu — dowodem jest podpisany token HMAC-SHA256 sprawdzany w stałym czasie. Ustawia `enabled = false` dla kanału `EMAIL` i zapisuje wpis audytu `notification.preference_changed` (tylko przy faktycznej zmianie wartości). Gdy żądanie akceptuje `text/html` (formularz ze strony potwierdzenia), zwraca stronę HTML z potwierdzeniem albo neutralny komunikat `404`; klienci jednoklikowi dostają JSON. Nieprawidłowy, zmanipulowany albo nieaktywny token zwraca `404 NOT_FOUND`.
         */
        post: operations["unsubscribeNotification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/openapi.json": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz opis OpenAPI 3.1 Core API
         * @description Zwraca wygenerowany z kodu dokument OpenAPI 3.1 w formacie JSON. Wyjątek od standardu: odpowiedź to surowy dokument OpenAPI (bez koperty `{ data, meta, error }`), dzięki czemu narzędzia i generatory SDK mogą go wczytać bezpośrednio.
         */
        get: operations["getOpenApi"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz firmę zalogowanego użytkownika
         * @description Zwraca firmę wynikającą z tokenu dostępu wraz z listą jej domen posortowaną według daty dodania. Pola `verificationTxtName` i `verificationTxtValue` są zwracane wyłącznie dla domen w statusie `PENDING` lub `FAILED` i tylko Ownerowi albo kontom z uprawnieniem `core.organization.manage` w zakresie całej firmy.
         */
        get: operations["getOrganization"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Zmień dane firmy
         * @description Aktualizuje edytowalne dane firmy (nazwę, strefę czasową IANA, np. `Europe/Warsaw`, i/lub domyślny harmonogram pracy `defaultWorkSchedule`: minuty w dni tygodnia ISO `"1"`..`"7"`, wartości całkowite `0–1440`, albo `null`). Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        patch: operations["updateOrganization"];
        trace?: never;
    };
    "/core/v1/organization/billing-profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz dane do faktury
         * @description Zwraca dane do faktury za Monorise (ADR-0127) albo `null`, dopóki nikt ich nie uzupełni. Wymaga `core.billing.read` albo `core.billing.manage` w zakresie całej firmy albo roli Ownera.
         */
        get: operations["getBillingProfile"];
        /**
         * Zapisz dane do faktury
         * @description Zapisuje całe dane do faktury za Monorise (ADR-0127). `taxId` to NIP (10 cyfr z poprawną cyfrą kontrolną) albo numer VAT UE z prefiksem kraju; spacje i myślniki Core usuwa, a `PL` przed NIP pomija. Wymaga `core.billing.manage` w zakresie całej firmy albo roli Ownera. Wpis `billing.profile.updated` w dzienniku podaje tylko nazwy zmienionych pól.
         */
        put: operations["updateBillingProfile"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/calendar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz roczny kalendarz dni wolnych firmy
         * @description Zwraca posortowaną listę polskich świąt ustawowych (`STATUTORY`) i dni wolnych wyznaczonych przez firmę (`COMPANY_DAY_OFF`, z polem `id`) w podanym roku oraz listę świąt ustawowych przypadających w sobotę (`weekendHolidays`, podpowiedź dla Portalu z art. 130 § 2 KP, ADR-0107). Dostępny dla każdego aktywnego pracownika firmy.
         */
        get: operations["getOrganizationCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/days-off": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dodaj dzień wolny firmy
         * @description Wyznacza dodatkowy dzień wolny obowiązujący wszystkich pracowników firmy (ADR-0107), np. w zamian za święto przypadające w sobotę. Zwraca `409 CONFLICT`, gdy podana data jest już dniem wolnym firmy, zapisuje wpis w dzienniku (`organization.day_off.created`) i publikuje zdarzenie `organization.calendar.updated`. Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["createOrganizationDayOff"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/days-off/{dayOffId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Usuń dzień wolny firmy
         * @description Usuwa wcześniej wyznaczony dzień wolny firmy (ADR-0107), zapisuje wpis w dzienniku (`organization.day_off.deleted`) i publikuje zdarzenie `organization.calendar.updated`. Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        delete: operations["deleteOrganizationDayOff"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/domains": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dodaj domenę e-mail do firmy
         * @description Dodaje niezweryfikowaną domenę (`PENDING`, weryfikacja rekordem DNS TXT, `isPrimary = false`) do firmy i zwraca dane rekordu TXT do publikacji. Odrzuca darmowe skrzynki pocztowe i ich subdomeny (`422 EMAIL_DOMAIN_NOT_ALLOWED`), domeny zweryfikowane (`VERIFIED`) przez jakąkolwiek firmę lub już dodane w tej firmie (`409 CONFLICT` bez ujawniania właściciela, ADR-0019) oraz przekroczenie limitu 20 domen. Zgodnie z zasadą „wygrywa weryfikacja” wiele firm może zgłosić niezweryfikowane roszczenie do tej samej domeny. Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["addOrganizationDomain"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/domains/{domainId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Usuń niegłówną domenę firmy
         * @description Trwale usuwa niegłówną i nieużywaną domenę firmy (zwalniając ją do ponownego użycia). Zwraca `409 CONFLICT`, gdy domena jest domeną główną, ostatnią zweryfikowaną domeną firmy albo gdy jakikolwiek pracownik (`workEmail`), konto (`normalizedEmail`) lub oczekujące zaproszenie używa adresu w tej domenie (ADR-0019). Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        delete: operations["deleteOrganizationDomain"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/domains/{domainId}/primary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Ustaw główną domenę firmy
         * @description Ustawia wskazaną zweryfikowaną domenę jako główną domenę firmy (`isPrimary = true`), atomowo zdejmując flagę z poprzedniej głównej domeny i przenosząc firmę z `PENDING_VERIFICATION` do `ACTIVE`, jeśli wciąż oczekiwała na aktywację. Niezweryfikowana domena zwraca `409 CONFLICT`; powtórzenie dla bieżącej głównej domeny jest idempotentne (`200`). Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        put: operations["setPrimaryOrganizationDomain"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/domains/{domainId}/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zweryfikuj domenę firmy rekordem DNS TXT
         * @description Sprawdza rekord DNS TXT (`_monorise-verification.<domena>`) wskazanej domeny firmy (z limitem czasu 5 s) albo — wyłącznie gdy `NODE_ENV` to `development` lub `test` oraz `CORE_DEV_TRUST_DOMAINS=1` — potwierdza ją z `trustLocally: true`. Po potwierdzeniu usuwa konkurencyjne niezweryfikowane, niegłówne roszczenia innych firm („wygrywa weryfikacja”), a dla głównej domeny przenosi firmę z `PENDING_VERIFICATION` do `ACTIVE`. Brak pasującego rekordu utrwala `lastCheckedAt` i zwraca `422 VALIDATION_FAILED`. Domena zweryfikowana już przez inną firmę albo `REVOKED` zwraca `409 CONFLICT`. Powtórzenie dla już zweryfikowanej domeny jest idempotentne (`200`). Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["verifyOrganizationDomain"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/invoices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Faktury za Monorise
         * @description Stronicowana lista faktur firmy od ostatnio dodanej (ADR-0127). Kwoty są w najmniejszej jednostce waluty i w korekcie są różnicą, więc mogą być ujemne. `amountDueMinor` i `paymentStatus` uwzględniają korekty, które obniżyły kwotę. Wymaga `core.billing.read` w zakresie całej firmy albo roli Ownera.
         */
        get: operations["listInvoices"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/invoices/{invoiceId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Faktura za Monorise
         * @description Zwraca jedną fakturę firmy (ADR-0127). Wymaga `core.billing.read` w zakresie całej firmy albo roli Ownera.
         */
        get: operations["getInvoice"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/invoices/{invoiceId}/files/{file}/download": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wystaw adres pobrania pliku faktury
         * @description Zwraca krótkotrwały adres pobrania (5 minut, załącznik) pliku PDF, XML albo UPO (ADR-0127). Wymaga `core.billing.read` w zakresie całej firmy albo roli Ownera. Operacja nie używa `Idempotency-Key`, żeby wygasający link nie trafił do pamięci powtórzeń.
         */
        post: operations["createInvoiceDownload"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/mfa-requirement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Włącz albo wyłącz wymóg MFA od wszystkich w firmie
         * @description Przełącznik „Wymagaj MFA od wszystkich” (ADR-0117, pole `mfaRequiredForAll` firmy). Operacja wyłącznie dla Ownera firmy. Po włączeniu każda osoba bez drugiego składnika w sesji przy najbliższym odświeżeniu tokenu produktu dostaje `invalid_grant` z `mfa_required` i przy logowaniu musi ustawić MFA. Zmiana trafia do dziennika firmy (`organization.mfa_requirement.changed`); ustawienie bieżącej wartości niczego nie zmienia.
         */
        put: operations["setOrganizationMfaRequirement"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/owner": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Przekaż rolę Ownera firmy innemu aktywnemu kontu
         * @description Operacja wyłącznie dla bieżącego Ownera firmy. Docelowe konto musi być aktywnym kontem tej samej firmy i nie może być już Ownerem. Poprzedni Owner zachowuje wyłącznie uprawnienia wynikające z nadanych ról.
         */
        put: operations["transferOrganizationOwner"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organization/usage": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz zużycie zasobów firmy i limity
         * @description Zwraca zużycie każdego zasobu z limitem na firmę (dziś `storage.bytes`, miejsce na pliki wspólne dla wszystkich produktów, ADR-0121): sumę, limit, stan (`OK`, `WARNING` od 80%, `EXCEEDED` od 100%) i podział na produkty z datą ostatniego raportu. Wymaga uprawnienia `core.organization.manage` w zakresie całej firmy albo roli Ownera.
         */
        get: operations["getOrganizationUsage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/audit-log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wpis produktu we wspólnym dzienniku zdarzeń firmy
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:audit.write`, obsługuje nagłówek `Idempotency-Key`, ADR-0105). Akcja zaczyna się od klucza produktu wywołującego klienta (`422`), opcjonalne `actorAccountId` musi być kontem tej firmy (`422`), `metadata` ma najwyżej 4 KB i nie zawiera danych osobowych poza identyfikatorami (klucze z tokenami, sekretami, hasłami, skrótami, nagłówkami autoryzacji i ciasteczkami Core usuwa przy zapisie), a firma musi mieć aktywny dostęp do produktu (`403`). Wpis ma `actorType = PRODUCT` i jest widoczny w dzienniku Portalu razem z nazwą produktu. Gdy `actorAccountId` to `sub` z tokenu wsparcia tego produktu (ADR-0119), Core zapisuje wpis operatora (`actorType = OPERATOR`) z numerem zgody.
         */
        post: operations["createProductAuditEntry"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/data-exports/{exportId}/products/{productKey}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Potwierdź gotowość części eksportu z produktu
         * @description Endpoint maszynowy dla serwerów produktów (zakres `core:data_requests.write`, ADR-0120). Sprawdza w magazynie obecność i dokładny rozmiar wszystkich plików bieżącej próby (`409`, gdy brakuje pliku albo rozmiar się różni). Powtórzenie potwierdzenia tej samej próby zwraca ten sam wynik. Gdy to ostatnia część, eksport przechodzi w `READY` i Owner otrzymuje e-mail.
         */
        put: operations["completeProductDataExport"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/data-exports/{exportId}/products/{productKey}/files": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zarejestruj plik archiwum eksportu z produktu
         * @description Endpoint maszynowy dla serwerów produktów (zakres `core:data_requests.write`, ADR-0120). Numeruje plik w ramach bieżącej próby (maks. 200 plików), przedłuża dzierżawę o 30 minut i zwraca jednorazowy adres wysyłki ważny 1 godzinę wraz z dokładnymi nagłówkami (`uploadHeaders`). Operacja nie używa `Idempotency-Key`, żeby nie zwracać wygasłego adresu wysyłki.
         */
        post: operations["createProductDataExportFile"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/data-requests/{requestId}/products/{productKey}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Potwierdzenie zlecenia danych z produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:data_requests.write`, ADR-0120). Produkt potwierdza, że usunął u siebie dane osoby ze zdarzenia `organization.employee.anonymized` albo dane całej firmy ze zlecenia `claimProductDataDeletion` (wtedy `retention` musi być `null`). `retention` podaje powód i ostatni dzień przechowywania danych, które firma musi trzymać z mocy prawa, albo `null`. Potwierdzenie można powtórzyć; po usunięciu zatrzymanych danych produkt wysyła je jeszcze raz z `null`. Klient musi należeć do produktu `productKey` (`403`), a produkt musi mieć część w tym zleceniu (`404`).
         */
        put: operations["completeProductDataRequest"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/hr/employees": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zatrudnienie pracownika z produktu kadrowego
         * @description Endpoint maszynowy tylko dla produktu kadrowego (token OAuth 2.1 `client_credentials` z zakresem `core:employees.sync`, obsługuje nagłówek `Idempotency-Key`, ADR-0106). Tworzy pracownika bez konta: imię, nazwisko, stanowisko, grafik i opcjonalny służbowy e-mail w zweryfikowanej domenie firmy (`422`). Firma musi mieć aktywny dostęp do produktu (`403`). Zapisuje wpis w dzienniku firmy (`actorType = PRODUCT`) i zdarzenie `organization.employee.created`; zaproszenie wysyła Portal.
         */
        post: operations["createHrEmployee"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/hr/employees/{employeeId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Zmiana pracownika z produktu kadrowego
         * @description Endpoint maszynowy tylko dla produktu kadrowego (zakres `core:employees.sync`, ADR-0106). Zmienia imię, nazwisko, stanowisko, grafik `workSchedule` i status zatrudnienia (`ACTIVE`/`FORMER`; koniec umowy to `FORMER`). Nie zmienia konta: koniec umowy nie wyłącza logowania, Portal pokazuje podpowiedź. Zanonimizowany pracownik daje `409`, nieznany `404`, firma bez aktywnego dostępu `403`. Zmiana bez efektu niczego nie zapisuje; inaczej wpis w dzienniku (`actorType = PRODUCT`) i zdarzenie `organization.employee.updated`.
         */
        patch: operations["updateHrEmployee"];
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zleć wysyłkę powiadomienia przez produkt
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:notifications.send`, obsługuje nagłówek `Idempotency-Key`). Weryfikuje własność kategorii przez produkt wywołującego klienta (`403`), aktywny `Entitlement` firmy (`403`) oraz origin `actionUrl` zgodny z `uri` klienta OAuth (`422`). Gdy odbiorca nie jest aktywnym pracownikiem firmy z aktywnym kontem i dostępem do produktu, zwraca `202` ze statusem `SKIPPED` i powodem `NO_ACCESS` (bez zdradzania szczegółów); wyłączona kategoria daje `202` `SKIPPED` / `PREFERENCE_OFF`. W pozostałych przypadkach zapisuje powiadomienie `QUEUED` wraz z zadaniem w `mail_outbox` w jednej transakcji i zwraca `202`. Opcjonalne `push` to krótka treść na telefon i ścieżka w aplikacji (ADR-0124): idzie na każdy telefon odbiorcy z aplikacją produktu, niezależnie od ustawienia e-maila, a dla kategorii bez push daje `422`. Status odpowiedzi opisuje tylko e-mail.
         */
        post: operations["sendNotification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/products/{productKey}/resource-roles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista przypisań gotowych ról produktu do zasobu
         * @description Endpoint maszynowy dla serwera produktu (token OAuth 2.1 `client_credentials` z zakresem `core:resource_roles.write`, ADR-0109). Zwraca do 50 przypisań gotowych ról wskazanego produktu w zakresie `RESOURCE` dla podanego `resourceId`, posortowanych według `createdAt`, a następnie `id` (`meta.nextCursor = null`). Klient musi należeć do `productKey`, a firma musi mieć aktywny dostęp do produktu (`403`).
         */
        get: operations["listProductResourceRoles"];
        put?: never;
        /**
         * Nadaj gotową rolę produktu w zakresie zasobu w imieniu użytkownika
         * @description Endpoint maszynowy dla serwera produktu (token OAuth 2.1 `client_credentials` z zakresem `core:resource_roles.write`, obsługuje nagłówek `Idempotency-Key`, ADR-0109). Nadaje aktywną gotową rolę tego produktu w zakresie `RESOURCE` wskazanemu aktywnemu kontu z aktywnym `AppAccess` (brak dostępu do aplikacji zwraca `409 APP_ACCESS_REQUIRED`), z limitem 50 przypisań na zasób. Podbija `authzRevision` docelowego konta i zapisuje wpis w dzienniku firmy (`role.assigned`, `actorType = PRODUCT`).
         */
        post: operations["createProductResourceRole"];
        /**
         * Odbierz wszystkie przypisania gotowych ról produktu na zasobie
         * @description Endpoint maszynowy dla serwera produktu (zakres `core:resource_roles.write`, ADR-0109). Usuwa wszystkie przypisania gotowych ról tego produktu w zakresie `RESOURCE` dla wskazanego `resourceId` (zwraca `204` także gdy nic nie pasowało), podbija `authzRevision` wszystkich dotkniętych kont oraz zapisuje po jednym wpisie `role.revoked` (`actorType = PRODUCT`) na każde usunięte przypisanie.
         */
        delete: operations["deleteProductResourceRoles"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/organizations/{organizationId}/products/{productKey}/resource-roles/{assignmentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Odbierz pojedyncze przypisanie gotowej roli produktu na zasobie
         * @description Endpoint maszynowy dla serwera produktu (zakres `core:resource_roles.write`, ADR-0109). Usuwa wskazane przypisanie gotowej roli tego produktu w zakresie `RESOURCE` w imieniu aktywnego konta `actorAccountId`, podbija `authzRevision` konta i zapisuje wpis w dzienniku firmy (`role.revoked`, `actorType = PRODUCT`).
         */
        delete: operations["deleteProductResourceRole"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/permissions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista zarejestrowanych uprawnień
         * @description Zwraca stronicowaną listę uprawnień platformy i produktów. Domyślnie pomija wycofane uprawnienia; dostępna dla każdego aktywnego konta firmy.
         */
        get: operations["listPermissions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/data-deletions/claim": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Pobierz zlecenie usunięcia danych firmy
         * @description Endpoint maszynowy dla serwerów produktów (zakres `core:data_requests.write`, ADR-0120). Po końcu umowy i czasie na pobranie danych atomowo rezerwuje dla produktu `productKey` na 30 minut najstarsze niepotwierdzone zlecenie usunięcia firmy. Produkt usuwa wszystkie dane i pliki tej firmy, a potem potwierdza je przez `completeProductDataRequest` z `retention: null`. Gdy nie ma pracy, zwraca `data: null`. Operacja nie używa `Idempotency-Key`, ponieważ za każdym razem rezerwuje kolejne wolne zlecenie.
         */
        post: operations["claimProductDataDeletion"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/data-exports/claim": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Pobierz część eksportu firmy do przygotowania
         * @description Endpoint maszynowy dla serwerów produktów (zakres `core:data_requests.write`, ADR-0120). Atomowo rezerwuje na 30 minut najstarszą otwartą część eksportu dla produktu `productKey` i zwiększa numer próby (`attempt`). Gdy nie ma pracy, zwraca `data: null`. Operacja nie używa `Idempotency-Key`, ponieważ za każdym razem rezerwuje kolejną wolną część.
         */
        post: operations["claimProductDataExport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/directory/calendar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Roczny kalendarz dni wolnych firmy dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:directory.read`, ADR-0107). Zwraca posortowaną listę polskich świąt ustawowych (`STATUTORY`) oraz dni wolnych wyznaczonych przez firmę (`COMPANY_DAY_OFF`, z polem `id`) we wskazanym roku. Wymaga zgodności klienta produktu oraz aktywnego dostępu firmy (`Entitlement`). Działa pod RLS.
         */
        get: operations["getProductDirectoryCalendar"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/directory/employees": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista podstawowych danych pracowników dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:directory.read`). Zwraca wyłącznie minimalne pola identyfikacyjne, surowy harmonogram pracy (`workSchedule`) oraz efektywny harmonogram (`effectiveWorkSchedule`, uwzględniający domyślny harmonogram firmy; bez służbowego e-maila i stanowiska). Wymaga zgodności klienta produktu oraz aktywnego dostępu firmy (`Entitlement`).
         */
        get: operations["listProductDirectoryEmployees"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/directory/organization": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Podstawowe dane firmy (strefa czasowa i domyślny harmonogram) dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:directory.read`). Zwraca minimalny profil firmy (`id`, `name`, `status`, `timeZone`, `defaultWorkSchedule`, bez danych domenowych). Wymaga zgodności klienta produktu oraz aktywnego dostępu firmy (`Entitlement`). Działa pod RLS.
         */
        get: operations["getProductDirectoryOrganization"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/directory/unit-members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista członkostw pracowników w jednostkach dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:directory.read`). Zwraca członkostwa w jednostkach wraz z surowym harmonogramem pracy (`workSchedule`) oraz efektywnym harmonogramem (`effectiveWorkSchedule`, uwzględniającym domyślny harmonogram firmy). Wymaga zgodności klienta z `products.registrationClientId` oraz aktywnego dostępu firmy (`Entitlement`) do wskazanego produktu. Działa w kontekście RLS wskazanej firmy.
         */
        get: operations["listProductDirectoryUnitMembers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/directory/units": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista jednostek firmy dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:directory.read`). Zwraca płaską listę jednostek z polem `parentId`, opcjonalnie filtrowaną statusem, np. dla nazw działów w trybie wsparcia, w którym Core API nie przyjmuje tokenu operatora (ADR-0119). Wymaga zgodności klienta z `products.registrationClientId` oraz aktywnego dostępu firmy (`Entitlement`) do wskazanego produktu. Działa w kontekście RLS wskazanej firmy.
         */
        get: operations["listProductDirectoryUnits"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Kanał zdarzeń Core dla serwera produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:events.read`). Zwraca wysłane zdarzenia Core (koperta `@monorise-team/events` z numerem `sequence`) w rosnącej kolejności numerów, wyłącznie dla firm z aktywnym dostępem do produktu. Produkt zapamiętuje numer ostatnio przetworzonego zdarzenia i pyta o kolejne (`cursor`). `meta.nextCursor` to numer ostatniego zdarzenia, gdy strona jest pełna, a `null`, gdy produkt jest na bieżąco. Rozwiązanie do czasu EventBridge i SQS (ADR-0045).
         */
        get: operations["listProductEvents"];
        put?: never;
        /**
         * Publikacja zdarzeń produktu w kanale zdarzeń
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:events.publish`, ADR-0105). Klient musi należeć do produktu `productKey` (`403`). Przyjmuje 1–50 kopert `@monorise-team/events`; typ zdarzenia zaczyna się od klucza produktu (`422`), `data` ma najwyżej 16 KB, a każda firma musi mieć aktywny dostęp do produktu (`403`). Zdarzenia trafiają do `outbox_events` ze źródłem równym kluczowi produktu i są dostarczane innym produktom firmy (nigdy z powrotem do nadawcy). Zdarzenie skierowane (pole `recipients`, ADR-0128) dostają tylko jego odbiorcy: musi mieć dokładnie tych, których jego typ ma w `@monorise-team/events`, i dane zgodne ze schematem biblioteki (`422`). Ponowne wysłanie zdarzenia o tym samym `id` i tej samej treści jest bezpieczne (liczone jako duplikat); ten sam `id` z inną treścią daje `409`, dlatego operacja nie używa nagłówka `Idempotency-Key`. Zasada minimum danych: bez wynagrodzeń, danych o zdrowiu i treści poczty. Jedyny wyjątek to suma kosztów pracy co najmniej trzech osób w zdarzeniu skierowanym do FynraFinance.
         */
        post: operations["publishProductEvents"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/invoices/{organizationId}/{invoiceId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Faktura za Monorise dla serwera produktu
         * @description Endpoint maszynowy tylko dla FynraFinance (token OAuth 2.1 `client_credentials` z zakresem `core:invoices.read`, ADR-0127). Produkt pyta o fakturę ze zdarzenia `billing.invoice.created`, które samo nie niesie kwot ani numerów. Klient musi należeć do produktu `productKey`, a firma mieć aktywny dostęp do niego (`403`). `pdf.url` to krótkotrwały adres pliku (5 minut).
         */
        get: operations["getProductInvoice"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/permission-snapshot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz migawkę uprawnień konta dla produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:permissions.read`). Zwraca migawkę uprawnień zgodną ze schematem `permissionSnapshotSchema` z `@monorise-team/permissions`: aktywność produktu dla firmy i konta, wyłącznie nadania uprawnień tego produktu (nigdy `core.*`) oraz pełne drzewo jednostek firmy (łącznie z `ARCHIVED`). Dla `sub` z tokenu wsparcia (ADR-0119) zwraca uprawnienia produktu oznaczone `support`, w zakresie całej firmy i do końca zgody.
         */
        get: operations["getProductPermissionSnapshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/permissions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Zarejestruj manifest uprawnień produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:permissions.register`). Idempotentnie dodaje i aktualizuje uprawnienia produktu oraz oznacza brakujące jako wycofane (bez usuwania).
         */
        put: operations["registerProductPermissions"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/role-templates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Zarejestruj gotowe role (szablony) produktu
         * @description Endpoint maszynowy dla serwerów produktów (token OAuth 2.1 `client_credentials` z zakresem `core:permissions.register`). Idempotentnie dodaje i aktualizuje szablony ról produktu, archiwizuje brakujące i przywraca ponownie obecne.
         */
        put: operations["registerProductRoleTemplates"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/products/{productKey}/usage/{organizationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Raport zużycia zasobu firmy z produktu
         * @description Endpoint maszynowy dla serwerów produktów z plikami (token OAuth 2.1 `client_credentials` z zakresem `core:usage.report`, ADR-0121). Klient musi należeć do produktu `productKey` (`403`), a firma musi mieć teraz albo wcześniej dostęp do tego produktu (`403`). Produkt podaje całą bieżącą sumę (nie przyrost), więc raport można bezpiecznie powtórzyć. Odpowiedź to stan całej firmy: suma ostatnich raportów wszystkich produktów, limit i `state` (`OK`, `WARNING` od 80%, `EXCEEDED` od 100%). Po przekroczeniu progu Core wysyła e-mail do Ownera i osób z `core.organization.manage`, każdy próg najwyżej raz na 30 dni; licznik zeruje się poniżej 75%.
         */
        put: operations["reportProductUsage"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/role-assignments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista przypisań ról w firmie
         * @description Owner oraz konta z uprawnieniem `core.roles.assign` lub `core.roles.manage` (w dowolnym zakresie) widzą wszystkie przypisania firmy; pozostałe konta widzą wyłącznie własne przypisania.
         */
        get: operations["listRoleAssignments"];
        put?: never;
        /**
         * Nadaj rolę kontu w firmie z zakresem i opcjonalnym terminem
         * @description Przypisuje aktywną rolę (firmową albo gotowy szablon) kontu w zakresie `ORGANIZATION`, `UNIT` lub `RESOURCE`. Wymaga roli Ownera albo `core.roles.assign` obejmującego docelowy zakres oraz posiadania każdego uprawnienia roli w tym zakresie (ADR-0035).
         */
        post: operations["createRoleAssignment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/role-assignments/{assignmentId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Odbierz przypisanie roli
         * @description Usuwa przypisanie roli i podbija `authzRevision` konta (historia trafia do dziennika zdarzeń). Wymaga tych samych uprawnień co nadanie tego przypisania albo roli Ownera.
         */
        delete: operations["deleteRoleAssignment"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/roles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista ról firmy i gotowych szablonów
         * @description Zwraca stronicowaną listę ról firmy wraz z gotowymi szablonami (domyślnie bez ról zarchiwizowanych). Dostępna dla każdego aktywnego konta firmy.
         */
        get: operations["listRoles"];
        put?: never;
        /**
         * Utwórz rolę firmy lub skopiuj istniejącą rolę
         * @description Tworzy własną rolę firmy od zera albo kopiuje gotowy szablon lub istniejącą rolę firmy (`copyFromRoleId`). Wymaga uprawnienia `core.roles.manage` w zakresie całej firmy albo roli Ownera.
         */
        post: operations["createRole"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/roles/{roleId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Pobierz szczegóły roli wraz z kluczami uprawnień
         * @description Zwraca rolę firmy albo gotowy szablon roli wraz z listą jej kluczy uprawnień.
         */
        get: operations["getRole"];
        put?: never;
        post?: never;
        /**
         * Zarchiwizuj rolę firmy
         * @description Archiwizuje rolę firmy (ustawia `archivedAt`). Zwraca `409 CONFLICT`, dopóki rola ma jakiekolwiek przypisania, oraz `403` dla szablonów. Wymaga `core.roles.manage` w zakresie całej firmy albo roli Ownera.
         */
        delete: operations["archiveRole"];
        options?: never;
        head?: never;
        /**
         * Zmień nazwę, opis lub uprawnienia roli firmy
         * @description Aktualizuje aktywną rolę firmy (szablony zwracają `403`). Zmiana listy uprawnień podbija `authzRevision` wszystkich kont z przypisaną tą rolą. Wymaga `core.roles.manage` w zakresie całej firmy albo roli Ownera.
         */
        patch: operations["updateRole"];
        trace?: never;
    };
    "/core/v1/support-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Zgody na dostęp serwisowy
         * @description Zwraca stronicowaną listę zgód na dostęp serwisowy zespołu Monorise od najnowszych, także odwołanych i wygasłych (ADR-0119). Dostępne wyłącznie dla Ownera firmy. Wpisy jednej zgody zwraca `GET /audit-log` z filtrem `supportAccessGrantId`.
         */
        get: operations["listSupportAccessGrants"];
        put?: never;
        /**
         * Udziel zespołowi Monorise dostępu serwisowego
         * @description Daje zespołowi Monorise czasowy wgląd w wybrane aplikacje firmy, tylko do odczytu (ADR-0119). Dostępne wyłącznie dla Ownera firmy (`403` dla pozostałych, także z `core.organization.manage`). Dostęp trwa od 1 do 168 godzin (domyślnie 48) i dotyczy tylko aplikacji, do których firma ma teraz dostęp. Zapisuje wpis `support_access.granted` w dzienniku i wysyła Ownerowi e-mail. Powodu nie ma w dzienniku ani w e-mailu.
         */
        post: operations["createSupportAccessGrant"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/support-access/{grantId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Odwołaj dostęp serwisowy
         * @description Odwołuje działającą zgodę na dostęp serwisowy (ADR-0119). Zgoda zostaje na liście ze stanem `REVOKED`, a w dzienniku powstaje wpis `support_access.revoked`. Dostępne wyłącznie dla Ownera firmy. Zgody odwołanej albo wygasłej nie da się odwołać (`409 CONFLICT`).
         */
        delete: operations["revokeSupportAccessGrant"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/units": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista jednostek organizacyjnych firmy
         * @description Zwraca stronicowaną, płaską listę jednostek organizacyjnych z polem `parentId`, opcjonalnie filtrowaną statusem.
         */
        get: operations["listUnits"];
        put?: never;
        /**
         * Utwórz jednostkę organizacyjną
         * @description Dodaje oddział, dział lub zespół do drzewa struktury firmy (ADR-0032). Wymaga uprawnienia `core.structure.manage` na jednostce nadrzędnej (albo w zakresie całej firmy dla jednostki głównej) lub roli Ownera.
         */
        post: operations["createUnit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/units/{unitId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Zmień jednostkę organizacyjną
         * @description Zmienia nazwę, przenosi jednostkę w drzewie (z kontrolą cykli) albo zmienia jej status (archiwizacja tylko bez aktywnych jednostek podrzędnych). Wymaga uprawnienia `core.structure.manage` na jednostce oraz — przy przenoszeniu — również na nowej jednostce nadrzędnej (lub całej firmie).
         */
        patch: operations["updateUnit"];
        trace?: never;
    };
    "/core/v1/units/{unitId}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Lista członków jednostki organizacyjnej
         * @description Zwraca stronicowaną listę pracowników przypisanych do wskazanej jednostki organizacyjnej wraz z ich rolą.
         */
        get: operations["listUnitMembers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/v1/units/{unitId}/members/{employeeId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Przypisz pracownika do jednostki lub zmień jego rolę
         * @description Operacja idempotentna: przypisuje pracownika do jednostki albo aktualizuje jego rolę (`MEMBER`/`LEADER`). Wymaga uprawnienia `core.structure.manage` na wskazanej jednostce albo roli Ownera.
         */
        put: operations["putUnitMember"];
        post?: never;
        /**
         * Usuń pracownika z jednostki organizacyjnej
         * @description Usuwa przypisanie pracownika do wskazanej jednostki. Wymaga uprawnienia `core.structure.manage` na tej jednostce albo roli Ownera.
         */
        delete: operations["deleteUnitMember"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        AccountStatus: "INVITED" | "ACTIVE" | "DEACTIVATED";
        AnonymizeEmployee: {
            /** @description Imię i nazwisko osoby wpisane przez zlecającego (wielkość liter i odstępy bez znaczenia). */
            confirmName: string;
        };
        ApiErrorBody: {
            code: components["schemas"]["ErrorCode"];
            details: components["schemas"]["ApiErrorDetail"][];
            message: string;
        };
        ApiErrorDetail: {
            field?: string;
            message: string;
        };
        ApiErrorResponse: {
            data: null;
            error: components["schemas"]["ApiErrorBody"];
            meta: components["schemas"]["ApiMeta"];
        };
        ApiListMeta: {
            nextCursor: string | null;
            requestId: string;
        };
        ApiMeta: {
            requestId: string;
        };
        AppAccess: {
            /** Format: uuid */
            accountId: string;
            createdAt: string;
            /** Format: uuid */
            grantedByAccountId: string;
            /** Format: uuid */
            id: string;
            product: components["schemas"]["ProductKey"];
            revokedAt: string | null;
            status: components["schemas"]["AppAccessStatus"];
        };
        AppAccessList: components["schemas"]["AppAccess"][];
        AppAccessListResponse: {
            data: components["schemas"]["AppAccessList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        AppAccessResponse: {
            data: components["schemas"]["AppAccess"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        AppAccessStatus: "ACTIVE" | "REVOKED";
        /** @enum {string} */
        AuditActorType: "ACCOUNT" | "OPERATOR" | "SYSTEM" | "PRODUCT";
        AuditLogEntry: {
            action: string;
            actionLabel: string;
            actorAccountId: string | null;
            actorDisplayName: string | null;
            actorType: components["schemas"]["AuditActorType"];
            createdAt: string;
            /** Format: uuid */
            id: string;
            ipAddress: string | null;
            metadata: {
                [key: string]: unknown;
            };
            product: components["schemas"]["ProductKey"] | null;
            productName: string | null;
            requestId: string | null;
            resourceId: string;
            resourceType: string;
            supportAccessGrantId: string | null;
            userAgent: string | null;
        };
        AuditLogEntryList: components["schemas"]["AuditLogEntry"][];
        AuditLogEntryListResponse: {
            data: components["schemas"]["AuditLogEntryList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        BillingProfile: {
            addressLine1: string;
            addressLine2: string | null;
            city: string;
            countryCode: string;
            invoiceEmail: string;
            legalName: string;
            postalCode: string;
            taxId: string;
            /** Format: date-time */
            updatedAt: string;
        };
        BillingProfileResponse: {
            data: components["schemas"]["BillingProfileResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        BillingProfileResult: components["schemas"]["BillingProfile"] | null;
        /** Format: date */
        CalendarDate: string;
        CalendarDay: {
            date: components["schemas"]["CalendarDate"];
            /** Format: uuid */
            id?: string;
            kind: components["schemas"]["CalendarDayKind"];
            name: string;
        };
        /** @enum {string} */
        CalendarDayKind: "STATUTORY" | "COMPANY_DAY_OFF";
        CalendarYear: number;
        ClaimDataDeletionResponse: {
            data: components["schemas"]["ClaimDataDeletionResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ClaimDataDeletionResult: {
            attempt: number;
            /** Format: date-time */
            leaseUntil: string;
            /** Format: uuid */
            organizationId: string;
            /** Format: uuid */
            requestId: string;
        } | null;
        ClaimDataExportResponse: {
            data: components["schemas"]["ClaimDataExportResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ClaimDataExportResult: components["schemas"]["ClaimedDataExport"] | null;
        ClaimedDataExport: {
            attempt: number;
            /** Format: uuid */
            exportId: string;
            /** Format: date-time */
            leaseUntil: string;
            /** Format: uuid */
            organizationId: string;
            organizationName: string;
        };
        CompleteDataExportPart: {
            attempt: number;
        };
        CompleteDataRequest: {
            retention: {
                /** @enum {string} */
                reason: "EMPLOYEE_FILES" | "WORKING_TIME_RECORDS" | "ACCOUNTING_DOCUMENTS";
                /**
                 * Format: date
                 * @description Ostatni dzień przechowywania (RRRR-MM-DD). Potem produkt sam usuwa te dane.
                 */
                until: string;
            } | null;
        };
        CompletedDataExportPart: {
            /** Format: date-time */
            completedAt: string;
        };
        CompletedDataExportPartResponse: {
            data: components["schemas"]["CompletedDataExportPart"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        CopyRole: {
            /** Format: uuid */
            copyFromRoleId: string;
            description?: string | null;
            name?: string;
        };
        CreateAppAccess: {
            /** Format: uuid */
            accountId: string;
            product: components["schemas"]["ProductKey"];
        };
        CreateDataExportFile: {
            attempt: number;
            sizeBytes: number;
        };
        CreateEmployee: {
            firstName: string;
            jobTitle?: string;
            lastName: string;
            /** Format: email */
            workEmail?: string;
        };
        CreateInvitation: {
            apps?: components["schemas"]["ProductKey"][];
            /** Format: email */
            email: string;
            /** Format: uuid */
            employeeId?: string;
            firstName?: string;
            lastName?: string;
            roleAssignments?: {
                /** Format: uuid */
                roleId: string;
                scopeId?: string | null;
                /** @enum {string} */
                scopeType: "ORGANIZATION" | "UNIT";
            }[];
            unitIds?: string[];
            workSchedule?: components["schemas"]["WorkSchedule"] | null;
        };
        CreateNotification: {
            actionUrl?: string | null;
            body: string;
            category: components["schemas"]["NotificationCategoryKey"];
            push?: {
                body: string;
                path: string;
            };
            /** Format: uuid */
            recipientAccountId: string;
            title: string;
        };
        CreateOrganizationDayOff: {
            date: components["schemas"]["CalendarDate"];
            name: string;
        };
        CreateOrganizationDomain: {
            domain: components["schemas"]["DomainName"];
        };
        CreateProductAuditEntry: {
            action: string;
            actorAccountId?: string | null;
            /** @default {} */
            metadata: {
                [key: string]: unknown;
            };
            resourceId: string;
            resourceType: string;
        };
        CreateProductResourceRole: {
            /** Format: uuid */
            accountId: string;
            /** Format: uuid */
            actorAccountId: string;
            resourceId: components["schemas"]["ResourceRoleId"];
            roleKey: string;
            /** Format: date-time */
            validUntil?: string;
        };
        CreateRole: components["schemas"]["CreateRoleFromScratch"] | components["schemas"]["CopyRole"];
        CreateRoleAssignment: {
            /** Format: uuid */
            accountId: string;
            /** Format: uuid */
            roleId: string;
            scopeId?: string | null;
            scopeType: components["schemas"]["ScopeType"];
            validFrom?: string | null;
            validUntil?: string | null;
        };
        CreateRoleFromScratch: {
            description?: string | null;
            name: string;
            permissions: string[];
            product: components["schemas"]["ProductKey"] | null;
        };
        CreateSupportAccessGrant: {
            /** @default 48 */
            durationHours: number;
            products: components["schemas"]["ProductKey"][];
            reason?: string;
        };
        CreateUnit: {
            name: string;
            parentId?: string | null;
            type: components["schemas"]["UnitType"];
        };
        DataExport: {
            /** Format: date-time */
            createdAt: string;
            expiresAt: string | null;
            /** Format: uuid */
            id: string;
            parts: components["schemas"]["DataExportPart"][];
            readyAt: string | null;
            status: components["schemas"]["DataExportStatus"];
        };
        DataExportDownload: {
            /** Format: date-time */
            expiresAt: string;
            /** Format: uri */
            url: string;
        };
        DataExportDownloadResponse: {
            data: components["schemas"]["DataExportDownload"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        DataExportFile: {
            /** Format: uuid */
            id: string;
            name: string;
            sizeBytes: number;
        };
        DataExportFileUpload: {
            /** Format: date-time */
            expiresAt: string;
            /** Format: uuid */
            id: string;
            uploadHeaders: {
                [key: string]: string;
            };
            /** Format: uri */
            uploadUrl: string;
        };
        DataExportFileUploadResponse: {
            data: components["schemas"]["DataExportFileUpload"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        DataExportList: components["schemas"]["DataExport"][];
        DataExportListResponse: {
            data: components["schemas"]["DataExportList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        DataExportPart: {
            completedAt: string | null;
            files: components["schemas"]["DataExportFile"][];
            name: string;
            product: components["schemas"]["ProductKey"] | null;
        };
        DataExportResponse: {
            data: components["schemas"]["DataExport"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        DataExportStatus: "PREPARING" | "PARTIAL" | "READY" | "EXPIRED";
        DataRequest: {
            completedAt: string | null;
            /** Format: date-time */
            createdAt: string;
            employeeId: string | null;
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "PERSON_ANONYMIZATION" | "ORGANIZATION_DELETION";
            products: {
                completedAt: string | null;
                name: string;
                product: components["schemas"]["ProductKey"];
                retention: {
                    /** @enum {string} */
                    reason: "EMPLOYEE_FILES" | "WORKING_TIME_RECORDS" | "ACCOUNTING_DOCUMENTS";
                    /**
                     * Format: date
                     * @description Ostatni dzień przechowywania (RRRR-MM-DD). Potem produkt sam usuwa te dane.
                     */
                    until: string;
                } | null;
                /** @enum {string} */
                status: "PENDING" | "COMPLETED";
            }[];
            /** @enum {string} */
            status: "PENDING" | "COMPLETED";
        };
        DataRequestList: components["schemas"]["DataRequest"][];
        DataRequestListResponse: {
            data: components["schemas"]["DataRequestList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        DataRequestResponse: {
            data: components["schemas"]["DataRequest"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        DirectoryCalendar: {
            days: components["schemas"]["CalendarDay"][];
            year: components["schemas"]["CalendarYear"];
        };
        DirectoryCalendarResponse: {
            data: components["schemas"]["DirectoryCalendar"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        DirectoryEmployee: {
            accountId: string | null;
            effectiveWorkSchedule: components["schemas"]["WorkSchedule"] | null;
            firstName: string;
            /** Format: uuid */
            id: string;
            lastName: string;
            status: components["schemas"]["EmployeeStatus"];
            workSchedule: components["schemas"]["WorkSchedule"] | null;
        };
        DirectoryEmployeeList: components["schemas"]["DirectoryEmployee"][];
        DirectoryEmployeeListResponse: {
            data: components["schemas"]["DirectoryEmployeeList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        DirectoryOrganization: {
            defaultWorkSchedule: components["schemas"]["WorkSchedule"] | null;
            /** Format: uuid */
            id: string;
            name: string;
            status: components["schemas"]["OrganizationStatus"];
            timeZone: components["schemas"]["TimeZone"];
        };
        DirectoryOrganizationResponse: {
            data: components["schemas"]["DirectoryOrganization"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        DirectoryUnit: {
            /** Format: uuid */
            id: string;
            name: string;
            parentId: string | null;
            status: components["schemas"]["UnitStatus"];
            type: components["schemas"]["UnitType"];
        };
        DirectoryUnitList: components["schemas"]["DirectoryUnit"][];
        DirectoryUnitListResponse: {
            data: components["schemas"]["DirectoryUnitList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        DirectoryUnitMember: {
            accountId: string | null;
            effectiveWorkSchedule: components["schemas"]["WorkSchedule"] | null;
            /** Format: uuid */
            employeeId: string;
            role: components["schemas"]["UnitMembershipRole"];
            /** Format: uuid */
            unitId: string;
            workSchedule: components["schemas"]["WorkSchedule"] | null;
        };
        DirectoryUnitMemberList: components["schemas"]["DirectoryUnitMember"][];
        DirectoryUnitMemberListResponse: {
            data: components["schemas"]["DirectoryUnitMemberList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        DomainName: string;
        /** @enum {string} */
        DomainStatus: "PENDING" | "VERIFIED" | "FAILED" | "REVOKED";
        Employee: {
            accountId: string | null;
            accountStatus: components["schemas"]["AccountStatus"] | null;
            firstName: string;
            /** Format: uuid */
            id: string;
            jobTitle: string | null;
            lastName: string;
            mfa?: {
                enabled: boolean;
                required: boolean;
            } | null;
            status: components["schemas"]["EmployeeStatus"];
            workEmail: string | null;
            workSchedule: components["schemas"]["WorkSchedule"] | null;
        };
        EmployeeList: components["schemas"]["Employee"][];
        EmployeeListResponse: {
            data: components["schemas"]["EmployeeList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        EmployeeResponse: {
            data: components["schemas"]["Employee"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        EmployeeStatus: "ACTIVE" | "FORMER" | "ANONYMIZED";
        Entitlement: {
            createdAt: string;
            endsAt: string | null;
            /** Format: uuid */
            id: string;
            isActive: boolean;
            planId: string | null;
            product: components["schemas"]["ProductKey"];
            sourceType: components["schemas"]["EntitlementSourceType"];
            startsAt: string;
            status: components["schemas"]["EntitlementStatus"];
            suspendedReason: components["schemas"]["EntitlementSuspendedReason"] | null;
            updatedAt: string;
        };
        EntitlementList: components["schemas"]["Entitlement"][];
        EntitlementListResponse: {
            data: components["schemas"]["EntitlementList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        /** @enum {string} */
        EntitlementSourceType: "CONTRACT" | "SUBSCRIPTION" | "TRIAL" | "MANUAL" | "OFFER" | "PACKAGE";
        /** @enum {string} */
        EntitlementStatus: "ACTIVE" | "SUSPENDED" | "ENDED";
        /** @enum {string} */
        EntitlementSuspendedReason: "OVERDUE";
        /** @enum {string} */
        ErrorCode: "UNAUTHENTICATED" | "PERMISSION_DENIED" | "NOT_FOUND" | "VALIDATION_FAILED" | "RATE_LIMITED" | "CONFLICT" | "EMAIL_DOMAIN_NOT_ALLOWED" | "ORGANIZATION_EXISTS" | "ORGANIZATION_NOT_ACTIVE" | "ACCOUNT_DEACTIVATED" | "APP_ACCESS_REQUIRED" | "INTERNAL_ERROR";
        GrantScope: {
            /** @constant */
            type: "ORGANIZATION";
        } | {
            /** @constant */
            type: "UNIT";
            /** Format: uuid */
            unitId: string;
        } | {
            resourceId: string;
            /** @constant */
            type: "RESOURCE";
        };
        Health: {
            /** @constant */
            status: "ok";
        };
        HealthResponse: {
            data: components["schemas"]["Health"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        HrCreateEmployee: {
            firstName: string;
            jobTitle?: string | null;
            lastName: string;
            /** Format: email */
            workEmail?: string;
            workSchedule?: components["schemas"]["WorkSchedule"] | null;
        };
        HrUpdateEmployee: {
            firstName?: string;
            jobTitle?: string | null;
            lastName?: string;
            /** @enum {string} */
            status?: "ACTIVE" | "FORMER";
            workSchedule?: components["schemas"]["WorkSchedule"] | null;
        };
        Invitation: {
            acceptedAt: string | null;
            /** Format: uuid */
            accountId: string;
            createdAt: string;
            delivery: components["schemas"]["InvitationDelivery"];
            email: string;
            /** Format: uuid */
            employeeId: string;
            expiresAt: string;
            /** Format: uuid */
            id: string;
            invitedByAccountId: string | null;
            status: components["schemas"]["InvitationStatus"];
            updatedAt: string;
        };
        InvitationDelivery: {
            attempts: number;
            lastAttemptAt: string | null;
            sentAt: string | null;
            status: components["schemas"]["MailDeliveryStatus"] | null;
        };
        InvitationList: components["schemas"]["Invitation"][];
        InvitationListResponse: {
            data: components["schemas"]["InvitationList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        InvitationResponse: {
            data: components["schemas"]["Invitation"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        InvitationStatus: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
        Invoice: {
            amountDueMinor: number;
            bankAccount: string | null;
            buyer: {
                name: string;
                taxId: string;
            };
            correctionReason: string | null;
            corrects: {
                invoiceId: string | null;
                ksefNumber: string | null;
                number: string;
            }[];
            /** Format: date-time */
            createdAt: string;
            currency: string;
            dueDate: string | null;
            grossMinor: number;
            /** Format: uuid */
            id: string;
            /** Format: date */
            issueDate: string;
            /** @enum {string} */
            kind: "INVOICE" | "CORRECTION";
            ksefNumber: string;
            netMinor: number;
            number: string;
            paidDate: string | null;
            /** @enum {string} */
            paymentStatus: "DUE" | "OVERDUE" | "PAID" | "NOTHING_DUE";
            periodFrom: string | null;
            periodTo: string | null;
            seller: {
                name: string;
                taxId: string;
            };
            vatLines: {
                netMinor: number;
                vatMinor: number;
                /** @enum {string} */
                vatRate: "0" | "5" | "8" | "23" | "zw" | "np" | "oo";
            }[];
            vatMinor: number;
            /** Format: uri */
            verificationUrl: string;
        };
        InvoiceFileDownload: {
            /** Format: date-time */
            expiresAt: string;
            /** Format: uri */
            url: string;
        };
        InvoiceFileDownloadResponse: {
            data: components["schemas"]["InvoiceFileDownload"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        InvoiceList: components["schemas"]["Invoice"][];
        InvoiceListResponse: {
            data: components["schemas"]["InvoiceList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        InvoiceResponse: {
            data: components["schemas"]["Invoice"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        MailDeliveryStatus: "PENDING" | "SENT" | "FAILED" | "CANCELLED";
        Me: {
            account: {
                email: string;
                /** Format: uuid */
                id: string;
                isOwner: boolean;
                status: components["schemas"]["AccountStatus"];
            };
            apps: {
                portal: boolean;
                products: string[];
            };
            employee: {
                accountId: string | null;
                accountStatus: components["schemas"]["AccountStatus"] | null;
                effectiveWorkSchedule: components["schemas"]["WorkSchedule"] | null;
                firstName: string;
                /** Format: uuid */
                id: string;
                jobTitle: string | null;
                lastName: string;
                mfa?: {
                    enabled: boolean;
                    required: boolean;
                } | null;
                status: components["schemas"]["EmployeeStatus"];
                workEmail: string | null;
                workSchedule: components["schemas"]["WorkSchedule"] | null;
            };
            organization: {
                defaultWorkSchedule: components["schemas"]["WorkSchedule"] | null;
                /** Format: uuid */
                id: string;
                name: string;
                status: components["schemas"]["OrganizationStatus"];
                timeZone: components["schemas"]["TimeZone"];
            };
        };
        MeResponse: {
            data: components["schemas"]["Me"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        NotificationCategoryKey: "security" | "account" | "billing" | "timotime.reminders" | "timotime.reports" | "kivotasks.assignments" | "kivotasks.mentions" | "kivotasks.comments" | "kivotasks.deadlines" | "kivotasks.sla" | "avenmail.alerts" | "hirahr.leave" | "fynrafinance.expenses" | "fynrafinance.budgets";
        /** @enum {string} */
        NotificationMailChannel: "login" | "notifications";
        NotificationPreference: {
            category: components["schemas"]["NotificationCategoryKey"];
            channel: components["schemas"]["NotificationMailChannel"];
            description: string;
            enabled: boolean;
            name: string;
            optional: boolean;
            product: components["schemas"]["ProductKey"] | null;
            pushEnabled: boolean | null;
        };
        NotificationPreferenceList: components["schemas"]["NotificationPreference"][];
        NotificationPreferenceListResponse: {
            data: components["schemas"]["NotificationPreferenceList"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        NotificationPreferenceResponse: {
            data: components["schemas"]["NotificationPreference"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        NotificationResult: {
            /** Format: uuid */
            id: string;
            skipReason: components["schemas"]["NotificationSkipReason"] | null;
            status: components["schemas"]["NotificationStatus"];
        };
        NotificationResultResponse: {
            data: components["schemas"]["NotificationResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        NotificationSkipReason: "PREFERENCE_OFF" | "NO_ACCESS";
        /** @enum {string} */
        NotificationStatus: "QUEUED" | "SENT" | "SKIPPED" | "FAILED";
        OpenApiDocument: {
            info: {
                title: string;
                version: string;
            } & {
                [key: string]: unknown;
            };
            openapi: string;
            paths: {
                [key: string]: unknown;
            };
        } & {
            [key: string]: unknown;
        };
        Organization: {
            createdAt: string;
            defaultWorkSchedule: components["schemas"]["WorkSchedule"] | null;
            deletionScheduledAt: string | null;
            domains: components["schemas"]["OrganizationDomain"][];
            /** Format: uuid */
            id: string;
            mfaRequiredForAll: boolean;
            name: string;
            status: components["schemas"]["OrganizationStatus"];
            timeZone: components["schemas"]["TimeZone"];
        };
        OrganizationCalendar: {
            days: components["schemas"]["CalendarDay"][];
            weekendHolidays: components["schemas"]["WeekendHoliday"][];
            year: components["schemas"]["CalendarYear"];
        };
        OrganizationCalendarResponse: {
            data: components["schemas"]["OrganizationCalendar"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        OrganizationDayOff: {
            createdAt: string;
            createdByAccountId: string | null;
            date: components["schemas"]["CalendarDate"];
            /** Format: uuid */
            id: string;
            name: string;
        };
        OrganizationDayOffResponse: {
            data: components["schemas"]["OrganizationDayOff"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        OrganizationDomain: {
            domain: string;
            /** Format: uuid */
            id: string;
            isPrimary: boolean;
            lastCheckedAt: string | null;
            status: components["schemas"]["DomainStatus"];
            verificationTxtName: string | null;
            verificationTxtValue: string | null;
            verifiedAt: string | null;
        };
        OrganizationDomainResponse: {
            data: components["schemas"]["OrganizationDomain"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        OrganizationOwner: {
            /** Format: uuid */
            ownerAccountId: string;
        };
        OrganizationOwnerResponse: {
            data: components["schemas"]["OrganizationOwner"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        OrganizationResponse: {
            data: components["schemas"]["Organization"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        OrganizationStatus: "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED" | "OFFBOARDING" | "DELETED";
        OrganizationUsageList: {
            limit: number;
            /** @enum {string} */
            limitKey: "storage.bytes";
            products: {
                /** Format: date-time */
                measuredAt: string;
                name: string;
                product: components["schemas"]["ProductKey"];
                used: number;
            }[];
            /** @enum {string} */
            state: "OK" | "WARNING" | "EXCEEDED";
            used: number;
        }[];
        OrganizationUsageListResponse: {
            data: components["schemas"]["OrganizationUsageList"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        Permission: {
            deprecated: boolean;
            description: string;
            key: string;
            product: string | null;
        };
        PermissionGrant: {
            permission: string;
            scope: components["schemas"]["GrantScope"];
            validFrom?: string | null;
            validUntil?: string | null;
        };
        PermissionList: components["schemas"]["Permission"][];
        PermissionListResponse: {
            data: components["schemas"]["PermissionList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        PermissionManifestEntry: {
            description: string;
            key: string;
            /** @description Osoba z tym uprawnieniem (w dowolnym zakresie) musi mieć MFA (ADR-0117). Domyślnie `false`. */
            mfa?: boolean;
            /** @description Operator Monorise dostaje to uprawnienie w trybie wsparcia (ADR-0119). Tylko odczyt danych, które nie są wrażliwe, więc nie łączy się z `mfa`. Domyślnie `false`. */
            support?: boolean;
        };
        PermissionSnapshot: {
            /** Format: uuid */
            accountId: string;
            authzRevision: number;
            grants: components["schemas"]["PermissionGrant"][];
            isOwner: boolean;
            /** Format: uuid */
            organizationId: string;
            products: components["schemas"]["ProductKey"][];
            units: components["schemas"]["SnapshotUnit"][];
        };
        PermissionSnapshotResponse: {
            data: components["schemas"]["PermissionSnapshot"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ProductAuditLogResult: {
            createdAt: string;
            /** Format: uuid */
            id: string;
        };
        ProductAuditLogResultResponse: {
            data: components["schemas"]["ProductAuditLogResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ProductEventList: {
            data: {
                [key: string]: unknown;
            };
            /** Format: uuid */
            id: string;
            occurredAt: string;
            /** Format: uuid */
            organizationId: string;
            resourceId: string;
            resourceType: string;
            resourceVersion: number;
            sequence: string;
            source: string;
            type: string;
            version: number;
        }[];
        ProductEventListResponse: {
            data: components["schemas"]["ProductEventList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        ProductInvoice: {
            amountDueMinor: number;
            bankAccount: string | null;
            buyer: {
                name: string;
                taxId: string;
            };
            correctionReason: string | null;
            corrects: {
                invoiceId: string | null;
                ksefNumber: string | null;
                number: string;
            }[];
            /** Format: date-time */
            createdAt: string;
            currency: string;
            dueDate: string | null;
            grossMinor: number;
            /** Format: uuid */
            id: string;
            /** Format: date */
            issueDate: string;
            /** @enum {string} */
            kind: "INVOICE" | "CORRECTION";
            ksefNumber: string;
            netMinor: number;
            number: string;
            paidDate: string | null;
            /** @enum {string} */
            paymentStatus: "DUE" | "OVERDUE" | "PAID" | "NOTHING_DUE";
            pdf: components["schemas"]["InvoiceFileDownload"];
            periodFrom: string | null;
            periodTo: string | null;
            seller: {
                name: string;
                taxId: string;
            };
            vatLines: {
                netMinor: number;
                vatMinor: number;
                /** @enum {string} */
                vatRate: "0" | "5" | "8" | "23" | "zw" | "np" | "oo";
            }[];
            vatMinor: number;
            /** Format: uri */
            verificationUrl: string;
        };
        ProductInvoiceResponse: {
            data: components["schemas"]["ProductInvoice"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ProductKey: string;
        ProductResourceRole: {
            /** Format: uuid */
            accountId: string;
            createdAt: string;
            /** Format: uuid */
            grantedByAccountId: string;
            /** Format: uuid */
            id: string;
            resourceId: components["schemas"]["ResourceRoleId"];
            roleKey: string;
            validUntil: string | null;
        };
        ProductResourceRoleList: components["schemas"]["ProductResourceRole"][];
        ProductResourceRoleListResponse: {
            data: components["schemas"]["ProductResourceRoleList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        ProductResourceRoleResponse: {
            data: components["schemas"]["ProductResourceRole"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        PublishProductEventsRequest: {
            events: {
                data: {
                    [key: string]: unknown;
                };
                /** Format: uuid */
                id: string;
                /** Format: date-time */
                occurredAt: string;
                /** Format: uuid */
                organizationId: string;
                recipients?: string[];
                resourceId: string;
                resourceType: string;
                resourceVersion: number;
                type: string;
                version: number;
            }[];
        };
        PublishProductEventsResult: {
            accepted: number;
            duplicates: number;
        };
        PublishProductEventsResultResponse: {
            data: components["schemas"]["PublishProductEventsResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        PushDevice: {
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            lastSeenAt: string;
            /** @enum {string} */
            platform: "IOS" | "ANDROID";
        };
        PushDeviceResponse: {
            data: components["schemas"]["PushDevice"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        PutUnitMember: {
            role: components["schemas"]["UnitMembershipRole"];
        };
        RegisterPermissionsRequest: components["schemas"]["PermissionManifestEntry"][];
        RegisterPermissionsResponse: {
            data: components["schemas"]["RegisterPermissionsResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        RegisterPermissionsResult: {
            added: string[];
            deprecated: string[];
            restored: string[];
            unchanged: number;
            updated: string[];
        };
        RegisterPushDevice: {
            /** @enum {string} */
            platform: "IOS" | "ANDROID";
            token: string;
        };
        RegisterRoleTemplatesRequest: components["schemas"]["RoleTemplateManifestEntry"][];
        RegisterRoleTemplatesResponse: {
            data: components["schemas"]["RegisterRoleTemplatesResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        RegisterRoleTemplatesResult: {
            added: string[];
            archived: string[];
            restored: string[];
            unchanged: number;
            updated: string[];
        };
        ReportUsage: {
            /** @enum {string} */
            limitKey: "storage.bytes";
            used: number;
        };
        ResourceRoleId: string;
        Role: {
            archivedAt: string | null;
            copiedFromRoleId: string | null;
            createdAt: string;
            description: string | null;
            /** Format: uuid */
            id: string;
            isTemplate: boolean;
            key: string | null;
            name: string;
            permissions: string[];
            product: string | null;
            updatedAt: string;
        };
        RoleAssignment: {
            /** Format: uuid */
            accountId: string;
            createdAt: string;
            /** Format: uuid */
            grantedByAccountId: string;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            roleId: string;
            scopeId: string | null;
            scopeType: components["schemas"]["ScopeType"];
            validFrom: string | null;
            validUntil: string | null;
        };
        RoleAssignmentList: components["schemas"]["RoleAssignment"][];
        RoleAssignmentListResponse: {
            data: components["schemas"]["RoleAssignmentList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        RoleAssignmentResponse: {
            data: components["schemas"]["RoleAssignment"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        RoleList: components["schemas"]["Role"][];
        RoleListResponse: {
            data: components["schemas"]["RoleList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        RoleResponse: {
            data: components["schemas"]["Role"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        RoleTemplateKey: string;
        RoleTemplateManifestEntry: {
            description?: string | null;
            key: components["schemas"]["RoleTemplateKey"];
            name: string;
            permissions: string[];
        };
        /** @enum {string} */
        ScopeType: "ORGANIZATION" | "UNIT" | "RESOURCE";
        SetOrganizationMfaRequirement: {
            /** @description `true`: każda osoba w firmie musi mieć drugi składnik logowania. */
            requiredForAll: boolean;
        };
        SnapshotUnit: {
            /** Format: uuid */
            id: string;
            parentId: string | null;
        };
        SupportAccessGrant: {
            emergency: {
                approvedBy: string;
                requestedBy: string;
            } | null;
            /** Format: date-time */
            expiresAt: string;
            grantedBy: {
                /** Format: uuid */
                accountId: string;
                name: string | null;
            } | null;
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "CONSENT" | "EMERGENCY";
            products: {
                key: components["schemas"]["ProductKey"];
                name: string;
            }[];
            reason: string | null;
            revokedAt: string | null;
            revokedBy: {
                /** Format: uuid */
                accountId: string;
                name: string | null;
            } | null;
            revokedByOperator: string | null;
            /** Format: date-time */
            startsAt: string;
            /** @enum {string} */
            status: "ACTIVE" | "REVOKED" | "EXPIRED";
        };
        SupportAccessGrantList: components["schemas"]["SupportAccessGrant"][];
        SupportAccessGrantListResponse: {
            data: components["schemas"]["SupportAccessGrantList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        SupportAccessGrantResponse: {
            data: components["schemas"]["SupportAccessGrant"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        TimeZone: string;
        TransferOrganizationOwner: {
            /** Format: uuid */
            accountId: string;
        };
        Unit: {
            createdAt: string;
            /** Format: uuid */
            id: string;
            name: string;
            parentId: string | null;
            status: components["schemas"]["UnitStatus"];
            type: components["schemas"]["UnitType"];
            updatedAt: string;
        };
        UnitList: components["schemas"]["Unit"][];
        UnitListResponse: {
            data: components["schemas"]["UnitList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        UnitMember: {
            employee: components["schemas"]["Employee"];
            /** Format: uuid */
            employeeId: string;
            joinedAt: string;
            role: components["schemas"]["UnitMembershipRole"];
            /** Format: uuid */
            unitId: string;
        };
        UnitMemberList: components["schemas"]["UnitMember"][];
        UnitMemberListResponse: {
            data: components["schemas"]["UnitMemberList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        UnitMemberResponse: {
            data: components["schemas"]["UnitMember"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        UnitMembershipRole: "MEMBER" | "LEADER";
        UnitResponse: {
            data: components["schemas"]["Unit"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        UnitStatus: "ACTIVE" | "ARCHIVED";
        /** @enum {string} */
        UnitType: "BRANCH" | "DEPARTMENT" | "TEAM";
        UnsubscribeNotificationResponse: {
            data: components["schemas"]["UnsubscribeNotificationResult"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        UnsubscribeNotificationResult: {
            category: components["schemas"]["NotificationCategoryKey"];
            /** @constant */
            enabled: false;
        };
        UpdateBillingProfile: {
            addressLine1: string;
            addressLine2: string | null;
            city: string;
            countryCode: string;
            /** Format: email */
            invoiceEmail: string;
            legalName: string;
            postalCode: string;
            taxId: string;
        };
        UpdatedBillingProfileResponse: {
            data: components["schemas"]["BillingProfile"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        UpdateEmployee: {
            firstName?: string;
            jobTitle?: string | null;
            lastName?: string;
            workEmail?: string | null;
            workSchedule?: components["schemas"]["WorkSchedule"] | null;
        };
        UpdateNotificationPreference: {
            enabled?: boolean;
            pushEnabled?: boolean;
        };
        UpdateOrganization: {
            defaultWorkSchedule?: components["schemas"]["WorkSchedule"] | null;
            name?: string;
            timeZone?: components["schemas"]["TimeZone"];
        };
        UpdateRole: {
            description?: string | null;
            name?: string;
            permissions?: string[];
        };
        UpdateUnit: {
            name?: string;
            parentId?: string | null;
            status?: components["schemas"]["UnitStatus"];
        };
        UsageStatus: {
            limit: number;
            /** @enum {string} */
            limitKey: "storage.bytes";
            /** @enum {string} */
            state: "OK" | "WARNING" | "EXCEEDED";
            used: number;
        };
        UsageStatusResponse: {
            data: components["schemas"]["UsageStatus"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        VerifyOrganizationDomain: {
            trustLocally?: boolean;
        };
        WeekendHoliday: {
            date: components["schemas"]["CalendarDate"];
            name: string;
        };
        WorkSchedule: {
            1?: number;
            2?: number;
            3?: number;
            4?: number;
            5?: number;
            6?: number;
            7?: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listAppAccess: {
        parameters: {
            query?: {
                /** @description Opcjonalny filtr po identyfikatorze konta (UUID v7). */
                accountId?: string;
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Czy uwzględnić wyłączone dostępy (`REVOKED`) — domyślnie `false`. */
                includeRevoked?: boolean;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr po kluczu produktu (np. `timotime`). */
                product?: components["schemas"]["ProductKey"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy dostępów kont do aplikacji. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AppAccessListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    grantAppAccess: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Identyfikator konta i klucz produktu. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateAppAccess"];
            };
        };
        responses: {
            /** @description Utworzony wpis dostępu konta do aplikacji. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AppAccessResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    revokeAppAccess: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator wpisu dostępu konta do aplikacji (UUID v7). */
                appAccessId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dostęp konta do aplikacji został wyłączony. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listAuditLog: {
        parameters: {
            query?: {
                /** @description Opcjonalny filtr po nazwie akcji (dokładne dopasowanie, np. `role.assigned`). */
                action?: string;
                /** @description Opcjonalny filtr po identyfikatorze konta aktora (UUID v7). */
                actorAccountId?: string;
                /** @description Opcjonalny filtr po typie aktora (`ACCOUNT`, `OPERATOR`, `SYSTEM` albo `PRODUCT`). */
                actorType?: components["schemas"]["AuditActorType"];
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Dolna granica czasu zdarzenia w formacie ISO 8601 ze strefą (włącznie, `createdAt >= from`; nie wcześniej niż 730 dni wstecz). */
                from?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr po identyfikatorze zasobu. */
                resourceId?: string;
                /** @description Opcjonalny filtr po typie zasobu (np. `role_assignment`, `app_access`, `unit`). */
                resourceType?: string;
                /** @description Opcjonalny filtr po zgodzie na dostęp serwisowy (UUID v7, ADR-0119). */
                supportAccessGrantId?: string;
                /** @description Górna granica czasu zdarzenia w formacie ISO 8601 ze strefą (włącznie, `createdAt <= to`). */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona wpisów dziennika zdarzeń firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuditLogEntryListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listDataExports: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona eksportów danych firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataExportListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createDataExport: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Utworzony eksport danych firmy ze stanem części. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataExportResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createDataExportDownload: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator eksportu danych firmy (UUID v7). */
                exportId: string;
                /** @description Identyfikator pliku archiwum eksportu (UUID v7). */
                fileId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Krótkotrwały adres pobrania pliku ZIP. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataExportDownloadResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listDataRequests: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Tylko zlecenia dotyczące tego pracownika. */
                employeeId?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona zleceń usunięcia danych. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataRequestListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listEmployees: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy pracowników firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createEmployee: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Dane nowego pracownika. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateEmployee"];
            };
        };
        responses: {
            /** @description Utworzony pracownik. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED, EMAIL_DOMAIN_NOT_ALLOWED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateEmployee: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
            };
            cookie?: never;
        };
        /** @description Pola pracownika do aktualizacji. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateEmployee"];
            };
        };
        responses: {
            /** @description Zaktualizowany pracownik. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED, EMAIL_DOMAIN_NOT_ALLOWED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    anonymizeEmployee: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
            };
            cookie?: never;
        };
        /** @description Imię i nazwisko osoby jako potwierdzenie. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["AnonymizeEmployee"];
            };
        };
        responses: {
            /** @description Zlecenie usunięcia danych ze stanem każdego produktu. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataRequestResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deactivateEmployee: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Pracownik z wyłączonym kontem logowania. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    resetEmployeeMfa: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Pracownik z wyłączonym MFA (`mfa.enabled = false`). */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    reactivateEmployee: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Pracownik z przywróconym kontem logowania. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listEntitlements: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr statusu dostępu (`ACTIVE`, `SUSPENDED` albo `ENDED`). */
                status?: components["schemas"]["EntitlementStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy dostępów firmy do produktów. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EntitlementListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Core API działa poprawnie. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listInvitations: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr statusu zaproszenia (`PENDING`, `ACCEPTED`, `EXPIRED` albo `REVOKED`). */
                status?: components["schemas"]["InvitationStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy zaproszeń pracowników firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createInvitation: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Adres e-mail oraz imię i nazwisko albo identyfikator istniejącego pracownika bez konta; opcjonalnie dział, wymiar pracy, aplikacje i role. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateInvitation"];
            };
        };
        responses: {
            /** @description Utworzone zaproszenie ze stanem kolejki wysyłki (bez tokenu aktywacyjnego). */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    revokeInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator zaproszenia pracownika (UUID v7). */
                invitationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zaproszenie zostało cofnięte. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    resendInvitation: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator zaproszenia pracownika (UUID v7). */
                invitationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zaktualizowane zaproszenie z nowym terminem ważności i stanem kolejki (bez tokenu aktywacyjnego). */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitationResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dane zalogowanego konta, pracownika i firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listMyNotificationPreferences: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lista kategorii powiadomień wraz z ustawieniami konta. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationPreferenceListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateMyNotificationPreference: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz kategorii powiadomień z katalogu Core (np. `timotime.reminders`, `kivotasks.assignments`, `hirahr.leave`). */
                category: components["schemas"]["NotificationCategoryKey"];
            };
            cookie?: never;
        };
        /** @description Nowy stan włączenia powiadomień w tej kategorii. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateNotificationPreference"];
            };
        };
        responses: {
            /** @description Zaktualizowane ustawienie kategorii powiadomień. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationPreferenceResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    registerMyPushDevice: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Identyfikator telefonu z Expo i system telefonu. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterPushDevice"];
            };
        };
        responses: {
            /** @description Zapisany telefon, bez identyfikatora z Expo. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PushDeviceResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    removeMyPushDevice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator zapisanego telefonu z odpowiedzi na jego zapis (nie identyfikator z Expo). */
                deviceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Telefon został usunięty. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getUnsubscribeNotificationPage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Podpisany token HMAC-SHA256 z linku wypisania z powiadomień (RFC 8058). */
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona HTML z formularzem potwierdzenia wyłączenia powiadomień. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    unsubscribeNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Podpisany token HMAC-SHA256 z linku wypisania z powiadomień (RFC 8058). */
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Powiadomienia e-mail dla wskazanej kategorii zostały wyłączone. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnsubscribeNotificationResponse"];
                    "text/html": string;
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                    "text/html": string;
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getOpenApi: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dokument OpenAPI 3.1 w formacie JSON (bez koperty). */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OpenApiDocument"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getOrganization: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dane firmy wraz z listą domen. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateOrganization: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Pola firmy do aktualizacji. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateOrganization"];
            };
        };
        responses: {
            /** @description Zaktualizowane dane firmy wraz z listą domen. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getBillingProfile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dane do faktury albo `null`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BillingProfileResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateBillingProfile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Całe dane do faktury. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateBillingProfile"];
            };
        };
        responses: {
            /** @description Zapisane dane do faktury. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdatedBillingProfileResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getOrganizationCalendar: {
        parameters: {
            query: {
                /** @description Rok kalendarzowy w formacie czterocyfrowym (np. `2026`). */
                year: components["schemas"]["CalendarYear"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Roczny kalendarz dni wolnych firmy wraz ze świętami przypadającymi w sobotę. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationCalendarResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createOrganizationDayOff: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Data (`RRRR-MM-DD`) oraz nazwa dnia wolnego firmy. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateOrganizationDayOff"];
            };
        };
        responses: {
            /** @description Utworzony dzień wolny firmy. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationDayOffResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteOrganizationDayOff: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator dnia wolnego firmy (UUID v7). */
                dayOffId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dzień wolny firmy został usunięty. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    addOrganizationDomain: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Nazwa nowej domeny e-mail firmy. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateOrganizationDomain"];
            };
        };
        responses: {
            /** @description Dodana domena firmy z instrukcją rekordu DNS TXT. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationDomainResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED, EMAIL_DOMAIN_NOT_ALLOWED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteOrganizationDomain: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator domeny firmy (UUID v7). */
                domainId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Domena firmy została usunięta. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    setPrimaryOrganizationDomain: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator domeny firmy (UUID v7). */
                domainId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dane firmy ze zaktualizowaną główną domeną. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    verifyOrganizationDomain: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator domeny firmy (UUID v7). */
                domainId: string;
            };
            cookie?: never;
        };
        /** @description Opcje weryfikacji domeny (lokalne pominięcie DNS przez `trustLocally`). */
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyOrganizationDomain"];
            };
        };
        responses: {
            /** @description Zweryfikowana domena firmy. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationDomainResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listInvoices: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona faktur. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvoiceListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getInvoice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator faktury (UUID v7). */
                invoiceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Faktura. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvoiceResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createInvoiceDownload: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Plik faktury: `pdf`, `xml` (faktura ustrukturyzowana) albo `upo` (poświadczenie odbioru z KSeF). */
                file: "pdf" | "xml" | "upo";
                /** @description Identyfikator faktury (UUID v7). */
                invoiceId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Krótkotrwały adres pobrania pliku. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvoiceFileDownloadResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    setOrganizationMfaRequirement: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Czy firma wymaga MFA od wszystkich. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetOrganizationMfaRequirement"];
            };
        };
        responses: {
            /** @description Dane firmy z bieżącym wymogiem MFA. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    transferOrganizationOwner: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Identyfikator docelowego konta nowego Ownera. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["TransferOrganizationOwner"];
            };
        };
        responses: {
            /** @description Identyfikator nowego Ownera firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationOwnerResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getOrganizationUsage: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zużycie i limity zasobów firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrganizationUsageListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createProductAuditEntry: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Wpis audytu produktu. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateProductAuditEntry"];
            };
        };
        responses: {
            /** @description Identyfikator i czas zapisanego wpisu. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductAuditLogResultResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    completeProductDataExport: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator eksportu danych firmy (UUID v7). */
                exportId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Numer bieżącej próby przygotowania części. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CompleteDataExportPart"];
            };
        };
        responses: {
            /** @description Data ukończenia części eksportu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CompletedDataExportPartResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createProductDataExportFile: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator eksportu danych firmy (UUID v7). */
                exportId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Numer próby i dokładny rozmiar pliku ZIP w bajtach (1 do 5 GiB). */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateDataExportFile"];
            };
        };
        responses: {
            /** @description Identyfikator pliku oraz jednorazowy adres i nagłówki do wysyłki. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataExportFileUploadResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    completeProductDataRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
                /** @description Identyfikator zlecenia danych (UUID v7) z `organization.employee.anonymized`. */
                requestId: string;
            };
            cookie?: never;
        };
        /** @description Dane zatrzymane z mocy prawa albo `null`. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CompleteDataRequest"];
            };
        };
        responses: {
            /** @description Zlecenie po potwierdzeniu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DataRequestResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createHrEmployee: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Dane zatrudnianego pracownika. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["HrCreateEmployee"];
            };
        };
        responses: {
            /** @description Utworzony pracownik. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateHrEmployee: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Zmieniane pola pracownika. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["HrUpdateEmployee"];
            };
        };
        responses: {
            /** @description Pracownik po zmianie. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmployeeResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    sendNotification: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Dane powiadomienia zlecanego przez produkt. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateNotification"];
            };
        };
        responses: {
            /** @description Wynik przyjęcia powiadomienia (`QUEUED` albo `SKIPPED`). */
            202: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotificationResultResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listProductResourceRoles: {
        parameters: {
            query: {
                /** @description Identyfikator zasobu produktu w formacie `<typ>:<id>` (np. `project:01a2...`, ADR-0109). */
                resourceId: components["schemas"]["ResourceRoleId"];
            };
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lista przypisań gotowych ról produktu dla wskazanego zasobu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductResourceRoleListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createProductResourceRole: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Dane nowego przypisania gotowej roli produktu w zakresie zasobu. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateProductResourceRole"];
            };
        };
        responses: {
            /** @description Utworzone przypisanie gotowej roli produktu w zakresie zasobu. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductResourceRoleResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT, APP_ACCESS_REQUIRED). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteProductResourceRoles: {
        parameters: {
            query: {
                /** @description Identyfikator aktywnego konta użytkownika w firmie, w imieniu którego działa produkt (UUID v7). */
                actorAccountId: string;
                /** @description Identyfikator zasobu produktu w formacie `<typ>:<id>` (np. `project:01a2...`, ADR-0109). */
                resourceId: components["schemas"]["ResourceRoleId"];
            };
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Wszystkie pasujące przypisania ról produktu na zasobie zostały odebrane. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteProductResourceRole: {
        parameters: {
            query: {
                /** @description Identyfikator aktywnego konta użytkownika w firmie, w imieniu którego działa produkt (UUID v7). */
                actorAccountId: string;
            };
            header?: never;
            path: {
                /** @description Identyfikator przypisania roli (UUID v7). */
                assignmentId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Przypisanie roli produktu zostało odebrane. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listPermissions: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Czy uwzględnić wycofane uprawnienia (domyślnie `false`). */
                includeDeprecated?: boolean;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr po kluczu produktu (np. `timotime`) albo `core` dla uprawnień platformy. */
                product?: components["schemas"]["ProductKey"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy zarejestrowanych uprawnień. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PermissionListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    claimProductDataDeletion: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zarezerwowane zlecenie usunięcia albo `null`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClaimDataDeletionResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    claimProductDataExport: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zarezerwowana część eksportu albo `null`. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClaimDataExportResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getProductDirectoryCalendar: {
        parameters: {
            query: {
                /** @description Identyfikator firmy (UUID v7), której kalendarz jest pobierany. */
                organizationId: string;
                /** @description Rok kalendarzowy w formacie czterocyfrowym (np. `2026`). */
                year: components["schemas"]["CalendarYear"];
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Roczny kalendarz dni wolnych firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DirectoryCalendarResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listProductDirectoryEmployees: {
        parameters: {
            query: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Opcjonalny powtarzalny filtr po identyfikatorach pracowników (maks. 100; brak = wszyscy pracownicy firmy). */
                employeeId?: string[];
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Identyfikator firmy (UUID v7), dla której pobierani są pracownicy. */
                organizationId: string;
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy podstawowych danych pracowników firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DirectoryEmployeeListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getProductDirectoryOrganization: {
        parameters: {
            query: {
                /** @description Identyfikator firmy (UUID v7), której profil jest pobierany. */
                organizationId: string;
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Podstawowe dane firmy wraz ze strefą czasową IANA. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DirectoryOrganizationResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listProductDirectoryUnitMembers: {
        parameters: {
            query: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Identyfikator firmy (UUID v7), dla której pobierane są członkostwa. */
                organizationId: string;
                /** @description Opcjonalny powtarzalny filtr po identyfikatorach jednostek (maks. 100; brak = wszystkie jednostki firmy). */
                unitId?: string[];
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy członkostw pracowników w jednostkach firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DirectoryUnitMemberListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listProductDirectoryUnits: {
        parameters: {
            query: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Identyfikator firmy (UUID v7), dla której pobierane są jednostki. */
                organizationId: string;
                /** @description Opcjonalny filtr statusu jednostki (`ACTIVE` albo `ARCHIVED`). */
                status?: components["schemas"]["UnitStatus"];
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy jednostek firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DirectoryUnitListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listProductEvents: {
        parameters: {
            query?: {
                /** @description Numer ostatnio przetworzonego zdarzenia (wyłącznie, jawny, nie nieprzezroczysty); brak albo `0` = od początku kanału. */
                cursor?: string;
                /** @description Liczba zdarzeń na stronie (1–500, domyślnie 100). */
                limit?: number;
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona kanału zdarzeń produktu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductEventListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    publishProductEvents: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Zdarzenia produktu (1–50 kopert). */
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublishProductEventsRequest"];
            };
        };
        responses: {
            /** @description Liczba przyjętych zdarzeń i duplikatów. */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublishProductEventsResultResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getProductInvoice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator faktury (UUID v7). */
                invoiceId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Faktura z adresem pliku PDF. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductInvoiceResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getProductPermissionSnapshot: {
        parameters: {
            query: {
                /** @description Identyfikator konta pracownika (UUID v7) albo `sub` z tokenu wsparcia. */
                accountId: string;
                /** @description Identyfikator firmy (UUID v7), w której kontekście pobierana jest migawka. */
                organizationId: string;
            };
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Migawka uprawnień konta dla wskazanego produktu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PermissionSnapshotResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    registerProductPermissions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Manifest uprawnień produktu (1–500 pozycji z prefiksem `<productKey>.`). */
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterPermissionsRequest"];
            };
        };
        responses: {
            /** @description Podsumowanie zmian w rejestrze uprawnień produktu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegisterPermissionsResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    registerProductRoleTemplates: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Manifest gotowych ról produktu (klucze z prefiksem `<productKey>.`). */
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRoleTemplatesRequest"];
            };
        };
        responses: {
            /** @description Podsumowanie zmian w gotowych rolach produktu. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegisterRoleTemplatesResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    reportProductUsage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Klucz produktu zgodny z prefiksem kluczy uprawnień (np. `timotime`). */
                productKey: components["schemas"]["ProductKey"];
            };
            cookie?: never;
        };
        /** @description Zasób i cała suma zużycia firmy w tym produkcie. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportUsage"];
            };
        };
        responses: {
            /** @description Stan zasobu całej firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UsageStatusResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listRoleAssignments: {
        parameters: {
            query?: {
                /** @description Opcjonalny filtr po identyfikatorze konta (UUID v7). */
                accountId?: string;
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr po identyfikatorze roli (UUID v7). */
                roleId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy przypisań ról. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleAssignmentListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createRoleAssignment: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Dane nowego przypisania roli. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateRoleAssignment"];
            };
        };
        responses: {
            /** @description Utworzone przypisanie roli. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleAssignmentResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteRoleAssignment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator przypisania roli (UUID v7). */
                assignmentId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Przypisanie roli zostało odebrane. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listRoles: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Czy uwzględnić zarchiwizowane role — domyślnie `false`. */
                includeArchived?: boolean;
                /** @description Czy uwzględnić gotowe role (szablony) — domyślnie `true`. */
                includeTemplates?: boolean;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr po kluczu produktu (np. `timotime`) albo `core` dla ról platformowych. */
                product?: components["schemas"]["ProductKey"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy ról. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createRole: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Dane nowej roli firmy albo identyfikator kopiowanej roli. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateRole"];
            };
        };
        responses: {
            /** @description Utworzona rola firmy. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator roli lub gotowego szablonu roli (UUID v7). */
                roleId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Szczegóły roli. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    archiveRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator roli lub gotowego szablonu roli (UUID v7). */
                roleId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Rola firmy została zarchiwizowana. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator roli lub gotowego szablonu roli (UUID v7). */
                roleId: string;
            };
            cookie?: never;
        };
        /** @description Pola roli firmy do aktualizacji. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateRole"];
            };
        };
        responses: {
            /** @description Zaktualizowana rola firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listSupportAccessGrants: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona zgód na dostęp serwisowy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupportAccessGrantListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createSupportAccessGrant: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Klucze aplikacji, czas dostępu w pełnych godzinach i opcjonalny powód. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateSupportAccessGrant"];
            };
        };
        responses: {
            /** @description Udzielona zgoda na dostęp serwisowy. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupportAccessGrantResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    revokeSupportAccessGrant: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator zgody na dostęp serwisowy (UUID v7). */
                grantId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dostęp serwisowy został odwołany. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listUnits: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Opcjonalny filtr statusu jednostki (`ACTIVE` albo `ARCHIVED`). */
                status?: components["schemas"]["UnitStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy jednostek organizacyjnych firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createUnit: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        /** @description Dane nowej jednostki organizacyjnej. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateUnit"];
            };
        };
        responses: {
            /** @description Utworzona jednostka organizacyjna. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    updateUnit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator jednostki organizacyjnej (UUID v7). */
                unitId: string;
            };
            cookie?: never;
        };
        /** @description Pola jednostki organizacyjnej do aktualizacji. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateUnit"];
            };
        };
        responses: {
            /** @description Zaktualizowana jednostka organizacyjna. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listUnitMembers: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path: {
                /** @description Identyfikator jednostki organizacyjnej (UUID v7). */
                unitId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona listy członków jednostki organizacyjnej. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitMemberListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    putUnitMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
                /** @description Identyfikator jednostki organizacyjnej (UUID v7). */
                unitId: string;
            };
            cookie?: never;
        };
        /** @description Rola pracownika w jednostce. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["PutUnitMember"];
            };
        };
        responses: {
            /** @description Zapisane członkostwo pracownika w jednostce. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UnitMemberResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    deleteUnitMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator pracownika (UUID v7). */
                employeeId: string;
                /** @description Identyfikator jednostki organizacyjnej (UUID v7). */
                unitId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Członkostwo pracownika w jednostce zostało usunięte. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED, ACCOUNT_DEACTIVATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
}
