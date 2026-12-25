/* 云境 · DLC 内容管理器（v7.7.1 新增；v7.8.9 升级单世界粒度与镜像校验）
 *
 * 职责：管理「世界内容 DLC」的下载、安装、启用、卸载。
 *
 * 与既有 js/dlc-manager.js 的区别（两者共存，不冲突）：
 *   · dlc-manager.js  → 管「玩家自建知识包」（数据存 localStorage，id 由玩家生成）
 *   · 本文件 dlc-registry.js → 管「官方世界内容包」（从 GitHub 仓库下载，id 来自 registry.json）
 *
 * 设计要点：
 *   1) 分发：包体放在 GitHub 仓库的 dlc/packages/ 下，走
 *      本机同源 → ghproxy.net → ghfast.top → raw → jsDelivr 多通道 + 指数退避重试，
 *      与 update-latest.json 的镜像策略统一；下载后强制 SHA-256 校验（DOC2 / DOC3）。
 *   2) 形态：整包与单世界分片都是**单个自包含 JS 文件**（世界 config + 知识库 + CSS + 元信息内联），
 *      安装 = 下载文本 → 校验 → 存 Cache Storage → 注入 <script> → 世界即刻可用。
 *      不需要解压、不需要 zip 解包器。
 *   3) 存储：Cache Storage（yj-dlc-v1）存包体原文。理由：
 *        · 容量比 localStorage 大得多（几个 MB 级的包不会撑爆 5MB 限额）
 *        · 天然可被 Service Worker 缓存，离线可用
 *        · 存的是 Response 对象，可直接取出 text() 注入
 *   4) 已装索引：包级 yunjing.dlcInstalled（现有，不变）+ 世界级 yunjing.dlcWorldInstalled（新增）。
 *      单世界下载写世界级索引；整包下载仍写包级索引；两者并存、按高版本取准（DOC3 §4.3）。
 *   5) 兼容：读取层同时兼容 yj-dlc-registry/1（无 version/sha256/分片）与 /2。
 *      旧 /1 世界无分片时，installWorld 退回整包安装（方案 A 兜底）。
 */
