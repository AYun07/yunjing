# 云境 v7.7.0 · 世界内容修改建议清单

来源：design/world-content-audit.md 审计发现
提交者：文策渊（design-strategist）
说明：本清单仅列出需要修改的条目、正确内容与优先级，**不自行修改数据文件**，等主理人统一调度后执行。

优先级定义：P0 = 阻塞（计数错误/跨世界矛盾/孤儿数据），P1 = 产品决策（wangyou desc 保留或去名化），P3 = 文档注释瑕疵。

---

## F-01（P0）：index.html canon 分类头部计数错误

| 字段 | 内容 |
|---|---|
| 世界 key | canon（原著同人世界分类头部，非单个 world） |
| 错误条目 | `index.html` 行 104：`<span class="wc-count">30 界</span>` |
| 正确内容 | 改为 `<span class="wc-count">31 界</span>`（实测 12+5+6+4+1+2+1 = 31，与 world-catalog.js canon.total:31 及 section-title"原著同人 31"一致） |
| 优先级 | P0 |

---

## F-02（P0）：dazhuzai-config.js 对《万相之王》主角血缘误植

| 字段 | 内容 |
|---|---|
| 世界 key | dazhuzai |
| 错误条目 | `configs/dazhuzai-config.js`【原著骨架速查表·补全】第七节："5. 牧尘之子李洛为《万相之王》主角（神州大陆世界共主），承接大千世界后续传奇。" |
| 正确内容 | 删除该条或修正为：牧尘、洛璃为《大主宰》同宇宙前代守护者，与《万相之王》主角李洛无血缘关系；李洛为李太玄（阳玄侯、李天王一脉）与澹台岚（岚侯）之子、李惊蛰之孙（以 configs/wanxiangzhiwang-config.js 第七节【硬性事实修正·忠于原著】为准，严禁写作"李洛是牧尘之子"）。 |
| 优先级 | P0 |

---

## F-03（P0）：孤儿 config jinzhanfashi-config.js

| 字段 | 内容 |
|---|---|
| 世界 key | jinzhanfashi（近战法师） |
| 错误条目 | `configs/jinzhanfashi-config.js`：genreKey `jinzhanfashi`，genreName `近战法师`，但在 index.html 与 `js/world-catalog.js` 中无对应 world（wangyou 下仅保留 `wangyou` 1 个 world） |
| 正确内容 | 按 TSK-60/61，近战法师内容已并入 wangyou-config.js 第 4 分区（云端城/近战法师·顾飞）。建议：移除本孤儿 config 文件，或经主理人统一调度后再删除。 |
| 优先级 | P0 |

---

## F-04（P0）：孤儿 config menglongguojiang-config.js

| 字段 | 内容 |
|---|---|
| 世界 key | menglongguojiang（猛龙过江） |
| 错误条目 | `configs/menglongguojiang-config.js`：genreKey `menglongguojiang`，genreName `猛龙过江`，但在 index.html 与 `js/world-catalog.js` 中无对应 world |
| 正确内容 | 猛龙过江内容已并入 wangyou-config.js 第 5 分区（盘古城/猛龙过江·王钟）。建议：移除本孤儿 config 文件，或经主理人统一调度后再删除。 |
| 优先级 | P0 |

---

## F-05（P0）：孤儿 atlas jinzhanfashi.js

| 字段 | 内容 |
|---|---|
| 世界 key | jinzhanfashi |
| 错误条目 | `js/atlas-verified/jinzhanfashi.js`：key `jinzhanfashi`，name `近战法师`，无对应 world |
| 正确内容 | 移除该文件，或将其舆图条目并入 `js/atlas-verified/wangyou.js` 的云端城分区。 |
| 优先级 | P0 |

---

## F-06（P0）：孤儿 atlas menglongguojiang.js

| 字段 | 内容 |
|---|---|
| 世界 key | menglongguojiang |
| 错误条目 | `js/atlas-verified/menglongguojiang.js`：key `menglongguojiang`，name `猛龙过江`，无对应 world |
| 正确内容 | 移除该文件，或将其舆图条目并入 `js/atlas-verified/wangyou.js` 的盘古城分区。 |
| 优先级 | P0 |

---

## D-01（P1）：wangyou world desc 是否去名化（需主理人拍板）

| 字段 | 内容 |
|---|---|
| 世界 key | wangyou |
| 现行条目 | `index.html` 行 521 及 `js/world-catalog.js` wangyou desc："……平行世界·云端城（近战法师·顾飞）、第二世界·盘古城（猛龙过江·王钟）、无限世界·失落之村（再生勇士）……" |
| 问题 | 字面违背"每个世界的 desc 不得引用其他世界的主角、品级、NPC 名"；但属 TSK-60/61 产品意图（wangyou 六大区对应六本网游小说，点名分区对应原著） |
| 建议方案 | (A) 按产品意图保留当前写法；(B) 去名化，改为"六大区对应六部网游小说资料片"，不点名具体主角与品级 |
| 优先级 | P1（等主理人拍板后再执行） |

---

## P-01（P3，顺手修正）：文档注释残留

| 字段 | 内容 |
|---|---|
| 文件 | `configs/mystery-config.js`、`configs/free-config.js` 头注释 |
| 现行内容 | 注释写"道诡异仙世界配置的结构" |
| 正确内容 | 改为"悬疑推理类型配置的结构" / "自由创作类型配置的结构" |
| 优先级 | P3 |
