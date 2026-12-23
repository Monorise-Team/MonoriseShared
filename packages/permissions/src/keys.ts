import { z } from "zod";

/** Wzorzec nazwy produktu (pierwszy segment klucza uprawnienia), np. `timotime`. */
export const PRODUCT_NAME_REGEX = /^[a-z][a-z0-9]*$/;

/** Wzorzec lokalnej nazwy uprawnienia (`resource.action` lub więcej segmentów), np. `entries.approve`. */
export const PERMISSION_NAME_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

/** Wzorzec pełnego klucza uprawnienia (`<product>.<resource>.<action>`), np. `timotime.entries.approve`. */
export const PERMISSION_KEY_REGEX = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*){2,}$/;

/** Schemat nazwy produktu. */
export const productNameSchema = z.string().regex(PRODUCT_NAME_REGEX, "Invalid product name");

/** Schemat pełnego klucza uprawnienia (`<product>.<resource>.<action>`). */
export const permissionKeySchema = z.string().regex(PERMISSION_KEY_REGEX, "Invalid permission key");

/**
 * Pojedynczy wpis manifestu uprawnień rejestrowanego w Core (ADR-0036). `mfa: true` oznacza, że osoba z tym
 * uprawnieniem (w dowolnym zakresie) musi mieć drugi składnik logowania (ADR-0117); brak pola to `false`.
 * `support: true` oznacza, że uprawnienie dostaje też operator Monorise w trybie wsparcia (ADR-0119).
 */
export const permissionManifestEntrySchema = z.object({
  key: permissionKeySchema,
  description: z.string().trim().min(1, "Permission description must not be empty"),
  mfa: z.boolean().optional(),
  support: z.boolean().optional(),
});
export type PermissionManifestEntry = Readonly<z.infer<typeof permissionManifestEntrySchema>>;

/** Dlaczego uprawnienie nie może mieć naraz `mfa` i `support`: `mfa` to dane wrażliwe albo ustawienia firmy. */
const SUPPORT_MFA_CONFLICT = "cannot be both mfa and support";

/**
 * Schemat manifestu uprawnień produktu wysyłanego do rejestracji w Core (ADR-0036).
 * Wymaga co najmniej jednego wpisu, unikalnych kluczy i tego samego prefiksu produktu we wszystkich kluczach.
 * Uprawnienie nie może mieć naraz `mfa` i `support`.
 */
export const permissionManifestSchema = z
  .array(permissionManifestEntrySchema)
  .min(1, "Permission manifest must contain at least one entry")
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();
    let expectedProduct: string | null = null;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;
      if (seen.has(entry.key)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "key"],
          message: `Duplicate permission key: "${entry.key}"`,
        });
      } else {
        seen.add(entry.key);
      }
      if (entry.mfa === true && entry.support === true) {
        ctx.addIssue({
          code: "custom",
          path: [i, "support"],
          message: `Permission "${entry.key}" ${SUPPORT_MFA_CONFLICT}`,
        });
      }

      const parsed = tryParsePermissionKey(entry.key);
      if (parsed === null) continue;

      if (expectedProduct === null) {
        expectedProduct = parsed.product;
      } else if (parsed.product !== expectedProduct) {
        ctx.addIssue({
          code: "custom",
          path: [i, "key"],
          message: `Permission key "${entry.key}" belongs to product "${parsed.product}", expected "${expectedProduct}"`,
        });
      }
    }
  });
export type PermissionManifest = readonly PermissionManifestEntry[];

/** Wynik rozbicia pełnego klucza uprawnienia na produkt i nazwę lokalną. */
export interface ParsedPermissionKey {
  readonly product: string;
  readonly name: string;
}

/** Wewnętrzne parsowanie klucza bez rzucania wyjątku (używane w `can`, `scopeOf`, `canDelegate`). */
export function tryParsePermissionKey(key: string): ParsedPermissionKey | null {
  if (typeof key !== "string" || !PERMISSION_KEY_REGEX.test(key)) {
    return null;
  }
  const dotIndex = key.indexOf(".");
  return {
    product: key.slice(0, dotIndex),
    name: key.slice(dotIndex + 1),
  };
}

/**
 * Rozbija pełny klucz uprawnienia `<product>.<resource>.<action>` na nazwę produktu i część lokalną.
 * Rzuca `TypeError`, jeśli klucz nie spełnia formatu.
 */
export function parsePermissionKey(key: string): ParsedPermissionKey {
  const parsed = tryParsePermissionKey(key);
  if (parsed === null) {
    throw new TypeError(`Invalid permission key: "${String(key)}"`);
  }
  return parsed;
}

/**
 * Definicja jednego uprawnienia w `definePermissions`: sam opis albo opis z oznaczeniem.
 * - `mfa: true`: dane wrażliwe i ustawienia całej firmy (ADR-0117). Core wymaga drugiego składnika logowania od
 *   każdej osoby, która ma to uprawnienie w dowolnym zakresie.
 * - `support: true`: operator Monorise w trybie wsparcia też je dostaje, w zakresie całej firmy (ADR-0119). Tylko
 *   dla odczytu danych, które nie są wrażliwe, więc nie łączy się z `mfa`.
 */
