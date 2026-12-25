# 系统架构与核心契约（Architecture · v1.1 五行修仙冻结版）

> 本文档冻结 `rouge_game` 1.0.0（**v1.1 纯古风五行修仙主题**）的技术栈基线、团队目录所有权边界、核心战斗状态机契约、**五行相克与双元素反应系统架构**、数据加载以及五行配色占位回退协议。引擎开发（小陈）与美术内容开发（小刘）均须严格遵守。

---

## 一、技术栈与运行基线（保持不变）

| 维度 | 冻结选型 | 说明与约束 |
| :--- | :--- | :--- |
| 语言与类型系统 | **TypeScript（`strict: true`）** | 禁止隐式 `any`；所有 `data/` 运行时配置需映射为显式强类型定义 |
| 构建工具 | **Vite** | 负责开发热更新、静态资产打包与生产构建 |
| 首期渲染后端 | **HTML5 Canvas 2D（像素模式）** | 强制 `ctx.imageSmoothingEnabled = false` 与 CSS `image-rendering: pixelated`；通过 `IRenderer` 抽象隔离绘制调用，保留后续按需切换 **PixiJS** 的扩展性 |
| 模拟主循环 | **60Hz 固定步长确定性主循环** | 固定物理/逻辑步长 `FIXED_DT = 1 / 60`（16.6667ms），帧 delta 钳位上限 `100ms` 防止螺旋卡顿；支持逻辑与渲染彻底解耦（可在无 DOM 的 Node 环境中运行确定性模拟单测） |
| 自动化测试 | **Vitest** | 覆盖战斗状态机、五行相克/破盾与元素反应、弹幕碰撞、秘境 Seed 拓扑生成、8 份 Schema 校验 |
| 网格与坐标基准 | **`24×24` 像素网格** | `TILE_SIZE = 24` px，角色基础格子 `24×24` px；渲染阶段对精灵屏幕坐标执行整数像素对齐（`Math.round`）以杜绝子像素抖动与像素撕裂 |

---

## 二、严格目录与文件所有权边界（保持不变）

为避免多成员（或多 Agent）并行开发产生合并冲突，仓库所有权按以下目录严格划分；跨界修改须先由小猪协调或通过接口变更单同步。

