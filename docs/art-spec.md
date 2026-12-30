# 五行修仙像素美术与弹幕可读性规范（`docs/art-spec.md` · v1.6.0 1.3.0 五行灵宠与金品神兵扩充版）

> 本文档为 `rouge_game` 1.3.0（**v1.6.0 五行灵宠三阶进化图集、5 件金品绝世双元素神兵、5 种高对比双元素我方神兵弹幕与 2 枚 1.3.0 成就灿金勋章扩展基线**，向上兼容 v1.5.1 隐藏第 4 层、v1.5 Sprint 1、v1.4 Sprint 2、v1.3 Sprint 1、v1.2 P3-B 与 v1.1 MVP）像素美术、视觉可读性、分离式古风法器锚点坐标系与 PNG 资产导出的统一规范，严格对齐 `README.md`、`docs/architecture.md`、`docs/v1.3-contract.md` 与 `docs/schemas/sprite-manifest.schema.json`（`schemaVersion: "1.1.0"`）。

---

## 一、美术基调与像素网格规范

### 1.1 纯古风五行修仙视觉基调
- **题材定位**：纯古风东方修仙秘境俯视角（3/4 Top-Down）像素动作 Roguelite，摒弃现代枪械与科幻元素，所有角色、法器、场景物件与界面均采用**青石殿堂、丹炉符箓、飞剑道袍、水墨宣纸**等传统仙侠意象。
- **像素绘制准则**：
  - 全链路采用硬边像素绘制（`imageSmoothingEnabled = false`、`image-rendering: pixelated`），**严禁抗锯齿、羽化、高斯模糊或半透明柔边缩放**。
  - 角色、常规妖傀、Boss 与可交互物件均使用 **1px 深墨外轮廓（`#0F121A`）** 或对应暗色外描边，确保在暗色秘境青石地板上清晰脱颖而出。
  - 渲染时所有实体坐标统一执行整数像素对齐（`Math.round`），避免子像素抖动与像素撕裂。

### 1.2 基准网格与实体尺寸表（`gridSizePx = 24`）

项目统一冻结基准网格为 **`24×24` 像素**（`TILE_SIZE = 24`），大型实体严格采用整数倍尺寸：

| 实体类别 | 推荐单帧尺寸 (`frameWidthPx × frameHeightPx`) | 碰撞盒基准 (`hitbox`) | 网格对齐说明 |
| :--- | :---: | :---: | :--- |
| **秘境瓦片**（青石地板/石墙/深渊/灵潭/灵油/毒瘴/阵刺） | `24×24` | `24×24` | 1×1 基准瓦片，无缝拼接 |
| **可交互场景物件**（石案/符屏/爆裂丹炉/灵宝匣/坊市台/祭坛/传送阵） | `24×24` | `20×20` ~ `24×24` | 1×1 基准格，石案掀翻态带方向高光挡板 |
| **修士角色**（如 `char_metal_sword`） | `24×24` | `14×16`（`offsetY: +3`） | 视觉占 1 格，碰撞盒略小于视觉轮廓以提升弹幕走位容错 |
| **常规妖傀**（木傀小卒/赤炎妖修/玄土灵狙傀儡） | `24×24` | `16×18` ~ `18×20` | 1×1 基准格，头顶预留 4~6px 空间显示五行印记与护盾环 |
| **镇殿 Boss**（如 `boss_chisha_demon`） | **`48×48`**（超大型可扩展 **`64×64`** / **`72×72`**） | `36×38` | 严格为 `24px` 整数倍（首期赤煞妖尊固定 `48×48`，即 `2×2` 基准格） |
| **分离式古风法器**（飞剑/灵扇/法杖等） | `22×16` / `28×12` / `30×12` | 无独立受击盒 | 默认未旋转朝右（0°），按法器修长/展扇形态紧贴内容裁剪 |
| **我方 / 敌方弹幕** | `12×12` / `16×10` / `20×10` / `16×16` | 圆形 `radiusPx: 4~7` | 旋转对称或朝右（0°），视觉略大于碰撞半径以保可读性与公平性 |
| **施法灵芒 / 五行反应特效** | 灵芒 `16×16`；反应 `48×48` | 按 `areaRadiusPx` | 反应扩散环覆盖 `2×2` 格，中心与目标对齐 |
| **掉落道具与 HUD 图标** | `16×16` | 拾取半径 `10px` | 统一 `16×16` 高对比小图标，适配 2×~3× 像素缩放 HUD |

---

## 二、三层高可读性色板与五行配色规范（精确 Hex）

为确保同屏 ≥ 200 颗弹幕时玩家仍能在 100ms 内分辨**背景、敌我单位、致伤敌弹与我方五行弹幕**，全项目严格执行三层视觉分离与 `sprite-manifest.schema.json` 中的 `paletteLayer` 枚举。

### 2.1 第一层：背景层（`background` · 低饱和暗色秘境基调）

所有地板、石墙、地形瓦片均限制在低饱和度与低明度区间（明度 L ≤ 35%），纹理克制不抢视觉焦点：

| 材质 / 地形 | 主色 Hex | 阴影 / 缝隙 Hex | 边缘提亮 / 纹理 Hex | 说明 |
| :--- | :---: | :---: | :---: | :--- |
| **青石地板**（`.`） | `#1C2029` | `#14171F` | `#262C38` / `#2A3242` | 暗蓝灰青石砖，微弱阵纹与青苔点缀 |
| **秘境石墙**（`#`） | `#363E4F` | `#181C25` / `#2A303E` | `#4A5568` | 墙顶与砖面明度略高于地板，形成清晰边界 |
| **灵脉裂纹暗墙**（`C`） | `#363E4F` | `#181C25` | `#64748B` / `#7DD3FC` | 受法器击打后显露淡冰蓝灵脉微裂纹 |
| **虚空深渊**（`P`） | `#0B0D12` | `#06070A` | `#131722` / `#1E2433` | 极暗深空感，上沿留 2px 断崖阴影边 |
| **灵潭**（`W`） | `#122B3B` | `#0D1F2B` | `#1B4359` / `#2E6A85` | 低饱和玄青水波，不与亮冰蓝水弹混淆 |
| **灵油**（`O`） | `#1F1A17` | `#120F0D` | `#3A2F26` / `#524435` | 暗褐油光质感，遇火可引燃 |
| **毒瘴**（`T`） | `#1A2B20` | `#111D15` | `#254530` / `#386948` | 沉郁墨绿雾沼，远暗于木系翠青我弹 |
| **阵刺**（`^`） | `#282E3B` | `#131720` | `#94A3B8` / `#CBD5E1` | 暗铁机关座 + 伸出时冷钢刃尖 |

### 2.2 第二层：五行属性色板（法器、我弹、印记、反应特效与 HUD 徽标）

| 五行属性 | 枚举值 | 核心高亮色 (`coreColor`) | 主轮廓 / 标识色 (`outlineColor`) | 深调暗色（阴影/底座） | 对应双元素反应主色 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **金（Metal）** | `metal` | `#FFFDF0`（亮白金） | `#F5D042`（明黄） | `#B8860B`（赤金暗） | 镇岳 `#EAB308` |
| **木（Wood）** | `wood` | `#E8FFF1`（浅碧） | `#34D399`（翠青） | `#0F766E`（深翠） | 灵泽 `#4ADE80` |
| **水（Water）** | `water` | `#E8F8FF`（霜白） | `#38BDF8`（冰蓝） | `#0369A1`（玄霜深蓝） | 寒锋 `#7DD3FC` |
| **火（Fire）** | `fire` | `#FFF0E5`（炽白） | `#FB7128`（赤橙） | `#B91C1C`（绛红） | 焚林 `#FF6B35` |
| **土（Earth）** | `earth` | `#FFF4DE`（淡琥珀） | `#D99B38`（琥珀棕） | `#854D0E`（玄岩褐） | 熔岩 `#EA580C` |
| **无属性（None）** | `none` | `#E8FFFF`（灵白） | `#94A3B8`（青灰） | `#475569`（铁灰） | — |

