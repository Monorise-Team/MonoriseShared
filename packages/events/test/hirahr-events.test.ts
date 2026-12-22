import { describe, expect, it } from "vitest";
import {
  EventValidationError,
  UnsupportedEventVersionError,
  createEventConsumer,
  hirahrAbsenceApproved,
  hirahrAbsenceCancelled,
  hirahrEmploymentEnding,
  hirahrEmploymentStarting,
  hirahrEvents,
  type ProcessedEventStore,
  type ResourceVersionStore,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const ANNA_EMPLOYEE_ID = "01936f4e-9b2c-7d4e-8f5a-6b7c8d9e0f1a";
const ABSENCE_ID = "01936f4e-6000-7000-8000-000000000001";
const EMPLOYMENT_ID = "01936f4e-6000-7000-8000-000000000002";

describe("hirahrEvents (ADR-0105, K-05)", () => {
  it("creates and parses valid hirahr.absence.approved and hirahr.absence.cancelled envelopes", () => {
    const approved = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 1,
      occurredAt: new Date("2026-12-01T10:00:00.000Z"),
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-11",
      },
    });

    expect(approved.type).toBe("hirahr.absence.approved");
    expect(approved.version).toBe(1);
    expect(approved.source).toBe("hirahr");
    expect(approved.resourceType).toBe("absence");
    expect(approved.resourceId).toBe(ABSENCE_ID);
    expect(approved.data).toEqual({
      employeeId: ANNA_EMPLOYEE_ID,
      startDate: "2026-12-07",
      endDate: "2026-12-11",
    });

    const parsedApproved = hirahrEvents.parse(JSON.parse(JSON.stringify(approved)));
    expect(parsedApproved.status).toBe("known");
    if (parsedApproved.status === "known") {
      expect(parsedApproved.definition).toBe(hirahrAbsenceApproved);
      expect(parsedApproved.event).toEqual(approved);
    }

    // Single-day absence (endDate === startDate) and leap day are valid.
    const singleDay = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 2,
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        startDate: "2024-02-29",
        endDate: "2024-02-29",
      },
    });
    expect(hirahrAbsenceApproved.parse(singleDay)).toEqual(singleDay);

    const cancelled = hirahrAbsenceCancelled.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 3,
      occurredAt: new Date("2026-12-02T09:00:00.000Z"),
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-11",
      },
    });
    expect(cancelled.type).toBe("hirahr.absence.cancelled");
    const parsedCancelled = hirahrEvents.parse(JSON.parse(JSON.stringify(cancelled)));
    expect(parsedCancelled.status).toBe("known");
    if (parsedCancelled.status === "known") {
      expect(parsedCancelled.definition).toBe(hirahrAbsenceCancelled);
      expect(parsedCancelled.event).toEqual(cancelled);
    }

    // Unknown event types return status: "unknown"; unknown versions throw UnsupportedEventVersionError.
    const unrelated = hirahrEvents.parse({ ...approved, type: "organization.updated", data: { changed: ["name"] } });
    expect(unrelated.status).toBe("unknown");
    expect(() => hirahrEvents.parse({ ...approved, version: 2 })).toThrow(UnsupportedEventVersionError);
  });

  it("rejects endDate earlier than startDate for both approved and cancelled events", () => {
    for (const def of [hirahrAbsenceApproved, hirahrAbsenceCancelled]) {
      expect(() =>
        def.create({
          source: "hirahr",
          organizationId: ACME_ORG_ID,
          resourceType: "absence",
          resourceId: ABSENCE_ID,
          resourceVersion: 1,
          data: {
            employeeId: ANNA_EMPLOYEE_ID,
            startDate: "2026-12-11",
            endDate: "2026-12-07",
          },
        }),
      ).toThrow(EventValidationError);

      const raw = {
        id: "01936f4e-6000-7000-8000-000000000099",
        type: def.type,
        version: 1,
        source: "hirahr",
        organizationId: ACME_ORG_ID,
        resourceType: "absence",
        resourceId: ABSENCE_ID,
        resourceVersion: 1,
        occurredAt: "2026-12-01T10:00:00.000Z",
        data: {
          employeeId: ANNA_EMPLOYEE_ID,
          startDate: "2026-12-11",
          endDate: "2026-12-10",
        },
      };
      expect(() => def.parse(raw)).toThrow(EventValidationError);
      expect(() => hirahrEvents.parse(raw)).toThrow(EventValidationError);
    }
  });

  it("rejects extra fields (such as absence kind, name, or e-mail) strictly without leaking values", () => {
    const base = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 1,
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-11",
      },
    });

    const forbiddenPayloads = [
      { ...base.data, kind: "SICK_LEAVE" },
      { ...base.data, leaveType: "zwolnienie_lekarskie" },
      { ...base.data, employeeName: "Anna Nowak" },
      { ...base.data, email: "anna@acme.test" },
    ];

    for (const badData of forbiddenPayloads) {
      let caught: unknown;
      try {
        hirahrEvents.parse({ ...base, data: badData });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(EventValidationError);
      const err = caught as EventValidationError;
      expect(err.message).not.toContain("SICK_LEAVE");
      expect(err.message).not.toContain("zwolnienie_lekarskie");
      expect(err.message).not.toContain("Anna Nowak");
      expect(err.message).not.toContain("anna@acme.test");

      expect(() => hirahrAbsenceCancelled.parse({ ...base, type: "hirahr.absence.cancelled", data: badData })).toThrow(
        EventValidationError,
      );
    }
  });

  it("rejects invalid dates and non-UUID employeeId", () => {
    const base = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 1,
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        startDate: "2026-12-07",
        endDate: "2026-12-11",
      },
    });

    const badDates = [
      "2026-02-29", // 2026 is not a leap year
      "2026-02-30",
      "2026-04-31",
      "2026-13-01",
      "2026-00-10",
      "2026-6-7",
      "07-12-2026",
      "2026-12-07T00:00:00Z",
      "",
      "not-a-date",
    ];

    for (const badDate of badDates) {
      expect(() =>
        hirahrEvents.parse({
          ...base,
          data: { employeeId: ANNA_EMPLOYEE_ID, startDate: badDate, endDate: "2026-12-31" },
        }),
      ).toThrow(EventValidationError);

      expect(() =>
        hirahrEvents.parse({
          ...base,
          data: { employeeId: ANNA_EMPLOYEE_ID, startDate: "2026-01-01", endDate: badDate },
        }),
      ).toThrow(EventValidationError);
    }

    expect(() =>
      hirahrEvents.parse({
        ...base,
        data: { employeeId: "not-a-uuid", startDate: "2026-12-07", endDate: "2026-12-11" },
      }),
    ).toThrow(EventValidationError);
  });

  it("supports upsert on approved and delete on cancelled with per-(type, resource) versioning", async () => {
    const processedKeys = new Set<string>();
    const versions = new Map<string, number>();
    const absences = new Map<string, { employeeId: string; startDate: string; endDate: string }>();

    const processed: ProcessedEventStore<undefined> = {
      async isProcessed(_tx, consumer, eventId) {
        return processedKeys.has(`${consumer}:${eventId}`);
      },
      async markProcessed(_tx, consumer, eventId) {
        processedKeys.add(`${consumer}:${eventId}`);
      },
    };
    const resourceVersions: ResourceVersionStore<undefined> = {
      async get(_tx, resourceType, resourceId, type) {
        return versions.get(`${type}:${resourceType}:${resourceId}`) ?? null;
      },
    };

    const consumer = createEventConsumer({
      consumer: "timotime",
      catalog: hirahrEvents,
      processed,
      resourceVersions,
      handlers: {
        "hirahr.absence.approved": async (event) => {
          absences.set(event.resourceId, { ...event.data });
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
        "hirahr.absence.cancelled": async (event) => {
          absences.delete(event.resourceId);
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
      },
    });

    const approved = hirahrAbsenceApproved.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 1,
      data: { employeeId: ANNA_EMPLOYEE_ID, startDate: "2026-12-07", endDate: "2026-12-11" },
    });
    const cancelled = hirahrAbsenceCancelled.create({
      source: "hirahr",
      organizationId: ACME_ORG_ID,
      resourceType: "absence",
      resourceId: ABSENCE_ID,
      resourceVersion: 2,
      data: { employeeId: ANNA_EMPLOYEE_ID, startDate: "2026-12-07", endDate: "2026-12-11" },
    });

    expect(await consumer.handle(approved)).toBe("processed");
    expect(absences.get(ABSENCE_ID)).toEqual({
      employeeId: ANNA_EMPLOYEE_ID,
      startDate: "2026-12-07",
      endDate: "2026-12-11",
    });

    expect(await consumer.handle(cancelled)).toBe("processed");
    expect(absences.has(ABSENCE_ID)).toBe(false);
  });
});

