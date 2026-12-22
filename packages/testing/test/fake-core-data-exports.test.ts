import { CoreApiError, createCoreClient } from "@monorise-team/sdk";
import { createDataExports } from "@monorise-team/sdk/exports";
import { describe, expect, it } from "vitest";
import { CORE_AUDIT_WRITE_SCOPE, CORE_DATA_REQUESTS_WRITE_SCOPE, createFakeCore } from "../src/index.js";

const ISSUER = "https://auth.core.test";
const CORE_API = "https://api.core.test";
const KIVOTASKS = { key: "kivotasks", name: "KivoTasks", clientId: "kivotasks-web", clientSecret: "sekret-kivotasks" };
const HIRAHR = { key: "hirahr", name: "HiraHR", clientId: "hirahr-web", clientSecret: "sekret-hirahr" };

async function setup() {
  let currentTime = new Date("2026-12-22T10:00:00.000Z");
  const core = await createFakeCore({
    issuer: ISSUER,
    coreApiUrl: CORE_API,
    now: () => currentTime,
    products: [{ ...KIVOTASKS, scopes: [CORE_DATA_REQUESTS_WRITE_SCOPE, CORE_AUDIT_WRITE_SCOPE] }, HIRAHR],
  });
  const acme = core.organization({ name: "Acme", domain: "acme.test" });
  acme.grantEntitlement("kivotasks");
  const anna = acme.addEmployee({
    firstName: "Anna",
    lastName: "Nowak",
    email: "anna@acme.test",
    isOwner: true,
    products: ["kivotasks"],
  });
  const jan = acme.addEmployee({
    firstName: "Jan",
    lastName: "Kowalski",
    email: "jan@acme.test",
    products: ["kivotasks"],
  });

  const userClient = async (accountId: string) =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () => acme.signUserToken(accountId, { audience: CORE_API }),
    });

  const machineClient = (clientId = KIVOTASKS.clientId, scope = CORE_DATA_REQUESTS_WRITE_SCOPE) =>
    createCoreClient({
      baseUrl: CORE_API,
      fetch: core.fetch,
      getAccessToken: () =>
        core.issuer.signMachineToken({
          clientId,
          scope,
          audience: CORE_API,
          now: currentTime,
        }),
    });

  const advanceMs = (ms: number) => {
    currentTime = new Date(currentTime.getTime() + ms);
  };

  return { core, acme, anna, jan, userClient, machineClient, advanceMs };
}

async function statusOf(promise: Promise<unknown>): Promise<number> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(CoreApiError);
  return (error as CoreApiError).status;
}

