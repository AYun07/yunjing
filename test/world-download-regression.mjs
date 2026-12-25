#!/usr/bin/env node
/* 云境 · 大世界下载回归（DOC3 §4.4 真值表 + 分片/整包混装与升级）
 *
 * 覆盖：
 *   1. registry/2 静态完整性（version/sha256/bytes/granularity + 整包/分片文件哈希逐一对账）
 *   2. DOC3 §4.4 五条真值表（douluodalu ∈ canon-01）
 *   3. 分片与整包混装去重、单世界/整包卸载影响、高版本取准
 *   4. sha256 校验失败立刻换通道（镜像缓存旧版不污染缓存/索引）
 *   5. registry/1 向后兼容（无分片时退回整包，fallback=true）
 *   6. UI 入口契约（大类下载全部 / 单世界单独下载 / 失败重试）
 *
 * 做法：在 Node vm 里加载真实 js/dlc-registry.js，灌入可控的 localStorage /
 * Cache Storage / fetch（从磁盘真实文件提供字节），让被测代码就是浏览器跑的那份。
 *
 * 用法：node test/world-download-regression.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REGISTRY_PATH = path.join(ROOT, "dlc", "registry.json");
const RUNTIME_PATH = path.join(ROOT, "js", "dlc-registry.js");
const UI_PATH = path.join(ROOT, "js", "dlc-content-ui.js");

const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
const runtimeSrc = fs.readFileSync(RUNTIME_PATH, "utf8");

let passed = 0, failed = 0;
function ok(label, cond, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.error(`  ✗ ${label}${detail ? " —— " + detail : ""}`); }
}
function eq(a, b) { return a === b; }
function sha256Of(text) {
  return "sha256:" + crypto.createHash("sha256").update(Buffer.from(String(text), "utf8")).digest("hex");
}
function pkgOf(genre) {
  return (registry.packages || []).find((p) => (p.worlds || []).some((w) => w.g === genre));
}
function worldOf(genre) {
  const p = pkgOf(genre);
  return p ? p.worlds.find((w) => w.g === genre) : null;
}
function relOf(url) {
  if (String(url).startsWith("dlc/")) return String(url);
  const m = String(url).match(/(?:\/main\/|@main\/)(.+)$/);
  return m ? m[1] : null;
}

/* ---------- 可控浏览器沙箱 ---------- */
function makeEnv(regData, opts = {}) {
  const state = {
    store: new Map(),
    cache: new Map(),
    injected: [],
    fetchLog: [],
  };
  const env = {
    console: { log() {}, warn() {}, error() {} },
    TextEncoder: globalThis.TextEncoder,
    AbortController: globalThis.AbortController,
    setTimeout, clearTimeout,
    Response: globalThis.Response,
    localStorage: {
      getItem: (k) => (state.store.has(k) ? state.store.get(k) : null),
      setItem: (k, v) => state.store.set(k, String(v)),
      removeItem: (k) => state.store.delete(k)
    },
    caches: {
      open: async () => ({
        put: async (url, res) => { state.cache.set(url, await res.text()); },
        match: async (url) => (state.cache.has(url) ? new Response(state.cache.get(url)) : undefined),
        delete: async (url) => state.cache.delete(url)
      })
    },
    document: {
      head: { appendChild: (s) => state.injected.push(s.textContent) },
      documentElement: null,
      createElement: () => ({ setAttribute() {}, textContent: "" })
    },
    fetch: async (url) => {
      state.fetchLog.push(url);
      const rel = relOf(url);
      if (!rel) return { ok: false, status: 404, text: async () => "" };
      let text;
      if (rel === "dlc/registry.json") text = JSON.stringify(regData);
      else {
        const abs = path.join(ROOT, rel);
        if (!fs.existsSync(abs)) return { ok: false, status: 404, text: async () => "" };
        text = fs.readFileSync(abs, "utf8");
      }
      if (opts.tamper && opts.tamper(url, rel)) text = opts.tamper(url, rel);
      return { ok: true, status: 200, text: async () => text };
    }
  };
  env.window = env;
  env.globalThis = env;
  vm.createContext(env);
  vm.runInContext(runtimeSrc, env, { filename: "js/dlc-registry.js" });
  if (opts.channels) env.window.YJ_DLC_CHANNELS = opts.channels;
  return { env, state, D: env.window.DLCR };
}

