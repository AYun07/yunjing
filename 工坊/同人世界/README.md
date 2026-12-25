# 同人世界（原著 IP · 32 界）

> 本类收录 32 个原著同人世界，来自官方扩展包 `canon-01`..`canon-07`，
> 物理文件在 `dlc/packages/`，本目录只做分类说明与清单索引（不搬文件、不双写）。

## 包与世界对照

| 包 id | 题材 | 世界数 | 整包文件 | 单世界分片目录 |
|---|---|---|---|---|
| canon-01 | 东方玄幻 | 12 | `dlc/packages/canon-01.js` | `dlc/packages/canon-01/<genre>.js` |
| canon-02 | 仙侠修真 | 5 | `dlc/packages/canon-02.js` | `dlc/packages/canon-02/<genre>.js` |
| canon-03 | 都市现代 | 6 | `dlc/packages/canon-03.js` | `dlc/packages/canon-03/<genre>.js` |
| canon-04 | 诡秘无限 | 5 | `dlc/packages/canon-04.js` | `dlc/packages/canon-04/<genre>.js` |
| canon-05 | 末世寒潮 | 1 | `dlc/packages/canon-05.js` | `dlc/packages/canon-05/<genre>.js` |
| canon-06 | 科幻星海 | 2 | `dlc/packages/canon-06.js` | `dlc/packages/canon-06/<genre>.js` |
| canon-07 | 西幻魔导 | 1 | `dlc/packages/canon-07.js` | `dlc/packages/canon-07/<genre>.js` |

每个世界的 `genre` 英文标识、中文名 `n`、简介 `d`、分片大小 `bytes` 与 `sha256`
以 `dlc/registry.json` 的 `packages[].worlds[]` 为准；
`工坊/index.json` 里 `granularity: "single-world"` 的条目即单世界分片，
`id` 形如 `canon-01@shrouding`。

## 怎么用（手动下载）

1. 单个世界：在 `工坊/index.json` 查 `category: "同人世界"` 且 `granularity: "single-world"`
   的条目，取 `file`（如 `dlc/packages/canon-01/shrouding.js`）与 `sha256`。
2. 下载该 `.js` → 校验 SHA-256 → 在云境扩展包面板「单独下载」或自行注入 `<script>`。
3. 分片自带该世界的 config + 知识库 + CSS + 元信息，**注入即用**，不需要解压、不需要整包。
4. 在云境内更省事：扩展包面板展开某包 →「展开单世界列表」→ 点「单独下载」；
   也可按大类点「下载全部」一次装完该类所有未安装内容。

## 手动上传 / 提交新世界

原著同人世界属官方内容包，由维护者用 `scripts/dlc/build-dlc.mjs` 统一构建；
玩家自制世界观请走 [玩家分享/世界书](../玩家分享/世界书/README.md) 或原创世界投稿。

## 版权声明

各原著 IP 与角色版权归原作者及权利人所有；本目录内容为非盈利个人交流学习用途的
同人设定与知识条目整理，不代表官方授权。玩家上传内容由上传者自行负责，
开发者不审核、不参与、不担责，违规走 GitHub 举报渠道。
