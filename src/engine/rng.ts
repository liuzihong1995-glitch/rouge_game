/**
 * Deterministic seeded PRNG (Mulberry32) for reproducible floor generation,
 * Boss pattern selection, loot drops, and automated Vitest simulation tests.
 */
export interface SeededRng {
  readonly seed: number;
  /** Returns a float in [0, 1). */
  next(): number;
  /** Returns an integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Picks one item uniformly from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Returns a shuffled copy of `items`. */
  shuffle<T>(items: readonly T[]): T[];
  /** Picks one item proportionally to positive weights. */
  weightedPick<T>(items: readonly T[], weightOf: (item: T) => number): T;
}

export function hashSeed(seed: number | string): number {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 0x9e3779b9;
  }
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export function createSeededRng(seed: number | string = 1): SeededRng {
  const initialSeed = hashSeed(seed);
  let state = initialSeed;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    seed: initialSeed,
    next,
    int(min: number, max: number): number {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      if (lo >= hi) {
        return lo;
      }
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error("Cannot pick from an empty array");
      }
      return items[Math.floor(next() * items.length)]!;
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i]!;
        copy[i] = copy[j]!;
        copy[j] = tmp;
      }
      return copy;
    },
    weightedPick<T>(items: readonly T[], weightOf: (item: T) => number): T {
      if (items.length === 0) {
        throw new Error("Cannot weightedPick from an empty array");
      }
      let total = 0;
      const weights = items.map((item) => {
        const w = Math.max(0, weightOf(item));
        total += w;
        return w;
      });
      if (total <= 0) {
        return items[Math.floor(next() * items.length)]!;
      }
      let roll = next() * total;
      for (let i = 0; i < items.length; i++) {
        roll -= weights[i]!;
        if (roll <= 0) {
          return items[i]!;
        }
      }
      return items[items.length - 1]!;
    },
  };
}
