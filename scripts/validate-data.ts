import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_DATA_DIR,
  DEFAULT_SCHEMAS_DIR,
  validateDataDirectory,
} from "./data-validator.js";

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

export function runCli(): number {
  const dataDir = parseArg("--data-dir")
    ? path.resolve(parseArg("--data-dir")!)
    : DEFAULT_DATA_DIR;
  const schemasDir = parseArg("--schemas-dir")
    ? path.resolve(parseArg("--schemas-dir")!)
    : DEFAULT_SCHEMAS_DIR;

  const result = validateDataDirectory({ dataDir, schemasDir });

  console.log(`[validate:data] Loaded ${result.schemasLoaded.length} schemas: ${result.schemasLoaded.join(", ")}`);

  if (result.skippedEmpty) {
    console.log(`[validate:data] ${result.message}`);
    return 0;
  }

  for (const warning of result.warnings) {
    console.warn(`[validate:data] WARN  [${warning.code}] ${warning.filePath}: ${warning.message}`);
  }

  for (const error of result.errors) {
    console.error(`[validate:data] ERROR [${error.code}] ${error.filePath}: ${error.message}`);
  }

  console.log(`[validate:data] ${result.message}`);
  return result.ok ? 0 : 1;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  process.exit(runCli());
}
