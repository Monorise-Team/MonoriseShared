import { z } from "zod";
import { defineEvent } from "./define.js";
import { EventValidationError } from "./errors.js";

/**
 * Fewest people behind any amount of labor costs that leaves HiraHR (ADR-0128). With two people each of them could
 * subtract their own salary and learn the other one.
 */
export const HIRAHR_LABOR_COST_MIN_PEOPLE = 3;

/** Most unit and project rows in one part of a month, so the event fits the 16 KB limit of Core. */
export const HIRAHR_LABOR_COST_MAX_ROWS = 80;

/** Most parts of one month. */
export const HIRAHR_LABOR_COST_MAX_PARTS = 100;

/**
 * Builds the `resourceId` of a `hirahr.labor_cost.month_published` event: `<YYYY-MM>:<part>`, parts counted from 1.
 */
export function hirahrLaborCostMonthResourceId(month: string, part: number): string {
  return `${month}:${part}`;
}

const amountMinor = z.number().int().min(0);
const people = z.number().int().min(HIRAHR_LABOR_COST_MIN_PEOPLE);

const unitRow = z.strictObject({
  /** Core unit, or `null` for costs kept at the whole company. */
  unitId: z.uuid().nullable(),
  /** Cost of the people of this unit alone, without the units below it, in grosze. */
  amountMinor,
  employeeCount: people,
  /** The row also holds the cost of units too small to be shown on their own. */
  includesSmaller: z.boolean(),
});

/** Labor cost of one unit in a month. */
export type HirahrLaborCostUnitRow = z.infer<typeof unitRow>;

const projectRow = z
  .strictObject({
    /** One project, small projects together, or work outside projects. */
    kind: z.enum(["PROJECT", "OTHER_PROJECTS", "OUTSIDE_PROJECTS"]),
    /** KivoTasks project of a `PROJECT` row, otherwise `null`. */
    projectId: z.uuid().nullable(),
    amountMinor,
    minutes: z.number().int().min(0),
    employeeCount: people,
    /** The row also holds projects too small to be shown on their own. Always `true` for `OTHER_PROJECTS`. */
    includesSmaller: z.boolean(),
  })
  .refine((row) => (row.kind === "PROJECT") === (row.projectId !== null), {
    path: ["projectId"],
    message: "only a PROJECT row names a project",
  })
  .refine((row) => row.kind !== "OTHER_PROJECTS" || row.includesSmaller, {
    path: ["includesSmaller"],
    message: "OTHER_PROJECTS always holds smaller projects",
  });

/** Labor cost of one project (or of all the rest) in a month. */
export type HirahrLaborCostProjectRow = z.infer<typeof projectRow>;

function sum(rows: readonly { amountMinor: number }[]): number {
  return rows.reduce((total, row) => total + row.amountMinor, 0);
}

function isUnique(keys: readonly string[]): boolean {
  return new Set(keys).size === keys.length;
}

const unitKey = (row: HirahrLaborCostUnitRow) => row.unitId ?? "company";
const projectKey = (row: HirahrLaborCostProjectRow) => row.projectId ?? row.kind;

const monthPart = z
  .strictObject({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "month must be YYYY-MM"),
    /** Grows with every time the month is sent. The highest complete revision replaces the earlier ones. */
    revision: z.number().int().min(1),
    part: z.number().int().min(1),
    parts: z.number().int().min(1).max(HIRAHR_LABOR_COST_MAX_PARTS),
    currency: z.literal("PLN"),
    /** Totals of the whole month, the same in every part. */
    amountMinor,
    employeeCount: people,
    /** People whose cost is not included because data is missing. A count only, never who they are. */
    missingCount: z.number().int().min(0),
    units: z.array(unitRow),
    projects: z.array(projectRow),
  })
  .refine((value) => value.part <= value.parts, { path: ["part"], message: "part cannot exceed parts" })
  .refine(
    (value) => {
      const rows = value.units.length + value.projects.length;
      return rows >= 1 && rows <= HIRAHR_LABOR_COST_MAX_ROWS;
    },
    { path: ["units"], message: `a part has 1 to ${HIRAHR_LABOR_COST_MAX_ROWS} rows` },
  )
  .refine((value) => isUnique(value.units.map(unitKey)), { path: ["units"], message: "units must be unique" })
  .refine((value) => isUnique(value.projects.map(projectKey)), {
    path: ["projects"],
    message: "projects must be unique",
  })
  .refine((value) => [...value.units, ...value.projects].every((row) => row.employeeCount <= value.employeeCount), {
    path: ["employeeCount"],
    message: "a row cannot have more people than the month",
  })
  .refine(
    (value) => value.parts > 1 || (sum(value.units) === value.amountMinor && sum(value.projects) === value.amountMinor),
    { path: ["amountMinor"], message: "units and projects must both add up to the month" },
  );

