# 万象工坊大页面规格（design-spec · 待评审）

> 版本：v1.0（设计稿）｜状态：**待用户拍板，非定稿**
> 范围：纯设计规格，不含实现代码。落点 `docs/workshop/wanxiang-workshop-spec.md`。
> 关联：`github-workshop-folder.md`（仓库侧）、`world-download-model.md`（下载粒度）。

---

## 0. 一句话目标与红线

**目标**：在云境内做一个"万象工坊"大页面，把散落在四处的对外内容——原著同人世界、官方 DLC、插件、玩家自制分享——收进**一个统一入口、四/二级分类**的浏览与获取界面。

**三条红线（不得违反）**：

1. **工坊是"内容分发"，不是"安装方式"**。README 第六章明确云境只有五种下载安装方式（源码包/PC/安卓/iOS/网页），扩展包不是第六种。万象工坊页面只分发内容，绝不改这句口径，也不新增"安装方式"的说法。
2. **零后端**。所谓"联通的文件夹"本质是 GitHub 公共仓库目录，浏览/下载无需 token，转让/发布需玩家自己的 token。不引入任何自建服务器。
3. **不推翻既有能力**。现有 `DLCR`（官方世界包）、`StoryDLCManager`（玩家自建知识包）、`PluginRuntime`（插件）、`github-client`（二创读写）是已验证可用的模块，本设计以**归一入口 + 复用能力**为原则，不重造引擎。

---

## 1. 现状核实（设计的事实基线）

| 能力 | 现状落点 | 关键事实 |
|---|---|---|
| 官方世界内容包 | `dlc/registry.json`（schema `yj-dlc-registry/1`）+ `js/dlc-registry.js`（`DLCR`） | 9 个包：canon-01(12 世界/5.6MB)、canon-02(5)、canon-03(6)、canon-04(5)、canon-05(1)、canon-06(2)、canon-07(1)、free-01(1)、writing-suite(0 世界/写作模块)。每包**单个自包含 JS**（config+KB+CSS 内联）。**registry 无 version、无 sha256、worlds[] 无独立 file** |
| 批量下载 | `js/dlc-content-ui.js`（`YJDLCUI`，v7.8.x 已支持勾选批量、按 bytes 降序逐个装、单失败不影响其余） | 已并入小云页，index.html 已不加载 |
| 玩家自建知识包 | `js/dlc-manager.js`（`StoryDLCManager`，`storyDLC_<genre>` localStorage） | 与官方内容包是**两套**，命名易混 |
| 插件 | `js/plugin-runtime.js`（manifest id/name/apiVersion/capabilities，7 扩展点，目录发现） | 需桌面授权目录才加载 |
| 玩家分享 | `community/works/`（DR-053 唯一作品区）+ `js/github-client.js`（`publishWork`/`listWorks`/`getWorkPackageBytes`） | `catalog.json` schema 1，**kind 仅 `plugin`/`dlc` 两种**；hash 多为空 |
| 现有入口 | `xiaoyun.html` = "造物·万象工坊"（`XYDev.open()` / `?goto=forge`），内含"DLC 与扩展包"卡（`openDlcExt()` / `?goto=dlc`）；`index.html` 大厅世界卡片按安装状态过滤 | **"万象工坊"这个名字已被占用**（指造物中枢） |
| 镜像策略 | `update-latest.json` 用 `ghproxy.net`/`ghfast.top` + SHA-256 校验；`dlc-registry.js` 目前只走 本机同源→raw→jsDelivr | **两套通道不一致**，工坊下载须统一到镜像策略 |

**由现状得出的三个必须先解决的问题**（本节只标注，裁决见 §2）：

