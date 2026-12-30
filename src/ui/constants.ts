import type {
  ArtifactForm,
  CodexCategory,
  CultivationArtRarity,
  CultivationRealmId,
  ForgeOptionKind,
  MetaUnlockCategory,
  PetStage,
  RoomType,
  RunMode,
  TowerAnomalySeverity,
  WuXingElement,
} from "./contract.js";

export interface MetaUnlockCategoryMeta {
  readonly label: string;
  readonly glyph: string;
  readonly color: string;
}

export const META_UNLOCK_CATEGORY_META: Readonly<
  Record<MetaUnlockCategory, MetaUnlockCategoryMeta>
> = {
  character: { label: "修士", glyph: "修", color: "#F5D042" },
  weapon: { label: "法器", glyph: "器", color: "#FB7128" },
  item: { label: "法宝", glyph: "宝", color: "#38BDF8" },
  blessing: { label: "祝福", glyph: "福", color: "#34D399" },
};

export interface ElementTheme {
  readonly element: WuXingElement;
  readonly label: string;
  readonly shortLabel: string;
  readonly coreColor: string;
  readonly outlineColor: string;
  readonly darkColor: string;
  readonly spriteCol: number | null;
}

export const WUXING_THEMES: Readonly<Record<WuXingElement, ElementTheme>> = {
  metal: {
    element: "metal",
    label: "金灵",
    shortLabel: "金",
    coreColor: "#FFFDF0",
    outlineColor: "#F5D042",
    darkColor: "#B8860B",
    spriteCol: 0,
  },
  wood: {
    element: "wood",
    label: "木灵",
    shortLabel: "木",
    coreColor: "#E8FFF1",
    outlineColor: "#34D399",
    darkColor: "#0F766E",
    spriteCol: 1,
  },
  water: {
    element: "water",
    label: "水灵",
    shortLabel: "水",
    coreColor: "#E8F8FF",
    outlineColor: "#38BDF8",
    darkColor: "#0369A1",
    spriteCol: 2,
  },
  fire: {
    element: "fire",
    label: "火灵",
    shortLabel: "火",
    coreColor: "#FFF0E5",
    outlineColor: "#FB7128",
    darkColor: "#B91C1C",
    spriteCol: 3,
  },
  earth: {
    element: "earth",
    label: "土灵",
    shortLabel: "土",
    coreColor: "#FFF4DE",
    outlineColor: "#D99B38",
    darkColor: "#854D0E",
    spriteCol: 4,
  },
  none: {
    element: "none",
    label: "无相",
    shortLabel: "无",
    coreColor: "#E8FFFF",
    outlineColor: "#94A3B8",
    darkColor: "#475569",
    spriteCol: null,
  },
};

export interface ArtifactFormMeta {
  readonly label: string;
  readonly glyph: string;
}

export const ARTIFACT_FORM_META: Readonly<Record<ArtifactForm, ArtifactFormMeta>> = {
  flying_sword: { label: "飞剑", glyph: "剑" },
  talisman: { label: "灵符", glyph: "符" },
  staff: { label: "法杖", glyph: "杖" },
  fan: { label: "灵扇", glyph: "扇" },
  formation_disc: { label: "阵盘", glyph: "盘" },
  spirit_bow: { label: "灵弓", glyph: "弓" },
  bell: { label: "法钟", glyph: "钟" },
};

export interface RoomTypeMeta {
  readonly label: string;
  readonly shortGlyph: string;
  readonly spriteCol: number;
  readonly borderColor: string;
  readonly fillColor: string;
}

