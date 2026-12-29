import type {
  EncounterChoiceConfig,
  EncounterChoiceCostConfig,
  EncounterEntryConfig,
  EncounterEventConfig,
  EncounterOutcomeConfig,
  EncounterOutcomeEffectsConfig,
  HubNpcConfig,
} from "../engine/types/schemas.js";
import type {
  EncounterChoiceSnapshot,
  EncounterStateSnapshot,
} from "../ui/contract.js";
import type { RngFn } from "./weaponSystem.js";

export interface EncounterShrineRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly encounterId: string;
  used: boolean;
}

export interface EncounterPlayerState {
  readonly coins: number;
  readonly keys: number;
  readonly blanks: number;
  readonly halfHearts: number;
  readonly maxHalfHearts: number;
  readonly armor: number;
  readonly armorOnly: boolean;
  readonly curseLevel: number;
}

export interface EncounterChoiceAvailability {
  readonly available: boolean;
  readonly disabledReason?: string;
}

export interface ActiveEncounterSession {
  readonly shrine: EncounterShrineRuntime;
  readonly encounter: EncounterEntryConfig;
  resolved: boolean;
  outcomeText?: string;
  pendingAmbushCount: number;
  pendingExpDelta: number;
}

export interface EncounterResolutionResult {
  readonly ok: boolean;
  readonly reason?: "choice_not_found" | "unavailable";
  readonly disabledReason?: string;
  readonly choice?: EncounterChoiceConfig;
  readonly outcome?: EncounterOutcomeConfig;
  readonly cost?: EncounterChoiceCostConfig;
  readonly effects?: EncounterOutcomeEffectsConfig;
}

export function formatEncounterCostText(cost: EncounterChoiceCostConfig): string {
  const parts: string[] = [];
  if ((cost.coins ?? 0) > 0) parts.push(`消耗 ${cost.coins} 灵石`);
  if ((cost.keys ?? 0) > 0) parts.push(`消耗 ${cost.keys} 玉钥`);
  if ((cost.blanks ?? 0) > 0) parts.push(`消耗 ${cost.blanks} 破阵符`);
  if ((cost.maxHpHalfHearts ?? 0) > 0) {
    const hearts = (cost.maxHpHalfHearts ?? 0) / 2;
    parts.push(`扣 ${Number.isInteger(hearts) ? hearts : hearts.toFixed(1)} 心上限`);
  }
  if ((cost.hpHalfHearts ?? 0) > 0) {
    const hearts = (cost.hpHalfHearts ?? 0) / 2;
    parts.push(`扣 ${Number.isInteger(hearts) ? hearts : hearts.toFixed(1)} 心气血`);
  }
  if ((cost.armor ?? 0) > 0) parts.push(`消耗 ${cost.armor} 罡气`);
  if ((cost.curseGain ?? 0) > 0) parts.push(`心魔煞气 +${cost.curseGain}`);
  return parts.length > 0 ? parts.join(" · ") : "无代价";
}

export function formatEncounterRewardText(choice: EncounterChoiceConfig): string {
  if (choice.rewardText && choice.rewardText.trim().length > 0) {
    return choice.rewardText;
  }
  if (choice.outcomes.length > 1) {
    return "按天机权重随机结算吉凶";
  }
  const eff = choice.outcomes[0]?.effects;
  if (!eff || Object.keys(eff).length === 0) {
    return "平安离去";
  }
  const parts: string[] = [];
  if (eff.rescueNpcId) parts.push("解救宗门修士入驻大厅");
  if (eff.fullHeal) parts.push("回满气血");
  else if ((eff.healHalfHearts ?? 0) > 0) parts.push(`回血 +${(eff.healHalfHearts ?? 0) / 2} 心`);
  if ((eff.armorDelta ?? 0) > 0) parts.push(`罡气 +${eff.armorDelta}`);
  if ((eff.coinsDelta ?? 0) > 0) parts.push(`灵石 +${eff.coinsDelta}`);
  if ((eff.keysDelta ?? 0) > 0) parts.push(`玉钥 +${eff.keysDelta}`);
  if ((eff.blanksDelta ?? 0) > 0) parts.push(`破阵符 +${eff.blanksDelta}`);
  if (eff.cleanseAllCurse) parts.push("清空心魔煞气");
  else if ((eff.curseDelta ?? 0) < 0) parts.push(`净化煞气 ${eff.curseDelta}`);
  if ((eff.expDelta ?? 0) > 0) parts.push(`修为 +${eff.expDelta}`);
  if ((eff.daoEssenceDelta ?? 0) > 0) parts.push(`道源 +${eff.daoEssenceDelta}`);
  if ((eff.damageMultiplierBonus ?? 0) > 0) {
    parts.push(`全伤害 +${Math.round((eff.damageMultiplierBonus ?? 0) * 100)}%`);
  }
  if (eff.grantRandomItemRarity || eff.grantSpecificItemId) parts.push("获赠法宝");
  if (eff.grantRandomWeaponRarity || eff.grantSpecificWeaponId) parts.push("获赠法器");
  return parts.length > 0 ? parts.join(" · ") : "未知机缘";
}

