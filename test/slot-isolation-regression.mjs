/**
 * 云境 · 多存档槽跨槽隔离专项回归（v7.8.9 补 v4.07.2 遗留未闭环项）
 * ------------------------------------------------------------------
 * 背景：slot-registry.js 头部标注「多存档槽隔离从未跨槽验证」是 v4.07.2 遗留未闭环项。
 * 本测试在 Node 沙箱里 mock localStorage 与全局对象，真加载 js/slot-registry.js，
 * 逐条验证：键名格式 / 主档裸键 / 副档隔离 / 枚举 / 清档不串味 / 旧键归属 / 旧键迁移 / 子串防误伤。
 * 运行：node test/slot-isolation-regression.mjs
 * 零外部依赖（不用 playwright，纯逻辑层）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.error("  ✗ " + msg); } };

/* ---------------- mock localStorage ---------------- */
function makeStorage() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key(i) { return [...m.keys()][i] ?? null; },
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); },
    clear() { m.clear(); },
    _map: m
  };
}

/* ---------------- 在沙箱中加载 slot-registry ---------------- */
function loadRegistry(storage, { genre = "free", slotId = "main" } = {}) {
  const win = {
    localStorage: storage,
    location: { search: "" },
    URLSearchParams,
    storyFramework: { slotId, config: { genreKey: genre } },
    console: { warn() {} },
    WorldExt: { genre }
  };
  const src = fs.readFileSync(path.join(ROOT, "js/slot-registry.js"), "utf8");
  // 浏览器里 localStorage 是全局裸变量；沙箱里必须作为独立形参注入（挂 window 上不够）
  new Function("window", "globalThis", "localStorage", src)(win, win, storage);
  return win;
}

console.log("=== 云境 · 多存档槽跨槽隔离专项回归 ===\n");

/* ---------- 1. 键名格式：六种分隔符形态 ---------- */
console.log("### 1. 键名格式（A~F 六种分隔符）");
{
  const w = loadRegistry(makeStorage(), { genre: "free", slotId: "sA1" });
  const R = w.SlotRegistry;
  ok(R.suffix("main") === "", "主档 suffix 为空（裸键零迁移）");
  ok(R.suffix("sA1") === "~sA1", "副档 suffix 为 ~slotId");
  const keys = R.keysOf("sA1", "free");
  const has = (re) => keys.some(k => re.test(k));
  ok(has(/^storySave_free~sA1$/), "A 类：storySave_free~sA1（后缀结尾）");
  ok(has(/^yunjingBeasts~sA1$/), "B 类：yunjingBeasts~sA1（末尾槽位）");
  ok(has(/^yunjingWorldRuntime~sA1~free$/), "C 类：槽位在中间 ~sA1~free");
  ok(has(/^yunjingCanonLedger:sA1:free$/), "D 类：冒号分隔 :sA1:");
  ok(has(/^yunjing\.clock\.sA1~free$/), "E 类：点号分隔 .sA1~");
  ok(has(/^worldLegacyGranted~sA1$/), "F 类：worldLegacyGranted~sA1");
  ok(!keys.some(k => k.includes("undefined")), "无 undefined 键名（脏值守卫）");
}

/* ---------- 2. 主档裸键 / 副档隔离 ---------- */
console.log("\n### 2. 主档裸键 vs 副档隔离");
{
  const w = loadRegistry(makeStorage(), { genre: "free", slotId: "sB2" });
  const R = w.SlotRegistry;
  const mainKeys = R.keysOf("main", "free");
  ok(mainKeys.includes("storySave_free"), "主档 storySave_free 为裸键");
  ok(!mainKeys.some(k => k.includes("~main") && k.startsWith("storySave_")), "主档 storySave 不带 ~main 后缀");
  const subKeys = R.keysOf("sB2", "free");
  ok(subKeys.includes("storySave_free~sB2"), "副档 storySave_free~sB2 带后缀");
  ok(!subKeys.includes("storySave_free"), "副档键集不含主档裸键");
}

/* ---------- 3. purge 只删目标槽、不串味 ---------- */
console.log("\n### 3. purge 清档不串味");
{
  const st = makeStorage();
  // 预置两槽 + 主档的代表键
  st.setItem("storySave_free~sA1", "A槽存档");
  st.setItem("yunjingBeasts~sA1", "A槽灵宠");
  st.setItem("yunjingCanonLedger:sA1:free", "A槽正典");
  st.setItem("storySave_free~sB2", "B槽存档");
  st.setItem("yunjingBeasts~sB2", "B槽灵宠");
  st.setItem("storySave_free", "主档存档");
  st.setItem("storySave_free~sA1.bak", "A槽备份");
  const w = loadRegistry(st, { genre: "free", slotId: "sA1" });
  const removed = w.SlotRegistry.purge("sA1", { genre: "free" });
  ok(removed.length > 0, "purge 返回删除清单（" + removed.length + " 项）");
  ok(st.getItem("storySave_free~sA1") === null, "A槽主键已删");
  ok(st.getItem("storySave_free~sA1.bak") === null, "A槽 .bak 变体已删");
  ok(st.getItem("storySave_free~sB2") === "B槽存档", "B槽存档完好（不串味）");
  ok(st.getItem("yunjingBeasts~sB2") === "B槽灵宠", "B槽灵宠完好（不串味）");
  ok(st.getItem("storySave_free") === "主档存档", "主档存档完好（不串味）");
}

