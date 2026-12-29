import type {
  CultivationArtConfig,
  CultivationArtEntryConfig,
  CultivationRealmConfig,
  ElementType,
  WuXingElement,
} from "../engine/types/schemas.js";
import type {
  AcquiredCultivationArtSnapshot,
  BreakthroughStateSnapshot,
  CultivationArtChoiceSnapshot,
  CultivationProgressSnapshot,
} from "../ui/contract.js";
import type { RngFn } from "./weaponSystem.js";

export interface ElementScopedBonus {
  global: number;
  byElement: Record<WuXingElement, number>;
}

export interface CultivationEffectsAggregate {
  extraProjectiles: ElementScopedBonus;
  rollFrostCloneDamage: number;
  rollFrostCloneRadiusPx: number;
  rollFrostCloneDelayMs: number;
  rollFrostCloneCooldownMs: number;
  blankThunderDamage: number;
  blankThunderRadiusPx: number;
  counterMultiplierBonus: number;
  critAmmoRefundChance: number;
  critAmmoRefundCooldownMs: number;
  projectileBounceBonus: ElementScopedBonus;
  projectilePierceBonus: ElementScopedBonus;
  furnaceChainRadiusRatio: number;
  furnaceChainRadiusFlatPx: number;
  killArmorChance: number;
  killArmorCooldownMs: number;
  fireRateBonus: ElementScopedBonus;
  moveSpeedBonus: number;
  maxHpBonusTotal: number;
  reactionDamageBonus: number;
  damageMultiplierBonus: ElementScopedBonus;
  dodgeCooldownReduction: number;
}

export interface CultivationExpGainResult {
  readonly gainedExp: number;
  readonly totalExp: number;
  readonly enteredBreakthrough: boolean;
  readonly autoPromotedRealms: readonly CultivationRealmConfig[];
  readonly breakthrough: BreakthroughStateSnapshot | null;
}

export interface CultivationArtSelectResult {
  readonly ok: boolean;
  readonly reason?: "no_pending_breakthrough" | "invalid_choice";
  readonly selectedArt?: CultivationArtEntryConfig;
  readonly newStacks?: number;
  readonly promotedRealm?: CultivationRealmConfig;
  readonly immediateMaxHpBonus: number;
  readonly hasMoreBreakthroughs: boolean;
  readonly nextBreakthrough: BreakthroughStateSnapshot | null;
}

export interface ResolvedExpRules {
  readonly normalKillExp: number;
  readonly eliteKillExp: number;
  readonly bossKillExp: number;
  readonly roomClearExp: number;
}

function createZeroElementScoped(): ElementScopedBonus {
  return {
    global: 0,
    byElement: {
      metal: 0,
      wood: 0,
      water: 0,
      fire: 0,
      earth: 0,
    },
  };
}

function addElementScoped(
  target: ElementScopedBonus,
  value: number,
  filter?: ElementType,
): void {
  if (!filter || filter === "none") {
    target.global += value;
  } else {
    target.byElement[filter] += value;
  }
}

export function resolveElementScopedBonus(
  scoped: ElementScopedBonus,
  element: ElementType,
): number {
  if (element === "none") {
    return scoped.global;
  }
  return scoped.global + scoped.byElement[element];
}

export function createEmptyCultivationEffects(): CultivationEffectsAggregate {
  return {
    extraProjectiles: createZeroElementScoped(),
    rollFrostCloneDamage: 0,
    rollFrostCloneRadiusPx: 0,
    rollFrostCloneDelayMs: 350,
    rollFrostCloneCooldownMs: 0,
    blankThunderDamage: 0,
    blankThunderRadiusPx: 0,
    counterMultiplierBonus: 0,
    critAmmoRefundChance: 0,
    critAmmoRefundCooldownMs: 0,
    projectileBounceBonus: createZeroElementScoped(),
    projectilePierceBonus: createZeroElementScoped(),
    furnaceChainRadiusRatio: 0,
    furnaceChainRadiusFlatPx: 0,
    killArmorChance: 0,
    killArmorCooldownMs: 0,
    fireRateBonus: createZeroElementScoped(),
    moveSpeedBonus: 0,
    maxHpBonusTotal: 0,
    reactionDamageBonus: 0,
    damageMultiplierBonus: createZeroElementScoped(),
    dodgeCooldownReduction: 0,
  };
}

/**
 * Deterministic in-run Cultivation Realm & Breakthrough 3-Choose-1 Art Engine (V11-ENG-02):
 * - Tracks 5 frozen realms (炼气 -> 筑基 -> 金丹 -> 元婴 -> 化神) and EXP accumulation
 * - Triggers breakthrough pause when crossing realm thresholds (supporting queued multi-threshold jumps)
 * - Performs deterministic weighted unique sampling filtered by `minRealmLevel` and `maxStacks`
 * - Aggregates all 15 frozen `CultivationArtEffectType` combat/utility/survival modifiers
 */