/**
 * Pure, deterministic Encounter Choice Room & Sect NPC Rescue system (v1.2.0 Sprint 1).
 */
export class EncounterSystem {
  public readonly config: EncounterEventConfig;
  private readonly encounterById = new Map<string, EncounterEntryConfig>();
  private readonly npcById = new Map<string, HubNpcConfig>();
  private readonly triggeredIds = new Set<string>();
  private readonly rng: RngFn;

  constructor(config: EncounterEventConfig, rng: RngFn = Math.random) {
    this.config = config;
    this.rng = rng;
    for (const npc of config.hubNpcs) {
      this.npcById.set(npc.npcId, npc);
    }
    for (const enc of config.encounters) {
      this.encounterById.set(enc.id, enc);
    }
  }

  public reset(): void {
    this.triggeredIds.clear();
  }

  public getEncounterById(id: string): EncounterEntryConfig | undefined {
    return this.encounterById.get(id);
  }

  public getNpcById(npcId: string): HubNpcConfig | undefined {
    return this.npcById.get(npcId);
  }

  public markTriggered(encounterId: string): void {
    this.triggeredIds.add(encounterId);
  }

  public selectEncounterForRoom(params: {
    floorNumber: number;
    rescuedNpcIds: readonly string[];
    forceEncounterId?: string;
  }): EncounterEntryConfig | null {
    if (params.forceEncounterId) {
      const forced = this.encounterById.get(params.forceEncounterId);
      if (forced) {
        return forced;
      }
    }

    const rescuedSet = new Set(params.rescuedNpcIds);
    const eligible = this.config.encounters.filter((enc) => {
      if (enc.minFloor > params.floorNumber) {
        return false;
      }
      if ((enc.oncePerRun ?? true) && this.triggeredIds.has(enc.id)) {
        return false;
      }
      if (enc.onlyIfNpcNotRescued && enc.npcRescueId && rescuedSet.has(enc.npcRescueId)) {
        return false;
      }
      return true;
    });

    const pool =
      eligible.length > 0
        ? eligible
        : this.config.encounters.filter(
            (enc) => !(enc.onlyIfNpcNotRescued && enc.npcRescueId && rescuedSet.has(enc.npcRescueId)),
          );

    const finalPool = pool.length > 0 ? pool : this.config.encounters;
    if (finalPool.length === 0) {
      return null;
    }

    let totalWeight = 0;
    for (const enc of finalPool) {
      totalWeight += Math.max(0.05, enc.weight);
    }
    let roll = this.rng() * totalWeight;
    for (const enc of finalPool) {
      roll -= Math.max(0.05, enc.weight);
      if (roll <= 0) {
        return enc;
      }
    }
    return finalPool[finalPool.length - 1]!;
  }

