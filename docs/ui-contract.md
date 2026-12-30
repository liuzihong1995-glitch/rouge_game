# UI 与引擎接口契约（`docs/ui-contract.md` · v1.6.0 1.3.0 五行灵宠与神兵融合冻结版）

> 本文档定义并冻结 `rouge_game` 1.3.0（v1.6.0 五行修仙基线，在 v1.5.1 隐藏第 4 层与真结局飞升基础上，向后兼容扩展**五行灵宠领养/随行/局内三阶进化 HUD**、**九霄炼器炉双法器融合飞升神兵**与**万象图鉴灵宠分类**交互边界）中**引擎核心层**与**古风像素 HUD / 洞府 / 突破选卡 / 炼器工坊 / 奇遇浮层 / 演武靶场 / 移动端操控 UI 层**之间的唯一交互边界，确保小陈（Engine-Dev）与小刘（Content-Art-Dev）并行开发、零合并冲突无缝合流。
>
> **向后兼容承诺**：v1.6.0 对 v1.1（P1/P2）、v1.2（P3 / 1.0.0）、v1.3（1.1.0 Sprint 1）、v1.4（1.1.0 Sprint 2）、v1.5（1.2.0 Sprint 1）与 v1.5.1（1.2.0 Sprint 2）保持 100% 向后兼容。所有 1.3.0 新增契约均为增量枚举项（`CodexCategory` 的 `'pet'`）、新增导出类型（`PetStage` / `HubPetOption` / `ActivePetHudSnapshot` / `ForgeFusionOptionSnapshot`）或可选只读字段/回调，既有业务代码与 143 项单测无需改动核心玩法即可通过严格类型检查。

---

## 一、冻结与所有权规则（硬性约束）

| 文件 / 目录 | 所有权与修改权限 | 约束说明 |
| :--- | :--- | :--- |
| `src/ui/contract.ts` | **Lead（小猪）冻结维护** | **小陈与小刘均不可擅自改动 `src/ui/contract.ts`**。仅包含纯 TypeScript 类型定义，无任何运行时代码。若确需新增或调整字段，须先提报 Lead 统一评审升级。 |
| `src/ui/index.ts` 与 `src/ui/*`（不含 `contract.ts`） | **小刘（Content-Art-Dev）独占实现** | 继续导出 `mountGameUi` 并复导 `contract.ts` 全部类型。在 `UI-02` 中补齐宗门洞府选角与道源解锁、羁绊/煞气/静音控件，以及**移动端虚拟双摇杆、右侧拇指弧形技能键、竖屏旋转横屏遮罩与安全区紧致 HUD**。 |
| `src/main.ts`、`src/engine/`、`src/systems/`、`src/world/` | **小陈（Engine-Dev）独占实现** | 在 `src/main.ts` 中导入 `mountGameUi`（来自 `./ui/index.js`），提供挂载容器与 `UiCallbacks`（含 P3 洞府、音效与移动端触控回调），每帧推送只读 `HudStateSnapshot`。**禁止小陈修改 `src/ui/*`**。 |

### 单向数据流原则
1. **状态只读下推（Engine → UI）**：UI 层仅消费引擎通过 `handle.update(snapshot)` 推送的不可变/只读 `HudStateSnapshot`，**严禁**导入或直接读写 `src/world/`、`src/systems/`、`src/engine/` 的内部运行时实例。
2. **意图回调上抛（UI → Engine）**：UI 层所有用户操作（暂停/重开/切宝、洞府选角/道源解锁/静音切换，以及**移动端左摇杆移动、右摇杆瞄准发射、技能按键与自动锁敌开关**）仅通过 `UiCallbacks` 通知引擎，由引擎决定状态流转并在下一帧通过新快照回传 UI。
3. **零副作用挂载与清理**：`mountGameUi(rootEl, callbacks)` 挂载的所有 DOM 节点、样式节点与事件监听器（含多点触控 `pointer*` / 屏幕朝向监听）必须在调用 `handle.unmount()` 时彻底移除。

---

## 二、核心契约类型与字段语义（与 `src/ui/contract.ts` 100% 对齐）

### 2.1 基础枚举类型

- **`WuXingElement`**：`'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'none'`
  - 与 `docs/schemas/` 五行属性及引擎 `ElementType` 完全对齐；`none` 表示无属性。
- **`ArtifactForm`**：`'flying_sword' | 'talisman' | 'staff' | 'fan' | 'formation_disc' | 'spirit_bow' | 'bell'`
  - 与 `weapon.schema.json` 一致，供 UI 展示法器类型角标或默认图标。
- **`RoomType`**：`'start' | 'combat' | 'treasure' | 'shop' | 'special' | 'secret' | 'boss'`
  - 与 `room-template.schema.json` 一致，供小地图区分房间节点图标与配色。
- **`DoorDirection`**：`'north' | 'south' | 'east' | 'west'`
  - 房间已发现/连通的门朝向数组，供小地图绘制走廊连线。
