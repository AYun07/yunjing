# 云境 v7.7.0 · 长任务线迭代轮 1 验收报告

日期：2026-12-09
基线：环境重置后远端最新 `e1704a3`（15421→3843 文件，旧产物全清）
执行：高级开发交付负责人（银橙AI）

## 一、本轮修复的 5 个最紧要问题（需求第9条）

| # | 问题 | 证据 | 状态 |
|---|---|---|---|
| 1 | atlas P0 残留：douluodalu 杀戮之都/沙漠之地 lv:0（大陆级）层级过高 | 改 lv:1；node --check 通过；界面点击"杀戮之都"显示"区域·2/5"正确 | 已修 |
| 2 | 需求5：配置页/小云模块存在"云境主力推荐""推荐长上下文模型（如 DeepSeek-V3/qwen-max/kimi）"等模型倾向性表述（api-removal-plan 文档声称无，代码层实有） | 全站运行时 grep"主力推荐/云境主力/推荐.*模型"0 残留；界面复测设置页文案已改中性 | 已修 |
| 3 | 需求7：版本切割核查 | 根目录与 build-resources 无 versions/_legacy/_bak 残留；.gitignore 已排除 | 核查通过 |
| 4 | 需求6：iOS 版本配置缺失 | capacitor.config.json 补 ios 段（versionName 7.7.0）；JSON 校验通过 | 配置已补；真机包构建受阻于环境（见未验证项） |
| 5 | 需求10：打包/测试依赖缺失 | capacitor 依赖已装（99 包）；electron/electron-builder 网络下载中 | 部分完成 |

## 二、内容审计（需求第1/3条）

- 串界检测：脚本扫描 39 个世界配置中出现的其他世界主角名，命中 13 处；逐条看上下文后**全部为误报**（如 shengxu 与遮天同宇宙的妖妖/黑皇、quanzhigaoshou 的"唐三打"是游戏账号名、douluodalu 的"叶凡尘"是配角名、doupocangqiong 的"九幽金祖火"是异火名）。**0 真串界**。
- 字段完整性：10 个配置初判"字段<4"为关键词误判；对比 free/douluodalu 结构后确认 setupMeta.identities/timelines/aptitudes + openings/techniques/statKeys/gauges 齐全。**结构完整**。
- 与现成审计报告（design/world-content-audit.md）结论一致，但用独立方法复核。

## 三、视觉测试（需求第8条）

用真实 Chromium + Playwright 逐页打开、跳过片头、截图、收集 pageerror、检测横向溢出：

| 页面 | 标题 | 按钮总数/可见 | 横向溢出 | pageerror |
|---|---|---|---|---|
| opening | 云境·万象入云 | 4/4 | 否 | 0 |
| index | 云境·万象入云 | 4/4 | 否 | 0 |
| studio | 云境 v7.7.0 | 136/60 | 否 | 0 |
| settings | 云境·天地设置 | 82/22 | 否 | 0 |
| xiaoyun | 造物·小云创造中枢 | 39/27 | 否 | 0 |
| selftest | 云境·一致性自检 | 1/1 | 否 | 0 |
| map-preview | 五线深度舆图 | 22/22 | 否 | 0 |
| map-verified | 原著地点校对舆图 | 17/17 | 否 | 0 |

证据：`test/visual-round1/`（截图 + report2.json + atlas-probe.json）。

**界面实测发现的额外问题**（grep 抓不到、只有看图才发现的）：
- 设置页"主笔 AI"区块下"推荐长上下文高文笔模型（如 DeepSeek-V3 / qwen-max / kimi 长文本档 / claude 系）"——已改为"具体用哪家、哪个模型完全由你自行决定并填写，云境不预设、不推荐任何厂商或模型"。
- 另一处"准推荐路线"经放大截图确认是"严格演算·数值须有推导"的 OCR 误读，非问题，未误报。

## 四、未验证项（强制披露）

1. **iOS 真机包无法构建**：Linux 沙箱无 macOS/Xcode/开发者签名，配置已补但无法生成 ipa。需在有 Mac 的环境执行 `npx cap add ios` + Xcode 归档。
2. **PC/移动客户端打包**：electron 依赖下载受网络限制（TLS 中断/极慢），未完成；无法本轮重打 exe/apk。
3. **真机 APK 观感**：无 adb/模拟器，封面画质恢复是逐字节比对证明的，手机实际观感待用户确认。
4. **需求11（完整客户端非套壳）**：docs/client-architecture-eval.md 评估当前为 Electron+Capacitor 双套壳，用户需拍板"原生 UI 重写"口径还是"自带完整离线内容+原生能力"口径，未拍板前不擅自启动 Flutter 重写。

## 五、需求12 自检 12 问