### 2.3 第三层：敌弹威胁层 vs 我弹反馈层（绝不混淆铁律）

| 层级 | `paletteLayer` | 视觉编码规则 | 精确 Hex 规范 |
| :--- | :---: | :--- | :--- |
| **敌方妖弹** | `enemy_projectile` | **铁律**：无论归属金/木/水/火/土何种属性，最外层 **1~2px 必须为高亮暖色/赤红危险外框**，中间为淡化五行特征色环，最内为高对比暖白核心；保证玩家余光一扫即可区分“致伤敌弹”。 | 通用危险外框 `#FF3B30`；火系/Boss 强化危险外框 `#FF2D20`；外溢微芒 `#FF6B2B`；高对比核心 `#FFF3D6` / `#FFF8DC` / `#F0FFF4` / `#FEF3C7` |
| **我方灵弹** | `player_projectile` | 严禁使用敌弹危险红框 `#FF3B30` / `#FF2D20`；以鲜明五行轮廓色 + 锋锐古风弹形（剑气月牙、离火炎瓣、玄霜冰棱）+ 纯亮发光内核塑造高爽感反馈。 | 金：`#F5D042` + `#FFFDF0`<br>火：`#FB7128` + `#FFF0E5`<br>水：`#38BDF8` + `#E8F8FF`<br>木：`#34D399` + `#E8FFF1`<br>土：`#D99B38` + `#FFF4DE` |
| **角色 / 妖傀 / 物件** | `actor` | 中明度清晰色块 + 1px `#0F121A` 深墨轮廓，避开高饱和刺眼荧光红；剑修以宣白道袍 `#E2E8F0` + 青金镶边 `#5EEAD4`/`#F5D042` 辨识，石案以温润青灰石色 `#8B7E6A` 辨识。 | 轮廓 `#0F121A`；剑修道袍 `#E2E8F0` / `#38BDF8` / `#F5D042`；石案 `#8B7E6A` / `#B5A68E`；丹炉 `#B45309` / `#FB7128` |
| **五行反应特效** | `element_vfx` | 采用空心扩散符环、裂地纹路、星屑粒子或半透明（Alpha `45%~80%`）光晕，严禁实心厚重遮盖敌方妖弹外框。 | 焚林 `#FF6B35`；寒锋 `#7DD3FC`；熔岩 `#EA580C`；灵泽 `#4ADE80`；镇岳 `#EAB308` |
| **古风 HUD 界面** | `ui` | 水墨宣纸高对比图标，与主战场弹幕保持清晰色阶分离。 | 宣纸白 `#F8FAFC`；满/半血心 `#EF4444`；空心槽 `#334155`；罡气 `#60A5FA`；破阵符 `#FBBF24`；玉钥 `#34D399`；灵石 `#38BDF8` |

---

## 三、分离式古风法器坐标系、360° 旋转与镜像规范

所有纯古风法器均作为独立精灵图层绘制在修士角色手部挂点上，坐标系严格对齐 `character.schema.json`、`weapon.schema.json` 与 `sprite-manifest.schema.json`：

### 3.1 坐标原点与基准朝向
1. **精灵帧坐标系**：单帧左上角为 `(0, 0)`，`+X` 向右，`+Y` 向下。
2. **默认绘图朝向**：所有分离式法器 PNG 必须按 **水平朝右（`angle = 0°`）** 绘制——剑尖/扇面/杖首指向右侧（`+X`），握柄位于左侧。
3. **`weaponMountOffset`（角色配置）**：相对修士角色中心点（即 `spr_char_*` 的 `anchor`）的像素偏移，代表手部御器旋转轴的世界挂载点。例如金灵根剑修 `weaponMountOffset = { x: 4, y: 2 }`。
4. **`gripAnchor`（法器配置）与 `anchor`（精灵清单）**：
   - 法器精灵帧内的手部握持旋转轴像素坐标。
   - **一致性约束**：`data/weapons/wpn_<name>.json` 中的 `gripAnchor` 必须与对应 `data/sprites/spr_wpn_<name>.json` 中的 `anchor` **100% 数值一致**。
5. **`muzzleOffset`（法器配置）**：
   - 相对 `gripAnchor` 在未旋转朝右（`0°`）状态下的独立发射挂点像素偏移量，用于计算剑气/符弹生成坐标与施法灵芒（`muzzleFlash`）绘制坐标。

### 3.2 360° 旋转与左右半平面镜像规则
设鼠标相对手部挂点的瞄准角为 $\theta \in (-\pi, \pi]$：
- **右半平面（$\cos\theta \ge 0$）**：法器不翻转（`scaleY = 1`），绕 `gripAnchor` 旋转 $\theta$；发射挂点偏移为 $(m_x, m_y)$。
- **左半平面（$\cos\theta < 0$）**：法器沿本地水平轴**垂直镜像翻转（`scaleY = -1`）**后绕 `gripAnchor` 旋转 $\theta$，确保扇弧、剑穗、杖饰始终保持朝上自然形态而不倒挂；发射挂点本地偏移取 $(m_x, -m_y)$ 再执行旋转变换：
  $$P_{\text{muzzle}} = P_{\text{mount}} + R(\theta)\cdot\begin{pmatrix} m_x \\ s \cdot m_y \end{pmatrix},\quad s = \begin{cases} 1 & \cos\theta \ge 0 \\ -1 & \cos\theta < 0 \end{cases}$$
- **后坐力回缩（`recoil.kickPx`）**：施放瞬间法器沿 $-\vec{d}(\theta)$ 方向短暂回缩 `kickPx` 像素并在 60~100ms 内线性回弹。

### 3.3 纯古风法器锚点清单（MVP 3 件 + P3-B 新增 6 件 + 1.3.0 金品绝世神兵 5 件，共 14 件）

