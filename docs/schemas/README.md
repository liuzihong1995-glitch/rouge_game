# 数据契约与校验规范（`docs/schemas/` · v1.1.0 五行修仙冻结版）

> 本目录存放 `rouge_game` 的 **v1.1.0 冻结版 JSON Schema（Draft 2020-12，共 8 份）**，由小猪维护。  
> 所有位于 `data/` 目录的游戏配置表（由小刘编写）与引擎数据加载器（由小陈编写）均须严格遵守本目录中的 Schema 定义。

---

## 一、8 份 Schema 清单与对应 `data/` 目录约定

| # | Schema 文件 | 校验目标路径（`data/`） | 文件命名约定 | 说明 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | [element-reaction.schema.json](element-reaction.schema.json) | `data/element-reactions.json` | 单例配置 `element-reactions.json` | 五行相克矩阵（`counterMatrix` / 倍率 / 破盾倍率）与双元素反应规则表（焚林/寒锋/熔岩/灵泽/镇岳等） |
| 2 | [character.schema.json](character.schema.json) | `data/characters/` | `char_<name>.json` | 修士角色属性、先天五行灵根（`spiritRoot`）、宗门称号、五行加成、翻滚两阶段时长与初始配置 |
| 3 | [weapon.schema.json](weapon.schema.json) | `data/weapons/` | `wpn_<name>.json` | 纯古风法器五行属性、法器形态（`artifactForm`）、战斗机制、握持与发射挂点、灵力弹匣与震屏 |
| 4 | [projectile.schema.json](projectile.schema.json) | `data/projectiles/` | `proj_<name>.json` | 弹幕阵营、五行属性（`element`）、元素印记附着（`applyElementStatus`）、速度/穿透/反弹及双层高亮配色 |
| 5 | [enemy.schema.json](enemy.schema.json) | `data/enemies/` | `enemy_<name>.json` / `boss_<name>.json` | 妖傀与镇殿 Boss 生态位、五行属性、可选五行护盾（`elementalShield`）、预警时长、招式序列与掉落表 |
| 6 | [item.schema.json](item.schema.json) | `data/items/` | `item_<name>.json` | 修仙符箓/丹药/法宝/本命道果/拾取物（`cultivationCategory`）、五行属性、属性与元素反应修改器（`reactionModifiers`） |
| 7 | [room-template.schema.json](room-template.schema.json) | `data/rooms/` | `room_<type>_<name>.json` | 固定 `24px` 瓦片网格秘境房间模板、门位、石案/丹炉/灵油/灵潭/毒瘴/深渊/阵刺与刷怪波次 |
| 8 | [sprite-manifest.schema.json](sprite-manifest.schema.json) | `data/sprites/` | `spr_<name>.json` | 固定 `24px` 网格精灵图裁剪、锚点、五行色板层级、动作序列与几何占位回退 |

> **单文件单实体原则**：除全局单例规则表 `data/element-reactions.json`（内部 `"id": "element-reactions"`）外，其余配置推荐单文件单实体，且文件名（不含 `.json` 后缀）与文件内部的 `id` 字段保持完全一致（例如 `data/weapons/wpn_qingfeng_sword.json` 内的 `"id"` 必须为 `"wpn_qingfeng_sword"`），便于按需加载、Git 差分审查与错误定位。

---

## 二、ID 与字段命名规范

1. **ID 统一采用全小写 `snake_case` + 类型前缀**：
   - 五行规则单例：`element-reactions`（位于 `data/element-reactions.json`）
   - 双元素反应规则：`react_*`（示例：`react_fenlin`、`react_hanfeng`、`react_rongyan`、`react_lingze`、`react_zhenyue`）
   - 修士角色：`char_*`（示例：`char_metal_sword`、`char_fire_talisman`）
   - 纯古风法器：`wpn_*`（示例：`wpn_qingfeng_sword`、`wpn_lihuo_fan`、`wpn_guishui_staff`）
   - 弹幕：`proj_*`（示例：`proj_player_qingfeng`、`proj_player_lihuo`、`proj_enemy_wood_orb`）
   - 常规妖傀 / 镇殿 Boss：`enemy_*` / `boss_*`（示例：`enemy_wood_puppet`、`enemy_flame_cultivator`、`enemy_earth_sniper_golem`、`boss_chisha_demon`）
   - 法宝 / 丹药 / 符箓 / 道果 / 拾取物：`item_*`（示例：`item_sword_ward`、`item_metal_sword_heart`、`item_dao_fruit_floor1`）
   - 秘境房间模板：`room_*`（示例：`room_start_01`、`room_combat_stone_tables_01`、`room_boss_chisha_01`）
   - 精灵清单：`spr_*`（示例：`spr_char_metal_sword`、`spr_wpn_qingfeng_sword`、`spr_vfx_react_fenlin`）