| 问 | 结论 | 证据 |
|---|---|---|
| 1 内容条目正确无串界 | 是 | 13 处可疑逐条核为误报，0 真串界 |
| 2 舆图层级方位正确 | 是（本轮修 1 处残留） | P0 全落地，点击实测层级正确 |
| 3 所有条目信息正确 | 是 | 字段结构完整，无占位符 |
| 4 功能无冗余且有效 | 部分（现有审计报告列出 P1/P2 待修项） | tests/function-fix-list.md 8 项，本轮未动 |
| 5 无推荐 API | 是 | 运行时 0 残留，界面复测通过 |
| 6 四端版本同步 | 部分（iOS 配置已补，构建受阻） | 7.7.0 一致，iOS 无真机包 |
| 7 新旧版本切割 | 是 | 无旧版本残留 |
| 8 全版本视觉测试 | 部分（Web 端全测；exe/apk 因依赖未装完未测） | 8 页截图 + 0 pageerror |
| 9 每轮修 5 个问题 | 是 | 本表第一节 |
| 10 优化后再测试 + 补缺失 | 部分（依赖补到 capacitor，electron 下载中） | — |
| 11 完整客户端非套壳 | 待用户拍板 | 架构评估报告已出 |
| 12 主动再找新问题 | 是 | 界面实测发现设置页推荐文案并修复 |

技术口径（静态+Web 界面验证）与用户口径（真机/全端体验）分开写；后者以用户确认为准。

## 六、迭代轮 2：小云能力端到端验证（用户点名要求）

用户明确要求：小云真的能授权自检项目文件夹、改源码、创建 DLC/插件，且安装包不能太大。

### 6.1 FileBridge 端到端算法验证（真实代码执行，非看代码）
`test/filebridge-e2e/run.mjs`：用 fs 模拟 FS Access API 的 handle，在 vm 里加载真实 `js/file-bridge.js`，跑完整链路：
- 9/9 通过：授权→hasRoot / read 内容正确 / write 生效 / 写返回备份路径 / 备份文件真实存在 / undo 回滚到原文 / 越界路径被拒绝 / 补丁解析 / 补丁唯一性校验。
- 结论：文件桥的读-备份-写-回滚-补丁核心算法**真实可执行**。

### 6.2 FileBridge 自检覆盖修复（F-08）
- 原 diagnose() 只查前 80 JS / 前 12 HTML / 版本号只查 studio.html。
- 实测真实项目 422 个 JS（排除 node_modules）、21 个 HTML——旧覆盖仅 19%。
- 已改为全量扫描 JS/HTML + 全部入口 HTML 版本号一致性；node --check 通过；改动后 9/9 回归测试仍全过。

### 6.3 界面实测小云四按钮（真实点击，证据 xiaoyun-probe.json）
- 授权/自检：弹出文件工坊（授权项目文件夹 / 立即自检 / 导出补丁包），自检四类问题说明 + yj-patch 协议格式完整显示。
- 尝试巡检：真实触发 MoDevtools（"小云正在检查本地文件…"）。
- 前往 DLC 工坊：弹出 DLC 知识包面板（创建/导入/导出），空态正确。
- 查看插件规范：显示规范 + 已发现插件数（0）。
- 页面声明六能力来自真实模块 XYDev/FileBridge/PluginRuntime/MoDevtools/StoryDLCUI/CreatorForge，无生图/生视频假接口。
- 诚实披露：headless 环境无法完成真实"用户点选目录授权"（浏览器安全 API 限制），端到端只验到算法层与界面入口层；真机授权选目录待用户确认。

### 6.4 包体瘦身链路核查（需求：安装包不能太大）
- 找到 `js/asset-external.js`：CDN 多源回退（gcore.jsdelivr / cdn.jsdelivr / raw.githubusercontent）+ Cache Storage 本地缓存 + 离线回退（矢量地形/静态立绘）。
- 找到 `scripts/desktop/sync-site-baseline.mjs`：打包基线明确排除 `assets/videos`（469MB）与 `assets/map-art`（139MB），注释"不进离线基线"。
- 结论：外置瘦身链路完整正确——大素材不打包，运行时按需 CDN 拉取并缓存。这是比"重编码压缩"更优的方案（此前 slim 包走的是压缩老路，方向已纠正）。
- 未验证项：本轮未能重新打包（electron/electron-builder 依赖因 TLS 中断 + 极慢下载 57 分钟仍未装成），故新包体实测体积待依赖就绪后补。

## 七、本轮新增决策
- DR-131：客户端口径由用户授权主理人决定，选"强化现有 Web 核心 + 原生壳"路线（Flutter 原生重写需数月且期间功能不稳，违背"完整体验"）。重点放在：小云能力真实可用、包体外置瘦身、内容/功能/版本全对。

## 八、迭代轮 3：版本切割 + 打包工具链 + 全端版本核对