function seedBundle(state, pkgId, genres) {
  state.store.set("yunjing.dlcInstalled", JSON.stringify({
    [pkgId]: { version: registry.appVersion, bytes: 1, at: Date.now(), genres, file: `dlc/packages/${pkgId}.js`, channel: "测试预置" }
  }));
}
function seedWorld(state, genre, pkgId, version) {
  const obj = JSON.parse(state.store.get("yunjing.dlcWorldInstalled") || "{}");
  obj[genre] = { pkgId, version, bytes: 1, at: Date.now(), file: `dlc/packages/${pkgId}/${genre}.js`, channel: "测试预置" };
  state.store.set("yunjing.dlcWorldInstalled", JSON.stringify(obj));
}

console.log("===== 云境 · 大世界下载回归（DOC3）=====\n");

/* ---------- 1. registry/2 静态完整性 ---------- */
console.log("[1] registry/2 清单与磁盘文件对账");
{
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  ok("schema 已升级为 yj-dlc-registry/2", registry.schema === "yj-dlc-registry/2");
  ok("appVersion 与 package.json 同源", registry.appVersion === pkg.version, `${registry.appVersion} vs ${pkg.version}`);
  ok("mirrors 含 ghproxy.net / ghfast.top", (registry.mirrors || []).join(",").includes("ghproxy.net") && (registry.mirrors || []).join(",").includes("ghfast.top"));

  let bundleOk = 0, shardOk = 0, shardCount = 0;
  for (const p of registry.packages || []) {
    const buf = fs.readFileSync(path.join(ROOT, p.file));
    if (p.version && p.sha256 === sha256Of(buf) && p.bytes === buf.length && p.granularity === "bundle") bundleOk++;
    else console.error(`    整包异常：${p.id}`);
    for (const w of p.worlds || []) {
      if (!w.file) continue;
      shardCount++;
      const sbuf = fs.readFileSync(path.join(ROOT, w.file));
      if (w.version && w.sha256 === sha256Of(sbuf) && w.bytes === sbuf.length) shardOk++;
      else console.error(`    分片异常：${w.g}`);
    }
  }
  ok(`全部 ${(registry.packages || []).length} 个整包 version/sha256/bytes/granularity 与磁盘一致`, bundleOk === (registry.packages || []).length);
  ok(`全部 ${shardCount} 个单世界分片 version/sha256/bytes 与磁盘一致`, shardOk === shardCount && shardCount >= 30);
  const c1 = pkgOf("douluodalu"), w = worldOf("douluodalu");
  ok("单世界分片显著小于整包（真省流量）", w.bytes < c1.bytes / 4, `${w.bytes} vs ${c1.bytes}`);
}

/* ---------- 2. DOC3 §4.4 真值表 ---------- */
console.log("\n[2] DOC3 §4.4 状态真值表（douluodalu ∈ canon-01）");
const GENRE = "douluodalu";
const PKG = "canon-01";
const ALL12 = pkgOf(GENRE).genres;
{
  /* 行 1：整包已装 / 无单世界 → 可玩（来源整包），其余 11 界也可玩 */
  const { state, D } = makeEnv(registry);
  seedBundle(state, PKG, ALL12);
  ok("行1 整包已装+无分片：douluodalu 可玩", D.isWorldInstalled(GENRE) && D.worldSources(GENRE).bundle && !D.worldSources(GENRE).shard);
  ok("行1 其余 11 界同样可玩", ALL12.filter((g) => g !== GENRE).every((g) => D.isWorldInstalled(g)));

  /* 行 2：整包已装 + 单世界已装（分片高版本）→ 去重为 1，展示双来源 */
  const v2 = JSON.parse(JSON.stringify(registry));
  v2.packages.find((p) => p.id === PKG).worlds.find((w) => w.g === GENRE).version = "7.8.9";
  const env2 = makeEnv(v2);
  seedBundle(env2.state, PKG, ALL12);
  await env2.D.installWorld(GENRE);
  ok("行2 整包+分片并存：可玩且展示双来源", env2.D.isWorldInstalled(GENRE) && env2.D.worldSources(GENRE).dual);
  ok("行2 可用性去重为 1", env2.D.installedGenres().filter((g) => g === GENRE).length === 1 &&
    env2.D.availableGenres().filter((g) => g === GENRE).length === 1);

  /* 行 3：整包未装 + 单世界已装 → 仅该界可玩，其余 11 界不可玩，且只下了分片 */
  const env3 = makeEnv(registry);
  await env3.D.installWorld(GENRE);
  const src3 = env3.D.worldSources(GENRE);
  ok("行3 仅单世界分片：douluodalu 可玩", env3.D.isWorldInstalled(GENRE) && !!src3.shard && !src3.bundle);
  ok("行3 其余 11 界不可玩", ALL12.filter((g) => g !== GENRE).every((g) => !env3.D.isWorldInstalled(g)));
  ok("行3 只下载了分片，未下载整包（真省流量）",
    env3.state.fetchLog.some((u) => u.endsWith(`/canon-01/${GENRE}.js`)) &&
    !env3.state.fetchLog.some((u) => u.endsWith("/canon-01.js")));

  /* 行 4：都未装 → 全部不可玩 */
  const env4 = makeEnv(registry);
  ok("行4 都未装：全部不可玩", ALL12.every((g) => !env4.D.isWorldInstalled(g)));

  /* 行 5：卸载整包 + 单世界已装 → douluodalu 仍可玩（保留分片） */
  const env5 = makeEnv(v2);
  seedBundle(env5.state, PKG, ALL12);
  await env5.D.installWorld(GENRE);
  await env5.D.uninstall(PKG);
  ok("行5 卸载整包后单世界仍可玩（保留分片）",
    env5.D.isWorldInstalled(GENRE) && !env5.D.isInstalled(PKG) &&
    ALL12.filter((g) => g !== GENRE).every((g) => !env5.D.isWorldInstalled(g)));
  ok("行5 卸载整包不误删世界级索引", !!env5.D.worldInstalledList()[GENRE]);

  /* 单世界卸载影响：双来源时卸单世界 → 仍随整包安装 */
  const env6 = makeEnv(v2);
  seedBundle(env6.state, PKG, ALL12);
  await env6.D.installWorld(GENRE);
  const r6 = await env6.D.uninstallWorld(GENRE);
  ok("单世界卸载影响：整包仍含该界则仍可玩并提示", r6.removed && r6.stillFromBundle && env6.D.isWorldInstalled(GENRE));
}