export const ROOM_TYPE_META: Readonly<Record<RoomType, RoomTypeMeta>> = {
  start: {
    label: "引灵台",
    shortGlyph: "引",
    spriteCol: 0,
    borderColor: "#38BDF8",
    fillColor: "#142736",
  },
  combat: {
    label: "妖阵试炼",
    shortGlyph: "战",
    spriteCol: 1,
    borderColor: "#64748B",
    fillColor: "#1F2432",
  },
  treasure: {
    label: "藏宝阁",
    shortGlyph: "宝",
    spriteCol: 2,
    borderColor: "#F5D042",
    fillColor: "#332610",
  },
  shop: {
    label: "秘境坊市",
    shortGlyph: "市",
    spriteCol: 3,
    borderColor: "#34D399",
    fillColor: "#102E26",
  },
  special: {
    label: "悟道房",
    shortGlyph: "悟",
    spriteCol: 4,
    borderColor: "#C084FC",
    fillColor: "#281938",
  },
  secret: {
    label: "灵脉隐藏房",
    shortGlyph: "秘",
    spriteCol: 5,
    borderColor: "#7DD3FC",
    fillColor: "#132C3C",
  },
  boss: {
    label: "镇殿妖尊",
    shortGlyph: "尊",
    spriteCol: 6,
    borderColor: "#FF3B30",
    fillColor: "#3B1316",
  },
};

export interface ReactionVisualMeta {
  readonly color: string;
  readonly darkColor: string;
  readonly glyph: string;
  readonly pairLabel: string;
}

export const REACTION_VISUALS: Readonly<Record<string, ReactionVisualMeta>> = {
  react_fenlin: {
    color: "#FF6B35",
    darkColor: "#7C2D12",
    glyph: "焚",
    pairLabel: "火×木",
  },
  react_hanfeng: {
    color: "#7DD3FC",
    darkColor: "#0C4A6E",
    glyph: "寒",
    pairLabel: "金×水",
  },
  react_rongyan: {
    color: "#EA580C",
    darkColor: "#7C2D12",
    glyph: "熔",
    pairLabel: "火×土",
  },
  react_lingze: {
    color: "#4ADE80",
    darkColor: "#14532D",
    glyph: "泽",
    pairLabel: "水×木",
  },
  react_zhenyue: {
    color: "#EAB308",
    darkColor: "#713F12",
    glyph: "岳",
    pairLabel: "土×金",
  },
};

export const DEFAULT_REACTION_VISUAL: ReactionVisualMeta = {
  color: "#F5D042",
  darkColor: "#57410A",
  glyph: "灵",
  pairLabel: "五行",
};

export function resolveReactionVisual(reactionId: string, name: string): ReactionVisualMeta {
  const direct = REACTION_VISUALS[reactionId];
  if (direct) {
    return direct;
  }
  if (name.includes("焚林")) return REACTION_VISUALS.react_fenlin!;
  if (name.includes("寒锋")) return REACTION_VISUALS.react_hanfeng!;
  if (name.includes("熔岩")) return REACTION_VISUALS.react_rongyan!;
  if (name.includes("灵泽")) return REACTION_VISUALS.react_lingze!;
  if (name.includes("镇岳")) return REACTION_VISUALS.react_zhenyue!;
  return {
    ...DEFAULT_REACTION_VISUAL,
    glyph: name.length > 0 ? name.slice(0, 1) : "灵",
  };
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function formatElapsedTime(elapsedSec: number): string {
  const safeSec = Math.max(0, Math.floor(Number.isFinite(elapsedSec) ? elapsedSec : 0));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  const mm = mins < 10 ? `0${mins}` : String(mins);
  const ss = secs < 10 ? `0${secs}` : String(secs);
  return `${mm}:${ss}`;
}

export function toChineseFloorLabel(floor: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(floor) ? floor : 1));
  const numerals = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  const text = safe <= 10 ? numerals[safe] ?? String(safe) : String(safe);
  return `第${text}重秘境`;
}

