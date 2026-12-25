# P3-A 架构与移动端扩展契约（`docs/p3-contract.md` · v1.2 冻结版）

> 本文档在 `milestone/p1-p2-floor1`（`8e869ba`）单层秘境垂直切片基线上，正式冻结 `rouge_game` 1.0.0 **P3-A（内容扩充、局外洞府、古风音画与移动端横屏触控适配）**阶段的全部实体 ID、地形元素交互、局外存档协议、Web Audio 事件映射、移动端 H5/PWA 响应式契约与严格并行目录边界。
>
> **向后兼容原则**：所有 P3 扩展均以增量契约形式落地（`src/ui/contract.ts` v1.2 可选字段/回调 + `docs/schemas/` 新增 2 份 v1.2.0 Schema），不破坏任何既有 v1.1.0 数据配置与 P1/P2 单测。

---

## 一、4 位完整五行灵根修士角色契约（`data/characters/`）

P3-A 将可选修士由 1 名扩充至完整的 **4 位五行流派修士**（与 `docs/schemas/character.schema.json` v1.1.0 100% 兼容）：

| 角色 ID | 展示名称与宗门称号 | 先天灵根（主 / 副） | 气血与护体罡气基线 | 初始构筑与机制定位 | 解锁方式 |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `char_metal_sword` | **金灵根·剑修**<br>（青锋剑宗传人） | `metal` / `none` | 6 半格气血（3 满心）<br>1 层护体罡气 | **均衡金系压制**：本命无限法器 `wpn_qingfeng_sword`（青锋灵剑），主动 `item_sword_ward`（护身剑罡），被动 `item_metal_sword_heart`（调息提速、散布缩减、金系破盾强化）。 | 默认解锁 |
| `char_fire_talisman` | **火灵根·符修**<br>（离火符宗传人） | `fire` / `none` | 6 半格气血（3 满心）<br>0 层护体罡气 | **高爆火符与反应流**：高火系伤害与双元素反应增伤（焚林/熔岩核心），初始无限火系灵符法器（`talisman` 形态），主动炎爆/聚火增伤法宝，被动强化火印记与反应范围。 | 默认解锁或洞府道源解锁（由 `meta-unlocks.json` 配置） |
| `char_wood_water_wanderer` | **木水灵根·御灵散修**<br>（青莲散修） | `wood` / `water` | 6 半格气血（3 满心）<br>0 层护体罡气 | **双灵根控场与续航流**：自带双灵根亲和（木+水），高移速与更长身法翻滚无敌帧，擅长高频触发「灵泽」定身回血与「寒锋/焚林」联动；初始木/水系无限灵器 + 主动控场/灵泉法宝 + 被动反应强化。 | 洞府道源解锁 |
| `char_earth_golemancer` | **土灵根·阵傀师**<br>（厚土玄宗传人） | `earth` / `none` | **`armorOnly: true`**<br>0 气血 / 6 层护体罡气 | **纯罡气重甲破阵流**：以护体罡气完全替代气血（每层碎罡自动触发清弹保护，罡气归零即陨落，严格复用 P1 已验证的 `armorOnly` 边界）；初始土系阵盘/法钟法器，主动重铸护体罡气/震荡清弹，被动强化土系「镇岳」罡气再生与破盾。 | 洞府道源解锁 |

> **选角快照契约**：洞府阶段（`gamePhase === "hub"`）由引擎汇总 `data/characters/*.json` 与存档解锁态，构建 `HubCharacterOption[]` 推送至 UI。

---

## 二、4 类新常规妖傀 ID 与完整 7 类生态位（`data/enemies/`）

在既有 3 类常规妖傀（`enemy_wood_puppet` `grunt`、`enemy_flame_cultivator` `shotgunner`、`enemy_earth_sniper_golem` `sniper`）基础上，P3-A 补齐剩余 **4 类常规生态位**（全部遵循既有 `enemy.schema.json` v1.1.0 `role` 枚举）：

