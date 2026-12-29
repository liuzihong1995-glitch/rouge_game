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

### P3：1.0.0 全量修仙内容扩充、局外洞府与移动端转型 — ✅ 1.0.0 完整内容集成（RC1）已完成（联合集成 `0dc0d3d` + 对齐 `182e048` / 标签 `v1.0.0-rc1`）

- **阶段状态**：
  - **P3 移动端移植专项（H5 + PWA 横屏触控与修仙音画）— ✅ 已完成并合入集成基线**（`MOB-ENG-01/02` `29b0526` + `MOB-UI-01/02` `d29cf56` → 零冲突联合集成 `d74fe8b`，里程碑标签 `milestone/p3-mobile-v1`）。
  - **P3-B 1.0.0 全量修仙内容与洞府局外扩充（4 角色 / 7 生态位妖傀 / 6 地形交互 / 7 羁绊 / 16 项洞府局外解锁 / 84 像素精灵）— ✅ 已完成并合入 1.0.0 完整内容集成基线（RC1）**（`ENG-05/06` `f3c37a0` + `ART-05/UI-02` `dcf6d96` → 零冲突联合集成 `0dc0d3d` + 真实 155 JSON 联调对齐 `182e048`，标签 `v1.0.0-rc1`）。
- **阶段目标**：在单层秘境 MVP 底座（`milestone/p1-p2-floor1`）上完成**移动端横屏触控与 H5/PWA 转型**，并扩充至 4 位五行灵根修士、全 7 类妖傀生态位、全量 6 大地形元素交互、法宝羁绊与心魔煞气、宗门洞府局外成长（Meta）及 Web Audio 古风像素音画，达到 1.0.0 移动端+桌面双端可玩品质。
- **阶段分期**：
  - **P3-Mobile（✅ 已完成）**：向后兼容契约与 Schema v1.2 冻结（`P3-CONTRACT` `838d562`）→ 移动端 PWA 底座、双摇杆输入融合/智能自动锁敌与 Web Audio 古风 SFX/BGM（`MOB-ENG-01/02` `29b0526`）+ 虚拟双摇杆/拇指技能弧、安全区紧凑 HUD 与竖屏横置提示遮罩（`MOB-UI-01/02` `d29cf56`）→ 联合集成 `d74fe8b` / `milestone/p3-mobile-v1`。
  - **P3-B / 1.0.0 完整内容集成 RC1（✅ 已完成）**：并行交付 4 角色/7 生态位妖傀/6 地形交互/羁绊/煞气/宗门洞府引擎（`ENG-05/06` `f3c37a0`）与全量 155 份真实 JSON / 84 张 RGBA PNG / 宗门洞府与羁绊煞气 HUD（`ART-05/UI-02` `dcf6d96`）→ 零冲突联合集成 `0dc0d3d` + 真实数据联调对齐 `182e048` → 标签 `v1.0.0-rc1`。
  - **1.1.0+ 后续演进（规划中）**：多重五行主题秘境（2~3 层及以上与对应镇殿 Boss）、全量数值平衡、真机横屏性能压测与 Capacitor 原生封装评估。
- **核心交付物**：
  1. 补齐全部 4 位五行灵根修士（`char_metal_sword`、`char_fire_talisman`、`char_wood_water_wanderer`、`char_earth_golemancer`）及专属初始法器/主动技/被动道法。
  2. 补齐全部 7 类常规妖傀生态位（新增 `enemy_charger_bomber`、`enemy_formation_controller`、`enemy_spirit_summoner`、`enemy_chest_mimic`）与全量 6 类地形元素交互（爆裂丹炉、灵油+火、灵潭+水/金、毒瘴、深渊推落秒杀、阵刺）。
  3. 落地法宝羁绊（`data/synergies.json`）、心魔煞气（`curseLevel`）与宗门洞府局外成长（`data/meta-unlocks.json` + `localStorage` 键 `rouge_game_meta_v1`）。
  4. 落地纯 Web Audio API 古风五声音阶 SFX/BGM（含移动端首次触控解锁与静音持久化）。
  5. **移动端 H5 + PWA 横屏适配**：`viewport-fit=cover` + `touch-action: none` + 安全区避让 + DPR `<= 2` 限频 + 虚拟双摇杆（`pointerId` 隔离防串指）+ 智能辅助锁敌 + 右侧拇指弧形技能键（含动态高亮互动键）+ 竖屏旋转横屏遮罩。
