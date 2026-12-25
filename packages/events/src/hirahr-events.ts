import { z } from "zod";
import { defineEvent, defineEventCatalog } from "./define.js";
import { hirahrLaborCostMonthPublished } from "./hirahr-labor-cost.js";

/**
 * HiraHR absence events (`05-integration/events.md`, ADR-0105, integration K-05).
 *
 * Envelope conventions:
 * - `source`: `"hirahr"`
 * - `resourceType`: `"absence"`
 * - `resourceId`: HiraHR absence / leave identifier
 * - `resourceVersion`: monotonically increasing per change of that absence; consumers upsert on
 *   `hirahr.absence.approved` and delete on `hirahr.absence.cancelled`, ordering by `resourceVersion`
 *   per `(type, resource)` as supported by `ResourceVersionStore`.
 *
 * Data minimization (ADR-0105): payloads carry ONLY the Core employee UUID and inclusive calendar dates
 * (`YYYY-MM-DD`). They MUST NEVER include the absence kind (e.g. sick leave, vacation), employee names,
 * e-mail addresses, or any medical/HR details. Extra properties are rejected strictly.
 */
const absenceData = z
  .strictObject({
    employeeId: z.uuid(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((value) => value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "endDate must be on or after startDate",
  });

/**
 * Emitted by HiraHR when an employee absence is approved (`source: "hirahr"`, `resourceType: "absence"`).
 *
 * Dates (`startDate`, `endDate`) are inclusive `YYYY-MM-DD` calendar dates with `endDate >= startDate`.
 * Carries minimum data only: NEVER the absence kind (no "sick leave" etc.), no names, and no e-mails.
 * Consumers upsert the absence by `resourceId`, ordering by `resourceVersion` per `(type, resource)`.
 */
export const hirahrAbsenceApproved = defineEvent({
  type: "hirahr.absence.approved",
  version: 1,
  data: absenceData,
});

/**
 * Emitted by HiraHR when a previously approved employee absence is cancelled (`source: "hirahr"`,
 * `resourceType: "absence"`).
 *
 * Dates (`startDate`, `endDate`) are the inclusive `YYYY-MM-DD` dates of the absence that no longer applies.
 * Carries minimum data only: NEVER the absence kind (no "sick leave" etc.), no names, and no e-mails.
 * Consumers delete the absence by `resourceId`, ordering by `resourceVersion` per `(type, resource)`.
 */
export const hirahrAbsenceCancelled = defineEvent({
  type: "hirahr.absence.cancelled",
  version: 1,
  data: absenceData,
});

/**
 * Emitted by HiraHR when the employment of a person starts or its start date changes (ADR-0123, integration K-07).
 *
 * Envelope conventions for both employment events: `source: "hirahr"`, `resourceType: "employment"`, `resourceId` is
 * the HiraHR identifier of the employment, and `resourceVersion` grows with every event of that employment. One
 * employment is a continuous period of work, however many contracts it has: it keeps its identifier when its dates
 * change, and a person hired again later gets a new one. Consumers keep the latest state per `(type, resource)`.
 *
 * `startDate` is the first day of work. `cancelled: true` withdraws a start announced earlier, for example when the
 * contract is deleted; `startDate` is then the date that no longer applies. A start announced again after that is a new
 * event with `cancelled: false`.
 *
 * Carries minimum data only: NEVER the contract type, position, working time, salary, names or e-mails. Extra
 * properties are rejected strictly.
 */
export const hirahrEmploymentStarting = defineEvent({
  type: "hirahr.employment.starting",
  version: 1,
  data: z.strictObject({
    employeeId: z.uuid(),
    startDate: z.iso.date(),
    cancelled: z.boolean(),
  }),
});

/**
 * Emitted by HiraHR when the employment of a person ends or its last day changes (ADR-0123, integration K-07).
 *
 * `lastDay` is the last day of work, inclusive. `cancelled: true` withdraws an end announced earlier, for example when
 * the contract is extended; `lastDay` is then the date that no longer applies. Envelope conventions and data
 * minimization are the same as in {@link hirahrEmploymentStarting}; the reason for leaving is NEVER included.
 */
export const hirahrEmploymentEnding = defineEvent({
  type: "hirahr.employment.ending",
  version: 1,
  data: z.strictObject({
    employeeId: z.uuid(),
    lastDay: z.iso.date(),
    cancelled: z.boolean(),
  }),
});

/** Catalog of HiraHR events: ADR-0105 (integration K-05), ADR-0123 (K-07) and ADR-0128 (K-19). */
export const hirahrEvents = defineEventCatalog([
  hirahrAbsenceApproved,
  hirahrAbsenceCancelled,
  hirahrEmploymentStarting,
  hirahrEmploymentEnding,
  hirahrLaborCostMonthPublished,
]);