| 妖傀 ID | 生态位 (`role`) | 建议五行与护盾 | 核心行为与招式模式 (`attackPatterns`) | 实战博弈定位 |
| :--- | :---: | :---: | :--- | :--- |
| `enemy_charger_bomber` | `charger` | `fire`（无盾或低血高移速） | 预警闪光（`telegraphMs: 550~700`）后向修士高速 `dash_charge` 冲锋；陨落时触发 `deathProjectile` 亡语 8 向环形爆弹。 | 打破原地站桩，迫使玩家斜向身法翻滚、利用石案拦截或击退推入深渊。 |
| `enemy_formation_controller` | `controller` | `water` 或 `wood`（可选轻型护盾） | 周期性在修士走位路径施放 `hazard_zone` 地面预警阵法（`telegraphStyle: "ground_marker"`），配合慢速封路弹幕。 | 区域封锁与阵地压缩，考验走位路径规划与灵潭/灵油地形应对。 |
| `enemy_spirit_summoner` | `support` | `wood` 或 `metal`（携带五行护盾 `elementalShield`） | 保持较远 `preferredRangePx` 游走，施放 `summon` 招式召唤轻量小傀（如 `enemy_wood_puppet`，受房间上限钳位）并辅以自保弹幕。 | 强制玩家优先切换克制法器破盾击杀后排，防止场上妖傀滚雪球。 |
| `enemy_chest_mimic` | `mimic` | `earth` 或 `metal`（可选护盾） | 伪装为藏宝匣形态（静置休眠，受法器攻击或修士贴近交互时暴起显形进入战斗），交替使用 `fan_spread` 与 `dash_charge`；击杀高概率掉落灵石/符钥/法宝。 | 藏宝探索风险与收益博弈；玩家可用普通剑气轻点宝箱试探真伪。 |

---

## 三、秘境地形与元素交互规则（全量 6 大机关）

所有地形编码与道具类型严格沿用 `docs/schemas/room-template.schema.json` v1.1.0（字符编码 `P / ^ / O / W / T` 与 `props[].propType`），P3-A 要求引擎在 `src/world/` 与 `src/systems/` 中实现确定性 60Hz 全量交互：

| 地形 / 机关 | 网格 / Prop 标识 | 常规物理与伤害效果 | 五行元素联动与特殊交互规则 |
| :--- | :---: | :--- | :--- |
| **爆裂丹炉** | `alchemy_furnace` | 阻挡移动与弹幕；耐久归零时延迟 `0~120ms` 引爆，对半径 `64~72px` 内妖傀与修士造成范围火焰伤害（附带震屏与微顿帧），摧毁波及范围内的石案。 | 被 `fire` 弹幕命中时立即提前引爆（1 击即爆）；爆炸为范围内目标附着 `fire` 印记，并**瞬间点燃**波及范围内的灵油（`spirit_oil`）与毒瘴（`poison_mist`）。 |
| **灵油** | `'O'` / `spirit_oil` | 地面覆油区域，未点燃时仅产生轻量视觉纹理（可选轻微粘滞减速）。 | **灵油 + 火**：任意 `fire` 属性弹幕掠过/命中、爆裂丹炉爆炸或「焚林/熔岩」反应落点处于灵油区时，**整片相连灵油瞬间点燃**为燃烧火海（持续 `4000~5000ms`，每 `500ms` 对站立单位造成火焰伤害并附着 `fire` 印记）；`water` 弹幕可浇灭火焰并留下潮湿态。 |
| **灵潭** | `'W'` / `spirit_pool` | 涉水区域，站立单位持续附着 `water` 印记（并浇灭其身上的灼烧/点燃态）。 | **灵潭 + 水/金**：当 `metal`（金系剑气/寒锋传导）或高能 `water` 弹幕命中灵潭内单位或水面时，沿整片相连灵潭触发**寒锋电导/冰霜连锁**，对潭内全部敌方目标造成传导伤害与短暂减速（`slowMultiplier`），若目标原有火/木印记则正常进入反应管线。 |
| **毒瘴** | `'T'` / `poison_mist` | 区域内滞留单位每 tick 累积毒瘴条，叠满后持续造成中毒伤害（翻滚无敌帧可减缓/规避瞬间判定）。 | **毒瘴 + 火 / 破阵符**：被 `fire` 属性弹幕或丹炉火焰触发时产生一次**毒瘴爆燃**（一次性范围火焰伤害并清空该片毒瘴 `6000ms`）；释放破阵符（`Q`）可临时吹散周边毒瘴。 |
| **虚空深渊** | `'P'` / `abyss` | 修士步行踏入扣 1 半格气血（或 1 层罡气），并瞬间回弹至最近安全青石地板；**翻滚前半段 `isAirborne === true` 可凌空无伤飞跃**。 | **深渊推落秒杀**：常规非飞行妖傀被高击退弹幕、破阵符冲击波或「镇岳」反应推入深渊格且中心越过边缘阈值时，**直接坠落秒杀**（播放坠落缩放消散特效，不触发亡语贴脸伤）；镇殿 Boss（`isBoss: true`）免疫深渊推落。 |
| **阵刺** | `'^'` / `spike_array` | 常驻或周期伸缩阵刺，单位步行踏入触发接触伤害并给予短暂受击无敌帧。 | 修士翻滚前半段 `isAirborne === true` 可无伤掠过；阵刺对常规地上妖傀亦可造成低频地形伤害（防止怪物卡位占便宜）。 |