- **验收标准**：
  - 全量 `data/` 配置 100% 通过 10 份 Schema（8 份 v1.1.0 + 2 份 v1.2.0）校验与跨表引用完整性检查。
  - `npm run typecheck`、`npm run test`、`npm run build`、`npm run validate:data` 全绿；桌面键鼠与移动端横屏真机触控联调无 P0/P1 缺陷。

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

---

## 四、P3-A 原子任务明细与验收标准（内容扩充、洞府局外与移动端横屏转型）

> **并行契约基准**：详见 [`docs/p3-contract.md`](p3-contract.md)、[`docs/ui-contract.md`](ui-contract.md)（v1.2）与 [`docs/schemas/README.md`](schemas/README.md)（v1.2.0）。小陈与小刘继续严格遵守目录所有权隔离，**严禁擅自改动已冻结的 `src/ui/contract.ts`**。

### 4.1 契约基线冻结（小猪 / Lead）

| 任务 ID | 阶段 | 状态 | 任务目标 | 目录边界 | 验收标准 |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `P3-CONTRACT` | P3-A 准备 | ✅ 已完成（`838d562`） | 向后兼容扩展 `src/ui/contract.ts`（v1.2：新增 `'hub'`、`HubCharacterOption`、`MetaUnlockOption`、`HubStateSnapshot`、`SynergyBadgeSnapshot`、`TouchActionKind`、`TouchVector`、`InteractableHintSnapshot` 及可选快照字段/回调）与 `docs/ui-contract.md`；新增 `synergy.schema.json` 与 `meta-unlock.schema.json`（v1.2.0）并更新 `docs/schemas/README.md`；冻结 `docs/p3-contract.md`（含移动端 H5+PWA 横屏响应式与触控分工）并更新本里程碑文档。 | `src/ui/contract.ts`、`src/ui/index.ts`、`src/ui/modals.ts`（仅 `'hub'` 最小兼容）、`docs/`、`tests/schemaValidation.test.ts`（同步 10 Schema 计数） | 既有 64 单测、82 份数据校验、`typecheck` 与 `build` 100% 退出码 0；零改动业务玩法与美术资产。 |

### 4.1.1 P3 移动端移植专项交付记录（H5 + PWA 横屏触控与修仙音画 · ✅ 已完成）

| 任务 ID | 负责人 | 阶段 | 状态 | 交付提交 / 标签 | 核心交付摘要 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `MOB-ENG-01/02` | 小陈（Engine-Dev） | P3-Mobile | ✅ 已完成 | `29b0526` | 落地 PWA `manifest.webmanifest` 与 `viewport-fit=cover` 移动端视口（含 `?touch=1` 模拟开关）、DPR `<= 2` 限频自适应、双端触控输入融合（`onTouchMove`/`onTouchAim`/`onTouchAction`/`onToggleAutoAim` 与零向量智能锁敌）、`nearbyInteractable` 实时邻近探测与纯 Web Audio API 古风五声音阶 SFX/BGM（含首次触控解锁与静音持久化），单测扩展至 14 文件 77/77 全绿。 |
| `MOB-UI-01/02` | 小刘（Content-Art-Dev） | P3-Mobile | ✅ 已完成 | `d29cf56` | 新增 `src/ui/touchControls.ts`（`pointerId` 严格隔离双摇杆、右摇杆轻点自动锁敌/拖拽手瞄、`pointercancel`/`blur`/非游玩态强制归零、右侧拇指弧形 6 技能键与 `nearbyInteractable` 动态高亮带价文案）；升级 `hud.ts`/`minimap.ts`/`modals.ts`/`styles.ts`（安全区 `env(safe-area-inset-*)` 紧凑布局、静音/锁敌顶栏键、竖屏旋转提示遮罩与 PC/触控暂停键位指引）并扩充 `ui_ornaments.png` 至 `208×16`（13 帧 RGBA）。 |
| `INT-P3-MOB` | 小猪（Lead） | P3-Mobile 收口 | ✅ 已完成 | `d74fe8b` / tag `milestone/p3-mobile-v1` | `MOB-ENG-01/02`（`29b0526`）与 `MOB-UI-01/02`（`d29cf56`）零冲突联合集成，全量 10 Schema / 82 JSON 校验、类型检查、14 文件 77/77 单测与生产构建（含 `manifest.webmanifest`、83 JSON、47 PNG）全绿。 |

