import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  EVENT_RECIPIENTS_MAX,
  EVENT_SOURCE_PATTERN,
  billingInvoiceCreated,
  directedEventRecipients,
  eventEnvelopeSchema,
  findProductEvent,
  organizationDataDeletionRequested,
  organizationDataExportRequested,
  organizationEmployeeAnonymized,
  organizationEmployeeCreated,
  organizationEmployeeUpdated,
  sameRecipients,
  uuidv7,
  type EventEnvelope,
} from "@monorise-team/events";
import {
  parsePermissionKey,
  permissionKeySchema,
  permissionManifestSchema,
  permissionSnapshotSchema,
  productNameSchema,
  type PermissionGrant,
  type PermissionManifestEntry,
  type PermissionSnapshot,
} from "@monorise-team/permissions";
import { jwtVerify } from "jose";
import { z } from "zod";
import {
  applyOrganizationSpec,
  createOrganizationBuilder,
  createOrganizationData,
  type CreateOrganizationInput,
  type DeclarativeOrganizationSpec,
  type FakeAccountRecord,
  type FakeEmployeeRecord,
  type FakeEntitlementRecord,
  type FakeOrganizationBuilder,
  type FakeOrganizationData,
  type FakeProductResourceRoleRecord,
  type FakeWorkSchedule,
  type OrganizationUserTokenOptions,
  type SeededOrganization,
} from "./builders.js";
import { buildCalendarUpdatedEvent, buildPermissionsChangedEvent } from "./events.js";
import { createFakeInvoices, type AddFakeInvoiceInput, type FakeInvoice } from "./invoices.js";
import { createTestIssuer, type TestIssuer } from "./issuer.js";
import { polishStatutoryHolidays, type FakeCalendarDay } from "./polish-calendar.js";
import { createSupportSignIn, type FakeSupportEntry } from "./support-sign-in.js";

export const CORE_PERMISSIONS_REGISTER_SCOPE = "core:permissions.register";
export const CORE_PERMISSIONS_READ_SCOPE = "core:permissions.read";
export const CORE_DIRECTORY_READ_SCOPE = "core:directory.read";
export const CORE_EVENTS_READ_SCOPE = "core:events.read";
export const CORE_EVENTS_PUBLISH_SCOPE = "core:events.publish";
export const CORE_AUDIT_WRITE_SCOPE = "core:audit.write";
/**
 * Zatrudnianie i zmiany kadrowe z produktu kadrowego (`hr/employees`, ADR-0106). Jak w Core nie należy do
 * domyślnych zakresów: produkt dostaje go tylko przez jawne `scopes` w `FakeCoreProductConfig`.
 */
export const CORE_EMPLOYEES_SYNC_SCOPE = "core:employees.sync";
/**
 * Zarządzanie gotowymi rolami produktu w zakresie zasobu (`resource-roles`, ADR-0109). Jak w Core nie należy do
 * domyślnych zakresów: produkt dostaje go tylko przez jawne `scopes` w `FakeCoreProductConfig`.
 */
export const CORE_RESOURCE_ROLES_WRITE_SCOPE = "core:resource_roles.write";
/**
 * Raport zużycia miejsca na pliki (`products/{productKey}/usage`, ADR-0121). Jak w Core nie należy do domyślnych
 * zakresów: produkt z plikami dostaje go tylko przez jawne `scopes` w `FakeCoreProductConfig`.
 */
export const CORE_USAGE_REPORT_SCOPE = "core:usage.report";
/**
 * Potwierdzanie zleceń danych, np. usunięcia danych osoby (`data-requests`, ADR-0120). Jak w Core nie należy do
 * domyślnych zakresów: produkt dostaje go tylko przez jawne `scopes` w `FakeCoreProductConfig`.
 */
export const CORE_DATA_REQUESTS_WRITE_SCOPE = "core:data_requests.write";
/**
 * Odczyt faktury za Monorise (`products/{productKey}/invoices`, ADR-0127). W Core ma go tylko FynraFinance: produkt
 * dostaje go przez jawne `scopes` w `FakeCoreProductConfig`.
 */
export const CORE_INVOICES_READ_SCOPE = "core:invoices.read";

const FAKE_CORE_OPERATIONS = [
  "jwks",
  "token",
  "health",
  "me",
  "permissionSnapshot",
  "directoryOrganization",
  "directoryUnits",
  "directoryUnitMembers",
  "directoryEmployees",
  "directoryCalendar",
  "registerPermissions",
  "registerRoleTemplates",
  "listProductEvents",
  "publishProductEvents",
  "createProductAuditEntry",
  "createHrEmployee",
  "updateHrEmployee",
  "listProductResourceRoles",
  "createProductResourceRole",
  "deleteProductResourceRole",
  "deleteProductResourceRoles",
  "reportProductUsage",
  "getProductInvoice",
  "completeProductDataRequest",
  "claimProductDataDeletion",
  "createDataExport",
  "listDataExports",
  "createDataExportDownload",
  "claimProductDataExport",
  "createProductDataExportFile",
  "completeProductDataExport",
  "createSupportAccessGrant",
  "listSupportAccessGrants",
  "revokeSupportAccessGrant",
] as const;

export type FakeCoreOperation = (typeof FAKE_CORE_OPERATIONS)[number];

export type FakeCoreFault =
  | { readonly status: 500 | 502 | 503 | 504 }
  | { readonly status: 429; readonly retryAfterSeconds: number }
  | { readonly delayMs: number }
  | { readonly networkError: true };

export interface FailNextOptions {
  /** Liczba kolejnych wywołań operacji, dla których zadziała wstrzyknięta awaria (domyślnie `1`). */
  times?: number;
}

export type FakeCoreCalls = ((operation: FakeCoreOperation) => number) & Record<FakeCoreOperation, number>;

const HTTP_FAULT_DEFAULTS: Record<500 | 502 | 503 | 504, { code: string; message: string }> = {
  500: { code: "INTERNAL_ERROR", message: "Wewnętrzny błąd serwera" },
  502: { code: "SERVICE_UNAVAILABLE", message: "Błąd bramy serwera" },
  503: { code: "SERVICE_UNAVAILABLE", message: "Usługa tymczasowo niedostępna" },
  504: { code: "SERVICE_UNAVAILABLE", message: "Przekroczono czas oczekiwania bramy" },
};

const DEFAULT_MACHINE_SCOPES = [
  CORE_PERMISSIONS_REGISTER_SCOPE,
  CORE_PERMISSIONS_READ_SCOPE,
  CORE_DIRECTORY_READ_SCOPE,
  CORE_EVENTS_READ_SCOPE,
  CORE_EVENTS_PUBLISH_SCOPE,
  CORE_AUDIT_WRITE_SCOPE,
] as const;

const MAX_PERMISSION_MANIFEST_ENTRIES = 500;
const MAX_ROLE_TEMPLATE_ENTRIES = 100;
const MAX_ROLE_PERMISSIONS = 200;
const MAX_DIRECTORY_FILTER_IDS = 100;
const DEFAULT_PAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 100;
const DEFAULT_EVENT_FEED_LIMIT = 100;
const MAX_EVENT_FEED_LIMIT = 500;
const MAX_PUBLISH_EVENTS_BATCH = 50;
const MAX_PUBLISH_EVENT_DATA_BYTES = 16 * 1024;
const MAX_AUDIT_METADATA_BYTES = 4 * 1024;
const MAX_PRODUCT_RESOURCE_ROLES_PER_RESOURCE = 50;
const STORAGE_LIMIT_KEY = "storage.bytes";
const DEFAULT_STORAGE_LIMIT_BYTES = 10 * 1024 ** 3;
/** Jak w Core link do pliku faktury działa 5 minut (ADR-0127). */
const INVOICE_DOWNLOAD_TTL_MS = 5 * 60_000;
const USAGE_WARNING_RATIO = 0.8;
const DATA_EXPORT_CORE_PART_NAME = "Firma i pracownicy";
const DATA_EXPORT_RATE_LIMIT_MS = 24 * 60 * 60 * 1000;
const DATA_EXPORT_LEASE_MS = 30 * 60 * 1000;
const DATA_DELETION_LEASE_MS = 30 * 60 * 1000;
const DATA_EXPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DATA_EXPORT_UPLOAD_TTL_MS = 60 * 60 * 1000;
const DATA_EXPORT_DOWNLOAD_TTL_MS = 5 * 60 * 1000;
const DATA_EXPORT_MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;
const DATA_EXPORT_MAX_FILES_PER_ATTEMPT = 200;
const DATA_EXPORT_ENDED_ENTITLEMENT_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
// Puste archiwum ZIP (rekord końca katalogu centralnego, 22 bajty).
const EMPTY_ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const ROLE_TEMPLATE_KEY_REGEX = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*)+$/;
const RESOURCE_ROLE_ID_REGEX = /^[a-z][a-z0-9_]{0,39}:[A-Za-z0-9._-]{1,159}$/;
const PRODUCT_EVENT_TYPE_REGEX = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9_]*)+$/;
const PRODUCT_RESOURCE_TYPE_REGEX = /^[a-z][a-z0-9_]{0,63}$/;
const EVENT_FEED_CURSOR_REGEX = /^(0|[1-9][0-9]{0,18})$/;
const IDEMPOTENCY_KEY_REGEX = /^[!-~]([ -~]*[!-~])?$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

const AccessTokenClaimsSchema = z.object({
  iss: z.string(),
  sub: z.uuid(),
  aud: z.union([z.string(), z.array(z.string())]),
  org_id: z.uuid(),
  employee_id: z.uuid(),
  authz_rev: z.number().int().nonnegative(),
  iat: z.number(),
  exp: z.number(),
});

const MachineTokenClaimsSchema = z.object({
  iss: z.string(),
  sub: z.string().min(1).optional(),
  aud: z.union([z.string(), z.array(z.string())]),
  client_id: z.string().min(1),
  scope: z.string().default(""),
  org_id: z.never().optional(),
  iat: z.number(),
  exp: z.number(),
});

const PermissionSnapshotQuerySchema = z.object({
  organizationId: z.uuid(),
  accountId: z.uuid(),
});

const CalendarYearSchema = z
  .string()
  .regex(/^\d{4}$/, "Rok musi być czterocyfrową liczbą całkowitą z zakresu 2000–2100")
  .transform((value) => Number(value))
  .pipe(z.number().int().min(2000).max(2100));

const DirectoryOrganizationQuerySchema = z.object({ organizationId: z.uuid() });
const DirectoryUnitStatusQuerySchema = z.object({ status: z.enum(["ACTIVE", "ARCHIVED"]).optional() });
const DirectoryCalendarQuerySchema = z.object({
  organizationId: z.uuid(),
  year: CalendarYearSchema,
});

const PageLimitSchema = z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT);
const PageCursorSchema = z.string().min(1).max(256);
const EventFeedLimitSchema = z.coerce.number().int().min(1).max(MAX_EVENT_FEED_LIMIT).default(DEFAULT_EVENT_FEED_LIMIT);
const EventFeedCursorSchema = z.string().regex(EVENT_FEED_CURSOR_REGEX, "Nieprawidłowy kursor kanału zdarzeń");
const IdempotencyKeyHeaderSchema = z
  .string()
  .min(1)
  .max(255)
  .regex(IDEMPOTENCY_KEY_REGEX, "Nieprawidłowy nagłówek Idempotency-Key");
const UuidSchema = z.uuid();
const HOUR_MS = 60 * 60 * 1000;
/** Jak w Core: od 1 godziny do 7 dni, domyślnie 48 godzin (ADR-0119). */
const SupportAccessProductsSchema = z
  .array(productNameSchema)
  .min(1)
  .max(20)
  .refine((products) => new Set(products).size === products.length, "Aplikacja powtarza się na liście");
const CreateSupportAccessGrantSchema = z
  .object({
    products: SupportAccessProductsSchema,
    durationHours: z
      .number()
      .int()
      .min(1)
      .max(7 * 24)
      .default(48),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

/** Jak w Core: dostęp awaryjny trwa najwyżej dobę i zawsze ma powód. */
const EmergencyAccessSchema = z.object({
  products: SupportAccessProductsSchema,
  durationHours: z.number().int().min(1).max(24),
  reason: z.string().trim().min(10).max(500),
});
/** Jedno wejście operatora trwa najwyżej 12 godzin, nawet przy dłuższej zgodzie. */
const SUPPORT_ENTRY_MAX_MS = 12 * HOUR_MS;

const WORK_SCHEDULE_DAYS = ["1", "2", "3", "4", "5", "6", "7"] as const;
const WorkScheduleDayMinutesSchema = z.number().int().min(0).max(1440);
const WorkScheduleSchema = z
  .object({
    "1": WorkScheduleDayMinutesSchema.optional(),
    "2": WorkScheduleDayMinutesSchema.optional(),
    "3": WorkScheduleDayMinutesSchema.optional(),
    "4": WorkScheduleDayMinutesSchema.optional(),
    "5": WorkScheduleDayMinutesSchema.optional(),
    "6": WorkScheduleDayMinutesSchema.optional(),
    "7": WorkScheduleDayMinutesSchema.optional(),
  })
  .strict();

/** Jak `HrCreateEmployee` w Core (ADR-0106): pracownik bez konta. */
const HrCreateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    workEmail: z.email().max(254).optional(),
    jobTitle: z.string().trim().min(1).max(120).nullable().optional(),
    workSchedule: WorkScheduleSchema.nullable().optional(),
  })
  .strict();

/** Jak `HrUpdateEmployee` w Core (ADR-0106); koniec umowy to `status: FORMER`. */
const HrUpdateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    jobTitle: z.string().trim().min(1).max(120).nullable().optional(),
    workSchedule: WorkScheduleSchema.nullable().optional(),
    status: z.enum(["ACTIVE", "FORMER"]).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.firstName !== undefined ||
      data.lastName !== undefined ||
      data.jobTitle !== undefined ||
      data.workSchedule !== undefined ||
      data.status !== undefined,
    { message: "Podaj co najmniej jedno pole do zmiany" },
  );

const ResourceRoleIdSchema = z.string().max(200).regex(RESOURCE_ROLE_ID_REGEX, "Nieprawidłowy identyfikator zasobu");

const CreateProductResourceRoleSchema = z
  .object({
    accountId: UuidSchema,
    roleKey: z.string().min(1).max(120),
    resourceId: ResourceRoleIdSchema,
    validUntil: z.iso.datetime({ offset: true }).optional(),
    actorAccountId: UuidSchema,
  })
  .strict();

const PublishProductEventItemSchema = z
  .object({
    id: z.uuid(),
    organizationId: z.uuid(),
    type: z.string().max(128).regex(PRODUCT_EVENT_TYPE_REGEX, "Nieprawidłowy typ zdarzenia"),
    version: z.number().int().min(1).max(1000),
    resourceType: z.string().regex(PRODUCT_RESOURCE_TYPE_REGEX, "Nieprawidłowy typ zasobu"),
    resourceId: z.string().min(1).max(128),
    resourceVersion: z.number().int().min(0).max(2_147_483_647),
    occurredAt: z.iso.datetime({ offset: true }),
    recipients: z
      .array(z.string().regex(EVENT_SOURCE_PATTERN, "Nieprawidłowy klucz produktu"))
      .min(1, "Podaj co najmniej jednego odbiorcę")
      .max(EVENT_RECIPIENTS_MAX, `Zdarzenie może mieć co najwyżej ${EVENT_RECIPIENTS_MAX} odbiorców`)
      .refine((keys) => new Set(keys).size === keys.length, "Odbiorcy nie mogą się powtarzać")
      .optional(),
    data: z.record(z.string(), z.unknown()),
  })
  .strict();

type PublishProductEventItem = z.infer<typeof PublishProductEventItemSchema>;

/**
 * Jak w Core (ADR-0128): zdarzenie skierowane ma dokładnie tych odbiorców, których jego typ ma w bibliotece zdarzeń, i
 * dane zgodne z jej schematem.
 */
function directedEventProblem(event: PublishProductEventItem): { field: string; message: string } | null {
  const recipients = directedEventRecipients(event.type);
  if (!sameRecipients(event.recipients, recipients)) {
    return {
      field: "recipients",
      message: recipients
        ? `To zdarzenie musi być skierowane do: ${recipients.join(", ")}`
        : "Ten typ zdarzenia nie ma odbiorców w bibliotece zdarzeń",
    };
  }
  if (!recipients) return null;
  const definition = findProductEvent(event.type, event.version);
  if (!definition) return { field: "version", message: "Core nie zna tej wersji zdarzenia skierowanego" };
  return definition.dataSchema.safeParse(event.data).success
    ? null
    : { field: "data", message: "Dane nie zgadzają się ze schematem zdarzenia" };
}

const PublishProductEventsRequestSchema = z
  .object({
    events: z
      .array(PublishProductEventItemSchema)
      .min(1, "Wymagane jest co najmniej jedno zdarzenie")
      .max(MAX_PUBLISH_EVENTS_BATCH, `Można wysłać co najwyżej ${MAX_PUBLISH_EVENTS_BATCH} zdarzeń naraz`),
  })
  .strict();

const CreateProductAuditEntrySchema = z
  .object({
    action: z.string().max(100).regex(PRODUCT_EVENT_TYPE_REGEX, "Nieprawidłowa nazwa akcji"),
    resourceType: z.string().min(1).max(64),
    resourceId: z.string().min(1).max(256),
    actorAccountId: z.uuid().nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

const RegisterPermissionsRequestSchema = permissionManifestSchema.max(
  MAX_PERMISSION_MANIFEST_ENTRIES,
  `Manifest uprawnień może zawierać co najwyżej ${MAX_PERMISSION_MANIFEST_ENTRIES} pozycji`,
);

const UniqueRolePermissionKeysSchema = z
  .array(permissionKeySchema)
  .min(1, "Rola musi zawierać co najmniej jedno uprawnienie")
  .max(MAX_ROLE_PERMISSIONS, `Rola może zawierać co najwyżej ${MAX_ROLE_PERMISSIONS} uprawnień`)
  .superRefine((keys, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]!;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [i],
          message: `Zduplikowany klucz uprawnienia: "${key}"`,
        });
      } else {
        seen.add(key);
      }
    }
  });

const RoleTemplateEntrySchema = z.object({
  key: z.string().regex(ROLE_TEMPLATE_KEY_REGEX, "Nieprawidłowy klucz szablonu roli"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500).nullable().optional(),
  permissions: UniqueRolePermissionKeysSchema,
});

export type RoleTemplateManifestEntry = z.infer<typeof RoleTemplateEntrySchema>;

const RegisterRoleTemplatesRequestSchema = z
  .array(RoleTemplateEntrySchema)
  .max(
    MAX_ROLE_TEMPLATE_ENTRIES,
    `Manifest szablonów ról może zawierać co najwyżej ${MAX_ROLE_TEMPLATE_ENTRIES} pozycji`,
  )
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;
      if (seen.has(entry.key)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "key"],
          message: `Zduplikowany klucz szablonu roli: "${entry.key}"`,
        });
      } else {
        seen.add(entry.key);
      }
    }
  });

const ReportUsageSchema = z.strictObject({
  limitKey: z.literal(STORAGE_LIMIT_KEY),
  used: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});

const CompleteDataRequestSchema = z.strictObject({
  retention: z
    .strictObject({
      reason: z.enum(["EMPLOYEE_FILES", "WORKING_TIME_RECORDS", "ACCOUNTING_DOCUMENTS"]),
      until: z.iso.date(),
    })
    .nullable(),
});

const CreateDataExportFileSchema = z.strictObject({
  attempt: z.number().int().positive(),
  sizeBytes: z.number().int().min(1).max(DATA_EXPORT_MAX_FILE_BYTES),
});

const CompleteDataExportPartSchema = z.strictObject({
  attempt: z.number().int().positive(),
});

/** Plik archiwum eksportu w atrapie Core (ADR-0120), razem z wysłanymi bajtami ZIP. */
export interface FakeDataExportFile {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly bytes: Uint8Array;
}

/** Część eksportu w atrapie Core: `product: null` to część samego Core. */
export interface FakeDataExportPart {
  readonly product: string | null;
  readonly name: string;
  readonly completedAt: string | null;
  readonly files: readonly FakeDataExportFile[];
}

/** Eksport danych firmy w atrapie Core (ADR-0120). */
export interface FakeDataExport {
  readonly id: string;
  readonly organizationId: string;
  readonly status: "PREPARING" | "PARTIAL" | "READY" | "EXPIRED";
  readonly createdAt: string;
  readonly readyAt: string | null;
  readonly expiresAt: string | null;
  readonly parts: readonly FakeDataExportPart[];
}

