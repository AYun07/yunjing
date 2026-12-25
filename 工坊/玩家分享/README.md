# 玩家分享（唯一物理底仓：`community/works/`）

> 本目录是玩家分享的**分类导航与清单索引**，不物理存放作品。
> 全部玩家作品只写 `community/works/<时间戳>-<slug>/`（DR-053 唯一作品区），
> 清单为 `community/works/catalog.json`；总清单由本目录上级
> [`index.json`](../index.json) 归并生成，避免双写漂移。

## 七个二级分类

| 二级目录 | `kind` | 内容形态 | 典型文件 |
|---|---|---|---|
| [地图/](地图/README.md) | `map` | 舆图数据 / 分区点位 | `*.json` + atlas 片段 |
| [存档/](存档/README.md) | `save` | 故事存档（**默认剔除密钥**） | `*.json` |
| [角色/](角色/README.md) | `character` | 角色卡 / 人物设定 | `*.json` |
| [世界书/](世界书/README.md) | `worldbook` | 知识条目包（兼容旧 `dlc`） | `*.json` |
| [预设/](预设/README.md) | `preset` | 提示词预设（云起预设结构） | `*.json` |
| [正则/](正则/README.md) | `regex` | 正则替换规则（yunqi-regex 结构） | `*.json` |
| [辅助器/](辅助器/README.md) | `assistant` | 单文件 HTML 工具（兼容旧 `plugin`） | `index.html` |

**旧值别名映射（读取层兼容，存量数据无需改写）**：`plugin → assistant`、`dlc → worldbook`。
分类归属以作者所选 `kind` 为准，不做自动猜测。

## 怎么用（手动下载）

1. 进入 `community/works/`，按 `catalog.json` 的 `createdAt` 倒序找到作品。
2. 点进 `<时间戳>-<slug>/`，先读四段式 `README.md` 与 `meta.json`，
   再下载 `package.zip` 或包内明文文件。
3. 按对应二级分类 README 的说明导入云境；也可在云境内「创意工坊」直接
   「⚡ 一键下载安装」，由安装器按 `kind` 分派到对应模块。

## 手动上传（Pull Request）

```text
① Fork 仓库 → 在 community/works/ 新建 <时间戳>-<slug>/
② 放入 README.md（四段式）+ meta.json + package 文件
③ 在 community/works/catalog.json 追加条目（slug/title/kind/author/createdAt/summary/size）
④ Commit → 发 PR 到原仓库 main（开发者仅做技术合并）
```

云境内路径：有 token 走 `GithubClient.publishWork`（写 `community/works/` + CAS 更新
`catalog.json`）；无 token 走「导出作品包」+ 上述手动 PR，两条路径结果一致。

## 安全与版权声明

- 所有作品由玩家自行上传，开发者**不审核内容、不参与维护、不承担任何责任**；违规走 GitHub 举报。
- 发布自动扫描并拦截 API 密钥 / 密码 / 隐私字段；存档默认剔除密钥。
- 单文件建议 < 20MB（contents API 上限 100MB），超大视频走外链。
- 「打包源码」= 玩家改动过的内容层明文（`manifest.json` + `content/*.json`），
  **不是**云境主程序 `.js`；主程序归开发者。
