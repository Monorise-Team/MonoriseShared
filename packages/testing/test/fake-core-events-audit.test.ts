import {
  createEventConsumer,
  createEventFeedPoller,
  hirahrAbsenceApproved,
  hirahrAbsenceCancelled,
  hirahrEvents,
  kivotasksProjectChanged,
  organizationUpdated,
  toPublishableProductEvent,
  uuidv7,
  type FeedCursorStore,
  type ProcessedEventStore,
  type ResourceVersionStore,
} from "@monorise-team/events";
import { createCoreClient } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import {
  CORE_AUDIT_WRITE_SCOPE,
  CORE_EVENTS_PUBLISH_SCOPE,
  CORE_EVENTS_READ_SCOPE,
  buildPermissionsChangedEvent,
  checkErrorEnvelope,
  createFakeCore,
} from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";

async function fetchMachineToken(
  fakeCore: Awaited<ReturnType<typeof createFakeCore>>,
  scope: string,
  credentials: { clientId: string; clientSecret: string },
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

describe("createFakeCore — kanał zdarzeń produktu (GET /products/{productKey}/events)", () => {
  it("serwuje zdarzenia z rosnącym sequence, stronicuje z nextCursor tylko dla pełnej strony i filtruje źródło oraz Entitlement", async () => {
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
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", products: ["hirahr", "timotime"] });

    // Firma Beta nie ma Entitlement dla timotime — jej zdarzenia nie mogą trafić do timotime
    const beta = core.organization({ name: "Beta", domain: "beta.test" });
    beta.grantEntitlement("hirahr");
    const piotr = beta.addEmployee({ firstName: "Piotr", lastName: "Beta", products: ["hirahr"] });

    const e1 = core.appendEvent(
      buildPermissionsChangedEvent({
        organizationId: acme.id,
        accountId: anna.accountId,
        authzRevision: 2,
        traceId: "0123456789abcdef0123456789abcdef",
      }),
    );
    const e2 = core.appendEvent(
      hirahrAbsenceApproved.create({
        source: "hirahr",
        organizationId: acme.id,
        resourceType: "absence",
        resourceId: uuidv7(),
        resourceVersion: 1,
        data: { employeeId: anna.employeeId, startDate: "2026-12-07", endDate: "2026-12-11" },
      }),
    );
    // Zdarzenie z samego timotime — nigdy nie wraca do timotime
    const e3 = core.appendEvent(
      organizationUpdated.create({
        source: "timotime",
        organizationId: acme.id,
        resourceType: "organization",
        resourceId: acme.id,
        resourceVersion: 1,
        data: { changed: ["timeZone"] },
      }),
    );
    // Zdarzenie firmy Beta (brak Entitlement dla timotime)
    const e4 = core.appendEvent(
      hirahrAbsenceApproved.create({
        source: "hirahr",
        organizationId: beta.id,
        resourceType: "absence",
        resourceId: uuidv7(),
        resourceVersion: 1,
        data: { employeeId: piotr.employeeId, startDate: "2026-12-14", endDate: "2026-12-15" },
      }),
    );

    expect([e1.sequence, e2.sequence, e3.sequence, e4.sequence]).toEqual(["1", "2", "3", "4"]);
    expect(core.publishedEvents()).toHaveLength(4);

    const timotimeToken = await fetchMachineToken(core, CORE_EVENTS_READ_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });

    // Strona 1 (limit=2): timotime widzi dokładnie 2 zdarzenia (e1, e2), więc strona jest pełna -> nextCursor = "2"
    const page1Res = await core.fetch(`${CORE_API}/core/v1/products/timotime/events?limit=2`, {
      headers: { Authorization: `Bearer ${timotimeToken}` },
    });
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as {
      data: Array<Record<string, unknown>>;
      meta: { requestId: string; nextCursor: string | null };
      error: null;
    };
    expect(page1.error).toBeNull();
    expect(page1.data.map((item) => item.sequence)).toEqual(["1", "2"]);
    expect(page1.meta.nextCursor).toBe("2");
    // Odpowiedź zgodna z ProductEventList (bez nadmiarowego traceId)
    expect("traceId" in page1.data[0]!).toBe(false);

    // Strona 2 (cursor=2, limit=2): brak dalszych zdarzeń -> pusta lista, nextCursor = null
    const page2Res = await core.fetch(`${CORE_API}/core/v1/products/timotime/events?cursor=2&limit=2`, {
      headers: { Authorization: `Bearer ${timotimeToken}` },
    });
    expect(page2Res.status).toBe(200);
    const page2 = (await page2Res.json()) as {
      data: Array<Record<string, unknown>>;
      meta: { nextCursor: string | null };
    };
    expect(page2.data).toEqual([]);
    expect(page2.meta.nextCursor).toBeNull();

    // Domyślny limit (100): 2 < 100 -> nextCursor = null
    const allRes = await core.fetch(`${CORE_API}/core/v1/products/timotime/events?cursor=0`, {
      headers: { Authorization: `Bearer ${timotimeToken}` },
    });
    expect(allRes.status).toBe(200);
    const allPage = (await allRes.json()) as {
      data: Array<{ id: string }>;
      meta: { nextCursor: string | null };
    };
    expect(allPage.data.map((i) => i.id)).toEqual([e1.id, e2.id]);
    expect(allPage.meta.nextCursor).toBeNull();

    // Walidacja parametrów: błędny kursor, limit > 500, limit = 0
    for (const qs of ["cursor=-1", "cursor=01", "cursor=abc", "cursor=", "limit=0", "limit=501", "limit=abc"]) {
      const badRes = await core.fetch(`${CORE_API}/core/v1/products/timotime/events?${qs}`, {
        headers: { Authorization: `Bearer ${timotimeToken}` },
      });
      const check = await checkErrorEnvelope(badRes, { expectedStatus: 422, expectedCode: "VALIDATION_FAILED" });
      expect(check.passed).toBe(true);
    }

    // Zły klient (timotime próbuje czytać kanał hirahr) -> 403
    const crossProduct = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      headers: { Authorization: `Bearer ${timotimeToken}` },
    });
    expect(crossProduct.status).toBe(403);

    // Brak zakresu core:events.read -> 403
    const publishOnlyToken = await fetchMachineToken(core, CORE_EVENTS_PUBLISH_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });
    const noScope = await core.fetch(`${CORE_API}/core/v1/products/timotime/events`, {
      headers: { Authorization: `Bearer ${publishOnlyToken}` },
    });
    expect(noScope.status).toBe(403);

    // resetEvents czyści kanał i licznik sequence
    core.resetEvents();
    expect(core.publishedEvents()).toEqual([]);
    const afterReset = core.appendEvent(
      buildPermissionsChangedEvent({ organizationId: acme.id, accountId: anna.accountId, authzRevision: 3 }),
    );
    expect(afterReset.sequence).toBe("1");
  });
});

