import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MONORISE_APP_URLS, monoriseAppEnvironment, monoriseAppSwitchUrl, monoriseAppUrl } from "../apps.js";

describe("MONORISE_APP_URLS", () => {
  it("jest głęboko zamrożony i zawiera dokładne adresy lokalne, testowe i produkcyjne", () => {
    assert.equal(Object.isFrozen(MONORISE_APP_URLS), true);
    assert.equal(Object.isFrozen(MONORISE_APP_URLS.local), true);
    assert.equal(Object.isFrozen(MONORISE_APP_URLS.staging), true);
    assert.equal(Object.isFrozen(MONORISE_APP_URLS.production), true);

    assert.deepEqual(MONORISE_APP_URLS, {
      local: {
        portal: "http://portal.localhost:3400",
        avenmail: "http://aven-mail.localhost:3000",
        fynrafinance: "http://fynrafinance.localhost:3700",
        hirahr: "http://hirahr.localhost:3600",
        kivotasks: "http://kivotasks.localhost:3500",
        timotime: "http://timo-time.localhost:3300",
      },
      staging: {
        portal: "https://portal.staging.monorise.studio",
        avenmail: "https://aven-mail.staging.monorise.studio",
        fynrafinance: "https://fynrafinance.staging.monorise.studio",
        hirahr: "https://hirahr.staging.monorise.studio",
        kivotasks: "https://kivotasks.staging.monorise.studio",
        timotime: "https://timo-time.staging.monorise.studio",
      },
      production: {
        portal: "https://portal.monorise.studio",
        avenmail: "https://aven-mail.monorise.studio",
        fynrafinance: "https://fynrafinance.monorise.studio",
        hirahr: "https://hirahr.monorise.studio",
        kivotasks: "https://kivotasks.monorise.studio",
        timotime: "https://timo-time.monorise.studio",
      },
    });
  });
});

describe("monoriseAppEnvironment", () => {
  it("rozpoznaje adresy lokalne, testowe i produkcyjne aplikacji oraz logowania", () => {
    for (const url of ["http://kivotasks.localhost:3500", "http://localhost:3100", "http://127.0.0.1:3400/app"]) {
      assert.equal(monoriseAppEnvironment(url), "local", url);
    }
    for (const environment of ["staging", "production"]) {
      for (const url of Object.values(MONORISE_APP_URLS[environment])) {
        assert.equal(monoriseAppEnvironment(url), environment, url);
      }
    }
    assert.equal(monoriseAppEnvironment("https://auth.staging.monorise.studio"), "staging");
    assert.equal(monoriseAppEnvironment(new URL("https://auth.monorise.studio/sign-in")), "production");
  });

  it("zwraca null dla obcych i podobnych adresów oraz tekstu, który nie jest adresem", () => {
    for (const url of [
      "https://kivotasks-pr-1.example.test",
      "https://kivotasks.staging.monorise.studio.example.test",
      "https://inne.monorise.studio",
      "http://kivotasks.monorise.studio",
      "https://kivotasks.monorise.studio:8443",
      "https://localhost.example.test",
      "",
      "kivotasks",
    ]) {
      assert.equal(monoriseAppEnvironment(url), null, url);
    }
  });
});

describe("monoriseAppUrl", () => {
  it("zwraca adresy dla środowiska produkcyjnego (domyślnie), lokalnego i testowego", () => {
    assert.equal(monoriseAppUrl("timotime"), "https://timo-time.monorise.studio");
    assert.equal(monoriseAppUrl("portal", { environment: "production" }), "https://portal.monorise.studio");
    assert.equal(monoriseAppUrl("kivotasks", { environment: "local" }), "http://kivotasks.localhost:3500");
    assert.equal(monoriseAppUrl("kivotasks", { environment: "staging" }), "https://kivotasks.staging.monorise.studio");
    assert.equal(monoriseAppUrl("avenmail", { environment: "local" }), "http://aven-mail.localhost:3000");
  });

  it("zwraca undefined dla nieznanych kluczy aplikacji i metod prototypu", () => {
    assert.equal(monoriseAppUrl("unknown"), undefined);
    assert.equal(monoriseAppUrl("toString"), undefined);
    assert.equal(monoriseAppUrl("__proto__"), undefined);
  });

  it("stosuje poprawne nadpisania bez końcowego ukośnika i ignoruje nieprawidłowe", () => {
    assert.equal(
      monoriseAppUrl("kivotasks", {
        environment: "production",
        overrides: { kivotasks: "https://kivotasks-preview.example.test/" },
      }),
      "https://kivotasks-preview.example.test",
    );

    assert.equal(
      monoriseAppUrl("kivotasks", {
        environment: "local",
        overrides: { kivotasks: "https://preview.example.test/app///" },
      }),
      "https://preview.example.test/app",
    );

    for (const badOverride of [
      "javascript:alert(1)",
      "ftp://kivotasks.monorise.studio",
      "/relative",
      "https://kivotasks.monorise.studio?foo=bar",
      "https://kivotasks.monorise.studio#hash",
      "https://user:pass@kivotasks.monorise.studio",
      "   ",
    ]) {
      assert.equal(
        monoriseAppUrl("kivotasks", {
          environment: "production",
          overrides: { kivotasks: badOverride },
        }),
        "https://kivotasks.monorise.studio",
      );
    }
  });
});

describe("monoriseAppSwitchUrl", () => {
  it("buduje adres logowania dla Jana przechodzącego do KivoTasks", () => {
    assert.equal(
      monoriseAppSwitchUrl("kivotasks", {
        environment: "production",
        loginHint: "jan@acme.test",
      }),
      "https://kivotasks.monorise.studio/api/auth/sign-in?returnTo=%2F&login_hint=jan%40acme.test",
    );
  });

  it("koduje własne returnTo i pomija pusty loginHint", () => {
    assert.equal(
      monoriseAppSwitchUrl("timotime", {
        environment: "local",
        returnTo: "/tasks?view=mine",
      }),
      "http://timo-time.localhost:3300/api/auth/sign-in?returnTo=%2Ftasks%3Fview%3Dmine",
    );

    assert.equal(
      monoriseAppSwitchUrl("portal", {
        environment: "production",
        loginHint: "   ",
      }),
      "https://portal.monorise.studio/api/auth/sign-in?returnTo=%2F",
    );
  });

  it("obsługuje nadpisanie adresu i zwraca undefined dla nieznanej aplikacji", () => {
    assert.equal(
      monoriseAppSwitchUrl("hirahr", {
        overrides: { hirahr: "https://hirahr-preview.example.test/" },
        loginHint: "anna@acme.test",
      }),
      "https://hirahr-preview.example.test/api/auth/sign-in?returnTo=%2F&login_hint=anna%40acme.test",
    );

    assert.equal(monoriseAppSwitchUrl("nieznana", { loginHint: "jan@acme.test" }), undefined);
  });
});
