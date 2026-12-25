# 1.0.0 里程碑规划与任务拆解（Milestones · v1.1 五行修仙冻结版）

> 本文档为 `rouge_game` 1.0.0（**v1.1 纯古风五行修仙主题**）的阶段规划与验收基准。所有阶段严格基于已拍板基线：
> - **技术栈**：`TypeScript (strict) + HTML5 Canvas / PixiJS + Vite` + `Vitest`
> - **题材与网格**：**纯古风五行修仙（金/木/水/火/土）** + `24×24` 像素网格（分离式古风法器 360° 绕手部旋转与独立发射挂点）
> - **核心战斗机制**：硬核地牢弹幕基石（有限灵力弹匣与调息换弹、身法翻滚无敌帧+后摇硬直、破阵符清弹技、可掀翻石案/符屏掩体） + **五行相克增伤破盾与双元素印记反应**
> - **首期策略**：先跑通**单层秘境垂直切片（Vertical Slice MVP）**（首发「金灵根·剑修」），验收通过后再向 1.0.0 全量内容扩充。

---

## 一、四阶段总览（P0 → P3）

### P0：架构、工程骨架与 v1.1 五行数据契约冻结 — ✅ 已完成（联合集成 `a4a2baf` / 标签 `milestone/p0-v1.1-baseline`）

- **阶段状态**：**已完成并合入集成基线**（ENG-01/02 `390e302` + ART-01/02/03 `13142e5` → 联合集成 `a4a2baf`，里程碑标签 `milestone/p0-v1.1-baseline`）。
- **阶段目标**：消除团队并行开发的接口不确定性，完成仓库工程骨架、v1.1 全部 8 份 Schema 冻结、纯古风五行美术规范定稿与数据校验流水线，使引擎开发（小陈）与美术内容开发（小刘）彻底解耦并行推进。
- **核心交付物**：
  1. 已升级的 `README.md`、本里程碑文档 `docs/milestones.md`、`docs/architecture.md`（含五行相克与双元素反应架构契约）及冻结的 UI/引擎接口契约 `docs/ui-contract.md`、`src/ui/contract.ts`、`src/ui/index.ts`。
  2. `docs/schemas/` 下 **8 份冻结版 JSON Schema（Draft 2020-12，版本 `1.1.0`）**（含新增 `element-reaction.schema.json`）及 `docs/schemas/README.md`。
  3. TypeScript + Vite + Vitest 工程骨架、`.gitignore`、构建/类型检查/测试/8 份 Schema 校验脚本与单房五行战斗沙盒原型（`390e302`）。
  4. `docs/art-spec.md`（`24×24` 纯古风五行修仙美术与色板规范定稿）、全量 MVP `data/` 配置表（含 `data/element-reactions.json`）与 45 份 RGBA PNG 像素资产包（`13142e5`）。
- **验收结果**：
  - `npm run typecheck`、`npm run test`、`npm run build` 及 `npm run validate:data`（全量 8 份 Schema 与跨表引用校验）全部通过（Exit Code 0）。
  - 联合集成提交 `a4a2baf` 已打里程碑标签 `milestone/p0-v1.1-baseline`，作为下一阶段统一起跑基线。

### P1：真实像素渲染、数据驱动与古风核心 HUD — ✅ 已完成（联合集成 `f0e1519` / 标签 `milestone/p1-p2-floor1`）

