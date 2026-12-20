# 云境 v7.7.0 · 测试用例集

**编制**：严守真（质量保障与测试工程师）
**版本**：v7.7.0
**覆盖目标**：所有核心功能（文件桥、返回键、授权占位、封面入口、按钮/输入交互、文字溢出、移动端套壳、CSS 适配）
**用例类型**：AUTO = 自动化可执行；MANUAL = 手动执行；PLAYTEST = 玩体测试（新玩家/中盘/难度曲线）
**执行状态模板**：[ ] 未执行 / [x] 通过 / [ ] 失败 / [~] 阻塞
**缺陷关联**：关联 `tests/function-fix-list.md` 中的 F-xx

---

## 使用说明

1. 每条用例给出「入口」「前置」「步骤」「预期结果」，可直接用于手动回归或转化为自动化脚本。
2. 执行后在 `[ ]` 前打标记，失败者缺口填入 Bug 编号并同步到 `production/qa/bugs/`。
3. 移动端用例需在真机/模拟器（375×812 及 Capacitor APK）上执行；桌面用例在 Chrome/Edge 执行，Firefox/Safari 作为降级路径校验。

---

## 模块 A：封面入口与世界选择器（cover-portal / opening）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-001 | 封面四入口可见且可点击 | MANUAL | `opening.html` `#menu` | 浏览器打开 `opening.html` | 1. 观察 `#menu` 下 4 个 `.entry` 按钮（踏云/续梦/观星/造物）<br>2. 依次点击每个按钮 | 4 个按钮均可见、可点击；点击后按 `TARGET` 跳转（新档/读档/设置/造物）；无重复跳转（cover-portal capture 阶段先拦截“踏云”并 preventDefault） | P0 |
| TC-002 | 封面键盘导航（上下/回车） | MANUAL | `opening.html` `#menu` | 同上 | 1. 按 `ArrowDown` / `ArrowUp` 切换选中项<br>2. 按 `Enter` 确认 | `data-active="1"` 随方向键移动；回车触发当前选中项跳转 | P1 |
| TC-003 | 封面“踏云”打开世界选择器 | MANUAL | `opening.html` → `cover-portal.js` | 同上 | 1. 点击“踏云”<br>2. 观察 `.cp-overlay` 弹出 | 弹出世界选择器 overlay，显示分类标签与世界卡片；无白屏、无报错；atlas 数据层按需加载（3.5 s 兜底放行） | P0 |
| TC-004 | 世界选择器“返回封面/关闭” | MANUAL | `cover-portal.js` `close()` | 已打开世界选择器 | 1. 点击“返回封面”或 ✕ 关闭<br>2. 按 ESC（如支持） | Overlay 关闭，焦点返回上一次激活元素；无残留遮罩 | P1 |
| TC-005 | 世界选择器“进入世界” | MANUAL | `cover-portal.js` `detailAction("enter")` | 已打开世界详情 | 1. 选择一个世界，点“进入世界” | 跳转 `studio.html?genre=<世界名>`；页面加载无控制台报错 | P0 |
| TC-006 | 入口守卫：直接访问子页被弹回 | MANUAL | `entry-guard.js` | 未设 `sessionStorage.yunjing_cover_seen` | 1. 直接在新标签打开 `studio.html` | 页面守卫拦截，弹回 `opening.html` 并展示 deniedTip 轻提示；不阻断后续从封面正常进入 | P1 |

---

## 模块 B：文件桥 / 文件工坊（file-bridge）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-010 | 文件桥：桌面 Chrome 授权项目文件夹 | MANUAL | `studio.html` → 文件工坊（FileBridge 懒加载） | Chrome/Edge 桌面版 | 1. 打开文件工坊，点“授权项目文件夹”<br>2. 系统弹窗选择云境项目根目录 | 授权成功提示；`FileBridge.hasRoot()` 为 true；句柄写入 IndexedDB，刷新后无需重复授权（restore） | P0 |
| TC-011 | 文件桥：非 Chrome/Edge（Firefox/Safari/移动端）降级提示 | MANUAL | `file-bridge.js` `supported()` / `isMobileEnv()` | Firefox 或 Safari 或手机浏览器 | 1. 打开文件工坊，点“授权项目文件夹” | 不静默失败；弹出明确提示：“当前环境不支持文件夹授权……请用‘导出补丁包’或回桌面 Chrome/Edge” | P0 |
| TC-012 | 文件桥：读写文件（白名单与路径保护） | MANUAL | `FileBridge.read()` / `write()` | 已授权 | 1. 读取 `js/file-bridge.js`<br>2. 尝试读取 `../../etc/passwd`（越界）<br>3. 尝试读取 `.exe` / 非白名单文件<br>4. 写入一个允许的 `.js` 文件（小于 3MB） | 允许文件可读可写；越界/绝对路径/非白名单扩展名均被拒绝并给出明确错误；写入前自动创建 `.yj-backups/` 备份 | P0 |
| TC-013 | 文件桥：写入权限验证与回滚 | MANUAL | `FileBridge.write()` / `undoAt()` | 已授权 | 1. 修改并写入一个测试文件<br>2. 在“最近改动”点“回滚” | 写入成功；回滚后文件内容恢复到写入前；localStorage 变更日志记录 | P1 |
| TC-014 | 文件桥：diagnose() 自检 | MANUAL | `FileBridge.runDiagnose()` | 已授权 | 1. 点“立即自检” | 输出自检结果：JS 语法、HTML 引用缺失、重复 id、脚本版本不一致四类；无问题时显示“✅ 没查出问题” | P1 |
| TC-015 | 文件桥：导出补丁包 | MANUAL | `FileBridge.exportPatches()` | 有补丁记录 | 1. 点“导出补丁包” | 下载 `.json` 补丁包，包含 patches 与 howto 说明，可在外部编辑器应用 | P1 |

