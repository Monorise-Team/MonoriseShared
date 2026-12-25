import { type AnyEventDefinition } from "./define.js";
import { hirahrEvents } from "./hirahr-events.js";
import { kivotasksEvents } from "./kivotasks-events.js";
import { timotimeEvents } from "./timotime-events.js";

/** Every product event this library knows. Core events are in `coreEvents`. */
export const productEvents: readonly AnyEventDefinition[] = Object.freeze([
  ...hirahrEvents.definitions,
  ...kivotasksEvents.definitions,
  ...timotimeEvents.definitions,
]);

/** Definition of a product event, or `undefined` when this library does not know the type or the version. */
export function findProductEvent(type: string, version: number): AnyEventDefinition | undefined {
  return productEvents.find((definition) => definition.type === type && definition.version === version);
}

/**
 * Products that may receive a directed event of this type (ADR-0128), or `undefined` when the type is not directed.
 * Recipients belong to the type, so they are the same in every version.
 */
export function directedEventRecipients(type: string): readonly string[] | undefined {
  return productEvents.find((definition) => definition.type === type)?.recipients;
}
