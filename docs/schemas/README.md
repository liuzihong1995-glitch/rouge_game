# 数据契约与校验规范（`docs/schemas/` · v1.2.0 P3 向后兼容冻结版）

> 本目录存放 `rouge_game` 的 **JSON Schema（Draft 2020-12，共 10 份 = 8 份 v1.1.0 核心契约 + 2 份 v1.2.0 P3 扩展契约）**，由小猪（Lead）维护。  
> 所有位于 `data/` 目录的游戏配置表（由小刘编写）与引擎数据加载器/校验器（由小陈编写）均须严格遵守本目录中的 Schema 定义。
>
> **v1.2.0 向后兼容声明**：既有 8 份 `1.1.0` Schema 与全部 82 份既有 `data/` 配置表保持 **100% 合法、零破坏性变更**；P3 新增两份全局单例配置 `data/synergies.json` 与 `data/meta-unlocks.json` 采用 `"schemaVersion": "1.2.0"`。

---

## 一、10 份 Schema 清单与对应 `data/` 目录约定

| # | Schema 文件 | 契约版本 | 校验目标路径（`data/`） | 文件命名约定 | 说明 |
| :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | [element-reaction.schema.json](element-reaction.schema.json) | `1.1.0` | `data/element-reactions.json` | 单例 `element-reactions.json` | 五行相克矩阵（`counterMatrix` / 倍率 / 破盾倍率）与双元素反应规则表（焚林/寒锋/熔岩/灵泽/镇岳等） |
| 2 | [character.schema.json](character.schema.json) | `1.1.0` | `data/characters/` | `char_<name>.json` | 修士角色属性、先天五行灵根（`spiritRoot`）、宗门称号、五行加成、翻滚两阶段时长与初始配置 |
| 3 | [weapon.schema.json](weapon.schema.json) | `1.1.0` | `data/weapons/` | `wpn_<name>.json` | 纯古风法器五行属性、法器形态（`artifactForm`）、战斗机制、握持与发射挂点、灵力弹匣与震屏 |
| 4 | [projectile.schema.json](projectile.schema.json) | `1.1.0` | `data/projectiles/` | `proj_<name>.json` | 弹幕阵营、五行属性（`element`）、元素印记附着（`applyElementStatus`）、速度/穿透/反弹及双层高亮配色 |
| 5 | [enemy.schema.json](enemy.schema.json) | `1.1.0` | `data/enemies/` | `enemy_<name>.json` / `boss_<name>.json` | 妖傀与镇殿 Boss 生态位、五行属性、可选五行护盾（`elementalShield`）、预警时长、招式序列与掉落表 |
| 6 | [item.schema.json](item.schema.json) | `1.1.0` | `data/items/` | `item_<name>.json` | 修仙符箓/丹药/法宝/本命道果/拾取物（`cultivationCategory`）、五行属性、属性与元素反应修改器（`reactionModifiers`） |
| 7 | [room-template.schema.json](room-template.schema.json) | `1.1.0` | `data/rooms/` | `room_<type>_<name>.json` | 固定 `24px` 瓦片网格秘境房间模板、门位、石案/丹炉/灵油/灵潭/毒瘴/深渊/阵刺与刷怪波次 |
| 8 | [sprite-manifest.schema.json](sprite-manifest.schema.json) | `1.1.0` | `data/sprites/` | `spr_<name>.json` | 固定 `24px` 网格精灵图裁剪、锚点、五行色板层级、动作序列与几何占位回退 |
| 9 | [synergy.schema.json](synergy.schema.json) | `1.2.0` | `data/synergies.json` | 单例 `synergies.json` | **P3 新增**：法宝/法器联动羁绊清单（激活条件 `requiredWeaponIds` / `requiredItemIds` / `requiredTags`、五行标签与战斗/清弹/冷却/印记效果） |
| 10 | [meta-unlock.schema.json](meta-unlock.schema.json) | `1.2.0` | `data/meta-unlocks.json` | 单例 `meta-unlocks.json` | **P3 新增**：宗门洞府局外道源解锁清单（初始道源、Boss 掉落道源与法器/法宝/修士/洞府祝福解锁条目） |

> **单文件单实体原则**：除 3 份全局单例配置表（`data/element-reactions.json`、`data/synergies.json`、`data/meta-unlocks.json`）外，其余配置均坚持单文件单实体，且文件名（不含 `.json` 后缀）与文件内部的 `id` 字段保持完全一致，便于按需加载、Git 差分审查与错误定位。

---

## 二、ID 与字段命名规范

