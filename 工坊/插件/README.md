# 插件（PluginRuntime 运行时插件）

> 分类边界（主理人已拍板）：**③ 插件只放通过 `PluginRuntime` 校验、挂在 7 个扩展点上的运行时插件**；
> 玩家上架的单文件 HTML 工具 / 独立小工具归 [④ 辅助器](../玩家分享/辅助器/README.md)，不放这里。

## 判定标准

一个作品属于本类，须同时满足：

1. 提供符合 `js/plugin-runtime.js` 约定的 `manifest`（`id / name / apiVersion / capabilities`）。
2. 通过 `YJPlugins.register(manifest, api => { ... })` 注册，且只挂以下 7 个扩展点：
   `story:turn-start`、`story:turn-end`、`world:init`、`prompt:inject`、
   `status:extend`、`ui:panel`、`world:var-change`。
3. 不直接改写云境主程序源码；抛错会被 `PluginRuntime` 自动停用且不影响主流程。

能力声明（`CAPS`）：`read-save`、`write-save`、`prompt`、`ui`、`net`、`kb`。

## 怎么用（手动下载）

1. 下载插件目录（含 `manifest.json` 与入口脚本）到本地云境可发现的插件目录。
2. 桌面版 Chrome / Edge 需授权项目文件夹后，`PluginRuntime` 才会目录发现并加载；
   手机 / APK 无目录授权时请用「导出作品包」或文件选择器路径。
3. 在「造物」内的插件运行时面板查看已加载插件、扩展点挂载与启停状态。

## 手动上传 / 发布

- 有 token：云境内按「发布我的作品」流程，选择运行时插件类型提交；
- 无 token：Fork 仓库 → 将插件目录放入 `community/works/<时间戳>-<slug>/` →
  更新 `community/works/catalog.json` → 发 PR。
- 玩家自制的单文件 HTML 小工具请选 `kind: assistant`，归入
  [玩家分享/辅助器](../玩家分享/辅助器/README.md)，不要混进本类。

## 安全与版权声明

插件可接触存档与提示词，下载前请阅读明文源码，谨防夹带密钥窃取或外传；
上传前自查不得包含 API Key、密码或隐私字段。
插件由玩家自行编写与上传，开发者**不审核、不参与、不担责**，违规走 GitHub 举报渠道。
