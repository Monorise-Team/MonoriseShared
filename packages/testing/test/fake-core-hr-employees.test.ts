import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import { CORE_AUDIT_WRITE_SCOPE, CORE_EMPLOYEES_SYNC_SCOPE, createFakeCore } from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };
const TIMOTIME = { key: "timotime", name: "TimoTime", clientId: "timotime-web", clientSecret: "sekret-timotime" };
const FULL_TIME = { "1": 480, "2": 480, "3": 480, "4": 480, "5": 480, "6": 0, "7": 0 };

type FakeCore = Awaited<ReturnType<typeof createFakeCore>>;

async function fetchMachineToken(
  core: FakeCore,
  scope: string,
  credentials: { clientId: string; clientSecret: string },
): Promise<string> {
  const response = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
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
  return ((await response.json()) as { access_token: string }).access_token;
}

/** Atrapa Core z HiraHR (z zakresem `core:employees.sync`) i TimoTime (bez niego) oraz firmą Acme z domeną. */
async function setup() {
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    products: [{ ...HIRAHR, scopes: [CORE_EMPLOYEES_SYNC_SCOPE, CORE_AUDIT_WRITE_SCOPE] }, TIMOTIME],
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("hirahr");
  acme.grantEntitlement("timotime");
  const token = await fetchMachineToken(core, CORE_EMPLOYEES_SYNC_SCOPE, HIRAHR);
  const sdk = createCoreClient({ baseUrl: CORE_API, getAccessToken: () => token, fetch: core.fetch });
  return { core, acme, token, sdk };
}

async function expectCoreError(promise: Promise<unknown>, status: number, code: string): Promise<CoreApiError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  expect((error as CoreApiError).status).toBe(status);
  expect((error as CoreApiError).code).toBe(code);
  return error as CoreApiError;
}