| 法器 ID | 法器名称（五行 · 形态 · 机制） | 帧尺寸 (`W×H`) | `gripAnchor` / `anchor` | `muzzleOffset` | 朝向说明 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `wpn_qingfeng_sword` | 青锋灵剑（金 · `flying_sword` · `rapid`） | `28×12` | `(5, 6)` | `(+18, 0)` | 剑柄在左、青金剑锋向右伸展 |
| `wpn_lihuo_fan` | 离火扇（火 · `fan` · `spread`） | `22×16` | `(4, 8)` | `(+14, 0)` | 扇轴在左、赤炎扇面朝右展开 |
| `wpn_guishui_staff` | 癸水玄霜杖（水 · `staff` · `precision`） | `30×12` | `(6, 6)` | `(+20, 0)` | 杖柄在左、玄冰法珠杖首向右 |
| `wpn_chiyan_talisman` | 赤炎爆裂符（火 · `talisman` · `spread`） | `22×16` | `(4, 8)` | `(+15, 0)` | 符穗握柄在左、朱砂金符面朝右腾焰 |
| `wpn_cuishui_needle` | 翠水连珠针（水 · `spirit_bow` · `rapid`） | `26×16` | `(6, 8)` | `(+18, 0)` | 碧玉灵弓弦握在左、翠水灵针向右搭箭 |
| `wpn_houtu_bell` | 厚土玄灵钟（土 · `bell` · `gimmick`） | `24×16` | `(5, 8)` | `(+16, 0)` | 铜钟柄在左、玄黄钟口朝右震出音波 |
| `wpn_yanlong_spear` | 炎龙穿透枪（火 · `flying_sword` · `precision`） | `32×12` | `(7, 6)` | `(+23, 0)` | 绛铁长枪杆在左、炎龙枪锋朝右贯刺 |
| `wpn_qingmu_vine_staff` | 青木缠藤杖（木 · `staff` · `beam`） | `30×12` | `(6, 6)` | `(+22, 0)` | 古木藤柄在左、翡翠灵核杖首朝右引束 |
| `wpn_taiji_disc` | 太极反剑阵盘（金 · `formation_disc` · `gimmick`） | `22×22` | `(6, 11)` | `(+14, 0)` | 八卦握环偏左、旋转太极剑芒朝右吐剑 |
| `wpn_god_taiyi_frost_sword` | 太乙冰魄神剑（金+水 · 金品 `flying_sword` · `rapid`） | `32×14` | `(6, 7)` | `(+23, 0)` | 鎏金羽翼剑格在左、灿金玄霜神锋向右伸展 |
| `wpn_god_fenlin_flame_fan` | 焚天青莲宝扇（火+木 · 金品 `fan` · `spread`） | `26×18` | `(5, 9)` | `(+18, 0)` | 鎏金扇轴在左、赤炎青莲扇面朝右盛放 |
| `wpn_god_molten_dragon_cannon` | 熔岩镇岳龙炮（土+火 · 金品 `bell` · `precision`） | `32×16` | `(7, 8)` | `(+22, 0)` | 玄岩炮尾在左、鎏金龙头炮口朝右怒张 |
| `wpn_god_lingze_jade_needle` | 灵泽生生天针（水+木 · 金品 `spirit_bow` · `rapid`） | `28×18` | `(6, 9)` | `(+19, 0)` | 碧玉鎏金弓臂在左、寒霜青玉天针向右搭弦 |
| `wpn_god_wuxing_taiji_blade` | 太极镇岳浑天盘（金+土 · 金品 `formation_disc` · `gimmick`） | `24×24` | `(7, 12)` | `(+15, 0)` | 八卦握环在左、灿金玄土太极剑盘朝右吐芒 |

---

## 四、动画帧序列、帧率与精灵表排布规范

### 4.1 精灵表（Spritesheet）网格排布
- 每份 `data/sprites/spr_<name>.json` 对应一张 RGBA PNG 精灵图集，图集尺寸必须严格满足：
  $$\text{imageWidth} = \text{maxCols} \times \text{frameWidthPx},\quad \text{imageHeight} = \text{totalRows} \times \text{frameHeightPx}$$
- 帧索引由 `animations.<state>` 中的 `row`（0 起）、`startCol`（0 起）与 `frameCount` 精确确定，**严禁留边 padding 或不等宽拼接**。

### 4.2 标准动画动作与帧率基线

| 实体类型 | 标准动作键名 (`animations`) | 帧数 | 推荐 FPS | 循环 (`loop`) | 视觉表达要点 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **修士角色** (`24×24`) | `idle_down` / `idle_up` | `4` / `2` | `6` | `true` | 道袍下摆微拂、发髻与剑穗轻摆（呼吸感） |
| | `run_down` / `run_side` | `4` / `4` | `10` | `true` | 轻盈修仙步法、衣袂扬起与步幅交替 |
| | `roll_down` | `4` | `14` | `false` | 帧 0~1：腾空缩地残影高亮（无敌期）；帧 2~3：落地震尘半蹲收招（硬直期） |
| | `hurt` | `2` | `12` | `false` | 后仰闪红/白提示受击 |
| **分离式法器** | `idle` / `cast` / `reload` | `2` / `2` / `4` | `6` / `14~16` / `8` | `true` / `false` / `true` | 施法灵纹亮起、调息旋转/聚灵光环 |
| **常规妖傀** (`24×24`) | `idle` / `move` | `4` / `4` | `6` / `8` | `true` | 五行特征醒目（木傀藤蔓、赤炎披风、玄土石甲） |
| | `telegraph` / `attack` | `2` / `2` | `10` / `12` | `false` | 蓄力聚能高亮，配合红线/闪光预警 |
| | `hurt` / `death` | `2` / `2` | `12` / `10` | `false` | 受击退步与解体化灵消散 |
| **镇殿 Boss** (`48×48`) | `idle` / `move` / `telegraph` / `attack` / `hurt` / `death` | `4`/`4`/`2`/`2`/`2`/`2` | `6`/`8`/`10`/`12`/`12`/`8` | 同上 | 炎角妖甲、悬空赤炎光轮、二阶段火木双相气场 |
| **弹幕精灵** | `fly` | `2` | `12` | `true` | 核心明暗脉动或尾焰微颤 |
| **施法灵芒 / 五行反应** | `vfx_play` | `2` / `4` | `20` / `14` | `false` | 爆发扩散 → 峰值成形 → 消散余韵 |
| **可掀翻石案** (`24×24`) | `intact` / `flipped_north` / `flipped_south` / `flipped_side` / `damaged` / `destroyed` | 各 `1` | `1` | `false` | 掀翻面绘明显石纹挡板与亮边；损毁呈碎石残片 |

---

## 五、PNG 透明背景导出规范与资产目录结构

### 5.1 导出硬性指标
1. **文件格式**：无损 **RGBA 32-bit PNG**（Color Type 6，支持完整 Alpha 透明通道），背景像素统一为 `rgba(0, 0, 0, 0)`。
2. **禁止项**：禁止保存为 RGB（无透明通道）或带白/黑实色底的 PNG；禁止使用双线性/双三次插值缩放；禁止包含多余透明留白破坏网格倍数。
3. **色彩空间**：标准 sRGB，确保 Hex 色值在 Canvas 2D 与像素编辑器中一致。

### 5.2 目录与文件命名规范（与 `sprite-manifest.schema.json` 100% 对齐）

`data/sprites/spr_<name>.json` 中的 `imagePath` 统一为相对 `assets/` 根目录的路径（正则 `^[a-zA-Z0-9_./-]+\.png$`），全部小写 `snake_case`：

```text
assets/
└── sprites/
    ├── characters/     # 修士角色精灵表（如 char_metal_sword.png）
    ├── pets/           # 1.3.0 五行灵宠三阶进化精灵表（pet_metal_sword_spirit.png 等，96×72 = 4×3 幼灵/灵兽/圣兽）
    ├── weapons/        # 分离式古风法器与金品神兵精灵表（如 wpn_qingfeng_sword.png、wpn_god_taiyi_frost_sword.png）
    ├── projectiles/    # 我方五行灵弹与敌方暖框妖弹（如 proj_player_metal.png、proj_enemy_wood.png）
    ├── enemies/        # 常规妖傀与镇殿 Boss 精灵表（如 enemy_wood_puppet.png、boss_chisha_demon.png）
    ├── vfx/            # 施法灵芒与五大双元素反应特效（如 vfx_muzzle_metal.png、vfx_react_fenlin.png）
    ├── tiles/          # 24x24 秘境地板、石墙与地形机关瓦片（tile_dungeon_floor.png 等）
    ├── props/          # 24x24 石案、符屏、丹炉、灵宝匣、秘境设施（prop_stone_table.png 等）
    ├── items/          # 16x16 丹药、法宝、道果、拾取物图标（item_sword_ward.png 等）
    └── ui/             # 16x16 古风 HUD 图标、五行徽标、秘境小地图房标与古风纹饰（ui_hud_hearts.png、ui_wuxing_emblems.png、ui_minimap_icons.png、ui_ornaments.png 等）
```