- **`GamePhase`**：`'hub' | 'playing' | 'breakthrough' | 'forge' | 'encounter' | 'paused' | 'victory' | 'gameover'`
  - v1.2 新增 `'hub'`（宗门洞府主界面：选角、查看战绩、道源局外解锁与启程入秘境）；`'hub'` 阶段不展示战斗暂停/结算弹窗。
  - v1.3（1.1.0 Sprint 1）新增 `'breakthrough'`（局内境界突破三选一心法阶段）：引擎暂停战斗模拟并下推 `breakthrough` 快照，UI 隐藏并归零移动端触控双摇杆、不弹出暂停/结算弹窗，展示三选一心法大卡片叠层，待玩家选择后调用 `onSelectBreakthroughArt` 恢复 `'playing'`。
  - v1.4（1.1.0 Sprint 2）新增 `'forge'`（九霄炼器炉法器淬炼工坊阶段）：引擎暂停战斗模拟、归零输入并下推 `forge` 快照，UI 隐藏并归零移动端触控双摇杆、不弹出暂停/结算弹窗，展示炼器工坊浮层（灌注五行灵珠 / 淬炼词条 / 灵能拓容 / 刷新 / 离开），待点击离开或按 `Esc` 调用 `onForgeClose` 恢复 `'playing'`。
  - v1.5（1.2.0 Sprint 1）新增 `'encounter'`（奇遇抉择房交互阶段）：引擎暂停战斗模拟、归零输入并下推 `encounter` 快照，UI 隐藏并归零移动端触控双摇杆、不弹出暂停/结算弹窗，展示古风奇遇抉择浮层（含情境叙事、选项代价/收益/风险标签与结算反馈），待选择完毕并点击离开或按 `Esc` 调用 `onEncounterClose` 恢复 `'playing'`。
- **`RunMode`**（v1.4 新增，v1.5 扩展 `'training'`）：`'standard' | 'endless' | 'daily' | 'training'`
  - 出征挑战模式枚举（三界秘境标准 3 层 / 无尽镇魔塔无限层循环 / 每日天劫固定种子试炼 / 宗门演武场练功木桩靶场）。
- **`CodexCategory`**（v1.5 新增，v1.6.0 扩展 `'pet'`）：`'weapon' | 'enemy' | 'boss' | 'synergy' | 'art' | 'anomaly' | 'pet'`
  - 万象图鉴七大收录分类（法器 / 妖傀 / 镇殿妖尊 / 羁绊 / 心法 / 天地异象 / 五行灵宠）。
- **`PetStage`**（v1.6.0 新增）：`1 | 2 | 3`
  - 五行灵宠局内三阶进化阶段枚举（`1` 幼灵 → `2` 灵兽 → `3` 圣兽）。
- **`TowerAnomalySeverity`**（v1.4 新增）：`'mild' | 'moderate' | 'extreme'`
  - 天地异象烈度分级枚举（轻劫 / 重劫 / 灭世天劫），与 `docs/schemas/tower-anomaly.schema.json` 对齐。
- **`ForgeOptionKind`**（v1.4 新增）：`'infuse_orb' | 'reforge_affix' | 'expand_ammo'`
  - 九霄炼器炉淬炼选项分类（灌注五行灵珠 / 铭刻淬炼词条 / 灵能拓容）。
- **`CultivationRealmId`**（v1.3 新增）：`'qi_refining' | 'foundation' | 'golden_core' | 'nascent_soul' | 'deity_transformation'`
  - 五大局内修仙境界冻结 ID（炼气 → 筑基 → 金丹 → 元婴 → 化神），与 `docs/schemas/cultivation-art.schema.json` 严格对齐。
- **`CultivationArtRarity`**（v1.3 新增）：`'white' | 'green' | 'blue' | 'purple' | 'gold'`
  - 心法卡片品质分层枚举（凡品白 / 灵品绿 / 玄品蓝 / 地品紫 / 仙品金）。
- **`MetaUnlockCategory`**：`'weapon' | 'item' | 'character' | 'blessing'`
  - 宗门洞府局外道源解锁分类，与 `meta-unlock.schema.json` 对齐。
- **`TouchActionKind`**（v1.2 移动端新增）：`'dodge' | 'blank' | 'interact' | 'active_item' | 'reload' | 'cycle_weapon'`
  - 移动端右侧拇指弧形技能键及快捷操作枚举（身法翻滚 / 破阵符清弹 / 互动 / 催动主动法宝 / 调息换弹 / 轮换法器）。
- **`InteractableKind`**（v1.2 移动端新增，v1.4 扩展 `'forge'`，v1.5 扩展 `'encounter'`，v1.5.1 扩展 `'chaos_rift'`）：`'table' | 'chest' | 'shop_item' | 'shrine' | 'forge' | 'encounter' | 'exit' | 'chaos_rift' | 'pickup'`
  - 角色靠近可交互对象时的实体类型，供移动端互动键动态高亮与图标切换；v1.5 新增 `'encounter'` 对应特殊房奇遇神龛（`encounter_shrine`）；v1.5.1 新增 `'chaos_rift'` 对应第 3 层 Boss 房满足秘境共鸣条件时开启的紫金「太初混沌裂隙」。

### 2.2 `HudStateSnapshot` 顶层字段

#### v1.1 核心必填字段（保持不变）

