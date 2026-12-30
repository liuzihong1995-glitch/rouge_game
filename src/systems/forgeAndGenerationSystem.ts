import type {
  ElementType,
  ForgeAffixConfig,
  ForgeAffixRootConfig,
  GenerationLinkConfig,
  SpiritOrbConfig,
  WeaponConfig,
  WeaponFusionConfig,
  WeaponFusionRecipeConfig,
  WuXingElement,
} from "../engine/types/schemas.js";
import { V13_FALLBACK_WEAPON_FUSIONS } from "../engine/v13FallbackData.js";
import type {
  ForgeFusionOptionSnapshot,
  ForgeOptionKind,
  ForgeOptionSnapshot,
  ForgeStateSnapshot,
  GamePhase,
  GenerationLinkSnapshot,
} from "../ui/contract.js";
import type { RngFn } from "./weaponSystem.js";

/**
 * Frozen WuXing Generation Cycle (docs/v1.1-s2-contract.md §1.1):
 * wood -> fire -> earth -> metal -> water -> wood
 */
export const WUXING_GENERATION_NEXT: Readonly<Record<WuXingElement, WuXingElement>> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

export function isPureWuXingElement(el: ElementType): el is WuXingElement {
  return el === "metal" || el === "wood" || el === "water" || el === "fire" || el === "earth";
}

export interface ActiveGenerationLinkEffects {
  readonly damageMultiplier: number;
  readonly fireRateMultiplier: number;
  readonly moveSpeedMultiplier: number;
  readonly reloadTimeMultiplier: number;
  readonly pierceBonus: number;
  readonly bounceBonus: number;
  readonly extraProjectiles: number;
  readonly counterMultiplierBonus: number;
  readonly reactionDamageBonus: number;
  readonly noAmmoConsume: boolean;
  readonly bonusElementMark: WuXingElement | null;
}

const NEUTRAL_GENERATION_EFFECTS: ActiveGenerationLinkEffects = {
  damageMultiplier: 1,
  fireRateMultiplier: 1,
  moveSpeedMultiplier: 1,
  reloadTimeMultiplier: 1,
  pierceBonus: 0,
  bounceBonus: 0,
  extraProjectiles: 0,
  counterMultiplierBonus: 0,
  reactionDamageBonus: 0,
  noAmmoConsume: false,
  bonusElementMark: null,
};

export interface GenerationTriggerResult {
  readonly triggered: boolean;
  readonly link: GenerationLinkConfig | null;
  readonly instantArmorGrant: number;
  readonly instantHealHalfHearts: number;
  readonly instantMagRefillRatio: number;
}

/**
 * Data-driven WuXing Generation Cycle (五行相生连携) engine.
 * - Triggers when switching from element A to element B where `WUXING_GENERATION_NEXT[A] === B`
 * - Enforces active combat room check and `generationCooldownMs` anti-spam cooldown
 * - Exposes live combat modifiers and read-only `GenerationLinkSnapshot` for HUD
 */
export class GenerationCycleEngine {
  public readonly config: ForgeAffixRootConfig;
  private readonly linkByPair = new Map<string, GenerationLinkConfig>();
  private cooldownRemainingMs = 0;
  private activeLink: {
    config: GenerationLinkConfig;
    remainingMs: number;
    durationMs: number;
  } | null = null;

  constructor(config: ForgeAffixRootConfig) {
    this.config = config;
    for (const link of config.generationLinks) {
      this.linkByPair.set(`${link.fromElement}->${link.toElement}`, link);
    }
  }

  public get generationCooldownRemainingMs(): number {
    return this.cooldownRemainingMs;
  }

  public get activeLinkConfig(): GenerationLinkConfig | null {
    return this.activeLink ? this.activeLink.config : null;
  }

  public get activeLinkRemainingMs(): number {
    return this.activeLink ? this.activeLink.remainingMs : 0;
  }

  public reset(): void {
    this.cooldownRemainingMs = 0;
    this.activeLink = null;
  }

