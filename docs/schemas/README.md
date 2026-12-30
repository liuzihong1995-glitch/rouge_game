# 数据契约与校验规范（`docs/schemas/` · v1.6.0 1.3.0 五行灵宠与神兵融合向后兼容冻结版）

> 本目录存放 `rouge_game` 的 **JSON Schema（Draft 2020-12，共 18 份 = 8 份 v1.1.0 核心契约 + 2 份 v1.2.0 P3 扩展契约 + 2 份 v1.3.0 1.1.0 Sprint 1 扩展契约 + 2 份 v1.4.0 1.1.0 Sprint 2 扩展契约 + 2 份 v1.5.0 1.2.0 Sprint 1 扩展契约 + 2 份 v1.6.0 1.3.0 扩展契约，含 v1.5.1 与 v1.6.0 向后兼容扩展）**，由小猪（Lead）维护。  
> 所有位于 `data/` 目录的游戏配置表（由小刘编写）与引擎数据加载器/校验器（由小陈编写）均须严格遵守本目录中的 Schema 定义。
>
> **v1.6.0 向后兼容声明**：新增 2 份 v1.6.0 单例 Schema（`pet.schema.json` 与 `weapon-fusion.schema.json`）至全库 **18 份 Schema**，维持既有 16 份 Schema 各自 `schemaVersion` 不变，对全部 198 份既有 `data/` 配置表保持 **100% 合法、零破坏性变更**；1.3.0 对 2 份既有 Schema 实施向后兼容增量扩展：
> - `achievement.schema.json`（`1.5.0`）：`metricKey` 枚举固化全量 22 项标准指标键，在既有 20 项基础上增量加入 `"pet_evolutions"` 与 `"god_weapons_fused"`；
> - `weapon.schema.json`（`1.1.0`）：新增可选字段 `secondaryElement`（纯五行/无属性/`null`），支持金品融合绝世神兵在配置表中显式声明副五行。

---

## 一、18 份 Schema 清单与对应 `data/` 目录约定