---

## 四、法宝羁绊（Synergy）与心魔煞气（Curse）协议

1. **法宝羁绊（`data/synergies.json` ← `docs/schemas/synergy.schema.json` v1.2.0）**：
   - 引擎在获取/切换/变更法器与法宝时重算激活列表：同时满足 `requiredWeaponIds`、`requiredItemIds` 与 `requiredTags`（达到 `minMatchingTags`）的羁绊自动激活，汇总其 `effects`（伤害倍率、攻速、换弹加速、穿透 `+1`、额外附着五行印记、主动技冷却缩减、清弹增强等）并推送只读 `SynergyBadgeSnapshot[]` 至 `HudStateSnapshot.activeSynergies`。
   - 首次激活某条羁绊时，通过 `bannerText` 弹出短时古风横幅（如 `「法宝羁绊激活 · 冰锋剑意」`）。
2. **心魔煞气（`curseLevel`）**：
   - 来源于高风险法宝/羁绊的 `curseDelta`（可正可负）或特殊祭坛高收益交易，最低钳位为 `0`。
   - 随着 `curseLevel` 升高，新生成的试炼房按确定性 Seed 概率出现「煞化妖傀」（更高血量与灵石掉落）；`curseLevel` 通过 `HudStateSnapshot.curseLevel` 同步至 HUD。

---

## 五、宗门洞府局外成长与 `localStorage` 存档协议

### 5.1 存储键与数据结构（冻结键名：`rouge_game_meta_v1`）

- **`localStorage` Key**：**`rouge_game_meta_v1`**（全局唯一冻结，不可随意更名）。
- **序列化结构（JSON）**：
  ```ts
  export interface MetaSaveDataV1 {
    version: 1;
    daoEssence: number;            // 当前持有道源（非负整数）
    unlockedIds: string[];         // 已解锁的 meta_* 条目 ID 列表
    selectedCharacterId: string;   // 上次选中的修士 ID（默认 "char_metal_sword"）
    totalRuns: number;             // 累计踏入秘境次数
    bestFloor: number;             // 历史最高抵达/通关层数
    audioMuted: boolean;           // 全局静音偏好
    autoAimEnabled: boolean;       // 移动端辅助锁敌偏好（默认 true）
  }
  ```