describe("createFakeCore — publikacja zdarzeń produktu (POST /products/{productKey}/events)", () => {
  it("waliduje paczkę 1–50, prefiks typu, idempotentność po id (duplikat vs 409 CONFLICT) i dopisuje ze source=productKey", async () => {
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
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", products: ["hirahr"] });

    const hirahrToken = await fetchMachineToken(core, CORE_EVENTS_PUBLISH_SCOPE, {
      clientId: "hirahr-web",
      clientSecret: "sekret-hirahr",
    });

    const eventId = uuidv7();
    const absenceId = uuidv7();
    const baseEvent = {
      id: eventId,
      organizationId: acme.id,
      type: "hirahr.absence.approved",
      version: 1,
      resourceType: "absence",
      resourceId: absenceId,
      resourceVersion: 1,
      occurredAt: "2026-12-01T10:00:00.000Z",
      data: { employeeId: anna.employeeId, startDate: "2026-12-07", endDate: "2026-12-11" },
    };

    // 1. Poprawna publikacja -> 202 { accepted: 1, duplicates: 0 }
    const okRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: [baseEvent] }),
    });
    expect(okRes.status).toBe(202);
    expect(((await okRes.json()) as { data: unknown }).data).toEqual({ accepted: 1, duplicates: 0 });
    expect(core.publishedEvents()).toHaveLength(1);
    expect(core.publishedEvents()[0]?.source).toBe("hirahr");
    expect(core.publishedEvents()[0]?.sequence).toBe("1");

    // 2. Powtórne wysłanie tego samego id i tej samej treści (nawet z inną kolejnością kluczy w data) -> duplikat
    const dupRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        events: [
          {
            ...baseEvent,
            occurredAt: "2026-12-01T10:00:00Z",
            data: { endDate: "2026-12-11", startDate: "2026-12-07", employeeId: anna.employeeId },
          },
        ],
      }),
    });
    expect(dupRes.status).toBe(202);
    expect(((await dupRes.json()) as { data: unknown }).data).toEqual({ accepted: 0, duplicates: 1 });
    expect(core.publishedEvents()).toHaveLength(1);

    // 3. To samo id z inną treścią w partii z nowym zdarzeniem -> 409 CONFLICT, nic z partii nie dopisane
    const conflictRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        events: [
          { ...baseEvent, id: uuidv7(), resourceVersion: 2 },
          { ...baseEvent, data: { employeeId: anna.employeeId, startDate: "2026-12-07", endDate: "2026-12-12" } },
        ],
      }),
    });
    const conflictCheck = await checkErrorEnvelope(conflictRes, { expectedStatus: 409, expectedCode: "CONFLICT" });
    expect(conflictCheck.passed).toBe(true);
    expect(core.publishedEvents()).toHaveLength(1);

    // 4. Pusty zbiór zdarzeń -> 422
    const emptyRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: [] }),
    });
    expect(emptyRes.status).toBe(422);

    // 5. Ponad 50 zdarzeń -> 422
    const fiftyOne = Array.from({ length: 51 }, () => ({ ...baseEvent, id: uuidv7() }));
    const tooManyRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: fiftyOne }),
    });
    expect(tooManyRes.status).toBe(422);

    // 6. Typ bez prefiksu `${productKey}.` -> 422
    const badPrefixRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: [{ ...baseEvent, id: uuidv7(), type: "timotime.entry.created" }] }),
    });
    const badPrefixCheck = await checkErrorEnvelope(badPrefixRes, {
      expectedStatus: 422,
      expectedCode: "VALIDATION_FAILED",
    });
    expect(badPrefixCheck.passed).toBe(true);

    // 7. Firma bez aktywnego Entitlement -> 403
    const noPlanOrg = core.organization({ name: "BezPlanu" });
    const noEntRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: [{ ...baseEvent, id: uuidv7(), organizationId: noPlanOrg.id }] }),
    });
    expect(noEntRes.status).toBe(403);

    // 8. Duplikat tego samego id w obrębie jednej paczki -> { accepted: 1, duplicates: 1 }
    const sameBatchEvent = { ...baseEvent, id: uuidv7(), resourceVersion: 3 };
    const sameBatchDupRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ events: [sameBatchEvent, sameBatchEvent] }),
    });
    expect(sameBatchDupRes.status).toBe(202);
    expect(((await sameBatchDupRes.json()) as { data: unknown }).data).toEqual({ accepted: 1, duplicates: 1 });
    expect(core.publishedEvents()).toHaveLength(2);

    // 9. Pole data > 16 KB -> 422
    const oversizedRes = await core.fetch(`${CORE_API}/core/v1/products/hirahr/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hirahrToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        events: [{ ...baseEvent, id: uuidv7(), data: { blob: "x".repeat(17_000) } }],
      }),
    });
    expect(oversizedRes.status).toBe(422);
  });
});

describe("createFakeCore — zdarzenia skierowane (ADR-0128)", () => {
  async function acmeWithProducts() {
    const keys = ["kivotasks", "hirahr", "fynrafinance", "timotime"] as const;
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      products: keys.map((key) => ({ key, name: key, clientId: `${key}-web`, clientSecret: `sekret-${key}` })),
    });
    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    for (const key of keys) acme.grantEntitlement(key);

    const clientFor = (key: (typeof keys)[number]) =>
      createCoreClient({
        baseUrl: CORE_API,
        fetch: core.fetch,
        getAccessToken: () =>
          fetchMachineToken(core, `${CORE_EVENTS_PUBLISH_SCOPE} ${CORE_EVENTS_READ_SCOPE}`, {
            clientId: `${key}-web`,
            clientSecret: `sekret-${key}`,
          }),
      });
    const projectId = uuidv7();
    const event = toPublishableProductEvent(
      kivotasksProjectChanged.create({
        source: "kivotasks",
        organizationId: acme.id,
        resourceType: "project",
        resourceId: projectId,
        resourceVersion: 1,
        data: { projectId, name: "Nowy magazyn", status: "STARTED", archived: false },
      }),
    );
    return { core, clientFor, event };
  }

  it("daje zdarzenie tylko odbiorcom, bez ich listy w kopercie", async () => {
    const { core, clientFor, event } = await acmeWithProducts();
    const kivotasks = clientFor("kivotasks");
    await kivotasks.publishProductEvents({ path: { productKey: "kivotasks" }, body: { events: [event] } });
    expect(core.publishedEvents()[0]?.recipients).toEqual(["hirahr", "fynrafinance"]);

    for (const [key, sees] of [
      ["hirahr", true],
      ["fynrafinance", true],
      ["timotime", false],
      ["kivotasks", false],
    ] as const) {
      const page = await clientFor(key).listProductEvents({ path: { productKey: key } });
      expect(page.items.some((item) => item.id === event.id)).toBe(sees);
      expect(page.items.every((item) => !("recipients" in item))).toBe(true);
    }
  });

  it("odrzuca brak odbiorców, inną listę i dane spoza schematu", async () => {
    const { clientFor, event } = await acmeWithProducts();
    const { recipients: _recipients, ...withoutRecipients } = event;
    for (const wrong of [
      withoutRecipients,
      { ...event, recipients: ["hirahr"] },
      { ...event, type: "kivotasks.issue.created" },
      { ...event, data: { ...event.data, description: "Tajny opis" } },
    ]) {
      await expect(
        clientFor("kivotasks").publishProductEvents({ path: { productKey: "kivotasks" }, body: { events: [wrong] } }),
      ).rejects.toMatchObject({ status: 422 });
    }
  });
});

describe("createFakeCore — wpisy audytu produktu (POST /organizations/{organizationId}/audit-log)", () => {
  it("zapisuje wpisy audytu z walidacją prefiksu akcji, actorAccountId, Entitlement oraz Idempotency-Key", async () => {
    const fixedNow = new Date("2026-12-01T11:30:00.000Z");
    const core = await createFakeCore({
      issuer: ISSUER,
      coreApiUrl: CORE_API,
      now: () => fixedNow,
      products: [{ key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" }],
    });

    const acme = core.organization({ name: "Acme", domain: "acme.test" });
    acme.grantEntitlement("hirahr");
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", products: ["hirahr"] });

    const otherOrg = core.organization({ name: "Inna", domain: "inna.test" });
    const obcy = otherOrg.addEmployee({ firstName: "Obcy", lastName: "Konto" });

    const token = await fetchMachineToken(core, CORE_AUDIT_WRITE_SCOPE, {
      clientId: "hirahr-web",
      clientSecret: "sekret-hirahr",
    });

    const absenceId = uuidv7();
    const payload = {
      action: "hirahr.absence.approved",
      resourceType: "absence",
      resourceId: absenceId,
      actorAccountId: anna.accountId,
      metadata: { days: 5 },
    };

    // 1. Poprawny wpis -> 201 { id, createdAt }
    const okRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": "audit-req-1",
      },
      body: JSON.stringify(payload),
    });
    expect(okRes.status).toBe(201);
    const okBody = (await okRes.json()) as { data: { id: string; createdAt: string }; error: null };
    expect(okBody.error).toBeNull();
    expect(okBody.data.createdAt).toBe("2026-12-01T11:30:00.000Z");

    expect(core.auditEntries()).toEqual([
      {
        id: okBody.data.id,
        organizationId: acme.id,
        productKey: "hirahr",
        productName: "HiraHR",
        clientId: "hirahr-web",
        actorType: "PRODUCT",
        actorAccountId: anna.accountId,
        action: "hirahr.absence.approved",
        resourceType: "absence",
        resourceId: absenceId,
        metadata: { days: 5 },
        createdAt: "2026-12-01T11:30:00.000Z",
      },
    ]);

    // 2. Powtórzenie z tym samym Idempotency-Key i tą samą treścią -> 201 z Idempotency-Replayed: true
    const replayRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": "audit-req-1",
      },
      body: JSON.stringify(payload),
    });
    expect(replayRes.status).toBe(201);
    expect(replayRes.headers.get("idempotency-replayed")).toBe("true");
    expect(((await replayRes.json()) as { data: unknown }).data).toEqual(okBody.data);
    expect(core.auditEntries()).toHaveLength(1);

    // 3. Ten sam Idempotency-Key z inną treścią -> 409 CONFLICT
    const conflictRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": "audit-req-1",
      },
      body: JSON.stringify({ ...payload, metadata: { days: 6 } }),
    });
    expect(conflictRes.status).toBe(409);

    // 4. Akcja bez prefiksu klucza produktu -> 422 VALIDATION_FAILED
    const badActionRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, action: "timotime.entry.approved" }),
    });
    const badActionCheck = await checkErrorEnvelope(badActionRes, {
      expectedStatus: 422,
      expectedCode: "VALIDATION_FAILED",
    });
    expect(badActionCheck.passed).toBe(true);

    // 5. actorAccountId z innej firmy -> 422
    const foreignActorRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, actorAccountId: obcy.accountId }),
    });
    expect(foreignActorRes.status).toBe(422);

    // 6. Firma bez aktywnego Entitlement -> 403
    const noEntRes = await core.fetch(`${CORE_API}/core/v1/organizations/${otherOrg.id}/audit-log`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, actorAccountId: null }),
    });
    expect(noEntRes.status).toBe(403);

    // 7. Pominięte metadata domyślnie {}, a metadata > 4 KB -> 422
    const defaultMetaRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "hirahr.absence.cancelled",
        resourceType: "absence",
        resourceId: absenceId,
      }),
    });
    expect(defaultMetaRes.status).toBe(201);
    expect(core.auditEntries()[1]?.metadata).toEqual({});
    expect(core.auditEntries()[1]?.actorAccountId).toBeNull();

    const oversizedMetaRes = await core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/audit-log`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, metadata: { blob: "x".repeat(5_000) } }),
    });
    expect(oversizedMetaRes.status).toBe(422);

    core.resetAuditEntries();
    expect(core.auditEntries()).toEqual([]);
  });
});

