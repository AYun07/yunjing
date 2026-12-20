/* 云境 · 主体 / DLC 内容切分脚本
 * 把「非主体世界」的世界文件从主体目录移出，放进 dlc/src/<genre>/，
 * 主体目录只留核心世界。dlc/src 是 DLC 包的构建源（scripts/dlc/build-dlc.mjs 从这里取材）。
 *
 * 幂等：已迁移过的文件会跳过；主体文件永远不动。
 * 用法：node scripts/dlc/split-core.mjs [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = process.argv.includes("--check");

/* 主体保留的世界（与 build-dlc.mjs 的 CORE_GENRES 保持一致）。
 * free 是代码兜底世界（studio 默认 genre + 无效重定向），必须在主体。
 * v7.8.x 扩展包机制调整：主体只留「非原著开放世界 + 云境原创网游」。
 * 遮天（shrouding）是辰东原著 → 移出主体进 canon-01；
 * 寰宇纪元（wangyou）是云境原创开放世界 → 并入主体；
 * 克苏鲁（cthulhu）绑定洛夫克拉夫特传统（已有 IP）→ 移出主体进 canon-04。 */
const CORE = ["free", "earth", "scifi", "wuxia", "freeworld", "wangyou"];

/* 资料库之外、随主体走的通用世界 */
const CORE_EXTRA = [];

/* 资料库：非可选世界，是世界书扩展材料，随主体走 */
const LIBRARY = ["jinzhanfashi", "menglongguojiang"];

/* 世界全集：configs 已被切空（迁到 dlc/src），所以从 kb 分文件与 world-catalog 汇合。
 * 以 js/kb/*.core.js 为准（每个世界都有一份 core）。 */
/* 世界全集：configs 与 js/kb 都已被切空到 dlc/src，
 * 所以以 js/world-catalog.js（封面目录，39 界唯一真相源）为准，
 * 再并上 dlc/src 下已有的世界（资料库等不在目录里的）。 */
function catalogGenres() {
  const src = fs.readFileSync(path.join(ROOT, "js", "world-catalog.js"), "utf8");
  const m = src.match(/var CATALOG = (\[[\s\S]*?\]);/);
  if (!m) return [];
  const cats = JSON.parse(m[1]);
  const out = [];
  for (const c of cats) for (const g of c.groups || []) for (const w of g.worlds || []) out.push(w.g);
  return out;
}
function kbGenres(dir) {
  try {
    return fs.readdirSync(path.join(ROOT, dir, "js", "kb"))
      .filter((f) => f.endsWith(".core.js"))
      .map((f) => f.replace(".core.js", ""));
  } catch (e) { return []; }
}
const ALL = Array.from(new Set([
  ...catalogGenres(),
  ...kbGenres("."),
  ...kbGenres("dlc/src"),
  ...kbGenres("dlc/src").filter((g) => !fs.existsSync(path.join(ROOT, "js", "kb", g + ".core.js"))),
]));

function filesOf(genre) {
  return [
    `configs/${genre}-config.js`,
    `js/kb/${genre}.core.js`,
    `js/kb/${genre}.ext.js`,
    `js/world-ext/${genre}-ext.js`,
    `css/${genre}-style.css`,
    /* 舆图校对数据：分文件天然按世界隔离，一并迁到 DLC 源 */
    `js/atlas-verified/${genre}.js`,
  ].filter((rel) => fs.existsSync(path.join(ROOT, rel)));
}

const movable = ALL.filter((g) => !CORE.includes(g) && !CORE_EXTRA.includes(g) && !LIBRARY.includes(g));

console.log(`主体世界（${CORE.length}）：${CORE.join(", ")}`);
console.log(`主体附带（${CORE_EXTRA.length + LIBRARY.length}）：${[...CORE_EXTRA, ...LIBRARY].join(", ")}`);
console.log(`待迁移到 DLC 源（${movable.length}）：${movable.join(", ")}`);

let moved = 0, skipped = 0, totalBytes = 0;
for (const g of movable) {
  const files = filesOf(g);
  for (const rel of files) {
    const src = path.join(ROOT, rel);
    const dst = path.join(ROOT, "dlc", "src", rel);
    if (fs.existsSync(dst)) { skipped++; continue; }
    if (!fs.existsSync(src)) continue;
    const size = fs.statSync(src).size;
    totalBytes += size;
    if (CHECK) { console.log(`  [check] 待迁移 ${rel} (${size}B)`); continue; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.renameSync(src, dst);
    moved++;
  }
}
console.log(CHECK
  ? `\n--check：${movable.length} 个世界的文件将迁出，合计 ${(totalBytes / 1048576).toFixed(2)} MB`
  : `\n已迁移 ${moved} 个文件（${(totalBytes / 1048576).toFixed(2)} MB），跳过已存在 ${skipped} 个`);

/* 主体剩余量 */
let coreBytes = 0, coreCount = 0;
for (const g of [...CORE, ...CORE_EXTRA, ...LIBRARY]) {
  for (const rel of filesOf(g)) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p)) { coreBytes += fs.statSync(p).size; coreCount++; }
  }
}
console.log(`主体剩余世界文件 ${coreCount} 个，合计 ${(coreBytes / 1048576).toFixed(2)} MB`);