export function formatFloorHeaderLabel(
  floor: number,
  totalFloors?: number,
  floorName?: string,
  runMode?: RunMode,
  isSecretFloor?: boolean,
): string {
  const safeFloor = Math.max(1, Math.floor(Number.isFinite(floor) ? floor : 1));
  const cleanName = typeof floorName === "string" ? floorName.trim() : "";

  if (runMode === "training") {
    return cleanName.length > 0 ? `演武 · ${cleanName}` : "宗门演武场";
  }

  if (isSecretFloor) {
    const resolvedName = cleanName.length > 0 ? cleanName : "太初混沌渊";
    return `隐藏秘境 · ${resolvedName}`;
  }

  if (runMode === "endless") {
    const base = `无尽 · 第 ${safeFloor} 层`;
    return cleanName.length > 0 ? `${base} · ${cleanName}` : base;
  }

  const hasMultiFloors =
    typeof totalFloors === "number" &&
    Number.isFinite(totalFloors) &&
    Math.floor(totalFloors) > 1;

  let core: string;
  if (hasMultiFloors) {
    const safeTotal = Math.floor(totalFloors);
    const prefix = `第 ${safeFloor}/${safeTotal} 层`;
    core = cleanName.length > 0 ? `${prefix} · ${cleanName}` : prefix;
  } else if (cleanName.length > 0) {
    const numerals = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    const text = safeFloor <= 10 ? numerals[safeFloor] ?? String(safeFloor) : String(safeFloor);
    core = `第${text}重 · ${cleanName}`;
  } else {
    core = toChineseFloorLabel(safeFloor);
  }

  return runMode === "daily" ? `天劫 · ${core}` : core;
}

const THREE_PHASE_NAMES: readonly [string, string, string] = [
  "第一境",
  "第二境",
  "终焉境",
];

const CHAOS_BOSS_PHASE_SUBTITLES: readonly [string, string, string] = [
  "混沌初开",
  "五行逆乱",
  "寂灭天劫",
];

export function formatBossPhaseLabel(
  phaseIndex: number,
  totalPhases: number,
  bossId?: string,
): string {
  const safeTotal = Math.max(1, Math.floor(totalPhases));
  const safeIdx = Math.max(0, Math.min(safeTotal - 1, Math.floor(phaseIndex)));
  if (safeTotal === 3) {
    const realmLabel = THREE_PHASE_NAMES[safeIdx] ?? `第 ${safeIdx + 1} 境`;
    if (bossId === "boss_taichu_chaos_sovereign") {
      const sub = CHAOS_BOSS_PHASE_SUBTITLES[safeIdx] ?? "";
      return sub.length > 0 ? `${realmLabel} · ${sub}` : realmLabel;
    }
    return `${realmLabel} (${safeIdx + 1}/3)`;
  }
  return `第 ${safeIdx + 1}/${safeTotal} 阶段`;
}

export interface CultivationRarityMeta {
  readonly rarity: CultivationArtRarity;
  readonly label: string;
  readonly borderColor: string;
  readonly glowColor: string;
  readonly badgeBg: string;
  readonly textColor: string;
}

export const CULTIVATION_RARITY_META: Readonly<
  Record<CultivationArtRarity, CultivationRarityMeta>
> = {
  white: {
    rarity: "white",
    label: "凡品",
    borderColor: "#CBD5E1",
    glowColor: "rgba(203, 213, 225, 0.25)",
    badgeBg: "rgba(71, 85, 105, 0.85)",
    textColor: "#F8FAFC",
  },
  green: {
    rarity: "green",
    label: "灵品",
    borderColor: "#34D399",
    glowColor: "rgba(52, 211, 153, 0.3)",
    badgeBg: "rgba(6, 78, 59, 0.9)",
    textColor: "#A7F3D0",
  },
  blue: {
    rarity: "blue",
    label: "玄品",
    borderColor: "#38BDF8",
    glowColor: "rgba(56, 189, 248, 0.34)",
    badgeBg: "rgba(12, 74, 110, 0.9)",
    textColor: "#BAE6FD",
  },
  purple: {
    rarity: "purple",
    label: "地品",
    borderColor: "#C084FC",
    glowColor: "rgba(192, 132, 252, 0.38)",
    badgeBg: "rgba(88, 28, 135, 0.9)",
    textColor: "#E9D5FF",
  },
  gold: {
    rarity: "gold",
    label: "仙品",
    borderColor: "#F5D042",
    glowColor: "rgba(245, 208, 66, 0.45)",
    badgeBg: "rgba(113, 63, 18, 0.94)",
    textColor: "#FEF08A",
  },
};

