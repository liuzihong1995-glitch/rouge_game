import type {
  ElementType,
  PetConfig,
  PetEntryConfig,
  PetStageConfig,
  ProjectileConfig,
  WuXingElement,
} from "../engine/types/schemas.js";
import type { ActivePetHudSnapshot, PetStage } from "../ui/contract.js";
import { WUXING_GENERATION_NEXT, isPureWuXingElement } from "./forgeAndGenerationSystem.js";
import type { EnemyEntity } from "./enemySystem.js";
import type { ProjectileEntity } from "./projectilePool.js";

export interface PetEvolutionResult {
  readonly expAdded: number;
  readonly previousStage: PetStage;
  readonly newStage: PetStage;
  readonly evolvedStages: readonly PetStage[];
  readonly reachedSaintStage: boolean;
  readonly newStageName: string | null;
}

export interface PetProjectileRequest {
  readonly x: number;
  readonly y: number;
  readonly anglesRad: readonly number[];
  readonly config: ProjectileConfig;
  readonly damage: number;
  readonly shieldBreakBonus: number;
  readonly isCrit: boolean;
}

export interface PetAreaHitEvent {
  readonly kind: "vine_snare" | "frost_pulse" | "earth_quake";
  readonly element: WuXingElement;
  readonly enemy: EnemyEntity;
  readonly damage: number;
  readonly slowMultiplier?: number;
  readonly knockbackVx?: number;
  readonly knockbackVy?: number;
}

export interface PetStepEvents {
  readonly projectileRequests: PetProjectileRequest[];
  readonly areaHits: PetAreaHitEvent[];
  readonly blockedProjectiles: ProjectileEntity[];
  readonly detectedMimics: EnemyEntity[];
  readonly pulseColor: string | null;
  readonly pulseRadiusPx: number;
  readonly pulseOriginX: number;
  readonly pulseOriginY: number;
  readonly magnetizedPickupCount: number;
}

export interface PetRoomClearEvent {
  readonly kind: "wood_heal_or_herb" | "fire_supply_dig";
  readonly x: number;
  readonly y: number;
  readonly petName: string;
}

export interface PetPickupLike {
  x: number;
  y: number;
  readonly weaponId: string | null;
  readonly pickupDelayMs: number;
}

export interface PetStepParams {
  readonly dtSec: number;
  readonly dtMs: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly inCombat: boolean;
  readonly hasFireCrowFamiliar: boolean;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: readonly ProjectileEntity[];
  readonly pickups: readonly PetPickupLike[];
  readonly roomWidthPx: number;
  readonly roomHeightPx: number;
}

export interface PetVineLinkVfx {
  readonly targetX: number;
  readonly targetY: number;
  remainingMs: number;
  readonly totalMs: number;
}

/**
 * Returns true if two elements are pure WuXing elements and satisfy either
 * Same-Origin (同源: a === b) or Mutual Generation (相生: a -> b or b -> a).
 */
export function isWuXingSameOrGenerating(a: ElementType, b: ElementType): boolean {
  if (!isPureWuXingElement(a) || !isPureWuXingElement(b)) {
    return false;
  }
  return a === b || WUXING_GENERATION_NEXT[a] === b || WUXING_GENERATION_NEXT[b] === a;
}

/**
 * Evaluates WuXing Pet Synergy (`docs/v1.3-contract.md` §1.3):
 * Active when pet's element is Same-Origin or Mutual-Generating with the cultivator's
 * primary spirit root, secondary spirit root, or currently held main weapon element.
 */
export function evaluatePetSynergy(
  petElement: WuXingElement,
  params: {
    spiritRoot: ElementType;
    secondarySpiritRoot?: ElementType;
    activeWeaponElement: ElementType;
  },
): boolean {
  if (isWuXingSameOrGenerating(petElement, params.spiritRoot)) {
    return true;
  }
  if (
    params.secondarySpiritRoot &&
    isWuXingSameOrGenerating(petElement, params.secondarySpiritRoot)
  ) {
    return true;
  }
  if (isWuXingSameOrGenerating(petElement, params.activeWeaponElement)) {
    return true;
  }
  return false;
}