- **阶段状态**：**已完成并合入集成基线**（ENG-03 `bc2c836` + UI-01 `8b6aa49` → 联合集成 `f0e1519`，里程碑标签 `milestone/p1-p2-floor1`）。
- **阶段目标**：在已完成 P0 战斗沙盒（`390e302`）与全套 MVP 像素资产/配置表（`13142e5`）的基础上，完成运行时真实 `data/` 配置加载、真实 RGBA PNG 精灵图集与动画渲染切换，并基于冻结契约 `src/ui/contract.ts` 并行落地古风像素战斗 HUD。
- **核心交付物**：
  1. 60Hz 固定步长确定性主循环 + Canvas 2D 像素渲染管线（`imageSmoothingEnabled = false`），接入真实 `data/**/*.json` 运行时加载与 `assets/sprites/**/*.png` 精灵帧播放（含 `source-atop` 离屏受击闪白，缺失时保留五行色板回退）。
  2. 完整玩家战斗状态机、五行相克破盾与双元素反应管线、可掀翻石案掩体（放行己方弹幕仅拦敌弹）、护身剑罡主动技（`item_sword_ward`）与爆裂丹炉交互。
  3. 严格遵循冻结契约 `docs/ui-contract.md` / `src/ui/contract.ts` 的古风修仙核心 HUD（气血/护体罡气、破阵符/符钥/灵石、先天灵根徽记、法器槽与调息进度、主动技冷却、双元素反应徽标与横幅、Boss 血条与五行护盾条）。
- **验收结果**：
  - `src/main.ts` 与 `src/ui/` 严格按冻结 `src/ui/contract.ts` 零冲突合流，82 份真实 JSON 与 47 张 RGBA PNG 打包及校验全绿。
  - `npm run validate:data`、`npm run typecheck`、`npm run test`（12 文件 64/64）与 `npm run build` 全部通过（Exit Code 0）。

### P2：单层完整秘境闭环 + 镇殿 Boss（Vertical Slice MVP） — ✅ 已完成（联合集成 `f0e1519` / 标签 `milestone/p1-p2-floor1`）

- **阶段状态**：**已完成并合入集成基线**（ENG-04 `bc2c836` + UI-01/ART-04 `8b6aa49` → 联合集成 `f0e1519`，里程碑标签 `milestone/p1-p2-floor1`）。
- **阶段目标**：打通从“踏入第一重秘境引灵台 → 探索试炼/开法器法宝匣/逛坊市/探灵脉隐藏房 → 击败镇殿 Boss（含零伤奖励本命道果）→ 结算/重开”的完整单局可玩闭环。
- **核心交付物**：
  1. 单层秘境程序化生成器（基于 `data/rooms/*.json` 拼接，支持确定性 Seed 复现与全连通无重叠校验）。
  2. 房间锁门/多波妖傀刷新/清房解封流程、秘境小地图与探索状态同步。
  3. 藏宝阁（保底 1 法器匣 + 1 法宝匣，消耗秘境符钥开启）、坊市（灵石购买气血丹/护体罡气/符钥/破阵符/法器法宝）、悟道特殊房、灵脉隐藏房（法器击墙显裂纹 + 破阵符震开暗门）。
  4. 镇殿 Boss「赤煞妖尊」完整战斗（4 招式轮换 + 输出窗口 + 火系护盾破防 + 半血唤木傀 + 零受伤必掉 `item_dao_fruit_floor1` 本命道果）。
  5. 完整单局古风 UI 闭环（战斗 HUD、秘境小地图、暂停菜单、通关/陨落结算与一键重开）与新增 UI 像素装饰资产（`ui_minimap_icons.png`、`ui_ornaments.png`）。
- **验收结果**：
  - 确定性单层秘境生成器、Boss 招式/无伤道果判定、经济交互与 HUD 快照单测全绿（12 文件 64/64 用例）。
  - 完整垂直切片已通过全链路构建与实机预览验收，打标 `milestone/p1-p2-floor1` 作为 P3 全量扩充基线。

### P3：1.0.0 全量修仙内容扩充与发布打磨

