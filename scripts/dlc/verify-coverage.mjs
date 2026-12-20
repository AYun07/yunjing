/* 云境 · 扩展包 39 世界覆盖率审计
 * 验证：主体 core.genres ∪ 扩展包 genres == world-catalog 全集（39 界），
 * 无遗漏、无重复、无 core∩package 重叠；canon（原著）全部进扩展包。
 * 用法：node scripts/dlc/verify-coverage.mjs   （全部通过 exit 0，任一失败 exit 1）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "dlc", "registry.json"), "utf8"));
const cat = JSON.parse(
  fs.readFileSync(path.join(ROOT, "js", "world-catalog.js"), "utf8")
    .match(/var CATALOG = (\[[\s\S]*?\]);/)[1]
);

const catalog = [];
for (const c of cat) for (const g of c.groups || []) for (const w of g.worlds || []) catalog.push(w.g);

const core = reg.core.genres;
const pkg = new Set();
reg.packages.forEach((p) => (p.genres || []).forEach((g) => pkg.add(g)));
const covered = new Set([...core, ...pkg]);

let fail = 0;
const say = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fail++; };

say(covered.size === catalog.length && catalog.every((g) => covered.has(g)),
  `主体 ${core.length} + 扩展包 ${pkg.size} = ${covered.size} 世界，与目录全集 ${catalog.length} 一致（无遗漏/无多出）`);
say(core.every((g) => catalog.includes(g)), "core.genres 每个都在目录内（无幽灵 genre）");
const dupCorePkg = core.filter((g) => pkg.has(g));
say(dupCorePkg.length === 0, dupCorePkg.length === 0 ? "core ∩ packages 无重叠" : "core∩packages 重叠: " + dupCorePkg.join(","));

const seen = {};
core.forEach((g) => (seen[g] = (seen[g] || 0) + 1));
reg.packages.forEach((p) => (p.genres || []).forEach((g) => (seen[g] = (seen[g] || 0) + 1)));
const doubled = Object.entries(seen).filter(([, n]) => n > 1).map(([g]) => g);
say(doubled.length === 0, doubled.length === 0 ? "每个世界恰有一个归属（无重复）" : "重复归属: " + doubled.join(","));

const canonGroup = cat.find((c) => c.key === "canon");
const canonAll = (canonGroup.groups || []).flatMap((g) => g.worlds.map((w) => w.g));
const canonInCore = canonAll.filter((g) => core.includes(g));
say(canonInCore.length === 0, `原著 canon ${canonAll.length} 部全部进扩展包（主体残留: ${canonInCore.length ? canonInCore.join(",") : "无"}）`);
say(canonAll.every((g) => pkg.has(g)), "canon 全部在扩展包内 ✓");

const nonCanonCore = core.filter((g) => !canonAll.includes(g));
console.log("主体（非原著开放世界 + 原创网游）:", nonCanonCore.join(", "));
console.log(fail === 0 ? "\n覆盖率审计通过：39 世界 = 主体 " + core.length + " + 扩展包 " + pkg.size + "，无重复无遗漏。"
  : "\n覆盖率审计失败（" + fail + " 项）");
process.exit(fail === 0 ? 0 : 1);
