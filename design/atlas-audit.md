# 云境 v7.7.0 · 原著舆图点位审计报告（ATLAS_VERIFIED）

审计者：林绘澄（art-director / 美术与视觉表现指导）
审计版本：v7.7.0
审计范围：`js/atlas-verified/*.js` 全部 41 个舆图条目文件（含 39 个 lobby 世界 + 2 个孤儿文件 jinzhanfashi / menglongguojiang）
审计规则（来自主理人 handoff）：
1. 每个舆图点位必须有明确的 world 归属（即所属的 worldId/世界文件）。
2. 区域位置（rg）、坐标（x,y）、层级（lv 0-4、0 大陆/1 区域/2 地点/3 子区域/4 场景）须与原著设定一致。
3. 方位（where / x 西→东、y 北→南）须与原著设定一致。
4. 不同世界的舆图不得混用点位；孤立 atlas 文件（无对应 world）属 world 归属断裂。

---

## 一、统计概览

| 维度 | 数量 | 说明 |
|---|---|---|
| atlas-verified 文件总数 | 41 | `js/atlas-verified/*.js` |
| 归属 39 界 lobby 的世界文件 | 39 | 与 `index.html` / `world-catalog.js` 对齐 |
| 孤儿 atlas 文件（无对应 world） | 2 | `jinzhanfashi.js`、`menglongguojiang.js` |
| 舆图点位总计 | ~1,400 处 | 38 个世界 + 开放素材库 |
| 检查通过（PASS）世界 | 37 | 点位 world 归属、区域、层级、方位基本一致 |
| 检查失败（FAIL）世界 | 4 | douluodalu、daoguiyixian、jinzhanfashi、menglongguojiang |
| 交叉世界错置点位 | 3 条 | 详见二、详细发现 |

---

## 二、详细发现

### 发现 1（P0，FAIL）：douluodalu.js —— 圣魂村方位与坐标不符

| 字段 | 内容 |
|---|---|
| 世界 key | douluodalu（斗罗大陆） |
| 错误点位 | `圣魂村`：`{n:"圣魂村",cat:"place",rg:"法斯诺行省",x:56,y:26,lv:4,d:5,...}` |
| where 字段 | "诺丁城南的小村……" |
| 坐标对照 | 诺丁城 `{x:60,y:30}`；圣魂村 `{x:56,y:26}` |
| 方位判定 | x:56<60（西）、y:26<30（北）→ 实际为诺丁城**西北**，与 where 声称的"**南**"不符 |
| 修正建议 | 修改 where 为"诺丁城西北"（推荐），或调整坐标至诺丁城南侧（x 接近 60、y>30） |
| 优先级 | P0 |

### 发现 2（P0，FAIL）：douluodalu.js —— 沙漠之地 / 杀戮之都 层级（lv）异常

| 字段 | 内容 |
|---|---|
| 世界 key | douluodalu（斗罗大陆） |
| 错误点位 1 | `沙漠之地`：`{cat:"region",rg:"天斗帝国",x:13,y:55,lv:0,d:3}` |
| 层级问题 | rg 指明其属于天斗帝国的下辖区域，但 lv=0（大陆/位面级），应为 lv 1（区域）或 lv 2（地点） |
| 错误点位 2 | `杀戮之都`：`{cat:"region",rg:"中立险地",x:5,y:60,lv:0,d:5}` |
| 层级问题 | 描述为"天斗极西沙漠尽头……不受两大帝国管辖"的区域，lv=0（大陆/位面级）过高，建议 lv 1（区域） |
| 优先级 | P0 |

### 发现 3（P0，FAIL）：daoguiyixian.js —— 龙门寨方位与坐标不符

