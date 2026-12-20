/* 云境 · 写作扩展包加载器
 *
 * v7.7.1 · 写小说功能外置
 *
 * 主体 = 玩卡（roleplay 模式）。写小说 / 长篇创作 / 原创设计工坊是一套
 * 独立的创作玩法，现在打包成「写作扩展包」（dlc/packages/writing-suite.js），
 * 由玩家按需安装。
 *
 * 加载时机（任一命中即装）：
 *   ① URL 带 goto=forge / goto=writing → 直接装并打开对应面板
 *   ② 当前世界是创作模式（非 roleplay）→ 创作模式需要这套功能，装上
 *   ③ 玩家在界面里点了写作类入口 → 装上
 *
 * 已装过的：直接从本机缓存注入（离线也能用）。
 * 未装且需要：拉注册表 → 找到 writing-suite → 下载 → 注入 → 挂载。
 */
(function () {
  "use strict";

  var PACK_ID = "writing-suite";
  var mounted = false;
  var installing = null;

  function log(...a) { console.log("[writing]", ...a); }
  function toast(msg, type) {
    try {
      if (typeof window.showToast === "function") return window.showToast(msg, type);
    } catch (e) {}
    console.log("[writing]", type || "info", msg);
  }

  /* 写作模块各自的各自的挂载入口：装包后要各自初始化一次 */
  function mountAll() {
    if (mounted) return true;
    mounted = true;
    try {
      if (window.CharacterStudio && window.CharacterStudio.mount) window.CharacterStudio.mount();
    } catch (e) { console.warn("[writing] CharacterStudio.mount 失败", e); }
    try {
      if (window.DraftLab && window.DraftLab.init) window.DraftLab.init();
    } catch (e) { console.warn("[writing] DraftLab.init 失败", e); }
    log("写作扩展包已挂载");
    return true;
  }

  /* 装包（幂等）：已装 → 从缓存注入；未装 → 下载 → 缓存 → 注入 */
  function ensure(opts) {
    opts = opts || {};
    if (mounted) return Promise.resolve(true);
    if (installing) return installing;

    var D = window.DLCR;
    if (!D) return Promise.reject(new Error("DLC 管理器未加载"));

    installing = (async function () {
      /* ① 已装过 → 从缓存恢复注入 */
      if (D.isInstalled(PACK_ID)) {
        var okList = await D.restoreInstalled({});
        if (okList && okList.length) {
          mountAll();
          return true;
        }
      }
      /* ② 未装 → 拉注册表找包 → 下载 */
      var reg = await D.loadRegistry({});
      var pkg = (reg.packages || []).filter(function (p) { return p.id === PACK_ID; })[0];
      if (!pkg) {
        toast("写作扩展包未在扩展包列表中，请稍后重试", "error");
        return false;
      }
      if (opts.onProgress) opts.onProgress({ stage: "download", pkg: pkg });
      await D.install(PACK_ID, { onProgress: opts.onProgress });
      mountAll();
      return true;
    })();

    return installing.then(
      function (v) { installing = null; return v; },
      function (e) { installing = null; console.warn("[writing] 加载失败", e); toast("写作扩展包加载失败：" + (e && e.message), "error"); return false; }
    );
  }

  /* 判断当前是否创作模式（roleplay = 玩卡；其余 = 创作） */
  function isCreationMode() {
    try {
      var fw = window.storyFramework;
      if (fw && fw.config) return fw.config.mode !== "roleplay";
      var sp = new URLSearchParams(location.search);
      var g = sp.get("genre") || "free";
      /* 拿不到框架时按世界性质粗判：自由创作世界多为创作模式 */
      return false;
    } catch (e) { return false; }
  }

  window.YJWritingSuite = {
    ensure: ensure,
    mountAll: mountAll,
    isInstalled: function () { return !!(window.DLCR && window.DLCR.isInstalled(PACK_ID)); },
    isCreationMode: isCreationMode,
    PACK_ID: PACK_ID
  };

  /* 自动触发：goto 深链 */
  try {
    var goto = new URLSearchParams(location.search).get("goto");
    if (goto === "forge" || goto === "writing") {
      ensure().then(function (ok) {
        if (!ok) return;
        if (goto === "forge" && window.CreatorForge && window.CreatorForge.open) {
          setTimeout(function () { window.CreatorForge.open(); }, 200);
        }
      });
    }
  } catch (e) {}

  /* v7.8.0 · 已装则恢复注入。
   * 玩家装完写作扩展包后回到页面（或刷新），这套创作功能必须立刻可用 ——
   * 否则会出现「装成功了但功能还是不在」的错觉，而且写小说的入口点全在包里，
   * 主体里一个都没有，玩家会以为装包失败。
   * 这里在页面加载后主动检查本机缓存里的已装包，恢复并挂载。
   * 装包动作本身由 dlc-content-ui.js 在装完后调用本模块的 ensure() 兜底。 */
  window.addEventListener("load", function () {
    setTimeout(function () {
      if (window.YJWritingSuite.isInstalled()) {
        ensure();
        return;
      }
      if (isCreationMode()) {
        ensure();
      }
    }, 1200);
  });
})();
