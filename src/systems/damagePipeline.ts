import type { ProjectileConfig, ProjectileFaction } from "../engine/types/schemas.js";

export type DamageSourceType = "projectile" | "contact" | "hazard" | "pit" | "blank";

/**
 * Extensible damage calculation context.
 * Additional metadata (e.g., future elemental affinities or counter-multipliers)
 * can be attached via `metadata` and processed by registered `DamageModifierHook`s
 * without altering core projectile or combat state machines.
 */
export interface DamageContext {
  readonly sourceType: DamageSourceType;
  readonly sourceFaction: ProjectileFaction;
  readonly targetId: string;
  readonly targetKind: "player" | "enemy" | "table";
  readonly baseDamage: number;
  readonly projectile?: ProjectileConfig;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface DamageResolution {
  finalDamage: number;
  cancelled: boolean;
  multiplier: number;
  appliedModifiers: string[];
  extraEffects: Record<string, unknown>;
}

export type DamageModifierHook = (
  ctx: DamageContext,
  acc: DamageResolution,
) => void;

export class DamagePipeline {
  private readonly hooks: DamageModifierHook[] = [];

  public registerHook(hook: DamageModifierHook): () => void {
    this.hooks.push(hook);
    return () => {
      const idx = this.hooks.indexOf(hook);
      if (idx !== -1) {
        this.hooks.splice(idx, 1);
      }
    };
  }

  public resolve(ctx: DamageContext): DamageResolution {
    const acc: DamageResolution = {
      finalDamage: Math.max(0, ctx.baseDamage),
      cancelled: false,
      multiplier: 1,
      appliedModifiers: [],
      extraEffects: {},
    };

    for (const hook of this.hooks) {
      hook(ctx, acc);
      if (acc.cancelled) {
        acc.finalDamage = 0;
        break;
      }
    }

    if (!acc.cancelled) {
      acc.finalDamage = Math.max(0, acc.finalDamage * acc.multiplier);
    }

    return acc;
  }
}