  public step(dtMs: number): void {
    if (this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - dtMs);
    }
    if (this.activeLink) {
      this.activeLink.remainingMs -= dtMs;
      if (this.activeLink.remainingMs <= 0) {
        this.activeLink = null;
      }
    }
  }

  public tryTriggerOnWeaponSwitch(params: {
    fromElement: ElementType;
    toElement: ElementType;
    inActiveCombat: boolean;
    gamePhase: GamePhase;
  }): GenerationTriggerResult {
    const noTrigger: GenerationTriggerResult = {
      triggered: false,
      link: null,
      instantArmorGrant: 0,
      instantHealHalfHearts: 0,
      instantMagRefillRatio: 0,
    };

    if (params.gamePhase !== "playing" || !params.inActiveCombat) {
      return noTrigger;
    }
    if (this.cooldownRemainingMs > 0) {
      return noTrigger;
    }
    if (!isPureWuXingElement(params.fromElement) || !isPureWuXingElement(params.toElement)) {
      return noTrigger;
    }
    if (params.fromElement === params.toElement) {
      return noTrigger;
    }
    if (WUXING_GENERATION_NEXT[params.fromElement] !== params.toElement) {
      return noTrigger;
    }

    const link = this.linkByPair.get(`${params.fromElement}->${params.toElement}`);
    if (!link) {
      return noTrigger;
    }

    this.cooldownRemainingMs = Math.max(0, this.config.generationCooldownMs);
    this.activeLink = {
      config: link,
      remainingMs: link.durationMs,
      durationMs: link.durationMs,
    };

    return {
      triggered: true,
      link,
      instantArmorGrant: Math.max(0, Math.floor(link.effects.instantArmorGrant ?? 0)),
      instantHealHalfHearts: Math.max(0, Math.floor(link.effects.instantHealHalfHearts ?? 0)),
      instantMagRefillRatio: Math.min(1, Math.max(0, link.effects.instantMagRefillRatio ?? 0)),
    };
  }

  public getActiveEffects(): ActiveGenerationLinkEffects {
    if (!this.activeLink) {
      return NEUTRAL_GENERATION_EFFECTS;
    }
    const e = this.activeLink.config.effects;
    return {
      damageMultiplier: Math.max(0.25, e.damageMultiplier ?? 1),
      fireRateMultiplier: Math.max(0.25, e.fireRateMultiplier ?? 1),
      moveSpeedMultiplier: Math.max(0.25, e.moveSpeedMultiplier ?? 1),
      reloadTimeMultiplier: Math.max(0.2, e.reloadTimeMultiplier ?? 1),
      pierceBonus: Math.max(0, Math.floor(e.pierceBonus ?? 0)),
      bounceBonus: Math.max(0, Math.floor(e.bounceBonus ?? 0)),
      extraProjectiles: Math.max(0, Math.floor(e.extraProjectiles ?? 0)),
      counterMultiplierBonus: Math.max(0, e.counterMultiplierBonus ?? 0),
      reactionDamageBonus: Math.max(0, e.reactionDamageBonus ?? 0),
      noAmmoConsume: Boolean(e.noAmmoConsume),
      bonusElementMark: e.bonusElementMark ?? null,
    };
  }

  public toSnapshot(): GenerationLinkSnapshot | null {
    if (!this.activeLink) {
      return null;
    }
    const cfg = this.activeLink.config;
    return {
      id: cfg.id,
      name: cfg.name,
      fromElement: cfg.fromElement,
      toElement: cfg.toElement,
      remainingMs: Math.max(0, Math.round(this.activeLink.remainingMs)),
      durationMs: Math.max(1, Math.round(this.activeLink.durationMs)),
      summary: cfg.summary,
    };
  }
}

export interface WeaponForgeBuild {
  readonly weaponId: string;
  infusedElement: WuXingElement | null;
  infusedMarkDurationMs: number;
  infusedBonusDamageMultiplier: number;
  readonly affixStacks: Map<string, number>;
  readonly appliedAffixOrder: string[];
  ammoExpandMultiplier: number;
}

export interface AggregatedWeaponForgeEffects {
  readonly infusedElement: WuXingElement | null;
  readonly infusedMarkDurationMs: number;
  readonly damageMultiplier: number;
  readonly fireRateMultiplier: number;
  readonly reloadTimeMultiplier: number;
  readonly magazineSizeBonus: number;
  readonly magazineSizeMultiplierBonus: number;
  readonly reserveAmmoMultiplierBonus: number;
  readonly extraProjectiles: number;
  readonly projectilePierceBonus: number;
  readonly projectileBounceBonus: number;
  readonly projectileSpeedMultiplier: number;
  readonly spreadMultiplier: number;
  readonly counterMultiplierBonus: number;
  readonly reactionDamageBonus: number;
  readonly shieldBreakBonus: number;
  readonly critAmmoRefundChance: number;
  readonly ammoExpandMultiplier: number;
  readonly totalAffixCount: number;
}

const NEUTRAL_FORGE_EFFECTS: AggregatedWeaponForgeEffects = {
  infusedElement: null,
  infusedMarkDurationMs: 4000,
  damageMultiplier: 1,
  fireRateMultiplier: 1,
  reloadTimeMultiplier: 1,
  magazineSizeBonus: 0,
  magazineSizeMultiplierBonus: 0,
  reserveAmmoMultiplierBonus: 0,
  extraProjectiles: 0,
  projectilePierceBonus: 0,
  projectileBounceBonus: 0,
  projectileSpeedMultiplier: 1,
  spreadMultiplier: 1,
  counterMultiplierBonus: 0,
  reactionDamageBonus: 0,
  shieldBreakBonus: 0,
  critAmmoRefundChance: 0,
  ammoExpandMultiplier: 1,
  totalAffixCount: 0,
};

