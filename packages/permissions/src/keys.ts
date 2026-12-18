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
 */
export const permissionManifestEntrySchema = z.object({
  key: permissionKeySchema,
  description: z.string().trim().min(1, "Permission description must not be empty"),
  mfa: z.boolean().optional(),
});
export type PermissionManifestEntry = Readonly<z.infer<typeof permissionManifestEntrySchema>>;

/**
 * Schemat manifestu uprawnień produktu wysyłanego do rejestracji w Core (ADR-0036).
 * Wymaga co najmniej jednego wpisu, unikalnych kluczy i tego samego prefiksu produktu we wszystkich kluczach.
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
 * Definicja jednego uprawnienia w `definePermissions`: sam opis albo opis z oznaczeniem `mfa: true` dla
 * uprawnień do danych wrażliwych i ustawień całej firmy (ADR-0117). Core wymaga wtedy drugiego składnika
 * logowania od każdej osoby, która ma to uprawnienie w dowolnym zakresie.
 */
export type PermissionDefinition = string | { readonly description: string; readonly mfa?: boolean };

/** Zestaw uprawnień zadeklarowanych przez produkt (wynik `definePermissions`). */
export interface ProductPermissions<TProduct extends string, TDefs extends Record<string, PermissionDefinition>> {
  readonly product: TProduct;
  readonly keys: { readonly [K in keyof TDefs & string]: `${TProduct}.${K}` };
  /** Manifest do rejestracji w Core; `mfa: true` tylko przy uprawnieniach, które wymagają MFA. */
  readonly manifest: readonly {
    readonly key: `${TProduct}.${keyof TDefs & string}`;
    readonly description: string;
    readonly mfa?: true;
  }[];
}

/** Unia wszystkich pełnych kluczy uprawnień z deklaracji utworzonej przez `definePermissions`. */
export type PermissionKeyOf<T> = T extends { readonly keys: Record<string, infer K extends string> } ? K : never;

/**
 * Deklaruje uprawnienia produktu w kodzie (ADR-0036). Zwraca zamrożony obiekt z nazwą produktu,
 * typowanymi kluczami (`keys`) i manifestem do rejestracji w Core (`manifest`). Uprawnienie, które wymaga
 * MFA, deklaruje się obiektem: `"sensitive.read": { description: "Dane wrażliwe", mfa: true }` (ADR-0117).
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
  const manifest: Array<{ readonly key: string; readonly description: string; readonly mfa?: true }> = [];

  for (const [name, definition] of entries) {
    if (!PERMISSION_NAME_REGEX.test(name)) {
      throw new TypeError(`Invalid permission name "${name}" for product "${product}"`);
    }
    const { description, mfa } = readDefinition(`${product}.${name}`, definition);

    const fullKey = `${product}.${name}`;
    keys[name] = fullKey;
    manifest.push(
      Object.freeze(mfa ? { key: fullKey, description, mfa: true as const } : { key: fullKey, description }),
    );
  }

  return Object.freeze({
    product,
    keys: Object.freeze(keys) as { readonly [K in keyof TDefs & string]: `${TProduct}.${K}` },
    manifest: Object.freeze(manifest) as readonly {
      readonly key: `${TProduct}.${keyof TDefs & string}`;
      readonly description: string;
      readonly mfa?: true;
    }[],
  });
}

/** Sprawdza jedną definicję uprawnienia: niepusty opis i opcjonalne `mfa` typu `boolean`, bez innych pól. */
function readDefinition(key: string, definition: unknown): { description: string; mfa: boolean } {
  if (typeof definition === "string") {
    if (definition.trim().length === 0) {
      throw new TypeError(`Invalid description for permission "${key}": must be a non-empty string`);
    }
    return { description: definition.trim(), mfa: false };
  }
  if (definition === null || typeof definition !== "object" || Array.isArray(definition)) {
    throw new TypeError(`Invalid definition for permission "${key}": must be a string or { description, mfa }`);
  }
  const record = definition as Record<string, unknown>;
  const unknownField = Object.keys(record).find((field) => field !== "description" && field !== "mfa");
  if (unknownField !== undefined) {
    throw new TypeError(`Invalid definition for permission "${key}": unknown field "${unknownField}"`);
  }
  if (typeof record.description !== "string" || record.description.trim().length === 0) {
    throw new TypeError(`Invalid description for permission "${key}": must be a non-empty string`);
  }
  if (record.mfa !== undefined && typeof record.mfa !== "boolean") {
    throw new TypeError(`Invalid mfa flag for permission "${key}": must be a boolean`);
  }
  return { description: record.description.trim(), mfa: record.mfa === true };
}
