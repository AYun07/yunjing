# 存档（`kind: save`）

> 玩家分享 · 故事存档。**默认剔除 API Key 与模型配置**，本目录仅作分类导航，
> 作品实体在 `community/works/<时间戳>-<slug>/`。

## 内容形态

- 典型文件：`*.json`（故事进度、角色状态、账本、时间线、对话记录）。
- 分享前务必使用「导出存档（不含密钥）」；明文带密钥的存档禁止上传。
- 在 `community/works/catalog.json` 中 `kind: "save"`；`工坊/index.json` 的
  `subCategory: "存档"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：读四段式 README 与 `meta.json` → 下载 `package.zip` 或 JSON →
   在云境「续梦 / 导入存档」中选择对应槽位导入（导入前会先备份当前存档）。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + 去密钥存档 → 在 `catalog.json` 追加
   `kind: "save"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「存档」，自动扫描拦截密钥与隐私字段。

## 版权与安全

存档可能含个人创作内容与隐私，上传前请自行脱敏；
开发者不审核、不参与、不担责，违规走 GitHub 举报。
