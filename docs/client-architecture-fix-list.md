# 云境 v7.7.0 · 客户端架构修改清单（client-architecture-fix-list）

> 编制人：程基岩（engineering-lead） · 状态：方案提交，等待主理人调度 · 适用版本：v7.7.0  
> 输出路径：`docs/client-architecture-fix-list.md` · 基于 `api-removal-plan.md` 与 `client-architecture-eval.md` 产出  
> 说明：本清单仅列出“需要修改的文件、改动内容、优先级”，**不修改代码**，等待主理人统一调度后由开发实施。

---

## 1. 修改原则

- **零破坏现有功能**：300+ 个 JS Web 核心模块不做业务逻辑改动，仅涉及壳层与注释/文档层。
- **可分阶段实施**：P0 可立即执行（注释澄清、入口确认）；P1 为 Flutter 壳层搭建；P2 为原生 UI 逐步迁移；P3 为下线旧壳。
- **优先级定义**：P0 = 必须（对应用户两项核心诉求直接相关）；P1 = 需要（构建完整原生客户端的基础）；P2 = 优化（体验与可维护性）。

---

## 2. 总览：优先级分布

| 优先级 | 数量 | 主要内容 | 预计投入 |
|---|---|---|---|
| P0 | 6 项 | 推荐 API 歧义注释澄清、玩家自配置入口确认、模型配置默认空值确认 | 极小（文档/注释改动） |
| P1 | 5 项 | Flutter 壳层搭建、WebView 嵌入、本地资源打包、Method Channel 桥接、签名打包 | 中等（新增壳层工程） |
| P2 | 4 项 | 设置页/存档书架/创作室导航改写为 Flutter 原生 UI、下线 Electron/Capacitor | 较大（渐进式 UI 重写） |
| P3 | 2 项 | 旧壳构建流水线下线、文档归档 | 小 |

---

## 3. P0：推荐 API 移除与玩家自配置确认（可立即执行）

| # | 文件 | 改动内容 | 优先级 | 验收标准 |
|---|---|---|---|---|
| P0-1 | `js/base-model-mode.js` | 改写 `STRONG_KEYWORDS` / `STRONG_MODEL_HINTS` 相关注释，明确“非产品推荐，仅用于 lite/full 档位能力自适应初判” | P0 | 注释中不再出现可被误读为“推荐模型”的表述 |
| P0-2 | `js/cors-guard.js` | 改写 `KNOWN_NO_CORS` / `LIKELY_CORS_OK` 注释，明确“仅用于 CORS 预判与本地代理引导，不构成模型推荐或背书” | P0 | 注释明确排除“推荐”语义 |
| P0-3 | `yunjing-test/MODEL_WHITELIST.md` | 保留现状，确认顶部醒目声明“产品运行时对玩家模型零限制、零白名单”已存在，无需改动 | P0 | 文档顶部声明可见，范围限定开发期 |
| P0-4 | `story-framework.js` | 确认 `apiConfig.endpoint / apiKey / model` 默认全为空字符串，不预置任何模型；无需改动代码，仅记录确认结果 | P0 | 三核心字段默认值均为 `''` |
| P0-5 | `settings.html` | 确认 L105-110 “全站唯一的模型配置入口”声明已存在，无需改动；确认入口路径：设置 → 「🔑 模型配置（全部接口）」 | P0 | 设置页可见唯一模型配置入口 |
| P0-6 | `js/config-modal.js`、`js/model-slots.js`、`js/connection-profiles.js` | 确认均为玩家手动填写/保存/切换，无推荐默认值；无需改动代码，仅记录确认 | P0 | 模型档位与连接档均源自玩家输入 |

> P0 共 6 项，均为确认与注释改动，可在一天内完成。

---

## 4. P1：Flutter 壳层搭建（完整原生客户端的基础）

