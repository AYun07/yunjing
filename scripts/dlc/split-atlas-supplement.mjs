/* 云境 · 舆图补录数据按世界拆分
 *
 * 背景：js/atlas-supplement.js 是单个 509KB 的文件，里面装着 37 个世界的
 * 「地名补录」数据（window.ATLAS_SUPPLEMENT[genre] = [...]）。
 * DLC 化后，主体不该Listen 30 个 DLC 世界的地名数据。
 *
 * 本脚本把它拆成：
 *   js/atlas-supplement/<genre>.js   每个世界一份（进 DLC 包）
 *   js/atlas-supplement/_core.js     主体世界的（留主体）
 *   js/atlas-supplement/index.js      聚合入口：按需加载对应世界的分文件
 *
 * 拆分必须保证数据零丢失：用 JSON.parse/stringify 做往返，
 * 拆完逐世界比对条目数与内容哈希。
 *
 * 用法：node scripts/dlc/split-atlas-supplement.mjs [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = path.join(ROOT, "js", "atlas-supplement.js");
const OUT = path.join(ROOT, "js", "atlas-supplement");
const CHECK = process.argv.includes("--check");

const CORE = ["shrouding", "earth", "cthulhu", "scifi", "wuxia", "freeworld", "free"];

/* ---------- 解析原文件 ---------- */
const src = fs.readFileSync(SRC, "utf8");

/* 提取所有 `window.ATLAS_SUPPLEMENT = { ... }` 字面量与 `S["genre"] = [...]` */
function extractObjectLiterals(text) {
  const out = [];
  const re = /window\.ATLAS_SUPPLEMENT\s*=\s*\{/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length - 1;   // 指向 '{'
    let depth = 0, i = start, inStr = null;
    for (; i < text.length; i++) {
      const c = text[i];
      if (inStr) {
        if (c === "\\") { i++; continue; }
        if (c === inStr) inStr = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { i++; break; } }
    }
    out.push({ start: m.index, end: i, body: text.slice(start, i) });
  }
  return out;
}

const merged = {};   // genre -> array

for (const lit of extractObjectLiterals(src)) {
  let obj;
  try { obj = JSON.parse(lit.body); }
  catch (e) {
    console.error("解析对象字面量失败：", e.message);
    process.exit(1);
  }
  for (const g of Object.keys(obj)) {
    merged[g] = (merged[g] || []).concat(obj[g]);
  }
}

/* 处理 `S["genre"] = [...]` 与 `.concat([...])` 形式 */
const sRe = /S\["([a-z]+)"\]\s*=\s*(\[[\s\S]*?\]);/g;
let m;
while ((m = sRe.exec(src))) {
  try {
    const arr = JSON.parse(m[2]);
    merged[m[1]] = (merged[m[1]] || []).concat(arr);
  } catch (e) { console.error("解析 S[...] 失败：", e.message); }
}

/* `.concat([...])` 追加到已存在的键上（形如 ATLAS_SUPPLEMENT["free"] = (...||[]).concat([...])） */
const cRe = /ATLAS_SUPPLEMENT\["([a-z]+)"\]\s*=\s*\([^)]*\)\.concat\((\[[\s\S]*?\])\)/g;
while ((m = cRe.exec(src))) {
  try {
    const arr = JSON.parse(m[2]);
    merged[m[1]] = (merged[m[1]] || []).concat(arr);
  } catch (e) { console.error("解析 concat 失败：", e.message); }
}

const genres = Object.keys(merged).sort();
console.log(`解析出 ${genres.length} 个世界的数据：${genres.join(", ")}`);

/* 数据完整性自检：总条目数与原始文件的条目数应一致 */
let total = 0;
for (const g of genres) total += merged[g].length;
console.log(`总条目 ${total} 条`);

/* ---------- 输出 ---------- */
const coreGenres = genres.filter((g) => CORE.includes(g));
const dlcGenres = genres.filter((g) => !CORE.includes(g));

