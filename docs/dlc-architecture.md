# 云境 · 包体瘦身与 DLC 拆包架构方案

> 版本：v1.0 · 撰写日期：2026-12-14 · 对应仓库 `AYun07/yunjing` @ `275691b`（v7.7.1）
> 范围：研究与方案设计。本轮**不打包、不改任何现有源文件**，只产出本文档。
> 读者：开发者（照此实施）、负责人（排期与裁决）、质量工程师（按第 8 章清单验证）。

---

## 0. 结论速览

| 问题 | 结论 |
|---|---|
| **Q1 分发形态** | **仓库内 `dlc/` 目录 + 内容哈希版本化文件名**。包体 `dlc/packages/<id>.<sha8>.js`，清单 `dlc/registry.json`。主线路 `raw.githubusercontent.com`，镜像沿用既有 `ghproxy.net` / `gh-proxy.com` 多线路。**不推荐** Release 资产作主渠道，**明确否决** Git 稀疏拉取。 |
| **Q2 清单** | `dlc/registry.json` 升 schema 至 `yj-dlc-registry/2`：补 `version`/`sha256`/`mime`/`installs`/`minAppVersion`/`components`/`signature`。内容版本与 `appVersion` **完全解耦**——包体版本用自己的 `contentVersion`，应用版本只做兼容性下限。 |
| **Q3 客户端管理器** | 新增 `js/dlc-store.js`（世界 DLC）+ 新增 `js/writing-plugin.js`（写小说插件）。**不动** `js/dlc-manager.js`（用户自建知识包 DLC，命名相近但职责不同）。热注册链路已存在且可用：动态 `<script>` 注入 + `story:kb-ready` 事件。 |
| **Q4 主体世界** | **7 个**：`free` `shrouding` `earth` `cthulhu` `scifi` `wuxia` `freeworld` → 主体内容 **2.79 MB**；其余 **32 界 → 14.74 MB / 9 个 DLC 包**。**主体必须含 `free`**（代码里约 20 处硬编码兜底 + `studio.html:1040` 重定向）。⚠️ **并发实现当前是 6 界且漏了 `free`，见第 10 章** |
| **Q5 写小说外置** | **可行，且耦合面比预期小得多**：逐文件核验后，写作侧对玩卡核心模块（`card-hub` / `combat-core` / `attribute-engine` / `gear-core` / `bonus-engine` / `beast-system` / `squad-system` / `rpg-quests` / `sim-core` / `compare-engine` / `game-layer` / `card-io`）的**直接引用数为 0**，反向也为 0。唯一硬依赖是 `knowledge-manager.js:1004` 的内联 `onclick="CreatorForge.open()"`。 |
| **Q6 最大风险** | **`sw.js` 预缓存清单与 DLC 动态化冲突**：`sw.js:71` 的 `GENRES` 数组 + `scripts/sync-precache.mjs` 的守卫脚本都假设"39 界全部在磁盘上"。DLC 化后这套假设直接崩，必须同步改，否则 CI 每次都红。 |

> **一个必须先说的判断**：体积收益 **99% 来自世界内容拆分**（17.53 MB → 主体留 2.41 MB），**写小说外置只省 ~113 KB**。写小说外置的价值是**架构性的**（主体=玩卡，写作是一个可插拔的创作者插件），不是减包体的。把两件事的收益分清楚，避免拿"外置写作能减包"去立项。

---

## 1. 摸底：已验证事实

> 本章全部为**代码/仓库实测**，每条给出来源位置。未验证的部分一律进第 9 章。

### 1.1 体量实测

| 项 | 实测值 | 来源 |
|---|---|---|
| 39 个可选世界的内容总量 | **17.53 MB** | `configs/*` + `js/kb/*` + `js/world-ext/*` + `css/*` 逐文件累加 |
| 单世界体量区间 | 144 KB（`shengtang`）~ 1.43 MB（`wangyou`） | 同上 |
| `js/kb/` | 16 MB（每界 `core` / `ext` 两文件） | `ls js/kb/` |
| `configs/` | 2.0 MB（39 个 `*-config.js`） | `ls configs/` |
| `js/world-ext/` | 432 KB | `ls js/world-ext/` |
| `css/` | 1.1 MB | `ls css/` |
| `studio.html` 引用 | 199 个 js ≈ 7.9 MB | 解析 `<script src>` 计数 |
| `index.html` / `settings.html` | 21 个 js / 310 KB · 16 个 js / 435 KB | 同上 |
| Git 仓库已跟踪总量 | **774 MB**（含 404 个 `assets/videos/` + `assets/map-art/` 文件） | `git ls-files -z \| xargs -0 du -cb` |
| 已跟踪世界内容 | 18.47 MB | `git ls-files configs js/kb js/world-ext` |

### 1.2 加载机制实测（这是"DLC 化架构上天然可行"的根据）

**世界内容本来就是动态加载的**，不需要新造轮子：

| 环节 | 机制 | 证据行 |
|---|---|---|
| 题材配置 | 动态 `<script>` 注入 | `studio.html:1063-1064`：`configScript.src = \`configs/${genre}-config.js?v=7.7.1\`` |
| 界专属扩展 | 动态 `<script>`，串在 config 之后 | `studio.html:1071-1077`：`extScript.src = \`js/world-ext/${genre}-ext.js?v=7.7.1\`` → `onload = bootFramework` |
| 题材 CSS | 动态 `<link>` 注入 | `studio.html:1043-1046` |
| 世界书 core | 动态 `<script>`，已存在则立即兑现 | `js/knowledge-manager.js:104`（`window.KB_PRESETS[g]` 命中即 resolve）+ `:110-121`（`loadOne(\`js/kb/${g}.core.js\`)`） |
| 世界书 ext | 空闲补齐 | `js/knowledge-manager.js:145-152`（`loadOne(\`js/kb/${g}.ext.js\`)`） |
| 就绪事件 | `CustomEvent` 广播 | `js/knowledge-manager.js:99`：`story:kb-ready`；`:158`：`story:kb-ext-ready` |
| 框架实例化 | 配置加载完才建 | `studio.html:1108-1114`：`window.storyFramework = new StoryFramework(config)` |
| 懒加载分组器 | `<script type="text/yj-lazy" data-src= data-yj-group="batch\|demand">` | `js/lazy-boot.js:38-55`（collect）、`:145-177`（未就绪时返回 Proxy 影子，调用即触发加载并自动重放） |
| 分组统计 | studio.html 中 batch 64 个 / demand 34 个 | 解析 `<script type="text/yj-lazy">` 计数 |

**结论：世界已经是"按需拉取 + 动态注册"的形态。DLC 要做的不是改加载机制，而是把"拉取源"从同源相对路径换成"可下载的外部资源"。**

### 1.3 仓库内已有的未完成资产（重要，必须接续而非重做）

本轮勘察发现仓库里**已经躺着一套 DLC 打包半成品**（未提交，`git status` 显示 `?? dlc/` `?? scripts/dlc/`）：

| 资产 | 状态 | 内容 |
|---|---|---|
| `scripts/dlc/build-dlc.mjs` | 254 行，**可用** | 把每界内容（config + kb core/ext + world-ext + css）拼成**单个自包含 JS 文件**（不是 zip），CSS 转 JS 字符串在注入时建 `<style>` |
| `dlc/registry.json` | 381 行，已生成 | schema `yj-dlc-registry/1`，9 个包 + 主体 6 界名单 |
| `dlc/packages/*.js` | 9 个文件，共 15.83 MB | `canon-01` ~ `canon-07`、`free-01`、`wangyou-01` |
| **客户端消费端** | ❌ **完全缺失** | 全仓检索 `__YJ_DLC__` / `__YJ_DLC_META__` / `__YJ_DLC_CSS__`：**只有 `build-dlc.mjs` 自己在写，没有任何 JS 读它** |
| **清单拉取端** | ❌ **缺失** | 全仓检索 `registry.json`：**没有任何客户端代码拉它** |
| **SW 预缓存** | ❌ **未纳入** | `sw.js` 中检索 `dlc` → 只命中 `'js/dlc-manager.js'`（用户知识包，与此无关） |
| **HTML 引用** | ❌ **无** | `grep "dlc/" *.html` → 只命中 `index.html:28` 的一句注释 `goto=dlc/forge` |

**`build-dlc.mjs` 的三个关键设计决定是站得住的，本方案予以继承：**

1. **单文件 JS 而非 zip**（`:5-9` 注释）：世界内容全靠动态 `<script>` 注册、CSS 全是内联无 `@import`，所以一个世界能完整装进一个 JS；客户端不需要解压器，体积还更小。
2. **包 id 稳定化**（`:53-59`）：`<分类key>-<组序号>`，如 `canon-01`；分类 key 取 `world-catalog` 的稳定英文 key，新增分组不打乱既有 id。
3. **按「分类 + 组」聚合**（`:159-170`），而不是按单世界 —— 把下载次数从 33 降到 9。

**但 `build-dlc.mjs` 有三处必须改（详见第 8.2 节）：**

- `CORE_GENRES`（`:36-49`）**漏了 `free`** —— 而 `free` 是全仓约 20 处硬编码兜底题材，是硬依赖。
- `--check` 的"分类丢失"检查是死代码（`:206`）：`CORE_GENRES.filter(g => !dlcSet.has(g) && !coreSet.has(g))`，`coreSet` 恒含全部 `CORE_GENRES`，该条件恒为 false → `missing` 恒空 → **校验形同虚设**。
- 产物写进 `dlc/packages/` 却没有从打包基线排除（见 1.4）→ **DLC 会跟着 APK/EXE 一起发出去，正好和目标相反**。

### 1.4 打包链路实测（DLC 内容会不会混进安装包）

| 链路 | 同步脚本 | DLC 会进去吗 |
|---|---|---|
| Windows EXE (NSIS) | `scripts/desktop/sync-site-baseline.mjs`：仓库根 → `client/electron/build-resources/yunjing/`，再由 `client/electron/package.json` 的 `extraResources`（filter `**/*`）整目录塞进安装包 | ❌ **会进去**。`EXCLUDE_DIRS`（`:22-28`）没有 `dlc`；`EXCLUDE_FILES`（`:35-37`）只排 `*.zip/*.apk/*.exe/*.dmg/*.7z`，**`.js` 不排** |
| Android APK (Capacitor) | `client/capacitor-app/capacitor.config.json` → `webDir: "www"` | 本次 checkout 中 `www/` 为空（构建期另填），**需在构建脚本侧同样排除** |
| 热更清单 | `scripts/gen-content-manifest.mjs` → `content-manifest.json`（572 文件） | ❌ **会进去**。`EXCLUDE_DIRS`（`:35-38`）没有 `dlc`，`.js` 在 `INCLUDE_EXT` 内 → 33 个 DLC 源文件 + 9 个包会被列进热更清单 |
| PWA 预缓存 | `sw.js` `CORE2` + `scripts/sync-precache.mjs` 守卫 | ❌ **会进去**。`sw.js:71` 的 `GENRES`（41 项）会为每界生成 `configs/` + `kb/` + `world-ext/` + `css/` 四条路径 |

**这是四个必须同步修改的位置，否则"DLC 不进包"根本不会发生。** 第 8.2 节逐条列出。

### 1.5 既有可复用资产

| 资产 | 能力 | 对本方案的价值 |
|---|---|---|
| `js/github-client.js`（441 行） | 多线路镜像 `api.github.com` → `ghproxy.net` → `gh-proxy.com`；指数退避；断网队列（`yj_fanwork_queue`）；`downloadGistRaw(url)` 已实现多线路 raw 下载 | **DLC 下载器直接复用**，不必重写 |
| `js/lazy-boot.js`（284 行） | `batch` / `demand` 分组；未就绪时返回 Proxy 影子，调用即触发加载并自动重放；`ensure(name)` 立即加载 | DLC 装完后的**按需注册**可直接用它 |
| `js/zip-writer.js` | zip 打包 + 解包 | 二创包（`community/works/`）需要；**世界 DLC 不需要**（单文件 JS） |
| `js/patch-engine.js` / `js/content-adapters.js` | 差异比对 / 三方合并 / 备份回滚 / 密钥扫描 | 写小说插件若要支持"玩家改过再升级"，可复用 |
| `js/plugin-runtime.js`（303 行） | 插件清单 + 7 个扩展点 + 6 项能力 + 沙箱容错 + `apiVersion` 校验 | **写小说外置的现成载体**（见第 6 章） |
| `js/world-catalog.js`（384 行） | 4 分类 / 11 组 / 39 世界，字段 `g/n/d/y/h`；由 `scripts/gen-world-catalog.mjs` 从 `index.html` 自动生成 | 封面世界选择器的唯一数据源；**DLC 清单里的世界元信息应从它派生**（`build-dlc.mjs:66-82` 已这样做） |

---

## 2. Q1 · DLC 分发形态选型

### 2.1 候选方案对照

| 维度 | A. Release 资产（每 DLC 一个 zip） | B. 仓库 `dlc/` 目录（raw / jsDelivr） | C. Git 仓库即内容仓库（稀疏拉取） | **D. 组合（B 为主 + Release 溢出）** |
|---|---|---|---|---|
| 单文件上限 | 2 GB | raw 100 MB / jsDelivr 50 MB | Git blob 100 MB（硬拒） | 同 B；超 50 MB 走 Release |
| 单包体积（本方案 9 包） | 0.42 ~ 4.53 MB | 同左 | 同左 | 同左 |
| 清单与包体原子性 | ❌ 两个 Release 要手动对齐 | ✅ 同一个 commit，天然一致 | ✅ | ✅ |
| 匿名可列举 | ⚠️ 靠 GitHub API，**限流 60 次/小时/IP** | ✅ 直接 GET 文件 | ❌ | ✅ |
| 缓存失效可控性 | ✅ 资产 URL 不可变 | ⚠️ **raw / jsDelivr 有 CDN 缓存** → 必须用带哈希的文件名破缓存 | ✅ | ✅（靠哈希文件名） |
| 浏览器可下载 | ✅ `objects.githubusercontent.com` | ✅ | ❌ **浏览器无 git** | ✅ |
| APK / EXE 体积贡献 | 0（不进包） | 0（需排除，见 1.4） | 0 | 0 |
| 仓库体积增长 | 0 | **+15.12 MB**（与源文件重复） | +15.12 MB | +15.12 MB |
| 与用户"下载路径放 GitHub 仓库"要求 | ✅ 弱满足（Releases 页） | ✅ **强满足**（仓库目录） | ✅ 强满足 | ✅ 强满足 |
| 与已有 `dlc/` 资产同构 | ❌ 要重做打包格式 | ✅ **完全同构** | ❌ | ✅ |
| 实施成本 | 中（需 API 列举 + 双渠道） | **低**（清单 + 改 URL） | 高（浏览器需 isomorphic-git，APK 需内嵌 git 二进制） | 低-中 |

### 2.2 推荐方案

> **推荐 D：以「仓库内 `dlc/` 目录 + 内容哈希版本化文件名」为主渠道，GitHub Release 仅作 >50 MB 超大包的溢出通道。**

**主渠道四条理由：**