- **阶段目标**：在单层秘境 MVP 底座上扩展多灵根修士、多重主题秘境、法宝羁绊、心魔煞气经济、洞府局外成长（Meta）与古风音画打磨，达到 1.0.0 发布品质。
- **核心交付物**：
  1. 补齐全部 4 位五行灵根修士（金灵根剑修、火灵根符修/丹修、木水灵根御灵散修、土灵根体修/阵傀师）及专属初始法器/主动技/被动道法。
  2. 扩充纯古风法器库（覆盖全部 7 类法器形态与凡/灵/玄/地/仙五品）、法宝/丹药/符箓池、至少 5 组法器法宝羁绊、扩展全部双元素反应与心魔煞气机制。
  3. 扩充妖傀生态位至全部 7 类（含爆傀/冲傀、控场阵妖、护盾召唤灵巫、噬宝妖箱），扩充至 3~5 重五行主题秘境与对应镇殿 Boss。
  4. 秘境地形交互全量落地（爆裂丹炉、灵油引燃、灵潭寒锋传导、毒瘴、深渊击退坠落、阵刺/滚石机关）。
  5. 宗门洞府局外解锁、古风音效/BGM、本地存档、按键提示与性能/数值调优（按需启用 PixiJS 渲染后端）。
- **验收标准**：
  - 全量 `data/` 配置 100% 通过 8 份 Schema 校验与跨表引用完整性检查。
  - 多局完整通关验证核心战斗、五行反应、存档、音效与分辨率适配均无 P0/P1 缺陷。

---

## 二、首期单层秘境垂直切片 MVP 精确清单（P1~P2 锁死范围）

> 原则：在 P2 验收完成前严格锁定首期实体规模，把**古风手感 + 五行相克破盾 + 双元素反应 + 单层秘境闭环**打磨至高标准。

### 2.1 首发修士角色（1 名）

| ID | 名称与称号 | 灵根 | 初始主法器（无限灵力） | 主动技 | 专属被动道法 | 基础属性基线 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `char_metal_sword` | **金灵根·剑修**<br>（青锋剑宗传人） | `metal`（金） | `wpn_qingfeng_sword`（青锋灵剑） | `item_sword_ward`（护身剑罡：展开护体剑阵清近身妖弹并短时增幅剑气） | `item_metal_sword_heart`（剑心通明：调息提速 +20%、散布 -25%、金系破盾 +20%） | 6 半格气血（3 满气血）、1 层护体罡气、2 张破阵符、1 枚秘境符钥 |

### 2.2 纯古风代表性法器（3 件）

| ID | 名称 | 五行 | 法器形态 (`artifactForm`) | 机制 (`archetype`) | 品质 | 灵力弹药制 | 核心手感与五行联动定位 |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- | :--- |
| `wpn_qingfeng_sword` | **青锋灵剑** | `metal`（金） | `flying_sword` | `rapid`（速射） | `white` | 无限备弹（弹匣 10 道剑气） | 高频连发金系剑气，稳定清杂兵、探测隐藏墙裂纹；**金克木**验证主力，可与癸水杖触发「寒锋」 |
| `wpn_lihuo_fan` | **离火扇**<br>（备选形态：赤炎符） | `fire`（火） | `fan` | `spread`（散射） | `green` | 有限灵力（弹匣 2 / 备弹 48） | 单发 6 道赤炎扇形弹幕，附着 `fire` 印记，强后坐力贴脸压制；可对木/土目标触发「焚林 / 熔岩」 |
| `wpn_guishui_staff` | **癸水玄霜杖** | `water`（水） | `staff` | `precision`（精准穿透） | `blue` | 有限灵力（弹匣 4 / 备弹 24） | 高速高伤穿透玄霜灵束，强微顿帧与震屏，附着 `water` 印记；**水克火**速破火修护盾，配青锋灵剑触发「寒锋」 |

### 2.3 常规妖傀（3 种生态位）