export interface ForgeStationOfferItem {
  readonly optionId: string;
  readonly kind: ForgeOptionKind;
  readonly refId: string;
  applied: boolean;
}

export interface SpiritForgeStationRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  rerollCount: number;
  initializedForWeaponId: string | null;
  offers: ForgeStationOfferItem[];
  readonly expandAppliedWeaponIds: Set<string>;
}

export interface ForgeOptionSelectionResult {
  readonly ok: boolean;
  readonly reason?: "not_found" | "already_applied" | "insufficient_coins" | "max_stacks_reached";
  readonly kind?: ForgeOptionKind;
  readonly optionName?: string;
  readonly costSpent: number;
  readonly capacityChanged: boolean;
  readonly refillFullAmmo: boolean;
  readonly infusedElement?: WuXingElement | null;
}

export interface ForgeRerollResult {
  readonly ok: boolean;
  readonly reason?: "insufficient_coins";
  readonly costSpent: number;
  readonly nextRerollCostCoins: number;
}

export interface ForgeFusionSnapshotContext {
  readonly ownedWeaponIds: ReadonlySet<string>;
  readonly weaponsCatalog: ReadonlyMap<string, WeaponConfig>;
  readonly fallbackWeaponsCatalog?: ReadonlyMap<string, WeaponConfig>;
}

export interface ForgeFusionInheritanceResult {
  readonly inheritedAffixCount: number;
  readonly secondaryElement: WuXingElement;
  readonly ammoExpandMultiplier: number;
}

export const FORGE_EXPAND_AMMO_OPTION_ID = "forge_expand_ammo";

/**
 * Nine-Heavens Spirit Forge (九霄炼器炉) workshop engine.
 * Tracks per-weapon infused secondary WuXing element, stacked tempering affixes,
 * ammo expansion, God Weapon dual-weapon fusion, and deterministic per-station offer generation + rerolling.
 * Builds persist across weapon switches and floor transitions.
 */
export class SpiritForgeSystem {
  public readonly config: ForgeAffixRootConfig;
  public readonly fusionConfig: WeaponFusionConfig;
  private readonly orbById = new Map<string, SpiritOrbConfig>();
  private readonly affixById = new Map<string, ForgeAffixConfig>();
  private readonly recipeById = new Map<string, WeaponFusionRecipeConfig>();
  private readonly buildsByWeaponId = new Map<string, WeaponForgeBuild>();

  constructor(
    config: ForgeAffixRootConfig,
    fusionConfig: WeaponFusionConfig = V13_FALLBACK_WEAPON_FUSIONS,
  ) {
    this.config = config;
    this.fusionConfig = fusionConfig;
    for (const orb of config.spiritOrbs) {
      this.orbById.set(orb.id, orb);
    }
    for (const affix of config.affixes) {
      this.affixById.set(affix.id, affix);
    }
    for (const recipe of fusionConfig.recipes) {
      this.recipeById.set(recipe.id, recipe);
    }
  }

  public findFusionRecipe(recipeId: string): WeaponFusionRecipeConfig | null {
    return this.recipeById.get(recipeId) ?? null;
  }

  public buildFusionOptions(
    context: ForgeFusionSnapshotContext,
    coins: number,
    priceMultiplier = 1,
  ): ForgeFusionOptionSnapshot[] {
    const resolveWeapon = (id: string): WeaponConfig | undefined =>
      context.weaponsCatalog.get(id) ?? context.fallbackWeaponsCatalog?.get(id);

    return this.fusionConfig.recipes.map((recipe) => {
      const [ing0Id, ing1Id] = recipe.ingredientWeaponIds;
      const ing0 = resolveWeapon(ing0Id);
      const ing1 = resolveWeapon(ing1Id);
      const resultWpn = resolveWeapon(recipe.resultWeaponId);
      const costCoins = this.computeOptionCost(recipe.costCoins, priceMultiplier);
      const hasIngredients =
        context.ownedWeaponIds.has(ing0Id) && context.ownedWeaponIds.has(ing1Id);
      return {
        recipeId: recipe.id,
        resultWeaponId: recipe.resultWeaponId,
        resultWeaponName: resultWpn?.name ?? recipe.name ?? recipe.resultWeaponId,
        primaryElement: recipe.primaryElement,
        secondaryElement: recipe.secondaryElement,
        ingredientWeaponIds: [ing0Id, ing1Id] as const,
        ingredientWeaponNames: [ing0?.name ?? ing0Id, ing1?.name ?? ing1Id] as const,
        costCoins,
        canAfford: coins >= costCoins,
        hasIngredients,
        description: recipe.description,
        spriteId: recipe.spriteId ?? resultWpn?.spriteId ?? "spr_item_sword_ward",
      };
    });
  }