### 5.3 古风 HUD 精灵图集清单（`assets/sprites/ui/` · ART-04 细化版）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 帧序列映射（`row: 0`, `startCol` 0 起） | 用途 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_ui_hud_hearts` | `sprites/ui/ui_hud_hearts.png` | `64×16` | `16×16` | `0: heart_full`, `1: heart_half`, `2: heart_empty`, `3: qi_armor` | 左上角修士气血灵心与护体罡气图标 |
| `spr_ui_hud_resources` | `sprites/ui/ui_hud_resources.png` | `48×16` | `16×16` | `0: blank_talisman`, `1: jade_key`, `2: spirit_stone` | 破阵符、秘境玉钥与灵石资源计数图标 |
| `spr_ui_wuxing_emblems` | `sprites/ui/ui_wuxing_emblems.png` | `80×16` | `16×16` | `0: metal`, `1: wood`, `2: water`, `3: fire`, `4: earth` | 修士先天灵根、法器属性、Boss 五行及护盾徽标 |
| `spr_ui_minimap_icons` | `sprites/ui/ui_minimap_icons.png` | `112×16` | `16×16` | `0: start`, `1: combat`, `2: treasure`, `3: shop`, `4: special`, `5: secret`, `6: boss` | 右上角秘境小地图 7 类房间专属像素图标 |
| `spr_ui_ornaments` | `sprites/ui/ui_ornaments.png` | `208×16` | `16×16` | `0: corner_tl`, `1: pause_glyph`, `2: boss_crest`, `3: active_ready_spark`, `4: dao_fruit_seal`, `5: sound_on`, `6: sound_off`, `7: auto_aim_on`, `8: auto_aim_off`, `9: touch_dodge`, `10: touch_reload`, `11: touch_cycle_weapon`, `12: touch_interact` | 古风面板金边云纹角饰、暂停玉印、Boss 烈焰兽首徽、法宝就绪星芒、无伤道果金印，以及静音/自动锁敌与移动端弧形技能热区像素图标 |

### 5.4 P3-B 内容扩充新增像素资产总表（ART-05 · 新增 37 张，全库共 84 张）

> 全部新增图集均为 **32-bit RGBA PNG（Color Type 6）**，透明背景、硬边像素无抗锯齿、1px 深墨 `#0F121A` 外描边；全部新增敌弹严格保留 `#FF3B30` / `#FF2D20` 危险红框；魔道煞气遗宝与心魔 HUD 徽章采用幽冥紫红辅助色板（核心 `#F5D0FE`、主色 `#C026D3`、暗底 `#581C87`、血煞红 `#DC2626`）。

#### 1. 新增五行修士与火鸦灵宠（`assets/sprites/characters/` · 4 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 行列与动画映射 | 造型与色板要点 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_char_fire_talisman` | `sprites/characters/char_fire_talisman.png` | `96×120` | `24×24` | `4×5`：`idle_down`(4)、`run_down`(4)、`run_side`(4)、`roll_down`(4)、`hurt`(2)+`idle_up`(2) | 离火符宗绛红金边道袍、炎冠发簪、身侧悬空赤金符纸 |
| `spr_char_wood_water_wanderer` | `sprites/characters/char_wood_water_wanderer.png` | `96×120` | `24×24` | `4×5`：同标准修士 6 动作 | 青莲散修翠青竹斗笠、玄水飘带、木水双灵根青碧道袍 |
| `spr_char_earth_golemancer` | `sprites/characters/char_earth_golemancer.png` | `96×120` | `24×24` | `4×5`：同标准修士 6 动作 | 厚土玄宗重型岩甲宽肩、琥珀铜冠、身侧悬浮阵傀石碑 |
| `spr_pet_fire_crow` | `sprites/characters/pet_fire_crow.png` | `96×48` | `24×24` | `4×2`：行 0 `fly`(4)；行 1 `attack`(2)+`idle`(2) | 赤炎三足火鸦灵宠，振翅流焰与炽白喷炎攻击帧 |

#### 2. 新增分离式古风法器（`assets/sprites/weapons/` · 6 张）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 行列与动画映射 | 色板与五行属性 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_wpn_chiyan_talisman` | `sprites/weapons/wpn_chiyan_talisman.png` | `88×32` | `22×16` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 火 `#FB7128` + 朱砂金符 `#F5D042` |
| `spr_wpn_cuishui_needle` | `sprites/weapons/wpn_cuishui_needle.png` | `104×32` | `26×16` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 水 `#38BDF8` + 翠玉弓臂 `#34D399` |
| `spr_wpn_houtu_bell` | `sprites/weapons/wpn_houtu_bell.png` | `96×32` | `24×16` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 土 `#D99B38` + 古铜钟纹 `#854D0E` |
| `spr_wpn_yanlong_spear` | `sprites/weapons/wpn_yanlong_spear.png` | `128×24` | `32×12` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 火 `#FB7128` + 炽白龙枪锋 `#FFF0E5` |
| `spr_wpn_qingmu_vine_staff` | `sprites/weapons/wpn_qingmu_vine_staff.png` | `120×24` | `30×12` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 木 `#34D399` + 古木缠藤 `#0F766E` |
| `spr_wpn_taiji_disc` | `sprites/weapons/wpn_taiji_disc.png` | `88×44` | `22×22` | `4×2`：`idle`(2)+`cast`(2) / `reload`(4) | 金 `#F5D042` + 阴阳旋转太极盘 |

#### 3. 新增我方/敌方弹幕与施法灵芒（`assets/sprites/projectiles/`、`vfx/` · 11 张）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 视觉编码说明 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_proj_player_chiyan` | `sprites/projectiles/proj_player_chiyan.png` | `32×10` | `16×10` | `player_projectile` | 火系飞符弹（`#FB7128` + `#FFF0E5`） |
| `spr_proj_player_cuishui` | `sprites/projectiles/proj_player_cuishui.png` | `32×8` | `16×8` | `player_projectile` | 水系连珠灵针（`#38BDF8` + `#E8F8FF`） |
| `spr_proj_player_houtu` | `sprites/projectiles/proj_player_houtu.png` | `32×14` | `16×14` | `player_projectile` | 土系重钟震波球（`#D99B38` + `#FFF4DE`） |
| `spr_proj_player_yanlong` | `sprites/projectiles/proj_player_yanlong.png` | `44×10` | `22×10` | `player_projectile` | 火系高速炎龙穿甲枪芒（`#FB7128` + `#FFF0E5`） |
| `spr_proj_player_qingmu` | `sprites/projectiles/proj_player_qingmu.png` | `36×10` | `18×10` | `player_projectile` | 木系缠藤灵束节段（`#34D399` + `#E8FFF1`） |
| `spr_proj_player_taiji` | `sprites/projectiles/proj_player_taiji.png` | `28×14` | `14×14` | `player_projectile` | 金系旋转反弹太极剑轮（`#F5D042` + `#FFFDF0`） |
| `spr_proj_enemy_bomber_spark` | `sprites/projectiles/proj_enemy_bomber_spark.png` | `24×12` | `12×12` | `enemy_projectile` | 强制 `#FF2D20` 危险赤框 + `#FF6B2B` 火环 + `#FFF3D6` 核心 |
| `spr_proj_enemy_water_rune` | `sprites/projectiles/proj_enemy_water_rune.png` | `24×12` | `12×12` | `enemy_projectile` | 强制 `#FF3B30` 危险赤框 + `#38BDF8` 水环 + `#FFF3D6` 核心 |
| `spr_proj_enemy_mimic_fang` | `sprites/projectiles/proj_enemy_mimic_fang.png` | `24×12` | `12×12` | `enemy_projectile` | 强制 `#FF3B30` 危险赤框 + `#D99B38` 土牙环 + `#FFF3D6` 核心 |
| `spr_vfx_muzzle_wood` | `sprites/vfx/vfx_muzzle_wood.png` | `32×16` | `16×16` | `player_projectile` | 木系施法星芒（`#34D399` / `#E8FFF1`，`2×1`） |
| `spr_vfx_muzzle_earth` | `sprites/vfx/vfx_muzzle_earth.png` | `32×16` | `16×16` | `player_projectile` | 土系施法震芒（`#D99B38` / `#FFF4DE`，`2×1`） |

