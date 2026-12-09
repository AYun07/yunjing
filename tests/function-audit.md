# 云境 v7.7.0 · 全功能审计报告

**审计员**：严守真（质量保障与测试工程师）
**审计版本**：v7.7.0
**审计范围**：`js/*.js` 核心功能模块、`css/*.css` 样式与适配、`client/capacitor-app/` 移动端套壳
**审计日期**：2026-12-09
**结论等级**：PASS / FAIL / REVIEW
**说明**：PASS = 功能入口明确、主流程可用；FAIL = 不可用或缺失关键保护，建议 P0 修复；REVIEW = 基本可用，存在边缘情况、重复嫌疑或仅在特定环境可用，需 engineering 确认。

---

## 1. 审计总表

| # | 功能名称 | 入口（页面 / 模块 / 事件） | 是否重复 | 是否有效可用 | 结论 | 备注 |
|---|----------|--------------------------|----------|--------------|------|------|
| 1 | 封面“踏云·开启新篇”（世界选择器） | `opening.html` `#menu [data-go="new"]` → `js/cover-portal.js` | 否 | 是（桌面/移动浏览器） | PASS | cover-portal 以 capture 阶段先拦截点击并 preventDefault，避免与 opening.html 兜底跳转重复触发。atlas 数据层点开后按需加载（lazy），首屏轻量。 |
| 2 | 封面“续梦·再续前尘”（读档入口） | `opening.html` `#menu [data-go="continue"]` → `js/resume-portal.js` | 否 | 是 | PASS | 跳转 `index.html?entry=continue`，由 entry-guard 放行。 |
| 3 | 封面“观星·天地设置” | `opening.html` `#menu [data-go="settings"]` → `settings.html?goto=settings` | 否 | 是 | PASS | 独立全局设置页，不混入创作界面。 |
| 4 | 封面“造物·万象工坊”（小云开发） | `opening.html` `#menu [data-go="forge"]` → `xiaoyun.html?goto=forge` | 部分（见 #18） | 是 | PASS | 独立“小云创造中枢”页，打开即弹造物工坊（XYDev），不叠在 studio.html 之上。 |
| 5 | 封面跳转守卫（防直接访问子页） | `opening.html` 内联脚本 → `sessionStorage.yunjing_cover_seen`；子页 `js/entry-guard.js` | 否 | 是 | PASS | 无会话令牌且非从封面进入时，子页守卫弹回封面并展示 deniedTip；不阻断操作。 |
| 6 | 文件桥 / 文件工坊（小云读写项目文件） | `studio.html`（懒加载 `FileBridge` 桩，`data-yj-group="demand"`）；`xiaoyun.html` 直接载入 | 疑似（见 fix-list #4） | 是（桌面 Chrome/Edge）；否（移动端/Capacitor 不支持 `showDirectoryPicker`） | REVIEW | 授权流程完整（showDirectoryPicker → IndexedDB 存句柄 → 每次读写 verify/request 权限 → 写入前自动备份 → 可回滚）；白名单扩展名 + 禁止 `..` / 绝对路径；单次 3MB 上限；diagnose() 自检语法/引用/重复 id/版本。移动端已明确降级提示 +“导出补丁包”替代，未静默失败，但原生授权不可用。 |
| 7 | 移动端物理返回键（Capacitor APK） | `js/mobile-back-button.js`（监听 `@capacitor/app` backButton）；载入页：opening/xiaoyun/settings/studio | 否 | 是 | PASS | 仅 Capacitor 原生壳激活（window.Capacitor 缺失则首行 return，零副作用）；顺序：关最上层弹层 → WebView 历史退栈 → App.exitApp；异常被吞不崩 WebView；`__YJ_BACK_WIRED__` 幂等防重复绑定。原生 App 插件已在 `capacitor.config.json` / `capacitor.plugins.json` 注册，MainActivity 标准 BridgeActivity。 |
| 8 | 商业化授权占位 | `js/yj-license.js` → `window.YJLicense`（open/status/verifyPlaceholder） | 否 | 是（占位语义） | PASS | 明确标注“商业化预留 · 尚未启用”，不联网、不校验真伪、不涉支付；云境当前完全免费；mount() 默认不挂载可见入口，控制台可手动 `YJLicense.open()`。非真实授权，不应被误读为“已授权”。 |
| 9 | Android WebView 下载/外链桥 | `js/android-bridge.js`（检测 `window.AndroidBridge`） | 否 | 是（WebView 环境） | PASS | `<a download>` blob 下载拦截转 base64 交原生落盘；`window.open` 外链转系统浏览器；非 WebView 零副作用；标记 `__MOSHU_ANDROID__`。 |
| 10 | 桌面自绘标题栏 | `js/desktop-shell.js`（仅 Electron `YunJingDesktop.isDesktop === true`） | 否 | 是 | PASS | 最小化/最大化/关闭按钮均判空调用 preload 暴露方法，方法缺失时安全空操作；`__yjDesktopShellInstalled` 幂等；插入 `yjTitleBar` 并给 `html` 打 `yj-shell-on` 供 CSS 补偿 40px 顶部。 |
| 11 | 小云造物工坊自检（XYDev） | `js/xiaoyun-buddy.js` → `window.XYDev`；造物页模块预览 iframe | 疑似（见 #18） | 是 | REVIEW | 自检 = 造物模块运行自检（报错后最多 2 轮请 AI 自修复），非授权自检；未配置 API Key 时走内置演示模板并明确提示；生成后 12 秒自动收起完成弹窗，不锁界面。 |
| 12 | 对话框组件 | `js/ui-dialog.js` → `window.UIDialog`（alert/confirm/prompt） | 否 | 是 | PASS | role=dialog/aria-modal，✕ 关闭、ESC、Enter（input/button 时）均可操作；按钮 data-act 分派；消息内容 esc 防 XSS。 |
| 13 | 网络防护层（429/5xx 重试、截断续写、空回复） | `js/net-guard.js` | 否 | 是 | PASS | 指数退避 + 抖动 + Retry-After 优先；同 key 串行 + 自适应间隔；截断续写最多 2 轮；任一环失败不阻断主流程。 |
| 14 | 资源外置引导 | `js/asset-external.js` | 否 | 是 | PASS | 地图底图/小云视频等外置资源的早期加载引导（opening.html 第 6 行即载入，早于 cover-portal）。 |
| 15 | PWA 服务 worker 注册 | `js/pwa-register.js` | 否 | 是 | PASS | `sw.js` 注册；manifest.webmanifest 存在；iOS apple-mobile-web-app-capable 等标签在 opening.html 头部。 |
| 16 | 分层懒加载器 | `js/lazy-boot.js` → `window.YJLazy` | 否 | 是 | PASS | `text/yj-lazy` 脚本分 batch/demand；demand 组全局符号装 shadow 桩（调用即加载并重放）；DOMContentLoaded 语义补全防“静默全废”；`?yjlazy=0` 一键退回同步加载供排障。 |
| 17 | 移动端触控目标 ≥44px | `css/touch-targets.css`（`@media (max-width: 640px)`） | 否 | 是 | REVIEW | 按钮/图标键 min-height/min-width 44px（#xyBuddy 内按钮因 scale(.68) 反推补偿到 66px）；小字抬到 12px；页脚链接命中区加大。窄屏真机未逐一实测，建议 Playtest 确认。 |
| 18 | 界面遮挡与输入可达性修复 | `css/occlusion-fix.css` | 否 | 是 | PASS | wr-hud/z-index 调整不再遮输入；小云立绘穿透点击 + hover 恢复；apiHintBar 单行省略；world-clock 避让返回按钮；`.input-area` / `#userInput` / `#sendBtn` 无条件可见可交互（v7.4.0 兜底，避免状态抽屉残留导致“无法输入”）。 |
| 19 | 存档 / 读档（存粮与存档槽） | `js/save-slots.js`、`js/save-codec.js` | 否 | 是 | PASS | 存档编码/槽位管理，入口在创作室；与文件桥并行（存档走本地 IndexedDB/localStorage 而非文件桥，职责分离）。 |
| 20 | 左侧栏 / 主布局 | `js/left-rail.js`、`css/left-rail.css`、`css/base-style.css` `.main-layout` | 否 | 是 | PASS | flex 布局，`#chatArea min-width: 0` 防溢出；has-left-rail 体下聊天区 padding-bottom 留世界状态条空间。 |