  /**
   * Inherits the highest tempering affixes (capped by `maxAffixesPerWeapon`), ammo expansion,
   * and innate secondary WuXing element when forging two ingredient weapons into a Gold God Weapon.
   */
  public inheritFusionBuild(
    recipe: WeaponFusionRecipeConfig,
    resultWeapon: WeaponConfig,
  ): ForgeFusionInheritanceResult {
    const [ing0Id, ing1Id] = recipe.ingredientWeaponIds;
    const build0 = this.buildsByWeaponId.get(ing0Id);
    const build1 = this.buildsByWeaponId.get(ing1Id);

    const secondaryElement: WuXingElement =
      resultWeapon.secondaryElement && isPureWuXingElement(resultWeapon.secondaryElement)
        ? resultWeapon.secondaryElement
        : recipe.secondaryElement;

    const mergedBuild: WeaponForgeBuild = {
      weaponId: resultWeapon.id,
      infusedElement: secondaryElement,
      infusedMarkDurationMs: 4500,
      infusedBonusDamageMultiplier: Math.max(
        1,
        build0?.infusedBonusDamageMultiplier ?? 1,
        build1?.infusedBonusDamageMultiplier ?? 1,
      ),
      affixStacks: new Map<string, number>(),
      appliedAffixOrder: [],
      ammoExpandMultiplier: Math.max(
        1,
        build0?.ammoExpandMultiplier ?? 1,
        build1?.ammoExpandMultiplier ?? 1,
      ),
    };

    let inheritedAffixCount = 0;
    if (recipe.preserveAffixes) {
      const candidateStacks = new Map<string, number>();
      const candidateOrder: string[] = [];
      for (const sourceBuild of [build0, build1]) {
        if (!sourceBuild) continue;
        for (const affixId of sourceBuild.appliedAffixOrder) {
          const stacks = sourceBuild.affixStacks.get(affixId) ?? 0;
          if (stacks <= 0) continue;
          const cfg = this.affixById.get(affixId);
          const capped = cfg ? Math.min(cfg.maxStacks, stacks) : stacks;
          const prev = candidateStacks.get(affixId) ?? 0;
          if (capped > prev) {
            candidateStacks.set(affixId, capped);
          }
          if (!candidateOrder.includes(affixId)) {
            candidateOrder.push(affixId);
          }
        }
      }

      // Prioritize higher stacks, then higher costCoins/weight, preserving deterministic order on ties
      const ranked = [...candidateOrder].sort((a, b) => {
        const sa = candidateStacks.get(a) ?? 0;
        const sb = candidateStacks.get(b) ?? 0;
        if (sb !== sa) return sb - sa;
        const ca = this.affixById.get(a)?.costCoins ?? 0;
        const cb = this.affixById.get(b)?.costCoins ?? 0;
        if (cb !== ca) return cb - ca;
        return candidateOrder.indexOf(a) - candidateOrder.indexOf(b);
      });

      const cap = this.maxAffixesPerWeapon;
      for (const affixId of ranked) {
        if (inheritedAffixCount >= cap) break;
        const desired = candidateStacks.get(affixId) ?? 0;
        if (desired <= 0) continue;
        const grant = Math.min(desired, cap - inheritedAffixCount);
        if (grant > 0) {
          mergedBuild.affixStacks.set(affixId, grant);
          mergedBuild.appliedAffixOrder.push(affixId);
          inheritedAffixCount += grant;
        }
      }
    }

    if (ing0Id !== resultWeapon.id) {
      this.buildsByWeaponId.delete(ing0Id);
    }
    if (ing1Id !== resultWeapon.id) {
      this.buildsByWeaponId.delete(ing1Id);
    }
    this.buildsByWeaponId.set(resultWeapon.id, mergedBuild);

    return {
      inheritedAffixCount,
      secondaryElement,
      ammoExpandMultiplier: mergedBuild.ammoExpandMultiplier,
    };
  }

  public get maxAffixesPerWeapon(): number {
    return Math.max(1, this.config.maxAffixesPerWeapon ?? 6);
  }

  public reset(): void {
    this.buildsByWeaponId.clear();
  }

  public getOrCreateBuild(weaponId: string): WeaponForgeBuild {
    let build = this.buildsByWeaponId.get(weaponId);
    if (!build) {
      build = {
        weaponId,
        infusedElement: null,
        infusedMarkDurationMs: 4000,
        infusedBonusDamageMultiplier: 1,
        affixStacks: new Map<string, number>(),
        appliedAffixOrder: [],
        ammoExpandMultiplier: 1,
      };
      this.buildsByWeaponId.set(weaponId, build);
    }
    return build;
  }

  public getWeaponInfusedElement(weaponId: string): WuXingElement | null {
    return this.buildsByWeaponId.get(weaponId)?.infusedElement ?? null;
  }

  public getWeaponAffixCount(weaponId: string): number {
    const build = this.buildsByWeaponId.get(weaponId);
    if (!build) {
      return 0;
    }
    let total = 0;
    for (const stacks of build.affixStacks.values()) {
      total += stacks;
    }
    return total;
  }

