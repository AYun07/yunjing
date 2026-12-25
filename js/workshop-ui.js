/* 云境 · 万象工坊大页面控制器（DOC1）
 *
 * 4 个一级分类：① 同人世界 ② DLC/扩展包 ③ 插件 ④ 玩家分享（7 个二级类）。
 * 原则：入口归一、能力复用，不推倒重来——
 *   · ①② 复用 DLCR + YJDLCUI.shared（renderCardHTML / renderCategoryHTML / runBatchInstall）
 *   · ③ 只读 PluginRuntime.list()（通过校验、挂 7 扩展点的运行时插件）
 *   · ④ 复用 GithubClient.listWorks / loadWorkshopIndex / getWorkAssetBytes / publishWork
 *   · 玩家作品唯一物理写入点仍是 community/works/，工坊/玩家分享/ 仅作清单索引
 */
(function () {
  "use strict";

  var ENTRY = window.YJ_WORKSHOP_ENTRY || { title: "万象工坊", forgeTitle: "造物中枢" };
  var TABS = [
    { id: "worlds", label: "① 同人世界" },
    { id: "dlc", label: "② DLC / 扩展包" },
    { id: "plugins", label: "③ 插件" },
    { id: "share", label: "④ 玩家分享" }
  ];
  var KINDS = [
    { id: "all", label: "全部" },
    { id: "map", label: "地图" },
    { id: "save", label: "存档" },
    { id: "character", label: "角色" },
    { id: "worldbook", label: "世界书" },
    { id: "preset", label: "预设" },
    { id: "regex", label: "正则" },
    { id: "assistant", label: "辅助器" }
  ];
  var KIND_LABEL = {
    map: "地图", save: "存档", character: "角色", worldbook: "世界书",
    preset: "预设", regex: "正则", assistant: "辅助器"
  };
  var LS_WORK_INSTALLED = "yj_workshop_work_installed"; // { [slug]: {kind, at, size} }
  var SECRET_PAT = /sk-[A-Za-z0-9]{16,}|api[_-]?key\s*[:=]|Bearer\s+[A-Za-z0-9._-]{16,}|password\s*[:=]/i;

  var S = {
    tab: "worlds", subKind: "all", busy: false, lastFailedIds: [],
    reg: null, shareItems: [], indexById: {}, plugins: [], toastTimer: null
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function kb(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(2) + " MB";
    if (n >= 1024) return (n / 1024).toFixed(0) + " KB";
    return n + " B";
  }
  function toast(msg, type) {
    var el = document.getElementById("wjToast");
    if (el) {
      el.textContent = msg;
      el.classList.add("on");
      clearTimeout(S.toastTimer);
      S.toastTimer = setTimeout(function () { el.classList.remove("on"); }, 2800);
    }
    console.log("[workshop]", type || "info", msg);
  }
  function status(msg, tone) {
    var el = document.getElementById("wjStatus");
    if (!el) return;
    el.className = "wj-status" + (tone === "err" ? " err" : tone === "ok" ? " ok" : "");
    el.textContent = msg || "";
  }
  function readWorkInstalled() {
    try { return JSON.parse(localStorage.getItem(LS_WORK_INSTALLED) || "{}") || {}; }
    catch (e) { return {}; }
  }
  function writeWorkInstalled(obj) {
    try { localStorage.setItem(LS_WORK_INSTALLED, JSON.stringify(obj || {})); } catch (e) {}
  }
  function ensureScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.querySelector('script[src="' + src.split("?")[0] + '"]');
      if (s && window.__yjScriptsLoaded && window.__yjScriptsLoaded[src]) return resolve();
      var el = document.createElement("script");
      el.src = src;
      el.onload = function () {
        window.__yjScriptsLoaded = window.__yjScriptsLoaded || {};
        window.__yjScriptsLoaded[src] = true;
        resolve();
      };
      el.onerror = function () { reject(new Error("模块加载失败：" + src)); };
      document.head.appendChild(el);
    });
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  /* ---------- 深链解析：?goto=workshop / ?tab=worlds|dlc|plugin|share|map... ---------- */
  function parseRoute() {
    var q = location.search || "";
    var m = q.match(/[?&]tab=([^&]+)/);
    var raw = m ? decodeURIComponent(m[1]).toLowerCase() : (ENTRY.deepLink ? "worlds" : "worlds");
    if (raw === "plugin") raw = "plugins";
    if (raw === "dlc") raw = "dlc";
    var kindHit = KINDS.filter(function (k) { return k.id === raw; })[0];
    if (kindHit && raw !== "all") { S.tab = "share"; S.subKind = raw; return; }
    var tabHit = TABS.filter(function (t) { return t.id === raw; })[0];
    S.tab = tabHit ? tabHit.id : "worlds";
    S.subKind = "all";
  }
  function syncRoute() {
    try {
      var tab = S.tab === "share" && S.subKind !== "all" ? S.subKind : S.tab;
      var dev = /[?&]dev=1(?:&|$)/.test(location.search) ? "&dev=1" : "";
      history.replaceState(null, "", location.pathname + "?goto=workshop&tab=" + encodeURIComponent(tab) + dev);
    } catch (e) {}
  }

  /* ---------- 渲染 ---------- */
  function renderTabs() {
    var tabs = document.getElementById("wjTabs");
    if (tabs) {
      tabs.innerHTML = TABS.map(function (t) {
        return '<button type="button" class="wj-tab' + (S.tab === t.id ? " on" : "") +
          '" data-tab="' + t.id + '" role="tab" aria-selected="' + (S.tab === t.id) + '">' + t.label + '</button>';
      }).join("");
    }
    var subs = document.getElementById("wjSubTabs");
    if (!subs) return;
    if (S.tab !== "share") { subs.style.display = "none"; subs.innerHTML = ""; return; }
    subs.style.display = "flex";
    subs.innerHTML = KINDS.map(function (k) {
      var n = k.id === "all" ? S.shareItems.length
        : S.shareItems.filter(function (it) { return it.kind === k.id; }).length;
      return '<button type="button" class="wj-subtab' + (S.subKind === k.id ? " on" : "") +
        '" data-sub="' + k.id + '">' + k.label + ' ' + n + '</button>';
    }).join("");
  }

  function retryBarHTML() {
    if (!S.lastFailedIds.length) return "";
    return '<div class="wj-banner" style="border-color:rgba(224,120,120,.35);background:rgba(224,120,120,.08)">' +
      '<div><div class="t" style="color:var(--wj-err)">上次批量有 ' + S.lastFailedIds.length + ' 项失败</div>' +
      '<div class="d">' + esc(S.lastFailedIds.join("、")) + '</div></div>' +
      '<button type="button" class="wj-btn danger" data-act="retry-failed">↻ 重试失败项</button>' +
      '<button type="button" class="wj-btn" data-act="clear-failed">清除</button></div>';
  }

  function renderOfficial(tab) {
    var D = window.DLCR;
    var U = window.YJDLCUI && window.YJDLCUI.shared;
    var reg = (D && D.registry) || S.reg;
    if (!reg || reg.offline) {
      return '<div class="wj-empty">暂时取不到扩展包清单（离线或网络不通）。' +
        '<br>已安装的包不受影响，可直接使用。<br>' +
        '<button type="button" class="wj-btn" data-act="reload-registry" style="margin-top:10px">重试拉取</button></div>';
    }
    var label = tab === "worlds" ? "同人世界" : "DLC / 扩展包";
    var pkgs = (reg.packages || []).filter(function (p) {
      return tab === "worlds" ? String(p.id).indexOf("canon-") === 0 : String(p.id).indexOf("canon-") !== 0;
    });
    var installed = D.installedList();
    var html = U.renderCategoryHTML(label, pkgs, installed);
    html += '<div class="wj-toolbar">' +
      '<label style="display:flex;align-items:center;gap:5px;cursor:pointer">' +
      '<input type="checkbox" id="wjSelectAll" style="width:15px;height:15px"> 全选可下载</label>' +
      '<span id="wjPickInfo" style="opacity:.7">已选 0 个</span>' +
      '<button type="button" class="wj-btn primary spacer" id="wjBatchBtn" disabled>⬇ 下载所选</button>' +
      '</div>' + retryBarHTML();
    html += '<div class="wj-grid">';
    for (var i = 0; i < pkgs.length; i++) {
      var p = pkgs[i];
      var st = D.installStateOf ? D.installStateOf(p.id) : (installed[p.id] ? "installed" : "not-installed");
      var up = D.updateStateOf ? D.updateStateOf(p.id) : "unknown";
      var stateBadge = '<div class="wj-badges" style="margin-bottom:8px">' +
        '<span class="wj-badge muted">' + esc(st === "installed" ? "installed · 已安装" : st === "update-available" ? "update-available · 可更新" : "not-installed · 未安装") + '</span>' +
        '<span class="wj-badge muted">' + esc(up === "has-update" ? "has-update" : up === "up-to-date" ? "up-to-date" : "update-state: unknown") + '</span>' +
        '</div>';
      html += '<div class="wj-card">' + stateBadge + U.renderCardHTML(p, !!installed[p.id]) + '</div>';
    }
    html += '</div>';
    html += '<div style="font-size:11.5px;opacity:.65;margin-top:10px;line-height:1.7">' +
      '下载通道：本机同源 → ghproxy.net → ghfast.top → raw → jsDelivr（末位兜底），强制 SHA-256 校验；' +
      '单世界优先独立分片（真省流量），无分片时提示后退回整包。支持 Range 通道时按 256KB 分片下载并暂存断点，' +
      '失败重试从断点继续；镜像忽略 Range 时自动回退整包下载，合并后统一校验，不污染缓存与索引。</div>';
    return html;
  }

  function renderPlugins() {
    var PR = window.PluginRuntime;
    var list = S.plugins || (PR && PR.list ? PR.list() : []);
    var html = '<div class="wj-banner"><div><div class="t">③ 插件 · PluginRuntime 运行时插件</div>' +
      '<div class="d">只收录通过 PluginRuntime 校验、挂在 7 个扩展点（story:turn-start / story:turn-end / world:init / ' +
      'prompt:inject / status:extend / ui:panel / world:var-change）上的运行时插件。' +
      '玩家上架的单文件 HTML 工具请去 <b>④ 玩家分享 → 辅助器</b>。</div></div></div>';
    html += '<div class="wj-toolbar">' +
      '<button type="button" class="wj-btn" data-act="plugin-discover">🔄 授权目录重新发现</button>' +
      '<button type="button" class="wj-btn" data-act="plugin-guide">📖 查看插件规范</button>' +
      '<a class="wj-btn purple spacer" href="' + ENTRY.page.replace("workshop.html", "xiaoyun.html") + '?goto=forge">去' + esc(ENTRY.forgeTitle) + '授权 →</a>' +
      '</div>';
    if (!list.length) {
      html += '<div class="wj-empty">当前还没有发现已加载的运行时插件。<br>' +
        '桌面 Chrome / Edge 可授权项目文件夹后由 PluginRuntime 自动发现；手机 / APK 无目录授权时请走导出作品包路径。</div>';
      return html;
    }
    html += '<div class="wj-grid">';
    list.forEach(function (p) {
      html += '<div class="wj-card">' +
        '<div class="wj-card-head"><div><h3>' + esc(p.name || p.id) + '</h3>' +
        '<div class="wj-author">' + esc(p.author || "未署名") + ' · v' + esc(p.version || "0.0.0") + '</div></div>' +
        '<span class="wj-badge ' + (p.enabled ? "ok" : "muted") + '">' + (p.enabled ? "已启用" : "已停用") + '</span></div>' +
        '<div class="wj-badges">' + (p.capabilities || []).map(function (c) { return '<span class="wj-badge">' + esc(c) + '</span>'; }).join("") + '</div>' +
        '<div class="wj-summary">' + esc(p.desc || "无简介") + '</div>' +
        '<div class="wj-meta"><span>id: ' + esc(p.id) + '</span><span>扩展点: ' + esc((p.hooks || []).join(" / ") || "无") + '</span></div>' +
        (p.error ? '<div class="wj-desc" style="color:var(--wj-err)">错误：' + esc(p.error) + '</div>' : '') +
        '<div class="wj-actions"><button type="button" class="wj-btn" data-act="plugin-toggle" data-plugin-id="' + esc(p.id) + '">' +
        (p.enabled ? "停用" : "启用") + '</button></div></div>';
    });
    html += '</div>';
    return html;
  }

  function renderShare() {
    var items = S.shareItems.filter(function (it) {
      return S.subKind === "all" || it.kind === S.subKind;
    });
    var installed = readWorkInstalled();
    var html = '<div class="wj-banner"><div><div class="t">④ 玩家分享 · 7 个二级类</div>' +
      '<div class="d">物理底仓 <b>community/works/</b>（唯一写入点），本页通过 catalog.json 与 工坊/index.json 读取；' +
      '地图/存档/角色/世界书/预设/正则下载后直接调用引擎既有导入器；辅助器为独立单文件 HTML 工具，' +
      '下载到本机并在沙箱面板打开，不写入引擎安装状态。作品由玩家自行上传，下载前请阅读明文、自查密钥。</div></div>' +
      '<button type="button" class="wj-btn primary" data-act="open-publish">＋ 发布我的作品</button></div>';
    if (!items.length) {
      html += '<div class="wj-empty">该分类下还没有玩家作品。<br>点右上角「＋ 发布我的作品」分享你的第一个作品。</div>';
      return html;
    }
    html += '<div class="wj-grid">';
    items.forEach(function (it) {
      var inst = installed[it.slug];
      var idx = S.indexById["work@" + it.slug] || {};
      var bytes = Number(it.size || idx.bytes) || 0;
      var sha = it.hash || idx.sha256 || "";
      var longSummary = String(it.summary || "").length > 90;
      var desc = longSummary
        ? '<details><summary>展开简介</summary><div class="wj-desc">' + esc(it.summary) + '</div></details>'
        : (it.summary ? '<div class="wj-summary">' + esc(it.summary) + '</div>' : '');
      html += '<div class="wj-card">' +
        '<div class="wj-card-head"><div><h3>' + esc(it.title || it.slug) + '</h3>' +
        '<div class="wj-author">' + esc(it.author || "匿名玩家") + ' · ' + esc(KIND_LABEL[it.kind] || it.kind) + '</div></div>' +
        '<span class="wj-badge ' + (inst ? "ok" : "muted") + '">' + (inst ? "已安装" : "未安装") + '</span></div>' +
        '<div class="wj-badges">' +
        '<span class="wj-badge">' + esc(KIND_LABEL[it.kind] || it.kind) + '</span>' +
        '<span class="wj-badge muted">来源：社区</span>' +
        (it.kind === "assistant" ? '<span class="wj-badge muted">独立工具 · 不写入引擎</span>' : '') +
        (sha ? '<span class="wj-badge">已校验哈希</span>' : '') +
        '</div>' +
        '<div class="wj-meta"><span>大小 ' + kb(bytes) + '</span><span>版本 ' + esc(it.version || idx.version || "1.0.0") + '</span>' +
        '<span>更新状态：unknown</span>' + (it.createdAt ? '<span>' + esc(String(it.createdAt).slice(0, 10)) + '</span>' : '') + '</div>' +
        desc +
        (it.readme ? '<div class="wj-desc">说明：<a href="#" data-act="work-readme" data-slug="' + esc(it.slug) + '" style="color:var(--wj-gold-soft)">查看 README</a></div>' : '') +
        '<div class="wj-actions">' +
        (it.kind === "assistant"
          ? '<button type="button" class="wj-btn primary" data-act="work-open" data-slug="' + esc(it.slug) + '">▶ 下载并打开工具</button>'
          : inst
            ? '<button type="button" class="wj-btn" data-act="work-install" data-slug="' + esc(it.slug) + '">重新下载安装</button>' +
              '<button type="button" class="wj-btn danger" data-act="work-remove" data-slug="' + esc(it.slug) + '">移除标记</button>'
            : '<button type="button" class="wj-btn primary" data-act="work-install" data-slug="' + esc(it.slug) + '">⚡ 一键下载安装</button>') +
        '<button type="button" class="wj-btn spacer" data-act="work-download" data-slug="' + esc(it.slug) + '">下载文件</button>' +
        '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function refreshBatchUI(root) {
    var boxes = root.querySelectorAll(".yjDlcPick");
    var checked = root.querySelectorAll(".yjDlcPick:checked").length;
    var info = document.getElementById("wjPickInfo");
    var btn = document.getElementById("wjBatchBtn");
    var all = document.getElementById("wjSelectAll");
    if (info) info.textContent = "已选 " + checked + " 个";
    if (btn) {
      btn.disabled = !(checked > 0) || S.busy;
      btn.textContent = checked > 0 ? "⬇ 下载所选 " + checked + " 个" : "⬇ 下载所选";
    }
    if (all && boxes.length) {
      all.checked = checked === boxes.length;
      all.indeterminate = checked > 0 && checked < boxes.length;
    }
  }

  function render() {
    renderTabs();
    var box = document.getElementById("wjContent");
    if (!box) return;
    if (S.tab === "worlds" || S.tab === "dlc") box.innerHTML = renderOfficial(S.tab);
    else if (S.tab === "plugins") box.innerHTML = renderPlugins();
    else box.innerHTML = renderShare();
    refreshBatchUI(box);
  }

  /* ---------- 官方包 / 单世界操作 ---------- */
  function onProgress(p, label) {
    if (!p) return;
    if (p.stage === "range") {
      var pct = p.totalBytes ? Math.floor(p.doneBytes * 100 / p.totalBytes) : 0;
      status("正在" + (p.resumed ? "断点续传" : "分片下载") + "「" +
        (label || (p.world && p.world.n) || (p.pkg && p.pkg.name) || "") + "」… " +
        pct + "%（" + kb(p.doneBytes) + " / " + kb(p.totalBytes) + "，通道 " + p.channel +
        "，分片 " + p.chunksDone + "/" + p.chunksTotal + "；失败可从断点继续）");
    } else if (p.stage === "download") {
      status("正在下载「" + (label || (p.world && p.world.n) || (p.pkg && p.pkg.name) || "") + "」…（" +
        kb((p.world && p.world.bytes) || (p.pkg && p.pkg.bytes) || 0) + "）");
    } else if (p.stage === "store") status("正在写入本机缓存…");
    else if (p.stage === "inject") status("正在装载世界内容…");
    else if (p.channel) status("下载通道：" + p.channel);
  }
  async function doInstallPkg(pkgId) {
    if (S.busy) return;
    S.busy = true;
    try {
      var res = await window.DLCR.install(pkgId, { onProgress: onProgress });
      toast("已安装「" + res.pkg.name + "」，" + (res.pkg.genres || []).length + " 个世界即刻可用", "success");
      status("安装完成。", "ok");
      render();
    } catch (e) {
      status("安装失败：" + (e && e.message) + "。已下载分片保留，点「重试」将从断点继续；无 Range 通道则重试整包。", "err");
      toast("安装失败：" + (e && e.message), "error");
    } finally { S.busy = false; render(); }
  }
  async function doUninstallPkg(pkgId) {
    if (S.busy) return;
    S.busy = true;
    try {
      await window.DLCR.uninstall(pkgId);
      toast("已卸载，刷新页面后完全生效。", "success");
      status("已卸载，刷新页面后生效。", "ok");
    } catch (e) { status("卸载失败：" + (e && e.message), "err"); }
    finally { S.busy = false; render(); }
  }
  async function doInstallWorld(genre) {
    if (S.busy) return;
    S.busy = true;
    try {
      var res = await window.DLCR.installWorld(genre, { onProgress: onProgress });
      var name = (res.world && res.world.n) || genre;
      toast(res.fallback ? "「" + name + "」暂无独立包，已用整包兜底安装" : "已安装单世界「" + name + "」", "success");
      status(res.fallback ? "已用整包兜底安装「" + name + "」。" : "单世界「" + name + "」安装完成。", "ok");
    } catch (e) {
      status("单世界安装失败：" + (e && e.message) + "。已下载分片保留，点「重试」将从断点继续；无 Range 通道则重试整包。", "err");
      toast("单世界安装失败：" + (e && e.message), "error");
    } finally { S.busy = false; render(); }
  }
  async function doUninstallWorld(genre) {
    if (S.busy) return;
    S.busy = true;
    try {
      var r = await window.DLCR.uninstallWorld(genre);
      var msg = !r.removed ? "该世界随整包安装；要移除请卸载所属整包。"
        : (r.stillFromBundle ? "已移除独立分片，但该世界仍随整包安装。" : "已卸载该世界，刷新页面后生效。");
      toast(msg, "success");
      status(msg, "ok");
    } catch (e) { status("卸载该世界失败：" + (e && e.message), "err"); }
    finally { S.busy = false; render(); }
  }
  async function doDownloadCategory(catName) {
    if (S.busy) return;
    var reg = window.DLCR.registry || S.reg;
    var installed = window.DLCR.installedList();
    var ids = ((reg && reg.packages) || []).filter(function (p) {
      return window.YJDLCUI.shared.categoryOf(p) === catName && !installed[p.id];
    }).map(function (p) { return p.id; });
    if (!ids.length) { toast("「" + catName + "」已全部安装。"); return; }
    await runBatch(ids);
  }
  async function runBatch(ids) {
    if (S.busy) return;
    status("准备批量下载 " + ids.length + " 个扩展包…");
    var host = {
      busy: false, lastFailedIds: S.lastFailedIds,
      status: status, render: render, toast: toast
    };
    /* 让 render() 期间保持 busy，由 shared.runBatchInstall 统一管理 */
    S.busy = true;
    var res = await window.YJDLCUI.shared.runBatchInstall(host, ids);
    S.lastFailedIds = host.lastFailedIds;
    S.busy = false;
    render();
    return res;
  }

  /* ---------- ④ 玩家分享：下载与按 kind 分派安装 ---------- */
  function findShareItem(slug) {
    return S.shareItems.filter(function (it) { return it.slug === slug; })[0] ||
      (S.indexById["work@" + slug] ? { slug: slug, title: S.indexById["work@" + slug].name, kind: S.indexById["work@" + slug].kind } : null);
  }
  function resolveWorkAsset(item, slug) {
    var idx = S.indexById["work@" + slug] || {};
    return item.package || item.file || idx.file ||
      (window.GithubClient && window.GithubClient.worksPath ? window.GithubClient.worksPath(slug, "package.zip") : "");
  }
  async function fetchWorkAsset(item, slug) {
    return await window.GithubClient.getWorkAssetBytes(resolveWorkAsset(item, slug));
  }
  function assetFileName(item, slug, bytes) {
    if (window.YJWorkshopAdapters && window.YJWorkshopAdapters.fileNameOf) {
      try { return window.YJWorkshopAdapters.fileNameOf(item, bytes); } catch (e) {}
    }
    var p = resolveWorkAsset(item, slug);
    var ext = String(p.split(".").pop() || "zip");
    return (item.title || slug) + "." + ext;
  }
  async function doWorkDownload(slug) {
    var item = findShareItem(slug);
    if (!item) return;
    try {
      var r = await fetchWorkAsset(item, slug);
      if (!r.ok) throw new Error(r.error || "下载失败");
      downloadBlob(new Blob([r.bytes], { type: "application/octet-stream" }), assetFileName(item, slug, r.bytes));
      toast("已下载「" + (item.title || slug) + "」到本机。", "success");
    } catch (e) {
      status("下载失败：" + (e && e.message), "err");
      toast("下载失败：" + (e && e.message), "error");
    }
  }
  async function doWorkInstall(slug) {
    var item = findShareItem(slug);
    if (!item) return;
    if (S.busy) return;
    S.busy = true;
    status("正在下载「" + (item.title || slug) + "」…");
    try {
      var r = await fetchWorkAsset(item, slug);
      if (!r.ok) throw new Error(r.error || "下载失败");
      var bytes = r.bytes;
      var text = "";
      try { text = new TextDecoder("utf-8").decode(bytes); } catch (e2) {}
      /* 有 hash 时强制校验（与 update-latest / DLC 同口径） */
      var sha = item.hash || (S.indexById["work@" + slug] || {}).sha256 || "";
      if (sha && text && window.yjDLC && window.yjDLC.verifySha && !window.yjDLC.verifySha(text, sha)) {
        throw new Error("SHA-256 校验不通过，已中止安装");
      }
      var kind = item.kind || (S.indexById["work@" + slug] || {}).kind || "assistant";
      var msg = "";
      var installed = false;
      if (["map", "save", "character", "assistant"].indexOf(kind) >= 0) {
        /* 四类真导入 / 诚实打开适配器：只有确认写入引擎才 installed=true */
        var A = window.YJWorkshopAdapters;
        if (!A || !A.install) throw new Error("玩家分享适配器未就绪（js/workshop-adapters.js）");
        var res = await A.install(kind, item, bytes);
        if (!res || !res.ok) throw new Error((res && res.msg) || "导入失败");
        msg = res.msg;
        installed = !!res.installed;
      } else if (kind === "preset" && text.trim().charAt(0) === "{") {
        await ensureScript("js/preset-io.js?v=7.8.9");
        window.YunjingPresetIO.importText(text, item.title || slug);
        msg = "已导入预设「" + item.title + "」（可在预设面板替换或还原内置）";
        installed = true;
      } else if (kind === "regex" && text.trim().charAt(0) === "{") {
        await ensureScript("js/regex-io.js?v=7.8.9");
        window.YunjingRegexIO.importText(text, item.title || slug);
        msg = "已导入正则「" + item.title + "」（可在正则面板启停）";
        installed = true;
      } else if (kind === "worldbook" && text.trim().charAt(0) === "{") {
        var data = JSON.parse(text);
        var dlc = data.id && data.name ? data : {
          id: "share-" + slug, name: item.title || slug,
          description: item.summary || "", knowledgeItems: data.knowledgeItems || data.items || []
        };
        await ensureScript("js/dlc-manager.js?v=7.8.9");
        var mgr = window.storyDLCManager || window.StoryDLCManager;
        if (mgr && mgr.importDLC) {
          mgr.importDLC(dlc);
          msg = "已导入世界书「" + item.title + "」（默认未激活，可在知识包面板启用）";
          installed = true;
        } else throw new Error("知识包模块未就绪");
      } else {
        /* 非 JSON 的兜底：诚实下载文件并给出对应手动路径，不伪造"已安装" */
        downloadBlob(new Blob([bytes], { type: "application/octet-stream" }), assetFileName(item, slug, bytes));
        var guide = {
          map: "请在舆图面板按对应世界的分区导入",
          save: "请在「创作室 → 书架 → 导入单档」中选择该文件",
          character: "请在角色卡互通面板导入该角色卡",
          assistant: "请用浏览器直接打开该单文件 HTML 工具",
          worldbook: "请在知识包面板导入 DLC JSON",
          preset: "请在预设面板导入预设 JSON",
          regex: "请在正则面板导入正则 JSON"
        }[kind] || "请按该分类 README 手动导入";
        msg = "已下载「" + (item.title || slug) + "」；" + guide;
      }
      var inst = readWorkInstalled();
      if (installed) inst[slug] = { kind: kind, at: Date.now(), size: bytes.length };
      else delete inst[slug];
      writeWorkInstalled(inst);
      status(msg, "ok");
      toast(msg, "success");
    } catch (e) {
      status("安装失败：" + (e && e.message), "err");
      toast("安装失败：" + (e && e.message), "error");
    } finally { S.busy = false; render(); }
  }

  /* ---------- 发布弹窗（DOC1 §5.2 校验 + 有/无 token 两条等价路径） ---------- */
  var pubFile = null;
  function openPublish() {
    var m = document.getElementById("wjPublishModal");
    if (m) m.style.display = "flex";
    setPubLog("填写信息并选择文件；上传前会自动扫描密钥与隐私字段。");
  }
  function closePublish() {
    var m = document.getElementById("wjPublishModal");
    if (m) m.style.display = "none";
  }
  function setPubLog(msg, bad) {
    var el = document.getElementById("wjPubLog");
    if (el) { el.textContent = msg; el.style.color = bad ? "var(--wj-err)" : "var(--wj-ok)"; }
  }
  function pubFields() {
    return {
      kind: document.getElementById("wjPubKind").value,
      title: document.getElementById("wjPubTitle").value.trim(),
      author: document.getElementById("wjPubAuthor").value.trim(),
      summary: document.getElementById("wjPubSummary").value.trim(),
      token: document.getElementById("wjPubToken").value.trim()
    };
  }
  function validatePublish(f) {
    if (!pubFile) throw new Error("请先选择要发布的文件");
    if (!f.title) throw new Error("请填写作品名");
    if (pubFile.size > 100 * 1048576) throw new Error("单文件超过 100MB（GitHub contents API 上限），请改用外链");
    if (pubFile.size > 20 * 1048576) throw new Error("单文件建议 <20MB，请精简或改用外链");
    var ext = (pubFile.name.split(".").pop() || "").toLowerCase();
    var wantJson = ["map", "save", "character", "worldbook", "preset", "regex"].indexOf(f.kind) >= 0;
    if (wantJson && ext !== "json") throw new Error("「" + KIND_LABEL[f.kind] + "」类要求 .json 文件，当前为 ." + ext);
    if (f.kind === "assistant" && ext !== "html" && ext !== "htm") {
      throw new Error("「辅助器」要求单文件 .html 工具，当前为 ." + ext);
    }
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var b64 = String(r.result || "").split(",")[1] || "";
        /* 必须解码后再扫描：直接扫 data URL 的 base64 会漏掉明文密钥 */
        var text = "";
        try {
          var bin = atob(b64), u8 = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          text = new TextDecoder("utf-8").decode(u8);
        } catch (e) {}
        if (SECRET_PAT.test(text)) { reject(new Error("检测到疑似 API Key / 密码 / 隐私字段，请删除后重传")); return; }
        if (wantJson) {
          try { JSON.parse(text); }
          catch (e) { reject(new Error("JSON 解析失败，请检查文件格式")); return; }
        }
        resolve(b64);
      };
      r.onerror = function () { reject(new Error("读取文件失败")); };
      r.readAsDataURL(pubFile);
    });
  }
  function publishInfo(f) {
    var stamp = Date.now();
    var base = (f.title || "work").replace(/[^\w\u4e00-\u9fa5-]+/g, "_").slice(0, 28);
    return {
      slug: stamp + "-" + base,
      title: f.title, author: f.author || "匿名玩家", kind: f.kind,
      createdAt: new Date().toISOString(), summary: f.summary,
      size: pubFile.size, hash: ""
    };
  }
  function exportPackage(info, b64) {
    var manifest = {
      schema: "yj-workshop-export/1",
      note: "无 token 手动上传包：请把 community/works/<时间戳>-<slug>/ 下的文件提交到 GitHub 仓库并发 PR，详见 工坊/README.md。",
      info: info,
      files: [
        { name: pubFile.name, b64: b64 },
        { name: "meta.json", json: { slug: info.slug, title: info.title, author: info.author, kind: info.kind, createdAt: info.createdAt, size: info.size } },
        { name: "README.md", text: "<!--YJ_INTRO-->\n" + (info.summary || info.title) + "\n<!--/YJ_INTRO-->\n<!--YJ_FEATURE-->\n" + KIND_LABEL[info.kind] + "\n<!--/YJ_FEATURE-->\n<!--YJ_CONTENT-->\n" + pubFile.name + "\n<!--/YJ_CONTENT-->\n<!--YJ_PACKAGE-->\n" + pubFile.name + " · " + info.size + " B\n<!--/YJ_PACKAGE-->\n" }
      ]
    };
    downloadBlob(new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" }), info.slug + ".export.json");
    setPubLog("已导出作品包 " + info.slug + ".export.json。请 Fork 仓库 → 放入 community/works/" + info.slug +
      "/ → 在 catalog.json 追加条目 → 发 PR；与有 token 直推结果一致。");
    toast("作品包已导出，按提示手动 PR 即可", "success");
  }
  async function doPublish(forceExport) {
    try {
      var f = pubFields();
      var b64 = await validatePublish(f);
      var info = publishInfo(f);
      if (!f.token || forceExport) { exportPackage(info, b64); return; }
      var GC = window.GithubClient;
      GC.setToken(f.token);
      setPubLog("正在验证 token…");
      var who = await GC.whoami();
      if (!who.ok) { setPubLog("token 验证失败：" + (who.error || "请检查权限"), true); return; }
      info.author = f.author || who.login;
      setPubLog("正在写入 community/works/" + info.slug + "/ …");
      var res = await GC.publishWork(info, [{ name: pubFile.name, b64: b64 }]);
      if (!res.ok) { setPubLog("上传失败：" + (res.error || "网络/权限"), true); return; }
      setPubLog("上传成功：" + res.path + "。已写入唯一底仓与清单，正在刷新列表…");
      toast("作品发布成功", "success");
      pubFile = null;
      var fi = document.getElementById("wjPubFile");
      if (fi) fi.value = "";
      document.getElementById("wjPubFileName").textContent = "点击选择文件，或拖入此处";
      await reloadShare();
      closePublish();
    } catch (e) { setPubLog(e && e.message ? e.message : String(e), true); }
  }

  function applyShareItems(GC, items, idxItems) {
    S.indexById = {};
    (idxItems || []).forEach(function (it) { S.indexById[it.id] = it; });
    S.shareItems = (items || []).map(function (it) {
      var idx = S.indexById["work@" + it.slug] || {};
      return Object.assign({}, it, {
        kind: GC.normalizeKind ? GC.normalizeKind(it.kind) : it.kind,
        version: it.version || idx.version || "1.0.0",
        hash: it.hash || idx.sha256 || ""
      });
    });
  }
  async function reloadShare(backgroundRemote) {
    var GC = window.GithubClient;
    if (!GC) return;
    /* 先用随包同源清单秒开渲染，远端 GitHub 目录在后台刷新，避免匿名限流/弱网拖住首屏 */
    var idxRes = await GC.loadWorkshopIndex().catch(function () { return { items: [] }; });
    var localItems = [];
    try {
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
      var lr = await fetch('community/works/catalog.json?_=' + Date.now(), {
        cache: 'no-store', signal: ctl ? ctl.signal : undefined
      });
      if (lr.ok) {
        var lo = await lr.json();
        localItems = Array.isArray(lo) ? lo : (Array.isArray(lo.items) ? lo.items : []);
      }
      if (timer) clearTimeout(timer);
    } catch (e) {}
    if (!localItems.length) localItems = (idxRes.items || []).filter(function (i) { return i.source === "catalog"; });
    applyShareItems(GC, localItems, idxRes.items || []);
    render();
    if (backgroundRemote === false) return;
    GC.listWorks().then(function (res) {
      if (res && res.ok && res.items && res.items.length) {
        applyShareItems(GC, res.items, idxRes.items || []);
        render();
      }
    }).catch(function () {});
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    document.getElementById("wjTabs").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tab]");
      if (!b) return;
      S.tab = b.getAttribute("data-tab");
      if (S.tab !== "share") S.subKind = "all";
      syncRoute(); render();
    });
    document.getElementById("wjSubTabs").addEventListener("click", function (e) {
      var b = e.target.closest("[data-sub]");
      if (!b) return;
      S.subKind = b.getAttribute("data-sub");
      syncRoute(); render();
    });
    document.getElementById("wjContent").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-act]");
      if (!btn) return;
      var act = btn.getAttribute("data-act");
      var pkg = btn.getAttribute("data-pkg-id");
      var genre = btn.getAttribute("data-genre");
      var slug = btn.getAttribute("data-slug");
      if (act === "install") return doInstallPkg(pkg);
      if (act === "uninstall") return doUninstallPkg(pkg);
      if (act === "install-world") return doInstallWorld(genre);
      if (act === "uninstall-world") return doUninstallWorld(genre);
      if (act === "download-category") return doDownloadCategory(btn.getAttribute("data-cat"));
      if (act === "retry-failed") return runBatch(S.lastFailedIds.slice());
      if (act === "clear-failed") { S.lastFailedIds = []; return render(); }
      if (act === "reload-registry") return loadData();
      if (act === "open-publish") return openPublish();
      if (act === "work-install" || act === "work-open") return doWorkInstall(slug);
      if (act === "work-download") return doWorkDownload(slug);
      if (act === "work-remove") {
        var inst = readWorkInstalled(); delete inst[slug]; writeWorkInstalled(inst);
        toast("已移除本机安装标记"); return render();
      }
      if (act === "work-readme") {
        e.preventDefault();
        var it = findShareItem(slug);
        if (it && it.readme) {
          var url = "https://raw.githubusercontent.com/AYun07/yunjing/main/" +
            it.readme.split("/").map(encodeURIComponent).join("/");
          window.open(url, "_blank");
        }
        return;
      }
      if (act === "plugin-guide") {
        var guide = window.PluginRuntime && window.PluginRuntime.authoringGuide
          ? window.PluginRuntime.authoringGuide() : "插件清单：plugins/<id>/plugin.json + plugin.js";
        status(String(Array.isArray(guide) ? guide.join("\n") : guide), "ok");
        return;
      }
      if (act === "plugin-discover") {
        var PR = window.PluginRuntime;
        if (!PR || !PR.discoverFromFileBridge) { toast("插件运行时未就绪", "error"); return; }
        status("正在从授权目录发现插件…");
        PR.discoverFromFileBridge().then(function (r) {
          S.plugins = PR.list ? PR.list() : [];
          status(r && r.ok ? "已发现 " + r.count + " 个插件。" : "发现未成功：" + ((r && r.reason) || "需先授权项目目录"), r && r.ok ? "ok" : "err");
          render();
        });
        return;
      }
      if (act === "plugin-toggle") {
        var pid = btn.getAttribute("data-plugin-id");
        var PR2 = window.PluginRuntime;
        var cur = (S.plugins || []).filter(function (p) { return p.id === pid; })[0];
        if (!PR2 || !cur) return;
        PR2.setEnabled(pid, !cur.enabled);
        S.plugins = PR2.list ? PR2.list() : [];
        toast("插件「" + cur.name + "」已" + (cur.enabled ? "停用" : "启用"));
        render();
      }
    });
    var content = document.getElementById("wjContent");
    content.addEventListener("change", function (e) {
      if (e.target.classList && e.target.classList.contains("yjDlcPick")) refreshBatchUI(content);
      if (e.target.id === "wjSelectAll") {
        var boxes = content.querySelectorAll(".yjDlcPick");
        for (var i = 0; i < boxes.length; i++) boxes[i].checked = e.target.checked;
        refreshBatchUI(content);
      }
    });
    content.addEventListener("click", function (e) {
      if (e.target.id === "wjBatchBtn") {
        var checked = content.querySelectorAll(".yjDlcPick:checked");
        var ids = [];
        for (var i = 0; i < checked.length; i++) ids.push(checked[i].getAttribute("data-pkg-id"));
        runBatch(ids);
      }
    });
    /* 发布弹窗 */
    document.getElementById("wjPubClose").onclick = closePublish;
    document.getElementById("wjPubModal") && (document.getElementById("wjPubModal").onclick = function (e) {
      if (e.target === this) closePublish();
    });
    var fi = document.getElementById("wjPubFile"), drop = document.getElementById("wjPubDrop");
    if (fi) fi.onchange = function () {
      pubFile = (fi.files || [])[0] || null;
      document.getElementById("wjPubFileName").textContent = pubFile
        ? pubFile.name + "（" + kb(pubFile.size) + "）" : "点击选择文件，或拖入此处";
    };
    if (drop) {
      drop.onclick = function (e) { if (e.target !== fi) fi.click(); };
      drop.addEventListener("dragover", function (e) { e.preventDefault(); });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        pubFile = (e.dataTransfer.files || [])[0] || null;
        document.getElementById("wjPubFileName").textContent = pubFile
          ? pubFile.name + "（" + kb(pubFile.size) + "）" : "点击选择文件，或拖入此处";
      });
    }
    document.getElementById("wjPubSubmit").onclick = function () { doPublish(false); };
    document.getElementById("wjPubExport").onclick = function () { doPublish(true); }; /* 无 token 等价路径，始终导出 */
  }

  async function loadData() {
    status("正在加载内容清单…");
    try {
      await window.DLCR.loadRegistry();
      S.reg = window.DLCR.registry;
    } catch (e) { console.warn("[workshop] registry", e); }
    try {
      if (window.PluginRuntime && window.PluginRuntime.list) S.plugins = window.PluginRuntime.list();
    } catch (e) {}
    await reloadShare();
    render();
    if (S.reg && S.reg.offline) status("离线态：仅展示已装内容与本机缓存作品。", "err");
    else status("内容清单已就绪。", "ok");
  }

  var WS = {
    state: S,
    init: async function () {
      parseRoute();
      bind();
      render();
      await loadData();
    },
    render: render,
    openTab: function (tab, subKind) {
      S.tab = tab;
      S.subKind = subKind || "all";
      syncRoute(); render();
    },
    reload: loadData
  };
  window.YJWorkshopUI = WS;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { WS.init(); });
  else WS.init();
})();