---

## 模块 C：移动端物理返回键（mobile-back-button / Capacitor）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-020 | 返回键：关最上层弹层 | MANUAL | Capacitor APK 物理返回键 | APK 已安装并运行；有弹层/对话框/文件工坊打开 | 1. 在 App 内打开一个弹层（如 ui-dialog 或文件工坊）<br>2. 按物理返回键 | 先关闭当前弹层，不退出 App；一次返回只退一层 | P0 |
| TC-021 | 返回键：退 WebView 子页历史 | MANUAL | Capacitor APK 物理返回键 | 在 studio 内有子页历史（如 settings → opening） | 1. 无弹层打开时，按返回键 | 触发 `window.history.back()` 退回上一页面；无历史记录时兜底回 `opening.html` | P1 |
| TC-022 | 返回键：退出 App | MANUAL | Capacitor APK 物理返回键 | 已在首页/无子页且无弹层 | 1. 按返回键 | 调用 `App.exitApp()`，App 退出；不误触发时无异常 | P0 |
| TC-023 | 返回键：非 Capacitor 环境零副作用 | MANUAL | 浏览器 / PWA / Electron | 打开网页版 | 1. 按浏览器“后退”或不做操作 | `mobile-back-button.js` 首行 `return`（无 `window.Capacitor`），不注册监听，不影响浏览器原生后退 | P1 |
| TC-024 | Capacitor App 插件已注入 | MANUAL | `capacitor.plugins.json` / `capacitor.config.json` | Android 构建产物 | 1. 核对 `android/app/src/main/assets/capacitor.plugins.json` 含 `@capacitor/app`<br>2. 核对 `capacitor.config.json` android.includePlugins 含 `@capacitor/app`<br>3. 确认构建流程执行了 `npx cap sync` | 三项一致，BackButton 原生能力可用 | P0 |

---

## 模块 D：商业化授权占位（yj-license）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-030 | 授权占位界面语义正确 | MANUAL | `YJLicense.open()` 控制台调用 | 任意页面 | 1. 控制台执行 `YJLicense.open()`<br>2. 观察模态框文案 | 模态框标题“授权 · 商业化预留”，正文明确“尚未启用、不联网、不校验真伪、不涉支付、云境完全免费”；`isPlaceholder === true` | P1 |
| TC-031 | 授权占位校验演示码 | MANUAL | `YJLicense.verifyPlaceholder()` | 同上 | 1. 输入 `YUNJING-DEMO-2026` 点“校验演示码”<br>2. 输入错误码 | 演示码通过，状态显示“已激活（非真实授权，仅本地演示）”；错误码提示“演示码不正确”或格式提示 | P2 |
| TC-032 | 授权占位不自动挂载可见入口 | MANUAL | `yj-license.js` `mount()` | 同上 | 1. 打开任意页面，不主动调用 open | 页面中不应出现 YJLicense 的可见按钮入口（v4.37.0 默认不挂载） | P1 |

---

## 模块 E：按钮可点击 / 输入可交互（交互可达性）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-040 | 所有主要按钮可点击（桌面） | MANUAL | 各页面 `.btn`, `.btn-solid`, `.btn-ghost`, `.top-btn` | 桌面 Chrome | 1. 依次点击页面内主要按钮（封面入口、设置项、对话框确认/取消、文件工坊按钮） | 每个按钮点击后有相应反应（导航/弹窗/状态变更），无“无反应”按钮 | P0 |
| TC-041 | 输入框可聚焦可输入 | MANUAL | `#userInput`, `input[type="text"]`, settings 各输入项 | 同上 | 1. 点击输入框<br>2. 输入文字<br>3. 按回车（如适用） | 输入框获得焦点、可输入文字；回车触发对应动作（如 ui-dialog prompt 确认） | P0 |
| TC-042 | 对话框 ESC / Enter / ✕ 关闭 | MANUAL | `js/ui-dialog.js` | 触发任何 alert/confirm/prompt | 1. 弹出对话框<br>2. 按 ESC、点击 ✕、点击确定/取消 | 对话框正确关闭并返回相应结果；prompt 回车在 input/focus 时提交 | P1 |
| TC-043 | 移动端触控目标 ≥44px | MANUAL | `css/touch-targets.css` | 手机/模拟器 375×812，窄屏 ≤640px | 1. 点击小型按钮（顶栏工具键、版本徽标、小云面板发送按钮） | 触控命中区不小于 44×44（#xyBuddy 内按钮因缩放反推到 66px），单手操作不误触 | P1 |
| TC-044 | 输入区不被遮挡（输入可达性） | MANUAL | `occlusion-fix.css` `.input-area` | studio.html 聊天页面 | 1. 打开状态抽屉 / 小云面板 / 世界状态条<br>2. 尝试在 `#userInput` 输入 | 输入区始终可见可交互（`visibility: visible !important`），不被 fixed 装饰层或状态抽屉残留吞点击 | P0 |