/* ---------- 3. 分片/整包混装去重与高版本升级 ---------- */
console.log("\n[3] 混装去重与高版本升级规则");
{
  /* 先单下、后整包 */
  const env = makeEnv(registry);
  await env.D.installWorld(GENRE);
  await env.D.install(PKG);
  const avail = env.D.availableGenres();
  ok("先单下后整包：availableGenres 无重复", avail.filter((g) => g === GENRE).length === 1);
  ok("先单下后整包：整包其余 11 界补齐", ALL12.every((g) => env.D.isWorldInstalled(g)));

  /* 分片版本高于整包 → 取高版本（installWorld 重新注入分片） */
  const vUp = JSON.parse(JSON.stringify(registry));
  const wp = vUp.packages.find((p) => p.id === PKG);
  wp.version = "7.8.8";
  wp.worlds.find((w) => w.g === GENRE).version = "7.8.9";
  const envUp = makeEnv(vUp);
  await envUp.D.install(PKG);
  const injectedBefore = envUp.state.injected.length;
  await envUp.D.installWorld(GENRE);
  const shardCode = fs.readFileSync(path.join(ROOT, worldOf(GENRE).file), "utf8");
  ok("分片版本高于整包：下载并注入高版本分片",
    envUp.state.injected.length > injectedBefore &&
    envUp.state.injected[envUp.state.injected.length - 1] === shardCode &&
    envUp.D.worldSources(GENRE).highestVersion === "7.8.9");

  /* 先单下高版本分片、后装旧整包 → reconcile 重新注入高版本分片 */
  const envUp2 = makeEnv(vUp);
  await envUp2.D.installWorld(GENRE);
  await envUp2.D.install(PKG);
  ok("先单下高版本后装旧整包：末尾注入的仍是高版本分片",
    envUp2.state.injected[envUp2.state.injected.length - 1] === shardCode);

  /* 整包版本不低于分片 → installWorld 不重复下载 */
  const envSame = makeEnv(registry);
  await envSame.D.install(PKG);
  const before = envSame.state.fetchLog.length;
  const rs = await envSame.D.installWorld(GENRE);
  ok("整包版本不低于分片：不重复下载分片", rs.reused && rs.source === "bundle" && envSame.state.fetchLog.length === before);
}

/* ---------- 4. sha256 校验失败立刻换通道 ---------- */
console.log("\n[4] SHA-256 校验与多通道回退");
{
  const shardCode = fs.readFileSync(path.join(ROOT, worldOf(GENRE).file), "utf8");
  const env = makeEnv(registry, {
    channels: ["本机同源", "ghproxy.net"],
    tamper: (url, rel) => rel === worldOf(GENRE).file && !url.startsWith("https://")
      ? shardCode.replace("/* 云境", "/* 被篡改") : false
  });
  const res = await env.D.installWorld(GENRE);
  ok("同源通道 SHA-256 失败后换 ghproxy.net 成功",
    !res.reused && res.channel === "ghproxy.net" && env.D.isWorldInstalled(GENRE));
  ok("被篡改内容未注入、未写入缓存",
    env.state.injected.every((c) => c === shardCode) &&
    env.state.cache.get(`https://yj.local/dlc/${PKG}/${GENRE}.js`) === shardCode);
}

