// 上传3个Agnes开发的插件到 GitHub community/works (模拟 publishWork 规范, 用fetch+gh token)
import fs from "fs";
import { execSync } from "child_process";

const TOKEN = execSync("gh auth token", { encoding: "utf8" }).trim();
const REPO = "AYun07/yunjing";
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");

async function gh(path, opts = {}) {
  const url = "https://api.github.com/repos/" + REPO + path;
  const r = await fetch(url, {
    method: opts.method || "GET",
    headers: {
      "Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json",
      "Content-Type": "application/json"
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (!r.ok) {
    const t = await r.text();
    return { ok: false, status: r.status, text: t.slice(0, 300), data: null };
  }
  return { ok: true, status: r.status, data: await r.json() };
}

const works = [
  { slug: "yj-foreshadow-ledger", title: "伏笔台账", file: "test/plugins/yj-foreshadow-ledger.html",
    summary: "登记伏笔(埋设点/回收章节/状态)，按世界与状态筛选，回收比例进度条，localStorage 持久化 + 导出 JSON" },
  { slug: "yj-focus-timer", title: "写作专注计时器", file: "test/plugins/yj-focus-timer.html",
    summary: "番茄钟专注计时：可自定义专注/休息时长，倒计时进度环，今日累计专注统计，localStorage 持久化" },
  { slug: "yj-worldbuilding-cards", title: "设定卡牌生成器", file: "test/plugins/yj-worldbuilding-cards.html",
    summary: "一键随机生成角色/场景/道具卡(名称+一句话设定+3标签)，武侠/科幻/都市/克苏鲁四题材，可复制，保留12张历史" }
];

// 1) 读 catalog + sha
let catSha = null, items = [];
{
  const c = await gh("/contents/community/works/catalog.json?ref=main");
  if (c.ok) {
    catSha = c.data.sha;
    const obj = JSON.parse(Buffer.from(c.data.content, "base64").toString("utf8"));
    items = Array.isArray(obj.items) ? obj.items : (Array.isArray(obj) ? obj : []);
  } else { items = []; }
}

for (const w of works) {
  const html = fs.readFileSync(w.file, "utf8");
  const readme = "# " + w.title + "\n\n" + w.summary + "\n\n- 生成方式：云境小云（Agnes agnes-3.0-flash 免费档）自动开发\n- 形态：单文件 HTML 模块，零外部依赖，深浅色自适应，移动端可用\n- 使用：浏览器直接打开，或导入云境小云模块库\n\n生成时间：" + new Date().toISOString().slice(0, 10) + "\n";
  const p1 = await gh("/contents/community/works/" + w.slug + "/index.html", {
    method: "PUT", body: { message: "[小云二创] " + w.title, content: b64(html), branch: "main" }
  });
  const p2 = await gh("/contents/community/works/" + w.slug + "/README.md", {
    method: "PUT", body: { message: "[小云二创] " + w.title + " README", content: b64(readme), branch: "main" }
  });
  items = items.filter((it) => it.slug !== w.slug);
  items.push({ slug: w.slug, title: w.title, author: "小云(Agnes 开发)", createdAt: new Date().toISOString(),
    summary: w.summary, size: html.length, hash: "", readme: "community/works/" + w.slug + "/README.md", package: "community/works/" + w.slug + "/index.html" });
  items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  console.log("  " + w.slug + ": index.html " + (p1.ok ? "✓" : "✗" + p1.text) + " · README " + (p2.ok ? "✓" : "✗" + p2.text));
}

// CAS 写回 catalog
const catBody = { message: "更新二创清单：新增 3 个小云开发插件（伏笔台账/专注计时器/设定卡牌）",
  content: b64(JSON.stringify({ schema: 1, _note: "玩家发布的新作品由 GitHub catalog.json 覆盖；基线 items 由维护者管理。", items }, null, 2)), branch: "main" };
if (catSha) catBody.sha = catSha;
const pc = await gh("/contents/community/works/catalog.json", { method: "PUT", body: catBody });
console.log("  catalog.json " + (pc.ok ? ("✓ CAS写回, 共 " + items.length + " 条目, newSha=" + (pc.data.sha || "").slice(0, 8)) : ("✗ " + pc.text)));
console.log("done");
