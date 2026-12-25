# 预设（`kind: preset`）

> 玩家分享 · 提示词预设（云起预设结构）。作品实体在 `community/works/<时间戳>-<slug>/`，
> 本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`*.json`（`prompts[]` 结构，含主笔 / 登记官 / 风格块等条目）。
- 导入后可替换或追加到本机预设，支持一键还原内置预设。
- 在 `community/works/catalog.json` 中 `kind: "preset"`；`工坊/index.json` 的
  `subCategory: "预设"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `package.zip` 或 JSON 明文，
   在云境预设面板导入。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + 包文件 → 在 `catalog.json` 追加 `kind: "preset"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「预设」，有 token 直推、无 token 导出后手动 PR。

## 版权与安全

玩家自制，开发者不审核、不参与、不担责；预设中不得夹带 API Key 或隐私字段，
违规走 GitHub 举报。
