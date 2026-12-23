import { createHash, randomUUID } from "node:crypto";
import { uuidv7 } from "@monorise-team/events";
import { decodeJwt, SignJWT } from "jose";
import type { TestIssuer } from "./issuer.js";

/**
 * Logowanie operatora w trybie wsparcia w atrapie Core (ADR-0119). Odwzorowuje `apps/auth/src/server/support.ts`:
 * zgodę sprawdza przy każdym wydaniu i odświeżeniu tokenu, a tokeny dostaje tylko klient produktu z biletu.
 */

/** Wejście operatora do aplikacji: w Core powstaje z biletu, w atrapie od razu użyte. */
export interface FakeSupportEntry {
  /** `sub` tokenów i `actorAccountId` wpisów w dzienniku. */
  readonly id: string;
  readonly organizationId: string;
  readonly grantId: string;
  readonly product: string;
  readonly operatorId: string;
  readonly enteredAt: string;
}

export interface SupportSignInContext {
  now(): Date;
  issuer(): TestIssuer;
  /** Koniec działającej zgody dla tego wejścia albo `null`, gdy zgoda, dostęp firmy lub produkt już nie działa. */
  accessUntil(entry: FakeSupportEntry): Date | null;
  /** Klucz produktu zarejestrowanego klienta OAuth. */
  productOfClient(clientId: string): string | undefined;
}

interface AuthorizationCode {
  readonly entryId: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly challenge: string;
  readonly nonce: string | null;
  readonly resources: readonly string[];
  readonly scope: string;
}

type RefreshGrant = Omit<AuthorizationCode, "redirectUri" | "challenge">;

const TOKEN_TTL_SECONDS = 300;
const SIGN_IN_WINDOW_MS = 5 * 60_000;

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const invalidGrant = (description?: string) =>
  json(400, { error: "invalid_grant", ...(description ? { error_description: description } : {}) });

export function createSupportSignIn(context: SupportSignInContext) {
  const entries = new Map<string, FakeSupportEntry>();
  const codes = new Map<string, AuthorizationCode>();
  const refreshTokens = new Map<string, RefreshGrant>();

  function enter(input: { organizationId: string; grantId: string; product: string; operatorId?: string | undefined }) {
    const entry: FakeSupportEntry = {
      id: uuidv7(),
      organizationId: input.organizationId,
      grantId: input.grantId,
      product: input.product,
      operatorId: input.operatorId ?? uuidv7(),
      enteredAt: context.now().toISOString(),
    };
    if (context.accessUntil(entry) === null) {
      throw new Error("Zgoda na dostęp serwisowy nie działa albo nie obejmuje tej aplikacji");
    }
    entries.set(entry.id, entry);
    return entry;
  }

  /** Udaje przeglądarkę operatora na stronie logowania: z adresu logowania produktu robi adres powrotu z kodem. */
  function approve(entryId: string, authorizeUrl: string): string {
    const query = new URL(authorizeUrl).searchParams;
    const redirectUri = query.get("redirect_uri") ?? "";
    const code = `kod-${randomUUID()}`;
    codes.set(code, {
      entryId,
      clientId: query.get("client_id") ?? "",
      redirectUri,
      challenge: query.get("code_challenge") ?? "",
      nonce: query.get("nonce"),
      resources: query.getAll("resource"),
      scope: query.get("scope") ?? "",
    });
    const back = new URL(redirectUri);
    back.searchParams.set("code", code);
    back.searchParams.set("state", query.get("state") ?? "");
    back.searchParams.set("iss", context.issuer().issuer);
    return back.toString();
  }

  async function issue(grant: RefreshGrant, resource: string, firstSignIn: boolean): Promise<Response> {
    const entry = entries.get(grant.entryId);
    const now = context.now();
    const until = entry ? context.accessUntil(entry) : null;
    const inTime = !firstSignIn || (entry && now.getTime() - Date.parse(entry.enteredAt) <= SIGN_IN_WINDOW_MS);
    if (!entry || until === null || !inTime || context.productOfClient(grant.clientId) !== entry.product) {
      return invalidGrant("support_access_ended");
    }
    if (!grant.resources.includes(resource)) return json(400, { error: "invalid_target" });

    const issuer = context.issuer();
    const issuedAt = Math.floor(now.getTime() / 1000);
    const refreshToken = `odswiezanie-${randomUUID()}`;
    refreshTokens.set(refreshToken, grant);
    return json(200, {
      access_token: await issuer.signSupportToken({
        entryId: entry.id,
        organizationId: entry.organizationId,
        grantId: entry.grantId,
        operatorId: entry.operatorId,
        accessUntil: until,
        audience: [resource, `${issuer.issuer}/api/auth/oauth2/userinfo`],
        clientId: grant.clientId,
        scope: grant.scope,
        now,
      }),
      token_type: "Bearer",
      expires_in: TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: grant.scope,
      id_token: await new SignJWT(grant.nonce === null ? {} : { nonce: grant.nonce })
        .setProtectedHeader({ alg: "EdDSA", kid: issuer.kid, typ: "JWT" })
        .setIssuer(issuer.issuer)
        .setSubject(entry.id)
        .setAudience(grant.clientId)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + TOKEN_TTL_SECONDS)
        .sign(issuer.privateKey),
    });
  }

  /** `authorization_code` i `refresh_token` (jednorazowy, jak w Core po oknie ponownego użycia). */
  async function token(form: URLSearchParams, clientId: string): Promise<Response> {
    if (form.get("grant_type") === "authorization_code") {
      const key = form.get("code") ?? "";
      const code = codes.get(key);
      codes.delete(key);
      const challenge = createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      if (
        !code ||
        code.clientId !== clientId ||
        code.redirectUri !== form.get("redirect_uri") ||
        code.challenge !== challenge
      ) {
        return invalidGrant();
      }
      return issue(code, form.get("resource") ?? code.resources[0] ?? "", true);
    }
    const key = form.get("refresh_token") ?? "";
    const grant = refreshTokens.get(key);
    if (!grant || grant.clientId !== clientId) return invalidGrant();
    refreshTokens.delete(key);
    return issue(grant, form.get("resource") ?? grant.resources[0] ?? "", false);
  }

  function revoke(form: URLSearchParams): Response {
    refreshTokens.delete(form.get("token") ?? "");
    return new Response(null, { status: 200 });
  }

  /** Profil osoby wsparcia; atrapa nie sprawdza tu podpisu, bo produkt robi to przed zapytaniem o profil. */
  function userinfo(accessToken: string): Response {
    let subject: string | undefined;
    try {
      subject = decodeJwt(accessToken).sub;
    } catch {
      subject = undefined;
    }
    if (!subject || !entries.has(subject)) return json(401, { error: "invalid_token" });
    return json(200, {
      sub: subject,
      name: "Zespół Monorise",
      email: `${subject}@support.monorise.invalid`,
      email_verified: true,
    });
  }

  return {
    enter,
    approve,
    token,
    revoke,
    userinfo,
    find: (entryId: string) => entries.get(entryId),
    reset() {
      entries.clear();
      codes.clear();
      refreshTokens.clear();
    },
  };
}