| # | Schema 文件 | 契约版本 | 校验目标路径（`data/`） | 文件命名约定 | 说明 |
| :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | [element-reaction.schema.json](element-reaction.schema.json) | `1.1.0` | `data/element-reactions.json` | 单例 `element-reactions.json` | 五行相克矩阵（`counterMatrix` / 倍率 / 破盾倍率）与双元素反应规则表（焚林/寒锋/熔岩/灵泽/镇岳等） |
| 2 | [character.schema.json](character.schema.json) | `1.1.0` | `data/characters/` | `char_<name>.json` | 修士角色属性、先天五行灵根（`spiritRoot`）、宗门称号、五行加成、翻滚两阶段时长与初始配置 |
| 3 | [weapon.schema.json](weapon.schema.json) | `1.1.0` | `data/weapons/` | `wpn_<name>.json` | 纯古风法器五行属性（v1.6.0 可选 `secondaryElement` 副五行）、法器形态（`artifactForm`）、战斗机制、握持与发射挂点、灵力弹匣与震屏 |
| 4 | [projectile.schema.json](projectile.schema.json) | `1.1.0` | `data/projectiles/` | `proj_<name>.json` | 弹幕阵营、五行属性（`element`）、元素印记附着（`applyElementStatus`）、速度/穿透/反弹及双层高亮配色 |
| 5 | [enemy.schema.json](enemy.schema.json) | `1.1.0` | `data/enemies/` | `enemy_<name>.json` / `boss_<name>.json` | 妖傀与镇殿 Boss 生态位、五行属性、可选五行护盾（`elementalShield`）、预警时长、招式序列与掉落表 |
| 6 | [item.schema.json](item.schema.json) | `1.1.0` | `data/items/` | `item_<name>.json` | 修仙符箓/丹药/法宝/本命道果/拾取物（`cultivationCategory`）、五行属性、属性与元素反应修改器（`reactionModifiers`） |
| 7 | [room-template.schema.json](room-template.schema.json) | `1.1.0` | `data/rooms/` | `room_<type>_<name>.json` | 固定 `24px` 瓦片网格秘境房间模板、门位、石案/丹炉/灵油/灵潭/毒瘴/深渊/阵刺/九霄炼器炉（`spirit_forge`）/奇遇神龛（`encounter_shrine`）/太初混沌裂隙（`chaos_rift`，v1.5.1）与刷怪波次 |
| 8 | [sprite-manifest.schema.json](sprite-manifest.schema.json) | `1.1.0` | `data/sprites/` | `spr_<name>.json` | 固定 `24px` 网格精灵图裁剪、锚点、五行色板层级、动作序列与几何占位回退 |
| 9 | [synergy.schema.json](synergy.schema.json) | `1.2.0` | `data/synergies.json` | 单例 `synergies.json` | **P3 新增**：法宝/法器联动羁绊清单（激活条件 `requiredWeaponIds` / `requiredItemIds` / `requiredTags`、五行标签与战斗/清弹/冷却/印记效果） |
| 10 | [meta-unlock.schema.json](meta-unlock.schema.json) | `1.2.0` | `data/meta-unlocks.json` | 单例 `meta-unlocks.json` | **P3 新增**：宗门洞府局外道源解锁清单（初始道源、Boss 掉落道源与法器/法宝/修士/洞府祝福解锁条目） |
| 11 | [floor-theme.schema.json](floor-theme.schema.json) | `1.3.0` | `data/floors.json` | 单例 `floors.json` | **1.1.0 Sprint 1 新增（v1.5.1 扩展至 4 层）**：1..4 层秘境主题清单（层序/隐藏层标记 `isSecretFloor`/解锁提示 `unlockHint`/主题五行/镇殿 Boss/无伤道果/生态瓦片色板与精灵/加权妖傀池/难度倍率与坊市品质递进） |
| 12 | [cultivation-art.schema.json](cultivation-art.schema.json) | `1.3.0` | `data/cultivation-arts.json` | 单例 `cultivation-arts.json` | **1.1.0 Sprint 1 新增**：局内 5 大修仙境界门槛（炼气→化神）与突破三选一加权心法/本命词条池（含 15 种冻结心法效果枚举） |
| 13 | [forge-affix.schema.json](forge-affix.schema.json) | `1.4.0` | `data/forge-affixes.json` | 单例 `forge-affixes.json` | **1.1.0 Sprint 2 新增**：五行相生连携 5 组爆发增益（`generationLinks`）、九霄炼器炉五行灵珠灌注（`spiritOrbs`）、法器淬炼词条池（`affixes`）及灵能拓容/刷新费用配置 |
| 14 | [tower-anomaly.schema.json](tower-anomaly.schema.json) | `1.4.0` | `data/tower-anomalies.json` | 单例 `tower-anomalies.json` | **1.1.0 Sprint 2 新增**：无尽镇魔塔与每日天劫试炼「随机天地异象词缀」池（含烈度分级、最低层数、权重、图标精灵及全局战斗/经济修饰器） |
| 15 | [encounter-event.schema.json](encounter-event.schema.json) | `1.5.0` | `data/encounters.json` | 单例 `encounters.json` | **1.2.0 Sprint 1 新增**：奇遇抉择房 6 组核心事件（代价/权重结果）与可解救宗门 NPC（苏青衣/玄铁子）大厅局前免费赐福清单 |
| 16 | [achievement.schema.json](achievement.schema.json) | `1.5.0` | `data/achievements.json` | 单例 `achievements.json` | **1.2.0 Sprint 1 新增（v1.5.1/v1.6.0 扩展指标）**：宗门成就殿堂修仙成就配置（分类、22 项冻结统计指标键 `metricKey` 枚举含 `true_endings_cleared`/`chaos_boss_flawless`/`pet_evolutions`/`god_weapons_fused`、目标值、永久道源奖励与隐藏标记） |
| 17 | [pet.schema.json](pet.schema.json) | `1.6.0` | `data/pets.json` | 单例 `pets.json` | **1.3.0 新增**：五行灵宠养成与局内三阶进化配置（`stageExpThresholds` 二元组、5 只全角色通用五行灵宠、特技枚举与 3 阶进化数值/光环半径配置） |
| 18 | [weapon-fusion.schema.json](weapon-fusion.schema.json) | `1.6.0` | `data/weapon-fusions.json` | 单例 `weapon-fusions.json` | **1.3.0 新增**：九霄炼器炉双法器融合飞升金品双元素绝世神兵配方清单（2 件材料法器、产出神兵、主/副五行、灵石消耗与词条保留标记） |