export interface CultivationRealmMeta {
  readonly id: CultivationRealmId;
  readonly label: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly badgeBg: string;
}

export const CULTIVATION_REALM_META: Readonly<
  Record<CultivationRealmId, CultivationRealmMeta>
> = {
  qi_refining: {
    id: "qi_refining",
    label: "炼气",
    glyph: "气",
    accentColor: "#94A3B8",
    badgeBg: "#1E293B",
  },
  foundation: {
    id: "foundation",
    label: "筑基",
    glyph: "基",
    accentColor: "#34D399",
    badgeBg: "#064E3B",
  },
  golden_core: {
    id: "golden_core",
    label: "金丹",
    glyph: "丹",
    accentColor: "#F5D042",
    badgeBg: "#713F12",
  },
  nascent_soul: {
    id: "nascent_soul",
    label: "元婴",
    glyph: "婴",
    accentColor: "#C084FC",
    badgeBg: "#581C87",
  },
  deity_transformation: {
    id: "deity_transformation",
    label: "化神",
    glyph: "神",
    accentColor: "#FB7128",
    badgeBg: "#7C2D12",
  },
};

export interface RunModeMeta {
  readonly mode: RunMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly accentColor: string;
  readonly darkColor: string;
}

export const RUN_MODE_META: Readonly<Record<RunMode, RunModeMeta>> = {
  standard: {
    mode: "standard",
    label: "三界秘境",
    shortLabel: "三界",
    summary: "三层递进飞升标准模式：踏破赤煞古殿、玄渊青林与太虚天劫殿。",
    accentColor: "#F5D042",
    darkColor: "#713F12",
  },
  endless: {
    mode: "endless",
    label: "无尽镇魔塔",
    shortLabel: "无尽",
    summary: "三界轮回无限递进：每层叠加天地异象，第 4 层起每 3 层固定触发双 Boss 同堂。",
    accentColor: "#FB7128",
    darkColor: "#7C2D12",
  },
  daily: {
    mode: "daily",
    label: "今日天劫试炼",
    shortLabel: "天劫",
    summary: "每日固定种子与专属双异象三层挑战，完赛计入宗门本地每日战绩榜。",
    accentColor: "#38BDF8",
    darkColor: "#0C4A6E",
  },
  training: {
    mode: "training",
    label: "宗门演武场",
    shortLabel: "演武",
    summary: "独立安全练功靶场：不死五行星辰木桩实时测秒伤、切换木桩五行、试全解锁法器与无限备弹。",
    accentColor: "#34D399",
    darkColor: "#064E3B",
  },
};

export interface AnomalySeverityMeta {
  readonly severity: TowerAnomalySeverity;
  readonly label: string;
  readonly borderColor: string;
  readonly bgColor: string;
  readonly textColor: string;
  readonly glowColor: string;
}

export const ANOMALY_SEVERITY_META: Readonly<
  Record<TowerAnomalySeverity, AnomalySeverityMeta>
> = {
  mild: {
    severity: "mild",
    label: "轻劫",
    borderColor: "#38BDF8",
    bgColor: "rgba(12, 74, 110, 0.88)",
    textColor: "#BAE6FD",
    glowColor: "rgba(56, 189, 248, 0.32)",
  },
  moderate: {
    severity: "moderate",
    label: "重劫",
    borderColor: "#FB7128",
    bgColor: "rgba(124, 45, 18, 0.9)",
    textColor: "#FED7AA",
    glowColor: "rgba(251, 113, 40, 0.36)",
  },
  extreme: {
    severity: "extreme",
    label: "灭世",
    borderColor: "#EF4444",
    bgColor: "rgba(127, 29, 29, 0.94)",
    textColor: "#FECACA",
    glowColor: "rgba(239, 68, 68, 0.45)",
  },
};