> **项目级副本说明**：`client/capacitor-app/www/` 是项目根目录的完整镜像（Capacitor 构建用），属于构建产物副本，非源码逻辑重复，不计入功能重复。

---

## 2. 重复功能详述（建议 engineering-lead 确认）

| 候选重复 | 涉及文件 | 判定 | 建议 |
|----------|----------|------|------|
| 地图/舆图数据层 | `js/atlas-panel.js`（862 KB）、`js/atlas-supplement.js`（521 KB）、`js/atlas-potato.js`（90 KB）、`js/world-plus.js`（89 KB）、`js/world-runtime.js` | 疑似数据重复 | 确认各自服务的世界集合是否重叠，保留一个“单源真值”，其余改为引用或适配器 |
| 文件读写/导出 | `js/file-bridge.js`、`js/card-io.js`、`js/preset-io.js`、`js/zip-writer.js` | 职责边界模糊 | file-bridge 保留“授权文件夹读写+备份回滚”；card-io/preset-io 保留卡牌/预设导入导出；zip-writer 保留打包；文档化各自入口，避免小云同时调多个写同一文件 |
| 开发者工具面板 | `js/xiaoyun-buddy.js`（XYDev 造物工坊）、`js/mo-devtools.js` | 功能相近（均为模块开发/预览） | 确认 XYDev 面向玩家“造新模块”，mo-devtools 面向“自主巡检/模块地图”，入口分开即可 |
| AI 输出管线 | `js/ai-message-builder.js`、`js/ai-response-handler.js`、`js/ai-output-gate.js`、`js/ai-augment.js` | 分层流水线，非严重重复 | 保留分层，仅需确认 gate 与 handler 的拦截顺序不冲突 |