| ID | 名称 | 五行 | 生态位 (`role`) | 弹幕与护盾配置 | 教学与五行验证目标 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `enemy_wood_puppet` | **木傀小卒** | `wood`（木） | `grunt` | 缓慢逼近，单发或两连发慢速妖弹（可附带木印记） | 验证走位、掀翻石案挡弹，以及青锋灵剑**金克木（1.35×）**与离火扇触发**焚林** |
| `enemy_flame_cultivator` | **赤炎妖修** | `fire`（火） | `shotgunner` | 中距离 5 发扇形赤炎弹，施法后 1.0s 调息硬直；可选携带轻型火系护盾 | 验证迎弹身法翻滚穿过，切癸水玄霜杖触发**水克火增伤与 2.0× 破盾** |
| `enemy_earth_sniper_golem` | **玄土灵狙傀儡** | `earth`（土） | `sniper` | 原地结阵拉出 1.0s 红色预警线（`telegraphMs: 1000`），射出高速穿透土枪弹；带土系护盾 | 验证石案掩体/抓红线翻滚，以及离火扇+土印记触发**熔岩**或青锋剑+土触发**镇岳** |

### 2.4 一层镇殿 Boss（1 名）

| ID | 名称 | 五行设定 | 招式结构（3~4 招轮换，招式间预留 `800~1500ms` 输出窗口） | 零伤奖励 |
| :--- | :--- | :--- | :--- | :--- |
| `boss_chisha_demon` | **赤煞妖尊** | 主属性 `fire`（火）<br>炎木双相（半血展开火/木灵障并唤木傀护阵） | ① 360° 交替错位赤炎环弹阵；② 1.0s 红线预警后定向烈焰冲杀（撞墙震落余烬弹）；③ 3 连发炎木交叉几何弹幕；④ 半血后开启五行护盾并召唤 2 名 `enemy_wood_puppet` 施压 | 零受伤通关必掉 `item_dao_fruit_floor1`（**赤霞本命道果**：永久 `+1 最大气血`） |

### 2.5 单层程序化秘境节点构成（1 层完整闭环）

- **引灵台（`start`）**：1 个（安全出生房，入层自动补足破阵符至至少 2 张）。
- **妖阵试炼房（`combat`）**：6~8 个（1~2 波妖傀，含可掀翻石案/符屏、爆裂丹炉、灵油/灵潭/毒瘴、少量深渊与阵刺）。
- **藏宝阁（`treasure`）**：2 个（保底 1 法器匣 `chest_artifact` + 1 法宝匣 `chest_treasure`，需秘境符钥开启）。
- **秘境坊市（`shop`）**：1 个（消耗灵石购买气血丹、护体罡气、符钥、破阵符与随机法器/法宝）。
- **悟道特殊房（`special`）**：1 个（悟道祭坛/丹药补给事件房）。
- **灵脉隐藏房（`secret`）**：1 个（相邻房暗墙受法器击中显灵脉裂纹，破阵符震开进入）。
- **镇殿 Boss 房（`boss`）**：1 个（距引灵台拓扑最远端，击败赤煞妖尊后激活秘境传送阵 `exit_formation`）。

---

## 三、P0~P2 已完成交付记录与任务明细

> **并行原则**：小陈与小刘严格遵守 `docs/architecture.md` 与 `docs/ui-contract.md` 的目录所有权边界；**双方均不可擅自改动已冻结的 `src/ui/contract.ts`**。小陈在 `src/main.ts` 接入 `src/ui/index.ts` 的 `mountGameUi` 入口并推送只读快照，小刘在 `src/ui/` 下全权实现真实像素 HUD 与结算菜单，已实现零冲突合流。

### 3.1 已完成基线清单（P0 + P1/P2 单层秘境垂直切片联合集成）

