# GitHub「工坊」文件夹设计（design-spec · 待评审）

> 版本：v1.0（设计稿）｜状态：**待用户拍板，非定稿**
> 范围：纯设计规格，不含实现代码。落点 `docs/workshop/github-workshop-folder.md`。
> 关联：`wanxiang-workshop-spec.md`（页面侧）、`world-download-model.md`（下载粒度）。

---

## 0. 一句话目标与红线

**目标**：在仓库建一个专门命名「工坊」的文件夹，分类存放同人世界 / DLC / 插件 / 玩家分享内容；玩家**既能**在云境内直接下载/上传，**也能**手动在 GitHub 网页上下载/上传。

**红线**：
1. **零后端**：仓库公共目录即"联通的文件夹"，不引入服务器。
2. **不破坏 DR-053 唯一作品区**：`community/works/` 是玩家作品唯一存放点。新「工坊」文件夹必须处理与它的关系（见 §2），不能出现两个互相打架的作品区。
3. **镜像策略统一**：工坊下载必须与 `update-latest.json` 同套（`ghproxy.net` / `ghfast.top` + SHA-256 校验），不能另起炉灶。
4. **工具链兼容**：`sync-version.mjs`、`build-dlc.mjs`、CI 七道闸不得因新目录被打破。

---

## 1. 现状核实（事实基线）

| 项 | 现状 | 对设计的影响 |
|---|---|---|
| 官方世界包 | `dlc/registry.json`（`yj-dlc-registry/1`）+ `dlc/packages/*.js`（9 个自包含 JS） | 已有固定分发路径，工坊若收编需给"映射/软链"而非物理搬移，避免双份 |
| 玩家作品 | `community/works/`（DR-053 唯一区），`catalog.json` schema 1，kind 仅 plugin/dlc | 「工坊」必须与此共存，需决定谁是主目录 |
| 下载通道（DLC） | `dlc-registry.js`：本机同源 → raw → jsDelivr（**无 ghproxy/ghfast**） | 需统一镜像策略 |
| 下载通道（作品） | `github-client.js`：contents API + raw + ghproxy + gh-proxy 多线路 | 已有可复用底座 |
| 上传通道 | `github-client.publishWork` 走 **api.github.com 官方直连**（写操作必须直连，镜像只用于 GET） | 浏览器直推可行，需 token |
| 镜像/校验 | `update-latest.json`：`mirrors=[ghproxy.net, ghfast.top]`，asset 带 `digest: sha256:...` + `downloadUrls` 候选 | 工坊清单应对齐此 schema 思路 |
| 中文路径 | `github-client.sanitizeSlug` 已允许 `\u4e00-\u9fa5`；`worksPath` 对每段 `encodeURIComponent` | 中文路径技术上可行，见 §3 结论 |

---

## 2. 目录结构设计

### 2.1 方案选择：谁是主目录

三个候选：

- **方案 A（推荐）**：「工坊」为**顶层逻辑总目录**，`community/works/` 与 `dlc/` 作为其下的分类子目录通过**清单聚合**，不物理搬动文件。
- 方案 B：物理新建 `工坊/` 并把 `community/works`、`dlc/packages` 全部搬进去。改动大、破坏 DR-053 与现有硬编码路径，风险高。
- 方案 C：只建空壳 `工坊/README.md` 做导航，内容仍在原处。最省事但"分类存放"的诉求不满足。

**推荐 A**：满足"专门文件夹 + 分类存放"的诉求，又不动既有数据。物理目录树如下（分类目录建在 `工坊/` 下，官方内容用**清单引用**指向 `dlc/`，玩家内容**实体迁入或软引用**）。

### 2.2 推荐目录树

```
工坊/
├── README.md                      ← 总说明：分类、如何手动下载/上传、清单入口
├── index.json                     ← 总清单（schema yj-workshop-index/1，见 §4）
├── 同人世界/
│   ├── README.md                  ← 该类说明 + 世界→包映射表
│   └── index.json                 ← 分类清单（可选，默认读总清单过滤）
├── DLC/
│   ├── README.md
│   └── (官方包通过清单引用 dlc/registry.json，不搬物理文件)
├── 插件/
│   ├── README.md
│   └── (玩家插件实体，或引用 community/works 中 kind=plugin)
└── 玩家分享/
    ├── README.md
    ├── 地图/  存档/  角色/  世界书/  预设/  正则/  辅助器/
    │   └── (每件作品一个 <时间戳>-<slug>/ 子目录，沿用四段式 README + meta.json + package)
    └── index.json                 ← 玩家分享清单（可由 community/works/catalog.json 生成）
```