| # | 文件/目录 | 改动内容 | 优先级 | 验收标准 |
|---|---|---|---|---|
| P1-1 | `client/flutter/`（新建） | 初始化 Flutter 工程，配置 `pubspec.yaml`（`webview_flutter`、`path_provider`、`shared_preferences`、`package_info_plus` 等） | P1 | `flutter doctor` 通过，工程可编译 |
| P1-2 | `client/flutter/lib/main.dart` | Flutter 入口，原生窗口/导航栏，嵌入 WebView 加载本地 `www/` 资源 | P1 | 应用启动后显示云境 Web 核心首屏 |
| P1-3 | `client/flutter/assets/www/`（新建） | 将现有 `www/` 前端资源（HTML/JS/CSS/assets）拷贝进 Flutter asset 目录，或在桌面端复用 Electron 本地 HTTP 服务内容 | P1 | WebView 可加载本地资源，不白屏 |
| P1-4 | `client/flutter/`（新建） | Method Channel 桥接：JS ↔ Dart 通信协议，暴露设备能力（文件系统、剪贴板、通知、共享首选项） | P1 | 调用原生能力成功，无崩溃 |
| P1-5 | `client/flutter/`（新建） | 签名打包配置：Android APK（签名 keystore）、Windows exe/msi、macOS dmg | P1 | 可产出签名 APK 与 exe 安装包 |

> P1 为新增 Flutter 工程，不改动现有 `client/electron/` 与 `client/capacitor-app/`，可并行开发。

---

## 5. P2：关键页改写为 Flutter 原生 UI（逐步消除“套壳感”）

| # | 文件/页面 | 改动内容 | 优先级 | 验收标准 |
|---|---|---|---|---|
| P2-1 | `client/flutter/lib/src/settings_page.dart`（新建） | 设置页 / 模型配置页改写为 Flutter 原生 UI，保留与 `js/config-modal.js` 相同的字段（endpoint/Key/model/多连接档位），通过 Method Channel 读写 `storyApiConfig` | P2 | 玩家可在 Flutter 原生设置页完成模型自配置，生效后 Web 核心可读取 |
| P2-2 | `client/flutter/lib/src/shelf_page.dart`（新建） | 存档书架页改写为 Flutter 原生 UI（列表/切换/导出/改名），对接本地存储 | P2 | 存档列表、切换、导出功能正常 |
| P2-3 | `client/flutter/lib/src/nav_page.dart`（新建） | 创作室主导航（左侧功能栏）改写为 Flutter 原生导航 | P2 | 导航切换流畅，与原 Web 版功能一致 |
| P2-4 | `client/flutter/lib/src/splash_page.dart`（新建） | 启动闪屏/开场动画改写为 Flutter 原生，替代 WebView 首屏白屏 | P2 | 启动无白屏，有原生开场动画 |

> P2 为渐进式迁移，每页独立，可按需排序；WebView 作为兜底，未迁移的页继续承载 www 内容。

---

## 6. P3：下线旧壳与收尾

| # | 文件/目录 | 改动内容 | 优先级 | 验收标准 |
|---|---|---|---|---|
| P3-1 | `client/electron/`、`client/capacitor-app/` | 在 Flutter 客户端全功能覆盖后，停止 Electron 与 Capacitor 构建流水线，归档或删除旧壳工程 | P3 | 不再产出 Electron exe 与 Capacitor APK |
| P3-2 | `docs/` | 将本系列三份文档（api-removal-plan / client-architecture-eval / client-architecture-fix-list）归档到设计文档索引 | P3 | 三份文档已交付并归档 |

---

## 7. 依赖关系与实施建议顺序

```
P0-1 ~ P0-6（注释/确认，可立即做）
    ↓
P1-1 ~ P1-5（Flutter 壳层搭建，独立工程，可并行 P0）
    ↓
P2-1 ~ P2-4（关键页原生化，依赖 P1 壳层就绪，可逐页推进）
    ↓
P3-1 ~ P3-2（下线旧壳，依赖 P2 覆盖核心场景后执行）
```

**建议首个交付里程碑：** 完成 P0 全部 + P1-1~P1-5，产出可运行的 Flutter 客户端（Android APK + Windows exe），承载现有 www 核心，玩家可在设置页自行配置模型。此即满足用户“完整客户端、不套壳、玩家自配置”的核心诉求。

---

## 8. 验收汇总（主理人审批用）

- [ ] P0 全部完成：注释无推荐歧义，玩家自配置入口唯一且明确，`apiConfig` 三核心字段默认空
- [ ] P1 全部完成：Flutter 工程可编译，签名 APK 与 exe 可产出，WebView 承载 www 核心不白屏
- [ ] P2 首页（设置/模型配置）原生化完成，玩家可在 Flutter 原生界面完成模型自配置
- [ ] P3 旧壳下线决策由主理人根据 P2 进度另行决定

---