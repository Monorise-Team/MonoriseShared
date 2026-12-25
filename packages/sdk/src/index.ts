export {
  createCoreClient,
  paginate,
  type AccessTokenProvider,
  type CoreClient,
  type CoreClientOptions,
  type CoreRequestOptions,
  type CoreRetryConfig,
  type CoreRetryOption,
  type FetchFunction,
  type OperationInput,
  type OperationResult,
  type PaginatedOperationInput,
  type PaginatedResult,
} from "./client.js";
export {
  CoreApiError,
  CoreApiMissingTokenError,
  CoreApiProtocolError,
  CoreApiUnavailableError,
  type CoreApiErrorOptions,
  type CoreErrorCode,
  type CoreErrorDetail,
  type KnownCoreErrorCode,
} from "./errors.js";
export {
  createPersonRemovals,
  type PersonRemoval,
  type PersonRemovals,
  type PersonRemovalsOptions,
  type PersonRemovalStore,
} from "./person-removals.js";
export {
  createDataDeletions,
  type DataDeletionJob,
  type DataDeletions,
  type DataDeletionsOptions,
} from "./data-deletions.js";
export {
  createStorageLimit,
  type StorageAllowance,
  type StorageLimit,
  type StorageLimitOptions,
} from "./storage-limit.js";
export type { components, operations, paths } from "./generated/openapi.js";
export {
  CORE_OPERATIONS,
  type CoreOperationId,
  type HttpMethod,
  type OperationDefinition,
} from "./generated/operations.js";

import type { components } from "./generated/openapi.js";

