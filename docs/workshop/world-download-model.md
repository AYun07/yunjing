# 大世界下载模型设计（design-spec · 待评审）

> 版本：v1.0（设计稿）｜状态：**待用户拍板，非定稿**
> 范围：纯设计规格，不含实现代码。落点 `docs/workshop/world-download-model.md`。
> 关联：`wanxiang-workshop-spec.md`（页面侧）、`github-workshop-folder.md`（仓库侧）。

---

## 0. 一句话目标与红线

**目标**：玩家能**按大类一键下载全部世界**，也能**单独下载某一个世界**。

**红线**：
1. **不破坏"下载即注入即用"的自包含包模型**。现有每个包是单 JS（config+KB+CSS 内联），注入即生效——这是可用性根基，不能为了拆粒度把它改成需要二次组装的碎片。
2. **零后端、不发明引擎**。复用 `DLCR` 下载/缓存/注入、`YJDLCUI` 批量下载、Cache Storage。
3. **状态唯一真相**：以 `DLCR` 的 installed 索引 + `DLCR.isWorldInstalled(genre)` 为准，不另起一套并行的安装状态。

---

## 1. 现状核实（事实基线）

| 事实 | 来源 | 对设计的影响 |
|---|---|---|
| registry/1 每包是**单个自包含 JS**，worlds[] 只是元数据（g/n/d/y/h） | `dlc/registry.json`、`dlc/packages/canon-*.js` | **无单世界 file**——"单世界下载"要么拆包，要么前端过滤 |
| 包字段：`bytes`/`file`/`kind`/`genres`/`worlds`，**无 version、无 sha256** | 同上 | 版本判断实际拿 `appVersion`；更新状态无法精确判断 |
| canon-01 一个包 12 个世界、5.6MB 整包下载 | registry | **单世界下载要拆的粒度问题**的核心 |
| `DLCR.install(pkgId)` 按整包下载→Cache→注入→写 installed[pkgId]={version,bytes,at,genres,file,channel} | `js/dlc-registry.js` | 现有安装粒度 = 包级 |
| `DLCR.isWorldInstalled(genre)` 遍历 installed 各包 genres | 同上 | 世界级"是否已装"已可查（只看包级索引） |
| `YJDLCUI.doBatchInstall` 已支持勾选批量、按 bytes 降序、单失败不中断 | `js/dlc-content-ui.js` | 批量下载能力已现成，"按大类下载全部"可直接复用 |
| 下载通道：本机同源→raw→jsDelivr（**无镜像、无 sha256**） | `dlc-registry.js` | 见 DOC2 §5，需统一镜像策略 |
| 存 Cache Storage `yj-dlc-v1`，key=`https://yj.local/dlc/<pkgId>.js` | `dlc-registry.js` | 单世界若复用同机制，需给 genre 级 key |
| 世界可用性：`availableGenres()` = core + installedGenres（去重 union） | `dlc-registry.js` | 已装世界与整包混装的去重基础 |

---

## 2. 两种粒度的数据模型与取舍

### 2.1 registry 需要补的字段

在 `yj-dlc-registry/1` → `/2` 演进（向下兼容，读取层兼容 /1）：

```jsonc
{
  "schema": "yj-dlc-registry/2",
  "packages": [
    {
      "id": "canon-01",
      "version": "7.8.8",              // 新增：包版本（原缺失）
      "sha256": "sha256:...",         // 新增：整包哈希
      "bytes": 5634665,
      "file": "dlc/packages/canon-01.js",
      "kind": "world",
      "genres": [ ... ],
      "worlds": [
        {
          "g": "shrouding", "n": "遮天", "d": "...", "y": "遮", "h": "#c9a86a",
          "version": "7.8.8",          // 新增：世界版本
          "sha256": "sha256:...",      // 新增：单世界分片哈希
          "bytes": 468000,             // 新增：单世界分片大小
          "file": "dlc/packages/canon-01/shrouding.js"  // 新增：单世界分片文件
        }
      ]
    }
  ]
}
```

### 2.2 核心取舍：`worlds[].file` 独立分片 vs 整包+前端过滤

