# AGENTS.md

<!-- BEGIN:monorise-shared (wstawione z Monorise-Team/.github, templates/agents/shared.md; zmieniaj wzorzec, nie ten blok) -->

## Wspólne zasady Monorise

Obowiązują każdego agenta AI (Claude, Gemini, ChatGPT i Codex, GitHub Copilot) i każdą osobę w repozytoriach Monorise-Team. Zasady tego repozytorium są pod tym blokiem i przy różnicy wygrywają.

### Właściciel projektu

- Decyzje podejmuje właściciel projektu (`matiqueue`). Agent proponuje, ale nie przyjmuje decyzji biznesowych, prawnych ani architektonicznych.
- Z właścicielem po polsku, prosto, neutralnie płciowo i na przykładach (firma Acme, pracownica Anna). Pytaj krótko i tylko o to, czego nie ustalisz sam.
- Rób sam, co się da. Właścicielowi zostaw hasła, klucze dostępu, 2FA, `sudo` i płatności, z instrukcją krok po kroku.
- Treść dla ludzi (dokumentacja, zgłoszenia, opisy pull requestów, interfejs) po polsku; kod i commity po angielsku.

### Proces na GitHubie

1. Najpierw zgłoszenie z formularza (`.github/ISSUE_TEMPLATE/`), po polsku. Bez zgłoszenia nie ma gałęzi. Pytania, pomysły i propozycje przed decyzją: Discussions organizacji (np. „Architektura (RFC)”).
2. Gałąź `flow/<typ>/<numer>-<opis>` od gałęzi integracyjnej (`dev`, a w repozytoriach bez produkcji `main`): `gh issue develop <numer> --base <gałąź integracyjna> --name <gałąź>`. Numer z zerami do trzech cyfr, opis po angielsku z myślnikami. Typy: `feature`, `bugfix`, `refactor`, `perf`, `chore`, `docs`, `security`, `spike`, `test`; pilna poprawka `flow/hotfix/<numer>-<opis>` od `prod`. Nigdy `claude/*` ani innych nazw.
3. Commity w Conventional Commits po angielsku: nagłówek do 72 znaków, treść do 100. Nigdy `--no-verify`.
4. Pull request z szablonu, po polsku, z `Closes #<numer>` i sekcją „Dla użytkowników” (PL i EN), po przejściu kontroli repozytorium.
5. Scalanie zwykłym merge commitem po zielonym CI. Logowanie, uprawnienia, struktura bazy i dostęp do skrzynek: dopiero po zgodzie właściciela.
6. Wydanie: pull request `dev` → `prod`; Release Please liczy wersję, tworzy tag i opis wydania. Wersji nie zmieniamy ręcznie. Wdrożenia: produkcja z `prod`, podgląd tylko z gałęzi `preview` (ADR-0097).
7. Karta na tablicy „Monorise”: 🛠️ In Progress przy gałęzi, 👀 Code Review przy pull requeście.
8. Ważne pull requesty (bezpieczeństwo, logowanie, uprawnienia, baza, skrzynki, wspólne workflow i skrypty, utrzymanie i większe zmiany kodu) po zielonym CI dostają przegląd Copilota: `gh pr edit <numer> --add-reviewer "@copilot"`. Jego uwagi poprawiasz albo odpowiadasz na nie przed scaleniem.

