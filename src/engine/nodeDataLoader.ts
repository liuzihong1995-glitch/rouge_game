import fs from "node:fs";
import path from "node:path";
import {
  assembleGameDataBundle,
  createFallbackGameDataBundle,
  type GameDataBundle,
} from "./dataLoader.js";

function collectJsonFiles(rootDir: string, currentDir: string = rootDir): string[] {
  const results: string[] = [];
  if (!fs.existsSync(currentDir)) {
    return results;
  }
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsonFiles(rootDir, full));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Node / Vitest filesystem loader reading real `data/` directory directly
 * without coupling browser bundles to `node:fs`.
 */
export function loadGameDataFromDirectory(dataDir: string): GameDataBundle {
  if (!fs.existsSync(dataDir)) {
    return createFallbackGameDataBundle([
      `[DataLoader] Directory "${dataDir}" not found; using fallback defaults.`,
    ]);
  }

  const files = collectJsonFiles(dataDir);
  if (files.length === 0) {
    return createFallbackGameDataBundle([
      `[DataLoader] Directory "${dataDir}" has no JSON files; using fallback defaults.`,
    ]);
  }

  const warnings: string[] = [];
  const entries: Array<{ relPath: string; data: unknown }> = [];

  for (const fullPath of files) {
    const relPath = path.relative(dataDir, fullPath).split(path.sep).join("/");
    try {
      const raw = fs.readFileSync(fullPath, "utf-8");
      entries.push({ relPath, data: JSON.parse(raw) as unknown });
    } catch (err) {
      warnings.push(
        `[DataLoader] Failed parsing "${relPath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return assembleGameDataBundle(entries, "fs", warnings);
}
