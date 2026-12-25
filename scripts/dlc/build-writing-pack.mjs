/* 云境 · 写作扩展包构建脚本
 *
 * 目的：把「写小说」相关功能从主体剥离，做成可按需安装的扩展包。
 * 主体 = 玩卡（roleplay 模式）；写小说 = 创作模式，是另一套玩法。
 *
 * 事实依据（已逐文件核验）：写作侧模块对玩卡核心的直接引用数为 0，
 * 反向也是 0；唯一硬依赖是 knowledge-manager.js 里那行内联 onclick
 * （已改成带守卫的调用，见 v7.7.1 改动）。
 *
 * 包形态：与世界 DLC 同一个套路 —— 单个自包含 JS 文件，注入即用。
 *   · 写作模块本身（creation-hub / draft-lab / creator-forge / chapter-nav /
 *     craft-meter / character-studio）
 *   · 写作模式专用 CSS
 *
 * 用法：node scripts/dlc/build-writing-pack.mjs [--check]
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "dlc", "packages");
const REGISTRY = path.join(ROOT, "dlc", "registry.json");
const CHECK = process.argv.includes("--check");

const PACK_ID = "writing-suite";

/* 写作侧模块：随写作扩展包走 */
const MODULES = [
  { rel: "js/creation-hub.js", globals: "CreationHub,StoryHub" },
  { rel: "js/draft-lab.js", globals: "DraftLab" },
  { rel: "js/creator-forge.js", globals: "CreatorForge" },
  { rel: "js/chapter-nav.js", globals: "ChapterNav" },
  { rel: "js/craft-meter.js", globals: "" },
  { rel: "js/character-studio.js", globals: "CharacterStudio" },
];

/* 写作模式专用样式 */
const CSS = ["css/character-studio.css"];

/* 源路径：写作模块已随切分脚本移出主体，放在 dlc/src/ 下。
 * 两条路径都查（主体在 → dlc/src 在），保证构建不漏内容。 */
function read(rel) {
  for (const base of ["dlc/src", "."]) {
    const p = path.join(ROOT, base, rel);
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  }
  return null;
}

const parts = [];
const fileList = [];
let missing = [];

for (const m of MODULES) {
  const code = read(m.rel);
  if (code == null) { missing.push(m.rel); continue; }
  fileList.push(m.rel);
  parts.push({ kind: "js", code, rel: m.rel });
}
for (const c of CSS) {
  const code = read(c);
  if (code == null) { missing.push(c); continue; }
  fileList.push(c);
  parts.push({ kind: "css", code, rel: c });
}

if (missing.length) {
  console.error("缺少源文件：", missing.join(", "));
  process.exit(1);
}

const body = parts.map((p) => {
  if (p.kind === "css") {
    return `// --- ${p.rel} ---\n__YJ_DLC_CSS__(${JSON.stringify(p.rel)}, ${JSON.stringify(p.code)});`;
  }
  return `// --- ${p.rel} ---\n;(function(){\n${p.code}\n})();`;
}).join("\n");

const code = `/* 云境 · 写作扩展包 · ${PACK_ID}
 * 本文件由 scripts/dlc/build-writing-pack.mjs 自动生成，勿手改。
 * 内容：${fileList.length} 个文件 —— 写小说 / 长篇创作 / 原创设计工坊。
 * 主体是玩卡；这套创作功能是可选扩展，装上后创作模式可用。
 * 安装方式：下载本文件 → 注入 <script>。
 */
;(function(){
"use strict";
if (!window.__YJ_DLC__) {
  window.__YJ_DLC__ = { meta: {}, css: [], loaded: [] };
  window.__YJ_DLC_META__ = function (m) { window.__YJ_DLC__.meta[m.g] = m; };
  window.__YJ_DLC_CSS__ = function (name, css) {
    if (window.__YJ_DLC__.css.indexOf(name) >= 0) return;
    window.__YJ_DLC__.css.push(name);
    var st = document.createElement("style");
    st.setAttribute("data-yj-dlc-css", name);
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  };
}
})();
${body}
`;

try { new Function(code); }
catch (e) { console.error("写作扩展包语法不合法：", e.message); process.exit(1); }

const bytes = Buffer.byteLength(code, "utf8");
console.log(`写作扩展包 ${PACK_ID}：${fileList.length} 个文件，${(bytes / 1024).toFixed(0)} KB`);
console.log(`  ${fileList.join("\n  ")}`);

if (CHECK) { console.log("\n--check：不写文件。"); process.exit(0); }

/* 写包 */
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `${PACK_ID}.js`), code, "utf8");

/* 写注册表条目 */
const reg = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
reg.packages = reg.packages.filter((p) => p.id !== PACK_ID);
/* registry/2 字段：version / sha256 / granularity，防止重跑本脚本抹掉整包哈希与版本 */
reg.packages.push({
  id: PACK_ID,
  name: "写作扩展包 · 长篇创作与原创设计",
  desc: "写小说用的创作室：长篇草稿与章节导航、创作周报、人物设定台、原创设计工坊（自设势力/人物/道具/技能）",
  version: reg.appVersion,
  sha256: "sha256:" + crypto.createHash("sha256").update(Buffer.from(code, "utf8")).digest("hex"),
  bytes,
  file: `dlc/packages/${PACK_ID}.js`,
  kind: "writing",
  granularity: "bundle",
  genres: [],
  modules: fileList,
  worlds: [],
});
reg.packages.sort((a, b) => b.bytes - a.bytes);
fs.writeFileSync(REGISTRY, JSON.stringify(reg, null, 2), "utf8");

console.log(`\n已写入 dlc/packages/${PACK_ID}.js 与 dlc/registry.json（${reg.packages.length} 条）`);
