# 云境 · 工坊（GitHub 公共内容目录）

> 零后端的内容分发目录。所谓「联通的文件夹」，本质是 GitHub 公共仓库里的这一层目录：
> 浏览与下载无需 token；发布既可在云境内直推，也可在 GitHub 网页手工 Fork + PR。

## 一、分类与物理底仓（重要）

| 一级分类 | 内容 | 物理文件在哪 | 本目录的作用 |
|---|---|---|---|
| [同人世界/](同人世界/README.md) | 32 个原著 IP 世界（canon-01..07） | `dlc/packages/<包id>/<世界>.js` 与 `dlc/packages/<包id>.js` | 分类说明 + 清单引用，不搬文件 |
| [DLC/](DLC/README.md) | 官方原创世界与写作扩展包 | `dlc/packages/free-01.js`、`dlc/packages/writing-suite.js` | 分类说明 + 清单引用，不搬文件 |
| [插件/](插件/README.md) | 通过 `PluginRuntime` 校验、挂在 7 个扩展点上的运行时插件 | 运行时插件目录 / 官方发布 | 边界说明与发现规则 |
| [玩家分享/](玩家分享/README.md) | 玩家自制地图/存档/角色/世界书/预设/正则/辅助器 | **`community/works/`（唯一物理写入底仓）** | 仅作分类导航与清单索引，**不物理存放作品** |

**单一写入点规约**：玩家作品只写 `community/works/<时间戳>-<slug>/`，清单为
`community/works/catalog.json`。本目录的 `index.json` 由
`scripts/build-workshop-index.mjs` 从 `dlc/registry.json` 与
`community/works/catalog.json` 归并生成，**不在两处同时写作品**，避免双写漂移。

## 二、清单入口

- 总清单：`工坊/index.json`（schema `yj-workshop-index/1`）
- 由 `node scripts/build-workshop-index.mjs` 生成；每条含
  `id / category / subCategory / name / author / version / kind / bytes / sha256 / file / granularity / genres / source`。
- 下载通道与 `update-latest.json` 同套：`ghproxy.net`、`ghfast.top` 镜像 +
  **强制 SHA-256 校验**，不一致立刻换通道；不承诺断点续传。
- 命名规范：**目录名用中文**（满足可读性与用户要求），**文件名 / slug 用英文或拼音**
  （规避 raw URL 与第三方 CDN 对中文路径的编码坑）。中文展示名写在 `index.json` 的 `name` 字段。

## 三、手动下载（GitHub 网页）

```text
打开 https://github.com/AYun07/yunjing → 进入 工坊/ → 选分类子目录
→ 按该目录 README 或 工坊/index.json 的 file 字段找到目标文件
→ 点「Raw」或「Download」下载到本地
→ 按对应分类 README 的「怎么用」手动放入云境对应位置
```

- 官方同人世界 / DLC：也可直接取 `dlc/packages/` 下的整包或 `dlc/packages/<包id>/<世界>.js`
  单世界分片（自带 config + KB + CSS，注入即用）。
- 玩家作品：到 `community/works/<时间戳>-<slug>/` 下载 `package.zip` 或包内明文文件，
  解压后按 `kind` 手动导入舆图 / 存档 / 角色 / 世界书 / 预设 / 正则 / 辅助器。

## 四、手动上传（Pull Request 流程）

```text
① Fork 仓库 https://github.com/AYun07/yunjing 到自己账号
② 在 Fork 的 community/works/ 下新建 <时间戳>-<slug>/ 目录：
     README.md（四段式：简介/特点/二创内容/打包源码）+ meta.json + package 文件
③ 在 community/works/catalog.json 追加自己的条目（带正确 kind/author/createdAt/size）
④ Commit → 发起 Pull Request 到原仓库 main
⑤ 维护者合并后重跑 node scripts/build-workshop-index.mjs 刷新 工坊/index.json
```

- **云境内两种等价路径**：有 GitHub token 走 `GithubClient.publishWork`（写
  `community/works/` + CAS 更新 `catalog.json`）；无 token（尤其手机/APK）走「导出作品包」
  → 按上面步骤手动 PR。两条路径结果一致，只是自动 vs 手动。
- token 只需 fine-grained 勾 Contents（读+写），或 classic 的 `public_repo`；
  **只存本机 `localStorage(yj_fanwork_gh_token)`，永不入包、不入 Issue 正文**。
- 大文件：单文件建议 < 20MB（contents API 上限 100MB），超大视频走外链。

## 五、版权与安全声明

- 云境独立实现，默认开源、非盈利；原著 IP 同人世界仅供玩家个人交流学习，版权归原作者所有。
- **玩家上传的作品由玩家自行负责，开发者不审核、不参与、不担责**；违规内容走 GitHub 举报渠道。
- 上传前请自查并删除 API Key、密码、隐私字段；存档默认剔除密钥。
- 下载、运行前请自行查看 README 与包内明文，谨防夹带。
- 上传即视为同意在公共仓库中按同等条件分享。

---

*分类目录与总清单遵循 `docs/workshop/github-workshop-folder.md`（DOC2）与
`docs/workshop/world-download-model.md`（DOC3）；DR-053 唯一作品区规约不变。*