> 与 `community/works/` 的关系（**关键裁决点**）：推荐把 `community/works/` 作为「工坊/玩家分享」的**物理底仓**，`工坊/玩家分享/*` 用清单/索引指向它；或按用户意愿，把玩家作品**正式迁入** `工坊/玩家分享/`，`community/works/` 保留为历史只读（类似 v6.5.1 旧包处理）。**需用户拍板**。

### 2.3 命名规范与中文路径结论

| 层级 | 建议 | 理由 |
|---|---|---|
| 顶层目录 | `工坊/`（中文，用户明确要求） | 用户原话"专门文件夹命名工坊"，尊重 |
| 一级分类目录 | 中文：`同人世界/ DLC/ 插件/ 玩家分享/` | 可读性；GitHub 支持 UTF-8 中文路径 |
| 二级分类目录 | 中文：`地图/ 存档/ …` | 同上 |
| 文件 slug / 包名 | **英文/拼音** 或 `yj-` 前缀（如 `yj-dlc-villain`） | 见下方结论 |
| 清单文件名 | `index.json`（英文） | 工具链与 URL 稳定 |

**GitHub 对中文路径兼容性结论（重要）**：
- ✅ **可行**。GitHub 仓库、网页、contents API 均支持 UTF-8 中文路径；`github-client.js` 已对每段做 `encodeURIComponent`，中文 slug 已实测可用。
- ⚠️ **但有限制**：raw URL 必须是 percent-encoded（浏览器会自动编码，但手工拼 URL/写文档链接时易错）；部分第三方 CDN（jsDelivr）对中文路径支持不稳定；Windows 下 git 需 `core.quotepath=false` 才好看中文文件名。
- **结论**：**目录名用中文（满足用户要求），文件名/slug 用英文或拼音**。这样既满足"工坊文件夹叫中文名 + 分类可读"，又规避 raw/CDN 与跨平台编码坑。中文展示名放在 `index.json` 的 `name` 字段。

---

## 3. 玩家手动路径（GitHub 网页）

### 3.1 手动下载

```
打开 https://github.com/AYun07/yunjing → 进入 工坊/ → 选分类子目录
→ 点进作品/包目录 → 点文件名 → 点「Raw」或「Download」
→ 下载到本地 → 按该目录 README 的"怎么用"手动放入云境对应位置
```

- 官方包：下载 `dlc/packages/*.js` → 云境内由工坊面板识别（或手动导入）。
- 玩家作品：下载 `package.zip` → 解压 → 按 kind 手动导入到创作室/知识库/预设等。

### 3.2 手动上传（Pull Request 流程简述）

```
① Fork 仓库到自己的账号
② 在 Fork 的 工坊/<对应分类>/ 下新建 <时间戳>-<slug>/ 目录：
     README.md（四段式）+ meta.json + package 文件
③ 更新 工坊/index.json（追加自己条目，带正确 kind/author/hash）
④ Commit → 发起 Pull Request 到原仓库 main
⑤ 开发者不审核内容（DR-053 既定），PR 仅做技术合并；
   玩家自查密钥/隐私后再提交
```

- 边界声明（沿用 community/README）：开发者**不审核、不参与、不担责**，违规走 GitHub 举报。
- 大文件（>20MB/视频）走外链，不进仓库。

---

## 4. `index.json` 清单 schema（演进 `/1` → `/2`）

### 4.1 演进策略

- 现有 `yj-dlc-registry/1`（官方包）与 `catalog.json schema 1`（玩家作品）**两套并存**。
- 新增统一总清单 `yj-workshop-index/1`，**向下兼容**：读取时把 registry/1 与 catalog/1 归并进来，无需一次性迁移存量数据。
- 号码含义：`yj-workshop-index/1` = 工坊总清单；建议官方 registry 后续升 `/2` 时补 version/sha256/单世界粒度（见 DOC3 §2），两清单字段对齐。

