import {
  AppSwitcher,
  Card,
  Tabs,
  TabsList,
  TabsTrigger,
  type AppSwitcherApp,
  type ProductSlug,
} from "@monorise-team/ui";
import { useState } from "react";

const ALL_PRODUCTS: readonly ProductSlug[] = ["timotime", "kivotasks", "hirahr", "fynrafinance", "avenmail"];

function demoHref(app: AppSwitcherApp, loginHint: string): string {
  const params = new URLSearchParams({ returnTo: "/", login_hint: loginHint });
  return `#app-switcher-${app}?${params.toString()}`;
}

/** Przełącznik aplikacji dla trzech przypadków firmy Acme: Jan, Anna (Owner) i Ewa. */
export function AppSwitcherSection() {
  const [annaCurrent, setAnnaCurrent] = useState<"timotime" | "portal">("timotime");

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card surface="side" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text-primary">Jan (Acme)</p>
            <p className="text-xs text-text-tertiary">TimoTime i KivoTasks, bez Portalu</p>
          </div>
          <AppSwitcher
            apps={{ products: ["timotime", "kivotasks"], portal: false }}
            current="timotime"
            hrefFor={(app) => demoHref(app, "jan@acme.test")}
          />
        </div>
        <p className="text-xs text-text-secondary">
          W nagłówku TimoTime widzi obie aplikacje. Bieżąca jest zaznaczona i nie jest linkiem; KivoTasks otwiera się w
          tej samej karcie przez trasę logowania.
        </p>
      </Card>

      <Card surface="side" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text-primary">Anna (Owner)</p>
            <p className="text-xs text-text-tertiary">Wszystkie produkty i Panel firmy</p>
          </div>
          <AppSwitcher
            apps={{ products: ALL_PRODUCTS, portal: true }}
            current={annaCurrent}
            hrefFor={(app) => demoHref(app, "anna@acme.test")}
          />
        </div>
        <Tabs value={annaCurrent} onValueChange={(value) => setAnnaCurrent(value as "timotime" | "portal")}>
          <TabsList aria-label="Bieżąca aplikacja Anny">
            <TabsTrigger value="timotime">W TimoTime</TabsTrigger>
            <TabsTrigger value="portal">W Portalu</TabsTrigger>
          </TabsList>
        </Tabs>
      </Card>

      <Card surface="side" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text-primary">Ewa (Acme)</p>
            <p className="text-xs text-text-tertiary">Tylko TimoTime, bez Portalu</p>
          </div>
          <AppSwitcher
            apps={{ products: ["timotime"], portal: false }}
            current="timotime"
            hrefFor={(app) => demoHref(app, "ewa@acme.test")}
          />
        </div>
        <p className="text-xs text-text-secondary">
          Ma mniej niż 2 pozycje, więc przycisk przełącznika nie jest w ogóle renderowany.
        </p>
      </Card>
    </div>
  );
}
