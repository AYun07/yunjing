# 正则（`kind: regex`）

> 玩家分享 · 正则替换规则（yunqi-regex 结构）。作品实体在 `community/works/<时间戳>-<slug>/`，
> 本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`*.json`（规则数组，含匹配模式、替换策略、作用域与启用状态）。
- 用于正文清洗、元思考剔除、术语统一等；导入保留玩家一键还原内置规则的能力。
- 在 `community/works/catalog.json` 中 `kind: "regex"`；`工坊/index.json` 的
  `subCategory: "正则"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `package.zip` 或 JSON 明文，
   在云境正则面板导入。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + 包文件 → 在 `catalog.json` 追加 `kind: "regex"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「正则」，有 token 直推、无 token 导出后手动 PR。

## 版权与安全

正则可改写正文与提示词，下载前请阅读明文规则；玩家自制，开发者不审核、不参与、不担责，
上传前自查密钥与隐私，违规走 GitHub 举报。