### 4.2 字段设计（每条 item）

```jsonc
{
  "schema": "yj-workshop-index/1",
  "generatedAt": "2026-12-20T00:00:00.000Z",
  "appVersion": "7.8.8",
  "mirrors": ["https://ghproxy.net/", "https://ghfast.top/"],
  "items": [
    {
      "id": "canon-01@shrouding",       // 稳定唯一 id；包级=canon-01，世界级=包id@genre
      "category": "同人世界",            // 一级类目（4 类之一）
      "subCategory": "世界",            // 二级类目（玩家分享时填 7 类之一）
      "name": "遮天",
      "author": "云境官方",
      "version": "7.8.8",               // 版本（registry/1 缺失，此处补齐）
      "kind": "world",                  // world|dlc|plugin|map|save|character|worldbook|preset|regex|assistant
      "bytes": 468000,                  // 字节数；单世界时为分片大小
      "sha256": "sha256:...",           // 内容哈希，对齐 update-latest.json digest 格式
      "file": "dlc/packages/canon-01.js",// 仓库内相对路径（下载源）
      "granularity": "single-world",    // bundle|single-world —— 下载粒度（见 DOC3）
      "genres": ["shrouding"],          // 覆盖的世界 genre（单世界只含一个）
      "mirrors": [                      // 可选：覆盖全局 mirrors
        "https://ghproxy.net/https://raw.githubusercontent.com/AYun07/yunjing/main/<file>"
      ],
      "source": "registry",             // registry|catalog —— 数据来源，便于归并
      "createdAt": "..."
    }
  ]
}
```

### 4.3 字段要点

- **`sha256` 必填**：对齐 `update-latest.json` 的 `digest: sha256:` 口径，下载后强制校验（现有 `update-latest.json` 已强制校验，工坊对齐）。
- **`granularity`**：`bundle`（整包）/ `single-world`（单世界分片），是 DOC3 下载模型的清单落点。
- **`file` + `mirrors`**：下载走 raw/contents 候选 + 镜像，策略同 `update-latest.json`。
- **兼容**：`source` 标记来源，归并算法把 registry/1 的 `packages` 展开（每个包 1 条 bundle，或按 worlds 展开 N 条 single-world），把 catalog/1 的 `items` 映射 kind 别名后并入。

---

## 5. 云境内双向通道

### 5.1 下载（raw / contents 候选 + 镜像兼容）

**候选方案对比**：

| 方案 | 通道 | 优点 | 缺点 | 建议 |
|---|---|---|---|---|
| A | raw.githubusercontent + 镜像前缀 | 简单、快、无 token | CDN 缓存延迟；raw 在国内常断 | 主通道，配镜像 |
| B | contents API（base64） | 无 CDN 延迟、带 token 绕限流 | 单文件 ≤100MB；返回 base64 需解码 | 小文件/作品包可用（github-client 已有 `getWorkPackageBytes`） |
| C | 本机同源 | 零延迟、离线可用 | 只覆盖随包自带文件 | 首选取（registry 现状已如此） |

**推荐**：沿用 `dlc-registry.js` 的多通道思路，但**把镜像策略统一到 `update-latest.json` 那套**：

```
通道顺序（建议）：
① 本机同源                          —— 随包自带文件，零延迟
② https://ghproxy.net/ + raw URL     —— 国内直连镜像（update-latest 同款）
③ https://ghfast.top/ + raw URL      —— 备用镜像
④ raw.githubusercontent.com          —— 官方源兜底
⑤ contents API（github-client.read） —— 小文件/需绕限流时
```

- **SHA-256 校验**：下载字节后按 `index.json.sha256` 校验，不一致则判失败、换下一通道（对齐 `update-latest.json` 的"强制 SHA-256 校验"）。
- **jsDelivr**：本仓库 >50MB 会 403，保留末位兜底但文档注明"实测不可用"，避免误导。

### 5.2 上传（浏览器直推 vs 无 token 替代）

**浏览器直推 GitHub API 需要的权限**（沿用 `github-client.scopeHint`）：

