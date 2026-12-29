import type {
  ElementType,
  EnemyConfig,
  RoomTemplateConfig,
} from "../engine/types/schemas.js";
import type {
  TrainingDpsSnapshot,
  TrainingWeaponOption,
} from "../ui/contract.js";

export const TRAINING_DPS_WINDOW_MS = 3000;

export const TRAINING_DUMMY_ELEMENT_ORDER: readonly ElementType[] = [
  "none",
  "metal",
  "wood",
  "water",
  "fire",
  "earth",
];

interface DamageSample {
  readonly timestampMs: number;
  readonly damage: number;
}

export function createTrainingArenaRoomTemplate(): RoomTemplateConfig {
  const grid = [
    "#############",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    "#############",
  ];
  return {
    schemaVersion: "1.1.0",
    id: "room_training_arena",
    name: "宗门演武场 · 星辰靶台",
    roomType: "start",
    tileSizePx: 24,
    widthTiles: 13,
    heightTiles: 11,
    doors: [{ direction: "north", tileX: 6, tileY: 0, widthTiles: 2, canBeSecret: false }],
    grid,
    props: [],
    waves: [],
    difficultyTier: 1,
    tags: ["training"],
  };
}

export function createTrainingDummyEnemyConfig(element: ElementType = "none"): EnemyConfig {
  return {
    schemaVersion: "1.1.0",
    id: "enemy_training_dummy",
    name: "五行星辰木桩",
    description: "宗门演武场不死木桩，可切换五行与再生护盾，用于实测克制破盾、双元素反应与 DPS。",
    element,
    elementalShield:
      element !== "none"
        ? {
            element,
            maxShieldHp: 80,
            counterBreakMultiplier: 2.0,
            regenDelayMs: 3500,
            staggerOnBreakMs: 900,
          }
        : null,
    role: "grunt",
    isBoss: false,
    spriteId: "spr_enemy_wood_puppet",
    hitbox: {
      widthPx: 22,
      heightPx: 24,
    },
    stats: {
      maxHp: 100000,
      moveSpeedPxPerSec: 0,
      contactDamage: 0,
      knockbackResistance: 1,
      preferredRangePx: 0,
      aggroRangePx: 0,
    },
    telegraphMs: 0,
    attackPatterns: [],
    lootTable: {
      coinMin: 0,
      coinMax: 0,
      drops: [],
    },
  };
}

/**
 * Deterministic 3-second sliding-window DPS tracker for the Sect Training Range (`RunMode = 'training'`).
 */
export class TrainingDpsTracker {
  private readonly samples: DamageSample[] = [];
  private clockMs = 0;
  private currentDpsValue = 0;
  private peakDpsValue = 0;
  private lastHitDamageValue = 0;
  private totalDamageValue = 0;
  private dummyElementState: ElementType = "none";

  public get currentDps(): number {
    return this.currentDpsValue;
  }

  public get peakDps(): number {
    return this.peakDpsValue;
  }

  public get lastHitDamage(): number {
    return this.lastHitDamageValue;
  }

  public get totalDamage(): number {
    return this.totalDamageValue;
  }

  public get dummyElement(): ElementType {
    return this.dummyElementState;
  }

  public reset(): void {
    this.samples.length = 0;
    this.currentDpsValue = 0;
    this.peakDpsValue = 0;
    this.lastHitDamageValue = 0;
    this.totalDamageValue = 0;
  }

  public setDummyElement(element: ElementType): ElementType {
    this.dummyElementState = element;
    return this.dummyElementState;
  }

  public cycleDummyElement(): ElementType {
    const idx = TRAINING_DUMMY_ELEMENT_ORDER.indexOf(this.dummyElementState);
    const nextIdx = (idx + 1) % TRAINING_DUMMY_ELEMENT_ORDER.length;
    this.dummyElementState = TRAINING_DUMMY_ELEMENT_ORDER[nextIdx]!;
    return this.dummyElementState;
  }

  public recordDamage(damage: number): number {
    if (!Number.isFinite(damage) || damage <= 0) {
      return this.currentDpsValue;
    }
    this.samples.push({ timestampMs: this.clockMs, damage });
    this.lastHitDamageValue = Math.round(damage * 10) / 10;
    this.totalDamageValue = Math.round((this.totalDamageValue + damage) * 10) / 10;
    this.recomputeDps();
    return this.currentDpsValue;
  }

  public step(dtMs: number): void {
    if (dtMs <= 0) {
      return;
    }
    this.clockMs += dtMs;
    this.recomputeDps();
  }

  public toSnapshot(
    availableWeapons: ReadonlyArray<TrainingWeaponOption>,
  ): TrainingDpsSnapshot {
    return {
      currentDps: this.currentDpsValue,
      peakDps: this.peakDpsValue,
      lastHitDamage: this.lastHitDamageValue,
      totalDamage: this.totalDamageValue,
      dummyElement: this.dummyElementState,
      availableWeapons,
    };
  }

  private recomputeDps(): void {
    const cutoff = this.clockMs - TRAINING_DPS_WINDOW_MS;
    while (this.samples.length > 0 && this.samples[0]!.timestampMs < cutoff) {
      this.samples.shift();
    }

    if (this.samples.length === 0) {
      this.currentDpsValue = 0;
      return;
    }

    let windowSum = 0;
    for (let i = 0; i < this.samples.length; i++) {
      windowSum += this.samples[i]!.damage;
    }

    const rawDps = windowSum / (TRAINING_DPS_WINDOW_MS / 1000);
    this.currentDpsValue = Math.round(rawDps * 10) / 10;
    if (this.currentDpsValue > this.peakDpsValue) {
      this.peakDpsValue = this.currentDpsValue;
    }
  }
}