- **容错与无头测试兼容**：
  - 引擎读写 `rouge_game_meta_v1` 时必须包装 `try/catch` 与字段类型校验；若遇到无 `window.localStorage`（Node Vitest 环境）、隐私模式配额异常或 JSON 损坏，自动安全回退为内存默认存档（使用 `data/meta-unlocks.json` 的 `startingDaoEssence` 与 `defaultUnlocked === true` 条目），严禁抛异常阻塞启动。
- **道源结算与洞府解锁闭环**：
  - 击败镇殿 Boss 按 `bossDropEssence` 发放道源（若 `flawlessBoss === true` 额外叠加 `flawlessBossBonusEssence`）；清理普通试炼房可按 `roomClearEssence` 累计少量道源。
  - 结算页点击「返回洞府」（`onReturnToHub`）或重开时，立即将本局道源与战绩持久化至 `rouge_game_meta_v1`。
  - 在 `gamePhase === "hub"` 中调用 `onPurchaseMetaUnlock(unlockId)` 时，引擎校验未解锁且 `daoEssence >= cost`，扣除道源、追加 `unlockId` 到 `unlockedIds` 并写盘；解锁的 `weapon`/`item` 加入秘境宝箱与坊市掉落池，`character` 立即可选，`blessing` 在每局开局自动生效。

---

## 六、Web Audio 像素修仙 SFX / BGM 事件映射与静音契约

1. **零外链程序化音频架构**：
   - 由引擎在 `src/engine/audio/` 实现纯 Web Audio API 8-bit/16-bit 古风五声音阶合成器（C/D/E/G/A 宫商角徵羽），不依赖外部 MP3/OGG 音频文件，确保打包体积极小且离线 PWA 秒开。
   - 在无 `AudioContext` 的 Node 测试环境中自动降级为无副作用 `NullAudioManager`。
2. **标准事件映射表**：

| 音频事件 ID | 触发时机 | 建议古风像素音色特征 |
| :--- | :--- | :--- |
| `sfx_sword_cast` | 金系飞剑/常规法器施放 | 高频清脆剑鸣短脉冲（五声高音滑音） |
| `sfx_fire_fan` | 火系灵扇/符箓施放 | 噪声滤波爆燃扫频 |
| `sfx_water_staff` | 水系法杖/冰霜穿透施放 | 清冷三角波共鸣音 |
| `sfx_reload` | 调息换弹开始 / 完成 | 低沉吐纳气流声 → 完成清脆玉磬叮声 |
| `sfx_dodge_roll` | 身法翻滚启动 | 短促轻功掠风扫频 |
| `sfx_blank_pulse` | 破阵符清弹 / 碎罡清弹 | 低频钟鸣震波 + 高频清弹泛音 |
| `sfx_table_flip` | 掀翻石案 / 符屏 | 厚重青石撞击低频噪声 |
| `sfx_hit_enemy` | 弹幕命中妖傀（相克音高上扬） | 短促打击点击音（相克叠加金石泛音） |
| `sfx_shield_break` | 五行护盾击破 | 琉璃碎裂和弦 + 低频重击 |
| `sfx_element_reaction` | 双元素反应爆发（焚林/寒锋/熔岩/灵泽/镇岳） | 对应五行和弦爆发音 |
| `sfx_player_hurt` | 修士受伤扣血/碎罡 | 闷钝预警低音 |
| `sfx_pickup` | 拾取灵石/符钥/丹药/法宝 | 五声上行琶音（宫→商→角） |
| `sfx_chest_open` | 开启法器匣/法宝匣或触发羁绊 | 古筝/玉磬五声喜悦琶音 |
| `sfx_boss_roar` | 进入镇殿 Boss 房或 Boss 转阶段 | 深沉古钟 + 妖兽低吼滤波 |
| `sfx_victory` / `sfx_gameover` | 秘境通关 / 道消身陨 | 升调古风凯旋乐句 / 下行哀婉余韵 |
| `sfx_ui_click` | 洞府选角/解锁/切宝/开关点击 | 轻量木鱼/玉片清响 |
| `bgm_hub` / `bgm_dungeon` / `bgm_boss` | 洞府 / 秘境探索战斗 / Boss 战循环背景乐 | 低占用步进音序器五声音阶循环（自动随阶段交叉切换） |

