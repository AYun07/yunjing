# DLC / 扩展包（官方非同人内容）

> 本类收录官方非原著同人扩展包，物理文件在 `dlc/packages/`，
> 本目录只做分类说明与清单索引（不搬文件、不双写）。

## 包含内容

| 包 id | 类型 | 内容 | 文件 |
|---|---|---|---|
| free-01 | 原创世界 | 悬疑推理（1 界，也支持单世界分片） | `dlc/packages/free-01.js`、`dlc/packages/free-01/mystery.js` |
| writing-suite | 写作扩展 | 长篇草稿与章节导航、创作周报、人物设定台、原创设计工坊 | `dlc/packages/writing-suite.js` |

`writing-suite` 无世界（`worlds: []`），只整包/模块安装，不参与单世界下载。
清单 `dlc/registry.json` 为 `yj-dlc-registry/2`，每条含 `version / sha256 / bytes /
granularity`；`工坊/index.json` 中 `source: "registry"` 且 `category: "DLC / 扩展包"`
的条目即本类。

## 怎么用（手动下载）

1. 在 `工坊/index.json` 查目标条目的 `file` 与 `sha256`。
2. GitHub 网页点「Raw」/「Download」下载 `.js`，校验 SHA-256。
3. 云境内：扩展包面板 →「DLC / 扩展包」大类「下载全部」，或某包卡片「下载安装」；
   写作扩展包装完后会自动挂载 6 个创作模块。
4. 装过的包保存在本机 Cache Storage（`yj-dlc-v1`），之后离线可用。

## 手动上传

官方扩展包由维护者用 `scripts/dlc/build-dlc.mjs` 与
`scripts/dlc/build-writing-pack.mjs` 构建并刷新 `dlc/registry.json`；
玩家自制内容请走 [玩家分享](../玩家分享/README.md) 的 7 个二级分类。

## 版权声明

云境独立实现，默认开源、非盈利。玩家上传内容由上传者自行负责，
开发者不审核、不参与、不担责，违规走 GitHub 举报渠道。