export class CultivationSystem {
  public readonly config: CultivationArtConfig;
  public readonly realms: readonly CultivationRealmConfig[];
  public readonly expRules: ResolvedExpRules;

  private readonly artsById = new Map<string, CultivationArtEntryConfig>();
  private readonly rng: RngFn;
  private readonly choicesCount: number;

  private currentRealmIdx = 0;
  private currentExp = 0;
  private readonly stacksByArtId = new Map<string, number>();
  private readonly acquiredOrder: string[] = [];
  private pendingTargetRealmIdx: number | null = null;
  private pendingChoices: CultivationArtEntryConfig[] = [];
  private aggregatedEffects: CultivationEffectsAggregate = createEmptyCultivationEffects();

  constructor(config: CultivationArtConfig, rng: RngFn = Math.random) {
    this.config = config;
    this.rng = rng;
    this.choicesCount = Math.max(1, Math.min(5, config.choicesPerBreakthrough ?? 3));
    this.expRules = {
      normalKillExp: Math.max(1, config.expRules?.normalKillExp ?? 12),
      eliteKillExp: Math.max(1, config.expRules?.eliteKillExp ?? 28),
      bossKillExp: Math.max(1, config.expRules?.bossKillExp ?? 90),
      roomClearExp: Math.max(0, config.expRules?.roomClearExp ?? 15),
    };

    const sortedRealms = [...config.realms].sort((a, b) => a.level - b.level);
    if (sortedRealms.length === 0) {
      throw new Error("CultivationSystem requires at least one realm definition");
    }
    this.realms = sortedRealms;

    for (const art of config.arts) {
      this.artsById.set(art.id, art);
    }
  }

  public get exp(): number {
    return this.currentExp;
  }

  public get currentRealm(): CultivationRealmConfig {
    return this.realms[this.currentRealmIdx]!;
  }

  public get nextRealm(): CultivationRealmConfig | null {
    return this.realms[this.currentRealmIdx + 1] ?? null;
  }

  public get isMaxRealm(): boolean {
    return this.currentRealmIdx >= this.realms.length - 1;
  }

  public get hasPendingBreakthrough(): boolean {
    return this.pendingTargetRealmIdx !== null && this.pendingChoices.length > 0;
  }

  public get effects(): Readonly<CultivationEffectsAggregate> {
    return this.aggregatedEffects;
  }

  public getArtStacks(artId: string): number {
    return this.stacksByArtId.get(artId) ?? 0;
  }

  public getArtConfig(artId: string): CultivationArtEntryConfig | undefined {
    return this.artsById.get(artId);
  }

  public reset(): void {
    this.currentRealmIdx = 0;
    this.currentExp = 0;
    this.stacksByArtId.clear();
    this.acquiredOrder.length = 0;
    this.pendingTargetRealmIdx = null;
    this.pendingChoices = [];
    this.aggregatedEffects = createEmptyCultivationEffects();
  }

  /**
   * Adds cultivation EXP and opens a breakthrough selection if the next realm threshold is met.
   * If a breakthrough is already pending, EXP still accumulates so chained breakthroughs queue cleanly.
   */
  public addExp(amount: number): CultivationExpGainResult {
    const delta = Math.max(0, Math.floor(amount));
    this.currentExp += delta;

    const autoPromotedRealms: CultivationRealmConfig[] = [];
    let enteredBreakthrough = false;

    if (!this.hasPendingBreakthrough) {
      enteredBreakthrough = this.tryOpenNextBreakthrough(autoPromotedRealms);
    }

    return {
      gainedExp: delta,
      totalExp: this.currentExp,
      enteredBreakthrough,
      autoPromotedRealms,
      breakthrough: this.toBreakthroughSnapshot(),
    };
  }