/* ---------- 5. registry/1 向后兼容 ---------- */
console.log("\n[5] registry/1 向后兼容（方案 A 兜底）");
{
  const v1 = JSON.parse(JSON.stringify(registry));
  v1.schema = "yj-dlc-registry/1";
  delete v1.mirrors;
  for (const p of v1.packages) {
    delete p.version; delete p.sha256; delete p.granularity;
    for (const w of p.worlds || []) {
      delete w.version; delete w.sha256; delete w.bytes; delete w.file;
    }
  }
  const env = makeEnv(v1);
  const r = await env.D.installWorld(GENRE);
  ok("/1 无分片时退回整包安装且标记 fallback=true", r.fallback === true && r.source === "bundle");
  ok("/1 兜底后 isWorldInstalled 为真", env.D.isWorldInstalled(GENRE));
  ok("/1 安装包级索引仍正常写入", env.D.isInstalled(PKG));
}

/* ---------- 6. UI 入口契约 ---------- */
console.log("\n[6] UI 入口契约（js/dlc-content-ui.js）");
{
  const ui = fs.readFileSync(UI_PATH, "utf8");
  for (const token of ["download-category", "install-world", "uninstall-world", "retry-failed",
    "doDownloadCategory", "doInstallWorld", "doUninstallWorld", "doRetryFailed"]) {
    ok(`包含 ${token}`, ui.includes(token));
  }
}