| 字段 | 类型 | 语义与约定 |
| :--- | :--- | :--- |
| `hp` / `maxHp` | `number` | 当前气血与最大气血，**单位为半格心（Half-Heart）**（例如 `6` 表示 3 颗满心，`0` 表示纯罡气角色或气血归零）。 |
| `armor` | `number` | 当前护体罡气层数（整数 `>= 0`）。 |
| `blanks` | `number` | 当前持有破阵符数量（整数 `>= 0`）。 |
| `keys` | `number` | 当前持有秘境符钥数量（整数 `>= 0`）。 |
| `coins` | `number` | 当前持有灵石数量（整数 `>= 0`）。 |
| `characterId` / `characterName` | `string` | 当前修士 ID（如 `char_metal_sword`）与中文名称（如 `金灵根·剑修`）。 |
| `spiritRoot` | `WuXingElement` | 修士先天主灵根属性（用于左上角灵根徽记渲染）。 |
| `weapons` | `ReadonlyArray<WeaponSlotSnapshot>` | 已持有法器槽位列表（顺序对应 `onSelectWeapon(slotIndex)` 的 `0`-based 索引）。 |
| `activeItem` | `ActiveItemSnapshot \| null` | 当前装备主动法宝/招式；未装备时为 `null`。 |
| `activeReactions` | `ReadonlyArray<ReactionBadgeSnapshot>` | 当前生效的双元素反应徽标列表；无生效项时为空数组 `[]`。 |
| `bannerText` | `string \| null` | 顶部/居中短时古风横幅文案；不显示时为 `null`。 |
| `boss` | `BossHudSnapshot \| null` | 当前房间存在存活镇殿 Boss 时提供其血条、五行护盾与阶段信息；否则为 `null`。 |
| `minimap` | `{ rooms: ReadonlyArray<MinimapRoomSnapshot>; currentRoomId: string }` | 单层秘境小地图只读数据。 |
| `gamePhase` | `GamePhase` | 当前运行阶段（`hub` / `playing` / `paused` / `victory` / `gameover`）。 |
| `runStats` | `RunStatsSnapshot` | 本局统计数据（`floor`、`roomsCleared`、`totalRooms`、`enemiesDefeated`、`elapsedSec`、`flawlessBoss`）。 |

#### v1.2 向后兼容可选扩展字段（P3 洞府 / 羁绊 / 煞气 / 音效 / 移动端触控）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `hub?` | `HubStateSnapshot \| null` | `null` | `gamePhase === 'hub'` 时推送的洞府状态快照（可选修士列表、已选角色 ID、道源余额、局外解锁清单、历史总历练数与最高层数）。 |
| `activeSynergies?` | `ReadonlyArray<SynergyBadgeSnapshot>` | `[]` | 本局当前已激活的法宝/法器羁绊徽标列表（含 `id`、`name`、`description`、`elements`）。 |
| `curseLevel?` | `number` | `0` | 当前心魔煞气值（`>= 0`），`> 0` 时 HUD 可展示煞气警告徽标。 |
| `audioMuted?` | `boolean` | `false` | 当前全局音效/BGM 是否处于静音状态，用于渲染静音按钮图标状态。 |
| `isTouchLayout?` | `boolean` | `false` | 是否启用移动端触屏操控层（双摇杆 + 拇指弧形技能键 + 紧致安全区 HUD）；支持引擎自动检测触控设备或运行期首次触控切换。 |
| `autoAimEnabled?` | `boolean` | `true`（触控态） | 移动端辅助自动锁敌开关状态；UI 层可渲染锁敌状态指示与切换按钮。 |
| `nearbyInteractable?` | `InteractableHintSnapshot \| null` | `null` | 角色靠近可交互对象（石案、宝箱、坊市商品、祭坛、出口传送阵、特殊拾取物）时由引擎实时推送，用于高亮移动端互动键并显示动态文案及灵石价格（`costCoins`）。 |

#### v1.3 向后兼容可选扩展字段（1.1.0 Sprint 1 多层秘境 / 境界修为 / 突破三选一）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `floorName?` | `string` | `undefined`（回退层号中文标签） | 当前所在秘境层的古风名称（如 `"赤煞古殿"`、`"玄渊青林"`、`"太虚天劫殿"`），用于右上角层数铭牌与结算页展示。 |
| `totalFloors?` | `number` | `1`（或省略不显示分母） | 本局秘境总层数（1.1.0 Sprint 1 固定为 `3`），与 `runStats.floor` 配合渲染如 `第二重·玄渊青林 (2/3)`。 |
| `cultivation?` | `CultivationProgressSnapshot \| null` | `null` | 当前局内修仙境界、修为经验进度与已获心法列表快照；为 `null` 或省略时不渲染境界修为条。 |
| `breakthrough?` | `BreakthroughStateSnapshot \| null` | `null` | 当且仅当 `gamePhase === 'breakthrough'` 时推送的境界突破三选一状态快照（目标境界与 1~3 张待选心法卡）；其余阶段为 `null`。 |

#### v1.4 向后兼容可选扩展字段（1.1.0 Sprint 2 相生连携 / 炼器工坊 / 无尽镇魔塔 & 每日试炼）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `runMode?` | `RunMode` | `'standard'` | 本局当前运行模式（`'standard'` / `'endless'` / `'daily'` / `'training'`），用于 HUD 模式角标、无尽层数标题、演武靶场与结算展示。 |
| `activeGenerationLink?` | `GenerationLinkSnapshot \| null` | `null` | 当前生效的五行相生连携爆发快照（含 `id`、`name`、`fromElement -> toElement`、`remainingMs`、`durationMs`、`summary`）；无生效连携时为 `null`。 |
| `activeAnomalies?` | `ReadonlyArray<TowerAnomalySnapshot>` | `[]` | 当前层（无尽镇魔塔）或当日（每日天劫试炼）生效的天地异象词缀列表；标准模式为空数组 `[]`。 |
| `forge?` | `ForgeStateSnapshot \| null` | `null` | 当且仅当 `gamePhase === 'forge'` 时推送的九霄炼器炉工坊状态快照；其余阶段为 `null`。 |