| 字段 | 内容 |
|---|---|
| 世界 key | daoguiyixian（道诡异仙） |
| 错误点位 | `龙门寨`：`{n:"龙门寨",cat:"place",rg:"四齐",x:55,y:16,lv:3,d:3,...}` |
| where 字段 | "位于半月沟南方，元家水匪的大本营" |
| 坐标对照 | 半月沟 `{x:54,y:18}`；龙门寨 `{x:55,y:16}` |
| 方位判定 | y:16<18 → 实际位于半月沟**北侧**（x:55>54 略偏东），与 where 声称的"**南方**"不符 |
| 修正建议 | 修改 where 为"半月沟北侧/东北侧"（推荐），或调整坐标至半月沟南侧（y>18） |
| 优先级 | P0 |

### 发现 4（P0，FAIL）：jinzhanfashi.js —— 孤儿 atlas 文件，world 归属断裂

| 字段 | 内容 |
|---|---|
| 文件 | `js/atlas-verified/jinzhanfashi.js` |
| key / name | `jinzhanfashi` / `近战法师` |
| 问题 | `index.html` 与 `js/world-catalog.js` 中无对应 world（wangyou 下仅保留 `wangyou` 1 个 world）；该 atlas 文件的舆图条目与世界对应关系断裂 |
| 现状 | 内容已按 TSK-60/61 并入 `js/atlas-verified/wangyou.js` 的"近战法师·平行世界"分区，本文件为历史残留 |
| 修正建议 | 移除该文件，或经主理人统一调度后将其条目并入 wangyou.js 对应分区 |
| 优先级 | P0 |

### 发现 5（P0，FAIL）：menglongguojiang.js —— 孤儿 atlas 文件，world 归属断裂

| 字段 | 内容 |
|---|---|
| 文件 | `js/atlas-verified/menglongguojiang.js` |
| key / name | `menglongguojiang` / `猛龙过江` |
| 问题 | 同上，无对应 world，舆图条目与世界对应关系断裂 |
| 现状 | 内容已按 TSK-60/61 并入 `js/atlas-verified/wangyou.js` 的"猛龙过江·虚拟江湖"分区，本文件为历史残留 |
| 修正建议 | 移除该文件，或经主理人统一调度后将其条目并入 wangyou.js 对应分区 |
| 优先级 | P0 |

### 发现 6（DECISION，非阻塞）：wangyou.js —— 含跨世界素材点位（产品意图所致）

| 字段 | 内容 |
|---|---|
| 世界 key | wangyou（寰宇纪元） |
| 涉及点位 | `近战法师·平行世界`（x:24,y:32）、`猛龙过江·虚拟江湖`（x:78,y:32）及其子点位 |
| 问题 | 字面上属"跨世界点位出现在寰宇纪元舆图中" |
| 判定 | **非错误**。wangyou 定位为"开放题材网游通用场景素材库"，其 note 已声明素材取自 MMORPG 通用结构与网游小说常见舞台母题，且 TSK-60/61 明确要求 wangyou 改为"六大区对应六本小说"，并入近战法师/猛龙过江入口 |
| 建议 | 保留当前写法；若主理人要求，去名化为"六大区对应六部网游小说资料片"（见 design/world-content-fix-list.md D-01） |
| 优先级 | P1（产品决策） |

---

## 三、逐世界审计表（分类汇总）

### 原著同人世界（31）