  /**
   * Selects one of the pending breakthrough choices by `artId`, increments its stacks,
   * promotes the realm, recomputes effects, and queues any chained overflow breakthrough.
   */
  public selectArt(artId: string): CultivationArtSelectResult {
    if (this.pendingTargetRealmIdx === null || this.pendingChoices.length === 0) {
      return {
        ok: false,
        reason: "no_pending_breakthrough",
        immediateMaxHpBonus: 0,
        hasMoreBreakthroughs: false,
        nextBreakthrough: null,
      };
    }

    const chosen = this.pendingChoices.find((c) => c.id === artId);
    if (!chosen) {
      return {
        ok: false,
        reason: "invalid_choice",
        immediateMaxHpBonus: 0,
        hasMoreBreakthroughs: true,
        nextBreakthrough: this.toBreakthroughSnapshot(),
      };
    }

    const targetRealmIdx = this.pendingTargetRealmIdx;
    const promotedRealm = this.realms[targetRealmIdx]!;
    this.currentRealmIdx = targetRealmIdx;

    const prevStacks = this.stacksByArtId.get(chosen.id) ?? 0;
    const newStacks = Math.min(chosen.maxStacks, prevStacks + 1);
    this.stacksByArtId.set(chosen.id, newStacks);
    if (prevStacks === 0) {
      this.acquiredOrder.push(chosen.id);
    }

    // Immediate max_hp_bonus delta from this single stack acquisition
    let immediateMaxHpBonus = 0;
    for (const eff of chosen.effects) {
      if (eff.type === "max_hp_bonus") {
        immediateMaxHpBonus += Math.round(eff.value);
      }
    }

    this.pendingTargetRealmIdx = null;
    this.pendingChoices = [];
    this.recomputeEffects();

    // Support chained multi-threshold breakthroughs if overflow EXP already crosses the next realm
    const autoPromoted: CultivationRealmConfig[] = [];
    const hasMoreBreakthroughs = this.tryOpenNextBreakthrough(autoPromoted);

    return {
      ok: true,
      selectedArt: chosen,
      newStacks,
      promotedRealm,
      immediateMaxHpBonus,
      hasMoreBreakthroughs,
      nextBreakthrough: this.toBreakthroughSnapshot(),
    };
  }

  /**
   * Directly grants a cultivation art stack (for deterministic unit tests & debug tools)
   * without requiring a pending breakthrough prompt.
   */
  public grantArtDirectly(artId: string): { ok: boolean; immediateMaxHpBonus: number } {
    const art = this.artsById.get(artId);
    if (!art) {
      return { ok: false, immediateMaxHpBonus: 0 };
    }
    const prev = this.stacksByArtId.get(artId) ?? 0;
    if (prev >= art.maxStacks) {
      return { ok: false, immediateMaxHpBonus: 0 };
    }
    this.stacksByArtId.set(artId, prev + 1);
    if (prev === 0) {
      this.acquiredOrder.push(artId);
    }
    let immediateMaxHpBonus = 0;
    for (const eff of art.effects) {
      if (eff.type === "max_hp_bonus") {
        immediateMaxHpBonus += Math.round(eff.value);
      }
    }
    this.recomputeEffects();
    return { ok: true, immediateMaxHpBonus };
  }

  public toProgressSnapshot(): CultivationProgressSnapshot {
    const cur = this.currentRealm;
    const next = this.nextRealm;
    const acquiredArts: AcquiredCultivationArtSnapshot[] = [];

    for (const artId of this.acquiredOrder) {
      const stacks = this.stacksByArtId.get(artId) ?? 0;
      const cfg = this.artsById.get(artId);
      if (!cfg || stacks <= 0) continue;
      acquiredArts.push({
        id: cfg.id,
        name: cfg.name,
        element: cfg.element,
        stacks,
        spriteId: cfg.spriteId,
      });
    }

    return {
      realmId: cur.id,
      realmName: cur.name,
      level: cur.level,
      exp: this.currentExp,
      nextLevelExp: next ? next.expRequired : cur.expRequired,
      isMaxRealm: this.isMaxRealm,
      acquiredArts,
    };
  }

  public toBreakthroughSnapshot(): BreakthroughStateSnapshot | null {
    if (this.pendingTargetRealmIdx === null || this.pendingChoices.length === 0) {
      return null;
    }
    const target = this.realms[this.pendingTargetRealmIdx]!;
    const choices: CultivationArtChoiceSnapshot[] = this.pendingChoices.map((art) => ({
      id: art.id,
      name: art.name,
      description: art.description,
      rarity: art.rarity,
      element: art.element,
      spriteId: art.spriteId,
      currentStacks: this.stacksByArtId.get(art.id) ?? 0,
      maxStacks: art.maxStacks,
      tagLabel: art.tagLabel,
    }));

    return {
      targetRealmId: target.id,
      targetRealmName: target.name,
      level: target.level,
      choices,
    };
  }

  private tryOpenNextBreakthrough(autoPromotedOut: CultivationRealmConfig[]): boolean {
    while (this.currentRealmIdx + 1 < this.realms.length) {
      const nextIdx = this.currentRealmIdx + 1;
      const nextRealm = this.realms[nextIdx]!;
      if (this.currentExp < nextRealm.expRequired) {
        return false;
      }

      const sampled = this.sampleChoicesForRealm(nextRealm.level, this.choicesCount);
      if (sampled.length === 0) {
        // All eligible arts are at maxStacks: promote realm automatically and check next
        this.currentRealmIdx = nextIdx;
        autoPromotedOut.push(nextRealm);
        continue;
      }

      this.pendingTargetRealmIdx = nextIdx;
      this.pendingChoices = sampled;
      return true;
    }
    return false;
  }

