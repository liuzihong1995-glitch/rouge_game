import type {
  ItemConfig,
  SynergyConfig,
  SynergyRuleConfig,
  WeaponConfig,
  WuXingElement,
} from "../engine/types/schemas.js";
import type { SynergyBadgeSnapshot } from "../ui/contract.js";

export interface BonusElementMarkEffect {
  readonly element: WuXingElement;
  readonly durationMs: number;
}

export interface AggregatedSynergyEffects {
  damageMultiplier: number;
  fireRateMultiplier: number;
  reloadTimeMultiplier: number;
  projectilePierceBonus: number;
  projectileBounceBonus: number;
  bonusElementMarks: BonusElementMarkEffect[];
  activeCooldownReductionRatio: number;
  reactionDamageBonus: number;
  shieldBreakBonus: number;
  blankRadiusBonusPx: number;
  blankDamage: number;
  extraBlankOnFloorStart: number;
  dodgeCooldownReductionRatio: number;
  armorOnRoomClearChance: number;
  curseDelta: number;
}

export interface SynergyEvaluationResult {
  readonly activeRules: readonly SynergyRuleConfig[];
  readonly newlyActivated: readonly SynergyRuleConfig[];
  readonly effects: AggregatedSynergyEffects;
}

export function createNeutralSynergyEffects(): AggregatedSynergyEffects {
  return {
    damageMultiplier: 1,
    fireRateMultiplier: 1,
    reloadTimeMultiplier: 1,
    projectilePierceBonus: 0,
    projectileBounceBonus: 0,
    bonusElementMarks: [],
    activeCooldownReductionRatio: 0,
    reactionDamageBonus: 0,
    shieldBreakBonus: 0,
    blankRadiusBonusPx: 0,
    blankDamage: 0,
    extraBlankOnFloorStart: 0,
    dodgeCooldownReductionRatio: 0,
    armorOnRoomClearChance: 0,
    curseDelta: 0,
  };
}

/**
 * Data-driven Cultivation Artifact & Treasure Synergy Engine (`docs/schemas/synergy.schema.json`).
 * Evaluates owned weapons, passive/relic items, and active items against all rules,
 * aggregates combat/cooldown/blank/curse modifiers, detects newly activated synergies
 * for banner notification, and exports read-only `SynergyBadgeSnapshot[]` for HUD.
 */
export class SynergyEngine {
  private readonly rules: readonly SynergyRuleConfig[];
  private activeIds = new Set<string>();
  private activeRulesList: SynergyRuleConfig[] = [];
  private cachedEffects: AggregatedSynergyEffects = createNeutralSynergyEffects();

  constructor(config?: SynergyConfig | null) {
    this.rules = config?.synergies ?? [];
  }

  public get activeRules(): readonly SynergyRuleConfig[] {
    return this.activeRulesList;
  }

  public get effects(): AggregatedSynergyEffects {
    return this.cachedEffects;
  }

  public reset(): void {
    this.activeIds.clear();
    this.activeRulesList = [];
    this.cachedEffects = createNeutralSynergyEffects();
  }

  public recalculate(input: {
    weapons: readonly WeaponConfig[];
    passiveItems: readonly ItemConfig[];
    activeItems: readonly ItemConfig[];
  }): SynergyEvaluationResult {
    const ownedWeaponIds = new Set<string>(input.weapons.map((w) => w.id));
    const ownedItemIds = new Set<string>();
    for (const item of input.passiveItems) {
      ownedItemIds.add(item.id);
    }
    for (const item of input.activeItems) {
      ownedItemIds.add(item.id);
    }

    // Collect distinct owned entities (weapons + unique items) with their synergy tags
    const entityTagSets: Array<Set<string>> = [];
    const seenEntityIds = new Set<string>();
    for (const w of input.weapons) {
      if (seenEntityIds.has(w.id)) continue;
      seenEntityIds.add(w.id);
      entityTagSets.push(new Set(w.synergyTags ?? []));
    }
    for (const it of [...input.passiveItems, ...input.activeItems]) {
      if (seenEntityIds.has(it.id)) continue;
      seenEntityIds.add(it.id);
      entityTagSets.push(new Set(it.synergyTags ?? []));
    }

    const nextActive: SynergyRuleConfig[] = [];
    const newlyActivated: SynergyRuleConfig[] = [];
    const nextActiveIds = new Set<string>();

    for (const rule of this.rules) {
      if (!this.matchesRule(rule, ownedWeaponIds, ownedItemIds, entityTagSets)) {
        continue;
      }
      nextActive.push(rule);
      nextActiveIds.add(rule.id);
      if (!this.activeIds.has(rule.id)) {
        newlyActivated.push(rule);
      }
    }

    this.activeIds = nextActiveIds;
    this.activeRulesList = nextActive;
    this.cachedEffects = this.aggregateEffects(nextActive);

    return {
      activeRules: this.activeRulesList,
      newlyActivated,
      effects: this.cachedEffects,
    };
  }

