# 云境 v7.7.0 版本同步计划

> 编制人：路远行（发布与运营管理师） · release-ops-lead
> 适用版本：v7.7.0（Android versionCode 770）
> 产出路径：production/version-sync-plan.md
> 约束：仅出计划，不自行修改构建配置，等主理人统一调度。

## 1. 现状版本清单（截止调研时点）

| 版本形态 | 配置来源 | 当前版本 | 目标版本 | 一致性 | 备注 |
|---|---|---|---|---|---|
| PC端 · 桌面客户端 (Electron) | `client/electron/package.json` → `"version"` | 7.7.0 | 7.7.0 | ✓ 一致 | 构建脚本：build:win/linux/mac |
| PC端 · 构建产物 | `client/electron/dist/win-unpacked/` (YunJing.exe, app.asar) | 构建于 2026-12-02 | 7.7.0 | △ 待校验 | asar 内部 package.json 版本需二次确认 |
| 移动端 · Capacitor Android (应用版本) | `client/capacitor-app/android/app/build.gradle` → `versionName` / `versionCode` | 7.7.0 / 770 | 7.7.0 / 770 | ✓ 一致 | 签名：yunjing-release.keystore (v1+v2+v3) |
| 移动端 · Capacitor npm 包 | `client/capacitor-app/package.json` → `"version"` | 1.0.0 | 建议对齐 7.7.0 | ⚠ 差异 | npm 包版本与应用版本分属两套口径，建议统一以免混淆 |
| 移动端 · 构建产物 (APK) | `client/capacitor-app/dist/*.apk` | fixed3 = v7.7.0（最新，2026-12-09 00:23） | 7.7.0 | ✓ 文件名一致 | 固定3/固定2/固定/通用 四个 APK 并存，需锁定唯一发布件 |
| iOS · 构建配置 | 无 `ios/`、无 `Info.plist`、无 Xcode 项目、无 `capacitor.config.json` ios 段 | **缺失** | — | ✗ 缺失 | 尚未确认 iOS 版本，须补齐后再纳入同步 |
| 源码 · 版本总览 | `VERSIONS.md`（首行当前版本） | v7.7.0 | 7.7.0 | ✓ 一致 | git 标签 v7.7.0 为最新 tag |
| 源码 · 工程 | 根目录 `package.json` → `"version"` | 7.7.0 | 7.7.0 | ✓ 一致 | — |
| 内容清单 | `content-manifest.json` → `"version"` | 7.7.0 | 7.7.0 | ✓ 一致 | 生成于 2026-11-28，共 679 文件 |
| 发布说明 | `release-notes.json` → `versions[0]` (`current: true`) | v7.7.0 | 7.7.0 | ✓ 一致 | 日期 2026-12-08，与 VERSIONS.md 日期 2026-12-02 有 6 天出入 |
| Service Worker | `client/capacitor-app/www/sw.js` → `SW_VER` | yunjing-v7.7.0 | 7.7.0 | ✓ 一致 | — |
| Git 标签 | `git tag` | v7.7.0（最新） | 7.7.0 | ✓ 一致 | HEAD：1742cea fix(v7.7.0) |

## 2. 同步目标

将 PC端、移动端 (Android)、iOS、源码四个版本形态全部统一到 **7.7.0**（Android 对应 `versionCode 770`），并满足：

1. **所有版本号必须一致**：`window.YJ_VER` / `sw.js SW_VER` / `package.json version` / git tag / 页面标题 / 内容清单版本 四者同号。
2. **静态资源缓存参数 `?v=` 一律等于当前版本号**，不再保留历史世代号。
3. **iOS 版本如缺失必须明确标注**，不得在未确认的情况下假设 iOS 已同步。
4. **新版本构建产物必须 0 旧版本残留**（详见 `version-cutover-plan.md`）。

## 3. 同步步骤（按平台）

### 3.1 PC端 (Electron)
1. 确认 `client/electron/package.json` `"version"` 为 7.7.0（已符合）。
2. 使用 electron-builder 重新打包（`build:win` / `build:mac` / `build:linux`），产物版本随 `${version}` 自动带入 artifactName（如 `云境-Windows-7.7.0-x64`）。
3. 校验 `dist/win-unpacked/resources/app.asar` 内部 `package.json` 版本与 `YunJing.exe` 资源版本是否均为 7.7.0。
4. 确认 `extraResources` 的 `build-resources/yunjing/` 快照不再包含 `versions/`、`_legacy-screenshots/`、`_reports/`（详见切割方案）。
5. 将新产物上传至 GitHub Release `v7.7.0` 资产，替换/归档旧的 setup.exe 与 win-unpacked.zip。

### 3.2 移动端 (Capacitor Android)
1. 确认 `android/app/build.gradle` `versionCode 770`、`versionName "7.7.0"`（已符合）。
2. 确认 `capacitor.config.json` `appId` 为 `com.yunjing.studio`，与 build.gradle `applicationId` 一致。
3. 使用 release 签名（yunjing-release.keystore，v1+v2+v3 全覆盖）打包 release APK。
4. 销毁旧版 APK 产物，仅保留唯一 v7.7.0 发布件（建议锁定 `yunjing-v7.7.0-fixed3` 为最新基线，其余标注为历史/备用）。
5. 上传至 GitHub Release `v7.7.0`，并更新应用内更新检查逻辑中的目标版本常量。

### 3.3 iOS（缺失，需补齐）
1. 当前 `client/capacitor-app/` 下 **无 `ios/` 工程**、**无 `Info.plist`**、**无 Xcode 项目**、**无 CocoaPods/Podfile**，`capacitor.config.json` 亦无 `ios` 配置段 → **iOS 版本标注为缺失，不参与本轮版本号同步**。
2. 待 iOS 工程创建后，补齐 `CFBundleShortVersionString = 7.7.0`、`CFBundleVersion = 770`，并纳入后续同步计划。

### 3.4 源码
1. `VERSIONS.md` 首行保持 v7.7.0 为当前版本，其余 139 版归档为旧版本（已符合）。
2. 根目录 `package.json`、`content-manifest.json`、`release-notes.json` 版本保持 7.7.0（已符合）。
3. 统一 `sw.js SW_VER`、HTML/JS 缓存参数 `?v=` 为 7.7.0。
4. 修正 `release-notes.json` 日期与 `VERSIONS.md` 日期的 6 天出入，保持口径一致。

## 4. 同步门控（Go / No-Go）

在进入切割与发布前，必须全部满足：

- [ ] 电子端 `package.json` / 构建产物 / asar 内部版本 = 7.7.0
- [ ] Android `versionCode 770` / `versionName 7.7.0`，APK 文件名与 Manifest 版本一致
- [ ] iOS 状态明确标注（已确认缺失 / 已补齐）
- [ ] 源码四处版本口径（VERSIONS.md / package.json / content-manifest / release-notes）= 7.7.0
- [ ] 构建产物 0 旧版本残留（参考 `version-cutover-plan.md`）
- [ ] Git 标签 v7.7.0 已打且为最新

任何一项未满足，判定为 **No-Go**，阻塞发布，除非主理人明确豁免。
