import { z } from "zod";
import { defineEvent, defineEventCatalog } from "./define.js";

/** Most minutes of work on one calendar day: 25 hours, the day the clocks go back. */
export const TIMOTIME_DAY_MAX_MINUTES = 1500;

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Builds the `resourceId` of TimoTime timesheet events: `<employeeId>:<YYYY-MM>`. The month is a calendar month in the
 * company time zone.
 */
export function timotimeTimesheetResourceId(employeeId: string, month: string): string {
  return `${employeeId}:${month}`;
}

const minutes = z.number().int().min(0);
const dayMinutes = minutes.max(TIMOTIME_DAY_MAX_MINUTES);

const timesheetDay = z
  .strictObject({
    /** Calendar day in the company time zone (`YYYY-MM-DD`). */
    date: z.iso.date(),
    /** Time at work without breaks. */
    workMinutes: dayMinutes,
    /** Norm of the day from the work schedule and the company calendar; 0 on a day off. */
    normMinutes: dayMinutes,
    /** Work above the norm of a working day; work on a day off is not overtime here. */
    overtimeMinutes: dayMinutes,
    /** Work between 21:00 and 7:00 in the company time zone, part of `workMinutes`. */
    nightMinutes: dayMinutes,
    /** A day without work in the person's schedule or in the company calendar. */
    dayOff: z.boolean(),
    /** The person had an approved absence; its kind is never included. */
    absent: z.boolean(),
  })
  .refine((day) => day.nightMinutes <= day.workMinutes, {
    path: ["nightMinutes"],
    message: "nightMinutes cannot exceed workMinutes",
  })
  .refine((day) => day.overtimeMinutes <= day.workMinutes, {
    path: ["overtimeMinutes"],
    message: "overtimeMinutes cannot exceed workMinutes",
  })
  .refine((day) => !day.dayOff || (day.normMinutes === 0 && day.overtimeMinutes === 0), {
    path: ["dayOff"],
    message: "a day off has no norm and no overtime",
  });

/** One day of an approved timesheet. */
export type TimotimeTimesheetDay = z.infer<typeof timesheetDay>;

const timesheetTotals = z.strictObject({
  workMinutes: minutes,
  normMinutes: minutes,
  overtimeMinutes: minutes,
  nightMinutes: minutes,
  /** Work on days off (Sunday, holiday, free Saturday). */
  dayOffWorkMinutes: minutes,
  /** Days of absence that would have been working days. */
  absentDays: z.number().int().min(0).max(31),
});

/** Totals of a timesheet month. */
export type TimotimeTimesheetTotals = z.infer<typeof timesheetTotals>;

/** Totals of the month from its days. The producer and the consumers use this one definition. */
export function timotimeTimesheetTotals(days: readonly TimotimeTimesheetDay[]): TimotimeTimesheetTotals {
  const totals: TimotimeTimesheetTotals = {
    workMinutes: 0,
    normMinutes: 0,
    overtimeMinutes: 0,
    nightMinutes: 0,
    dayOffWorkMinutes: 0,
    absentDays: 0,
  };
  for (const day of days) {
    totals.workMinutes += day.workMinutes;
    totals.normMinutes += day.normMinutes;
    totals.overtimeMinutes += day.overtimeMinutes;
    totals.nightMinutes += day.nightMinutes;
    if (day.dayOff) totals.dayOffWorkMinutes += day.workMinutes;
    else if (day.absent) totals.absentDays += 1;
  }
  return totals;
}

function isWholeMonth(month: string, days: readonly TimotimeTimesheetDay[]): boolean {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return (
    days.length === length && days.every((day, index) => day.date === `${month}-${String(index + 1).padStart(2, "0")}`)
  );
}

function sameTotals(a: TimotimeTimesheetTotals, b: TimotimeTimesheetTotals): boolean {
  return (Object.keys(a) as (keyof TimotimeTimesheetTotals)[]).every((key) => a[key] === b[key]);
}

const month = z.string().regex(MONTH_PATTERN, "month must be YYYY-MM");
/** Number of the approval: 1 for the first one, higher after the month was reopened and approved again. */
const revision = z.number().int().min(1);

/**
 * TimoTime timesheet events (`05-integration/events.md`, ADR-0122, integration K-11).
 *
 * Envelope conventions:
 * - `source`: `"timotime"`
 * - `resourceType`: `"timesheet"`
 * - `resourceId`: `<employeeId>:<YYYY-MM>` (see `timotimeTimesheetResourceId`)
 * - `resourceVersion`: grows with every event of that person's month, across both event types; consumers keep the state
 *   of the highest version and ignore older events of either type.
 *
 * Data minimization (ADR-0122): the payload carries ONLY the Core employee UUID, the month and daily sums. It MUST NEVER
 * include single time entries, notes, locations, the kind of absence, names, or the reason for reopening. Extra
 * properties are rejected strictly.
 */
const approvedData = z
  .strictObject({
    employeeId: z.uuid(),
    month,
    revision,
    /** Every day of the month, ascending. */
    days: z.array(timesheetDay).max(31),
    totals: timesheetTotals,
  })
  .refine((value) => isWholeMonth(value.month, value.days), {
    path: ["days"],
    message: "days must list every day of the month in order",
  })
  .refine((value) => sameTotals(value.totals, timotimeTimesheetTotals(value.days)), {
    path: ["totals"],
    message: "totals must match the days",
  });

/**
 * Emitted by TimoTime when a manager approves a person's month. The month is closed: its time entries cannot change.
 * A later approval of the same month has a higher `revision` and replaces the earlier one completely.
 */
export const timotimeTimesheetApproved = defineEvent({
  type: "timotime.timesheet.approved",
  version: 1,
  data: approvedData,
});

/**
 * Emitted by TimoTime when an approved month is opened again for a correction. `revision` is the approval that no
 * longer applies; consumers show the month as waiting until the next `timotime.timesheet.approved`.
 */
export const timotimeTimesheetReopened = defineEvent({
  type: "timotime.timesheet.reopened",
  version: 1,
  data: z.strictObject({ employeeId: z.uuid(), month, revision }),
});

/** Catalog of TimoTime events defined in ADR-0122 (integration K-11). */
export const timotimeEvents = defineEventCatalog([timotimeTimesheetApproved, timotimeTimesheetReopened]);
