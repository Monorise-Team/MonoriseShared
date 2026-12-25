import {
  createOperationsClient,
  type AccessTokenProvider,
  type CoreClientOptions,
  type OperationsClient,
} from "../client.js";
import type { components, operations } from "./generated/openapi.js";
import { CORE_ADMIN_OPERATIONS } from "./generated/operations.js";

/**
 * Klient wejścia administracyjnego Core (`/core/admin/v1`) tylko dla MonoriseAdmin (ADR-0025, ADR-0119). Osobna
 * ścieżka paczki, żeby produkty nie widziały tras operatorów; Core i tak przyjmuje tam wyłącznie token operatora
 * z `@monorise-team/auth/operator`.
 */

/** Klient z jedną metodą na każdą operację z `openapi/core-admin-api.json`. */
export type CoreAdminClient = OperationsClient<operations, typeof CORE_ADMIN_OPERATIONS>;

export type CoreAdminClientOptions = Omit<CoreClientOptions, "getAccessToken"> & {
  /** Token zalogowanego operatora: `session.accessToken()`. */
  readonly getAccessToken: AccessTokenProvider;
};

export function createCoreAdminClient(options: CoreAdminClientOptions): CoreAdminClient {
  const client = createOperationsClient<operations, typeof CORE_ADMIN_OPERATIONS>(CORE_ADMIN_OPERATIONS, options);
  return Object.freeze({
    ...client,
    // Bilet nie ma `Idempotency-Key` (Core nie zapisuje sekretu), więc ponowienie wpuściłoby operatora dwa razy
    createSupportAccessEntry: (input) => client.createSupportAccessEntry({ ...input, retry: false }),
  } satisfies CoreAdminClient);
}

export { CORE_ADMIN_OPERATIONS, type CoreAdminOperationId } from "./generated/operations.js";

type Schemas = components["schemas"];

/** Firma na liście operatora: stan, domena, liczba kont i aplikacje, bez treści produktów (ADR-0040). */
export type AdminOrganization = Schemas["AdminOrganizationList"][number];
export type AdminOrganizationDetails = Schemas["AdminOrganizationDetails"];
export type AdminOrganizationRef = Schemas["AdminOrganizationRef"];
export type AdminOrganizationStatus = Schemas["OrganizationStatus"];
/** Dostęp serwisowy: zgoda Ownera (`CONSENT`) albo dostęp awaryjny (`EMERGENCY`). */
export type AdminSupportAccessGrant = Schemas["AdminSupportAccessGrantList"][number];
export type SupportAccessKind = Schemas["SupportAccessKind"];
export type AdminSupportAccessStatus = Schemas["SupportAccessStatus"];
export type CreateSupportAccessEntry = Schemas["CreateSupportAccessEntry"];
/** Jednorazowy bilet ważny 60 sekund; przekaż go formularzem `POST` pod `/support/enter` serwera logowania. */
export type SupportAccessEntry = Schemas["SupportAccessEntry"];
export type CreateEmergencyAccessRequest = Schemas["CreateEmergencyAccessRequest"];
/** Prośba o dostęp awaryjny, którą musi zatwierdzić inny operator. */
export type EmergencyAccessRequest = Schemas["EmergencyAccessRequest"];
export type EmergencyAccessStatus = Schemas["EmergencyAccessStatus"];
export type OperatorRef = Schemas["OperatorRef"];
export type ResetOwnerMfa = Schemas["ResetOwnerMfa"];
export type OwnerMfaReset = Schemas["OwnerMfaReset"];
/** Dane do faktury firmy (ADR-0127); bez nich nie da się dodać faktury. */
export type AdminBillingProfile = Schemas["BillingProfile"];
export type UpdateAdminBillingProfile = Schemas["UpdateBillingProfile"];
/** Pliki XML, UPO i PDF w Base64. */
export type InvoiceFiles = Schemas["InvoiceFiles"];
/** Dane odczytane z plików, zanim operator doda fakturę. */
export type InvoiceDocument = Schemas["InvoiceDocument"];
/** Faktura firmy razem z operatorem, który ją dodał. */
export type AdminInvoice = Schemas["AdminInvoice"];
/** Faktura firmy, której danych już nie ma; `deleteAfter` to ostatni dzień przechowywania. */
export type RetainedInvoice = Schemas["RetainedInvoiceList"][number];
export type UpdateInvoicePayment = Schemas["UpdateInvoicePayment"];
export type AdminInvoiceFileDownload = Schemas["InvoiceFileDownload"];
