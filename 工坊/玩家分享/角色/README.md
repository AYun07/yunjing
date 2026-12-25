# 角色（`kind: character`）

> 玩家分享 · 角色卡 / 人物设定。作品实体在 `community/works/<时间戳>-<slug>/`，
> 本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`*.json`（姓名、出身、性格、外貌、关系、能力、开场事件等角色卡字段）。
- 导入后可在捏身份 / 角色设定台选用，不覆盖主体内置人物。
- 在 `community/works/catalog.json` 中 `kind: "character"`；`工坊/index.json` 的
  `subCategory: "角色"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `package.zip` 或 JSON 明文。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + 包文件 → 在 `catalog.json` 追加 `kind: "character"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「角色」，有 token 直推、无 token 导出后手动 PR。

## 版权与安全

涉及原著角色的二创请自行把握版权边界；玩家自制，开发者不审核、不参与、不担责，
上传前自查密钥与隐私，违规走 GitHub 举报。