> **单文件单实体原则**：除 11 份全局单例配置表（`data/element-reactions.json`、`data/synergies.json`、`data/meta-unlocks.json`、`data/floors.json`、`data/cultivation-arts.json`、`data/forge-affixes.json`、`data/tower-anomalies.json`、`data/encounters.json`、`data/achievements.json`、`data/pets.json`、`data/weapon-fusions.json`）外，其余配置均坚持单文件单实体，且文件名（不含 `.json` 后缀）与文件内部的 `id` 字段保持完全一致，便于按需加载、Git 差分审查与错误定位。

---

## 二、ID 与字段命名规范

1. **ID 统一采用全小写 `snake_case` + 类型前缀**：
   - 全局单例：`element-reactions`、`synergies`、`meta-unlocks`、`floors`、`cultivation-arts`、`forge-affixes`、`tower-anomalies`、`encounters`、`achievements`、`pets`、`weapon-fusions`
   - 双元素反应规则：`react_*`（示例：`react_fenlin`、`react_hanfeng`、`react_rongyan`、`react_lingze`、`react_zhenyue`）
   - 修士角色：`char_*`（完整 4 角色：`char_metal_sword`、`char_fire_talisman`、`char_wood_water_wanderer`、`char_earth_golemancer`）
   - 纯古风法器：`wpn_*`（示例：`wpn_qingfeng_sword`、`wpn_lihuo_fan`、`wpn_guishui_staff`）
   - 弹幕：`proj_*`（示例：`proj_player_qingfeng`、`proj_player_lihuo`、`proj_enemy_wood_orb`）
   - 常规妖傀 / 镇殿 Boss：`enemy_*` / `boss_*`（1.1.0 阶梯 Boss：`boss_chisha_demon`、`boss_xuanming_flood_dragon`、`boss_taixu_wuxing_lord`；1.2.0 Sprint 2 隐藏终极 Boss：`boss_taichu_chaos_sovereign`）
   - 法宝 / 丹药 / 符箓 / 道果 / 拾取物：`item_*`（1.1.0 三层无伤道果：`item_dao_fruit_floor1`、`item_dao_fruit_floor2`、`item_dao_fruit_floor3`；1.2.0 Sprint 2 隐藏第 4 层无伤道果：`item_dao_fruit_floor4`）
   - 秘境房间模板：`room_*`（1.2.0 Sprint 2 终极混沌殿 Boss 房：`room_boss_taichu_chaos_01`）
   - 精灵清单：`spr_*`
   - **法宝羁绊（P3 新增）**：`syn_*`（位于 `data/synergies.json` 的 `synergies[].id`）
   - **局外道源解锁（P3 新增）**：`meta_*`（位于 `data/meta-unlocks.json` 的 `unlocks[].id`；`category === "blessing"` 时 `targetId` 以 `bless_*` 为前缀）
   - **多层秘境主题（1.1.0 Sprint 1 新增，v1.5.1 扩展至第 4 层）**：`floor_<index>_<name>`（位于 `data/floors.json` 的 `floors[].id`，如 `floor_1_chisha_hall`、`floor_2_xuanyuan_grove`、`floor_3_taixu_tribulation`、`floor_4_taichu_chaos`）
   - **修仙境界与心法词条（1.1.0 Sprint 1 新增）**：境界 `realms[].id` 固定为 `qi_refining` / `foundation` / `golden_core` / `nascent_soul` / `deity_transformation`；心法 `arts[].id` 以 `art_` 为前缀（如 `art_sword_rain`、`art_frost_mirage`）
   - **五行相生连携与炼器工坊（1.1.0 Sprint 2 新增）**：
     - 相生连携 `generationLinks[].id` 冻结为 `gen_wood_to_fire` / `gen_fire_to_earth` / `gen_earth_to_metal` / `gen_metal_to_water` / `gen_water_to_wood`
     - 五行灵珠 `spiritOrbs[].id` 以 `orb_` 为前缀（如 `orb_metal`、`orb_wood`、`orb_water`、`orb_fire`、`orb_earth`）
     - 法器淬炼词条 `affixes[].id` 以 `affix_` 为前缀（如 `affix_keen_edge`、`affix_twin_stream`）
   - **无尽镇魔塔与每日天劫异象（1.1.0 Sprint 2 新增）**：`anomalies[].id` 以 `anom_` 为前缀（如 `anom_crimson_skyfire`、`anom_abyss_frost`）
   - **奇遇抉择事件与宗门 NPC（1.2.0 Sprint 1 新增）**：
     - 奇遇事件 `encounters[].id` 以 `enc_` 为前缀（冻结 6 组：`enc_ancient_soul_altar`、`enc_spirit_fortune_wheel`、`enc_rescue_alchemist`、`enc_rescue_blacksmith`、`enc_ancient_spring`、`enc_abyss_pact`）
     - 宗门可解救 NPC `hubNpcs[].npcId` 以 `npc_` 为前缀（冻结 2 名：`npc_alchemist_su`、`npc_blacksmith_xuan`）；对应大厅赐福 `blessingId` 以 `bless_` 为前缀
   - **修仙成就（1.2.0 Sprint 1 新增，v1.5.1/v1.6.0 扩展）**：`achievements[].id` 以 `ach_` 为前缀（位于 `data/achievements.json` 的 `achievements[].id`；Sprint 2 终极隐藏成就：`ach_true_ending_clear`、`ach_chaos_boss_flawless`；1.3.0 新增：`ach_pet_saint_stage`、`ach_god_weapon_fused`，全库 22 项）
   - **五行灵宠（1.3.0 新增）**：`pets[].id` 以 `pet_` 为前缀（冻结 5 只：`pet_metal_sword_spirit`、`pet_wood_vine_sprite`、`pet_water_frost_turtle`、`pet_fire_spirit_crow`、`pet_earth_stone_golem`）
   - **双法器融合配方与金品绝世神兵（1.3.0 新增）**：配方 `recipes[].id` 以 `fusion_` 为前缀（冻结 5 条：`fusion_taiyi_frost_sword`、`fusion_fenlin_flame_fan`、`fusion_molten_dragon_cannon`、`fusion_lingze_jade_needle`、`fusion_wuxing_taiji_blade`）；产出神兵遵循 `wpn_god_*` 命名并存放于 `data/weapons/`