1. **用户明确要求"DLC 具体下载路径就放在 GitHub 仓库"**。仓库目录是这一要求的字面满足；Release 资产是弱满足。
2. **与仓库内已有的 `dlc/registry.json` + `dlc/packages/*.js` 完全同构**，不需要重做打包层。`build-dlc.mjs` 已经把 33 界打成 9 个自包含 JS 文件并写了清单，缺的是消费端。
3. **匿名可列举、无限流**。Release 方案要靠 `GET /repos/{owner}/{repo}/releases` 列举，匿名 **60 次/小时/IP**；本方案直接 GET 静态文件，无 API 配额。
4. **清单与包体同 commit，天然原子**。Release 方案里"清单说 1.2.0、资产还是 1.1.0"是必须自己防的经典错配。

**"CDN 缓存不保证更新"这个已知缺陷，用文件名破缓存解决**（不是靠加时间戳，那会让缓存彻底失效、失去 CDN 意义）：

```
dlc/packages/<id>.<contentSha8>.js     ← 文件名带内容哈希，URL 变 → 缓存必失效
dlc/registry.json?v=<registrySha8>     ← 清单同样带哈希
```

哈希取包体前 8 位十六进制（sha256）。内容没变 → 文件名不变 → CDN 缓存继续生效；内容变了 → 文件名变 → 必拉新文件。**同时 `registry.json` 里记完整 sha256，客户端下载后校验**。

**完整下载路径（三端一致）：**

```
主：https://raw.githubusercontent.com/AYun07/yunjing/main/dlc/packages/<id>.<sha8>.js
镜1：https://ghproxy.net/https://raw.githubusercontent.com/AYun07/yunjing/main/dlc/packages/<id>.<sha8>.js
镜2：https://gh-proxy.com/https://raw.githubusercontent.com/AYun07/yunjing/main/dlc/packages/<id>.<sha8>.js
镜3：https://cdn.jsdelivr.net/gh/AYun07/yunjing@main/dlc/packages/<id>.<sha8>.js
清单：https://raw.githubusercontent.com/AYun07/yunjing/main/dlc/registry.json?v=<sha8>
```

三条镜像线**复用 `js/github-client.js` 已有的多线路 + 指数退避 + 断网队列**（`github-client.js:22-24`、`:129-153`），不新增网络层。

### 2.3 硬约束核对（逐条对照真实限制）

| 限制 | 真实数值 | 本方案最大包 | 余量 |
|---|---|---|---|
| raw.githubusercontent.com 单文件 | 100 MB | 4.53 MB（`canon-01`，11 界） | **22×** |
| jsDelivr 单文件 | 50 MB | 4.53 MB | **11×** |
| Git blob 单文件（普通 push） | 100 MB 硬拒 / 50 MB 警告 | 4.53 MB | 安全 |
| Git push 总量 | 2 GB | 本次 +15.12 MB | 安全 |
| GitHub Release 单资产 | 2 GB | — | 仅溢出时用 |
| GitHub 仓库建议体积 | < 10 GB（.git 目录） | 当前 774 MB → 789 MB | 安全 |
| Git push 频率 | 6 次/分钟 | DLC 发布建议 ≤ 1 次/周 | 安全 |
| GitHub API 匿名限流 | 60 次/小时/IP | **主渠道不调 API** | 不受限 |

### 2.4 明确否决的方案（附否决理由）

**否决「Git 稀疏拉取」**：
- 浏览器/PWA 目标**没有 git**。要实现需引入 isomorphic-git，拉 15 MB 二进制在浏览器里既慢又占内存。
- Capacitor APK 侧要在 `android/app/src/main/assets/` 内嵌一个 git 二进制并实现 partial clone —— 为"下载 9 个静态文件"付出这个代价不成立。
- **结论：在"零后端 + 三端（网页/桌面/APK）"的约束下，这方案没有任何可执行路径。**

**否决「Release 资产作主渠道」**（保留为溢出通道）：
- 匿名列举走 API，60 次/小时/IP 限流；虽然对本场景够用，但**没有任何理由为了拿静态文件去付 API 配额**。
- 清单与资产必须跨两个发布物手动对齐，错配风险实存。
- Release 资产落在 `objects.githubusercontent.com` 域，与 `raw` 是两套 CDN，两条线的缓存行为不一致，排障时多一个变量。
- **结论：主渠道用仓库目录；单包 > 50 MB（jsDelivr 接不住）时改走 Release，清单里 `file` 字段换成 Release URL 即可，客户端不需要改。**

**否决「jsDelivr 作主渠道」**：
- 团队已实测 `cdn.jsdelivr.net` 对本仓库返回 200，但 jsDelivr 对 GitHub 源有仓库体积与文件数上限，且 `@main` 分支的缓存行为比 raw 更激进。
- 本仓库已跟踪 774 MB（含 404 个视频/地图图），**已处于 jsDelivr 的服务边界附近**，不该把它放在主链路上当单点。
- **结论：作第 4 条镜像线，仅在 raw + 两条 ghproxy 全挂时兜底。**

### 2.5 这个选择什么时候会失效

| 失效条件 | 触发信号 | 应对 |
|---|---|---|
| 单个 DLC 包 > 50 MB | `canon-01` 若并入更多界会逼近 | 该包拆分，或该包改走 Release URL（`registry.json` 的 `file` 字段直接填 Release URL，客户端零改动） |
| 仓库体积逼近 10 GB | 当前 774 MB；按每次 +15 MB/季度发布计，约需 12 年 | 实际上限更早出现在 **git clone 速度**上：建议 > 2 GB 时把 DLC 源迁到独立仓库，仓库内只留 `registry.json` 与成品包 |
| CDN 缓存问题升级为"包体更新推不下去" | 文件名哈希策略失效（例如发版改了哈希算法） | 换算法时递增路径段：`dlc/packages/v2/<id>.<sha8>.js`，旧路径保留 6 个月 |
| GitHub API 限流成为真实瓶颈 | 若将来改成"Release 列举" | 已在 2.4 否决；保持静态清单直取 |
| 玩家网络环境完全无法访问 raw | raw + 2 条 ghproxy + jsDelivr 全挂 | 需要第三方 CDN 或对象存储 —— **这超出"零后端、DLC 路径放 GitHub 仓库"的既定约束，属需求变更**，须重新立项 |

---

## 3. Q2 · DLC 清单 manifest 设计

### 3.1 `dlc/registry.json` 目标结构（schema `yj-dlc-registry/2`）

```jsonc
{
  "schema": "yj-dlc-registry/2",
  "registryVersion": 3,              // 清单结构自身的版本（改字段语义时 +1）
  "appVersion": "7.7.1",             // 生成清单时的应用版本（仅作参考，不做约束）
  "generatedAt": "2026-12-14T15:51:41.378Z",
  "minAppVersion": "7.7.0",         // 能装这些包的应用版本下限

  "core": {
    "genres": ["free", "earth", "freeworld", "shrouding", "wuxia", "scifi"],
    "note": "主体内置世界：随安装包一起，无需下载。"
  },

  "packages": [
    {
      "id": "canon-01",
      "contentVersion": "1.2.0",     // 包体自己的内容版本（与 appVersion 解耦）
      "name": "原著同人世界 · 东方玄幻",
      "desc": "包含 11 个世界：斗破苍穹、完美世界、…",
      "bytes": 4646708,              // 精确字节数（进度条/预检磁盘用）
      "sha256": "3f2a…",             // 完整 sha256（下载后校验）
      "file": "dlc/packages/canon-01.3f2a1b9c.js",   // 仓库相对路径 → 客户端拼 CDN URL
      "mime": "text/javascript",
      "genres": ["doupocangqiong", "…"],
      "worlds": [ { "g": "doupocangqiong", "n": "斗破苍穹", "d": "…", "y": "斗", "h": "#e06a4a" } ],
      "components": [                // 这个包实际装了哪些文件（便于按文件粒度增量更新）
        { "role": "config", "genre": "doupocangqiong", "path": "configs/doupocangqiong-config.js" },
        { "role": "kb",     "genre": "doupocangqiong", "path": "js/kb/doupocangqiong.core.js" },
        { "role": "kb",     "genre": "doupocangqiong", "path": "js/kb/doupocangqiong.ext.js" },
        { "role": "ext",    "genre": "doupocangqiong", "path": "js/world-ext/doupocangqiong-ext.js" },
        { "role": "css",    "genre": "doupocangqiong", "path": "css/doupocangqiong-style.css" }
      ],
      "requires": [],                // 前置包 id（DLC 依赖用；当前无依赖）
      "signature": null              // 见 7.4；未启用时为 null，客户端按"未签名"降级
    }
  ]
}
```

### 3.2 字段逐条说明与取舍

| 字段 | 为什么必须有 | 不用会怎样 |
|---|---|---|
| `registryVersion` | 客户端要能判断"这份清单我认不认得"。字段语义变更（如 `bytes` 从压缩前改成压缩后）必须能被识别 | 老客户端拿到新清单会静默解析错位 |
| `contentVersion` | **包体自己的版本**，与 `appVersion` 解耦。世界内容迭代（补条目、改设定）与应用迭代节奏不同，绑在一起会逼着发版 | 世界内容更新就必须发应用版本，玩家不更新就拿不到新内容 |
| `sha256` + `file` 里的 `<sha8>` | 前者给客户端下载后校验；后者给 CDN 破缓存。**两者用同一个哈希源**（包体字节流） | 没有校验 = 装了个被中间人改过的包；没有破缓存 = 玩家永远拿旧版 |
| `bytes` | 装前算磁盘占用、装中算进度条、装后对账 | 只能显示"下载中"，体验退化 |
| `components[]` | 知道包里到底有哪些源文件 → 能做**按文件粒度的增量升级**（只换变化的世界书，不重装整包），也能在卸载时精确清理 | 只能整包重装；卸载时只能整包删 |
| `requires[]` | DLC 之间若有依赖（如某界需要公共基础包），客户端能自动补装 | 玩家手动装，顺序错乱 |
| `signature` | 见 7.4 签名校验 | 只靠 sha256 只能防传输损坏，**防不了"包体本身被替换"**（sha256 在同一份清单里，攻击者改包体可同步改 sha256） |
| `worlds[]` | 封面世界选择器要显示 DLC 世界（带"⬇ 下载"徽标），元信息必须随清单走 | 玩家在封面看不到可下载的世界，功能等于没有 |

**刻意不设的字段：**

| 不设 | 理由 |
|---|---|
| `dependencies` 指向 npm 式树 | 这里是内容包不是代码包，依赖极简（当前全为空），引入树解析是过度设计 |
| `priority` / `weight` | 下载排序用 `bytes` 升序即可，够用 |
| `checksum`（多算法） | 单 sha256 足够；多算法留到确有需要时再加 |

### 3.3 内容版本 vs 应用版本怎么管

**核心原则：两者完全解耦，但保留一个单向兼容检查。**

```
应用版本  appVersion  = package.json 的 version = "7.7.1"     → 决定"代码长什么样"
内容版本  contentVersion = 每个包自己的语义化版本              → 决定"世界内容长什么样"
```

| 维度 | 应用版本 `appVersion` | 包内容版本 `contentVersion` |
|---|---|---|
| 变更触发 | 改了 `js/`、`css/`、`*.html` 主体代码 | 改了 `configs/`、`js/kb/`、`js/world-ext/`、世界专属 css |
| 发布路径 | 应用版本号升 → 走既有 `update-latest.json` / 应用更新链路 | **DLC 清单重生成 + `dlc/packages/` 更新**，应用版本**可以不动** |
| 玩家感知 | "云境更新了" | "东方玄幻世界包更新了"（可只重装该包） |
| 兼容检查 | —— | `minAppVersion`：包声明"我需要 ≥ 7.7.0 的运行时"。低于此值 → 客户端拒绝安装并提示"请先升级云境" |

**三条硬规则：**

1. **DLC 发布不要求应用发版**。`build-dlc.mjs` 跑一次 → `dlc/packages/` + `dlc/registry.json` 更新 → 玩家下次打开封面页拉新清单即可。**这条是"DLC 化"最大的运营价值**，必须守住。
2. **`appVersion` 在清单里只作参考，不做约束**；真正做约束的是每个包的 `minAppVersion`。理由：应用版本是全局的，包版本是局部的；用全局版本卡局部包会导致"修一个世界要发整个应用"。
3. **应用侧破坏性变更时，`minAppVersion` 是唯一的护栏**。若未来把 `window.KB_PRESETS` 的结构改了，所有包都要抬 `minAppVersion`。**因此 `minAppVersion` 必须由构建脚本按"运行时契约版本"自动生成，不能手写**。

### 3.4 客户端如何知道"有哪些 DLC 可装、多大、装什么"

```
玩家打开封面页 / 工具→扩展
      │
      ├─ 读本机缓存的 registry（localStorage: yj_dlc_registry）
      │     └─ 有缓存 → 立即渲染（离线可用）
      │
      └─ 后台拉远端 registry（多线路 + 指数退避 + 断网队列）
            └─ 成功 → 比对 registryVersion
                  ├─ 相同 → 用缓存
                  └─ 更大 → 覆盖缓存 + 重渲染 + 提示"有 N 个新扩展包可用"
```

**渲染数据来源分离（重要）：**

| UI 元素 | 数据源 | 说明 |
|---|---|---|
| 世界列表（39 个，一眼看到全部） | `js/world-catalog.js`（静态，本体自带的 384 行）+ `registry.packages[].worlds[]` | **不按"是否已安装"过滤** —— 未安装的显示"⬇ 下载"徽标 |
| 每个包的体积 / 大小 | `registry.packages[].bytes` | |
| 已安装状态 | 本机 `dlc-store` 状态表 | **不是**远端清单 |
| 安装进度 | 本机 | 断点续传需要持久化已下载字节数 |

> **设计要点：世界列表始终显示全部 39 个。** 这样"分类下唯一的世界（如 `wangyou` 网游大世界）被划为 DLC"就不会造成封面出现空分类 —— 它显示为带下载徽标的一行。**这一点是第 5 章推荐把 `wangyou` 降为 DLC 的前提。**

---

## 4. Q3 · 客户端 DLC 管理器功能边界

### 4.1 职责划分（三层，互不重叠）

