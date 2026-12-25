import { WUXING_PALETTE } from "../engine/constants.js";
import type {
  ApplyElementStatusConfig,
  CharacterElementalBonuses,
  ElementReactionConfig,
  ElementReactionEffectType,
  ElementReactionRule,
  ElementType,
  ReactionModifierConfig,
  WuXingElement,
} from "../engine/types/schemas.js";

export type CounterRelation = "counter" | "resisted" | "neutral";

export interface ActiveElementMark {
  element: WuXingElement;
  stacks: number;
  remainingMs: number;
}

export interface ActiveDotBurn {
  reactionId: string;
  damagePerTick: number;
  tickIntervalMs: number;
  tickAccumulatorMs: number;
  remainingMs: number;
  color: string;
}

export interface TargetElementState {
  activeMark: ActiveElementMark | null;
  reactionCooldowns: Map<string, number>;
  activeDots: ActiveDotBurn[];
  slowMultiplier: number;
  slowRemainingMs: number;
}

export interface ActiveHazardZone {
  id: string;
  reactionId: string;
  x: number;
  y: number;
  radiusPx: number;
  damagePerTick: number;
  tickIntervalMs: number;
  tickAccumulatorMs: number;
  remainingMs: number;
  color: string;
}

export interface ShieldHitInput {
  element: WuXingElement;
  currentHp: number;
  counterBreakMultiplier?: number;
  staggerOnBreakMs?: number;
}

export interface ElementalDamageInput {
  baseDamage: number;
  attackElement: ElementType;
  targetElement: ElementType;
  attackerBonuses?: CharacterElementalBonuses;
  statDamageMultiplier?: number;
  shield?: ShieldHitInput | null;
}

export interface ElementalDamageResult {
  rawDamage: number;
  shieldRelation: CounterRelation | null;
  shieldDamage: number;
  remainingShieldHp: number;
  shieldBroken: boolean;
  staggerOnBreakMs: number;
  bodyRelation: CounterRelation;
  bodyMultiplier: number;
  bodyDamage: number;
}

export interface TriggeredReactionOutput {
  rule: ElementReactionRule;
  reactionId: string;
  name: string;
  effectType: ElementReactionEffectType;
  elements: [WuXingElement, WuXingElement];
  reactionDamage: number;
  areaRadiusPx: number;
  durationMs: number;
  tickIntervalMs: number;
  slowMultiplier: number;
  knockbackPxPerSec: number;
  armorGrantAmount: number;
  healHalfHearts: number;
  hitstopMs: number;
  vfxSpriteId: string;
  color: string;
}

export interface ElementStatusProcessResult {
  action:
    | "none"
    | "applied"
    | "refreshed"
    | "reacted"
    | "replaced_on_cooldown"
    | "replaced_no_rule";
  reaction: TriggeredReactionOutput | null;
}

export function createTargetElementState(): TargetElementState {
  return {
    activeMark: null,
    reactionCooldowns: new Map<string, number>(),
    activeDots: [],
    slowMultiplier: 1,
    slowRemainingMs: 0,
  };
}

