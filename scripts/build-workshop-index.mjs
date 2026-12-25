#!/usr/bin/env node
/* 云境 · 工坊总清单生成器（DOC2 §4）
 *
 * 把两套存量清单归并为一份「工坊/index.json」（schema yj-workshop-index/1）：
 *   · dlc/registry.json（/1 或 /2）→ 同人世界 / DLC / 扩展包，含整包与单世界分片
 *   · community/works/catalog.json → 玩家分享，kind 旧值别名映射后分入 7 个二级类
 *
 * 单一写入点规约：玩家作品实体只写 community/works/，本脚本只读不写作品，
 * 只生成 工坊/index.json，避免「工坊/玩家分享/」与底仓双写漂移。
 *
 * 用法：
 *   node scripts/build-workshop-index.mjs          # 生成 工坊/index.json
 *   node scripts/build-workshop-index.mjs --check  # 只校验是否与磁盘一致
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REGISTRY = path.join(ROOT, "dlc", "registry.json");
const CATALOG = path.join(ROOT, "community", "works", "catalog.json");
const OUT = path.join(ROOT, "工坊", "index.json");
const CHECK = process.argv.includes("--check");

const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const sha256File = (p) => "sha256:" + crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const normalizeSha = (s) => {
  const v = String(s || "").trim();
  return v ? (v.startsWith("sha256:") ? v : "sha256:" + v) : "";
};

/* kind 枚举与旧值别名（DOC1 §2.3，读取层兼容，不改存量数据） */
const KIND_ALIAS = { plugin: "assistant", dlc: "worldbook" };
const KINDS = ["map", "save", "character", "worldbook", "preset", "regex", "assistant"];
const SUB_OF_KIND = {
  map: "地图", save: "存档", character: "角色", worldbook: "世界书",
  preset: "预设", regex: "正则", assistant: "辅助器"
};
function normalizeKind(raw) {
  const k = String(raw || "").trim().toLowerCase();
  const mapped = KIND_ALIAS[k] || k;
  return KINDS.includes(mapped) ? mapped : "assistant";
}

const reg = readJson(REGISTRY);
const cat = readJson(CATALOG);
const appVersion = readJson(path.join(ROOT, "package.json")).version;
const mirrors = reg.mirrors && reg.mirrors.length
  ? reg.mirrors : ["https://ghproxy.net/", "https://ghfast.top/"];
const items = [];

/* ---------- 1. 官方注册表 → 同人世界 / DLC ---------- */
for (const p of reg.packages || []) {
  const isCanon = String(p.id).startsWith("canon-");
  const category = isCanon ? "同人世界" : "DLC / 扩展包";
  const subCategory = (p.worlds || []).length ? "世界" : "扩展包";
  const fileOf = p.file || `dlc/packages/${p.id}.js`;
  const abs = path.join(ROOT, fileOf);
  let sha = normalizeSha(p.sha256);
  let bytes = Number(p.bytes) || 0;
  if (!sha && fs.existsSync(abs)) sha = sha256File(abs);
  if (!bytes && fs.existsSync(abs)) bytes = fs.statSync(abs).size;
  items.push({
    id: p.id,
    category,
    subCategory,
    name: p.name || p.id,
    author: "云境官方",
    version: p.version || reg.appVersion || appVersion,
    kind: p.kind === "writing" ? "dlc" : (p.kind || "world"),
    bytes,
    sha256: sha || "",
    file: fileOf,
    granularity: "bundle",
    genres: p.genres || [],
    source: "registry",
    createdAt: reg.generatedAt || ""
  });
  /* 单世界分片（registry/2；/1 无 file 时自动跳过） */
  for (const w of p.worlds || []) {
    if (!w.file) continue;
    const wAbs = path.join(ROOT, w.file);
    items.push({
      id: `${p.id}@${w.g}`,
      category,
      subCategory: "世界",
      name: w.n || w.g,
      desc: w.d || "",
      author: "云境官方",
      version: w.version || p.version || reg.appVersion || appVersion,
      kind: "world",
      bytes: Number(w.bytes) || (fs.existsSync(wAbs) ? fs.statSync(wAbs).size : 0),
      sha256: normalizeSha(w.sha256) || (fs.existsSync(wAbs) ? sha256File(wAbs) : ""),
      file: w.file,
      granularity: "single-world",
      genres: [w.g],
      source: "registry",
      createdAt: reg.generatedAt || ""
    });
  }
}

/* ---------- 2. 玩家作品清单 → 玩家分享（7 个二级类） ---------- */
for (const it of cat.items || []) {
  const kind = normalizeKind(it.kind);
  const fileOf = it.package || it.file || "";
  const abs = fileOf ? path.join(ROOT, fileOf) : null;
  let sha = normalizeSha(it.hash);
  let bytes = Number(it.size) || 0;
  if ((!sha || !bytes) && abs && fs.existsSync(abs)) {
    if (!sha) sha = sha256File(abs);
    if (!bytes) bytes = fs.statSync(abs).size;
  }
  items.push({
    id: `work@${it.slug}`,
    category: "玩家分享",
    subCategory: SUB_OF_KIND[kind],
    name: it.title || it.slug,
    author: it.author || "匿名玩家",
    version: it.version || appVersion,
    kind,
    bytes,
    sha256: sha,
    file: fileOf,
    granularity: "bundle",
    genres: [],
    source: "catalog",
    createdAt: it.createdAt || "",
    readme: it.readme || ""
  });
}

const manifest = {
  schema: "yj-workshop-index/1",
  generatedAt: new Date().toISOString(),
  appVersion,
  mirrors,
  categories: ["同人世界", "DLC / 扩展包", "插件", "玩家分享"],
  subCategories: SUB_OF_KIND,
  note: "工坊总清单：官方内容映射 dlc/，玩家作品实体唯一底仓为 community/works/；下载走镜像 + Range 断点续传 + SHA-256 校验。",
  items
};
const text = JSON.stringify(manifest, null, 2) + "\n";

if (CHECK) {
  /* generatedAt 是每次生成的时间戳，不参与内容一致性比对 */
  const norm = (o) => {
    const c = JSON.parse(JSON.stringify(o));
    delete c.generatedAt;
    return JSON.stringify(c, null, 2);
  };
  let diskObj = null;
  try { diskObj = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) {}
  if (!diskObj || norm(diskObj) !== norm(manifest)) {
    console.error("✗ 工坊/index.json 与 dlc/registry.json / community/works/catalog.json 不一致。");
    console.error("  你在 PR 中改动了作品或清单，但忘了一起刷新工坊总索引。");
    console.error("  修复命令：npm run build:workshop-index  （或 node scripts/build-workshop-index.mjs）");
    console.error("  修复后把重新生成的 工坊/index.json 一并提交，再重跑 CI。");
    console.error("  注：generatedAt 时间戳已忽略，无需手工对齐。");
    process.exit(1);
  }
  console.log(`✓ 工坊/index.json 与源清单一致（${items.length} 条）`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, text, "utf8");
const hash = crypto.createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
const byCat = {};
for (const it of items) byCat[it.category] = (byCat[it.category] || 0) + 1;
console.log(`[workshop-index] yj-workshop-index/1 · v${appVersion} · ${items.length} 条`);
console.log(`  分类：${Object.entries(byCat).map(([k, v]) => `${k} ${v}`).join(" ｜ ")}`);
console.log(`  单世界分片：${items.filter((i) => i.granularity === "single-world").length} 条`);
console.log(`  输出：${path.relative(ROOT, OUT)}`);
console.log(`  sha256:${hash}`);
