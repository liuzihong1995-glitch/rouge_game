# UI 与引擎接口契约（`docs/ui-contract.md` · P1/P2 冻结版）

> 本文档定义并冻结 `rouge_game` 1.0.0（v1.1 五行修仙主题）**引擎核心层**与**古风像素 HUD / 菜单 UI 层**之间的唯一交互边界，确保小陈（Engine-Dev）与小刘（Content-Art-Dev）在 P1/P2 阶段并行开发、零合并冲突无缝合流。

---

## 一、冻结与所有权规则（硬性约束）

| 文件 / 目录 | 所有权与修改权限 | 约束说明 |
| :--- | :--- | :--- |
| `src/ui/contract.ts` | **Lead（小猪）冻结维护** | **小陈与小刘均不可擅自改动 `src/ui/contract.ts`**。仅包含纯 TypeScript 类型定义，无任何运行时代码。若确需新增或调整字段，须先提报 Lead 统一评审升级。 |
| `src/ui/index.ts` 与 `src/ui/*`（不含 `contract.ts`） | **小刘（Content-Art-Dev）独占实现** | 基线提供极简无副作用占位入口 `mountGameUi`；小刘在 `UI-01` 分支中全权替换为完整古风像素 HUD、小地图、暂停/结算界面与样式模块，并继续导出 `mountGameUi` 及复导 `contract.ts` 全部类型。 |
| `src/main.ts`（以及 `src/engine/`、`src/systems/`、`src/world/`） | **小陈（Engine-Dev）独占实现** | 小陈在 `src/main.ts` 中导入 `mountGameUi`（来自 `./ui/index.js`），提供挂载容器 `rootEl` 与 `UiCallbacks`，并在每帧渲染周期推送只读 `HudStateSnapshot`。**禁止小陈修改 `src/ui/*`**。 |

### 单向数据流原则
1. **状态只读下推（Engine → UI）**：UI 层仅消费引擎通过 `handle.update(snapshot)` 推送的不可变/只读 `HudStateSnapshot`，**严禁**导入或直接读写 `src/world/`、`src/systems/`、`src/engine/` 的内部运行时实例。
2. **意图回调上抛（UI → Engine）**：UI 层所有用户操作（继续、重开、点击法器槽切宝、切换暂停）仅通过 `UiCallbacks` 通知引擎，由引擎决定状态流转并在下一帧通过新快照回传 UI。
3. **零副作用挂载与清理**：`mountGameUi(rootEl, callbacks)` 挂载的所有 DOM 节点、样式节点与事件监听器必须在调用 `handle.unmount()` 时彻底移除，避免重开或热更新产生内存泄漏。

---

## 二、核心契约类型与字段语义（与 `src/ui/contract.ts` 100% 对齐）

### 2.1 基础枚举类型

- **`WuXingElement`**：`'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'none'`
  - 与 `docs/schemas/` v1.1.0 五行属性及引擎 `ElementType` 完全对齐；`none` 表示无属性。
- **`ArtifactForm`**：`'flying_sword' | 'talisman' | 'staff' | 'fan' | 'formation_disc' | 'spirit_bow' | 'bell'`
  - 与 `weapon.schema.json` 一致，供 UI 展示法器类型角标或默认图标。
- **`RoomType`**：`'start' | 'combat' | 'treasure' | 'shop' | 'special' | 'secret' | 'boss'`
  - 与 `room-template.schema.json` 一致，供小地图区分房间节点图标与配色。
- **`DoorDirection`**：`'north' | 'south' | 'east' | 'west'`
  - 房间已发现/连通的门朝向数组，供小地图绘制走廊连线。
- **`GamePhase`**：`'playing' | 'paused' | 'victory' | 'gameover'`
  - 控制暂停遮罩、通关结算页、陨落结算页的显隐。

### 2.2 `HudStateSnapshot` 顶层字段

| 字段 | 类型 | 语义与约定 |
| :--- | :--- | :--- |
| `hp` / `maxHp` | `number` | 当前气血与最大气血，**单位为半格心（Half-Heart）**（例如 `6` 表示 3 颗满心，`5` 表示 2 满心 + 1 半心，`0` 表示气血归零）。 |
| `armor` | `number` | 当前护体罡气层数（整数 `>= 0`）。 |
| `blanks` | `number` | 当前持有破阵符数量（整数 `>= 0`）。 |
| `keys` | `number` | 当前持有秘境符钥数量（整数 `>= 0`）。 |
| `coins` | `number` | 当前持有灵石数量（整数 `>= 0`）。 |
| `characterId` / `characterName` | `string` | 当前修士 ID（如 `char_metal_sword`）与中文名称（如 `金灵根·剑修`）。 |
| `spiritRoot` | `WuXingElement` | 修士先天灵根属性（用于左上角灵根徽记渲染）。 |
| `weapons` | `ReadonlyArray<WeaponSlotSnapshot>` | 已持有法器槽位列表（顺序对应 `onSelectWeapon(slotIndex)` 的 `0`-based 索引）。 |
| `activeItem` | `ActiveItemSnapshot \| null` | 当前装备主动法宝/招式（如 `item_sword_ward` 护身剑罡）；未装备时为 `null`。 |
| `activeReactions` | `ReadonlyArray<ReactionBadgeSnapshot>` | 当前生效或刚触发需在 HUD 展示的双元素反应徽标列表（如焚林/寒锋/熔岩/灵泽/镇岳），无生效项时为空数组 `[]`。 |
| `bannerText` | `string \| null` | 顶部/居中短时古风横幅文案（如进入房间名、破盾提示、反应爆发提示、零伤道果提示）；不显示时为 `null`。 |
| `boss` | `BossHudSnapshot \| null` | 当前房间存在存活镇殿 Boss 时提供其血条、五行护盾与阶段信息；非 Boss 房或 Boss 击败后为 `null`。 |
| `minimap` | `{ rooms: ReadonlyArray<MinimapRoomSnapshot>; currentRoomId: string }` | 单层秘境小地图只读数据；单房沙盒模式下可仅包含 1 个当前房间节点。 |
| `gamePhase` | `GamePhase` | 当前单局运行阶段（`playing` / `paused` / `victory` / `gameover`）。 |
| `runStats` | `RunStatsSnapshot` | 本局统计数据（层数 `floor`、`roomsCleared`、`totalRooms`、`enemiesDefeated`、`elapsedSec`、`flawlessBoss`），用于右上角层数提示及通关/陨落结算面板展示。 |

