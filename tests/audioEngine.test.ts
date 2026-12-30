import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  META_STORAGE_KEY,
  XianxiaAudioEngine,
  resolveWeaponCastSfx,
  type AudioContextLike,
  type StorageLike,
  type UnlockEventTargetLike,
} from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function createMemoryStorage(initial?: Record<string, string>): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function createFakeUnlockTarget(): UnlockEventTargetLike & {
  listeners: Map<string, Set<EventListenerOrEventListenerObject>>;
  dispatch(type: string): void;
} {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    listeners,
    addEventListener(type, listener) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type) {
      const set = listeners.get(type);
      if (!set) return;
      for (const listener of [...set]) {
        if (typeof listener === "function") {
          listener({ type } as Event);
        } else {
          listener.handleEvent({ type } as Event);
        }
      }
    },
  };
}

function createMockAudioContext(initialState: "suspended" | "running" = "suspended") {
  let state: string = initialState;
  const resumeSpy = vi.fn(() => {
    state = "running";
    return Promise.resolve();
  });
  const closeSpy = vi.fn(() => Promise.resolve());
  const oscStarts = vi.fn();
  const noiseStarts = vi.fn();

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 1.0,
    sampleRate: 22050,
    destination: {} as AudioNode,
    resume: resumeSpy,
    close: closeSpy,
    createOscillator: () =>
      ({
        type: "triangle",
        frequency: makeParam(440),
        connect: vi.fn(),
        start: oscStarts,
        stop: vi.fn(),
      }) as unknown as OscillatorNode,
    createGain: () =>
      ({
        gain: makeParam(1),
        connect: vi.fn(),
      }) as unknown as GainNode,
    createBiquadFilter: () =>
      ({
        type: "lowpass",
        frequency: makeParam(800),
        connect: vi.fn(),
      }) as unknown as BiquadFilterNode,
    createBuffer: (_channels, length) =>
      ({
        getChannelData: () => new Float32Array(length),
      }) as unknown as AudioBuffer,
    createBufferSource: () =>
      ({
        buffer: null,
        connect: vi.fn(),
        start: noiseStarts,
        stop: vi.fn(),
      }) as unknown as AudioBufferSourceNode,
  };

  return { ctx, resumeSpy, closeSpy, oscStarts, noiseStarts };
}

