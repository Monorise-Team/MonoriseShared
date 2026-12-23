import { describe, expect, it, vi } from "vitest";
import { createCoreAdminClient } from "../src/admin/index.js";
import { CoreApiError, CoreApiMissingTokenError, CoreApiUnavailableError, paginate } from "../src/index.js";

const BASE_URL = "http://localhost:3200";
const ACME = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const GRANT = "01936f4e-a222-7c3d-9e2f-0a1b2c3d4e02";
const meta = { requestId: "req_test" };

const respond = (status: number, body: unknown) => Response.json(body, { status });
const retry = { attempts: 3, baseDelayMs: 0, maxDelayMs: 0 };

describe("createCoreAdminClient", () => {
  it("sends the operator token and names the company in the path", async () => {
    const fetch = vi.fn(async () => respond(200, { data: { id: ACME, name: "Acme" }, meta, error: null }));
    const admin = createCoreAdminClient({ baseUrl: BASE_URL, getAccessToken: () => "token-ola", fetch });

    const organization = await admin.getOrganization({ path: { organizationId: ACME } });

    expect(organization.name).toBe("Acme");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/core/admin/v1/organizations/${ACME}`);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer token-ola");
  });

  it("never repeats a support entry, because the ticket request is not idempotent", async () => {
    const fetch = vi.fn(async () => respond(503, {}));
    const admin = createCoreAdminClient({ baseUrl: BASE_URL, getAccessToken: () => "token-ola", fetch, retry });

    await expect(
      admin.createSupportAccessEntry({
        path: { organizationId: ACME, grantId: GRANT },
        body: { product: "timotime" },
        retry,
      }),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);

    // Pozostałe zmiany mają `Idempotency-Key`, więc ponowienie jest bezpieczne
    fetch.mockClear();
    fetch.mockRejectedValue(new TypeError("fetch failed"));
    const request = { products: ["timotime"], durationHours: 4, reason: "Trwa atak na konta firmy" };
    await expect(
      admin.createEmergencyAccessRequest({ path: { organizationId: ACME }, body: request }),
    ).rejects.toBeInstanceOf(CoreApiUnavailableError);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("throws the same errors and paginates like the main client", async () => {
    const error = { code: "PERMISSION_DENIED", message: "Prośbę zatwierdza inny operator", details: [] };
    const fetch = vi.fn(async (input: string) => {
      if (input.includes("/approve")) return respond(403, { data: null, meta, error });
      const second = input.includes("cursor=2");
      return respond(200, {
        data: [{ id: second ? "b" : "a" }],
        meta: { ...meta, nextCursor: second ? null : "2" },
        error: null,
      });
    });
    const admin = createCoreAdminClient({ baseUrl: BASE_URL, getAccessToken: () => "token-ola", fetch });

    const approval = admin.approveEmergencyAccessRequest({ path: { organizationId: ACME, requestId: GRANT } });
    await expect(approval).rejects.toMatchObject({ name: "CoreApiError", code: "PERMISSION_DENIED", status: 403 });
    await expect(approval).rejects.toBeInstanceOf(CoreApiError);

    const ids: string[] = [];
    for await (const organization of paginate(admin.listOrganizations)) ids.push(organization.id);
    expect(ids).toEqual(["a", "b"]);

    const signedOut = createCoreAdminClient({ baseUrl: BASE_URL, getAccessToken: () => null, fetch });
    await expect(signedOut.listOrganizations()).rejects.toBeInstanceOf(CoreApiMissingTokenError);
  });
});
