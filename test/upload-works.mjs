// 上传 5 插件 + 5 DLC 到 GitHub community/works (fetch + gh token, 模拟 publishWork 规范)
import fs from "fs";
import { execSync } from "child_process";
const TOKEN = execSync("gh auth token", { encoding: "utf8" }).trim();
const REPO = "AYun07/yunjing";
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");

async function gh(path, opts = {}) {
  const r = await fetch("https://api.github.com/repos/" + REPO + path, {
    method: opts.method || "GET",
    headers: { "Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json", "Content-Type": "application/json" },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (!r.ok) return { ok: false, status: r.status, text: (await r.text()).slice(0, 200), data: null };
  return { ok: true, status: r.status, data: await r.json() };
}

// 读现有 catalog + sha
let catSha = null, items = [];
{
  const c = await gh("/contents/community/works/catalog.json?ref=main");
  if (c.ok) { catSha = c.data.sha; const o = JSON.parse(Buffer.from(c.data.content, "base64").toString("utf8")); items = Array.isArray(o.items) ? o.items : []; }
}

const today = new Date().toISOString().slice(0, 10);
async function putFile(relPath, content, msg) {
  const p = "/contents/community/works/" + relPath;
  // 存在则带 sha 更新, 不存在则创建
  const g = await gh(p + "?ref=main");
  const body = { message: msg, content: b64(content), branch: "main" };
  if (g.ok) body.sha = g.data.sha;
  const r = await gh(p, { method: "PUT", body });
  return r.ok;
}

let ok = 0;
// 5 插件: community/works/<slug>/index.html + README.md
for (const f of fs.readdirSync("test/works/plugins")) {
  const slug = f.replace(".html", "");
  const html = fs.readFileSync("test/works/plugins/" + f, "utf8");
  const title = { "yj-chapter-outline": "章节大纲板", "yj-name-forge": "原创人名生成器", "yj-style-duel": "文风对照台", "yj-spark-note": "灵感速记", "yj-hook-checker": "章末钩子诊断" }[slug] || slug;
  const readme = "# 云境小云插件 · " + title + "\n\n单文件 HTML 实用工具模块，零外部依赖，深浅色自适应，移动端可用。\n- 生成方式：云境小云（Agnes agnes-3.0-flash）自动开发\n- 使用：浏览器直接打开，或存入云境小云模块库运行\n- 类型：plugin（创作辅助工具，非世界观内容）\n\n" + new Date().toISOString().slice(0, 10) + "\n";
  const a = await putFile(slug + "/index.html", html, "[小云二创] 插件 " + title);
  const b = await putFile(slug + "/README.md", readme, "[小云二创] 插件 " + title + " README");
  items = items.filter((it) => it.slug !== slug);
  items.push({ slug, title: title, kind: "plugin", author: "小云(Agnes 开发)", createdAt: new Date().toISOString(), summary: "创作辅助工具：" + title + "（单文件HTML，零依赖）", size: html.length, hash: "", readme: "community/works/" + slug + "/README.md", package: "community/works/" + slug + "/index.html" });
  if (a && b) ok++; else console.log("  ✗ " + slug + " 上传失败 " + a + "/" + b);
}
// 5 DLC 知识包: community/works/dlc/<id>.json + README
for (const f of fs.readdirSync("test/works/dlc")) {
  const id = f.replace(".json", "");
  const pack = JSON.parse(fs.readFileSync("test/works/dlc/" + f, "utf8"));
  const jtxt = JSON.stringify(pack, null, 2);
  const readme = "# 云境 DLC 知识包 · " + pack.name + "\n\n" + (pack.description || "") + "\n\n- 类型：dlc（世界观/技法知识包，" + pack.knowledgeItems.length + " 条）\n- 生成方式：云境小云（Agnes agnes-3.0-flash）自动创作\n- 导入：云境 → 工坊/创作室 → DLC 与扩展包 → 自建知识包 → 导入本 JSON（StoryDLCManager.importDLC 格式）\n\n" + today + "\n";
  const a = await putFile("dlc/" + id + ".json", jtxt, "[小云二创] DLC " + pack.name);
  const b = await putFile("dlc/README.md", "# 云境 DLC 知识包目录\n\ncommunity/works/dlc/ 下的 .json 为 StoryDLCManager 可导入的知识包（id/name/description/knowledgeItems[]）。玩家下载后经云境工坊 → DLC 与扩展包 → 自建知识包导入即生效。\n\n" + today + "\n", "[小云二创] DLC 目录说明");
  items = items.filter((it) => it.slug !== id);
  items.push({ slug: id, title: pack.name, kind: "dlc", author: "小云(Agnes 开发)", createdAt: new Date().toISOString(), summary: (pack.description || "").slice(0, 40), size: jtxt.length, hash: "", readme: "community/works/dlc/README.md", package: "community/works/dlc/" + id + ".json" });
  if (a) ok++; else console.log("  ✗ " + id + " json上传失败");
}
items.sort((a, b2) => String(b2.createdAt || "").localeCompare(String(a.createdAt || "")));

const catBody = { message: "更新二创清单：+5插件+5DLC（小云/Agnes开发, 供玩家下载）", content: b64(JSON.stringify({ schema: 1, _note: "玩家发布的新作品由 GitHub catalog.json 覆盖；kind: plugin=工具模块 / dlc=知识包。", items }, null, 2)), branch: "main" };
if (catSha) catBody.sha = catSha;
const pc = await gh("/contents/community/works/catalog.json", { method: "PUT", body: catBody });
console.log("  上传成功 " + ok + "/10 文件组; catalog " + (pc.ok ? ("✓ 共" + items.length + "条目") : ("✗ " + pc.text)));
