# 云境 v7.7.0 发布检查清单

> 编制人：路远行（发布与运营管理师） · release-ops-lead
> 适用版本：v7.7.0（Android versionCode 770）
> 产出路径：production/release-checklist-v770.md
> 用途：跨部门发布门控（Go / No-Go），每一项勾选前须附证据；任何 Blocker 未清不得发布，除非主理人明确豁免。

## 0. 版本基线（必须全部满足）

| # | 检查项 | 依据/证据 | 状态 | 备注 |
|---|---|---|---|---|
| 0.1 | 源码工程版本 = 7.7.0 | 根 `package.json` `"version": "7.7.0"` | ☐ | 已确认 |
| 0.2 | 版本总览当前版本 = v7.7.0 | `VERSIONS.md` 首行 | ☐ | 已确认 |
| 0.3 | 内容清单版本 = 7.7.0 | `content-manifest.json` `"version": "7.7.0"` | ☐ | 已确认 |
| 0.4 | 发布说明当前版本 = v7.7.0 | `release-notes.json` `versions[0].current = true` | ☐ | 已确认 |
| 0.5 | Service Worker 缓存版本 = yunjing-v7.7.0 | `www/sw.js` `SW_VER` | ☐ | 已确认 |
| 0.6 | Git 标签 v7.7.0 为最新 tag | `git tag` 尾部 | ☐ | 已确认 |
| 0.7 | PC端工程版本 = 7.7.0 | `client/electron/package.json` `"version": "7.7.0"` | ☐ | 已确认 |
| 0.8 | Android 应用版本 = 7.7.0 / 770 | `android/app/build.gradle` `versionName`/`versionCode` | ☐ | 已确认 |
| 0.9 | iOS 版本状态 | 无 iOS 构建配置 → **标注为缺失** | ☐ | ⚠ 需主理人确认后补齐 |

## 1. 代码（Code）—— 与工程侧对齐

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 1.1 | 构建基线锁定 | 以 git tag `v7.7.0` (HEAD 1742cea) 构建，未掺入旧版分支 | ☐ | |
| 1.2 | PC端构建产物 | `client/electron/dist/win-unpacked/YunJing.exe`、`app.asar` 存在且版本为 7.7.0 | ☐ | asar 内部版本待二次校验 |
| 1.3 | 移动端构建产物 | `client/capacitor-app/dist/yunjing-v7.7.0-fixed3.apk`（最新基线）存在 | ☐ | 其余 fixed/fixed2/universal 标注为历史/备用 |
| 1.4 | GitHub Release 资产 | v7.7.0 资产全部为 7.7.0 版本（setup.exe / win-unpacked.zip / APK） | ☐ | _fa.json 已确认全部为 v7.7.0 |
| 1.5 | 无旧版构建产物混入 | 产物目录中不存在 7.6.x 及更早版本的安装包 | ☐ | |

## 2. 内容（Content）—— 与内容/策划侧对齐

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 2.1 | 内容清单完整 | `content-manifest.json` 共 679 文件，sha256 与体积可校验 | ☐ | |
| 2.2 | 静态资源缓存参数 | 全站 `?v=` 一律等于 7.7.0，无历史世代号 | ☐ | |
| 2.3 | 补丁说明（玩家语言） | `release-notes.json` v7.7.0 条目已用中文描述变更内容 | ☐ | 已有条目 |
| 2.4 | 变更日志（内部） | `changelog/` 下有结构化变更记录，与 release-notes 对齐 | ☐ | |

## 3. 商店与分发（Store / Distribution）

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 3.1 | PC端安装包命名 | `云境-Windows-7.7.0-x64` 等，版本号与 artifactName 一致 | ☐ | electron-builder artifactName 已配置 |
| 3.2 | Android 包名/版本一致 | `com.yunjing.studio`，`versionName 7.7.0` / `versionCode 770` | ☐ | build.gradle 已确认 |
| 3.3 | Android 签名完整 | release 签名 v1+v2+v3，keystore `yunjing-release.keystore` | ☐ | 已配置，未入仓库 |
| 3.4 | iOS 分发就绪 | **缺失**：无 `ios/`、`Info.plist`、Xcode 项目 | ☐ | ⚠ iOS 版本尚未确认，标注为缺失，暂不分发 iOS |
| 3.5 | 更新检查逻辑 | 目标版本常量指向 7.7.0，有效版本 = max(壳,内容) 判断生效 | ☐ | 参考 v7.6.1/v7.6.2 修复 |

## 4. 法务（Legal）

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 4.1 | 第三方依赖许可 | Electron `LICENSE.electron.txt`、`LICENSES.chromium.html` 随产物携带 | ☐ | 已在 dist/win-unpacked 中 |
| 4.2 | 签名密钥安全 | `yunjing-release.keystore` 不入仓库，仅走环境/本地留证 | ☐ | .gitignore 已排除 |
| 4.3 | 敏感内容/合规 | 本地化字符串、文化敏感性评审已完成（如涉及） | ☐ | 待本地化负责人确认 |
| 4.4 | 商店元数据 | 描述、截图、分级与 7.7.0 版本内容一致 | ☐ | |

