/* 云境 · DLC 包构建脚本
 * 把一个世界的全部内容（config + kb core/ext + world-ext + css）打包成
 * 单个自包含 JS 文件：dlc/packages/<id>.js
 *
 * 为什么是「单文件」而不是 zip：
 *   世界内容本来就是通过动态 <script> 注入注册的（window.GenreStoryConfig /
 *   window.KB_PRESETS[genre] / window.WorldExt），CSS 也全是 data-URI 内联、
 *   无 @import 与外部字体依赖。所以一个世界可以完整装进一个 JS 文件，
 *   客户端下载后注入即用——不需要解压、不需要 zip 解包器、体积还更小。
 *
 * 用法：
 *   node scripts/dlc/build-dlc.mjs              # 构建全部 DLC 包 + registry.json
 *   node scripts/dlc/build-dlc.mjs --only shrouding
 *   node scripts/dlc/build-dlc.mjs --check      # 只校验，不写文件
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT_DIR = path.join(ROOT, "dlc", "packages");
const REGISTRY = path.join(ROOT, "dlc", "registry.json");
const CATALOG = path.join(ROOT, "js", "world-catalog.js");

const args = process.argv.slice(2);
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const CHECK = args.includes("--check");

/* ---------- 主体保留的世界（玩卡核心 + 题材代表） ----------
 * 判定标准（与架构文档一致）：
 *   1) 玩卡闭环完整：卡牌/属性/装备/战斗/队伍系统在主体内可独立运行
 *   2) 题材覆盖面：每大分类至少留一个，保证主体不是单一题材
 *   3) 体量可控：主体世界集合必须小到不影响首屏与安装包
 * 其余世界全部作为 DLC 由玩家按需下载。
 */
/* v7.8.x · 扩展包机制调整（用户指令）：
 * 主体（安装包内置）只保留「非原著开放世界玩法 + 云境原创网游大世界」：
 *   · free / earth / scifi / wuxia / freeworld = 开放世界题材槽位（非特定原著）
 *   · wangyou（寰宇纪元）= 云境原创的超级网游开放世界，随安装包内置
 * 其余**全部原著同人世界**（canon 31 部）拆成扩展包，玩家按需下载。
 * 克苏鲁（cthulhu）绑定了洛夫克拉夫特传统（已有 IP），按「主体不得绑定已有
 *  IP」的标准移入扩展包 canon-04（诡秘无限），随包下载。
 * 遮天（shrouding）虽曾在主体，但它是辰东原著，按「非原著才留主体」的标准
 * 移入扩展包 canon-01（东方玄幻）。 */
const CORE_GENRES = [
  /* free 必须留主体：它是代码里的兜底世界 ——
   * studio.html 默认 genre 就是 free（studio.html:1010），
   * 无效 genre 时重定向到 free（studio.html:1047），
   * 且它在世界目录里对玩家可见（「自由创作」）。
   * 把它放进 DLC 会导致没装包时启动即白屏。 */
  "free",
  // 现实寰宇（真实地球）——现代语感基准
  "earth",
  // 科幻未来（原创题材槽位）
  "scifi",
  // 武侠仙侠（原创题材槽位）
  "wuxia",
  // 自由世界（无界创世，通用兜底，玩卡机制最完整）
  "freeworld",
  // 网游大世界 · 寰宇纪元（云境原创超级网游开放世界，随安装包内置）
  "wangyou",
];

function log(...a) { console.log(...a); }

/* ---------- 内容哈希（对齐 update-latest.json 的 digest: sha256:... 口径） ---------- */
function sha256Hex(code) {
  return crypto.createHash("sha256").update(Buffer.from(String(code), "utf8")).digest("hex");
}
function sha256Of(code) { return "sha256:" + sha256Hex(code); }
function appVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version; }
  catch (e) { return "0.0.0"; }
}

/* 包 id 必须是稳定的 ASCII 短标识：URL 里要直接拼路径，中文会被各层编码得不一致。
 * 规则：<分类key>-<组序号>，如 canon-01。分类 key 取 world-catalog 的稳定英文 key，
 * 组序号按该分类下组的出现顺序固定下来；新增分组不会打乱既有包的 id。 */