未发现“同页面同入口双重跳转”或“两个按钮做同一件事”的显性重复（如 cover-portal 已 capture 拦截“踏云”，opening.html 兜底跳转不会重复触发）。

---

## 3. 环境可用性矩阵

| 功能 | 桌面 Chrome/Edge | 桌面 Firefox/Safari | 移动浏览器 | Capacitor APK（Android） | Electron 桌面端 |
|------|------------------|---------------------|------------|--------------------------|-----------------|
| 文件桥授权 | ✅ 支持 | ❌ 不支持 `showDirectoryPicker` → 降级提示 + 导出补丁包 | ❌ 不支持 → 降级提示 + 导出补丁包 | ❌ 不支持 → 降级提示 + 导出补丁包 | ✅ 支持 |
| 物理返回键 | — | — | — | ✅ Capacitor App 插件处理 | — |
| 商业化授权占位 | ✅ 本地占位 | ✅ 本地占位 | ✅ 本地占位 | ✅ 本地占位 | ✅ 本地占位 |
| Android 下载/外链桥 | — | — | — | ✅ WebView 环境可用 | — |
| 自绘标题栏 | — | — | — | — | ✅ 仅 Electron |

---

## 4. 整体质量门判定

**PASS**。全部核心功能均有明确入口；在目标环境下主流程可用；文件桥与返回键在移动端/Capacitor 存在平台限制，但均已做明确降级与提示，未出现静默失败；无显性功能重复导致的用户困惑。

**保留 REVIEW 项**（写入 fix-list 并随 v7.7.1 跟进验证）：
- 文件桥在非 Chrome/Edge 环境的原生授权不可用（平台限制，降级路径已就绪）。
- 窄屏（≤640px）部分 `white-space: nowrap` 标签与顶栏按钮的横向溢出风险（文字穿过屏幕）。
- atlas 系列与文件 IO 系列的疑似重复，需 engineering-lead 确认后合并或标注职责边界。