| 维度 | 方案 A：整包 + 前端过滤 | 方案 B：`worlds[].file` 独立分片 |
|---|---|---|
| 做法 | 下载整包，只在 UI 上"选中/启用"某个世界 | 每个世界构建成独立 JS 分片，单独下载注入 |
| 流量 | **省不了**（单世界仍下 5.6MB） | **真省**（单世界约 0.4MB） |
| 构建改动 | 无 | 需改 `scripts/dlc/build-dlc.mjs` 产出分片 |
| 运行时风险 | 无（沿用自包含包） | 分片需自带 config+KB+CSS，或用共享运行时；重复注入需去重（现有 `__YJ_DLC__` 已做注入去重） |
| 兼容性 | 完全兼容现状 | 需 registry/2 + DLCR 支持 genre 级 install |
| 满足"单独下载一个世界" | 部分满足（用户视角是"只装了一个"，但流量没省） | 完全满足 |

**推荐：方案 B 为主、A 为兜底（分层落地）**，理由：

- 用户诉求原文"单独下载某一个世界"，B 才是名副其实（省流量、真独立）。
- 现有包内各世界本就是**按 `// --- configs/<genre>-config.js ---` 段落拼接**的自包含片段（见 canon-05.js 结构），`build-dlc.mjs` 天然具备按 genre 切分的能力，改造成本可控。
- 风险可控：分片仍是完整自包含 JS（复用同一套打包模板），注入去重已有 `__YJ_DLC__`，不引入新的运行时依赖。
- **A 作兜底**：某世界无分片（旧包/未重建）时，退回"下载整包 + 只启用该世界"，保证功能不缺失。

> **需用户拍板**：是否接受为"单世界下载"改造构建脚本产出分片（方案 B）。若优先最小改动，可选纯 A，但需明确告知用户"单世界下载不省流量"。

### 2.3 大类划分（"按大类一键下载全部"）

大类 = 一级分类中的「同人世界」与「DLC」。按 `kind` + 包 id 分组：

| 大类 | 规则 | 覆盖包 |
|---|---|---|
| 同人世界（原著 IP） | `kind=world && id startsWith 'canon-'` | canon-01..07（32 界） |
| DLC / 扩展包 | 其余官方包 | free-01、writing-suite |
| 玩家分享（可选） | 按二级 kind | 见 DOC1 |

"一键下载全部某大类" = 收集该类下所有**未安装**的包 id → 调 `YJDLCUI.doBatchInstall` 的批量逻辑（已按 bytes 降序、单失败不中断）。

---

## 3. 下载入口 UI

### 3.1 大类卡片「下载全部」

- 位置：万象工坊「同人世界」「DLC」Tab 顶部。
- 按钮：`⬇ 下载全部 N 个世界（合计 X MB）`；N = 该类未安装包数，X = 未安装 bytes 之和。
- 交互：点击 → 复用 `YJDLCUI.doBatchInstall` → 顶部/底部进度条显示 `已装 i/N`、`当前：<包名>`、`成功 a / 失败 b`。
- 全部已装时按钮变灰显示"已全部安装"。

### 3.2 世界列表「单独下载」

- 每个包卡片展开其 `worlds[]`，每个世界一行：`世界名 + 简介 + 大小 + [单独下载]`。
- 点击「单独下载」→ 走 `DLCR.installWorld(genre)`（新增，见 §5）→ 下载分片 → 注入 → 写 installed（genre 级）。
- 已有分片优先；无分片显示"该世界暂无独立包，将下载整包（5.6MB）"提示后走 A 兜底。
- 已装世界显示"已安装"徽标，按钮变"卸载该世界"。

### 3.3 进度 / 失败重试 / 断点

| 能力 | 现状 | 设计 |
|---|---|---|
| 进度提示 | `YJDLCUI.status` + onProgress 阶段（download/store/inject/channel） | 复用，批量时叠加 `i/N` 与逐项结果 |
| 失败重试 | fetchViaChannels 多通道 + 指数退避（每通道 2 次） | 复用；批量中单失败不中断，末尾汇总可「重试失败项」 |
| 断点续传 | **已实现**（Range 分片 + 隔离暂存仓） | 按 256KB 分片请求，逐片写入独立 `yj-dlc-parts-v1`；失败保留已下分片，换通道/重试从断点继续；合并后统一 SHA-256 校验，通过才写最终缓存与索引 |
| 校验 | **sha256（registry/2）** | 下载后校验，失败换通道并清空暂存（对齐 update-latest） |