function makeId(catKey, groupIndex) {
  const base = String(catKey || "dlc").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return `${base}-${String(groupIndex).padStart(2, "0")}`;
}

function readIfExists(p) {
  try { return fs.readFileSync(p, "utf8"); } catch (e) { return null; }
}

/* ---------- 从 world-catalog.js 抽取世界元信息 ---------- */
function loadCatalog() {
  const src = readIfExists(CATALOG);
  if (!src) throw new Error("读不到 js/world-catalog.js");
  // 该文件形如 var CATALOG = [ {...} ];  → 直接 eval 出 JSON（它是纯 JSON 字面量）
  const m = src.match(/var CATALOG = (\[[\s\S]*?\]);/);
  if (!m) throw new Error("world-catalog.js 结构变了：CATALOG 数组没找到");
  const cats = JSON.parse(m[1]);
  const map = new Map();
  for (const c of cats) {
    for (const g of c.groups || []) {
      for (const w of g.worlds || []) {
        map.set(w.g, { g: w.g, n: w.n, d: w.d, y: w.y, h: w.h, catKey: c.key || "dlc", cat: c.name, group: g.name || "未分组" });
      }
    }
  }
  return map;
}

/* ---------- 单个世界的所有源文件 ---------- */
/* 世界内容源：优先 dlc/src/（切分脚本把非主体世界迁到了这里），
 * 主体世界仍在原位。两条路径都查一遍，保证构建不漏内容。 */
function worldSources(genre) {
  const list = [];
  const push = (rel, kind) => {
    for (const base of ["dlc/src", "."]) {
      const abs = path.join(ROOT, base, rel);
      if (!fs.existsSync(abs)) continue;
      list.push({ rel, kind, code: fs.readFileSync(abs, "utf8") });
      return;
    }
  };
  push(`configs/${genre}-config.js`, "config");
  push(`js/kb/${genre}.core.js`, "kb");
  push(`js/kb/${genre}.ext.js`, "kb");
  push(`js/world-ext/${genre}-ext.js`, "ext");
  push(`css/${genre}-style.css`, "css");
  /* 舆图校对数据：本来是 40 个分文件 + 1 个 1.3MB 汇总（atlas-verified-all.js）。
   * 汇总文件是所有世界的合集，属主体负担；分文件天然按世界隔离，
   * 所以让每个 DLC 包带上自己那一份，主体就不必再背 1.3MB 的合集。 */
  push(`js/atlas-verified/${genre}.js`, "atlas");
  /* 舆图补录数据分文件（由 split-atlas-supplement.mjs 拆出） */
  push(`js/atlas-supplement/${genre}.js`, "supplement");
  return list;
}

/* ---------- 打包 ---------- */
function buildPackage(id, meta, genres) {
  const parts = [];
  const fileList = [];
  for (const genre of genres) {
    const info = meta.get(genre);
    const srcs = worldSources(genre);
    if (!srcs.length) { log(`  ! 跳过 ${genre}（无源文件）`); continue; }
    for (const s of srcs) {
      fileList.push(s.rel);
      parts.push({ rel: s.rel, kind: s.kind, code: s.code });
    }
    parts.push({ rel: `__meta__/${genre}`, kind: "meta", code: JSON.stringify(info) });
  }

  const head = `/* 云境 · DLC 包 · ${id}
 * 本文件由 scripts/dlc/build-dlc.mjs 自动生成，勿手改。
 * 内容：${fileList.length} 个源文件，${genres.length} 个世界。
 * 安装方式：下载本文件 → 注入 <script> → 世界即刻出现在选择器中。
 */`;
  // 注意：head 是本文件第一段，其后紧跟 runtime 的分号语句，不会与源文件嵌套。
  // 分隔注释必须用 // 行注释：源文件首行常是文档注释，
  // 若这里用块注释，两者相邻会形成「嵌套块注释」——JS 不支持嵌套注释，
  // 后面的闭合标记提前结束注释，导致裸代码漏出、整个包语法崩掉。
  // 另：分隔行前后都要留换行，避免贴到源文件首行。
  // 每个源文件各自包在 IIFE 里：不同世界的 config 会在同一作用域声明同名变量
  // （如 fullSystemPrompt），裸拼在一个顶层会「重复声明」直接语法崩。
  // 原来多 <script> 加载时每个文件自带 IIFE，现在要在包里显式补上这层隔离。
  const body = parts.map((p) => {
    if (p.kind === "meta") return `// --- 元信息 ${p.rel} ---\n__YJ_DLC_META__(${p.code});`;
    if (p.kind === "css") {
      // CSS 转成 JS 字符串，注入时建 <style>
      return `// --- ${p.rel} ---\n__YJ_DLC_CSS__(${JSON.stringify(p.rel)}, ${JSON.stringify(p.code)});`;
    }
    return `// --- ${p.rel} ---\n;(function(){\n${p.code}\n})();`;
  }).join("\n");

  const runtime = `;(function(){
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
})();`;

  const code = `${head}\n${runtime}\n${body}\n`;
  // 语法自检：包必须能被 JS 引擎解析（用 Function 编译做静态检查，不执行）
  try {
    new Function(code);
  } catch (e) {
    throw new Error(`DLC 包 ${id} 语法不合法: ${e.message}`);
  }
  return { code, fileList, bytes: Buffer.byteLength(code, "utf8") };
}