  public getWeaponAppliedAffixNames(weaponId: string): string[] {
    const build = this.buildsByWeaponId.get(weaponId);
    if (!build) {
      return [];
    }
    const result: string[] = [];
    for (const affixId of build.appliedAffixOrder) {
      const stacks = build.affixStacks.get(affixId) ?? 0;
      if (stacks <= 0) continue;
      const cfg = this.affixById.get(affixId);
      if (!cfg) continue;
      result.push(stacks > 1 ? `${cfg.name} ×${stacks}` : cfg.name);
    }
    return result;
  }

  public getWeaponForgeEffects(weaponId: string): AggregatedWeaponForgeEffects {
    const build = this.buildsByWeaponId.get(weaponId);
    if (!build) {
      return NEUTRAL_FORGE_EFFECTS;
    }

    let dmgBonus = 0;
    let fireRateBonus = 0;
    let reloadSpeedBonus = 0;
    let magFlat = 0;
    let magMult = 0;
    let reserveMult = 0;
    let extraProj = 0;
    let pierceBonus = 0;
    let bounceBonus = 0;
    let projSpeedBonus = 0;
    let spreadReduction = 0;
    let counterBonus = 0;
    let reactionBonus = 0;
    let shieldBreakBonus = 0;
    let critAmmoRefund = 0;
    let totalAffixCount = 0;

    for (const [affixId, stacks] of build.affixStacks.entries()) {
      if (stacks <= 0) continue;
      const cfg = this.affixById.get(affixId);
      if (!cfg) continue;
      totalAffixCount += stacks;
      const e = cfg.effects;
      dmgBonus += (e.damageMultiplierBonus ?? 0) * stacks;
      fireRateBonus += (e.fireRateBonus ?? 0) * stacks;
      reloadSpeedBonus += (e.reloadSpeedBonus ?? 0) * stacks;
      magFlat += (e.magazineSizeBonus ?? 0) * stacks;
      magMult += (e.magazineSizeMultiplierBonus ?? 0) * stacks;
      reserveMult += (e.reserveAmmoMultiplierBonus ?? 0) * stacks;
      extraProj += (e.extraProjectiles ?? 0) * stacks;
      pierceBonus += (e.projectilePierceBonus ?? 0) * stacks;
      bounceBonus += (e.projectileBounceBonus ?? 0) * stacks;
      projSpeedBonus += (e.projectileSpeedMultiplierBonus ?? 0) * stacks;
      spreadReduction += (e.spreadReductionRatio ?? 0) * stacks;
      counterBonus += (e.counterMultiplierBonus ?? 0) * stacks;
      reactionBonus += (e.reactionDamageBonus ?? 0) * stacks;
      shieldBreakBonus += (e.shieldBreakBonus ?? 0) * stacks;
      critAmmoRefund += (e.critAmmoRefundChance ?? 0) * stacks;
    }

    return {
      infusedElement: build.infusedElement,
      infusedMarkDurationMs: build.infusedMarkDurationMs,
      damageMultiplier: Math.max(0.25, build.infusedBonusDamageMultiplier * (1 + dmgBonus)),
      fireRateMultiplier: Math.max(0.25, 1 + fireRateBonus),
      reloadTimeMultiplier: Math.max(0.3, 1 - Math.min(0.7, Math.max(0, reloadSpeedBonus))),
      magazineSizeBonus: Math.max(0, Math.floor(magFlat)),
      magazineSizeMultiplierBonus: Math.max(0, magMult),
      reserveAmmoMultiplierBonus: Math.max(0, reserveMult),
      extraProjectiles: Math.max(0, Math.floor(extraProj)),
      projectilePierceBonus: Math.max(0, Math.floor(pierceBonus)),
      projectileBounceBonus: Math.max(0, Math.floor(bounceBonus)),
      projectileSpeedMultiplier: Math.max(0.25, 1 + projSpeedBonus),
      spreadMultiplier: Math.max(0.1, 1 - Math.min(0.9, Math.max(0, spreadReduction))),
      counterMultiplierBonus: Math.max(0, counterBonus),
      reactionDamageBonus: Math.max(0, reactionBonus),
      shieldBreakBonus: Math.max(0, shieldBreakBonus),
      critAmmoRefundChance: Math.min(1, Math.max(0, critAmmoRefund)),
      ammoExpandMultiplier: Math.max(1, build.ammoExpandMultiplier),
      totalAffixCount,
    };
  }

  public createStation(id: string, x: number, y: number): SpiritForgeStationRuntime {
    return {
      id,
      x,
      y,
      rerollCount: 0,
      initializedForWeaponId: null,
      offers: [],
      expandAppliedWeaponIds: new Set<string>(),
    };
  }