| 任务 ID | 负责人 | 阶段 | 状态 | 交付提交 / 标签 | 核心交付摘要 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `P0-DOCS` | 小猪（Lead） | P0 | ✅ 已完成 | `4493564` / `39fedd5` | 冻结 v1.1 五行修仙架构、里程碑与 8 份 Draft 2020-12 JSON Schema（`1.1.0`） |
| `ENG-01` | 小陈（Engine-Dev） | P0 | ✅ 已完成 | `97c0a0f` / `390e302` | TS strict + Vite + Vitest 工程骨架、8 份 Schema + 跨表引用校验脚本（`validate:data`）与全套单测 |
| `ENG-02` | 小陈（Engine-Dev） | P0→P1 | ✅ 已完成 | `97c0a0f` / `390e302` | 60Hz 确定性主循环、Canvas 2D 像素渲染器（含五行占位回退）、战斗状态机、弹幕对象池、石案掩体与五行相克/5 大双元素反应引擎 |
| `ART-01` | 小刘（Content-Art-Dev） | P0 | ✅ 已完成 | `13142e5` | 定稿 `docs/art-spec.md`（`24×24` 网格、三层高可读色板、分离法器锚点与 RGBA PNG 规范） |
| `ART-02` | 小刘（Content-Art-Dev） | P0→P1 | ✅ 已完成 | `13142e5` | 完成全部 8 份 Schema 对应 MVP `data/` 配置表（`element-reactions.json`、剑修、3 法器、7 弹幕、3 常规妖傀 + 赤煞妖尊、11 道具、8 房间模板、45 精灵清单） |
| `ART-03` | 小刘（Content-Art-Dev） | P1 | ✅ 已完成 | `13142e5` | 产出全部 45 份 MVP 透明背景 RGBA PNG 精灵图集（`assets/sprites/**`），与精灵清单 100% 对齐 |
| `INT-P0` | 小猪（Lead） | P0 收口 | ✅ 已完成 | `a4a2baf` / tag `milestone/p0-v1.1-baseline` | 联合集成 ENG-01/02 与 ART-01/02/03，四项校验全绿，并冻结 P1/P2 UI 契约（`docs/ui-contract.md`、`src/ui/contract.ts`、`src/ui/index.ts`） |
| `ENG-03` | 小陈（Engine-Dev） | P1 | ✅ 已完成 | `bc2c836` | 运行时真实 `data/` 加载、`vite.config.ts` 资产复制与 `manifest.json` 生成、PNG 精灵与 `source-atop` 离屏闪白、石案放行己方弹幕、护身剑罡/爆裂丹炉与 `#ui-root` 快照对接 |
| `ENG-04` | 小陈（Engine-Dev） | P2 | ✅ 已完成 | `bc2c836` | 确定性单层秘境生成器（7 类必选节点）、多波锁门/解封、藏宝阁/坊市/悟道坛/暗门交互、赤煞妖尊 4 招式 Boss 战与无伤本命道果 `item_dao_fruit_floor1` 闭环 |
| `UI-01` | 小刘（Content-Art-Dev） | P1→P2 | ✅ 已完成 | `8b6aa49` | 完整古风修仙像素 HUD（气血/罡气/灵根、法器槽与调息条、反应徽标、Boss 血盾条、7 类秘境小地图）与暂停/通关/陨落模态结算页 |
| `ART-04` | 小刘（Content-Art-Dev） | P2 | ✅ 已完成 | `8b6aa49` | 新增 UI 像素精灵（`ui_minimap_icons.png`、`ui_ornaments.png` 及对应精灵清单，全库 47 PNG / 82 JSON）与 `docs/art-spec.md` 视觉规范补全 |
| `INT-P1P2` | 小猪（Lead） | P1/P2 收口 | ✅ 已完成 | `f0e1519` / tag `milestone/p1-p2-floor1` | ENG-03/04（`bc2c836`）与 UI-01/ART-04（`8b6aa49`）零冲突联合集成，全量数据校验（82 JSON）、类型检查、64/64 单测与生产构建（47 PNG）全绿 |

### 3.2 P1/P2 任务明细 — 引擎与核心系统（小陈 / Engine-Dev · ✅ 已完成 `bc2c836`）

