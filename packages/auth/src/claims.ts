import { z } from "zod";

/**
 * Pola tokenu dostępu wydanego przez MonoriseCore (ADR-0023). Uprawnień w tokenie nie ma: serwer pobiera je
 * z Core, a inny `authz_rev` oznacza, że trzeba je pobrać ponownie.
 *
 * W tokenach OAuth dla produktów `sid` dokłada sam serwer OAuth (znika, gdy sesja Core już nie istnieje),
 * a `amr` na razie nie występuje: biblioteka logowania w Core traktuje je jako pole zastrzeżone. Drugi składnik
 * logowania produkt poznaje po polu `mfa` (ADR-0117); token bez tego pola traktujemy jak `mfa: false`.
 */
export const AccessTokenClaims = z.object({
  iss: z.string(),
  sub: z.uuid(),
  aud: z.union([z.string(), z.array(z.string())]),
  org_id: z.uuid(),
  employee_id: z.uuid(),
  sid: z.string().optional(),
  amr: z.array(z.string()).default([]),
  /** Sesja przeszła drugi składnik: kod z aplikacji, kod zapasowy, klucz dostępu albo zaufane urządzenie. */
  mfa: z.boolean().default(false),
  authz_rev: z.number().int().nonnegative(),
  client_id: z.string().optional(),
  scope: z.string().optional(),
  iat: z.number(),
  exp: z.number(),
});
export type AccessTokenClaims = z.infer<typeof AccessTokenClaims>;

/**
 * Pola tokenu wsparcia (ADR-0119): operator Monorise ogląda dane firmy za zgodą Ownera. Zamiast pracownika
 * (`employee_id`) token ma numer zgody, jej koniec i operatora, a `sub` to identyfikator wejścia, nie konto.
 */
export const SupportTokenClaims = AccessTokenClaims.omit({ employee_id: true }).extend({
  employee_id: z.undefined().optional(),
  support_grant_id: z.uuid(),
  /** Koniec zgody w sekundach od 1970, jak `exp`. */
  support_exp: z.number().int().positive(),
  /** Operator, który działa (RFC 8693). */
  act: z.object({ sub: z.uuid() }),
  mfa: z.literal(true),
  authz_rev: z.literal(0),
});
export type SupportTokenClaims = z.infer<typeof SupportTokenClaims>;

/**
 * Pola tokenu operatora Monorise z osobnego logowania (ADR-0025). Operator nie jest osobą z żadnej firmy, więc
 * token nie ma pól firmy, pracownika ani trybu wsparcia, a `azp` wskazuje MonoriseAdmin.
 */
export const OperatorTokenClaims = z.object({
  iss: z.string(),
  sub: z.uuid(),
  aud: z.union([z.string(), z.array(z.string())]),
  azp: z.string().min(1),
  operator_name: z.string().trim().min(1),
  org_id: z.never().optional(),
  employee_id: z.never().optional(),
  support_grant_id: z.never().optional(),
  support_exp: z.never().optional(),
  act: z.never().optional(),
  sid: z.string().optional(),
  scope: z.string().optional(),
  iat: z.number(),
  exp: z.number(),
});
export type OperatorTokenClaims = z.infer<typeof OperatorTokenClaims>;

/** Dostęp operatora Monorise za zgodą Ownera (ADR-0119): tylko odczyt, najdłużej do `expiresAt`. */
export interface SupportAccess {
  /** Zgoda Ownera, z której korzysta operator. */
  grantId: string;
  /** Operator w MonoriseAdmin; nie jest kontem w tej firmie. */
  operatorId: string;
  /** Koniec zgody; pokazuje go pasek trybu wsparcia. */
  expiresAt: Date;
}

/**
 * Kto wykonuje żądanie. Konto, firma i pracownik pochodzą zawsze z tokenu albo sesji, nigdy z treści
 * żądania, adresu ani formularza (ADR-0037).
 */
export interface AuthContext {
  /** Konto Monorise (`sub`), a w trybie wsparcia identyfikator wejścia operatora. */
  accountId: string;
  /** Firma (`org_id`): każde zapytanie o dane firmy idzie z tą wartością. */
  organizationId: string;
  /**
   * Pracownik powiązany z kontem (`employee_id`). W trybie wsparcia identyfikator wejścia operatora, więc nie
   * pasuje do żadnego pracownika firmy.
   */
  employeeId: string;
  /** Sesja logowania w Core (`sid`), jeśli jeszcze istnieje. */
  sessionId: string | null;
  /** Wersja uprawnień konta (`authz_rev`). */
  authzRevision: number;
  /** Metody logowania (`amr`), np. hasło i MFA; w tokenach OAuth na razie pusta lista. */
  methods: string[];
  /**
   * Czy sesja przeszła drugi składnik logowania (`mfa`, ADR-0117). Core sam wymusza MFA przy uprawnieniach,
   * które go wymagają, więc produkt może to sprawdzić tylko dodatkowo przy najbardziej wrażliwych operacjach.
   */
  mfa: boolean;
  /** Aplikacja, której wydano token (`client_id`). */
  clientId: string | null;
  /** Zakresy OAuth (`scope`). */
  scopes: string[];
  /** Koniec ważności tokenu. */
  expiresAt: Date;
  /** Tylko w trybie wsparcia (ADR-0119), w produktach z opcją `support` w `createWebAuth`. */
  support?: SupportAccess;
}

export function toAuthContext(claims: AccessTokenClaims): AuthContext {
  return {
    accountId: claims.sub,
    organizationId: claims.org_id,
    employeeId: claims.employee_id,
    sessionId: claims.sid ?? null,
    authzRevision: claims.authz_rev,
    methods: claims.amr,
    mfa: claims.mfa,
    clientId: claims.client_id ?? null,
    scopes: claims.scope ? claims.scope.split(" ").filter(Boolean) : [],
    expiresAt: new Date(claims.exp * 1000),
  };
}

export function toSupportContext(claims: SupportTokenClaims): AuthContext {
  return {
    ...toAuthContext({ ...claims, employee_id: claims.sub }),
    support: {
      grantId: claims.support_grant_id,
      operatorId: claims.act.sub,
      expiresAt: new Date(claims.support_exp * 1000),
    },
  };
}

/**
 * Kontekst sesji operatora wewnątrz biblioteki: bez firmy i pracownika, więc użyty przez pomyłkę nie pasuje do
 * żadnych danych. Na zewnątrz wychodzi tylko `Operator` z `operator.ts`.
 */
export interface OperatorContext extends AuthContext {
  operatorName: string;
}

export function toOperatorContext(claims: OperatorTokenClaims): OperatorContext {
  return {
    accountId: claims.sub,
    organizationId: "",
    employeeId: "",
    operatorName: claims.operator_name,
    sessionId: claims.sid ?? null,
    authzRevision: 0,
    methods: [],
    // Operator loguje się tylko kluczem dostępu z potwierdzeniem osoby
    mfa: true,
    clientId: claims.azp,
    scopes: claims.scope ? claims.scope.split(" ").filter(Boolean) : [],
    expiresAt: new Date(claims.exp * 1000),
  };
}
