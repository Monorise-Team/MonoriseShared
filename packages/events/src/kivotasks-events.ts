import { z } from "zod";
import { defineEvent, defineEventCatalog } from "./define.js";

/** Most minutes one person can have on tasks on one day (24 hours). */
export const KIVOTASKS_DAILY_TOTAL_MAX_MINUTES = 1440;

/**
 * Builds the `resourceId` of a `kivotasks.time_log.daily_total_changed` event: `<employeeId>:<YYYY-MM-DD>`.
 * The date is the day in the company time zone.
 */
export function kivotasksEmployeeDayResourceId(employeeId: string, date: string): string {
  return `${employeeId}:${date}`;
}

/**
 * KivoTasks task time events (`05-integration/events.md`, ADR-0115, integrations K-09 and K-10).
 *
 * Envelope conventions:
 * - `source`: `"kivotasks"`
 * - `resourceType`: `"employee_day"`
 * - `resourceId`: `<employeeId>:<YYYY-MM-DD>` (see `kivotasksEmployeeDayResourceId`)
 * - `resourceVersion`: grows with every change of that person's total on that day; consumers keep the
 *   latest total per resource, ordering by `resourceVersion` per `(type, resource)`.
 *
 * Data minimization (ADR-0115): the payload carries ONLY the Core employee UUID, the day in the company
 * time zone and the total minutes on tasks that day. It MUST NEVER include issue identifiers, titles,
 * notes, project or team data. Extra properties are rejected strictly.
 */
const dailyTotalData = z.strictObject({
  employeeId: z.uuid(),
  date: z.iso.date(),
  minutes: z.number().int().min(0).max(KIVOTASKS_DAILY_TOTAL_MAX_MINUTES),
});

/**
 * Emitted by KivoTasks when the total time a person logged on tasks on one day changes (`source: "kivotasks"`,
 * `resourceType: "employee_day"`). `minutes: 0` means the person has no time on tasks that day any more.
 * Consumers upsert the total by `resourceId`, ordering by `resourceVersion` per `(type, resource)`.
 */
export const kivotasksTimeLogDailyTotalChanged = defineEvent({
  type: "kivotasks.time_log.daily_total_changed",
  version: 1,
  data: dailyTotalData,
});

/** Catalog of KivoTasks events defined in ADR-0115 (integrations K-09 and K-10). */
export const kivotasksEvents = defineEventCatalog([kivotasksTimeLogDailyTotalChanged]);