  public ensureStationOffers(
    station: SpiritForgeStationRuntime,
    weapon: WeaponConfig,
    rng: RngFn,
  ): void {
    if (station.offers.length > 0) {
      // Keep station offers stable; sync expand_ammo applied state for the active weapon
      const expandOffer = station.offers.find((o) => o.kind === "expand_ammo");
      if (expandOffer) {
        expandOffer.applied = station.expandAppliedWeaponIds.has(weapon.id);
      }
      station.initializedForWeaponId = weapon.id;
      return;
    }

    station.offers = this.rollStationOffers(station, weapon, rng, []);
    station.initializedForWeaponId = weapon.id;
  }

  public computeRerollCost(station: SpiritForgeStationRuntime, priceMultiplier = 1): number {
    const base = this.config.rerollCostCoins + station.rerollCount * (this.config.rerollCostStepCoins ?? 10);
    return Math.max(0, Math.round(base * Math.max(0.25, priceMultiplier)));
  }

  public computeOptionCost(baseCost: number, priceMultiplier = 1): number {
    return Math.max(0, Math.round(baseCost * Math.max(0.25, priceMultiplier)));
  }

  public rerollStation(
    station: SpiritForgeStationRuntime,
    weapon: WeaponConfig,
    coins: number,
    priceMultiplier: number,
    rng: RngFn,
  ): ForgeRerollResult {
    this.ensureStationOffers(station, weapon, rng);
    const cost = this.computeRerollCost(station, priceMultiplier);
    if (coins < cost) {
      return {
        ok: false,
        reason: "insufficient_coins",
        costSpent: 0,
        nextRerollCostCoins: cost,
      };
    }

    const previousIds = station.offers.filter((o) => !o.applied).map((o) => o.refId);
    station.rerollCount += 1;
    station.offers = this.rollStationOffers(station, weapon, rng, previousIds);
    return {
      ok: true,
      costSpent: cost,
      nextRerollCostCoins: this.computeRerollCost(station, priceMultiplier),
    };
  }

  public selectOption(
    station: SpiritForgeStationRuntime,
    optionId: string,
    weapon: WeaponConfig,
    coins: number,
    priceMultiplier: number,
    rng: RngFn,
  ): ForgeOptionSelectionResult {
    this.ensureStationOffers(station, weapon, rng);
    const offer = station.offers.find((o) => o.optionId === optionId);
    if (!offer) {
      return {
        ok: false,
        reason: "not_found",
        costSpent: 0,
        capacityChanged: false,
        refillFullAmmo: false,
      };
    }

    if (offer.applied) {
      return {
        ok: false,
        reason: "already_applied",
        kind: offer.kind,
        costSpent: 0,
        capacityChanged: false,
        refillFullAmmo: false,
      };
    }

    if (offer.kind === "infuse_orb") {
      const orb = this.orbById.get(offer.refId);
      if (!orb) {
        return {
          ok: false,
          reason: "not_found",
          costSpent: 0,
          capacityChanged: false,
          refillFullAmmo: false,
        };
      }
      const finalCost = this.computeOptionCost(orb.costCoins, priceMultiplier);
      if (coins < finalCost) {
        return {
          ok: false,
          reason: "insufficient_coins",
          kind: "infuse_orb",
          optionName: orb.name,
          costSpent: 0,
          capacityChanged: false,
          refillFullAmmo: false,
        };
      }

      const build = this.getOrCreateBuild(weapon.id);
      build.infusedElement = orb.element;
      build.infusedMarkDurationMs = Math.max(200, orb.markDurationMs ?? 4000);
      build.infusedBonusDamageMultiplier = Math.max(0.25, orb.bonusDamageMultiplier ?? 1);
      offer.applied = true;
      return {
        ok: true,
        kind: "infuse_orb",
        optionName: orb.name,
        costSpent: finalCost,
        capacityChanged: false,
        refillFullAmmo: false,
        infusedElement: orb.element,
      };
    }

    if (offer.kind === "reforge_affix") {
      const affix = this.affixById.get(offer.refId);
      if (!affix) {
        return {
          ok: false,
          reason: "not_found",
          costSpent: 0,
          capacityChanged: false,
          refillFullAmmo: false,
        };
      }
      const build = this.getOrCreateBuild(weapon.id);
      const currentStacks = build.affixStacks.get(affix.id) ?? 0;
      const totalAffixes = this.getWeaponAffixCount(weapon.id);
      if (currentStacks >= affix.maxStacks || totalAffixes >= this.maxAffixesPerWeapon) {
        return {
          ok: false,
          reason: "max_stacks_reached",
          kind: "reforge_affix",
          optionName: affix.name,
          costSpent: 0,
          capacityChanged: false,
          refillFullAmmo: false,
        };
      }

      const finalCost = this.computeOptionCost(affix.costCoins, priceMultiplier);
      if (coins < finalCost) {
        return {
          ok: false,
          reason: "insufficient_coins",
          kind: "reforge_affix",
          optionName: affix.name,
          costSpent: 0,
          capacityChanged: false,
          refillFullAmmo: false,
        };
      }

      build.affixStacks.set(affix.id, currentStacks + 1);
      if (!build.appliedAffixOrder.includes(affix.id)) {
        build.appliedAffixOrder.push(affix.id);
      }
      offer.applied = true;
      const capChanged = Boolean(
        (affix.effects.magazineSizeBonus ?? 0) > 0 ||
          (affix.effects.magazineSizeMultiplierBonus ?? 0) > 0 ||
          (affix.effects.reserveAmmoMultiplierBonus ?? 0) > 0,
      );
      return {
        ok: true,
        kind: "reforge_affix",
        optionName: affix.name,
        costSpent: finalCost,
        capacityChanged: capChanged,
        refillFullAmmo: false,
      };
    }

    // expand_ammo
    const finalCost = this.computeOptionCost(this.config.expandAmmoCostCoins, priceMultiplier);
    if (coins < finalCost) {
      return {
        ok: false,
        reason: "insufficient_coins",
        kind: "expand_ammo",
        optionName: "灵能拓容",
        costSpent: 0,
        capacityChanged: false,
        refillFullAmmo: false,
      };
    }

    const build = this.getOrCreateBuild(weapon.id);
    build.ammoExpandMultiplier *= Math.max(1.01, this.config.expandAmmoMultiplier);
    station.expandAppliedWeaponIds.add(weapon.id);
    offer.applied = true;
    return {
      ok: true,
      kind: "expand_ammo",
      optionName: "灵能拓容",
      costSpent: finalCost,
      capacityChanged: true,
      refillFullAmmo: true,
    };
  }