#### v1.5 向后兼容可选扩展字段（1.2.0 Sprint 1 奇遇抉择 / 练功靶场 / 手柄输入）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `encounter?` | `EncounterStateSnapshot \| null` | `null` | 当且仅当 `gamePhase === 'encounter'` 时推送的奇遇抉择浮层状态快照；其余阶段为 `null`。 |
| `trainingDps?` | `TrainingDpsSnapshot \| null` | `null` | 当且仅当 `runMode === 'training'` 时推送的宗门演武场木桩实时秒伤、木桩五行属性与可试用法器列表快照；非练功模式为 `null`。 |
| `gamepadConnected?` | `boolean` | `false` | 当前浏览器是否检测到已连接的标准 Web Gamepad 手柄；为 `true` 时 HUD 与暂停键位参考可展示手柄在线徽记/键位说明。 |

#### v1.5.1 向后兼容可选扩展字段（1.2.0 Sprint 2 隐藏第 4 层 / 太初混沌裂隙 / 真结局）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `isSecretFloor?` | `boolean` | `false` | 当前是否处于隐藏第 4 层「太初混沌渊」（`floor_4_taichu_chaos`）；为 `true` 时 HUD 顶栏以虚空紫金铭牌展示隐藏秘境层标识。 |
| `chaosRiftAvailable?` | `boolean` | `false` | 第 3 层击败「太虚五行道尊」后，当前 Boss 房是否已开启紫金「太初混沌裂隙」（`chaos_rift`）；为 `true` 时 HUD 可提示玩家可选择常规飞升或踏入混沌裂隙。 |

#### v1.6.0 向后兼容可选扩展字段（1.3.0 五行灵宠局内养成 HUD）

| 字段 | 类型 | 缺省安全语义 | 语义与约定 |
| :--- | :--- | :---: | :--- |
| `activePet?` | `ActivePetHudSnapshot \| null` | `null` | 本局携带随行五行灵宠时的实时状态快照（当前阶段、修为进度、特技冷却 `abilityCooldown01` 与五行羁绊激活态 `synergyActive`）；未携带灵宠时为 `null`。 |

### 2.3 新增子快照类型说明

1. **`HubCharacterOption`**：
   - 字段：`id`、`name`、`sectTitle`、`spiritRoot`、`spriteId`、`starterWeaponName`、`activeItemName`、`passiveSummary`、`maxHp`、`startingArmor`、`unlocked`。
   - `unlocked === false` 时洞府角色卡呈锁态，不可点击「启程入秘境」直至通过道源解锁。
2. **`MetaUnlockOption`**：
   - 字段：`id`、`name`、`description`、`cost`、`category`（`'weapon' | 'item' | 'character' | 'blessing'`）、`spriteId`、`unlocked`、`canAfford`。
   - `unlocked === false && canAfford === true` 时解锁按钮高亮可点，点击调用 `callbacks.onPurchaseMetaUnlock?.(item.id)`。
3. **`HubStateSnapshot`**（v1.4 扩展模式/无尽/每日字段，v1.5 扩展宗门 NPC 赐福/万象图鉴/成就殿堂）：
   - 既有必填字段：`characters`、`selectedCharacterId`、`daoEssence`、`metaUnlocks`、`totalRuns`、`bestFloor`。
   - v1.4 可选扩展字段：`selectedRunMode?: RunMode`（缺省 `'standard'`）、`dailyDateKey?: string`（本地 `YYYY-MM-DD`）、`dailySeed?: number`、`dailyAnomalies?: ReadonlyArray<TowerAnomalySnapshot>`（当日异象预览）、`endlessBestFloor?: number`（无尽最高层）、`dailyRecords?: ReadonlyArray<DailyRecordSnapshot>`（本地每日挑战历史记录）。
   - v1.5 可选扩展字段：`hubNpcs?: ReadonlyArray<HubNpcBlessingSnapshot>`（已解救/待解救宗门 NPC 与局前免费赐福清单）、`codexEntries?: ReadonlyArray<CodexEntrySnapshot>`（万象图鉴全量收录快照）、`achievements?: ReadonlyArray<AchievementSnapshot>`（修仙成就殿堂列表）、`unclaimedAchievementCount?: number`（已达成但尚未领取道源的成就红点计数）。
   - v1.5.1 可选扩展字段：`trueEndingClearedCount?: number`（缺省 `0`，历史达成「太初混沌渊」真结局飞升通关总次数，用于宗门大厅展示紫金真结局飞升印记与荣誉计数）。
   - v1.6.0 可选扩展字段：`pets?: ReadonlyArray<HubPetOption>`（五行灵宠领养与随行选择清单）、`selectedPetId?: string | null`（当前已选定出征随行的灵宠 ID，`null` 表示不携带）。
4. **`SynergyBadgeSnapshot`**：
   - 字段：`id`、`name`、`description`、`elements: ReadonlyArray<WuXingElement>`。
5. **`TouchVector`**：
   - 字段：`x: number`、`y: number`，必须归一化到 `[-1, 1]`（向量模长 `<= 1`）；松手归零时推送 `{ x: 0, y: 0 }`。
6. **`InteractableHintSnapshot`**：
   - 字段：`kind`（`'table' | 'chest' | 'shop_item' | 'shrine' | 'forge' | 'encounter' | 'exit' | 'chaos_rift' | 'pickup'`）、`label`（如 `"掀翻石案"`、`"开启法器匣"`、`"购入离火扇"`、`"参悟奇遇神龛"`、`"踏入传送阵"`、`"踏入太初混沌裂隙"`）、可选 `costCoins?: number`（坊市商品价格，非消费类省略）。
