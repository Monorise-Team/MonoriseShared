import { describe, expect, it } from "vitest";
import {
  EventValidationError,
  UnsupportedEventVersionError,
  coreEvents,
  createEventConsumer,
  organizationCalendarUpdated,
  type ProcessedEventStore,
  type ResourceVersionStore,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";

describe("organizationCalendarUpdated (ADR-0107)", () => {
  it("creates, parses, and matches organization.calendar.updated via definition and coreEvents catalog", () => {
    const event = organizationCalendarUpdated.create({
      source: "core",
      organizationId: ACME_ORG_ID,
      resourceType: "organization",
      resourceId: ACME_ORG_ID,
      resourceVersion: 1,
      occurredAt: new Date("2026-12-03T10:00:00.000Z"),
      data: { year: 2026 },
    });

    expect(event.type).toBe("organization.calendar.updated");
    expect(event.version).toBe(1);
    expect(event.source).toBe("core");
    expect(event.organizationId).toBe(ACME_ORG_ID);
    expect(event.resourceType).toBe("organization");
    expect(event.resourceId).toBe(ACME_ORG_ID);
    expect(event.resourceVersion).toBe(1);
    expect(event.data).toEqual({ year: 2026 });

    expect(organizationCalendarUpdated.is(event)).toBe(true);
    expect(organizationCalendarUpdated.parse(JSON.parse(JSON.stringify(event)))).toEqual(event);

    const parsed = coreEvents.parse(JSON.parse(JSON.stringify(event)));
    expect(parsed.status).toBe("known");
    if (parsed.status === "known") {
      expect(parsed.definition).toBe(organizationCalendarUpdated);
      expect(parsed.event).toEqual(event);
    }

    // Boundary years 2000 and 2100 are accepted.
    for (const year of [2000, 2100]) {
      const boundary = organizationCalendarUpdated.create({
        source: "core",
        organizationId: ACME_ORG_ID,
        resourceType: "organization",
        resourceId: ACME_ORG_ID,
        resourceVersion: 2,
        data: { year },
      });
      expect(boundary.data).toEqual({ year });
      expect(organizationCalendarUpdated.parse(boundary)).toEqual(boundary);
    }

    // Unsupported version throws UnsupportedEventVersionError.
    expect(() => coreEvents.parse({ ...event, version: 2 })).toThrow(UnsupportedEventVersionError);
  });

  it("rejects out-of-range, non-integer, or missing year values", () => {
    const valid = organizationCalendarUpdated.create({
      source: "core",
      organizationId: ACME_ORG_ID,
      resourceType: "organization",
      resourceId: ACME_ORG_ID,
      resourceVersion: 1,
      data: { year: 2026 },
    });

    const invalidPayloads: unknown[] = [
      { year: 1999 },
      { year: 2101 },
      { year: 2026.5 },
      { year: "2026" },
      { year: null },
      {},
    ];

    for (const badData of invalidPayloads) {
      expect(() =>
        organizationCalendarUpdated.create({
          source: "core",
          organizationId: ACME_ORG_ID,
          resourceType: "organization",
          resourceId: ACME_ORG_ID,
          resourceVersion: 1,
          data: badData as { year: number },
        }),
      ).toThrow(EventValidationError);

      expect(() => organizationCalendarUpdated.parse({ ...valid, data: badData })).toThrow(EventValidationError);
      expect(() => coreEvents.parse({ ...valid, data: badData })).toThrow(EventValidationError);
    }
  });

  it("delivers organization.calendar.updated to a consumer using coreEvents", async () => {
    const processedIds = new Set<string>();
    const versions = new Map<string, number>();
    const invalidatedYears: Array<{ organizationId: string | null; year: number }> = [];

    const processed: ProcessedEventStore<undefined> = {
      async isProcessed(_tx, consumer, eventId) {
        return processedIds.has(`${consumer}:${eventId}`);
      },
      async markProcessed(_tx, consumer, eventId) {
        processedIds.add(`${consumer}:${eventId}`);
      },
    };
    const resourceVersions: ResourceVersionStore<undefined> = {
      async get(_tx, resourceType, resourceId, type) {
        return versions.get(`${type}:${resourceType}:${resourceId}`) ?? null;
      },
    };

    const consumer = createEventConsumer({
      consumer: "hirahr",
      catalog: coreEvents,
      processed,
      resourceVersions,
      handlers: {
        "organization.calendar.updated": async (event) => {
          invalidatedYears.push({ organizationId: event.organizationId, year: event.data.year });
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
      },
    });

    const v1 = organizationCalendarUpdated.create({
      source: "core",
      organizationId: ACME_ORG_ID,
      resourceType: "organization",
      resourceId: ACME_ORG_ID,
      resourceVersion: 1,
      data: { year: 2026 },
    });

    expect(await consumer.handle(v1)).toBe("processed");
    expect(await consumer.handle(v1)).toBe("duplicate");
    expect(invalidatedYears).toEqual([{ organizationId: ACME_ORG_ID, year: 2026 }]);
  });
});