3. **移动端首次触控解锁与静音契约**：
   - iOS Safari 与 Android Chrome 均限制自动播放：引擎须在全局监听首次用户手势（`pointerdown` / `touchstart` / `keydown`，`once: true`）主动创建或调用 `audioCtx.resume()` 解锁音频管线。
   - 静音状态由引擎单一维护，通过 `UiCallbacks.onToggleMute` 切换、同步至 `HudStateSnapshot.audioMuted`，并持久化到 `rouge_game_meta_v1.audioMuted`。

---

## 七、移动端 H5 + PWA 与横屏响应式架构契约（P3 重点转型）

### 7.1 H5 + PWA 视口与防误触基线
- **`index.html` 与 `manifest.webmanifest`**：
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />`
  - 配置 `<meta name="apple-mobile-web-app-capable" content="yes" />`、`<meta name="mobile-web-app-capable" content="yes" />`、`theme-color` 与 `manifest.webmanifest`（`display: "standalone"`、`orientation: "landscape"`）。
- **防误触与防页面回弹**：
  - `html, body, #game-canvas, #ui-root` 强制 `touch-action: none`、`overscroll-behavior: none`、`-webkit-user-select: none`、`-webkit-touch-callout: none`，彻底禁用双指缩放、下拉刷新、长按选字与系统菜单。
- **刘海屏/挖孔屏安全区避让**：
  - 全量 HUD、洞府界面与双摇杆容器均通过 CSS `env(safe-area-inset-top)` / `env(safe-area-inset-right)` / `env(safe-area-inset-bottom)` / `env(safe-area-inset-left)` 自动留出安全边距。
- **横屏锁定与真机/原生打包兼容**：
  - 当视口处于竖屏（`portrait` / `innerHeight > innerWidth`）时，UI 展示古风旋转横屏遮罩（「请横置灵镜 · 畅游五行秘境」），避免纵横比畸变与触控区域重叠。
  - **渲染 DPR 限频与缩放**：Canvas 维持逻辑分辨率 `576×384`（`3:2` 横屏基准）与 `imageSmoothingEnabled = false`；视口自适应铺满横屏空间（桌面整数缩放优先，移动端等比最大填充），渲染缓冲 DPR 严格钳位 **`Math.min(window.devicePixelRatio || 1, 2)`**，确保中低端手机稳定 60fps。
  - **联调与原生封装预留**：Vite 开发脚本支持 `vite --host 0.0.0.0` 供同 Wi-Fi 手机真机扫码/IP 联调；全部 `data/`、`assets/` 与 `manifest` 请求严格基于 `import.meta.env.BASE_URL` 相对路径，天然兼容后续 Capacitor 原生 iOS/Android 封装。

### 7.2 双端输入融合与辅助锁敌协议
- **桌面键鼠与移动端触控无缝并存**：
  - 引擎自动检测粗指针/触控能力（`matchMedia("(pointer: coarse)")` 或 `navigator.maxTouchPoints > 0`），亦支持运行期检测到首次触控自动置 `isTouchLayout = true`（或在桌面通过 URL 参数 `?touch=1` 预览调试）。
