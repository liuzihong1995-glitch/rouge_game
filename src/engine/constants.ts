import type { ElementType, WuXingElement } from "./types/schemas.js";

export const TILE_SIZE = 24;
export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const FIXED_DT_MS = 1000 / FIXED_HZ;
export const MAX_FRAME_DELTA_MS = 100;

export interface ElementPaletteEntry {
  readonly label: string;
  readonly core: string;
  readonly outline: string;
  readonly enemyOutline: string;
  readonly enemyCore: string;
  readonly mark: string;
}

/**
 * Frozen v1.1 WuXing color palette (docs/architecture.md §5.2):
 * 金=亮白金/明黄 (#F5D042), 木=翠青 (#34D399), 水=冰蓝 (#38BDF8),
 * 火=赤橙 (#FB7128), 土=琥珀棕 (#D99B38), 无属性=灵白/青灰 (#94A3B8).
 * Enemy projectiles ALWAYS keep high-contrast warm red/orange danger outlines.
 */
export const WUXING_PALETTE: Readonly<Record<ElementType, ElementPaletteEntry>> = {
  metal: {
    label: "金",
    core: "#FFFDF0",
    outline: "#F5D042",
    enemyOutline: "#FF3B30",
    enemyCore: "#FFF8DC",
    mark: "#F5D042",
  },
  wood: {
    label: "木",
    core: "#E8FFF1",
    outline: "#34D399",
    enemyOutline: "#FF3B30",
    enemyCore: "#F0FFF4",
    mark: "#34D399",
  },
  water: {
    label: "水",
    core: "#E8F8FF",
    outline: "#38BDF8",
    enemyOutline: "#FF3B30",
    enemyCore: "#F0F9FF",
    mark: "#38BDF8",
  },
  fire: {
    label: "火",
    core: "#FFF0E5",
    outline: "#FB7128",
    enemyOutline: "#FF2D20",
    enemyCore: "#FFF3D6",
    mark: "#FB7128",
  },
  earth: {
    label: "土",
    core: "#FFF4DE",
    outline: "#D99B38",
    enemyOutline: "#FF3B30",
    enemyCore: "#FEF3C7",
    mark: "#D99B38",
  },
  none: {
    label: "无",
    core: "#E8FFFF",
    outline: "#94A3B8",
    enemyOutline: "#FF3B30",
    enemyCore: "#FFF3D6",
    mark: "#94A3B8",
  },
};

export const WUXING_ELEMENTS: readonly WuXingElement[] = [
  "metal",
  "wood",
  "water",
  "fire",
  "earth",
];

/**
 * Three-layer + element VFX readability palette (docs/architecture.md §5.1).
 */
export const PALETTE = {
  background: {
    floor: "#1C2029",
    floorAlt: "#222733",
    wall: "#363E4F",
    wallTop: "#49536A",
    wallBorder: "#232936",
    pit: "#0B0D12",
    pitRim: "#1B1F2B",
    spikes: "#525C73",
    secretCrack: "#5D6985",
  },
  actor: {
    player: "#5EEAD4",
    playerOutline: "#134E4A",
    playerRollOutline: "#F8FAFC",
    enemy: "#A78BFA",
    enemyWood: "#4ADE80",
    enemyFire: "#FB923C",
    enemyEarth: "#C2955B",
    enemyOutline: "#1E1B4B",
    boss: "#F472B6",
    table: "#8B7E6A",
    tableOutline: "#474036",
    tableFlipped: "#A69882",
    tableDamaged: "#6E6353",
    weaponBody: "#CBD5E1",
    weaponAccent: "#64748B",
    weaponMuzzle: "#FDE047",
  },
  enemyProjectile: {
    core: "#FFF3D6",
    outline: "#FF3B30",
    altOutline: "#FF6B2B",
    telegraphLine: "#FF3B30",
  },
  elementVfx: {
    fenlin: "#FF6B35",
    hanfeng: "#7DD3FC",
    rongyan: "#EA580C",
    lingze: "#4ADE80",
    zhenyue: "#EAB308",
  },
  ui: {
    white: "#F8FAFC",
    muted: "#94A3B8",
    panelBg: "#0F172A",
    panelBorder: "#334155",
    heart: "#EF4444",
    heartEmpty: "#451A1A",
    armor: "#60A5FA",
    blank: "#38BDF8",
    accent: "#F5D042",
  },
} as const;
