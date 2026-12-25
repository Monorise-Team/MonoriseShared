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

/** States of a KivoTasks project, in the order of its life. */
export const KIVOTASKS_PROJECT_STATUSES = ["BACKLOG", "PLANNED", "STARTED", "PAUSED", "COMPLETED", "CANCELED"] as const;

/** State of a KivoTasks project. */
export type KivotasksProjectStatus = (typeof KIVOTASKS_PROJECT_STATUSES)[number];

/**
 * Emitted by KivoTasks when a project appears or its name or state changes (ADR-0128, integration K-19;
 * `source: "kivotasks"`, `resourceType: "project"`, `resourceId`: the project). `resourceVersion` grows with every event
 * of that project; consumers keep the latest state.
 *
 * Directed: only HiraHR (labor costs) and FynraFinance (project profitability) get it, because project names are not
 * public in the company. It MUST NEVER include the description, people, teams, dates or tasks of the project.
 */
export const kivotasksProjectChanged = defineEvent({
  type: "kivotasks.project.changed",
  version: 1,
  recipients: ["hirahr", "fynrafinance"],
  data: z.strictObject({
    projectId: z.uuid(),
    name: z.string().min(1).max(200),
    status: z.enum(KIVOTASKS_PROJECT_STATUSES),
    /** An archived project stays in old reports but is not offered for new entries. */
    archived: z.boolean(),
  }),
});

/** Most projects one `kivotasks.time_log.project_month_changed` event lists, so it fits the 16 KB limit of Core. */
export const KIVOTASKS_PROJECT_MONTH_MAX_PROJECTS = 200;

/** Most minutes one person can have on tasks in one month (31 days of 24 hours). */
export const KIVOTASKS_MONTH_MAX_MINUTES = 31 * KIVOTASKS_DAILY_TOTAL_MAX_MINUTES;

/**
 * Builds the `resourceId` of a `kivotasks.time_log.project_month_changed` event: `<employeeId>:<YYYY-MM>`. The month is
 * a calendar month in the company time zone.
 */
export function kivotasksEmployeeMonthResourceId(employeeId: string, month: string): string {
  return `${employeeId}:${month}`;
}

const projectMonthData = z
  .strictObject({
    employeeId: z.uuid(),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "month must be YYYY-MM"),
    /** Minutes of the month on every project the person had time on. */
    projects: z
      .array(z.strictObject({ projectId: z.uuid(), minutes: z.number().int().min(1).max(KIVOTASKS_MONTH_MAX_MINUTES) }))
      .max(KIVOTASKS_PROJECT_MONTH_MAX_PROJECTS)
      .refine((rows) => new Set(rows.map((row) => row.projectId)).size === rows.length, "projects must be unique"),
    /** Minutes on tasks without a project, and on the smallest projects above the limit of the list. */
    otherMinutes: z.number().int().min(0).max(KIVOTASKS_MONTH_MAX_MINUTES),
  })
  .refine(
    (value) =>
      value.projects.reduce((sum, row) => sum + row.minutes, value.otherMinutes) <= KIVOTASKS_MONTH_MAX_MINUTES,
    { path: ["projects"], message: "a month has at most 31 days of 24 hours" },
  );

/**
 * Emitted by KivoTasks with the minutes a person had on each project in a finished month (ADR-0128, integration K-19;
 * `source: "kivotasks"`, `resourceType: "employee_month"`, `resourceId` from {@link kivotasksEmployeeMonthResourceId}).
 * The first event comes after the month ends and the next ones after every later change. Each event replaces the earlier
 * one completely; no projects and `otherMinutes: 0` mean the person has no time on tasks in that month any more.
 *
 * Directed: only HiraHR gets it. It MUST NEVER include tasks, notes, days or project names.
 */
export const kivotasksTimeLogProjectMonthChanged = defineEvent({
  type: "kivotasks.time_log.project_month_changed",
  version: 1,
  recipients: ["hirahr"],
  data: projectMonthData,
});

/** Catalog of KivoTasks events defined in ADR-0115 (integrations K-09 and K-10) and ADR-0128 (integration K-19). */
export const kivotasksEvents = defineEventCatalog([
  kivotasksTimeLogDailyTotalChanged,
  kivotasksProjectChanged,
  kivotasksTimeLogProjectMonthChanged,
]);