```
┌─────────────────────────────────────────────────────────────┐
│ ① 内容分发层  js/dlc-store.js（新）                          │
│    · 拉 registry、列包、下载、校验、装/卸、启停、断点续传     │
│    · 存储：见 4.3                                         │
│    · 不认识"知识包"，不认识"写作插件"                        │
├─────────────────────────────────────────────────────────────┤
│ ② 资源注册层  js/dlc-loader.js（新，薄）                     │
│    · 把已下载的包注入运行时：<script> 注入 + <style> 注入     │
│    · 触发 world:init / 通知封面页刷新                        │
│    · 复用 js/lazy-boot.js 的 ensure() 与影子 Proxy 机制      │
├─────────────────────────────────────────────────────────────┤
│ ③ 用户内容层  js/dlc-manager.js（现有，不动）                │
│    · 玩家自建知识包 DLC（localStorage）                       │
│    · activateDLC / deactivateDLC / getDLCList                │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 与现有 `js/dlc-manager.js`（641 行，用户知识包）的共存

**两者名称相近、职责完全不同，必须在文档与代码里明确区分：**

| 维度 | `js/dlc-manager.js`（现有） | `js/dlc-store.js`（新增） |
|---|---|---|
| 管的东西 | **玩家自建的知识包**（世界书条目、预设、正则…） | **官方世界内容包 + 写作插件** |
| 存哪 | `localStorage`（`this.storageKey`） | IndexedDB / 文件系统（见 4.3） |
| 来源 | 玩家在应用内创建 / 导入 | 远端 GitHub 下载 |
| 挂载点 | `window.storyDLCManager` / `window.StoryDLCUI` | `window.DLCStore` / `window.DLCLoader` |
| 与 `StoryKnowledge` 的关系 | `activateDLC` → 把条目塞进 `window.StoryKnowledge` | 只注册世界级资源（`KB_PRESETS` / `WorldExt` / `GenreStoryConfig`） |

**命名建议：** 新模块用 `dlc-store` / `dlc-loader`（**store** = 存取与生命周期，**loader** = 注入注册），**不要**叫 `dlc-manager` —— 避免与 `storyDLCManager` 混淆。

### 4.3 与 `js/knowledge-manager.js`（1520 行）的关系

`knowledge-manager.js` 是**世界书的运行时消费者**，它已经写好了"本界知识库没就位就动态加载"的逻辑（`:104` 命中即兑现 / `:110-121` 动态 `<script>`）。DLC 化后只需要一处改动：

> **把 `js/kb/${g}.core.js` 这个相对路径，换成"先查本地已安装包，找不到再走远端 URL"。**

但**更好的做法是不改 `knowledge-manager.js`**：让 `dlc-loader` 在包安装时**就把它包里的世界书内容注册进 `window.KB_PRESETS`**，于是 `knowledge-manager.js:104` 的命中判断天然为真 → **一行都不用改**。

这正是 `build-dlc.mjs` 已有设计（`:5-9` 注释）的用意：包是自包含 JS，注入即注册。**DLC 化对 `knowledge-manager.js` 是零侵入的。**

### 4.4 功能边界表（做什么 / 不做什么）

| 功能 | `dlc-store` 负责 | 明确不负责 |
|---|---|---|
| 清单获取 | ✅ 多线路拉 `registry.json`，本地缓存，离线读缓存 | ❌ 不做清单签名（除非 7.4 启用） |
| 下载 | ✅ 进度条、指数退避重试、断点续传、并发上限 | ❌ 不做 P2P / BT |
| 校验 | ✅ sha256 校验（清单里的完整哈希） | ❌ 不做内容签名验证（除非 7.4 启用） |
| 安装 | ✅ 写本地存储 → 调 `dlc-loader` 注入 → 标记已装 | ❌ 不改 `configs/`、`js/kb/` 等**源目录**（DLC 内容独立存放，不污染源树） |
| 卸载 | ✅ 删本地包 + 卸载已注册的 `KB_PRESETS` 键 + 移除注入的 `<style>` | ❌ 不删源目录文件（本来就不在那儿） |
| 启用/禁用 | ✅ 禁用 = 不注入 + 从 `KB_PRESETS` 摘掉该界的键 | ❌ 不删文件（禁用后可秒级重开） |
| 离线可用 | ✅ 已装的包全在本地，断网照常玩 | ❌ 不保证"未装的包能离线装"（首次必须联网） |
| 进度持久化 | ✅ 已下载字节数落盘 | ❌ 不做跨设备同步（可用导出/导入包体兜底） |
| 升级 | ✅ 比对 `contentVersion` + `sha256`，只重下变化的包 | ❌ 不做包内文件级增量（`components[]` 为将来预留） |

### 4.5 装完之后世界如何热注册加载（链路已验证存在）

```
玩家点「安装 东方玄幻世界包」
  │
  ├─ dlc-store：下载 → sha256 校验 → 写本地存储
  │
  ├─ dlc-loader：注入 <script src="blob:…"> 或 <script> 内联文本
  │    └─ 包的运行时（build-dlc.mjs:129-143 生成）注册：
  │         window.__YJ_DLC_META__(meta)   → 记世界元信息
  │         window.__YJ_DLC_CSS__(name,css) → 建 <style data-yj-dlc-css>
  │         各源文件原样执行 → 注册 window.GenreStoryConfig / window.KB_PRESETS[genre] / window.WorldExt
  │
  ├─ 通知：`document.dispatchEvent(new CustomEvent('yj:dlc-installed', {detail:{id, genres}}))`
  │
  ├─ 封面页（cover-portal.js）监听该事件 → 把这批世界从"⬇ 下载"改成"▶ 进入"
  │
  └─ 玩家点世界 → studio.html?genre=doupocangqiong
       ├─ studio.html:1039 的 validGenres 白名单 ← ★ 必须改（见 8.2；并发实现已改为 :1012 运行时计算）
       ├─ studio.html:1064 动态注入 configs/doupocangqiong-config.js  ← ★ 必须改（见 8.2）
       └─ studio.html:1082 动态注入 js/world-ext/doupocangqiong-ext.js ← ★ 必须改（见 8.2）
```

**关键结论：DLC 的"注册"环节完全复用现有机制，`dlc-loader` 只需做"把包执行一遍"。** 真正要改的是 `studio.html` 里那三条硬编码相对路径（第 8.2 节 P0 项）。

### 4.6 下载器复用 `js/github-client.js`

| `github-client.js` 已有 | DLC 直接用途 |
|---|---|
| `github-client.js:22-24` 三线路镜像 | DLC 下载的线路表（raw + ghproxy×2） |
| `github-client.js:129-153` `downloadGistRaw(url)` | **可复用的多线路 raw 下载骨架**，只需把 URL 换成 DLC 包 URL |
| `github-client.js:51` `sleep(ms)` + 指数退避 | 重试退避 |
| `github-client.js:394` 断网队列（`yj_fanwork_queue`） | 断网时 DLC 下载入队，联网后补下（**需新增一个独立的队列键**，不要与二创队列混用） |
| `github-client.js:43` `headers(json)` | 鉴权头（DLC 下载**不需要 token**，匿名即可） |

**必须新增的：`downloadFile(url, {onProgress, resumeFrom})`**
`downloadGistRaw` 是文本下载，**没有进度回调、没有断点续传、没有 Range 请求**。DLC 包最大 4.53 MB，进度条体验必需，但 4.53 MB 单文件一次性下载其实足够快 —— **建议 v1 只做"整体下载 + 字节级进度"（`Content-Length` + `ReadableStream` 读），断点续传留到 v2**（避免过度设计）。若真要断点续传，需用 `Range: bytes=N-` 并在本地保留半截文件。

### 4.7 三端存储位置（差异与统一）

| 端 | 建议存储 | 可写文件系统？ | 实现 |
|---|---|---|---|
| **网页 / PWA** | **IndexedDB**（`yj_dlc_store` 库） | ❌ | 存包体文本（自包含 JS 是文本，直接存）+ 状态表。`localStorage` 只存状态与清单缓存（5 MB 配额够状态，不够包体） |
| **Electron 桌面** | 用户数据目录 `app.getPath('userData')/dlc/` | ✅ | 落盘为 `.js` 文件，`<script src="file://...">` 或读文本注入 |
| **Capacitor Android** | app 私有目录 `files/dlc/` | ✅ | 同桌面 |

**统一抽象：** 暴露 `DLCStore` 的 `read(id)` / `write(id, text)` / `remove(id)` / `list()`，底层三端各一套实现。**界面层只认这四个方法。**

**关键约束：**
- **Electron / APK 必须允许在应用沙箱外写 DLC？** —— 否。沙箱内足够（4.53 MB × 9 包 = 15 MB，用户目录放得下）。
- **APK 首次安装后，app 私有目录在应用更新时会被保留吗？** Capacitor 的 `files/` 目录在应用更新时保留（不随 APK 重装清空），**但用户在应用商店"卸载后重装"会清空** → DLC 需重新下载。这是可接受的（DLC 本就是按需下载内容）。
- **网页端 IndexedDB 有配额**（通常 ≥ 50 MB，Safari 约 1 GB 视设备）→ 15 MB 全部 DLC 装完无压力。

---

## 5. Q4 · 主体保留哪几个世界

### 5.1 保留标准（可判定，不靠口味）

本方案用**四条硬标准 + 一条加分项**，每条都能用代码/数据判定：

| 编号 | 标准 | 判定方式 | 结论 |
|---|---|---|---|
| **R1** | **代码里硬编码为默认/兜底的题材** | 全仓检索 `\|\| "free"` / `?genre=` / `genre=free` | 必留：`free` |
| **R2** | **某分类下唯一的题材**（否则该分类在主体永久为空） | 统计 `world-catalog` 各分类的世界数 | 必留：`earth`（真实地球世界仅 1 界）；`wangyou`（网游大世界仅 1 界）→ 见 R4 |
| **R3** | **玩卡卡池形态覆盖** | 实测各界 config 的 `identities` / `aptitudes` / `styles` / `perspectives` / `timelines` 条数 | 必留 4 个形态各一：`free`（自由卡池）/ `shrouding`（同人卡池）/ `earth`（现实卡池）/ `freeworld`（创世卡池 + `worldForge`） |
| **R4** | **与"主体=玩卡"相容** | 同 R3 的卡池测量 + 体积 | `wangyou` 实测 **0 identities / 0 aptitudes**（config 136 KB 全是别的），它的十五阶品级链在 KB 里而不在卡池里 → **不具玩卡形态**，且 1.43 MB 占主体一半 → **降为 DLC** |
| **R5**（加分） | **题材即选** | 玩家偏好 | 同形态内可按需增补，每增 1 界 ≈ +350 KB（纯 lore，KB 占 240 KB） |

**R1 与 R4 是本次勘察推翻既有 `build-dlc.mjs` 方案的两处**（详见 5.4）。

### 5.2 推荐名单（7 个）

> **说明**：本文档初稿推荐 6 个（不含 `cthulhu`）。勘察期间**并发实现**已落地 7 个主体界（含 `cthulhu`、含 `free`），与本文档的 **D1 裁决选项 (b)** 一致。本章按 7 界更新数据，**并采纳并发实现的名单** —— 它同样把 `free` 收进了主体（即本文档 R1 的结论），只多留了 `cthulhu`。

| # | 题材 key | 中文名 | 分类 | 体积 | 保留理由（证据） |
|---|---|---|---|---|---|
| 1 | `free` | 自由创作 | 自由创作·未分组 | **338 KB** | **R1 硬依赖**。全仓约 20 处硬编码兜底：`js/knowledge-manager.js:1`、`js/game-layer.js:11`、`js/gear-core.js:6`、`js/comm-core.js:6`、`js/dlc-manager.js:3`、`js/save-slots.js:17,138`、`js/world-bus.js:14`、`js/world-runtime.js:6`、`js/world-plus.js:6`、`js/opportunity-system.js:20`、`js/card-io.js:355`、`js/timeline-branch.js:11`、`js/reader-letters.js:108`、`js/semantic-engine.js:332`、`js/bonus-engine.js:191`、`js/planner.js:9`、`js/world-alive.js:21`、`js/world-ext/world-ext-core.js:6`；且 `studio.html:1040` 无效题材一律 `location.replace("studio.html?genre=free")`。**不含它 = 应用启动即白屏** |
| 2 | `earth` | 地球开放世界 | 真实地球世界 | **602 KB** | **R2 硬依赖**（该分类唯一）；**R3** 现实卡池形态，且实测卡池**最全**：`identities 16 / aptitudes 15 / styles 7 / timelines 15`（timelines 15 为全 39 界最高） |
| 3 | `freeworld` | 自由世界 | 自由创作·无界创世 | **383 KB** | **R3** 创世卡池形态：实测 `identities 14 / aptitudes 13 / styles 8`，且 config 独有 `worldForge` 字段 —— **"自建世界"能力是产品差异点，必须开箱可用** |
| 4 | `shrouding` | 遮天 | 原著同人·东方玄幻 | **437 KB** | **R3** 同人卡池形态代表：`identities 16 / aptitudes 15`（与 `earth` 并列最高档），东方玄幻是同人里体量与知名度双高的旗舰 |
| 5 | `cthulhu` | 克苏鲁恐怖 | 自由创作·未分组 | **389 KB** | **R5 题材即选**。卡池形态与 `free` 同族（`styles 11` 为最高档）；克苏鲁的"调查/规则驱动"玩法与玄幻修仙差异最大，开箱可用可覆盖玩法广度 |
| 6 | `wuxia` | 武侠仙侠 | 自由创作·未分组 | **349 KB** | **R5 题材即选**。中式武侠是玩家进入门槛最低的题材 |
| 7 | `scifi` | 科幻未来 | 自由创作·未分组 | **358 KB** | **R5 题材即选**。科幻与武侠构成题材两极 |

**主体内容合计：2.79 MB**（7 界）。

### 5.3 体量账

```
39 个可选世界内容总计                17.53 MB
├─ 主体（7 界）                       2.79 MB   ████████░░░░░░░░░░░░░░░░  15.9%
└─ DLC（32 界，9 个包）              14.74 MB   ░░░░░░░░░░░░░░░░░░░░░░░  84.1%
```

**DLC 包分布（按「分类::组」聚合，与 `build-dlc.mjs` 的分组口径一致）：**

| 包 | 大小 | 界数 | 内容 |
|---|---|---|---|
| `canon-01` | 4.53 MB | 11 | 原著同人 · 东方玄幻（斗破/完美/斗罗/武动/大主宰/元尊/万相/帝霸/武炼/圣墟/圣堂） |
| `canon-03` | 2.83 MB | 6 | 原著同人 · 都市现代（全职高手/重生都市修仙/龙族/全职法师/地摊卖大力/精神病院斩神） |
| `canon-02` | 2.23 MB | 5 | 原著同人 · 仙侠修真（凡人修仙传/仙逆/剑来/蛊真人/玄鉴仙族） |
| `canon-04` | 1.80 MB | 4 | 原著同人 · 诡秘无限（道诡异仙/轮回乐园/神秘复苏/诡秘之主） |
| `wangyou-01` | 1.43 MB | 1 | 网游大世界（寰宇纪元） |
| `canon-06` | 0.95 MB | 2 | 原著同人 · 科幻星海（吞噬星空/超神学院） |
| `free-01` | 0.36 MB | 1 | 自由创作 · 悬疑推理（**`free` 收进主体后，本包只剩 `mystery`**） |
| `canon-05` | 0.54 MB | 1 | 原著同人 · 末世寒潮（全球冰封） |
| `canon-07` | 0.42 MB | 1 | 原著同人 · 西幻魔导（黎明之剑） |

**最大单包 4.53 MB**，距 raw 的 100 MB 上限有 22× 余量，距 jsDelivr 的 50 MB 上限有 11× 余量。

**`free-01` 的构成变化（重要）：** `free` 收进主体后，`free-01` 只剩 `mystery` 一个界（369 KB）—— **一个 369 KB 的包只装一个界，分包粒度偏细**。建议二选一：
- (a) `mystery` 并入 `canon-01`（悬疑推理归到"东方玄幻"组不合适）—— 实际应**新建 `mystery-01` 独立包**并接受小包，或
- (b) 把 `mystery` 并入 **`free` 本体的包里**（即让 `free` 主体界 + `mystery` 合成一个 "free-01" 包，但 `free` 已在主体 → 逻辑矛盾）
- **推荐 (a) 接受独立小包**：0.36 MB 的下载在 4G 下不到 1 秒，独立包的语义清晰性比合并更重要。

### 5.4 与仓库既有 `build-dlc.mjs` 的差异（必须改）

| 项 | 既有 | 本方案 | 依据 |
|---|---|---|---|
| `CORE_GENRES` | `shrouding, earth, cthulhu, scifi, wuxia, freeworld`（6） | `free, shrouding, earth, cthulhu, scifi, wuxia, freeworld`（7） | **R1：`free` 是硬依赖，既有方案漏了 → 不改则应用启动白屏**。⚠️ **并发实现的 `dlc/registry.json` 目前仍是 6 界且缺 `free`，`studio.html:1012` 的 `CORE_FALLBACK` 却是 7 界 —— 两处不一致，见第 10 章** |
| `wangyou` | 在 DLC（`wangyou-01`） | **仍在 DLC** | 与既有方案一致；R4 判定不放主体 |
| `--check` 的分类丢失检查 | 死代码（`:206`） | 改为真检查 | `!dlcSet.has(g) && !coreSet.has(g)` 恒 false → `missing` 恒空 |
| 产物排除 | 未排除 | 加入 `sync-site-baseline.mjs` / `gen-content-manifest.mjs` 的排除表 | 见 1.4 |

**为什么保留 `cthulhu`、把 `mystery` 降为 DLC？**
`mystery` 与 `cthulhu` 的卡池形态完全相同（`9 ident / 9 apt / 11 styles / 10 pers`），差别只在 KB lore。`cthulhu` 的"调查/规则驱动"玩法与玄幻修仙差异最大，开箱可用可覆盖玩法广度；`mystery` 的调查玩法与 `cthulhu` 重叠度更高，降为 DLC 省的 369 KB lore 不影响卡能力。
**若负责人更看重"极简主体"**，把 `cthulhu` 降为 DLC 的代价是主体 2.79 MB → 2.41 MB（-389 KB），DLC 14.74 MB → 15.12 MB。这个取舍留给负责人裁决（见 D1）。


---

## 6. Q5 · 写小说外置可行性与耦合点清单（最重要）

### 6.1 验证方法（不是靠读文件印象，是靠全仓符号交叉）

```
步骤 1  提取写作侧 8 个文件引用的全部全局符号：
        grep -oE "(globalThis|window)\.[A-Za-z_$][A-Za-z0-9_$]*" <每个文件> | sort -u