#### 4. 新增 4 类常规妖傀（`assets/sprites/enemies/` · 4 张）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 行列与动画映射 | 造型与生态位说明 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_enemy_charger_bomber` | `sprites/enemies/enemy_charger_bomber.png` | `96×96` | `24×24` | `4×4`：`idle`(4) / `move`(4) / `telegraph`(2)+`attack`(2) / `hurt`(2)+`death`(2) | `charger` 炎爆冲锋傀：圆腹丹火炉身、预警腹核炽白闪烁、亡语炸裂 |
| `spr_enemy_formation_controller` | `sprites/enemies/enemy_formation_controller.png` | `96×96` | `24×24` | `4×4`：同标准妖傀 6 动作 | `controller` 寒阵控场傀：浮空玄水阵法光轮 + 兜帽冰傀，施阵时法环泛红预警 |
| `spr_enemy_spirit_summoner` | `sprites/enemies/enemy_spirit_summoner.png` | `96×96` | `24×24` | `4×4`：同标准妖傀 6 动作 | `support` 青木唤灵傀：木角面具祭司手持灵球法杖，带木灵护盾 |
| `spr_enemy_chest_mimic` | `sprites/enemies/enemy_chest_mimic.png` | `96×120` | `24×24` | `4×5`：行 0 `disguised`(2)+`awaken`(2)；行 1 `idle`(4)；行 2 `move`(4)；行 3 `telegraph`(2)+`attack`(2)；行 4 `hurt`(2)+`death`(2) | `mimic` 噬宝幻匣傀：**行 0 完整包含灵宝匣伪装静置态与开盖现形张口露牙态**，行 1~4 为显形后跃动扑咬与受击解体帧 |

#### 5. 新增 12 件修仙法宝与遗宝图标（`assets/sprites/items/` · 12 张，均为 `32×16` / `16×16` `2×1` 闪烁动画）

- **3 位新修士专属主动法宝**：`spr_item_fire_crow_seal`（赤鸦聚炎印）、`spr_item_xumi_slow_array`（须弥减速阵）、`spr_item_earth_bastion_seal`（厚土重罡印）
- **3 位新修士专属初始被动**：`spr_item_fire_talisman_core`（离火符心）、`spr_item_lotus_dual_root`（青莲双灵韵）、`spr_item_earth_golem_core`（玄土傀心）
- **扩充机制/防御/改造/魔气遗宝**：`spr_item_xuanji_lockpick`（玄机破禁符）、`spr_item_shatter_qi_mirror`（碎罡清玄镜）、`spr_item_ricochet_jade_ring`（回灵玉环）、`spr_item_phantom_step_boots`（缩地流云履）、`spr_item_blood_demon_seal`（血煞心魔印 · 煞气）、`spr_item_abyss_soul_lantern`（幽冥引煞灯 · 煞气）

### 5.5 1.1.0 Sprint 1 新增像素资产总表（V11-ART-01 · 新增 11 张，全库共 95 张）

> 全部新增图集均为 **32-bit RGBA PNG（Color Type 6）**，无抗锯齿硬边像素；背景生态瓦片严格控制低饱和低明度（L ≤ 35%），绝不与水/木/金/土我方灵弹或敌弹混淆；全部新增 Boss 敌弹严格保留 `#FF3B30` / `#FF2D20` 高亮暖色危险外框。

#### 1. 第 2 / 3 层秘境主题瓦片集（`assets/sprites/tiles/` · 4 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 帧序列映射（`row: 0`, `startCol` 0 起） | 低饱和色板与生态定位 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_tile_xuanyuan_floor` | `sprites/tiles/tile_xuanyuan_floor.png` | `96×24` | `24×24` | `0: plain`, `1: cracked`, `2: rune`, `3: moss` | 第 2 层「玄渊青林」低饱和青苔墨石地板（主色 `#142224`、副色 `#101C1F`、石缝 `#0B1416`、幽苔 `#22463A`） |
| `spr_tile_xuanyuan_wall` | `sprites/tiles/tile_xuanyuan_wall.png` | `96×24` | `24×24` | `0: wall_top`, `1: wall_front`, `2: wall_trim`, `3: secret_crack` | 第 2 层「玄渊青林」暗青苔古墙（主色 `#223B3B`、顶沿 `#315250`、暗边 `#0D1819`、暗门冰裂 `#7DD3FC`） |
| `spr_tile_taixu_floor` | `sprites/tiles/tile_taixu_floor.png` | `96×24` | `24×24` | `0: plain`, `1: cracked`, `2: rune`, `3: moss` | 第 3 层「太虚天劫殿」低饱和暗金玄紫殿砖（主色 `#1C1926`、副色 `#161320`、石缝 `#0F0C17`、古铜雷纹 `#4A3F2B`） |
| `spr_tile_taixu_wall` | `sprites/tiles/tile_taixu_wall.png` | `96×24` | `24×24` | `0: wall_top`, `1: wall_front`, `2: wall_trim`, `3: secret_crack` | 第 3 层「太虚天劫殿」玄紫暗金殿墙（主色 `#342E47`、顶沿 `#4B4161`、暗边 `#120F1A`、暗金饰条 `#6B5832`） |

#### 2. 2 名全新镇殿 Boss 精灵图集（`assets/sprites/enemies/` · 2 张）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 行列与动画映射 | 造型与色板要点 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_boss_xuanming_flood_dragon` | `sprites/enemies/boss_xuanming_flood_dragon.png` | `192×192` | `48×48` | `4×4`：`idle`(4) / `move`(4) / `telegraph`(2)+`attack`(2) / `hurt`(2)+`death`(2) | 第 2 层「玄冥青蛟」水木双相妖蛟：盘绕青碧蛟躯（`#0B4F5C`/`#15808D`/`#34D399`）、金角玄珠（`#F5D042`/`#38BDF8`）、1px `#0F121A` 墨线外描边 |
| `spr_boss_taixu_wuxing_lord` | `sprites/enemies/boss_taixu_wuxing_lord.png` | `192×192` | `48×48` | `4×4`：`idle`(4) / `move`(4) / `telegraph`(2)+`attack`(2) / `hurt`(2)+`death`(2) | 第 3 层「太虚五行道尊」终局多阶段 Boss：玄紫金边道袍（`#1E1636`/`#3B2D63`/`#F5D042`）、悬空旋转五行神轮（金木水火土五色灵珠）、雷冠道髯、1px `#0F121A` 外描边 |

#### 3. 2 种新 Boss 专属敌弹与 2 枚无伤本命道果（`assets/sprites/projectiles/`、`items/` · 4 张）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 视觉编码说明 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_proj_enemy_boss_tide` | `sprites/projectiles/proj_enemy_boss_tide.png` | `32×16` | `16×16` | `enemy_projectile` | 玄冥青蛟潮涌敌弹：强制 `#FF3B30`/`#FF2D20` 危险赤红最外框 + `#FF6B2B` 预警环 + `#38BDF8` 玄水环 + `#E8F8FF`/`#FFFDF0` 核心 |
| `spr_proj_enemy_boss_tribulation` | `sprites/projectiles/proj_enemy_boss_tribulation.png` | `32×16` | `16×16` | `enemy_projectile` | 太虚五行道尊天劫敌弹：强制 `#FF2D20`/`#FF3B30` 危险赤红星芒外框 + `#FF6B2B` 预警环 + `#F5D042` 劫雷金环 + `#FFFDF0` 核心 |
| `spr_item_dao_fruit_floor2` | `sprites/items/item_dao_fruit_floor2.png` | `32×16` | `16×16` | `actor` | 第 2 层零伤「玄渊本命道果」：`2×1` 悬浮微光，冰蓝灵果（`#38BDF8`/`#0369A1`）配翠青玉叶（`#34D399`）与金茎（`#F5D042`） |
| `spr_item_dao_fruit_floor3` | `sprites/items/item_dao_fruit_floor3.png` | `32×16` | `16×16` | `actor` | 第 3 层零伤「太虚本命道果」：`2×1` 悬浮微光，仙金莲果（`#F5D042`/`#FFFDF0`）配玄紫灵萼（`#A855F7`/`#C084FC`） |

