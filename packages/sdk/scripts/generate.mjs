#!/usr/bin/env node
/**
 * Generates TypeScript types and the operation tables in `src/generated/` and `src/admin/generated/` from the
 * committed copies in `openapi/` (no network access).
 *
 * Usage:
 *   node scripts/generate.mjs          write generated files
 *   node scripts/generate.mjs --check  exit with code 1 if generated files are out of date
 */
import { APIS, checkGeneratedFiles, writeGeneratedFiles } from "./generate-lib.mjs";

const args = new Set(process.argv.slice(2));
const checkOnly = args.has("--check");

for (const arg of args) {
  if (arg !== "--check") {
    console.error(`Unknown argument: ${arg}`);
    process.exit(1);
  }
}

for (const api of APIS) {
  if (checkOnly) {
    const result = await checkGeneratedFiles({ api });
    if (!result.ok) {
      console.error(
        `Generated SDK files are out of date with openapi/${api.fileName}:\n- ${result.mismatches.join("\n- ")}\nRun: pnpm --filter @monorise-team/sdk generate`,
      );
      process.exit(1);
    }
    console.log(`Generated SDK files are up to date with openapi/${api.fileName}.`);
  } else {
    const files = await writeGeneratedFiles({ api });
    console.log(`Generated ${files.join(", ")} from openapi/${api.fileName}.`);
  }
}