7. **`CultivationArtChoiceSnapshot`**（v1.3 新增）：
   - 字段：`id`、`name`、`description`、`rarity`（`'white' | 'green' | 'blue' | 'purple' | 'gold'`）、`element`（`WuXingElement`）、`spriteId`、`currentStacks`（当前已叠加层数，未拥有为 `0`）、`maxStacks`（上限层数）、`tagLabel`（流派标签，如 `"弹幕强化"`）。
8. **`AcquiredCultivationArtSnapshot`**（v1.3 新增）：
   - 字段：`id`、`name`、`element`、`stacks`（`>= 1`）、`spriteId`。用于 HUD 精简展示已领悟心法徽记与层数。
9. **`CultivationProgressSnapshot`**（v1.3 新增）：
   - 字段：`realmId`（`CultivationRealmId`）、`realmName`（如 `"筑基"`）、`level`（`1..5`）、`exp`（当前累计修为）、`nextLevelExp`（下一境界门槛；`isMaxRealm === true` 时等于当前门槛或满条）、`isMaxRealm`、`acquiredArts: ReadonlyArray<AcquiredCultivationArtSnapshot>`。
10. **`BreakthroughStateSnapshot`**（v1.3 新增）：
    - 字段：`targetRealmId`、`targetRealmName`、`level`（突破后的目标境界等级 `2..5`）、`choices: ReadonlyArray<CultivationArtChoiceSnapshot>`（通常为 3 张不重复且未满层的心法卡）。
11. **`GenerationLinkSnapshot`**（v1.4 新增）：
    - 字段：`id`（如 `gen_wood_to_fire`）、`name`（如 `"薪火燎原"`）、`fromElement`、`toElement`、`remainingMs`、`durationMs`、`summary`（精简战斗增幅文案）。
12. **`TowerAnomalySnapshot`**（v1.4 新增）：
    - 字段：`id`、`name`、`description`、`element`（`WuXingElement`）、`severity`（`'mild' | 'moderate' | 'extreme'`）、`spriteId`。
13. **`ForgeOptionSnapshot`**（v1.4 新增）：
    - 字段：`id`、`kind`（`'infuse_orb' | 'reforge_affix' | 'expand_ammo'`）、`name`、`description`、`element`、`costCoins`、`canAfford`、`applied`（已购买/已应用为 `true`）、`spriteId`。
14. **`ForgeStateSnapshot`**（v1.4 新增，v1.6.0 扩展神兵融合区块）：
    - 字段：`weaponId`、`weaponName`、`weaponElement`、`infusedElement: WuXingElement | null`、`appliedAffixNames: ReadonlyArray<string>`、`coins`、`options: ReadonlyArray<ForgeOptionSnapshot>`、`rerollCostCoins`；
    - v1.6.0 可选扩展字段：`fusionOptions?: ReadonlyArray<ForgeFusionOptionSnapshot>`（九霄炼器炉「神兵融合」配方候选列表，缺省为空数组 `[]`）。
15. **`DailyRecordSnapshot`**（v1.4 新增）：
    - 字段：`dateKey`（`YYYY-MM-DD`）、`characterId`、`floorReached`、`enemiesDefeated`、`elapsedSec`、`cleared`（是否 3 层飞升通关）。
16. **`EncounterChoiceSnapshot`**（v1.5 新增）：
    - 字段：`id`、`label`、`costText`（代价摘要，如 `"扣 1 满心上限"` / `"消耗 25 灵石"` / `"无代价"`）、`rewardText`（预期收益摘要）、`riskTag`（风险标签，推荐标准值 `'safe' | 'medium' | 'high' | 'rescue' | 'leave'`）、`available`（是否满足代价可执行）、可选 `disabledReason?: string`（不可选原因提示，如 `"灵石不足"` / `"气血上限不足"`）。
17. **`EncounterStateSnapshot`**（v1.5 新增）：
    - 字段：`id`、`title`、`description`、可选 `npcName?: string`、`spriteId`、`resolved`（是否已完成一次抉择结算）、可选 `outcomeText?: string`（结算反馈正文）、`choices: ReadonlyArray<EncounterChoiceSnapshot>`。
18. **`HubNpcBlessingSnapshot`**（v1.5 新增）：
    - 字段：`npcId`、`npcName`、`title`（职阶称号如 `"炼丹师"` / `"铸剑师"`）、`spriteId`、`rescued`（是否已于秘境解救入驻）、`blessingId`、`blessingName`、`blessingDescription`、`selected`（当前是否启用该局前免费赐福）。
19. **`CodexEntrySnapshot`**（v1.5 新增，v1.6.0 扩展 `'pet'`）：
    - 字段：`id`、`category`（`CodexCategory`：`'weapon' | 'enemy' | 'boss' | 'synergy' | 'art' | 'anomaly' | 'pet'`）、`name`、`element`（`WuXingElement`）、`spriteId`、`discovered`（未遭遇前 UI 展示剪影/问号遮罩）、`summary`、可选 `count?: number`（累计使用/击杀/触发/携行次数）。
20. **`AchievementSnapshot`**（v1.5 新增）：
    - 字段：`id`、`name`、`description`、`category`（标准 6 类：`combat` / `wuxing` / `exploration` / `progression` / `challenge` / `collection`）、`rewardDaoEssence`、`progress`（当前指标进度）、`target`（目标值）、`unlocked`（`progress >= target`）、`claimed`（是否已领取道源）、`spriteId`。