#### 4. 15 种本命心法古风卷轴图标图集（`assets/sprites/ui/` · 1 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 帧序列映射（`row: 0`, `startCol` `0..14` 与 `data/cultivation-arts.json` 心法 ID 一一对应） |
| :--- | :--- | :---: | :---: | :--- |
| `spr_ui_cultivation_arts` | `sprites/ui/ui_cultivation_arts.png` | `240×16` | `16×16` | `0: art_wanjian_guizong`（万剑归宗诀）、`1: art_frost_mirage_step`（寒霜残影步）、`2: art_jiuxiao_thunder_seal`（九霄引雷破阵诀）、`3: art_wuxing_pojie`（五行破劫真解）、`4: art_lingxi_huiling`（灵犀暴击回灵术）、`5: art_huixuan_jianqi`（回旋折光剑气）、`6: art_guanhong_pojia`（贯虹破甲灵诀）、`7: art_danlu_lianhuan`（丹炉连锁焚天印）、`8: art_shadi_ninggang`（杀敌凝罡镇元功）、`9: art_jifeng_yujian`（疾风急射御剑诀）、`10: art_suodi_chengcun`（缩地成寸步法）、`11: art_qinglian_yangsheng`（青莲养生淬体诀）、`12: art_wuxing_ganying`（五行灵爆感应诀）、`13: art_taiyi_hunyuan`（太乙混元御灵诀）、`14: art_liuyun_shanbi`（流云无影身法） |

### 5.6 1.1.0 Sprint 2 新增像素资产总表（V11-ART-02 · 新增 2 张，全库共 97 张）

> 全部新增图集均为 **32-bit RGBA PNG（Color Type 6）**，透明背景、硬边像素无抗锯齿、1px 深墨 `#0F121A` 外描边；暗调古风熔金丹炉色板与五行标准色板保持高度一致，帧键名与 `data/forge-affixes.json` 及 `data/tower-anomalies.json` 100% 精确对齐。

#### 1. 九霄炼器炉场景精灵（`assets/sprites/props/` · 1 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 行列与动画映射 | 造型与熔金色板要点 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_prop_spirit_forge` | `sprites/props/prop_spirit_forge.png` | `96×24` | `24×24` | `4×1`：`idle`（`row: 0, startCol: 0, frameCount: 4, fps: 8, loop: true`） | 暗铜三足九霄炼器鼎（暗铜 `#2C241E`/`#4D3B2B`、鎏金鼎沿 `#854D0E`/`#D99B38`/`#F5D042`/`#FFFDF0`、炉腹真火 `#B91C1C`/`#FB7128`/`#FFF0E5`），4 帧炉火升腾与火星跃动动画，底座配暗青石台 `#1E222D`/`#3B4254` |

#### 2. 炼器工坊与天地异象像素图集（`assets/sprites/ui/` · 1 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 帧序列映射（`row: 0`, `startCol` `0..24`，共 25 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_ui_forge_and_anomalies` | `sprites/ui/ui_forge_and_anomalies.png` | `400×16` | `16×16` | `ui` | **五行灵珠（0~4）**：`0: orb_metal`（庚金灵珠）、`1: orb_wood`（甲木灵珠）、`2: orb_water`（癸水灵珠）、`3: orb_fire`（丙火灵珠）、`4: orb_earth`（戊土灵珠）<br>**工坊工具（5~6）**：`5: forge_anvil`（淬炼铁砧）、`6: forge_expand_ammo`（灵能拓容）<br>**9 种法器淬炼词条（7~15）**：`7: affix_keen_edge`（赤霄淬刃）、`8: affix_rapid_chant`（疾风凝诀）、`9: affix_twin_stream`（灵脉连珠）、`10: affix_pierce_heaven`（贯虹穿甲）、`11: affix_ricochet_rune`（回澜折影）、`12: affix_spirit_reservoir`（纳灵扩匣）、`13: affix_element_resonance`（五行共鸣）、`14: affix_shield_breaker`（破障碎罡）、`15: affix_siphon_crit`（灵犀返元）<br>**9 种天地异象徽标（16~24）**：`16: anom_crimson_skyfire`（火灵暴走 · `mild`）、`17: anom_swift_barrage`（弹幕疾行 · `mild`）、`18: anom_spirit_surge`（灵脉狂涌 · `mild`）、`19: anom_mimic_swarm`（妖箱成群 · `moderate`）、`20: anom_frost_seal`（寒渊封脉 · `moderate`）、`21: anom_golden_rend`（金戈破甲 · `moderate`）、`22: anom_aftershock_ruin`（破阵余威 · `extreme`）、`23: anom_twin_fiends`（双煞降临 · `extreme`）、`24: anom_abyss_curse_tide`（煞潮蚀灵 · `extreme`） |

### 5.7 1.2.0 Sprint 1 新增像素资产总表（V12-ART-01 · 新增 2 张，全库共 99 张）

> 全部新增图集均为 **32-bit RGBA PNG（Color Type 6）**，透明背景、硬边像素无抗锯齿、1px 深墨 `#0F121A` 外描边；奇遇神龛采用青玉鎏金色板（`#14B8A6` / `#5EEAD4` / `#F5D042` / `#363E4F`），魔渊祭坛沿用幽冥紫红辅助色板（`#C026D3` / `#DC2626` / `#581C87`），五行星辰练功木桩严格沿用第二层五行标准色板；全部帧键名与 `data/encounters.json`、`data/achievements.json` 100% 精确对齐、零孤立文件。

#### 1. 奇遇神龛与五行星辰练功木桩图集（`assets/sprites/props/` · 1 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 行列与动画帧映射（`6×2`，共 12 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_prop_encounter_and_dummy` | `sprites/props/prop_encounter_and_dummy.png` | `144×48` | `24×24` | `actor` | **Row 0（奇遇场景物件，0..5）**：`0~1: idle` / `encounter_shrine`（奇遇神龛 2 帧呼吸微光，`fps: 4, loop: true`）、`2: spirit_wheel`（玄机灵签台）、`3: npc_cage`（封灵妖笼）、`4: ancient_spring`（太古灵泉）、`5: abyss_altar`（魔渊祭坛）<br>**Row 1（五行星辰练功木桩，0..5）**：`0: dummy_none`（无相星辰木桩）、`1: dummy_metal`（金灵 `#F5D042`）、`2: dummy_wood`（木灵 `#34D399`）、`3: dummy_water`（水灵 `#38BDF8`）、`4: dummy_fire`（火灵 `#FB7128`）、`5: dummy_earth`（土灵 `#D99B38`） |