### 4.1.2 P3-B 全量内容扩充与 1.0.0 完整内容集成（RC1）交付记录（✅ 已完成）

| 任务 ID | 负责人 | 阶段 | 状态 | 交付提交 / 标签 | 核心交付摘要 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `ENG-05/06` | 小陈（Engine-Dev） | P3-B | ✅ 已完成 | `f3c37a0` | 落地 4 位五行修士机制（含火鸦灵宠/玄机破禁符/须弥减速阵/纯罡气 `armorOnly` 与过热冷却）、4 类新妖傀 AI（冲锋自爆/控场阵法/护盾召唤/宝箱怪）、全量 6 大地形元素交互（`terrainSystem.ts`）、法宝羁绊与心魔煞气引擎（`synergySystem.ts`）、宗门洞府局外成长与 `rouge_game_meta_v1` 持久化（`metaProgression.ts`）以及 `vite.config.ts` `base: './'` + `manifest.json` v1.2.0 相对路径构建支持。 |
| `ART-05/UI-02` | 小刘（Content-Art-Dev） | P3-B | ✅ 已完成 | `dcf6d96` | 补齐全量 155 份真实 JSON（4 角色含 `char_earth_golemancer` `maxHalfHearts=0`、9 法器、16 弹幕、8 妖傀+Boss 含 `enemy_chest_mimic`、23 道具含 `item_fire_crow_seal`/`item_xuanji_lockpick`/`item_xumi_slow_array`、7 组 `synergies.json`、16 项 `meta-unlocks.json`、84 精灵清单）与 84 张 RGBA PNG 资产，并落地宗门洞府主界面（`src/ui/hub.ts`）、羁绊徽标/心魔煞气 HUD 与全量像素样式。 |
| `INT-V1.0.0-RC1` | 小猪（Lead） | 1.0.0 RC1 收口 | ✅ 已完成 | `0dc0d3d` + `182e048` / tag `v1.0.0-rc1` | 零冲突合并 `f3c37a0` 与 `dcf6d96` 并完成真实 155 份 JSON 单一真源联调对齐（`dataLoader.ts` 去 fallback 污染、`activeItemSystem.ts` 兼容 `enemyTimeScale`/`projectileTimeScale`、`item_fire_crow_seal` 火鸦爆燃+宝箱怪显形及 4 组 P3-B 单测对齐）；全量 10 Schema / 155 JSON 校验、类型检查（`src/` 0 `any`）、19 文件 99/99 单测与生产构建（156 JSON + 84 PNG）全绿。 |

### 4.2 引擎、系统与移动端底座（小陈 / Engine-Dev · ✅ 已完成 `f3c37a0`）