/* ---------- 7. Range 断点续传（206 分片 / 中断恢复 / 200 回退 / 校验隔离） ---------- */
console.log("\n[7] Range 分片断点续传与缓存隔离");
{
  /* 可控 Range 沙箱：主缓存与分片暂存仓物理隔离，支持逐片失败一次后恢复 */
  function makeRangeEnv(opts = {}) {
    const state = {
      store: new Map(), caches: new Map(), injected: [], fetchLog: [], rangeLog: [],
      failActive: opts.failAtChunk != null
    };
    const openNamed = async (name) => {
      if (!state.caches.has(name)) state.caches.set(name, new Map());
      const box = state.caches.get(name);
      return {
        put: async (url, res) => { box.set(url, await res.arrayBuffer()); },
        match: async (url) => (box.has(url) ? new Response(box.get(url)) : undefined),
        delete: async (url) => box.delete(typeof url === "string" ? url : url.url),
        keys: async () => Array.from(box.keys()).map((url) => ({ url }))
      };
    };
    const env = {
      console: { log() {}, warn() {}, error() {} },
      TextEncoder: globalThis.TextEncoder, TextDecoder: globalThis.TextDecoder,
      AbortController: globalThis.AbortController,
      setTimeout, clearTimeout,
      Response: globalThis.Response,
      localStorage: {
        getItem: (k) => (state.store.has(k) ? state.store.get(k) : null),
        setItem: (k, v) => state.store.set(k, String(v)),
        removeItem: (k) => state.store.delete(k)
      },
      caches: { open: openNamed },
      document: {
        head: { appendChild: (s) => state.injected.push(s.textContent) },
        documentElement: null,
        createElement: () => ({ setAttribute() {}, textContent: "" })
      },
      fetch: async (url, init = {}) => {
        state.fetchLog.push(url);
        const rel = relOf(url);
        if (!rel) return { ok: false, status: 404, text: async () => "" };
        const buf = rel === "dlc/registry.json"
          ? Buffer.from(JSON.stringify(opts.regData || registry), "utf8")
          : fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel)) : null;
        if (!buf) return { ok: false, status: 404, text: async () => "" };
        const range = init.headers && init.headers.Range;
        if (!range || opts.ignoreRange) {
          return { ok: true, status: 200, arrayBuffer: async () => buf, text: async () => buf.toString("utf8") };
        }
        const m = String(range).match(/^bytes=(\d+)-(\d+)$/);
        if (!m) return { ok: false, status: 400 };
        const start = Number(m[1]), end = Math.min(Number(m[2]), buf.length - 1);
        state.rangeLog.push({ url, start, end });
        /* 可控中断：所有通道在指定分片之后失败，逼出"保留断点 → 下次调用从断点续传" */
        if (state.failActive && start >= opts.failAtChunk * CHUNK) {
          return { ok: false, status: 503 };
        }
        let slice = buf.subarray(start, end + 1);
        if (opts.tamperChunk != null && start === opts.tamperChunk * CHUNK && !url.startsWith("https://")) {
          const bad = Buffer.from(slice);
          bad[0] = bad[0] ^ 0xff;
          slice = bad;
        }
        return { ok: true, status: 206, arrayBuffer: async () => slice };
      }
    };
    env.window = env; env.globalThis = env;
    vm.createContext(env);
    vm.runInContext(runtimeSrc, env, { filename: "js/dlc-registry.js" });
    return { env, state, D: env.window.DLCR };
  }
  const CHUNK = 256 * 1024;
  const shardFile = worldOf(GENRE).file;
  const shardCode = fs.readFileSync(path.join(ROOT, shardFile), "utf8");

  /* ① 正常 206 分片下载 → 合并文本与整文件逐字节一致，最终缓存写入、暂存清空 */
  {
    const e = makeRangeEnv();
    const r = await e.D.installWorld(GENRE);
    const finalCache = e.state.caches.get("yj-dlc-v1") || new Map();
    const partsCache = e.state.caches.get("yj-dlc-parts-v1") || new Map();
    ok("206 分片合并后注入正文与磁盘完全一致", e.state.injected[e.state.injected.length - 1] === shardCode);
    ok("206 分片数等于 ceil(bytes/256KB)", e.state.rangeLog.length === Math.ceil(worldOf(GENRE).bytes / CHUNK));
    ok("最终缓存写入正确、暂存仓已清空", finalCache.size === 1 && partsCache.size === 0);
    ok("安装索引正确写入", r && !r.reused && e.D.isWorldInstalled(GENRE));
  }

  /* ② 中途失败一次 → 重试从断点继续（已下分片不重复请求），最终仍校验通过 */
  {
    const e = makeRangeEnv({ failAtChunk: 1 });
    let threw = false;
    try { await e.D.installWorld(GENRE); } catch (err) { threw = true; }
    const afterFirst = e.state.rangeLog.length;
    const partsCache = e.state.caches.get("yj-dlc-parts-v1") || new Map();
    ok("中断时已下分片保留在暂存仓", threw && partsCache.size >= 2 && !e.D.isWorldInstalled(GENRE));
    e.state.failActive = false;
    await e.D.installWorld(GENRE);
    const resumedStarts = e.state.rangeLog.slice(afterFirst).map((x) => x.start);
    ok("重试从断点继续，不重下已成功分片", resumedStarts[0] === CHUNK && !resumedStarts.includes(0),
      "resumedStarts=" + resumedStarts.slice(0, 3).join(","));
    ok("断点续传完成后正文一致且暂存清空",
      e.state.injected[e.state.injected.length - 1] === shardCode &&
      e.D.isWorldInstalled(GENRE) &&
      (e.state.caches.get("yj-dlc-parts-v1") || new Map()).size === 0);
  }

  /* ③ 镜像忽略 Range 返回 200 → 自动回退整包下载，仍成功安装 */
  {
    const e = makeRangeEnv({ ignoreRange: true });
    const r = await e.D.installWorld(GENRE);
    ok("镜像返回 200（忽略 Range）时回退整包成功", r && e.D.isWorldInstalled(GENRE) &&
      e.state.rangeLog.length === 0 && e.state.injected[e.state.injected.length - 1] === shardCode);
  }

  /* ④ 分片被篡改 → SHA-256 不通过，清暂存并换干净通道，坏内容不落缓存/索引 */
  {
    const e = makeRangeEnv({ tamperChunk: 0 });
    const r = await e.D.installWorld(GENRE);
    const finalCache = (e.state.caches.get("yj-dlc-v1") || new Map())
      .get(`https://yj.local/dlc/${PKG}/${GENRE}.js`);
    const partsCache = e.state.caches.get("yj-dlc-parts-v1") || new Map();
    ok("分片篡改被 SHA-256 拦截并换通道成功", r && r.channel !== "本机同源" &&
      e.D.isWorldInstalled(GENRE));
    ok("坏片不落最终缓存、暂存已清空", partsCache.size === 0 &&
      Buffer.from(finalCache).toString("utf8") === shardCode &&
      e.state.injected.every((c) => c === shardCode));
  }
}

console.log(`\n──────────────────────────────────────────────`);
console.log(`  合计 ${passed + failed} ｜ 通过 ${passed} ｜ 失败 ${failed}`);
process.exit(failed ? 1 : 0);
