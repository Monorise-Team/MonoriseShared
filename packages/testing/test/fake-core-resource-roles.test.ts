import { scopeOf } from "@monorise-team/permissions";
import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { describe, expect, it } from "vitest";
import {
  CORE_AUDIT_WRITE_SCOPE,
  CORE_PERMISSIONS_READ_SCOPE,
  CORE_PERMISSIONS_REGISTER_SCOPE,
  CORE_RESOURCE_ROLES_WRITE_SCOPE,
  createFakeCore,
} from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const KIVOTASKS = {
  key: "kivotasks",
  name: "KivoTasks",
  clientId: "kivotasks-web",
  clientSecret: "sekret-kivo",
};
const TIMOTIME = {
  key: "timotime",
  name: "TimoTime",
  clientId: "timotime-web",
  clientSecret: "sekret-timo",
};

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

async function setup(now?: () => Date) {
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    products: [
      {
        ...KIVOTASKS,
        scopes: [
          CORE_PERMISSIONS_REGISTER_SCOPE,
          CORE_PERMISSIONS_READ_SCOPE,
          CORE_RESOURCE_ROLES_WRITE_SCOPE,
          CORE_AUDIT_WRITE_SCOPE,
        ],
      },
      TIMOTIME,
    ],
    ...(now ? { now } : {}),
  });

  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("kivotasks");
  acme.grantEntitlement("timotime");

  const owner = acme.addEmployee({
    firstName: "Jan",
    lastName: "Kowalski",
    email: "jan@acme.test",
    isOwner: true,
    products: ["kivotasks"],
  });
  const anna = acme.addEmployee({
    firstName: "Anna",
    lastName: "Nowak",
    email: "anna@acme.test",
    products: ["kivotasks"],
  });
  const guest = acme.addEmployee({
    firstName: "Piotr",
    lastName: "Zet",
    email: "piotr@acme.test",
    products: ["kivotasks"],
  });

  const regToken = await fetchMachineToken(core, CORE_PERMISSIONS_REGISTER_SCOPE, KIVOTASKS);
  const regSdk = createCoreClient({ baseUrl: CORE_API, getAccessToken: () => regToken, fetch: core.fetch });
  await regSdk.registerProductPermissions({
    path: { productKey: "kivotasks" },
    body: [
      { key: "kivotasks.projects.read", description: "Odczyt projektu" },
      { key: "kivotasks.tasks.write", description: "Edycja zadań" },
    ],
  });
  await regSdk.registerProductRoleTemplates({
    path: { productKey: "kivotasks" },
    body: [
      {
        key: "kivotasks.project_guest",
        name: "Gość projektu",
        permissions: ["kivotasks.projects.read"],
      },
      {
        key: "kivotasks.project_editor",
        name: "Edytor projektu",
        permissions: ["kivotasks.projects.read", "kivotasks.tasks.write"],
      },
    ],
  });

  const scopeList = `${CORE_RESOURCE_ROLES_WRITE_SCOPE} ${CORE_PERMISSIONS_READ_SCOPE}`;
  const token = await fetchMachineToken(core, scopeList, KIVOTASKS);
  const sdk = createCoreClient({
    baseUrl: CORE_API,
    getAccessToken: () => (now ? fetchMachineToken(core, scopeList, KIVOTASKS) : token),
    fetch: core.fetch,
  });

  return { core, acme, owner, anna, guest, token, sdk };
}

