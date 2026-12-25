import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  EventValidationError,
  createInMemoryEventBus,
  createOutboxRelay,
  defineEvent,
  directedEventRecipients,
  eventEnvelopeSchema,
  findProductEvent,
  fromOutboxRecord,
  kivotasksEvents,
  kivotasksProjectChanged,
  kivotasksTimeLogDailyTotalChanged,
  productEvents,
  toOutboxRecord,
  toPublishableProductEvent,
  type EventEnvelope,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const PROJECT_ID = "01936f4e-6000-7000-8000-000000000010";

function projectChanged() {
  return kivotasksProjectChanged.create({
    source: "kivotasks",
    organizationId: ACME_ORG_ID,
    resourceType: "project",
    resourceId: PROJECT_ID,
    resourceVersion: 1,
    data: { projectId: PROJECT_ID, name: "Nowy magazyn", status: "STARTED", archived: false },
  });
}

describe("directed events (ADR-0128)", () => {
  it("puts the recipients of the type into the envelope", () => {
    expect(projectChanged().recipients).toEqual(["hirahr", "fynrafinance"]);
    expect(directedEventRecipients("kivotasks.project.changed")).toEqual(["hirahr", "fynrafinance"]);
  });

  it("keeps events for every product without recipients", () => {
    const daily = kivotasksTimeLogDailyTotalChanged.create({
      source: "kivotasks",
      organizationId: ACME_ORG_ID,
      resourceType: "employee_day",
      resourceId: "anna:2026-12-01",
      resourceVersion: 1,
      data: { employeeId: PROJECT_ID, date: "2026-12-01", minutes: 60 },
    });
    expect("recipients" in daily).toBe(false);
    expect(directedEventRecipients(daily.type)).toBeUndefined();
    expect("recipients" in fromOutboxRecord(toOutboxRecord(daily), { source: "kivotasks" })).toBe(false);
  });

  it("refuses other recipients and accepts an envelope from the feed without them", () => {
    const event = projectChanged();
    const { recipients: _recipients, ...fromFeed } = event;
    expect(kivotasksProjectChanged.parse(fromFeed).data.name).toBe("Nowy magazyn");
    expect(kivotasksEvents.parse(fromFeed).status).toBe("known");
    // The order does not matter.
    expect(kivotasksProjectChanged.parse({ ...event, recipients: ["fynrafinance", "hirahr"] })).toBeDefined();

    for (const recipients of [["hirahr"], ["hirahr", "timotime"], ["hirahr", "fynrafinance", "timotime"]]) {
      expect(() => kivotasksProjectChanged.parse({ ...event, recipients })).toThrow(EventValidationError);
      expect(() => kivotasksEvents.parse({ ...event, recipients })).toThrow(EventValidationError);
    }
  });

  it("refuses an empty, repeated or invalid list in the envelope and in the definition", () => {
    const event = projectChanged();
    for (const recipients of [[], ["hirahr", "hirahr"], ["Hira HR"]]) {
      expect(eventEnvelopeSchema.safeParse({ ...event, recipients }).success).toBe(false);
      expect(() => defineEvent({ type: "acme.item.changed", version: 1, data: z.object({}), recipients })).toThrow(
        TypeError,
      );
    }
  });

  it("gives the recipients back when a row leaves the outbox", async () => {
    const event = projectChanged();
    const record = toOutboxRecord(event);
    expect("recipients" in record).toBe(false);
    expect(fromOutboxRecord(record, { source: "kivotasks" })).toEqual(event);

    const published: EventEnvelope[] = [];
    const relay = createOutboxRelay({
      source: "kivotasks",
      fetchPending: async () => [record],
      publish: async (envelopes) => {
        published.push(...envelopes);
      },
      markPublished: async () => {},
    });
    await relay.runOnce();
    expect(published).toEqual([event]);
  });

  it("keeps the recipients in the input for Core, without the source and the trace", () => {
    const { source: _source, ...input } = projectChanged();
    expect(toPublishableProductEvent({ ...input, source: "kivotasks", traceId: "0".repeat(32) })).toEqual(input);
    expect(() => toPublishableProductEvent({ ...projectChanged(), organizationId: null })).toThrow(
      EventValidationError,
    );
  });

  it("reaches only its recipients on the in-memory bus", async () => {
    const bus = createInMemoryEventBus();
    for (const product of ["hirahr", "fynrafinance", "timotime"]) bus.subscribe(product, () => {});
    await bus.publish([projectChanged()]);
    expect((await bus.flush()).map((delivery) => delivery.subscriber)).toEqual(["hirahr", "fynrafinance"]);
  });

  it("refuses to store a directed event the outbox could not direct again", () => {
    const unknown = defineEvent({
      type: "acme.secret.changed",
      version: 1,
      data: z.object({}),
      recipients: ["hirahr"],
    }).create({
      source: "acme",
      organizationId: ACME_ORG_ID,
      resourceType: "secret",
      resourceId: "1",
      resourceVersion: 1,
      data: {},
    });
    expect(() => toOutboxRecord(unknown)).toThrow(EventValidationError);

    const { recipients: _recipients, ...withoutRecipients } = projectChanged();
    expect(() => toOutboxRecord(withoutRecipients)).toThrow(EventValidationError);
  });

  it("keeps the same recipients in every version of a type", () => {
    for (const definition of productEvents) {
      expect(definition.recipients).toEqual(directedEventRecipients(definition.type));
      expect(findProductEvent(definition.type, definition.version)).toBe(definition);
      // A product never directs an event to itself.
      expect(definition.recipients ?? []).not.toContain(definition.type.split(".")[0]);
    }
    expect(findProductEvent("kivotasks.project.changed", 99)).toBeUndefined();
    expect(productEvents.filter((definition) => definition.recipients).map((definition) => definition.type)).toEqual([
      "hirahr.labor_cost.month_published",
      "kivotasks.project.changed",
      "kivotasks.time_log.project_month_changed",
    ]);
  });
});
