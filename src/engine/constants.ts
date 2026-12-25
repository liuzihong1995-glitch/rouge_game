export const TILE_SIZE = 24;
export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const FIXED_DT_MS = 1000 / FIXED_HZ;
export const MAX_FRAME_DELTA_MS = 100;

/**
 * Three-layer visual readability palette frozen in docs/architecture.md §4.1.
 */
export const PALETTE = {
  background: {
    floor: "#1E222D",
    floorAlt: "#232836",
    wall: "#363D52",
    wallTop: "#49526D",
    wallBorder: "#232838",
    pit: "#0D0F14",
    pitRim: "#1B1F2B",
    spikes: "#525C73",
    secretCrack: "#596482",
  },
  actor: {
    player: "#4FD1C5",
    playerOutline: "#134E4A",
    playerRollOutline: "#F8FAFC",
    enemy: "#A78BFA",
    enemyShotgun: "#C084FC",
    enemySniper: "#818CF8",
    enemyOutline: "#2E1065",
    boss: "#F472B6",
    table: "#B47B44",
    tableOutline: "#5C3A1E",
    tableFlipped: "#D2955A",
    tableDamaged: "#8B5A2B",
    weaponBody: "#CBD5E1",
    weaponAccent: "#64748B",
    weaponMuzzle: "#FDE047",
  },
  playerProjectile: {
    core: "#E8FFFF",
    outline: "#29D3FF",
    altOutline: "#F5B82E",
  },
  enemyProjectile: {
    core: "#FFF3D6",
    outline: "#FF3B30",
    altOutline: "#FF7A1A",
    telegraphLine: "#FF3B30",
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
    accent: "#F5B82E",
  },
} as const;
