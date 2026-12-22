# @monorise-team/config

Wspólne konfiguracje i adresy aplikacji repozytoriów Monorise.

| Import                                  | Co                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| `@monorise-team/config/apps`            | Adresy WWW aplikacji (`MONORISE_APP_URLS`, `monoriseAppUrl`, `monoriseAppSwitchUrl`) |
| `@monorise-team/config/eslint`          | ESLint (flat config): `monorise({ react: true })` albo domyślny eksport bez Reacta   |
| `@monorise-team/config/prettier`        | Prettier: szerokość linii 120                                                        |
| `@monorise-team/config/commitlint`      | commitlint: Conventional Commits z typami Monorise                                   |
| `@monorise-team/config/tsconfig/*.json` | TypeScript: `base`, `library`, `react-library`, `vite-app`                           |

```js
// eslint.config.js
import { monorise } from "@monorise-team/config/eslint";
export default monorise({ react: true });
```

## Adresy aplikacji (`@monorise-team/config/apps`)

Moduł udostępnia stałą tabelę bazowych adresów WWW (`local` i `production`) dla Panelu firmy (`portal`) oraz produktów (`avenmail`, `fynrafinance`, `hirahr`, `kivotasks`, `timotime`). Używa go przełącznik aplikacji (ADR-0118).

Przykład: Jan z firmy Acme pracuje w TimoTime i ma też dostęp do KivoTasks. Kliknięcie kafelka KivoTasks przenosi go w tej samej karcie na jego konto bez ponownego wpisywania hasła, bo link kieruje przez trasę logowania produktu z parametrem `login_hint`.

```ts
import { monoriseAppSwitchUrl, monoriseAppUrl } from "@monorise-team/config/apps";

// Bazowy adres aplikacji (z ewentualnym nadpisaniem dla środowiska podglądu)
monoriseAppUrl("kivotasks", { environment: "production" });
// -> "https://kivotasks.monorise.studio"

monoriseAppUrl("kivotasks", {
  environment: "production",
  overrides: { kivotasks: "https://kivotasks-preview.monorise.studio/" },
});
// -> "https://kivotasks-preview.monorise.studio"

// Link przełączający Jana z TimoTime do KivoTasks
monoriseAppSwitchUrl("kivotasks", {
  environment: "production",
  loginHint: "jan@acme.test",
  returnTo: "/",
});
// -> "https://kivotasks.monorise.studio/api/auth/sign-in?returnTo=%2F&login_hint=jan%40acme.test"
```

Reguły pomocników:

- Nieznany klucz aplikacji zwraca `undefined`.
- Nadpisanie w `overrides` musi być bezwzględnym adresem `http:` albo `https:` bez danych logowania, parametrów zapytania i fragmentu; w przeciwnym razie jest ignorowane. Końcowy ukośnik jest usuwany.
- Domyślne `returnTo` w `monoriseAppSwitchUrl` to `"/"`. Pusty albo złożony wyłącznie ze spacji `loginHint` jest pomijany.