describe("hirahrEvents employment (ADR-0123, K-07)", () => {
  const envelope = {
    source: "hirahr",
    organizationId: ACME_ORG_ID,
    resourceType: "employment",
    resourceId: EMPLOYMENT_ID,
    resourceVersion: 1,
  };

  it("round-trips a start, its withdrawal and an end through the catalog", () => {
    const events = [
      hirahrEmploymentStarting.create({
        ...envelope,
        data: { employeeId: ANNA_EMPLOYEE_ID, startDate: "2027-01-05", cancelled: false },
      }),
      hirahrEmploymentStarting.create({
        ...envelope,
        resourceVersion: 2,
        data: { employeeId: ANNA_EMPLOYEE_ID, startDate: "2027-01-05", cancelled: true },
      }),
      hirahrEmploymentEnding.create({
        ...envelope,
        resourceVersion: 3,
        data: { employeeId: ANNA_EMPLOYEE_ID, lastDay: "2027-03-31", cancelled: false },
      }),
    ];
    for (const event of events) {
      const parsed = hirahrEvents.parse(JSON.parse(JSON.stringify(event)));
      expect(parsed.status).toBe("known");
      if (parsed.status === "known") expect(parsed.event).toEqual(event);
    }
  });

  it("rejects HR details, invalid dates and a missing cancelled marker", () => {
    const start = { employeeId: ANNA_EMPLOYEE_ID, startDate: "2027-01-05", cancelled: false };
    const end = { employeeId: ANNA_EMPLOYEE_ID, lastDay: "2027-03-31", cancelled: false };
    const parseStart = (data: unknown) =>
      hirahrEmploymentStarting.parse({ ...hirahrEmploymentStarting.create({ ...envelope, data: start }), data });
    const parseEnd = (data: unknown) =>
      hirahrEmploymentEnding.parse({ ...hirahrEmploymentEnding.create({ ...envelope, data: end }), data });

    expect(() => parseStart({ ...start, contractType: "EMPLOYMENT" })).toThrow(EventValidationError);
    expect(() => parseStart({ ...start, startDate: "2027-02-29" })).toThrow(EventValidationError);
    expect(() => parseStart({ employeeId: ANNA_EMPLOYEE_ID, startDate: "2027-01-05" })).toThrow(EventValidationError);
    expect(() => parseEnd({ ...end, reason: "wypowiedzenie" })).toThrow(EventValidationError);
    expect(() => parseEnd({ ...end, lastDay: "31.03.2027" })).toThrow(EventValidationError);
  });
});