describe("createFakeCore — gotowe role produktu na zasobie (ADR-0109)", () => {
  it("tworzy, listuje, uwzględnia w migawce uprawnień (z validUntil) i usuwa pojedyncze przypisanie", async () => {
    let currentTime = new Date("2026-06-01T10:00:00.000Z");
    const { core, acme, owner, anna, guest, sdk } = await setup(() => currentTime);
    const projectId = "project:01960000-0000-7000-8000-000000000001";

    const first = await sdk.createProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      body: {
        accountId: guest.accountId,
        roleKey: "kivotasks.project_guest",
        resourceId: projectId,
        validUntil: "2026-06-01T10:01:00.000Z",
        actorAccountId: owner.accountId,
      },
    });
    expect(first).toEqual({
      id: expect.any(String),
      accountId: guest.accountId,
      roleKey: "kivotasks.project_guest",
      resourceId: projectId,
      validUntil: "2026-06-01T10:01:00.000Z",
      grantedByAccountId: owner.accountId,
      createdAt: "2026-06-01T10:00:00.000Z",
    });

    currentTime = new Date("2026-06-01T10:00:10.000Z");
    const second = await sdk.createProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      body: {
        accountId: anna.accountId,
        roleKey: "kivotasks.project_editor",
        resourceId: projectId,
        actorAccountId: owner.accountId,
      },
    });

    const list = await sdk.listProductResourceRoles({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      query: { resourceId: projectId },
    });
    expect(list.nextCursor).toBeNull();
    expect(list.items.map((item) => item.id)).toEqual([first.id, second.id]);

    const snapshot = await sdk.getProductPermissionSnapshot({
      path: { productKey: "kivotasks" },
      query: { organizationId: acme.id, accountId: guest.accountId },
    });
    expect(snapshot.authzRevision).toBe(1);
    expect(scopeOf(snapshot, "kivotasks.projects.read", { now: currentTime })).toEqual({
      type: "LIMITED",
      unitIds: [],
      resourceIds: [projectId],
    });

    // Po upływie validUntil przypisanie nie trafia do świeżej migawki ani nie działa w scopeOf
    currentTime = new Date("2026-06-01T10:02:00.000Z");
    const expiredSnapshot = await sdk.getProductPermissionSnapshot({
      path: { productKey: "kivotasks" },
      query: { organizationId: acme.id, accountId: guest.accountId },
    });
    expect(scopeOf(expiredSnapshot, "kivotasks.projects.read", { now: currentTime })).toEqual({ type: "NONE" });

    await sdk.deleteProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks", assignmentId: first.id },
      query: { actorAccountId: owner.accountId },
    });
    expect(acme.data.accounts.get(guest.accountId)?.authzRevision).toBe(2);
    expect(core.publishedEvents().map((ev) => ({ type: ev.type, resourceId: ev.resourceId, data: ev.data }))).toEqual([
      { type: "organization.permissions.changed", resourceId: guest.accountId, data: { authzRevision: 1 } },
      { type: "organization.permissions.changed", resourceId: anna.accountId, data: { authzRevision: 1 } },
      { type: "organization.permissions.changed", resourceId: guest.accountId, data: { authzRevision: 2 } },
    ]);
    expect(
      core
        .auditEntries()
        .map((entry) => ({ action: entry.action, actorType: entry.actorType, resourceId: entry.resourceId })),
    ).toEqual([
      { action: "role.assigned", actorType: "PRODUCT", resourceId: first.id },
      { action: "role.assigned", actorType: "PRODUCT", resourceId: second.id },
      { action: "role.revoked", actorType: "PRODUCT", resourceId: first.id },
    ]);
  });

  it("obsługuje Idempotency-Key (powtórzenie 201 i konflikt 409) oraz duplikat account+role+resource", async () => {
    const { core, acme, owner, guest, token, sdk } = await setup();
    const projectId = "project:01960000-0000-7000-8000-000000000002";
    const post = (body: unknown, key: string) =>
      core.fetch(`${CORE_API}/core/v1/organizations/${acme.id}/products/kivotasks/resource-roles`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify(body),
      });

    const body = {
      accountId: guest.accountId,
      roleKey: "kivotasks.project_guest",
      resourceId: projectId,
      actorAccountId: owner.accountId,
    };
    const created = await post(body, "share-1");
    const replay = await post(
      {
        actorAccountId: owner.accountId,
        resourceId: projectId,
        roleKey: "kivotasks.project_guest",
        accountId: guest.accountId,
      },
      "share-1",
    );
    expect(created.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
    const createdJson = (await created.json()) as { data: { id: string } };
    const replayJson = (await replay.json()) as { data: { id: string } };
    expect(replayJson.data.id).toBe(createdJson.data.id);
    expect(acme.data.productResourceRoles.size).toBe(1);

    const mismatch = await post({ ...body, roleKey: "kivotasks.project_editor" }, "share-1");
    expect(mismatch.status).toBe(409);
    expect(((await mismatch.json()) as { error: { code: string } }).error.code).toBe("CONFLICT");

    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        body,
      }),
      409,
      "CONFLICT",
    );
  });

  it("zwraca APP_ACCESS_REQUIRED bez AppAccess oraz waliduje resourceId, validUntil i szablon roli", async () => {
    const { acme, owner, sdk } = await setup(() => new Date("2026-06-01T10:00:00.000Z"));
    const noAccess = acme.addEmployee({ firstName: "Ewa", lastName: "Bez", email: "ewa@acme.test" });

    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        body: {
          accountId: noAccess.accountId,
          roleKey: "kivotasks.project_guest",
          resourceId: "project:123",
          actorAccountId: owner.accountId,
        },
      }),
      409,
      "APP_ACCESS_REQUIRED",
    );

    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        body: {
          accountId: owner.accountId,
          roleKey: "kivotasks.project_guest",
          resourceId: "bad resource id",
          actorAccountId: owner.accountId,
        },
      }),
      422,
      "VALIDATION_FAILED",
    );

    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        body: {
          accountId: owner.accountId,
          roleKey: "kivotasks.project_guest",
          resourceId: "project:123",
          validUntil: "2026-06-01T09:00:00.000Z",
          actorAccountId: owner.accountId,
        },
      }),
      422,
      "VALIDATION_FAILED",
    );

    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        body: {
          accountId: owner.accountId,
          roleKey: "kivotasks.unknown_role",
          resourceId: "project:123",
          actorAccountId: owner.accountId,
        },
      }),
      404,
      "NOT_FOUND",
    );
  });

  it("odrzuca inny produkt, brak zakresu core:resource_roles.write i firmę bez uprawnienia produktu", async () => {
    const { core, acme, owner, guest, sdk } = await setup();

    // TimoTime nie ma zakresu core:resource_roles.write w domyślnych zakresach
    const deniedToken = await core.fetch(`${ISSUER}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: TIMOTIME.clientId,
        client_secret: TIMOTIME.clientSecret,
        resource: CORE_API,
        scope: CORE_RESOURCE_ROLES_WRITE_SCOPE,
      }),
    });
    expect(deniedToken.status).toBeGreaterThanOrEqual(400);

    // Token KivoTasks bez zakresu core:resource_roles.write -> 403
    const auditToken = await fetchMachineToken(core, CORE_AUDIT_WRITE_SCOPE, KIVOTASKS);
    const withoutScope = createCoreClient({ baseUrl: CORE_API, getAccessToken: () => auditToken, fetch: core.fetch });
    await expectCoreError(
      withoutScope.listProductResourceRoles({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        query: { resourceId: "project:123" },
      }),
      403,
      "PERMISSION_DENIED",
    );

    // Token KivoTasks pytający o inny produkt -> 403
    await expectCoreError(
      sdk.createProductResourceRole({
        path: { organizationId: acme.id, productKey: "timotime" },
        body: {
          accountId: guest.accountId,
          roleKey: "kivotasks.project_guest",
          resourceId: "project:123",
          actorAccountId: owner.accountId,
        },
      }),
      403,
      "PERMISSION_DENIED",
    );

    // Firma bez aktywnego Entitlement dla KivoTasks -> 403
    const beta = core.organization({ name: "Beta", domain: "beta.test" });
    await expectCoreError(
      sdk.listProductResourceRoles({
        path: { organizationId: beta.id, productKey: "kivotasks" },
        query: { resourceId: "project:123" },
      }),
      403,
      "PERMISSION_DENIED",
    );
  });

  it("masowe usuwanie odbiera role tylko wskazanego zasobu i zwraca 204 także dla pustego zasobu", async () => {
    const { core, acme, owner, anna, guest, sdk } = await setup();
    const projectA = "project:a";
    const projectB = "project:b";

    const a1 = await sdk.createProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      body: {
        accountId: guest.accountId,
        roleKey: "kivotasks.project_guest",
        resourceId: projectA,
        actorAccountId: owner.accountId,
      },
    });
    const a2 = await sdk.createProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      body: {
        accountId: anna.accountId,
        roleKey: "kivotasks.project_editor",
        resourceId: projectA,
        actorAccountId: owner.accountId,
      },
    });
    const b1 = await sdk.createProductResourceRole({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      body: {
        accountId: guest.accountId,
        roleKey: "kivotasks.project_guest",
        resourceId: projectB,
        actorAccountId: owner.accountId,
      },
    });

    core.resetEvents();
    core.resetAuditEntries();

    await sdk.deleteProductResourceRoles({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      query: { resourceId: projectA, actorAccountId: owner.accountId },
    });

    expect(
      (
        await sdk.listProductResourceRoles({
          path: { organizationId: acme.id, productKey: "kivotasks" },
          query: { resourceId: projectA },
        })
      ).items,
    ).toEqual([]);
    expect(
      (
        await sdk.listProductResourceRoles({
          path: { organizationId: acme.id, productKey: "kivotasks" },
          query: { resourceId: projectB },
        })
      ).items.map((i) => i.id),
    ).toEqual([b1.id]);

    expect(core.publishedEvents()).toHaveLength(2);
    expect(core.auditEntries().map((entry) => entry.resourceId)).toEqual([a1.id, a2.id]);
    expect(core.auditEntries().every((entry) => entry.action === "role.revoked")).toBe(true);

    // Brak przypisań również zwraca 204 bez zdarzeń
    await sdk.deleteProductResourceRoles({
      path: { organizationId: acme.id, productKey: "kivotasks" },
      query: { resourceId: "project:empty", actorAccountId: owner.accountId },
    });
    expect(core.publishedEvents()).toHaveLength(2);
  });

  it("nieznane przypisanie zwraca 404, a liczniki calls i failNext działają dla nowych operacji", async () => {
    const { core, acme, owner, sdk } = await setup();

    await expectCoreError(
      sdk.deleteProductResourceRole({
        path: {
          organizationId: acme.id,
          productKey: "kivotasks",
          assignmentId: "01960000-0000-7000-8000-000000000999",
        },
        query: { actorAccountId: owner.accountId },
      }),
      404,
      "NOT_FOUND",
    );

    core.failNext("listProductResourceRoles", { status: 503 });
    await expectCoreError(
      sdk.listProductResourceRoles({
        path: { organizationId: acme.id, productKey: "kivotasks" },
        query: { resourceId: "project:123" },
      }),
      503,
      "SERVICE_UNAVAILABLE",
    );

    expect(core.calls.deleteProductResourceRole).toBe(1);
    expect(core.calls.listProductResourceRoles).toBe(1);
  });
});