| 成员角色 | 独占目录 / 文件边界 | 核心职责 |
| :--- | :--- | :--- |
| **小猪（制作人 / 架构与契约）** | `README.md`<br>`docs/milestones.md`<br>`docs/architecture.md`<br>`docs/schemas/` | 项目总览、阶段规划、架构基线、冻结 JSON Schema 契约（8 份 v1.1.0）与交叉评审 |
| **小陈（Engine-Dev / 引擎与核心系统）** | `package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`.gitignore`<br>`src/engine/`<br>`src/systems/`<br>`src/world/`<br>`src/main.ts`<br>`tests/` | 工程工具链、固定步长主循环、渲染抽象与五行回退绘制、战斗状态机、五行相克与元素反应管线、弹幕对象池、AI、秘境程序化生成、只读 HUD 状态快照接口与测试 |
| **小刘（Content-Art-Dev / 美术、数据与 UI）** | `docs/art-spec.md`<br>`assets/`<br>`data/`<br>`src/ui/` | `24×24` 纯古风修仙像素美术规范、精灵图/瓦片集/音效、符合 `docs/schemas/` 的内容配置表（含 `data/element-reactions.json`），以及仅消费只读状态快照的 HUD/菜单 UI |

### 模块间单向依赖约束

```text
data/ (JSON 配置，由小刘维护：characters / weapons / projectiles / enemies / items / rooms / sprites / element-reactions.json)
  │  ◄── 受 docs/schemas/*.schema.json (8 份 v1.1.0) 约束
  ▼
src/engine/ (60Hz 主循环、输入、资产加载/校验、IRenderer 抽象)
  │
  ├──► src/systems/ (战斗状态机、分离式法器/弹幕池、五行相克与双元素反应管线、AI、石案掩体、打击感、经济)
  │
  ├──► src/world/ (秘境房间实例、程序化拓扑、青石/丹炉/灵油/灵潭/深渊地形交互)
  │
  └──► UI Snapshot (只读状态快照) ──► src/ui/ (古风 HUD、小地图、菜单，禁止直接修改模拟状态)
```

---

## 三、核心战斗状态机契约

以下四个硬核基础机制为 1.0.0 必选契约，引擎实现（`src/systems/`）与自动化测试（`tests/`）必须严格对齐。

### 3.1 移动、360° 分离式古风法器、切宝与调息换弹

1. **移动**：`WASD` 八方向移动，斜向输入必须归一化，避免斜走超速。
2. **修士与法器分离渲染**：
   - 修士角色按移动方向或鼠标象限切换 2~4 套朝向动画（`24×24` 帧）。
   - 纯古风法器（飞剑/符箓/法杖/灵扇/阵盘/灵弓/法铃）作为独立图层绑定于角色手部挂点 `weaponMountOffset`，围绕 `gripAnchor` 随鼠标指针 360° 旋转；当瞄准角度越过左/右半平面（`cos(angle) < 0`）时，法器图层垂直翻转以保持形态朝向自然；剑气/符弹严格从经旋转变换后的独立发射挂点 `muzzleOffset` 世界坐标生成。
3. **切宝与灵力弹药**：
   - 滚轮 / 数字键（`1`~`9`）切换已持有法器；切宝中断正在进行的调息换弹动作（不消耗备弹）。
   - `infiniteAmmo: true` 的本命初始法器（如青锋灵剑）仅消耗单匣、调息不消耗备弹；`infiniteAmmo: false` 的高阶法器（如离火扇、癸水玄霜杖）调息时从 `reserveAmmo` 扣除所需灵力弹数。
   - 按 `R` 手动调息换弹；弹匣归零后再次施放自动触发调息。调息期间不可施放，但允许移动、身法翻滚（中断或暂停调息，状态机须保持可预测且有单测覆盖）与释放破阵符清弹技。

### 3.2 身法翻滚状态机（Dodge Roll）

身法翻滚不可无脑连滚，由清晰的两阶段状态机驱动：

```text
[IDLE / MOVE] --(Space / RightClick，非冷却且方向非零)--> [ROLL_INVULNERABLE]
                                                                 │
                                           经过 invulnerableMs（默认 320ms）
                                                                 ▼
                                                        [ROLL_RECOVERY]
                                                                 │
                                            经过 recoveryMs（默认 180ms）
                                                                 ▼
                                                          [IDLE / MOVE]
```

- **方向锁定**：进入翻滚瞬间锁定方向（有移动输入取移动方向，否则取朝向/鼠标方向），翻滚期间不可转向改道。
- **前半段（`ROLL_INVULNERABLE`，约占总时长 60%~65%）**：
  - `isInvulnerable = true`：完全免疫敌方普通/穿透妖弹伤害（可直接迎着弹幕穿过），不受妖傀接触伤害。
  - `isAirborne = true`：可凌空跨过虚空深渊（`abyss` / `P`）与阵刺（`spike_array` / `^`），不触发坠落或地刺伤害。
  - 禁止施放法器与调息换弹，允许在危急时刻释放破阵符清弹技。
- **后半段（`ROLL_RECOVERY`，约占总时长 35%~40%）**：
  - `isInvulnerable = false`、`isAirborne = false`：恢复受击判定与地形判定（若落点处于虚空深渊上，触发坠落扣血并回弹至最近安全地面）。
  - 移速衰减至落地收招速度，**禁止施放法器、禁止连续再次翻滚**，确保落点预判博弈。
- **碰撞**：两阶段均受实心秘境石墙与未翻越障碍阻挡，不可穿墙。

### 3.3 清弹技：破阵符 / 震灵诀（Blank）

- **消耗与补给**：有限消耗品。修士进入新一层秘境（含第一层引灵台）时，若当前持有数 `< minBlanksPerFloor`（默认 `2`），**自动补足至 2 张**；若已 `>= 2` 则保留原数不扣减。
- **触发瞬间效果（按下 `Q` 或指定键，零前摇生效）**：
  1. **全屏清弹**：立即销毁当前视口/房间内所有敌方阵营妖弹（`faction === "enemy"`），触发清弹扩散灵波特效。
  2. **击退与打断**：对房间内所有非霸体/常规妖傀在有效半径内施加轻量径向击退，并打断其蓄力或预警中的招式（如玄土灵狙傀儡的 1.0s 红线预警）。
  3. **探索联动（灵脉暗门破墙）**：若所在房间存在相邻的灵脉隐藏房暗门裂纹节点，立即震开暗门通道切换为可通行。
- **护体罡气联动**：护体罡气受击碎裂时（碎罡清弹），复用同一清弹接口，并通过 `canOpenSecret: false` 参数避免误开隐藏门。

### 3.4 可掀翻掩体：石案 / 符屏（Flippable Cover）

石案（`stone_table`）与符屏（`talisman_screen`）在房间中作为交互实体存在，状态机如下：

```text
[INTACT_FLAT] --(靠近交互范围按 E)--> [FLIPPED_COVER] --(承伤至 durability <= 0)--> [DESTROYED]
```

1. **方向掀翻**：交互时根据角色中心指向石案中心的向量，吸附至 4 个主轴方向（`north` / `south` / `east` / `west`）之一向远离玩家侧掀翻，生成对应朝向的掩体碰撞盒。
2. **掀翻瞬间清弹**：进入 `FLIPPED_COVER` 瞬间，以石案为中心触发一次小范围清弹（默认半径 `48px`，仅清除敌方普通妖弹）。
3. **挡弹与耐久**：
   - `FLIPPED_COVER` 状态下阻挡敌方普通妖弹，每吸收一发扣除 `tableDurabilityDamage` 耐久；穿透/重型弹可无视掩体或造成高额耐久损耗。
   - 耐久归零后转为 `DESTROYED`，移除阻挡并生成碎石/符纸粒子。
   - `INTACT_FLAT` 状态下妖弹可掠过案面，但阻挡角色与妖傀步行（修士可身法翻滚越过平放石案）。

---

## 四、五行战斗系统架构契约（v1.1 新增核心模块）

所有五行相克倍率、护盾破盾系数与双元素反应规则必须**完全数据驱动自 `data/element-reactions.json`**（受 `docs/schemas/element-reaction.schema.json` 约束），严禁在 `src/systems/` 中硬编码反应数值表。

### 4.1 五行属性枚举

```ts
export type WuXingElement = "metal" | "wood" | "water" | "fire" | "earth";
export type ElementType = WuXingElement | "none";
```

- 适用实体：角色先天灵根（`character.spiritRoot`）、法器（`weapon.element`）、弹幕（`projectile.element`）、妖傀与 Boss（`enemy.element`）、五行护盾（`enemy.elementalShield.element`）、法宝/丹药（`item.element`）。

### 4.2 五行相克倍率与伤害结算管线

相克映射表定义于 `data/element-reactions.json` 的 `counterMatrix`：
- 标准循环：`metal → wood`（金克木）、`wood → earth`（木克土）、`earth → water`（土克水）、`water → fire`（水克火）、`fire → metal`（火克金）。

当攻击弹幕（属性 `atkElem`）命中受击实体（本体属性 `defElem`，可选护盾 `shield`）时，引擎在单个确定性步长内按以下顺序结算：

```text
[1. 基础伤害与角色/法宝修正]
    rawDamage = projectile.damage
              * (1 + character.elementalBonuses.damageBonusByElement[atkElem] ?? 0)
              * aggregateStatMultiplier("damageMultiplier")

[2. 五行护盾优先吸收判定（若 target.shieldHp > 0）]
    shieldRelation = resolveCounterRelation(atkElem, shield.element, counterMatrix)
    if shieldRelation === "counter":
        breakMult = (shield.counterBreakMultiplier ?? rules.shieldBreakBonus)
                  + (character.elementalBonuses.shieldBreakBonus ?? 0)
        shieldDamage = rawDamage * rules.counterMultiplier * breakMult
    else if shieldRelation === "resisted":
        shieldDamage = rawDamage * rules.resistedMultiplier
    else:
        shieldDamage = rawDamage
    // 扣减 shieldHp；若归零则触发破盾硬直 (staggerOnBreakMs) 与破盾微顿帧，溢出伤害按剩余比例转入气血

[3. 本体五行相克倍率结算]
    bodyRelation = resolveCounterRelation(atkElem, defElem, counterMatrix)
    if bodyRelation === "counter":
        elemMult = rules.counterMultiplier + (character.elementalBonuses.counterMultiplierBonus ?? 0)
    else if bodyRelation === "resisted":
        elemMult = rules.resistedMultiplier
    else:
        elemMult = 1.0
    finalDamage = remainingDamage * elemMult

[4. 元素印记附着与双元素反应管线]
    if projectile.applyElementStatus != null:
        processElementMarkAndReaction(attacker, target, projectile.applyElementStatus, finalDamage)
```

- 当 `atkElem === "none"` 或 `defElem === "none"` 时，`resolveCounterRelation` 恒返回 `"neutral"`（倍率 `1.0`）。

### 4.3 元素印记附着与双元素反应触发管线

每个可受击战斗实体维护一个轻量的元素印记状态槽 `activeElementMark`（`{ element: WuXingElement; stacks: number; remainingMs: number } | null`）以及反应内部冷却计时器 `reactionCooldowns: Map<string, number>`：

```text
弹幕命中且携带 applyElementStatus = { element: E2, durationMs, stacks }
  │
  ├──► 情况 A：目标当前无印记，或当前印记元素 E1 === E2
  │      └─ 写入/刷新 activeElementMark（叠加 stacks，重置 remainingMs = max(remainingMs, durationMs)）
  │
  └──► 情况 B：目标当前已存在不同元素印记 E1 (E1 !== E2)
         │
         ├──► 在 data/element-reactions.json 的 reactions 中按无序集合 {E1, E2} 查表
         │
         ├──► 找到匹配规则 rule 且不在 internalCooldownMs 冷却内：
         │      1. 清空 target.activeElementMark，写入反应内部冷却（防单帧霰弹多发无限连爆）
         │      2. 合并攻击者角色/法宝的 reactionModifiers（伤害倍率、半径、持续时长加成）
         │      3. 按 rule.effectType 执行确定性效果：
         │         - dot_burn        (焚林)：对 areaRadiusPx 范围内施加持续灼烧 DoT
         │         - slow_pierce     (寒锋)：施加减速并爆发一次高倍率穿透/破甲伤害
         │         - lava_zone       (熔岩)：在目标坐标生成持续 durationMs 的熔岩伤害区
         │         - root_regen      (灵泽)：定身/重减速目标并按 healHalfHearts/灵力回复回馈攻击者
         │         - knockback_armor (镇岳)：释放范围震退冲击波并按 armorGrantAmount 赋予临时护体罡气
         │      4. 广播事件 `ELEMENT_REACTION_TRIGGERED`（携带 reactionId、vfxSpriteId、坐标、半径、hitstopMs）
         │
         └──► 未找到匹配规则（或处于反应冷却内）：
                └─ 以新印记 E2 覆盖替换旧印记 E1（保证印记流转可预测，不卡死后续连携）
```

> **确定性约束**：所有 DoT 周期（`tickIntervalMs`）、印记倒计时（`remainingMs`）与熔岩区存活时长均严格以 `FIXED_DT` 递减累加，禁止依赖 `Date.now()` 或 `performance.now()`，确保 Vitest 无头模拟 100% 可复现。

---

## 五、像素可读性与五行占位资产回退协议（Fallback）

### 5.1 视觉色板层级

所有渲染实体均须归属 `sprite-manifest.schema.json` 定义的 `paletteLayer` 层级之一：

| 层级枚举 | 职责 | 色相与明度约定 | 占位默认色（Hex） |
| :--- | :--- | :--- | :--- |
| `background` | 秘境青石地板、石墙、深渊、地表纹理 | 低饱和、偏暗、细节克制 | 地板 `#1C2029` / 石墙 `#363E4F` / 深渊 `#0B0D12` |
| `actor` | 修士、妖傀、镇殿 Boss、石案/法器匣 | 中明度清晰轮廓，避开高饱和敌弹红橙 | 剑修 `#5EEAD4` / 常规妖傀 `#A78BFA` / Boss `#F472B6` / 石案 `#8B7E6A` |
| `player_projectile` | 我方剑气、符弹、灵束、施法灵芒 | 按五行色相清晰区分，高亮内核 | 见 5.2 五行弹幕色板表 |
| `enemy_projectile` | 敌方妖弹、红线预警、危险法阵 | **强制高亮暖色/赤红危险外框** + 内核五行提示 | 外框 `#FF3B30` / `#FF6B2B`，内核 `#FFF3D6`（或淡化五行色） |
| `element_vfx` | 双元素反应波纹、熔岩池、印记图标、五行护盾环 | 半透明或短瞬高光，不遮挡敌弹外框 | 焚林 `#FF6B35` / 寒锋 `#7DD3FC` / 熔岩 `#EA580C` / 灵泽 `#4ADE80` / 镇岳 `#EAB308` |
| `ui` | 古风 HUD、准星、气血/罡气、Boss 血条 | 清晰辨识、与弹幕区分 | 宣纸白 `#F8FAFC` / 气血红 `#EF4444` / 罡气金蓝 `#60A5FA` |

### 5.2 占位渲染器五行弹幕配色规范

在占位回退模式与正式像素资产中，我方弹幕与元素特效均须遵循以下五行色板，且**敌方弹幕必须保留高亮暖色危险外框以保证秒级敌我区分**：

| 五行属性 | 我方弹幕内核 (`coreColor`) | 我方弹幕轮廓 (`outlineColor`) | 敌方弹幕区分规范（外框强制暖色） | 印记 / 护盾占位色 |
| :--- | :---: | :---: | :--- | :---: |
| **金 (`metal`)** | `#FFFDF0`（亮白金） | `#F5D042`（明黄） | 外框 `#FF3B30` + 内环 `#F5D042` + 亮芯 `#FFF8DC` | `#F5D042` |
| **木 (`wood`)** | `#E8FFF1`（浅碧） | `#34D399`（翠青） | 外框 `#FF3B30` + 内环 `#34D399` + 亮芯 `#F0FFF4` | `#34D399` |
| **水 (`water`)** | `#E8F8FF`（霜白） | `#38BDF8`（冰蓝） | 外框 `#FF3B30` + 内环 `#38BDF8` + 亮芯 `#F0F9FF` | `#38BDF8` |
| **火 (`fire`)** | `#FFF0E5`（炽白） | `#FB7128`（赤橙） | 外框 `#FF2D20` + 内环 `#FF8A1F` + 亮芯 `#FFF3D6` | `#FB7128` |
| **土 (`earth`)** | `#FFF4DE`（淡琥珀） | `#D99B38`（琥珀棕） | 外框 `#FF3B30` + 内环 `#D99B38` + 亮芯 `#FEF3C7` | `#D99B38` |
| **无属性 (`none`)** | `#E8FFFF`（灵白） | `#94A3B8`（青灰） | 外框 `#FF3B30` + 亮芯 `#FFF3D6` | `#94A3B8` |

### 5.3 占位资产回退（Fallback）硬性规则

当 PNG 文件缺失、路径未配置或尚未交付时，**引擎禁止崩溃或空白渲染**，自动走几何占位管线：

1. **尺寸对齐**：严格以 `24×24`（或配置声明的 `frameWidthPx × frameHeightPx` / 碰撞盒尺寸）绘制带 1px 描边的几何图形。
2. **形态可辨识**：
   - **修士与法器**：`24×24` 几何体 + 独立绕手部 360° 旋转的法器细条（标出发射挂点，带法器对应五行色）；身法翻滚无敌帧呈半透明+亮白描边，后摇硬直期恢复实色略暗。
   - **妖傀与 Boss**：按碰撞盒绘制几何体 + 朝向指示点；头顶绘制当前附着的**五行印记小菱形**；若携带 `elementalShield` 则绘制对应五行色外圈护盾环；狙击预警期正常渲染红色瞄准线；受击闪白 1~2 帧。
   - **弹幕**：我弹绘制双层同心圆/菱形（五行 `outlineColor` + `coreColor`）；敌弹绘制三层/高亮暖色外框同心圆，确保即使在纯占位模式下敌我弹幕可读性 100% 达标。
   - **石案与丹炉**：石案 `INTACT_FLAT` 绘制完整青灰石矩形，`FLIPPED_COVER` 在掀翻侧加粗高光挡板并随耐久显示裂纹；爆裂丹炉以赤铜圆体+火纹点标识。
3. **开发期告警**：缺失资源仅首次加载时输出一次结构化 `console.warn`（含 `spriteId` 与预期路径），禁止在 60fps 循环内刷屏。

---

## 六、基础打击感与视觉反馈接口

引擎在事件总线上预留以下标准打击感钩子，占位图与正式资产统一触发：

| 反馈项 | 触发时机 | 参数基线 |
| :--- | :--- | :--- |
| 施法灵芒（Muzzle Flash） | 法器发射瞬间 | 在 `muzzleOffset` 处以对应五行高亮色显示 1~2 帧（16~33ms） |
| 残符 / 灵屑抛洒 | 法器施放或调息换弹 | 抛出 2×1px 像素灵屑/残符，落地低透明度留痕（有上限队列回收） |
| 撞墙 / 碎石粒子 | 弹幕命中石墙/石案 | 沿法线反弹方向生成 3~6 颗像素碎屑（150~250ms 消散） |
| 受击闪白（Hit Flash） | 妖傀/石案受击 | 渲染纯白剪影 1~2 帧（~33ms） |
| 击杀 / 破盾 / 反应微顿帧 | 击杀妖傀、克制破盾或强反应爆发 | 暂停逻辑模拟 `30ms`（约 2 帧）；镇殿 Boss 击杀可延长至 `80~120ms` |
| 方向后坐力震屏 | 施放重法器、掀石案、破阵符、受击 | 按 `screenShake` 强度沿反向施加衰减位移 |
| 相克 / 反应视觉反馈 | 五行相克增伤、破盾、双元素反应 | 触发对应 `vfxSpriteId`（或占位扩散圈）与轻量飘字（如 `克制` / `破盾` / `焚林` / `寒锋`） |

---

## 七、渲染后端抽象（Canvas 2D → PixiJS 演进路径）

- 所有系统与世界对象仅输出纯数据渲染原语（精灵 ID、帧索引、世界坐标、旋转角、翻转、透明度、闪白标记、五行色标与基础图元），不直接持有 `CanvasRenderingContext2D` 或 `PIXI.Sprite`。
- `src/engine/renderer/` 定义统一 `IRenderer` 接口，P1~P2 提供 `Canvas2DRenderer` 完整实现；P3 若同屏五行粒子/光效超出 Canvas 2D 性能预算，可在不改动 `src/systems/`、`src/world/` 与 `data/` 的前提下无缝切换 `PixiRenderer`。