2. **五行枚举统一标准**：
   - 全属性枚举（含无属性）：`"metal" | "wood" | "water" | "fire" | "earth" | "none"`
   - 纯五行枚举（相克矩阵、相生环、双元素反应、元素印记、五行灵珠、五行护盾、秘境层主题五行）：`"metal" | "wood" | "water" | "fire" | "earth"`
3. **字段单位显式化**：
   - 时间统一使用毫秒（`*Ms`）；空间尺寸使用像素（`*Px`）或瓦片格（`*Tiles`）；速度使用像素/秒（`*PxPerSec`）；角度使用度数（`*Deg`）；颜色使用 6 位十六进制字符串（`^#[0-9A-Fa-f]{6}$`）。

---

## 三、Schema 版本与变更冻结策略

- **核心 8 份 Schema 版本**：保持 `"schemaVersion": "1.1.0"` 不变，既有配置无需迁移即可持续 100% 通过校验。
- **P3 新增 2 份 Schema 版本**：`synergy.schema.json` 与 `meta-unlock.schema.json` 保持 `"schemaVersion": "1.2.0"` 不变。
- **1.1.0 Sprint 1 新增 2 份 Schema 版本**：`floor-theme.schema.json` 与 `cultivation-art.schema.json` 保持 `"schemaVersion": "1.3.0"` 不变。
- **1.1.0 Sprint 2 新增 2 份 Schema 版本**：`forge-affix.schema.json` 与 `tower-anomaly.schema.json` 保持 `"schemaVersion": "1.4.0"` 不变。
- **1.2.0 Sprint 1 新增 2 份 Schema 版本**：`encounter-event.schema.json` 与 `achievement.schema.json` 冻结为 `"schemaVersion": "1.5.0"`。
- **1.2.0 Sprint 2 向后兼容扩展（契约文档版本 `v1.5.1`）**：不新增 Schema 文件（保持 16 份）、不更改既有 JSON 的 `schemaVersion` 常量；仅向后兼容扩展 `floor-theme.schema.json`、`room-template.schema.json` 与 `achievement.schema.json`。
- **1.3.0 新增 2 份 Schema 与向后兼容扩展（契约文档版本 `v1.6.0`）**：新增 `pet.schema.json` 与 `weapon-fusion.schema.json`（冻结为 `"schemaVersion": "1.6.0"`，全库 18 份 Schema）；维持既有 16 份 Schema 的 `schemaVersion` 不变，仅向后兼容扩展 `achievement.schema.json`（`metricKey` 枚举纳入全部 22 项含 `"pet_evolutions"` / `"god_weapons_fused"`）与 `weapon.schema.json`（新增可选 `secondaryElement`）。
- **变更规则**：
  - 禁止对既有必填字段执行破坏性改名或删除；
  - 所有 Schema 对象均开启 `"additionalProperties": false`，防止拼写错误字段静默失效。

