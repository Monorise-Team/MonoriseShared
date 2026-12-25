import { describe, expect, it } from "vitest";
import {
  EventValidationError,
  KIVOTASKS_DAILY_TOTAL_MAX_MINUTES,
  KIVOTASKS_PROJECT_MONTH_MAX_PROJECTS,
  createEventConsumer,
  kivotasksEmployeeDayResourceId,
  kivotasksEmployeeMonthResourceId,
  kivotasksEvents,
  kivotasksProjectChanged,
  kivotasksTimeLogDailyTotalChanged,
  kivotasksTimeLogProjectMonthChanged,
  type ProcessedEventStore,
  type ResourceVersionStore,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const ANNA_EMPLOYEE_ID = "01936f4e-9b2c-7d4e-8f5a-6b7c8d9e0f1a";
const DAY = "2026-12-16";
const RESOURCE_ID = kivotasksEmployeeDayResourceId(ANNA_EMPLOYEE_ID, DAY);

function dailyTotal(minutes: number, resourceVersion = 1) {
  return kivotasksTimeLogDailyTotalChanged.create({
    source: "kivotasks",
    organizationId: ACME_ORG_ID,
    resourceType: "employee_day",
    resourceId: RESOURCE_ID,
    resourceVersion,
    occurredAt: new Date("2026-12-16T15:00:00.000Z"),
    data: { employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes },
  });
}

describe("kivotasksEvents (ADR-0115, K-09 and K-10)", () => {
  it("creates and parses a valid kivotasks.time_log.daily_total_changed envelope", () => {
    const event = dailyTotal(410);

    expect(RESOURCE_ID).toBe(`${ANNA_EMPLOYEE_ID}:${DAY}`);
    expect(event.type).toBe("kivotasks.time_log.daily_total_changed");
    expect(event.version).toBe(1);
    expect(event.source).toBe("kivotasks");
    expect(event.resourceType).toBe("employee_day");
    expect(event.data).toEqual({ employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes: 410 });

    const parsed = kivotasksEvents.parse(JSON.parse(JSON.stringify(event)));
    expect(parsed.status).toBe("known");
    if (parsed.status === "known") {
      expect(parsed.definition).toBe(kivotasksTimeLogDailyTotalChanged);
      expect(parsed.event).toEqual(event);
    }

    // Zero (all entries of the day removed) and a full day are valid.
    expect(dailyTotal(0).data.minutes).toBe(0);
    expect(dailyTotal(KIVOTASKS_DAILY_TOTAL_MAX_MINUTES).data.minutes).toBe(1440);
  });

  it("rejects minutes outside 0..1440, fractions, invalid dates and non-UUID employeeId", () => {
    const base = dailyTotal(60);
    const badData = [
      { employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes: -1 },
      { employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes: 1441 },
      { employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes: 12.5 },
      { employeeId: ANNA_EMPLOYEE_ID, date: DAY, minutes: "60" },
      { employeeId: ANNA_EMPLOYEE_ID, date: "2026-02-29", minutes: 60 },
      { employeeId: ANNA_EMPLOYEE_ID, date: "2026-12-16T00:00:00Z", minutes: 60 },
      { employeeId: "not-a-uuid", date: DAY, minutes: 60 },
      { date: DAY, minutes: 60 },
    ];

    for (const data of badData) {
      expect(() => kivotasksEvents.parse({ ...base, data })).toThrow(EventValidationError);
    }
  });

  it("rejects issue data strictly without leaking values", () => {
    const base = dailyTotal(60);
    const forbidden = [
      { ...base.data, issueId: "MAG-21" },
      { ...base.data, title: "Wymiana akumulatora w wózku 3" },
      { ...base.data, note: "Rozmowa z serwisem" },
      { ...base.data, teamId: ACME_ORG_ID },
    ];

    for (const data of forbidden) {
      let caught: unknown;
      try {
        kivotasksEvents.parse({ ...base, data });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(EventValidationError);
      const message = (caught as EventValidationError).message;
      expect(message).not.toContain("MAG-21");
      expect(message).not.toContain("Wymiana akumulatora");
      expect(message).not.toContain("Rozmowa z serwisem");
    }
  });

  it("keeps the latest total per employee day and ignores stale versions", async () => {
    const processedKeys = new Set<string>();
    const versions = new Map<string, number>();
    const totals = new Map<string, number>();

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
      catalog: kivotasksEvents,
      processed,
      resourceVersions,
      handlers: {
        "kivotasks.time_log.daily_total_changed": async (event) => {
          totals.set(event.resourceId, event.data.minutes);
          versions.set(`${event.type}:${event.resourceType}:${event.resourceId}`, event.resourceVersion);
        },
      },
    });

    expect(await consumer.handle(dailyTotal(90, 1))).toBe("processed");
    expect(await consumer.handle(dailyTotal(410, 3))).toBe("processed");
    expect(await consumer.handle(dailyTotal(200, 2))).not.toBe("processed");

    expect(totals.get(RESOURCE_ID)).toBe(410);
  });
});

