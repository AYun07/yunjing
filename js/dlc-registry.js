/* 云境 · DLC 内容管理器（v7.7.1 新增）
 *
 * 职责：管理「世界内容 DLC」的下载、安装、启用、卸载。
 *
 * 与既有 js/dlc-manager.js 的区别（两者共存，不冲突）：
 *   · dlc-manager.js  → 管「玩家自建知识包」（数据存 localStorage，id 由玩家生成）
 *   · 本文件 dlc-registry.js → 管「官方世界内容包」（从 GitHub 仓库下载，id 来自 registry.json）
 *
 * 设计要点：
 *   1) 分发：包体放在 GitHub 仓库的 dlc/packages/ 下，走 raw.githubusercontent.com
 *      与 jsDelivr 双通道 + 指数退避重试（复用 github-client.js 的多线路思路）。
 *   2) 形态：每个包是**单个自包含 JS 文件**（世界 config + 知识库 + CSS 全部内联），
 *      安装 = 下载文本 → 存 Cache Storage → 注入 <script> → 世界即刻可用。
 *      不需要解压、不需要 zip 解包器。
 *   3) 存储：Cache Storage（yj-dlc-v1）存包体原文。理由：
 *        · 容量比 localStorage 大得多（几个 MB 级的包不会撑爆 5MB 限额）
 *        · 天然可被 Service Worker 缓存，离线可用
 *        · 存的是 Response 对象，可直接取出 text() 注入
 *   4) 已装世界：安装后写入 yunjing.dlcInstalled 索引，studio.html 启动时据此
 *      把已装世界的 config/ext/css 从 Cache 注入，而不是去请求不存在的
 *      configs/<genre>-config.js。
 */