> **目录边界（仅可修改）**：根目录工程配置（`package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`）、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/`。**严禁修改 `src/ui/`（含 `src/ui/contract.ts`）、`assets/`、`data/`。**

| 任务 ID | 阶段 | 状态 | 任务目标 | 目录边界（仅可修改） | 遵循契约 | 验收标准 |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `ENG-03` | P1 | ✅ 已完成（`bc2c836`） | **真实数据驱动加载、真实像素精灵渲染与 HUD 契约接入**：<br>1. 实现运行时数据加载与校验层，从 `data/**/*.json` 真实加载角色、法器、弹幕、妖傀、道具、房间、精灵清单与 `element-reactions.json`（替代硬编码 `sandboxData.ts` 常量，确保 Vite 开发与构建均可加载）。<br>2. 完善 `Canvas2DRenderer` 与 `SpriteRegistry` 真实 RGBA PNG 精灵图集与帧动画播放（剑修朝向/奔跑/翻滚、分离式法器 360° 旋转+左半平面翻转、五行弹幕、妖傀预警/受击/死亡、石案各状态、青石瓦片、施法灵芒与 5 大反应特效；图片缺失仍无缝回退五行占位）。<br>3. 补齐主动技「护身剑罡」（`item_sword_ward`）与爆裂丹炉基础交互；在 `index.html` 预留 `#ui-root` 并在 `src/main.ts` 调用 `mountGameUi(rootEl, callbacks)`，每帧构建并推送只读 `HudStateSnapshot`，正确响应 `onResume` / `onRestart` / `onSelectWeapon` / `onTogglePause`。 | `index.html`、`vite.config.ts`、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/` | `docs/architecture.md`、`docs/ui-contract.md`、`src/ui/contract.ts`、`docs/schemas/*.schema.json` | 1. 浏览器启动后以真实 `assets/sprites/**/*.png` 像素精灵运行（`imageSmoothingEnabled = false`），无硬编码回退残留、控制台无 404/刷屏告警。<br>2. `HudStateSnapshot` 完整覆盖全部契约字段，`UiCallbacks` 闭环可用且单测覆盖数据加载、快照映射与护身剑罡。<br>3. `typecheck` / `test` / `build` / `validate:data` 全绿。 |
| `ENG-04` | P2 | ✅ 已完成（`bc2c836`） | **单层秘境程序化循环、探索交互与镇殿 Boss「赤煞妖尊」战**：<br>1. 实现确定性 Seed 单层秘境生成器，基于 `data/rooms/*.json` 拼接全部 7 类必选节点（`start`、`combat`×6~8、`treasure`×2、`shop`、`special`、`secret`、`boss`），支持过门切房与 `minimap` 状态实时同步。<br>2. 实现进房锁门、多波妖傀刷新与清房解封；实现藏宝阁耗符钥开匣（保底 1 法器匣 + 1 法宝匣）、坊市灵石购宝、悟道特殊房交互、灵脉暗墙受法器击中显裂纹 + 破阵符震开暗门。<br>3. 实现镇殿 Boss「赤煞妖尊」（`boss_chisha_demon`）完整战斗状态机（4 招式轮换 + 招式间 0.9~1.4s 输出窗口 + 火系护盾克制破盾硬直 + 半血二阶段召唤木傀 + 零受伤必掉 `item_dao_fruit_floor1` 生效 `+1 最大气血`）、通关传送阵 `exit_formation` 及 `playing`/`paused`/`victory`/`gameover` 全状态流转与一键重开。 | `src/world/`、`src/systems/`、`src/engine/`、`src/main.ts`、`tests/` | `docs/milestones.md`、`docs/ui-contract.md`、`src/ui/contract.ts`、`room-template`/`enemy`/`item` Schema | 1. 自动化测试验证 ≥ 100 组随机 Seed 100% 连通、无空间重叠且包含全部 7 类必选节点。<br>2. 单元测试覆盖：进房锁门/清房解封、秘境藏宝/坊市/暗门炸开、赤煞妖尊招式轮换与零伤道果判定、单局胜负与重开。<br>3. 同屏 ≥ 200 弹幕 60fps 稳定无内存泄漏，`typecheck` / `test` / `build` / `validate:data` 全绿。 |