function createPetSwordProjectileConfig(stage: PetStage): ProjectileConfig {
  return {
    schemaVersion: "1.1.0",
    id: `proj_pet_metal_sword_s${stage}`,
    faction: "player",
    element: "metal",
    applyElementStatus: { element: "metal", durationMs: 4000, stacks: 1 },
    spriteId: "spr_proj_player_metal",
    speedPxPerSec: 460 + stage * 35,
    radiusPx: stage >= 3 ? 5 : 4,
    damage: 14,
    lifetimeMs: 1300,
    pierceCount: stage >= 3 ? 2 : stage === 2 ? 1 : 0,
    bounceCount: 0,
    homingStrengthDegPerSec: 45,
    knockbackPxPerSec: 70,
    ignoresCover: false,
    tableDurabilityDamage: 1,
    coreColor: "#FFFDF0",
    outlineColor: "#F5D042",
  };
}

function createPetFireFeatherProjectileConfig(stage: PetStage): ProjectileConfig {
  return {
    schemaVersion: "1.1.0",
    id: `proj_pet_fire_feather_s${stage}`,
    faction: "player",
    element: "fire",
    applyElementStatus: { element: "fire", durationMs: 4000, stacks: 1 },
    spriteId: "spr_proj_player_fire",
    speedPxPerSec: 360 + stage * 30,
    radiusPx: stage >= 3 ? 4.5 : 3.8,
    damage: 12,
    lifetimeMs: 1700,
    pierceCount: 0,
    bounceCount: 0,
    homingStrengthDegPerSec: 320 + stage * 55,
    knockbackPxPerSec: 50,
    ignoresCover: false,
    tableDurabilityDamage: 1,
    coreColor: "#FFF0E5",
    outlineColor: "#FB7128",
  };
}

/**
 * WuXing Spirit Pet companion system (`docs/v1.3-contract.md` §1):
 * - Smooth following / orbiting AI (coexisting cleanly with Fire Talisman's built-in fireCrow)
 * - Shared in-run EXP & 3-stage evolution (`stage 1` 幼灵 -> `stage 2` 灵兽 -> `stage 3` 圣兽)
 * - WuXing Same-Origin / Mutual-Generation synergy bonus (`synergyActive`)
 * - All 5 frozen WuXing companion abilities
 * - Read-only `ActivePetHudSnapshot` projection matching frozen `src/ui/contract.ts`
 */
export class PetSystem {
  public readonly petConfig: PetConfig;
  private activePetEntry: PetEntryConfig | null = null;

  public x = 0;
  public y = 0;
  public orbitAngleRad = 0;
  public facingFlipX = false;
  public stage: PetStage = 1;
  public exp = 0;
  public synergyActive = false;

  private abilityCooldownMs = 0;
  private lastAbilityMaxCooldownMs = 1000;
  private blockCooldownMs = 0;
  private activePulseVfxMs = 0;
  private readonly warnedMimicIds = new Set<string>();
  private readonly slowByEnemyId = new Map<
    string,
    { remainingMs: number; slowMultiplier: number }
  >();
  public readonly activeVineLinks: PetVineLinkVfx[] = [];

  constructor(petConfig: PetConfig, initialPetId: string | null) {
    this.petConfig = petConfig;
    this.setActivePet(initialPetId);
  }

  public get activePet(): PetEntryConfig | null {
    return this.activePetEntry;
  }

  public get currentStageConfig(): PetStageConfig | null {
    if (!this.activePetEntry) {
      return null;
    }
    return this.activePetEntry.stages[this.stage - 1] ?? this.activePetEntry.stages[0];
  }

  public get abilityCooldownRemainingMs(): number {
    return this.abilityCooldownMs;
  }

  public get blockCooldownRemainingMs(): number {
    return this.blockCooldownMs;
  }

  public get pulseVfxRemainingMs(): number {
    return this.activePulseVfxMs;
  }

  public setActivePet(petId: string | null): boolean {
    this.stage = 1;
    this.exp = 0;
    this.abilityCooldownMs = 0;
    this.blockCooldownMs = 0;
    this.activePulseVfxMs = 0;
    this.synergyActive = false;
    this.warnedMimicIds.clear();
    this.slowByEnemyId.clear();
    this.activeVineLinks.length = 0;

    if (!petId) {
      this.activePetEntry = null;
      return true;
    }

    const found = this.petConfig.pets.find((p) => p.id === petId) ?? null;
    this.activePetEntry = found;
    if (found) {
      this.lastAbilityMaxCooldownMs = Math.max(100, found.stages[0].cooldownMs);
      this.abilityCooldownMs = Math.min(450, Math.round(this.lastAbilityMaxCooldownMs * 0.2));
    }
    return found !== null;
  }

