import type {
  CultivationProgressSnapshot,
  GamePhase,
  RunStatsSnapshot,
  UiCallbacks,
} from "./contract.js";
import {
  CULTIVATION_REALM_META,
  formatElapsedTime,
  formatFloorHeaderLabel,
} from "./constants.js";
import {
  applySpriteSlice,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

interface ControlEntry {
  readonly key: string;
  readonly desc: string;
}

const KEYBIND_HINTS: ReadonlyArray<ControlEntry> = [
  { key: "W A S D", desc: "身法移动" },
  { key: "鼠标左键", desc: "御器施法" },
  { key: "1 ~ 3 / 点击", desc: "切换法器" },
  { key: "R", desc: "调息换弹" },
  { key: "Space / 右键", desc: "身法翻滚" },
  { key: "Q", desc: "破阵符清弹" },
  { key: "E", desc: "掀翻石案 / 交互" },
  { key: "F", desc: "催动主动法宝" },
  { key: "Esc", desc: "暂停 / 继续" },
];

const TOUCH_CONTROL_HINTS: ReadonlyArray<ControlEntry> = [
  { key: "左摇杆", desc: "身法移动" },
  { key: "右摇杆拖动", desc: "定向瞄准施法" },
  { key: "右摇杆轻按", desc: "自动锁敌施法" },
  { key: "翻滚键", desc: "身法翻滚无敌" },
  { key: "破阵键", desc: "破阵符清弹" },
  { key: "法宝键", desc: "催动主动法宝" },
  { key: "换息 / 切宝", desc: "换弹与切法器" },
  { key: "高亮互动键", desc: "掀案 / 开箱 / 交易" },
];

const GAMEPAD_CONTROL_HINTS: ReadonlyArray<ControlEntry> = [
  { key: "左摇杆", desc: "八向身法移动" },
  { key: "右摇杆", desc: "360° 法器瞄准" },
  { key: "RT", desc: "持续御器施法" },
  { key: "A / LB", desc: "身法翻滚" },
  { key: "B / RB", desc: "破阵符清弹" },
  { key: "X", desc: "掀案 / 奇遇 / 交互" },
  { key: "Y", desc: "轮换切换法器" },
  { key: "Start", desc: "暂停 / 继续" },
];

export class ModalController {
  public readonly backdropEl: HTMLDivElement;

  private readonly cardEl: HTMLDivElement;
  private readonly subtitleEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly ascensionBannerEl: HTMLDivElement;
  private readonly ascensionCrestEl: HTMLSpanElement;
  private readonly ascensionSealIconEl: HTMLSpanElement;
  private readonly ascensionTitleEl: HTMLDivElement;
  private readonly ascensionDescEl: HTMLDivElement;
  private readonly controlsSectionEl: HTMLDivElement;
  private readonly gamepadControlsBoxEl: HTMLDivElement;
  private readonly statsSectionEl: HTMLDivElement;
  private readonly floorValEl: HTMLDivElement;
  private readonly roomsValEl: HTMLDivElement;
  private readonly enemiesValEl: HTMLDivElement;
  private readonly timeValEl: HTMLDivElement;
  private readonly cultivationSummaryEl: HTMLDivElement;
  private readonly cultRealmSummaryEl: HTMLDivElement;
  private readonly cultArtsSummaryEl: HTMLDivElement;
  private readonly flawlessBadgeEl: HTMLDivElement;
  private readonly flawlessIconEl: HTMLSpanElement;
  private readonly flawlessTitleEl: HTMLDivElement;
  private readonly flawlessDescEl: HTMLDivElement;
  private readonly resumeBtnEl: HTMLButtonElement;
  private readonly restartBtnEl: HTMLButtonElement;
  private readonly returnHubBtnEl: HTMLButtonElement;
  private readonly hasReturnToHub: boolean;

  private readonly onResumeClick: () => void;
  private readonly onRestartClick: () => void;
  private readonly onReturnHubClick: () => void;
  private readonly unwatchOrnaments: () => void;
  private readonly unwatchDaoFruitFloor4: () => void;

  private ornamentsLoaded = false;
  private daoFruit4Loaded = false;
  private lastPhase: GamePhase | null = null;
  private lastTouchMode: boolean | null = null;
  private lastGamepadConnected: boolean | null = null;
  private lastAscension: boolean | null = null;
  private lastTrueEnding: boolean | null = null;
  private lastSecretFloorEntered: boolean | null = null;
  private lastFloorText = "";
  private lastRoomsCleared = -1;
  private lastTotalRooms = -1;
  private lastEnemiesDefeated = -1;
  private lastElapsedFormatted = "";
  private lastFlawless: boolean | null = null;
  private lastFlawlessTrueEnding: boolean | null = null;
  private lastCultSummaryKey = "";

  public constructor(
    doc: Document,
    callbacks: UiCallbacks,
    preloader: HudSpritePreloader,
    attachCorners: (panel: HTMLElement) => void,
  ) {
    this.backdropEl = doc.createElement("div");
    this.backdropEl.className = "rg-modal-backdrop";
    this.backdropEl.dataset.visible = "false";
    this.backdropEl.setAttribute("role", "dialog");
    this.backdropEl.setAttribute("aria-modal", "true");

    this.cardEl = doc.createElement("div");
    this.cardEl.className = "rg-panel rg-modal-card";
    attachCorners(this.cardEl);

    const headerEl = doc.createElement("div");
    headerEl.className = "rg-modal-header";

    this.subtitleEl = doc.createElement("div");
    this.subtitleEl.className = "rg-modal-subtitle";

    this.titleEl = doc.createElement("h2");
    this.titleEl.className = "rg-modal-title";

    headerEl.append(this.subtitleEl, this.titleEl);

    // 3-Floor Full Ascension / Floor 4 True Ending Sovereign Highlight Banner
    this.ascensionBannerEl = doc.createElement("div");
    this.ascensionBannerEl.className = "rg-ascension-banner";
    this.ascensionBannerEl.dataset.visible = "false";
    this.ascensionBannerEl.dataset.trueEnding = "false";

    this.ascensionCrestEl = doc.createElement("span");
    this.ascensionCrestEl.className = "rg-ascension-crest";
    this.ascensionCrestEl.textContent = "✦";

    this.ascensionSealIconEl = doc.createElement("span");
    this.ascensionSealIconEl.className = "rg-spr rg-ascension-seal-icon";
    applySpriteSlice(this.ascensionSealIconEl, UI_SPRITE_SHEETS.daoFruitFloor4, 0, 0);
    const sealFruitFallback = doc.createElement("span");
    sealFruitFallback.className = "rg-spr-fallback";
    sealFruitFallback.textContent = "圣";
    this.ascensionSealIconEl.appendChild(sealFruitFallback);

    const ascensionCopy = doc.createElement("div");
    ascensionCopy.className = "rg-ascension-copy";

    this.ascensionTitleEl = doc.createElement("div");
    this.ascensionTitleEl.className = "rg-ascension-title";
    this.ascensionTitleEl.textContent = "飞升圆满 · 贯通三界秘境";

    this.ascensionDescEl = doc.createElement("div");
    this.ascensionDescEl.className = "rg-ascension-desc";
    this.ascensionDescEl.textContent = "踏破赤煞古殿、玄渊青林、太虚天劫殿三重大劫，功行圆满证道飞升！";

    ascensionCopy.append(this.ascensionTitleEl, this.ascensionDescEl);
    this.ascensionBannerEl.append(
      this.ascensionCrestEl,
      this.ascensionSealIconEl,
      ascensionCopy,
    );

    // Controls reference (visible on paused; switches cleanly between PC & Touch guides)
    this.controlsSectionEl = doc.createElement("div");
    this.controlsSectionEl.className = "rg-modal-section rg-controls-section";
    this.controlsSectionEl.dataset.visible = "false";
    this.controlsSectionEl.dataset.mode = "pc";

    const pcControlsGrid = createControlsGrid(doc, KEYBIND_HINTS, "rg-controls-grid rg-controls-pc");
    const touchControlsGrid = createControlsGrid(
      doc,
      TOUCH_CONTROL_HINTS,
      "rg-controls-grid rg-controls-touch",
    );
    this.gamepadControlsBoxEl = doc.createElement("div");
    this.gamepadControlsBoxEl.className = "rg-controls-gamepad-box";
    this.gamepadControlsBoxEl.dataset.visible = "false";
    const gpTitle = doc.createElement("div");
    gpTitle.className = "rg-controls-gamepad-title";
    gpTitle.textContent = "手柄已就绪 · 标准键位指引";
    const gpGrid = createControlsGrid(
      doc,
      GAMEPAD_CONTROL_HINTS,
      "rg-controls-grid rg-controls-gamepad",
    );
    this.gamepadControlsBoxEl.append(gpTitle, gpGrid);

    this.controlsSectionEl.append(pcControlsGrid, touchControlsGrid, this.gamepadControlsBoxEl);

    // Run stats (visible on victory / gameover)
    this.statsSectionEl = doc.createElement("div");
    this.statsSectionEl.className = "rg-modal-section";
    this.statsSectionEl.dataset.visible = "false";

    const statsGrid = doc.createElement("div");
    statsGrid.className = "rg-stats-grid";

    const floorBox = createStatBox(doc, "秘境层数");
    this.floorValEl = floorBox.valueEl;

    const roomsBox = createStatBox(doc, "清房进度");
    this.roomsValEl = roomsBox.valueEl;

    const enemiesBox = createStatBox(doc, "斩妖计数");
    this.enemiesValEl = enemiesBox.valueEl;

    const timeBox = createStatBox(doc, "历练耗时");
    this.timeValEl = timeBox.valueEl;

    statsGrid.append(floorBox.boxEl, roomsBox.boxEl, enemiesBox.boxEl, timeBox.boxEl);
    this.statsSectionEl.appendChild(statsGrid);

    // Cultivation realm & acquired arts summary (visible on victory / gameover when cultivation present)
    this.cultivationSummaryEl = doc.createElement("div");
    this.cultivationSummaryEl.className = "rg-modal-cultivation";
    this.cultivationSummaryEl.dataset.visible = "false";

    this.cultRealmSummaryEl = doc.createElement("div");
    this.cultRealmSummaryEl.className = "rg-modal-cult-realm";

    this.cultArtsSummaryEl = doc.createElement("div");
    this.cultArtsSummaryEl.className = "rg-modal-cult-arts";

    this.cultivationSummaryEl.append(this.cultRealmSummaryEl, this.cultArtsSummaryEl);

    // Flawless Boss Dao Fruit badge (visible on victory)
    this.flawlessBadgeEl = doc.createElement("div");
    this.flawlessBadgeEl.className = "rg-flawless-badge";
    this.flawlessBadgeEl.dataset.visible = "false";
    this.flawlessBadgeEl.dataset.achieved = "false";

    this.flawlessIconEl = doc.createElement("span");
    this.flawlessIconEl.className = "rg-spr rg-flawless-icon";
    applySpriteSlice(this.flawlessIconEl, UI_SPRITE_SHEETS.ornaments, 4, 0);
    const sealFallback = doc.createElement("span");
    sealFallback.className = "rg-spr-fallback";
    sealFallback.textContent = "道";
    this.flawlessIconEl.appendChild(sealFallback);

    const flawlessCopy = doc.createElement("div");
    flawlessCopy.className = "rg-flawless-copy";

    this.flawlessTitleEl = doc.createElement("div");
    this.flawlessTitleEl.className = "rg-flawless-title";

    this.flawlessDescEl = doc.createElement("div");
    this.flawlessDescEl.className = "rg-flawless-desc";

    flawlessCopy.append(this.flawlessTitleEl, this.flawlessDescEl);
    this.flawlessBadgeEl.append(this.flawlessIconEl, flawlessCopy);

    // Action buttons
    const actionsEl = doc.createElement("div");
    actionsEl.className = "rg-modal-actions";

    this.resumeBtnEl = doc.createElement("button");
    this.resumeBtnEl.type = "button";
    this.resumeBtnEl.className = "rg-btn rg-btn-primary";
    this.resumeBtnEl.textContent = "继续修仙";

    this.restartBtnEl = doc.createElement("button");
    this.restartBtnEl.type = "button";
    this.restartBtnEl.className = "rg-btn";
    this.restartBtnEl.textContent = "重开本局";

    this.hasReturnToHub = typeof callbacks.onReturnToHub === "function";
    this.returnHubBtnEl = doc.createElement("button");
    this.returnHubBtnEl.type = "button";
    this.returnHubBtnEl.className = "rg-btn rg-btn-hub";
    this.returnHubBtnEl.textContent = "返回宗门大厅";
    this.returnHubBtnEl.dataset.visible = this.hasReturnToHub ? "true" : "false";

    this.onResumeClick = () => callbacks.onResume();
    this.onRestartClick = () => callbacks.onRestart();
    this.onReturnHubClick = () => callbacks.onReturnToHub?.();
    this.resumeBtnEl.addEventListener("click", this.onResumeClick);
    this.restartBtnEl.addEventListener("click", this.onRestartClick);
    this.returnHubBtnEl.addEventListener("click", this.onReturnHubClick);

    actionsEl.append(this.resumeBtnEl, this.restartBtnEl, this.returnHubBtnEl);

    this.cardEl.append(
      headerEl,
      this.ascensionBannerEl,
      this.controlsSectionEl,
      this.statsSectionEl,
      this.cultivationSummaryEl,
      this.flawlessBadgeEl,
      actionsEl,
    );
    this.backdropEl.appendChild(this.cardEl);

    this.unwatchOrnaments = preloader.watch(UI_SPRITE_SHEETS.ornaments.relativePath, (ok) => {
      this.ornamentsLoaded = ok;
      if (ok && this.lastFlawlessTrueEnding !== true) {
        this.flawlessIconEl.classList.add("rg-spr-loaded");
      }
    });

    this.unwatchDaoFruitFloor4 = preloader.watch(
      UI_SPRITE_SHEETS.daoFruitFloor4.relativePath,
      (ok) => {
        this.daoFruit4Loaded = ok;
        if (ok) {
          this.ascensionSealIconEl.classList.add("rg-spr-loaded");
          if (this.lastFlawlessTrueEnding === true) {
            this.flawlessIconEl.classList.add("rg-spr-loaded");
          }
        }
      },
    );
  }

  public update(
    phase: GamePhase,
    stats: RunStatsSnapshot,
    isTouchLayout: boolean = false,
    floorName?: string,
    totalFloors?: number,
    cultivation: CultivationProgressSnapshot | null = null,
    gamepadConnected: boolean = false,
  ): void {
    if (isTouchLayout !== this.lastTouchMode) {
      this.lastTouchMode = isTouchLayout;
      this.controlsSectionEl.dataset.mode = isTouchLayout ? "touch" : "pc";
    }

    if (gamepadConnected !== this.lastGamepadConnected) {
      this.lastGamepadConnected = gamepadConnected;
      this.gamepadControlsBoxEl.dataset.visible = gamepadConnected ? "true" : "false";
    }

    const isTrueEnding = phase === "victory" && stats.trueEnding === true;
    const isSecretFloorEntered = Boolean(stats.secretFloorEntered || stats.trueEnding || stats.floor >= 4);
    const isAscensionVictory =
      isTrueEnding ||
      (phase === "victory" &&
        typeof totalFloors === "number" &&
        Number.isFinite(totalFloors) &&
        totalFloors >= 3 &&
        stats.floor >= totalFloors);

    const phaseChanged = phase !== this.lastPhase;
    const ascensionChanged = isAscensionVictory !== this.lastAscension;
    const trueEndingChanged = isTrueEnding !== this.lastTrueEnding;
    const secretFloorChanged = isSecretFloorEntered !== this.lastSecretFloorEntered;

    if (phaseChanged || ascensionChanged || trueEndingChanged || secretFloorChanged) {
      this.lastPhase = phase;
      this.lastAscension = isAscensionVictory;
      this.lastTrueEnding = isTrueEnding;
      this.lastSecretFloorEntered = isSecretFloorEntered;
      this.cardEl.dataset.phase = phase;
      this.cardEl.dataset.ascension = isAscensionVictory ? "true" : "false";
      this.cardEl.dataset.trueEnding = isTrueEnding ? "true" : "false";
      this.ascensionBannerEl.dataset.visible = isAscensionVictory ? "true" : "false";
      this.ascensionBannerEl.dataset.trueEnding = isTrueEnding ? "true" : "false";

      const isModalOpen =
        phase === "paused" || phase === "victory" || phase === "gameover";
      this.backdropEl.dataset.visible = isModalOpen ? "true" : "false";
      this.returnHubBtnEl.dataset.visible =
        isModalOpen && this.hasReturnToHub ? "true" : "false";

      if (phase === "paused") {
        this.subtitleEl.textContent = "TAOIST PAUSE · 闭目调息";
        this.titleEl.textContent = "秘境暂歇";
        this.controlsSectionEl.dataset.visible = "true";
        this.statsSectionEl.dataset.visible = "false";
        this.flawlessBadgeEl.dataset.visible = "false";
        this.resumeBtnEl.dataset.visible = "true";
        this.restartBtnEl.className = "rg-btn";
        this.restartBtnEl.textContent = "重开本局";
      } else if (phase === "victory") {
        if (isTrueEnding) {
          this.subtitleEl.textContent = "TRUE ASCENSION · 太初混沌道果圣尊";
          this.titleEl.textContent = "破界成圣 · 太初真结局";
          this.ascensionTitleEl.textContent = "太初圣尊印记 · 贯通隐藏第 4 层「太初混沌渊」";
          this.ascensionDescEl.textContent =
            "踏破太初混沌裂隙，伏诛三境终极古尊「太初混沌古尊」，超脱三界证得无上太初真结局！";
        } else if (isAscensionVictory) {
          this.subtitleEl.textContent = "ASCENSION COMPLETE · 贯通三界秘境";
          this.titleEl.textContent = "飞升圆满";
          this.ascensionTitleEl.textContent = "飞升圆满 · 贯通三界秘境";
          this.ascensionDescEl.textContent =
            "踏破赤煞古殿、玄渊青林、太虚天劫殿三重大劫，功行圆满证道飞升！";
        } else {
          this.subtitleEl.textContent = "REALM CLEARED · 渡劫破境";
          this.titleEl.textContent = "秘境通关";
        }
        this.controlsSectionEl.dataset.visible = "false";
        this.statsSectionEl.dataset.visible = "true";
        this.flawlessBadgeEl.dataset.visible = "true";
        this.resumeBtnEl.dataset.visible = "false";
        this.restartBtnEl.className = "rg-btn rg-btn-primary";
        this.restartBtnEl.textContent = isTrueEnding ? "再证太初" : "再探秘境";
      } else if (phase === "gameover") {
        this.subtitleEl.textContent = isSecretFloorEntered
          ? "CHAOS ABYSS FALLEN · 折戟太初混沌渊"
          : "CULTIVATION FALLEN · 灵元溃散";
        this.titleEl.textContent = "道消身陨";
        this.controlsSectionEl.dataset.visible = "false";
        this.statsSectionEl.dataset.visible = "true";
        this.flawlessBadgeEl.dataset.visible = "false";
        this.resumeBtnEl.dataset.visible = "false";
        this.restartBtnEl.className = "rg-btn rg-btn-primary";
        this.restartBtnEl.textContent = "重塑金身";
      }
    }

    if (
      phase === "playing" ||
      phase === "hub" ||
      phase === "breakthrough" ||
      phase === "forge" ||
      phase === "encounter"
    ) {
      return;
    }

    const nextFloorText = isSecretFloorEntered
      ? "隐藏第 4 层 · 太初混沌渊"
      : formatFloorHeaderLabel(stats.floor, totalFloors, floorName);
    if (nextFloorText !== this.lastFloorText) {
      this.lastFloorText = nextFloorText;
      this.floorValEl.textContent = nextFloorText;
    }

    if (
      stats.roomsCleared !== this.lastRoomsCleared ||
      stats.totalRooms !== this.lastTotalRooms
    ) {
      this.lastRoomsCleared = stats.roomsCleared;
      this.lastTotalRooms = stats.totalRooms;
      this.roomsValEl.textContent = `${stats.roomsCleared} / ${stats.totalRooms}`;
    }

    if (stats.enemiesDefeated !== this.lastEnemiesDefeated) {
      this.lastEnemiesDefeated = stats.enemiesDefeated;
      this.enemiesValEl.textContent = `${stats.enemiesDefeated} 尊`;
    }

    const formattedTime = formatElapsedTime(stats.elapsedSec);
    if (formattedTime !== this.lastElapsedFormatted) {
      this.lastElapsedFormatted = formattedTime;
      this.timeValEl.textContent = formattedTime;
    }

    if (
      stats.flawlessBoss !== this.lastFlawless ||
      isTrueEnding !== this.lastFlawlessTrueEnding
    ) {
      this.lastFlawless = stats.flawlessBoss;
      this.lastFlawlessTrueEnding = isTrueEnding;
      this.flawlessBadgeEl.dataset.achieved = stats.flawlessBoss ? "true" : "false";
      this.flawlessBadgeEl.dataset.trueEnding = isTrueEnding ? "true" : "false";
      if (isTrueEnding) {
        applySpriteSlice(this.flawlessIconEl, UI_SPRITE_SHEETS.daoFruitFloor4, 0, 0);
        this.flawlessIconEl.classList.toggle("rg-spr-loaded", this.daoFruit4Loaded);
      } else {
        applySpriteSlice(this.flawlessIconEl, UI_SPRITE_SHEETS.ornaments, 4, 0);
        this.flawlessIconEl.classList.toggle("rg-spr-loaded", this.ornamentsLoaded);
      }
      if (stats.flawlessBoss && isTrueEnding) {
        this.flawlessTitleEl.textContent = "混沌无伤 · 获「太初混沌道果」";
        this.flawlessDescEl.textContent =
          "全程零伤斩灭太初混沌古尊，凝结无上太初混沌道果，威震宗门圣籍！";
      } else if (stats.flawlessBoss) {
        this.flawlessTitleEl.textContent = "无伤渡劫 · 获「本命道果」";
        this.flawlessDescEl.textContent = "零伤斩灭镇殿妖尊，道心无瑕，永增最大气血上限。";
      } else if (isTrueEnding) {
        this.flawlessTitleEl.textContent = "太初混沌道果待摘";
        this.flawlessDescEl.textContent =
          "终极古尊战全程零受伤可必得「太初混沌道果」并解锁隐藏成就「混沌无伤」。";
      } else {
        this.flawlessTitleEl.textContent = "本命道果未得";
        this.flawlessDescEl.textContent = "镇殿 Boss 战全程不受气血与罡气伤害可获本命道果。";
      }
    }

    const showCultSummary =
      (phase === "victory" || phase === "gameover") && cultivation !== null;
    const cultSummaryKey = showCultSummary && cultivation
      ? `${cultivation.realmId}|${cultivation.realmName}|${cultivation.level}|${cultivation.acquiredArts
          .map((a) => `${a.id}:${a.name}:${a.stacks}`)
          .join(",")}`
      : "hidden";

    if (cultSummaryKey !== this.lastCultSummaryKey) {
      this.lastCultSummaryKey = cultSummaryKey;
      this.cultivationSummaryEl.dataset.visible = showCultSummary ? "true" : "false";
      if (showCultSummary && cultivation) {
        const realmMeta = CULTIVATION_REALM_META[cultivation.realmId];
        const realmLabel =
          cultivation.realmName.trim().length > 0
            ? cultivation.realmName.trim()
            : realmMeta.label;
        this.cultRealmSummaryEl.textContent = `本局境界：${realmLabel}境（第 ${Math.max(1, Math.floor(cultivation.level))} 境）`;
        if (cultivation.acquiredArts.length > 0) {
          const artsText = cultivation.acquiredArts
            .map((a) => (a.stacks > 1 ? `${a.name} ×${a.stacks}` : a.name))
            .join(" · ");
          this.cultArtsSummaryEl.textContent = `已悟心法：${artsText}`;
        } else {
          this.cultArtsSummaryEl.textContent = "已悟心法：暂未破境领悟本命心法";
        }
      }
    }
  }

  public dispose(): void {
    this.resumeBtnEl.removeEventListener("click", this.onResumeClick);
    this.restartBtnEl.removeEventListener("click", this.onRestartClick);
    this.returnHubBtnEl.removeEventListener("click", this.onReturnHubClick);
    this.unwatchOrnaments();
    this.unwatchDaoFruitFloor4();
  }
}

function createControlsGrid(
  doc: Document,
  entries: ReadonlyArray<ControlEntry>,
  className: string,
): HTMLDivElement {
  const grid = doc.createElement("div");
  grid.className = className;
  for (const item of entries) {
    const row = doc.createElement("div");
    row.className = "rg-control-row";

    const keyEl = doc.createElement("span");
    keyEl.className = "rg-control-key";
    keyEl.textContent = item.key;

    const descEl = doc.createElement("span");
    descEl.className = "rg-control-desc";
    descEl.textContent = item.desc;

    row.append(keyEl, descEl);
    grid.appendChild(row);
  }
  return grid;
}

function createStatBox(
  doc: Document,
  label: string,
): { boxEl: HTMLDivElement; valueEl: HTMLDivElement } {
  const boxEl = doc.createElement("div");
  boxEl.className = "rg-stat-box";

  const labelEl = doc.createElement("div");
  labelEl.className = "rg-stat-label";
  labelEl.textContent = label;

  const valueEl = doc.createElement("div");
  valueEl.className = "rg-stat-value";
  valueEl.textContent = "—";

  boxEl.append(labelEl, valueEl);
  return { boxEl, valueEl };
}