  public toBadges(): SynergyBadgeSnapshot[] {
    return this.activeRulesList.map((rule) => ({
      id: rule.id,
      name: rule.name,
      description: rule.description,
      elements: [...rule.elements],
    }));
  }

  private matchesRule(
    rule: SynergyRuleConfig,
    ownedWeaponIds: ReadonlySet<string>,
    ownedItemIds: ReadonlySet<string>,
    entityTagSets: readonly ReadonlySet<string>[],
  ): boolean {
    const reqWeapons = rule.requiredWeaponIds ?? [];
    const reqItems = rule.requiredItemIds ?? [];
    const reqTags = rule.requiredTags ?? [];

    if (reqWeapons.length === 0 && reqItems.length === 0 && reqTags.length === 0) {
      return false;
    }

    for (const wid of reqWeapons) {
      if (!ownedWeaponIds.has(wid)) {
        return false;
      }
    }

    for (const iid of reqItems) {
      if (!ownedItemIds.has(iid)) {
        return false;
      }
    }

    if (reqTags.length > 0) {
      const minNeeded = Math.max(1, rule.minMatchingTags ?? 2);
      let matchingEntityCount = 0;
      const matchedDistinctTags = new Set<string>();

      for (const tagSet of entityTagSets) {
        let entityMatched = false;
        for (const tag of reqTags) {
          if (tagSet.has(tag)) {
            entityMatched = true;
            matchedDistinctTags.add(tag);
          }
        }
        if (entityMatched) {
          matchingEntityCount += 1;
        }
      }

      const satisfiedByEntities = matchingEntityCount >= minNeeded;
      const satisfiedByMultiTags =
        reqTags.length >= minNeeded && matchedDistinctTags.size >= minNeeded;

      if (!satisfiedByEntities && !satisfiedByMultiTags) {
        return false;
      }
    }

    return true;
  }

  private aggregateEffects(rules: readonly SynergyRuleConfig[]): AggregatedSynergyEffects {
    const acc = createNeutralSynergyEffects();
    const seenMarks = new Map<WuXingElement, number>();

    for (const rule of rules) {
      const eff = rule.effects;
      if (typeof eff.damageMultiplier === "number" && eff.damageMultiplier > 0) {
        acc.damageMultiplier *= eff.damageMultiplier;
      }
      if (typeof eff.fireRateMultiplier === "number" && eff.fireRateMultiplier > 0) {
        acc.fireRateMultiplier *= eff.fireRateMultiplier;
      }
      if (typeof eff.reloadTimeMultiplier === "number" && eff.reloadTimeMultiplier > 0) {
        acc.reloadTimeMultiplier *= eff.reloadTimeMultiplier;
      }
      if (typeof eff.projectilePierceBonus === "number") {
        acc.projectilePierceBonus += Math.max(0, Math.floor(eff.projectilePierceBonus));
      }
      if (typeof eff.projectileBounceBonus === "number") {
        acc.projectileBounceBonus += Math.max(0, Math.floor(eff.projectileBounceBonus));
      }
      if (eff.bonusElementMark) {
        const dur = Math.max(200, eff.bonusElementMarkDurationMs ?? 3000);
        const prev = seenMarks.get(eff.bonusElementMark) ?? 0;
        seenMarks.set(eff.bonusElementMark, Math.max(prev, dur));
      }
      if (typeof eff.activeCooldownReductionRatio === "number") {
        acc.activeCooldownReductionRatio = Math.min(
          0.85,
          acc.activeCooldownReductionRatio + Math.max(0, eff.activeCooldownReductionRatio),
        );
      }
      if (typeof eff.reactionDamageBonus === "number") {
        acc.reactionDamageBonus += Math.max(0, eff.reactionDamageBonus);
      }
      if (typeof eff.shieldBreakBonus === "number") {
        acc.shieldBreakBonus += Math.max(0, eff.shieldBreakBonus);
      }
      if (typeof eff.blankRadiusBonusPx === "number") {
        acc.blankRadiusBonusPx += Math.max(0, eff.blankRadiusBonusPx);
      }
      if (typeof eff.blankDamage === "number") {
        acc.blankDamage += Math.max(0, eff.blankDamage);
      }
      if (typeof eff.extraBlankOnFloorStart === "number") {
        acc.extraBlankOnFloorStart += Math.max(0, Math.floor(eff.extraBlankOnFloorStart));
      }
      if (typeof eff.dodgeCooldownReductionRatio === "number") {
        acc.dodgeCooldownReductionRatio = Math.min(
          0.75,
          acc.dodgeCooldownReductionRatio + Math.max(0, eff.dodgeCooldownReductionRatio),
        );
      }
      if (typeof eff.armorOnRoomClearChance === "number") {
        acc.armorOnRoomClearChance = Math.min(
          1,
          acc.armorOnRoomClearChance + Math.max(0, eff.armorOnRoomClearChance),
        );
      }
      if (typeof eff.curseDelta === "number") {
        acc.curseDelta += eff.curseDelta;
      }
    }

    for (const [element, durationMs] of seenMarks.entries()) {
      acc.bonusElementMarks.push({ element, durationMs });
    }

    return acc;
  }
}