Szczegóły: [zasady współpracy](https://github.com/Monorise-Team/.github/blob/main/CONTRIBUTING.md).

### Zanim uznasz zadanie za gotowe

- README (repozytorium i zmienionej paczki) oraz część o repozytorium w `AGENTS.md` opisują nowy stan.
- Zgłoszenie ma typ, pola (`Priority`, `Effort`, `Start date`, `Target date`), relacje, milestone, kartę, gałąź rozwojową i etykiety `area:` (nowy obszar dopisz w `labels/repos.json` w Monorise-Team/.github); pull request ma `area:`, milestone i `Closes #<numer>`. Etykiet `type:`, `prio:` i `meta:` nie używamy; braki uzupełnia `node scripts/repo-setup.mjs meta` w Monorise-Team/.github.
- Opis, strona i tematy repozytorium na GitHubie zgadzają się z `labels/repos.json` w Monorise-Team/.github.
- Zmiana decyzji, stanu budowy albo otwartych spraw: osobne zgłoszenie i pull request w MonoriseDocumentation.
- Nowa trwała zasada albo zmiana kierunku trafia do wzorca tych zasad. Nie zostawiaj wiedzy tylko w rozmowie.

### Bezpieczeństwo i decyzje

- Żadnych sekretów, haseł, tokenów ani danych osobowych w kodzie, logach, zgłoszeniach i opisach. Do testów konta w domenach `.test`.
- Bez force push, `git reset --hard`, `git clean`, przepisywania historii i usuwania `dev`, `prod` i `main`. Nie usuwaj plików spoza zadania.
- Podatność, którą da się wykorzystać, zgłoś prywatnie według `SECURITY.md`.
- Decyzje są w ADR-ach w MonoriseDocumentation; zmiana decyzji to nowy ADR po zgodzie właściciela. Niczego nie wymyślaj: modeli danych, endpointów, zdarzeń, usług ani zależności.
- Stałe ustalenia: pnpm i Turborepo, jedna wersja paczek `@monorise-team/*`, wygląd, ikony i tapety tylko z `@monorise-team/ui` i tokenów (źródło zasobów: MonoriseAssets, ADR-0113), aplikacje na telefon (AvenMail, TimoTime, KivoTasks) w React Native (Expo) na iPhone'a i Androida, z wyglądem wersji webowej z `@monorise-team/mobile`, API `{ data, meta, error }`, firma z tokenu albo sesji i dane firm przez RLS, PostgreSQL z Prismą.
- Paczki `@monorise-team/*` są prywatne w GitHub Packages. Przed `pnpm install` ustaw `GITHUB_PACKAGES_TOKEN` (lokalnie `$(gh auth token)`); repozytorium, które korzysta z paczki, potrzebuje do niej dostępu („Manage Actions access”). Paczki z zewnątrz instalujemy dopiero 3 dni po publikacji.

### Agenci AI

- Claude jest tech leadem: architektura, podział pracy, przegląd i integracja. Gemini (przez Relay Bridge), ChatGPT i Codex oraz GitHub Copilot dostają dobrze określone zadania.
- Agent wykonawczy pracuje na gałęzi z zadania, uruchamia kontrole, commituje, otwiera najwyżej szkic pull requestu i raportuje. Nie scala, nie wypycha na `dev`, `prod` ani `main`, nie zmienia architektury i nie zleca pracy dalej.
- Dla Claude: Use the relay-bridge skill: delegate well-defined work to Gemini, review it, integrate it yourself. Najpierw zgłoszenie; gałąź zakłada samo zlecenie (`branch`, `base_ref`), więc bez `gh issue develop`; `push` i `open_pull_request` włączone; `working_directory` to katalog główny repozytorium. Przed scaleniem przejrzyj diff, uruchom kontrole, sprawdź `review_checklist` i `report_mismatches`, potem `cleanup_task_worktree`. Bez sekretów i danych klientów w zleceniu.

### Nowe repozytorium (np. TimoTime)

Nazwę i przeznaczenie ustala właściciel. Potem: wpis w `labels/repos.json` w Monorise-Team/.github, `scripts/repo-setup.mjs` z poleceniami `labels`, `sync`, `about` i `protect`, część o repozytorium w `AGENTS.md`, README, dostęp do paczek i Renovate, wpis w MonoriseDocumentation. Wzór: produkt jak AvenMail, biblioteki jak MonoriseShared.

### Kierunek

Gotowe biblioteki: `config`, `tokens`, `ui`, `mobile` (ADR-0124), `auth` (ADR-0098), `permissions`, `events`, `sdk` i `testing`. Zasoby graficzne `ui` codziennie synchronizuje z MonoriseAssets (ADR-0113), a każdy produkt startuje we własnym motywie z `productThemes` (AvenMail Moonlight, TimoTime Gold, KivoTasks Ruby, HiraHR Amethyst, FynraFinance Emerald; Portal i Core Mono). Core (`/core/v1`, OpenAPI z kodu) ma strukturę firmy, role z zakresem, zaproszenia, dostęp do aplikacji, migawkę uprawnień, dziennik, kanał zdarzeń z katalogiem zdarzeń Core i produktów oraz audytem z produktów (ADR-0100, ADR-0105), `Idempotency-Key`, konta, dane i domeny firmy (ADR-0101), reset hasła, MFA (aplikacja z kodami, klucze dostępu, kody zapasowe; wymagane od Ownera, przy uprawnieniach zmieniających Core i z `mfa: true` w produktach albo od całej firmy, pole `mfa` w tokenach, ADR-0117), powiadomienia e-mail z kategoriami produktów (ADR-0048), wymiar pracy, strefę czasową i kalendarz dni wolnych firmy (ADR-0107). Z tych bibliotek korzystają MonorisePortal (panel firmy), MonoriseAdmin (panel operatorów Monorise: `/core/admin/v1`, osobne logowanie tylko kluczem dostępu, ADR-0025) i TimoTime (czas pracy z przypomnieniami). Na serwerach wszystko działa w kontenerach na AWS (ADR-0125): produkty, Portal i Admin budują obraz ze wspólnego przepisu `containers/` w Monorise-Team/.github, a nowe wymagane ustawienie serwera dopisz do `required-settings.ts`, `container.json` i MonoriseInfrastructure (OpenTofu, serwery testowe na żądanie).

Produkty (szczegóły w kartach w MonoriseDocumentation i w `docs/agents/` repozytoriów): KivoTasks (zadania i projekty wzorem Linear, ADR-0103) ma etapy 0–3 (zadania, projekty, cykle, triage z ADR-0108, zapisane widoki, goście z ADR-0109) i z etapu 4 grupowanie, szablony, archiwum, inicjatywy z mapą drogową, SLA w dniach roboczych, statystyki, import z CSV i Jiry oraz integracje z GitHubem (ADR-0112) i Slackiem (ADR-0114), obie z uprawnieniem `kivotasks.integrations.manage` tylko w zakresie całej firmy. HiraHR (kadry, ADR-0104) ma podstawy: kartotekę z danymi wrażliwymi szyfrowanymi AES-256-GCM i dostępnymi tylko w zakresie całej firmy, urlopy z saldami i akceptacją oraz akta osobowe w częściach A–E. FynraFinance (finanse firmy, ADR-0111) ma podstawy: wydatki z akceptacją i rozliczeniem, przychody, budżety jednostek z ostrzeżeniami, raport wyniku i eksport miesiąca dla biura rachunkowego; ustawienia tylko w zakresie całej firmy.

Gotowe integracje (`Plans/integrations/analiza.md`): nieobecności z HiraHR w TimoTime i KivoTasks (K-05), wspólny kalendarz dni wolnych w Core (ADR-0107), zespoły KivoTasks według struktury firmy (K-12), zmiany kadrowe z HiraHR w Core (K-06, ADR-0106, `core:employees.sync` tylko dla HiraHR), czas pracy na zadaniach w KivoTasks z porównaniem w TimoTime (K-09 i K-10, ADR-0115), e-maile z KivoTasks (K-14), kilka kont w jednej przeglądarce z „Przełącz konto” (K-01, ADR-0116, najwyżej 5), zaproszenie jednym krokiem i przełącznik aplikacji `AppSwitcher` (K-23, ADR-0118), listy przyjęć i odejść w KivoTasks (K-07, ADR-0123: daty z umów w HiraHR przez `hirahr.employment.*`, bez HiraHR ze zdarzeń Core), zatwierdzanie miesiąca w TimoTime z ewidencją czasu pracy w HiraHR (K-11, ADR-0122: zamkniętego miesiąca pilnuje baza, `timotime.timesheet.*` z rosnącą wersją), wspólny limit miejsca na pliki firmy (K-22, ADR-0121: `createStorageLimit` z `sdk`, blokada tylko nowych plików), faktury za Monorise z numerem KSeF (K-20, ADR-0127: operator dodaje XML, UPO i PDF w MonoriseAdmin, firma ma „Rozliczenia” w Portalu z rolą „Rozliczenia”, FynraFinance robi z nich wydatki; dodana faktura się nie zmienia, błąd poprawia korekta), koszty pracy i rentowność projektów (K-19, ADR-0128: HiraHR po kliknięciu przekazuje FynraFinance tylko sumy od trzech osób, zdarzeniem skierowanym, które w `events` ma stałych odbiorców; pensje osób nie wychodzą z HiraHR) oraz eksport danych firmy, usunięcie danych osoby i usunięcie firmy 30 dni po końcu umowy (K-26, ADR-0120: zlecenia i potwierdzenia w Core, `createDataExports`, `createPersonRemovals` i `createDataDeletions` z `sdk`; nową tabelę produktu dopisz do eksportu i usuwania, a jej polityki RLS zaczynaj od warunku firmy, bo inaczej baza nie używa indeksów; pilnują tego testy). HiraHR, FynraFinance i KivoTasks oznaczają wrażliwe uprawnienia `mfa: true` (K-02). Aplikacje mają jedno miejsce „Ustawienia” w stopce paska (`SettingsLayout`, „Wygląd” pierwszy, sekcje firmy z uprawnieniem); nowe ustawienia dodawaj tam, zasady są w kontrakcie produktu. Dostęp serwisowy (K-24, ADR-0119): Owner daje w Portalu czasową zgodę na wybrane aplikacje, a operator ogląda je z MonoriseAdmin w trybie wsparcia, tylko do odczytu. Odczyty dla operatora oznacz `support: true` (nigdy dane wrażliwe ani razem z `mfa: true`), a przy nowej trasie produktu sprawdź listę tras trybu wsparcia. Na telefonie działają KivoTasks z push (K-21, ADR-0124), AvenMail (zakres jak w przeglądarce) i logowanie kodem QR z komputera (K-03, ADR-0126); została próba na prawdziwych telefonach. Lista integracji jest skończona, następne są serwery testowe na AWS (ADR-0125).

### Utrzymanie tych zasad

Ten blok, `GEMINI.md`, `.github/copilot-instructions.md` i `sync-shared.yml` powstają z `templates/agents/` w Monorise-Team/.github; zmieniaj je tylko tam. Codzienna synchronizacja sama dodaje, zmienia i usuwa je w repozytoriach. Tech lead aktualizuje „Kierunek” po każdym większym kroku.

Pod tym blokiem w `AGENTS.md` trzymaj tylko zasady repozytorium i linki; szczegóły (opisy modułów, funkcje bazy, polecenia, przykłady) przenoś do `docs/agents/<temat>.md` i linkuj z `AGENTS.md`. Limit `AGENTS.md` w Antigravity to 24 000 bajtów UTF-8 (ostrzeżenie powyżej 20 000).

<!-- END:monorise-shared -->

Instrukcje dla agentów AI (i ludzi) pracujących w repozytorium MonoriseShared.

## Czym jest to repozytorium

Wspólne biblioteki Monorise (`@monorise-team/*`) w przestrzeni roboczej pnpm z Turborepo: `packages/config`, `packages/tokens`, `packages/ui`, `packages/mobile`, `packages/auth`, `packages/permissions`, `packages/events`, `packages/sdk`, `packages/testing` oraz katalog komponentów `apps/playground`. Decyzje: ADR-0087 (wersje), ADR-0091 (wygląd), ADR-0092 (pnpm i Turborepo), ADR-0022, ADR-0023 i ADR-0050 (logowanie), ADR-0032–0036 (uprawnienia i zakresy), ADR-0037 (RLS), ADR-0044 (standardy API), ADR-0045 (zdarzenia), ADR-0046 i ADR-0075 (kontrakt produktu i testy zgodności), ADR-0124 (aplikacja na telefon) w repozytorium MonoriseDocumentation.

## Polecenia

```bash
pnpm install
pnpm dev            # katalog komponentów: http://127.0.0.1:5180
pnpm check          # obowiązkowo przed pull requestem
pnpm check:versions # jedna wersja wszystkich paczek
```

## Zasady kodu

1. **Wygląd z desktopowego Aven** (ADR-0091): semantyczne tokeny (`bg-bg-primary`, `text-text-secondary`, `bg-accent text-accent-fg`), szklane karty (`.mr-card` z `.mr-side`/`.mr-middle`/`.mr-reading`), menu i okna w mocnym szkle (`.mr-menu`, `.mr-float`), 16 px zaokrąglenia kart, 10 px odstępu. Żadnych kolorów wpisanych na sztywno w komponentach.
2. **Jedno źródło wartości**: kolory, kształty i ruch zmieniamy tylko w `packages/tokens/src/values.ts`; CSS powstaje z niego przy buildzie.
3. **Dostępność**: komponenty interaktywne na Radix; każdy przycisk z samą ikoną ma `aria-label`; tekst na akcencie ma kontrast co najmniej 4,5:1 (test w tokens).
4. **Ruch**: tylko przez zmienne `--mr-anim-*`, które zerują się przy ograniczonym ruchu.
5. **Okna i menu w portalu**: szkło (`backdrop-filter`) więzi elementy o stałej pozycji.
6. **Biblioteka jest publiczna**: komponent nie zna produktu, nie ma tekstów jednego produktu ani sekretów.
7. **Importy z rozszerzeniem `.js`** w `packages/*/src` (moduły NodeNext), `"use client"` w plikach z hookami albo Radix.
8. **Nowa paczka** dostaje tę samą wersję co reszta, `publishConfig.registry` GitHub Packages i wpis w `release-please-config.json` (`extra-files`).
9. **Logowanie (`packages/auth`)** to obszar bezpieczeństwa: zmiany przegląda właściciel projektu. Token sprawdzamy zawsze w całości (podpis EdDSA, wystawca, odbiorca, typ `at+jwt`, ważność, pola firmy); każde logowanie ma PKCE, `state`, `nonce` i `iss`; tokeny nie trafiają do przeglądarki ani do logów. Token wsparcia (ADR-0119) działa tylko w `createWebAuth` z opcją `support`: sam odczyt tras z katalogu, a bez zapisu w dzienniku firmy nie ma danych. Token operatora (ADR-0025) przyjmuje tylko `@monorise-team/auth/operator`, którego używa wyłącznie MonoriseAdmin. Nowe zachowanie dostaje test na sztucznym Core (`test/fake-core.ts`) i próbę na lokalnym MonoriseCore.
10. **Uprawnienia (`packages/permissions`)** to obszar bezpieczeństwa: zmiany przegląda właściciel projektu. Domyślnie odmawiamy (nieznana jednostka, pusty cel, brak produktu dają odmowę); każde nowe zachowanie dostaje test na przykładach z dokumentacji.
11. **Zdarzenia (`packages/events`)** działają według ADR-0045 i `05-integration/events.md`: schematy `data` dodajemy tylko dla zdarzeń opisanych w dokumentacji; odbiorcy są idempotentni (pomijają duplikaty po identyfikatorze i porównują `resourceVersion`); pole `data` zawiera minimum bez danych wrażliwych.
12. **Klient Core (`packages/sdk`)**: typy i metody pochodzą wyłącznie z wygenerowanego opisu OpenAPI Core (`openapi/core-api.json`, a dla operatorów `openapi/core-admin-api.json` pod osobną ścieżką `@monorise-team/sdk/admin`); aktualizujemy je poleceniem `pnpm --filter @monorise-team/sdk sync`, nigdy ręcznie w `src/generated/` i `src/admin/generated/`. Kod uruchomieniowy używa tylko `fetch` (bez zależności od Node.js) i wysyła token tylko do operacji chronionych. Wyjątkiem jest podścieżka `@monorise-team/sdk/exports` (tylko na serwerze, Node.js).
13. **Testy zgodności (`packages/testing`)**: atrapa Core odwzorowuje prawdziwe reguły Core (koperta `{ data, meta, error }`, migawki walidowane przez `permissionSnapshotSchema`, `Entitlement` + `AppAccess`/Owner, jednostki `ARCHIVED`, `INVITED`/`DEACTIVATED`, stronicowanie kursorowe); `vitest` pozostaje opcjonalny i importowany wyłącznie leniwie.
14. **Ikony, tapety i domyślne motywy produktów**: źródłem jest repozytorium `Monorise-Team/MonoriseAssets` (podgląd https://monorise-team.github.io/monorise-assets/), synchronizowane przez `packages/ui/scripts/sync-assets.mjs` i codzienny workflow `.github/workflows/sync-assets.yml`. Nie edytuj ręcznie `packages/ui/assets/icons/`, `packages/ui/assets/wallpapers/` ani plików `*.generated.ts` (`packages/ui/src/brand/icons.generated.ts`, `packages/ui/src/brand/wallpapers.generated.ts`, `packages/tokens/src/products.generated.ts`, `packages/mobile/src/brand/*.generated.ts`). Nowy motyw dostaje tapetę w MonoriseAssets; synchronizacja nie przejdzie, jeśli któryś motyw tokenów nie ma tapety.
15. **Aplikacje na telefon (`packages/mobile`)**: logika logowania i sesji jest w `@monorise-team/auth/app` (bez zależności od platformy, testy na sztucznym Core), a tu tylko połączenie z Expo i elementy ekranów. Wygląd odpowiada wersji webowej (tapeta, szklane karty, ikony lucide, ten sam układ elementów) i działa na iPhonie i Androidzie. Powiadomienia push (`@monorise-team/mobile/push`) i skaner kodu QR (`@monorise-team/mobile/scanner`, ADR-0126) mają osobne ścieżki, bo `expo-notifications` i `expo-camera` instalują tylko aplikacje, które ich używają. `src/ui.ts` importuje z `expo-*` tylko `expo-blur` i `expo-navigation-bar`, żeby katalog komponentów mógł narysować ekrany przez react-native-web. Kolory, cienie i rozmycie tylko z `useMobileTheme()`; zmianę wyglądu sprawdź w symulatorze iPhone'a i na emulatorze Androida, bo katalog pokazuje tylko wersję przeglądarkową; wersje `expo-*` w `devDependencies` trzymamy zgodne z SDK, którego używają aplikacje.