- **P1 名称冲突**：用户要新建的"万象工坊大页面"与现有"造物·万象工坊"同名。必须明确两者关系。
- **P2 概念重叠**：用户一级分类里的"同人世界"与"DLC"，在现有 registry 里都是"官方内容包"（kind=world），边界要定义清楚。
- **P3 分类不足**：玩家分享要分 7 个二级类，但 `catalog.json` 的 `kind` 只有 `plugin`/`dlc` 两种，需要扩展枚举。

---

## 2. 信息架构（IA）

### 2.1 一级分类（4 类）

```
万象工坊（大页面）
├── ① 同人世界        ← 原著 IP 世界，registry kind=world 且属 canon-* 包（32 个）
├── ② DLC / 扩展包     ← 官方非同人内容：写作扩展包 writing-suite、原创世界 free-01 及后续官方包
├── ③ 插件            ← 运行时插件（PluginRuntime）+ 玩家自制工具（单文件 HTML）
└── ④ 玩家分享        ← community/works 全部作品，二级再分 7 类
    ├── 地图
    ├── 存档
    ├── 角色
    ├── 世界书
    ├── 预设
    ├── 正则
    └── 辅助器（工具/插件）
```

### 2.2 一级分类到现有数据的映射（建议，需用户确认）

| 一级分类 | 数据来源 | 判定规则（建议） | 边界说明 |
|---|---|---|---|
| ① 同人世界 | `registry.packages[kind=world]` 中 `id` 以 `canon-` 开头的包 | 包 id 前缀 `canon-` | 32 个原著世界。单世界下载在此类落地（见 DOC3） |
| ② DLC / 扩展包 | `registry.packages` 中非 canon 的包 | `kind=writing` 或 `id` 非 `canon-*` | writing-suite、free-01(mystery) 及未来官方包。"DLC"作为广义统称仍在用 |
| ③ 插件 | `PluginRuntime` 已发现插件 + `catalog.json` 中 `kind=plugin` | 运行时清单 ∪ 作品清单 | 与④辅助器会有重叠，用"官方/运行时"vs"玩家上架"区分 |
| ④ 玩家分享 | `community/works/catalog.json` | 全部 items，按二级 `kind` 过滤 | 7 个二级类由扩展后的 `kind` 枚举驱动 |

> **需用户拍板**：③插件与④辅助器的边界。建议：③只放"已通过 PluginRuntime 校验、挂在 7 个扩展点上的插件"；④辅助器放"玩家上架的单文件 HTML 工具/独立小工具"。若用户希望合并，可把③作为④的筛选视图，页面结构仍保留 4 个一级 Tab。

### 2.3 玩家分享二级分类与 `kind` 枚举扩展（P3 解法）

现有 `catalog.json` 的 `kind` 只有 `plugin`/`dlc`。建议演进为（**向后兼容**：旧值 `plugin`→`assistant`、`dlc`→`worldbook`，读取时做别名映射，不要求存量作品改写）：

| 二级类 | 建议 `kind` 值 | 内容形态 | 典型文件 |
|---|---|---|---|
| 地图 | `map` | 舆图数据/分区点位 | `*.json` + atlas 片段 |
| 存档 | `save` | 故事存档（**默认剔除密钥**） | `*.json` |
| 角色 | `character` | 角色卡/人物设定 | `*.json` |
| 世界书 | `worldbook` | 知识条目包（兼容旧 `dlc`） | `*.json` |
| 预设 | `preset` | 提示词预设（云起预设结构） | `*.json` |
| 正则 | `regex` | 正则替换规则（yunqi-regex 结构） | `*.json` |
| 辅助器 | `assistant` | 单文件 HTML 工具（兼容旧 `plugin`） | `index.html` |

---

## 3. 卡片字段规范

### 3.1 通用字段（所有卡片必带）