/** Data of one part of a month of labor costs. */
export type HirahrLaborCostMonthPart = z.infer<typeof monthPart>;

/** A whole month of labor costs: what HiraHR sends and FynraFinance shows. */
export type HirahrLaborCostMonth = Omit<HirahrLaborCostMonthPart, "part" | "parts">;

/**
 * Emitted by HiraHR when a person with `hirahr.labor_costs.manage` sends the labor costs of a month to FynraFinance
 * (ADR-0128, integration K-19; `source: "hirahr"`, `resourceType: "labor_cost_month"`, `resourceId` from
 * {@link hirahrLaborCostMonthResourceId}, `resourceVersion` equal to `revision`). A large company sends the month in
 * parts; consumers use a revision only when they have all its parts (see {@link joinHirahrLaborCostMonth}).
 *
 * Directed: only FynraFinance gets it. This is the single exception to the rule that pay never goes to events
 * (ADR-0105), so every amount is a total of at least {@link HIRAHR_LABOR_COST_MIN_PEOPLE} people and the schema refuses
 * anything smaller. It MUST NEVER include people, their pay, rates or contracts.
 */
export const hirahrLaborCostMonthPublished = defineEvent({
  type: "hirahr.labor_cost.month_published",
  version: 1,
  recipients: ["fynrafinance"],
  data: monthPart,
});

/** Throws unless both lists of rows are complete: each adds up to the month, and no unit or project repeats. */
function assertWholeMonth(month: HirahrLaborCostMonth): void {
  const complete =
    sum(month.units) === month.amountMinor &&
    sum(month.projects) === month.amountMinor &&
    isUnique(month.units.map(unitKey)) &&
    isUnique(month.projects.map(projectKey));
  if (!complete) {
    throw new EventValidationError("Invalid labor cost month: units and projects must both add up to the month");
  }
}

/** Splits a month into the parts of its events. Throws `EventValidationError` when the month is not valid. */
export function splitHirahrLaborCostMonth(month: HirahrLaborCostMonth): HirahrLaborCostMonthPart[] {
  assertWholeMonth(month);
  const { units, projects, ...head } = month;
  const parts = Math.max(1, Math.ceil((units.length + projects.length) / HIRAHR_LABOR_COST_MAX_ROWS));

  return Array.from({ length: parts }, (_, index) => {
    const from = index * HIRAHR_LABOR_COST_MAX_ROWS;
    const to = from + HIRAHR_LABOR_COST_MAX_ROWS;
    const result = monthPart.safeParse({
      ...head,
      part: index + 1,
      parts,
      units: units.slice(from, to),
      projects: projects.slice(Math.max(0, from - units.length), Math.max(0, to - units.length)),
    });
    if (!result.success) {
      throw new EventValidationError("Invalid labor cost month", { issues: result.error.issues });
    }
    return result.data;
  });
}

/**
 * Joins the parts of one revision of a month, in any order. Returns `null` while a part is missing and throws
 * `EventValidationError` when the parts do not belong together or do not add up.
 */
export function joinHirahrLaborCostMonth(parts: readonly HirahrLaborCostMonthPart[]): HirahrLaborCostMonth | null {
  const [first] = parts;
  if (!first) return null;

  const sameMonth = parts.every(
    (part) =>
      part.month === first.month &&
      part.revision === first.revision &&
      part.parts === first.parts &&
      part.amountMinor === first.amountMinor &&
      part.employeeCount === first.employeeCount &&
      part.missingCount === first.missingCount,
  );
  if (!sameMonth || !isUnique(parts.map((part) => String(part.part)))) {
    throw new EventValidationError("Invalid labor cost month: the parts do not belong together");
  }
  if (parts.length < first.parts) return null;

  const { part: _part, parts: _parts, units: _units, projects: _projects, ...head } = first;
  const ordered = [...parts].sort((a, b) => a.part - b.part);
  const month: HirahrLaborCostMonth = {
    ...head,
    units: ordered.flatMap((part) => part.units),
    projects: ordered.flatMap((part) => part.projects),
  };
  assertWholeMonth(month);
  return month;
}
