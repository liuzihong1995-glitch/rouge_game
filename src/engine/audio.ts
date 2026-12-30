import type { ArtifactForm, ElementType } from "./types/schemas.js";

export const META_STORAGE_KEY = "rouge_game_meta_v1";

export type AudioSfxId =
  | "sfx_sword_cast"
  | "sfx_fire_fan"
  | "sfx_water_staff"
  | "sfx_reload"
  | "sfx_reload_complete"
  | "sfx_dodge_roll"
  | "sfx_blank_pulse"
  | "sfx_table_flip"
  | "sfx_hit_enemy"
  | "sfx_shield_break"
  | "sfx_element_reaction"
  | "sfx_player_hurt"
  | "sfx_pickup"
  | "sfx_chest_open"
  | "sfx_boss_roar"
  | "sfx_boss_kill"
  | "sfx_victory"
  | "sfx_gameover"
  | "sfx_ui_click"
  | "sfx_breakthrough"
  | "sfx_floor_teleport"
  | "sfx_generation_link"
  | "sfx_forge_hammer"
  | "sfx_achievement_unlock"
  | "sfx_chaos_rift_open"
  | "sfx_true_ending_victory"
  | "sfx_pet_evolve"
  | "sfx_god_weapon_fusion";

export type BgmTrackId = "none" | "hub" | "dungeon" | "boss";

export type SimulationAudioEvent =
  | {
      readonly type: "weapon_cast";
      readonly element: ElementType;
      readonly artifactForm: ArtifactForm;
      readonly weaponId?: string;
    }
  | { readonly type: "reload_start" }
  | { readonly type: "reload_complete" }
  | { readonly type: "dodge" }
  | { readonly type: "blank" }
  | { readonly type: "table_flip" }
  | { readonly type: "enemy_hit"; readonly countered: boolean }
  | { readonly type: "shield_break"; readonly countered: boolean }
  | { readonly type: "element_reaction"; readonly reactionId: string }
  | { readonly type: "player_hurt"; readonly armorBroken: boolean }
  | { readonly type: "pickup" }
  | { readonly type: "chest_open" }
  | { readonly type: "boss_enter" }
  | { readonly type: "boss_kill" }
  | { readonly type: "victory" }
  | { readonly type: "gameover" }
  | { readonly type: "ui_click" }
  | { readonly type: "breakthrough" }
  | { readonly type: "floor_transition"; readonly floorNumber: number }
  | { readonly type: "generation_link"; readonly linkId: string }
  | {
      readonly type: "forge_temper";
      readonly kind: "infuse_orb" | "reforge_affix" | "expand_ammo" | "reroll";
    }
  | {
      readonly type: "achievement_unlock";
      readonly achievementId: string;
    }
  | { readonly type: "chaos_rift_open" }
  | { readonly type: "true_ending_victory" }
  | { readonly type: "pet_evolve"; readonly petId: string; readonly stage: 1 | 2 | 3 }
  | { readonly type: "god_weapon_fused"; readonly weaponId: string; readonly recipeId: string };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UnlockEventTargetLike {
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNode;
  resume(): Promise<void> | void;
  close?(): Promise<void> | void;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBiquadFilter(): BiquadFilterNode;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
}

export interface XianxiaAudioOptions {
  /** Custom storage implementation (defaults to globalThis.localStorage when present). */
  storage?: StorageLike | null;
  /** Custom AudioContext factory (defaults to window.AudioContext / webkitAudioContext). */
  audioContextFactory?: (() => AudioContextLike | null) | null;
  /** Event target for first-gesture AudioContext unlock (defaults to window when present). */
  unlockTarget?: UnlockEventTargetLike | null;
  /** Override initial mute state instead of reading persisted preference. */
  initialMuted?: boolean;
  /** Enable/disable BGM scheduler (default true). */
  enableBgm?: boolean;
}

interface PersistedAudioPrefs {
  audioMuted?: boolean;
  autoAimEnabled?: boolean;
  [key: string]: unknown;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getDefaultUnlockTarget(): UnlockEventTargetLike | null {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    return window;
  }
  return null;
}