| 字段 | 类型 | 来源 | 说明 |
|---|---|---|---|
| `name` | string | 各源 name/title | 展示名 |
| `author` | string | registry 无→标"云境官方"；catalog.author | 作者 |
| `version` | string | 建议新增；缺省用 `appVersion` | 版本 |
| `bytes` | number | registry.bytes / catalog.size | 大小，展示 KB/MB |
| `installedState` | enum | 计算 | `installed` / `not-installed` / `update-available` |
| `updateState` | enum | 版本比对 | `up-to-date` / `has-update` / `unknown` |
| `primaryAction` | enum | — | `下载安装` / `打开` / `更新` / `卸载` |
| `badge` | string[] | 计算 | 如「已装」「官方」「含 12 界」「需 token」 |

### 3.2 分类专有字段

- **同人世界 / DLC 包**：`desc`、`worlds[]`（世界名徽标，来自 registry.worlds[].n）、`worldCount`、是否支持单世界下载（见 DOC3）、`sha256`（若 registry 补字段）。
- **插件**：`apiVersion`、`capabilities[]`、`hooks[]`（来自 manifest）、`enabled`。
- **玩家分享（二级通用）**：`kind`、`summary`、`createdAt`（倒序）、`readme` 链接、`hash`（有则显示校验状态）。

### 3.3 状态判定（对齐现有 `DLCR`）

- 已装：`DLCR.isInstalled(pkgId)`（包级）或 `DLCR.isWorldInstalled(genre)`（世界级）。
- 更新：`installed[pkgId].version` vs registry 目标版本；**当前 registry 无 version 字段，需先补（见 DOC3 §2）**，补之前一律显示 `unknown`，不得误报"有更新"。
- 认知过载红线：卡片默认折叠长说明（复用 task B.1 的折叠长说明约定），一屏主信息 ≤ 6 项。

---

## 4. 与现有面板/插件库的关系（明确建议）

### 4.1 建议：**入口归一，能力复用，不推倒重来**

| 现有入口 | 现状 | 建议处置 |
|---|---|---|
| 大厅 `index.html` 世界卡片 | 未装不显示，提示"去造物·万象工坊下载" | **保留**，提示文案改为"去万象工坊 → 同人世界"，深链到新页面对应 Tab |
| 小云页 `?goto=forge`（造物中枢 `XYDev`） | "造物·万象工坊"，含造物工坊/文件桥/插件运行时/研发中枢 | **保留但改名**为"造物中枢"，避免与新大页面抢"万象工坊"域名 |
| 小云页 `?goto=dlc`（`openDlcExt`） | "DLC 与扩展包"卡：官方包批量下载 + 玩家插件上传 | **迁入**新大页面作为②③Tab 的内容；原深链做重定向 |
| `YJDLCUI` 面板 | 勾选批量下载，逻辑完整 | **复用**：新页面②Tab 直接调用 `YJDLCUI` 的渲染/安装逻辑，或抽取其 `doBatchInstall` 为公共函数 |
| `community/works` 创意工坊 | 独立浏览/下载/发布 | **迁入**新页面④Tab，复用 `github-client.listWorks/publishWork/getWorkPackageBytes` |
| `StoryDLCUI` 知识包面板 | 玩家自建 DLC | **不迁**（属本地创作工具，非分发），在④世界书 Tab 给"去创作室自建"入口即可 |

### 4.2 迁移说明（对用户可见）

1. **入口统一**：大厅菜单、小云造物页的"DLC 与扩展包"两处入口，统一指向万象工坊大页面；保留旧深链 301 式重定向（前端跳转）三个月。
2. **名称让位**：把"万象工坊"名字正式给新大页面；原"造物·万象工坊"改称"造物中枢"，功能不变。
3. **数据不动**：`community/works/`、`dlc/registry.json`、localStorage 键全部保持原样——归一的是**入口与展示**，不是数据迁移，零数据风险。
4. **能力不删**：`openDlcExt()`、`YJDLCUI`、`StoryDLCUI` 保留为内部函数，新旧入口都能调，避免回归。

> **需用户拍板**：是否接受"造物·万象工坊"改名"造物中枢"。若用户坚持保留原名，则新大页面改用"万象工坊·内容大厅"等区分名，IA 不变。