  public evaluateChoiceAvailability(
    choice: EncounterChoiceConfig,
    player: EncounterPlayerState,
  ): EncounterChoiceAvailability {
    const cost = choice.cost;
    if ((cost.coins ?? 0) > player.coins) {
      return { available: false, disabledReason: "灵石不足" };
    }
    if ((cost.keys ?? 0) > player.keys) {
      return { available: false, disabledReason: "秘境玉钥不足" };
    }
    if ((cost.blanks ?? 0) > player.blanks) {
      return { available: false, disabledReason: "破阵符不足" };
    }
    if ((cost.armor ?? 0) > player.armor) {
      return { available: false, disabledReason: "护体罡气不足" };
    }
    if ((cost.hpHalfHearts ?? 0) > 0) {
      if (player.armorOnly) {
        const armorNeed = Math.max(1, Math.ceil((cost.hpHalfHearts ?? 0) / 2));
        if (player.armor <= armorNeed) {
          return { available: false, disabledReason: "护体罡气不足" };
        }
      } else if (player.halfHearts <= (cost.hpHalfHearts ?? 0)) {
        return { available: false, disabledReason: "当前气血不足" };
      }
    }
    if ((cost.maxHpHalfHearts ?? 0) > 0) {
      if (player.armorOnly) {
        const armorNeed = Math.max(1, Math.ceil((cost.maxHpHalfHearts ?? 0) / 2));
        if (player.armor <= armorNeed) {
          return { available: false, disabledReason: "护体罡气不足" };
        }
      } else if (player.maxHalfHearts - (cost.maxHpHalfHearts ?? 0) < 2) {
        return { available: false, disabledReason: "气血上限不足" };
      }
    }
    return { available: true };
  }

  public resolveChoice(
    encounter: EncounterEntryConfig,
    choiceId: string,
    player: EncounterPlayerState,
  ): EncounterResolutionResult {
    const choice = encounter.choices.find((c) => c.id === choiceId);
    if (!choice) {
      return { ok: false, reason: "choice_not_found" };
    }
    const avail = this.evaluateChoiceAvailability(choice, player);
    if (!avail.available) {
      return {
        ok: false,
        reason: "unavailable",
        disabledReason: avail.disabledReason,
        choice,
      };
    }

    const outcome = this.pickWeightedOutcome(choice.outcomes);
    this.triggeredIds.add(encounter.id);
    return {
      ok: true,
      choice,
      outcome,
      cost: choice.cost,
      effects: outcome.effects,
    };
  }

  public buildSnapshot(
    session: ActiveEncounterSession,
    player: EncounterPlayerState,
  ): EncounterStateSnapshot {
    const enc = session.encounter;
    const choices: EncounterChoiceSnapshot[] = enc.choices.map((c) => {
      if (session.resolved) {
        return {
          id: c.id,
          label: c.label,
          costText: c.costText ?? formatEncounterCostText(c.cost),
          rewardText: formatEncounterRewardText(c),
          riskTag: c.riskTag ?? "safe",
          available: false,
        };
      }
      const avail = this.evaluateChoiceAvailability(c, player);
      return {
        id: c.id,
        label: c.label,
        costText: c.costText ?? formatEncounterCostText(c.cost),
        rewardText: formatEncounterRewardText(c),
        riskTag: c.riskTag ?? "safe",
        available: avail.available,
        ...(avail.disabledReason ? { disabledReason: avail.disabledReason } : {}),
      };
    });

    return {
      id: enc.id,
      title: enc.title,
      description: enc.description,
      ...(enc.npcName ? { npcName: enc.npcName } : {}),
      spriteId: enc.spriteId,
      resolved: session.resolved,
      ...(session.outcomeText ? { outcomeText: session.outcomeText } : {}),
      choices,
    };
  }

  private pickWeightedOutcome(outcomes: readonly EncounterOutcomeConfig[]): EncounterOutcomeConfig {
    if (outcomes.length === 1) {
      return outcomes[0]!;
    }
    let totalWeight = 0;
    for (const o of outcomes) {
      totalWeight += Math.max(0.01, o.weight);
    }
    let roll = this.rng() * totalWeight;
    for (const o of outcomes) {
      roll -= Math.max(0.01, o.weight);
      if (roll <= 0) {
        return o;
      }
    }
    return outcomes[outcomes.length - 1]!;
  }
}