2. **五行枚举统一标准**：
   - 全属性枚举（含无属性）：`"metal" | "wood" | "water" | "fire" | "earth" | "none"`
   - 纯五行枚举（相克矩阵、双元素反应、元素印记、五行护盾）：`"metal" | "wood" | "water" | "fire" | "earth"`
3. **字段单位显式化**：
   - 时间统一使用毫秒（`*Ms`，如 `reloadMs`、`telegraphMs`、`invulnerableMs`、`durationMs`）。
   - 空间尺寸统一使用像素（`*Px`，如 `widthPx`、`radiusPx`、`areaRadiusPx`、`tileSizePx`）或瓦片格（`*Tiles`）。
   - 速度统一使用像素/秒（`*PxPerSec`），角度统一使用度数（`*Deg`）。
   - 颜色统一使用 6 位十六进制字符串（`^#[0-9A-Fa-f]{6}$`）。

---

## 三、Schema 版本与变更冻结策略

- **当前冻结版本**：`schemaVersion: "1.1.0"`（全部 8 份 Schema 与 `data/` 下所有配置 JSON 必填且须为 `"1.1.0"`）。
- **变更规则**：
  - 在 P0→P2 单层秘境垂直切片期间，禁止对必填字段执行破坏性改名或删除；
  - 若业务确需新增可选配置项，由需求方提给小猪评估后统一升级 Schema（带合理 `default` 值），并同步通知小陈与小刘；
  - 所有 Schema 对象默认开启 `"additionalProperties": false`，防止拼写错误字段静默失效。

---

## 四、校验规则（Engine-Dev `ENG-01` 落地标准）

小陈在 `npm run validate:data`（及 Vitest 数据测试套件）中须实现两级校验：

1. **结构校验（JSON Schema Draft 2020-12）**：
   - 使用支持 Draft 2020-12 的校验器（如 `ajv/dist/2020`）对 `data/element-reactions.json` 及 `data/` 下全部子目录 JSON 按对应 Schema 逐一校验。
2. **交叉引用与几何/五行一致性校验**：
   - 文件名与内部 `id` 一致性，且全库无重复 `id`（`reactions[].id` 在 `data/element-reactions.json` 内亦须唯一，且任意两条反应的 `triggerElements` 无序集合不可重复）。
   - 外键引用存在性：
     - `spriteId` / `vfxSpriteId` 须指向已存在的 `spr_*`；
     - `projectileId` 须指向已存在的 `proj_*`；
     - `primaryWeaponId` / `secondaryWeaponId` 须指向已存在的 `wpn_*`；
     - `enemyId` / `summonEnemyId` 须指向已存在的 `enemy_*` / `boss_*`；
     - `itemId` / `flawlessBossDropItemId` 须指向已存在的 `item_*`；
     - `reactionModifiers[].reactionId` 须为 `"all"` 或存在于 `data/element-reactions.json` 的 `reactions[].id` 中。
   - 五行相克完整性校验：`counterMatrix` 的 5 个键须形成无自环的相克关系（标准为金→木→土→水→火→金）。
   - 房间模板几何校验：`grid.length === heightTiles`，且每一行 `row.length === widthTiles`；所有 `doors`、`props`、`waves[].spawns` 的 `(tileX, tileY)` 坐标均处于 `[0, widthTiles - 1] × [0, heightTiles - 1]` 合法范围内。
   - 敌人掉落表范围校验：`coinMax >= coinMin`，且每个 `drops` 项满足 `maxCount >= minCount`。
   - 法器灵力弹药约束校验：当 `infiniteAmmo === false` 时，`maxReserveAmmo` 建议 `>= magazineSize`。