function createBrowserAudioContext(): AudioContextLike | null {
  if (typeof globalThis === "undefined") {
    return null;
  }
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (typeof Ctor !== "function") {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function readPersistedMetaPrefs(storage?: StorageLike | null): PersistedAudioPrefs {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) {
    return {};
  }
  try {
    const raw = store.getItem(META_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as PersistedAudioPrefs;
    }
  } catch {
    // Ignore corrupted storage or private-mode access errors
  }
  return {};
}

export function writePersistedMetaPref(
  patch: Partial<Pick<PersistedAudioPrefs, "audioMuted" | "autoAimEnabled">>,
  storage?: StorageLike | null,
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) {
    return false;
  }
  try {
    const existing = readPersistedMetaPrefs(store);
    const merged: PersistedAudioPrefs = {
      version: 1,
      ...existing,
      ...patch,
    };
    store.setItem(META_STORAGE_KEY, JSON.stringify(merged));
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the appropriate procedural weapon cast SFX from weapon element & artifactForm.
 */
export function resolveWeaponCastSfx(
  element: ElementType,
  artifactForm: ArtifactForm,
): AudioSfxId {
  if (element === "fire" || artifactForm === "fan" || artifactForm === "talisman") {
    return "sfx_fire_fan";
  }
  if (element === "water" || artifactForm === "staff") {
    return "sfx_water_staff";
  }
  return "sfx_sword_cast";
}

// Ancient Chinese pentatonic frequencies (宫商角徵羽: C D E G A)
const PENTATONIC_DUNGEON_MELODY: readonly (number | null)[] = [
  523.25, null, 587.33, 659.25, 783.99, null, 659.25, 587.33,
  523.25, 440.0, 392.0, null, 440.0, 523.25, 587.33, null,
];
const PENTATONIC_DUNGEON_BASS: readonly (number | null)[] = [
  130.81, null, null, null, 196.0, null, null, null,
  164.81, null, null, null, 146.83, null, 196.0, null,
];

// Urgent Yu-mode (羽调式) pentatonic Boss ostinato (A C D E G)
const PENTATONIC_BOSS_MELODY: readonly (number | null)[] = [
  440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25,
  440.0, 392.0, 440.0, 523.25, 659.25, 587.33, 440.0, null,
];
const PENTATONIC_BOSS_BASS: readonly (number | null)[] = [
  110.0, null, 110.0, null, 130.81, null, 146.83, null,
  110.0, null, 98.0, null, 130.81, null, 164.81, null,
];

// Calm Hub pentatonic motif
const PENTATONIC_HUB_MELODY: readonly (number | null)[] = [
  392.0, null, 440.0, null, 523.25, null, 659.25, null,
  587.33, null, 523.25, null, 440.0, null, 392.0, null,
];

const UNLOCK_EVENTS: readonly string[] = ["pointerdown", "touchstart", "keydown"];

/**
 * Zero-dependency Web Audio API procedural pixel Xianxia audio engine.
 * - Safe silent No-Op in headless / Node / Vitest or unsupported environments.
 * - Unlocks on first pointerdown/touchstart/keydown via AudioContext.resume().
 * - Synthesizes WuXing SFX and lightweight low-interference pentatonic chiptune BGM.
 * - Persists mute preference into `rouge_game_meta_v1`.
 */
export class XianxiaAudioEngine {
  private readonly storage: StorageLike | null;
  private readonly audioContextFactory: () => AudioContextLike | null;
  private readonly unlockTarget: UnlockEventTargetLike | null;
  private readonly enableBgm: boolean;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted: boolean;
  private unlocked = false;
  private unlockListenersAttached = false;
  private currentBgm: BgmTrackId = "none";
  private bgmStepIndex = 0;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;

  constructor(options?: XianxiaAudioOptions) {
    this.storage = options?.storage === undefined ? getDefaultStorage() : options.storage;
    this.audioContextFactory =
      options?.audioContextFactory === undefined
        ? createBrowserAudioContext
        : (options.audioContextFactory ?? (() => null));
    this.unlockTarget =
      options?.unlockTarget === undefined ? getDefaultUnlockTarget() : options.unlockTarget;
    this.enableBgm = options?.enableBgm ?? true;

    if (options?.initialMuted !== undefined) {
      this.muted = Boolean(options.initialMuted);
    } else {
      const prefs = readPersistedMetaPrefs(this.storage);
      this.muted = typeof prefs.audioMuted === "boolean" ? prefs.audioMuted : false;
    }

    this.attachUnlockListeners();
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isUnlocked(): boolean {
    return this.unlocked;
  }

  public get activeBgmTrack(): BgmTrackId {
    return this.currentBgm;
  }

  public get hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  public setMuted(muted: boolean): boolean {
    this.muted = Boolean(muted);
    writePersistedMetaPref({ audioMuted: this.muted }, this.storage);
    this.syncMasterGain();
    if (this.muted) {
      this.stopBgmTimer();
    } else if (this.currentBgm !== "none" && this.unlocked) {
      this.startBgmTimer();
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  /**
   * Unlocks / resumes the Web Audio pipeline on first user gesture (iOS Safari / Android Chrome).
   * Safe no-op in headless environments.
   */
  public unlock(): boolean {
    if (this.disposed) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return false;
    }
    this.unlocked = true;
    this.detachUnlockListeners();

    try {
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const res = ctx.resume();
        if (res && typeof (res as Promise<void>).catch === "function") {
          void (res as Promise<void>).catch(() => {
            // Ignore autoplay rejection in restricted environments
          });
        }
      }
    } catch {
      // Safe fallback
    }

    this.syncMasterGain();
    if (!this.muted && this.currentBgm !== "none") {
      this.startBgmTimer();
    }
    return true;
  }

  public setBgmTrack(track: BgmTrackId): void {
    if (this.currentBgm === track) {
      return;
    }
    this.currentBgm = track;
    this.bgmStepIndex = 0;
    this.stopBgmTimer();
    if (track !== "none" && !this.muted && this.unlocked && this.enableBgm) {
      this.startBgmTimer();
    }
  }

  public handleSimulationEvent(event: SimulationAudioEvent): void {
    switch (event.type) {
      case "weapon_cast":
        this.playSfx(resolveWeaponCastSfx(event.element, event.artifactForm));
        break;
      case "reload_start":
        this.playSfx("sfx_reload");
        break;
      case "reload_complete":
        this.playSfx("sfx_reload_complete");
        break;
      case "dodge":
        this.playSfx("sfx_dodge_roll");
        break;
      case "blank":
        this.playSfx("sfx_blank_pulse");
        break;
      case "table_flip":
        this.playSfx("sfx_table_flip");
        break;
      case "enemy_hit":
        this.playSfx("sfx_hit_enemy", { countered: event.countered });
        break;
      case "shield_break":
        this.playSfx("sfx_shield_break", { countered: event.countered });
        break;
      case "element_reaction":
        this.playSfx("sfx_element_reaction", { reactionId: event.reactionId });
        break;
      case "player_hurt":
        this.playSfx("sfx_player_hurt");
        break;
      case "pickup":
        this.playSfx("sfx_pickup");
        break;
      case "chest_open":
        this.playSfx("sfx_chest_open");
        break;
      case "boss_enter":
        this.playSfx("sfx_boss_roar");
        break;
      case "boss_kill":
        this.playSfx("sfx_boss_kill");
        break;
      case "victory":
        this.playSfx("sfx_victory");
        break;
      case "gameover":
        this.playSfx("sfx_gameover");
        break;
      case "ui_click":
        this.playSfx("sfx_ui_click");
        break;
      case "breakthrough":
        this.playSfx("sfx_breakthrough");
        break;
      case "floor_transition":
        this.playSfx("sfx_floor_teleport");
        break;
      case "generation_link":
        this.playSfx("sfx_generation_link");
        break;
      case "forge_temper":
        this.playSfx("sfx_forge_hammer");
        break;
      case "achievement_unlock":
        this.playSfx("sfx_achievement_unlock");
        break;
      case "chaos_rift_open":
        this.playSfx("sfx_chaos_rift_open");
        break;
      case "true_ending_victory":
        this.playSfx("sfx_true_ending_victory");
        break;
      case "pet_evolve":
        this.playSfx("sfx_pet_evolve");
        break;
      case "god_weapon_fused":
        this.playSfx("sfx_god_weapon_fusion");
        break;
    }
  }

  public playSfx(
    id: AudioSfxId,
    options?: { countered?: boolean; reactionId?: string },
  ): boolean {
    if (this.disposed || this.muted) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) {
      return false;
    }
    if (ctx.state === "suspended") {
      // Do not queue noisy bursts before gesture unlock
      return false;
    }

    const t = ctx.currentTime;
    try {
      switch (id) {
        case "sfx_sword_cast":
          this.synthTone(ctx, this.sfxGain, "triangle", 1180, 620, t, 0.085, 0.22);
          this.synthTone(ctx, this.sfxGain, "square", 1568, 987, t, 0.045, 0.08);
          break;

        case "sfx_fire_fan":
          this.synthNoise(ctx, this.sfxGain, t, 0.14, 0.24, 900, "bandpass");
          this.synthTone(ctx, this.sfxGain, "sawtooth", 310, 95, t, 0.13, 0.16);
          break;

        case "sfx_water_staff":
          this.synthTone(ctx, this.sfxGain, "triangle", 880, 1318.5, t, 0.11, 0.2);
          this.synthTone(ctx, this.sfxGain, "sine", 1760, 1174.7, t + 0.02, 0.12, 0.14);
          break;

        case "sfx_reload":
          this.synthNoise(ctx, this.sfxGain, t, 0.12, 0.12, 650, "bandpass");
          this.synthTone(ctx, this.sfxGain, "sine", 330, 440, t, 0.1, 0.1);
          break;

        case "sfx_reload_complete":
          this.synthTone(ctx, this.sfxGain, "triangle", 783.99, 783.99, t, 0.08, 0.16);
          this.synthTone(ctx, this.sfxGain, "sine", 1046.5, 1046.5, t + 0.055, 0.12, 0.18);
          break;

        case "sfx_dodge_roll":
          this.synthNoise(ctx, this.sfxGain, t, 0.13, 0.18, 1350, "bandpass");
          this.synthTone(ctx, this.sfxGain, "sine", 420, 210, t, 0.1, 0.09);
          break;

        case "sfx_blank_pulse":
          this.synthTone(ctx, this.sfxGain, "sine", 220, 110, t, 0.34, 0.28);
          this.synthTone(ctx, this.sfxGain, "triangle", 659.25, 1318.5, t, 0.24, 0.2);
          this.synthNoise(ctx, this.sfxGain, t, 0.18, 0.16, 1800, "highpass");
          break;

        case "sfx_table_flip":
          this.synthNoise(ctx, this.sfxGain, t, 0.16, 0.26, 320, "lowpass");
          this.synthTone(ctx, this.sfxGain, "triangle", 150, 58, t, 0.16, 0.26);
          break;

        case "sfx_hit_enemy":
          if (options?.countered) {
            this.synthTone(ctx, this.sfxGain, "square", 740, 1174, t, 0.065, 0.14);
            this.synthTone(ctx, this.sfxGain, "triangle", 1480, 1760, t + 0.015, 0.06, 0.12);
          } else {
            this.synthTone(ctx, this.sfxGain, "square", 360, 180, t, 0.055, 0.14);
          }
          break;

        case "sfx_shield_break":
          this.synthArpeggio(ctx, this.sfxGain, [1046.5, 1318.5, 1568, 2093], t, 0.035, 0.09, "triangle", 0.2);
          this.synthTone(ctx, this.sfxGain, "sawtooth", 240, 80, t, 0.2, 0.18);
          this.synthNoise(ctx, this.sfxGain, t, 0.14, 0.2, 2400, "highpass");
          break;

        case "sfx_element_reaction": {
          const chord =
            options?.reactionId === "react_hanfeng"
              ? [659.25, 783.99, 1046.5, 1318.5]
              : options?.reactionId === "react_rongyan" || options?.reactionId === "furnace_blast"
                ? [261.63, 329.63, 392.0, 523.25]
                : [523.25, 659.25, 783.99, 1046.5];
          this.synthArpeggio(ctx, this.sfxGain, chord, t, 0.032, 0.14, "triangle", 0.2);
          this.synthNoise(ctx, this.sfxGain, t, 0.12, 0.12, 1100, "bandpass");
          break;
        }

        case "sfx_player_hurt":
          this.synthTone(ctx, this.sfxGain, "sawtooth", 210, 92, t, 0.18, 0.24);
          this.synthTone(ctx, this.sfxGain, "square", 160, 75, t + 0.03, 0.15, 0.16);
          break;

        case "sfx_pickup":
          this.synthArpeggio(ctx, this.sfxGain, [523.25, 659.25, 783.99], t, 0.04, 0.09, "triangle", 0.18);
          break;

        case "sfx_chest_open":
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 587.33, 659.25, 783.99, 1046.5],
            t,
            0.055,
            0.14,
            "triangle",
            0.2,
          );
          break;

        case "sfx_boss_roar":
          this.synthTone(ctx, this.sfxGain, "sawtooth", 140, 68, t, 0.42, 0.24);
          this.synthTone(ctx, this.sfxGain, "sine", 196, 98, t + 0.04, 0.46, 0.22);
          this.synthNoise(ctx, this.sfxGain, t, 0.35, 0.18, 420, "lowpass");
          break;

        case "sfx_boss_kill":
          this.synthTone(ctx, this.sfxGain, "sine", 196, 98, t, 0.4, 0.24);
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 659.25, 783.99, 880, 1046.5],
            t + 0.05,
            0.07,
            0.2,
            "triangle",
            0.22,
          );
          break;

        case "sfx_victory":
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.5],
            t,
            0.08,
            0.24,
            "triangle",
            0.22,
          );
          break;

        case "sfx_gameover":
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 440, 392, 329.63, 261.63],
            t,
            0.11,
            0.24,
            "triangle",
            0.2,
          );
          break;

        case "sfx_ui_click":
          this.synthTone(ctx, this.sfxGain, "triangle", 783.99, 659.25, t, 0.045, 0.12);
          break;

        case "sfx_breakthrough":
          // Crisp ascending Xianxia pentatonic jade-bell chime + harmonic shimmer
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98],
            t,
            0.055,
            0.22,
            "triangle",
            0.2,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 1046.5, 2093.0, t + 0.18, 0.34, 0.14);
          break;

        case "sfx_floor_teleport":
          // Ethereal portal sweep + resonant harmonic chord
          this.synthTone(ctx, this.sfxGain, "sine", 261.63, 783.99, t, 0.32, 0.2);
          this.synthTone(ctx, this.sfxGain, "triangle", 392.0, 1046.5, t + 0.05, 0.3, 0.16);
          this.synthNoise(ctx, this.sfxGain, t, 0.24, 0.12, 1600, "bandpass");
          break;

        case "sfx_generation_link":
          // Crystalline WuXing generation harmonic chime (ascending pentatonic resonance)
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [587.33, 783.99, 1046.5, 1318.5],
            t,
            0.036,
            0.16,
            "triangle",
            0.19,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 1174.66, 1567.98, t + 0.06, 0.24, 0.13);
          break;

        case "sfx_forge_hammer":
          // Crisp Spirit Forge anvil strike + metallic ring + ember hiss
          this.synthTone(ctx, this.sfxGain, "triangle", 190, 72, t, 0.13, 0.26);
          this.synthTone(ctx, this.sfxGain, "square", 1320, 880, t, 0.16, 0.14);
          this.synthTone(ctx, this.sfxGain, "sine", 2093, 1760, t + 0.01, 0.26, 0.13);
          this.synthNoise(ctx, this.sfxGain, t + 0.02, 0.18, 0.14, 2200, "highpass");
          break;

        case "sfx_achievement_unlock":
          // Clear, bright Xianxia jade-chime ascending arpeggio
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [659.25, 783.99, 1046.5, 1318.5, 1567.98],
            t,
            0.048,
            0.22,
            "triangle",
            0.21,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 1567.98, 2093.0, t + 0.18, 0.3, 0.14);
          break;

        case "sfx_chaos_rift_open":
          // Ethereal void tear swell + purple-gold resonant Xianxia harmonic shimmer
          this.synthTone(ctx, this.sfxGain, "sawtooth", 110.0, 220.0, t, 0.42, 0.18);
          this.synthTone(ctx, this.sfxGain, "sine", 196.0, 587.33, t + 0.04, 0.45, 0.18);
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [392.0, 523.25, 659.25, 880.0, 1174.66],
            t + 0.08,
            0.055,
            0.24,
            "triangle",
            0.19,
          );
          this.synthNoise(ctx, this.sfxGain, t, 0.36, 0.14, 1400, "bandpass");
          break;

        case "sfx_true_ending_victory":
          // Grand radiant Xianxia pentatonic celestial ascension chord fanfare
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98],
            t,
            0.068,
            0.34,
            "triangle",
            0.22,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 523.25, 1046.5, t + 0.16, 0.56, 0.18);
          this.synthTone(ctx, this.sfxGain, "sine", 783.99, 1567.98, t + 0.24, 0.52, 0.15);
          this.synthTone(ctx, this.sfxGain, "triangle", 1046.5, 2093.0, t + 0.34, 0.48, 0.14);
          break;

        case "sfx_pet_evolve":
          // Crisp, radiant pentatonic jade-spirit ascension chime for companion pet evolution
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [587.33, 783.99, 1046.5, 1174.66, 1567.98, 2093.0],
            t,
            0.045,
            0.22,
            "triangle",
            0.2,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 1174.66, 2349.32, t + 0.14, 0.34, 0.14);
          break;

        case "sfx_god_weapon_fusion":
          // Spirit Forge heavy anvil strike + golden celestial ascension fanfare for God Weapon fusion
          this.synthTone(ctx, this.sfxGain, "triangle", 220, 78, t, 0.15, 0.26);
          this.synthTone(ctx, this.sfxGain, "square", 1567.98, 1046.5, t, 0.18, 0.14);
          this.synthNoise(ctx, this.sfxGain, t + 0.02, 0.2, 0.16, 2000, "highpass");
          this.synthArpeggio(
            ctx,
            this.sfxGain,
            [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0],
            t + 0.07,
            0.052,
            0.28,
            "triangle",
            0.22,
          );
          this.synthTone(ctx, this.sfxGain, "sine", 783.99, 1567.98, t + 0.2, 0.44, 0.16);
          break;
      }
      return true;
    } catch {
      return false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopBgmTimer();
    this.detachUnlockListeners();
    if (this.ctx && typeof this.ctx.close === "function") {
      try {
        const res = this.ctx.close();
        if (res && typeof (res as Promise<void>).catch === "function") {
          void (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore close errors
      }
    }
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.noiseBuffer = null;
  }

  private readonly onFirstGesture = (): void => {
    this.unlock();
  };

  private attachUnlockListeners(): void {
    if (this.unlockListenersAttached || !this.unlockTarget) {
      return;
    }
    for (const evt of UNLOCK_EVENTS) {
      this.unlockTarget.addEventListener(evt, this.onFirstGesture, { passive: true });
    }
    this.unlockListenersAttached = true;
  }

  private detachUnlockListeners(): void {
    if (!this.unlockListenersAttached || !this.unlockTarget) {
      return;
    }
    for (const evt of UNLOCK_EVENTS) {
      this.unlockTarget.removeEventListener(evt, this.onFirstGesture);
    }
    this.unlockListenersAttached = false;
  }

  private ensureContext(): AudioContextLike | null {
    if (this.ctx) {
      return this.ctx;
    }
    const created = this.audioContextFactory();
    if (!created) {
      return null;
    }
    try {
      const master = created.createGain();
      const sfx = created.createGain();
      const bgm = created.createGain();

      master.gain.value = this.muted ? 0 : 1;
      sfx.gain.value = 0.34;
      bgm.gain.value = 0.075;

      sfx.connect(master);
      bgm.connect(master);
      master.connect(created.destination);

      this.ctx = created;
      this.masterGain = master;
      this.sfxGain = sfx;
      this.bgmGain = bgm;
      return created;
    } catch {
      return null;
    }
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) {
      return;
    }
    try {
      this.masterGain.gain.value = this.muted ? 0 : 1;
    } catch {
      // Ignore audio param errors in mock contexts
    }
  }

  private getNoiseBuffer(ctx: AudioContextLike): AudioBuffer {
    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }
    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const length = Math.floor(sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic PRNG white noise buffer
    let seed = 0x12345678;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private synthTone(
    ctx: AudioContextLike,
    dest: AudioNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (Math.abs(endFreq - startFreq) > 1e-2) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + Math.max(0.01, durationSec),
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.012, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.02, durationSec));

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  private synthNoise(
    ctx: AudioContextLike,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    peakGain: number,
    filterFreq: number,
    filterType: BiquadFilterType,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.02, durationSec));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  }

  private synthArpeggio(
    ctx: AudioContextLike,
    dest: AudioNode,
    freqs: readonly number[],
    startTime: number,
    stepSec: number,
    noteDurationSec: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    for (let i = 0; i < freqs.length; i++) {
      const freq = freqs[i]!;
      this.synthTone(ctx, dest, type, freq, freq, startTime + i * stepSec, noteDurationSec, peakGain);
    }
  }

  private startBgmTimer(): void {
    if (!this.enableBgm || this.bgmTimer !== null || this.muted || this.currentBgm === "none") {
      return;
    }
    const stepMs =
      this.currentBgm === "boss" ? 165 : this.currentBgm === "hub" ? 320 : 220;

    this.playBgmStep();
    this.bgmTimer = setInterval(() => {
      this.playBgmStep();
    }, stepMs);
  }

  private stopBgmTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playBgmStep(): void {
    if (this.disposed || this.muted || this.currentBgm === "none") {
      return;
    }
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || ctx.state === "suspended") {
      return;
    }

    const idx = this.bgmStepIndex;
    this.bgmStepIndex = (this.bgmStepIndex + 1) % 16;
    const t = ctx.currentTime;

    try {
      if (this.currentBgm === "boss") {
        const mel = PENTATONIC_BOSS_MELODY[idx];
        const bass = PENTATONIC_BOSS_BASS[idx];
        if (mel) {
          this.synthTone(ctx, this.bgmGain, "square", mel, mel, t, 0.13, 0.22);
        }
        if (bass) {
          this.synthTone(ctx, this.bgmGain, "triangle", bass, bass, t, 0.15, 0.34);
        }
      } else if (this.currentBgm === "hub") {
        const mel = PENTATONIC_HUB_MELODY[idx];
        if (mel) {
          this.synthTone(ctx, this.bgmGain, "sine", mel, mel, t, 0.28, 0.25);
        }
      } else {
        const mel = PENTATONIC_DUNGEON_MELODY[idx];
        const bass = PENTATONIC_DUNGEON_BASS[idx];
        if (mel) {
          this.synthTone(ctx, this.bgmGain, "triangle", mel, mel, t, 0.18, 0.28);
        }
        if (bass) {
          this.synthTone(ctx, this.bgmGain, "sine", bass, bass, t, 0.24, 0.3);
        }
      }
    } catch {
      // Safe fallback
    }
  }
}
