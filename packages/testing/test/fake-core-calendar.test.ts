import { coreEvents, uuidv7 } from "@monorise-team/events";
import { describe, expect, it } from "vitest";
import {
  CORE_DIRECTORY_READ_SCOPE,
  CORE_EVENTS_READ_SCOPE,
  CORE_PERMISSIONS_READ_SCOPE,
  buildCalendarUpdatedEvent,
  checkErrorEnvelope,
  createFakeCore,
  easterSunday,
  polishStatutoryHolidays,
  type FakeCompanyCalendar,
} from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";

async function fetchMachineToken(
  fakeCore: Awaited<ReturnType<typeof createFakeCore>>,
  scope: string,
  credentials = { clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
): Promise<string> {
  const response = await fakeCore.fetch(`${ISSUER}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      resource: CORE_API,
      scope,
    }),
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { access_token: string };
  return body.access_token;
}

describe("polishStatutoryHolidays i easterSunday (ADR-0107)", () => {
  it("wylicza Niedzielę Wielkanocną oraz wszystkie święta ustawowe (z Wigilią od 2025 roku)", () => {
    expect(easterSunday(2024)).toBe("2024-03-31");
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(easterSunday(2028)).toBe("2028-04-16");

    // 2024: 13 dni ustawowo wolnych (bez 24 grudnia)
    const holidays2024 = polishStatutoryHolidays(2024);
    expect(holidays2024).toHaveLength(13);
    expect(holidays2024.some((d) => d.date === "2024-12-24")).toBe(false);
    expect(holidays2024.map((d) => d.date)).toEqual([...holidays2024.map((d) => d.date)].sort());

    // 2025: 14 dni ustawowo wolnych (z Wigilią)
    const holidays2025 = polishStatutoryHolidays(2025);
    expect(holidays2025).toHaveLength(14);
    expect(holidays2025.find((d) => d.date === "2025-12-24")).toEqual({
      date: "2025-12-24",
      name: "Wigilia Bożego Narodzenia",
      kind: "STATUTORY",
    });

    // 2026: komplet 14 świąt z polskimi nazwami w kolejności chronologicznej
    expect(polishStatutoryHolidays(2026)).toEqual([
      { date: "2026-01-01", name: "Nowy Rok", kind: "STATUTORY" },
      { date: "2026-01-06", name: "Święto Trzech Króli", kind: "STATUTORY" },
      { date: "2026-04-05", name: "Niedziela Wielkanocna", kind: "STATUTORY" },
      { date: "2026-04-06", name: "Poniedziałek Wielkanocny", kind: "STATUTORY" },
      { date: "2026-05-01", name: "Święto Pracy", kind: "STATUTORY" },
      { date: "2026-05-03", name: "Święto Konstytucji 3 Maja", kind: "STATUTORY" },
      { date: "2026-05-24", name: "Zielone Świątki", kind: "STATUTORY" },
      { date: "2026-06-04", name: "Boże Ciało", kind: "STATUTORY" },
      { date: "2026-08-15", name: "Wniebowzięcie Najświętszej Maryi Panny", kind: "STATUTORY" },
      { date: "2026-11-01", name: "Wszystkich Świętych", kind: "STATUTORY" },
      { date: "2026-11-11", name: "Narodowe Święto Niepodległości", kind: "STATUTORY" },
      { date: "2026-12-24", name: "Wigilia Bożego Narodzenia", kind: "STATUTORY" },
      { date: "2026-12-25", name: "Pierwszy dzień Bożego Narodzenia", kind: "STATUTORY" },
      { date: "2026-12-26", name: "Drugi dzień Bożego Narodzenia", kind: "STATUTORY" },
    ]);

    expect(() => polishStatutoryHolidays(1999)).toThrow(RangeError);
    expect(() => polishStatutoryHolidays(2101)).toThrow(RangeError);
    expect(() => polishStatutoryHolidays(2026.5)).toThrow(RangeError);
  });
});

describe("createFakeCore — kalendarz dni wolnych firmy (GET /products/{productKey}/directory/calendar)", () => {
  it("zwraca święta ustawowe i dni wolne firmy posortowane po dacie (przykład Acme 2026: sobota 15 sierpnia i wolny piątek 14 sierpnia)", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [
        { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
        { key: "timotime", name: "TimoTime", clientId: "timotime-web", clientSecret: "sekret-timotime" },
      ],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("hirahr");
    acme.grantEntitlement("timotime");

    // 15 sierpnia 2026 wypada w sobotę -> Acme wyznacza wolny piątek 14 sierpnia 2026 (art. 130 § 2 KP)
    expect(new Date("2026-08-15T00:00:00.000Z").getUTCDay()).toBe(6);
    const aug14 = acme.addDayOff({
      date: "2026-08-14",
      name: "Dzień wolny za 15 sierpnia",
    });
    expect(aug14.id).toBeTruthy();

    // Dzień wolny na inny rok (2027) nie powinien trafić do odpowiedzi dla 2026
    const may4NextYear = acme.addDayOff({
      date: "2027-05-04",
      name: "Dzień wolny za majówkę",
    });

    // Dzień wolny innej firmy (Beta) nie może przenikać do kalendarza Acme
    const beta = core.organization({ name: "Beta", domain: "beta.test" });
    beta.grantEntitlement("hirahr");
    beta.addDayOff({ date: "2026-06-05", name: "Długi weekend Beta" });

    const hirahrToken = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);

    const res2026 = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2026`,
      { headers: { Authorization: `Bearer ${hirahrToken}` } },
    );
    expect(res2026.status).toBe(200);
    const body2026 = (await res2026.json()) as {
      data: FakeCompanyCalendar;
      meta: { requestId: string };
      error: null;
    };
    expect(body2026.error).toBeNull();
    expect(body2026.meta.requestId).toMatch(/^req_/);
    expect(body2026.data.year).toBe(2026);
    expect(body2026.data.days).toHaveLength(15);

    // Lista jest posortowana po dacie rosnąco
    const dates2026 = body2026.data.days.map((d) => d.date);
    expect(dates2026).toEqual([...dates2026].sort());

    // 14 sierpnia (COMPANY_DAY_OFF z id) znajduje się bezpośrednio przed 15 sierpnia (STATUTORY bez id)
    const idx14 = body2026.data.days.findIndex((d) => d.date === "2026-08-14");
    const idx15 = body2026.data.days.findIndex((d) => d.date === "2026-08-15");
    expect(idx14).toBeGreaterThan(-1);
    expect(idx15).toBe(idx14 + 1);
    expect(body2026.data.days[idx14]).toEqual({
      id: aug14.id,
      date: "2026-08-14",
      name: "Dzień wolny za 15 sierpnia",
      kind: "COMPANY_DAY_OFF",
    });
    expect(body2026.data.days[idx15]).toEqual({
      date: "2026-08-15",
      name: "Wniebowzięcie Najświętszej Maryi Panny",
      kind: "STATUTORY",
    });
    expect("id" in body2026.data.days[idx15]!).toBe(false);

    // Brak dnia z 2027 ani dnia firmy Beta
    expect(body2026.data.days.some((d) => d.date === "2027-05-04")).toBe(false);
    expect(body2026.data.days.some((d) => d.date === "2026-06-05")).toBe(false);

    // Kalendarz 2027 zawiera 14 świąt + dzień wolny firmy z 2027
    const res2027 = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2027`,
      { headers: { Authorization: `Bearer ${hirahrToken}` } },
    );
    expect(res2027.status).toBe(200);
    const body2027 = (await res2027.json()) as { data: FakeCompanyCalendar };
    expect(body2027.data.year).toBe(2027);
    expect(body2027.data.days).toHaveLength(15);
    expect(body2027.data.days.find((d) => d.date === "2027-05-04")).toEqual({
      id: may4NextYear.id,
      date: "2027-05-04",
      name: "Dzień wolny za majówkę",
      kind: "COMPANY_DAY_OFF",
    });

    // Usunięcie dnia wolnego znosi go z odpowiedzi
    acme.removeDayOff(aug14.id);
    const afterRemoveRes = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2026`,
      { headers: { Authorization: `Bearer ${hirahrToken}` } },
    );
    expect(afterRemoveRes.status).toBe(200);
    const afterRemoveBody = (await afterRemoveRes.json()) as { data: FakeCompanyCalendar };
    expect(afterRemoveBody.data.days).toHaveLength(14);
    expect(afterRemoveBody.data.days.some((d) => d.date === "2026-08-14")).toBe(false);

    // Licznik wywołań operacji directoryCalendar
    expect(core.calls("directoryCalendar")).toBe(3);
    expect(core.calls.directoryCalendar).toBe(3);
  });

  it("obsługuje daysOff w seedOrganization, skrajne lata 2000 i 2100 oraz awarie failNext(directoryCalendar)", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const seeded = core.seedOrganization({
      name: "Acme",
      domain: "acme.test",
      entitlements: ["timotime"],
      daysOff: [{ date: "2026-08-14", name: "Dzień wolny za 15 sierpnia" }],
    });

    const token = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });

    // Wstrzyknięcie awarii 503 dla directoryCalendar (scenariusz niedostępności Core z ADR-0107)
    core.failNext("directoryCalendar", { status: 503 });
    const unavailableRes = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/calendar?organizationId=${seeded.organization.id}&year=2026`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const faultCheck = await checkErrorEnvelope(unavailableRes, {
      expectedStatus: 503,
      expectedCode: "SERVICE_UNAVAILABLE",
      requireEmptyDetails: true,
    });
    expect(faultCheck.passed).toBe(true);

    // Skrajne poprawne lata: 2000 (13 świąt) i 2100 (14 świąt)
    const res2000 = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/calendar?organizationId=${seeded.organization.id}&year=2000`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res2000.status).toBe(200);
    expect(((await res2000.json()) as { data: FakeCompanyCalendar }).data.days).toHaveLength(13);

    const res2100 = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/calendar?organizationId=${seeded.organization.id}&year=2100`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res2100.status).toBe(200);
    expect(((await res2100.json()) as { data: FakeCompanyCalendar }).data.days).toHaveLength(14);

    // Dzień wolny z seedOrganization jest obecny w 2026
    const res2026 = await core.fetch(
      `${CORE_API}/core/v1/products/timotime/directory/calendar?organizationId=${seeded.organization.id}&year=2026`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res2026.status).toBe(200);
    expect(((await res2026.json()) as { data: FakeCompanyCalendar }).data.days).toHaveLength(15);
    expect(core.calls("directoryCalendar")).toBe(4);
  });

  it("wymusza token maszynowy z zakresem core:directory.read, zgodność klienta, Entitlement, 404 i 422", async () => {
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: [
        { key: "hirahr", clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
        { key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" },
      ],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("hirahr");

    const noEntOrg = core.organization({ name: "BrakPlanu", domain: "brak.test" });
    const unknownOrgId = uuidv7();

    const dirToken = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE);
    const permOnlyToken = await fetchMachineToken(core, CORE_PERMISSIONS_READ_SCOPE);
    const timotimeDirToken = await fetchMachineToken(core, CORE_DIRECTORY_READ_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });

    // Brak tokenu -> 401 UNAUTHENTICATED
    const unauth = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2026`,
    );
    expect((await checkErrorEnvelope(unauth, { expectedStatus: 401, expectedCode: "UNAUTHENTICATED" })).passed).toBe(
      true,
    );

    // Brak zakresu core:directory.read -> 403 PERMISSION_DENIED
    const wrongScope = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2026`,
      { headers: { Authorization: `Bearer ${permOnlyToken}` } },
    );
    expect(
      (await checkErrorEnvelope(wrongScope, { expectedStatus: 403, expectedCode: "PERMISSION_DENIED" })).passed,
    ).toBe(true);

    // Klient innego produktu -> 403 PERMISSION_DENIED
    const wrongClient = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${acme.id}&year=2026`,
      { headers: { Authorization: `Bearer ${timotimeDirToken}` } },
    );
    expect(
      (await checkErrorEnvelope(wrongClient, { expectedStatus: 403, expectedCode: "PERMISSION_DENIED" })).passed,
    ).toBe(true);

    // Nieznany produkt -> 404 NOT_FOUND
    const unknownProduct = await core.fetch(
      `${CORE_API}/core/v1/products/kivotasks/directory/calendar?organizationId=${acme.id}&year=2026`,
      { headers: { Authorization: `Bearer ${dirToken}` } },
    );
    expect((await checkErrorEnvelope(unknownProduct, { expectedStatus: 404, expectedCode: "NOT_FOUND" })).passed).toBe(
      true,
    );

    // Nieznana firma -> 404 NOT_FOUND
    const unknownOrg = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${unknownOrgId}&year=2026`,
      { headers: { Authorization: `Bearer ${dirToken}` } },
    );
    expect((await checkErrorEnvelope(unknownOrg, { expectedStatus: 404, expectedCode: "NOT_FOUND" })).passed).toBe(
      true,
    );

    // Firma bez aktywnego Entitlement -> 403 PERMISSION_DENIED
    const noEnt = await core.fetch(
      `${CORE_API}/core/v1/products/hirahr/directory/calendar?organizationId=${noEntOrg.id}&year=2026`,
      { headers: { Authorization: `Bearer ${dirToken}` } },
    );
    expect((await checkErrorEnvelope(noEnt, { expectedStatus: 403, expectedCode: "PERMISSION_DENIED" })).passed).toBe(
      true,
    );

    // Brak lub błędny year / organizationId -> 422 VALIDATION_FAILED
    const badQueries = [
      `organizationId=${acme.id}`,
      `organizationId=${acme.id}&year=`,
      `organizationId=${acme.id}&year=abc`,
      `organizationId=${acme.id}&year=1999`,
      `organizationId=${acme.id}&year=2101`,
      `organizationId=${acme.id}&year=2026.5`,
      `organizationId=${acme.id}&year=02026`,
      `year=2026`,
      `organizationId=nie-uuid&year=2026`,
    ];
    for (const qs of badQueries) {
      const badRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/directory/calendar?${qs}`, {
        headers: { Authorization: `Bearer ${dirToken}` },
      });
      expect(
        (await checkErrorEnvelope(badRes, { expectedStatus: 422, expectedCode: "VALIDATION_FAILED" })).passed,
      ).toBe(true);
    }

    // Błędne dane wejściowe w addDayOff rzucają RangeError
    expect(() => acme.addDayOff({ date: "2026-02-29", name: "Nieistniejący dzień" })).toThrow(RangeError);
    expect(() => acme.addDayOff({ date: "1999-08-14", name: "Za stary rok" })).toThrow(RangeError);
    expect(() => acme.addDayOff({ date: "2026-08-14", name: "   " })).toThrow(RangeError);
  });

  it("emituje zdarzenie organization.calendar.updated do kanału atrapy Core przez appendEvent", async () => {
    const fixedNow = new Date("2026-12-03T12:00:00.000Z");
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      now: () => fixedNow,
      products: [{ key: "timotime", clientId: "timotime-web", clientSecret: "sekret-timotime" }],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("timotime");

    // 1. Emisja z budowniczego firmy (acme.emitCalendarUpdated)
    const first = acme.emitCalendarUpdated(2026);
    expect(first).toMatchObject({
      sequence: "1",
      type: "organization.calendar.updated",
      version: 1,
      source: "core",
      organizationId: acme.id,
      resourceType: "organization",
      resourceId: acme.id,
      resourceVersion: 1,
      occurredAt: "2026-12-03T12:00:00.000Z",
      data: { year: 2026 },
    });

    // 2. Kolejna emisja z poziomu fakeCore (automatycznie rośnie resourceVersion i sequence)
    const second = core.emitCalendarUpdated(acme.id, 2027);
    expect(second.sequence).toBe("2");
    expect(second.resourceVersion).toBe(2);
    expect(second.data).toEqual({ year: 2027 });

    // 3. Zdarzenie zbudowane bezpośrednio przez buildCalendarUpdatedEvent i dodane przez appendEvent
    const manual = buildCalendarUpdatedEvent({
      organizationId: acme.id,
      year: 2026,
      resourceVersion: 3,
      occurredAt: fixedNow,
    });
    const third = core.appendEvent(manual);
    expect(third.sequence).toBe("3");

    // Produkt odbiera wszystkie trzy zdarzenia z kanału i parsuje katalogiem coreEvents
    const eventsToken = await fetchMachineToken(core, CORE_EVENTS_READ_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });
    const feedRes = await core.fetch(`${CORE_API}/core/v1/products/timotime/events`, {
      headers: { Authorization: `Bearer ${eventsToken}` },
    });
    expect(feedRes.status).toBe(200);
    const feedBody = (await feedRes.json()) as { data: Array<Record<string, unknown>> };
    expect(feedBody.data).toHaveLength(3);

    for (const item of feedBody.data) {
      const { sequence: _sequence, ...envelope } = item;
      const parsed = coreEvents.parse(envelope);
      expect(parsed.status).toBe("known");
      if (parsed.status === "known") {
        expect(parsed.event.type).toBe("organization.calendar.updated");
      }
    }

    expect(() => core.emitCalendarUpdated(uuidv7(), 2026)).toThrow();
  });
});
