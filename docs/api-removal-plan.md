# 云境 v7.7.0 · 推荐 API 移除方案（api-removal-plan）

> 编制人：程基岩（engineering-lead） · 状态：方案提交，等待主理人调度 · 适用版本：v7.7.0  
> 输出路径：`docs/api-removal-plan.md` · 不修改代码，仅出方案与评估

---

## 1. 一句话结论

**云境 v7.7.0 运行时不存在任何“主力推荐 API” / “模型商店” / “默认模型推荐”服务。**  
所有大模型接口（endpoint / apiKey / model）均由玩家在本机「⚙ 接口设置」自行填写，持久化于 `localStorage['storyApiConfig']`，不上传、不调用云端推荐接口。本方案因此不涉及运行时代码的“移除”，主要工作是：**确认无推荐 API、澄清易被误读为推荐的技术项、锁定玩家自配置入口、消除文档/注释层面的歧义。**

---

## 2. 检索覆盖（全部已完成）

| 检查项 | 范围 | 结果 |
|---|---|---|
| “大模型推荐”“推荐 API”“AI 推荐” | 全仓 `*.js/*.mjs/*.html/*.md` | 未命中运行时代码 |
| “模型商店”“默认模型”“model-store”“default model” | 全仓 | 未命中运行时代码 |
| `api` / `model` / `llm` / `recommend` / `推荐` | `js/*.js`、`client/capacitor-app/`、`client/electron/` | 仅命中业务正常的 API 调用与模型配置字段（见下文） |
| 推荐/默认模型硬编码端点 | `js/` 全部模块 | 无。`apiConfig.endpoint / apiKey / model` 默认全为空字符串（`story-framework.js` L68-76） |

---

## 3. 现状：玩家自配置（已是目标状态）

### 3.1 存储与默认值

- `story-framework.js` `StoryFramework` 构造函数（L68-76）：
  ```js
  this.apiConfig = {
      endpoint: '',
      apiKey: '',
      model: '',
      type: 'openai',
      maxTokens: 16384,
      temperature: 0.9,
      stream: true
  };
  ```
  三个核心字段 `endpoint / apiKey / model` 默认均为**空**，不预置任何模型。
- `loadApiConfig()`（L110-129）：仅从 `localStorage['storyApiConfig']` 读取；缺失或损坏时回退空配置，**不从服务端拉取推荐模型**。
- `isApiConfigured()`（L98-101）：仅判断三个字段是否非空，未配置时引导玩家手动填写（`guideToConfig()`）。

### 3.2 配置入口（唯一）

- `settings.html` L105-110 明确标注：“这里是全站唯一的模型配置入口”。
- UI 入口：设置页 → 「🔑 模型配置（全部接口）」→ 内嵌 `ConfigModal`（`config-modal.js`）。
- 玩家在此页填写：主笔正文模型、动态世界、变量 AI、绘图、提示词优化、连接档案、向量检索、云起预设、内容尺度。
- 配置只保存在本机浏览器 / 客户端本地存储，**不会上传**。

### 3.3 多连接与模型槽（均为玩家自配）

- `connection-profiles.js`：多个副 AI 连接（varAI / summary），全部由玩家在配置面板手动建立并指派，不预置推荐。
- `model-slots.js`：主笔模型“档位”由玩家自行保存/切换，全部基于 `storyApiConfig` 的当前值，无推荐默认档。

---

## 4. 易被误读为“推荐”的技术项（非推荐 API，仅作澄清）

以下代码中出现具体模型厂商/域名，经审查**均不是“推荐 API”**，但文案/注释容易被误读，建议在移除方案中逐条注明或改写注释，避免歧义。

| 文件 | 项 | 实际用途 | 是否推荐 | 建议处理 |
|---|---|---|---|---|
| `js/base-model-mode.js` L47-69 | `STRONG_KEYWORDS` / `STRONG_MODEL_HINTS` | 轻量档（lite）/全功能档（full）的**自动能力分流初判**，按 endpoint 域名与模型名保守起步，后续按实际输出质量双向纠正 | 否——能力自适应，非推荐 | 改写注释，明确“非产品推荐，仅用于档位自适应初判” |
| `js/cors-guard.js` L25-33 | `KNOWN_NO_CORS` / `LIKELY_CORS_OK` | 前端直接向 LLM 端点请求时的 CORS 预判与本地代理引导，仅用于“保存时提示 + 探测失败后给方向”，**不阻止任何配置** | 否——CORS 守卫，非推荐 | 改写注释，明确“不构成模型推荐或背书” |
| `yunjing-test/MODEL_WHITELIST.md` 全文 | `agnes-*` 三模型白名单 | 开发期回归测试夹具，范围限定 `yunjing-test/`，文档已多次重申“产品运行时对玩家模型零限制、零白名单” | 否——开发期专用 | 保留，不改动；文档顶部已有醒目声明 |
| `js/config-modal.js` | ConfigModal UI | 玩家手动填写 endpoint/Key/model 的配置表单，无任何默认模型预选 | 否——纯配置 UI | 无需改动 |