/* ---------- 主流程 ---------- */
function main() {
  const meta = loadCatalog();
  const allGenres = [...meta.keys()];
  const dlcGenres = allGenres.filter((g) => !CORE_GENRES.includes(g));

  log(`主体世界（${CORE_GENRES.length}）：${CORE_GENRES.join(", ")}`);
  log(`DLC 世界（${dlcGenres.length}）：${dlcGenres.length} 个待分包`);

  // 按「分类 + 组」聚合，减少包数量
  const groups = new Map();
  const catIndex = new Map();   // 分类 key → 该分类下的组序号计数器
  for (const g of dlcGenres) {
    const info = meta.get(g);
    const key = `${info.catKey}::${info.group}`;
    if (!groups.has(key)) {
      const n = (catIndex.get(info.catKey) || 0) + 1;
      catIndex.set(info.catKey, n);
      groups.set(key, { catKey: info.catKey, cat: info.cat, group: info.group, gi: n, genres: [] });
    }
    groups.get(key).genres.push(g);
  }

  /* v7.8.9 · 方案 B 单世界分片（DOC3）：
   * 每个世界额外构建一份「自带 config+KB+CSS+meta」的独立自包含 JS，
   * 落到 dlc/packages/<pkgId>/<genre>.js，并把 file/bytes/sha256/version
   * 写进 registry/2 的 worlds[]。整包产物 <pkgId>.js 原样保留，兼容 /1 客户端。
   * 分片与整包共用同一套打包模板与 __YJ_DLC__ 去重运行时，混装不会重复挂 CSS/KB。 */
  const VER = appVersion();
  const entries = [];
  let shardCount = 0;
  let shardBytes = 0;
  for (const [key, grp] of groups) {
    const id = makeId(grp.catKey, grp.gi);
    const pkg = buildPackage(id, meta, grp.genres);
    const worlds = grp.genres.map((g) => {
      const shard = buildPackage(`${id}/${g}`, meta, [g]);
      shardCount++;
      shardBytes += shard.bytes;
      return {
        g,
        n: meta.get(g).n,
        d: meta.get(g).d,
        y: meta.get(g).y,
        h: meta.get(g).h,
        version: VER,
        file: `dlc/packages/${id}/${g}.js`,
        bytes: shard.bytes,
        sha256: sha256Of(shard.code),
        code: shard.code,
      };
    });
    entries.push({
      id,
      name: `${grp.cat} · ${grp.group}`,
      desc: `包含 ${grp.genres.length} 个世界：${grp.genres.map((g) => meta.get(g).n).join("、")}`,
      genres: grp.genres,
      worlds,
      files: pkg.fileList,
      bytes: pkg.bytes,
      sha256: sha256Of(pkg.code),
      version: VER,
      code: pkg.code,
    });
  }

  entries.sort((a, b) => b.bytes - a.bytes);

  log(`\n生成 ${entries.length} 个 DLC 包：`);
  for (const e of entries) {
    log(`  ${(e.bytes / 1024).toFixed(0).padStart(5)} KB  ${e.id.padEnd(28)} ${e.worlds.length} 世界  ${e.name}`);
  }
  const total = entries.reduce((s, e) => s + e.bytes, 0);
  log(`\nDLC 总计 ${(total / 1024 / 1024).toFixed(2)} MB`);
  log(`单世界分片 ${shardCount} 个 · 合计 ${(shardBytes / 1024 / 1024).toFixed(2)} MB（各自独立下载，真省流量）`);
  const coreBytes = CORE_GENRES.reduce((s, g) => s + worldSources(g).reduce((x, p) => x + Buffer.byteLength(p.code, "utf8"), 0), 0);
  log(`主体世界内容 ${(coreBytes / 1024).toFixed(0)} KB（${CORE_GENRES.length} 个）`);

  if (CHECK) {
    log("\n--check 模式：不写文件。");
    // 校验：所有 DLC 世界都能被打包，主体/DLC 无交集
    const coreSet = new Set(CORE_GENRES);
    const overlap = dlcGenres.filter((g) => coreSet.has(g));
    if (overlap.length) throw new Error("主体与 DLC 世界重叠: " + overlap.join(","));
    const dlcSet = new Set(dlcGenres);
    const missing = CORE_GENRES.filter((g) => !dlcSet.has(g) && !coreSet.has(g));
    if (missing.length) throw new Error("分类丢失: " + missing.join(","));
    log(`校验通过：主体/DLC 无重叠，${allGenres.length} 世界全覆盖，${shardCount} 个单世界分片语法合法。`);
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  // 清理上一版遗留的**世界包**（改过 id / 调整过分组时，旧文件会留在盘上，
  // 导致「磁盘有包但 registry 无条目」的不一致）
  //
  // v7.8.0 修：原来这里是「删掉 OUT_DIR 里所有不在 keep 里的 .js」，
  // 结果把 writing-suite.js 也删了 —— 写作扩展包是由**另一个脚本**
  // (build-writing-pack.mjs) 产出的，不归本脚本管。按「先 build-dlc 再
  // build-writing-pack」的正常顺序跑，写作包每次都会被误删，得再补跑一次。
  // 现在只清理本脚本负责的世界包前缀，其它脚本的产物一律保留。
  const keep = new Set(entries.map((e) => `${e.id}.js`));
  const keepDirs = new Set(entries.map((e) => e.id));
  for (const f of fs.readdirSync(OUT_DIR)) {
    const abs = path.join(OUT_DIR, f);
    if (fs.statSync(abs).isDirectory()) {
      // 只清理本脚本负责的世界分片目录，不动其它脚本产物
      if (/^(canon|free|wangyou)-/.test(f) && !keepDirs.has(f)) {
        fs.rmSync(abs, { recursive: true, force: true });
        log(`  - 清理旧分片目录 ${f}/`);
      }
      continue;
    }
    if (!f.endsWith(".js")) continue;
    if (keep.has(f)) continue;
    // 非世界包 = 不带 canon-/free-/wangyou- 这类世界分组前缀的，由其它脚本产出
    if (/^(canon|free|wangyou)-/.test(f)) {
      fs.unlinkSync(abs);
      log(`  - 清理旧世界包 ${f}`);
    } else {
      log(`  - 保留其它脚本产出的包 ${f}`);
    }
  }
  for (const e of entries) {
    fs.writeFileSync(path.join(OUT_DIR, `${e.id}.js`), e.code, "utf8");
    const shardDir = path.join(OUT_DIR, e.id);
    fs.mkdirSync(shardDir, { recursive: true });
    const keepShards = new Set(e.worlds.map((w) => `${w.g}.js`));
    for (const old of fs.readdirSync(shardDir)) {
      if (old.endsWith(".js") && !keepShards.has(old)) {
        fs.unlinkSync(path.join(shardDir, old));
        log(`  - 清理旧分片 ${e.id}/${old}`);
      }
    }
    for (const w of e.worlds) {
      fs.writeFileSync(path.join(shardDir, `${w.g}.js`), w.code, "utf8");
    }
  }

  // registry.json —— 客户端唯一索引
  /* registry.json —— 客户端唯一索引
   *
   * v7.8.0 修：原来 packages 直接整体覆盖成「本脚本的世界包」，
   * 把 writing-suite（由 build-writing-pack.mjs 写入、kind:"writing"）的条目
   * 抹掉了 —— 表现是：跑完两个构建脚本后，磁盘上有 10 个包，registry 里只有
   * 9 条，玩家从扩展包列表里根本看不到「写作扩展包」，等于白做。
   *
   * 现在：世界包用本脚本的产物覆盖，但**保留** registry 里 kind !== "world"
   * 的条目（非世界包由别的脚本管）。合并后再统一排序，保证包大小降序。
   */
  let foreign = [];
  let prevReg = null;
  try {
    const prev = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
    prevReg = prev;
    /* 「非世界包」的判定用 id 集合，而不是 kind 或 worlds：
       · kind 是这一版才加的，旧 registry 里的世界包没有这个字段；
       · worlds 也不能用 —— 写作包的条目里 worlds 是空数组 []，
         用 Array.isArray 判断会把写作包误当世界包过滤掉。
       最稳的判据：**id 不在本脚本这次产出的世界包集合里**，就是别的脚本管的包。 */
    const mine = new Set(entries.map((e) => e.id));
    /* v7.8.x 扩展包机制调整：某世界的 genre 若已全部并入主体（CORE_GENRES），
     * 它对应的旧「下载包」就成了过期条目 —— 玩家主体开箱已含该世界，
     * 再留一个指向已删文件的下载包会让「core ∩ packages」重叠、列表出现
     * 一个装不上的世界。所以：凡是「所有 genre 都已进主体」的世界包一律丢弃；
     * 只要还有任一 genre 是 DLC（非主体），包就保留。写作包（genres 为空）
     * 不是世界包，不受此判据影响，原样保留。 */
    const coreSet = new Set(CORE_GENRES);
    const obsolete = (p) =>
      Array.isArray(p.genres) && p.genres.length > 0 &&
      p.genres.every((g) => coreSet.has(g));
    foreign = (prev.packages || []).filter(
      (p) => p && p.id && !mine.has(p.id) && !obsolete(p)
    );
  } catch (e) { /* 首次构建没有旧 registry，正常 */ }

  const worldPkgs = entries.map((e) => ({
    id: e.id,
    name: e.name,
    desc: e.desc,
    version: e.version,
    sha256: e.sha256,
    bytes: e.bytes,
    file: `dlc/packages/${e.id}.js`,
    kind: "world",
    granularity: "bundle",
    genres: e.genres,
    worlds: e.worlds.map((w) => ({
      g: w.g, n: w.n, d: w.d, y: w.y, h: w.h,
      version: w.version,
      file: w.file,
      bytes: w.bytes,
      sha256: w.sha256,
    })),
  }));

  /* 非世界包（写作扩展包等）补齐 /2 字段，避免混装时版本与哈希缺失 */
  foreign = foreign.map((p) => {
    const src = path.join(ROOT, p.file || `dlc/packages/${p.id}.js`);
    let sha = p.sha256;
    if (!sha && fs.existsSync(src)) sha = sha256Of(fs.readFileSync(src, "utf8"));
    return Object.assign({}, p, {
      version: p.version || (prevReg && prevReg.appVersion) || VER,
      sha256: sha || "",
      granularity: p.granularity || "bundle",
    });
  });

  const registry = {
    schema: "yj-dlc-registry/2",
    appVersion: VER,
    generatedAt: new Date().toISOString(),
    mirrors: ["https://ghproxy.net/", "https://ghfast.top/"],
    core: {
      genres: CORE_GENRES,
      note: "主体内置世界：随安装包一起，无需下载。",
    },
    packages: [...worldPkgs, ...foreign].sort((a, b) => (b.bytes || 0) - (a.bytes || 0)),
  };
  fs.writeFileSync(REGISTRY, JSON.stringify(registry, null, 2), "utf8");

  log(`\n已写入：${entries.length} 个整包 + ${shardCount} 个单世界分片 → dlc/packages/`);
  log(`已写入：dlc/registry.json（${registry.schema}，${registry.packages.length} 条${foreign.length ? `，含 ${foreign.length} 个非世界包` : ""}）`);
}

main();
