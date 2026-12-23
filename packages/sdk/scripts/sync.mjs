#!/usr/bin/env node
/**
 * Downloads the latest `openapi/core-api.json` and `openapi/core-admin-api.json` from MonoriseCore (`dev` or
 * `prod` branch), saves them to `packages/sdk/openapi/`, and regenerates both clients.
 *
 * Usage:
 *   pnpm --filter @monorise-team/sdk sync
 *   pnpm --filter @monorise-team/sdk sync -- --ref prod
 */
import { writeFile } from "node:fs/promises";
import { APIS, writeGeneratedFiles } from "./generate-lib.mjs";

const ALLOWED_REFS = new Set(["dev", "prod"]);

function parseRef(argv) {
  let ref = "dev";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") {
      continue;
    }
    if (arg === "--ref") {
      const value = argv[i + 1];
      if (!value) {
        throw new Error("Missing value for --ref (expected dev or prod)");
      }
      ref = value;
      i += 1;
    } else if (arg.startsWith("--ref=")) {
      ref = arg.slice("--ref=".length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!ALLOWED_REFS.has(ref)) {
    throw new Error(`Invalid --ref "${ref}": expected "dev" or "prod"`);
  }
  return ref;
}

async function download(ref, api) {
  const url = `https://raw.githubusercontent.com/Monorise-Team/MonoriseCore/${ref}/openapi/${api.fileName}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Failed to fetch Core OpenAPI document from ${url} (HTTP ${response.status})`);
  }

  const rawText = await response.text();
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (cause) {
    throw new Error(`Downloaded Core OpenAPI document from ${url} is not valid JSON`, { cause });
  }
  if (!parsed || typeof parsed !== "object" || typeof parsed.openapi !== "string" || typeof parsed.paths !== "object") {
    throw new Error(`Downloaded document from ${url} does not look like an OpenAPI specification`);
  }
  return rawText;
}

const ref = parseRef(process.argv.slice(2));
// Both documents first, so a failed download never leaves the clients on different versions of Core
const documents = await Promise.all(APIS.map((api) => download(ref, api)));
for (const [index, api] of APIS.entries()) {
  await writeFile(api.openApiPath, documents[index], "utf8");
  const files = await writeGeneratedFiles({ api });
  console.log(`Synced openapi/${api.fileName} from MonoriseCore@${ref} and generated ${files.join(", ")}.`);
}
