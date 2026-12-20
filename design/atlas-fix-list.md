# 云境 v7.7.0 · 原著舆图修正建议清单（ATLAS_VERIFIED）

来源：design/atlas-audit.md 审计发现
提交者：林绘澄（art-director）
说明：本清单仅列出需要修正的条目、正确内容与优先级，**不自行修改舆图数据文件**，等主理人统一调度后执行。

优先级定义：P0 = 阻塞（方位/层级错误/孤儿数据），P1 = 产品决策（wangyou 跨世界点位是否保留）。

---

## F-01（P0）：douluodalu.js —— 圣魂村方位与坐标不符

| 字段 | 内容 |
|---|---|
| 世界 key | douluodalu |
| 文件 | `js/atlas-verified/douluodalu.js` |
| 错误条目 | `{n:"圣魂村",cat:"place",rg:"法斯诺行省",x:56,y:26,lv:4,d:5,where:"诺丁城南的小村，唐三出生与成长、唐昊隐居打铁之地，故事起点",c:"《斗罗大陆》圣魂村"}` |
| 错误点 | where 声称"诺丁城南"，但坐标 x:56<60（西）、y:26<30（北），实际位于诺丁城 `{x:60,y:30}` 的**西北** |
| 正确内容（方案 A，推荐） | 将 where 改为："诺丁城西北的小村，唐三出生与成长、唐昊隐居打铁之地，故事起点"（坐标保持 x:56,y:26 不变） |
| 正确内容（方案 B） | 将坐标调整至诺丁城南侧（x 接近 60、y>30，如 x:60,y:34），where 保持"诺丁城南"不变 |
| 优先级 | P0 |

---

## F-02（P0）：douluodalu.js —— 沙漠之地 / 杀戮之都 层级 lv 异常

| 字段 | 内容 |
|---|---|
| 世界 key | douluodalu |
| 文件 | `js/atlas-verified/douluodalu.js` |
| 错误条目 1 | `{n:"沙漠之地",cat:"region",rg:"天斗帝国",x:13,y:55,lv:0,d:3,where:"官方设定在天斗帝国西方……"}` |
| 错误点 1 | rg 明确属于天斗帝国下辖区域，但 lv=0（大陆/位面级）过高 |
| 正确内容 1 | lv 改为 1（区域级），如 `lv:1` |
| 错误条目 2 | `{n:"杀戮之都",cat:"region",rg:"中立险地",x:5,y:60,lv:0,d:5,where:"官方设定在天斗极西沙漠尽头，堕落魂师汇聚，不受两大帝国管辖"}` |
| 错误点 2 | 描述为区域性危险地，但 lv=0（大陆/位面级）过高 |
| 正确内容 2 | lv 改为 1（区域级），如 `lv:1` |
| 优先级 | P0 |

---

## F-03（P0）：daoguiyixian.js —— 龙门寨方位与坐标不符

| 字段 | 内容 |
|---|---|
| 世界 key | daoguiyixian |
| 文件 | `js/atlas-verified/daoguiyixian.js` |
| 错误条目 | `{n:"龙门寨",cat:"place",rg:"四齐",x:55,y:16,lv:3,d:3,where:"位于半月沟南方，元家水匪的大本营",c:"《道诡异仙》第72章《龙门寨》；起点官方作品设定·四齐"}` |
| 错误点 | where 声称"位于半月沟南方"，但坐标 x:55>54（略偏东）、y:16<18（北），实际位于半月沟 `{x:54,y:18}` 的**北侧/东北侧** |
| 正确内容（方案 A，推荐） | 将 where 改为："位于半月沟北侧（东北侧），元家水匪的大本营"（坐标保持 x:55,y:16 不变） |
| 正确内容（方案 B） | 将坐标调整至半月沟南侧（x 接近 54、y>18，如 x:54,y:20），where 保持"位于半月沟南方"不变 |
| 优先级 | P0 |

---

## F-04（P0）：孤儿 atlas jinzhanfashi.js —— world 归属断裂

| 字段 | 内容 |
|---|---|
| 世界 key | jinzhanfashi |
| 文件 | `js/atlas-verified/jinzhanfashi.js` |
| 错误条目 | 文件定义 `window.ATLAS_VERIFIED["jinzhanfashi"]`，name `近战法师`，但 `index.html` 与 `js/world-catalog.js` 中无对应 world（wangyou 下仅保留 `wangyou` 1 个 world） |
| 现状 | 内容已按 TSK-60/61 并入 `js/atlas-verified/wangyou.js` 的"近战法师·平行世界"分区，本文件为历史残留 |
| 正确内容 | 移除该文件；或经主理人统一调度后，将其舆图条目并入 wangyou.js 对应分区 |
| 优先级 | P0 |

---

## F-05（P0）：孤儿 atlas menglongguojiang.js —— world 归属断裂

| 字段 | 内容 |
|---|---|
| 世界 key | menglongguojiang |
| 文件 | `js/atlas-verified/menglongguojiang.js` |
| 错误条目 | 文件定义 `window.ATLAS_VERIFIED["menglongguojiang"]`，name `猛龙过江`，但 `index.html` 与 `js/world-catalog.js` 中无对应 world |
| 现状 | 内容已按 TSK-60/61 并入 `js/atlas-verified/wangyou.js` 的"猛龙过江·虚拟江湖"分区，本文件为历史残留 |
| 正确内容 | 移除该文件；或经主理人统一调度后，将其舆图条目并入 wangyou.js 对应分区 |
| 优先级 | P0 |

---

## D-01（P1）：wangyou.js —— 含近战法师/猛龙过江子点位（需主理人拍板）

| 字段 | 内容 |
|---|---|
| 世界 key | wangyou |
| 文件 | `js/atlas-verified/wangyou.js` |
| 现行条目 | 包含 `近战法师·平行世界`（x:24,y:32）、`猛龙过江·虚拟江湖`（x:78,y:32）及其子点位 |
| 问题 | 字面上属"跨世界点位出现在寰宇纪元舆图中" |
| 判定 | **非错误**。wangyou 定位为开放题材网游通用场景素材库，TSK-60/61 明确要求 wangyou 改为"六大区对应六本小说"，并入近战法师/猛龙过江入口 |
| 建议方案 | (A) 按产品意图保留当前写法；(B) 去名化，改为"六大区对应六部网游小说资料片"，不点名具体小说与主角 |
| 优先级 | P1（等主理人拍板后再执行） |

---

## 附录：已由其他审计覆盖、本清单不重复处理的事项

| 事项 | 来源 | 说明 |
|---|---|---|
| index.html canon 计数"30 界"→"31 界" | design/world-content-audit.md F-01 | 世界内容审计，非 atlas 舆图点位 |
| dazhuzai-config.js 与 wanxiangzhiwang-config.js 李洛血缘矛盾 | design/world-content-audit.md F-02 | 配置内容审计，非 atlas 舆图点位 |
| 孤儿 config jinzhanfashi-config.js / menglongguojiang-config.js | design/world-content-audit.md F-03/F-04 | 配置文件孤儿，与本清单 F-04/F-05 的 atlas 孤儿对应 |
| wangyou desc 点名其他世界主角 | design/world-content-audit.md D-01 | 与本清单 D-01 对应 |