| 项 | 要求 |
|---|---|
| token 类型 | fine-grained token 勾 **Contents 读+写**（对目标仓库）；或 classic token 勾 `public_repo` |
| 写入端点 | `PUT api.github.com/repos/{owner}/{repo}/contents/{path}`（**必须官方直连**，镜像只用于 GET） |
| CAS 更新 | 先 GET 当前 sha → 带 sha 覆盖，防并发覆盖 |
| token 存储 | 只存本机 localStorage（`yj_fanwork_gh_token`），**永不入包、不入 Issue 正文** |
| 校验 | `whoami()` 验证有效性；401/403 给 scopeHint 提示 |

**无 token 时的替代路径（必须提供）**：

1. **导出文件内容**：云境内填好署名/简介 → 点「导出作品包」→ 生成本地文件（manifest + content + README + meta）。
2. **手动上传**：玩家自己在 GitHub 网页 Fork → 上传到 `工坊/<分类>/` → 发 PR（见 §3.2）。
3. **等价性**：这条路径与有 token 的发布**结果一致**（都是仓库里一个作品目录 + 一条清单条目），只是手动 vs 自动，不降级体验。
4. 移动端尤其重要：APK 无目录授权，导出文件 + 手动上传是主路径。

---

## 6. 边缘情况

1. **中文路径编码**：手工拼 raw URL 未编码 → 404。工具链一律用 `encodeURIComponent` 每段；文档链接用浏览器复制的编码后 URL。
2. **镜像不同步**：ghproxy/ghfast 缓存旧版 → sha256 校验失败 → 自动换通道，取官方源。
3. **contents API 限流**：匿名 60 次/时/IP → 多线路 + 本机缓存 + 同源基线兜底（github-client 已实现）。
4. **清单并发写**：两人同时发布 → CAS 带 sha，409 提示重发，不静默丢。
5. **大文件**：单文件 >100MB（contents API 上限）→ 拒绝并提示走外链；>20MB 建议外链。
6. **双作品区漂移**：若同时保留 `community/works/` 与 `工坊/玩家分享/` 实体写入 → 清单不一致。裁决：单一写入点（见 §2.2 待拍板项）。

---

## 7. 验收标准

- 仓库存在 `工坊/` 顶层目录，含 4 个一级分类子目录 + `index.json` + 总 README。
- 一级分类齐全，玩家分享 7 个二级子目录齐全。
- 清单 schema `yj-workshop-index/1` 字段齐全，含 category/author/version/sha256/granularity。
- 手动路径：GitHub 网页能下载、能 PR 上传（README 写清步骤）。
- 云境内下载：走镜像策略 + sha256 校验，失败换通道。
- 云境内上传：有 token 走 publishWork；无 token 走导出+手动 PR，两条路径结果一致。
- 中文目录名在网页与云境内均可正常访问；文件名用英文/slug。

---

## 8. 实施改动面预估（供 engineering-lead 排期）

| # | 文件 | 改动 | 量级 |
|---|---|---|---|
| 1 | 新增 `工坊/README.md` + 4 个一级分类 `README.md` + 7 个二级 `README.md` | 目录说明、手动下载/上传指引、版权声明 | 中 |
| 2 | 新增 `工坊/index.json` | 总清单（可由脚本从 registry+catalog 生成） | 中 |
| 3 | 新增 `scripts/build-workshop-index.mjs` | 归并 registry/1 + catalog/1 → workshop-index/1，算 sha256 | 中 |
| 4 | `js/dlc-registry.js` | 下载通道接入 ghproxy/ghfast + sha256 校验（对齐 update-latest） | 中 |
| 5 | `js/github-client.js` | 读 `工坊/index.json`；发布路径可切到 `工坊/玩家分享/`（待裁决）；kind 别名 | 中 |
| 6 | `community/works/catalog.json` | 若裁决迁入，保留历史只读 + 新清单同步 | 小 |
| 7 | `js/workshop-ui.js`（或 DOC1 的 workshop.html） | 页面读 `工坊/index.json` 渲染 | 中 |
| 8 | `scripts/sync-version.mjs` / CI | 若新清单含 appVersion，纳入同步范围（防版本漂移） | 小 |
| 9 | `README.md` | 目录树补 `工坊/` 说明；第六章口径不动 | 小 |

> 设计侧不承担实现。本表仅为排期参考，实际以 engineering-lead 评估为准。