  private sampleChoicesForRealm(
    targetRealmLevel: number,
    count: number,
  ): CultivationArtEntryConfig[] {
    const eligible = this.config.arts.filter((art) => {
      const stacks = this.stacksByArtId.get(art.id) ?? 0;
      return art.minRealmLevel <= targetRealmLevel && stacks < art.maxStacks;
    });

    if (eligible.length <= count) {
      return eligible;
    }

    const pool = [...eligible];
    const picked: CultivationArtEntryConfig[] = [];

    for (let i = 0; i < count && pool.length > 0; i++) {
      let totalWeight = 0;
      for (const art of pool) {
        totalWeight += Math.max(0.01, art.weight ?? 1);
      }
      let roll = this.rng() * totalWeight;
      let chosenIndex = pool.length - 1;
      for (let j = 0; j < pool.length; j++) {
        roll -= Math.max(0.01, pool[j]!.weight ?? 1);
        if (roll <= 0) {
          chosenIndex = j;
          break;
        }
      }
      picked.push(pool[chosenIndex]!);
      pool.splice(chosenIndex, 1);
    }

    return picked;
  }

  private recomputeEffects(): void {
    const acc = createEmptyCultivationEffects();

    for (const [artId, stacks] of this.stacksByArtId.entries()) {
      if (stacks <= 0) continue;
      const art = this.artsById.get(artId);
      if (!art) continue;

      for (const eff of art.effects) {
        const totalVal = eff.value * stacks;
        switch (eff.type) {
          case "extra_projectiles":
            addElementScoped(acc.extraProjectiles, Math.round(totalVal), eff.elementFilter);
            break;
          case "roll_frost_clone":
            acc.rollFrostCloneDamage += totalVal;
            acc.rollFrostCloneRadiusPx = Math.max(
              acc.rollFrostCloneRadiusPx,
              eff.radiusPx ?? 58,
            );
            if (eff.durationMs !== undefined && eff.durationMs > 0) {
              acc.rollFrostCloneDelayMs = eff.durationMs;
            }
            if (eff.cooldownMs !== undefined && eff.cooldownMs > 0) {
              acc.rollFrostCloneCooldownMs = Math.max(acc.rollFrostCloneCooldownMs, eff.cooldownMs);
            }
            break;
          case "blank_thunder_strike":
            acc.blankThunderDamage += totalVal;
            acc.blankThunderRadiusPx = Math.max(
              acc.blankThunderRadiusPx,
              eff.radiusPx ?? 400,
            );
            break;
          case "counter_multiplier_bonus":
            acc.counterMultiplierBonus += totalVal;
            break;
          case "crit_ammo_refund":
            acc.critAmmoRefundChance = Math.min(1, acc.critAmmoRefundChance + totalVal);
            if (eff.cooldownMs !== undefined && eff.cooldownMs > 0) {
              acc.critAmmoRefundCooldownMs = Math.max(acc.critAmmoRefundCooldownMs, eff.cooldownMs);
            }
            break;
          case "projectile_bounce_bonus":
            addElementScoped(acc.projectileBounceBonus, Math.round(totalVal), eff.elementFilter);
            break;
          case "projectile_pierce_bonus":
            addElementScoped(acc.projectilePierceBonus, Math.round(totalVal), eff.elementFilter);
            break;
          case "furnace_chain_radius":
            acc.furnaceChainRadiusRatio += totalVal;
            acc.furnaceChainRadiusFlatPx += (eff.radiusPx ?? 0) * stacks;
            break;
          case "kill_armor_chance":
            acc.killArmorChance = Math.min(1, acc.killArmorChance + totalVal);
            if (eff.cooldownMs !== undefined && eff.cooldownMs > 0) {
              acc.killArmorCooldownMs = Math.max(acc.killArmorCooldownMs, eff.cooldownMs);
            }
            break;
          case "fire_rate_bonus":
            addElementScoped(acc.fireRateBonus, totalVal, eff.elementFilter);
            break;
          case "move_speed_bonus":
            acc.moveSpeedBonus += totalVal;
            break;
          case "max_hp_bonus":
            acc.maxHpBonusTotal += Math.round(totalVal);
            break;
          case "reaction_damage_bonus":
            acc.reactionDamageBonus += totalVal;
            break;
          case "damage_multiplier_bonus":
            addElementScoped(acc.damageMultiplierBonus, totalVal, eff.elementFilter);
            break;
          case "dodge_cooldown_reduction":
            acc.dodgeCooldownReduction = Math.min(0.6, acc.dodgeCooldownReduction + totalVal);
            break;
        }
      }
    }

    this.aggregatedEffects = acc;
  }
}
