import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDataDeletions, type DataDeletionJob, type DataDeletionsOptions } from "../src/index.js";

const ACME: DataDeletionJob = {
  organizationId: "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d",
  requestId: "01936f50-1111-7a2b-8c3d-4e5f6a7b8c9d",
  attempt: 1,
};
const BETA: DataDeletionJob = {
  organizationId: "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9e",
  requestId: "01936f50-2222-7a2b-8c3d-4e5f6a7b8c9d",
  attempt: 3,
};

function setup(jobs: DataDeletionJob[], options: Partial<DataDeletionsOptions> = {}) {
  const queue = [...jobs];
  const claim = vi.fn(async () => {
    const next = queue.shift();
    return next ? { ...next, leaseUntil: "2026-12-23T12:30:00.000Z" } : null;
  });
  const confirmed: unknown[] = [];
  const confirm = vi.fn(async ({ path, body }: { path: object; body: object }) => {
    confirmed.push({ ...path, ...body });
  });
  const core = { claimProductDataDeletion: claim, completeProductDataRequest: confirm };
  const deleteCompany = vi.fn(async (_job: DataDeletionJob, _signal: AbortSignal) => {});
  const onError = vi.fn();
  const deletions = createDataDeletions({
    core: core as unknown as DataDeletionsOptions["core"],
    productKey: "kivotasks",
    deleteCompany,
    onError,
    intervalMs: 1000,
    ...options,
  });
  const confirmation = ({ organizationId, requestId }: DataDeletionJob) => ({
    organizationId,
    requestId,
    productKey: "kivotasks",
    retention: null,
  });
  return { queue, claim, confirm, confirmed, confirmation, deleteCompany, onError, deletions };
}

describe("createDataDeletions (ADR-0120)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("deletes every claimed company and confirms it afterwards", async () => {
    const { deletions, deleteCompany, confirm, confirmed, confirmation, onError } = setup([ACME, BETA]);
    deleteCompany.mockImplementationOnce(async () => expect(confirm).not.toHaveBeenCalled());
    await Promise.all([deletions.runOnce(), deletions.runOnce()]);
    expect(deleteCompany.mock.calls.map(([job]) => job)).toEqual([ACME, BETA]);
    expect(confirmed).toEqual([confirmation(ACME), confirmation(BETA)]);
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not confirm a failed deletion and continues with the next company", async () => {
    const { deletions, deleteCompany, confirmed, confirmation, onError } = setup([ACME, BETA]);
    const failure = new Error("storage is down");
    deleteCompany.mockRejectedValueOnce(failure);
    await deletions.runOnce();
    expect(onError.mock.calls).toEqual([[failure, ACME]]);
    expect(confirmed).toEqual([confirmation(BETA)]);
  });

  it("reports a failed claim without a job and tries again on the next run", async () => {
    const { deletions, claim, confirmed, onError } = setup([ACME]);
    const failure = new Error("Core is down");
    claim.mockRejectedValueOnce(failure);
    await deletions.runOnce();
    expect(onError.mock.calls).toEqual([[failure, null]]);
    expect(claim).toHaveBeenCalledTimes(1);
    await deletions.runOnce();
    expect(confirmed).toHaveLength(1);
  });

  it("checks at once after wake, and stop aborts a running deletion without an error", async () => {
    const { deletions, queue, claim, deleteCompany, confirm, onError } = setup([]);
    const stop = deletions.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(claim).toHaveBeenCalledTimes(1);

    deleteCompany.mockImplementationOnce(
      (_job, signal) =>
        new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error))),
    );
    queue.push(ACME);
    deletions.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(deleteCompany).toHaveBeenCalledTimes(1);
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(claim).toHaveBeenCalledTimes(2);
    expect(confirm).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