/** Osoba przy zgodzie na dostęp serwisowy; `name` to `null`, gdy tego konta nie ma już w firmie. */
export interface FakeSupportAccessPerson {
  readonly accountId: string;
  readonly name: string | null;
}

/** Dostęp serwisowy zespołu Monorise w atrapie Core (ADR-0119): zgoda Ownera albo dostęp awaryjny bez zgody. */
export interface FakeSupportAccessGrant {
  readonly id: string;
  readonly kind: "CONSENT" | "EMERGENCY";
  /** `EXPIRED` od chwili `expiresAt` według zegara atrapy. */
  readonly status: "ACTIVE" | "REVOKED" | "EXPIRED";
  readonly products: readonly { readonly key: string; readonly name: string }[];
  readonly reason: string | null;
  readonly startsAt: string;
  readonly expiresAt: string;
  /** `null` tylko przy dostępie awaryjnym. */
  readonly grantedBy: FakeSupportAccessPerson | null;
  readonly revokedAt: string | null;
  readonly revokedBy: FakeSupportAccessPerson | null;
  /** Operator, który zakończył dostęp przed terminem. */
  readonly revokedByOperator: string | null;
  /** Przy dostępie awaryjnym: kto z zespołu Monorise o niego poprosił i kto go zatwierdził. */
  readonly emergency: { readonly requestedBy: string; readonly approvedBy: string } | null;
}

export interface GrantSupportAccessOptions {
  /** Klucze aplikacji, do których firma ma teraz dostęp. */
  products: readonly string[];
  /** Pełne godziny od 1 do 168 (domyślnie 48). */
  durationHours?: number;
  reason?: string;
}

export interface GrantEmergencyAccessOptions {
  /** Klucze aplikacji, do których firma ma teraz dostęp. */
  products: readonly string[];
  /** Pełne godziny od 1 do 24 (domyślnie 24). */
  durationHours?: number;
  /** Od 10 do 500 znaków. */
  reason: string;
  /** Imiona i nazwiska dwóch różnych operatorów. */
  requestedBy: string;
  approvedBy: string;
}

/** Zlecenie danych w atrapie Core (ADR-0120): stan i zatrzymane dane w każdym produkcie firmy. */
export interface FakeDataRequest {
  readonly id: string;
  readonly kind: "PERSON_ANONYMIZATION" | "ORGANIZATION_DELETION";
  readonly organizationId: string;
  /** Usunięta osoba albo `null` przy usunięciu całej firmy. */
  readonly employeeId: string | null;
  readonly createdAt: string;
  readonly products: readonly {
    readonly product: string;
    readonly status: "PENDING" | "COMPLETED";
    readonly retention: { readonly reason: string; readonly until: string } | null;
  }[];
}

export interface FakeCoreProductConfig {
  /** Klucz produktu, np. `"timotime"`. */
  key: string;
  /** Nazwa produktu (opcjonalna). */
  name?: string;
  /** Identyfikator poufnego klienta OAuth (np. `"timotime-web"`). */
  clientId: string;
  /** Sekret klienta OAuth do przepływu `client_credentials`. */
  clientSecret: string;
  /**
   * Dozwolone zakresy maszynowe (domyślnie `core:permissions.register`, `core:permissions.read`, `core:directory.read`,
   * `core:events.read`, `core:events.publish` i `core:audit.write`). `core:employees.sync`,
   * `core:resource_roles.write`, `core:usage.report`, `core:invoices.read` i `core:data_requests.write` trzeba podać jawnie.
   */
  scopes?: readonly string[];
}

export interface CreateFakeCoreOptions {
  /** Adres serwera logowania Core (pole `iss`), domyślnie `https://auth.monorise.test`. */
  issuer?: string;
  /** Adres Core API (pole `aud`/`resource`), domyślnie równy `issuer` lub `https://api.monorise.test`. */
  coreApiUrl?: string;
  /** Opcjonalny gotowy wystawca kluczy i tokenów. */
  testIssuer?: TestIssuer;
  /** Zarejestrowane produkty i ich poufni klienci OAuth. */
  products?: readonly FakeCoreProductConfig[];
  /** Opcjonalna funkcja zwracająca bieżący czas (np. do deterministycznych testów wygasania). */
  now?: () => Date;
  /** Maksymalny rozmiar strony dla katalogu (`directory/units`, `directory/unit-members` i `directory/employees`). */
  directoryPageSize?: number;
}

export interface RecordedPermissionsRegistration {
  readonly productKey: string;
  readonly clientId: string;
  readonly manifest: readonly PermissionManifestEntry[];
  readonly receivedAt: Date;
}

export interface RecordedRoleTemplatesRegistration {
  readonly productKey: string;
  readonly clientId: string;
  readonly templates: readonly RoleTemplateManifestEntry[];
  readonly receivedAt: Date;
}

/** Zdarzenie zapisane w kanale atrapy Core z rosnącym numerem `sequence`. */
export interface FakeCoreFeedEvent extends EventEnvelope {
  readonly sequence: string;
}

/** Opcje emisji zdarzenia `organization.calendar.updated` do kanału atrapy Core (ADR-0107). */
export interface EmitCalendarUpdatedOptions {
  /** Wersja zasobu firmy (domyślnie automatycznie inkrementowana wersja firmy w atrapie Core). */
  resourceVersion?: number;
  /** Źródło zdarzenia (domyślnie `"core"`). */
  source?: string;
  /** Opcjonalny jawny identyfikator zdarzenia (domyślnie generowany UUIDv7). */
  id?: string;
  /** Opcjonalna data wystąpienia zdarzenia (domyślnie bieżący czas atrapy Core). */
  occurredAt?: Date;
  /** Opcjonalny 32-znakowy hex `traceId`. */
  traceId?: string;
}

/** Wpis dziennika audytu zapisany przez produkt przez `POST /core/v1/organizations/{organizationId}/audit-log`. */
export interface RecordedAuditEntry {
  readonly id: string;
  readonly organizationId: string;
  readonly productKey: string;
  readonly productName: string;
  readonly clientId: string;
  /** `OPERATOR`, gdy produkt podał identyfikator wejścia operatora w trybie wsparcia (ADR-0119). */
  readonly actorType: "PRODUCT" | "OPERATOR";
  readonly actorAccountId: string | null;
  /** Operator i zgoda; tylko przy `OPERATOR`. */
  readonly actorOperatorId?: string;
  readonly supportAccessGrantId?: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface FakeCoreServerHandle {
  /** Pełny adres uruchomionego serwera, np. `http://127.0.0.1:54321`. */
  readonly url: string;
  readonly port: number;
  readonly server: Server;
  close(): Promise<void>;
}

export interface ListenOptions {
  host?: string;
  port?: number;
  /**
   * Czy zsynchronizować `issuer` i `coreApiUrl` z adresem uruchomionego serwera HTTP.
   * Domyślnie `true`, gdy `issuer` nie został jawnie podany w `createFakeCore`, w przeciwnym razie `false`.
   */
  syncUrls?: boolean;
}

interface StoredPermission {
  key: string;
  description: string;
  deprecatedAt: Date | null;
  /** Osoba z tym uprawnieniem musi mieć MFA (`mfa: true` w manifeście, ADR-0117). */
  requiresMfa?: boolean;
  /** Dostępne dla operatora Monorise w trybie wsparcia (`support: true` w manifeście, ADR-0119). */
  support?: boolean;
}

interface StoredRoleTemplate {
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  archivedAt: Date | null;
}

interface RegisteredProduct {
  key: string;
  name: string;
  clientId: string;
  clientSecret: string;
  scopes: Set<string>;
  permissions: Map<string, StoredPermission>;
  roleTemplates: Map<string, StoredRoleTemplate>;
}

class FakeCoreApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: { field?: string; message: string }[] = [],
  ) {
    super(message);
  }
}

class FakeCoreNetworkError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "TypeError";
  }
}

export interface FakeCore {
  /** Aktywny wystawca kluczy i tokenów JWT. */
  readonly issuer: TestIssuer;
  /** Adres serwera logowania Core (`iss`). */
  readonly issuerUrl: string;
  /** Adres Core API (`aud` / `resource`). */
  readonly coreApiUrl: string;
  /** Zarejestrowane produkty. */
  registerProduct(product: FakeCoreProductConfig): void;
  /** Oznacza uprawnienie produktu jako wycofane (`deprecatedAt`), przez co znika z migawek. */
  deprecatePermission(productKey: string, permissionKey: string): void;
  /** Tworzy firmę w atrapie Core i zwraca płynnego budowniczego. */
  organization(input: CreateOrganizationInput): FakeOrganizationBuilder;
  /** Zasila atrapę Core firmą opisaną deklaratywnym obiektem. */
  seedOrganization(spec: DeclarativeOrganizationSpec): SeededOrganization;
  /** Zwraca budowniczego istniejącej firmy po jej identyfikatorze. */
  getOrganization(organizationId: string): FakeOrganizationBuilder | undefined;
  /** Podpisuje token użytkownika dla dowolnego konta zarejestrowanego w atrapie Core. */
  signUserToken(accountId: string, options: OrganizationUserTokenOptions): Promise<string>;
  /** Oblicza i waliduje migawkę uprawnień dokładnie według reguł Core (bez wywołania HTTP). */
  buildPermissionSnapshot(productKey: string, organizationId: string, accountId: string): PermissionSnapshot;
  /** Historia wywołań rejestracji uprawnień i szablonów ról przesłanych przez produkty. */
  readonly registrations: {
    readonly permissions: readonly RecordedPermissionsRegistration[];
    readonly roleTemplates: readonly RecordedRoleTemplatesRegistration[];
  };
  /** Dopisuje kopertę zdarzenia (np. Core lub innego produktu) do kanału zdarzeń atrapy Core z kolejnym `sequence`. */
  appendEvent(envelope: EventEnvelope): FakeCoreFeedEvent;
  /** Buduje i dopisuje zdarzenie `organization.calendar.updated` (ADR-0107) do kanału atrapy Core przez `appendEvent`. */
  emitCalendarUpdated(organizationId: string, year: number, options?: EmitCalendarUpdatedOptions): FakeCoreFeedEvent;
  /** Zwraca wszystkie zdarzenia w kanale atrapy Core w kolejności rosnących numerów `sequence`. */
  publishedEvents(): readonly FakeCoreFeedEvent[];
  /** Czyści kanał zdarzeń atrapy Core (oraz licznik `sequence` i pamięć duplikatów). */
  resetEvents(): void;
  /** Zwraca wpisy dziennika audytu zapisane przez produkty. */
  auditEntries(): readonly RecordedAuditEntry[];
  /** Czyści zapisane wpisy dziennika audytu produktów. */
  resetAuditEntries(): void;
  /** Ustawia limit miejsca na pliki jednej firmy w bajtach (domyślnie 10 GB, ADR-0121). */
  setStorageLimit(organizationId: string, limitBytes: number): void;
  /** Ustawia pliki firmy w innym produkcie, np. żeby sprawdzić wspólny limit bez uruchamiania tego produktu. */
  setProductUsage(organizationId: string, productKey: string, usedBytes: number): void;
  /** Ostatnia suma bajtów zgłoszona dla produktu albo `null`, gdy produkt jeszcze nic nie zgłosił. */
  productUsage(organizationId: string, productKey: string): number | null;
  /**
   * Dodaje firmie fakturę za Monorise jak zespół Monorise w MonoriseAdmin (ADR-0127) i dopisuje
   * `billing.invoice.created` do kanału zdarzeń.
   */
  addInvoice(organizationId: string, input?: AddFakeInvoiceInput): FakeInvoice;
  /**
   * Usuwa dane osoby jak „Usuń dane osoby” w Core (ADR-0120): zastępuje imię i nazwisko wpisem „Usunięta osoba #N”,
   * wyłącza konto z rolami i dostępem i dopisuje `organization.employee.anonymized` do kanału zdarzeń.
   */
  anonymizeEmployee(organizationId: string, employeeId: string): FakeDataRequest;
  /** Zlecenia danych firmy w kolejności powstania, z potwierdzeniami produktów. */
  dataRequests(organizationId: string): readonly FakeDataRequest[];
  /**
   * Kończy umowę firmy i od razu zleca usunięcie jej danych (ADR-0120): wyłącza dostęp do aplikacji i wysyła
   * `organization.data_deletion.requested` do każdego produktu, z którego firma kiedykolwiek korzystała.
   */
  requestDataDeletion(organizationId: string): FakeDataRequest;
  /**
   * Tworzy eksport danych firmy jak Owner w Core (ADR-0120): część Core plus po jednej dla każdego produktu
   * z dostępem aktywnym albo zakończonym w ostatnich 90 dniach, i emituje `organization.data_export.requested`.
   */
  requestDataExport(organizationId: string): FakeDataExport;
  /** Oznacza część samego Core jako gotową; gdy to ostatnia część, eksport przechodzi w `READY`. */
  completeCoreDataExportPart(exportId: string, files?: readonly { readonly bytes: Uint8Array }[]): FakeDataExport;
  /** Eksporty danych firmy z częściami i plikami (w tym wysłanymi bajtami ZIP). */
  dataExports(organizationId: string): readonly FakeDataExport[];
  /** Zgody na dostęp serwisowy firmy od najnowszych, także odwołane i wygasłe (ADR-0119). */
  supportAccessGrants(organizationId: string): readonly FakeSupportAccessGrant[];
  /** Zgoda Ownera bez wywołania HTTP; te same reguły co `POST /core/v1/support-access` (domyślnie 48 godzin). */
  grantSupportAccess(organizationId: string, options: GrantSupportAccessOptions): FakeSupportAccessGrant;
  /** Dostęp awaryjny bez zgody Ownera, zatwierdzony przez drugiego operatora, jak po decyzji w MonoriseAdmin. */
  grantEmergencyAccess(organizationId: string, options: GrantEmergencyAccessOptions): FakeSupportAccessGrant;
  /**
   * Koniec dostępu przed terminem bez wywołania HTTP: odwołuje go Owner albo kończy `operator` (imię i nazwisko).
   * Dostęp awaryjny może zakończyć tylko operator.
   */
  revokeSupportAccess(grantId: string, options?: { operator?: string }): void;
  /** Operator Monorise wchodzi do aplikacji firmy za tą zgodą, jak po użyciu biletu w Core. */
  enterSupport(grantId: string, options: { product: string; operatorId?: string }): FakeSupportEntry;
  /**
   * Udaje przeglądarkę operatora na stronie logowania Core: adres z przekierowania `GET /api/auth/sign-in` produktu
   * zamienia na adres powrotu z kodem. Token, odświeżenie i profil obsługuje już atrapa.
   */
  approveSupportSignIn(entryId: string, authorizeUrl: string): string;
  /**
   * Liczniki wywołań poszczególnych endpointów atrapy Core (łącznie z wywołaniami z wstrzykniętą awarią).
   * Działa zarówno jako funkcja `calls(operation)`, jak i obiekt z polami `calls.<operation>`.
   */
  readonly calls: FakeCoreCalls;
  /** Kolejkuje awarię dla wskazanej operacji (domyślnie dla 1 kolejnego wywołania). */
  failNext(operation: FakeCoreOperation, fault: FakeCoreFault, options?: FailNextOptions): void;
  /** Usuwa wszystkie zakolejkowane awarie dla wszystkich operacji. */
  clearFaults(): void;
  /** Zeruje liczniki wywołań wszystkich operacji. */
  resetCalls(): void;
  /** Ustawia lub usuwa maksymalny rozmiar strony dla katalogu (jak `directoryPageSize`). */
  setDirectoryPageSize(pageSize: number | undefined): void;
  /** Handler zgodny z `fetch` do bezpośredniego podpięcia np. w `@monorise-team/sdk`. */
  readonly fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
  /** Uruchamia lokalny serwer HTTP na losowym porcie dla produktów wywołujących Core po adresie URL. */
  listen(options?: ListenOptions): Promise<FakeCoreServerHandle>;
  /** Czyści dane firm, historię rejestracji, wstrzyknięte awarie i liczniki wywołań (produkty i klucze pozostają). */
  reset(): void;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function validateDirectoryPageSize(pageSize: number | undefined): number | undefined {
  if (pageSize === undefined) return undefined;
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError("Rozmiar strony katalogu (directoryPageSize) musi być dodatnią liczbą całkowitą");
  }
  return pageSize;
}