21. **`TrainingWeaponOption`** & **`TrainingDpsSnapshot`**（v1.5 新增）：
    - `TrainingWeaponOption`：`id`、`name`、`element`、`active`（是否当前手持）。
    - `TrainingDpsSnapshot`：`currentDps`（最近 3 秒滑动窗口秒伤）、`peakDps`（本场最高峰值秒伤）、`lastHitDamage`（末次命中伤害）、`totalDamage`（累计总伤害）、`dummyElement`（当前星辰木桩五行属性）、`availableWeapons: ReadonlyArray<TrainingWeaponOption>`（全部已解锁可一键切试法器）。
22. **`HubPetOption`**（v1.6.0 新增）：
    - 字段：`id`、`name`、`element`、`spriteId`、`costDaoEssence`、`unlocked`、`selected`、`canAfford`、`abilitySummary`、`stageNames: readonly [string, string, string]`（三阶进化古风形态名）。
23. **`ActivePetHudSnapshot`**（v1.6.0 新增）：
    - 字段：`id`、`name`、`element`、`spriteId`、`stage`（`PetStage`：`1 | 2 | 3`）、`stageName`、`exp`（当前局内灵宠修为）、`nextStageExp`（下一阶段修为门槛；满阶时等于当前门槛）、`isMaxStage`、`abilityCooldown01`（特技充能/就绪进度，钳位 `[0, 1]`，`1` 表示就绪）、`synergyActive`（与主角灵根或主法器构成同源/相生羁绊时为 `true`）。
24. **`ForgeFusionOptionSnapshot`**（v1.6.0 新增）：
    - 字段：`recipeId`、`resultWeaponId`、`resultWeaponName`、`primaryElement`、`secondaryElement`、`ingredientWeaponIds: readonly [string, string]`、`ingredientWeaponNames: readonly [string, string]`、`costCoins`、`canAfford`、`hasIngredients`（玩家背包是否同时持有配方所需两件材料法器）、`description`、`spriteId`。

### 2.4 既有子快照数值区间约定（v1.4 增量扩展 `WeaponSlotSnapshot`）

1. **`WeaponSlotSnapshot`**：`reloadProgress01` 钳位在 `[0, 1]`；`infiniteAmmo === true` 时备弹显示 `∞`；至多 1 项 `isActive === true`；v1.4 可选字段 `infusedElement?: WuXingElement | null` 展示已灌注副五行徽记，`affixCount?: number` 展示已铭刻淬炼词条数量（`>= 0`）。
2. **`ActiveItemSnapshot`**：`cooldownProgress01` 钳位在 `[0, 1]`，`1` 对应 `ready === true`。
3. **`ReactionBadgeSnapshot`**：`remainingMs` 与 `durationMs` 均为毫秒（`>= 0`）。
4. **`BossHudSnapshot`**：`shieldMaxHp <= 0` 或 `shieldHp <= 0` 时隐藏护盾条；`phaseIndex` 为 0-based（`0 <= phaseIndex < totalPhases`）。
5. **`MinimapRoomSnapshot`**：`roomType === 'secret'` 且 `visited === false` 时隐藏。
6. **`RunStatsSnapshot`**（v1.5.1 增量扩展真结局与隐藏层标记）：`floor` 为 1-based；`flawlessBoss` 用于展示「零伤本命道果」勋章；可选字段 `secretFloorEntered?: boolean`（缺省 `false`，本局是否踏入过隐藏第 4 层「太初混沌渊」）、`trueEnding?: boolean`（缺省 `false`，本局是否击败「太初混沌古尊」并踏入太初飞升阵达成真结局胜利）。

### 2.5 `UiCallbacks` 回调语义