export interface ForgeOptionKindMeta {
  readonly kind: ForgeOptionKind;
  readonly label: string;
  readonly glyph: string;
  readonly borderColor: string;
  readonly badgeBg: string;
  readonly textColor: string;
  readonly ctaLabel: string;
}

export const FORGE_OPTION_KIND_META: Readonly<
  Record<ForgeOptionKind, ForgeOptionKindMeta>
> = {
  infuse_orb: {
    kind: "infuse_orb",
    label: "灵珠灌注",
    glyph: "珠",
    borderColor: "#38BDF8",
    badgeBg: "rgba(12, 74, 110, 0.9)",
    textColor: "#BAE6FD",
    ctaLabel: "灌注灵珠",
  },
  reforge_affix: {
    kind: "reforge_affix",
    label: "词条重铸",
    glyph: "淬",
    borderColor: "#F5D042",
    badgeBg: "rgba(113, 63, 18, 0.92)",
    textColor: "#FEF08A",
    ctaLabel: "铭刻词条",
  },
  expand_ammo: {
    kind: "expand_ammo",
    label: "灵能拓容",
    glyph: "拓",
    borderColor: "#34D399",
    badgeBg: "rgba(6, 78, 59, 0.9)",
    textColor: "#A7F3D0",
    ctaLabel: "灵能拓容",
  },
};

export const CHARACTER_NAME_FALLBACK: Readonly<Record<string, string>> = {
  char_metal_sword: "金灵根·剑修",
  char_fire_talisman: "火灵根·符修",
  char_wood_water_wanderer: "木水双灵·散修",
  char_earth_golemancer: "土灵根·阵傀师",
};

export interface EncounterRiskMeta {
  readonly key: string;
  readonly label: string;
  readonly borderColor: string;
  readonly bgColor: string;
  readonly textColor: string;
}

export const ENCOUNTER_RISK_META: Readonly<Record<string, EncounterRiskMeta>> = {
  safe: {
    key: "safe",
    label: "安全稳妥",
    borderColor: "#34D399",
    bgColor: "rgba(6, 78, 59, 0.88)",
    textColor: "#A7F3D0",
  },
  medium: {
    key: "medium",
    label: "中度风险",
    borderColor: "#F5D042",
    bgColor: "rgba(113, 63, 18, 0.9)",
    textColor: "#FEF08A",
  },
  high: {
    key: "high",
    label: "高危重宝",
    borderColor: "#EF4444",
    bgColor: "rgba(127, 29, 29, 0.92)",
    textColor: "#FECACA",
  },
  rescue: {
    key: "rescue",
    label: "宗门解救",
    borderColor: "#38BDF8",
    bgColor: "rgba(12, 74, 110, 0.9)",
    textColor: "#BAE6FD",
  },
  leave: {
    key: "leave",
    label: "礼辞离去",
    borderColor: "#94A3B8",
    bgColor: "rgba(30, 41, 59, 0.88)",
    textColor: "#E2E8F0",
  },
};

export function resolveEncounterRiskMeta(riskTag: string): EncounterRiskMeta {
  const normalized = riskTag.trim().toLowerCase();
  const direct = ENCOUNTER_RISK_META[normalized];
  if (direct) {
    return direct;
  }
  return {
    key: normalized || "custom",
    label: riskTag.trim().length > 0 ? riskTag.trim() : "奇遇抉择",
    borderColor: "#C084FC",
    bgColor: "rgba(88, 28, 135, 0.88)",
    textColor: "#E9D5FF",
  };
}

