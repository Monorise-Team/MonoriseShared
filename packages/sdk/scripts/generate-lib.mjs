import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";

export const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Core API for people and products: `@monorise-team/sdk`. */
export const CORE_API = {
  fileName: "core-api.json",
  openApiPath: join(PACKAGE_ROOT, "openapi/core-api.json"),
  generatedDir: join(PACKAGE_ROOT, "src/generated"),
  tableName: "CORE_OPERATIONS",
  idTypeName: "CoreOperationId",
};

/** Core API for Monorise operators, a separate entry point: `@monorise-team/sdk/admin`. */
export const CORE_ADMIN_API = {
  fileName: "core-admin-api.json",
  openApiPath: join(PACKAGE_ROOT, "openapi/core-admin-api.json"),
  generatedDir: join(PACKAGE_ROOT, "src/admin/generated"),
  tableName: "CORE_ADMIN_OPERATIONS",
  idTypeName: "CoreAdminOperationId",
};

export const APIS = [CORE_API, CORE_ADMIN_API];

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

function generatedHeader(api) {
  return [
    "/* eslint-disable */",
    "/**",
    ` * Generated from packages/sdk/openapi/${api.fileName}. Do not edit by hand.`,
    " * Regenerate with: pnpm --filter @monorise-team/sdk generate",
    " * Sync from MonoriseCore: pnpm --filter @monorise-team/sdk sync",
    " */",
    "",
  ].join("\n");
}