  public buildSnapshot(
    station: SpiritForgeStationRuntime,
    weapon: WeaponConfig,
    coins: number,
    priceMultiplier: number,
    rng: RngFn,
    fusionContext?: ForgeFusionSnapshotContext,
  ): ForgeStateSnapshot {
    this.ensureStationOffers(station, weapon, rng);
    const build = this.buildsByWeaponId.get(weapon.id);
    const totalAffixes = this.getWeaponAffixCount(weapon.id);
    const expandPct = Math.round((this.config.expandAmmoMultiplier - 1) * 100);

    const options: ForgeOptionSnapshot[] = [];
    for (const offer of station.offers) {
      if (offer.kind === "infuse_orb") {
        const orb = this.orbById.get(offer.refId);
        if (!orb) continue;
        const costCoins = this.computeOptionCost(orb.costCoins, priceMultiplier);
        options.push({
          id: offer.optionId,
          kind: "infuse_orb",
          name: orb.name,
          description: orb.description,
          element: orb.element,
          costCoins,
          canAfford: !offer.applied && coins >= costCoins,
          applied: offer.applied,
          spriteId: orb.spriteId,
        });
      } else if (offer.kind === "reforge_affix") {
        const affix = this.affixById.get(offer.refId);
        if (!affix) continue;
        const costCoins = this.computeOptionCost(affix.costCoins, priceMultiplier);
        const curStacks = build?.affixStacks.get(affix.id) ?? 0;
        const capped = curStacks >= affix.maxStacks || totalAffixes >= this.maxAffixesPerWeapon;
        options.push({
          id: offer.optionId,
          kind: "reforge_affix",
          name: affix.name,
          description: affix.description,
          element: affix.element,
          costCoins,
          canAfford: !offer.applied && !capped && coins >= costCoins,
          applied: offer.applied,
          spriteId: affix.spriteId,
        });
      } else {
        const costCoins = this.computeOptionCost(this.config.expandAmmoCostCoins, priceMultiplier);
        const applied = station.expandAppliedWeaponIds.has(weapon.id) || offer.applied;
        options.push({
          id: offer.optionId,
          kind: "expand_ammo",
          name: "灵能拓容",
          description: weapon.infiniteAmmo
            ? `永久提升单次弹匣容量 +${expandPct}%（至少 +1 发）并立即补满弹匣。`
            : `永久提升最大备弹上限 +${expandPct}%，并立即回满全部备弹与当前弹匣。`,
          element: weapon.element,
          costCoins,
          canAfford: !applied && coins >= costCoins,
          applied,
          spriteId: "spr_item_ammo_pouch",
        });
      }
    }

    const innateSecondary =
      weapon.secondaryElement && isPureWuXingElement(weapon.secondaryElement)
        ? weapon.secondaryElement
        : null;
    const fusionOptions = fusionContext
      ? this.buildFusionOptions(fusionContext, coins, priceMultiplier)
      : [];

    return {
      weaponId: weapon.id,
      weaponName: weapon.name,
      weaponElement: weapon.element,
      infusedElement: build?.infusedElement ?? innateSecondary,
      appliedAffixNames: this.getWeaponAppliedAffixNames(weapon.id),
      coins,
      options,
      rerollCostCoins: this.computeRerollCost(station, priceMultiplier),
      fusionOptions,
    };
  }