function makeRequestId(): string {
  return `req_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
}

function jsonResponse(status: number, body: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function successEnvelope(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return jsonResponse(
    status,
    {
      data,
      meta: { requestId: makeRequestId() },
      error: null,
    },
    extraHeaders,
  );
}

function listEnvelope(data: unknown[], nextCursor: string | null): Response {
  return jsonResponse(200, {
    data,
    meta: { requestId: makeRequestId(), nextCursor },
    error: null,
  });
}

function errorEnvelope(
  status: number,
  code: string,
  message: string,
  details: { field?: string; message: string }[] = [],
  extraHeaders?: Record<string, string>,
): Response {
  return jsonResponse(
    status,
    {
      data: null,
      meta: { requestId: makeRequestId() },
      error: { code, message, details },
    },
    extraHeaders,
  );
}

function encodeCursor(id: string): string {
  return Buffer.from(id, "utf8").toString("base64url");
}

function decodeCursor(cursor: string): string {
  if (!BASE64URL_RE.test(cursor)) {
    throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędne dane wejściowe", [
      { field: "cursor", message: "Nieprawidłowy kursor stronicowania" },
    ]);
  }
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  if (!UuidSchema.safeParse(decoded).success || encodeCursor(decoded) !== cursor) {
    throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędne dane wejściowe", [
      { field: "cursor", message: "Nieprawidłowy kursor stronicowania" },
    ]);
  }
  return decoded;
}

function parseOrFail<T>(schema: z.ZodType<T>, value: unknown, message = "Błędne dane wejściowe"): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      ...(issue.path.length > 0 ? { field: issue.path.map(String).join(".") } : {}),
      message: issue.message,
    }));
    throw new FakeCoreApiError(422, "VALIDATION_FAILED", message, details);
  }
  return result.data;
}

function isEntitlementActive(entitlement: FakeEntitlementRecord, now: Date): boolean {
  const nowMs = now.getTime();
  return (
    entitlement.status === "ACTIVE" &&
    entitlement.startsAt.getTime() <= nowMs &&
    (entitlement.endsAt === null || entitlement.endsAt.getTime() > nowMs)
  );
}

function parseBearerHeader(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Brak tokenu dostępu");
  }
  const token = header.slice(7).trim();
  if (!token) {
    throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Brak tokenu dostępu");
  }
  return token;
}

function extractClientCredentials(
  request: Request,
  form: URLSearchParams,
): { clientId: string; clientSecret: string } | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && /^Basic\s+/i.test(authHeader)) {
    const raw = Buffer.from(authHeader.replace(/^Basic\s+/i, "").trim(), "base64").toString("utf8");
    const separator = raw.indexOf(":");
    if (separator !== -1) {
      return {
        clientId: decodeURIComponent(raw.slice(0, separator)),
        clientSecret: decodeURIComponent(raw.slice(separator + 1)),
      };
    }
  }
  const clientId = form.get("client_id");
  const clientSecret = form.get("client_secret");
  if (clientId && clientSecret) {
    return { clientId, clientSecret };
  }
  return null;
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

function cloneJsonObject(value: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeJson(item));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = canonicalizeJson(record[key]);
      }
    }
    return sorted;
  }
  return value;
}

function eventContentFingerprint(input: {
  source: string;
  organizationId: string | null;
  type: string;
  version: number;
  resourceType: string;
  resourceId: string;
  resourceVersion: number;
  occurredAt: string;
  recipients?: readonly string[];
  data: Record<string, unknown>;
}): string {
  return JSON.stringify({
    source: input.source,
    organizationId: input.organizationId,
    type: input.type,
    version: input.version,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    resourceVersion: input.resourceVersion,
    occurredAt: new Date(input.occurredAt).toISOString(),
    ...(input.recipients ? { recipients: [...input.recipients].sort() } : {}),
    data: canonicalizeJson(input.data),
  });
}

function utf8ByteLength(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

function readNodeRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function parsePageAndRepeatableFilter(
  searchParams: URLSearchParams,
  filterParamName?: string,
): {
  organizationId: string;
  filterIds?: string[];
  limit: number;
  afterId?: string;
} {
  const organizationId = parseOrFail(z.object({ organizationId: z.uuid() }), {
    organizationId: searchParams.get("organizationId") ?? undefined,
  }).organizationId;

  const limitRaw = searchParams.get("limit");
  const limit = parseOrFail(z.object({ limit: PageLimitSchema }), limitRaw !== null ? { limit: limitRaw } : {}).limit;

  const cursorRaw = searchParams.get("cursor");
  let afterId: string | undefined;
  if (cursorRaw !== null) {
    const validatedCursor = parseOrFail(z.object({ cursor: PageCursorSchema }), { cursor: cursorRaw }).cursor;
    afterId = decodeCursor(validatedCursor);
  }

  const rawFilterValues = filterParamName ? searchParams.getAll(filterParamName) : [];
  let filterIds: string[] | undefined;
  if (filterParamName && rawFilterValues.length > 0) {
    const validated = parseOrFail(z.object({ [filterParamName]: z.array(z.uuid()).max(MAX_DIRECTORY_FILTER_IDS) }), {
      [filterParamName]: rawFilterValues,
    })[filterParamName] as string[];
    filterIds = [...new Set(validated)];
  }

  return {
    organizationId,
    ...(filterIds !== undefined ? { filterIds } : {}),
    limit,
    ...(afterId !== undefined ? { afterId } : {}),
  };
}

function paginateById<T extends { id: string }>(
  rows: readonly T[],
  limit: number,
  afterId?: string,
): { items: T[]; nextCursor: string | null } {
  const sorted = [...rows]
    .filter((row) => (afterId !== undefined ? row.id > afterId : true))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const hasMore = sorted.length > limit;
  const items = hasMore ? sorted.slice(0, limit) : sorted;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last.id) : null,
  };
}

/**
 * Tworzy atrapę MonoriseCore (Auth JWKS + OAuth `client_credentials` + Core API `/core/v1/*`)
 * zgodną z prawdziwym zachowaniem Core (`server.ts`, `authorization.ts`, `permissions-registry.ts`).
 */
export async function createFakeCore(options: CreateFakeCoreOptions = {}): Promise<FakeCore> {
  const hasExplicitIssuer = options.issuer !== undefined || options.testIssuer !== undefined;
  let activeIssuerUrl = normalizeUrl(options.testIssuer?.issuer ?? options.issuer ?? "https://auth.monorise.test");
  let activeCoreApiUrl = normalizeUrl(
    options.coreApiUrl ?? options.testIssuer?.issuer ?? options.issuer ?? "https://api.monorise.test",
  );
  let activeIssuer: TestIssuer = options.testIssuer ?? (await createTestIssuer({ issuer: activeIssuerUrl }));
  const getNow = options.now ?? (() => new Date());
  let directoryPageSize = validateDirectoryPageSize(options.directoryPageSize);

  const products = new Map<string, RegisteredProduct>();
  const organizations = new Map<string, FakeOrganizationData>();
  const permissionRegistrations: RecordedPermissionsRegistration[] = [];
  const roleTemplateRegistrations: RecordedRoleTemplatesRegistration[] = [];
  const faultQueues = new Map<FakeCoreOperation, FakeCoreFault[]>();

  interface StoredFeedEvent {
    sequence: bigint;
    id: string;
    type: string;
    version: number;
    source: string;
    organizationId: string | null;
    resourceType: string;
    resourceId: string;
    resourceVersion: number;
    occurredAt: string;
    traceId?: string;
    /** Odbiorcy zdarzenia skierowanego (ADR-0128); bez nich zdarzenie dostają wszystkie produkty firmy. */
    recipients?: readonly string[];
    data: Record<string, unknown>;
  }

  let nextEventSequence = 0n;
  const eventFeed: StoredFeedEvent[] = [];
  const eventFingerprintsById = new Map<string, string>();
  const recordedAuditEntries: RecordedAuditEntry[] = [];
  const auditIdempotencyCache = new Map<string, { fingerprint: string; result: { id: string; createdAt: string } }>();
  const hrEmployeeIdempotencyCache = new Map<string, { fingerprint: string; employee: Record<string, unknown> }>();
  const resourceRoleIdempotencyCache = new Map<string, { fingerprint: string; assignment: Record<string, unknown> }>();
  const storageLimits = new Map<string, number>();
  const storageUsage = new Map<string, Map<string, number>>();
  const dataRequestsById = new Map<string, FakeDataRequest>();
  /** Dzierżawy zleceń usunięcia firmy, klucz `requestId:produkt`. */
  const dataDeletionLeases = new Map<string, { attempt: number; leaseUntil: number }>();

  interface StoredDataExportFile {
    id: string;
    attempt: number;
    number: number;
    sizeBytes: number;
    bytes: Uint8Array | null;
  }

  interface StoredDataExportPart {
    product: string | null;
    name: string;
    attempt: number;
    leaseUntil: number | null;
    completedAt: string | null;
    files: StoredDataExportFile[];
  }

  interface StoredDataExport {
    id: string;
    organizationId: string;
    status: "PREPARING" | "PARTIAL" | "READY" | "EXPIRED";
    createdAtMs: number;
    createdAt: string;
    readyAt: string | null;
    expiresAt: string | null;
    expiresAtMs: number | null;
    parts: StoredDataExportPart[];
  }

  interface StoredSupportAccessGrant {
    id: string;
    organizationId: string;
    productKeys: string[];
    reason: string | null;
    startsAt: Date;
    expiresAt: Date;
    /** `null` przy dostępie awaryjnym, który ma za to `emergency`. */
    grantedByAccountId: string | null;
    emergency: { requestedBy: string; approvedBy: string } | null;
    revokedAt: Date | null;
    revokedByAccountId: string | null;
    revokedByOperator: string | null;
  }

  const supportAccessById = new Map<string, StoredSupportAccessGrant>();
  const supportAccessIdempotencyCache = new Map<string, string>();

  const supportSignIn = createSupportSignIn({
    now: getNow,
    issuer: () => activeIssuer,
    accessUntil: supportAccessUntil,
    productOfClient: (clientId) => [...products.values()].find((product) => product.clientId === clientId)?.key,
  });

  const dataExportsById = new Map<string, StoredDataExport>();
  const dataExportCreateIdempotencyCache = new Map<string, string>();
  const exportUploadTokens = new Map<
    string,
    { file: StoredDataExportFile; expectedSizeBytes: number; expiresAtMs: number }
  >();
  const exportDownloadTokens = new Map<
    string,
    { bytes: Uint8Array; fileName: string; contentType: string; expiresAtMs: number }
  >();
  const invoices = createFakeInvoices(getNow);

  const callCounts: Record<FakeCoreOperation, number> = {
    jwks: 0,
    token: 0,
    health: 0,
    me: 0,
    permissionSnapshot: 0,
    directoryOrganization: 0,
    directoryUnits: 0,
    directoryUnitMembers: 0,
    directoryEmployees: 0,
    directoryCalendar: 0,
    registerPermissions: 0,
    registerRoleTemplates: 0,
    listProductEvents: 0,
    publishProductEvents: 0,
    createProductAuditEntry: 0,
    createHrEmployee: 0,
    updateHrEmployee: 0,
    listProductResourceRoles: 0,
    createProductResourceRole: 0,
    deleteProductResourceRole: 0,
    deleteProductResourceRoles: 0,
    reportProductUsage: 0,
    getProductInvoice: 0,
    completeProductDataRequest: 0,
    claimProductDataDeletion: 0,
    createDataExport: 0,
    listDataExports: 0,
    createDataExportDownload: 0,
    claimProductDataExport: 0,
    createProductDataExportFile: 0,
    completeProductDataExport: 0,
    createSupportAccessGrant: 0,
    listSupportAccessGrants: 0,
    revokeSupportAccessGrant: 0,
  };

  const calls = ((operation: FakeCoreOperation): number => callCounts[operation]) as FakeCoreCalls;
  for (const op of FAKE_CORE_OPERATIONS) {
    Object.defineProperty(calls, op, {
      enumerable: true,
      get: () => callCounts[op],
      set: (value: number) => {
        callCounts[op] = value;
      },
    });
  }

  function failNext(operation: FakeCoreOperation, fault: FakeCoreFault, failOptions: FailNextOptions = {}): void {
    const times = failOptions.times ?? 1;
    if (!Number.isInteger(times) || times < 1) {
      throw new RangeError("Parametr times w failNext musi być dodatnią liczbą całkowitą");
    }
    if ("delayMs" in fault && (!Number.isFinite(fault.delayMs) || fault.delayMs < 0)) {
      throw new RangeError("Opóźnienie delayMs w failNext musi być nieujemną liczbą");
    }
    if (
      "status" in fault &&
      fault.status === 429 &&
      (!Number.isFinite(fault.retryAfterSeconds) || fault.retryAfterSeconds < 0)
    ) {
      throw new RangeError("Parametr retryAfterSeconds w failNext musi być nieujemną liczbą");
    }
    const queue = faultQueues.get(operation) ?? [];
    for (let i = 0; i < times; i++) {
      queue.push(fault);
    }
    faultQueues.set(operation, queue);
  }

  function clearFaults(): void {
    faultQueues.clear();
  }

  function resetCalls(): void {
    for (const op of FAKE_CORE_OPERATIONS) {
      callCounts[op] = 0;
    }
  }

  function setDirectoryPageSize(pageSize: number | undefined): void {
    directoryPageSize = validateDirectoryPageSize(pageSize);
  }

  async function applyOperationHook(operation: FakeCoreOperation): Promise<Response | null> {
    callCounts[operation] += 1;
    const queue = faultQueues.get(operation);
    const fault = queue?.shift();
    if (!fault) return null;
    if (queue && queue.length === 0) {
      faultQueues.delete(operation);
    }
    if ("networkError" in fault) {
      throw new FakeCoreNetworkError(`Symulowany błąd sieci dla operacji "${operation}"`);
    }
    if ("delayMs" in fault) {
      if (fault.delayMs > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, fault.delayMs));
      }
      return null;
    }
    if (fault.status === 429) {
      return errorEnvelope(429, "RATE_LIMITED", "Przekroczono limit żądań", [], {
        "Retry-After": String(fault.retryAfterSeconds),
      });
    }
    const { code, message } = HTTP_FAULT_DEFAULTS[fault.status];
    return errorEnvelope(fault.status, code, message);
  }

  function registerProduct(config: FakeCoreProductConfig): void {
    const key = productNameSchema.parse(config.key);
    products.set(key, {
      key,
      name: config.name ?? key,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      scopes: new Set(config.scopes ?? DEFAULT_MACHINE_SCOPES),
      permissions: new Map(),
      roleTemplates: new Map(),
    });
  }

  for (const product of options.products ?? []) {
    registerProduct(product);
  }

  function deprecatePermission(productKey: string, permissionKey: string): void {
    const product = products.get(productKey);
    if (!product) {
      throw new Error(`Nieznany produkt "${productKey}" w atrapie Core`);
    }
    const existing = product.permissions.get(permissionKey);
    if (existing) {
      existing.deprecatedAt = getNow();
    } else {
      product.permissions.set(permissionKey, {
        key: permissionKey,
        description: permissionKey,
        deprecatedAt: getNow(),
      });
    }
  }

  function findAccountLocation(accountId: string): { org: FakeOrganizationData } | undefined {
    for (const org of organizations.values()) {
      if (org.accounts.has(accountId)) {
        return { org };
      }
    }
    return undefined;
  }

  function hasActiveEntitlement(org: FakeOrganizationData, productKey: string, now: Date): boolean {
    for (const ent of org.entitlements.values()) {
      if (ent.productKey === productKey && isEntitlementActive(ent, now)) {
        return true;
      }
    }
    return false;
  }

  function hadEntitlement(org: FakeOrganizationData, productKey: string): boolean {
    return [...org.entitlements.values()].some((entitlement) => entitlement.productKey === productKey);
  }

  function hasActiveAppAccess(org: FakeOrganizationData, accountId: string, productKey: string): boolean {
    for (const access of org.appAccesses.values()) {
      if (access.accountId === accountId && access.productKey === productKey && access.status === "ACTIVE") {
        return true;
      }
    }
    return false;
  }

  function isPermissionDeprecated(productKey: string, permissionKey: string): boolean {
    const product = products.get(productKey);
    const stored = product?.permissions.get(permissionKey);
    return stored !== undefined && stored.deprecatedAt !== null;
  }

  function computeAccountApps(
    org: FakeOrganizationData,
    account: FakeAccountRecord,
  ): { products: string[]; portal: boolean } {
    if (account.status !== "ACTIVE") {
      return { products: [], portal: false };
    }

    const now = getNow();
    const nowMs = now.getTime();
    const isOwner = org.ownerAccountId === account.id;

    const accessibleProducts = new Set<string>();
    for (const ent of org.entitlements.values()) {
      if (!isEntitlementActive(ent, now)) continue;
      if (isOwner || hasActiveAppAccess(org, account.id, ent.productKey)) {
        accessibleProducts.add(ent.productKey);
      }
    }

    let portal = isOwner;
    if (!portal) {
      for (const assignment of org.roleAssignments.values()) {
        if (assignment.accountId !== account.id) continue;
        const role = org.roles.get(assignment.roleId);
        if (!role || role.archivedAt !== null) continue;
        if (assignment.validFrom !== null) {
          const fromMs = assignment.validFrom.getTime();
          if (Number.isNaN(fromMs) || fromMs > nowMs) continue;
        }
        if (assignment.validUntil !== null) {
          const untilMs = assignment.validUntil.getTime();
          if (Number.isNaN(untilMs) || nowMs >= untilMs) continue;
        }
        if (
          role.permissions.some((permKey) => permKey.startsWith("core.") && !isPermissionDeprecated("core", permKey))
        ) {
          portal = true;
          break;
        }
      }
    }

    return {
      products: [...accessibleProducts].sort(),
      portal,
    };
  }

  function computePermissionSnapshot(
    productKey: string,
    organizationId: string,
    accountId: string,
  ): PermissionSnapshot {
    const org = organizations.get(organizationId);
    const supportEntry = supportSignIn.find(accountId);
    if (org && supportEntry?.organizationId === organizationId) {
      return computeSupportSnapshot(org, supportEntry, productKey);
    }
    const account = org?.accounts.get(accountId);
    if (!org || !account) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono konta w firmie");
    }

    // Zwracamy wszystkie jednostki firmy, łącznie z ARCHIVED (zgodnie z Core authorization.ts).
    const units = [...org.units.values()].map((unit) => ({
      id: unit.id,
      parentId: unit.parentId,
    }));
    const isOwner = org.ownerAccountId === account.id;

    if (account.status !== "ACTIVE") {
      return permissionSnapshotSchema.parse({
        accountId: account.id,
        organizationId: org.id,
        authzRevision: account.authzRevision,
        isOwner,
        products: [],
        grants: [],
        units,
      });
    }

    const now = getNow();
    const entitled = hasActiveEntitlement(org, productKey, now);
    const hasProductAccess = entitled && (isOwner || hasActiveAppAccess(org, account.id, productKey));

    const grants: PermissionGrant[] = [];
    for (const assignment of org.roleAssignments.values()) {
      if (assignment.accountId !== account.id) continue;
      const role = org.roles.get(assignment.roleId);
      if (!role || role.archivedAt !== null) continue;
      if (role.productKey !== productKey) continue;

      const validFrom = assignment.validFrom ? assignment.validFrom.toISOString() : null;
      const validUntil = assignment.validUntil ? assignment.validUntil.toISOString() : null;

      for (const permKey of role.permissions) {
        if (isPermissionDeprecated(productKey, permKey)) continue;
        // Odsiewamy klucze nienależące do produktu (np. nigdy `core.*`).
        const parsedKey = parsePermissionKey(permKey);
        if (parsedKey.product !== productKey) continue;
        grants.push({
          permission: permKey,
          scope: assignment.scope,
          validFrom,
          validUntil,
        });
      }
    }

    for (const assignment of org.productResourceRoles.values()) {
      if (assignment.accountId !== account.id || assignment.productKey !== productKey) continue;
      if (assignment.validUntil !== null && assignment.validUntil.getTime() <= now.getTime()) continue;
      const template = products.get(productKey)?.roleTemplates.get(assignment.roleKey);
      if (!template || template.archivedAt !== null) continue;

      const validUntil = assignment.validUntil ? assignment.validUntil.toISOString() : null;
      for (const permKey of template.permissions) {
        if (isPermissionDeprecated(productKey, permKey)) continue;
        const parsedKey = parsePermissionKey(permKey);
        if (parsedKey.product !== productKey) continue;
        grants.push({
          permission: permKey,
          scope: { type: "RESOURCE", resourceId: assignment.resourceId },
          validFrom: null,
          validUntil,
        });
      }
    }

    return permissionSnapshotSchema.parse({
      accountId: account.id,
      organizationId: org.id,
      authzRevision: account.authzRevision,
      isOwner,
      products: hasProductAccess ? [productKey] : [],
      grants,
      units,
    });
  }

  /**
   * Koniec dostępu dla wejścia operatora albo `null`, gdy już nie działa (jak `support_access_entry_claims` w Core):
   * razem ze zgodą, a najpóźniej 12 godzin po wejściu.
   */
  function supportAccessUntil(entry: FakeSupportEntry): Date | null {
    const grant = supportAccessById.get(entry.grantId);
    const org = organizations.get(entry.organizationId);
    const works =
      grant !== undefined &&
      org !== undefined &&
      grant.organizationId === org.id &&
      grant.productKeys.includes(entry.product) &&
      supportAccessStatus(grant) === "ACTIVE" &&
      hasActiveEntitlement(org, entry.product, getNow());
    if (!works) return null;
    const until = new Date(Math.min(grant.expiresAt.getTime(), Date.parse(entry.enteredAt) + SUPPORT_ENTRY_MAX_MS));
    return until.getTime() > getNow().getTime() ? until : null;
  }

  /** Migawka operatora: tylko uprawnienia z `support: true`, w całej firmie i najdłużej do końca zgody. */
  function computeSupportSnapshot(
    org: FakeOrganizationData,
    entry: FakeSupportEntry,
    productKey: string,
  ): PermissionSnapshot {
    const until = entry.product === productKey ? supportAccessUntil(entry) : null;
    const permissions = until === null ? [] : [...(products.get(productKey)?.permissions.values() ?? [])];
    return permissionSnapshotSchema.parse({
      accountId: entry.id,
      organizationId: org.id,
      authzRevision: 0,
      isOwner: false,
      products: until === null ? [] : [productKey],
      grants: permissions
        .filter((permission) => permission.support === true && !isPermissionDeprecated(productKey, permission.key))
        .map(({ key }) => ({
          permission: key,
          scope: { type: "ORGANIZATION" },
          validUntil: until?.toISOString() ?? null,
        })),
      units: [...org.units.values()].map(({ id, parentId }) => ({ id, parentId })),
    });
  }

  async function verifyUserCaller(request: Request) {
    const token = parseBearerHeader(request);
    let claims: z.infer<typeof AccessTokenClaimsSchema>;
    try {
      const { payload } = await jwtVerify(token, activeIssuer.localJWKSet, {
        issuer: activeIssuerUrl,
        audience: activeCoreApiUrl,
        algorithms: ["EdDSA"],
        currentDate: getNow(),
      });
      claims = AccessTokenClaimsSchema.parse(payload);
    } catch {
      throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Token jest nieważny albo wygasł");
    }

    const org = organizations.get(claims.org_id);
    const account = org?.accounts.get(claims.sub);
    if (!org || !account || account.employeeId !== claims.employee_id) {
      throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Token jest nieważny albo wygasł");
    }
    if (account.status === "DEACTIVATED") {
      throw new FakeCoreApiError(401, "ACCOUNT_DEACTIVATED", "Konto jest wyłączone");
    }
    if (account.status !== "ACTIVE") {
      throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Konto nie jest aktywne");
    }
    return { org, account };
  }

  async function verifyMachineCaller(request: Request, requiredScope: string) {
    const token = parseBearerHeader(request);
    let claims: z.infer<typeof MachineTokenClaimsSchema>;
    try {
      const { payload } = await jwtVerify(token, activeIssuer.localJWKSet, {
        issuer: activeIssuerUrl,
        audience: activeCoreApiUrl,
        algorithms: ["EdDSA"],
        currentDate: getNow(),
      });
      claims = MachineTokenClaimsSchema.parse(payload);
    } catch {
      throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Token jest nieważny albo wygasł");
    }

    const scopes = new Set(claims.scope.split(" ").filter(Boolean));
    if (!scopes.has(requiredScope)) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Token nie ma wymaganego zakresu uprawnień");
    }
    return { clientId: claims.client_id, scopes };
  }

  function requireProductForMachine(rawProductKey: string, clientId: string, deniedMessage: string): RegisteredProduct {
    const productKey = parseOrFail(z.object({ productKey: productNameSchema }), {
      productKey: rawProductKey,
    }).productKey;
    const product = products.get(productKey);
    if (!product) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono produktu");
    }
    if (product.clientId !== clientId) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", deniedMessage);
    }
    return product;
  }

  /** Katalog firmy: aktywny dostęp albo zarezerwowana, nieukończona część eksportu tego produktu (ADR-0120). */
  function requireOrgForDirectory(organizationId: string, productKey: string): FakeOrganizationData {
    const org = organizations.get(organizationId);
    const nowMs = getNow().getTime();
    const exporting = [...dataExportsById.values()].some(
      (entry) =>
        entry.organizationId === organizationId &&
        entry.parts.some(
          (part) =>
            part.product === productKey &&
            part.completedAt === null &&
            part.leaseUntil !== null &&
            part.leaseUntil > nowMs,
        ),
    );
    return org && exporting ? org : requireOrgWithActiveEntitlement(organizationId, productKey);
  }

  function requireOrgWithActiveEntitlement(organizationId: string, productKey: string): FakeOrganizationData {
    const org = organizations.get(organizationId);
    if (!org) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono firmy");
    }
    if (!hasActiveEntitlement(org, productKey, getNow())) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Firma nie ma aktywnego dostępu do tego produktu");
    }
    return org;
  }

  async function readJsonBody(request: Request): Promise<unknown> {
    const raw = await request.text();
    if (raw.trim().length === 0) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Nieprawidłowa treść żądania");
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Nieprawidłowa treść żądania");
    }
  }

  async function handleOAuthToken(request: Request): Promise<Response> {
    const rawBody = await request.text();
    const form = new URLSearchParams(rawBody);

    const grantType = form.get("grant_type");
    const isSupportGrant = grantType === "authorization_code" || grantType === "refresh_token";
    if (grantType !== "client_credentials" && !isSupportGrant) {
      return jsonResponse(400, {
        error: "unsupported_grant_type",
        error_description:
          "Atrapa obsługuje client_credentials, a authorization_code i refresh_token tylko w trybie wsparcia",
      });
    }

    const credentials = extractClientCredentials(request, form);
    if (!credentials) {
      return jsonResponse(401, {
        error: "invalid_client",
        error_description: "Brak danych uwierzytelniających klienta",
      });
    }

    const product = [...products.values()].find(
      (entry) => entry.clientId === credentials.clientId && entry.clientSecret === credentials.clientSecret,
    );
    if (!product) {
      return jsonResponse(401, {
        error: "invalid_client",
        error_description: "Nieznany klient lub nieprawidłowy sekret",
      });
    }
    if (isSupportGrant) return supportSignIn.token(form, product.clientId);

    const requestedResource = form.get("resource");
    const audience = requestedResource ? normalizeUrl(requestedResource) : activeCoreApiUrl;
    if (audience !== activeCoreApiUrl) {
      return jsonResponse(400, {
        error: "invalid_target",
        error_description: `Nieprawidłowy zasób docelowy (resource): oczekiwano ${activeCoreApiUrl}`,
      });
    }

    const requestedScopeRaw = (form.get("scope") ?? "").trim();
    const requestedScopes = requestedScopeRaw ? requestedScopeRaw.split(/\s+/).filter(Boolean) : [];
    if (requestedScopes.length === 0) {
      return jsonResponse(400, {
        error: "invalid_scope",
        error_description: "Wymagany jest co najmniej jeden zakres (scope)",
      });
    }
    const disallowed = requestedScopes.filter((scope) => !product.scopes.has(scope));
    if (disallowed.length > 0) {
      return jsonResponse(400, {
        error: "invalid_scope",
        error_description: `Niedozwolony zakres: ${disallowed.join(", ")}`,
      });
    }

    const grantedScope = requestedScopes.join(" ");
    const accessToken = await activeIssuer.signMachineToken({
      clientId: product.clientId,
      audience,
      scope: grantedScope,
      expiresIn: 300,
      now: getNow(),
    });

    return jsonResponse(200, {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: 300,
      scope: grantedScope,
    });
  }

  async function handleRegisterPermissions(request: Request, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_PERMISSIONS_REGISTER_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może rejestrować uprawnień wskazanego produktu",
    );

    const body = await readJsonBody(request);
    const manifest = parseOrFail(RegisterPermissionsRequestSchema, body, "Błędny manifest uprawnień");

    const prefixIssues: { field?: string; message: string }[] = [];
    for (let i = 0; i < manifest.length; i++) {
      const entry = manifest[i]!;
      const parsedKey = parsePermissionKey(entry.key);
      if (parsedKey.product !== product.key) {
        prefixIssues.push({
          field: `${i}.key`,
          message: `Klucz uprawnienia "${entry.key}" musi zaczynać się od prefiksu "${product.key}."`,
        });
      }
    }
    if (prefixIssues.length > 0) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędny prefiks klucza uprawnienia", prefixIssues);
    }

    const incomingKeys = new Set<string>();
    const added: string[] = [];
    const updated: string[] = [];
    const deprecated: string[] = [];
    const restored: string[] = [];
    let unchanged = 0;

    for (const entry of manifest) {
      incomingKeys.add(entry.key);
      // Jak w Core: bez pola `mfa` uprawnienie nie wymaga MFA (ADR-0117)
      const requiresMfa = entry.mfa === true;
      const support = entry.support === true;
      const current = product.permissions.get(entry.key);
      if (!current) {
        product.permissions.set(entry.key, {
          key: entry.key,
          description: entry.description,
          deprecatedAt: null,
          requiresMfa,
          support,
        });
        added.push(entry.key);
      } else if (current.deprecatedAt !== null) {
        current.description = entry.description;
        current.requiresMfa = requiresMfa;
        current.support = support;
        current.deprecatedAt = null;
        restored.push(entry.key);
      } else if (
        current.description !== entry.description ||
        (current.requiresMfa ?? false) !== requiresMfa ||
        (current.support ?? false) !== support
      ) {
        current.description = entry.description;
        current.requiresMfa = requiresMfa;
        current.support = support;
        updated.push(entry.key);
      } else {
        unchanged += 1;
      }
    }

    const now = getNow();
    for (const current of product.permissions.values()) {
      if (!incomingKeys.has(current.key) && current.deprecatedAt === null) {
        current.deprecatedAt = now;
        deprecated.push(current.key);
      }
    }

    added.sort();
    updated.sort();
    deprecated.sort();
    restored.sort();

    permissionRegistrations.push({
      productKey: product.key,
      clientId: machine.clientId,
      manifest: manifest.map((entry) => ({ ...entry })),
      receivedAt: now,
    });

    return successEnvelope({ added, updated, deprecated, restored, unchanged });
  }

  async function handleRegisterRoleTemplates(request: Request, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_PERMISSIONS_REGISTER_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może rejestrować szablonów ról wskazanego produktu",
    );

    const body = await readJsonBody(request);
    const templates = parseOrFail(RegisterRoleTemplatesRequestSchema, body, "Błędny manifest szablonów ról");

    const prefixIssues: { field?: string; message: string }[] = [];
    for (let i = 0; i < templates.length; i++) {
      const entry = templates[i]!;
      if (!entry.key.startsWith(`${product.key}.`)) {
        prefixIssues.push({
          field: `${i}.key`,
          message: `Klucz szablonu roli "${entry.key}" musi zaczynać się od prefiksu "${product.key}."`,
        });
      }
    }
    if (prefixIssues.length > 0) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędny prefiks klucza szablonu roli", prefixIssues);
    }

    const activePermissions = new Set(
      [...product.permissions.values()].filter((p) => p.deprecatedAt === null).map((p) => p.key),
    );
    const permIssues: { field?: string; message: string }[] = [];
    for (let i = 0; i < templates.length; i++) {
      const entry = templates[i]!;
      for (let j = 0; j < entry.permissions.length; j++) {
        const permKey = entry.permissions[j]!;
        if (!activePermissions.has(permKey)) {
          permIssues.push({
            field: `${i}.permissions.${j}`,
            message: `Uprawnienie "${permKey}" nie jest zarejestrowanym, aktywnym uprawnieniem produktu "${product.key}"`,
          });
        }
      }
    }
    if (permIssues.length > 0) {
      throw new FakeCoreApiError(
        422,
        "VALIDATION_FAILED",
        "Nieznane lub wycofane uprawnienie w szablonie roli",
        permIssues,
      );
    }

    const incomingKeys = new Set<string>();
    const added: string[] = [];
    const updated: string[] = [];
    const archived: string[] = [];
    const restored: string[] = [];
    let unchanged = 0;

    for (const entry of templates) {
      incomingKeys.add(entry.key);
      const description = entry.description ?? null;
      const current = product.roleTemplates.get(entry.key);
      if (!current) {
        product.roleTemplates.set(entry.key, {
          key: entry.key,
          name: entry.name,
          description,
          permissions: [...entry.permissions],
          archivedAt: null,
        });
        added.push(entry.key);
      } else if (current.archivedAt !== null) {
        current.name = entry.name;
        current.description = description;
        current.permissions = [...entry.permissions];
        current.archivedAt = null;
        restored.push(entry.key);
      } else if (
        current.name !== entry.name ||
        current.description !== description ||
        !sameStringSet(current.permissions, entry.permissions)
      ) {
        current.name = entry.name;
        current.description = description;
        current.permissions = [...entry.permissions];
        updated.push(entry.key);
      } else {
        unchanged += 1;
      }
    }

    const now = getNow();
    for (const current of product.roleTemplates.values()) {
      if (!incomingKeys.has(current.key) && current.archivedAt === null) {
        current.archivedAt = now;
        archived.push(current.key);
      }
    }

    added.sort();
    updated.sort();
    archived.sort();
    restored.sort();

    roleTemplateRegistrations.push({
      productKey: product.key,
      clientId: machine.clientId,
      templates: templates.map((entry) => ({ ...entry, permissions: [...entry.permissions] })),
      receivedAt: now,
    });

    return successEnvelope({ added, updated, archived, restored, unchanged });
  }

  function toPublicFeedEvent(entry: StoredFeedEvent): FakeCoreFeedEvent {
    return {
      sequence: entry.sequence.toString(),
      id: entry.id,
      type: entry.type,
      version: entry.version,
      source: entry.source,
      organizationId: entry.organizationId,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      resourceVersion: entry.resourceVersion,
      occurredAt: entry.occurredAt,
      ...(entry.traceId !== undefined ? { traceId: entry.traceId } : {}),
      ...(entry.recipients !== undefined ? { recipients: [...entry.recipients] } : {}),
      data: cloneJsonObject(entry.data),
    };
  }

  function appendEvent(envelope: EventEnvelope): FakeCoreFeedEvent {
    const parsed = eventEnvelopeSchema.parse(envelope);
    const clonedData = cloneJsonObject(parsed.data);
    const recipients = parsed.recipients ?? directedEventRecipients(parsed.type);
    nextEventSequence += 1n;
    const stored: StoredFeedEvent = {
      sequence: nextEventSequence,
      id: parsed.id,
      type: parsed.type,
      version: parsed.version,
      source: parsed.source,
      organizationId: parsed.organizationId,
      resourceType: parsed.resourceType,
      resourceId: parsed.resourceId,
      resourceVersion: parsed.resourceVersion,
      occurredAt: parsed.occurredAt,
      ...(parsed.traceId !== undefined ? { traceId: parsed.traceId } : {}),
      ...(recipients !== undefined ? { recipients } : {}),
      data: clonedData,
    };
    eventFeed.push(stored);
    if (!eventFingerprintsById.has(stored.id)) {
      eventFingerprintsById.set(stored.id, eventContentFingerprint(stored));
    }
    return toPublicFeedEvent(stored);
  }

  function emitCalendarUpdated(
    organizationId: string,
    year: number,
    emitOptions: EmitCalendarUpdatedOptions = {},
  ): FakeCoreFeedEvent {
    const org = organizations.get(organizationId);
    if (!org) {
      throw new Error(`Nieznana firma "${organizationId}" w atrapie Core`);
    }
    const resourceVersion = emitOptions.resourceVersion ?? org.version + 1;
    if (resourceVersion > org.version) {
      org.version = resourceVersion;
    }
    const envelope = buildCalendarUpdatedEvent({
      organizationId: org.id,
      year,
      resourceVersion,
      occurredAt: emitOptions.occurredAt ?? getNow(),
      ...(emitOptions.source !== undefined ? { source: emitOptions.source } : {}),
      ...(emitOptions.id !== undefined ? { id: emitOptions.id } : {}),
      ...(emitOptions.traceId !== undefined ? { traceId: emitOptions.traceId } : {}),
    });
    return appendEvent(envelope);
  }

  function publishedEvents(): readonly FakeCoreFeedEvent[] {
    return eventFeed.map((entry) => toPublicFeedEvent(entry));
  }

  function resetEvents(): void {
    eventFeed.length = 0;
    eventFingerprintsById.clear();
    nextEventSequence = 0n;
  }

  function auditEntries(): readonly RecordedAuditEntry[] {
    return recordedAuditEntries.map((entry) => ({
      ...entry,
      metadata: cloneJsonObject(entry.metadata),
    }));
  }

  function resetAuditEntries(): void {
    recordedAuditEntries.length = 0;
    auditIdempotencyCache.clear();
  }

  function setStorageLimit(organizationId: string, limitBytes: number): void {
    storageLimits.set(organizationId, limitBytes);
  }

  function setProductUsage(organizationId: string, productKey: string, usedBytes: number): void {
    const usage = storageUsage.get(organizationId) ?? new Map<string, number>();
    usage.set(productKey, usedBytes);
    storageUsage.set(organizationId, usage);
  }

  function productUsage(organizationId: string, productKey: string): number | null {
    return storageUsage.get(organizationId)?.get(productKey) ?? null;
  }

  async function handleReportProductUsage(
    request: Request,
    productKeyParam: string,
    organizationIdParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_USAGE_REPORT_SCOPE);
    const { organizationId } = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    });
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może zgłaszać zużycia wskazanego produktu",
    );
    const body = parseOrFail(ReportUsageSchema, await readJsonBody(request));
    const org = organizations.get(organizationId);
    if (!org) throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono firmy");
    // Jak w Core wystarczy, że firma miała kiedyś dostęp: jej pliki nadal zajmują miejsce
    if (!hadEntitlement(org, product.key)) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Firma nie miała dostępu do tego produktu");
    }
    setProductUsage(org.id, product.key, body.used);
    const used = [...storageUsage.get(org.id)!.values()].reduce((sum, value) => sum + value, 0);
    const limit = storageLimits.get(org.id) ?? DEFAULT_STORAGE_LIMIT_BYTES;
    const state = used >= limit ? "EXCEEDED" : used >= limit * USAGE_WARNING_RATIO ? "WARNING" : "OK";
    return successEnvelope({ limitKey: body.limitKey, used, limit, state });
  }

  function addInvoice(organizationId: string, input: AddFakeInvoiceInput = {}): FakeInvoice {
    const org = organizations.get(organizationId);
    if (!org) throw new Error(`Nieznana firma "${organizationId}" w atrapie Core`);
    const invoice = invoices.add(org, input);
    appendEvent(
      billingInvoiceCreated.create({
        source: "core",
        organizationId: org.id,
        resourceType: "invoice",
        resourceId: invoice.id,
        resourceVersion: 1,
        occurredAt: getNow(),
        data: { kind: invoice.kind },
      }),
    );
    return invoice;
  }

  async function handleGetProductInvoice(
    request: Request,
    productKeyParam: string,
    organizationIdParam: string,
    invoiceIdParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_INVOICES_READ_SCOPE);
    const { organizationId, invoiceId } = parseOrFail(z.object({ organizationId: UuidSchema, invoiceId: UuidSchema }), {
      organizationId: organizationIdParam,
      invoiceId: invoiceIdParam,
    });
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może czytać faktur wskazanego produktu",
    );
    const org = requireOrgForDirectory(organizationId, product.key);
    const found = invoices.get(org.id, invoiceId);
    if (!found) throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono faktury");
    const token = crypto.randomUUID().replaceAll("-", "");
    const expiresAtMs = getNow().getTime() + INVOICE_DOWNLOAD_TTL_MS;
    exportDownloadTokens.set(token, {
      bytes: found.pdf,
      fileName: `Faktura ${found.invoice.number}.pdf`,
      contentType: "application/pdf",
      expiresAtMs,
    });
    const pdf = {
      url: `${activeCoreApiUrl}/_fake-storage/exports/download/${token}`,
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
    return successEnvelope({ ...found.invoice, pdf });
  }

  function exportFileName(partName: string, number: number): string {
    return `${partName}-${number}.zip`;
  }

  function buildAttachmentContentDisposition(fileName: string): string {
    const cleaned = fileName.replace(/[\r\n\0/\\]+/g, "_").trim() || "export.zip";
    const asciiFallback =
      cleaned
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7e]|["]/g, "_")
        .trim() || "export.zip";
    const encoded = encodeURIComponent(cleaned).replace(
      /['()*]/g,
      (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
  }

  function requireOwnerCaller(org: FakeOrganizationData, accountId: string): void {
    if (org.ownerAccountId !== accountId) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Ta operacja jest dostępna wyłącznie dla Ownera firmy");
    }
  }

  function isDataExportExpired(entry: StoredDataExport, nowMs: number): boolean {
    return entry.status === "EXPIRED" || (entry.expiresAtMs !== null && entry.expiresAtMs <= nowMs);
  }

  function toFakeDataExport(entry: StoredDataExport): FakeDataExport {
    const parts = [...entry.parts]
      .sort((a, b) => (a.product ?? "").localeCompare(b.product ?? ""))
      .map((part) => ({
        product: part.product,
        name: part.name,
        completedAt: part.completedAt,
        files:
          part.completedAt === null
            ? []
            : part.files.flatMap(({ id, attempt, number, sizeBytes, bytes }) =>
                attempt === part.attempt && bytes !== null
                  ? [{ id, name: exportFileName(part.name, number), sizeBytes, bytes: new Uint8Array(bytes) }]
                  : [],
              ),
      }));
    const { id, organizationId, status, createdAt, readyAt, expiresAt } = entry;
    return { id, organizationId, status, createdAt, readyAt, expiresAt, parts };
  }

  /** Eksport w kształcie Core API: bez firmy i bez bajtów plików. */
  function toApiDataExport(entry: StoredDataExport) {
    const { id, status, createdAt, readyAt, expiresAt, parts } = toFakeDataExport(entry);
    return {
      id,
      status,
      createdAt,
      readyAt,
      expiresAt,
      parts: parts.map((part) => ({
        ...part,
        files: part.files.map(({ id, name, sizeBytes }) => ({ id, name, sizeBytes })),
      })),
    };
  }

  function productsForDataExport(org: FakeOrganizationData, now: Date): RegisteredProduct[] {
    const cutoffMs = now.getTime() - DATA_EXPORT_ENDED_ENTITLEMENT_WINDOW_MS;
    const keys = new Set<string>();
    for (const entitlement of org.entitlements.values()) {
      if (entitlement.startsAt.getTime() > now.getTime()) continue;
      const active = isEntitlementActive(entitlement, now);
      const endedMs = entitlement.endsAt ? entitlement.endsAt.getTime() : now.getTime();
      if (active || endedMs > cutoffMs) {
        if (products.has(entitlement.productKey)) {
          keys.add(entitlement.productKey);
        }
      }
    }
    return [...keys].sort().map((key) => products.get(key)!);
  }

  function markExportReadyIfComplete(entry: StoredDataExport, now: Date): void {
    if (entry.parts.every((part) => part.completedAt !== null)) {
      const expiresAtMs = now.getTime() + DATA_EXPORT_TTL_MS;
      entry.status = "READY";
      entry.readyAt = now.toISOString();
      entry.expiresAtMs = expiresAtMs;
      entry.expiresAt = new Date(expiresAtMs).toISOString();
    }
  }

  function createStoredDataExport(org: FakeOrganizationData, now: Date): StoredDataExport {
    const exportId = uuidv7();
    const productParts: StoredDataExportPart[] = productsForDataExport(org, now).map((product) => ({
      product: product.key,
      name: product.name,
      attempt: 0,
      leaseUntil: null,
      completedAt: null,
      files: [],
    }));
    const entry: StoredDataExport = {
      id: exportId,
      organizationId: org.id,
      status: "PREPARING",
      createdAtMs: now.getTime(),
      createdAt: now.toISOString(),
      readyAt: null,
      expiresAt: null,
      expiresAtMs: null,
      parts: [
        {
          product: null,
          name: DATA_EXPORT_CORE_PART_NAME,
          attempt: 0,
          leaseUntil: null,
          completedAt: null,
          files: [],
        },
        ...productParts,
      ],
    };
    dataExportsById.set(exportId, entry);
    appendEvent(
      organizationDataExportRequested.create({
        source: "core",
        organizationId: org.id,
        resourceType: "data_export",
        resourceId: exportId,
        resourceVersion: 1,
        occurredAt: now,
        data: { exportId },
      }),
    );
    return entry;
  }

  function requestDataExport(organizationId: string): FakeDataExport {
    const org = organizations.get(organizationId);
    if (!org) {
      throw new Error(`Nieznana firma "${organizationId}" w atrapie Core`);
    }
    return toFakeDataExport(createStoredDataExport(org, getNow()));
  }

  function completeCoreDataExportPart(
    exportId: string,
    files: readonly { readonly bytes: Uint8Array }[] = [{ bytes: EMPTY_ZIP_BYTES }],
  ): FakeDataExport {
    const entry = dataExportsById.get(exportId);
    if (!entry) {
      throw new Error(`Nieznany eksport danych firmy "${exportId}" w atrapie Core`);
    }
    const corePart = entry.parts.find((part) => part.product === null);
    if (!corePart) {
      throw new Error(`Eksport "${exportId}" nie ma części Core`);
    }
    const now = getNow();
    const attempt = corePart.attempt > 0 ? corePart.attempt : 1;
    corePart.attempt = attempt;
    corePart.leaseUntil = null;
    corePart.completedAt = now.toISOString();
    corePart.files = files.map((file, index) => {
      const copy = new Uint8Array(file.bytes);
      return {
        id: uuidv7(),
        attempt,
        number: index + 1,
        sizeBytes: copy.byteLength,
        bytes: copy,
      };
    });
    markExportReadyIfComplete(entry, now);
    return toFakeDataExport(entry);
  }

  function dataExports(organizationId: string): readonly FakeDataExport[] {
    return [...dataExportsById.values()]
      .filter((entry) => entry.organizationId === organizationId)
      .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
      .map(toFakeDataExport);
  }

  async function handleCreateDataExport(request: Request): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    const idempotencyKey =
      rawIdempotencyKey === null
        ? null
        : parseOrFail(z.object({ "Idempotency-Key": IdempotencyKeyHeaderSchema }), {
            "Idempotency-Key": rawIdempotencyKey,
          })["Idempotency-Key"];

    const cacheKey = idempotencyKey !== null ? `${org.id}:${idempotencyKey}` : null;
    if (cacheKey !== null) {
      const cached = dataExportCreateIdempotencyCache.get(cacheKey);
      if (cached) {
        const existing = dataExportsById.get(cached);
        if (existing) {
          return successEnvelope(toApiDataExport(existing), 201, { "Idempotency-Replayed": "true" });
        }
      }
    }

    const now = getNow();
    let latestMs = -Infinity;
    for (const entry of dataExportsById.values()) {
      if (entry.organizationId === org.id && entry.createdAtMs > latestMs) {
        latestMs = entry.createdAtMs;
      }
    }
    if (latestMs !== -Infinity && now.getTime() - latestMs < DATA_EXPORT_RATE_LIMIT_MS) {
      throw new FakeCoreApiError(
        409,
        "CONFLICT",
        "Kolejny eksport danych firmy możesz zlecić dopiero po 24 godzinach od poprzedniego.",
      );
    }

    const created = createStoredDataExport(org, now);
    if (cacheKey !== null) {
      dataExportCreateIdempotencyCache.set(cacheKey, created.id);
    }
    return successEnvelope(toApiDataExport(created), 201);
  }

  async function handleListDataExports(request: Request, url: URL): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const limitRaw = url.searchParams.get("limit");
    const limit = parseOrFail(z.object({ limit: PageLimitSchema }), limitRaw !== null ? { limit: limitRaw } : {}).limit;
    const cursorRaw = url.searchParams.get("cursor");
    const afterId =
      cursorRaw !== null
        ? decodeCursor(parseOrFail(z.object({ cursor: PageCursorSchema }), { cursor: cursorRaw }).cursor)
        : undefined;

    const sorted = [...dataExportsById.values()]
      .filter((entry) => entry.organizationId === org.id && (afterId !== undefined ? entry.id < afterId : true))
      .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    const hasMore = sorted.length > limit;
    const pageItems = hasMore ? sorted.slice(0, limit) : sorted;
    const last = pageItems[pageItems.length - 1];
    return listEnvelope(pageItems.map(toApiDataExport), hasMore && last ? encodeCursor(last.id) : null);
  }

  async function handleCreateDataExportDownload(
    request: Request,
    exportIdParam: string,
    fileIdParam: string,
  ): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const params = parseOrFail(z.object({ exportId: UuidSchema, fileId: UuidSchema }), {
      exportId: exportIdParam,
      fileId: fileIdParam,
    });
    const entry = dataExportsById.get(params.exportId);
    const nowMs = getNow().getTime();
    if (
      !entry ||
      entry.organizationId !== org.id ||
      (entry.status !== "PARTIAL" && entry.status !== "READY") ||
      entry.expiresAtMs === null ||
      entry.expiresAtMs <= nowMs
    ) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono pliku eksportu");
    }

    let matchedPart: StoredDataExportPart | null = null;
    let matchedFile: StoredDataExportFile | null = null;
    for (const part of entry.parts) {
      if (part.completedAt === null) continue;
      const found = part.files.find(
        (file) => file.id === params.fileId && file.attempt === part.attempt && file.bytes !== null,
      );
      if (found) {
        matchedPart = part;
        matchedFile = found;
        break;
      }
    }
    if (!matchedPart || !matchedFile || matchedFile.bytes === null) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono pliku eksportu");
    }

    const token = crypto.randomUUID().replaceAll("-", "");
    const expiresAtMs = nowMs + DATA_EXPORT_DOWNLOAD_TTL_MS;
    exportDownloadTokens.set(token, {
      bytes: new Uint8Array(matchedFile.bytes),
      fileName: exportFileName(matchedPart.name, matchedFile.number),
      contentType: "application/zip",
      expiresAtMs,
    });
    return successEnvelope({
      url: `${activeCoreApiUrl}/_fake-storage/exports/download/${token}`,
      expiresAt: new Date(expiresAtMs).toISOString(),
    });
  }

  function supportAccessStatus(grant: StoredSupportAccessGrant): FakeSupportAccessGrant["status"] {
    if (grant.revokedAt !== null) return "REVOKED";
    return grant.expiresAt.getTime() <= getNow().getTime() ? "EXPIRED" : "ACTIVE";
  }

  function toFakeSupportAccessGrant(grant: StoredSupportAccessGrant): FakeSupportAccessGrant {
    const org = organizations.get(grant.organizationId);
    const person = (accountId: string | null): FakeSupportAccessPerson | null => {
      if (accountId === null) return null;
      const employee = org?.employees.get(org.accounts.get(accountId)?.employeeId ?? "");
      return { accountId, name: employee ? `${employee.firstName} ${employee.lastName}` : null };
    };
    return {
      id: grant.id,
      kind: grant.emergency === null ? "CONSENT" : "EMERGENCY",
      status: supportAccessStatus(grant),
      products: grant.productKeys.map((key) => ({ key, name: products.get(key)?.name ?? key })),
      reason: grant.reason,
      startsAt: grant.startsAt.toISOString(),
      expiresAt: grant.expiresAt.toISOString(),
      grantedBy: person(grant.grantedByAccountId),
      revokedAt: grant.revokedAt?.toISOString() ?? null,
      revokedBy: person(grant.revokedByAccountId),
      revokedByOperator: grant.revokedByOperator,
      emergency: grant.emergency,
    };
  }

  /** Zgody firmy od najnowszych; mapa pamięta kolejność dodania, więc wystarczy ją odwrócić. */
  function storedSupportAccessGrants(organizationId: string): StoredSupportAccessGrant[] {
    return [...supportAccessById.values()].filter((grant) => grant.organizationId === organizationId).reverse();
  }

  function supportAccessGrants(organizationId: string): readonly FakeSupportAccessGrant[] {
    return storedSupportAccessGrants(organizationId).map(toFakeSupportAccessGrant);
  }

  async function handleCreateSupportAccessGrant(request: Request): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    const idempotencyKey =
      rawIdempotencyKey === null
        ? null
        : parseOrFail(z.object({ "Idempotency-Key": IdempotencyKeyHeaderSchema }), {
            "Idempotency-Key": rawIdempotencyKey,
          })["Idempotency-Key"];
    const cacheKey = idempotencyKey !== null ? `${org.id}:${idempotencyKey}` : null;
    const replayed = supportAccessById.get(supportAccessIdempotencyCache.get(cacheKey ?? "") ?? "");
    if (replayed) {
      return successEnvelope(toFakeSupportAccessGrant(replayed), 201, { "Idempotency-Replayed": "true" });
    }

    const body = parseOrFail(CreateSupportAccessGrantSchema, await readJsonBody(request));
    const grant = createSupportGrant(org, body, { accountId: account.id });
    if (cacheKey !== null) supportAccessIdempotencyCache.set(cacheKey, grant.id);
    return successEnvelope(toFakeSupportAccessGrant(grant), 201);
  }

  function createSupportGrant(
    org: FakeOrganizationData,
    body: { products: string[]; durationHours: number; reason?: string | undefined },
    by: { accountId: string } | { requestedBy: string; approvedBy: string },
  ): StoredSupportAccessGrant {
    const now = getNow();
    const denied = body.products.flatMap((key, index) =>
      products.has(key) && hasActiveEntitlement(org, key, now)
        ? []
        : [{ field: `products.${index}`, message: `Firma nie ma dostępu do aplikacji „${key}”` }],
    );
    if (denied.length > 0) throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Niepoprawne dane", denied);

    const grant: StoredSupportAccessGrant = {
      id: uuidv7(),
      organizationId: org.id,
      productKeys: [...body.products].sort(),
      reason: body.reason ?? null,
      startsAt: now,
      expiresAt: new Date(now.getTime() + body.durationHours * HOUR_MS),
      ...("accountId" in by
        ? { grantedByAccountId: by.accountId, emergency: null }
        : { grantedByAccountId: null, emergency: by }),
      revokedAt: null,
      revokedByAccountId: null,
      revokedByOperator: null,
    };
    supportAccessById.set(grant.id, grant);
    return grant;
  }

  function grantSupportAccess(organizationId: string, input: GrantSupportAccessOptions): FakeSupportAccessGrant {
    const org = organizations.get(organizationId);
    if (!org?.ownerAccountId)
      throw new Error(`Firma "${organizationId}" nie istnieje w atrapie Core albo nie ma Ownera`);
    const body = parseOrFail(CreateSupportAccessGrantSchema, input);
    return toFakeSupportAccessGrant(createSupportGrant(org, body, { accountId: org.ownerAccountId }));
  }

  function grantEmergencyAccess(organizationId: string, input: GrantEmergencyAccessOptions): FakeSupportAccessGrant {
    const org = organizations.get(organizationId);
    if (!org) throw new Error(`Firma "${organizationId}" nie istnieje w atrapie Core`);
    const { requestedBy, approvedBy, ...rest } = input;
    if (requestedBy === approvedBy)
      throw new Error("Dostęp awaryjny zatwierdza inny operator niż ten, który o niego prosi");
    const body = parseOrFail(EmergencyAccessSchema, { durationHours: 24, ...rest });
    return toFakeSupportAccessGrant(createSupportGrant(org, body, { requestedBy, approvedBy }));
  }

  function revokeSupportAccess(grantId: string, { operator }: { operator?: string } = {}): void {
    const grant = supportAccessById.get(grantId);
    if (!grant) throw new Error(`Nieznana zgoda "${grantId}" w atrapie Core`);
    if (grant.emergency !== null && operator === undefined) {
      throw new Error("Dostęp awaryjny może zakończyć tylko operator: podaj `operator`");
    }
    if (grant.revokedAt !== null) return;
    grant.revokedAt = getNow();
    if (operator === undefined) grant.revokedByAccountId = grant.grantedByAccountId;
    else grant.revokedByOperator = operator;
  }

  function enterSupport(grantId: string, input: { product: string; operatorId?: string }): FakeSupportEntry {
    const grant = supportAccessById.get(grantId);
    if (!grant) throw new Error(`Nieznana zgoda "${grantId}" w atrapie Core`);
    return supportSignIn.enter({ ...input, grantId, organizationId: grant.organizationId });
  }

  async function handleListSupportAccessGrants(request: Request, url: URL): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const { limit, cursor } = parseOrFail(
      z.object({ limit: PageLimitSchema, cursor: PageCursorSchema.optional() }),
      Object.fromEntries(url.searchParams),
    );
    const grants = storedSupportAccessGrants(org.id);
    const afterId = cursor === undefined ? undefined : decodeCursor(cursor);
    const start = afterId === undefined ? 0 : grants.findIndex(({ id }) => id === afterId) + 1;
    const page = grants.slice(start, start + limit);
    const nextCursor = start + limit < grants.length ? encodeCursor(page[page.length - 1]!.id) : null;
    return listEnvelope(page.map(toFakeSupportAccessGrant), nextCursor);
  }

  async function handleRevokeSupportAccessGrant(request: Request, grantIdParam: string): Promise<Response> {
    const { org, account } = await verifyUserCaller(request);
    requireOwnerCaller(org, account.id);

    const { grantId } = parseOrFail(z.object({ grantId: UuidSchema }), { grantId: grantIdParam });
    const grant = supportAccessById.get(grantId);
    if (!grant || grant.organizationId !== org.id) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono zgody na dostęp serwisowy");
    }
    if (supportAccessStatus(grant) !== "ACTIVE") {
      throw new FakeCoreApiError(409, "CONFLICT", "Ta zgoda już nie działa");
    }
    if (grant.emergency !== null) {
      throw new FakeCoreApiError(409, "CONFLICT", "Dostępu awaryjnego nie można odwołać. Skończy się sam.");
    }
    grant.revokedAt = getNow();
    grant.revokedByAccountId = account.id;
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  async function handleClaimProductDataExport(request: Request, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_DATA_REQUESTS_WRITE_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może pobierać eksportów wskazanego produktu",
    );
    const nowMs = getNow().getTime();

    const candidates = [...dataExportsById.values()]
      .filter((entry) => !isDataExportExpired(entry, nowMs))
      .sort((a, b) => (a.createdAtMs !== b.createdAtMs ? a.createdAtMs - b.createdAtMs : a.id < b.id ? -1 : 1));

    for (const entry of candidates) {
      const part = entry.parts.find((item) => item.product === product.key);
      if (!part || part.completedAt !== null) continue;
      if (part.leaseUntil !== null && part.leaseUntil > nowMs) continue;
      const org = organizations.get(entry.organizationId);
      if (!org) continue;

      part.attempt += 1;
      part.leaseUntil = nowMs + DATA_EXPORT_LEASE_MS;
      return successEnvelope({
        organizationId: org.id,
        organizationName: org.name,
        exportId: entry.id,
        attempt: part.attempt,
        leaseUntil: new Date(part.leaseUntil).toISOString(),
      });
    }

    return successEnvelope(null);
  }

  async function handleCreateProductDataExportFile(
    request: Request,
    params: { organizationId: string; exportId: string; productKey: string },
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_DATA_REQUESTS_WRITE_SCOPE);
    const parsedParams = parseOrFail(
      z.object({ organizationId: UuidSchema, exportId: UuidSchema, productKey: z.string() }),
      params,
    );
    const product = requireProductForMachine(
      parsedParams.productKey,
      machine.clientId,
      "Ten klient nie może dodawać plików do eksportu wskazanego produktu",
    );
    const body = parseOrFail(CreateDataExportFileSchema, await readJsonBody(request));
    const entry = dataExportsById.get(parsedParams.exportId);
    if (!entry || entry.organizationId !== parsedParams.organizationId) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono eksportu danych firmy");
    }
    const part = entry.parts.find((item) => item.product === product.key);
    if (!part) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono części eksportu dla tego produktu");
    }

    const nowMs = getNow().getTime();
    if (isDataExportExpired(entry, nowMs)) {
      throw new FakeCoreApiError(409, "CONFLICT", "Eksport danych firmy już wygasł");
    }
    if (part.completedAt !== null) {
      throw new FakeCoreApiError(409, "CONFLICT", "Ta część eksportu została już zakończona");
    }
    if (part.attempt <= 0 || part.attempt !== body.attempt) {
      throw new FakeCoreApiError(409, "CONFLICT", "Nieaktualna próba przygotowania części eksportu");
    }

    const attemptFiles = part.files.filter((file) => file.attempt === body.attempt);
    if (attemptFiles.length >= DATA_EXPORT_MAX_FILES_PER_ATTEMPT) {
      throw new FakeCoreApiError(
        409,
        "CONFLICT",
        `Osiągnięto limit ${DATA_EXPORT_MAX_FILES_PER_ATTEMPT} plików dla jednej próby eksportu`,
      );
    }

    const number = attemptFiles.reduce((max, file) => Math.max(max, file.number), 0) + 1;
    const storedFile: StoredDataExportFile = {
      id: uuidv7(),
      attempt: body.attempt,
      number,
      sizeBytes: body.sizeBytes,
      bytes: null,
    };
    part.files.push(storedFile);
    part.leaseUntil = nowMs + DATA_EXPORT_LEASE_MS;

    const token = crypto.randomUUID().replaceAll("-", "");
    const expiresAtMs = nowMs + DATA_EXPORT_UPLOAD_TTL_MS;
    exportUploadTokens.set(token, {
      file: storedFile,
      expectedSizeBytes: body.sizeBytes,
      expiresAtMs,
    });

    return successEnvelope(
      {
        id: storedFile.id,
        uploadUrl: `${activeCoreApiUrl}/_fake-storage/exports/upload/${token}`,
        uploadHeaders: {
          "Content-Type": "application/zip",
          "Content-Length": String(body.sizeBytes),
        },
        expiresAt: new Date(expiresAtMs).toISOString(),
      },
      201,
    );
  }

  async function handleCompleteProductDataExport(
    request: Request,
    params: { organizationId: string; exportId: string; productKey: string },
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_DATA_REQUESTS_WRITE_SCOPE);
    const parsedParams = parseOrFail(
      z.object({ organizationId: UuidSchema, exportId: UuidSchema, productKey: z.string() }),
      params,
    );
    const product = requireProductForMachine(
      parsedParams.productKey,
      machine.clientId,
      "Ten klient nie może potwierdzać eksportu wskazanego produktu",
    );
    const body = parseOrFail(CompleteDataExportPartSchema, await readJsonBody(request));
    const entry = dataExportsById.get(parsedParams.exportId);
    if (!entry || entry.organizationId !== parsedParams.organizationId) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono eksportu danych firmy");
    }
    const part = entry.parts.find((item) => item.product === product.key);
    if (!part) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono części eksportu dla tego produktu");
    }

    const now = getNow();
    if (isDataExportExpired(entry, now.getTime())) {
      throw new FakeCoreApiError(409, "CONFLICT", "Eksport danych firmy już wygasł");
    }
    if (part.completedAt !== null) {
      if (part.attempt === body.attempt) {
        return successEnvelope({ completedAt: part.completedAt });
      }
      throw new FakeCoreApiError(409, "CONFLICT", "Ta część eksportu została już zakończona w innej próbie");
    }
    if (part.attempt <= 0 || part.attempt !== body.attempt) {
      throw new FakeCoreApiError(409, "CONFLICT", "Nieaktualna próba przygotowania części eksportu");
    }

    const attemptFiles = part.files.filter((file) => file.attempt === body.attempt);
    if (attemptFiles.length === 0) {
      throw new FakeCoreApiError(409, "CONFLICT", "Ta próba nie zawiera jeszcze żadnego pliku");
    }
    for (const file of attemptFiles) {
      if (file.bytes === null) {
        throw new FakeCoreApiError(409, "CONFLICT", "Brakuje jednego z plików eksportu w magazynie");
      }
      if (file.bytes.byteLength !== file.sizeBytes) {
        throw new FakeCoreApiError(
          409,
          "CONFLICT",
          "Rozmiar pliku eksportu w magazynie nie zgadza się z zadeklarowanym",
        );
      }
    }

    part.completedAt = now.toISOString();
    part.leaseUntil = null;
    markExportReadyIfComplete(entry, now);
    return successEnvelope({ completedAt: part.completedAt });
  }

  async function handleFakeExportUpload(request: Request, token: string): Promise<Response> {
    const slot = exportUploadTokens.get(token);
    if (!slot || slot.expiresAtMs <= getNow().getTime()) {
      return new Response("Forbidden", { status: 403 });
    }
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader !== null && Number(contentLengthHeader) !== slot.expectedSizeBytes) {
      return new Response("Forbidden", { status: 403 });
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength !== slot.expectedSizeBytes) {
      return new Response("Forbidden", { status: 403 });
    }
    slot.file.bytes = bytes;
    return new Response(null, { status: 200 });
  }

  function handleFakeExportDownload(token: string): Response {
    const item = exportDownloadTokens.get(token);
    if (!item || item.expiresAtMs <= getNow().getTime()) {
      return new Response("Forbidden", { status: 403 });
    }
    return new Response(new Uint8Array(item.bytes), {
      status: 200,
      headers: {
        "Content-Type": item.contentType,
        "Content-Disposition": buildAttachmentContentDisposition(item.fileName),
        "Content-Length": String(item.bytes.byteLength),
        "Cache-Control": "no-store",
      },
    });
  }

  function dataRequests(organizationId: string): readonly FakeDataRequest[] {
    return [...dataRequestsById.values()].filter((entry) => entry.organizationId === organizationId);
  }

  function anonymizeEmployee(organizationId: string, employeeId: string): FakeDataRequest {
    const org = organizations.get(organizationId);
    const employee = org?.employees.get(employeeId);
    if (!org || !employee) throw new Error(`Nieznany pracownik "${employeeId}" w atrapie Core`);
    if (employee.status === "ANONYMIZED") throw new Error("Dane tej osoby są już usunięte");
    const now = getNow();
    const { accountId } = employee;
    Object.assign(employee, {
      firstName: "Usunięta osoba",
      lastName: `#${dataRequests(org.id).length + 1}`,
      workEmail: null,
      jobTitle: null,
      workSchedule: null,
      status: "ANONYMIZED",
      version: employee.version + 1,
    } satisfies Partial<FakeEmployeeRecord>);
    for (const [id, membership] of org.unitMemberships) {
      if (membership.employeeId === employee.id) org.unitMemberships.delete(id);
    }
    const account = accountId === null ? undefined : org.accounts.get(accountId);
    if (account) {
      account.email = `usunieta-osoba-${account.id}@anonymized.invalid`;
      account.status = "DEACTIVATED";
      account.authzRevision += 1;
      for (const access of org.appAccesses.values()) {
        if (access.accountId === account.id && access.status === "ACTIVE") {
          Object.assign(access, { status: "REVOKED", revokedAt: now });
        }
      }
      for (const roles of [org.roleAssignments, org.productResourceRoles]) {
        for (const [id, role] of roles) if (role.accountId === account.id) roles.delete(id);
      }
    }
    const request: FakeDataRequest = {
      id: uuidv7(),
      kind: "PERSON_ANONYMIZATION",
      organizationId: org.id,
      employeeId: employee.id,
      createdAt: now.toISOString(),
      products: [...products.keys()]
        .filter((product) => hasActiveEntitlement(org, product, now))
        .sort()
        .map((product) => ({ product, status: "PENDING", retention: null })),
    };
    dataRequestsById.set(request.id, request);
    appendEvent(
      organizationEmployeeAnonymized.create({
        source: "core",
        organizationId: org.id,
        resourceType: "employee",
        resourceId: employee.id,
        resourceVersion: employee.version,
        occurredAt: now,
        data: { requestId: request.id, accountId },
      }),
    );
    return request;
  }

  function requestDataDeletion(organizationId: string): FakeDataRequest {
    const org = organizations.get(organizationId);
    if (!org) throw new Error(`Nieznana firma "${organizationId}" w atrapie Core`);
    const existing = dataRequests(org.id).find(({ kind }) => kind === "ORGANIZATION_DELETION");
    if (existing) throw new Error("Usunięcie danych tej firmy jest już zlecone");
    const now = getNow();
    for (const entitlement of org.entitlements.values()) {
      if (isEntitlementActive(entitlement, now)) Object.assign(entitlement, { status: "ENDED", endsAt: now });
    }
    const request: FakeDataRequest = {
      id: uuidv7(),
      kind: "ORGANIZATION_DELETION",
      organizationId: org.id,
      employeeId: null,
      createdAt: now.toISOString(),
      products: [...products.keys()]
        .filter((product) => hadEntitlement(org, product))
        .sort()
        .map((product) => ({ product, status: "PENDING", retention: null })),
    };
    dataRequestsById.set(request.id, request);
    appendEvent(
      organizationDataDeletionRequested.create({
        source: "core",
        organizationId: org.id,
        resourceType: "data_request",
        resourceId: request.id,
        resourceVersion: 1,
        occurredAt: now,
        data: { requestId: request.id },
      }),
    );
    return request;
  }

  async function handleClaimProductDataDeletion(request: Request, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_DATA_REQUESTS_WRITE_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może pobierać zleceń wskazanego produktu",
    );
    const nowMs = getNow().getTime();
    for (const entry of dataRequestsById.values()) {
      if (entry.kind !== "ORGANIZATION_DELETION") continue;
      if (!entry.products.some((part) => part.product === product.key && part.status === "PENDING")) continue;
      const key = `${entry.id}:${product.key}`;
      const lease = dataDeletionLeases.get(key);
      if (lease && lease.leaseUntil > nowMs) continue;
      const next = { attempt: (lease?.attempt ?? 0) + 1, leaseUntil: nowMs + DATA_DELETION_LEASE_MS };
      dataDeletionLeases.set(key, next);
      return successEnvelope({
        organizationId: entry.organizationId,
        requestId: entry.id,
        attempt: next.attempt,
        leaseUntil: new Date(next.leaseUntil).toISOString(),
      });
    }
    return successEnvelope(null);
  }

  async function handleCompleteProductDataRequest(
    request: Request,
    params: { organizationId: string; requestId: string; productKey: string },
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_DATA_REQUESTS_WRITE_SCOPE);
    const { organizationId, requestId } = parseOrFail(
      z.object({ organizationId: UuidSchema, requestId: UuidSchema, productKey: z.string() }),
      params,
    );
    const product = requireProductForMachine(
      params.productKey,
      machine.clientId,
      "Ten klient nie może potwierdzać zleceń wskazanego produktu",
    );
    const { retention } = parseOrFail(CompleteDataRequestSchema, await readJsonBody(request));
    const found = dataRequestsById.get(requestId);
    if (!found || found.organizationId !== organizationId || !found.products.some((p) => p.product === product.key)) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono zlecenia dla tego produktu");
    }
    if (retention && found.kind === "ORGANIZATION_DELETION") {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Niepoprawne dane", [
        { field: "retention", message: "Przy usuwaniu firmy nie można zatrzymać żadnych danych" },
      ]);
    }
    if (retention && retention.until < getNow().toISOString().slice(0, 10)) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Niepoprawne dane", [
        { field: "retention.until", message: "Data końca przechowywania już minęła" },
      ]);
    }
    const saved: FakeDataRequest = {
      ...found,
      products: found.products.map((part) =>
        part.product === product.key ? { ...part, status: "COMPLETED", retention } : part,
      ),
    };
    dataRequestsById.set(saved.id, saved);
    const completed = saved.products.every((part) => part.status === "COMPLETED");
    const at = getNow().toISOString();
    return successEnvelope({
      id: saved.id,
      kind: saved.kind,
      status: completed ? "COMPLETED" : "PENDING",
      employeeId: saved.employeeId,
      createdAt: saved.createdAt,
      completedAt: completed ? at : null,
      products: saved.products.map((part) => ({
        ...part,
        name: products.get(part.product)!.name,
        completedAt: part.status === "COMPLETED" ? at : null,
      })),
    });
  }

  async function handleListProductEvents(request: Request, url: URL, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_EVENTS_READ_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może odczytywać kanału zdarzeń wskazanego produktu",
    );

    const limitRaw = url.searchParams.get("limit");
    const limit = parseOrFail(
      z.object({ limit: EventFeedLimitSchema }),
      limitRaw !== null ? { limit: limitRaw } : {},
    ).limit;

    const cursorRaw = url.searchParams.get("cursor");
    let afterSequence = 0n;
    if (cursorRaw !== null) {
      const validatedCursor = parseOrFail(z.object({ cursor: EventFeedCursorSchema }), { cursor: cursorRaw }).cursor;
      afterSequence = BigInt(validatedCursor);
    }

    const now = getNow();
    const matching = eventFeed.filter((entry) => {
      if (entry.sequence <= afterSequence) return false;
      if (entry.source === product.key) return false;
      if (entry.recipients && !entry.recipients.includes(product.key)) return false;
      if (entry.organizationId === null) return false;
      const org = organizations.get(entry.organizationId);
      if (!org) return false;
      if (hasActiveEntitlement(org, product.key, now)) return true;
      // Jak w Core: po końcu dostępu tylko zdarzenia, po których produkt sprząta albo oddaje dane (ADR-0120)
      if (entry.type === organizationDataDeletionRequested.type) return hadEntitlement(org, product.key);
      return (
        (entry.type === organizationEmployeeAnonymized.type || entry.type === organizationDataExportRequested.type) &&
        productsForDataExport(org, now).some(({ key }) => key === product.key)
      );
    });

    const pageItems = matching.slice(0, limit);
    const last = pageItems[pageItems.length - 1];
    const nextCursor = pageItems.length === limit && last ? last.sequence.toString() : null;

    return listEnvelope(
      pageItems.map((entry) => ({
        sequence: entry.sequence.toString(),
        id: entry.id,
        type: entry.type,
        version: entry.version,
        source: entry.source,
        organizationId: entry.organizationId!,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        resourceVersion: entry.resourceVersion,
        occurredAt: entry.occurredAt,
        data: cloneJsonObject(entry.data),
      })),
      nextCursor,
    );
  }

  async function handlePublishProductEvents(request: Request, productKeyParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_EVENTS_PUBLISH_SCOPE);
    const product = requireProductForMachine(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może publikować zdarzeń wskazanego produktu",
    );

    const body = await readJsonBody(request);
    const { events } = parseOrFail(PublishProductEventsRequestSchema, body, "Błędna paczka zdarzeń produktu");

    const validationIssues: { field?: string; message: string }[] = [];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      if (!ev.type.startsWith(`${product.key}.`)) {
        validationIssues.push({
          field: `events.${i}.type`,
          message: `Typ zdarzenia "${ev.type}" musi zaczynać się od prefiksu "${product.key}."`,
        });
      }
      if (utf8ByteLength(ev.data) > MAX_PUBLISH_EVENT_DATA_BYTES) {
        validationIssues.push({
          field: `events.${i}.data`,
          message: `Pole data nie może przekraczać ${MAX_PUBLISH_EVENT_DATA_BYTES} bajtów`,
        });
      }
      const problem = directedEventProblem(ev);
      if (problem) {
        validationIssues.push({ field: `events.${i}.${problem.field}`, message: problem.message });
      }
    }
    if (validationIssues.length > 0) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędne zdarzenie produktu", validationIssues);
    }

    const checkedOrgs = new Set<string>();
    for (const ev of events) {
      if (!checkedOrgs.has(ev.organizationId)) {
        requireOrgWithActiveEntitlement(ev.organizationId, product.key);
        checkedOrgs.add(ev.organizationId);
      }
    }

    // Najpierw walidujemy idempotentność i konflikty całej partii, zanim cokolwiek dopiszemy do kanału.
    const batchFingerprints = new Map<string, string>();
    const toAppend: Array<{
      event: (typeof events)[number];
      fingerprint: string;
    }> = [];
    let duplicates = 0;

    for (const ev of events) {
      const clonedData = cloneJsonObject(ev.data);
      const fingerprint = eventContentFingerprint({
        source: product.key,
        organizationId: ev.organizationId,
        type: ev.type,
        version: ev.version,
        resourceType: ev.resourceType,
        resourceId: ev.resourceId,
        resourceVersion: ev.resourceVersion,
        occurredAt: ev.occurredAt,
        ...(ev.recipients ? { recipients: ev.recipients } : {}),
        data: clonedData,
      });

      const existing = eventFingerprintsById.get(ev.id) ?? batchFingerprints.get(ev.id);
      if (existing !== undefined) {
        if (existing !== fingerprint) {
          throw new FakeCoreApiError(
            409,
            "CONFLICT",
            `Zdarzenie o identyfikatorze "${ev.id}" zostało już zapisane z inną treścią`,
          );
        }
        duplicates += 1;
        continue;
      }

      batchFingerprints.set(ev.id, fingerprint);
      toAppend.push({ event: { ...ev, data: clonedData }, fingerprint });
    }

    for (const { event, fingerprint } of toAppend) {
      nextEventSequence += 1n;
      eventFeed.push({
        sequence: nextEventSequence,
        id: event.id,
        type: event.type,
        version: event.version,
        source: product.key,
        organizationId: event.organizationId,
        resourceType: event.resourceType,
        resourceId: event.resourceId,
        resourceVersion: event.resourceVersion,
        occurredAt: event.occurredAt,
        ...(event.recipients ? { recipients: event.recipients } : {}),
        data: event.data,
      });
      eventFingerprintsById.set(event.id, fingerprint);
    }

    return successEnvelope({ accepted: toAppend.length, duplicates }, 202);
  }

  async function handleCreateProductAuditEntry(request: Request, organizationIdParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_AUDIT_WRITE_SCOPE);
    const product = [...products.values()].find((entry) => entry.clientId === machine.clientId);
    if (!product) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Ten klient nie jest przypisany do żadnego produktu");
    }

    const organizationId = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    }).organizationId;

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    let idempotencyKey: string | null = null;
    if (rawIdempotencyKey !== null) {
      idempotencyKey = parseOrFail(z.object({ "Idempotency-Key": IdempotencyKeyHeaderSchema }), {
        "Idempotency-Key": rawIdempotencyKey,
      })["Idempotency-Key"];
    }

    const body = await readJsonBody(request);
    const parsed = parseOrFail(CreateProductAuditEntrySchema, body, "Błędny wpis dziennika audytu");

    const validationIssues: { field?: string; message: string }[] = [];
    if (!parsed.action.startsWith(`${product.key}.`)) {
      validationIssues.push({
        field: "action",
        message: `Akcja "${parsed.action}" musi zaczynać się od prefiksu "${product.key}."`,
      });
    }
    const clonedMetadata = cloneJsonObject(parsed.metadata);
    if (utf8ByteLength(clonedMetadata) > MAX_AUDIT_METADATA_BYTES) {
      validationIssues.push({
        field: "metadata",
        message: `Pole metadata nie może przekraczać ${MAX_AUDIT_METADATA_BYTES} bajtów`,
      });
    }
    if (validationIssues.length > 0) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędny wpis dziennika audytu", validationIssues);
    }

    const org = requireOrgWithActiveEntitlement(organizationId, product.key);
    const actorAccountId = parsed.actorAccountId ?? null;
    // Jak w Core: wpis jest przyjmowany także krótko po końcu zgody, ale tylko od aplikacji, do której wszedł operator.
    const entry = actorAccountId === null ? undefined : supportSignIn.find(actorAccountId);
    const support = entry?.organizationId === org.id && entry.product === product.key ? entry : undefined;
    if (actorAccountId !== null && !support && !org.accounts.has(actorAccountId)) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędny wpis dziennika audytu", [
        { field: "actorAccountId", message: "Wskazane konto nie należy do tej firmy" },
      ]);
    }

    const requestFingerprint = JSON.stringify({
      action: parsed.action,
      resourceType: parsed.resourceType,
      resourceId: parsed.resourceId,
      actorAccountId,
      metadata: canonicalizeJson(clonedMetadata),
    });

    const idempotencyCacheKey = idempotencyKey !== null ? `${product.key}:${organizationId}:${idempotencyKey}` : null;
    if (idempotencyCacheKey !== null) {
      const cached = auditIdempotencyCache.get(idempotencyCacheKey);
      if (cached) {
        if (cached.fingerprint !== requestFingerprint) {
          throw new FakeCoreApiError(
            409,
            "CONFLICT",
            "Klucz Idempotency-Key został już użyty dla żądania o innej treści",
          );
        }
        return successEnvelope(cached.result, 201, { "Idempotency-Replayed": "true" });
      }
    }

    const id = uuidv7();
    const createdAt = getNow().toISOString();
    recordedAuditEntries.push({
      id,
      organizationId: org.id,
      productKey: product.key,
      productName: product.name,
      clientId: machine.clientId,
      actorType: support ? "OPERATOR" : "PRODUCT",
      actorAccountId: support ? null : actorAccountId,
      ...(support ? { actorOperatorId: support.operatorId, supportAccessGrantId: support.grantId } : {}),
      action: parsed.action,
      resourceType: parsed.resourceType,
      resourceId: parsed.resourceId,
      metadata: clonedMetadata,
      createdAt,
    });

    const result = { id, createdAt };
    if (idempotencyCacheKey !== null) {
      auditIdempotencyCache.set(idempotencyCacheKey, { fingerprint: requestFingerprint, result });
    }

    return successEnvelope(result, 201);
  }

  /** Produkt przypisany do klienta maszynowego (jak `productForMachineClient` w Core). */
  function requireProductForClient(clientId: string): RegisteredProduct {
    const product = [...products.values()].find((entry) => entry.clientId === clientId);
    if (!product) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", "Ten klient nie jest przypisany do żadnego produktu");
    }
    return product;
  }

  function serializeEmployee(org: FakeOrganizationData, employee: FakeEmployeeRecord): Record<string, unknown> {
    const account = employee.accountId !== null ? org.accounts.get(employee.accountId) : undefined;
    return {
      id: employee.id,
      accountId: employee.accountId,
      accountStatus: account?.status ?? null,
      firstName: employee.firstName,
      lastName: employee.lastName,
      workEmail: employee.workEmail,
      jobTitle: employee.jobTitle,
      workSchedule: employee.workSchedule ? { ...employee.workSchedule } : null,
      status: employee.status,
    };
  }

  /** Służbowy e-mail tylko w zweryfikowanej domenie firmy i bez powtórzeń w firmie (jak w Core). */
  function validateHrWorkEmail(org: FakeOrganizationData, rawEmail: string): string {
    const normalized = rawEmail.trim().toLowerCase();
    const domain = normalized.slice(normalized.lastIndexOf("@") + 1);
    const verified = org.domains.some((entry) => entry.domain.toLowerCase() === domain && entry.status === "VERIFIED");
    if (!domain || !verified) {
      throw new FakeCoreApiError(
        422,
        "EMAIL_DOMAIN_NOT_ALLOWED",
        "Służbowy adres e-mail musi należeć do zweryfikowanej domeny firmy",
        [{ field: "workEmail", message: "Domena adresu e-mail nie jest zweryfikowaną domeną tej firmy" }],
      );
    }
    const usedByEmployee = [...org.employees.values()].some(
      (employee) => employee.workEmail !== null && employee.workEmail.toLowerCase() === normalized,
    );
    const usedByAccount = [...org.accounts.values()].some((account) => account.email.toLowerCase() === normalized);
    if (usedByEmployee || usedByAccount) {
      throw new FakeCoreApiError(409, "CONFLICT", "Ten służbowy adres e-mail jest już używany w tej firmie");
    }
    return normalized;
  }

  function workScheduleEquals(a: FakeWorkSchedule | null, b: FakeWorkSchedule | null): boolean {
    if (a === null || b === null) return a === b;
    return WORK_SCHEDULE_DAYS.every((day) => a[day] === b[day]);
  }

  function recordHrAudit(
    org: FakeOrganizationData,
    product: RegisteredProduct,
    clientId: string,
    action: "employee.created" | "employee.updated",
    employeeId: string,
    metadata: Record<string, unknown>,
  ): void {
    recordedAuditEntries.push({
      id: uuidv7(),
      organizationId: org.id,
      productKey: product.key,
      productName: product.name,
      clientId,
      actorType: "PRODUCT",
      actorAccountId: null,
      action,
      resourceType: "employee",
      resourceId: employeeId,
      metadata,
      createdAt: getNow().toISOString(),
    });
  }

  async function handleCreateHrEmployee(request: Request, organizationIdParam: string): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_EMPLOYEES_SYNC_SCOPE);
    const product = requireProductForClient(machine.clientId);
    const organizationId = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    }).organizationId;

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    const idempotencyKey =
      rawIdempotencyKey === null
        ? null
        : parseOrFail(z.object({ "Idempotency-Key": IdempotencyKeyHeaderSchema }), {
            "Idempotency-Key": rawIdempotencyKey,
          })["Idempotency-Key"];

    const body = await readJsonBody(request);
    const cacheKey = idempotencyKey !== null ? `${product.key}:${organizationId}:${idempotencyKey}` : null;
    const fingerprint = JSON.stringify(canonicalizeJson(body));
    if (cacheKey !== null) {
      const cached = hrEmployeeIdempotencyCache.get(cacheKey);
      if (cached) {
        if (cached.fingerprint !== fingerprint) {
          throw new FakeCoreApiError(
            409,
            "CONFLICT",
            "Ten klucz Idempotency-Key był już użyty z inną treścią żądania.",
          );
        }
        return successEnvelope(cached.employee, 201, { "Idempotency-Replayed": "true" });
      }
    }

    const input = parseOrFail(HrCreateEmployeeSchema, body, "Błędne dane pracownika");
    const org = requireOrgWithActiveEntitlement(organizationId, product.key);
    const workEmail = input.workEmail !== undefined ? validateHrWorkEmail(org, input.workEmail) : null;

    const employee: FakeEmployeeRecord = {
      id: uuidv7(),
      organizationId: org.id,
      firstName: input.firstName,
      lastName: input.lastName,
      workEmail,
      jobTitle: input.jobTitle ?? null,
      workSchedule: input.workSchedule ?? null,
      status: "ACTIVE",
      accountId: null,
      version: 1,
    };
    org.employees.set(employee.id, employee);
    appendEvent(
      organizationEmployeeCreated.create({
        source: "core",
        organizationId: org.id,
        resourceType: "employee",
        resourceId: employee.id,
        resourceVersion: employee.version,
        occurredAt: getNow(),
        data: { status: employee.status, changed: [] },
      }),
    );
    recordHrAudit(org, product, machine.clientId, "employee.created", employee.id, {});

    const result = serializeEmployee(org, employee);
    if (cacheKey !== null) {
      hrEmployeeIdempotencyCache.set(cacheKey, { fingerprint, employee: result });
    }
    return successEnvelope(result, 201);
  }

  async function handleUpdateHrEmployee(
    request: Request,
    organizationIdParam: string,
    employeeIdParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_EMPLOYEES_SYNC_SCOPE);
    const product = requireProductForClient(machine.clientId);
    const params = parseOrFail(z.object({ organizationId: UuidSchema, employeeId: UuidSchema }), {
      organizationId: organizationIdParam,
      employeeId: employeeIdParam,
    });
    const input = parseOrFail(HrUpdateEmployeeSchema, await readJsonBody(request), "Błędne dane pracownika");

    // Jak w Core: dostęp firmy przed szukaniem pracownika, żeby produkt bez dostępu nie poznał, kto istnieje
    const org = requireOrgWithActiveEntitlement(params.organizationId, product.key);
    const employee = org.employees.get(params.employeeId);
    if (!employee) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono pracownika");
    }
    if (employee.status === "ANONYMIZED") {
      throw new FakeCoreApiError(409, "CONFLICT", "Nie można edytować zanonimizowanego pracownika");
    }

    const next = {
      firstName: input.firstName ?? employee.firstName,
      lastName: input.lastName ?? employee.lastName,
      jobTitle: input.jobTitle !== undefined ? input.jobTitle : employee.jobTitle,
      workSchedule: input.workSchedule !== undefined ? input.workSchedule : employee.workSchedule,
      status: input.status ?? employee.status,
    };
    const changed: string[] = [];
    if (next.firstName !== employee.firstName) changed.push("firstName");
    if (next.lastName !== employee.lastName) changed.push("lastName");
    if (next.jobTitle !== employee.jobTitle) changed.push("jobTitle");
    if (!workScheduleEquals(employee.workSchedule, next.workSchedule)) changed.push("workSchedule");
    if (next.status !== employee.status) changed.push("status");

    // Zmiana bez efektu niczego nie zapisuje (bez wersji, zdarzenia i wpisu w dzienniku)
    if (changed.length === 0) {
      return successEnvelope(serializeEmployee(org, employee));
    }

    employee.firstName = next.firstName;
    employee.lastName = next.lastName;
    employee.jobTitle = next.jobTitle;
    employee.workSchedule = next.workSchedule ? { ...next.workSchedule } : null;
    employee.status = next.status;
    employee.version += 1;
    appendEvent(
      organizationEmployeeUpdated.create({
        source: "core",
        organizationId: org.id,
        resourceType: "employee",
        resourceId: employee.id,
        resourceVersion: employee.version,
        occurredAt: getNow(),
        data: { status: employee.status, changed },
      }),
    );
    recordHrAudit(org, product, machine.clientId, "employee.updated", employee.id, { fields: changed });
    return successEnvelope(serializeEmployee(org, employee));
  }

  function requireOwnProduct(rawProductKey: string, clientId: string, deniedMessage: string): RegisteredProduct {
    const productKey = parseOrFail(z.object({ productKey: productNameSchema }), {
      productKey: rawProductKey,
    }).productKey;
    const callerProduct = requireProductForClient(clientId);
    if (callerProduct.key !== productKey) {
      throw new FakeCoreApiError(403, "PERMISSION_DENIED", deniedMessage);
    }
    return callerProduct;
  }

  function requireActiveOrgAccount(
    org: FakeOrganizationData,
    accountId: string,
    notFoundMessage: string,
    inactiveMessage: string,
  ) {
    const account = org.accounts.get(accountId);
    if (!account) {
      throw new FakeCoreApiError(404, "NOT_FOUND", notFoundMessage);
    }
    if (account.status !== "ACTIVE") {
      throw new FakeCoreApiError(409, "CONFLICT", inactiveMessage);
    }
    return account;
  }

  function serializeProductResourceRole(record: FakeProductResourceRoleRecord): Record<string, unknown> {
    return {
      id: record.id,
      accountId: record.accountId,
      roleKey: record.roleKey,
      resourceId: record.resourceId,
      validUntil: record.validUntil ? record.validUntil.toISOString() : null,
      grantedByAccountId: record.grantedByAccountId,
      createdAt: record.createdAt.toISOString(),
    };
  }

  function recordResourceRoleAudit(
    org: FakeOrganizationData,
    product: RegisteredProduct,
    clientId: string,
    actorAccountId: string,
    action: "role.assigned" | "role.revoked",
    assignment: FakeProductResourceRoleRecord,
    now: Date,
  ): void {
    recordedAuditEntries.push({
      id: uuidv7(),
      organizationId: org.id,
      productKey: product.key,
      productName: product.name,
      clientId,
      actorType: "PRODUCT",
      actorAccountId,
      action,
      resourceType: "role_assignment",
      resourceId: assignment.id,
      metadata: {
        accountId: assignment.accountId,
        roleKey: assignment.roleKey,
        scopeType: "RESOURCE",
        resourceId: assignment.resourceId,
        ...(action === "role.assigned"
          ? { validUntil: assignment.validUntil ? assignment.validUntil.toISOString() : null }
          : {}),
      },
      createdAt: now.toISOString(),
    });
  }

  function bumpPermissionsAndEmit(
    org: FakeOrganizationData,
    account: { id: string; authzRevision: number },
    now: Date,
  ): void {
    account.authzRevision += 1;
    appendEvent(
      buildPermissionsChangedEvent({
        organizationId: org.id,
        accountId: account.id,
        authzRevision: account.authzRevision,
        occurredAt: now,
      }),
    );
  }

  async function handleListProductResourceRoles(
    request: Request,
    url: URL,
    organizationIdParam: string,
    productKeyParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_RESOURCE_ROLES_WRITE_SCOPE);
    const product = requireOwnProduct(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może odczytywać przypisań ról zasobowych wskazanego produktu",
    );
    const params = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    });
    const query = parseOrFail(z.object({ resourceId: ResourceRoleIdSchema }), {
      resourceId: url.searchParams.get("resourceId") ?? undefined,
    });
    const org = requireOrgWithActiveEntitlement(params.organizationId, product.key);

    const matching = [...org.productResourceRoles.values()]
      .filter((entry) => entry.productKey === product.key && entry.resourceId === query.resourceId)
      .sort((a, b) => {
        const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      })
      .slice(0, MAX_PRODUCT_RESOURCE_ROLES_PER_RESOURCE);

    return listEnvelope(matching.map(serializeProductResourceRole), null);
  }

  async function handleCreateProductResourceRole(
    request: Request,
    organizationIdParam: string,
    productKeyParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_RESOURCE_ROLES_WRITE_SCOPE);
    const product = requireOwnProduct(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może nadawać ról zasobowych wskazanego produktu",
    );
    const organizationId = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    }).organizationId;

    const rawIdempotencyKey = request.headers.get("idempotency-key");
    const idempotencyKey =
      rawIdempotencyKey === null
        ? null
        : parseOrFail(z.object({ "Idempotency-Key": IdempotencyKeyHeaderSchema }), {
            "Idempotency-Key": rawIdempotencyKey,
          })["Idempotency-Key"];

    const body = await readJsonBody(request);
    const cacheKey = idempotencyKey !== null ? `${product.key}:${organizationId}:${idempotencyKey}` : null;
    const fingerprint = JSON.stringify(canonicalizeJson(body));
    if (cacheKey !== null) {
      const cached = resourceRoleIdempotencyCache.get(cacheKey);
      if (cached) {
        if (cached.fingerprint !== fingerprint) {
          throw new FakeCoreApiError(
            409,
            "CONFLICT",
            "Ten klucz Idempotency-Key był już użyty z inną treścią żądania.",
          );
        }
        return successEnvelope(cached.assignment, 201, { "Idempotency-Replayed": "true" });
      }
    }

    const input = parseOrFail(CreateProductResourceRoleSchema, body, "Błędne dane przypisania roli zasobowej");
    const now = getNow();
    const validUntil = input.validUntil !== undefined ? new Date(input.validUntil) : null;
    if (validUntil !== null && validUntil.getTime() <= now.getTime()) {
      throw new FakeCoreApiError(422, "VALIDATION_FAILED", "Błędne dane przypisania roli zasobowej", [
        { field: "validUntil", message: "Data wygaśnięcia musi być w przyszłości" },
      ]);
    }

    const org = requireOrgWithActiveEntitlement(organizationId, product.key);
    const template = product.roleTemplates.get(input.roleKey);
    if (!template || template.archivedAt !== null) {
      throw new FakeCoreApiError(404, "NOT_FOUND", `Nie znaleziono aktywnego szablonu roli "${input.roleKey}"`);
    }

    const actorAccount = requireActiveOrgAccount(
      org,
      input.actorAccountId,
      "Nie znaleziono konta wykonawcy w firmie",
      "Konto wykonawcy nie jest aktywne",
    );
    const targetAccount = requireActiveOrgAccount(
      org,
      input.accountId,
      "Nie znaleziono docelowego konta w firmie",
      "Docelowe konto nie jest aktywne",
    );

    // Jak w Core: liczy się tylko aktywny wpis dostępu do aplikacji, także dla Ownera firmy.
    if (!hasActiveAppAccess(org, targetAccount.id, product.key)) {
      throw new FakeCoreApiError(
        409,
        "APP_ACCESS_REQUIRED",
        "Ta osoba nie ma włączonej aplikacji; poproś administratora firmy o jej włączenie",
      );
    }

    let resourceCount = 0;
    for (const existing of org.productResourceRoles.values()) {
      if (existing.productKey !== product.key || existing.resourceId !== input.resourceId) continue;
      resourceCount += 1;
      if (existing.accountId === targetAccount.id && existing.roleKey === input.roleKey) {
        throw new FakeCoreApiError(409, "CONFLICT", "To konto ma już przypisaną wskazaną rolę na tym zasobie");
      }
    }
    if (resourceCount >= MAX_PRODUCT_RESOURCE_ROLES_PER_RESOURCE) {
      throw new FakeCoreApiError(
        409,
        "CONFLICT",
        `Osiągnięto limit ${MAX_PRODUCT_RESOURCE_ROLES_PER_RESOURCE} przypisań ról dla tego zasobu`,
      );
    }

    const record: FakeProductResourceRoleRecord = {
      id: uuidv7(),
      organizationId: org.id,
      productKey: product.key,
      accountId: targetAccount.id,
      roleKey: input.roleKey,
      resourceId: input.resourceId,
      validUntil,
      grantedByAccountId: actorAccount.id,
      createdAt: now,
    };
    org.productResourceRoles.set(record.id, record);
    bumpPermissionsAndEmit(org, targetAccount, now);
    recordResourceRoleAudit(org, product, machine.clientId, actorAccount.id, "role.assigned", record, now);

    const result = serializeProductResourceRole(record);
    if (cacheKey !== null) {
      resourceRoleIdempotencyCache.set(cacheKey, { fingerprint, assignment: result });
    }
    return successEnvelope(result, 201);
  }

  async function handleDeleteProductResourceRole(
    request: Request,
    url: URL,
    organizationIdParam: string,
    productKeyParam: string,
    assignmentIdParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_RESOURCE_ROLES_WRITE_SCOPE);
    const product = requireOwnProduct(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może odbierać ról zasobowych wskazanego produktu",
    );
    const params = parseOrFail(z.object({ organizationId: UuidSchema, assignmentId: UuidSchema }), {
      organizationId: organizationIdParam,
      assignmentId: assignmentIdParam,
    });
    const query = parseOrFail(z.object({ actorAccountId: UuidSchema }), {
      actorAccountId: url.searchParams.get("actorAccountId") ?? undefined,
    });
    const org = requireOrgWithActiveEntitlement(params.organizationId, product.key);
    const actorAccount = requireActiveOrgAccount(
      org,
      query.actorAccountId,
      "Nie znaleziono konta wykonawcy w firmie",
      "Konto wykonawcy nie jest aktywne",
    );

    const existing = org.productResourceRoles.get(params.assignmentId);
    if (!existing || existing.productKey !== product.key) {
      throw new FakeCoreApiError(404, "NOT_FOUND", "Nie znaleziono przypisania roli zasobowej");
    }

    org.productResourceRoles.delete(existing.id);
    const now = getNow();
    const targetAccount = org.accounts.get(existing.accountId);
    if (targetAccount) {
      bumpPermissionsAndEmit(org, targetAccount, now);
    }
    recordResourceRoleAudit(org, product, machine.clientId, actorAccount.id, "role.revoked", existing, now);

    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  async function handleDeleteProductResourceRoles(
    request: Request,
    url: URL,
    organizationIdParam: string,
    productKeyParam: string,
  ): Promise<Response> {
    const machine = await verifyMachineCaller(request, CORE_RESOURCE_ROLES_WRITE_SCOPE);
    const product = requireOwnProduct(
      productKeyParam,
      machine.clientId,
      "Ten klient nie może odbierać ról zasobowych wskazanego produktu",
    );
    const params = parseOrFail(z.object({ organizationId: UuidSchema }), {
      organizationId: organizationIdParam,
    });
    const query = parseOrFail(z.object({ resourceId: ResourceRoleIdSchema, actorAccountId: UuidSchema }), {
      resourceId: url.searchParams.get("resourceId") ?? undefined,
      actorAccountId: url.searchParams.get("actorAccountId") ?? undefined,
    });
    const org = requireOrgWithActiveEntitlement(params.organizationId, product.key);
    const actorAccount = requireActiveOrgAccount(
      org,
      query.actorAccountId,
      "Nie znaleziono konta wykonawcy w firmie",
      "Konto wykonawcy nie jest aktywne",
    );

    const toDelete = [...org.productResourceRoles.values()].filter(
      (entry) => entry.productKey === product.key && entry.resourceId === query.resourceId,
    );
    const now = getNow();
    const affectedAccountIds = new Set<string>();
    for (const assignment of toDelete) {
      org.productResourceRoles.delete(assignment.id);
      affectedAccountIds.add(assignment.accountId);
      recordResourceRoleAudit(org, product, machine.clientId, actorAccount.id, "role.revoked", assignment, now);
    }
    for (const accountId of affectedAccountIds) {
      const account = org.accounts.get(accountId);
      if (account) {
        bumpPermissionsAndEmit(org, account, now);
      }
    }

    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const pathname = url.pathname;

    try {
      if (method === "GET" && pathname === "/api/auth/jwks") {
        const fault = await applyOperationHook("jwks");
        if (fault) return fault;
        return jsonResponse(200, activeIssuer.jwks);
      }

      if (method === "POST" && pathname === "/api/auth/oauth2/token") {
        const fault = await applyOperationHook("token");
        if (fault) return fault;
        return await handleOAuthToken(request);
      }
      if (method === "POST" && pathname === "/api/auth/oauth2/revoke") {
        return supportSignIn.revoke(new URLSearchParams(await request.text()));
      }
      if (method === "GET" && pathname === "/api/auth/oauth2/userinfo") {
        return supportSignIn.userinfo(parseBearerHeader(request));
      }

      if (method === "GET" && pathname === "/core/v1/health") {
        const fault = await applyOperationHook("health");
        if (fault) return fault;
        return successEnvelope({ status: "ok" });
      }

      if (method === "GET" && pathname === "/core/v1/me") {
        const fault = await applyOperationHook("me");
        if (fault) return fault;
        const { org, account } = await verifyUserCaller(request);
        const employee = org.employees.get(account.employeeId);
        if (!employee) {
          throw new FakeCoreApiError(401, "UNAUTHENTICATED", "Token jest nieważny albo wygasł");
        }
        return successEnvelope({
          account: {
            id: account.id,
            email: account.email,
            status: account.status,
            isOwner: org.ownerAccountId === account.id,
          },
          employee: {
            id: employee.id,
            accountId: account.id,
            accountStatus: account.status,
            firstName: employee.firstName,
            lastName: employee.lastName,
            workEmail: employee.workEmail,
            jobTitle: employee.jobTitle,
            status: employee.status,
          },
          organization: {
            id: org.id,
            name: org.name,
            status: org.status,
          },
          apps: computeAccountApps(org, account),
        });
      }

      const snapshotMatch = /^\/core\/v1\/products\/([^/]+)\/permission-snapshot$/.exec(pathname);
      if (method === "GET" && snapshotMatch) {
        const fault = await applyOperationHook("permissionSnapshot");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_PERMISSIONS_READ_SCOPE);
        const productKeyParam = decodeURIComponent(snapshotMatch[1]!);
        const query = parseOrFail(PermissionSnapshotQuerySchema, {
          organizationId: url.searchParams.get("organizationId") ?? undefined,
          accountId: url.searchParams.get("accountId") ?? undefined,
        });
        const product = requireProductForMachine(
          productKeyParam,
          machine.clientId,
          "Ten klient nie może odczytywać migawki uprawnień wskazanego produktu",
        );
        const snapshot = computePermissionSnapshot(product.key, query.organizationId, query.accountId);
        return successEnvelope(snapshot);
      }

      const directoryOrganizationMatch = /^\/core\/v1\/products\/([^/]+)\/directory\/organization$/.exec(pathname);
      if (method === "GET" && directoryOrganizationMatch) {
        const fault = await applyOperationHook("directoryOrganization");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_DIRECTORY_READ_SCOPE);
        const query = parseOrFail(DirectoryOrganizationQuerySchema, {
          organizationId: url.searchParams.get("organizationId") ?? undefined,
        });
        const product = requireProductForMachine(
          decodeURIComponent(directoryOrganizationMatch[1]!),
          machine.clientId,
          "Ten klient nie może odczytywać katalogu wskazanego produktu",
        );
        const { id, name, status, timeZone, defaultWorkSchedule } = requireOrgForDirectory(
          query.organizationId,
          product.key,
        );
        return successEnvelope({ id, name, status, timeZone, defaultWorkSchedule });
      }

      const unitsMatch = /^\/core\/v1\/products\/([^/]+)\/directory\/units$/.exec(pathname);
      if (method === "GET" && unitsMatch) {
        const fault = await applyOperationHook("directoryUnits");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_DIRECTORY_READ_SCOPE);
        const page = parsePageAndRepeatableFilter(url.searchParams);
        const { status } = parseOrFail(DirectoryUnitStatusQuerySchema, {
          status: url.searchParams.get("status") ?? undefined,
        });
        const product = requireProductForMachine(
          decodeURIComponent(unitsMatch[1]!),
          machine.clientId,
          "Ten klient nie może odczytywać katalogu wskazanego produktu",
        );
        const org = requireOrgForDirectory(page.organizationId, product.key);

        const matching = [...org.units.values()].filter((unit) => !status || unit.status === status);
        const effectiveLimit = directoryPageSize !== undefined ? Math.min(page.limit, directoryPageSize) : page.limit;
        const { items, nextCursor } = paginateById(matching, effectiveLimit, page.afterId);
        return listEnvelope(
          items.map(({ id, parentId, name, type, status }) => ({ id, parentId, name, type, status })),
          nextCursor,
        );
      }

      const unitMembersMatch = /^\/core\/v1\/products\/([^/]+)\/directory\/unit-members$/.exec(pathname);
      if (method === "GET" && unitMembersMatch) {
        const fault = await applyOperationHook("directoryUnitMembers");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_DIRECTORY_READ_SCOPE);
        const productKeyParam = decodeURIComponent(unitMembersMatch[1]!);
        const page = parsePageAndRepeatableFilter(url.searchParams, "unitId");
        const product = requireProductForMachine(
          productKeyParam,
          machine.clientId,
          "Ten klient nie może odczytywać katalogu wskazanego produktu",
        );
        const org = requireOrgForDirectory(page.organizationId, product.key);

        const unitIdSet = page.filterIds ? new Set(page.filterIds) : null;
        const matching = [...org.unitMemberships.values()].filter((m) => (unitIdSet ? unitIdSet.has(m.unitId) : true));
        const effectiveLimit = directoryPageSize !== undefined ? Math.min(page.limit, directoryPageSize) : page.limit;
        const { items, nextCursor } = paginateById(matching, effectiveLimit, page.afterId);
        return listEnvelope(
          items.map((item) => {
            const employee = org.employees.get(item.employeeId);
            return {
              unitId: item.unitId,
              employeeId: item.employeeId,
              accountId: employee?.accountId ?? null,
              role: item.role,
            };
          }),
          nextCursor,
        );
      }

      const employeesMatch = /^\/core\/v1\/products\/([^/]+)\/directory\/employees$/.exec(pathname);
      if (method === "GET" && employeesMatch) {
        const fault = await applyOperationHook("directoryEmployees");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_DIRECTORY_READ_SCOPE);
        const productKeyParam = decodeURIComponent(employeesMatch[1]!);
        const page = parsePageAndRepeatableFilter(url.searchParams, "employeeId");
        const product = requireProductForMachine(
          productKeyParam,
          machine.clientId,
          "Ten klient nie może odczytywać katalogu wskazanego produktu",
        );
        const org = requireOrgForDirectory(page.organizationId, product.key);

        const employeeIdSet = page.filterIds ? new Set(page.filterIds) : null;
        const matching = [...org.employees.values()].filter((e) => (employeeIdSet ? employeeIdSet.has(e.id) : true));
        const effectiveLimit = directoryPageSize !== undefined ? Math.min(page.limit, directoryPageSize) : page.limit;
        const { items, nextCursor } = paginateById(matching, effectiveLimit, page.afterId);
        return listEnvelope(
          items.map((employee) => ({
            id: employee.id,
            accountId: employee.accountId,
            firstName: employee.firstName,
            lastName: employee.lastName,
            status: employee.status,
          })),
          nextCursor,
        );
      }

      const calendarMatch = /^\/core\/v1\/products\/([^/]+)\/directory\/calendar$/.exec(pathname);
      if (method === "GET" && calendarMatch) {
        const fault = await applyOperationHook("directoryCalendar");
        if (fault) return fault;
        const machine = await verifyMachineCaller(request, CORE_DIRECTORY_READ_SCOPE);
        const productKeyParam = decodeURIComponent(calendarMatch[1]!);
        const query = parseOrFail(DirectoryCalendarQuerySchema, {
          organizationId: url.searchParams.get("organizationId") ?? undefined,
          year: url.searchParams.get("year") ?? undefined,
        });
        const product = requireProductForMachine(
          productKeyParam,
          machine.clientId,
          "Ten klient nie może odczytywać katalogu wskazanego produktu",
        );
        const org = requireOrgForDirectory(query.organizationId, product.key);

        const yearPrefix = `${String(query.year).padStart(4, "0")}-`;
        const statutoryDays: FakeCalendarDay[] = polishStatutoryHolidays(query.year).map((holiday) => ({
          date: holiday.date,
          name: holiday.name,
          kind: holiday.kind,
        }));
        const companyDays: FakeCalendarDay[] = [...org.companyDaysOff.values()]
          .filter((dayOff) => dayOff.date.startsWith(yearPrefix))
          .map((dayOff) => ({
            id: dayOff.id,
            date: dayOff.date,
            name: dayOff.name,
            kind: "COMPANY_DAY_OFF",
          }));

        const days = [...statutoryDays, ...companyDays].sort((a, b) => {
          if (a.date !== b.date) return a.date < b.date ? -1 : 1;
          if (a.kind !== b.kind) return a.kind === "STATUTORY" ? -1 : 1;
          return (a.id ?? "") < (b.id ?? "") ? -1 : (a.id ?? "") > (b.id ?? "") ? 1 : 0;
        });

        return successEnvelope({
          year: query.year,
          days,
        });
      }

      const permissionsMatch = /^\/core\/v1\/products\/([^/]+)\/permissions$/.exec(pathname);
      if (method === "PUT" && permissionsMatch) {
        const fault = await applyOperationHook("registerPermissions");
        if (fault) return fault;
        return await handleRegisterPermissions(request, decodeURIComponent(permissionsMatch[1]!));
      }

      const roleTemplatesMatch = /^\/core\/v1\/products\/([^/]+)\/role-templates$/.exec(pathname);
      if (method === "PUT" && roleTemplatesMatch) {
        const fault = await applyOperationHook("registerRoleTemplates");
        if (fault) return fault;
        return await handleRegisterRoleTemplates(request, decodeURIComponent(roleTemplatesMatch[1]!));
      }

      const productEventsMatch = /^\/core\/v1\/products\/([^/]+)\/events$/.exec(pathname);
      if (productEventsMatch) {
        const productKeyParam = decodeURIComponent(productEventsMatch[1]!);
        if (method === "GET") {
          const fault = await applyOperationHook("listProductEvents");
          if (fault) return fault;
          return await handleListProductEvents(request, url, productKeyParam);
        }
        if (method === "POST") {
          const fault = await applyOperationHook("publishProductEvents");
          if (fault) return fault;
          return await handlePublishProductEvents(request, productKeyParam);
        }
      }

      const usageMatch = /^\/core\/v1\/products\/([^/]+)\/usage\/([^/]+)$/.exec(pathname);
      if (method === "PUT" && usageMatch) {
        const fault = await applyOperationHook("reportProductUsage");
        if (fault) return fault;
        return await handleReportProductUsage(
          request,
          decodeURIComponent(usageMatch[1]!),
          decodeURIComponent(usageMatch[2]!),
        );
      }

      const invoiceMatch = /^\/core\/v1\/products\/([^/]+)\/invoices\/([^/]+)\/([^/]+)$/.exec(pathname);
      if (method === "GET" && invoiceMatch) {
        const fault = await applyOperationHook("getProductInvoice");
        if (fault) return fault;
        return await handleGetProductInvoice(
          request,
          decodeURIComponent(invoiceMatch[1]!),
          decodeURIComponent(invoiceMatch[2]!),
          decodeURIComponent(invoiceMatch[3]!),
        );
      }

      const dataRequestMatch = /^\/core\/v1\/organizations\/([^/]+)\/data-requests\/([^/]+)\/products\/([^/]+)$/.exec(
        pathname,
      );
      if (method === "PUT" && dataRequestMatch) {
        const fault = await applyOperationHook("completeProductDataRequest");
        if (fault) return fault;
        return await handleCompleteProductDataRequest(request, {
          organizationId: decodeURIComponent(dataRequestMatch[1]!),
          requestId: decodeURIComponent(dataRequestMatch[2]!),
          productKey: decodeURIComponent(dataRequestMatch[3]!),
        });
      }

      if (pathname === "/core/v1/support-access") {
        if (method === "POST") {
          const fault = await applyOperationHook("createSupportAccessGrant");
          if (fault) return fault;
          return await handleCreateSupportAccessGrant(request);
        }
        if (method === "GET") {
          const fault = await applyOperationHook("listSupportAccessGrants");
          if (fault) return fault;
          return await handleListSupportAccessGrants(request, url);
        }
      }

      const supportAccessMatch = /^\/core\/v1\/support-access\/([^/]+)$/.exec(pathname);
      if (method === "DELETE" && supportAccessMatch) {
        const fault = await applyOperationHook("revokeSupportAccessGrant");
        if (fault) return fault;
        return await handleRevokeSupportAccessGrant(request, decodeURIComponent(supportAccessMatch[1]!));
      }

      if (pathname === "/core/v1/data-exports") {
        if (method === "POST") {
          const fault = await applyOperationHook("createDataExport");
          if (fault) return fault;
          return await handleCreateDataExport(request);
        }
        if (method === "GET") {
          const fault = await applyOperationHook("listDataExports");
          if (fault) return fault;
          return await handleListDataExports(request, url);
        }
      }

      const dataExportDownloadMatch = /^\/core\/v1\/data-exports\/([^/]+)\/files\/([^/]+)\/download$/.exec(pathname);
      if (method === "POST" && dataExportDownloadMatch) {
        const fault = await applyOperationHook("createDataExportDownload");
        if (fault) return fault;
        return await handleCreateDataExportDownload(
          request,
          decodeURIComponent(dataExportDownloadMatch[1]!),
          decodeURIComponent(dataExportDownloadMatch[2]!),
        );
      }

      const claimDataExportMatch = /^\/core\/v1\/products\/([^/]+)\/data-exports\/claim$/.exec(pathname);
      if (method === "POST" && claimDataExportMatch) {
        const fault = await applyOperationHook("claimProductDataExport");
        if (fault) return fault;
        return await handleClaimProductDataExport(request, decodeURIComponent(claimDataExportMatch[1]!));
      }

      const claimDataDeletionMatch = /^\/core\/v1\/products\/([^/]+)\/data-deletions\/claim$/.exec(pathname);
      if (method === "POST" && claimDataDeletionMatch) {
        const fault = await applyOperationHook("claimProductDataDeletion");
        if (fault) return fault;
        return await handleClaimProductDataDeletion(request, decodeURIComponent(claimDataDeletionMatch[1]!));
      }

      const dataExportFilesMatch =
        /^\/core\/v1\/organizations\/([^/]+)\/data-exports\/([^/]+)\/products\/([^/]+)\/files$/.exec(pathname);
      if (method === "POST" && dataExportFilesMatch) {
        const fault = await applyOperationHook("createProductDataExportFile");
        if (fault) return fault;
        return await handleCreateProductDataExportFile(request, {
          organizationId: decodeURIComponent(dataExportFilesMatch[1]!),
          exportId: decodeURIComponent(dataExportFilesMatch[2]!),
          productKey: decodeURIComponent(dataExportFilesMatch[3]!),
        });
      }

      const completeDataExportMatch =
        /^\/core\/v1\/organizations\/([^/]+)\/data-exports\/([^/]+)\/products\/([^/]+)$/.exec(pathname);
      if (method === "PUT" && completeDataExportMatch) {
        const fault = await applyOperationHook("completeProductDataExport");
        if (fault) return fault;
        return await handleCompleteProductDataExport(request, {
          organizationId: decodeURIComponent(completeDataExportMatch[1]!),
          exportId: decodeURIComponent(completeDataExportMatch[2]!),
          productKey: decodeURIComponent(completeDataExportMatch[3]!),
        });
      }

      const fakeUploadMatch = /^\/_fake-storage\/exports\/upload\/([^/]+)$/.exec(pathname);
      if (method === "PUT" && fakeUploadMatch) {
        return await handleFakeExportUpload(request, decodeURIComponent(fakeUploadMatch[1]!));
      }

      const fakeDownloadMatch = /^\/_fake-storage\/exports\/download\/([^/]+)$/.exec(pathname);
      if (method === "GET" && fakeDownloadMatch) {
        return handleFakeExportDownload(decodeURIComponent(fakeDownloadMatch[1]!));
      }

      const auditLogMatch = /^\/core\/v1\/organizations\/([^/]+)\/audit-log$/.exec(pathname);
      if (method === "POST" && auditLogMatch) {
        const fault = await applyOperationHook("createProductAuditEntry");
        if (fault) return fault;
        return await handleCreateProductAuditEntry(request, decodeURIComponent(auditLogMatch[1]!));
      }

      const hrEmployeesMatch = /^\/core\/v1\/organizations\/([^/]+)\/hr\/employees$/.exec(pathname);
      if (method === "POST" && hrEmployeesMatch) {
        const fault = await applyOperationHook("createHrEmployee");
        if (fault) return fault;
        return await handleCreateHrEmployee(request, decodeURIComponent(hrEmployeesMatch[1]!));
      }

      const hrEmployeeMatch = /^\/core\/v1\/organizations\/([^/]+)\/hr\/employees\/([^/]+)$/.exec(pathname);
      if (method === "PATCH" && hrEmployeeMatch) {
        const fault = await applyOperationHook("updateHrEmployee");
        if (fault) return fault;
        return await handleUpdateHrEmployee(
          request,
          decodeURIComponent(hrEmployeeMatch[1]!),
          decodeURIComponent(hrEmployeeMatch[2]!),
        );
      }

      const resourceRoleMatch = /^\/core\/v1\/organizations\/([^/]+)\/products\/([^/]+)\/resource-roles\/([^/]+)$/.exec(
        pathname,
      );
      if (method === "DELETE" && resourceRoleMatch) {
        const fault = await applyOperationHook("deleteProductResourceRole");
        if (fault) return fault;
        return await handleDeleteProductResourceRole(
          request,
          url,
          decodeURIComponent(resourceRoleMatch[1]!),
          decodeURIComponent(resourceRoleMatch[2]!),
          decodeURIComponent(resourceRoleMatch[3]!),
        );
      }

      const resourceRolesMatch = /^\/core\/v1\/organizations\/([^/]+)\/products\/([^/]+)\/resource-roles$/.exec(
        pathname,
      );
      if (resourceRolesMatch) {
        const orgIdParam = decodeURIComponent(resourceRolesMatch[1]!);
        const productKeyParam = decodeURIComponent(resourceRolesMatch[2]!);
        if (method === "GET") {
          const fault = await applyOperationHook("listProductResourceRoles");
          if (fault) return fault;
          return await handleListProductResourceRoles(request, url, orgIdParam, productKeyParam);
        }
        if (method === "POST") {
          const fault = await applyOperationHook("createProductResourceRole");
          if (fault) return fault;
          return await handleCreateProductResourceRole(request, orgIdParam, productKeyParam);
        }
        if (method === "DELETE") {
          const fault = await applyOperationHook("deleteProductResourceRoles");
          if (fault) return fault;
          return await handleDeleteProductResourceRoles(request, url, orgIdParam, productKeyParam);
        }
      }

      return errorEnvelope(404, "NOT_FOUND", "Nie ma takiego zasobu");
    } catch (error) {
      if (error instanceof FakeCoreNetworkError) {
        throw error;
      }
      if (error instanceof FakeCoreApiError) {
        return errorEnvelope(error.status, error.code, error.message, error.details);
      }
      return errorEnvelope(500, "INTERNAL_ERROR", "Wewnętrzny błąd serwera");
    }
  }

  const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? (init ? new Request(input, init) : input) : new Request(input, init);
    return handleRequest(request);
  };

  async function listen(listenOptions: ListenOptions = {}): Promise<FakeCoreServerHandle> {
    const host = listenOptions.host ?? "127.0.0.1";
    const port = listenOptions.port ?? 0;

    let boundUrl = "";
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      void (async () => {
        try {
          const method = (req.method ?? "GET").toUpperCase();
          const url = new URL(req.url ?? "/", boundUrl);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (Array.isArray(value)) {
              for (const item of value) headers.append(key, item);
            } else if (value !== undefined) {
              headers.set(key, value);
            }
          }

          const hasBody = method !== "GET" && method !== "HEAD";
          const bodyBuffer = hasBody ? await readNodeRequestBody(req) : undefined;
          const requestInit: RequestInit = { method, headers };
          if (bodyBuffer && bodyBuffer.length > 0) {
            requestInit.body = new Uint8Array(bodyBuffer);
          }

          const response = await handleRequest(new Request(url, requestInit));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          const payload = Buffer.from(await response.arrayBuffer());
          res.end(payload);
        } catch (error) {
          if (error instanceof FakeCoreNetworkError) {
            if (req.socket && typeof req.socket.destroy === "function") {
              req.socket.destroy();
            } else if (res.socket && typeof res.socket.destroy === "function") {
              res.socket.destroy();
            } else if (typeof res.destroy === "function") {
              res.destroy();
            }
            return;
          }
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              data: null,
              meta: { requestId: makeRequestId() },
              error: { code: "INTERNAL_ERROR", message: "Wewnętrzny błąd serwera", details: [] },
            }),
          );
        }
      })();
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        resolve();
      });
    });

    const address = server.address() as AddressInfo;
    boundUrl = `http://${host}:${address.port}`;

    const shouldSyncUrls = listenOptions.syncUrls ?? !hasExplicitIssuer;
    if (shouldSyncUrls) {
      activeIssuerUrl = boundUrl;
      activeCoreApiUrl = boundUrl;
      activeIssuer = await createTestIssuer({
        issuer: boundUrl,
        kid: activeIssuer.kid,
        keyPair: {
          publicKey: activeIssuer.publicKey,
          privateKey: activeIssuer.privateKey,
        },
      });
    }

    return {
      url: boundUrl,
      port: address.port,
      server,
      close: () =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
    };
  }

  function organization(input: CreateOrganizationInput): FakeOrganizationBuilder {
    const data = createOrganizationData(input);
    organizations.set(data.id, data);
    return createOrganizationBuilder(data, (tokenInput) => activeIssuer.signUserToken(tokenInput), emitCalendarUpdated);
  }

  function seedOrganization(spec: DeclarativeOrganizationSpec): SeededOrganization {
    const org = organization({
      ...(spec.id !== undefined ? { id: spec.id } : {}),
      name: spec.name,
      ...(spec.status !== undefined ? { status: spec.status } : {}),
      ...(spec.domain !== undefined ? { domain: spec.domain } : {}),
      ...(spec.timeZone !== undefined ? { timeZone: spec.timeZone } : {}),
      ...(spec.defaultWorkSchedule !== undefined ? { defaultWorkSchedule: spec.defaultWorkSchedule } : {}),
    });
    return applyOrganizationSpec(org, spec);
  }

  function getOrganization(organizationId: string): FakeOrganizationBuilder | undefined {
    const data = organizations.get(organizationId);
    if (!data) return undefined;
    return createOrganizationBuilder(data, (tokenInput) => activeIssuer.signUserToken(tokenInput), emitCalendarUpdated);
  }

  function signUserToken(accountId: string, tokenOptions: OrganizationUserTokenOptions): Promise<string> {
    const found = findAccountLocation(accountId);
    if (!found) {
      throw new Error(`Nieznane konto "${accountId}" w atrapie Core`);
    }
    const builder = createOrganizationBuilder(
      found.org,
      (tokenInput) => activeIssuer.signUserToken(tokenInput),
      emitCalendarUpdated,
    );
    return builder.signUserToken(accountId, tokenOptions);
  }

  function reset(): void {
    organizations.clear();
    permissionRegistrations.length = 0;
    roleTemplateRegistrations.length = 0;
    for (const product of products.values()) {
      product.permissions.clear();
      product.roleTemplates.clear();
    }
    resetEvents();
    resetAuditEntries();
    hrEmployeeIdempotencyCache.clear();
    resourceRoleIdempotencyCache.clear();
    storageLimits.clear();
    storageUsage.clear();
    invoices.reset();
    dataRequestsById.clear();
    dataDeletionLeases.clear();
    dataExportsById.clear();
    dataExportCreateIdempotencyCache.clear();
    supportAccessById.clear();
    supportAccessIdempotencyCache.clear();
    supportSignIn.reset();
    exportUploadTokens.clear();
    exportDownloadTokens.clear();
    clearFaults();
    resetCalls();
  }

  return {
    get issuer() {
      return activeIssuer;
    },
    get issuerUrl() {
      return activeIssuerUrl;
    },
    get coreApiUrl() {
      return activeCoreApiUrl;
    },
    registerProduct,
    deprecatePermission,
    organization,
    seedOrganization,
    getOrganization,
    signUserToken,
    buildPermissionSnapshot: computePermissionSnapshot,
    registrations: {
      permissions: permissionRegistrations,
      roleTemplates: roleTemplateRegistrations,
    },
    appendEvent,
    emitCalendarUpdated,
    publishedEvents,
    resetEvents,
    auditEntries,
    resetAuditEntries,
    setStorageLimit,
    setProductUsage,
    productUsage,
    addInvoice,
    anonymizeEmployee,
    dataRequests,
    requestDataDeletion,
    requestDataExport,
    completeCoreDataExportPart,
    dataExports,
    supportAccessGrants,
    grantSupportAccess,
    grantEmergencyAccess,
    revokeSupportAccess,
    enterSupport,
    approveSupportSignIn: supportSignIn.approve,
    calls,
    failNext,
    clearFaults,
    resetCalls,
    setDirectoryPageSize,
    fetch: fakeFetch,
    listen,
    reset,
  };
}
