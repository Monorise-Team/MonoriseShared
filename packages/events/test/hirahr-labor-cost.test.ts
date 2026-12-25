import { describe, expect, it } from "vitest";
import {
  EventValidationError,
  HIRAHR_LABOR_COST_MAX_ROWS,
  hirahrLaborCostMonthPublished,
  hirahrLaborCostMonthResourceId,
  joinHirahrLaborCostMonth,
  splitHirahrLaborCostMonth,
  type HirahrLaborCostMonth,
  type HirahrLaborCostMonthPart,
} from "../src/index.js";

const ACME_ORG_ID = "01936f4e-7d10-7a2b-8c3d-4e5f6a7b8c9d";
const WAREHOUSE_UNIT_ID = "01936f4e-6000-7000-8000-000000000001";
const NEW_WAREHOUSE_PROJECT_ID = "01936f4e-6000-7000-8000-000000000010";

const uuid = (index: number) => `01936f4e-6000-7000-8000-${String(index).padStart(12, "0")}`;

/** November of Acme from ADR-0128: Anna, Jan and Piotr, 27 200 zł together, 7 900 zł of it on "Nowy magazyn". */
function november(): HirahrLaborCostMonth {
  return {
    month: "2026-11",
    revision: 1,
    currency: "PLN",
    amountMinor: 2_720_000,
    employeeCount: 3,
    missingCount: 2,
    units: [{ unitId: WAREHOUSE_UNIT_ID, amountMinor: 2_720_000, employeeCount: 3, includesSmaller: true }],
    projects: [
      {
        kind: "PROJECT",
        projectId: NEW_WAREHOUSE_PROJECT_ID,
        amountMinor: 790_000,
        minutes: 8_400,
        employeeCount: 3,
        includesSmaller: false,
      },
      {
        kind: "OUTSIDE_PROJECTS",
        projectId: null,
        amountMinor: 1_930_000,
        minutes: 20_400,
        employeeCount: 3,
        includesSmaller: false,
      },
    ],
  };
}

function publish(data: HirahrLaborCostMonthPart) {
  return hirahrLaborCostMonthPublished.create({
    source: "hirahr",
    organizationId: ACME_ORG_ID,
    resourceType: "labor_cost_month",
    resourceId: hirahrLaborCostMonthResourceId(data.month, data.part),
    resourceVersion: data.revision,
    data,
  });
}

/** A month of a company with `units` units and `projects` projects, 5 people and 1 000 zł in each row. */
function largeMonth(units: number, projects: number): HirahrLaborCostMonth {
  const amount = 100_000 * units;
  return {
    ...november(),
    amountMinor: amount,
    employeeCount: 99_999,
    units: Array.from({ length: units }, (_, index) => ({
      unitId: uuid(index),
      amountMinor: 100_000,
      employeeCount: 5,
      includesSmaller: false,
    })),
    projects: [
      ...Array.from({ length: projects }, (_, index) => ({
        kind: "PROJECT" as const,
        projectId: uuid(10_000 + index),
        amountMinor: 1_000,
        minutes: 60_000,
        employeeCount: 5,
        includesSmaller: false,
      })),
      {
        kind: "OUTSIDE_PROJECTS" as const,
        projectId: null,
        amountMinor: amount - 1_000 * projects,
        minutes: 0,
        employeeCount: 5,
        includesSmaller: true,
      },
    ],
  };
}

describe("hirahr.labor_cost.month_published (ADR-0128, K-19)", () => {
  it("goes only to FynraFinance", () => {
    const [part] = splitHirahrLaborCostMonth(november());
    const event = publish(part!);
    expect(event.recipients).toEqual(["fynrafinance"]);
    expect(event.resourceId).toBe("2026-11:1");
    expect(hirahrLaborCostMonthPublished.parse(JSON.parse(JSON.stringify(event)))).toEqual(event);
  });

  it("refuses every amount of fewer than three people", () => {
    const [part] = splitHirahrLaborCostMonth(november());
    const small = [
      { ...part!, employeeCount: 2 },
      { ...part!, units: [{ ...part!.units[0]!, employeeCount: 2 }] },
      { ...part!, projects: [{ ...part!.projects[0]!, employeeCount: 1 }, part!.projects[1]!] },
    ];
    for (const data of small) {
      expect(() => publish(data)).toThrow(EventValidationError);
    }
    expect(() =>
      splitHirahrLaborCostMonth({ ...november(), units: [{ ...november().units[0]!, employeeCount: 2 }] }),
    ).toThrow(EventValidationError);
  });

  it("refuses people, foreign currency, repeated rows and rows that do not add up", () => {
    const [part] = splitHirahrLaborCostMonth(november());
    const [project, outside] = part!.projects;
    const wrong: unknown[] = [
      { ...part!, employeeIds: [uuid(1)] },
      { ...part!, currency: "EUR" },
      { ...part!, amountMinor: 2_720_001 },
      { ...part!, projects: [project] },
      { ...part!, projects: [project, project, outside] },
      { ...part!, projects: [{ ...project!, projectId: null }, outside] },
      { ...part!, projects: [{ ...project!, kind: "OTHER_PROJECTS", projectId: null }, outside] },
      { ...part!, part: 2 },
      { ...part!, month: "2026-13" },
    ];
    for (const data of wrong) {
      expect(() => publish(data as HirahrLaborCostMonthPart)).toThrow(EventValidationError);
    }
  });

  it("splits a large month into events that fit Core and joins them in any order", () => {
    const month = largeMonth(150, 120);
    const parts = splitHirahrLaborCostMonth(month);
    expect(parts).toHaveLength(4);
    for (const part of parts) {
      expect(part.units.length + part.projects.length).toBeLessThanOrEqual(HIRAHR_LABOR_COST_MAX_ROWS);
      expect(JSON.stringify(publish(part).data).length).toBeLessThan(16_000);
    }

    expect(joinHirahrLaborCostMonth([...parts].reverse())).toEqual(month);
    expect(joinHirahrLaborCostMonth(parts.slice(1))).toBeNull();
    expect(joinHirahrLaborCostMonth([])).toBeNull();
  });

  it("refuses parts of different revisions, repeated parts and parts that do not add up", () => {
    const parts = splitHirahrLaborCostMonth(largeMonth(100, 10));
    const [first, second] = parts as [HirahrLaborCostMonthPart, HirahrLaborCostMonthPart];
    expect(() => joinHirahrLaborCostMonth([first, { ...second, revision: 2 }])).toThrow(EventValidationError);
    expect(() => joinHirahrLaborCostMonth([first, first])).toThrow(EventValidationError);
    expect(() => joinHirahrLaborCostMonth([first, { ...second, units: [] }])).toThrow(EventValidationError);
  });
});