export type PermissionDefinition =
  string | { readonly description: string; readonly mfa?: boolean; readonly support?: boolean };

/** Zestaw uprawnień zadeklarowanych przez produkt (wynik `definePermissions`). */
export interface ProductPermissions<TProduct extends string, TDefs extends Record<string, PermissionDefinition>> {
  readonly product: TProduct;
  readonly keys: { readonly [K in keyof TDefs & string]: `${TProduct}.${K}` };
  /** Manifest do rejestracji w Core; `mfa` i `support` są tylko przy oznaczonych uprawnieniach. */
  readonly manifest: readonly {
    readonly key: `${TProduct}.${keyof TDefs & string}`;
    readonly description: string;
    readonly mfa?: true;
    readonly support?: true;
  }[];
}

/** Unia wszystkich pełnych kluczy uprawnień z deklaracji utworzonej przez `definePermissions`. */
export type PermissionKeyOf<T> = T extends { readonly keys: Record<string, infer K extends string> } ? K : never;

/**
 * Deklaruje uprawnienia produktu w kodzie (ADR-0036). Zwraca zamrożony obiekt z nazwą produktu,
 * typowanymi kluczami (`keys`) i manifestem do rejestracji w Core (`manifest`). Uprawnienie, które wymaga
 * MFA, deklaruje się obiektem: `"sensitive.read": { description: "Dane wrażliwe", mfa: true }` (ADR-0117),
 * a odczyt dostępny dla wsparcia przez `support: true` (ADR-0119).
 */
export function definePermissions<
  const TProduct extends string,
  const TDefs extends Record<string, PermissionDefinition>,
>(product: TProduct, definitions: TDefs): ProductPermissions<TProduct, TDefs> {
  if (typeof product !== "string" || !PRODUCT_NAME_REGEX.test(product)) {
    throw new TypeError(`Invalid product name: "${String(product)}"`);
  }
  if (definitions === null || typeof definitions !== "object" || Array.isArray(definitions)) {
    throw new TypeError(`Permission definitions for product "${product}" must be a plain object`);
  }

  const entries = Object.entries(definitions);
  if (entries.length === 0) {
    throw new TypeError(`Permission definitions for product "${product}" must not be empty`);
  }

  const keys: Record<string, string> = {};
  const manifest: Array<{ key: string; description: string; mfa?: true; support?: true }> = [];

  for (const [name, definition] of entries) {
    if (!PERMISSION_NAME_REGEX.test(name)) {
      throw new TypeError(`Invalid permission name "${name}" for product "${product}"`);
    }
    const { description, mfa, support } = readDefinition(`${product}.${name}`, definition);

    const fullKey = `${product}.${name}`;
    keys[name] = fullKey;
    manifest.push(
      Object.freeze({
        key: fullKey,
        description,
        ...(mfa && { mfa: true as const }),
        ...(support && { support: true as const }),
      }),
    );
  }

  return Object.freeze({
    product,
    keys: Object.freeze(keys) as { readonly [K in keyof TDefs & string]: `${TProduct}.${K}` },
    manifest: Object.freeze(manifest) as readonly {
      readonly key: `${TProduct}.${keyof TDefs & string}`;
      readonly description: string;
      readonly mfa?: true;
      readonly support?: true;
    }[],
  });
}

const DEFINITION_FIELDS: ReadonlySet<string> = new Set(["description", "mfa", "support"]);

/** Sprawdza jedną definicję uprawnienia: niepusty opis i opcjonalne oznaczenia typu `boolean`, bez innych pól. */
function readDefinition(key: string, definition: unknown): { description: string; mfa: boolean; support: boolean } {
  if (typeof definition === "string") {
    if (definition.trim().length === 0) {
      throw new TypeError(`Invalid description for permission "${key}": must be a non-empty string`);
    }
    return { description: definition.trim(), mfa: false, support: false };
  }
  if (definition === null || typeof definition !== "object" || Array.isArray(definition)) {
    throw new TypeError(
      `Invalid definition for permission "${key}": must be a string or { description, mfa, support }`,
    );
  }
  const record = definition as Record<string, unknown>;
  const unknownField = Object.keys(record).find((field) => !DEFINITION_FIELDS.has(field));
  if (unknownField !== undefined) {
    throw new TypeError(`Invalid definition for permission "${key}": unknown field "${unknownField}"`);
  }
  if (typeof record.description !== "string" || record.description.trim().length === 0) {
    throw new TypeError(`Invalid description for permission "${key}": must be a non-empty string`);
  }
  for (const flag of ["mfa", "support"] as const) {
    if (record[flag] !== undefined && typeof record[flag] !== "boolean") {
      throw new TypeError(`Invalid ${flag} flag for permission "${key}": must be a boolean`);
    }
  }
  const mfa = record.mfa === true;
  const support = record.support === true;
  if (mfa && support) throw new TypeError(`Permission "${key}" ${SUPPORT_MFA_CONFLICT}`);
  return { description: record.description.trim(), mfa, support };
}
