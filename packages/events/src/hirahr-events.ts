import { z } from "zod";
import { defineEvent, defineEventCatalog } from "./define.js";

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

/** Catalog of HiraHR events defined in ADR-0105 (integration K-05). */
export const hirahrEvents = defineEventCatalog([hirahrAbsenceApproved, hirahrAbsenceCancelled]);