---

## 5. 下载 / 上传交互流

### 5.1 下载（浏览/下载无需 token）

```
进入万象工坊 → 选一级 Tab → 选卡片
  ├─ 同人世界/DLC：点「下载安装」→ DLCR.install(pkgId)
  │    → 通道尝试（本机同源→raw→镜像）→ 写 Cache(yj-dlc-v1) → 注入 → 写 installed
  │    → 卡片翻「已安装」→ 大厅世界卡片刷新后出现
  └─ 玩家分享：点「一键下载安装」→ github-client.getWorkPackageBytes(slug)
       → 按 kind 分派安装器（预设→YUNQI_PRESET 替换；正则→yunqi-regex；
         世界书→StoryDLCManager.importDLC；存档→存档槽；地图→atlas 数据）
```

**进度/失败**：复用 `YJDLCUI.status` 阶段提示（download/store/inject/channel）、多通道重试；失败保留卡片原状态、不误标已装。

### 5.2 上传（玩家发布自己的作品，完整流程）

```
万象工坊 → ④玩家分享 →「＋ 发布我的作品」
 ① 选二级类（地图/存档/角色/世界书/预设/正则/辅助器）→ 决定 kind 与校验规则
 ② 选/拖入文件（PC 可授权目录；移动端走文件选择器，见 §6）
 ③ 填署名 author + 一句话 summary（简介/特点）
 ④ 文件校验（必过，见下）
 ⑤ 打包：manifest.json + content/*（明文内容层， NOT 主程序 .js）+ 可选 package.zip
 ⑥ 若首次发布：填 GitHub token（fine-grained 勾 Contents 读+写，或 classic public_repo）
    → whoami() 验证 → token 只存本机 localStorage(yj_fanwork_gh_token)，永不入包
 ⑦ github-client.publishWork(info, files)
    → 写 community/works/<时间戳>-<slug>/{README.md,meta.json,package.*}
    → CAS 更新 catalog.json（带 sha 覆盖，冲突提示重发）
 ⑧ 断网：入队 publishOrQueue，联网后 flushQueue
```

**文件校验（必做，对齐 community/README 安全边界）**：

| 校验项 | 规则 | 失败处置 |
|---|---|---|
| 密钥/隐私扫描 | API key、密码、隐私字段；存档默认剔除密钥 | 拦截并提示删除后重传 |
| 体积 | 单文件建议 <20MB（contents API 上限 100MB） | 超限提示走外链 |
| 类型 | 扩展名与所选 kind 匹配（预设/正则/世界书=json，辅助器=html…） | 类型不符拦截 |
| 结构 | JSON 可解析且符合对应结构（预设 prompts[]、正则规则[]…） | 解析失败拦截 |
| 路径安全 | slug 经 `sanitizeSlug`，禁 `..`/斜杠/绝对路径 | 非法字符替换 |
| 重复 | 同 slug 覆盖需带 sha（CAS），防静默丢 | 冲突提示重发 |

---

## 6. 移动端（APK/平板）适配要点

| 事项 | 约束（来自 `file-bridge.isMobileEnv()`） | 设计处置 |
|---|---|---|
| 目录授权 | 手机/APK WebView 无 `showDirectoryPicker`，无法授权项目文件夹 | 发布走**文件选择器**（`<input type=file>`）单文件选取，不走目录授权 |
| 上传文件 | 无本地源码可读 | 只上传"内容层明文"（manifest+content），符合 DR-053 既定口径 |
| 布局 | 竖屏手机 / 平板横竖屏 | 卡片单列、Tab 横向可滚；二级分类折叠面板；固定底栏放主操作 |
| 下载写入 | Cache Storage 可用 | 下载/安装路径不变，全端一致 |
| 降级提示 | 授权类操作点了没反应 | 明确提示"手机请用文件选择器 / 导出补丁包"，不等同 bug |
| 认证 | token 输入框小屏适配 | token 输入走密码框 + 记忆，避免反复粘贴 |