describe("Integracja K-05 (ADR-0105): HiraHR SDK -> atrapa Core -> TimoTime EventFeedPoller", () => {
  it("publikuje zdarzenia nieobecności przez @monorise-team/sdk jako hirahr i odbiera je jako timotime przez createEventFeedPoller", async () => {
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
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", products: ["hirahr", "timotime"] });

    const hirahrToken = await fetchMachineToken(
      core,
      `${CORE_EVENTS_PUBLISH_SCOPE} ${CORE_EVENTS_READ_SCOPE} ${CORE_AUDIT_WRITE_SCOPE}`,
      { clientId: "hirahr-web", clientSecret: "sekret-hirahr" },
    );
    const timotimeToken = await fetchMachineToken(core, CORE_EVENTS_READ_SCOPE, {
      clientId: "timotime-web",
      clientSecret: "sekret-timotime",
    });

    const hirahrSdk = createCoreClient({
      baseUrl: CORE_API,
      getAccessToken: () => hirahrToken,
      fetch: core.fetch,
    });
    const timotimeSdk = createCoreClient({
      baseUrl: CORE_API,
      getAccessToken: () => timotimeToken,
      fetch: core.fetch,
    });

    const absence1Id = uuidv7();
    const absence2Id = uuidv7();

    // HiraHR tworzy zdarzenia zgodne ze schematem hirahrEvents i wysyła je przez SDK
    const approved1 = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: acme.id,
      resourceType: "absence",
      resourceId: absence1Id,
      resourceVersion: 1,
      occurredAt: new Date("2026-12-01T10:00:00.000Z"),
      data: { employeeId: anna.employeeId, startDate: "2026-12-07", endDate: "2026-12-11" },
    });
    const approved2 = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: acme.id,
      resourceType: "absence",
      resourceId: absence2Id,
      resourceVersion: 1,
      occurredAt: new Date("2026-12-01T10:05:00.000Z"),
      data: { employeeId: anna.employeeId, startDate: "2026-12-21", endDate: "2026-12-23" },
    });
    const cancelled2 = hirahrAbsenceCancelled.create({
      source: "hirahr",
      organizationId: acme.id,
      resourceType: "absence",
      resourceId: absence2Id,
      resourceVersion: 2,
      occurredAt: new Date("2026-12-01T10:10:00.000Z"),
      data: { employeeId: anna.employeeId, startDate: "2026-12-21", endDate: "2026-12-23" },
    });

    const toPublishItem = (envelope: typeof approved1 | typeof cancelled2) => ({
      id: envelope.id,
      organizationId: envelope.organizationId!,
      type: envelope.type,
      version: envelope.version,
      resourceType: envelope.resourceType,
      resourceId: envelope.resourceId,
      resourceVersion: envelope.resourceVersion,
      occurredAt: envelope.occurredAt,
      data: envelope.data,
    });

    const publishResult = await hirahrSdk.publishProductEvents({
      path: { productKey: "hirahr" },
      body: { events: [toPublishItem(approved1), toPublishItem(approved2), toPublishItem(cancelled2)] },
    });
    expect(publishResult).toEqual({ accepted: 3, duplicates: 0 });

    const auditResult = await hirahrSdk.createProductAuditEntry({
      path: { organizationId: acme.id },
      body: {
        action: "hirahr.absence.approved",
        resourceType: "absence",
        resourceId: absence1Id,
        actorAccountId: anna.accountId,
        metadata: { startDate: "2026-12-07", endDate: "2026-12-11" },
      },
    });
    expect(auditResult.id).toBeTruthy();
    expect(core.auditEntries()).toHaveLength(1);

    // HiraHR nie dostaje z powrotem własnych zdarzeń z kanału
    const hirahrSelfFeed = await hirahrSdk.listProductEvents({ path: { productKey: "hirahr" } });
    expect(hirahrSelfFeed).toEqual({ items: [], nextCursor: null });

    // TimoTime pobiera kanał przez createEventFeedPoller i parsuje katalogiem hirahrEvents
    const processedKeys = new Set<string>();
    const versions = new Map<string, number>();
    const projectedAbsences = new Map<string, { employeeId: string; startDate: string; endDate: string }>();

    const processed: ProcessedEventStore<undefined> = {
      async isProcessed(_tx, consumer, eventId) {
        return processedKeys.has(`${consumer}:${eventId}`);
      },
      async markProcessed(_tx, consumer, eventId) {
        processedKeys.add(`${consumer}:${eventId}`);
      },
    };
    const resourceVersions: ResourceVersionStore<undefined> = {
      async get(_tx, resourceType, resourceId, type) {
        return versions.get(`${type}:${resourceType}:${resourceId}`) ?? null;
      },
    };

    const consumer = createEventConsumer({
      consumer: "timotime",
      catalog: hirahrEvents,
      processed,
      resourceVersions,
      handlers: {
        "hirahr.absence.approved": async (event) => {
          projectedAbsences.set(event.resourceId, { ...event.data });
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
        "hirahr.absence.cancelled": async (event) => {
          projectedAbsences.delete(event.resourceId);
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
      },
    });

    let storedCursor: string | null = null;
    const cursorStore: FeedCursorStore = {
      async load() {
        return storedCursor;
      },
      async save(sequence) {
        storedCursor = sequence;
      },
    };

    const poller = createEventFeedPoller({
      consumer,
      cursor: cursorStore,
      limit: 2,
      fetchPage: (after, limit) =>
        timotimeSdk.listProductEvents({
          path: { productKey: "timotime" },
          query: { ...(after !== null ? { cursor: after } : {}), limit },
        }),
    });

    const firstRun = await poller.runOnce();
    expect(firstRun).toEqual({
      processed: 3,
      duplicate: 0,
      stale: 0,
      ignored: 0,
      pages: 2,
      cursor: "3",
      caughtUp: true,
    });
    expect(storedCursor).toBe("3");

    // Nieobecność 1 aktywna, nieobecność 2 usunięta po cancelled
    expect([...projectedAbsences.entries()]).toEqual([
      [absence1Id, { employeeId: anna.employeeId, startDate: "2026-12-07", endDate: "2026-12-11" }],
    ]);

    // Kolejny przebieg jest pusty
    const secondRun = await poller.runOnce();
    expect(secondRun).toEqual({
      processed: 0,
      duplicate: 0,
      stale: 0,
      ignored: 0,
      pages: 1,
      cursor: "3",
      caughtUp: true,
    });

    expect(core.calls("publishProductEvents")).toBe(1);
    expect(core.calls("createProductAuditEntry")).toBe(1);
    expect(core.calls("listProductEvents")).toBe(4);
  });
});