### 3.4 断点续传实测与实现结论（2026-12-25）

用 `curl -sS -D - -H "Range: bytes=1000-1099"` 对真实包 `dlc/packages/free-01.js`（396953 B）实测：

| 通道 | 实测响应 | 结论 |
|---|---|---|
| `raw.githubusercontent.com` | `206 Partial Content`、`Content-Range: bytes 1000-1099/396953`、`Accept-Ranges: bytes`、`Access-Control-Allow-Origin: *` | 支持 Range，可用于续传 |
| `ghproxy.net` | `206 Partial Content`、`Content-Range: bytes 1000-1099/396953`、`Access-Control-Allow-Origin: *` | 支持 Range，可用于续传 |
| `ghfast.top` | 测试环境 `502 Bad Gateway`（CONNECT 隧道失败） | 本环境不可达，不计入已验证支持；若忽略 Range 返回 200 会自动回退整包 |

关键工程约束（已落入 `js/dlc-registry.js`）：
- 跨源 CORS 响应**未暴露 `Content-Range` 头**，浏览器 JS 读不到总长；因此以 `r.status === 206` + 请求区间应得字节数 + `registry` 的 `bytes` 作为分片判据，不依赖 `Content-Range`。
- 文本按**字节**分片，全部片收齐后用 `TextDecoder('utf-8')` 一次解码，避免多字节中文被切断出乱码。
- 暂存仓 `yj-dlc-parts-v1` 与最终缓存 `yj-dlc-v1` 隔离；暂存 key 绑定 `sha256 + total + chunkSize`，旧版本残留分片不会混入新版本；失败/校验不通过即清暂存，最终缓存与 `installed` 索引均不受污染。
- 任一通道忽略 Range 返回 200 → 该通道自动回退整包下载（仍强制 SHA-256）；所有通道都不支持 Range 时同样回退整包，功能不退化。
- UI 显示 `分片下载/断点续传 x%（已下/总量、分片 i/n、通道）`；失败提示明确告知"已下载分片保留，点重试从断点继续"。

---

## 4. 已装世界与整包混装的状态合并规则

### 4.1 场景

- 玩家先装整包 canon-01（12 界），再单独下载 canon-03 的某世界（如 douluodalu，但 douluodalu 本在 canon-01）——同一 genre 两份来源。
- 或先单下若干世界，再"下载全部"整包 → 重复。

### 4.2 installed 索引结构（演进）

保持 `yunjing.dlcInstalled` 为包级，新增世界级索引 `yunjing.dlcWorldInstalled`（不影响现有逻辑）：

```jsonc
// 包级（现有，不变）
"yunjing.dlcInstalled": {
  "canon-01": { "version": "7.8.8", "bytes": ..., "at": ..., "genres": [...], "file": "..." }
},
// 世界级（新增，单世界下载时写）
"yunjing.dlcWorldInstalled": {
  "douluodalu": { "pkgId": "canon-01", "version": "7.8.8", "bytes": ..., "at": ..., "file": "dlc/packages/canon-01/douluodalu.js" }
}
```

### 4.3 合并规则（明确、可执行）

| 规则 | 内容 |
|---|---|
| **可用性判断（去重）** | 世界可玩 ⟺ `DLCR.isWorldInstalled(genre)` ⟺ 存在任一已装包含该 genre **或** 世界级索引有该 genre。同一 genre 只算一次，`availableGenres()` 已是去重 union，保持。 |
| **来源优先级** | 世界级索引（单世界）视为"更精确来源"，但**不覆盖**整包；两者并存，仅用于展示"来自单世界下载"。 |
| **升级规则** | 同一 genre 若整包版本 < 单世界分片版本 → 以**高版本**为准（重新注入高版本分片）；反之不动作。版本取自 version 字段，缺失按 appVersion。 |
| **重复下载** | 已装（包级含该 genre）时，单世界按钮显示"已安装"，点击提示"该世界已随整包安装"，不重复下载（除用户点"更新"）。 |
| **整包卸载影响** | 卸载整包时，若其世界另有独立分片索引 → 保留该世界可玩；否则移除。即"卸载整包不误删单独装的世界"。 |
| **单世界卸载影响** | 卸载单世界时，若整包仍含该 genre → 世界仍可玩（来自整包），提示"该世界仍随整包安装"。 |
| **缓存 key** | 整包沿用 `https://yj.local/dlc/<pkgId>.js`；单世界用 `https://yj.local/dlc/<pkgId>/<genre>.js`，互不冲突。 |