1. **ID 统一采用全小写 `snake_case` + 类型前缀**：
   - 全局单例：`element-reactions`、`synergies`、`meta-unlocks`
   - 双元素反应规则：`react_*`（示例：`react_fenlin`、`react_hanfeng`、`react_rongyan`、`react_lingze`、`react_zhenyue`）
   - 修士角色：`char_*`（完整 4 角色：`char_metal_sword`、`char_fire_talisman`、`char_wood_water_wanderer`、`char_earth_golemancer`）
   - 纯古风法器：`wpn_*`（示例：`wpn_qingfeng_sword`、`wpn_lihuo_fan`、`wpn_guishui_staff`）
   - 弹幕：`proj_*`（示例：`proj_player_qingfeng`、`proj_player_lihuo`、`proj_enemy_wood_orb`）
   - 常规妖傀 / 镇殿 Boss：`enemy_*` / `boss_*`（含 P3 新增 4 类：`enemy_charger_bomber`、`enemy_formation_controller`、`enemy_spirit_summoner`、`enemy_chest_mimic`）
   - 法宝 / 丹药 / 符箓 / 道果 / 拾取物：`item_*`
   - 秘境房间模板：`room_*`
   - 精灵清单：`spr_*`
   - **法宝羁绊（P3 新增）**：`syn_*`（位于 `data/synergies.json` 的 `synergies[].id`）
   - **局外道源解锁（P3 新增）**：`meta_*`（位于 `data/meta-unlocks.json` 的 `unlocks[].id`；`category === "blessing"` 时 `targetId` 以 `bless_*` 为前缀）
2. **五行枚举统一标准**：
   - 全属性枚举（含无属性）：`"metal" | "wood" | "water" | "fire" | "earth" | "none"`
   - 纯五行枚举（相克矩阵、双元素反应、元素印记、五行护盾）：`"metal" | "wood" | "water" | "fire" | "earth"`
3. **字段单位显式化**：
   - 时间统一使用毫秒（`*Ms`）；空间尺寸使用像素（`*Px`）或瓦片格（`*Tiles`）；速度使用像素/秒（`*PxPerSec`）；角度使用度数（`*Deg`）；颜色使用 6 位十六进制字符串（`^#[0-9A-Fa-f]{6}$`）。

---

## 三、Schema 版本与变更冻结策略

- **核心 8 份 Schema 版本**：保持 `"schemaVersion": "1.1.0"` 不变，所有既有 82 份 `data/` JSON 无需迁移即可持续 100% 通过校验。
- **P3 新增 2 份 Schema 版本**：`synergy.schema.json` 与 `meta-unlock.schema.json` 冻结为 `"schemaVersion": "1.2.0"`。
- **变更规则**：
  - 禁止对既有必填字段执行破坏性改名或删除；
  - 所有 Schema 对象均开启 `"additionalProperties": false`，防止拼写错误字段静默失效。

---

## 四、校验规则（Engine-Dev `ENG-01` → `ENG-05` 演进标准）

1. **结构校验（JSON Schema Draft 2020-12）**：
   - `scripts/data-validator.ts` 动态扫描并编译 `docs/schemas/*.schema.json`（当前共 10 份，在 `data/synergies.json` 与 `data/meta-unlocks.json` 尚未落盘前不会阻塞现有 82 份数据校验）。
   - **ENG-05 必补映射（小陈负责）**：当前 `scripts/data-validator.ts` 的 `SINGLETON_FILE_TO_SCHEMA` 仅显式声明 `"element-reactions.json": "element-reaction"`；其末尾去 `s` 回退可将 `meta-unlocks.json` 映射到 `meta-unlock`，但无法将复数 `synergies.json` 映射到 `synergy`（去 `s` 为 `synergie`）。因此小陈须在 `ENG-05` 中于 `scripts/data-validator.ts` 扩展 `SchemaName` 并在 `SINGLETON_FILE_TO_SCHEMA` 显式补充 `"synergies.json": "synergy"` 与 `"meta-unlocks.json": "meta-unlock"`。
2. **交叉引用与几何/五行一致性校验**：
   - 既有 v1.1.0 全部外键、文件名与 `id` 一致性、五行相克双射、房间网格几何、掉落范围与弹药告警规则保持不变；
   - **P3 新增交叉引用校验（`ENG-05` 补充）**：
     - `data/synergies.json`：`synergies[].id` 唯一；`requiredWeaponIds[]` 须指向已存在的 `wpn_*`；`requiredItemIds[]` 须指向已存在的 `item_*`；
     - `data/meta-unlocks.json`：`unlocks[].id` 唯一；`unlocks[].spriteId` 须指向已存在的 `spr_*`；当 `category` 为 `weapon` / `item` / `character` 时，`targetId` 须分别指向已存在的 `wpn_*` / `item_*` / `char_*`。
