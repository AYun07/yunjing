# 云境 v7.7.0 · 需要修复的功能清单

**编制**：严守真（质量保障与测试工程师）
**依据**：`tests/function-audit.md` 审计结果
**优先级定义**：
- P0：功能不可用、数据丢失、安全越界、或导致页面假死/崩溃；必须在发布前修复。
- P1：功能在特定环境不可用、或存在可感知的视觉/交互缺陷；建议本版本修复，不可则下个小版本。
- P2：体验优化、代码重复清理、测试覆盖补充；可排入后续迭代。

---

## 修复清单

| ID | 功能名 | 问题描述 | 优先级 | 建议修复措施 | 关联文件 |
|----|--------|----------|--------|--------------|----------|
| F-01 | 文件桥（FileBridge） | Capacitor APK / 移动浏览器 / Firefox / Safari 不支持 File System Access API (`showDirectoryPicker`)，无法完成文件夹授权。模块已给出明确降级提示与“导出补丁包”路径，**未静默失败**，但原生“授权项目文件夹”在移动端不可用。 | P1 | 保留现有降级文案；在 `xiaoyun.html` / 设置页增加一条“环境提醒”：当前环境不支持文件夹授权，如需让小云改文件，请在桌面 Chrome/Edge 打开云境工坊授权，或用“导出补丁包”交外部编辑器。避免用户反复点授权按钮后误以为按钮失效。 | `js/file-bridge.js` |
| F-02 | 小云授权自检 | 用户反馈“小云授权自检失败”。排查：`js/yj-license.js` 为商业化占位，非真实授权，当前云境完全免费，无真实自检失败点；小云造物模块的“自检”是运行自检（报错后最多 2 轮 AI 自修复），与授权无直接关系。用户困惑源于“授权/自检”两个概念混用，且授权占位入口不可见（mount() 默认不挂载）。 | P1 | 在文件工坊 / 小云面板增加一条可点的“授权状态”说明：点开后展示 `YJLicense.status()`（占位 / 未启用 / 免费开放）与文件桥当前授权状态（`FileBridge.hasRoot()`），统一两处状态，消除“自检失败”的误读。 | `js/yj-license.js`, `js/file-bridge.js`, `js/xiaoyun-buddy.js` |
| F-03 | 返回键行为（Capacitor） | 移动端 APK 按物理返回键此前表现像“卡死”（无可用动作）。`mobile-back-button.js` 已实现：关弹层 → 退子页 → 退出 App；但依赖 `@capacitor/app` 插件通过 `npx cap sync` 注入原生接线，若未 sync，监听注册失败，回退到系统默认。 | P1 | 确认构建流程已执行 `npx cap sync` 使 `capacitor.plugins.json` 中的 App 插件生效；在 CI/Android 构建步骤中显式校验 `capacitor.plugins.json` 含 `@capacitor/app`；加一条兜底：若插件不可用且非桌面环境，显示轻量提示“返回键将交由系统处理”。 | `js/mobile-back-button.js`, `client/capacitor-app/capacitor.config.json`, `client/capacitor-app/android/app/src/main/assets/capacitor.plugins.json` |
| F-04 | 文字穿过屏幕（窄屏溢出） | `css/base-style.css` 多处 `white-space: nowrap`（`.top-btn`、顶栏动作区 `top-actions`、部分小标签）。在 ≤640px 窄屏，顶栏按钮文字可能横向溢出或被截断；`css/atlas-canon-layer.css` `.acp-lvtag` 与 `css/atlas-drilldown.css` 某处 `white-space: nowrap` 无 `overflow`/`text-overflow` 保护，极端长文本可能撑开或穿出容器。 | P1 | 给受影响的 nowrap 元素增加 `overflow: hidden; text-overflow: ellipsis; min-width: 0;`，或在父容器加 `min-width: 0`；在窄屏媒体查询内将过长顶栏按钮改为图标-only 或可滚动；在真机（375×812）与窄屏桌面下做 Playtest 验证。 | `css/base-style.css`, `css/atlas-canon-layer.css`, `css/atlas-drilldown.css`, `css/touch-targets.css` |
| F-05 | 文件 IO 职责边界模糊 | `file-bridge.js` / `card-io.js` / `preset-io.js` / `zip-writer.js` 都涉及文件读写/导出，若小云并发调用多个写同一文件，可能覆盖冲突；用户难以知道该用哪个入口。 | P2 | 编写 `production/qa/file-io-boundary.md` 文档，明确：file-bridge = 授权文件夹读写+备份回滚（小云改项目源码主入口）；card-io = 卡牌导入导出；preset-io = 预设读写；zip-writer = 打包下载；在 file-bridge 面板增加“当前写入锁”提示，避免并发写。 | `js/file-bridge.js`, `js/card-io.js`, `js/preset-io.js`, `js/zip-writer.js` |
| F-06 | atlas 系列数据重复嫌疑 | `atlas-panel.js`（862 KB）、`atlas-supplement.js`（521 KB）、`atlas-potato.js`（90 KB）、`world-plus.js`（89 KB）、`world-runtime.js` 存在地点/世界数据重叠嫌疑，可能导致同一地点在资料库/地图中出现两条不同版本。 | P2 | 由 engineering-lead 确认各文件服务的世界集合；选定一个“单源真值”，其余改为引用或适配器；在 `cover-portal.js` 世界选择器中验证每个世界只出现一次。 | `js/atlas-panel.js`, `js/atlas-supplement.js`, `js/world-plus.js`, `js/world-runtime.js`, `js/cover-portal.js` |
| F-07 | 开发者工具入口分离 | `xiaoyun-buddy.js` 的 XYDev 造物工坊与 `mo-devtools.js` 功能相近，玩家可能不知应进哪个。 | P2 | 明确定位：XYDev 面向玩家“造新模块”（入口 = 封面造物）；mo-devtools 面向“自主巡检/模块地图”（入口 = 创作室工具箱）；各自页面/菜单加一句话定位说明。 | `js/xiaoyun-buddy.js`, `js/mo-devtools.js` |
| F-08 | 自检断言覆盖不足 | `file-bridge.js` `diagnose()` 仅检查前 80 个 JS 文件、前 12 个 HTML 文件，大型项目中超出部分不进入自检；版本号一致性仅检查 `studio.html`。 | P2 | 将 diagnose 的文件上限提升或分批次检查；版本一致性扩展到全部入口 HTML（opening/xiaoyun/settings/studio）；将 diagnose 结果可在 CI 中按需离线运行。 | `js/file-bridge.js` |

---

## 优先级汇总

- P0：无（经审计，未发现导致崩溃、数据丢失、安全越界的 P0 缺陷）。
- P1：F-01、F-02、F-03、F-04（影响核心可用性或用户认知，建议 v7.7.0 发布前或紧随其后修复）。
- P2：F-05、F-06、F-07、F-08（体验与工程质量，排入后续迭代）。

**质量门建议**：F-01∼F-04 为 P1，如不在 v7.7.0 修复，需在发布说明中以已知问题（Known Issues）形式披露，并提供降级操作指引；F-05∼F-08 不阻塞发布。