#### 2. 宗门 NPC 头像、6 奇遇徽标与 18 修仙成就勋章图集（`assets/sprites/ui/` · 1 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 帧序列映射（`row: 0`, `startCol` `0..25`，共 26 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_ui_npcs_and_achievements` | `sprites/ui/ui_npcs_and_achievements.png` | `416×16` | `16×16` | `ui` | **宗门 NPC 像素头像（0~1）**：`0: npc_alchemist_su`（炼丹师·苏青衣）、`1: npc_blacksmith_xuan`（铸剑师·玄铁子）<br>**6 组冻结奇遇事件徽标（2~7）**：`2: enc_ancient_soul_altar`（古修残魂献祭）、`3: enc_spirit_fortune_wheel`（玄机灵签转盘）、`4: enc_rescue_alchemist`（解救受困炼丹师）、`5: enc_rescue_blacksmith`（解救受困铸剑师）、`6: enc_ancient_spring`（太古灵泉）、`7: enc_abyss_pact`（魔渊暗契）<br>**18 项修仙成就勋章（8~25）**：`8: ach_slay_demons_100`（初露锋芒）、`9: ach_boss_slayer`（镇殿伏魔）、`10: ach_flawless_boss`（无伤证道）、`11: ach_three_realms_ascension`（三界飞升）、`12: ach_endless_tower_6`（镇魔登天）、`13: ach_daily_tribulation_clear`（应劫破天）、`14: ach_wuxing_reaction_master`（五行相激）、`15: ach_generation_link_adept`（相生不息）、`16: ach_shield_breaker`（破障碎罡）、`17: ach_spirit_forge_artisan`（九霄淬器）、`18: ach_encounter_seeker`（问缘秘境）、`19: ach_sect_reunion`（宗门重聚）、`20: ach_deity_transformation`（化神大能）、`21: ach_synergy_resonance`（灵宝共鸣）、`22: ach_codex_weapons`（百兵录成）、`23: ach_codex_bestiary`（群妖伏录）、`24: ach_codex_grandmaster`（万象通玄）、`25: ach_training_dps_peak`（演武破百） |

### 5.8 1.2.0 Sprint 2 新增像素资产总表（V12-ART-02 · 新增 6 张 + 向后兼容扩展 1 张，全库共 105 张）

> 全部新增与扩展图集均为 **32-bit RGBA PNG（Color Type 6）**，透明背景、硬边像素无抗锯齿、1px 深墨 `#0F121A` 外描边；隐藏第 4 层「太初混沌渊」地板/墙体严格控制在低饱和暗紫虚空与玄金暗裂纹（L ≤ 30%），保障高密度三阶段弹幕 100% 高可读性；终极混沌敌弹强制保留 `#FF2D20` / `#FF3B30` 暖色危险外框；`ui_npcs_and_achievements.png` 前 26 列（`416×16`）保持逐像素零改动，末尾增量追加第 26~27 列（共 28 列 = `448×16`）。

#### 1. 隐藏第 4 层「太初混沌渊」虚空紫金瓦片集（`assets/sprites/tiles/` · 2 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | 帧序列映射（`row: 0`, `startCol` 0 起） | 低饱和紫金虚空色板与生态定位 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `spr_tile_taichu_floor` | `sprites/tiles/tile_taichu_floor.png` | `96×24` | `24×24` | `0: plain`, `1: cracked`, `2: rune`, `3: moss` | 第 4 层「太初混沌渊」低饱和暗紫虚空地板（主色 `#120E1D`、副色 `#0C0915`、石缝 `#090610`、暗金裂纹 `#4A3924`/`#6E5631`、虚空玄紫 `#382356`/`#52347A`） |
| `spr_tile_taichu_wall` | `sprites/tiles/tile_taichu_wall.png` | `96×24` | `24×24` | `0: wall_top`, `1: wall_front`, `2: wall_trim`, `3: secret_crack` | 第 4 层「太初混沌渊」暗紫玄金殿墙（主色 `#281E3B`、顶沿 `#3C2D59`/`#4D3A70`、暗边 `#090610`、暗金饰条 `#6B532B`/`#9A7420`、隐藏裂隙 `#C084FC`/`#7DD3FC`） |

#### 2. 太初混沌裂隙、终极隐藏 Boss、混沌敌弹与太初混沌道果（`props/`、`enemies/`、`projectiles/`、`items/` · 4 张）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 行列与动画帧映射 / 视觉编码要点 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_prop_chaos_rift` | `sprites/props/prop_chaos_rift.png` | `96×24` | `24×24` | `actor` | `4×1`：`idle`（`row: 0, startCol: 0, frameCount: 4, fps: 8, loop: true`）— 旋转紫金太初混沌裂隙漩涡（`#2E1065`/`#7E22CE`/`#C084FC` 裂隙涡臂 + `#F5D042`/`#FFFDF0` 太初金核与环绕符星） |
| `spr_boss_taichu_chaos_sovereign` | `sprites/enemies/boss_taichu_chaos_sovereign.png` | `192×192` | `48×48` | `actor` | `4×4`：行 0 `idle`(4) / 行 1 `move`(4) / 行 2 `telegraph`(2)+`attack`(2) / 行 3 `hurt`(2)+`death`(2) — 终极隐藏 Boss「太初混沌古尊」：紫金天冠、悬空玄紫金边帝尊道袍、背后旋转混沌神环与五色五行灵珠、蓄力赤金双掌光球与解体星芒 |
| `spr_proj_enemy_boss_chaos` | `sprites/projectiles/proj_enemy_boss_chaos.png` | `32×16` | `16×16` | `enemy_projectile` | `2×1`：`fly`（`fps: 12, loop: true`）— **强制 `#FF2D20`/`#FF3B30` 危险赤红最外框** + `#FF6B2B` 预警环 + `#7E22CE`/`#C084FC` 混沌紫环 + `#F5D042`/`#FFFDF0` 紫金发光核心 |
| `spr_item_dao_fruit_floor4` | `sprites/items/item_dao_fruit_floor4.png` | `32×16` | `16×16` | `actor` | `2×1`：`idle`（`fps: 6, loop: true`）— 第 4 层零伤终极遗物「太初混沌道果」：玄紫莲果（`#581C87`/`#7E22CE`/`#C084FC`）配仙金脉纹与莲萼（`#B8860B`/`#F5D042`/`#FFFDF0`）及环绕星屑 |

#### 3. 向后兼容扩展成就勋章图集（`assets/sprites/ui/` · 扩展 1 张至 `448×16`）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 增量扩展帧序列映射（保留原 `0..25` 列逐像素不变，追加 `26..27` 列，共 28 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_ui_npcs_and_achievements` | `sprites/ui/ui_npcs_and_achievements.png` | `448×16` | `16×16` | `ui` | **原 0~25 列逐像素保留不变**<br>**2 项终极隐藏成就紫金勋章（26~27）**：`26: ach_true_ending_clear`（破界成圣 — 紫金天冠破界圣印）、`27: ach_chaos_boss_flawless`（混沌无伤 — 紫金无瑕道果盾徽） |

### 5.9 1.3.0 五行灵宠与金品神兵新增像素资产总表（V13-ART-01 · 新增 15 张 + 向后兼容扩展 1 张，全库共 120 张）

> 全部新增与扩展图集均为 **32-bit RGBA PNG（Color Type 6）**，透明背景、硬边像素无抗锯齿、1px 深墨 `#0F121A` 外描边；5 只五行灵宠独立图集位于 `assets/sprites/pets/`（不破坏旧法宝 `item_fire_crow_seal` 引用的 `spr_pet_fire_crow`），每张严格采用 `4×3`（`96×72`）三行进化排布（Row 0 幼灵 / Row 1 灵兽 / Row 2 圣兽）；5 件金品绝世神兵采用仙品灿金流光（`#F5D042`/`#FEF08A`/`#FFFDF0`）与双元素配色，其 `anchor` 与 `data/weapons/wpn_god_*.json` 的 `gripAnchor` 100% 数值一致；5 种双元素神兵我方弹幕严格遵循 `player_projectile` 规范（绝不使用敌弹危险红框 `#FF3B30`/`#FF2D20`）；`ui_npcs_and_achievements.png` 前 28 列（`448×16`）保持逐像素零改动，末尾增量追加第 28~29 列（共 30 列 = `480×16`）。

