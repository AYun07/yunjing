# 云境 v7.7.0 · 世界内容条目审计报告

审计者：文策渊（design-strategist / 游戏策划与叙事设计师）
审计版本：v7.7.0（fixed2.apk 内容修正分支）
审计范围：index.html 全部世界卡片；js/world-catalog.js 全部 world 条目；configs/*-config.js 全部世界配置；js/atlas-verified/*.js 全部舆图条目
审计规则（来自主理人 handoff）：
1. 每个世界必须有唯一 genre key，不得重复；
2. 每个世界的 desc 不得引用其他世界的主角、品级、NPC 名；
3. 网游大世界（wangyou）必须仅包含"寰宇纪元 · 网游大世界"1 个 world，不得包含近战法师/猛龙过江作为独立 world；
4. 总世界数应与 index.html 一致（39 界：原著同人 31 + 真实地球 1 + 自由创作 6 + 网游 1）。

---

## 一、统计概览

| 维度 | 期望 | 实际 | 状态 |
|---|---|---|---|
| 原著同人世界 | 31 | 31（12+5+6+4+1+2+1，index.html section-title 与 world-catalog.js total 均为 31） | PASS |
| 真实地球世界 | 1 | 1 | PASS |
| 自由创作世界 | 6 | 6 | PASS |
| 网游大世界 | 1 | 1（仅 `wangyou` 一个） | PASS |
| 总世界数 | 39 | 39 | PASS |
| 配置文件 configs/*-config.js | 39 | 40（其中 2 个孤儿：jinzhanfashi、menglongguojiang） | FAIL |
| 舆图文件 js/atlas-verified/*.js | 39 | 41（其中 2 个孤儿：jinzhanfashi.js、menglongguojiang.js） | FAIL |
| genre key 唯一性 | 唯一 | 40 个 config 的 genreKey 均唯一，与 index.html genre= 映射一致 | PASS |
| index.html canon 分类头部计数 | 31 | 写为 "30 界" | FAIL |
| 跨世界串名（主角名/品级/NPC 在他世界出现） | 无 | 未发现（天蚕土豆四部曲联动设定属文档化设定，非串错） | PASS |

---

## 二、逐世界审计表

条目数：每个 world 在 lobby 中为 1 个卡片条目；"配套 config/atlas" 指是否存在同名 key 的配置与舆图文件。

### 原著同人世界（31）

| # | 世界 key | 名称 | 对应原著 | 分类/题材 | 条目数 | config | atlas | 跨世界串错 | 结论 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | shrouding | 遮天 | 辰东《遮天》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 2 | doupocangqiong | 斗破苍穹 | 天蚕土豆《斗破苍穹》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 3 | wanmeishijie | 完美世界 | 辰东《完美世界》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 4 | douluodalu | 斗罗大陆 | 唐家三少《斗罗大陆》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 5 | wudongqiankun | 武动乾坤 | 天蚕土豆《武动乾坤》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 6 | dazhuzai | 大主宰 | 天蚕土豆《大主宰》 | 原著同人·玄幻 | 1 | ✓ | ✓ | config 引用《万相之王》主角血缘误植（与 wanxiangzhiwang-config.js §7 矛盾） | FAIL |
| 7 | yuanzun | 元尊 | 天蚕土豆《元尊》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 8 | wanxiangzhiwang | 万相之王 | 天蚕土豆《万相之王》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 9 | dibao | 帝霸 | 厌笔萧生《帝霸》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 10 | wulianfengdian | 武炼巅峰 | 莫默《武炼巅峰》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 11 | shengxu | 圣墟 | 辰东《圣墟》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 12 | shengtang | 圣堂 | 骷髅精灵《圣堂》 | 原著同人·玄幻 | 1 | ✓ | ✓ | 无 | PASS |
| 13 | fanrenxiuxian | 凡人修仙传 | 忘语《凡人修仙传》 | 原著同人·仙侠 | 1 | ✓ | ✓ | 无 | PASS |
| 14 | xianni | 仙逆 | 耳根《仙逆》 | 原著同人·仙侠 | 1 | ✓ | ✓ | 无 | PASS |
| 15 | jianlai | 剑来 | 烽火戏诸侯《剑来》 | 原著同人·仙侠 | 1 | ✓ | ✓ | 无 | PASS |
| 16 | guzhenren | 蛊真人 | 蛊真人《蛊真人》 | 原著同人·仙侠 | 1 | ✓ | ✓ | 无 | PASS |
| 17 | xuanjianxianzu | 玄鉴仙族 | 季越人《玄鉴仙族》 | 原著同人·仙侠 | 1 | ✓ | ✓ | 无 | PASS |
| 18 | quanzhigaoshou | 全职高手 | 蝴蝶蓝《全职高手》 | 原著同人·都市 | 1 | ✓ | ✓ | 无 | PASS |
| 19 | zhongshengdushi | 重生之都市修仙 | 十里剑神《重生之都市修仙》 | 原著同人·都市 | 1 | ✓ | ✓ | 无 | PASS |
| 20 | longzu | 龙族 | 江南《龙族》 | 原著同人·都市 | 1 | ✓ | ✓ | 无 | PASS |
| 21 | quanzhifashi | 全职法师 | 乱《全职法师》 | 原著同人·都市 | 1 | ✓ | ✓ | 无 | PASS |
| 22 | ditandali | 开局地摊卖大力 | 弈青锋《开局地摊卖大力》 | 原著同人·都市 | 1 | ✓ | ✓ | 无 | PASS |
| 23 | zhanhen | 我在精神病院学斩神 | 三九音域《我在精神病院学斩神》 | 原著同人·诡秘 | 1 | ✓ | ✓ | 无 | PASS |
| 24 | daoguiyixian | 道诡异仙 | 狐尾的笔《道诡异仙》 | 原著同人·诡秘 | 1 | ✓ | ✓ | 无 | PASS |
| 25 | lunhuileyuan | 轮回乐园 | 那一只蚊子《轮回乐园》 | 原著同人·诡秘 | 1 | ✓ | ✓ | 无 | PASS |
| 26 | shenmifusu | 神秘复苏 | 佛前献花《神秘复苏》 | 原著同人·诡秘 | 1 | ✓ | ✓ | 无 | PASS |
| 27 | guimi | 诡秘之主 | 爱潜水的乌贼《诡秘之主》 | 原著同人·诡秘 | 1 | ✓ | ✓ | 无 | PASS |
| 28 | quanqiubingfeng | 全球冰封 | 记忆的海《全球冰封》 | 原著同人·末世 | 1 | ✓ | ✓ | 无 | PASS |
| 29 | swallowedstar | 吞噬星空 | 我吃西红柿《吞噬星空》 | 原著同人·科幻 | 1 | ✓ | ✓ | 无 | PASS |
| 30 | chaoshenxueyuan | 超神学院 | 莫武齐《超神学院》 | 原著同人·科幻 | 1 | ✓ | ✓ | 无 | PASS |
| 31 | limingzhijian | 黎明之剑 | 梦入神机《黎明之剑》 | 原著同人·西幻 | 1 | ✓ | ✓ | 无 | PASS |

### 真实地球世界（1）

| # | 世界 key | 名称 | 对应原著 | 分类/题材 | 条目数 | config | atlas | 跨世界串错 | 结论 |
|---|---|---|---|---|---|---|---|---|---|
| 32 | earth | 地球开放世界 | 现实世界（无单一原著） | 真实地球 | 1 | ✓ | ✓ | 无 | PASS |

### 自由创作世界（6）

| # | 世界 key | 名称 | 对应原著 | 分类/题材 | 条目数 | config | atlas | 跨世界串错 | 结论 |
|---|---|---|---|---|---|---|---|---|---|
| 33 | mystery | 悬疑推理 | 类型通用模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |
| 34 | scifi | 科幻未来 | 类型通用模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |
| 35 | wuxia | 武侠仙侠 | 类型通用模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |
| 36 | cthulhu | 克苏鲁恐怖 | 类型通用模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |
| 37 | free | 自由创作 | 万能模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |
| 38 | freeworld | 自由世界 | 万能模板 | 自由创作 | 1 | ✓ | ✓ | 无 | PASS |

### 网游大世界（1）

| # | 世界 key | 名称 | 对应原著 | 分类/题材 | 条目数 | config | atlas | 跨世界串错 | 结论 |
|---|---|---|---|---|---|---|---|---|---|
| 39 | wangyou | 寰宇纪元 · 网游大世界 | 云境原创（六大区对应六部网游小说：盗版神话/纵横天下/天下无双/近战法师/猛龙过江/再生勇士） | 网游大世界 | 1 | ✓ | ✓ | desc 点名其他世界主角/品级/NPC（近战法师·顾飞、猛龙过江·王钟、再生勇士），字面违规；但属 TSK-60/61 产品意图（六大区对应六本小说） | FAIL（字面规则）/ DECISION（产品意图保留） |

---

## 三、孤儿数据（不在 39 界 lobby 内）

| 文件 | key | 名称 | 问题 |
|---|---|---|---|
| configs/jinzhanfashi-config.js | jinzhanfashi | 近战法师 | configs/ 中存在，但 index.html 与 world-catalog.js 中无对应 world；其设定已并入 wangyou-config.js 第 4 分区（云端城/近战法师） |
| configs/menglongguojiang-config.js | menglongguojiang | 猛龙过江 | 同上；设定已并入 wangyou-config.js 第 5 分区（盘古城/猛龙过江） |
| js/atlas-verified/jinzhanfashi.js | jinzhanfashi | 近战法师 | atlas 中存在，无对应 world |
| js/atlas-verified/menglongguojiang.js | menglongguojiang | 猛龙过江 | 同上 |

这组孤儿是"网游大世界曾显示 3 个世界"的历史残留：index.html/world-catalog.js 已按要求收敛为 1 个 world，但 configs/ 与 atlas/ 未同步清理，存在被部分加载路径误读为独立 world 的风险。

---

## 四、详细发现

### 发现 1（P0，FAIL）：index.html canon 分类头部计数错误

- 位置：`index.html` 行 104，`<span class="wc-count">30 界</span>`
- 实际：canon 下 7 组实测 12+5+6+4+1+2+1 = 31 个 workshop；`js/world-catalog.js` canon.total 为 31；index.html section-title（行 93）亦写 "原著同人 31"。
- 风险：对外宣传与 catalog 数据不一致。

### 发现 2（P0，FAIL）：dazhuzai-config.js 与 wanxiangzhiwang-config.js 对《万相之王》主角血缘互相矛盾

- 位置：`configs/dazhuzai-config.js`【原著骨架速查表·补全】第七节，条目 "5. 牧尘之子李洛为《万相之王》主角（神州大陆世界共主），承接大千世界后续传奇。"
- 冲突：`configs/wanxiangzhiwang-config.js` 第七节【硬性事实修正·忠于原著】明确："李洛并非牧尘与洛璃之子。原著明载李洛为李太玄（阳玄侯，出自李天王一脉）与澹台岚（岚侯）之子、李惊蛰之孙……严禁写作'李洛是牧尘之子'或类似表述。"
- 影响：两个 config 对跨宇宙联动人物血缘给出互斥说法，属跨世界配置不一致。

### 发现 3（P0，FAIL）：孤儿 config jinzhanfashi-config.js

- 位置：`configs/jinzhanfashi-config.js`，genreKey `jinzhanfashi`，genreName `近战法师`。
- 问题：index.html/world-catalog.js 中 wangyou 分类下仅保留 `wangyou` 1 个 world，不存在 genre=`jinzhanfashi` 的 world；该 config 为无 lobby 对应项的孤儿数据。

### 发现 4（P0，FAIL）：孤儿 config menglongguojiang-config.js

- 位置：`configs/menglongguojiang-config.js`，genreKey `menglongguojiang`，genreName `猛龙过江`。
- 问题：同上，无对应 world。

### 发现 5（P0，FAIL）：孤儿 atlas jinzhanfashi.js

- 位置：`js/atlas-verified/jinzhanfashi.js`，key `jinzhanfashi`，name `近战法师`，source 蝴蝶蓝《网游之近战法师》。
- 问题：无对应 world，舆图条目与世界对应关系断裂。

### 发现 6（P0，FAIL）：孤儿 atlas menglongguojiang.js

- 位置：`js/atlas-verified/menglongguojiang.js`，key `menglongguojiang`，name `猛龙过江`，source 骷髅精灵《猛龙过江》。
- 问题：同上。

### 发现 7（P1，DECISION）：wangyou world desc 点名其他世界主角

- 位置：`index.html` 行 521 及 `js/world-catalog.js` wangyou desc。
- 内容："……平行世界·云端城（近战法师·顾飞）、第二世界·盘古城（猛龙过江·王钟）、无限世界·失落之村（再生勇士）……"
- 规则：每个世界的 desc 不得引用其他世界的主角、品级、NPC 名。
- 产品意图：TSK-60/61 要求 wangyou 改为"六大区对应六本小说"，并入近战法师/猛龙过江入口，点名分区对应原著系设计意图所致。
- 建议：由主理人拍板——(A) 按产品意图保留当前写法；或 (B) 去名化为"六大区对应六部网游小说资料片"，不点名具体主角与品级。

### 微瑕（P3，文档注释）

- `configs/mystery-config.js`、`configs/free-config.js` 头注释残留"道诡异仙世界配置的结构"，为复制粘贴遗留，不影响运行，建议顺手改正。

---

## 五、一致性检查结果

1. **genre key 唯一性**：40 个 config 的 genreKey 均不同，且与 index.html `genre=` 映射一致（index.html 中出现 2 次的六个 key 为底部 `.rp-promo` 宣传入口链接，与 lobby 卡片指向同一世界，不算重复缺陷）。
2. **catalog 与 index.html 对齐**：world-catalog.js 与 index.html 的 world 条目、分组、总数（39）完全一致，惟 canon 头部展示计数"30 界"与实际"31"不符（见发现 1）。
3. **atlas 覆盖**：39 个世界均有对应 atlas 文件，key 与世界 key 一致；多出的 2 个 atlas 为孤儿（发现 5、6）。
4. **跨世界串名**：全量 Grep 后，每个原著主角名仅出现在其所属 config/atlas 中；未发现 A 世界条目出现在 B 世界，或条目内容引用非当前世界的主角/品级/NPC（天蚕土豆共同宇宙联动设定为文档化内容，不在此列）。wangyou 的 desc 点名见发现 7，属产品意图范畴。

---

## 六、结论

39 个世界的 lobby 呈现与目录数据基本一致，wangyou 已收敛为 1 个 world，未发现跨世界条目串错。阻塞性问题集中在：**canon 计数展示错（30→31）**、**dazhuzai 与 wanxiangzhiwang 的联动血缘矛盾**、以及 **2 对孤儿 config/atlas（jinzhanfashi、menglongguojiang）**。以上均不应由设计策略自行修改数据文件，建议主理人统一调度修改；wangyou desc 是否去名化，等主理人拍板后再执行。