步骤 2  提取玩卡核心 12 个文件【导出】的全局符号：
        grep -oE "(globalThis|window)\.[A-Za-z_$][A-Za-z0-9_$]*\s*=" <每个文件> | sort -u

步骤 3  提取玩卡核心 12 个文件【引用】的全局符号（查反向依赖）

步骤 4  对写作侧 8 个符号做全仓反向检索：
        grep -rnE "(window|globalThis)\.<符号>\b" js/ *.js

步骤 5  对每个反向引用逐行看上下文，判断有无守卫（window.X && / 可选链 / try-catch）
```

### 6.2 结论先行

> **写作侧对玩卡核心的"直接代码引用数 = 0"；玩卡核心对写作侧的"直接代码引用数 = 0"（唯一例外见 6.4 的 C11，且它在知识库 UI 而非玩卡引擎）。**
> **两边真正共享的是第三类东西：共享内核（`storyFramework` / `ImmersiveSuite` / `StoryKnowledge` / `MoChibi` / `showToast`）与回合循环（`user-input-handler.js`）。这些全部留在主体，外置写作不需要动它们中的任何一个。**

**步骤 2/3 的实测输出（原文）：**

```
=== card-hub.js exports ===        window.CardHub
=== card-io.js exports ===         window.CardIO
=== game-layer.js exports ===      window.GameLayer
=== combat-core.js exports ===     window.WRCombat
=== attribute-engine.js exports === window.AttributeEngine
=== gear-core.js exports ===       window.GearCore
=== bonus-engine.js exports ===    （G.BonusEngine = API，见 bonus-engine.js 尾部）
=== beast-system.js exports ===    window.BeastSystem
=== squad-system.js exports ===    window.SquadSystem
=== rpg-quests.js exports ===      window.RpgQuests
=== sim-core.js exports ===        window.SimCore
=== compare-engine.js exports ===  window.CompareEngine
```

```
=== creation-hub.js ===  ContentAdapters CreationHub GithubClient localStorage MoStore PatchEngine showToast StoryHub YJ_VER ZipWriter
=== draft-lab.js ===     ChannelHub DraftLab QualitySuite showToast storyFramework StoryResponseHandler VariableAI
=== creator-forge.js === callStoryAI CreatorForge showToast StoryKnowledge
=== chapter-nav.js ===   ChapterNav CraftMeter ImmersiveSuite showToast storyFramework
=== craft-meter.js ===   ChapterNav CraftMeter ImmersiveSuite storyFramework
=== mo-assistant.js ===  addEventListener buildStoryDigest ChannelHub ConfigModal DynamicWorld FileBridge ImmersiveSuite LeftRail MoAssistant MoChibi MoDevtools MoTools PhonePanel PluginRuntime showToast storyFramework StoryInspiration StoryKnowledge TokenUsage UIDialog VariableAI
=== character-studio.js === MutationObserver PersonalityCodex showToast storyFramework StoryImageGen StoryStance
=== plugin-runtime.js === FileBridge PluginRuntime showToast storyFramework StoryKnowledge YJ_DEBUG YJPlugins
```

**两组符号的交集 = 空集。** 写作侧引用的 `StoryKnowledge` / `storyFramework` / `showToast` / `ImmersiveSuite` / `MoChibi` / `PluginRuntime` / `ChannelHub` / `VariableAI` / `FileBridge` 全部属于共享内核或公共设施，玩卡核心引用的 `AttributeEngine` / `GearCore` / `BonusEngine` / `WorldExt` / `WorldRules` / `RealmRules` / `SemanticEngine` / `SlotRegistry` / `Celebration` 全部属于玩卡侧 —— **两侧没有共用任何一个业务引擎。**

### 6.3 耦合点清单（逐条带证据行）

> **判定口径：**
> **硬依赖（阻断外置）** = 缺了会**抛异常 / 白屏 / 功能永久不可用且无降级路径**。
> **软依赖（可用桩替代）** = 缺了只是**少一个功能 / 少一次提示**，调用点有守卫或能走降级分支。

#### 组 A · 共享内核（两边都碰，**全部留主体**，不构成外置障碍）

| # | 耦合点 | 方向 | 证据行 | 判定 |
|---|---|---|---|---|
| C1 | `storyFramework.storyState` | 双向 | 玩卡 10 处（`card-hub` / `card-io` / `game-layer` / `combat-core` / `attribute-engine` / `gear-core` / `beast-system` / `squad-system`）；写作 2 处（`draft-lab.js:35`、`character-studio.js:53`） | **软** —— 共享内核在主体，写作侧照常读得到 |
| C2 | `storyFramework.config` | 双向 | 玩卡 4 处；写作 1 处（`character-studio.js:53`） | **软** |
| C3 | `storyFramework.slotId` | 玩卡 3 处 | `card-io.js` 等 | **软** |
| C4 | `storyFramework.saveStory()` | 写作 | `plugin-runtime.js:118`：`window.storyFramework.saveStory && window.storyFramework.saveStory();` | **软** —— 已用 `&&` 守卫 |
| C5 | `ImmersiveSuite._state`（题材环境状态） | **双向** | 玩卡：`card-hub.js:11`（`window.ImmersiveSuite?._state?.gallery`）、`:79`、`:185-186`；`game-layer.js:115`、`:211`<br>写作：`chapter-nav.js:143`（`window.ImmersiveSuite && ImmersiveSuite._state || {}`）、`craft-meter.js:54`、`:122`（`.tensions`） | **软** —— 两侧写法不同但**都是 `&&` 守卫**；`ImmersiveSuite` 留主体 |
| C6 | `ImmersiveSuite.themes`（题材主题表） | 玩卡 | `game-layer.js:41`：`window.ImmersiveSuite && ImmersiveSuite.themes && (ImmersiveSuite.themes[genre] || ImmersiveSuite.themes.mystery) || null` | **软** |
| C7 | `ImmersiveSuite._audio` | 玩卡 | `game-layer.js:85`、`:153`：`window.ImmersiveSuite && ImmersiveSuite._audio ? ImmersiveSuite._audio("highlight") : null` | **软** |
| C8 | `MoChibi.say()`（桌面宠物气泡） | 玩卡 | `beast-system.js:150,171,179,248,275,482,494,500`；`squad-system.js:212,215,217,227,229,233,235,237,239` —— **全部形如 `if (window.MoChibi) MoChibi.say(...)`** | **软** —— 10 处逐一确认有守卫；缺 `MoChibi` 只是没气泡提示，玩卡逻辑不受影响 |
| C9 | `StoryKnowledge`（世界书） | 双向 | 玩卡 `card-hub.js`；写作 `creator-forge.js:240,260,516,550`、`plugin-runtime.js:125`（`window.StoryKnowledge && window.StoryKnowledge.search ? ... : []`） | **软** —— 共享内核留主体 |
| C10 | `showToast` | 双向 | 定义在 `story-framework.js:958`；两侧全部 `window.showToast && window.showToast(...)` | **软** |

#### 组 B · 核心 → 写作的调用点（**外置后必须仍然安全**）

| # | 调用点 | 证据行 | 判定 |
|---|---|---|---|
| **C11** | **`knowledge-manager.js` → `CreatorForge`** | `js/knowledge-manager.js:1004`：`<button class="btn-ghost btn-mini forge-entry" onclick="CreatorForge.open()" title="按模板建自设势力 / 人物 / 道具 / 技能…">🧬 原创设计</button>` | **★ 硬依赖 —— 全仓唯一一处无守卫引用。** 内联 `onclick` 里没有 `window.` 也没有 `&&`，`CreatorForge` 不存在时点击直接 `ReferenceError`。**这是外置 `creator-forge.js` 的唯一阻断点** |
| C12 | `user-input-handler.js` → `DraftLab`（多臂重写） | `js/user-input-handler.js:243-245`：`const callOnce = (msg) => window.DraftLab && DraftLab.multiArmed() ? DraftLab.runMulti(msg) : callStoryAI(msg, false, …);` | **软** —— `&&` 守卫 + **有 else 降级分支**（走常规 `callStoryAI`） |
| C13 | `user-input-handler.js` → `DraftLab`（责编自审） | `js/user-input-handler.js:427-429`：`if (window.DraftLab && fw.storyState.isStoryStarted) { window.DraftLab.onTurnComplete(reply, turnIdx).catch((e) => console.warn("[责编自审] 触发失败:", e)); }` | **软** —— `&&` 守卫 + `.catch()` 兜底 |
| C14 | `ai-message-builder.js` → `QualitySuite`（风格约束注入） | `js/ai-message-builder.js:407-408`：`const qs = window.QualitySuite; if (qs) { … }` | **软** —— 守卫。**但有行为降级**：缺失时不注入"文风/设定/节奏"三条约束 → 写作质量下降，**功能不崩**。须在设计文档中明示此降级 |
| C15 | `story-setup-wizard.js` → `CharacterStudio` | `js/story-setup-wizard.js:738`：`const run = () => { if (window.CharacterStudio && CharacterStudio.applyCanon) CharacterStudio.applyCanon(stance); };`<br>`:739`：`if (window.CharacterStudio && document.getElementById("csWrap")) run();` | **软** —— **双重守卫**（既判符号存在，又判 UI 容器存在） |
| C16 | `prompt-compiler.js` → `PluginRuntime` | `js/prompt-compiler.js:82-84`：`if (!_worldInitFired && window.PluginRuntime) { … window.PluginRuntime.emit('world:init', { genre: … }); }` | **软** —— 守卫；`plugin-runtime.js:146-150` 内部还有一层"插件抛错只停用该插件、不影响主流程"的容错 |
| C17 | `status-schema.js` → `PluginRuntime` | `js/status-schema.js:241-242`：`var P = window.PluginRuntime; if (P && P.collectStatusFields) { … }` | **软** —— 守卫；缺失则插件贡献的状态字段不显示 |
| C18 | `life-mode.js` → `MoAssistant` | `js/life-mode.js:166`：`if (window.MoAssistant && MoAssistant.send) MoAssistant.send(\`…\`);` | **软** —— 守卫 |
| C19 | `mo-tools.js` → `MoAssistant`（3 处） | `js/mo-tools.js:85`、`:127`（`try { if (window.MoAssistant && MoAssistant.send) … } catch (err) { toast("小云未就绪", "error"); }`）、`:170`（`if (window.MoAssistant) window.MoAssistant.send(…)`） | **软** —— 守卫 |
| C20 | `npc-spawn.js` → `MoAssistant` | `js/npc-spawn.js:484`：`if (window.MoAssistant && MoAssistant.send) MoAssistant.send(\`…\`);` | **软** —— 守卫 |
| C21 | `immersive-suite.js` → `MoAssistant` | `js/immersive-suite.js:2582`：`try { if (state.open) { … && window.MoAssistant && MoAssistant.closePanel) MoAssistant.closePanel(); } } catch(e){…}` | **软** —— 守卫 + try-catch |
| C22 | `mo-chibi.js` → `MoAssistant` | `js/mo-chibi.js:143`：`(_a = window.MoAssistant) == null ? void 0 : _a.openPanel();`<br>`:344`：`(_c = (_b = (_a = window.MoAssistant) == null ? void 0 : _a.getCfg) == null ? void 0 : _b.call(_a)) == null ? void 0 : _c.tts;` | **软** —— 可选链 |
| C23 | `comm-core.js` / `reader-letters.js` / `variable-ai.js` / `immersive-suite.js` → `ChannelHub` | `js/comm-core.js:474`：`window.ChannelHub && ChannelHub.canCall("troupe") ? await ChannelHub.call("troupe", msgs, opts) : await window.callOpenAI(msgs, opts);`<br>`js/reader-letters.js:74`、`:js/variable-ai.js:424-425`、`:js/immersive-suite.js:1603` 同形 | **软** —— 守卫 + **有 fallback 到 `callOpenAI`** |
| C24 | `studio.html` → `ChapterNav` / `CraftMeter`（工具面板入口） | `studio.html:788-790`：`case "toc": this.close(); (_f = window.ChapterNav) == null ? void 0 : _f.open(); return;`<br>`:792-794`：`case "meter": this.close(); (_g = window.CraftMeter) == null ? void 0 : _g.open(); return;` | **软（守卫在，但**缺提示**）** —— 符号不存在时**静默无反应**，玩家不知道"该装插件"还是"该刷新"。外置后必须补 toast 提示（对比 `studio.html:806-810` 的 `CreationHub` 写法就带了 `showToast("二创版块未就绪，请刷新页面", "error")`） |
| C25 | `studio.html` → `CreatorForge`（`?goto=forge` 路由） | `studio.html:551`：`else if (_goto === 'forge' && window.CreatorForge && CreatorForge.open) CreatorForge.open();`<br>`studio.html:556-557`：`_goto === 'dlc' ? 'StoryDLCUI' : 'CreatorForge'` → 走 `YJLazy.ensure(glob)` | **软** —— 守卫 |

#### 组 C · 写作侧内部耦合（外置时必须一起搬或留主体）

| # | 耦合点 | 证据行 | 判定 |
|---|---|---|---|
| C26 | `craft-meter.js` → `ChapterNav`（**跨懒加载分组**） | `js/craft-meter.js:92-96`（原文注释）：`/* v7.3.0：ChapterNav 是 YJLazy 懒加载代理，未就绪时 scan() 经代理返回 undefined，… */`；代码：`try { const scanned = window.ChapterNav && ChapterNav.scan ? ChapterNav.scan() : []; if (Array.isArray(scanned)) cards = scanned; } catch (e) { cards = []; }`<br>分组现状：`craft-meter.js` 在 **batch** 组（`studio.html` 的 `data-yj-group="batch"`），`chapter-nav.js` 在 **demand** 组 | **软** —— **已有成熟解法可照抄**：作者当年就为这个跨分组顺序问题写了注释 + 三重降级（`&&` 守卫 + `try-catch` + `Array.isArray` 校验）。外置后两者同属写作插件包，**同批注入，顺序问题自动消失** |
| C27 | `draft-lab.js` → `QualitySuite` | `js/draft-lab.js`：`(_d = window.QualitySuite) == null ? void 0 : _d.open("review");` | **软** —— 可选链 |
| C28 | `draft-lab.js` → `ChannelHub` / `VariableAI` / `StoryResponseHandler` | `js/draft-lab.js:20-21`：`const h = window.StoryResponseHandler; if (h && h.extractBody) return String(h.extractBody(raw) || "");` | **软** |
| C29 | `mo-assistant.js` → `LeftRail` / `TokenUsage` / `MoTools` / `MoDevtools` / `PhonePanel` / `DynamicWorld` / `UIDialog` / `ConfigModal` / `FileBridge` / `StoryInspiration` | `js/mo-assistant.js:171`（`var MD = window.MoDevtools;`）、`:202`（`window.LeftRail && typeof window.LeftRail.mode === "function"`）、`:266`（`window.TokenUsage && window.TokenUsage.get ? … : null`）、`:336,338,398,421`（`window.TokenUsage && window.TokenUsage.recordRequest(...)`） | **软** —— 逐条确认有守卫 |
| C30 | `character-studio.js` 的**存储落点** | `js/character-studio.js:20-23`：`ICON_KEY="yunjingHeroIcon"` / `LOOK_KEY="yunjingHeroLook"` / `PERSONA_KEY="yunjingHeroPersona"` / `TRAITS_KEY="yunjingHeroTraits"`；`:38` `function write(key, val) { try { localStorage.setItem(key, val); } catch(e){…} }`；`:70` `try { localStorage.setItem(TRAITS_KEY, JSON.stringify(a)); }` | **软（且是好消息）** —— **只写 localStorage，完全不碰 `storyState`**。→ 外置/装卸**不会丢玩家已填的角色设定** |
| C31 | `character-studio.js` 的**挂载点跨模式** | `js/character-studio.js:398`：`return $("wiz_heroSection")  // 小说模式主角设定区`；文件头注释：*「挂载：小说模式(wiz_heroSection)与扮演模式(身份设定台)都挂」*；`:458` `var mo = new MutationObserver(function () { if (findHost()) mount(); });` | **软，但影响归属决策** —— 它**跨小说/扮演两种模式**，属共享设施，见 6.5 |
| C32 | `creation-hub.js` 的**外部依赖集** | `js/creation-hub.js:5`（文件头注释）：`依赖：ZipWriter、GithubClient、storyFramework（读本机二创内容）`<br>`:15`：`globalThis.CreationHub = globalThis.StoryHub = {};`<br>`:219`：`var PE = globalThis.PatchEngine, ZW = globalThis.ZipWriter, CA = globalThis.ContentAdapters;`<br>`:221`：`if (!PE || !ZW || !CA) { toast('补丁组件未就绪，请刷新', 'error'); return; }`<br>`:306,308`：`(globalThis.MoStore || localStorage)`<br>`:489`：`baseVersion: (window.YJ_VER || 'unknown')` | **软** —— **它有现成的就绪检查**，且依赖的 `PatchEngine`/`ZipWriter`/`ContentAdapters`/`GithubClient` 全在主体 |
| C33 | `plugin-runtime.js` 的**沙箱边界** | `js/plugin-runtime.js:34-38`：`HOOKS = ['story:turn-start','story:turn-end','world:init','prompt:inject','status:extend','ui:panel','world:var-change']`；`CAPS = ['read-save','write-save','prompt','ui','net','kb']`<br>`:54`：`if (manifest.apiVersion && Number(manifest.apiVersion) > 1) return '插件要求的 apiVersion 高于本运行时（' + manifest.apiVersion + ' > 1）';`<br>`:146-150`：插件抛错 → `rec.error = …` + 停用该插件 + `showToast`，**"绝不影响主流程"** | **软** —— 已有能力声明 + 版本校验 + 故障隔离。外置写作插件直接套用这套机制即可 |
| C34 | `plugin-runtime.js` → `FileBridge`（发现玩家磁盘上的插件） | `js/plugin-runtime.js:195-196`：`var FB = window.FileBridge; if (!FB || !FB.hasRoot || !FB.hasRoot()) return { ok: false, reason: '未授权项目文件夹' };` | **软** —— 守卫 |
| C35 | `plugin-runtime.js` → `storyFramework` / `StoryKnowledge` | `js/plugin-runtime.js:109`：`return window.storyFramework ? window.storyFramework.storyState : null;`<br>`:115-118`：`var st = window.storyFramework.storyState; if (!st || !st.variables) return false; st.variables[k] = v; window.storyFramework.saveStory && window.storyFramework.saveStory();`<br>`:125`：`return window.StoryKnowledge && window.StoryKnowledge.search ? window.StoryKnowledge.search(q, n || 5) : [];` | **软** —— 全部守卫；共享内核留主体 |

### 6.4 硬依赖 / 软依赖汇总

| 判定 | 数量 | 条目 |
|---|---|---|
| **硬依赖（阻断外置）** | **1** | **C11** —— `js/knowledge-manager.js:1004` 内联 `onclick="CreatorForge.open()"`（全仓唯一无守卫引用） |
| **软依赖（可用桩/守卫替代）** | **34** | C1–C10、C12–C35 |

**硬依赖只有 1 处，且是 1 行代码。** 这是本轮勘察最重要的结论：**写小说外置的工程风险不在架构耦合，而在"入口 UI 与守卫的完整性"。**

### 6.5 归属决策：哪些能外置、哪些必须留主体

| 模块 | 体积 | 归属 | 依据 |
|---|---|---|---|
| `js/draft-lab.js` | 20.6 KB | **✅ 外置** | 纯写作（责编自审 / 多臂重写），仅软依赖（C12/C13/C27/C28） |
| `js/craft-meter.js` | 12.6 KB | **✅ 外置** | 纯写作（文本密度仪表），仅软依赖（C5/C26） |
| `js/chapter-nav.js` | 17.1 KB | **✅ 外置** | 纯写作（章节目录），仅软依赖（C5） |
| `js/quality-suite.js` | 34.3 KB | **✅ 外置** | 纯写作（文风/设定/节奏约束），仅软依赖（C14/C27） |
| `js/creator-forge.js` | 30.9 KB | **✅ 外置**（**需先解 C11**） | 纯创作（原创设计工坊），仅软依赖（C9/C11 硬） |
| `js/character-studio.js` | 26.3 KB | **⛔ 留主体** | **C31 跨模式**：同时挂载于"小说模式"与"扮演模式"（卡牌玩法的身份设定台）→ 不是纯写作功能 |
| `js/mo-assistant.js` | 51.4 KB | **⛔ 留主体** | **C18–C22**：被 `life-mode` / `mo-tools` / `npc-spawn` / `immersive-suite` / `mo-chibi` 五处核心模块调用；它是**通用助手**，不是写作专属 |
| `js/creation-hub.js` | 41.7 KB | **⛔ 留主体** | 二创分发生态入口；已是 `demand` 组（`studio.html`），体量小、外置收益低 |
| `js/plugin-runtime.js` | 14.8 KB | **⛔ 留主体** | **它是 DLC 机制的基础设施**：DLC/写作插件要注册模块、挂扩展点，靠的就是它。外置它等于把分发机制的钥匙也外置 |
| `js/channel-hub.js` | — | **⛔ 留主体** | C23 多模型通道，玩卡侧 `comm-core` 也用 |

**可外置合计：115,448 B ≈ 113 KB（5 个模块）**，`character-studio.css`（4.0 KB）**不随之外置**（它服务扮演模式）。
且 quality-suite / draft-lab / craft-meter / chapter-nav **各自运行期自注入 `<style>`**（`quality-suite.js:497-499` `if (!document.getElementById("qsStyle")) { const st = document.createElement("style"); … }`；draft-lab `dlStyle`；craft-meter `craftMeterStyle`；chapter-nav `chapterNavStyle`）→ **无独立 css 文件，外置零 CSS 残留**。`creator-forge` 的样式在共享的 `css/yunjing-theme.css` 里（`forgeModal` 样式所在），外置后残留几 KB，无害。

> **再次强调：113 KB。** 写小说外置**不减包体**。它的价值是：主体只保留"玩卡 + 共享内核"，写作成为一等公民的可插拔能力，且**未来写小说的功能扩张不再撑大主体**。

### 6.6 最小侵入拆分方案

**原则：5 个模块的内部代码一行不改。** 它们本来就是挂 `window` 的 IIFE（`draft-lab.js` 的 `const DraftLab = {...}`、`craft-meter.js` 的 `const CraftMeter = {...}`、`chapter-nav.js` 的 `const ChapterNav = {...}`、`quality-suite.js` 的 `const QualitySuite = {...}`、`creator-forge.js` 的 `var CreatorForge = ...`），注入即注册 —— **与 `build-dlc.mjs` 对世界包用的"自包含 JS + 注入即注册"是同一套机制**。

```
写小说插件包（新增，结构与 dlc/packages/ 同构）
  dlc/packages/writing-01.<sha8>.js
    ├─ __YJ_DLC_META__({kind:"writing-plugin", id:"writing-01", modules:[…]})
    ├─ __YJ_DLC_CSS__("writing-01.css", "…")     ← 可选
    └─ 5 个模块源码原样内联（draft-lab / craft-meter / chapter-nav / quality-suite / creator-forge）
```

**落地步骤（按依赖顺序，每步独立可上线）：**

| 步 | 动作 | 改动文件 | 验证口径 |
|---|---|---|---|
| **W1** | **解掉唯一硬依赖 C11** | `js/knowledge-manager.js:1004`：`onclick="CreatorForge.open()"` → `onclick="window.CreatorForge && CreatorForge.open()"`；**并把按钮的渲染改为"符号不存在则不渲染"**（否则玩家点了没反应 = 体验 bug，不只是技术 bug） | 断网/未装插件下打开知识库面板 → 按钮不出现；装上后按钮出现且可用 |
| **W2** | **给 3 个静默入口补提示** | `studio.html:788-790`（ChapterNav）、`:792-794`（CraftMeter）→ 参照同文件 `:806-810` 的 `CreationHub` 写法，补 `showToast("『责编自审』未安装，去扩展市场安装", "info")` | 点工具 → 未装时有明确提示 |
| **W3** | **写 `js/writing-plugin.js`**（新） | 复用 `js/github-client.js` 的多线路下载 + `js/lazy-boot.js` 的 `ensure()`/影子机制；提供 `window.WritingPlugin.list() / install(id) / enable(id) / disable(id) / isEnabled(id)`；安装后派发 `yj:writing-plugin-ready` 事件 | 安装后 5 个 `window` 符号全部出现；卸载后消失且入口有提示 |
| **W4** | **`build-dlc.mjs` 增加 writing-01 包** | `scripts/dlc/build-dlc.mjs`：新增 `WRITING_MODULES` 常量 + 一个独立的包构建分支（**注意：这 5 个模块源码在 `js/` 目录下，若同时留在 `js/` 就会重复**——见下方"必须同步的排除"） | `node scripts/dlc/build-dlc.mjs --check` 通过 |
| **W5** | **主体排除这 5 个模块** | `scripts/desktop/sync-site-baseline.mjs` 的 `EXCLUDE_DIRS` 无法按文件排除 → 需新增一个 `EXCLUDE_FILES` 或 `EXCLUDE_PATHS` 规则（如 `js/draft-lab.js` 等 5 个 + `js/character-studio.js` **不排除**）；`scripts/gen-content-manifest.mjs` 同理 | APK/EXE 内不再含这 5 个文件；`content-manifest.json` 也不含 |
| **W6** | **`studio.html` 移除这 5 个 `<script>` 标签** | 移除 `js/draft-lab.js`（demand 组）、`js/creator-forge.js`（demand 组）、`js/chapter-nav.js`（demand 组）、`js/quality-suite.js`（demand 组）、`js/craft-meter.js`（batch 组）的引用 | 主体启动时这 5 个符号不存在（预期）；装插件后出现 |
| **W7** | **CSS 兜底** | `css/character-studio.css` **留在主体**（服务扮演模式）；`css/yunjing-theme.css` 里的 forge 样式**留在主体** | 装插件后原创设计工坊样式正常 |

> **W4 + W5 + W6 必须同时做，否则会出"主体里有一份、外置包里又有一份"的重复**：同一模块被执行两次 → `window.DraftLab` 被覆盖重建 → `draft-lab.js` 的 `get()`/`save()` 读的是同一个 `localStorage` key（`storyDraftLab`），**功能上不会坏，但会浪费体积且难以排查**。

**替代方案（更保守，推荐给质量工程师做对照基线）：** **W6 不做**，即主体仍保留这 5 个 `<script>` 引用，但**改成 `demand` 组 + 加载后立刻自我禁用**（"已由插件接管"）。这样外置失败时主体仍能工作。代价是主体仍带 113 KB —— **但 113 KB 本来就不是重点**（见 6.5），换来的是零回归风险。

### 6.7 结论

| 问题 | 回答 |
|---|---|
| 写小说能外置吗？ | **能。** 硬依赖只有 1 处（1 行代码），软依赖 34 处全部有守卫或降级分支 |
| 需要动玩卡核心吗？ | **不需要。** 12 个玩卡核心模块对写作侧的直接引用为 0，`card-hub` / `combat-core` / `attribute-engine` / `gear-core` / `bonus-engine` / `beast-system` / `squad-system` / `rpg-quests` / `sim-core` / `compare-engine` / `game-layer` / `card-io` 一行都不用改 |
| 需要动共享内核吗？ | **不需要。** `storyFramework` / `ImmersiveSuite` / `StoryKnowledge` / `MoChibi` / `showToast` 全留主体 |
| 需要动回合循环吗？ | **不需要。** `user-input-handler.js:243-245` 与 `:427-429` 两处调用都已有 `window.DraftLab &&` 守卫，且 `:243` 有 else 降级分支 |
| 最大真实风险 | **不是架构耦合，是"外置后入口静默无反应"**（C24）。玩家点"责编自审"没反应 → 报 bug → 误判为外置失败。**必须在 W2 补提示** |
| 会不会丢玩家数据？ | **不会。** `character-studio` 只写 localStorage（C30）；`draft-lab` 写 `storyDraftLab`；`quality-suite` 写 `storyQuality`；`creator-forge` 写 `yunjingForgeTemplates` —— **全部是 localStorage 键，装卸插件不动它们** |

---

## 7. Q6 · 风险清单

> 按"会不会真的咬人"排序，不按理论严重度排序。每条给**触发条件 / 症状 / 缓解手段 / 责任步骤**。

### 7.1 【最高】SW 预缓存清单与 DLC 动态化直接冲突

| 项 | 内容 |
|---|---|
| **触发** | 实施 DLC 拆分的瞬间 |
| **证据** | `sw.js:71` `const GENRES = ["mystery",…,"menglongguojiang"]`（41 项）；`sw.js:77-82` 为每界生成 `configs/x-config.js` + `js/world-ext/x-ext.js` + `css/x-style.css` + `js/kb/x.core.js` + `js/kb/x.ext.js` **五条路径**；`sw.js:87` `const CORE2 = CORE.concat(GEN, [...])`。同时 `scripts/sync-precache.mjs:36-48` 以 `js/kb/_index.json` 的 genres（41 项）为真相源校验 `GENRES` 漂移 |
| **症状** | ①DLC 界的源文件不在磁盘上 → `sw.js` 预缓存这 200+ 条路径必然 404（被 `.catch` 吞掉，但白跑一轮）；②`scripts/sync-precache.mjs` 的「②死条目」检查会把 33 界的 165 条路径全部判为死条目 → **CI 每次都红**；③`sync-precache.mjs:74` 的「③漏预缓存」检查会反过来要求 studio.html 引用的文件必须在清单里 |
| **缓解** | **必须同步改造 `sw.js` + `sync-precache.mjs`**，两者一起改：<br>①`sw.js` 的 `GENRES` 收敛为**主体 6 界**（DLC 界不进预缓存 —— 它们是玩家主动下载的内容，本来就不该占用所有人的离线配额）；<br>②`GEN` 循环改为只对主体界生成路径；<br>③`sw.js:75` 的 `LIBRARY_GENRES` 排除逻辑保留（两个资料库无 `config.js`）；<br>④`sync-precache.mjs` 的真相源改为"主体界"集合，且新增一条检查："DLC 界的源文件不在磁盘上 → 属预期，不得判为死条目"；<br>⑤`sw.js:11` `SW_VER` 必须递增（文件头注释已明确警告：**"改动必须递增 SW_VER"，否则 PWA 用户永远命中旧缓存**） |
| **责任步骤** | 第 8.2 节 P0-3 |

### 7.2 【最高】DLC 内容混进安装包 / 热更清单（等于白拆）

| 项 | 内容 |
|---|---|
| **触发** | DLC 包构建到 `dlc/packages/` 之后，未同步排除 |
| **证据** | `scripts/desktop/sync-site-baseline.mjs:22-28` `EXCLUDE_DIRS` 无 `dlc`；`:35-37` `EXCLUDE_FILES` 只排 `*.zip/*.apk/*.exe/*.dmg/*.7z`（**`.js` 不排**）→ `dlc/packages/*.js`（15.12 MB）会进 `client/electron/build-resources/yunjing/dlc/`，再由 `client/electron/package.json` 的 `extraResources` filter `**/*` 整目录塞进 Windows 安装包。同理 `scripts/gen-content-manifest.mjs:29-38` 的 `EXCLUDE_DIRS` 无 `dlc`、`.js` 在 `INCLUDE_EXT` 内 → 33 个 DLC 源文件 + 9 个包会被列进 `content-manifest.json` |
| **症状** | APK / EXE 体积**不降反升**；玩家下载 485 MB 的包里包含了 30 个他永远不会用的世界 |
| **缓解** | ①`sync-site-baseline.mjs`：把 `dlc` 加入 `EXCLUDE_DIRS`（或新增按路径的排除表）；②`gen-content-manifest.mjs`：把 `dlc` 加入 `EXCLUDE_DIRS`；③**同时要把 33 界的源文件（`configs/x-config.js`、`js/kb/x.*.js`、`js/world-ext/x-ext.js`、`css/x-style.css`）也排除** —— 否则源文件仍会进包，体积只降一半；④新增 CI 检查：构建产物体积 + `dlc` 目录不得出现 |
| **责任步骤** | 第 8.2 节 P0-1 / P0-2 |

### 7.3 【高】`studio.html` 的题材白名单与三条硬编码路径（DLC 界装了也进不去）

| 项 | 内容 |
|---|---|
| **触发** | 玩家安装 `canon-01` 后点击"斗破苍穹" |
| **证据（勘察时）** | `studio.html:999` 原本是 `const validGenres = ["mystery",…,"shengtang"]`（39 项硬编码）；`:1000-1003` 不在表内 → `location.replace("studio.html?genre=free")`；`:1006` `css/${genre}-style.css`；`:1009` `configs/${genre}-config.js`；`:1016` `js/world-ext/${genre}-ext.js`；`js/knowledge-manager.js:120` `loadOne(\`js/kb/${g}.core.js\`)`<br>**⚠️ 勘察期间并发实现已把白名单改为运行时计算（`studio.html:1012` `CORE_FALLBACK` + `:1039`），本条剩余风险是"名单来源三方不一致"，见 10.2-M1** |
| **症状** | 玩家点了 DLC 世界 → **被静默踢回 `?genre=free`**，且封面页显示"已进入"却进不去。**这是最伤玩家信任的失败模式** |
| **缓解** | `studio.html:1012`/`:1039` 的白名单改为**运行时计算**：`主体界（内置常量） ∪ 已安装 DLC 的 genres`（从 `window.DLCStore.listInstalledGenres()` 取）。<br>`:1006/1009/1016` 三条路径改为**先查本地已安装包，命中则用本地 URL，否则用远端 URL**。建议抽一个 `js/world-source.js`：`resolveWorldAsset(kind, genre) → url`。<br>`js/knowledge-manager.js:120` 同理（**或采用 4.3 的零侵入方案**：安装时就把 KB 注册进 `window.KB_PRESETS`，让 `:104` 的命中判断天然为真 → **knowledge-manager.js 一行不改**） |
| **责任步骤** | 第 8.2 节 P0-4 |

### 7.4 【高】签名校验：sha256 只防传输损坏，不防包体被替换

| 项 | 内容 |
|---|---|
| **触发** | 有人拿到仓库写权限，或镜像被中间人劫持 |
| **证据** | 现状：`registry.json` 里没有 `sha256` 字段（既有 schema 1 完全没有），`dlc/packages/*.js` 由 `build-dlc.mjs` 生成（`:222-224`）后无任何签名步骤 |
| **症状** | 攻击者改了包体 → **同一份清单里的 sha256 也一起改** → 客户端校验通过 → 恶意世界设定注入玩家的提示词上下文。**这是一个内容注入面，不只是"游戏被改坏"** |
| **缓解（三档，按投入排序）** | **档 1（最低成本，建议本轮做）**：`registry.json` 增加 `sha256`；客户端下载后校验，不符即拒装并提示。**这挡不住"清单与包体一起被改"，但挡得住 CDN 截断/传输损坏/镜像串包**。<br>**档 2（推荐）**：清单本身签名 —— 私钥签名 `registry.json`，公钥内置在客户端（`js/dlc-store.js`）。玩家侧零配置。<br>**档 3**：包体逐个签名（Ed25519），公钥内置。成本最高，收益相对档 2 边际递减（清单已签名 ⇒ 包体哈希由签名清单担保） |
| **现状判断** | **本仓库是公开仓库、零后端、内容是"世界设定文本"。档 2 已足够。** 但要如实告知玩家：DLC 走公共 CDN + 公共仓库，**供应链信任的根在 GitHub 账号安全**，不在客户端校验 |
| **责任步骤** | 第 8.2 节 P1-3（档 1）；档 2/3 列入后续版本 |

### 7.5 【中】三端 DLC 存储位置差异

| 端 | 风险 | 缓解 |
|---|---|---|
| 网页 / PWA | IndexedDB 配额；Safari 隐私模式下 IndexedDB 可能不可用或被清 | 抽象 `DLCStore.read/write/remove/list`；IndexedDB 不可用 → 降级到 `localStorage`（仅够装 1~2 个包，提示用户）；包体是**纯文本**（自包含 JS），存 localStorage 无编码障碍 |
| Electron 桌面 | 用户数据目录在应用更新时被清空 → DLC 丢失 | 写 `app.getPath('userData')/dlc/`（**不是应用安装目录** —— 安装目录在 Windows 可能只读）；更新后校验 DLC 存在性，缺失则重新拉 |
| Capacitor Android | 用户"卸载后重装"→ app 私有目录清空 → DLC 全丢 | 接受（DLC 本就是按需下载内容）；提供"导出/导入 DLC 包体"让玩家自行搬运 |
| 三端共性 | **Electron 与 APK 的 DLC 目录不能被热更覆盖** | DLC 目录与应用版本目录**物理隔离**，升级应用不动 DLC |

### 7.6 【中】版本兼容矩阵

| 组合 | 状态 | 处理 |
|---|---|---|
| 旧应用（7.7.1）+ 新 DLC 包 | ⚠️ 包声明 `minAppVersion` 后可拒绝 | 客户端比对 `minAppVersion`，低于 → 提示"请先升级云境"，不装 |
| 新应用 + 旧 DLC 包 | ✅ 兼容 | `minAppVersion` 是下限，不是等值 |
| 新应用 + 无 manifest 的散装包 | ❌ | 拒装 |
| 主体世界（内置）+ 同名 DLC 包 | ⚠️ 冲突 | **主体优先**：已安装同名 DLC 时，主体版本生效；`dlc-store` 检测到 `genres` 与主体重叠 → 拒装并提示"该世界已内置" |
| 应用升级后世界书结构变了 | ⚠️ 缓存的 KB 格式过期 | KB 数据存 localStorage/IDB，有版本号；应用升级时按版本号迁移或重置（`story-framework.js` 已有 `SAVE_SCHEMA` / `SAVE_MIGRATIONS` 机制可参照） |

### 7.7 【中】"主体=玩卡"与"写小说外置"的定位冲突

| 项 | 内容 |
|---|---|
| **症状** | 外置写作后，玩卡玩家看到工具栏里的"责编自审/章节导航/文本仪表"入口 → 点了提示"未安装插件" → **首次体验变成"功能缺失"而不是"可扩展"** |
| **缓解** | ①**工具栏入口按"插件已装"动态显示**，未装时不占位；②首次进入"扩展市场"时**主动推荐写作插件**（对想写小说的人是价值，对只玩卡的人是噪音 —— 所以做成市场里的一个条目，不是启动弹窗）；③**主体必须仍能独立成立**：不装任何插件时，玩卡闭环完整可用 |
| **判定依据** | 共享内核（`storyFramework` / `ImmersiveSuite` / `StoryKnowledge`）全在主体 → 玩卡闭环不依赖任何写作插件 |

### 7.8 【低】两个 `dlc` 命名体系撞车

`js/dlc-manager.js` 管**玩家自建知识包**，`js/dlc-store.js` 管**官方世界包 + 写作插件**。名字相近 → 维护者容易改错文件。
**缓解：** 新模块统一用 `dlc-store`（存取与生命周期）/ `dlc-loader`（注入注册）/ `writing-plugin`（写作插件自举）；并在两份文件头各加一行互相指认的注释。

### 7.9 【低】`build-dlc.mjs --check` 的死代码

`:206`：`const missing = CORE_GENRES.filter((g) => !dlcSet.has(g) && !coreSet.has(g));` —— `coreSet` 恒含全部 `CORE_GENRES`，故该条件恒为 false，`missing` 恒为空数组，**"分类丢失"检查从不生效**。
**缓解：** 改为 `const missing = allGenres.filter((g) => !coreSet.has(g) && !dlcSet.has(g));`（真正检查"有世界两边都不属于"）。

### 7.10 【低】CDN 缓存导致"更新推不下去"

`raw.githubusercontent.com` 与 `jsDelivr` 都有 CDN 缓存；`jsDelivr` 的 `@main` 分支缓存尤其激进。
**缓解：** 文件名带内容哈希（`canon-01.3f2a1b9c.js`）→ 内容变则 URL 变 → 缓存必失效；清单同样带 `?v=<hash>`。**这是本方案已内置的设计，不作为独立风险**，列此仅为说明它为什么不是风险。

---

## 8. 实施清单

### 8.1 新增文件

| # | 路径 | 作用 | 体量估算 | 依赖 |
|---|---|---|---|---|
| N1 | `js/dlc-store.js` | 世界/写作插件的**存取与生命周期**：拉清单（多线路 + 缓存）、列包、下载（进度条 + 退避）、sha256 校验、装/卸/启停、状态持久化。三端存储实现（IndexedDB / userData / app files） | ~700 行 | `github-client.js`、`dlc-loader.js` |
| N2 | `js/dlc-loader.js` | **注入注册**：把已装包注入运行时（`<script>` / `<style>`），派发 `yj:dlc-installed` / `yj:dlc-removed` 事件，通知封面页刷新。复用 `lazy-boot.js` 的 `ensure()` 与影子 Proxy | ~250 行 | `lazy-boot.js` |
| N3 | `js/writing-plugin.js` | **写小说插件自举**：管理 5 个写作模块的装/卸/启停 + 入口 UI 的显隐与提示 | ~300 行 | `dlc-store.js`、`dlc-loader.js` |
| N4 | `js/world-source.js` | **世界资源寻址**：把 `configs/x-config.js` / `js/kb/x.*.js` / `js/world-ext/x-ext.js` / `css/x-style.css` 的路径解析统一为"本地已装 → 本地 URL；否则 → 远端 URL"。**避免在 `studio.html` 与 `knowledge-manager.js` 里各写一遍** | ~150 行 | `dlc-store.js` |
| N5 | `dlc/registry.json` | **已存在**，需升级到 schema 2（补 `registryVersion` / `contentVersion` / `sha256` / `components` / `minAppVersion` / `signature`） | ~450 行 | `build-dlc.mjs` |
| N6 | `dlc/packages/<id>.<sha8>.js` | **已存在 9 个**，需按新分组与哈希文件名重建 + 新增 `writing-01` | 9 包共 15.12 MB + 写作包 ~113 KB | `build-dlc.mjs` |
| N7 | `scripts/dlc/build-dlc.mjs` | **已存在**，需改：`CORE_GENRES`、`--check` 死代码、文件名加哈希、`components[]` 字段、`writing-01` 包分支 | 已 254 行 | — |
| N8 | `docs/dlc-architecture.md` | 本文档 | — | — |

### 8.2 改动现有文件

| 优先级 | # | 文件 | 改动 | 为什么必须改 |
|---|---|---|---|---|
| **P0** | C1 | `scripts/desktop/sync-site-baseline.mjs` | `EXCLUDE_DIRS` 加 `dlc`；**并排除 33 界 DLC 的源文件**（`configs/x-config.js` / `js/kb/x.*.js` / `js/world-ext/x-ext.js` / `css/x-style.css` —— 需新增按路径的排除规则，`EXCLUDE_DIRS` 只按目录名不够） | 7.2：否则 DLC 混进 EXE，体积不降反升 |
| **P0** | C2 | `scripts/gen-content-manifest.mjs` | `EXCLUDE_DIRS` 加 `dlc` + 同上 33 界源文件排除 | 7.2：否则 DLC 进热更清单 |
| **P0** | C3 | `sw.js` | `GENRES` 收敛为主体 6 界；`GEN` 循环只为主体界生成路径；**`SW_VER` 递增**（`:11`） | 7.1：否则 CI 红 + 预缓存 404 |
| **P0** | C4 | `scripts/sync-precache.mjs` | 真相源改为主体界；新增"DLC 界源文件缺失属预期"的白名单，避免误判死条目 | 7.1：同上 |
| **P0** | C5 | `studio.html` | `:999` `validGenres` 改为运行时计算（主体 ∪ 已装 DLC）；`:1006/1009/1016` 三条路径改走 `world-source.js` | 7.3：否则装了 DLC 世界也进不去 |
| **P0** | C6 | `js/knowledge-manager.js` | `:1004` `onclick="CreatorForge.open()"` → 加守卫 + 按钮按符号存在与否渲染 | 6.3 C11：**唯一硬依赖** |
| **P1** | C7 | `js/world-catalog.js` + `scripts/gen-world-catalog.mjs` | 生成的目录需支持"DLC 世界带下载徽标"（当前 39 界全部平铺，无 installed 标记）。**建议不改编 catalog 本体**（它仍是纯静态数据源），而在封面页 `cover-portal.js` 侧合并 registry 状态 | 3.4：世界列表要始终显示全部 39 界 |
| **P1** | C8 | `js/cover-portal.js` | 监听 `yj:dlc-installed` / `yj:dlc-removed`，把世界从"⬇ 下载"改成"▶ 进入"；新增"扩展市场"入口 | 4.5：热注册的可见性 |
| **P1** | C9 | `scripts/dlc/build-dlc.mjs` | `CORE_GENRES` → `["free","earth","freeworld","shrouding","wuxia","scifi"]`；修 `:206` 死代码；文件名加 sha8；写 `components[]`；新增 `writing-01` 分支 | 5.4 + 7.9 |
| **P1** | C10 | `js/github-client.js` | 新增 `downloadFile(url, {onProgress})`（`downloadGistRaw` 是文本下载，无进度）；新增**独立**的 DLC 断网队列键（不与 `yj_fanwork_queue` 混用） | 4.6：进度条 + 断网续传 |
| **P1** | C11 | `studio.html` | `:784-789` 给 ChapterNav / CraftMeter 入口补"未安装"提示（参照 `:795-797` 的 CreationHub 写法） | 6.3 C24 + 7.7：入口静默无反应是最伤玩家信任的失败 |
| **P1** | C12 | `js/dlc-manager.js` | **仅加文件头注释**：说明它管的是"玩家自建知识包"，与 `dlc-store.js` 的"官方内容包"职责不同 | 7.8：命名撞车 |
| **P2** | C13 | `js/lazy-boot.js` | 可选：暴露 `ensureAll` 供 DLC 批量注册复用 | 4.5 |
| **P2** | C14 | `package.json` | 新增脚本：`build:dlc` / `dlc:check` | 工程便利 |

### 8.3 分批落地顺序（每批独立可上线、可回滚）

| 批次 | 内容 | 可上线性 | 回滚方式 |
|---|---|---|---|
| **B0** | **只做工具链，不动运行时**：`build-dlc.mjs` 修 `CORE_GENRES` + 死代码 + 哈希文件名 + `components[]`；`registry.json` 升 schema 2 | ✅ 纯仓库侧，客户端无感 | `git revert` |
| **B1** | **只做排除，不做功能**：C1 / C2 / C3 / C4 四处排除。**效果：安装包立刻变小**（33 界内容不再进包），但 DLC 尚不可下载 | ✅ 关键：**这一步单独就有减包体效果**，且风险最低 | `git revert` 四处 |
| **B2** | **客户端 DLC 运行时**：N1 / N2 / N4 + C5 / C7 / C8 + C10。玩家可下载并安装世界包 | ✅ | 关掉扩展市场入口 |
| **B3** | **写小说外置**：C6（解硬依赖）+ C11（入口提示）+ N3 + `writing-01` 包 + 按 W5/W6 决定是否移除主体 `<script>` 引用 | ⚠️ 需先有 B2 | 恢复主体 `<script>` 引用 + 卸载插件 |
| **B4** | **签名与加固**：档 2（清单签名，公钥内置客户端） | ✅ | 退回档 1 |

> **强烈建议 B0 → B1 → B2 → B3 的顺序，不要跳步。** B1 是"零功能风险、纯减包体"的一批 —— 即使后面的 DLC 功能全部延期，**B1 单独就能让 APK / EXE 显著变小**，这是本方案最快能兑现的收益。

---

## 9. 未验证项与设计假设

> **这一章与前面的"已验证事实"是分开的。没查出来的问题 ≠ 不存在问题。**

### 9.1 本文档中属于"设计假设"（未实测）的部分

| # | 假设 | 影响面 | 验证方式 |
|---|---|---|---|
| A1 | **Capacitor APK 的构建脚本能按需排除 `dlc/` 与 DLC 源文件** | APK 瘦身 | 本次 checkout 中 `client/capacitor-app/www/` 为空，**未找到填充 `www/` 的脚本**（`scripts/` 下无 capacitor 相关脚本）。需向构建负责人确认 APK 的 `www` 填充流程 |
| A2 | **`dlc/packages/*.js` 能被 `<script>` 直接注入而不触发 CSP / 跨域问题** | DLC 安装 | Electron 的 `file://` 与 Capacitor 的 `https://localhost` 下注入本地脚本的策略未实测 |
| A3 | **单包 4.53 MB 的下载在目标网络下可接受** | 安装体验 | 未做弱网实测。建议下载时给"大小 + 预计耗时"提示 |
| A4 | **`jsDelivr` 对本仓库的 774 MB 体量能持续稳定服务** | 镜像可用性 | 团队已实测 200，但**长期稳定性未验证**。故本方案只把它当第 4 条镜像，不作主链路 |
| A5 | **`raw.githubusercontent.com` + 两条 ghproxy 在玩家实际网络下的成功率** | 下载成功率 | `github-client.js:22-24` 已有这套多线路，说明二创下载已在用；但**未做过成功率统计** |
| A6 | **玩家真的会下载 15 MB 的 DLC 包** | 产品假设 | 零数据。若无人下载，则世界 DLC 化的收益为 0（成本却已付）。**建议 B2 上线后埋点：扩展市场的曝光 → 点击 → 完成安装 漏斗** |
| A7 | **"写小说"的功能边界就是本方案列的 5 个模块** | 外置范围 | 用户口中的"写小说"可能还包括 `draft-lab` 之外的东西（如 `st-import.js` 的世界书导入导出、`preset-io.js`、`regex-io.js`、`yunqi-*` 系列）。本方案按题面给的 8 个文件划界，**未与用户逐一确认** |
| A8 | **主体保留 6 个世界是用户可接受的** | 产品 | `free`/`earth`/`freeworld`/`shrouding` 是硬性或形态必需；`wuxia`/`scifi` 是"题材即选"加分项。**若用户希望克苏鲁/悬疑开箱可用，加回 `cthulhu` 的代价是 +389 KB** |
| A9 | **DLC 包的更新频率预期** | 运维 | 假设 ≤ 1 次/周（远低于 GitHub 6 次/分钟 push 限流）。未与内容团队确认 |
| A10 | **签名采用档 2（清单签名）足够** | 安全 | 未做威胁建模。档 1（sha256）挡不住"清单与包体一起被替换" |

### 9.2 本轮**没有**检查到的方面（可能有遗漏）

| # | 未检查 | 为什么可能重要 |
|---|---|---|
| U1 | **`assets/` 目录（视频 469 MB + 地图图 139 MB）的下载与离线策略** | APK 485 MB 的**大头**在这里，不是世界内容（17.53 MB）。`sync-site-baseline.mjs:27` 已把 `assets/videos/` 与 `assets/map-art/` 排除出离线基线，"改由 App 首次联网按需下载/CDN 直取"—— 但**这条链路的完整性本轮未验证**。**如果 APK 体积是首要目标，优先级应该是 `assets/` 而不是 DLC** |
| U2 | **`client/electron/dist/`（1.2 GB 本地产物）与 `client/electron/build-resources/yunjing/` 的实际差异** | 打包基线的真实内容可能与仓库根不一致 |
| U3 | **`tests/` / `test/` 目录的既有测试是否覆盖 `studio.html` 的题材加载链路** | 若有，改 `validGenres` 可能触发既有测试失败 |
| U4 | **`js/kb/_index.json`（41 项）与 `world-catalog.js`（39 界）的关系** | 两个真相源：前者含 2 个资料库，后者不含。DLC 化时哪个是"世界"的权威列表需要统一（现有 `build-dlc.mjs:66-82` 用的是 `world-catalog.js`，而 `sync-precache.mjs:36-48` 用的是 `_index.json`） |
| U5 | **上架审核对"运行时下载内容"的合规要求** | APK / 商店对"运行期从公网下载代码并执行"（DLC 包是可执行 JS）通常有额外声明要求。**这可能是一条真实的发行风险，且完全在技术方案之外** |
| U6 | **`js/atlas-supplement.js`（1.16 MB）等其他大文件的归属** | 它是 38 界的静态据点表，随世界走还是留主体？本方案未纳入 |

### 9.3 需要负责人裁决的三个点

| # | 决策点 | 选项 | 建议 |
|---|---|---|---|
| **D1** | 主体是否加回 `cthulhu` | (a) 6 界 2.41 MB（当前推荐）；(b) 7 界 2.80 MB | 倾向 (a)。`cthulhu` 与 `free`/`wuxia`/`scifi` 的卡池形态完全同族，差异在 KB lore；DLC 一键下载的体验损失极小 |
| **D2** | 写小说外置采用"激进"还是"保守"方案 | (a) **激进**：主体移除这 5 个 `<script>`（W6 做）；(b) **保守**：主体保留引用，改 demand + 自我禁用 | 倾向 (b)。**省下的 113 KB 不是重点，零回归风险才是重点** |
| **D3** | DLC 包的签名档位 | 档 1（sha256）/ 档 2（清单签名）/ 档 3（包体签名） | 倾向 **档 2**。但须先确认 U5（商店合规）—— 若合规要求更高，可能需要档 3 或"预置公钥 + 审核制清单" |

---

## 10. 与并发实现的对照与待收口清单

> **背景**：本文档勘察期间，**另一路实现已同时落地**（`git status` 显示 `studio.html` +141 行、新增 `js/dlc-registry.js` / `js/dlc-content-ui.js`、33 界源文件被移入 `dlc/src/`、9 个包与 `dlc/registry.json` 已重建）。
> 本章做两件事：① 承认并对齐已完成的部分；② 列出**实测出来的、当前实现与本文档建议不一致或缺失的点**。
> **本章所有结论均为实测**，每条给文件与行号。

### 10.1 已落地且与本文档一致的部分（可直接采纳）

| 事项 | 实现位置 | 与本文档的关系 |
|---|---|---|
| **分发走仓库 `dlc/packages/` + raw.githubusercontent** | `js/dlc-registry.js:10`（注释）、`:43-45`（raw 镜像构造） | ✅ 与 2.2 推荐一致 |
| **包体是自包含单文件 JS，注入即注册，不需解压器** | `js/dlc-registry.js:13-15`（注释）、`dlc/packages/*.js`（`__YJ_DLC_META__` / `__YJ_DLC_CSS__` 运行时） | ✅ 与 1.3 继承的 `build-dlc.mjs` 设计一致 |
| **包体存 Cache Storage，虚拟 URL `https://yj.local/dlc/<id>.js`** | `js/dlc-registry.js:133-159`（Cache Storage 段）、`:242,310,325` | ✅ **比本文档提的 IndexedDB 更简洁**（包体是纯文本，Cache API 可直接存 Response）。**Electron 下已验证可用**：Electron 通过 `http://127.0.0.1:<port>/` 加载（`client/electron/main.js:597`），是 http origin 而非 `file://` → `caches` 可用 |
| **清单有本地缓存 + 最大年龄 + 离线兜底** | `js/dlc-registry.js:169`（`loadRegistry(opts)`）、`:193-201`（localStorage 缓存 + 离线空清单兜底） | ✅ 对应 3.4 的"先渲染缓存、后台拉新" |
| **主体名单 = 内置名单 ∪ 已装 DLC 的世界** | `studio.html:1012`（`CORE_FALLBACK`）、`:1014-1035`（用 `window.DLCR.installedList()` / `installedGenres()` 扩展） | ✅ **正是 7.3 的方案**（运行时计算白名单），且已带离线兜底 |
| **DLC 源文件物理移出主体目录（`dlc/src/`）** | `git status`：`configs/*.js` 等 33 界源文件为 `D`（已删），`dlc/src/configs/` 等已建 | ✅ **比本文档建议的"排除列表"更彻底** —— 源文件不在根目录，天然不进包 |
| **扩展市场 UI 已实现下载进度与卸载** | `js/dlc-content-ui.js:168-175`（`loadRegistry` + `onProgress`）、`:188-221`（下载/进度/卸载）、`:235`（`window.YJDLCUI`） | ✅ 对应 4.1 / 4.4 |
| **镜像已做多线路** | `js/dlc-registry.js:38`（jsDelivr）、`:43-45`（raw） | ⚠️ 方向相反，见 10.3-M4 |
| **`free` 已被补进主体名单** | `studio.html:1012` `CORE_FALLBACK` 含 `"free"` | ✅ **正是本文档 R1 的结论**，实现者独立发现并修复了这个硬依赖 |

### 10.2 ⚠️ 当前实现与本文档不一致 / 缺失的 6 项（实测，按优先级）

#### M1 🔴 `dlc/registry.json` 的主体名单漏了 `free`，且 `free` 内容在主体与 DLC 各存一份

| 项 | 内容 |
|---|---|
| **实测** | `dlc/registry.json` → `core.genres = ["shrouding","earth","cthulhu","scifi","wuxia","freeworld"]`（**6，无 `free`**）<br>`studio.html:1012` → `CORE_FALLBACK = ["shrouding","earth","cthulhu","scifi","wuxia","freeworld","free"]`（**7，有 `free`**）<br>`free-01` 包 → `genres = ["mystery","free"]`（**含 `free`**）<br>磁盘 → `configs/free-config.js` / `js/kb/free.core.js` / `js/kb/free.ext.js` / `js/world-ext/free-ext.js` / `css/free-style.css` **五个文件仍在主体根目录**（`git status` 中它们既不是 `D` 也不是新增 —— **从未被移入 `dlc/src/`**） |
| **三个后果** | ①**名单三处不一致**：`registry.json` 说 `free` 是 DLC，`studio.html` 说 `free` 是主体，`build-dlc.mjs` 的 `CORE_GENRES` 仍是 6 界 —— 三处必须统一；<br>②**内容重复 338 KB**：`free` 的源文件在主体（能直接加载 ✅），同时又被打进 `free-01` 包（玩家装了这个包会得到**第二份** `free`）；<br>③**清单里的 `core.genres` 不可信**：`studio.html:1021-1030` 会用 `reg.core.genres` 覆盖 `validGenres` —— 一旦 registry 拉到（网络可用时必然拉到），`validGenres` 会被**缩回 6 界并丢掉 `free`** → `studio.html:1039-1040` 的校验失败 → `free` 题材被踢走。**`free` 是约 20 处硬编码兜底题材**（清单见 5.2），一旦走这条路径，应用主流程崩 |
| **修法（3 处，缺一不可）** | ①`scripts/dlc/build-dlc.mjs` 的 `CORE_GENRES` 加 `"free"`；<br>②`dlc/registry.json` 的 `core.genres` 重建后含 `"free"`；<br>③`free-01` 包移除 `free`（只留 `mystery`），并把 `free` 的 5 个源文件**保持留在主体**（不进 `dlc/src/`） |
| **回归口径** | 联网启动 → 进入 `studio.html?genre=free` → 必须**不被踢走**、世界书正常加载；离线启动同 |

#### M2 🔴 `dlc/` 整目录（32 MB）会被 `sync-site-baseline.mjs` 拷进 Electron 安装包

| 项 | 内容 |
|---|---|
| **实测** | `du -sh dlc/` = **32 MB**（= `dlc/src/` 源文件 15 MB + `dlc/packages/` 成品包 15 MB）<br>`scripts/desktop/sync-site-baseline.mjs:22-28` 的 `EXCLUDE_DIRS` **不含 `dlc`**；`:35-37` 的 `EXCLUDE_FILES` 只排 `*.zip/*.apk/*.exe/*.dmg/*.7z`（**`.js` 不排**）→ `dlc/src/**/*.js` 与 `dlc/packages/*.js` 全部会被拷进 `client/electron/build-resources/yunjing/dlc/`，再由 `client/electron/package.json` 的 `extraResources`（filter `**/*`）塞进 Windows 安装包 |
| **后果** | **EXE 体积不降反升**：主体已减掉的 15 MB 世界内容，以 `dlc/src/` + `dlc/packages/` 双份形式回到包里（+32 MB） |
| **修法** | `sync-site-baseline.mjs` 的 `EXCLUDE_DIRS` 加 `'dlc'`（整目录排除，一行）。**同时** `scripts/gen-content-manifest.mjs` 的 `EXCLUDE_DIRS`（`:35-38`）也要加 `'dlc'` —— 否则 33 界源文件 + 9 个包会进 `content-manifest.json` 热更清单 |
| **回归口径** | 构建后检查安装包内**不存在** `dlc/` 目录；`content-manifest.json` 的 `files` 里**不含** `dlc/` 任何路径 |

#### M3 🔴 `sw.js` 预缓存清单与 DLC 源文件移出直接冲突（7.1 的实例化）

| 项 | 内容 |
|---|---|
| **实测** | `sw.js:71` `GENRES` 仍是 41 项全量；`:77-82` 为每界生成 5 条路径 → 其中 32 界（DLC）的 `configs/x-config.js` / `js/kb/x.*.js` / `js/world-ext/x-ext.js` / `css/x-style.css` **已被移出磁盘**（`dlc/src/`）→ 这些路径成为**死条目**<br>`scripts/sync-precache.mjs:36-48` 以 `js/kb/_index.json` 的 genres（41 项）为真相源 → 「②死条目」检查会把这 160 条全判为死 → **CI 红** |
| **修法** | ①`sw.js` 的 `GENRES` 收敛为**主体 7 界**（DLC 内容是玩家主动下载的，不该占所有人的离线配额）；②`GEN` 循环只为主体界生成路径；③`sw.js:75` 的 `LIBRARY_GENRES` 排除逻辑保留；④`sw.js:11` **`SW_VER` 必须递增**（文件头注释已明写"改动必须递增 SW_VER"，否则 PWA 用户永远命中旧缓存）；⑤`sync-precache.mjs` 的真相源改为"主体界"，并新增白名单："`dlc/src/` 下的文件不在磁盘上属预期，不得判为死条目" |
| **回归口径** | `node scripts/sync-precache.mjs` 退出码 0；`node scripts/sync-precache.mjs --json` 无死条目 |

#### M4 🟡 镜像顺序相反：jsDelivr 优先 vs raw 优先

| 项 | 内容 |
|---|---|
| **实测** | `js/dlc-registry.js:38`：`return "https://cdn.jsdelivr.net/gh/AYun07/yunjing@" + (tag || "main") + "/" + file;`（jsDelivr 在前）<br>`:43-45`：`raw.githubusercontent`（在后） |
| **问题** | ①本仓库已跟踪 **774 MB**（404 个 `assets/videos/` + `assets/map-art/`），**已处于 jsDelivr 的服务边界附近**，不宜把单点压在它上面；②jsDelivr 的 `@main` 分支缓存比 raw 更激进，**更新推不下去的窗口更长**；③`js/dlc-registry.js:32` 的注释自己承认"raw CDN 缓存不保证及时更新"—— **但 jsDelivr 更激进**，等于选了更差的那个当主链路 |
| **修法** | 顺序改为 **raw → ghproxy.net → gh-proxy.com → jsDelivr**（与本文档 2.2 一致；`ghproxy.net` / `gh-proxy.com` 是 `github-client.js:22-24,133-134` 已在用的国内线路，实测对本仓库可用） |
| **验证口径** | 断网重连后，从四条线路各取一次 `dlc/packages/canon-01.js`，比对 sha256 一致 |

#### M5 🟡 包文件名无内容哈希 + 清单无 `sha256`（7.4 与 2.2 的破缓存机制未落地）

| 项 | 内容 |
|---|---|
| **实测** | `dlc/packages/` 下文件名是 `canon-01.js` … `wangyou-01.js`（**无哈希后缀**）；`dlc/registry.json` 的包字段为 `id, name, desc, bytes, file, genres, worlds`（**无 `sha256`**） |
| **后果** | ①**CDN 缓存导致包体更新推不下去**：内容改了但 URL 没变 → CDN 继续吐旧文件 → 玩家拿到的还是旧世界设定，而界面显示"已是最新"；②**无法校验下载完整性**：只能靠 HTTP 状态码 |
| **修法** | ①包文件名改为 `<id>.<sha8>.js`（sha256 前 8 位），`registry.json` 的 `file` 字段同步；②`registry.json` 的包对象增加 `sha256`（完整哈希）；③客户端下载后校验，不符即拒装并提示（7.4 档 1） |
| **注意** | 改文件名后，**旧的 `dlc/packages/*.js` 要清理**（`build-dlc.mjs:215-221` 已有"清理旧包"逻辑，但它的 keep 集合按 `<id>.js` 匹配，改名后需同步改匹配规则） |

#### M6 🟡 `registry.json` schema 仍是 v1，缺 4 个字段

| 项 | 内容 |
|---|---|
| **实测** | `dlc/registry.json` → `schema: "yj-dlc-registry/1"`，顶层键 `schema, appVersion, generatedAt, core, packages`；包对象键 `id, name, desc, bytes, file, genres, worlds` |
| **缺失** | ①`registryVersion`（清单结构版本，客户端需判断"这份清单我认不认得"）；②`contentVersion`（**包体自己的版本**，与 `appVersion` 解耦 —— 3.3 的核心价值，DLC 更新不要求应用发版）；③`components[]`（包内文件清单 → 按文件粒度增量更新 + 精确卸载清理）；④`minAppVersion`（运行时兼容下限） |
| **修法** | 升 `yj-dlc-registry/2`，字段定义见 3.1。**注意：`js/dlc-registry.js:201` 的离线兜底空清单写死了 `{ schema: "yj-dlc-registry/1", packages: [], core: { genres: [] }, offline: true }` → 升级 schema 时这行要同步改**，否则离线态的清单版本号与远端不一致 |
| **兼容性** | `dlc-registry.js` 现在对 schema 无强校验 → 升到 v2 是**向后兼容**的（老客户端读 v2 会忽略未知字段）。但一旦给 `core.genres` 加了语义，必须在客户端加校验 |

### 10.3 本文档尚未被并发实现覆盖的部分（仍待做）

| # | 事项 | 依据 | 状态 |
|---|---|---|---|
| P1 | **写小说外置**（第 6 章全套：W1 解硬依赖 → W7） | 6.6 | ⬜ 未开始。**`js/dlc-manager.js:1004` 式的内联 `onclick="CreatorForge.open()"` 仍在 `js/knowledge-manager.js:1004`** |
| P2 | **签名校验**（档 1 的 `sha256`；档 2 的清单签名） | 7.4 | ⬜ 未开始（M5 只解决了"校验"的一半，"防替换"未做） |
| P3 | **`studio.html:788-794` 工具入口的"未安装"提示** | 6.3 C24 | ⬜ 未做（当前是 `== null ? void 0 : _f.open()` 静默无反应） |
| P4 | **`js/world-catalog.js` / `cover-portal.js` 的 DLC 徽标与热刷新** | 3.4 / 4.5 | ⬜ 未确认（`js/dlc-content-ui.js` 已有独立 UI，但封面页的"⬇ 下载"徽标与 `yj:dlc-installed` 事件联动未确认） |
| P5 | **`sw.js` / `sync-precache.mjs` 的主体界收敛** | 7.1 / M3 | ⬜ 未做 |
| P6 | **`sync-site-baseline.mjs` / `gen-content-manifest.mjs` 排除 `dlc`** | 7.2 / M2 | ⬜ 未做 |
| P7 | **`build-dlc.mjs --check` 的死代码** | 7.9 | ⬜ 未做 |
| P8 | **三端存储差异的落地验证**（Capacitor 的 Cache Storage 配额与 Electron 的 SW 行为） | 7.5 | ⬜ 未验证 |

### 10.4 收口后的验收清单（给质量工程师）

| # | 验收项 | 口径 | 关联 |
|---|---|---|---|
| V1 | 主体名单三处一致 | `build-dlc.mjs` 的 `CORE_GENRES` == `registry.json` 的 `core.genres` == `studio.html` 的 `CORE_FALLBACK`（**三者都含 `free`**） | M1 |
| V2 | 无重复内容 | 任一题材的源文件**要么**在主体根目录，**要么**在 `dlc/src/`，**不可两处都有**；`free` 必须在主体 | M1 |
| V3 | 安装包不含 DLC | 构建后检查 EXE / APK 内**无** `dlc/` 目录；`content-manifest.json` 的 `files` **无** `dlc/` 路径 | M2 |
| V4 | 预缓存守卫通过 | `node scripts/sync-precache.mjs` 退出码 0 且**无死条目**；`sw.js` 的 `SW_VER` 已递增 | M3 |
| V5 | `free` 题材可用 | 联网 + 离线两种情况下 `studio.html?genre=free` 都不被踢走，世界书正常加载 | M1 |
| V6 | 四条镜像一致 | 四条线路取同一个包，sha256 相同；且**主链路是 raw** | M4 |
| V7 | 破缓存有效 | 改包内容 → 重生成 → 文件名 hash 变化 → CDN 必取新文件 | M5 |
| V8 | 完整性校验 | 故意破坏一个字节 → 客户端拒装并给出明确提示 | M5 |
| V9 | 离线可用 | 断网 → 已装世界照常进入 → 未装世界显示"需下载"而非报错 | 7.5 |
| V10 | 写小说外置 | 未装写作插件时：玩卡闭环完整、写作工具入口有**明确提示**（不是静默无反应） | 第 6 章 / P1、P3 |

---

## 附录 A · 一页速查

```
┌─ 主体（随安装包）────────────────────────────────────────┐
│  共享内核：story-framework / immersive-suite /           │
│           knowledge-manager / mo-chibi / plugin-runtime │
│  玩卡核心：card-hub / card-io / game-layer /            │
│           combat-core / attribute-engine / gear-core /  │
│           bonus-engine / beast-system / squad-system /  │
│           rpg-quests / sim-core / compare-engine        │
│  跨模式  ：character-studio / mo-assistant /             │
│           creation-hub / channel-hub                    │
│  主体世界（7）：free shrouding earth cthulhu scifi       │
│                wuxia freeworld  （2.79 MB）             │
└──────────────────────────────────────────────────────────┘
                        ↓ 玩家按需下载
┌─ DLC（GitHub 仓库 dlc/packages/）───────────────────────┐
│  9 个世界包（14.74 MB / 32 界）：canon-01~07 /          │
│                         free-01 / wangyou-01            │
│  1 个写作插件包（113 KB）：draft-lab / craft-meter /     │
│                        chapter-nav / quality-suite /   │
│                        creator-forge                    │
└──────────────────────────────────────────────────────────┘

下载路径：raw.githubusercontent.com/AYun07/yunjing/main/dlc/packages/<id>.<sha8>.js
         镜像 ghproxy.net → gh-proxy.com → cdn.jsdelivr.net（raw 为主，jsDelivr 兜底）
清单路径：raw.githubusercontent.com/AYun07/yunjing/main/dlc/registry.json?v=<sha8>

⚠ 收口前必看第 10 章：M1 主体名单漏 free · M2 dlc/ 32MB 会进安装包
                      M3 sw.js 预缓存死条目 · M4 镜像顺序反 · M5 无哈希无 sha256
```

## 附录 B · 本文档的证据索引

| 结论 | 证据位置 |
|---|---|
| 世界动态加载机制已存在 | `studio.html:1043-1063`、`js/knowledge-manager.js:104-158`、`js/lazy-boot.js:38-55` |
| 打包半成品已存在 | `scripts/dlc/build-dlc.mjs`（254 行）、`dlc/registry.json`（381 行）、`dlc/packages/*.js`（9 个，15.83 MB） |
| 客户端消费端完全缺失 | 全仓检索 `__YJ_DLC__` / `registry.json` → 仅命中 `build-dlc.mjs` 自身 |
| DLC 会混进安装包 | `scripts/desktop/sync-site-baseline.mjs:22-28,35-37`、`scripts/gen-content-manifest.mjs:29-38`、`client/electron/package.json` `extraResources` filter `**/*` |
| SW 预缓存与 DLC 冲突 | `sw.js:11,71-87`、`scripts/sync-precache.mjs:36-48` |
| `free` 是硬依赖 | 约 20 处 `|| "free"` / `?genre=free`（清单见 5.2）+ `studio.html:1040` |
| 卡池形态实测 | `configs/*-config.js` 的 `identities`/`aptitudes`/`styles`/`perspectives`/`timelines` 条数统计 |
| `wangyou` 无卡池 | `configs/wangyou-config.js`：`identities 0 / aptitudes 0`，config 136 KB |
| 写作侧 ↔ 玩卡核心零直接引用 | 见 6.2 的符号表 |
| 唯一硬依赖 | `js/knowledge-manager.js:1004` |
| 34 处软依赖均有守卫 | 见 6.3 的逐条证据行 |
| 写作模块自注入样式 | `js/quality-suite.js:497-499`、`draft-lab` `dlStyle`、`craft-meter` `craftMeterStyle`、`chapter-nav` `chapterNavStyle` |
| 写作侧数据全在 localStorage | `js/character-studio.js:20-23,38,70`、`draft-lab` `storyDraftLab`、`quality-suite` `storyQuality`、`creator-forge` `yunjingForgeTemplates` |

---

*文档结束。实施中如与本方案的假设冲突，**以实测为准并回写本文档** —— 尤其是 9.2 标出的未检查项。*

---

## 附录 C · 修订记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-12-14 | 首版。基于 `275691b`（v7.7.1）勘察，输出 6 问全部结论 + 耦合点清单 + 实施清单 |
| v1.1 | 2026-12-14 | 勘察期间发现并发实现已落地（`js/dlc-registry.js` / `js/dlc-content-ui.js` / `dlc/src/` / `studio.html` +141 行）。新增第 10 章做对照；主体名单由 6 界更新为 7 界（采纳并发实现的名单，并确认其补入 `free` 与本文档 R1 一致）；新增 M1~M6 六项实测不一致点；`studio.html` 行号随并发改动更新（999→1012 / 1001→1040） |