### 4.4 状态真值表（节选）

| 整包 canon-01 | 单世界 douluodalu | 结果 |
|---|---|---|
| 已装 | 无 | douluodalu 可玩（来源整包） |
| 已装 | 已装 | douluodalu 可玩（去重为 1，展示双来源） |
| 未装 | 已装 | 仅 douluodalu 可玩，其余 11 界不可玩 |
| 未装 | 无 | 全部不可玩 |
| 卸载整包 | 已装 | douluodalu 仍可玩（保留分片） |

---

## 5. 边缘情况（≥3 类）

1. **分片与整包版本不一致**：按 §4.3 升级规则取高版本，避免"装了新版分片却仍用旧整包内容"。
2. **注入重复**：分片重复注入同一 genre → 复用 `__YJ_DLC__` / `KB_PRESETS` 的注入去重，不重复挂载 CSS/KB。
3. **分片下载中途失败**：Cache 未写入 → 不写索引，卡片保持未装；换通道重试。
4. **写小说扩展包（writing-suite）无世界**：`worlds=[]`，不参与单世界下载，只整包/模块安装（mountAll 已实现）。
5. **core 世界（free/earth…）**：随主体内置，不出现在下载列表，避免误导出"下载内置世界"。
6. **离线**：registry 缓存兜底 + 已装包可直接注入；未装世界显示"需联网下载"。

---

## 6. 验收标准

- 万象工坊「同人世界」Tab 有「下载全部」「单个世界下载」两类入口，按钮文案含数量与体积。
- 点「下载全部」→ 批量装完该类所有未装包，进度 `i/N` 正确，单失败不中断且可重试。
- 点某世界「单独下载」→ 优先下分片（真省流量）；无分片时提示后走整包兜底。
- 下载后 `DLCR.isWorldInstalled(genre)` 为真，大厅世界卡片出现该世界。
- 混装场景：先整包后单下、先单下后整包、卸载整包保留单世界，均符合 §4.4 真值表。
- 版本升级：分片版本高于整包时自动取高版本。
- sha256：下载字节校验，失败换通道并清空暂存。
- 支持 Range 的通道按 256KB 分片下载，中断后重试从断点继续；不支持 Range 的通道自动回退整包，进度与重试提示明确。

---

## 7. 实施改动面预估（供 engineering-lead 排期）

| # | 文件 | 改动 | 量级 |
|---|---|---|---|
| 1 | `scripts/dlc/build-dlc.mjs` | 产出单世界分片 `dlc/packages/<pkg>/<genre>.js` + 算 sha256/bytes（方案 B 核心） | 大 |
| 2 | `dlc/registry.json` | 升级 schema `/2`，补 version/sha256/单世界 file/bytes/granularity（由脚本生成） | 中 |
| 3 | `js/dlc-registry.js` | 新增 `installWorld(genre)`/`uninstallWorld`/世界级索引读写；兼容 `/1`；接入镜像 + sha256 校验；升级规则 | 大 |
| 4 | `js/dlc-content-ui.js` | 大类「下载全部」按钮 + 世界列表「单独下载」行 + 批量进度/重试 | 中 |
| 5 | `js/workshop-ui.js`（或 workshop.html） | 承载 DOC1/DOC3 的下载入口（与 DOC1 复用） | 中 |
| 6 | `js/dlc-registry.js` 通道 | 统一镜像策略（与 DOC2 §5 同一处改动，合并排期） | 中 |
| 7 | `community/works/catalog.json` | 不涉（玩家分享粒度另计） | — |
| 8 | `docs/dlc-architecture.md` / `README.md` | 补充单世界下载说明；第六章口径不动 | 小 |
| 9 | `scripts/sync-version.mjs` / CI | registry/2 的 appVersion 纳入同步检查 | 小 |
| 10 | 新增 `test/world-download-regression.mjs` | 覆盖 §4.4 真值表 + 分片/整包混装 | 中 |

> 设计侧不承担实现。本表仅为排期参考，实际以 engineering-lead 评估为准。方案 A（纯前端过滤）可将 #1/#2 降级为"无改动"，但需接受不省流量。
