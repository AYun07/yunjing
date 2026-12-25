# 地图（`kind: map`）

> 玩家分享 · 舆图数据 / 分区点位。作品实体在 `community/works/<时间戳>-<slug>/`，
> 本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`*.json` + atlas 片段；可按世界 / 分区提供地名、坐标、连接点与势力标记。
- 导入后按舆图模块的数据契约合并到对应世界的舆图层，不覆盖主体底图。
- 在 `community/works/catalog.json` 中 `kind: "map"`；`工坊/index.json` 的
  `category: "玩家分享"`、`subCategory: "地图"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `package.zip` 或 JSON 明文。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写 `README.md`（简介/特点/二创内容/打包源码）+ `meta.json` + 包文件 →
   在 `catalog.json` 追加 `kind: "map"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「地图」，有 token 直推、无 token 导出后手动 PR。

## 版权与安全

玩家自制，开发者不审核、不参与、不担责；上传前自查密钥与隐私；违规走 GitHub 举报。