### 2.3 子快照数值区间约定

1. **`WeaponSlotSnapshot`**：
   - `reloadProgress01`：钳位在 `[0, 1]`；`isReloading === false` 时固定为 `0`。
   - `infiniteAmmo === true` 时，`reserveAmmo` 显示为无限符（`∞`）而非数字。
   - `isActive === true` 标识当前御使中的法器（列表内至多 1 项为 `true`）。
2. **`ActiveItemSnapshot`**：
   - `cooldownProgress01`：钳位在 `[0, 1]`，`1` 表示冷却完毕可立即施放（与 `ready === true` 对应）。
3. **`ReactionBadgeSnapshot`**：
   - `remainingMs` 与 `durationMs` 均为毫秒（`>= 0`），UI 可用 `remainingMs / Math.max(1, durationMs)` 绘制剩余时长条。
4. **`BossHudSnapshot`**：
   - `shieldMaxHp <= 0` 或 `shieldHp <= 0` 时，UI 隐藏/熄灭五行护盾条；`shieldElement` 在无护盾时可为 `null` 或 `'none'`。
   - `phaseIndex` 采用 **0-based 阶段索引**（`0` 表示第一阶段，`1` 表示第二阶段，范围 `0 <= phaseIndex < totalPhases`），UI 展示时可格式化为 `第 ${phaseIndex + 1}/${totalPhases} 阶段`。
5. **`MinimapRoomSnapshot`**：
   - `gridX`、`gridY` 为秘境网格整数坐标（`+X` 向东、`+Y` 向南）。
   - `roomType === 'secret'` 且 `visited === false` 时，UI 应隐藏该房间节点直至暗门被震开/发现。
6. **`RunStatsSnapshot`**：
   - `floor` 为 **1-based 层数**（第一重秘境为 `1`）。
   - `elapsedSec` 为非负秒数（可保留小数或整数，由 UI 格式化为 `MM:SS`）。
   - `flawlessBoss` 在击败镇殿 Boss 且本场 Boss 战未受气血/罡气伤害时为 `true`，用于结算页展示「零伤本命道果」勋章。

---

## 三、接入示例与性能约束

### 3.1 引擎侧接入方式（小陈 · `src/main.ts`）

```ts
import { mountGameUi, type HudStateSnapshot } from "./ui/index.js";

const uiRoot = document.getElementById("ui-root");
if (!(uiRoot instanceof HTMLElement)) {
  throw new Error("Missing #ui-root element");
}

const ui = mountGameUi(uiRoot, {
  onResume: () => simulation.setPaused(false),
  onRestart: () => simulation.restartRun(),
  onSelectWeapon: (slotIndex) => simulation.selectWeaponSlot(slotIndex),
  onTogglePause: () => simulation.togglePause(),
});

// 在 GameLoop.onRender 中每帧调用：
ui.update(buildHudSnapshot(simulation));
```

### 3.2 UI 侧实现约束（小刘 · `src/ui/`）

1. **防抖与按需 DOM 更新**：`update(snapshot)` 每秒会被调用约 60 次，UI 实现必须做字段级脏检查（Diff），仅在数值或状态真正变化时更新对应 DOM/样式，禁止每帧重建整棵 DOM 树或产生大量 GC 压力。
2. **输入穿透**：HUD 叠层根节点（`rootEl` 内部覆盖层）在 `gamePhase === 'playing'` 时须设置 `pointer-events: none`，仅对可点击控件（如暂停按钮、法器槽按钮）及模态弹窗（暂停/胜利/陨落菜单）开启 `pointer-events: auto`，确保鼠标瞄准与左/右键开火、翻滚完全不被遮挡。
3. **像素清晰度与资产复用**：引用 `assets/sprites/ui/`、`assets/sprites/items/`、`assets/sprites/weapons/` 等 PNG 图标时强制使用 `image-rendering: pixelated`，遵循 `docs/art-spec.md` 的古风宣纸高对比色板与五行配色。
4. **安全与可维护性**：严禁引入任何修改模拟逻辑的代码；所有文本写入优先使用 `textContent` 而非拼接 `innerHTML`。