describe("project events for labor costs (ADR-0128, K-19)", () => {
  const PROJECT_ID = "01936f4e-6000-7000-8000-000000000010";

  function project(data: Record<string, unknown>) {
    return kivotasksProjectChanged.create({
      source: "kivotasks",
      organizationId: ACME_ORG_ID,
      resourceType: "project",
      resourceId: PROJECT_ID,
      resourceVersion: 1,
      data: data as { projectId: string; name: string; status: "STARTED"; archived: boolean },
    });
  }

  function projectMonth(data: Record<string, unknown>) {
    return kivotasksTimeLogProjectMonthChanged.create({
      source: "kivotasks",
      organizationId: ACME_ORG_ID,
      resourceType: "employee_month",
      resourceId: kivotasksEmployeeMonthResourceId(ANNA_EMPLOYEE_ID, "2026-11"),
      resourceVersion: 1,
      data: {
        employeeId: ANNA_EMPLOYEE_ID,
        month: "2026-11",
        projects: [{ projectId: PROJECT_ID, minutes: 4_800 }],
        otherMinutes: 600,
        ...data,
      },
    });
  }

  it("sends a project with its name and state only", () => {
    const valid = { projectId: PROJECT_ID, name: "Nowy magazyn", status: "STARTED", archived: false };
    expect(project(valid).data).toEqual(valid);
    expect(() => project({ ...valid, status: "RUNNING" })).toThrow(EventValidationError);
    expect(() => project({ ...valid, name: "" })).toThrow(EventValidationError);
    expect(() => project({ ...valid, leadAccountId: ANNA_EMPLOYEE_ID })).toThrow(EventValidationError);
  });

  it("sends the minutes of a person on each project in a month, only to HiraHR", () => {
    const event = projectMonth({});
    expect(event.resourceId).toBe(`${ANNA_EMPLOYEE_ID}:2026-11`);
    expect(event.recipients).toEqual(["hirahr"]);
    expect(projectMonth({ projects: [], otherMinutes: 0 }).data.projects).toEqual([]);
  });

  it("refuses tasks, repeated projects, empty rows and impossible time", () => {
    const row = { projectId: PROJECT_ID, minutes: 60 };
    for (const data of [
      { month: "2026-13" },
      { projects: [row, row] },
      { projects: [{ ...row, minutes: 0 }] },
      { projects: [{ ...row, issueId: PROJECT_ID }] },
      { projects: [{ ...row, minutes: 44_000 }], otherMinutes: 1_000 },
    ]) {
      expect(() => projectMonth(data)).toThrow(EventValidationError);
    }
  });

  it("fits the 16 KB limit of Core with the longest list of projects", () => {
    const projects = Array.from({ length: KIVOTASKS_PROJECT_MONTH_MAX_PROJECTS }, (_, index) => ({
      projectId: `01936f4e-6000-7000-8000-${String(index).padStart(12, "0")}`,
      minutes: 200,
    }));
    expect(JSON.stringify(projectMonth({ projects }).data).length).toBeLessThan(16_000);
    expect(() =>
      projectMonth({ projects: [...projects, { projectId: PROJECT_ID.replace("0010", "9999"), minutes: 1 }] }),
    ).toThrow(EventValidationError);
  });
});