| 回调 | 必选/可选 | 触发时机与契约约定 |
| :--- | :---: | :--- |
| `onResume()` | 必选 | 暂停菜单点击「继续修仙」。 |
| `onRestart()` | 必选 | 暂停/结算页点击「重开本局 / 再探秘境」。 |
| `onSelectWeapon(slotIndex)` | 必选 | 点击底部法器槽切换对应 `0`-based 法器。 |
| `onTogglePause()` | 必选 | 点击右上角暂停按钮。 |
| `onSelectCharacter?(characterId)` | 可选（P3） | 洞府选角界面点击某位修士卡片，请求切换当前选中角色。 |
| `onStartRun?()` | 可选（P3） | 洞府界面点击「踏入秘境」，由引擎以已选角色与已解锁词条生成新单局并转入 `'playing'`。 |
| `onPurchaseMetaUnlock?(unlockId)` | 可选（P3） | 洞府道源阁点击解锁指定词条，由引擎校验道源余额、扣费、持久化 `rouge_game_meta_v1` 并回推新快照。 |
| `onToggleMute?()` | 可选（P3） | 点击 HUD/洞府/暂停页的静音开关，由引擎切换音频静音态并持久化。 |
| `onReturnToHub?()` | 可选（P3） | 暂停/胜利/陨落结算页点击「返回洞府」，由引擎结算局外道源并切换 `gamePhase` 至 `'hub'`。 |
| `onTouchMove?(vec)` | 可选（P3 移动端） | 左侧虚拟移动摇杆拖动/释放时连续推送归一化移动向量 `vec`（`[-1, 1]`）；抬起时推送 `{ x: 0, y: 0 }`。 |
| `onTouchAim?(vec, firing)` | 可选（P3 移动端） | 右侧虚拟瞄准发射摇杆拖动/点击/释放时推送瞄准向量 `vec` 与开火态 `firing`。**特殊契约：当 `vec` 为零向量（`|vec| < 0.05`）且 `firing === true` 时，若 `autoAimEnabled` 开启，引擎自动触发辅助锁敌朝向当前房间最近存活目标施法**；抬起时推送 `({ x: 0, y: 0 }, false)`。 |
| `onTouchAction?(action)` | 可选（P3 移动端） | 右侧拇指弧形技能键按下时单次触发对应动作（`dodge` / `blank` / `interact` / `active_item` / `reload` / `cycle_weapon`），由引擎在下一固定步长消费。 |
| `onToggleAutoAim?()` | 可选（P3 移动端） | 点击移动端辅助锁敌开关按钮，由引擎切换 `autoAimEnabled` 并持久化。 |
| `onSelectBreakthroughArt?(artId)` | 可选（v1.3 / 1.1.0 Sprint 1） | 在 `gamePhase === 'breakthrough'` 突破三选一界面点击某张心法卡片或触屏选中时触发，传入选中的 `artId`。引擎校验该 `artId` 属于当前待选池后立即叠加心法效果、晋升境界并恢复 `'playing'`（或进入连续下一次突破）。PC 端键盘 `1/2/3` 快捷键在 `breakthrough` 阶段由引擎直接响应或经同一回调触发，严禁误触发法器槽位切换。 |
| `onSelectRunMode?(mode)` | 可选（v1.4 / 1.1.0 Sprint 2） | 宗门洞府界面切换挑战模式（`'standard'` / `'endless'` / `'daily'`）时触发，引擎更新 `selectedRunMode` 并回推刷新后的 `HubStateSnapshot`。 |
| `onForgeSelectOption?(optionId)` | 可选（v1.4 / 1.1.0 Sprint 2） | 在 `gamePhase === 'forge'` 九霄炼器工坊浮层中点击某项灵珠灌注/词条淬炼/灵能拓容卡片时触发，引擎校验灵石与可购买状态、扣费生效并实时下推更新后的 `ForgeStateSnapshot` 与 `WeaponSlotSnapshot`。 |
| `onForgeReroll?()` | 可选（v1.4 / 1.1.0 Sprint 2） | 在 `gamePhase === 'forge'` 工坊中点击「刷新炉火/重置选项」按钮时触发，引擎扣除 `rerollCostCoins` 并重新抽取当前炼器炉未购买候选池。 |
| `onForgeClose?()` | 可选（v1.4 / 1.1.0 Sprint 2） | 在 `gamePhase === 'forge'` 工坊中点击「离开炼器炉」按钮（或引擎捕获 `Esc`）时触发，引擎关闭工坊浮层并恢复 `gamePhase = 'playing'`。 |
| `onEncounterSelectChoice?(choiceId)` | 可选（v1.5 / 1.2.0 Sprint 1） | 在 `gamePhase === 'encounter'` 奇遇抉择浮层点击某项可选抉择时触发；引擎校验代价、按权重结算结果（含解救 NPC 写入 `rescuedNpcIds`），将 `encounter.resolved` 置为 `true` 并填充 `outcomeText`。 |
| `onEncounterClose?()` | 可选（v1.5 / 1.2.0 Sprint 1） | 在 `gamePhase === 'encounter'` 浮层点击「离开/继续前行」（或按 `Esc`）时触发，引擎关闭奇遇浮层、若存在凶签伏击则在房内刷出伏击妖傀并恢复 `gamePhase = 'playing'`。 |
| `onSelectNpcBlessing?(blessingId)` | 可选（v1.5 / 1.2.0 Sprint 1） | 宗门大厅切换局前免费 NPC 赐福时触发（传入 `blessingId` 选中该已解救 NPC 的赐福，传入 `null` 取消选择），引擎持久化 `selectedNpcBlessingId` 并刷新 `HubStateSnapshot.hubNpcs`。 |
| `onClaimAchievement?(achievementId)` | 可选（v1.5 / 1.2.0 Sprint 1） | 宗门大厅成就殿堂点击「领取道源」按钮时触发，引擎校验 `unlocked && !claimed`、发放 `rewardDaoEssence` 至永久道源并持久化 `claimedAchievementIds`。 |
| `onStartTraining?()` | 可选（v1.5 / 1.2.0 Sprint 1） | 宗门大厅点击「进入演武练功场」一键启动 `RunMode = 'training'` 独立练功木桩房，配置无限备弹与星辰木桩并切入 `gamePhase = 'playing'`。 |
| `onTrainingResetDps?()` | 可选（v1.5 / 1.2.0 Sprint 1） | 练功木桩靶场 HUD 点击「重置秒伤」时触发，引擎清零 3 秒滑窗队列、`currentDps`、`peakDps`、`lastHitDamage` 与 `totalDamage`。 |
| `onTrainingCycleDummyElement?()` | 可选（v1.5 / 1.2.0 Sprint 1） | 练功木桩靶场 HUD 点击「切换木桩五行」时触发，按 `none -> metal -> wood -> water -> fire -> earth -> none` 循环切换木桩属性（并在切换至纯五行时附带可测破盾的五行护盾）。 |
| `onTrainingEquipWeapon?(weaponId)` | 可选（v1.5 / 1.2.0 Sprint 1） | 练功木桩靶场 HUD 点击某把已解锁法器标签时触发，引擎立即切换/装备该法器（配无限备弹与满弹匣）便于连贯测试五行相克、相生连携与双元素反应。 |
| `onSelectPet?(petId)` | 可选（v1.6.0 / 1.3.0） | 宗门大厅灵宠栏点击某只已解锁灵宠切换随行（传入 `petId`），或点击取消随行（传入 `null`）；引擎持久化写入 `rouge_game_meta_v1.selectedPetId` 并回推刷新后的 `HubStateSnapshot`。 |
| `onUnlockPet?(petId)` | 可选（v1.6.0 / 1.3.0） | 宗门大厅灵宠栏点击消费永久道源 `daoEssence` 领养未解锁灵宠时触发；引擎校验余额、扣费、持久化写入 `rouge_game_meta_v1.unlockedPetIds` 并自动刷新快照。 |
| `onForgeFuseWeapon?(recipeId)` | 可选（v1.6.0 / 1.3.0） | 在 `gamePhase === 'forge'` 九霄炼器炉工坊「神兵融合」区块点击某条满足材料与灵石条件的配方时触发；引擎消耗两件材料法器与灵石，铸就金品双元素绝世神兵、继承最高淬炼词条并默认赋予 `secondaryElement`，随后回推更新后的 `ForgeStateSnapshot` 与 `WeaponSlotSnapshot`。 |