  public getSynergyMultipliers(): {
    cooldownMultiplier: number;
    damageMultiplier: number;
    effectMultiplier: number;
  } {
    if (!this.synergyActive) {
      return { cooldownMultiplier: 1, damageMultiplier: 1, effectMultiplier: 1 };
    }
    const bonus = this.petConfig.synergyBonus;
    return {
      cooldownMultiplier: Math.min(1, Math.max(0.2, bonus?.cooldownMultiplier ?? 0.85)),
      damageMultiplier: Math.max(1, bonus?.damageMultiplier ?? 1.2),
      effectMultiplier: Math.max(1, bonus?.effectMultiplier ?? 1.2),
    };
  }

  public updateSynergy(params: {
    spiritRoot: ElementType;
    secondarySpiritRoot?: ElementType;
    activeWeaponElement: ElementType;
  }): boolean {
    if (!this.activePetEntry) {
      this.synergyActive = false;
      return false;
    }
    this.synergyActive = evaluatePetSynergy(this.activePetEntry.element, params);
    return this.synergyActive;
  }

  public resetPositionForRoom(
    playerX: number,
    playerY: number,
    hasFireCrowFamiliar: boolean,
  ): void {
    this.warnedMimicIds.clear();
    this.slowByEnemyId.clear();
    this.activeVineLinks.length = 0;
    const offsetAngle = hasFireCrowFamiliar ? Math.PI : -Math.PI * 0.65;
    const orbit = this.activePetEntry?.orbitRadiusPx ?? 26;
    this.orbitAngleRad = offsetAngle;
    this.x = playerX + Math.cos(offsetAngle) * orbit;
    this.y = playerY + Math.sin(offsetAngle) * orbit;
  }

  public addExp(amount: number): PetEvolutionResult {
    const previousStage = this.stage;
    const inc = Math.max(0, Math.floor(amount));
    if (!this.activePetEntry || inc <= 0) {
      return {
        expAdded: 0,
        previousStage,
        newStage: this.stage,
        evolvedStages: [],
        reachedSaintStage: false,
        newStageName: null,
      };
    }

    this.exp += inc;
    const [t2, t3] = this.petConfig.stageExpThresholds;
    const targetStage: PetStage = this.exp >= t3 ? 3 : this.exp >= t2 ? 2 : 1;
    const evolvedStages: PetStage[] = [];
    if (targetStage > previousStage) {
      for (let s = previousStage + 1; s <= targetStage; s++) {
        evolvedStages.push(s as PetStage);
      }
      this.stage = targetStage;
      const stageCfg = this.currentStageConfig;
      if (stageCfg) {
        const syn = this.getSynergyMultipliers();
        this.lastAbilityMaxCooldownMs = Math.max(
          100,
          Math.round(stageCfg.cooldownMs * syn.cooldownMultiplier),
        );
        // Immediately ready ability upon evolution burst!
        this.abilityCooldownMs = 0;
        this.blockCooldownMs = 0;
        this.activePulseVfxMs = 550;
      }
    }

    return {
      expAdded: inc,
      previousStage,
      newStage: this.stage,
      evolvedStages,
      reachedSaintStage: previousStage < 3 && this.stage === 3,
      newStageName:
        evolvedStages.length > 0 ? (this.currentStageConfig?.name ?? null) : null,
    };
  }

  public getEnemySlowMultiplier(enemyId: string): number {
    const rec = this.slowByEnemyId.get(enemyId);
    if (!rec || rec.remainingMs <= 0) {
      return 1;
    }
    return rec.slowMultiplier;
  }