- **虚拟双摇杆与技能键语义（对应 `src/ui/contract.ts` v1.2）**：
  - **左摇杆（`onTouchMove(vec)`）**：支持左侧半屏浮现式或左下角固定摇杆，输出归一化向量 `vec = { x, y } ∈ [-1, 1]`，与键盘 `WASD` 融合（有触控移动向量时优先或取非零输入）。
  - **右摇杆（`onTouchAim(vec, firing)`）**：支持右下角瞄准发射摇杆，拖动即瞄准并持续发射；**智能辅助锁敌**：当 `firing === true` 且 `Math.hypot(vec.x, vec.y) < 0.05`（玩家直接按住发射区未推方向）且 `autoAimEnabled === true` 时，引擎自动锁定当前房间最近存活敌方目标计算瞄准角（无存活敌人时沿当前角色朝向发射）。
  - **多点触控 `pointerId` 严格隔离**：UI 侧每个摇杆与按钮独立记录激活的 `pointerId` 并使用 `setPointerCapture`，确保左手移动 + 右手瞄准射击 + 拇指点按翻滚/破阵符零串指，且在 `pointerup` / `pointercancel` / `lostpointercapture` 时可靠复位向量。
  - **右侧拇指弧形技能键（`onTouchAction(action)`）**：围绕右摇杆呈弧形排布 `dodge`（身法翻滚）、`blank`（破阵符）、`interact`（动态高亮互动键，读取 `nearbyInteractable` 显示文案与灵石价格）、`active_item`（主动法宝，同步冷却进度）、`reload`（调息换弹）、`cycle_weapon`（快速切宝）。

---

## 八、严格目录所有权与 P3-A 并行开发边界

| 成员角色 | 独占可修改目录 / 文件 | 禁止触碰目录 | P3-A 核心职责（含移动端分工） |
| :--- | :--- | :--- | :--- |
| **小猪（Lead）** | `docs/p3-contract.md`<br>`docs/ui-contract.md`<br>`docs/milestones.md`<br>`docs/schemas/`<br>`src/ui/contract.ts` | 业务实现与美术资产 | 契约冻结、Schema 定义、跨端集成验收与里程碑打标 |
| **小陈（Engine-Dev）** | `index.html`、`manifest.webmanifest`（及 `public/`）、`package.json`、`vite.config.ts`<br>`scripts/`<br>`src/engine/`<br>`src/systems/`<br>`src/world/`<br>`src/main.ts`<br>`tests/` | **`src/ui/*`**（含 `contract.ts`）<br>`assets/`<br>`data/`<br>`docs/art-spec.md` | **ENG-05**：`scripts/data-validator.ts` 补齐 `synergy` / `meta-unlock` 单例映射与交叉引用校验 + 运行时数据加载升级；4 角色差异化、4 类新妖傀 AI、6 大地形元素交互、羁绊与心魔煞气引擎。<br>**ENG-06**：洞府状态机与 `rouge_game_meta_v1` 存档；Web Audio 古风 SFX/BGM 与移动端首次触控解锁；**移动端 H5+PWA（`index.html` viewport/PWA + `manifest.webmanifest`）、双端输入融合（`onTouchMove`/`onTouchAim`/`onTouchAction` + 智能自动锁敌 + `nearbyInteractable` 探测）、横屏响应式 Canvas 缩放与 DPR `<= 2` 限频**。 |
| **小刘（Content-Art-Dev）** | `src/ui/*`（**严禁改动 `src/ui/contract.ts`**）<br>`assets/`<br>`data/`<br>`docs/art-spec.md` | **`src/ui/contract.ts`**<br>`scripts/`<br>`src/engine/`、`src/systems/`、`src/world/`、`src/main.ts`<br>`tests/` | **ART-05**：补齐 3 位新修士、4 类新妖傀、新法器/法宝/地形像素资产与配置表，产出符合 v1.2.0 Schema 的 `data/synergies.json` 与 `data/meta-unlocks.json`，更新 `docs/art-spec.md`。<br>**UI-02**：洞府选角与道源解锁界面（`'hub'` 阶段）、羁绊徽标/心魔/静音/自动锁敌控件；**移动端虚拟双摇杆（`pointerId` 隔离防串指）、右侧拇指弧形技能键（含高亮互动键）、竖屏旋转横屏遮罩与安全区紧致响应式 HUD**。 |
