# 云境 v7.7.0 · 客户端架构评估报告（client-architecture-eval）

> 编制人：程基岩（engineering-lead） · 状态：方案提交，等待主理人调度 · 适用版本：v7.7.0  
> 输出路径：`docs/client-architecture-eval.md` · 不修改代码，仅出方案与评估

---

## 1. 一句话结论

当前客户端为** Web 核心 + 跨平台壳**的双套壳架构：移动端 Capacitor（WebView 容器），桌面端 Electron（嵌入本地 HTTP 服务器 + WebView 渲染）。两者共享同一套 `www/` 前端代码（约 300 余个 JS 模块，重度 DOM / localStorage / fetch 使用）。

用户要求“**完整客户端，不要套壳、不要换皮**”。技术事实是：Electron 桌面端已具备原生窗口、菜单、自动更新、内容热更新、固定本地服务端口、单实例锁，体验上已接近原生软件；Capacitor 移动端则更接近“网页套壳”，离“完整原生客户端”尚有距离。

**建议技术选型：** 保留现有 Web 核心不动，将壳层迁移至 **Flutter**（单代码库覆盖 Android/iOS/Windows/macOS/Linux），Web 核心通过 Flutter WebView 嵌入并逐步用 Flutter 原生 UI 替换重度交互页。这是在“不推翻现有 300+ JS 模块”的前提下，最快达成“非套壳、非换皮、可离线、可原生调用设备能力”的客户端的路径。

---

## 2. 当前架构分析

### 2.1 整体形态（双套壳）

| 平台 | 壳技术 | 渲染方式 | 资源加载 | 构建产物 | 特点 |
|---|---|---|---|---|---|
| Android | Capacitor 6+ | WebView（系统 WebView） | `www/` 资源打包进 APK assets | APK (`yunjing-v7.7.0-*.apk`) | WebView 套壳，原生插件可调设备能力，但 UI 仍是网页 |
| Windows | Electron 33.2.0 | Chromium 内嵌 + 本地 HTTP 服务器（127.0.0.1:18760） | `build-resources/yunjing/` 通过本地 http 服务 | NSIS 安装包 / 便携版 / 免安装目录包 | 有原生窗口/菜单/托盘，但渲染仍是 Web 内容，本质是“自带浏览器的网页应用” |
| Web/PWA | 浏览器原生 | 浏览器标签页 | 直接加载 `index.html` | 无安装包 | 非客户端形态，供参考 |

### 2.2 Electron 壳层能力（已较“完整”）

`client/electron/main.js` 已实现：
- 无边框原生窗口、自绘标题栏、窗口状态记忆、单实例锁
- 内置 Node 原生 HTTP 服务器（固定端口 18760，解决 `file://` CORS 与 localStorage origin 隔离），内容层可写 `yj-content`，缺失回源只读基线，**永不白屏**
- 内容增量热更新（内容清单 + 多源镜像 + SHA-256 校验）
- 壳层 Windows 免安装目录包 A/B 切换 + NSIS 安装包自动更新（失败降级）
- 原生菜单（关于/检查更新/退出）、协议外链交系统浏览器、开发者工具屏蔽
- IPC 契约：`client-info` / `client-check-update` / `client-auto-update` / `content-sync-status` / `content-sync-now` 及窗口控制

### 2.3 Capacitor 壳层能力（更贴近“套壳”）

`client/capacitor-app/capacitor.config.json`：
- `appId: com.yunjing.studio`、`webDir: www`、Android SplashScreen 插件
- Android 原生工程完整（`build.gradle`、`gradle.properties`、`AndroidManifest.xml` 等），签名使用 `yunjing-release.keystore`
- 加载 `www/index.html`，WebView 渲染，Capacitor 插件可调原生能力（文件系统、剪贴板等）

### 2.4 共享前端核心

- `js/` 目录约 300 余个模块，涵盖故事框架、API 调用、模型配置、变量AI、世界书、存档、预设、UI 等
- 重度依赖 `localStorage`、`fetch`（直连 LLM 端点）、DOM 操作、`localStorage` origin 隔离
- `settings.html` 是唯一模型配置入口；`storyApiConfig` 全存在本地

### 2.5 “套壳”问题本质

- **不是**“打开一个浏览器标签页”，Electron 已封装成独立 exe、有原生窗口与菜单
- **是**“界面渲染依赖 Web 技术（HTML/CSS/JS）”，与真正的原生控件（Android View / iOS UIKit / Windows Win32/WPF）不同
- 移动端 Capacitor 更明显：启动即显示白屏/闪屏后进入 WebView，页脚/导航与网页版一致，缺乏原生导航栏、原生列表、原生弹窗等体验

---

## 3. “完整原生客户端”的技术选型评估