export type AccountStatus = components["schemas"]["AccountStatus"];
export type ApiErrorBody = components["schemas"]["ApiErrorBody"];
export type ApiErrorDetail = components["schemas"]["ApiErrorDetail"];
export type ApiErrorResponse = components["schemas"]["ApiErrorResponse"];
export type ApiListMeta = components["schemas"]["ApiListMeta"];
export type ApiMeta = components["schemas"]["ApiMeta"];
export type AppAccess = components["schemas"]["AppAccess"];
export type AppAccessStatus = components["schemas"]["AppAccessStatus"];
/** Dane, na które Monorise wystawia firmie fakturę (ADR-0127). */
export type BillingProfile = components["schemas"]["BillingProfile"];
export type ClaimDataDeletionResult = components["schemas"]["ClaimDataDeletionResult"];
export type ClaimDataExportResult = components["schemas"]["ClaimDataExportResult"];
export type ClaimedDataExport = components["schemas"]["ClaimedDataExport"];
export type CompleteDataExportPart = components["schemas"]["CompleteDataExportPart"];
export type CompletedDataExportPart = components["schemas"]["CompletedDataExportPart"];
export type CopyRole = components["schemas"]["CopyRole"];
export type CreateAppAccess = components["schemas"]["CreateAppAccess"];
export type CreateDataExportFile = components["schemas"]["CreateDataExportFile"];
export type CreateEmployee = components["schemas"]["CreateEmployee"];
export type CreateInvitation = components["schemas"]["CreateInvitation"];
export type CreateRole = components["schemas"]["CreateRole"];
export type CreateRoleAssignment = components["schemas"]["CreateRoleAssignment"];
export type CreateRoleFromScratch = components["schemas"]["CreateRoleFromScratch"];
export type CreateSupportAccessGrant = components["schemas"]["CreateSupportAccessGrant"];
export type CreateUnit = components["schemas"]["CreateUnit"];
export type CompleteDataRequest = components["schemas"]["CompleteDataRequest"];
/** Eksport danych firmy ze stanem każdej części i gotowymi plikami (ADR-0120). */
export type DataExport = components["schemas"]["DataExport"];
export type DataExportDownload = components["schemas"]["DataExportDownload"];
export type DataExportFile = components["schemas"]["DataExportFile"];
export type DataExportFileUpload = components["schemas"]["DataExportFileUpload"];
export type DataExportPart = components["schemas"]["DataExportPart"];
export type DataExportStatus = components["schemas"]["DataExportStatus"];
/** Zlecenie danych firmy, np. usunięcie danych osoby, ze stanem każdego produktu (ADR-0120). */
export type DataRequest = components["schemas"]["DataRequest"];
export type DataRequestProduct = DataRequest["products"][number];
/** Dane zostawione przez produkt z mocy prawa: powód i ostatni dzień przechowywania. */
export type DataRetention = NonNullable<CompleteDataRequest["retention"]>;
export type DirectoryEmployee = components["schemas"]["DirectoryEmployee"];
export type DirectoryUnitMember = components["schemas"]["DirectoryUnitMember"];
export type DomainStatus = components["schemas"]["DomainStatus"];
export type Employee = components["schemas"]["Employee"];
/** Stan MFA pracownika na liście (`enabled`, `required`); tylko dla osób, które mogą nim zarządzać (ADR-0117). */
export type EmployeeMfa = NonNullable<Employee["mfa"]>;
export type EmployeeStatus = components["schemas"]["EmployeeStatus"];
export type Entitlement = components["schemas"]["Entitlement"];
export type EntitlementSourceType = components["schemas"]["EntitlementSourceType"];
export type EntitlementStatus = components["schemas"]["EntitlementStatus"];
export type EntitlementSuspendedReason = components["schemas"]["EntitlementSuspendedReason"];
export type ErrorCode = components["schemas"]["ErrorCode"];
export type GrantScope = components["schemas"]["GrantScope"];
export type Health = components["schemas"]["Health"];
export type Invitation = components["schemas"]["Invitation"];
export type InvitationStatus = components["schemas"]["InvitationStatus"];
/** Faktura za Monorise z numerem KSeF (ADR-0127); kwoty w najmniejszej jednostce waluty, w korekcie także ujemne. */
export type Invoice = components["schemas"]["Invoice"];
export type InvoiceFileDownload = components["schemas"]["InvoiceFileDownload"];
export type InvoicePaymentStatus = Invoice["paymentStatus"];
export type InvoiceVatLine = Invoice["vatLines"][number];
export type Me = components["schemas"]["Me"];
/** Aplikacje do przełącznika aplikacji z `GET /core/v1/me` (ADR-0118): klucze produktów i dostęp do Portalu. */
export type MeApps = Me["apps"];
export type OpenApiDocument = components["schemas"]["OpenApiDocument"];
export type Organization = components["schemas"]["Organization"];
export type OrganizationDomain = components["schemas"]["OrganizationDomain"];
export type OrganizationOwner = components["schemas"]["OrganizationOwner"];
export type OrganizationStatus = components["schemas"]["OrganizationStatus"];
export type Permission = components["schemas"]["Permission"];
export type PermissionGrant = components["schemas"]["PermissionGrant"];
export type PermissionManifestEntry = components["schemas"]["PermissionManifestEntry"];
export type PermissionSnapshot = components["schemas"]["PermissionSnapshot"];
/** Zdarzenie w kanale produktu (ADR-0100): koperta z `@monorise-team/events` plus numer `sequence`. */
export type ProductEvent = components["schemas"]["ProductEventList"][number];
/** Faktura dla serwera FynraFinance razem z krótkotrwałym adresem pliku PDF. */
export type ProductInvoice = components["schemas"]["ProductInvoice"];
export type ProductKey = components["schemas"]["ProductKey"];
/** Zużycie zasobu firmy z podziałem na produkty i limitem (ADR-0121). */
export type OrganizationUsage = components["schemas"]["OrganizationUsageList"][number];
export type PutUnitMember = components["schemas"]["PutUnitMember"];
export type RegisterPermissionsRequest = components["schemas"]["RegisterPermissionsRequest"];
export type RegisterPermissionsResult = components["schemas"]["RegisterPermissionsResult"];
export type RegisterRoleTemplatesRequest = components["schemas"]["RegisterRoleTemplatesRequest"];
export type RegisterRoleTemplatesResult = components["schemas"]["RegisterRoleTemplatesResult"];
export type ReportUsage = components["schemas"]["ReportUsage"];
export type Role = components["schemas"]["Role"];
export type RoleAssignment = components["schemas"]["RoleAssignment"];
export type RoleTemplateKey = components["schemas"]["RoleTemplateKey"];
export type RoleTemplateManifestEntry = components["schemas"]["RoleTemplateManifestEntry"];
export type ScopeType = components["schemas"]["ScopeType"];
export type SetOrganizationMfaRequirement = components["schemas"]["SetOrganizationMfaRequirement"];
export type SnapshotUnit = components["schemas"]["SnapshotUnit"];
/** Zgoda Ownera na czasowy wgląd zespołu Monorise w wybrane aplikacje firmy (ADR-0119). */
export type SupportAccessGrant = components["schemas"]["SupportAccessGrant"];
export type SupportAccessStatus = SupportAccessGrant["status"];
export type TransferOrganizationOwner = components["schemas"]["TransferOrganizationOwner"];
export type Unit = components["schemas"]["Unit"];
export type UnitMember = components["schemas"]["UnitMember"];
export type UnitMembershipRole = components["schemas"]["UnitMembershipRole"];
export type UnitStatus = components["schemas"]["UnitStatus"];
export type UnitType = components["schemas"]["UnitType"];
export type UpdateBillingProfile = components["schemas"]["UpdateBillingProfile"];
export type UpdateRole = components["schemas"]["UpdateRole"];
export type UpdateUnit = components["schemas"]["UpdateUnit"];
export type UsageStatus = components["schemas"]["UsageStatus"];
