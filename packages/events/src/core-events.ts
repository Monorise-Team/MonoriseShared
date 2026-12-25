import { z } from "zod";
import { defineEvent, defineEventCatalog } from "./define.js";

/**
 * Core events (`05-integration/events.md`, ADR-0105). Events carry identifiers, states, field names and company
 * structure only — never names, e-mails or other personal data; consumers read details from the Core directory.
 * Resource versions grow per resource; order them within one event type and resource.
 */

/**
 * Emitted by Core when permissions in an organization change (`05-integration/events.md`).
 * Consumers react by invalidating their local permission cache for `organizationId`.
 */
export const organizationPermissionsChanged = defineEvent({
  type: "organization.permissions.changed",
  version: 1,
  data: z.object({
    authzRevision: z.number().int().nonnegative(),
  }),
});

const authzRevision = z.number().int().nonnegative();
const unitRole = z.enum(["MEMBER", "LEADER"]);

/** Company name, time zone or default work schedule changed (`resourceType: "organization"`). */
export const organizationUpdated = defineEvent({
  type: "organization.updated",
  version: 1,
  data: z.object({
    changed: z.array(z.enum(["name", "timeZone", "defaultWorkSchedule"])).min(1),
  }),
});

/** Company calendar of days off changed for a year (`resourceType: "organization"`, `resourceId`: organization id, ADR-0107). */
export const organizationCalendarUpdated = defineEvent({
  type: "organization.calendar.updated",
  version: 1,
  data: z.object({
    year: z.number().int().min(2000).max(2100),
  }),
});

/** Unit data in unit events (`resourceType: "unit"`, `resourceId`: unit id). Unit names are company structure. */
const unitData = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  parentId: z.string().uuid().nullable(),
  status: z.string().min(1),
});

export const organizationUnitCreated = defineEvent({ type: "organization.unit.created", version: 1, data: unitData });
export const organizationUnitUpdated = defineEvent({ type: "organization.unit.updated", version: 1, data: unitData });
export const organizationUnitArchived = defineEvent({ type: "organization.unit.archived", version: 1, data: unitData });

/**
 * Membership added or its role changed (`resourceType: "unit"`, version shared with the unit). `previousRole` is `null`
 * for a new membership and the earlier role for a role change (ADR-0123); events sent before the field existed omit it.
 */
export const organizationUnitMemberAdded = defineEvent({
  type: "organization.unit.member.added",
  version: 1,
  data: z.object({ employeeId: z.string().uuid(), role: unitRole, previousRole: unitRole.nullable().optional() }),
});

export const organizationUnitMemberRemoved = defineEvent({
  type: "organization.unit.member.removed",
  version: 1,
  data: z.object({ employeeId: z.string().uuid(), role: unitRole }),
});

/** Employee data in employee events (`resourceType: "employee"`): the state and the names of changed fields. */
const employeeData = z.object({
  status: z.string().min(1),
  changed: z.array(z.string().min(1)),
});

export const organizationEmployeeCreated = defineEvent({
  type: "organization.employee.created",
  version: 1,
  data: employeeData,
});

export const organizationEmployeeUpdated = defineEvent({
  type: "organization.employee.updated",
  version: 1,
  data: employeeData,
});

/**
 * Personal data of the employee was anonymized; delivered for 90 days after access ends so products clean up.
 * Each product removes its part and confirms `requestId` in Core (ADR-0120, `createPersonRemovals` in the SDK).
 * `accountId` is the person's former account (`null` when there was none).
 */
export const organizationEmployeeAnonymized = defineEvent({
  type: "organization.employee.anonymized",
  version: 1,
  data: z.object({ requestId: z.string().uuid(), accountId: z.string().uuid().nullable() }),
});

/**
 * Owner requested a company data export (`resourceType: "data_export"`, `resourceId`: export id, ADR-0120).
 * Products wake their `createDataExports` loop on this event instead of waiting for the next poll.
 */
export const organizationDataExportRequested = defineEvent({
  type: "organization.data_export.requested",
  version: 1,
  data: z.object({ exportId: z.string().uuid() }),
});

/**
 * The contract ended and the company data has to go (`resourceType: "data_request"`, `resourceId`: request id, ADR-0120).
 * Products wake their `createDataDeletions` loop on this event instead of waiting for the next poll.
 */
export const organizationDataDeletionRequested = defineEvent({
  type: "organization.data_deletion.requested",
  version: 1,
  data: z.object({ requestId: z.string().uuid() }),
});

/** Account state events (`resourceType: "account"`, `resourceVersion`: the account's `authzRevision`). */
const accountData = z.object({ employeeId: z.string().uuid(), authzRevision });

export const organizationAccountInvited = defineEvent({
  type: "organization.account.invited",
  version: 1,
  data: accountData,
});
export const organizationAccountActivated = defineEvent({
  type: "organization.account.activated",
  version: 1,
  data: accountData,
});
export const organizationAccountDeactivated = defineEvent({
  type: "organization.account.deactivated",
  version: 1,
  data: accountData,
});
export const organizationAccountReactivated = defineEvent({
  type: "organization.account.reactivated",
  version: 1,
  data: accountData,
});

/** App access for an account (`resourceType: "account"`, `resourceVersion`: the account's `authzRevision`). */
const appAccessData = z.object({ productKey: z.string().min(1), authzRevision });

export const organizationAppAccessGranted = defineEvent({
  type: "organization.app_access.granted",
  version: 1,
  data: appAccessData,
});
export const organizationAppAccessRevoked = defineEvent({
  type: "organization.app_access.revoked",
  version: 1,
  data: appAccessData,
});

/**
 * A Monorise invoice was added for the company (`resourceType: "invoice"`, `resourceId`: invoice id, ADR-0127).
 * Every product of the company reads this feed, so amounts and numbers stay in Core: `getProductInvoice` in the SDK.
 */
export const billingInvoiceCreated = defineEvent({
  type: "billing.invoice.created",
  version: 1,
  data: z.object({ kind: z.enum(["INVOICE", "CORRECTION"]) }),
});

/** Catalog of Core events whose data schemas are defined in documentation (ADR-0105, ADR-0107, ADR-0127). */
export const coreEvents = defineEventCatalog([
  organizationPermissionsChanged,
  organizationUpdated,
  organizationCalendarUpdated,
  organizationUnitCreated,
  organizationUnitUpdated,
  organizationUnitArchived,
  organizationUnitMemberAdded,
  organizationUnitMemberRemoved,
  organizationEmployeeCreated,
  organizationEmployeeUpdated,
  organizationEmployeeAnonymized,
  organizationDataExportRequested,
  organizationDataDeletionRequested,
  organizationAccountInvited,
  organizationAccountActivated,
  organizationAccountDeactivated,
  organizationAccountReactivated,
  organizationAppAccessGranted,
  organizationAppAccessRevoked,
  billingInvoiceCreated,
]);
