import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPersonRemovals, type CoreClient, type DataRetention, type PersonRemoval } from "../src/index.js";

const ACME = "01a29d32-1d44-712b-89c4-848c882f945a";
const JAN = "01a29d39-e790-769b-92da-d8437c682db5";
const OLA = "01a29d3a-27cc-7518-ada2-4ab1188fae6e";
const FILES: DataRetention = { reason: "EMPLOYEE_FILES", until: "2036-12-31" };

type Confirm = Parameters<CoreClient["completeProductDataRequest"]>[0];

/** Baza produktu w pamięci: zlecenia z wynikiem i znacznikiem, czy Core go zna. */
function setup(...rows: { id: string; employeeId?: string; retention?: DataRetention | null; confirmed?: boolean }[]) {
  const db = new Map(
    rows.map((row) => [
      row.id,
      { retention: row.retention ?? null, confirmed: row.confirmed ?? false, employeeId: row.employeeId ?? JAN },
    ]),
  );
  const list = (keep: (row: { retention: DataRetention | null; confirmed: boolean }) => boolean): PersonRemoval[] =>
    [...db]
      .filter(([, row]) => keep(row))
      .map(([requestId, { employeeId, retention }]) => ({ requestId, organizationId: ACME, employeeId, retention }));
  const failing = new Set<string>();
  const sent: { requestId: string; retention: DataRetention | null }[] = [];
  const errors: (string | null)[] = [];
  const completeProductDataRequest = vi.fn(async (input: Confirm) => {
    if (failing.has(input.path.requestId)) throw new Error("Core nie odpowiada");
    sent.push({ requestId: input.path.requestId, retention: input.body.retention });
    return {} as Awaited<ReturnType<CoreClient["completeProductDataRequest"]>>;
  });
  const store = {
    listExpired: async (today: string) => list((row) => row.retention !== null && row.retention.until < today),
    purge: vi.fn(async ({ requestId }: PersonRemoval) => {
      Object.assign(db.get(requestId)!, { retention: null, confirmed: false });
    }),
    listUnconfirmed: async () => list((row) => !row.confirmed),
    markConfirmed: async ({ requestId }: PersonRemoval) => {
      db.get(requestId)!.confirmed = true;
    },
  };
  const removals = createPersonRemovals({
    core: { completeProductDataRequest },
    productKey: "hirahr",
    store,
    onError: (_error, removal) => errors.push(removal?.requestId ?? null),
  });
  return { db, store, failing, sent, errors, removals, completeProductDataRequest };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-22T10:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createPersonRemovals (ADR-0120)", () => {
  it("potwierdza zlecenia raz, z powodem i datą zatrzymanych danych", async () => {
    const { sent, removals, completeProductDataRequest } = setup({ id: "a", retention: FILES }, { id: "b" });
    await Promise.all([removals.runOnce(), removals.runOnce()]);
    await removals.runOnce();
    expect(sent).toEqual([
      { requestId: "a", retention: FILES },
      { requestId: "b", retention: null },
    ]);
    expect(completeProductDataRequest.mock.calls[0]![0]).toMatchObject({
      path: { organizationId: ACME, requestId: "a", productKey: "hirahr" },
    });
  });

  it("po ostatnim dniu przechowywania usuwa resztę danych i zgłasza to samo zlecenie bez zatrzymanych danych", async () => {
    const { store, sent, removals } = setup({ id: "a", retention: FILES, confirmed: true });
    vi.setSystemTime(new Date("2036-12-31T23:00:00Z"));
    await removals.runOnce();
    expect(store.purge).not.toHaveBeenCalled();

    vi.setSystemTime(new Date("2037-01-01T00:00:01Z"));
    await removals.runOnce();
    await removals.runOnce();
    expect(store.purge).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([{ requestId: "a", retention: null }]);
  });

  it("ponawia nieudane potwierdzenie coraz rzadziej i nie wstrzymuje innych zleceń", async () => {
    const { failing, sent, errors, removals, completeProductDataRequest } = setup(
      { id: "a" },
      { id: "b", employeeId: OLA },
    );
    failing.add("a");
    const stop = removals.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([{ requestId: "b", retention: null }]);

    await vi.advanceTimersByTimeAsync(3 * 60_000);
    // Próby po 0, 15, 45 i 105 sekundach
    expect(errors).toEqual(["a", "a", "a", "a"]);

    failing.clear();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(sent).toHaveLength(2);

    stop();
    const calls = completeProductDataRequest.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(completeProductDataRequest).toHaveBeenCalledTimes(calls);
  });

  it("awaria bazy produktu nie zatrzymuje sprawdzania w tle", async () => {
    const { store, sent, errors, removals } = setup({ id: "a" });
    vi.spyOn(store, "listExpired").mockRejectedValueOnce(new Error("baza nie odpowiada"));
    const stop = removals.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toEqual([null]);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(sent).toEqual([{ requestId: "a", retention: null }]);
    stop();
  });
});
