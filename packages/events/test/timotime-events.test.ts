import { describe, expect, it } from "vitest";
import {
  EventValidationError,
  TIMOTIME_DAY_MAX_MINUTES,
  timotimeEvents,
  timotimeTimesheetApproved,
  timotimeTimesheetReopened,
  timotimeTimesheetResourceId,
  timotimeTimesheetTotals,
  type TimotimeTimesheetDay,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const ANNA_EMPLOYEE_ID = "01936f4e-9b2c-7d4e-8f5a-6b7c8d9e0f1a";
const MONTH = "2026-11";

/** November 2026: 8 hours from Monday to Friday, free on weekends and on 11 November. */
function novemberDays(): TimotimeTimesheetDay[] {
  return Array.from({ length: 30 }, (_, index) => {
    const date = `${MONTH}-${String(index + 1).padStart(2, "0")}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const dayOff = weekday === 0 || weekday === 6 || date === "2026-11-11";
    const norm = dayOff ? 0 : 480;
    return {
      date,
      workMinutes: norm,
      normMinutes: norm,
      overtimeMinutes: 0,
      nightMinutes: 0,
      dayOff,
      absent: false,
    };
  });
}

function approved(days = novemberDays(), overrides: Record<string, unknown> = {}) {
  return timotimeTimesheetApproved.create({
    source: "timotime",
    organizationId: ACME_ORG_ID,
    resourceType: "timesheet",
    resourceId: timotimeTimesheetResourceId(ANNA_EMPLOYEE_ID, MONTH),
    resourceVersion: 1,
    occurredAt: new Date("2026-12-02T08:00:00.000Z"),
    data: {
      employeeId: ANNA_EMPLOYEE_ID,
      month: MONTH,
      revision: 1,
      days,
      totals: timotimeTimesheetTotals(days),
      ...overrides,
    },
  });
}

describe("timotimeEvents (ADR-0122, K-11)", () => {
  it("creates and parses an approved month with overtime, night work, a day off and an absence", () => {
    const days = novemberDays();
    days[1] = { ...days[1]!, workMinutes: 600, overtimeMinutes: 120, nightMinutes: 60 }; // Monday, 2 November
    days[6] = { ...days[6]!, workMinutes: 240 }; // Saturday, 7 November
    days[8] = { ...days[8]!, workMinutes: 0, absent: true }; // Monday, 9 November
    days[14] = { ...days[14]!, absent: true }; // Sunday inside an absence does not count as an absent day
    const event = approved(days);

    expect(event.resourceId).toBe(`${ANNA_EMPLOYEE_ID}:2026-11`);
    expect(event.data.totals).toEqual({
      workMinutes: 18 * 480 + 600 + 240,
      normMinutes: 20 * 480,
      overtimeMinutes: 120,
      nightMinutes: 60,
      dayOffWorkMinutes: 240,
      absentDays: 1,
    });

    const parsed = timotimeEvents.parse(JSON.parse(JSON.stringify(event)));
    expect(parsed.status).toBe("known");
    if (parsed.status === "known") expect(parsed.event).toEqual(event);
  });

  it("rejects missing or unordered days, totals that do not match and impossible days", () => {
    const days = novemberDays();
    const swapped = [days[1]!, days[0]!, ...days.slice(2)];
    expect(() => approved(days.slice(1))).toThrow(EventValidationError);
    expect(() => approved(swapped)).toThrow(EventValidationError);
    expect(() => approved(days, { totals: { ...timotimeTimesheetTotals(days), workMinutes: 1 } })).toThrow(
      EventValidationError,
    );

    const change = (patch: Partial<TimotimeTimesheetDay>, index = 1) =>
      days.map((day, position) => (position === index ? { ...day, ...patch } : day));
    expect(() => approved(change({ nightMinutes: 481 }))).toThrow(EventValidationError);
    expect(() => approved(change({ overtimeMinutes: 481 }))).toThrow(EventValidationError);
    expect(() => approved(change({ normMinutes: 480 }, 0))).toThrow(EventValidationError);
    expect(() => approved(change({ workMinutes: TIMOTIME_DAY_MAX_MINUTES + 1 }))).toThrow(EventValidationError);
    expect(approved(change({ workMinutes: TIMOTIME_DAY_MAX_MINUTES })).data.days[1]!.workMinutes).toBe(1500);
  });

  it("never lets entries, notes, the kind of absence or the reopening reason through", () => {
    const withNote = novemberDays().map((day) => ({ ...day, note: "Nadgodziny za Jana" }));
    expect(() => approved(withNote)).toThrow(EventValidationError);
    expect(() => approved(novemberDays(), { entries: [] })).toThrow(EventValidationError);

    const reopened = (data: Record<string, unknown>) =>
      timotimeTimesheetReopened.create({
        source: "timotime",
        organizationId: ACME_ORG_ID,
        resourceType: "timesheet",
        resourceId: timotimeTimesheetResourceId(ANNA_EMPLOYEE_ID, MONTH),
        resourceVersion: 2,
        occurredAt: new Date("2026-12-03T08:00:00.000Z"),
        data: data as { employeeId: string; month: string; revision: number },
      });
    const valid = { employeeId: ANNA_EMPLOYEE_ID, month: MONTH, revision: 1 };
    expect(reopened(valid).data).toEqual(valid);
    expect(() => reopened({ ...valid, reason: "Brakujący wpis" })).toThrow(EventValidationError);
    expect(() => reopened({ ...valid, month: "2026-13" })).toThrow(EventValidationError);
    expect(() => reopened({ ...valid, revision: 0 })).toThrow(EventValidationError);
  });
});