| # | world key | 世界名 | world 归属 | 区域位置 | 层级 lv | 方位 where | 跨世界混用 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 1 | shrouding | 遮天 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 2 | doupocangqiong | 斗破苍穹 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 3 | wanmeishijie | 完美世界 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 4 | douluodalu | 斗罗大陆 | ✓ | ✓ | ✗ | ✗ | 无 | FAIL |
| 5 | wudongqiankun | 武动乾坤 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 6 | dazhuzai | 大主宰 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 7 | yuanzun | 元尊 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 8 | wanxiangzhiwang | 万相之王 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 9 | dibao | 帝霸 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 10 | wulianfengdian | 武炼巅峰 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 11 | shengxu | 圣墟 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 12 | shengtang | 圣堂 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 13 | fanrenxiuxian | 凡人修仙传 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 14 | xianni | 仙逆 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 15 | jianlai | 剑来 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 16 | guzhenren | 蛊真人 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 17 | xuanjianxianzu | 玄鉴仙族 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 18 | quanzhigaoshou | 全职高手 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 19 | zhongshengdushi | 重生之都市修仙 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 20 | longzu | 龙族 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 21 | quanzhifashi | 全职法师 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 22 | ditandali | 开局地摊卖大力 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 23 | zhanhen | 我在精神病院学斩神 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 24 | daoguiyixian | 道诡异仙 | ✓ | ✓ | ✓ | ✗ | 无 | FAIL |
| 25 | lunhuileyuan | 轮回乐园 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 26 | shenmifusu | 神秘复苏 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 27 | guimi | 诡秘之主 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 28 | quanqiubingfeng | 全球冰封 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 29 | swallowedstar | 吞噬星空 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 30 | chaoshenxueyuan | 超神学院 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |
| 31 | limingzhijian | 黎明之剑 | ✓ | ✓ | ✓ | ✓ | 无 | PASS |

### 真实地球世界（1）

| # | world key | 世界名 | world 归属 | 区域位置 | 层级 lv | 方位 where | 跨世界混用 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 32 | earth | 地球开放世界 | ✓ | ✓（真实经纬投影） | ✓ | ✓ | 无 | PASS |

### 自由创作世界（6）

| # | world key | 世界名 | world 归属 | 区域位置 | 层级 lv | 方位 where | 跨世界混用 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 33 | mystery | 悬疑推理 | ✓ | ✓（类型通用） | ✓ | ✓ | 无 | PASS |
| 34 | scifi | 科幻未来 | ✓ | ✓（类型通用） | ✓ | ✓ | 无 | PASS |
| 35 | wuxia | 武侠仙侠 | ✓ | ✓（真实原型映射） | ✓ | ✓ | 无 | PASS |
| 36 | cthulhu | 克苏鲁恐怖 | ✓ | ✓（类型通用） | ✓ | ✓ | 无 | PASS |
| 37 | free | 自由创作 | ✓ | ✓（万能模板） | ✓ | ✓ | 无 | PASS |
| 38 | freeworld | 自由世界 | ✓ | ✓（万能模板） | ✓ | ✓ | 无 | PASS |

### 网游大世界（1）

| # | world key | 世界名 | world 归属 | 区域位置 | 层级 lv | 方位 where | 跨世界混用 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 39 | wangyou | 寰宇纪元 | ✓（开放素材库） | ✓（模板摆位） | ✓ | ✓（按推定标注） | 近战法师/猛龙过江子点位（产品意图） | FAIL（字面）/ DECISION（产品意图） |

### 孤儿 atlas 文件（无对应 world）

| # | 文件 | key | 世界名 | world 归属 | 结论 |
|---|---|---|---|---|---|
| 40 | jinzhanfashi.js | jinzhanfashi | 近战法师 | ✗ 无对应 world | FAIL |
| 41 | menglongguojiang.js | menglongguojiang | 猛龙过江 | ✗ 无对应 world | FAIL |

---

## 四、结论

39 个 lobby 世界中，37 个世界的舆图点位 world 归属、区域位置、层级、方位与原著设定一致（PASS）；4 个世界/文件存在问题（FAIL）：

1. **douluodalu**：圣魂村方位与坐标不符（声称诺丁城南，实际西北）；沙漠之地、杀戮之都层级 lv=0 与其区域归属不符。
2. **daoguiyixian**：龙门寨方位与坐标不符（声称半月沟南方，实际北侧）。
3. **jinzhanfashi.js / menglongguojiang.js**：孤儿 atlas 文件，无对应 world，world 归属断裂。
4. **wangyou**：包含近战法师/猛龙过江子点位，属 TSK-60/61 产品意图所致，非错误，等主理人拍板是否去名化。

以上发现**不应由美术指导自行修改舆图数据文件**，建议主理人统一调度后执行修正；具体修正内容见 `design/atlas-fix-list.md`。