  public step(params: PetStepParams): PetStepEvents {
    const empty: PetStepEvents = {
      projectileRequests: [],
      areaHits: [],
      blockedProjectiles: [],
      detectedMimics: [],
      pulseColor: null,
      pulseRadiusPx: 0,
      pulseOriginX: this.x,
      pulseOriginY: this.y,
      magnetizedPickupCount: 0,
    };

    const pet = this.activePetEntry;
    const stageCfg = this.currentStageConfig;
    if (!pet || !stageCfg) {
      return empty;
    }

    const syn = this.getSynergyMultipliers();
    const effectiveCooldownMs = Math.max(
      100,
      Math.round(stageCfg.cooldownMs * syn.cooldownMultiplier),
    );
    this.lastAbilityMaxCooldownMs = effectiveCooldownMs;

    if (this.abilityCooldownMs > 0) {
      this.abilityCooldownMs = Math.max(0, this.abilityCooldownMs - params.dtMs);
    }
    if (this.blockCooldownMs > 0) {
      this.blockCooldownMs = Math.max(0, this.blockCooldownMs - params.dtMs);
    }
    if (this.activePulseVfxMs > 0) {
      this.activePulseVfxMs = Math.max(0, this.activePulseVfxMs - params.dtMs);
    }

    // Decay active enemy slow debuffs & vine visual links
    for (const [eid, rec] of this.slowByEnemyId.entries()) {
      rec.remainingMs -= params.dtMs;
      if (rec.remainingMs <= 0) {
        this.slowByEnemyId.delete(eid);
      }
    }
    for (let i = this.activeVineLinks.length - 1; i >= 0; i--) {
      const link = this.activeVineLinks[i]!;
      link.remainingMs -= params.dtMs;
      if (link.remainingMs <= 0) {
        this.activeVineLinks.splice(i, 1);
      }
    }

    // 1. Movement / Following / Orbiting
    const orbitRadius = pet.orbitRadiusPx ?? 26;
    const angularSpeed = pet.abilityType === "orbit_shield_slow" ? 3.1 : 2.1;
    this.orbitAngleRad += params.dtSec * angularSpeed;
    // Offset phase by PI if Fire Talisman's built-in fireCrow is also present so they fly harmoniously opposite each other
    const phaseShift = params.hasFireCrowFamiliar ? Math.PI : 0;

    let targetX = params.playerX + Math.cos(this.orbitAngleRad + phaseShift) * orbitRadius;
    let targetY =
      params.playerY + Math.sin(this.orbitAngleRad + phaseShift) * (orbitRadius * 0.85);

    const aliveCombatEnemies = params.enemies.filter((e) => e.alive && !e.isMimicDisguised);

    // 2. Mimic scouting (homing_ember_scout)
    const detectedMimics: EnemyEntity[] = [];
    if (pet.abilityType === "homing_ember_scout") {
      const detectRadius = (stageCfg.detectMimicRadiusPx ?? 240) * syn.effectMultiplier;
      let hoveredMimic: EnemyEntity | null = null;
      for (const enemy of params.enemies) {
        if (!enemy.alive || !enemy.isMimicDisguised) continue;
        const dist = Math.hypot(enemy.x - params.playerX, enemy.y - params.playerY);
        if (dist <= detectRadius) {
          hoveredMimic = enemy;
          if (!this.warnedMimicIds.has(enemy.id)) {
            this.warnedMimicIds.add(enemy.id);
            detectedMimics.push(enemy);
          }
        }
      }
      if (hoveredMimic) {
        targetX = hoveredMimic.x + Math.cos(this.orbitAngleRad * 1.5 + phaseShift) * 18;
        targetY = hoveredMimic.y - 20;
      }
    }

    // Move pet smoothly toward target point
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const distToTarget = Math.hypot(dx, dy);
    if (distToTarget > 0.5) {
      const maxStep = Math.max(120, pet.followSpeedPxPerSec ?? 195) * params.dtSec;
      const stepFactor = Math.min(1, Math.max(params.dtSec * 7.5, maxStep / Math.max(1, distToTarget)));
      this.x += dx * stepFactor;
      this.y += dy * stepFactor;
      this.facingFlipX = dx < -1;
    }
    this.x = Math.max(18, Math.min(params.roomWidthPx - 18, this.x));
    this.y = Math.max(18, Math.min(params.roomHeightPx - 18, this.y));

    const projectileRequests: PetProjectileRequest[] = [];
    const areaHits: PetAreaHitEvent[] = [];
    const blockedProjectiles: ProjectileEntity[] = [];
    let pulseColor: string | null = null;
    let pulseRadiusPx = 0;
    let pulseOriginX = this.x;
    let pulseOriginY = this.y;
    let magnetizedPickupCount = 0;

    // 3. Ability execution by abilityType
    switch (pet.abilityType) {
      case "sword_assist_crit": {
        if (params.inCombat && this.abilityCooldownMs <= 0 && aliveCombatEnemies.length > 0) {
          const maxRange = Math.max(stageCfg.auraRadiusPx, 200) * syn.effectMultiplier;
          // Prioritize lowest-HP enemy in range for crisp finishing blows (补刀)
          let target: EnemyEntity | null = null;
          let bestScore = Number.POSITIVE_INFINITY;
          for (const e of aliveCombatEnemies) {
            const d = Math.hypot(e.x - this.x, e.y - this.y);
            if (d <= maxRange) {
              const score = e.hp + d * 0.25;
              if (score < bestScore) {
                bestScore = score;
                target = e;
              }
            }
          }
          if (target) {
            const baseAngle = Math.atan2(target.y - this.y, target.x - this.x);
            const count = Math.max(1, stageCfg.projectileCount ?? this.stage);
            const spreadRad = count > 1 ? ((count - 1) * 10 * Math.PI) / 180 : 0;
            const anglesRad: number[] = [];
            for (let i = 0; i < count; i++) {
              const t = count === 1 ? 0 : i / (count - 1) - 0.5;
              anglesRad.push(baseAngle + t * spreadRad);
            }
            const baseDmg = stageCfg.baseDamage ?? 14;
            const finalDmg = Math.max(
              1,
              Math.round(baseDmg * stageCfg.damageMultiplier * syn.damageMultiplier),
            );
            const shieldBreakBonus = (0.3 + this.stage * 0.2) * stageCfg.effectMultiplier * syn.effectMultiplier;
            projectileRequests.push({
              x: this.x,
              y: this.y,
              anglesRad,
              config: createPetSwordProjectileConfig(this.stage),
              damage: finalDmg,
              shieldBreakBonus,
              isCrit: true,
            });
            this.abilityCooldownMs = effectiveCooldownMs;
            this.activePulseVfxMs = 260;
            pulseColor = "#F5D042";
            pulseRadiusPx = 22 + this.stage * 6;
          }
        }
        break;
      }

      case "vine_slow_heal": {
        if (params.inCombat && this.abilityCooldownMs <= 0 && aliveCombatEnemies.length > 0) {
          const radius = stageCfg.auraRadiusPx * (0.9 + 0.1 * syn.effectMultiplier);
          const slowMult = Math.max(0.25, Math.min(0.9, stageCfg.slowMultiplier ?? 0.65));
          const slowDurationMs = Math.round(2800 * stageCfg.effectMultiplier * syn.effectMultiplier);
          const dmg = Math.max(
            0,
            Math.round((stageCfg.baseDamage ?? 8) * stageCfg.damageMultiplier * syn.damageMultiplier),
          );
          let hitAny = false;
          for (const e of aliveCombatEnemies) {
            const distFromPlayer = Math.hypot(e.x - params.playerX, e.y - params.playerY);
            const distFromPet = Math.hypot(e.x - this.x, e.y - this.y);
            if (distFromPlayer <= radius || distFromPet <= radius) {
              hitAny = true;
              this.applyEnemySlow(e.id, slowMult, slowDurationMs);
              this.activeVineLinks.push({
                targetX: e.x,
                targetY: e.y,
                remainingMs: 360,
                totalMs: 360,
              });
              areaHits.push({
                kind: "vine_snare",
                element: "wood",
                enemy: e,
                damage: dmg,
                slowMultiplier: slowMult,
              });
            }
          }
          if (hitAny) {
            this.abilityCooldownMs = effectiveCooldownMs;
            this.activePulseVfxMs = 340;
            pulseColor = "#34D399";
            pulseRadiusPx = radius;
            pulseOriginX = params.playerX;
            pulseOriginY = params.playerY;
          }
        }
        break;
      }

      case "orbit_shield_slow": {
        // 3a. Orbiting bullet block with internal cooldown
        if (this.blockCooldownMs <= 0 && params.enemyProjectiles.length > 0) {
          const blockRadius = (18 + this.stage * 4) * (stageCfg.scaleMultiplier ?? 1);
          for (const proj of params.enemyProjectiles) {
            if (!proj.active || proj.faction !== "enemy") continue;
            const dPet = Math.hypot(proj.x - this.x, proj.y - this.y);
            if (dPet <= blockRadius + proj.radiusPx) {
              blockedProjectiles.push(proj);
              const baseBlockCd = stageCfg.blockCooldownMs ?? 2500;
              this.blockCooldownMs = Math.max(
                150,
                Math.round(baseBlockCd * syn.cooldownMultiplier),
              );
              this.activePulseVfxMs = 280;
              pulseColor = "#38BDF8";
              pulseRadiusPx = 28 + this.stage * 6;
              break;
            }
          }
        }

        // 3b. Periodic frost slow pulse
        if (params.inCombat && this.abilityCooldownMs <= 0 && aliveCombatEnemies.length > 0) {
          const radius = stageCfg.auraRadiusPx * (0.9 + 0.1 * syn.effectMultiplier);
          const slowMult = Math.max(0.25, Math.min(0.9, stageCfg.slowMultiplier ?? 0.68));
          const slowDurationMs = Math.round(2500 * stageCfg.effectMultiplier * syn.effectMultiplier);
          const dmg = Math.max(
            0,
            Math.round((stageCfg.baseDamage ?? 7) * stageCfg.damageMultiplier * syn.damageMultiplier),
          );
          let hitAny = false;
          for (const e of aliveCombatEnemies) {
            const d = Math.hypot(e.x - params.playerX, e.y - params.playerY);
            if (d <= radius) {
              hitAny = true;
              this.applyEnemySlow(e.id, slowMult, slowDurationMs);
              areaHits.push({
                kind: "frost_pulse",
                element: "water",
                enemy: e,
                damage: dmg,
                slowMultiplier: slowMult,
              });
            }
          }
          if (hitAny) {
            this.abilityCooldownMs = effectiveCooldownMs;
            this.activePulseVfxMs = 320;
            pulseColor = "#38BDF8";
            pulseRadiusPx = radius;
            pulseOriginX = params.playerX;
            pulseOriginY = params.playerY;
          }
        }
        break;
      }

      case "homing_ember_scout": {
        if (params.inCombat && this.abilityCooldownMs <= 0 && aliveCombatEnemies.length > 0) {
          const maxRange = Math.max(stageCfg.auraRadiusPx, 220) * syn.effectMultiplier;
          let target: EnemyEntity | null = null;
          let nearestDist = Number.POSITIVE_INFINITY;
          for (const e of aliveCombatEnemies) {
            const d = Math.hypot(e.x - this.x, e.y - this.y);
            if (d <= maxRange && d < nearestDist) {
              nearestDist = d;
              target = e;
            }
          }
          if (target) {
            const baseAngle = Math.atan2(target.y - this.y, target.x - this.x);
            const count = Math.max(1, stageCfg.projectileCount ?? this.stage);
            const spreadRad = count > 1 ? ((count - 1) * 14 * Math.PI) / 180 : 0;
            const anglesRad: number[] = [];
            for (let i = 0; i < count; i++) {
              const t = count === 1 ? 0 : i / (count - 1) - 0.5;
              anglesRad.push(baseAngle + t * spreadRad);
            }
            const baseDmg = stageCfg.baseDamage ?? 12;
            const finalDmg = Math.max(
              1,
              Math.round(baseDmg * stageCfg.damageMultiplier * syn.damageMultiplier),
            );
            projectileRequests.push({
              x: this.x,
              y: this.y,
              anglesRad,
              config: createPetFireFeatherProjectileConfig(this.stage),
              damage: finalDmg,
              shieldBreakBonus: 0.1 * this.stage,
              isCrit: false,
            });
            this.abilityCooldownMs = effectiveCooldownMs;
            this.activePulseVfxMs = 240;
            pulseColor = "#FB7128";
            pulseRadiusPx = 20 + this.stage * 5;
          }
        }
        break;
      }

      case "magnet_quake_knockback": {
        // 3a. Passive spirit stone & pickup magnetism
        const magnetRadius = (stageCfg.magnetRadiusPx ?? 120) * syn.effectMultiplier;
        const pullSpeed = 195 * stageCfg.effectMultiplier * syn.effectMultiplier;
        for (const p of params.pickups) {
          if (p.pickupDelayMs > 0 || p.weaponId !== null) continue;
          const pdx = params.playerX - p.x;
          const pdy = params.playerY - p.y;
          const pdist = Math.hypot(pdx, pdy);
          if (pdist > 4 && pdist <= magnetRadius) {
            const moveDist = Math.min(pdist, pullSpeed * params.dtSec);
            p.x += (pdx / pdist) * moveDist;
            p.y += (pdy / pdist) * moveDist;
            magnetizedPickupCount += 1;
          }
        }

        // 3b. Protective earth quake knockback against close-range enemies
        if (params.inCombat && this.abilityCooldownMs <= 0 && aliveCombatEnemies.length > 0) {
          const radius = stageCfg.auraRadiusPx * (0.9 + 0.1 * syn.effectMultiplier);
          const kbSpeed = (stageCfg.knockbackPxPerSec ?? 220) * syn.effectMultiplier;
          const dmg = Math.max(
            1,
            Math.round((stageCfg.baseDamage ?? 10) * stageCfg.damageMultiplier * syn.damageMultiplier),
          );
          let hitAny = false;
          for (const e of aliveCombatEnemies) {
            const edx = e.x - params.playerX;
            const edy = e.y - params.playerY;
            const edist = Math.hypot(edx, edy);
            if (edist <= radius) {
              hitAny = true;
              const nx = edist > 0.001 ? edx / edist : 1;
              const ny = edist > 0.001 ? edy / edist : 0;
              areaHits.push({
                kind: "earth_quake",
                element: "earth",
                enemy: e,
                damage: dmg,
                knockbackVx: nx * kbSpeed,
                knockbackVy: ny * kbSpeed,
              });
            }
          }
          if (hitAny) {
            this.abilityCooldownMs = effectiveCooldownMs;
            this.activePulseVfxMs = 340;
            pulseColor = "#D99B38";
            pulseRadiusPx = radius;
            pulseOriginX = params.playerX;
            pulseOriginY = params.playerY;
          }
        }
        break;
      }
    }

    return {
      projectileRequests,
      areaHits,
      blockedProjectiles,
      detectedMimics,
      pulseColor,
      pulseRadiusPx,
      pulseOriginX,
      pulseOriginY,
      magnetizedPickupCount,
    };
  }