#### 1. 5 只全角色通用五行灵宠三阶进化图集（`assets/sprites/pets/` · 5 张，均为 `96×72` / `24×24` `4×3`）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 三行外观进化排布（`row 0` 幼灵 / `row 1` 灵兽 / `row 2` 圣兽，每行 4 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_pet_metal_sword_spirit` | `sprites/pets/pet_metal_sword_spirit.png` | `96×72` | `24×24` | `actor` | Row 0 **庚金幼灵**（悬空迷你金芒飞剑 + 剑穗）；Row 1 **庚金剑兽**（双副剑伴飞翼化剑灵）；Row 2 **庚金剑圣**（四剑灿金光轮护体 + 仙冠圣剑） |
| `spr_pet_wood_vine_sprite` | `sprites/pets/pet_wood_vine_sprite.png` | `96×72` | `24×24` | `actor` | Row 0 **青木芽灵**（萌态双叶翡翠芽灵）；Row 1 **翠藤灵兽**（盘绕灵藤与金花角冠）；Row 2 **青莲圣灵**（鎏金青莲宝座 + 碧玉光环圣灵） |
| `spr_pet_water_frost_turtle` | `sprites/pets/pet_water_frost_turtle.png` | `96×72` | `24×24` | `actor` | Row 0 **玄水幼龟**（冰蓝圆甲幼龟）；Row 1 **寒渊灵龟**（冰棱背棘 + 符文玄甲）；Row 2 **玄冥圣龟**（鎏金八卦寒甲 + 冰晶光轮圣龟） |
| `spr_pet_fire_spirit_crow` | `sprites/pets/pet_fire_spirit_crow.png` | `96×72` | `24×24` | `actor` | Row 0 **离火雏鸦**（赤焰绒球火鸦雏鸟）；Row 1 **赤焰灵鸦**（展翼流焰赤鸦 + 额间火冠）；Row 2 **金乌圣鸦**（烈日金轮护体三足金乌） |
| `spr_pet_earth_stone_golem` | `sprites/pets/pet_earth_stone_golem.png` | `96×72` | `24×24` | `actor` | Row 0 **厚土幼傀**（浮空岩块萌态石傀）；Row 1 **玄岩灵傀**（琥珀灵核 + 重型浮空岩拳）；Row 2 **镇岳圣傀**（鎏金岳冠 + 环绕符石巨拳圣傀） |

#### 2. 5 件金品双元素绝世神兵图集（`assets/sprites/weapons/` · 5 张，均为 `4×2`：`idle`(2)+`cast`(2) / `reload`(4)）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `anchor` (= `gripAnchor`) | 双元素灿金色板要点 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_wpn_god_taiyi_frost_sword` | `sprites/weapons/wpn_god_taiyi_frost_sword.png` | `128×28` | `32×14` | `(6, 7)` | 金 `#F5D042`/`#FFFDF0` + 水 `#38BDF8`/`#E8F8FF` 冰魄剑脊与鎏金羽翼护手 |
| `spr_wpn_god_fenlin_flame_fan` | `sprites/weapons/wpn_god_fenlin_flame_fan.png` | `104×36` | `26×18` | `(5, 9)` | 火 `#FB7128`/`#FFF0E5` + 木 `#34D399` 青莲芯 + 鎏金扇骨 `#F5D042` |
| `spr_wpn_god_molten_dragon_cannon` | `sprites/weapons/wpn_god_molten_dragon_cannon.png` | `128×32` | `32×16` | `(7, 8)` | 土 `#D99B38`/`#A16207` + 火 `#FB7128`/`#FFF0E5` 熔岩炮膛 + 鎏金龙首 `#F5D042` |
| `spr_wpn_god_lingze_jade_needle` | `sprites/weapons/wpn_god_lingze_jade_needle.png` | `112×36` | `28×18` | `(6, 9)` | 水 `#38BDF8`/`#E8F8FF` + 木 `#34D399` 碧玉弓臂 + 鎏金弓梢 `#F5D042` |
| `spr_wpn_god_wuxing_taiji_blade` | `sprites/weapons/wpn_god_wuxing_taiji_blade.png` | `96×48` | `24×24` | `(7, 12)` | 金 `#F5D042`/`#FFFDF0` + 土 `#D99B38`/`#854D0E` 旋转阴阳浑天剑盘 |

#### 3. 5 种双元素绝世神兵我方弹幕图集（`assets/sprites/projectiles/` · 5 张，均为 `2×1` `fly` 脉动动画）

| 清单 ID | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 高对比双元素编码说明（严禁敌弹红框） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_proj_player_god_taiyi_frost` | `sprites/projectiles/proj_player_god_taiyi_frost.png` | `44×10` | `22×10` | `player_projectile` | 金水寒锋神剑芒：`#F5D042` 灿金弧刃 + `#38BDF8` 冰蓝内晕 + `#E8F8FF`/`#FFFFFF` 锋核 |
| `spr_proj_player_god_fenlin_flame` | `sprites/projectiles/proj_player_god_fenlin_flame.png` | `36×12` | `18×12` | `player_projectile` | 火木青莲炎瓣：`#FB7128` 烈焰外缘 + `#F5D042` 金边 + `#34D399` 青莲芯 + `#FFF0E5` 核 |
| `spr_proj_player_god_molten_dragon` | `sprites/projectiles/proj_player_god_molten_dragon.png` | `48×14` | `24×14` | `player_projectile` | 土火熔岩龙弹：`#EA580C` 熔岩尾焰 + `#D99B38` 重岩壳 + `#F5D042` 金纹 + `#FFF4DE` 核 |
| `spr_proj_player_god_lingze_needle` | `sprites/projectiles/proj_player_god_lingze_needle.png` | `36×10` | `18×10` | `player_projectile` | 水木灵泽天针：`#38BDF8` 霜蓝尾流 + `#34D399` 碧玉针身 + `#E8FFF1`/`#FFFDF0` 锐尖 |
| `spr_proj_player_god_wuxing_taiji` | `sprites/projectiles/proj_player_god_wuxing_taiji.png` | `32×16` | `16×16` | `player_projectile` | 金土浑天剑轮：`#F5D042` 灿金锯轮 + `#D99B38`/`#854D0E` 旋转阴阳鱼 + `#FFFDF0` 亮核 |

#### 4. 向后兼容扩展成就勋章图集（`assets/sprites/ui/` · 扩展 1 张至 `480×16`）

| 清单 ID (`data/sprites/`) | PNG 路径 (`assets/`) | 图集尺寸 (`W×H`) | 单帧尺寸 | `paletteLayer` | 增量扩展帧序列映射（保留原 `0..27` 列逐像素不变，追加 `28..29` 列，共 30 帧） |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `spr_ui_npcs_and_achievements` | `sprites/ui/ui_npcs_and_achievements.png` | `480×16` | `16×16` | `ui` | **原 0~27 列逐像素保留不变**<br>**2 项 1.3.0 灿金勋章（28~29）**：`28: ach_pet_saint_stage`（灵宠登圣 — 灿金灵兽光轮圣冠徽章）、`29: ach_god_weapon_fused`（绝世神兵出世 — 灿金双刃交叉双元素宝珠勋章） |

### 5.10 与 `data/sprites/spr_<name>.json` 的强一致校验约定
1. 文件名（不含 `.json`）必须与内部 `id` 完全一致（例如 `data/sprites/spr_char_metal_sword.json` 内部 `"id": "spr_char_metal_sword"`）。
2. `schemaVersion` 必须固定为 `"1.1.0"`，`gridSizePx` 必须固定为 `24`。
3. `imagePath` 拼接 `assets/` 后必须在仓库中真实存在且为 RGBA PNG，且实际像素尺寸 `width >= (startCol + frameCount) * frameWidthPx`、`height >= (row + 1) * frameHeightPx`（精确等于网格行列总宽高）。
4. 每个精灵清单均必须提供合规 `fallback` 配置，保证极端异常或开发占位模式下仍可按五行色板与敌弹暖色危险外框降级渲染。