(function () {
  "use strict";

  var CACHE_NAME = "yj-dlc-v1";
  var LS_INSTALLED = "yunjing.dlcInstalled";   // { [pkgId]: {version, bytes, at, genres} }
  var LS_REGISTRY = "yunjing.dlcRegistry";     // 上次拉到的 registry 缓存
  var LS_REGISTRY_AT = "yunjing.dlcRegistryAt";

  /* 分发通道：按顺序尝试，第一个成功的胜出。
   *
   * 顺序说明（实测得出，别随手换）：
   *   ① raw.githubusercontent —— 官方源，最权威，对大仓库没有大小限制（文件 <100MB 即可）。
   *      代价：CDN 缓存更新有延迟，所以文件名带内容哈希时可绕过；本项目用 registry 里的
   *      版本号做判断。
   *   ② 本机同源 —— 打本地 HTTP 服务时用（开发/自建部署走这条，零网络依赖）。
   *   ③ jsDelivr —— 镜像兜底。**但本仓库总体积超过 jsDelivr 的 50MB 限制**，
   *      实测返回 403（"Package size exceeded the configured limit of 50 MB"），
   *      所以只能放最后当兜底，不能指望它能用。
   */
  /* v7.8.0 · 通道顺序改为「本机同源 → raw.githubusercontent → jsDelivr」。
   *
   * 为什么要改（实测踩到的坑）：
   *   原来 raw 排第一。在无外网/弱网环境里，raw 每次都要走完「超时 → 重试 → 指数退避」
   *   才轮到本机同源，一次注册表拉取就可能超过 6 秒 —— 而 studio.html 的启动判定
   *   恰好有 6 秒超时，于是：注册表没拿到 → core 名单为空 → 世界被误判成「不存在」→
   *   玩家既进不了世界，也看不到引导页（实测表现为页面停在「加载中…」）。
   *
   * 同源为什么可以排第一：
   *   dlc/registry.json 与 dlc/packages/ 都是主体自带的文件，与页面同源、必然可达、
   *   零延迟。版本更新由 registry 里的 version 字段控制（install 会比对版本，
   *   一致才复用），不会因为走同源就永远停在旧版本。
   *   raw 保留在第二位，用于拿 GitHub 上的更新版；jsDelivr 仍是末位兜底
   *   （实测本仓库超 jsDelivr 50MB 限制，会 403）。 */
  var CHANNELS = [
    {
      name: "本机同源",
      build: function (file) { return file; }
    },
    {
      name: "raw.githubusercontent",
      build: function (file, tag) {
        return "https://raw.githubusercontent.com/AYun07/yunjing/" + (tag || "main") + "/" + file;
      },
      crossOrigin: "anonymous"
    },
    {
      name: "jsDelivr",
      build: function (file, tag) {
        return "https://cdn.jsdelivr.net/gh/AYun07/yunjing@" + (tag || "main") + "/" + file;
      },
      crossOrigin: "anonymous"
    }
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
      var raw = lsGet(LS_INSTALLED, "{}");
      var obj = JSON.parse(raw);
      return (obj && typeof obj === "object") ? obj : {};
    } catch (e) { return {}; }
  }
  function writeInstalled(obj) {
    return lsSet(LS_INSTALLED, JSON.stringify(obj || {}));
  }

  /* ---------- fetch 封装：多通道 + 指数退避 ---------- */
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

  /**
   * 按通道依次尝试拉文本，任一通道成功即返回。
   * @param {string} file   仓库内相对路径，如 dlc/registry.json
   * @param {object} opts   { timeout, retries, onProgress }
   */
  async function fetchViaChannels(file, opts) {
    opts = opts || {};
    var timeout = opts.timeout || 20000;
    var retries = opts.retries == null ? 2 : opts.retries;
    var lastErr = null;
    /* 通道顺序可覆盖：自建部署 / 本地开发时同源文件就在服务器上，
     * 让它优先可省掉外网往返（离线或内网环境尤其重要）。
     * 覆盖方式：window.YJ_DLC_CHANNELS = ["本机同源", ...] */
    var channels = CHANNELS;
    try {
      if (window.YJ_DLC_CHANNELS && window.YJ_DLC_CHANNELS.length) {
        var wanted = window.YJ_DLC_CHANNELS;
        channels = CHANNELS.filter(function (c) { return wanted.indexOf(c.name) >= 0; });
        if (!channels.length) channels = CHANNELS;
      }
    } catch (e) {}
    for (var ci = 0; ci < channels.length; ci++) {
      var ch = channels[ci];
      var url = ch.build(file, opts.tag);
      for (var attempt = 0; attempt <= retries; attempt++) {
        try {
          if (opts.onProgress) opts.onProgress({ channel: ch.name, attempt: attempt, url: url });
          var txt = await fetchText(url, { timeout: timeout });
          if (!txt || txt.length < 8) throw new Error("内容过短");
          return { text: txt, channel: ch.name, url: url };
        } catch (e) {
          lastErr = e;
          warn("通道 " + ch.name + " 第 " + (attempt + 1) + " 次失败：", e && e.message);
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

  /* ---------- 核心：DLCRegistry ---------- */
  var DLCR = {
    registry: null,        // registry.json 解析结果
    registryAt: 0,
    installed: {},         // { [pkgId]: {version,bytes,at,genres,file} }

    /* 拉取注册表（带本地缓存，失败时用缓存兜底） */
    async loadRegistry(opts) {
      opts = opts || {};
      if (this.registry && !opts.force) return this.registry;
      var at = Number(lsGet(LS_REGISTRY_AT, 0)) || 0;
      var age = Date.now() - at;
      var maxAge = opts.maxAge || 6 * 60 * 60 * 1000;   // 6 小时
      if (this.registry && age < maxAge) return this.registry;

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
        log("注册表已更新：", parsed.packages.length, "个包（通道 " + res.channel + "）");
        return parsed;
      } catch (e) {
        warn("拉取注册表失败：", e && e.message);
        // 兜底：用上次缓存的注册表
        var cached = lsGet(LS_REGISTRY, "");
        if (cached) {
          try {
            this.registry = JSON.parse(cached);
            log("使用本地缓存的注册表（", this.registry.packages.length, "个包）");
            return this.registry;
          } catch (e2) { /* 落到下面的空注册表 */ }
        }
        this.registry = { schema: "yj-dlc-registry/1", packages: [], core: { genres: [] }, offline: true };
        return this.registry;
      }
    },

    /* 已安装列表 */
    installedList() {
      this.installed = readInstalled();
      return this.installed;
    },
    isInstalled(pkgId) {
      return !!readInstalled()[pkgId];
    },
    /* 某世界是否已装（DLC 世界可玩的关键判断） */
    isWorldInstalled(genre) {
      var inst = readInstalled();
      for (var id in inst) {
        var p = inst[id];
        if (p && p.genres && p.genres.indexOf(genre) >= 0) return true;
      }
      return false;
    },
    /* 已安装包覆盖的全部世界 */
    installedGenres() {
      var out = [];
      var inst = readInstalled();
      for (var id in inst) {
        var p = inst[id];
        if (p && p.genres) out = out.concat(p.genres);
      }
      return out;
    },

    /* 下载并安装一个包 */
    async install(pkgId, opts) {
      opts = opts || {};
      var reg = await this.loadRegistry({ onProgress: opts.onProgress });
      var pkg = (reg.packages || []).filter(function (p) { return p.id === pkgId; })[0];
      if (!pkg) throw new Error("注册表里没有这个包：" + pkgId);

      var file = pkg.file;
      var cacheUrl = "https://yj.local/dlc/" + pkgId + ".js";

      // 已装且版本一致 → 跳过下载，直接注入
      var inst = readInstalled();
      var cur = inst[pkgId];
      if (cur && cur.version === pkg.version && !opts.force) {
        var cached = await cacheGet(cacheUrl);
        if (cached) {
          log("包已安装且版本一致，直接注入：", pkgId);
          if (opts.onProgress) opts.onProgress({ stage: "inject", pkg: pkg });
          this.inject(cached);
          return { pkg: pkg, reused: true };
        }
      }

      if (opts.onProgress) opts.onProgress({ stage: "download", pkg: pkg, bytes: pkg.bytes });
      var res = await fetchViaChannels(file, {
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
        version: pkg.version || reg.appVersion || "1",
        bytes: code.length,
        at: Date.now(),
        genres: pkg.genres || [],
        file: file,
        channel: res.channel
      };
      writeInstalled(inst);
      log("已安装：", pkgId, "（", pkg.genres.length, "个世界，", (code.length / 1024).toFixed(0), "KB）");
      return { pkg: pkg, reused: false, bytes: code.length };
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

    /* 启动时注入所有已装包（离线也能用） */
    async restoreInstalled(opts) {
      opts = opts || {};
      var inst = readInstalled();
      var ids = Object.keys(inst);
      var ok = [];
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        try {
          var cacheUrl = "https://yj.local/dlc/" + id + ".js";
          var code = await cacheGet(cacheUrl);
          if (!code) { warn("已装包在缓存中缺失：", id); continue; }
          this.inject(code);
          ok.push(id);
        } catch (e) {
          warn("恢复已装包失败：", id, e && e.message);
        }
      }
      if (ok.length) log("已恢复已装 DLC：", ok.join(", "));
      return ok;
    },

    /* 卸载：删缓存 + 移索引（已注入的脚本无法撤销，提示需刷新页面） */
    async uninstall(pkgId) {
      var cacheUrl = "https://yj.local/dlc/" + pkgId + ".js";
      try { await cacheDelete(cacheUrl); } catch (e) { warn("删缓存失败：", e && e.message); }
      var inst = readInstalled();
      delete inst[pkgId];
      writeInstalled(inst);
      log("已卸载：", pkgId, "（刷新页面后完全生效）");
      return true;
    },

    /* 某世界属于哪个包 */
    packageOfGenre(genre) {
      var reg = this.registry || { packages: [] };
      for (var i = 0; i < (reg.packages || []).length; i++) {
        var p = reg.packages[i];
        if ((p.genres || []).indexOf(genre) >= 0) return p;
      }
      return null;
    },

    /* 主体世界的兜底名单：registry 还没拉到时用（离线首启）。
     * free 必须在里面 —— 它是 studio 的默认 genre 与无效 genre 的重定向目标。 */
    /* v7.8.x 扩展包机制调整：主体名单 = 非原著开放世界 + 云境原创网游。
     * 遮天（shrouding，辰东原著）移出，寰宇纪元（wangyou，原创）并入。
     * 克苏鲁（cthulhu）绑定洛夫克拉夫特传统（已有 IP）→ 移出主体进 canon-04（诡秘无限）。 */
    CORE_FALLBACK: ["free", "earth", "scifi", "wuxia", "freeworld", "wangyou"],

    /* 已装世界 + 主体世界的完整列表（供 studio 的 validGenres 使用） */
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
    restore: function (opts) { return DLCR.restoreInstalled(opts); },
    loadRegistry: function (opts) { return DLCR.loadRegistry(opts); },
    isInstalled: function (id) { return DLCR.isInstalled(id); },
    isWorldInstalled: function (g) { return DLCR.isWorldInstalled(g); },
    availableGenres: function () { return DLCR.availableGenres(); }
  };
})();