> **目录边界（仅可修改）**：`index.html`、`manifest.webmanifest`（及 `public/`）、`package.json`、`vite.config.ts`、`scripts/`、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/`。**严禁修改 `src/ui/*`（含 `src/ui/contract.ts`）、`assets/`、`data/`、`docs/art-spec.md`。**

| 任务 ID | 阶段 | 状态 | 任务目标 | 目录边界（仅可修改） | 遵循契约 | 验收标准 |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `ENG-05` | P3-B | ✅ 已完成（`f3c37a0`） | **校验器升级、4 角色/7 生态位妖傀、全量地形元素交互与羁绊/煞气引擎**：<br>1. 升级 `scripts/data-validator.ts`：`SchemaName` 与 `SINGLETON_FILE_TO_SCHEMA` 显式映射 `"synergies.json": "synergy"` 与 `"meta-unlocks.json": "meta-unlock"`，补齐羁绊与局外解锁的 ID 唯一性与外键交叉引用校验；同步扩展 `src/engine/dataLoader.ts` / `nodeDataLoader.ts` 加载两份新单例（缺失时提供安全空回退）。<br>2. 支持 4 位五行灵根修士（含双灵根 `secondarySpiritRoot` 与土灵根纯罡气 `armorOnly`）及 4 类新常规妖傀 AI（`enemy_charger_bomber` 冲锋+亡语爆弹、`enemy_formation_controller` 地面预警阵法、`enemy_spirit_summoner` 护盾召唤、`enemy_chest_mimic` 宝箱伪装暴起）。<br>3. 全量落地 6 类地形元素交互：爆裂丹炉引爆与链式点燃、灵油+火连片燃烧/水浇灭、灵潭+水/金寒锋传导、毒瘴累积/火爆燃/破阵符吹散、深渊推落秒杀常规怪（Boss 免疫）、阵刺伤害与翻滚凌空无伤。<br>4. 实现法宝羁绊重算与效果聚合（推送 `activeSynergies`）及心魔煞气 `curseLevel` 机制。 | `scripts/`、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/` | `docs/p3-contract.md`、`docs/schemas/synergy.schema.json`、`docs/schemas/meta-unlock.schema.json`、`src/ui/contract.ts` | 1. 新增单测覆盖：10 Schema 校验（含 `synergy`/`meta-unlock` 正反夹具）、4 新妖傀行为、6 类地形元素交互（含深渊推落秒杀与灵油+火/灵潭+金传导）、羁绊激活与煞气统计。<br>2. `typecheck` / `test` / `build` / `validate:data` 全部退出码 0。 |
| `ENG-06` | P3-B | ✅ 已完成（`f3c37a0`） | **洞府局外存档、Web Audio 古风音画与移动端 H5+PWA 双端触控底座**：<br>1. 实现宗门洞府阶段（`gamePhase: 'hub'`）状态流转、道源结算与 `localStorage` 持久化（冻结键 `rouge_game_meta_v1`，损坏/无 DOM 环境安全降级），完整对接 `hub` 快照与 `onSelectCharacter` / `onStartRun` / `onPurchaseMetaUnlock` / `onReturnToHub`。<br>2. 实现纯 Web Audio API 五声音阶古风 SFX/BGM 合成引擎（覆盖 `docs/p3-contract.md` 全部音效事件与三态 BGM），接入 `audioMuted` / `onToggleMute` 持久化，实现移动端首次用户手势自动 `AudioContext.resume()` 解锁。<br>3. 落地**移动端 H5 + PWA 底座**：升级 `index.html`（`viewport-fit=cover`、`user-scalable=no`、`touch-action: none`、`overscroll-behavior: none`）与 `manifest.webmanifest`；支持 `vite --host 0.0.0.0` 真机联调与相对 `BASE_URL`（兼容 Capacitor）。<br>4. 升级 `src/engine/input.ts` 与 `src/main.ts`：融合键鼠与移动端触控回调（`onTouchMove`、`onTouchAim`、`onTouchAction`、`onToggleAutoAim`），实现右摇杆零向量开火时的**智能自动锁敌**、`nearbyInteractable` 实时邻近探测与横屏响应式 Canvas 缩放（DPR `<= 2` 限频）。 | `index.html`、`manifest.webmanifest`、`package.json`、`vite.config.ts`、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/` | `docs/p3-contract.md`、`docs/ui-contract.md`、`src/ui/contract.ts` | 1. 单测覆盖 `rouge_game_meta_v1` 读写/损坏容错/道源解锁、`NullAudioManager` 静音状态、双端触控输入融合（含零向量自动锁敌）与 `nearbyInteractable` 探测。<br>2. 手机横屏/桌面模拟触控下 60fps 稳定，首次触控正常解锁音频，`typecheck` / `test` / `build` / `validate:data` 全绿。 |

### 4.3 美术内容配置与洞府/移动端双摇杆 UI（小刘 / Content-Art-Dev · ✅ 已完成 `dcf6d96`）

> **目录边界（仅可修改）**：`src/ui/*`（**严禁修改 `src/ui/contract.ts`**）、`data/`、`assets/`、`docs/art-spec.md`。**严禁修改 `scripts/`、`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`、`tests/`。**

| 任务 ID | 阶段 | 状态 | 任务目标 | 目录边界（仅可修改） | 遵循契约 | 验收标准 |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `ART-05` | P3-B | ✅ 已完成（`dcf6d96`） | **全量 4 角色、4 新妖傀、扩展法器/法宝、羁绊与洞府解锁资产包**：<br>1. 补齐 3 位新修士（`char_fire_talisman`、`char_wood_water_wanderer`、`char_earth_golemancer`）及专属初始法器/主动/被动/弹幕与 RGBA PNG 精灵。<br>2. 补齐 4 类新常规妖傀（`enemy_charger_bomber`、`enemy_formation_controller`、`enemy_spirit_summoner`、`enemy_chest_mimic`）及对应弹幕/预警特效与 RGBA PNG 精灵。<br>3. 产出符合 v1.2.0 Schema 的 `data/synergies.json`（至少 5 组跨五行/法器法宝羁绊）与 `data/meta-unlocks.json`（覆盖角色、法器、法宝与洞府祝福解锁项），并补充对应扩展试炼房模板与 `docs/art-spec.md`。 | `data/`、`assets/`、`docs/art-spec.md` | `docs/p3-contract.md`、`docs/schemas/*.schema.json`、`docs/art-spec.md` | 1. 全部新增与既有 JSON 100% 符合对应 Schema（v1.1.0 / v1.2.0）且无悬空外键引用。<br>2. 全部新增 PNG 为 RGBA 32-bit 透明像素图，严格对齐 `24×24`（UI `16×16`）网格与古风五行高可读色板。 |
| `UI-02` | P3-B | ✅ 已完成（`dcf6d96`） | **宗门洞府 UI、羁绊/静音扩展与移动端虚拟双摇杆横屏 HUD**：<br>1. 实现宗门洞府主界面（`gamePhase === 'hub'`）：展示 4 位修士选角卡（灵根、属性、初始法器/技能与锁态）、道源余额与局外解锁阁（`onSelectCharacter` / `onPurchaseMetaUnlock` / `onStartRun`），在暂停/结算页增加「返回洞府」（`onReturnToHub`）。<br>2. 扩展战斗 HUD：展示已激活法宝羁绊徽标（`activeSynergies`）、心魔煞气指示（`curseLevel`）、静音切换键（`audioMuted` / `onToggleMute`）与辅助锁敌切换键（`autoAimEnabled` / `onToggleAutoAim`）。<br>3. 完整实现**移动端横屏触控交互层**（`isTouchLayout === true` 时激活）：<br>   - 左下/左半屏浮现式虚拟移动摇杆（`onTouchMove`）+ 右下虚拟瞄准发射摇杆（`onTouchAim`，支持按住中心零向量触发自动锁敌），严格按 **`pointerId` + `setPointerCapture` 隔离防串指**，并在 `pointercancel`/`lostpointercapture` 时可靠复位；<br>   - 右侧拇指弧形技能键（翻滚 `dodge`、破阵符 `blank`、主动法宝 `active_item`、调息 `reload`、切宝 `cycle_weapon`、以及读取 `nearbyInteractable` 动态高亮与展示价格文案的互动键 `interact`）；<br>   - 竖屏检测旋转横屏提示遮罩与 `env(safe-area-inset-*)` 安全区紧致 HUD 布局（自动避让双摇杆不重叠、不遮中央视野）。 | `src/ui/index.ts`、`src/ui/*`（**不含 `src/ui/contract.ts`**） | `docs/ui-contract.md`、`docs/p3-contract.md`、`src/ui/contract.ts`、`docs/art-spec.md` | 1. 零改动 `src/ui/contract.ts`，严格通过 `npm run typecheck` 与 `npm run build`。<br>2. 保持 60Hz 字段级 Diff 更新、`playing` 态非交互区 `pointer-events: none`、`unmount()` 零泄漏清理。<br>3. 在常见手机横屏视口（如 `667×375`、`844×390`、`915×412`）与桌面视口下无元素重叠、多点触控不串指、竖屏正确弹出旋转横屏提示。 |