  private rollStationOffers(
    station: SpiritForgeStationRuntime,
    weapon: WeaponConfig,
    rng: RngFn,
    avoidPreviousRefIds: readonly string[],
  ): ForgeStationOfferItem[] {
    const preservedApplied = station.offers.filter(
      (o) => o.applied && o.kind !== "expand_ammo",
    );
    const preservedOrbCount = preservedApplied.filter((o) => o.kind === "infuse_orb").length;
    const preservedAffixCount = preservedApplied.filter((o) => o.kind === "reforge_affix").length;
    const usedOrbIds = new Set(preservedApplied.filter((o) => o.kind === "infuse_orb").map((o) => o.refId));
    const usedAffixIds = new Set(preservedApplied.filter((o) => o.kind === "reforge_affix").map((o) => o.refId));

    const offers: ForgeStationOfferItem[] = [...preservedApplied];

    // 1. Roll up to 2 Spirit Orb options (prioritizing elements different from weapon's primary element so dual-element reactions are immediately available!)
    const targetOrbCount = Math.min(2, this.config.spiritOrbs.length);
    const orbSlotsNeeded = Math.max(0, targetOrbCount - preservedOrbCount);
    const avoidSet = new Set(avoidPreviousRefIds);

    const orbPoolPrimary = this.config.spiritOrbs.filter(
      (o) => !usedOrbIds.has(o.id) && o.element !== weapon.element && !avoidSet.has(o.id),
    );
    const orbPoolSecondary = this.config.spiritOrbs.filter(
      (o) => !usedOrbIds.has(o.id) && o.element !== weapon.element,
    );
    const orbPoolFallback = this.config.spiritOrbs.filter((o) => !usedOrbIds.has(o.id));
    const chosenOrbs = this.pickUniqueItems(
      orbSlotsNeeded,
      [orbPoolPrimary, orbPoolSecondary, orbPoolFallback],
      () => 1,
      rng,
    );
    for (const orb of chosenOrbs) {
      usedOrbIds.add(orb.id);
      offers.push({
        optionId: orb.id,
        kind: "infuse_orb",
        refId: orb.id,
        applied: false,
      });
    }

    // 2. Roll up to 2 Tempering Affix options (weighted without replacement, respecting stack caps)
    const build = this.buildsByWeaponId.get(weapon.id);
    const targetAffixCount = Math.min(2, this.config.affixes.length);
    const affixSlotsNeeded = Math.max(0, targetAffixCount - preservedAffixCount);
    const eligibleAffixes = this.config.affixes.filter((a) => {
      if (usedAffixIds.has(a.id)) return false;
      const cur = build?.affixStacks.get(a.id) ?? 0;
      return cur < a.maxStacks;
    });
    const freshAffixes = eligibleAffixes.filter((a) => !avoidSet.has(a.id));
    const chosenAffixes = this.pickUniqueItems(
      affixSlotsNeeded,
      [freshAffixes, eligibleAffixes, this.config.affixes.filter((a) => !usedAffixIds.has(a.id))],
      (a) => Math.max(0.05, a.weight ?? 1),
      rng,
    );
    for (const affix of chosenAffixes) {
      usedAffixIds.add(affix.id);
      offers.push({
        optionId: affix.id,
        kind: "reforge_affix",
        refId: affix.id,
        applied: false,
      });
    }

    // 3. Always include 1 Expand Ammo option
    offers.push({
      optionId: FORGE_EXPAND_AMMO_OPTION_ID,
      kind: "expand_ammo",
      refId: FORGE_EXPAND_AMMO_OPTION_ID,
      applied: station.expandAppliedWeaponIds.has(weapon.id),
    });

    return offers;
  }

  private pickUniqueItems<T extends { id: string }>(
    count: number,
    tieredPools: ReadonlyArray<readonly T[]>,
    getWeight: (item: T) => number,
    rng: RngFn,
  ): T[] {
    const picked: T[] = [];
    const pickedIds = new Set<string>();

    for (const tier of tieredPools) {
      if (picked.length >= count) break;
      const candidates = tier.filter((item) => !pickedIds.has(item.id));
      while (picked.length < count && candidates.length > 0) {
        let totalWeight = 0;
        for (const item of candidates) {
          totalWeight += Math.max(0.05, getWeight(item));
        }
        let roll = rng() * totalWeight;
        let chosenIdx = candidates.length - 1;
        for (let i = 0; i < candidates.length; i++) {
          roll -= Math.max(0.05, getWeight(candidates[i]!));
          if (roll <= 0) {
            chosenIdx = i;
            break;
          }
        }
        const [chosen] = candidates.splice(chosenIdx, 1);
        if (chosen) {
          picked.push(chosen);
          pickedIds.add(chosen.id);
        }
      }
    }

    return picked;
  }
}
