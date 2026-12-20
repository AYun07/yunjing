/* 校验 js/atlas-supplement.js（monolith 源）与 js/atlas-supplement/ 分文件的完整性 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const t = fs.readFileSync(path.join(ROOT, "js", "atlas-supplement.js"), "utf8");

function extractObjectLiterals(text) {
  const out = [];
  const re = /window\.ATLAS_SUPPLEMENT\s*=\s*\{/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length - 1;
    let depth = 0, i = start, inStr = null;
    for (; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (c === "\\") { i++; continue; } if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { i++; break; } }
    }
    out.push(text.slice(start, i));
  }
  return out;
}

const merged = {};
for (const lit of extractObjectLiterals(t)) {
  let obj; try { obj = JSON.parse(lit); } catch (e) { continue; }
  for (const g of Object.keys(obj)) merged[g] = (merged[g] || []).concat(obj[g]);
}
let mm;
const sRe = /S\["([a-z]+)"\]\s*=\s*(\[[\s\S]*?\]);/g;
while ((mm = sRe.exec(t))) { try { const a = JSON.parse(mm[2]); merged[mm[1]] = (merged[mm[1]] || []).concat(a); } catch (e) {} }
const cRe = /ATLAS_SUPPLEMENT\["([a-z]+)"\]\s*=\s*\([^)]*\)\.concat\((\[[\s\S]*?\])\)/g;
while ((mm = cRe.exec(t))) { try { const a = JSON.parse(mm[2]); merged[mm[1]] = (merged[mm[1]] || []).concat(a); } catch (e) {} }

const gs = Object.keys(merged).sort();
console.log("monolith genres (" + gs.length + "): " + gs.join(", "));
console.log("total entries: " + Object.values(merged).reduce((s, a) => s + a.length, 0));

const dir = path.join(ROOT, "js", "atlas-supplement");
let problems = 0;
for (const g of gs) {
  const p = path.join(dir, g + ".js");
  if (fs.existsSync(p)) {
    const c = fs.readFileSync(p, "utf8");
    const m2 = c.match(new RegExp("ATLAS_SUPPLEMENT\\[\"" + g + "\"\\]\\s*=\\s*(\\[[\\s\\S]*?\\]);"));
    if (m2) {
      const arr = JSON.parse(m2[1]);
      if (arr.length !== merged[g].length) { console.log("  MISMATCH " + g + ": file " + arr.length + " vs monolith " + merged[g].length); problems++; }
    } else { console.log("  NO-PARSE " + g); problems++; }
  } else {
    console.log("  (root 无分文件，应在 _core.js) " + g);
  }
}
console.log(problems === 0 ? "OK: 分文件条目数与 monolith 一致" : "发现 " + problems + " 处不一致");
process.exit(problems === 0 ? 0 : 1);