  public onRoomCleared(rng: () => number): PetRoomClearEvent | null {
    const pet = this.activePetEntry;
    const stageCfg = this.currentStageConfig;
    if (!pet || !stageCfg) {
      return null;
    }
    const syn = this.getSynergyMultipliers();

    if (pet.abilityType === "vine_slow_heal") {
      const chance = Math.min(1, (stageCfg.healChance ?? 0.35) * syn.effectMultiplier);
      if (chance > 0 && rng() < chance) {
        return {
          kind: "wood_heal_or_herb",
          x: this.x,
          y: this.y,
          petName: pet.name,
        };
      }
    }

    if (pet.abilityType === "homing_ember_scout") {
      const chance = Math.min(1, (stageCfg.supplyDropChance ?? 0.4) * syn.effectMultiplier);
      if (chance > 0 && rng() < chance) {
        return {
          kind: "fire_supply_dig",
          x: this.x,
          y: this.y,
          petName: pet.name,
        };
      }
    }

    return null;
  }

  public toHudSnapshot(): ActivePetHudSnapshot | null {
    const pet = this.activePetEntry;
    const stageCfg = this.currentStageConfig;
    if (!pet || !stageCfg) {
      return null;
    }

    const [t2, t3] = this.petConfig.stageExpThresholds;
    const nextStageExp = this.stage === 1 ? t2 : t3;
    const maxCd = Math.max(1, this.lastAbilityMaxCooldownMs);
    const abilityCooldown01 = Math.min(
      1,
      Math.max(0, 1 - this.abilityCooldownMs / maxCd),
    );

    return {
      id: pet.id,
      name: pet.name,
      element: pet.element,
      spriteId: pet.spriteId,
      stage: this.stage,
      stageName: stageCfg.name,
      exp: this.exp,
      nextStageExp,
      isMaxStage: this.stage >= 3,
      abilityCooldown01: Math.round(abilityCooldown01 * 1000) / 1000,
      synergyActive: this.synergyActive,
    };
  }

  private applyEnemySlow(enemyId: string, slowMultiplier: number, durationMs: number): void {
    const prev = this.slowByEnemyId.get(enemyId);
    if (prev) {
      prev.remainingMs = Math.max(prev.remainingMs, durationMs);
      prev.slowMultiplier = Math.min(prev.slowMultiplier, slowMultiplier);
    } else {
      this.slowByEnemyId.set(enemyId, {
        remainingMs: durationMs,
        slowMultiplier,
      });
    }
  }
}