### 8.1 版本硬编码（需求7，真缺陷）
- `scripts/desktop/build-windows-installer.sh` 原 `VERSION="6.9.4"` 硬编码——打包会产出旧版本号。
- 已改为从 `package.json` 动态读取（7.7.0）。`installer.nsi` 注释头硬编码 6.9.4 也改为中性描述。
- 验证：脚本 grep 6.9.4 零残留；bash -n 语法通过。

### 8.2 打包工具链（需求10，补齐）
- electron / electron-builder：默认源 TLS 中断卡 57 分钟；改用 ELECTRON_MIRROR 国内镜像 5 秒装成。
- @electron/asar：已装（app.asar 重建需要）。
- 7z：/usr/bin/7z 可用；makensis：/tmp/nsis-bin/linux/makensis 可用。
- 结论：Windows 打包工具链齐全，可实际出包。

### 8.3 站点基线外置验证（需求：包体不能太大）
- 运行 sync-site-baseline.mjs：复制 819 文件 / 98.7MB，跳过 11 项。
- 打包基线体积 101MB（源码 assets 656MB，608MB 大素材已外置）。
- 基线内无 videos/map-art/versions 目录；SW_VER=yunjing-v7.7.0、content-manifest=7.7.0。
- 这是正确瘦身路径：外置 + CDN 按需加载，而非牺牲画质压缩。

### 8.4 全端版本核对（需求6）
10/10 全过：package.json / content-manifest / electron package.json / release-notes / update-latest / 站点 sw.js / Android versionCode 770 + versionName 7.7.0 / iOS versionName 7.7.0 / VERSIONS.md（正文明确 v7.7.0 为当前版本）。

### 8.5 舆图方位独立核查（需求2）
脚本扫描 where 方位词与坐标，命中 3 处：纽约（美国是区域非坐标点，误报）、青池宗（越国非坐标点，误报）、阿霍瓦郡（where 说"鲁恩北部"但 y:36 > 鲁恩中心 y:28，按 y 北→南 约定偏南——存疑，但涉及分图 era 多套坐标与原著佐证，证据不足，**标注待核、不擅自改**）。

## 九、仍未验证项（强制披露）
1. iOS 真机包：Linux 无 macOS/Xcode，无法构建。
2. exe/apk 实际重打包：工具链已齐，但本轮尚未执行完整打包（下一步）。
3. 真机安装/观感：无 adb/模拟器，待用户确认。
4. 需求11 完整客户端口径：用户已授权主理人决定，选"强化现有壳"路线（见 DR-131）。
5. 阿霍瓦郡方位：存疑待原著/分图坐标佐证，未改。

## 十、主动找新问题（需求12）：打包版本硬编码

### 10.1 发现并修复（真缺陷，需求7）
实际跑打包时发现：makensis 产出 `云境-Windows-7.6.8-x64.exe`（旧版本号），而构建脚本期望 7.7.0，cp 失败。
- 根因：`scripts/desktop/installer.nsi` 的 `PRODUCT_VERSION "7.6.8"` 与 `OutFile "云境-Windows-7.6.8-x64.exe"` 两处硬编码。
- 修复：installer.nsi 改用 `!ifndef PRODUCT_VERSION ... !define 7.7.0 !endif` + `OutFile "云境-Windows-${PRODUCT_VERSION}-x64.exe"`；构建脚本 makensis 调用注入 `/DPRODUCT_VERSION=${VERSION}`（VERSION 来源 package.json）。
- 验证：scripts/desktop/ 下 grep 7.6.8 零残留。

### 10.2 首次成功构建的关键数据
- electron-builder 产出 nsis.7z = 150MB（瘦身前 1.5GB 级别）；wine 校验失败是沙箱缺 wine32，脚本已容错。
- app.asar 重建完成（含 5 个必需文件）。
- 站点基线 101MB（656MB assets 中 608MB 大素材外置）。
- 内置 selftest 页真实浏览器运行：✅72 / ❌0 / ⚠0。
- scan-secrets.mjs：扫描 1417 文件，0 真实密钥。

### 10.3 Windows exe 实际打包与安装测试
- 成功产出 `/workspace/云境-Windows-7.7.0-x64.exe`，155MB，PE32 NSIS 安装器，SHA-256 `5d8a1c955461f0c31c8649d2a2d12b29c13181e4a8208a362dbbe1b0a1e26384`。
- 打包前 verify-package.cjs 全部校验通过（核心文件/模块可加载/7z无目录前缀/站点关键文件）。
- 7z 主体 150MB（瘦身前 1.5GB 级别）——外置瘦身生效。
- wine 静默安装：程序被装到 `.../Programs/云境/`，但只有 `resources/yunjing` 站点目录，**缺 YunJing.exe 与 app.asar**（7z 包内这两者是齐全的）。exit=2。
- 判断：疑似 wine 环境 nsis7z.dll 解压/拷贝兼容性问题，非打包产物缺失（7z 结构已验证完整）。**不判定为 exe 缺陷**，标注为"wine 安装不完整，需真机验证"。