**结论：以上均不构成“云境推荐大模型”，无需从运行时移除代码；仅建议改写注释以消除歧义。**

---

## 5. 移除清单

| 层级 | 对象 | 动作 | 原因 |
|---|---|---|---|
| 运行时代码 | 推荐 API / 模型商店 / 默认模型接口 | **无需移除（不存在）** | 全仓检索未命中任何推荐 API |
| 运行时代码 | `storyApiConfig` 相关 | **保留** | 玩家自配置的唯一载体，必须保留 |
| 运行时代码 | `base-model-mode.js` STRONG_* | **保留，改注释** | 能力自适应初判，非推荐 |
| 运行时代码 | `cors-guard.js` 域名列表 | **保留，改注释** | CORS 预判，非推荐 |
| 开发期文档 | `yunjing-test/MODEL_WHITELIST.md` | **保留，不改动** | 顶部已有醒目声明，范围限定开发期 |
| 文档/注释 | 含“推荐/默认模型”歧义表述 | **逐条改写注释** | 消除对外歧义，落实“云境不推荐任何大模型” |

> 无服务端接口、无客户端推荐弹窗、无预置模型列表，因此不存在需要下线的“推荐 API”端点。

---

## 6. 玩家自配置入口（最终确认）

| 平台 | 入口路径 | 存储键 | 备注 |
|---|---|---|---|
| Web / PWA / 浏览器 | 设置页 `settings.html` → 「🔑 模型配置（全部接口）」 | `localStorage['storyApiConfig']` | 全站唯一入口 |
| Android (Capacitor APK) | 同上，内嵌 WebView 加载 `www/settings.html` | `localStorage['storyApiConfig']` | 与 Web 共享代码 |
| Windows (Electron exe) | 同上，内嵌窗口加载本地 HTTP 服务上的 `settings.html` | `localStorage['storyApiConfig']` | 与 Web 共享代码 |

**玩家在哪里配置自己的模型：** 统一入口 = 客户端/网页「设置 → 模型配置（全部接口）」，填写 `endpoint` + `apiKey` + `model`，点「保存全部配置」。无推荐、无默认模型、无模型商店。

---

## 7. 验收标准（方案层面）

- [ ] 全仓 `api` / `model` / `llm` / `recommend` / `推荐` / `默认模型` / `模型商店` 检索，确认无运行时推荐 API 端点
- [ ] 确认 `apiConfig.endpoint / apiKey / model` 默认全为空，不预置任何模型
- [ ] 确认设置页「模型配置」为全站唯一配置入口，玩家可自行填写任意 OpenAI 兼容端点
- [ ] 所有可能被误读为“推荐”的注释项（STRONG_*、KNOWN_NO_CORS、LIKELY_CORS_OK）已改写，明确非推荐
- [ ] `yunjing-test/MODEL_WHITELIST.md` 顶部声明保留，范围不泄露到运行时

---

## 8. 附录：关键代码位置索引

- `story-framework.js` L68-76：`apiConfig` 默认空值
- `story-framework.js` L98-108：`isApiConfigured()` / `guideToConfig()` —— 未配置引导玩家手动填写
- `story-framework.js` L110-129：`loadApiConfig()` —— 仅从 localStorage 读取
- `settings.html` L105-110：全站唯一模型配置入口声明
- `js/config-modal.js`：配置表单 UI（`renderModelSlots`、`msSave`、`msActivate`）
- `js/model-slots.js`：主笔模型档位（玩家自存/切换）
- `js/connection-profiles.js`：多连接配置（玩家手动建立）
- `js/base-model-mode.js`：能力自适应（lite/full/auto，非推荐）
- `js/cors-guard.js`：CORS 预判与本地代理（非推荐）
- `yunjing-test/MODEL_WHITELIST.md`：开发期测试夹具白名单（非运行时）

---