describe("createFakeCore — zatrudnianie z produktu kadrowego (POST hr/employees, ADR-0106)", () => {
  it("tworzy pracownika bez konta, zapisuje zdarzenie organization.employee.created i wpis dziennika", async () => {
    const { core, acme, sdk } = await setup();

    const created = await sdk.createHrEmployee({
      path: { organizationId: acme.id },
      body: {
        firstName: "Anna",
        lastName: "Nowak",
        workEmail: "Anna.Nowak@ACME.test",
        jobTitle: "Magazynierka",
        workSchedule: FULL_TIME,
      },
    });

    expect(created).toEqual({
      id: expect.any(String),
      accountId: null,
      accountStatus: null,
      firstName: "Anna",
      lastName: "Nowak",
      workEmail: "anna.nowak@acme.test",
      jobTitle: "Magazynierka",
      workSchedule: FULL_TIME,
      status: "ACTIVE",
    });
    expect(core.calls.createHrEmployee).toBe(1);
    expect(acme.data.employees.get(created.id)).toMatchObject({ jobTitle: "Magazynierka", version: 1 });

    const [event] = core.publishedEvents();
    expect(event).toMatchObject({
      type: "organization.employee.created",
      source: "core",
      organizationId: acme.id,
      resourceType: "employee",
      resourceId: created.id,
      resourceVersion: 1,
      data: { status: "ACTIVE", changed: [] },
    });
    expect(core.auditEntries()).toEqual([
      expect.objectContaining({
        organizationId: acme.id,
        productKey: "hirahr",
        actorType: "PRODUCT",
        actorAccountId: null,
        action: "employee.created",
        resourceType: "employee",
        resourceId: created.id,
      }),
    ]);
  });

  it("odrzuca e-mail spoza zweryfikowanej domeny (422) i już używany w firmie (409)", async () => {
    const { acme, sdk } = await setup();
    acme.addEmployee({ firstName: "Jan", lastName: "Kowalski", email: "jan@acme.test" });

    const outside = await expectCoreError(
      sdk.createHrEmployee({
        path: { organizationId: acme.id },
        body: { firstName: "Ola", lastName: "Lis", workEmail: "ola@gmail.com" },
      }),
      422,
      "EMAIL_DOMAIN_NOT_ALLOWED",
    );
    expect(outside.details).toEqual([expect.objectContaining({ field: "workEmail" })]);

    await expectCoreError(
      sdk.createHrEmployee({
        path: { organizationId: acme.id },
        body: { firstName: "Jan", lastName: "Drugi", workEmail: "JAN@acme.test" },
      }),
      409,
      "CONFLICT",
    );
  });

  it("powtórzony Idempotency-Key oddaje ten sam wynik, a inna treść z tym kluczem daje 409", async () => {
    const { core, acme, token } = await setup();
    const post = (body: unknown) =>
      core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/hr/employees`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": "hire-1" },
        body: JSON.stringify(body),
      });

    const first = await post({ firstName: "Anna", lastName: "Nowak" });
    const replay = await post({ lastName: "Nowak", firstName: "Anna" });
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
    const firstBody = (await first.json()) as { data: { id: string } };
    const replayBody = (await replay.json()) as { data: { id: string } };
    expect(replayBody.data.id).toBe(firstBody.data.id);
    expect(acme.data.employees.size).toBe(1);

    const conflict = await post({ firstName: "Ola", lastName: "Lis" });
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: { code: string } }).error.code).toBe("CONFLICT");
  });

  it("wymaga zakresu core:employees.sync (nie ma go domyślnie) i aktywnego dostępu firmy do produktu", async () => {
    const { core, acme } = await setup();

    // TimoTime ma domyślne zakresy, bez core:employees.sync: Core nie wyda takiego tokenu
    const denied = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: TIMOTIME.clientId,
        client_secret: TIMOTIME.clientSecret,
        resource: CORE_API,
        scope: CORE_EMPLOYEES_SYNC_SCOPE,
      }),
    });
    expect(denied.status).toBeGreaterThanOrEqual(400);

    // Token HiraHR bez tego zakresu
    const auditOnly = await fetchMachineToken(core, CORE_AUDIT_WRITE_SCOPE, HIRAHR);
    const withoutScope = createCoreClient({ baseUrl: CORE_API, getAccessToken: () => auditOnly, fetch: core.fetch });
    await expectCoreError(
      withoutScope.createHrEmployee({ path: { organizationId: acme.id }, body: { firstName: "A", lastName: "B" } }),
      403,
      "PERMISSION_DENIED",
    );

    // Firma bez dostępu do HiraHR
    const beta = core.organization({ name: "Beta", domain: "beta.test" });
    const token = await fetchMachineToken(core, CORE_EMPLOYEES_SYNC_SCOPE, HIRAHR);
    const sdk = createCoreClient({ baseUrl: CORE_API, getAccessToken: () => token, fetch: core.fetch });
    await expectCoreError(
      sdk.createHrEmployee({ path: { organizationId: beta.id }, body: { firstName: "A", lastName: "B" } }),
      403,
      "PERMISSION_DENIED",
    );
  });
});

describe("createFakeCore — zmiany kadrowe z produktu kadrowego (PATCH hr/employees/{employeeId}, ADR-0106)", () => {
  it("zmienia stanowisko, grafik i status, podnosi wersję i zapisuje zmienione pola w zdarzeniu i dzienniku", async () => {
    const { core, acme, sdk } = await setup();
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", jobTitle: "Magazynierka" });

    const updated = await sdk.updateHrEmployee({
      path: { organizationId: acme.id, employeeId: anna.employeeId },
      body: { jobTitle: "Kierowniczka magazynu", workSchedule: FULL_TIME, status: "FORMER" },
    });

    expect(updated).toMatchObject({
      id: anna.employeeId,
      accountId: anna.accountId,
      accountStatus: "ACTIVE",
      jobTitle: "Kierowniczka magazynu",
      workSchedule: FULL_TIME,
      status: "FORMER",
    });
    expect(acme.data.employees.get(anna.employeeId)?.version).toBe(2);
    expect(core.publishedEvents()).toEqual([
      expect.objectContaining({
        type: "organization.employee.updated",
        resourceId: anna.employeeId,
        resourceVersion: 2,
        data: { status: "FORMER", changed: ["jobTitle", "workSchedule", "status"] },
      }),
    ]);
    expect(core.auditEntries()).toEqual([
      expect.objectContaining({
        action: "employee.updated",
        resourceId: anna.employeeId,
        metadata: { fields: ["jobTitle", "workSchedule", "status"] },
      }),
    ]);
  });

  it("zmiana bez efektu niczego nie zapisuje", async () => {
    const { core, acme, sdk } = await setup();
    const anna = acme.addEmployee({ firstName: "Anna", lastName: "Nowak", jobTitle: "Magazynierka" });

    const same = await sdk.updateHrEmployee({
      path: { organizationId: acme.id, employeeId: anna.employeeId },
      body: { jobTitle: "Magazynierka", status: "ACTIVE" },
    });

    expect(same.jobTitle).toBe("Magazynierka");
    expect(acme.data.employees.get(anna.employeeId)?.version).toBe(1);
    expect(core.publishedEvents()).toEqual([]);
    expect(core.auditEntries()).toEqual([]);
  });

  it("nieznany pracownik daje 404, zanonimizowany 409, pusta zmiana 422, a awarię wstrzykuje failNext", async () => {
    const { core, acme, sdk } = await setup();
    const gone = acme.addEmployee({ firstName: "Piotr", lastName: "Zet", createAccount: false, status: "ANONYMIZED" });

    await expectCoreError(
      sdk.updateHrEmployee({
        path: { organizationId: acme.id, employeeId: "0193a000-0000-7000-8000-000000000001" },
        body: { jobTitle: "Kierowca" },
      }),
      404,
      "NOT_FOUND",
    );
    await expectCoreError(
      sdk.updateHrEmployee({ path: { organizationId: acme.id, employeeId: gone.employeeId }, body: { jobTitle: "X" } }),
      409,
      "CONFLICT",
    );
    await expectCoreError(
      sdk.updateHrEmployee({ path: { organizationId: acme.id, employeeId: gone.employeeId }, body: {} as never }),
      422,
      "VALIDATION_FAILED",
    );

    core.failNext("updateHrEmployee", { status: 503 });
    const failed = await sdk
      .updateHrEmployee({ path: { organizationId: acme.id, employeeId: gone.employeeId }, body: { jobTitle: "X" } })
      .then(
        () => null,
        (error: unknown) => error,
      );
    expect(failed).toBeInstanceOf(Error);
    expect(core.calls.updateHrEmployee).toBe(4);
  });
});