---

## 模块 F：文字穿过屏幕 / 溢出 / 适配（CSS）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-050 | 窄屏顶栏按钮不溢出 | MANUAL | `css/base-style.css` `.top-btn` / `.top-actions` | 窗口宽度 ≤640px | 1. 打开任意页面，缩窄至 375px<br>2. 观察顶栏按钮 | 按钮文字不横向溢出屏幕、不互相覆盖；必要时可滚动或改为图标 | P1 |
| TC-051 | nowrap 标签不穿出容器 | MANUAL | `css/atlas-canon-layer.css` `.acp-lvtag`、`base-style.css` 小标签 | 各标签页 | 1. 在含长文本标签的页面（如资料库、地图下钻）观察 | 长文本被省略或换行，不穿出容器边界；无“文字穿过屏幕”现象 | P1 |
| TC-052 | 遮挡修复：输入行/发送键不被盖 | MANUAL | `occlusion-fix.css` `.wr-hud` / `#xyBuddy` | studio.html | 1. 打开世界状态条与小云立绘<br>2. 尝试点击底部输入行与发送键 | 世界状态条 z-index 降至输入行之下；小云立绘穿透点击，hover 恢复可点；输入/发送可正常点击 | P0 |
| TC-053 | 顶部“未配置模型”提示单行省略 | MANUAL | `occlusion-fix.css` `#apiHintBar` | 出现提示条的页面 | 1. 触发未配置模型提示 | 提示条单行内省略（ellipsis），不换行顶正文 | P1 |
| TC-054 | 自绘标题栏不遮桌面端顶栏按钮 | MANUAL | `desktop-shell.js` `yj-shell-on` + CSS 补偿 | Electron 桌面端 | 1. 打开 Electron 客户端 | 页面顶栏内容被向下补偿约 40px，不被自绘标题栏遮住 | P1 |

---

## 模块 G：懒加载与桩（lazy-boot）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-060 | 按需脚本加载（FileBridge 桩） | MANUAL | `studio.html` `text/yj-lazy` `FileBridge` | 打开 studio.html | 1. 页面首屏未加载 file-bridge.js<br>2. 打开文件工坊触发 FileBridge | 首屏不阻塞；触发后按需加载 file-bridge.js，`window.FileBridge` 可用；DOMContentLoaded 语义已补全，无“静默全废”模块 | P1 |
| TC-061 | `?yjlazy=0` 退回同步加载 | MANUAL | `lazy-boot.js` `NO_LAZY` | 打开 `studio.html?yjlazy=0` | 1. 刷新页面 | 所有脚本按原顺序立即加载，行为与未分层前一致，供排障回退 | P2 |

---

## 模块 H：网络与更新（net-guard / 更新元数据）

| ID | 标题 | 类型 | 入口 | 前置 | 步骤 | 预期结果 | 优先级 |
|----|------|------|------|------|------|----------|--------|
| TC-070 | 网络 429/5xx 退避重试 | MANUAL | `js/net-guard.js` | 模拟接口返回 429 | 1. 触发受限接口请求 | 请求按指数退避 + 抖动重试，最多 4 次，不阻断主流程；撞 429 后该接口间隔自适应拉长 | P1 |
| TC-071 | 更新元数据版本一致 | MANUAL | `update-latest.json` | — | 1. 核对 `update-latest.json` 版本与 `v=7.7.0` 脚本参数一致 | version / releaseTag 均为 7.7.0；资源带 SHA-256 校验 | P2 |

---

## 验收与回归

- 烟雾测试门控：TC-001、TC-003、TC-005、TC-010、TC-020、TC-022、TC-040、TC-041、TC-044、TC-052 必须全部通过，方可判定“本版本可发布”。
- 已修复的缺陷（F-01 ∼ F-08 对应项）需补充对应用例的回归执行，并在 `tests/regression-suite.md` 中登记。
- flaky 测试：若某用例多次“有时通过有时失败”，需隔离后单独排查，不得污染 CI 信号。
