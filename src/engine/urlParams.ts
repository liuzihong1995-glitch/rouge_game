import type { RunMode } from "../ui/contract.js";

export interface ParsedGameUrlParams {
  readonly seed: number | string;
  readonly allWeapons: boolean;
  readonly debug: boolean;
  readonly skipHub: boolean;
  readonly floorNumber: number;
  readonly startExp: number;
  readonly runMode: RunMode;
  readonly debugForge: boolean;
  readonly debugEncounter: boolean;
}

/**
 * Parses browser query parameters for quick launch & QA debugging:
 * - `?floor=4&skipHub=1` -> directly enters Secret Floor 4「太初混沌渊」(`runMode = 'standard'`)
 * - `?mode=endless&floor=4&skipHub=1` -> directly enters Endless Demon Tower Floor 4 (Double Boss)
 */
export function parseGameUrlParams(
  search: string,
  defaultSeed: number | string = Date.now() & 0x7fffffff,
): ParsedGameUrlParams {
  const params = new URLSearchParams(search);
  const seedParam = params.get("seed");
  let seed: number | string = defaultSeed;
  if (seedParam && seedParam.trim().length > 0) {
    const numeric = Number(seedParam);
    seed = Number.isFinite(numeric) ? numeric : seedParam.trim();
  }
  const rawFloor = Number.parseInt(params.get("floor") ?? "1", 10);
  const floorNumber = Number.isFinite(rawFloor) && rawFloor >= 1 ? rawFloor : 1;
  const rawExp = Number.parseInt(params.get("exp") ?? "0", 10);
  const startExp = Number.isFinite(rawExp) && rawExp > 0 ? rawExp : 0;
  const rawMode = params.get("mode")?.trim().toLowerCase();
  const runMode: RunMode =
    rawMode === "endless" || rawMode === "daily" || rawMode === "training"
      ? rawMode
      : "standard";

  return {
    seed,
    allWeapons: params.get("allWeapons") === "1",
    debug: params.get("debug") === "1",
    skipHub: params.get("skipHub") === "1",
    floorNumber,
    startExp,
    runMode,
    debugForge: params.get("forge") === "1",
    debugEncounter: params.get("encounter") === "1",
  };
}