## 5. 旧版本切割与纯净化（与 version-cutover-plan.md 对齐）

| # | 检查项 | 验收标准（必须为 0 / 无） | 状态 | 备注 |
|---|---|---|---|---|
| 5.1 | 产物中无 `versions/` 目录 | Electron extraResources、`capacitor-app/www/`、最终安装包中均不含 | ☐ | ⚠ 已发现 `client/electron/build-resources/yunjing/versions/` 残留，必须清理 |
| 5.2 | 产物中无 `_bak/`、`_legacy/`、`_reports/` | 构建产物中计数为 0 | ☐ | |
| 5.3 | 无旧版本资源文件 | 不存在 7.6.x 及更早版本的图片/视频/配置/脚本 | ☐ | |
| 5.4 | 缓存版本号切割 | `?v=` / `SW_VER` / `window.YJ_VER` 全为 7.7.0，不与旧号共存 | ☐ | |
| 5.5 | GitHub Release 资产纯净 | v7.7.0 发布页下仅分发 v7.7.0 产物，旧版本不标“最新” | ☐ | |

## 6. 社区（Community）

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 6.1 | 补丁说明发布 | 面向玩家的 v7.7.0 更新公告已撰写（玩家语言，有温度） | ☐ | 基于 release-notes.json 转写 |
| 6.2 | 玩家反馈通道 | 社区/反馈入口畅通，可收集 7.7.0 上线后问题 | ☐ | |
| 6.3 | 危机沟通预案 | 出现版本不一致或更新死循环时的公告模板已准备 | ☐ | 参考 v7.6.1 死循环前例 |

## 7. 本地化（如适用）

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 7.1 | 字符串冻结 | v7.7.0 可翻译字符串已冻结，禁止再改（热修除外） | ☐ | |
| 7.2 | 本地化覆盖率 | 目标语种字符串覆盖率达标，无硬编码遗漏 | ☐ | 需扫描 src/ 与资产 |
| 7.3 | 文化/敏感性评审 | 各语种译文已过敏感性审核 | ☐ | |

## 8. 回滚与热修预案

| # | 检查项 | 验收标准 | 状态 | 备注 |
|---|---|---|---|---|
| 8.1 | 回滚预案就绪 | 可在产物层面回退至上一通过 tag 产物 | ☐ | |
| 8.2 | 热修流程 | 简化流程但保留完整审计与回滚预案 | ☐ | |
| 8.3 | 审计日志 | 所有构建/发布/回滚操作有记录可追溯 | ☐ | |

## 9. 发布门控判定（Go / No-Go）

**Go 条件（全部满足）：**

- [ ] 第 0 节版本基线全部为 7.7.0 / 770（iOS 状态明确标注，不阻塞 PC/Android，但不得假设 iOS 已同步）
- [ ] 第 5 节旧版本切割：产物中 0 个旧版残留（尤其 PC端 `build-resources/yunjing/versions/` 已清理）
- [ ] 第 1–4 节跨部门检查项全部勾选并附证据
- [ ] 第 8 节回滚/热修预案就绪

**No-Go 条件（任一触发即阻塞）：**

- 任一平台版本号不一致（≠ 7.7.0 / 770）
- 构建产物中发现旧版本残留（`versions/`、`_legacy/`、`_bak/`、`_reports/`）
- iOS 版本在未确认的情况下被当作已同步分发
- Blocker 未经主理人明确豁免

**判定结果：** ☐ **Go** / ☐ **No-Go** 签署人（主理人）：______________ 日期：______________

---

### 附录：本轮调研已证实事实（供发布参考）

1. PC端（Electron）：`package.json` 7.7.0 ✓；构建产物 `dist/win-unpacked/` 已产出（2026-12-02）；但 `build-resources/yunjing/versions/` 存在旧版本归档残留，须清理。
2. 移动端（Capacitor Android）：`build.gradle` `versionCode 770` / `versionName "7.7.0"` ✓；APK 产物 `yunjing-v7.7.0-fixed3` 为最新（2026-12-09）；`capacitor-app/package.json` 版本为 1.0.0（npm 包口径，与应用版本分属两套，建议对齐）。
3. iOS：无 `ios/`、`Info.plist`、Xcode 项目、`capacitor.config.json` ios 配置 → **版本缺失，标注为缺失，待补齐**。
4. 源码：`VERSIONS.md` / `package.json` / `content-manifest.json` / `release-notes.json` / `sw.js SW_VER` / git 标签 均为 v7.7.0 ✓。
5. GitHub Release `v7.7.0` 资产（_fa.json）：全部为 7.7.0 产物（setup.exe / win-unpacked.zip / fixed / fixed2 / slim-v3 / universal APK），无旧版本资产。
