import type { OperationDefinition } from "../src/generated/operations.js";

export interface GeneratedApi {
  readonly fileName: string;
  readonly openApiPath: string;
  readonly generatedDir: string;
  readonly tableName: string;
  readonly idTypeName: string;
}

export declare const PACKAGE_ROOT: string;
export declare const CORE_API: GeneratedApi;
export declare const CORE_ADMIN_API: GeneratedApi;
export declare const APIS: readonly GeneratedApi[];

export declare function extractOperations(document: Record<string, unknown>): OperationDefinition[];

export declare function generateFromOpenApi(
  document: Record<string, unknown>,
  api?: GeneratedApi,
): Promise<Record<"openapi.ts" | "operations.ts", string>>;

export declare function readLocalOpenApiDocument(openApiPath?: string): Promise<Record<string, unknown>>;

export declare function writeGeneratedFiles(options?: { api?: GeneratedApi; generatedDir?: string }): Promise<string[]>;

export declare function checkGeneratedFiles(options?: {
  api?: GeneratedApi;
  generatedDir?: string;
}): Promise<{ ok: boolean; mismatches: string[] }>;