评估维度：是否需推翻现有 JS 核心、跨平台覆盖、离线能力、设备能力调用、构建产物（exe/apk）、开发成本、风险。

### 选型 A：Flutter + WebView 混合（推荐）

保留现有 `js/` Web 核心不变，用 Flutter 壳层嵌入 WebView 加载 `www/` 内容，并通过 Flutter 原生通道（Method Channel）暴露设备能力（文件、剪贴板、通知、后台等），逐步将重度交互页（设置、存档书架、创作室导航）改写为 Flutter 原生 UI。

| 维度 | 评估 |
|---|---|
| 是否“套壳” | 否——Flutter 是原生渲染框架，WebView 仅承载内容核心，壳层本身是原生 App |
| 跨平台 | Android / iOS / Windows / macOS / Linux 单代码库 |
| 现有 JS 核心 | 零改动，直接复用 `www/` 资源 |
| 离线能力 | Web 核心资源打进 Flutter asset，或继续走 Electron/Capacitor 现有离线逻辑 |
| 设备能力 | Flutter 插件生态丰富（文件系统、共享首选项、通知、相机等） |
| 构建产物 | APK / IPA / exe / dmg / AppImage |
| 开发成本 | 中等——需学习/招募 Flutter 开发，壳层重写，JS 核心不动 |
| 风险 | 低——可逐步迁移，WebView 兜底保证不白屏 |

### 选型 B：React Native + WebView

与 Flutter 思路类似，用 React Native 壳层嵌入 WebView。

| 维度 | 评估 |
|---|---|
| 是否“套壳” | 否，但 iOS 需要 Mac 构建，Windows 支持较弱（社区方案成熟度不如 Flutter） |
| 跨平台 | Android / iOS 好，Windows 较弱 |
| 现有 JS 核心 | 零改动 |
| 开发成本 | 中等 |
| 风险 | 中——Windows 桌面端方案不成熟，与 Electron 现有产出不易统一 |

### 选型 C：全原生重写（Android Kotlin + iOS Swift + Windows C#/Win32/C++）

将全部 300+ JS 模块及 UI 逻辑重写为原生代码，LLM 接口调用由原生网络层完成。

| 维度 | 评估 |
|---|---|
| 是否“套壳” | 否，彻底原生 |
| 跨平台 | 需三套独立代码库，无法复用 |
| 现有 JS 核心 | 全部推翻重写，工作量极大 |
| 离线能力 | 原生 SQLite/文件，需重新设计存档与内容同步 |
| 设备能力 | 完全原生调用 |
| 构建产物 | APK / IPA / exe |
| 开发成本 | **极高** —— 估计 6~12 个月，需 iOS/Android/Windows 三端原生开发人员 |
| 风险 | **极高** —— 功能回归测试量巨大，易丢失现有细节行为（如 SSE 流式、localStorage 存档语义） |

### 选型 D：维持现状（Electron + Capacitor），仅做“去套壳感”优化

不更换技术栈，仅在 Electron/Capacitor 壳层内做原生化UI包装。

| 维度 | 评估 |
|---|---|
| 是否“套壳” | **仍是套壳**——渲染核心仍是 WebView，不符合“不要套壳”要求 |
| 跨平台 | 已覆盖 Android + Windows |
| 现有 JS 核心 | 零改动 |
| 开发成本 | 最低 |
| 风险 | 低，但**不满足用户核心诉求** |

---

## 4. 推荐方案：Flutter + WebView 混合客户端

### 4.1 整体架构

```
+-------------------------------------------------------------+
|                    Flutter 原生壳层（壳）                    |
|  - 原生窗口/导航栏/标签/弹窗/菜单（Material/Cupertino/Win）  |
|  - 设备能力插件（文件、剪贴板、通知、后台、共享首选项）       |
|  - Method Channel ↔ Web 核心通信                             |
+-------------------------------------------------------------+
|                    Flutter WebView 嵌入                      |
|  - 加载本地打包的 www/ 资源（HTML/JS/CSS）                   |
|  - 或加载 Electron 现有本地 HTTP 服务内容（桌面端可兼容）      |
+-------------------------------------------------------------+
|                    现有 JS Web 核心（不改动）                 |
|  - story-framework / api-calling-functions / model-slots …    |
|  - localStorage / fetch 直连 LLM 端点                         |
+-------------------------------------------------------------+
```

### 4.2 为什么选 Flutter

1. **单代码库覆盖 Android/iOS/Windows/macOS/Linux**，一次构建产出 APK + exe，满足“完整客户端（exe/apk）”要求。
2. **Flutter 是原生渲染框架**，壳层用原生控件绘制，不再是“网页套壳”，WebView 仅承载内容核心，可逐步替换为 Flutter 原生页。
3. **现有 300+ JS 模块零改动**，开发成本与回归风险最低，可先上壳、后迁 UI。
4. **插件生态丰富**，可替代 Capacitor 插件并扩展更多原生能力（后台运行、推送通知、文件选择器等）。
5. **桌面端支持 Windows/macOS/Linux**，可与现有 Electron 产出并行过渡，最终替换 Electron。