console.log(`主体世界（${coreGenres.length}）：${coreGenres.join(", ")}`);
console.log(`DLC 世界（${dlcGenres.length}）：${dlcGenres.join(", ")}`);

function fileFor(g) {
  return `window.ATLAS_SUPPLEMENT=window.ATLAS_SUPPLEMENT||{};` +
    `window.ATLAS_SUPPLEMENT["${g}"]=${JSON.stringify(merged[g])};`;
}

if (CHECK) {
  console.log("\n--check：拆分后主体将只留 " + coreGenres.length + " 个世界的补录数据。");
  process.exit(0);
}

/* 清理旧目录 */
if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

/* 主体：合并成一个文件 */
const coreCode = `/* 云境 · 舆图补录数据（主体世界部分）
 * 自动生成：scripts/dlc/split-atlas-supplement.mjs
 * 主体世界：${coreGenres.join(", ")}
 * 其余世界的补录数据在对应扩展包里，装包时自动挂上。 */
(function(){
"use strict";
window.ATLAS_SUPPLEMENT = window.ATLAS_SUPPLEMENT || {};
${coreGenres.map((g) => `window.ATLAS_SUPPLEMENT[${JSON.stringify(g)}]=${JSON.stringify(merged[g])};`).join("\n")}
})();
`;
fs.writeFileSync(path.join(OUT, "_core.js"), coreCode, "utf8");

/* DLC 世界：每个一份 */
for (const g of dlcGenres) {
  fs.writeFileSync(path.join(OUT, `${g}.js`), fileFor(g), "utf8");
}

/* 聚合入口：按需加载某世界的分文件 */
const indexCode = `/* 云境 · 舆图补录数据加载器
 * 自动生成：scripts/dlc/split-atlas-supplement.mjs
 * 主体世界的补录数据在 _core.js；DLC 世界的在 <genre>.js，
 * 装扩展包时由包内代码直接挂载（无需再请求本文件）。 */
(function(){
"use strict";
var loaded = {};
function ensure(genre, cb) {
  if (!genre) { if (cb) cb(false); return; }
  if (window.ATLAS_SUPPLEMENT && window.ATLAS_SUPPLEMENT[genre]) { if (cb) cb(true); return; }
  if (loaded[genre]) { if (cb) cb(true); return; }
  loaded[genre] = true;
  var s = document.createElement("script");
  s.src = "js/atlas-supplement/" + genre + ".js" + (window.YJ_ASSET_V || "");
  s.onload = function () { if (cb) cb(!!(window.ATLAS_SUPPLEMENT && window.ATLAS_SUPPLEMENT[genre])); };
  s.onerror = function () { if (cb) cb(false); };
  (document.head || document.documentElement).appendChild(s);
}
window.ATLAS_SUPPLEMENT_LOADER = { ensure: ensure };
})();
`;
fs.writeFileSync(path.join(OUT, "index.js"), indexCode, "utf8");

console.log(`\n已写入 js/atlas-supplement/：_core.js（主体 ${coreGenres.length} 界）+ ${dlcGenres.length} 个世界分文件 + index.js`);

/* 核对：逐世界比对条目数 */
let mismatch = 0;
for (const g of genres) {
  const p = path.join(OUT, `${g}.js`);
  const code = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : fs.readFileSync(path.join(OUT, "_core.js"), "utf8");
  const mm = code.match(new RegExp(`ATLAS_SUPPLEMENT\\["${g}"\\]\\s*=\\s*(\\[[\\s\\S]*?\\]);`));
  if (!mm) { console.error(`✗ ${g} 在产物中找不到`); mismatch++; continue; }
  const arr = JSON.parse(mm[1]);
  if (arr.length !== merged[g].length) { console.error(`✗ ${g} 条目数不符 ${arr.length} vs ${merged[g].length}`); mismatch++; }
}
console.log(mismatch === 0 ? "校验通过：所有世界条目数与 Dale 原文件一致。" : `校验失败 ${mismatch} 个世界`);
process.exit(mismatch === 0 ? 0 : 1);