describe("createFakeCore — eksport danych firmy (ADR-0120)", () => {
  it("obsługuje cały przebieg z prawdziwym archiwum ZIP, dostęp tylko dla Ownera i pobranie pliku", async () => {
    const { core, acme, anna, jan, userClient, machineClient } = await setup();
    const owner = await userClient(anna.accountId);
    const member = await userClient(jan.accountId);

    // Tylko Owner może zlecać, przeglądać i pobierać eksporty firmy.
    expect(await statusOf(member.createDataExport())).toBe(403);
    expect(await statusOf(member.listDataExports())).toBe(403);

    const created = await owner.createDataExport();
    expect(created.status).toBe("PREPARING");
    expect(created.parts.map((part) => [part.product, part.name])).toEqual([
      [null, "Firma i pracownicy"],
      ["kivotasks", "KivoTasks"],
    ]);
    expect(core.publishedEvents()).toMatchObject([
      {
        type: "organization.data_export.requested",
        organizationId: acme.id,
        resourceType: "data_export",
        resourceId: created.id,
        data: { exportId: created.id },
      },
    ]);

    // Drugi eksport w ciągu 24 godzin dostaje 409.
    expect(await statusOf(owner.createDataExport())).toBe(409);

    // Produkt uruchamia pętlę z SDK i wysyła prawdziwy plik ZIP.
    const errors: unknown[] = [];
    const exporter = createDataExports({
      core: machineClient(),
      productKey: "kivotasks",
      title: "KivoTasks",
      fetch: core.fetch,
      onError: (error) => errors.push(error),
      collect: async (writer) => {
        await writer.addTable({
          name: "zadania",
          description: "Zadania firmy Acme",
          columns: [{ key: "title", label: "Tytuł", value: (row: { title: string }) => row.title }],
          rows: [{ title: "Przygotować raport" }],
        });
      },
    });
    await exporter.runOnce();
    expect(errors).toEqual([]);

    // Po ukończeniu części produktu eksport czeka jeszcze na część samego Core.
    expect(core.dataExports(acme.id)[0]!.status).toBe("PREPARING");
    core.completeCoreDataExportPart(created.id);

    const [ready] = core.dataExports(acme.id);
    expect(ready!.status).toBe("READY");
    expect(ready!.readyAt).not.toBeNull();
    expect(ready!.expiresAt).not.toBeNull();

    const kivoPart = ready!.parts.find((part) => part.product === "kivotasks")!;
    expect(kivoPart.files).toHaveLength(1);
    const storedFile = kivoPart.files[0]!;
    expect(storedFile.name).toBe("KivoTasks-1.zip");
    // Sygnatura lokalnego nagłówka pliku ZIP: PK\x03\x04.
    expect([...storedFile.bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);

    // Zwykły pracownik nie dostanie adresu pobrania.
    expect(
      await statusOf(member.createDataExportDownload({ path: { exportId: created.id, fileId: storedFile.id } })),
    ).toBe(403);

    const listed = await owner.listDataExports();
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]!.status).toBe("READY");

    const download = await owner.createDataExportDownload({ path: { exportId: created.id, fileId: storedFile.id } });
    const response = await core.fetch(download.url);
    expect(response.status).toBe(200);
    const downloadedBytes = new Uint8Array(await response.arrayBuffer());
    expect(downloadedBytes).toEqual(storedFile.bytes);

    // Pomocnik requestDataExport tworzy kolejne zlecenie, a reset() czyści stan.
    const second = core.requestDataExport(acme.id);
    expect(second.id).not.toBe(created.id);
    expect(core.dataExports(acme.id)).toHaveLength(2);
    core.reset();
    expect(core.dataExports(acme.id)).toEqual([]);
  });

  it("pilnuje zakresu, własnego produktu, dzierżawy, numeru próby, rozmiaru pliku i ukończonych części", async () => {
    const { core, acme, machineClient, advanceMs } = await setup();
    const created = core.requestDataExport(acme.id);
    const kivo = machineClient();
    const wrongScope = machineClient(KIVOTASKS.clientId, CORE_AUDIT_WRITE_SCOPE);

    // Brak zakresu albo cudzy produkt: 403.
    expect(await statusOf(wrongScope.claimProductDataExport({ path: { productKey: "kivotasks" } }))).toBe(403);
    expect(await statusOf(kivo.claimProductDataExport({ path: { productKey: "hirahr" } }))).toBe(403);

    const claim1 = await kivo.claimProductDataExport({ path: { productKey: "kivotasks" } });
    expect(claim1).toMatchObject({
      organizationId: acme.id,
      organizationName: "Acme",
      exportId: created.id,
      attempt: 1,
    });
    // Aktywna dzierżawa blokuje kolejne pobranie.
    expect(await kivo.claimProductDataExport({ path: { productKey: "kivotasks" } })).toBeNull();

    // Po 30 minutach dzierżawa wygasa i pojawia się nowa próba.
    advanceMs(30 * 60 * 1000);
    const claim2 = await kivo.claimProductDataExport({ path: { productKey: "kivotasks" } });
    expect(claim2).toMatchObject({ exportId: created.id, attempt: 2 });

    // Stara próba (attempt 1) dostaje 409 przy dodawaniu pliku i potwierdzeniu.
    expect(
      await statusOf(
        kivo.createProductDataExportFile({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 1, sizeBytes: 4 },
        }),
      ),
    ).toBe(409);
    expect(
      await statusOf(
        kivo.completeProductDataExport({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 1 },
        }),
      ),
    ).toBe(409);

    // Potwierdzenie bez żadnego pliku: 409.
    expect(
      await statusOf(
        kivo.completeProductDataExport({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 2 },
        }),
      ),
    ).toBe(409);

    // Rejestracja pliku i wysyłka z innym rozmiarem: 403 na PUT i potem 409 przy potwierdzeniu.
    const upload = await kivo.createProductDataExportFile({
      path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
      body: { attempt: 2, sizeBytes: 4 },
    });
    const wrongPut = await core.fetch(upload.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/zip" },
      body: new Uint8Array([1, 2, 3]),
    });
    expect(wrongPut.status).toBe(403);
    expect(
      await statusOf(
        kivo.completeProductDataExport({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 2 },
        }),
      ),
    ).toBe(409);

    // Poprawna wysyłka pozwala zakończyć część.
    const okPut = await core.fetch(upload.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/zip" },
      body: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    });
    expect(okPut.status).toBe(200);
    await kivo.completeProductDataExport({
      path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
      body: { attempt: 2 },
    });

    // Ukończona część odrzuca nowe pliki (409) i potwierdzenie dla innej próby (409).
    expect(
      await statusOf(
        kivo.createProductDataExportFile({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 2, sizeBytes: 4 },
        }),
      ),
    ).toBe(409);
    expect(
      await statusOf(
        kivo.completeProductDataExport({
          path: { organizationId: acme.id, exportId: created.id, productKey: "kivotasks" },
          body: { attempt: 1 },
        }),
      ),
    ).toBe(409);
  });
});