function makeElementPairKey(a: WuXingElement, b: WuXingElement): string {
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

/**
 * Fully data-driven WuXing counter & dual-element reaction engine.
 * Reads all counter relationships, multipliers, shield break bonuses, and
 * reaction rules exclusively from `ElementReactionConfig` (`element-reaction.schema.json`).
 */
export class ElementReactionEngine {
  public readonly config: ElementReactionConfig;
  private readonly reactionByPair = new Map<string, ElementReactionRule>();

  constructor(config: ElementReactionConfig) {
    this.config = config;
    for (const rule of config.reactions) {
      const [e1, e2] = rule.triggerElements;
      this.reactionByPair.set(makeElementPairKey(e1, e2), rule);
    }
  }

  public resolveCounterRelation(
    atkElem: ElementType,
    defElem: ElementType,
  ): CounterRelation {
    if (atkElem === "none" || defElem === "none" || atkElem === defElem) {
      return "neutral";
    }
    if (this.config.counterMatrix[atkElem] === defElem) {
      return "counter";
    }
    if (this.config.counterMatrix[defElem] === atkElem) {
      return "resisted";
    }
    return "neutral";
  }

  public findReactionRule(
    a: WuXingElement,
    b: WuXingElement,
  ): ElementReactionRule | null {
    if (a === b) {
      return null;
    }
    return this.reactionByPair.get(makeElementPairKey(a, b)) ?? null;
  }

  /**
   * Implements docs/architecture.md §4.2 deterministic damage & shield pipeline.
   */
  public computeElementalDamage(
    input: ElementalDamageInput,
  ): ElementalDamageResult {
    const elemBonus =
      input.attackElement !== "none"
        ? (input.attackerBonuses?.damageBonusByElement?.[input.attackElement] ?? 0)
        : 0;
    const rawDamage =
      Math.max(0, input.baseDamage) *
      (1 + elemBonus) *
      (input.statDamageMultiplier ?? 1);

    let shieldRelation: CounterRelation | null = null;
    let shieldDamage = 0;
    let remainingShieldHp = input.shield?.currentHp ?? 0;
    let shieldBroken = false;
    let staggerOnBreakMs = 0;
    let remainingRawForBody = rawDamage;

    if (input.shield && input.shield.currentHp > 0 && rawDamage > 0) {
      shieldRelation = this.resolveCounterRelation(
        input.attackElement,
        input.shield.element,
      );

      let shieldMult = 1;
      if (shieldRelation === "counter") {
        const breakMult =
          (input.shield.counterBreakMultiplier ?? this.config.shieldBreakBonus) +
          (input.attackerBonuses?.shieldBreakBonus ?? 0);
        shieldMult = this.config.counterMultiplier * breakMult;
      } else if (shieldRelation === "resisted") {
        shieldMult = this.config.resistedMultiplier;
      }

      const potentialShieldDmg = rawDamage * shieldMult;
      if (potentialShieldDmg < input.shield.currentHp) {
        shieldDamage = potentialShieldDmg;
        remainingShieldHp = input.shield.currentHp - potentialShieldDmg;
        remainingRawForBody = 0;
      } else {
        shieldDamage = input.shield.currentHp;
        remainingShieldHp = 0;
        shieldBroken = true;
        staggerOnBreakMs = input.shield.staggerOnBreakMs ?? 800;
        const usedFraction =
          input.shield.currentHp / Math.max(1e-6, potentialShieldDmg);
        remainingRawForBody = rawDamage * Math.max(0, 1 - usedFraction);
      }
    }

    const bodyRelation = this.resolveCounterRelation(
      input.attackElement,
      input.targetElement,
    );
    let bodyMultiplier = 1;
    if (bodyRelation === "counter") {
      bodyMultiplier =
        this.config.counterMultiplier +
        (input.attackerBonuses?.counterMultiplierBonus ?? 0);
    } else if (bodyRelation === "resisted") {
      bodyMultiplier = this.config.resistedMultiplier;
    }

    const bodyDamage = remainingRawForBody * bodyMultiplier;

    return {
      rawDamage,
      shieldRelation,
      shieldDamage,
      remainingShieldHp,
      shieldBroken,
      staggerOnBreakMs,
      bodyRelation,
      bodyMultiplier,
      bodyDamage,
    };
  }

  /**
   * Implements docs/architecture.md §4.3 element mark attachment, refresh,
   * dual-element reaction trigger, mark consumption, and internal cooldowns.
   */
  public processElementStatus(params: {
    targetState: TargetElementState;
    incoming: ApplyElementStatusConfig | null | undefined;
    triggerDamage: number;
    attackerBonuses?: CharacterElementalBonuses;
    reactionModifiers?: readonly ReactionModifierConfig[];
  }): ElementStatusProcessResult {
    const { targetState, incoming } = params;
    if (!incoming) {
      return { action: "none", reaction: null };
    }

    const durationMs =
      incoming.durationMs || this.config.defaultMarkDurationMs || 4000;
    const stacks = Math.max(1, incoming.stacks);

    // Case A: No existing mark -> attach new mark
    if (!targetState.activeMark) {
      targetState.activeMark = {
        element: incoming.element,
        stacks,
        remainingMs: durationMs,
      };
      return { action: "applied", reaction: null };
    }

    // Case A2: Same element -> stack & refresh remaining duration
    if (targetState.activeMark.element === incoming.element) {
      targetState.activeMark.stacks += stacks;
      targetState.activeMark.remainingMs = Math.max(
        targetState.activeMark.remainingMs,
        durationMs,
      );
      return { action: "refreshed", reaction: null };
    }

    // Case B: Different element -> look up unordered pair in reaction table
    const existingElem = targetState.activeMark.element;
    const rule = this.findReactionRule(existingElem, incoming.element);

    if (!rule) {
      // Unmapped pair: replace old mark predictably so combos never get stuck
      targetState.activeMark = {
        element: incoming.element,
        stacks,
        remainingMs: durationMs,
      };
      return { action: "replaced_no_rule", reaction: null };
    }

    const cooldownRemaining = targetState.reactionCooldowns.get(rule.id) ?? 0;
    if (cooldownRemaining > 0) {
      // On internal cooldown: overwrite mark with incoming element without re-triggering
      targetState.activeMark = {
        element: incoming.element,
        stacks,
        remainingMs: durationMs,
      };
      return { action: "replaced_on_cooldown", reaction: null };
    }

    // Reaction triggered! Consume active mark and start internal cooldown.
    targetState.activeMark = null;
    const internalCd =
      rule.internalCooldownMs ?? this.config.reactionInternalCooldownMs ?? 250;
    if (internalCd > 0) {
      targetState.reactionCooldowns.set(rule.id, internalCd);
    }

    // Merge attacker reaction modifiers
    let damageMultAdd = 0;
    let radiusBonus = 0;
    let durationBonus = 0;
    for (const mod of params.reactionModifiers ?? []) {
      if (mod.reactionId === "all" || mod.reactionId === rule.id) {
        damageMultAdd += mod.damageMultiplierAdd ?? 0;
        radiusBonus += mod.areaRadiusBonusPx ?? 0;
        durationBonus += mod.durationBonusMs ?? 0;
      }
    }

    const effectiveMult = Math.max(0, rule.damageMultiplier + damageMultAdd);
    const reactionDamageBonus = params.attackerBonuses?.reactionDamageBonus ?? 0;
    const reactionDamage =
      Math.max(0, params.triggerDamage) *
      effectiveMult *
      (1 + reactionDamageBonus);

    const output: TriggeredReactionOutput = {
      rule,
      reactionId: rule.id,
      name: rule.name,
      effectType: rule.effectType,
      elements: [existingElem, incoming.element],
      reactionDamage,
      areaRadiusPx: Math.max(0, rule.areaRadiusPx + radiusBonus),
      durationMs: Math.max(0, rule.durationMs + durationBonus),
      tickIntervalMs: rule.tickIntervalMs ?? 500,
      slowMultiplier: rule.slowMultiplier ?? 1,
      knockbackPxPerSec: rule.knockbackPxPerSec ?? 0,
      armorGrantAmount: rule.armorGrantAmount ?? 0,
      healHalfHearts: rule.healHalfHearts ?? 0,
      hitstopMs: rule.hitstopMs ?? 0,
      vfxSpriteId: rule.vfxSpriteId,
      color: rule.color ?? WUXING_PALETTE[incoming.element].outline,
    };

    return { action: "reacted", reaction: output };
  }

  /**
   * Deterministic per-tick update for a target's mark, cooldowns, DoT burns, and slow.
   * Returns total DoT damage ticked during this step.
   */
  public tickTargetState(state: TargetElementState, dtMs: number): number {
    if (state.activeMark) {
      state.activeMark.remainingMs -= dtMs;
      if (state.activeMark.remainingMs <= 0) {
        state.activeMark = null;
      }
    }

    for (const [rid, cd] of state.reactionCooldowns.entries()) {
      const next = cd - dtMs;
      if (next <= 0) {
        state.reactionCooldowns.delete(rid);
      } else {
        state.reactionCooldowns.set(rid, next);
      }
    }

    if (state.slowRemainingMs > 0) {
      state.slowRemainingMs -= dtMs;
      if (state.slowRemainingMs <= 0) {
        state.slowRemainingMs = 0;
        state.slowMultiplier = 1;
      }
    }

    let dotDamageTotal = 0;
    for (let i = state.activeDots.length - 1; i >= 0; i--) {
      const dot = state.activeDots[i]!;
      dot.remainingMs -= dtMs;
      dot.tickAccumulatorMs += dtMs;
      while (dot.tickAccumulatorMs >= dot.tickIntervalMs) {
        dot.tickAccumulatorMs -= dot.tickIntervalMs;
        dotDamageTotal += dot.damagePerTick;
      }
      if (dot.remainingMs <= 0) {
        state.activeDots.splice(i, 1);
      }
    }

    return dotDamageTotal;
  }

  public applyDotBurn(
    state: TargetElementState,
    reaction: TriggeredReactionOutput,
  ): void {
    const tickInterval = Math.max(50, reaction.tickIntervalMs);
    const totalTicks = Math.max(1, Math.floor(reaction.durationMs / tickInterval));
    const damagePerTick = reaction.reactionDamage / totalTicks;

    // Refresh existing burn of same reactionId or push new
    const existing = state.activeDots.find(
      (d) => d.reactionId === reaction.reactionId,
    );
    if (existing) {
      existing.remainingMs = Math.max(existing.remainingMs, reaction.durationMs);
      existing.damagePerTick = Math.max(existing.damagePerTick, damagePerTick);
      return;
    }

    state.activeDots.push({
      reactionId: reaction.reactionId,
      damagePerTick,
      tickIntervalMs: tickInterval,
      tickAccumulatorMs: 0,
      remainingMs: reaction.durationMs,
      color: reaction.color,
    });
  }

  public applySlow(
    state: TargetElementState,
    slowMultiplier: number,
    durationMs: number,
  ): void {
    if (durationMs <= 0 || slowMultiplier >= 1) {
      return;
    }
    state.slowMultiplier = Math.min(state.slowMultiplier, Math.max(0, slowMultiplier));
    state.slowRemainingMs = Math.max(state.slowRemainingMs, durationMs);
  }
}