/* ---------- 4. free / freeworld 子串防误伤（v4.10.0 F1 回归） ---------- */
console.log("\n### 4. free/freeworld 子串防误伤");
{
  const st = makeStorage();
  st.setItem("storySave_free~sA1", "free存档");
  st.setItem("storySave_freeworld~sA1", "freeworld存档");
  const w = loadRegistry(st, { genre: "free", slotId: "sA1" });
  w.SlotRegistry.purge("sA1", { genre: "free" });
  ok(st.getItem("storySave_free~sA1") === null, "free 槽已删");
  ok(st.getItem("storySave_freeworld~sA1") === "freeworld存档", "freeworld 数据未被误删（子串守卫）");
}

/* ---------- 5. claimLegacy 旧键归属：主档数据绝不被副档销毁（D4 回归） ---------- */
console.log("\n### 5. claimLegacy 主档数据保护");
{
  const st = makeStorage();
  st.setItem("imm_free", "主档imm数据");
  st.setItem("storySave_free", "主档存档"); // 标记主档有活数据
  const w = loadRegistry(st, { genre: "free", slotId: "sB2" });
  const key = w.SlotRegistry.claimLegacy("imm_free", "free");
  ok(key === "imm_free~sB2", "副档拿到隔离键名 imm_free~sB2");
  ok(st.getItem("imm_free") === "主档imm数据", "主档裸键未被删除（D4 事故守卫）");
  ok(st.getItem("imm_free~sB2") === null, "副档未窃取主档数据（归属=main）");
}
{
  const st = makeStorage();
  st.setItem("imm_free", "孤儿数据");
  // 无 storySave_free → 主档无活数据 → 判为孤儿
  const w = loadRegistry(st, { genre: "free", slotId: "sC3" });
  const key = w.SlotRegistry.claimLegacy("imm_free", "free");
  ok(key === "imm_free~sC3", "孤儿旧键归到当前副档 sC3");
  ok(st.getItem("imm_free~sC3") === "孤儿数据", "孤儿数据已迁移到副档键");
  ok(st.getItem("imm_free") === null, "裸键认领后已移除（一次性归属）");
}

/* ---------- 6. scoped 旧键迁移 ---------- */
console.log("\n### 6. scoped 无隔离模块补隔离");
{
  const st = makeStorage();
  st.setItem("gl_free", "旧共享数据");
  const w = loadRegistry(st, { genre: "free", slotId: "sD4" });
  const key = w.SlotRegistry.scoped("gl_", "free");
  ok(key === "gl_free~sD4", "scoped 返回隔离键 gl_free~sD4");
  ok(st.getItem("gl_free~sD4") === "旧共享数据", "旧数据已迁移到隔离键");
  ok(st.getItem("gl_free") === null, "无主档活数据时裸键已移除");
}
{
  const st = makeStorage();
  st.setItem("gl_free", "主档数据");
  st.setItem("storySave_free", "主档存档");
  const w = loadRegistry(st, { genre: "free", slotId: "sD4" });
  w.SlotRegistry.scoped("gl_", "free");
  ok(st.getItem("gl_free") === "主档数据", "主档有活数据时裸键保留");
}

/* ---------- 7. scanKeysOf 槽位令牌尾界符（sA1 不命中 sA10） ---------- */
console.log("\n### 7. 槽位令牌前缀守卫（sA1 ≠ sA10）");
{
  const st = makeStorage();
  st.setItem("storySave_free~sA1", "sA1");
  st.setItem("storySave_free~sA10", "sA10");
  const w = loadRegistry(st, { genre: "free", slotId: "sA1" });
  const scanned = w.SlotRegistry.scanKeysOf("sA1", "free");
  ok(scanned.includes("storySave_free~sA1"), "扫到 sA1 自身键");
  ok(!scanned.includes("storySave_free~sA10"), "未把 sA10 误扫为 sA1（尾界符守卫）");
}

console.log("\n=== 汇总: " + pass + " 通过 / " + fail + " 失败 ===");
if (fail > 0) process.exit(1);
