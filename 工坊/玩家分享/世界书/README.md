# 世界书（`kind: worldbook`，兼容旧 `dlc`）

> 玩家分享 · 知识条目包。作品实体在 `community/works/<时间戳>-<slug>/`，
> 本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`*.json`（世界观条目、专名铁律、势力 / 地理 / 器物设定等）。
- 旧 `catalog.json` 里的 `kind: "dlc"` 在读取层统一映射为 `worldbook`，存量作品无需改写。
- 与官方 `dlc/` 内容包是两套体系：这里是玩家自建知识包，可在创作室 / 知识包面板管理。
- 在 `community/works/catalog.json` 中 `kind: "worldbook"`（或旧值 `dlc`）；
  `工坊/index.json` 的 `subCategory: "世界书"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `package.zip` 或 JSON 明文，
   在云境知识包面板导入。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + 包文件 → 在 `catalog.json` 追加 `kind: "worldbook"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「世界书」；本地自建请去创作室知识包面板。

## 版权与安全

玩家自制，开发者不审核、不参与、不担责；上传前自查密钥与隐私，违规走 GitHub 举报。