---

## 四、校验规则（Engine-Dev `ENG-01` → `V12-S1-ENG-01` → `V13-ENG-01` 演进标准）

1. **结构校验（JSON Schema Draft 2020-12）**：
   - `scripts/data-validator.ts` 动态扫描并编译 `docs/schemas/*.schema.json`（当前共 18 份，在 `data/pets.json` 与 `data/weapon-fusions.json` 尚未落盘前不会阻塞现有 198 份数据校验）。
   - **V13-ENG-01 必补映射（小陈负责）**：`pets.json` 与 `weapon-fusions.json` 为复数单例文件，小陈须在 `scripts/data-validator.ts` 中扩展 `SchemaName` 并在 `SINGLETON_FILE_TO_SCHEMA` 显式补充 `"pets.json": "pet"` 与 `"weapon-fusions.json": "weapon-fusion"`。
2. **交叉引用与一致性校验**：
   - 既有 v1.1.0 / v1.2.0 / v1.3.0 / v1.4.0 / v1.5.0 / v1.5.1 全部外键、文件名与 `id` 一致性、五行相克双射、相生环、房间网格几何、掉落范围、羁绊/洞府解锁、多层秘境、境界心法、炼器/异象与奇遇/成就校验规则保持不变；
   - **1.3.0 新增交叉引用校验（`V13-ENG-01` 补充）**：
     - `data/pets.json`：`stageExpThresholds[1] > stageExpThresholds[0]`；`pets[].id` 全局唯一；每只灵宠 `stages` 依次覆盖 `stage = 1, 2, 3`；所有 `pets[].spriteId` 须指向已存在的 `spr_*`；
     - `data/weapon-fusions.json`：`recipes[].id` 全局唯一、`resultWeaponId` 须指向已存在的 `wpn_*`（且建议 `rarity === "gold"`）、`ingredientWeaponIds` 两项均须指向已存在的 `wpn_*` 且与 `resultWeaponId` 不同、`primaryElement !== secondaryElement`；若提供 `spriteId` 或 `reactionId`，须分别指向已存在的 `spr_*` 与 `react_*`。
