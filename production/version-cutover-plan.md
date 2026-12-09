# 云境 v7.7.0 新旧版本切割方案

> 编制人：路远行（发布与运营管理师） · release-ops-lead
> 适用版本：v7.7.0（Android versionCode 770）
> 产出路径：production/version-cutover-plan.md
> 约束：仅出计划，不自行修改构建配置，等主理人统一调度。

## 1. 切割目标

- **新版本构建产物必须 0 旧版本残留**：不得出现 `versions/`、`_bak/`、`_legacy/`、`_legacy-screenshots/`、`_reports/` 以及旧版本资源文件。
- **每一个新版本与之前旧版本彻底切割**：构建产物、内容清单、发布说明、缓存版本号、git 标签、商店元数据全部以 7.7.0 为唯一版本，不与旧版共享快照。
- **全方位同步**：PC端、移动端、iOS（待补齐）、源码四个形态切割步骤保持一致，互不遗漏。

## 2. 已识别旧版本残留（清单与处置）

| 残留项 | 位置 | 风险等级 | 处置动作 | 所属计划 |
|---|---|---|---|---|
| 历史版本归档目录 `versions/`（含 `v4.45.0`–`v6.3.14` 源码快照） | 根目录 `/versions/` | 中（源码侧） | 已通过 `.gitignore` `/versions/` 排除出发布包，仅保留本地留证，不入 Release | 发布清单核对 |
| 历史版本归档目录 `versions/` + `_legacy-screenshots` + `_reports` | `client/electron/build-resources/yunjing/`（Electron extraResources 快照） | **高（PC 构建产物内）** | **必须从 build-resources/yunjing 快照中剔除**，避免随 extraResources 打进 YunJing.exe / win-unpacked | 切割执行 |
| `_legacy-screenshots` / `_reports` | 根目录（随 `versions/` 一并归档） | 中 | 同上，`.gitignore` 已排除 `/_legacy-screenshots/`、`/_reports/` | 发布清单核对 |
| `_bak_*` 备份目录 | 根目录 | 中 | `.gitignore` `/_bak_*/` 已排除，确认构建时不拷贝 | 切割执行 |
| 旧版本号代码注释 | `www/index.html`（v7.0.0 / v7.6.2 / v7.0.1 / v7.6.8 注释） | 低 | 仅为注释，非资产残留，可保留；如追求极致纯净可随 v7.7.1 一并移除 | 可选 |
| 历史需求文档 | `www/docs/需求拆解与验收-v7.6.x.md` 等 | 低 | 文档留证，不影响运行，建议归档至 `docs/qa-visual-report/` 或保留并标注历史版本 | 可选 |
| 旧版本缓存参数 `?v=` | HTML/JS 静态资源引用 | 中 | 全站统一改为 `?v=7.7.0`，不保留历史世代号 | 切割执行 |

> **重点**：PC端 `client/electron/build-resources/yunjing/versions/` 已被证实存在于 Electron 构建快照中，是 v7.7.0 产物中最严重的旧版本残留，必须在下次构建前从 `build-resources/yunjing/` 快照中剔除。

## 3. 切割做法（如何确保新版本不含旧版内容）

### 3.1 构建前清理（Pre-Build Cutover）
1. **锁定源码快照**：以 git tag `v7.7.0` 作为唯一构建基线，不再合并任何旧版分支。
2. **清理 extraResources 快照**：从 `client/electron/build-resources/yunjing/` 删除 `versions/`、`_legacy-screenshots/`、`_reports/`；仅保留 v7.7.0 所需运行时资产。
3. **清理 Web 产物**：确认 `client/capacitor-app/www/` 不含 `versions/` 目录（已确认干净）；继续排除 `/versions/`、`/_bak_*/`、`/_legacy*/`、`/_reports/`。
4. **版本号全站替换**：将所有 `?v=` 缓存参数、`SW_VER`、`window.YJ_VER`、页面标题版本徽章统一替换为 7.7.0 / 770，不与旧版本号混用。

### 3.2 构建时隔离（Build-Time Isolation）
1. Electron `extraResources` 仅拷贝经剔除后的 `build-resources/yunjing/` 干净快照。
2. Capacitor `webDir` 指向干净的 `www/`（不含旧版归档）。
3. Android 打包使用 `versionCode 770` / `versionName "7.7.0"`，旧包 `versionCode=694/6.9.4` 彻底废弃，防止覆盖安装被判为降级。
4. 构建产物输出到独立目录（Electron `dist/`、Capacitor `dist/`），与源码目录物理隔离，避免旧产物混入。

### 3.3 构建后验证（Post-Build Verification）
1. **残留扫描**：在最终构建产物中扫描 `versions/`、`_bak/`、`_legacy/`、`_reports/` 及任何非 7.7.0 版本号的资源文件，计数必须为 0。
2. **版本一致性核对**：PC `package.json` / asar 内部 / exe 资源版本；Android APK Manifest `versionName`/`versionCode` 与文件名；源码 `VERSIONS.md` / `content-manifest.json` / `release-notes.json` / `sw.js SW_VER` 全为 7.7.0。
3. **旧版资产下架**：GitHub Release `v7.7.0` 资产仅保留 v7.7.0 产物，旧版 setup.exe / win-unpacked.zip / 旧 APK 标注为历史版本，不再作为“最新”分发。

## 4. 全方位同步检查点

| 维度 | 7.7.0 新版本 | 旧版本切割标志 |
|---|---|---|
| 版本号 | 7.7.0 / 770 | 无 7.6.x / 7.5.x 等旧号残留 |
| 构建产物 | 仅含 v7.7.0 资产 | 0 个 `versions/`、`_legacy/`、`_bak/` 目录 |
| 内容清单 | `content-manifest.json` version = 7.7.0 | 不再引用旧版资源 sha |
| 发布说明 | `release-notes.json` v7.7.0 current | 旧版本条目 current=false，不作为当前展示 |
| 缓存版本 | `?v=7.7.0`、`SW_VER='yunjing-v7.7.0'` | 旧缓存参数失效，强制客户端拉取新包 |
| Git 标签 | v7.7.0 为最新 tag | 旧 tag 保留为历史，不指向当前产物 |
| 商店/分发 | GitHub Release 资产均为 v7.7.0 | 旧版本资产不再标注为“最新” |

## 5. 回滚预案（切割失败时）

若新版本产物检出旧版残留或版本不一致：

1. **立即停止分发**：撤回 GitHub Release 中的疑似产物，恢复之前已验证通过的 v7.7.0 干净产物（如有）。
2. **回滚基线**：代码回退至上一通过 tag，重新执行“构建前清理 → 构建时隔离 → 构建后验证”。
3. **审计记录**：记录残留来源、进入产物的路径、清理时间点，更新 `.gitignore` 与构建脚本防止复发。
4. 所有回滚操作须保留完整审计日志，并经主理人批准后重新发布。

## 6. 门控判定

- 若上述残留项全部清理并验证为 0 → **可切割，进入发布检查清单（`release-checklist-v770.md`）**。
- 若 PC端 `build-resources/yunjing/versions/` 未清理，或任一平台版本号不一致 → **阻塞切割**，判定 No-Go。