export interface CodexCategoryMeta {
  readonly category: CodexCategory;
  readonly label: string;
  readonly glyph: string;
  readonly countVerb: string;
  readonly accentColor: string;
}

export const CODEX_CATEGORIES_ORDER: readonly CodexCategory[] = [
  "weapon",
  "enemy",
  "boss",
  "synergy",
  "art",
  "anomaly",
  "pet",
];

export const CODEX_CATEGORY_META: Readonly<Record<CodexCategory, CodexCategoryMeta>> = {
  weapon: {
    category: "weapon",
    label: "法器",
    glyph: "器",
    countVerb: "执御",
    accentColor: "#F5D042",
  },
  enemy: {
    category: "enemy",
    label: "妖傀",
    glyph: "妖",
    countVerb: "斩灭",
    accentColor: "#FB7128",
  },
  boss: {
    category: "boss",
    label: "妖尊",
    glyph: "尊",
    countVerb: "伏诛",
    accentColor: "#EF4444",
  },
  synergy: {
    category: "synergy",
    label: "羁绊",
    glyph: "羁",
    countVerb: "共鸣",
    accentColor: "#38BDF8",
  },
  art: {
    category: "art",
    label: "心法",
    glyph: "诀",
    countVerb: "领悟",
    accentColor: "#34D399",
  },
  anomaly: {
    category: "anomaly",
    label: "异象",
    glyph: "劫",
    countVerb: "历劫",
    accentColor: "#C084FC",
  },
  pet: {
    category: "pet",
    label: "灵宠",
    glyph: "宠",
    countVerb: "携行",
    accentColor: "#F472B6",
  },
};

export interface AchievementCategoryMeta {
  readonly key: string;
  readonly label: string;
  readonly accentColor: string;
}

export const ACHIEVEMENT_CATEGORY_META: Readonly<Record<string, AchievementCategoryMeta>> = {
  combat: { key: "combat", label: "实战斩妖", accentColor: "#FB7128" },
  wuxing: { key: "wuxing", label: "五行道法", accentColor: "#34D399" },
  exploration: { key: "exploration", label: "秘境奇遇", accentColor: "#C084FC" },
  progression: { key: "progression", label: "宗门成长", accentColor: "#38BDF8" },
  challenge: { key: "challenge", label: "极限试炼", accentColor: "#F5D042" },
  collection: { key: "collection", label: "万象图鉴", accentColor: "#5EEAD4" },
};

export function resolveAchievementCategoryMeta(category: string): AchievementCategoryMeta {
  const direct = ACHIEVEMENT_CATEGORY_META[category];
  if (direct) {
    return direct;
  }
  return {
    key: category,
    label: category.trim().length > 0 ? category.trim() : "仙途成就",
    accentColor: "#F5D042",
  };
}

export interface PetStageMeta {
  readonly stage: PetStage;
  readonly tierLabel: string;
  readonly shortTier: string;
  readonly borderColor: string;
  readonly badgeBg: string;
  readonly textColor: string;
}

export const PET_STAGE_META: Readonly<Record<PetStage, PetStageMeta>> = {
  1: {
    stage: 1,
    tierLabel: "幼灵",
    shortTier: "一阶",
    borderColor: "#94A3B8",
    badgeBg: "rgba(30, 41, 59, 0.92)",
    textColor: "#E2E8F0",
  },
  2: {
    stage: 2,
    tierLabel: "灵兽",
    shortTier: "二阶",
    borderColor: "#38BDF8",
    badgeBg: "rgba(12, 74, 110, 0.92)",
    textColor: "#BAE6FD",
  },
  3: {
    stage: 3,
    tierLabel: "圣兽",
    shortTier: "三阶",
    borderColor: "#F5D042",
    badgeBg: "rgba(113, 63, 18, 0.96)",
    textColor: "#FEF08A",
  },
};