### 3.3 P1/P2 任务明细 — 古风 HUD、秘境房间与美术打磨（小刘 / Content-Art-Dev · ✅ 已完成 `8b6aa49`）

> **目录边界（仅可修改）**：`src/ui/`（**严禁修改已冻结的 `src/ui/contract.ts`**）、`data/`、`assets/`、`docs/art-spec.md`。**严禁修改 `src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/`。**

| 任务 ID | 阶段 | 状态 | 任务目标 | 目录边界（仅可修改） | 遵循契约 | 验收标准 |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `UI-01` | P1→P2 | ✅ 已完成（`8b6aa49`） | **古风修仙像素 HUD 与完整单局界面实现**：<br>1. 替换 `src/ui/index.ts` 占位实现并在 `src/ui/*` 构建完整 UI 模块（保持导出 `mountGameUi` 并复导 `contract.ts` 类型），严格消费 `HudStateSnapshot` 并绑定 `UiCallbacks`。<br>2. 实现战斗常驻 HUD：左上角气血心/护体罡气/先天灵根徽记与破阵符/符钥/灵石计数；左下角法器槽位（五行标识、弹匣/备弹/`∞`、调息进度条、点击切宝）与主动技冷却槽；中上方短时古风横幅与双元素反应徽标倒计时；底部/顶部镇殿 Boss 血条 + 五行护盾条 + 阶段指示；右上角秘境小地图（区分 7 类房间状态、走廊门连线与隐藏未发现 `secret` 房）及暂停按钮。<br>3. 实现模态界面：暂停菜单（继续/重开）、通关胜利结算页（展示 `runStats` 与「零伤本命道果」勋章/一键重开）、陨落结算页（展示本局战绩/一键重开）。 | `src/ui/index.ts`、`src/ui/*`（**不含 `src/ui/contract.ts`**） | `docs/ui-contract.md`、`src/ui/contract.ts`、`docs/art-spec.md` | 1. 零改动 `src/ui/contract.ts`，严格通过 `npm run typecheck` 与 `npm run build`。<br>2. 遵循 `docs/art-spec.md` 像素风古风宣纸/五行配色，复用 `assets/sprites/ui/` 图标且 `image-rendering: pixelated`。<br>3. `update()` 实现字段级 Diff 避免每帧整树重建；`playing` 态叠层 `pointer-events: none` 不阻挡瞄准/射击，`unmount()` 彻底清理 DOM 与监听器。 |
| `ART-04` | P2 | ✅ 已完成（`8b6aa49`） | **单层秘境房间模板库与 P2 探索视觉打磨**：<br>1. 补齐并打磨单层秘境 UI 探索与装饰像素资产（`assets/sprites/ui/ui_minimap_icons.png`、`ui_ornaments.png` 及对应 `data/sprites/*.json`，全库 47 张 RGBA PNG 与 82 份 JSON 配置），确保所有精灵图尺寸与 `sprite-manifest` 精确对齐。<br>2. 更新 `docs/art-spec.md` 同步 UI 精灵规范与色板指引（P3 阶段可继续扩充更多房间模板变体）。 | `data/rooms/`、`data/sprites/`、`assets/sprites/`、`docs/art-spec.md` | `docs/art-spec.md`、`room-template.schema.json`、`sprite-manifest.schema.json` | 1. 100% 通过 `npm run validate:data`（全部 8 份 Schema 与跨表引用校验、无悬空 `enemyId`/`spriteId`）。<br>2. 新增或调整的 PNG 全部为 RGBA 32-bit 透明像素图，严格对齐 `24×24`（Boss `48×48` / UI `16×16`）网格。 |