function compareCodepoint(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function resolveLocalRef(document, value, seen = new Set()) {
  if (!value || typeof value !== "object" || typeof value.$ref !== "string") {
    return value;
  }
  const ref = value.$ref;
  if (!ref.startsWith("#/")) {
    throw new Error(`Unsupported external $ref in OpenAPI document: ${ref}`);
  }
  if (seen.has(ref)) {
    throw new Error(`Circular $ref detected in OpenAPI document: ${ref}`);
  }
  seen.add(ref);

  const segments = ref
    .slice(2)
    .split("/")
    .map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"));

  let current = document;
  for (const segment of segments) {
    if (!current || typeof current !== "object" || !(segment in current)) {
      throw new Error(`Unresolvable $ref in OpenAPI document: ${ref}`);
    }
    current = current[segment];
  }
  return resolveLocalRef(document, current, seen);
}

function isBearerSecurityScheme(document, schemeName) {
  const raw = document.components?.securitySchemes?.[schemeName];
  const scheme = resolveLocalRef(document, raw);
  if (!scheme || typeof scheme !== "object") {
    return false;
  }
  if (scheme.type === "http" && typeof scheme.scheme === "string" && scheme.scheme.toLowerCase() === "bearer") {
    return true;
  }
  // OAuth 2.0 / 2.1 (e.g. client_credentials `productOAuth`) and OpenID Connect also authenticate with Bearer tokens.
  return scheme.type === "oauth2" || scheme.type === "openIdConnect";
}

function operationRequiresAuth(document, operation) {
  const security = operation.security ?? document.security;
  if (!Array.isArray(security) || security.length === 0) {
    return false;
  }
  // An empty security requirement object (`{}`) means anonymous access is permitted.
  if (
    security.some(
      (requirement) => requirement && typeof requirement === "object" && Object.keys(requirement).length === 0,
    )
  ) {
    return false;
  }
  return security.some(
    (requirement) =>
      requirement &&
      typeof requirement === "object" &&
      Object.keys(requirement).some((schemeName) => isBearerSecurityScheme(document, schemeName)),
  );
}

function extractParameters(document, pathItem, operation) {
  const merged = new Map();
  for (const rawParam of [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]) {
    const param = resolveLocalRef(document, rawParam);
    if (!param || typeof param !== "object" || typeof param.name !== "string" || typeof param.in !== "string") {
      continue;
    }
    merged.set(`${param.in}:${param.name}`, param);
  }

  const pathParams = [];
  const queryParams = [];
  for (const param of merged.values()) {
    if (param.in === "path") {
      pathParams.push(param.name);
    } else if (param.in === "query") {
      queryParams.push(param.name);
    }
  }

  pathParams.sort(compareCodepoint);
  queryParams.sort(compareCodepoint);
  return { pathParams, queryParams };
}

function operationHasJsonBody(document, operation) {
  if (!operation.requestBody) {
    return false;
  }
  const body = resolveLocalRef(document, operation.requestBody);
  return Boolean(body && typeof body === "object" && body.content?.["application/json"]);
}

function collectSchemaProperties(document, rawSchema) {
  const schema = resolveLocalRef(document, rawSchema);
  if (!schema || typeof schema !== "object") {
    return null;
  }
  const properties = {};
  if (schema.properties && typeof schema.properties === "object") {
    Object.assign(properties, schema.properties);
  }
  if (Array.isArray(schema.allOf)) {
    for (const member of schema.allOf) {
      const memberProps = collectSchemaProperties(document, member);
      if (memberProps) {
        Object.assign(properties, memberProps);
      }
    }
  }
  return Object.keys(properties).length > 0 ? properties : null;
}

function getSuccessResponseSchema(document, operation) {
  const responses = operation.responses;
  if (!responses || typeof responses !== "object") {
    return null;
  }

  const successKeys = Object.keys(responses)
    .filter((status) => /^2\d\d$/.test(status))
    .sort(compareCodepoint);
  const preferredKey = successKeys.includes("200") ? "200" : successKeys[0];
  if (!preferredKey) {
    return null;
  }

  const response = resolveLocalRef(document, responses[preferredKey]);
  return response?.content?.["application/json"]?.schema ?? null;
}

function operationUsesEnvelope(document, operation) {
  const schema = getSuccessResponseSchema(document, operation);
  if (!schema) {
    return false;
  }

  const properties = collectSchemaProperties(document, schema);
  return Boolean(properties && "data" in properties && "meta" in properties && "error" in properties);
}

function operationIsPaginated(document, operation) {
  const schema = getSuccessResponseSchema(document, operation);
  if (!schema) {
    return false;
  }

  const properties = collectSchemaProperties(document, schema);
  if (!properties || !("data" in properties && "meta" in properties && "error" in properties)) {
    return false;
  }

  const metaProperties = collectSchemaProperties(document, properties.meta);
  if (!metaProperties || !("nextCursor" in metaProperties)) {
    return false;
  }

  const dataSchema = resolveLocalRef(document, properties.data);
  return Boolean(dataSchema && typeof dataSchema === "object" && dataSchema.type === "array");
}

function operationAllowsNoContent(document, operation) {
  const responses = operation.responses;
  if (!responses || typeof responses !== "object") {
    return false;
  }

  for (const status of Object.keys(responses)) {
    if (!/^2\d\d$/.test(status)) {
      continue;
    }
    if (status === "204") {
      return true;
    }
    const response = resolveLocalRef(document, responses[status]);
    if (!response || typeof response !== "object") {
      continue;
    }
    const content = response.content;
    if (!content || typeof content !== "object" || Object.keys(content).length === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts a deterministic, sorted list of operations from an OpenAPI 3.1 document.
 */
export function extractOperations(document) {
  if (!document || typeof document !== "object" || !document.paths || typeof document.paths !== "object") {
    throw new Error("Invalid OpenAPI document: missing paths object");
  }

  const operations = [];
  const seenIds = new Set();

  for (const path of Object.keys(document.paths).sort(compareCodepoint)) {
    const pathItem = resolveLocalRef(document, document.paths[path]);
    if (!pathItem || typeof pathItem !== "object") {
      continue;
    }

    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (!operation || typeof operation !== "object") {
        continue;
      }

      const operationId = operation.operationId;
      if (typeof operationId !== "string" || operationId.length === 0) {
        throw new Error(`Operation ${method.toUpperCase()} ${path} is missing an operationId`);
      }
      if (seenIds.has(operationId)) {
        throw new Error(`Duplicate operationId "${operationId}" in OpenAPI document`);
      }
      seenIds.add(operationId);

      const { pathParams, queryParams } = extractParameters(document, pathItem, operation);

      operations.push({
        operationId,
        method: method.toUpperCase(),
        path,
        pathParams,
        queryParams,
        hasBody: operationHasJsonBody(document, operation),
        requiresAuth: operationRequiresAuth(document, operation),
        enveloped: operationUsesEnvelope(document, operation),
        noContent: operationAllowsNoContent(document, operation),
        paginated: operationIsPaginated(document, operation),
      });
    }
  }

  operations.sort((a, b) => compareCodepoint(a.operationId, b.operationId));
  return operations;
}

/** Operation metadata types live once, in the main API's module; other tables import them. */
const OPERATION_TYPES = [
  'export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";',
  "",
  "export interface OperationDefinition {",
  "  readonly operationId: string;",
  "  readonly method: HttpMethod;",
  "  readonly path: string;",
  "  readonly pathParams: readonly string[];",
  "  readonly queryParams: readonly string[];",
  "  readonly hasBody: boolean;",
  "  readonly requiresAuth: boolean;",
  "  readonly enveloped: boolean;",
  "  readonly noContent: boolean;",
  "  readonly paginated: boolean;",
  "}",
];
const OPERATION_TYPES_IMPORT = ['import type { OperationDefinition } from "../../generated/operations.js";'];

function renderOperationsModule(operations, api) {
  const entries = operations.map((operation) => {
    const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(operation.operationId)
      ? operation.operationId
      : JSON.stringify(operation.operationId);
    const lines = [
      `  ${key}: {`,
      `    operationId: ${JSON.stringify(operation.operationId)},`,
      `    method: ${JSON.stringify(operation.method)},`,
      `    path: ${JSON.stringify(operation.path)},`,
      `    pathParams: ${JSON.stringify(operation.pathParams)},`,
      `    queryParams: ${JSON.stringify(operation.queryParams)},`,
      `    hasBody: ${operation.hasBody},`,
      `    requiresAuth: ${operation.requiresAuth},`,
      `    enveloped: ${operation.enveloped},`,
      `    noContent: ${operation.noContent},`,
      `    paginated: ${operation.paginated},`,
      `  },`,
    ];
    return lines.join("\n");
  });

  return [
    generatedHeader(api),
    ...(api === CORE_API ? OPERATION_TYPES : OPERATION_TYPES_IMPORT),
    "",
    `export const ${api.tableName} = {`,
    ...entries,
    "} as const satisfies Record<string, OperationDefinition>;",
    "",
    `export type ${api.idTypeName} = keyof typeof ${api.tableName};`,
    "",
  ].join("\n");
}

/**
 * Generates deterministic file contents for the API's generated directory from an OpenAPI document object.
 */
export async function generateFromOpenApi(document, api = CORE_API) {
  const ast = await openapiTS(document, { alphabetize: true });
  const openapiBody = astToString(ast).trimEnd();
  const openapiTs = `${generatedHeader(api)}${openapiBody}\n`;

  const operations = extractOperations(document);
  const operationsTs = renderOperationsModule(operations, api);

  return {
    "openapi.ts": openapiTs,
    "operations.ts": operationsTs,
  };
}

export async function readLocalOpenApiDocument(openApiPath = CORE_API.openApiPath) {
  const raw = await readFile(openApiPath, "utf8");
  return JSON.parse(raw);
}

/**
 * Writes generated files to `generatedDir`.
 */
export async function writeGeneratedFiles({ api = CORE_API, generatedDir = api.generatedDir } = {}) {
  const document = await readLocalOpenApiDocument(api.openApiPath);
  const expected = await generateFromOpenApi(document, api);
  await mkdir(generatedDir, { recursive: true });

  const fileNames = Object.keys(expected).sort(compareCodepoint);
  for (const name of fileNames) {
    await writeFile(join(generatedDir, name), expected[name], "utf8");
  }
  return fileNames;
}

/**
 * Verifies that `generatedDir` matches exactly what `generateFromOpenApi` produces from the API's committed OpenAPI document.
 */
export async function checkGeneratedFiles({ api = CORE_API, generatedDir = api.generatedDir } = {}) {
  const document = await readLocalOpenApiDocument(api.openApiPath);
  const expected = await generateFromOpenApi(document, api);
  const mismatches = [];

  let existingFiles;
  try {
    existingFiles = (await readdir(generatedDir)).sort(compareCodepoint);
  } catch {
    return {
      ok: false,
      mismatches: [`Missing generated directory: ${generatedDir}`],
    };
  }

  const expectedFiles = Object.keys(expected).sort(compareCodepoint);
  for (const name of existingFiles) {
    if (!expectedFiles.includes(name)) {
      mismatches.push(`Unexpected generated file: ${name}`);
    }
  }

  for (const name of expectedFiles) {
    const filePath = join(generatedDir, name);
    let actual;
    try {
      actual = await readFile(filePath, "utf8");
    } catch {
      mismatches.push(`Missing generated file: ${name}`);
      continue;
    }
    if (actual !== expected[name]) {
      mismatches.push(`Out-of-date generated file: ${name}`);
    }
  }

  return {
    ok: mismatches.length === 0,
    mismatches,
  };
}
