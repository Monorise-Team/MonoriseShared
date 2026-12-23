/* eslint-disable */
/**
 * Generated from packages/sdk/openapi/core-admin-api.json. Do not edit by hand.
 * Regenerate with: pnpm --filter @monorise-team/sdk generate
 * Sync from MonoriseCore: pnpm --filter @monorise-team/sdk sync
 */
export interface paths {
    "/core/admin/v1/emergency-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Prośby o dostęp awaryjny
         * @description Stronicowana lista próśb ze wszystkich firm od najnowszych. `pending=true` zostawia czekające na decyzję.
         */
        get: operations["listEmergencyAccessRequests"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Firmy
         * @description Stronicowana lista firm od najnowszych: nazwa, stan, główna domena, liczba aktywnych kont i aplikacje. `search` szuka fragmentu nazwy albo domeny, bez rozróżniania wielkości liter.
         */
        get: operations["listOrganizations"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Szczegóły firmy
         * @description Dane z listy oraz domeny, Owner (adres e-mail, stan konta i MFA) i termin usunięcia danych firmy.
         */
        get: operations["getOrganization"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/emergency-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Poproś o dostęp awaryjny
         * @description Tylko atak, awaria z utratą danych albo nakaz organu. Sama prośba nie daje dostępu: przez 24 godziny czeka na innego operatora. Dostęp trwa najwyżej 24 godziny. Powód (do 500 znaków) zobaczy firma w dzienniku (`support_access.emergency_requested`), a po zatwierdzeniu także Owner w e-mailu.
         */
        post: operations["createEmergencyAccessRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/emergency-access/{requestId}/approve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zatwierdź prośbę o dostęp awaryjny
         * @description Tylko inny operator niż ten, który prosi (`403`); pilnuje tego też baza. Od tej chwili działa dostęp `EMERGENCY` (`grantId`) na czas z prośby, w dzienniku firmy jest wpis `support_access.emergency_granted` z powodem, a Owner dostaje e-mail. Prośba rozstrzygnięta albo wygasła: `409`.
         */
        post: operations["approveEmergencyAccessRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/emergency-access/{requestId}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Odrzuć prośbę o dostęp awaryjny
         * @description Może to zrobić każdy operator, także ten, który prosi. W dzienniku firmy powstaje wpis `support_access.emergency_rejected`. Prośba rozstrzygnięta albo wygasła: `409`.
         */
        post: operations["rejectEmergencyAccessRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/owner/mfa-reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Zresetuj MFA Ownera
         * @description Po sprawdzeniu tożsamości usuwa Ownerowi aplikację z kodami, kody zapasowe i klucze dostępu oraz kończy wszystkie sesje (ADR-0117). W tej samej transakcji powstaje wpis `account.mfa.owner_reset` ze sposobem sprawdzenia tożsamości i e-mail do Ownera. `identityCheck` widzi firma, więc bez numerów dokumentów. `409`, gdy Ownerem jest już ktoś inny, konto nie jest aktywne albo firma jest wstrzymana.
         */
        post: operations["resetOwnerMfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/support-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Zgody jednej firmy
         * @description Stronicowana lista zgód firmy od najnowszych, także odwołanych i wygasłych.
         */
        get: operations["listOrganizationSupportAccess"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/support-access/{grantId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Zakończ dostęp przed terminem
         * @description Kończy działającą zgodę, także awaryjną, gdy praca jest skończona. Trwające wejścia gasną najpóźniej po 5 minutach, a w dzienniku firmy powstaje wpis `support_access.revoked`.
         */
        delete: operations["endSupportAccess"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/organizations/{organizationId}/support-access/{grantId}/entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Wejdź do aplikacji w trybie wsparcia
         * @description Wydaje jednorazowy bilet do jednej aplikacji z działającej zgody, ważny 60 sekund. MonoriseAdmin od razu przekazuje go formularzem `POST` pod `/support/enter` serwera logowania. Każde wejście to wpis `support_access.entered` w dzienniku firmy, a pierwsze przy danej zgodzie także e-mail do Ownera. Wejście trwa najwyżej 12 godzin. Bez `Idempotency-Key`, bo Core nie zapisuje odpowiedzi z biletem. Zgoda, która nie działa, albo wstrzymana firma: `409`; aplikacja spoza zgody: `422`.
         */
        post: operations["createSupportAccessEntry"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/core/admin/v1/support-access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Działające zgody we wszystkich firmach
         * @description Stronicowana lista zgód, które teraz działają, od najnowszych, także dostęp awaryjny.
         */
        get: operations["listActiveSupportAccess"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        AccountStatus: "INVITED" | "ACTIVE" | "DEACTIVATED";
        AdminOrganizationDetails: {
            activeAccounts: number;
            /** Format: date-time */
            createdAt: string;
            deletionScheduledAt: string | null;
            domains: {
                domain: string;
                isPrimary: boolean;
                status: components["schemas"]["DomainStatus"];
            }[];
            /** Format: uuid */
            id: string;
            name: string;
            owner: {
                /** Format: uuid */
                accountId: string;
                email: string;
                lastLoginAt: string | null;
                mfaEnabled: boolean;
                name: string;
                status: components["schemas"]["AccountStatus"];
            } | null;
            primaryDomain: string | null;
            products: {
                key: components["schemas"]["ProductKey"];
                name: string;
            }[];
            status: components["schemas"]["OrganizationStatus"];
        };
        AdminOrganizationDetailsResponse: {
            data: components["schemas"]["AdminOrganizationDetails"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        AdminOrganizationList: {
            activeAccounts: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            id: string;
            name: string;
            primaryDomain: string | null;
            products: {
                key: components["schemas"]["ProductKey"];
                name: string;
            }[];
            status: components["schemas"]["OrganizationStatus"];
        }[];
        AdminOrganizationListResponse: {
            data: components["schemas"]["AdminOrganizationList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        AdminOrganizationRef: {
            /** Format: uuid */
            id: string;
            name: string;
        };
        AdminSupportAccessGrantList: {
            emergency: {
                approvedBy: string;
                requestedBy: string;
            } | null;
            /** Format: date-time */
            expiresAt: string;
            grantedBy: {
                /** Format: uuid */
                accountId: string;
                name: string | null;
            } | null;
            /** Format: uuid */
            id: string;
            kind: components["schemas"]["SupportAccessKind"];
            organization: components["schemas"]["AdminOrganizationRef"];
            products: {
                key: components["schemas"]["ProductKey"];
                name: string;
            }[];
            reason: string | null;
            revokedAt: string | null;
            revokedBy: {
                /** Format: uuid */
                accountId: string;
                name: string | null;
            } | null;
            revokedByOperator: string | null;
            /** Format: date-time */
            startsAt: string;
            status: components["schemas"]["SupportAccessStatus"];
        }[];
        AdminSupportAccessGrantListResponse: {
            data: components["schemas"]["AdminSupportAccessGrantList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        ApiErrorBody: {
            code: components["schemas"]["ErrorCode"];
            details: components["schemas"]["ApiErrorDetail"][];
            message: string;
        };
        ApiErrorDetail: {
            field?: string;
            message: string;
        };
        ApiErrorResponse: {
            data: null;
            error: components["schemas"]["ApiErrorBody"];
            meta: components["schemas"]["ApiMeta"];
        };
        ApiListMeta: {
            nextCursor: string | null;
            requestId: string;
        };
        ApiMeta: {
            requestId: string;
        };
        CreateEmergencyAccessRequest: {
            durationHours: number;
            products: components["schemas"]["ProductKey"][];
            reason: string;
        };
        CreateSupportAccessEntry: {
            product: components["schemas"]["ProductKey"];
        };
        /** @enum {string} */
        DomainStatus: "PENDING" | "VERIFIED" | "FAILED" | "REVOKED";
        EmergencyAccessRequest: {
            /** Format: date-time */
            createdAt: string;
            decidedAt: string | null;
            decidedBy: components["schemas"]["OperatorRef"] | null;
            durationHours: number;
            /** Format: date-time */
            expiresAt: string;
            grantId: string | null;
            /** Format: uuid */
            id: string;
            organization: components["schemas"]["AdminOrganizationRef"];
            products: {
                key: components["schemas"]["ProductKey"];
                name: string;
            }[];
            reason: string;
            requestedBy: components["schemas"]["OperatorRef"];
            status: components["schemas"]["EmergencyAccessStatus"];
        };
        EmergencyAccessRequestList: components["schemas"]["EmergencyAccessRequest"][];
        EmergencyAccessRequestListResponse: {
            data: components["schemas"]["EmergencyAccessRequestList"];
            error: null;
            meta: components["schemas"]["ApiListMeta"];
        };
        EmergencyAccessRequestResponse: {
            data: components["schemas"]["EmergencyAccessRequest"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        EmergencyAccessStatus: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
        /** @enum {string} */
        ErrorCode: "UNAUTHENTICATED" | "PERMISSION_DENIED" | "NOT_FOUND" | "VALIDATION_FAILED" | "RATE_LIMITED" | "CONFLICT" | "EMAIL_DOMAIN_NOT_ALLOWED" | "ORGANIZATION_EXISTS" | "ORGANIZATION_NOT_ACTIVE" | "ACCOUNT_DEACTIVATED" | "APP_ACCESS_REQUIRED" | "INTERNAL_ERROR";
        OperatorRef: {
            name: string;
            /** Format: uuid */
            operatorId: string;
        };
        /** @enum {string} */
        OrganizationStatus: "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED" | "OFFBOARDING" | "DELETED";
        OwnerMfaReset: {
            /** Format: uuid */
            accountId: string;
            removedPasskeys: number;
            removedTotp: boolean;
            revokedSessions: number;
        };
        OwnerMfaResetResponse: {
            data: components["schemas"]["OwnerMfaReset"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        ProductKey: string;
        ResetOwnerMfa: {
            identityCheck: string;
            /** Format: uuid */
            ownerAccountId: string;
        };
        SupportAccessEntry: {
            /** Format: date-time */
            accessExpiresAt: string;
            /** Format: uuid */
            id: string;
            ticket: string;
            /** Format: date-time */
            ticketExpiresAt: string;
        };
        SupportAccessEntryResponse: {
            data: components["schemas"]["SupportAccessEntry"];
            error: null;
            meta: components["schemas"]["ApiMeta"];
        };
        /** @enum {string} */
        SupportAccessKind: "CONSENT" | "EMERGENCY";
        /** @enum {string} */
        SupportAccessStatus: "ACTIVE" | "REVOKED" | "EXPIRED";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listEmergencyAccessRequests: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Tylko prośby, które czekają na decyzję. */
                pending?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona próśb o dostęp awaryjny. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmergencyAccessRequestListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listOrganizations: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
                /** @description Fragment nazwy albo domeny firmy (1–100 znaków). */
                search?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona firm. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrganizationListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    getOrganization: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Szczegóły firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrganizationDetailsResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createEmergencyAccessRequest: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Klucze aplikacji, czas dostępu w pełnych godzinach i powód. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateEmergencyAccessRequest"];
            };
        };
        responses: {
            /** @description Prośba, która czeka na decyzję. */
            201: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmergencyAccessRequestResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    approveEmergencyAccessRequest: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Identyfikator prośby o dostęp awaryjny (UUID v7). */
                requestId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Zatwierdzona prośba z identyfikatorem dostępu. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmergencyAccessRequestResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak uprawnień (PERMISSION_DENIED). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    rejectEmergencyAccessRequest: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
                /** @description Identyfikator prośby o dostęp awaryjny (UUID v7). */
                requestId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Odrzucona prośba. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmergencyAccessRequestResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    resetOwnerMfa: {
        parameters: {
            query?: never;
            header?: {
                /** @description Opcjonalny klucz powtórzenia (1–255 drukowalnych znaków ASCII, ważny 24 godziny). Powtórzone żądanie z tym samym kluczem i treścią zwraca zapisaną odpowiedź z nagłówkiem `Idempotency-Replayed: true` bez ponownego wykonania operacji; ten sam klucz z inną treścią zwraca `409 CONFLICT`. */
                "Idempotency-Key"?: string;
            };
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Konto Ownera, którego tożsamość sprawdzono, i sposób sprawdzenia. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetOwnerMfa"];
            };
        };
        responses: {
            /** @description Co usunął reset. */
            200: {
                headers: {
                    /** @description Ustawiany na `true`, gdy odpowiedź została odtworzona z zapisanego wyniku dla przekazanego nagłówka `Idempotency-Key`. */
                    "Idempotency-Replayed"?: "true";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnerMfaResetResponse"];
                };
            };
            /** @description Nieprawidłowe żądanie (VALIDATION_FAILED). */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listOrganizationSupportAccess: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path: {
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona zgód firmy. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSupportAccessGrantListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    endSupportAccess: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator zgody na dostęp serwisowy (UUID v7). */
                grantId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Dostęp zakończony. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    createSupportAccessEntry: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description Identyfikator zgody na dostęp serwisowy (UUID v7). */
                grantId: string;
                /** @description Identyfikator firmy (UUID v7). */
                organizationId: string;
            };
            cookie?: never;
        };
        /** @description Klucz aplikacji. */
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateSupportAccessEntry"];
            };
        };
        responses: {
            /** @description Jednorazowy bilet i koniec dostępu. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupportAccessEntryResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Nie znaleziono zasobu (NOT_FOUND). */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Konflikt stanu zasobu (CONFLICT). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
    listActiveSupportAccess: {
        parameters: {
            query?: {
                /** @description Nieprzezroczysty kursor następnej strony z pola `meta.nextCursor`. */
                cursor?: string;
                /** @description Liczba elementów na stronie (1–100, domyślnie 50). */
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Strona działających zgód. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSupportAccessGrantListResponse"];
                };
            };
            /** @description Brak albo nieważny token dostępu albo wyłączone konto (UNAUTHENTICATED). */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Błędne dane wejściowe (VALIDATION_FAILED). */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
            /** @description Wewnętrzny błąd serwera (INTERNAL_ERROR). */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiErrorResponse"];
                };
            };
        };
    };
}