describe("XianxiaAudioEngine (Web Audio SFX/BGM, Headless No-Op, Unlock & Persistence)", () => {
  it("operates as a safe silent No-Op in headless Node environment without AudioContext or localStorage", () => {
    const engine = new XianxiaAudioEngine({
      audioContextFactory: null,
      storage: null,
      unlockTarget: null,
    });

    expect(engine.hasAudioContext).toBe(false);
    expect(engine.isMuted).toBe(false);
    expect(engine.unlock()).toBe(false);
    expect(engine.playSfx("sfx_sword_cast")).toBe(false);
    expect(engine.playSfx("sfx_fire_fan")).toBe(false);
    expect(engine.playSfx("sfx_water_staff")).toBe(false);
    expect(engine.playSfx("sfx_shield_break")).toBe(false);
    expect(engine.playSfx("sfx_victory")).toBe(false);
    expect(engine.playSfx("sfx_breakthrough")).toBe(false);
    expect(engine.playSfx("sfx_floor_teleport")).toBe(false);
    expect(engine.playSfx("sfx_generation_link")).toBe(false);
    expect(engine.playSfx("sfx_forge_hammer")).toBe(false);
    expect(engine.playSfx("sfx_achievement_unlock")).toBe(false);
    expect(engine.playSfx("sfx_chaos_rift_open")).toBe(false);
    expect(engine.playSfx("sfx_true_ending_victory")).toBe(false);
    expect(engine.playSfx("sfx_pet_evolve")).toBe(false);
    expect(engine.playSfx("sfx_god_weapon_fusion")).toBe(false);
    expect(() => engine.handleSimulationEvent({ type: "breakthrough" })).not.toThrow();
    expect(() => engine.handleSimulationEvent({ type: "floor_transition", floorNumber: 2 })).not.toThrow();
    expect(() =>
      engine.handleSimulationEvent({ type: "generation_link", linkId: "gen_wood_to_fire" }),
    ).not.toThrow();
    expect(() =>
      engine.handleSimulationEvent({ type: "forge_temper", kind: "infuse_orb" }),
    ).not.toThrow();
    expect(() =>
      engine.handleSimulationEvent({
        type: "achievement_unlock",
        achievementId: "ach_first_boss_kill",
      }),
    ).not.toThrow();
    expect(() => engine.handleSimulationEvent({ type: "chaos_rift_open" })).not.toThrow();
    expect(() => engine.handleSimulationEvent({ type: "true_ending_victory" })).not.toThrow();
    expect(() =>
      engine.handleSimulationEvent({
        type: "pet_evolve",
        petId: "pet_metal_sword_spirit",
        stage: 3,
      }),
    ).not.toThrow();
    expect(() =>
      engine.handleSimulationEvent({
        type: "god_weapon_fused",
        weaponId: "wpn_god_taiyi_frost_sword",
        recipeId: "fusion_taiyi_frost_sword",
      }),
    ).not.toThrow();

    engine.setBgmTrack("dungeon");
    expect(engine.activeBgmTrack).toBe("dungeon");
    expect(engine.toggleMute()).toBe(true);
    expect(engine.isMuted).toBe(true);

    engine.dispose();
  });

  it("unlocks AudioContext via resume() on first pointerdown/touchstart/keydown and synthesizes all Xianxia SFX & BGM", () => {
    const target = createFakeUnlockTarget();
    const mock = createMockAudioContext("suspended");
    const storage = createMemoryStorage();

    const engine = new XianxiaAudioEngine({
      audioContextFactory: () => mock.ctx,
      unlockTarget: target,
      storage,
      enableBgm: true,
    });

    // Registers all 3 gesture listeners
    expect(target.listeners.get("pointerdown")?.size).toBe(1);
    expect(target.listeners.get("touchstart")?.size).toBe(1);
    expect(target.listeners.get("keydown")?.size).toBe(1);

    // Trigger first touchstart gesture -> calls AudioContext.resume() and detaches listeners
    target.dispatch("touchstart");
    expect(mock.resumeSpy).toHaveBeenCalledTimes(1);
    expect(engine.isUnlocked).toBe(true);
    expect(target.listeners.get("pointerdown")?.size).toBe(0);
    expect(target.listeners.get("touchstart")?.size).toBe(0);
    expect(target.listeners.get("keydown")?.size).toBe(0);

    // Weapon cast dispatch
    expect(resolveWeaponCastSfx("metal", "flying_sword")).toBe("sfx_sword_cast");
    expect(resolveWeaponCastSfx("fire", "fan")).toBe("sfx_fire_fan");
    expect(resolveWeaponCastSfx("water", "staff")).toBe("sfx_water_staff");

    // Play every procedural SFX event cleanly
    expect(engine.playSfx("sfx_sword_cast")).toBe(true);
    expect(engine.playSfx("sfx_fire_fan")).toBe(true);
    expect(engine.playSfx("sfx_water_staff")).toBe(true);
    expect(engine.playSfx("sfx_reload")).toBe(true);
    expect(engine.playSfx("sfx_reload_complete")).toBe(true);
    expect(engine.playSfx("sfx_dodge_roll")).toBe(true);
    expect(engine.playSfx("sfx_blank_pulse")).toBe(true);
    expect(engine.playSfx("sfx_table_flip")).toBe(true);
    expect(engine.playSfx("sfx_hit_enemy", { countered: true })).toBe(true);
    expect(engine.playSfx("sfx_shield_break", { countered: true })).toBe(true);
    expect(engine.playSfx("sfx_element_reaction", { reactionId: "react_hanfeng" })).toBe(true);
    expect(engine.playSfx("sfx_player_hurt")).toBe(true);
    expect(engine.playSfx("sfx_pickup")).toBe(true);
    expect(engine.playSfx("sfx_chest_open")).toBe(true);
    expect(engine.playSfx("sfx_boss_roar")).toBe(true);
    expect(engine.playSfx("sfx_boss_kill")).toBe(true);
    expect(engine.playSfx("sfx_victory")).toBe(true);
    expect(engine.playSfx("sfx_gameover")).toBe(true);
    expect(engine.playSfx("sfx_ui_click")).toBe(true);
    expect(engine.playSfx("sfx_breakthrough")).toBe(true);
    expect(engine.playSfx("sfx_floor_teleport")).toBe(true);
    expect(engine.playSfx("sfx_generation_link")).toBe(true);
    expect(engine.playSfx("sfx_forge_hammer")).toBe(true);
    expect(engine.playSfx("sfx_achievement_unlock")).toBe(true);
    expect(engine.playSfx("sfx_chaos_rift_open")).toBe(true);
    expect(engine.playSfx("sfx_true_ending_victory")).toBe(true);
    expect(engine.playSfx("sfx_pet_evolve")).toBe(true);
    expect(engine.playSfx("sfx_god_weapon_fusion")).toBe(true);

    expect(mock.oscStarts.mock.calls.length).toBeGreaterThan(20);
    expect(mock.noiseStarts.mock.calls.length).toBeGreaterThan(5);

    // Start dungeon & boss BGM loops cleanly, mute blocks SFX
    engine.setBgmTrack("dungeon");
    engine.setBgmTrack("boss");
    expect(engine.toggleMute()).toBe(true);
    expect(engine.playSfx("sfx_sword_cast")).toBe(false);
    expect(engine.playSfx("sfx_breakthrough")).toBe(false);
    expect(engine.playSfx("sfx_floor_teleport")).toBe(false);
    expect(engine.playSfx("sfx_generation_link")).toBe(false);
    expect(engine.playSfx("sfx_forge_hammer")).toBe(false);
    expect(engine.playSfx("sfx_achievement_unlock")).toBe(false);
    expect(engine.playSfx("sfx_chaos_rift_open")).toBe(false);
    expect(engine.playSfx("sfx_true_ending_victory")).toBe(false);
    expect(engine.playSfx("sfx_pet_evolve")).toBe(false);
    expect(engine.playSfx("sfx_god_weapon_fusion")).toBe(false);

    engine.dispose();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
  });

  it("persists mute preference to localStorage under rouge_game_meta_v1 and recovers from corrupted storage", () => {
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 42,
        audioMuted: true,
      }),
    });

    // Restores persisted muted=true
    const engine1 = new XianxiaAudioEngine({
      storage,
      audioContextFactory: null,
      unlockTarget: null,
    });
    expect(engine1.isMuted).toBe(true);

    // Toggling mute updates audioMuted while preserving existing meta fields
    engine1.toggleMute();
    expect(engine1.isMuted).toBe(false);
    const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(saved.audioMuted).toBe(false);
    expect(saved.daoEssence).toBe(42);
    engine1.dispose();

    // Corrupted JSON falls back safely to muted=false without throwing
    const badStorage = createMemoryStorage({ [META_STORAGE_KEY]: "{not-json" });
    const engine2 = new XianxiaAudioEngine({
      storage: badStorage,
      audioContextFactory: null,
      unlockTarget: null,
    });
    expect(engine2.isMuted).toBe(false);
    engine2.dispose();
  });

  it("emits pure DOM-free SimulationAudioEvents from FloorRunSimulation for combat actions", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 111 });
    sim.drainAudioEvents();

    // Fire sword, dodge roll, and trigger blank
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 80,
        aimWorldY: sim.player.y,
        fireHeld: true,
        firePressed: true,
        blankPressed: true,
      }),
    );
    sim.step(FIXED_DT, createEmptyInput({ rollPressed: true }));

    const events = sim.drainAudioEvents();
    expect(events.some((e) => e.type === "weapon_cast" && e.element === "metal")).toBe(true);
    expect(events.some((e) => e.type === "blank")).toBe(true);
    expect(events.some((e) => e.type === "dodge")).toBe(true);
    // Queue is cleared after draining
    expect(sim.drainAudioEvents()).toHaveLength(0);
  });
});