(function () {
  "use strict";

  var CACHE_NAME = "yj-dlc-v1";
  var PART_CACHE_NAME = "yj-dlc-parts-v1"; // 断点分片独立暂存仓：绝不污染最终缓存/已装索引
  var CHUNK_SIZE = 256 * 1024;             // 256KB/片；中文 JS 文本按字节切，最后统一 UTF-8 解码
  var LS_INSTALLED = "yunjing.dlcInstalled";        // { [pkgId]: {version, bytes, at, genres, file, channel} }
  var LS_WORLD_INSTALLED = "yunjing.dlcWorldInstalled"; // { [genre]: {pkgId, version, bytes, at, file, channel} }
  var LS_REGISTRY = "yunjing.dlcRegistry";          // 上次拉到的 registry 缓存
  var LS_REGISTRY_AT = "yunjing.dlcRegistryAt";

  /* 镜像列表与 update-latest.json 同套（DOC2 §5.1 / DOC3 §3.3） */
  var MIRRORS = ["https://ghproxy.net/", "https://ghfast.top/"];
  function rawUrl(file, tag) {
    return "https://raw.githubusercontent.com/AYun07/yunjing/" + (tag || "main") + "/" + file;
  }

  /* 通道顺序（实测得出，别随手换）：
   *   ① 本机同源 —— 随包自带文件，零延迟；弱网/离线时不至于被 raw 超时拖垮启动判定。
   *   ② ghproxy.net —— 国内直连镜像（update-latest.json 同款）
   *   ③ ghfast.top  —— 备用镜像
   *   ④ raw.githubusercontent —— 官方源兜底，无大小限制
   *   ⑤ jsDelivr —— 末位兜底。本仓库总体积超过 jsDelivr 的 50MB 限制，实测 403，
   *      保留仅为兼容既有 window.YJ_DLC_CHANNELS 配置，不指望它可用。
   * 可用 window.YJ_DLC_CHANNELS = ["本机同源", ...] 覆盖通道顺序。
   */
  var CHANNELS = [
    { name: "本机同源", build: function (file) { return file; } },
    { name: "ghproxy.net", build: function (file, tag) { return MIRRORS[0] + rawUrl(file, tag); }, crossOrigin: "anonymous" },
    { name: "ghfast.top", build: function (file, tag) { return MIRRORS[1] + rawUrl(file, tag); }, crossOrigin: "anonymous" },
    { name: "raw.githubusercontent", build: function (file, tag) { return rawUrl(file, tag); }, crossOrigin: "anonymous" },
    { name: "jsDelivr", build: function (file, tag) {
      return "https://cdn.jsdelivr.net/gh/AYun07/yunjing@" + (tag || "main") + "/" + file;
    }, crossOrigin: "anonymous" }
  ];

  function log(...a) { console.log("[dlc]", ...a); }
  function warn(...a) { console.warn("[dlc]", ...a); }

  function lsGet(k, def) {
    try {
      var v = localStorage.getItem(k);
      return v == null ? def : v;
    } catch (e) { return def; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); return true; }
    catch (e) { warn("写入失败", k, e); return false; }
  }
  function lsDel(k) {
    try { localStorage.removeItem(k); } catch (e) {}
  }

  function readInstalled() {
    try {
      var obj = JSON.parse(lsGet(LS_INSTALLED, "{}"));
      return (obj && typeof obj === "object") ? obj : {};
    } catch (e) { return {}; }
  }
  function writeInstalled(obj) {
    return lsSet(LS_INSTALLED, JSON.stringify(obj || {}));
  }
  function readWorldInstalled() {
    try {
      var obj = JSON.parse(lsGet(LS_WORLD_INSTALLED, "{}"));
      return (obj && typeof obj === "object") ? obj : {};
    } catch (e) { return {}; }
  }
  function writeWorldInstalled(obj) {
    return lsSet(LS_WORLD_INSTALLED, JSON.stringify(obj || {}));
  }

  /* ---------- SHA-256 校验（纯 JS 实现，http 非安全上下文 / APK WebView 也可用） ---------- */
  /* 为什么不直接用 crypto.subtle：它在 http 非安全上下文里是 undefined，
   * 而云境的本地服务与 APK WebView 常以 http://127.0.0.1 访问；
   * 强制 SHA-256 校验不能因环境缺 API 而静默跳过。 */
  var SHA256_K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  function rotr(x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; }
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return Array.prototype.slice.call(new TextEncoder().encode(str));
    var s = unescape(encodeURIComponent(str)), out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }
  function sha256Hex(str) {
    var bytes = utf8Bytes(String(str));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255,
      (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Array(64);
    for (var off = 0; off < bytes.length; off += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = ((bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) |
          (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3]) >>> 0;
      }
      for (t = 16; t < 64; t++) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var t1 = (hh + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0;
      h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0;
      h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    return h.map(function (x) { return ("00000000" + x.toString(16)).slice(-8); }).join("");
  }
  function normalizeSha(s) { return String(s || "").replace(/^sha256:/i, "").trim().toLowerCase(); }
  function verifySha(text, expected) {
    var exp = normalizeSha(expected);
    if (!exp) return true;   // /1 旧注册表无哈希：保持向后兼容，不误拦
    return sha256Hex(text) === exp;
  }

  /* ---------- 版本比较（缺失按 appVersion / "1" 兜底） ---------- */
  function versionOf(v, reg) { return v || (reg && reg.appVersion) || "1"; }
  function verCompare(a, b) {
    var pa = String(a || "1").split(".").map(Number);
    var pb = String(b || "1").split(".").map(Number);
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = isNaN(pa[i]) ? 0 : pa[i], y = isNaN(pb[i]) ? 0 : pb[i];
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }

  /* ---------- 缓存 key（整包与分片互不冲突，DOC3 §4.3） ---------- */
  function pkgCacheUrl(pkgId) { return "https://yj.local/dlc/" + pkgId + ".js"; }
  function worldCacheUrl(pkgId, genre) { return "https://yj.local/dlc/" + pkgId + "/" + genre + ".js"; }

  /* ---------- fetch 封装：多通道 + 指数退避 + SHA-256 校验 ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function fetchText(url, opts) {
    opts = opts || {};
    var ctl = opts.timeout ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, opts.timeout) : null;
    try {
      var r = await fetch(url, {
        signal: ctl ? ctl.signal : undefined,
        mode: "cors",
        credentials: "omit",
        cache: "no-cache"
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** 断点续传：按 Range 分段拉取并逐片写入隔离暂存仓，合并后 SHA-256 校验。
   *  - 任一通道返回 200（忽略 Range）即判该通道不支持，回退整包下载；
   *  - 失败保留已下载分片，换通道/重试从断点继续；
   *  - 校验通过后写最终缓存并清空暂存；校验失败清暂存且不写缓存/索引。 */
  async function tryRangeDownload(file, channels, opts, resume, timeout, retries) {
    var total = Number(resume.total);
    var sha = normalizeSha(resume.sha256);
    var count = Math.ceil(total / CHUNK_SIZE);
    var id = partKeyId(resume.cacheKey, sha, total);
    var pc = await partCache();
    if (!pc || count < 2) return { unsupported: true };
    var meta = await readPartMeta(id);
    if (!meta || meta.sha256 !== sha || meta.total !== total || meta.count !== count) {
      await clearParts(id);
      meta = { sha256: sha, total: total, count: count, chunkSize: CHUNK_SIZE, updatedAt: Date.now() };
      await writePartMeta(id, meta);
    }
    var scanned = await scanParts(id, count, total);
    var chunks = scanned.chunks;
    var doneBytes = scanned.doneBytes;
    var lastErr = null, sawUnsupported = false, anyRangeProgress = false;

    for (var ci = 0; ci < channels.length; ci++) {
      var ch = channels[ci];
      var url = ch.build(file, opts.tag);
      for (var attempt = 0; attempt <= retries; attempt++) {
        var shaFail = false;
        while (doneBytes < total) {
          var i = -1;
          for (var k = 0; k < count; k++) { if (!chunks[k]) { i = k; break; } }
          if (i < 0) break;
          var start = i * CHUNK_SIZE;
          var end = Math.min(total - 1, start + CHUNK_SIZE - 1);
          if (opts.onProgress) opts.onProgress({
            stage: "range", channel: ch.name, url: url, attempt: attempt,
            doneBytes: doneBytes, totalBytes: total,
            chunksDone: scanned.count, chunksTotal: count, resumed: scanned.count > 0
          });
          var got = await fetchChunk(url, start, end, timeout);
          if (got.unsupported) { sawUnsupported = true; break; }
          anyRangeProgress = true;
          if (!got.chunk) { lastErr = new Error("分片 " + (i + 1) + "/" + count + " 下载失败"); break; }
          await pc.put(partIndexUrl(id, i), new Response(got.chunk, {
            headers: { "Content-Type": "application/octet-stream", "X-YJ-PART": String(i) }
          }));
          chunks[i] = got.chunk;
          doneBytes += got.chunk.length;
          scanned.count++;
          meta.updatedAt = Date.now();
          await writePartMeta(id, meta);
        }
        if (sawUnsupported) { sawUnsupported = false; break; }
        if (doneBytes >= total) {
          var text = joinChunks(chunks, total);
          if (!verifySha(text, sha)) {
            await clearParts(id);
            /* 内存中的分片同样作废，否则下一通道会继续拼出被篡改的内容 */
            chunks = new Array(count);
            doneBytes = 0;
            scanned.count = 0;
            lastErr = new Error("SHA-256 校验不通过（通道 " + ch.name + "）");
            shaFail = true;
            break;
          }
          await cachePut(resume.cacheKey, text);
          await clearParts(id);
          return { text: text, channel: ch.name, url: url, resumed: true, chunks: count };
        }
        warn("断点续传 通道 " + ch.name + " 第 " + (attempt + 1) + " 次中断：", lastErr && lastErr.message);
        if (shaFail) break;
        if (attempt < retries) await sleep(400 * Math.pow(2, attempt));
      }
    }
    if (!anyRangeProgress) return { unsupported: true };
    throw new Error("所有分发通道均失败（断点续传）：" + (lastErr && lastErr.message ? lastErr.message : "未知原因"));
  }

  /**
   * 按通道依次尝试拉文本，任一通道成功且 SHA-256 校验通过即返回。
   * @param {string} file   仓库内相对路径，如 dlc/registry.json
   * @param {object} opts   { timeout, retries, sha256, total, cacheKey, onProgress }
   */
  async function fetchViaChannels(file, opts) {
    opts = opts || {};
    var timeout = opts.timeout || 20000;
    var retries = opts.retries == null ? 2 : opts.retries;
    var lastErr = null;
    var channels = CHANNELS;
    try {
      if (window.YJ_DLC_CHANNELS && window.YJ_DLC_CHANNELS.length) {
        var wanted = window.YJ_DLC_CHANNELS;
        channels = CHANNELS.filter(function (c) { return wanted.indexOf(c.name) >= 0; });
        if (!channels.length) channels = CHANNELS;
      }
    } catch (e) {}
    var resume = opts.resume || (opts.sha256 && opts.total && opts.cacheKey
      ? { sha256: opts.sha256, total: opts.total, cacheKey: opts.cacheKey } : null);
    if (resume) {
      var rr = await tryRangeDownload(file, channels, opts, resume, timeout, retries);
      if (rr && rr.text) return rr;
      /* 仅当所有通道都不支持 Range 时才回退整包下载；否则让错误直接冒泡，避免绕过校验 */
      if (rr && !rr.unsupported) throw rr;
    }
    for (var ci = 0; ci < channels.length; ci++) {
      var ch = channels[ci];
      var url = ch.build(file, opts.tag);
      for (var attempt = 0; attempt <= retries; attempt++) {
        try {
          if (opts.onProgress) opts.onProgress({ channel: ch.name, attempt: attempt, url: url });
          var txt = await fetchText(url, { timeout: timeout });
          if (!txt || txt.length < 8) throw new Error("内容过短");
          if (opts.sha256 && !verifySha(txt, opts.sha256)) {
            throw new Error("SHA-256 校验不通过（通道 " + ch.name + "）");
          }
          return { text: txt, channel: ch.name, url: url };
        } catch (e) {
          lastErr = e;
          var shaFail = /SHA-256/.test(e && e.message || "");
          warn("通道 " + ch.name + " 第 " + (attempt + 1) + " 次失败：", e && e.message);
          /* 镜像缓存旧版或内容被篡改时，立刻换下一通道，不浪费重试次数 */
          if (shaFail) break;
          if (attempt < retries) await sleep(400 * Math.pow(2, attempt));
        }
      }
    }
    throw new Error("所有分发通道均失败：" + (lastErr && lastErr.message ? lastErr.message : "未知原因"));
  }

  /* ---------- Cache Storage ---------- */
  function hasCache() {
    return typeof caches !== "undefined" && caches && typeof caches.open === "function";
  }
  async function openCache() {
    if (!hasCache()) throw new Error("当前环境不支持 Cache Storage");
    return caches.open(CACHE_NAME);
  }
  async function cachePut(url, text) {
    var cache = await openCache();
    var res = new Response(text, {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "X-YJ-DLC": "1"
      }
    });
    await cache.put(url, res);
  }
  async function cacheGet(url) {
    var cache = await openCache();
    var res = await cache.match(url);
    if (!res) return null;
    return await res.text();
  }
  async function cacheDelete(url) {
    var cache = await openCache();
    return await cache.delete(url);
  }

  /* ---------- 断点续传：分片暂存仓（与最终缓存隔离） ---------- */
  function partKeyId(cacheKey, sha, total) {
    var tag = String(cacheKey || "").replace(/^https:\/\/yj\.local\/dlc\//, "");
    return encodeURIComponent(tag) + "~" + normalizeSha(sha).slice(0, 16) + "~" + total + "~" + CHUNK_SIZE;
  }
  function partIndexUrl(id, i) { return "https://yj.local/dlc-parts/" + id + "/" + i + ".part"; }
  function partMetaUrl(id) { return "https://yj.local/dlc-parts/" + id + "/meta.json"; }
  async function partCache() {
    if (!hasCache()) return null;
    return caches.open(PART_CACHE_NAME);
  }
  async function readPartMeta(id) {
    var pc = await partCache();
    if (!pc) return null;
    var r = await pc.match(partMetaUrl(id));
    if (!r) return null;
    try { return JSON.parse(await r.text()); } catch (e) { return null; }
  }
  async function writePartMeta(id, meta) {
    var pc = await partCache();
    if (!pc) return;
    await pc.put(partMetaUrl(id), new Response(JSON.stringify(meta), {
      headers: { "Content-Type": "application/json; charset=utf-8", "X-YJ-PART-META": "1" }
    }));
  }
  async function clearParts(id) {
    var pc = await partCache();
    if (!pc) return;
    try {
      var keys = await pc.keys();
      var prefix = "https://yj.local/dlc-parts/" + id + "/";
      for (var i = 0; i < keys.length; i++) {
        if (String(keys[i].url).indexOf(prefix) === 0) await pc.delete(keys[i]);
      }
    } catch (e) { warn("清理分片暂存失败：", e && e.message); }
  }
  /** 读取已落盘的有效分片（按字节长度校验，坏片立即剔除）；返回 {chunks, count, doneBytes} */
  async function scanParts(id, count, total) {
    var pc = await partCache();
    var chunks = new Array(count), doneBytes = 0, valid = 0;
    if (!pc) return { chunks: chunks, count: 0, doneBytes: 0 };
    for (var i = 0; i < count; i++) {
      var want = Math.min(CHUNK_SIZE, total - i * CHUNK_SIZE);
      var r = await pc.match(partIndexUrl(id, i));
      if (r) {
        var ab = await r.arrayBuffer();
        if (ab.byteLength === want) {
          chunks[i] = new Uint8Array(ab);
          doneBytes += want;
          valid++;
          continue;
        }
        await pc.delete(partIndexUrl(id, i));
      }
    }
    return { chunks: chunks, count: valid, doneBytes: doneBytes };
  }
  /** 单次 Range 分片请求；返回 {chunk, unsupported}
   *  206 = 真支持 Range；200 = 镜像忽略 Range 返回全量，绝不按分片处理。 */
  async function fetchChunk(url, start, end, timeout) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, timeout) : null;
    try {
      var r = await fetch(url, {
        signal: ctl ? ctl.signal : undefined,
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-cache",
        headers: { "Range": "bytes=" + start + "-" + end }
      });
      if (r.status === 200 || (r.ok && r.status !== 206)) return { chunk: null, unsupported: true };
      if (r.status !== 206 || !r.ok || typeof r.arrayBuffer !== "function") return { chunk: null, unsupported: false };
      var ab = await r.arrayBuffer();
      if (ab.byteLength !== end - start + 1) return { chunk: null, unsupported: true };
      return { chunk: new Uint8Array(ab), unsupported: false };
    } catch (e) { return { chunk: null, unsupported: false }; }
    finally { if (timer) clearTimeout(timer); }
  }
  /** 合并全部字节分片 → UTF-8 文本（避免在多字节字符中间截断产生乱码） */
  function joinChunks(chunks, total) {
    var out = new Uint8Array(total), off = 0;
    for (var i = 0; i < chunks.length; i++) {
      if (!chunks[i]) throw new Error("分片缺失：" + i);
      out.set(chunks[i], off);
      off += chunks[i].length;
    }
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(out);
    var s = "";
    for (var j = 0; j < out.length; j++) s += String.fromCharCode(out[j]);
    return s;
  }

  /* ---------- 核心：DLCRegistry ---------- */
  var DLCR = {
    registry: null,        // registry.json 解析结果（兼容 /1 与 /2）
    registryAt: 0,
    installed: {},         // 包级 { [pkgId]: {version,bytes,at,genres,file} }
    worldInstalled: {},    // 世界级 { [genre]: {pkgId,version,bytes,at,file,channel} }

    /* 拉取注册表（带本地缓存，失败时用缓存兜底） */
    async loadRegistry(opts) {
      opts = opts || {};
      if (this.registry && !opts.force) return this.registry;
      try {
        var res = await fetchViaChannels("dlc/registry.json", {
          timeout: opts.timeout || 15000,
          onProgress: opts.onProgress
        });
        var parsed = JSON.parse(res.text);
        if (!parsed || !parsed.packages) throw new Error("registry 格式不对");
        this.registry = parsed;
        this.registryAt = Date.now();
        lsSet(LS_REGISTRY, res.text);
        lsSet(LS_REGISTRY_AT, String(this.registryAt));
        log("注册表已更新：", parsed.packages.length, "个包（", parsed.schema || "yj-dlc-registry/1", "，通道 " + res.channel + "）");
        return parsed;
      } catch (e) {
        warn("拉取注册表失败：", e && e.message);
        var cached = lsGet(LS_REGISTRY, "");
        if (cached) {
          try {
            this.registry = JSON.parse(cached);
            log("使用本地缓存的注册表（", this.registry.packages.length, "个包）");
            return this.registry;
          } catch (e2) { /* 落到下面的空注册表 */ }
        }
        this.registry = {
          schema: "yj-dlc-registry/2",
          appVersion: "0.0.0",
          mirrors: MIRRORS.slice(),
          packages: [],
          core: { genres: [] },
          offline: true
        };
        return this.registry;
      }
    },

    /* ---------- 已安装列表与状态查询（唯一真相：包级 ∪ 世界级） ---------- */
    installedList() {
      this.installed = readInstalled();
      this.worldInstalled = readWorldInstalled();
      return this.installed;
    },
    worldInstalledList() {
      this.worldInstalled = readWorldInstalled();
      return this.worldInstalled;
    },
    isInstalled(pkgId) {
      return !!readInstalled()[pkgId];
    },
    isWorldShardInstalled(genre) {
      return !!readWorldInstalled()[genre];
    },
    /* 某世界是否已装（DLC 世界可玩的关键判断；包级/世界级去重为 1） */
    isWorldInstalled(genre) {
      var inst = readInstalled();
      for (var id in inst) {
        var p = inst[id];
        if (p && p.genres && p.genres.indexOf(genre) >= 0) return true;
      }
      return !!readWorldInstalled()[genre];
    },
    /* 已安装包覆盖的全部世界（去重 union） */
    installedGenres() {
      var out = [];
      var seen = {};
      var inst = readInstalled();
      for (var id in inst) {
        var p = inst[id];
        if (p && p.genres) p.genres.forEach(function (g) { if (!seen[g]) { seen[g] = 1; out.push(g); } });
      }
      var wInst = readWorldInstalled();
      for (var g2 in wInst) { if (!seen[g2]) { seen[g2] = 1; out.push(g2); } }
      return out;
    },
    /* 世界的来源明细：bundle（整包）/ shard（单世界分片）/ dual（双来源） */
    worldSources(genre) {
      var inst = readInstalled();
      var wInst = readWorldInstalled();
      var found = this.findWorld(genre);
      var bundle = null;
      for (var id in inst) {
        var p = inst[id];
        if (p && p.genres && p.genres.indexOf(genre) >= 0) {
          bundle = { pkgId: id, version: p.version || "1", bytes: p.bytes || 0 };
          break;
        }
      }
      var shard = wInst[genre] || null;
      var wVer = found && found.world ? versionOf(found.world.version, this.registry) : null;
      return {
        bundle: bundle,
        shard: shard,
        installed: !!(bundle || shard),
        dual: !!(bundle && shard),
        targetVersion: wVer,
        highestVersion: bundle || shard
          ? (verCompare(bundle ? bundle.version : "1", shard ? shard.version : "1") >= 0
            ? (bundle ? bundle.version : shard.version)
            : shard.version)
          : null
      };
    },
    /* 卡片安装状态（DOC1 §3.3）：installed / not-installed / update-available */
    installStateOf(pkgId) {
      var inst = readInstalled();
      var reg = this.registry || {};
      var pkg = (reg.packages || []).filter(function (p) { return p.id === pkgId; })[0];
      var cur = inst[pkgId];
      if (!cur) return "not-installed";
      if (pkg && pkg.version && verCompare(versionOf(cur.version, reg), versionOf(pkg.version, reg)) < 0) {
        return "update-available";
      }
      return "installed";
    },
    /* 卡片更新状态（DOC1 §3.3）：up-to-date / has-update / unknown */
    updateStateOf(pkgId) {
      var inst = readInstalled();
      var reg = this.registry || {};
      var pkg = (reg.packages || []).filter(function (p) { return p.id === pkgId; })[0];
      var cur = inst[pkgId];
      if (!cur || !pkg || !pkg.version) return "unknown";
      return verCompare(versionOf(cur.version, reg), versionOf(pkg.version, reg)) < 0
        ? "has-update" : "up-to-date";
    },
    /* 单世界粒度状态（包级 ∪ 世界级去重后取高版本） */
    worldInstallStateOf(genre) {
      var src = this.worldSources(genre);
      if (!src.installed) return "not-installed";
      if (src.targetVersion && src.highestVersion &&
          verCompare(versionOf(src.highestVersion), versionOf(src.targetVersion)) < 0) {
        return "update-available";
      }
      return "installed";
    },
    worldUpdateStateOf(genre) {
      var src = this.worldSources(genre);
      if (!src.installed || !src.targetVersion || !src.highestVersion) return "unknown";
      return verCompare(versionOf(src.highestVersion), versionOf(src.targetVersion)) < 0
        ? "has-update" : "up-to-date";
    },

    /* 在注册表里定位某世界属于哪个包、有无独立分片 */
    findWorld(genre) {
      var reg = this.registry || { packages: [] };
      for (var i = 0; i < (reg.packages || []).length; i++) {
        var pkg = reg.packages[i];
        var worlds = pkg.worlds || [];
        for (var j = 0; j < worlds.length; j++) {
          if (worlds[j].g === genre) {
            return { pkg: pkg, world: worlds[j], shardFile: worlds[j].file || null };
          }
        }
        /* /1 旧包可能只有 genres 没有 worlds 明细 */
        if ((pkg.genres || []).indexOf(genre) >= 0) {
          return { pkg: pkg, world: { g: genre }, shardFile: null };
        }
      }
      return null;
    },

    /* ---------- 下载并安装一个整包 ---------- */
    async install(pkgId, opts) {
      opts = opts || {};
      var reg = await this.loadRegistry({ onProgress: opts.onProgress });
      var pkg = (reg.packages || []).filter(function (p) { return p.id === pkgId; })[0];
      if (!pkg) throw new Error("注册表里没有这个包：" + pkgId);

      var file = pkg.file;
      var cacheUrl = pkgCacheUrl(pkgId);
      var pkgVer = versionOf(pkg.version, reg);

      // 已装且版本一致 → 跳过下载，直接注入
      var inst = readInstalled();
      var cur = inst[pkgId];
      if (cur && versionOf(cur.version, reg) === pkgVer && !opts.force) {
        var cached = await cacheGet(cacheUrl);
        if (cached && verifySha(cached, pkg.sha256)) {
          log("包已安装且版本一致，直接注入：", pkgId);
          if (opts.onProgress) opts.onProgress({ stage: "inject", pkg: pkg });
          this.inject(cached);
          await this.reconcileWorldUpgrades(pkg, opts);
          return { pkg: pkg, reused: true };
        }
      }

      if (opts.onProgress) opts.onProgress({ stage: "download", pkg: pkg, bytes: pkg.bytes });
      var res = await fetchViaChannels(file, {
        sha256: pkg.sha256,
        total: pkg.bytes,
        cacheKey: cacheUrl,
        timeout: opts.timeout || 60000,
        retries: opts.retries,
        onProgress: opts.onProgress
      });
      var code = res.text;
      if (!code || code.length < 64) throw new Error("包内容异常（过短）");

      if (opts.onProgress) opts.onProgress({ stage: "store", pkg: pkg, bytes: code.length });
      await cachePut(cacheUrl, code);

      if (opts.onProgress) opts.onProgress({ stage: "inject", pkg: pkg });
      this.inject(code);

      inst = readInstalled();
      inst[pkgId] = {
        version: pkgVer,
        bytes: code.length,
        at: Date.now(),
        genres: pkg.genres || [],
        file: file,
        channel: res.channel
      };
      writeInstalled(inst);
      /* 升级规则（DOC3 §4.3）：若已装的单世界分片版本高于本整包，重新注入高版本分片 */
      await this.reconcileWorldUpgrades(pkg, opts);
      log("已安装：", pkgId, "（", (pkg.genres || []).length, "个世界，", (code.length / 1024).toFixed(0), "KB）");
      return { pkg: pkg, reused: false, bytes: code.length, channel: res.channel };
    },

    /* 整包装完后，按「取高版本」把高于整包版本的单世界分片重新注入（DOC3 §4.3）。
     * 注意比较基准是**刚装的整包版本**，不是注册表里的 world.version —— 否则
     * 「先单下 7.8.9 分片、后装 7.8.8 整包」时两者相等会被误跳过，导致旧整包覆盖新分片。 */
    async reconcileWorldUpgrades(pkg, opts) {
      var reg = this.registry || {};
      var pkgVer = versionOf(pkg.version, reg);
      var wInst = readWorldInstalled();
      var upgraded = [];
      for (var i = 0; i < (pkg.worlds || []).length; i++) {
        var w = pkg.worlds[i];
        var rec = wInst[w.g];
        if (!rec || !w.file) continue;
        var recVer = versionOf(rec.version, reg);
        var targetVer = versionOf(w.version, reg);
        if (verCompare(recVer, pkgVer) <= 0 && verCompare(targetVer, pkgVer) <= 0) continue;
        var url = worldCacheUrl(rec.pkgId || pkg.id, w.g);
        try {
          var code = await cacheGet(url);
          if (!code || !verifySha(code, w.sha256) || verCompare(recVer, targetVer) < 0) {
            var res = await fetchViaChannels(w.file, {
              sha256: w.sha256,
              total: w.bytes,
              cacheKey: url,
              timeout: opts.timeout || 60000,
              onProgress: opts.onProgress
            });
            code = res.text;
            await cachePut(url, code);
            wInst = readWorldInstalled();
            if (wInst[w.g]) {
              wInst[w.g] = Object.assign({}, wInst[w.g], {
                version: targetVer, bytes: code.length, at: Date.now(),
                file: w.file, channel: res.channel
              });
              writeWorldInstalled(wInst);
            }
          }
          this.inject(code);
          upgraded.push(w.g);
        } catch (e) { warn("高版本分片注入失败：", w.g, e && e.message); }
      }
      if (upgraded.length) log("按高版本重新注入世界分片：", upgraded.join(", "));
      return upgraded;
    },

    /* ---------- 下载并安装单个世界（方案 B；无分片时退回方案 A 整包兜底） ---------- */
    async installWorld(genre, opts) {
      opts = opts || {};
      var reg = await this.loadRegistry({ onProgress: opts.onProgress });
      var found = this.findWorld(genre);
      if (!found) throw new Error("注册表里没有这个世界：" + genre);
      var pkg = found.pkg, world = found.world;
      var wVer = versionOf(world.version, reg);
      var inst = readInstalled();
      var wInst = readWorldInstalled();
      var curW = wInst[genre];
      var curP = inst[pkg.id];

      /* 升级规则（DOC3 §4.3）：整包版本不低于分片版本时，世界已随整包可用，不重复下载 */
      if (curP && verCompare(versionOf(curP.version, reg), wVer) >= 0 && !opts.force) {
        return { world: world, pkg: pkg, reused: true, source: "bundle", fallback: false };
      }
      /* 单世界分片已装且版本一致 → 校验缓存后直接注入 */
      if (curW && versionOf(curW.version, reg) === wVer && !opts.force) {
        var cachedUrl = worldCacheUrl(curW.pkgId || pkg.id, genre);
        var cached = await cacheGet(cachedUrl);
        if (cached && verifySha(cached, world.sha256)) {
          if (opts.onProgress) opts.onProgress({ stage: "inject", pkg: pkg, world: world });
          this.inject(cached);
          return { world: world, pkg: pkg, reused: true, source: "shard", fallback: false };
        }
      }

      /* 方案 A 兜底：/1 旧注册表或该世界尚无独立分片 → 下载整包 */
      if (!found.shardFile) {
        if (opts.allowBundleFallback === false) throw new Error("该世界暂无独立分片");
        var r = await this.install(pkg.id, opts);
        return {
          world: world, pkg: pkg, reused: r.reused, fallback: true,
          source: "bundle", bytes: r.bytes
        };
      }

      /* 方案 B：下载单世界独立分片（自带 config+KB+CSS，真省流量） */
      var cacheUrl = worldCacheUrl(pkg.id, genre);
      if (opts.onProgress) opts.onProgress({ stage: "download", pkg: pkg, world: world, bytes: world.bytes });
      var res = await fetchViaChannels(found.shardFile, {
        sha256: world.sha256,
        total: world.bytes,
        cacheKey: cacheUrl,
        timeout: opts.timeout || 60000,
        retries: opts.retries,
        onProgress: opts.onProgress
      });
      var code = res.text;
      if (!code || code.length < 64) throw new Error("世界分片内容异常（过短）");

      if (opts.onProgress) opts.onProgress({ stage: "store", pkg: pkg, world: world, bytes: code.length });
      await cachePut(cacheUrl, code);

      if (opts.onProgress) opts.onProgress({ stage: "inject", pkg: pkg, world: world });
      this.inject(code);

      wInst = readWorldInstalled();
      wInst[genre] = {
        pkgId: pkg.id,
        version: wVer,
        bytes: code.length,
        at: Date.now(),
        file: found.shardFile,
        channel: res.channel
      };
      writeWorldInstalled(wInst);
      log("已安装单世界：", genre, "（", (code.length / 1024).toFixed(0), "KB，通道 " + res.channel + "）");
      return {
        world: world, pkg: pkg, reused: false, fallback: false,
        bytes: code.length, channel: res.channel
      };
    },

    /* 注入包代码到当前页面 */
    inject(code) {
      if (typeof code !== "string" || !code) return false;
      try {
        var s = document.createElement("script");
        s.setAttribute("data-yj-dlc", "1");
        s.textContent = code;
        (document.head || document.documentElement).appendChild(s);
        return true;
      } catch (e) {
        warn("注入失败：", e && e.message);
        return false;
      }
    },

    /* 启动时注入所有已装包（离线也能用）；先整包、再高版本分片 */
    async restoreInstalled(opts) {
      opts = opts || {};
      var inst = readInstalled();
      var ids = Object.keys(inst);
      var ok = [];
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        try {
          var code = await cacheGet(pkgCacheUrl(id));
          if (!code) { warn("已装包在缓存中缺失：", id); continue; }
          this.inject(code);
          ok.push(id);
        } catch (e) {
          warn("恢复已装包失败：", id, e && e.message);
        }
      }
      /* 世界级分片：仅在其版本高于整包（或整包未装）时注入，避免装了旧分片反而降版本 */
      var wInst = readWorldInstalled();
      var wOk = [];
      for (var g in wInst) {
        var rec = wInst[g];
        try {
          var code2 = await cacheGet(worldCacheUrl(rec.pkgId, g));
          if (!code2) { warn("已装世界分片在缓存中缺失：", g); continue; }
          var src = this.worldSources(g);
          if (src.bundle && verCompare(versionOf(rec.version), versionOf(src.bundle.version)) <= 0) continue;
          if (!verifySha(code2, (this.findWorld(g) || {}).world && this.findWorld(g).world.sha256)) continue;
          this.inject(code2);
          wOk.push(g);
        } catch (e2) { warn("恢复已装世界分片失败：", g, e2 && e2.message); }
      }
      if (ok.length) log("已恢复已装 DLC：", ok.join(", "));
      if (wOk.length) log("已恢复单世界分片：", wOk.join(", "));
      return ok.concat(wOk);
    },

    /* 卸载整包：删包级缓存 + 移包级索引。
     * 注意（DOC3 §4.3）：保留 yunjing.dlcWorldInstalled —— 卸载整包不误删单独装的世界。 */
    async uninstall(pkgId) {
      try { await cacheDelete(pkgCacheUrl(pkgId)); } catch (e) { warn("删缓存失败：", e && e.message); }
      var inst = readInstalled();
      var prev = inst[pkgId] || {};
      delete inst[pkgId];
      writeInstalled(inst);
      var preservedWorlds = ((prev.genres || []).filter(function (g) { return !!readWorldInstalled()[g]; }));
      log("已卸载：", pkgId, "（刷新页面后完全生效）");
      return { pkgId: pkgId, preservedWorlds: preservedWorlds };
    },

    /* 卸载单世界：删分片缓存 + 移世界级索引；若整包仍含该世界，世界仍可玩 */
    async uninstallWorld(genre) {
      var wInst = readWorldInstalled();
      var rec = wInst[genre];
      if (!rec) return { removed: false, stillFromBundle: this.isWorldInstalled(genre) };
      try { await cacheDelete(worldCacheUrl(rec.pkgId, genre)); } catch (e) { warn("删分片缓存失败：", e && e.message); }
      delete wInst[genre];
      writeWorldInstalled(wInst);
      var stillFromBundle = this.isWorldInstalled(genre);
      log("已卸载单世界：", genre, stillFromBundle ? "（仍随整包安装）" : "");
      return { removed: true, stillFromBundle: stillFromBundle, pkgId: rec.pkgId };
    },

    /* 某世界属于哪个包 */
    packageOfGenre(genre) {
      var found = this.findWorld(genre);
      return found ? found.pkg : null;
    },

    /* 主体世界的兜底名单：registry 还没拉到时用（离线首启）。
     * free 必须在里面 —— 它是 studio 的默认 genre 与无效 genre 的重定向目标。
     * v7.8.x 扩展包机制调整：主体名单 = 非原著开放世界 + 云境原创网游。
     * 克苏鲁（cthulhu）绑定洛夫克拉夫特传统（已有 IP）→ 移出主体进 canon-04。 */
    CORE_FALLBACK: ["free", "earth", "scifi", "wuxia", "freeworld", "wangyou"],

    /* 已装世界 + 主体世界的完整列表（供 studio 的 validGenres 使用，去重 union） */
    availableGenres() {
      var reg = this.registry;
      var core = (reg && reg.core && reg.core.genres && reg.core.genres.length)
        ? reg.core.genres.slice()
        : this.CORE_FALLBACK.slice();
      var installed = this.installedGenres();
      installed.forEach(function (g) { if (core.indexOf(g) < 0) core.push(g); });
      return core;
    },

    /* 卸载后世界是否还在可用列表（未装 DLC 的世界不可用） */
    isGenreAvailable(genre) {
      var reg = this.registry || { packages: [], core: { genres: [] } };
      var core = (reg.core && reg.core.genres) || [];
      if (core.indexOf(genre) >= 0) return true;
      return this.isWorldInstalled(genre);
    }
  };

  window.DLCR = DLCR;
  window.YJDLCRegistry = DLCR;

  /* 便捷全局：给页面用的小函数 */
  window.yjDLC = {
    install: function (id, opts) { return DLCR.install(id, opts); },
    uninstall: function (id) { return DLCR.uninstall(id); },
    installWorld: function (g, opts) { return DLCR.installWorld(g, opts); },
    uninstallWorld: function (g) { return DLCR.uninstallWorld(g); },
    worldSources: function (g) { return DLCR.worldSources(g); },
    restore: function (opts) { return DLCR.restoreInstalled(opts); },
    loadRegistry: function (opts) { return DLCR.loadRegistry(opts); },
    isInstalled: function (id) { return DLCR.isInstalled(id); },
    isWorldInstalled: function (g) { return DLCR.isWorldInstalled(g); },
    installStateOf: function (id) { return DLCR.installStateOf(id); },
    updateStateOf: function (id) { return DLCR.updateStateOf(id); },
    worldInstallStateOf: function (g) { return DLCR.worldInstallStateOf(g); },
    worldUpdateStateOf: function (g) { return DLCR.worldUpdateStateOf(g); },
    availableGenres: function () { return DLCR.availableGenres(); },
    verifySha: verifySha
  };
})();
