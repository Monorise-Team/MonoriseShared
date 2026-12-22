import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CoreApiError,
  CoreApiUnavailableError,
  createStorageLimit,
  type CoreClient,
  type UsageStatus,
} from "../src/index.js";

const ACME = "01a29d32-1d44-712b-89c4-848c882f945a";
const GLOBEX = "01a29d32-1d44-712b-89c4-848c882f945b";
const MINUTE = 60_000;
const LIMIT = 1000;

/** Atrapa raportu: inne produkty trzymają `others` bajtów, a `files` to pliki w badanym produkcie. */
function setup(options: { others?: number } = {}) {
  const files = new Map([
    [ACME, 100],
    [GLOBEX, 0],
  ]);
  const errors: unknown[] = [];
  const core = {
    others: options.others ?? 0,
    failure: null as Error | null,
    reports: [] as { organizationId: string; used: number }[],
  };
  const reportProductUsage = vi.fn(async (input: Parameters<CoreClient["reportProductUsage"]>[0]) => {
    if (core.failure) throw core.failure;
    const { used } = input.body;
    core.reports.push({ organizationId: input.path.organizationId, used });
    const total = used + core.others;
    const status: UsageStatus = { limitKey: "storage.bytes", used: total, limit: LIMIT, state: "OK" };
    return status;
  });
  const limit = createStorageLimit({
    core: { reportProductUsage },
    productKey: "kivotasks",
    measure: async (organizationId) => files.get(organizationId) ?? 0,
    onError: (error) => errors.push(error),
  });
  return { core, files, errors, limit, reportProductUsage };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createStorageLimit (ADR-0121)", () => {
  it("daje produktowi limit firmy pomniejszony o pliki innych produktów i pamięta go minutę", async () => {
    const { core, limit, reportProductUsage } = setup({ others: 420 });
    const [first, second] = await Promise.all([limit.allowance(ACME), limit.allowance(ACME)]);
    expect(first).toEqual({ quotaBytes: 580, limitBytes: LIMIT, otherProductsBytes: 420 });
    expect(second).toEqual(first);
    expect(reportProductUsage).toHaveBeenCalledTimes(1);
    expect(reportProductUsage.mock.calls[0]![0]).toMatchObject({
      path: { productKey: "kivotasks", organizationId: ACME },
      body: { limitKey: "storage.bytes", used: 100 },
    });

    core.others = 2000;
    await vi.advanceTimersByTimeAsync(MINUTE - 1);
    expect(await limit.allowance(ACME)).toEqual(first);
    await vi.advanceTimersByTimeAsync(1);
    // Inne produkty zajęły już cały limit, więc ten nie doda nic nowego
    expect(await limit.allowance(ACME)).toEqual({ quotaBytes: 0, limitBytes: LIMIT, otherProductsBytes: 2000 });
  });

  it("po zmianie plików wysyła najwyżej jeden raport na minutę, z najnowszą sumą", async () => {
    const { core, files, limit } = setup();
    limit.changed(ACME);
    await vi.advanceTimersByTimeAsync(0);
    expect(core.reports).toEqual([{ organizationId: ACME, used: 100 }]);

    for (const used of [200, 300, 250]) {
      files.set(ACME, used);
      limit.changed(ACME);
      await vi.advanceTimersByTimeAsync(10_000);
    }
    expect(core.reports).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(core.reports.slice(1)).toEqual([{ organizationId: ACME, used: 250 }]);
    // Bez kolejnych zmian nic więcej nie wychodzi
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(core.reports).toHaveLength(2);
  });

  it("zmiana w trakcie raportu trafia do następnego", async () => {
    const { core, files, limit, reportProductUsage } = setup();
    let finish!: () => void;
    reportProductUsage.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return { limitKey: "storage.bytes", used: 100, limit: LIMIT, state: "OK" };
    });
    const running = limit.allowance(ACME);
    await vi.advanceTimersByTimeAsync(0);
    files.set(ACME, 700);
    limit.changed(ACME);
    finish();
    await running;
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(core.reports).toEqual([{ organizationId: ACME, used: 700 }]);
  });

  it("gdy Core nie odpowiada, nie blokuje plików, ponawia coraz rzadziej i nadrabia po powrocie", async () => {
    const { core, files, errors, limit, reportProductUsage } = setup();
    core.failure = new CoreApiUnavailableError("Core nie odpowiada");
    expect(await limit.allowance(ACME)).toBeNull();
    expect(errors).toEqual([core.failure]);
    // W tej samej minucie kolejne pliki nie czekają na Core
    expect(await limit.allowance(ACME)).toBeNull();
    expect(reportProductUsage).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(reportProductUsage).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3 * MINUTE);
    expect(reportProductUsage).toHaveBeenCalledTimes(2);

    files.set(ACME, 480);
    core.failure = null;
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(core.reports).toEqual([{ organizationId: ACME, used: 480 }]);
    expect(await limit.allowance(ACME)).toMatchObject({ quotaBytes: LIMIT });
  });

  it("odmowy Core nie ponawia sam, tylko przy następnej zmianie", async () => {
    const { core, limit, reportProductUsage } = setup();
    core.failure = new CoreApiError({
      status: 403,
      code: "PERMISSION_DENIED",
      message: "Brak zakresu",
      details: [],
      requestId: "req_1",
    });
    limit.changed(ACME);
    await vi.advanceTimersByTimeAsync(120 * MINUTE);
    expect(reportProductUsage).toHaveBeenCalledTimes(1);
    limit.changed(ACME);
    await vi.advanceTimersByTimeAsync(0);
    expect(reportProductUsage).toHaveBeenCalledTimes(2);
  });

  it("dobowe przeliczenie zgłasza wszystkie firmy, także gdy jedna się nie uda", async () => {
    const { core, errors, limit, reportProductUsage } = setup();
    reportProductUsage.mockRejectedValueOnce(new CoreApiUnavailableError("chwilowa awaria"));
    async function* companies() {
      yield ACME;
      yield GLOBEX;
    }
    await limit.reportAll(companies());
    expect(errors).toHaveLength(1);
    expect(core.reports).toEqual([{ organizationId: GLOBEX, used: 0 }]);
  });
});