---

## 7. 入口位置

- **主入口**：大厅 `index.html` 顶部工具条新增「万象工坊」图标（与"造物"并列）。理由：内容分发是高频入口，应与创作入口平级。
- **次入口**：小云页"造物中枢"内保留"DLC 与扩展包"卡，点击跳转新页面对应 Tab（不原地展开）。
- **深链**：`?goto=workshop`（大页面）、`?goto=workshop&tab=worlds|dlc|plugin|share` 直达分类；旧 `?goto=dlc` 重定向到 `?goto=workshop&tab=dlc`。
- **大厅世界卡片**：未装世界提示语改为"去万象工坊 → 同人世界下载"。

---

## 8. 边缘情况（≥3 类）

1. **离线首启**：registry 拉取失败 → `DLCR` 返回 offline 注册表；大页面显示"离线态，仅展示已装 + 本机缓存作品"，不空白、不报错。
2. **token 无权限/过期**：发布时 `whoami()` 返回 401/403 → 给出 scopeHint 文案，不清空已填内容；发布入队不丢。
3. **并发发布冲突**：两人同时改 catalog → CAS 带 sha 覆盖，409 时提示"清单已变，请重发"，不静默丢条目。
4. **分类归属歧义**：一件作品既像角色又像世界书 → 以作者所选 kind 为准，不做自动猜测；页面提供"移动分类"入口。
5. **hash 缺省**：存量 `catalog.json` 的 hash 多为空 → 卡片不显示校验状态，显示"来源：社区"，不伪造"已校验"。

---

## 9. 验收标准

- 大厅与小云页两处入口均可进入万象工坊，4 个一级 Tab 内容正确分类；玩家分享 7 个二级类可筛选。
- 官方包下载/安装/批量下载行为与现状一致，无回归。
- 玩家分享一键下载后，按 kind 正确分派到对应模块，作品可用。
- 玩家发布全流程（选类→文件→校验→token→写入→更新清单）走通，密钥扫描命中被拦截。
- 移动端：文件选择器上传可用；目录授权类入口给出明确降级提示。
- 断网：浏览读缓存、发布入队；联网后队列 flush。
- README 第六章口径未改，未出现"第六种安装方式"表述。

---

## 10. 实施改动面预估（供 engineering-lead 排期）

| # | 文件 | 改动 | 量级 |
|---|---|---|---|
| 1 | `docs/workshop/*`（本三份） | 设计定稿后转实现规格 | — |
| 2 | 新增 `workshop.html`（或 `js/workshop-ui.js`） | 万象工坊大页面 IA + 卡片 + Tab 渲染 | 大 |
| 3 | `js/dlc-content-ui.js` | 抽取 `doBatchInstall`/`cardHTML` 为公共函数供大页面复用 | 中 |
| 4 | `js/dlc-registry.js` | 暴露 `installStateOf`/`updateStateOf` 状态查询；通道接入镜像（见 DOC2/DOC3） | 中 |
| 5 | `js/github-client.js` | `catalog.json` kind 枚举扩展 + 旧值别名映射 | 中 |
| 6 | `community/works/catalog.json` | 存量条目 kind 别名兼容（不改数据也可，由读取层映射） | 小 |
| 7 | `xiaoyun.html` | 旧入口重定向到新页面；造物页改名"造物中枢"；`?goto=dlc` 兼容 | 中 |
| 8 | `index.html` | 工具条加入口；世界卡片提示语改文案 | 小 |
| 9 | `css/workshop.css`（新增） | 卡片/Tab/移动端响应式样式 | 中 |
| 10 | `README.md` | 新增万象工坊章节；**第六章口径不动** | 小 |

> 设计侧不承担实现。本表仅为排期参考，实际以 engineering-lead 评估为准。