---

## 5. 可行性结论

| 结论项 | 说明 |
|---|---|
| **技术可行** | Flutter 成熟稳定，WebView 嵌入 Web 成熟方案，现有 JS 核心可直接复用 |
| **满足“非套壳”** | 壳层为 Flutter 原生渲染，WebView 仅为内容承载，非单纯“打开网页”的套壳 |
| **满足“非换皮”** | 界面可逐步用 Flutter 原生控件重构，不只是给网页换一层壳 |
| **满足“完整 exe/apk”** | Flutter 可产出签名 APK 与 Windows exe/msi |
| **对现有产品影响最小** | JS 核心不改，现有功能（模型自配置、内容热更新、存档）保持不变 |
| **可分阶段交付** | Phase 1：Flutter 壳 + WebView 承载现有 www；Phase 2：关键页改写为 Flutter 原生 UI；Phase 3：下线 Electron / Capacitor |

---

## 6. 工作量评估（粗略，待细化）

| 阶段 | 工作内容 | 人月估算（单人） | 交付物 |
|---|---|---|---|
| Phase 1 | Flutter 壳层搭建、WebView 嵌入、本地资源打包、Method Channel 原生能力桥接、签名打包（APK + exe） | 2~3 个月 | Flutter 客户端 v1（Android + Windows），可运行现有 www 核心 |
| Phase 2 | 设置页/模型配置、存档书架、创作室导航等重度交互页改写为 Flutter 原生 UI | 3~4 个月 | Flutter 原生 UI 客户端 v2 |
| Phase 3 | 下线 Electron 与 Capacitor 构建流水线，统一 Flutter 发布 | 1~2 个月 | 纯 Flutter 客户端，停止 Electron/Capacitor 产出 |
| 合计 | — | **6~9 个月（单人，粗略）** | — |

> 若并行多端开发（Android + Windows 同步），工期可缩短，但需增加人员。

---

## 7. 风险评估

| 风险 | 等级 | 缓解措施 |
|---|---|---|
| WebView 与 Flutter 通信延迟/兼容 | 中 | 使用 `webview_flutter` 成熟插件，JS ↔ Dart 通信封装统一协议 |
| localStorage 在 WebView 中的持久化与 origin 隔离 | 中 | WebView 启用本地存储，固定 base URL，避免 origin 变化导致存档丢失 |
| SSE 流式 LLM 响应在 WebView 中的表现 | 低 | WebView 原生支持 fetch/SSE，与浏览器表现一致 |
| iOS 需要 Mac 构建环境、Apple Developer 账号 | 中 | 提前准备 Mac 构建机与开发者账号，或先不上 iOS |
| Flutter 桌面端（Windows/Linux）生态相对较新 | 中 | 优先验证 Windows 构建，保留 Electron 作为回退 |
| 现有 300+ JS 模块中可能有浏览器专用 API | 低 | WebView 内核与浏览器一致（Android WebView / WebKit / Edge WebView2），兼容性好 |

---

## 8. 不建议采用的方案（简述）

- **全原生重写（选型 C）**：工作量极大，300+ JS 模块与细节行为难以完整还原，风险极高，不推荐。
- **维持现状（选型 D）**：不满足“不要套壳”核心诉求，仅推荐作为 Phase 0 的过渡态（现有 Electron 产出可继续交付，直到 Flutter 壳就绪）。
- **纯 PWA/网页版**：不产出 exe/apk，不满足要求。

---

## 9. 附录：当前客户端关键文件索引

- `client/electron/main.js`：Electron 主进程，窗口、本地 HTTP 服务、自动更新、内容同步、IPC 契约
- `client/electron/package.json`：Electron 构建配置（NSIS / 便携版 / dmg / AppImage）
- `client/electron/preload.js`：渲染进程预加载脚本
- `client/capacitor-app/capacitor.config.json`：Capacitor 配置（appId / webDir / 插件）
- `client/capacitor-app/android/app/build.gradle`：Android 构建（签名、minSdk/targetSdk、versionCode 770 / versionName 7.7.0）
- `client/capacitor-app/dist/*.apk`：现有 Android 构建产物
- `client/electron/dist/*.exe / *.7z / *.zip`：现有 Windows 构建产物
- `js/story-framework.js`：故事框架与 API 配置（`storyApiConfig`）
- `js/config-modal.js`、`settings.html`：模型配置 UI（全站唯一入口）

---