---

## 三、接入示例与性能/触控约束

### 3.1 引擎侧接入方式（小陈 · `src/main.ts`）

```ts
import { mountGameUi, type HudStateSnapshot } from "./ui/index.js";

const ui = mountGameUi(uiRoot, {
  onResume: () => simulation.setPaused(false),
  onRestart: () => simulation.restartRun(),
  onSelectWeapon: (slotIndex) => simulation.selectWeaponSlot(slotIndex),
  onTogglePause: () => simulation.togglePause(),
  // P3 可选回调（洞府 / 音效 / 移动端双摇杆与技能键）
  onSelectCharacter: (characterId) => metaController.selectCharacter(characterId),
  onStartRun: () => startNewRunFromHub(),
  onPurchaseMetaUnlock: (unlockId) => metaController.purchaseUnlock(unlockId),
  onToggleMute: () => audioManager.toggleMute(),
  onReturnToHub: () => returnToHub(),
  onTouchMove: (vec) => input.setTouchMove(vec),
  onTouchAim: (vec, firing) => input.setTouchAim(vec, firing),
  onTouchAction: (action) => input.triggerTouchAction(action),
  onToggleAutoAim: () => toggleAutoAim(),
  // v1.1.0 Sprint 1 可选回调（境界突破三选一心法）
  onSelectBreakthroughArt: (artId) => simulation.selectBreakthroughArt(artId),
  // v1.1.0 Sprint 2 可选回调（模式切换与九霄炼器炉工坊）
  onSelectRunMode: (mode) => simulation.selectRunMode(mode),
  onForgeSelectOption: (optionId) => simulation.selectForgeOption(optionId),
  onForgeReroll: () => simulation.rerollForgeOptions(),
  onForgeClose: () => simulation.closeForgeWorkshop(),
  // v1.2.0 Sprint 1 可选回调（奇遇抉择 / NPC 赐福 / 成就领取 / 练功靶场）
  onEncounterSelectChoice: (choiceId) => simulation.selectEncounterChoice(choiceId),
  onEncounterClose: () => simulation.closeEncounter(),
  onSelectNpcBlessing: (blessingId) => metaController.selectNpcBlessing(blessingId),
  onClaimAchievement: (achievementId) => metaController.claimAchievement(achievementId),
  onStartTraining: () => simulation.startTrainingRange(),
  onTrainingResetDps: () => simulation.resetTrainingDps(),
  onTrainingCycleDummyElement: () => simulation.cycleTrainingDummyElement(),
  onTrainingEquipWeapon: (weaponId) => simulation.equipTrainingWeapon(weaponId),
  // v1.3.0 可选回调（五行灵宠领养/随行与炼器炉神兵融合）
  onSelectPet: (petId) => metaController.selectPet(petId),
  onUnlockPet: (petId) => metaController.unlockPet(petId),
  onForgeFuseWeapon: (recipeId) => simulation.fuseWeaponAtForge(recipeId),
});

// 在 GameLoop.onRender 中每帧推送只读快照：
ui.update(buildHudSnapshot(simulation));
```

### 3.2 UI 侧实现约束（小刘 · `src/ui/`）

1. **防抖与按需 DOM 更新**：`update(snapshot)` 每秒被调用约 60 次，UI 必须做字段级脏检查（Diff），禁止每帧重建 DOM 树。
2. **输入穿透与多点触控隔离**：
   - HUD 叠层根节点在 `gamePhase === 'playing'` 时保持 `pointer-events: none`，仅对可点击按钮与双摇杆热区开启 `pointer-events: auto`。
   - 虚拟左/右摇杆与弧形技能键必须基于 Pointer Events 的 **`pointerId` 严格绑定隔离**（并调用 `setPointerCapture`），确保同时「左移动 + 右瞄准发射 + 点击翻滚/破阵符」绝不串指或丢失抬起事件（`pointercancel` / `lostpointercapture` 必须归零摇杆状态）。
3. **移动端横屏安全区与视野保护**：
   - 全量控件遵循 `env(safe-area-inset-*)` 避让刘海与手势横条；
   - `isTouchLayout === true` 时自动切换紧致 HUD（左上血量/资源、右上小地图/暂停/静音/锁敌、下方居中精简法器切换或集成切宝键），确保不与左右下角双摇杆及弧形技能键重叠，中间战斗视野留白充足；
   - 竖屏状态弹出古风旋转横屏遮罩，提示玩家横屏握持。
4. **像素清晰度与安全写入**：PNG 图标强制 `image-rendering: pixelated`；所有动态文本使用 `textContent` 而非拼接 `innerHTML`。
