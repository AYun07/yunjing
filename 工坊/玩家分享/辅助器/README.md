# 辅助器（`kind: assistant`，兼容旧 `plugin`）

> 玩家分享 · 单文件 HTML 工具 / 独立小工具。
> 与 [③ 插件](../../插件/README.md) 的边界：**③ 只放通过 `PluginRuntime` 校验、挂在 7 个扩展点上的运行时插件；
> 本类放玩家上架的单文件 HTML 工具与独立小工具**。
> 作品实体在 `community/works/<时间戳>-<slug>/`，本目录仅作分类导航，不物理存放作品。

## 内容形态

- 典型文件：`index.html`（零依赖单文件，如灵感速记、章节大纲板、写作专注计时器、设定卡牌生成器等）。
- 旧 `catalog.json` 里的 `kind: "plugin"` 在读取层统一映射为 `assistant`，存量作品无需改写。
- 在 `community/works/catalog.json` 中 `kind: "assistant"`（或旧值 `plugin`）；
  `工坊/index.json` 的 `subCategory: "辅助器"` 即指向这些条目。

## 手动下载 / 上传

1. 下载：到 `community/works/<时间戳>-<slug>/` 读四段式 README，下载 `index.html` 或 `package.zip`，
   用浏览器直接打开该单文件工具即可使用。
2. 上传：Fork 仓库 → 在 `community/works/` 新建 `<时间戳>-<slug>/` →
   写四段式 README + `meta.json` + `index.html` → 在 `catalog.json` 追加 `kind: "assistant"` 条目 → 发 PR。
3. 云境内等价路径：创意工坊「发布我的作品」选「辅助器」，有 token 直推、无 token 导出后手动 PR。

## 版权与安全

单文件 HTML 工具可能与主页面同源运行，下载前请阅读源码，谨防夹带；
上传前自查不得包含 API Key、密码或隐私字段。
玩家自制，开发者**不审核、不参与、不担责**，违规走 GitHub 举报渠道。
