import { MONORISE_APP_URLS, monoriseAppSwitchUrl, monoriseAppUrl } from "@monorise-team/config/apps";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppSwitcher } from "../src/index.js";

function openSwitcher(label = "Aplikacje") {
  const trigger = screen.getByRole("button", { name: label });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  return trigger;
}

describe("AppSwitcher", () => {
  it("nie renderuje przycisku dla Ewy (tylko jedna aplikacja i brak Portalu) ani dla samego Portalu", () => {
    const { container, rerender } = render(
      <AppSwitcher
        apps={{ products: ["timotime"], portal: false }}
        current="timotime"
        hrefFor={(app) => `https://${app}.monorise.studio/api/auth/sign-in`}
      />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(
      <AppSwitcher
        apps={{ products: [], portal: true }}
        current="portal"
        hrefFor={(app) => `https://${app}.monorise.studio/api/auth/sign-in`}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("pokazuje produkty Anny w stałej kolejności productSlugs, ignoruje nieznane klucze i daje Panel firmy na końcu", () => {
    render(
      <AppSwitcher
        apps={{ products: ["timotime", "nieznany", "kivotasks", "avenmail", "hirahr", "fynrafinance"], portal: true }}
        current="portal"
        hrefFor={(app) =>
          monoriseAppSwitchUrl(app, {
            environment: "production",
            loginHint: "anna@acme.test",
          })
        }
      />,
    );

    openSwitcher();
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "AvenMail",
      "FynraFinance",
      "HiraHR",
      "KivoTasks",
      "TimoTime",
      "Panel firmy",
    ]);

    const portalItem = items[5]!;
    expect(portalItem).toHaveAttribute("aria-current", "page");
    expect(portalItem.tagName).not.toBe("A");
    expect(portalItem.querySelector(".mr-adaptive-mark")).not.toBeNull();
  });

  it("oznacza bieżącą aplikację Jana bez linku, a pozostałe renderuje jako linki w tej samej karcie", () => {
    render(
      <AppSwitcher
        apps={{ products: ["timotime", "kivotasks"], portal: false }}
        current="timotime"
        hrefFor={(app) =>
          monoriseAppSwitchUrl(app, {
            environment: "production",
            loginHint: "jan@acme.test",
          })
        }
      />,
    );

    openSwitcher();
    const currentItem = screen.getByRole("menuitem", { name: "TimoTime" });
    expect(currentItem).toHaveAttribute("aria-current", "page");
    expect(currentItem.tagName).not.toBe("A");

    const kivoItem = screen.getByRole("menuitem", { name: "KivoTasks" });
    expect(kivoItem.tagName).toBe("A");
    expect(kivoItem).toHaveAttribute(
      "href",
      "https://kivotasks.monorise.studio/api/auth/sign-in?returnTo=%2F&login_hint=jan%40acme.test",
    );
    expect(kivoItem).not.toHaveAttribute("target");
  });

  it("pomija aplikację bez adresu i ukrywa przycisk, gdy po odfiltrowaniu zostaje mniej niż 2 pozycje", () => {
    const { container, rerender } = render(
      <AppSwitcher
        apps={{ products: ["timotime", "kivotasks", "hirahr"], portal: true }}
        current="timotime"
        hrefFor={(app) => (app === "hirahr" ? undefined : `https://${app}.monorise.studio/api/auth/sign-in`)}
      />,
    );

    openSwitcher();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "KivoTasks",
      "TimoTime",
      "Panel firmy",
    ]);

    rerender(
      <AppSwitcher
        apps={{ products: ["timotime", "kivotasks"], portal: false }}
        current="timotime"
        hrefFor={() => undefined}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("@monorise-team/config/apps", () => {
  it("zamraża MONORISE_APP_URLS i zawiera poprawne adresy lokalne i produkcyjne", () => {
    expect(Object.isFrozen(MONORISE_APP_URLS)).toBe(true);
    expect(Object.isFrozen(MONORISE_APP_URLS.local)).toBe(true);
    expect(Object.isFrozen(MONORISE_APP_URLS.production)).toBe(true);

    expect(MONORISE_APP_URLS.local).toEqual({
      portal: "http://portal.localhost:3400",
      avenmail: "http://aven-mail.localhost:3000",
      fynrafinance: "http://fynrafinance.localhost:3700",
      hirahr: "http://hirahr.localhost:3600",
      kivotasks: "http://kivotasks.localhost:3500",
      timotime: "http://timo-time.localhost:3300",
    });

    expect(MONORISE_APP_URLS.production).toEqual({
      portal: "https://portal.monorise.studio",
      avenmail: "https://aven-mail.monorise.studio",
      fynrafinance: "https://fynrafinance.monorise.studio",
      hirahr: "https://hirahr.monorise.studio",
      kivotasks: "https://kivotasks.monorise.studio",
      timotime: "https://timo-time.monorise.studio",
    });
  });

  it("monoriseAppUrl obsługuje środowiska, usuwa końcowy ukośnik z nadpisania i odrzuca błędne nadpisania", () => {
    expect(monoriseAppUrl("timotime")).toBe("https://timo-time.monorise.studio");
    expect(monoriseAppUrl("timotime", { environment: "local" })).toBe("http://timo-time.localhost:3300");
    expect(
      monoriseAppUrl("kivotasks", {
        environment: "production",
        overrides: { kivotasks: "https://preview.kivotasks.monorise.studio///" },
      }),
    ).toBe("https://preview.kivotasks.monorise.studio");

    for (const badOverride of [
      "javascript:alert(1)",
      "ftp://kivotasks.monorise.studio",
      "/relative/path",
      "https://kivotasks.monorise.studio?foo=bar",
      "https://kivotasks.monorise.studio#hash",
      "https://user:pass@kivotasks.monorise.studio",
      "",
    ]) {
      expect(monoriseAppUrl("kivotasks", { environment: "production", overrides: { kivotasks: badOverride } })).toBe(
        "https://kivotasks.monorise.studio",
      );
    }

    expect(monoriseAppUrl("unknown")).toBeUndefined();
    expect(monoriseAppUrl("toString")).toBeUndefined();
  });

  it("monoriseAppSwitchUrl koduje returnTo i opcjonalny login_hint", () => {
    expect(
      monoriseAppSwitchUrl("kivotasks", {
        environment: "production",
        loginHint: "jan@acme.test",
      }),
    ).toBe("https://kivotasks.monorise.studio/api/auth/sign-in?returnTo=%2F&login_hint=jan%40acme.test");

    expect(
      monoriseAppSwitchUrl("portal", {
        environment: "local",
        returnTo: "/pracownicy?tab=aktywni",
        loginHint: "   ",
      }),
    ).toBe("http://portal.localhost:3400/api/auth/sign-in?returnTo=%2Fpracownicy%3Ftab%3Daktywni");

    expect(monoriseAppSwitchUrl("nieznana")).toBeUndefined();
  });
});
