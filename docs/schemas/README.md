# 数据契约与校验规范（`docs/schemas/`）

> 本目录存放 `rouge_game` 1.0.0 的**冻结版 JSON Schema（Draft 2020-12）**，由小猪维护。  
> 所有位于 `data/` 目录的游戏配置表（由小刘编写）与引擎数据加载器（由小陈编写）均须严格遵守本目录中的 Schema 定义。

---

## 一、Schema 清单与对应 `data/` 目录约定

| Schema 文件 | 校验目标目录（`data/`） | 文件命名约定 | 说明 |
| :--- | :--- | :--- | :--- |
| [character.schema.json](character.schema.json) | `data/characters/` | `char_<name>.json` | 可玩角色属性、翻滚两阶段时长与初始配置 |
| [weapon.schema.json](weapon.schema.json) | `data/weapons/` | `wpn_<name>.json` | 武器品质/形态、握持与枪口锚点、弹药/换弹与震屏 |
| [projectile.schema.json](projectile.schema.json) | `data/projectiles/` | `proj_<name>.json` | 子弹阵营、速度/半径/穿透/反弹及双层高亮配色 |
| [enemy.schema.json](enemy.schema.json) | `data/enemies/` | `enemy_<name>.json` / `boss_<name>.json` | 常规怪与 Boss 生态位、预警时长、招式序列与掉落表 |
| [item.schema.json](item.schema.json) | `data/items/` | `item_<name>.json` | 主动道具、被动遗物、拾取物、属性修改器与羁绊标签 |
| [room-template.schema.json](room-template.schema.json) | `data/rooms/` | `room_<type>_<name>.json` | `24px` 瓦片网格房间模板、门位、木桌/机关与刷怪波次 |
| [sprite-manifest.schema.json](sprite-manifest.schema.json) | `data/sprites/` | `spr_<name>.json` | `24px` 网格精灵图裁剪、锚点、动作序列与几何占位回退 |

> **单文件单实体原则**：推荐每个 JSON 文件定义单个实体对象，且文件名（不含 `.json` 后缀）与文件内部的 `id` 字段保持完全一致（例如 `data/weapons/wpn_service_pistol.json` 内的 `"id"` 必须为 `"wpn_service_pistol"`），便于按需加载、Git 差分审查与错误定位。

---

## 二、ID 与字段命名规范

1. **ID 统一采用全小写 `snake_case` + 类型前缀**：
   - 角色：`char_*`（示例：`char_veteran_marine`）
   - 武器：`wpn_*`（示例：`wpn_service_pistol`、`wpn_double_shotgun`、`wpn_rail_sniper`）
   - 子弹：`proj_*`（示例：`proj_player_pistol`、`proj_enemy_orb`）
   - 常规怪 / Boss：`enemy_*` / `boss_*`（示例：`enemy_bullet_kin`、`boss_iron_warden`）
   - 道具 / 拾取物 / 遗物：`item_*`（示例：`item_ammo_drop`、`item_master_round_1`）
   - 房间模板：`room_*`（示例：`room_start_01`、`room_combat_tables_01`）
   - 精灵清单：`spr_*`（示例：`spr_char_veteran_marine`、`spr_wpn_service_pistol`）
2. **字段单位显式化**：
   - 时间统一使用毫秒（`*Ms`，如 `reloadMs`、`telegraphMs`、`invulnerableMs`）。
   - 空间尺寸统一使用像素（`*Px`，如 `widthPx`、`radiusPx`、`tileSizePx`）或瓦片格（`*Tiles`）。
   - 速度统一使用像素/秒（`*PxPerSec`），角度统一使用度数（`*Deg`）。
   - 颜色统一使用 6 位十六进制字符串（`^#[0-9A-Fa-f]{6}$`）。

---

## 三、Schema 版本与变更冻结策略

- **当前冻结版本**：`schemaVersion: "1.0.0"`（所有配置 JSON 必填且须为 `"1.0.0"`）。
- **变更规则**：
  - 在 P0→P2 垂直切片期间，禁止对必填字段执行破坏性改名或删除；
  - 若业务确需新增可选配置项，由需求方提给小猪评估后统一升级 Schema（带合理 `default` 值），并同步通知小陈与小刘；
  - 所有 Schema 对象默认开启 `"additionalProperties": false`，防止拼写错误字段静默失效。

---

## 四、校验规则（Engine-Dev `ENG-01` 落地标准）

小陈在 `npm run validate:data`（及 Vitest 数据测试套件）中须实现两级校验：

1. **结构校验（JSON Schema Draft 2020-12）**：
   - 使用支持 Draft 2020-12 的校验器（如 `ajv/dist/2020`）对 `data/` 下全部 JSON 按对应 Schema 逐一校验。
2. **交叉引用与几何一致性校验**：
   - 文件名与内部 `id` 一致性，且全库无重复 `id`。
   - 外键引用存在性：`spriteId` 须指向已存在的 `spr_*`、`projectileId` 须指向 `proj_*`、`primaryWeaponId`/`secondaryWeaponId` 须指向 `wpn_*`、`enemyId`/`summonEnemyId` 须指向 `enemy_*`/`boss_*`、`itemId`/`flawlessBossDropItemId` 须指向 `item_*`。
   - 房间模板几何校验：`grid.length === heightTiles`，且每一行 `row.length === widthTiles`；所有 `doors`、`props`、`waves[].spawns` 的 `(tileX, tileY)` 坐标均处于 `[0, widthTiles - 1] × [0, heightTiles - 1]` 合法范围内。
   - 敌人掉落表范围校验：`coinMax >= coinMin`，且每个 `drops` 项满足 `maxCount >= minCount`。
   - 武器弹药约束校验：当 `infiniteAmmo === false` 时，`maxReserveAmmo` 建议 `>= magazineSize`。
