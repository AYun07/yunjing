/* 云境 · DLC 内容管理界面（v7.7.1 新增；v7.8.9 支持大类下载全部与单世界单独下载）
 * 玩家在这里浏览、下载、安装、卸载「世界内容 DLC」。
 * 与 js/dlc-manager.js 的「DLC 知识包」是两套 UI：
 *   · 知识包 = 玩家自建的世界观资料（本地数据）
 *   · 内容包 = 官方世界（从 GitHub 仓库下载的完整世界）
 * 两者入口分开，避免玩家混淆。
 *
 * v7.8.9（DOC3）：
 *   · 大类卡片「下载全部」→ 勾选该类未安装包，复用 doBatchInstall
 *   · 世界列表「单独下载」→ 优先下载单世界分片（真省流量）；无分片时提示后走整包兜底
 *   · 批量进度显示 i/N + 当前包名 + 成功/失败数，单失败不中断，末尾可「重试失败项」
 *   · 诚实边界：不做真断点续传，靠多通道 + SHA-256 校验保证可靠
 */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function kb(bytes) {
    var n = Number(bytes) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(2) + " MB";
    if (n >= 1024) return (n / 1024).toFixed(0) + " KB";
    return n + " B";
  }
  function toast(msg, type) {
    try {
      if (typeof window.showToast === "function") return window.showToast(msg, type);
    } catch (e) {}
    console.log("[dlc-ui]", type || "info", msg);
  }

  var UI = {
    modal: null,
    busy: false,
    lastFailedIds: [],   // 上一轮批量失败项，供「重试失败项」使用

    /* ---------- 入口 ---------- */
    open() {
      this.ensure();
      this.render();
      if (this.modal) this.modal.style.display = "flex";
      this.loadRegistryAndRender();
    },
    close() {
      if (this.modal) this.modal.style.display = "none";
    },

    ensure() {
      if (this.modal) return;
      var m = document.createElement("div");
      m.id = "yjDlcModal";
      m.className = "modal-overlay";
      m.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;" +
        "justify-content:center;overflow:auto;padding:18px;background:rgba(0,0,0,.62)";
      m.addEventListener("click", function (e) {
        if (e.target === m) UI.close();
      });
      document.body.appendChild(m);
      this.modal = m;
    },

    /* ---------- 大类卡片：按大类一键下载全部（DOC3 §2.3 / §3.1） ---------- */
    categoryHTML(label, pkgs, installed) {
      var todo = pkgs.filter(function (p) { return !installed[p.id]; });
      var worldCount = todo.reduce(function (s, p) { return s + (p.worlds || []).length; }, 0);
      var bytes = todo.reduce(function (s, p) { return s + (p.bytes || 0); }, 0);
      var allDone = todo.length === 0;
      return '<div style="border:1px solid rgba(201,168,106,.3);border-radius:11px;' +
        'padding:11px 14px;margin-bottom:10px;background:rgba(201,168,106,.05);' +
        'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
        '<div style="min-width:0">' +
        '<div style="font-size:14px;font-weight:600;color:#f0d9a8">' + esc(label) + '</div>' +
        '<div style="font-size:11.5px;opacity:.72;margin-top:3px">' +
        '共 ' + pkgs.length + ' 个包 / ' + pkgs.reduce(function (s, p) { return s + (p.worlds || []).length; }, 0) +
        ' 个世界' + (allDone ? ' · 已全部安装' : ' · 待下载 ' + todo.length + ' 个包（' + worldCount + ' 个世界，' + kb(bytes) + '）') +
        '</div></div>' +
        '<button type="button" data-act="download-category" data-cat="' + esc(label) + '" ' +
        (allDone ? 'disabled ' : '') +
        'style="padding:7px 14px;border-radius:8px;border:1px solid rgba(201,168,106,.5);' +
        'background:' + (allDone ? 'rgba(255,255,255,.04)' : 'rgba(201,168,106,.16)') + ';' +
        'color:' + (allDone ? '#8a8070' : '#f0d9a8') + ';' + (allDone ? 'cursor:not-allowed' : 'cursor:pointer') +
        ';font-size:12.5px;white-space:nowrap">' +
        (allDone ? '已全部安装' : '⬇ 下载全部 ' + todo.length + ' 个包（' + worldCount + ' 个世界，合计 ' + kb(bytes) + '）') +
        '</button></div>';
    },

    /* ---------- 渲染 ---------- */
    render() {
      if (!this.modal) return;
      var D = window.DLCR;
      var reg = (D && D.registry) ? D.registry : null;
      var installed = (D && D.installedList) ? D.installedList() : {};
      var core = (reg && reg.core && reg.core.genres) || [];

      var html = '<div class="modal-box wide" style="max-width:920px;width:min(920px,96vw);' +
        'max-height:calc(100vh - 36px);overflow:auto;background:#1a1712;color:#e8dcc8;' +
        'border:1px solid rgba(201,168,106,.45);border-radius:14px;padding:18px 20px;font-family:inherit">';

      html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px">' +
        '<div style="font-size:17px;font-weight:600;color:#c9a86a">📦 世界扩展包（DLC）</div>' +
        '<button type="button" class="btn-ghost" data-act="close" ' +
        'style="padding:5px 12px;border-radius:8px;border:1px solid rgba(201,168,106,.4);' +
        'background:transparent;color:#e8dcc8;cursor:pointer">关闭</button></div>';

      /* 主体说明 */
      html += '<div style="font-size:12.5px;line-height:1.7;opacity:.85;margin-bottom:14px;' +
        'padding:10px 12px;border-radius:9px;background:rgba(201,168,106,.07);' +
        'border:1px solid rgba(201,168,106,.22)">' +
        '主体内置 <b style="color:#c9a86a">' + core.length + '</b> 个世界，开箱即玩，无需下载。' +
        '其余世界既可<b style="color:#c9a86a">按大类一键下载全部</b>，也可<b style="color:#c9a86a">单独下载某一个世界</b>' +
        '（优先独立分片，真省流量）；下载源为本项目的 GitHub 仓库，装完立刻可用，装过的包会留在本机，离线也能开。' +
        '<br><span style="opacity:.7;font-size:11.5px">说明：不提供断点续传，改用多通道镜像 + SHA-256 校验与失败重试保证可靠。</span>' +
        '</div>';

      if (!reg) {
        html += '<div style="padding:24px;text-align:center;opacity:.75;font-size:13px">' +
          '正在获取扩展包列表…</div>';
      } else if (reg.offline) {
        html += '<div style="padding:18px;border-radius:9px;background:rgba(224,168,76,.1);' +
          'border:1px solid rgba(224,168,76,.35);font-size:13px;line-height:1.7">' +
          '<b>暂时取不到扩展包列表</b><br>可能是网络不通或仓库暂时不可达。' +
          '已安装的包不受影响，可直接使用。<br>' +
          '<button type="button" data-act="reload" style="margin-top:8px;padding:5px 12px;' +
          'border-radius:8px;border:1px solid rgba(201,168,106,.4);background:transparent;' +
          'color:#e8dcc8;cursor:pointer">重试</button></div>';
      } else {
        var pkgs = reg.packages || [];
        var totalBytes = pkgs.reduce(function (s, p) { return s + (p.bytes || 0); }, 0);
        html += '<div style="font-size:12px;opacity:.7;margin-bottom:10px">共 <b>' + pkgs.length +
          '</b> 个扩展包 · 合计 ' + kb(totalBytes) + ' · 全部内容都在项目 GitHub 仓库里</div>';

        /* 大类一键下载全部：同人世界 / DLC（DOC3 §2.3） */
        var canonPkgs = pkgs.filter(function (p) { return String(p.id).indexOf("canon-") === 0; });
        var otherPkgs = pkgs.filter(function (p) { return String(p.id).indexOf("canon-") !== 0; });
        if (canonPkgs.length) html += this.categoryHTML("同人世界", canonPkgs, installed);
        if (otherPkgs.length) html += this.categoryHTML("DLC / 扩展包", otherPkgs, installed);

        /* v7.8.x · 勾选批量下载：每张未安装的包卡片带一个复选框，
         * 顶部工具条可「全选可下载」并一键批量下载所选；已安装的包不出复选框。 */
        var pickable = pkgs.filter(function (p) { return !installed[p.id]; }).length;
        if (pickable) {
          html += '<div id="yjDlcBatchBar" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">' +
            '<label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;color:#e8dcc8">' +
            '<input type="checkbox" id="yjDlcSelectAll" style="width:14px;height:14px;cursor:pointer"> 全选可下载</label>' +
            '<span id="yjDlcPickInfo" style="font-size:12px;opacity:.7">已选 0 个</span>' +
            '<button type="button" id="yjDlcBatchBtn" disabled ' +
            'style="margin-left:auto;padding:6px 14px;border-radius:8px;border:1px solid rgba(201,168,106,.5);' +
            'background:rgba(201,168,106,.16);color:#f0d9a8;cursor:pointer;font-size:12.5px">⬇ 下载所选</button>' +
            '</div>';
        }
        /* 批量失败项重试入口（render 后仍保留） */
        if (this.lastFailedIds.length) {
          html += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;' +
            'padding:7px 12px;border-radius:9px;background:rgba(224,120,120,.09);' +
            'border:1px solid rgba(224,120,120,.3);font-size:12px">' +
            '<span style="color:#e8a0a0">上次批量有 ' + this.lastFailedIds.length + ' 项失败：' +
            esc(this.lastFailedIds.join("、")) + '</span>' +
            '<button type="button" data-act="retry-failed" style="margin-left:auto;padding:4px 11px;' +
            'border-radius:7px;border:1px solid rgba(224,120,120,.45);background:rgba(224,120,120,.12);' +
            'color:#f0b8b8;cursor:pointer;font-size:12px">↻ 重试失败项</button>' +
            '<button type="button" data-act="clear-failed" style="padding:4px 9px;border-radius:7px;' +
            'border:1px solid rgba(201,168,106,.3);background:transparent;color:#c9a86a;cursor:pointer;font-size:12px">清除</button>' +
            '</div>';
        }

        for (var i = 0; i < pkgs.length; i++) {
          html += this.cardHTML(pkgs[i], !!installed[pkgs[i].id]);
        }
      }

      html += '<div id="yjDlcStatus" style="margin-top:12px;font-size:12px;min-height:18px;opacity:.85"></div>';
      html += '</div>';
      this.modal.innerHTML = html;
      this.bind();
    },

    /* 世界列表行：单独下载 / 已安装徽标 + 卸载该世界（DOC3 §3.2） */
    worldRowHTML(w, pkg) {
      var D = window.DLCR;
      var src = D && D.worldSources ? D.worldSources(w.g) : { installed: D && D.isWorldInstalled ? D.isWorldInstalled(w.g) : false, shard: null, bundle: null, dual: false };
      var hasShard = !!w.file;
      var badge = '';
      if (src.dual) badge = '<span style="color:#8fd9a8">已安装 · 双来源</span>';
      else if (src.shard) badge = '<span style="color:#8fd9a8">已安装 · 单世界</span>';
      else if (src.bundle) badge = '<span style="color:#8fd9a8">已安装 · 随整包</span>';

      var actBtn;
      if (src.installed) {
        actBtn = '<button type="button" data-act="uninstall-world" data-genre="' + esc(w.g) + '" ' +
          'style="padding:4px 10px;border-radius:7px;border:1px solid rgba(224,120,120,.4);' +
          'background:rgba(224,120,120,.08);color:#e8a0a0;cursor:pointer;font-size:11.5px">卸载该世界</button>';
      } else if (hasShard) {
        actBtn = '<button type="button" data-act="install-world" data-genre="' + esc(w.g) + '" ' +
          'data-pkg-id="' + esc(pkg.id) + '" ' +
          'style="padding:4px 10px;border-radius:7px;border:1px solid rgba(201,168,106,.45);' +
          'background:rgba(201,168,106,.14);color:#f0d9a8;cursor:pointer;font-size:11.5px">单独下载</button>';
      } else {
        actBtn = '<button type="button" data-act="install-world" data-genre="' + esc(w.g) + '" ' +
          'data-pkg-id="' + esc(pkg.id) + '" title="该世界暂无独立包，将下载整包（' + kb(pkg.bytes) + '）" ' +
          'style="padding:4px 10px;border-radius:7px;border:1px solid rgba(224,168,76,.45);' +
          'background:rgba(224,168,76,.12);color:#f0d0a0;cursor:pointer;font-size:11.5px">下载整包安装</button>';
      }
      var sizeText = hasShard ? kb(w.bytes) : '整包 ' + kb(pkg.bytes);
      var fallbackHint = (!hasShard && !src.installed)
        ? ' <span style="opacity:.65">（该世界暂无独立包，将下载整包 ' + kb(pkg.bytes) + '）</span>'
        : '';
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;' +
        'padding:7px 0;border-top:1px solid rgba(201,168,106,.12)">' +
        '<div style="min-width:0;flex:1">' +
        '<span style="font-size:12.5px;font-weight:600;color:#e8dcc8">' + esc(w.n) + '</span>' +
        (badge ? ' <span style="font-size:11px;margin-left:4px">' + badge + '</span>' : '') +
        '<div style="font-size:11px;opacity:.6;line-height:1.5;margin-top:2px">' +
        esc(w.d || '') + fallbackHint + '</div></div>' +
        '<div style="flex:none;text-align:right">' +
        '<div style="font-size:11px;opacity:.6;margin-bottom:4px">' + esc(sizeText) + '</div>' + actBtn +
        '</div></div>';
    },

    cardHTML(pkg, isInstalled) {
      var worlds = pkg.worlds || [];
      var badges = worlds.map(function (w) {
        return '<span style="display:inline-block;padding:1px 7px;margin:2px 4px 2px 0;' +
          'border-radius:6px;font-size:11px;background:rgba(201,168,106,.12);' +
          'border:1px solid rgba(201,168,106,.25)">' + esc(w.n) + '</span>';
      }).join("");
      var pickInput = isInstalled
        ? ""
        : '<input type="checkbox" class="yjDlcPick" data-pkg-id="' + esc(pkg.id) + '" ' +
            'style="width:15px;height:15px;flex:none;cursor:pointer;margin-top:3px;align-self:flex-start">';
      var worldList = worlds.length
        ? '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:11.5px;' +
          'color:#c9a86a;opacity:.9;user-select:none">展开单世界列表（' + worlds.length +
          ' 界，可单独下载）</summary><div style="margin-top:4px">' +
          worlds.map(function (w) { return this.worldRowHTML(w, pkg); }, this).join("") +
          '</div></details>'
        : '';
      return '<div data-pkg="' + esc(pkg.id) + '" style="border:1px solid rgba(201,168,106,.28);' +
        'border-radius:11px;padding:12px 14px;margin-bottom:10px;background:rgba(255,255,255,.02)">' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">' +
        '<div style="flex:1;min-width:0;display:flex;gap:8px;align-items:flex-start">' +
        pickInput +
        '<div style="flex:1;min-width:0">' +
        '<div style="font-size:14.5px;font-weight:600;color:#e8dcc8">' + esc(pkg.name) + '</div>' +
        '<div style="font-size:12px;opacity:.72;margin-top:3px;line-height:1.6">' + esc(pkg.desc || "") + '</div>' +
        '<div style="margin-top:7px">' + badges + '</div>' +
        '<div style="font-size:11px;opacity:.55;margin-top:6px">' +
        '整包 ' + kb(pkg.bytes) + ' · ' + worlds.length + ' 个世界' +
        (isInstalled ? ' · <span style="color:#8fd9a8">已安装</span>' : "") +
        '</div></div></div>' +
        '<div style="flex:none;display:flex;gap:6px;align-items:center">' +
        (isInstalled
          ? '<button type="button" data-act="uninstall" data-pkg-id="' + esc(pkg.id) + '" ' +
            'style="padding:6px 13px;border-radius:8px;border:1px solid rgba(224,120,120,.45);' +
            'background:rgba(224,120,120,.1);color:#e8a0a0;cursor:pointer;font-size:12.5px">卸载</button>'
          : '<button type="button" data-act="install" data-pkg-id="' + esc(pkg.id) + '" ' +
            'style="padding:6px 13px;border-radius:8px;border:1px solid rgba(201,168,106,.5);' +
            'background:rgba(201,168,106,.16);color:#f0d9a8;cursor:pointer;font-size:12.5px">下载安装</button>') +
        '</div></div>' + worldList + '</div>';
    },

    /* ---------- 事件 ---------- */
    bind() {
      var self = this;
      var root = this.modal;
      root.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]");
        if (!btn) return;
        var act = btn.getAttribute("data-act");
        var pkg = btn.getAttribute("data-pkg-id");
        if (act === "close") return self.close();
        if (act === "reload") return self.loadRegistryAndRender(true);
        if (act === "install") return self.doInstall(pkg, btn);
        if (act === "uninstall") return self.doUninstall(pkg, btn);
        if (act === "download-category") return self.doDownloadCategory(btn.getAttribute("data-cat"));
        if (act === "install-world") return self.doInstallWorld(btn.getAttribute("data-genre"), btn);
        if (act === "uninstall-world") return self.doUninstallWorld(btn.getAttribute("data-genre"), btn);
        if (act === "retry-failed") return self.doRetryFailed();
        if (act === "clear-failed") { self.lastFailedIds = []; return self.render(); }
      });
      var picks = root.querySelectorAll(".yjDlcPick");
      var selectAll = root.querySelector("#yjDlcSelectAll");
      var pickInfo = root.querySelector("#yjDlcPickInfo");
      var batchBtn = root.querySelector("#yjDlcBatchBtn");
      function refreshPick() {
        var n = root.querySelectorAll(".yjDlcPick:checked").length;
        if (pickInfo) pickInfo.textContent = "已选 " + n + " 个";
        if (batchBtn) {
          batchBtn.disabled = !(n > 0) || self.busy;
          batchBtn.textContent = n > 0 ? "⬇ 下载所选 " + n + " 个" : "⬇ 下载所选";
        }
        if (selectAll && picks.length) {
          selectAll.checked = n === picks.length;
          selectAll.indeterminate = n > 0 && n < picks.length;
        }
      }
      for (var i = 0; i < picks.length; i++) picks[i].addEventListener("change", refreshPick);
      if (selectAll) selectAll.addEventListener("change", function () {
        for (var j = 0; j < picks.length; j++) picks[j].checked = selectAll.checked;
        refreshPick();
      });
      if (batchBtn) batchBtn.addEventListener("click", function () { self.doBatchInstall(); });
      refreshPick();
    },

    status(msg, tone) {
      var el = document.getElementById("yjDlcStatus");
      if (!el) return;
      el.innerHTML = '<span style="color:' + (tone === "err" ? "#e8a0a0" : tone === "ok" ? "#8fd9a8" : "#c9a86a") +
        '">' + esc(msg) + "</span>";
    },

    async loadRegistryAndRender(force) {
      var self = this;
      this.status("正在获取扩展包列表…");
      try {
        await window.DLCR.loadRegistry({
          force: !!force,
          onProgress: function (p) {
            if (p && p.channel) self.status("正在通过 " + p.channel + " 获取列表…");
          }
        });
        self.render();
        var reg = window.DLCR.registry;
        if (reg && reg.offline) self.status("取不到在线列表（网络问题），可继续使用已安装的包。", "err");
        else self.status("列表已更新。", "ok");
      } catch (e) {
        self.render();
        self.status("获取失败：" + (e && e.message), "err");
      }
    },

    async doInstall(pkgId, btn) {
      if (this.busy) return;
      this.busy = true;
      var self = this;
      var D = window.DLCR;
      btn.disabled = true;
      btn.textContent = "下载中…";
      try {
        var res = await D.install(pkgId, {
          onProgress: function (p) {
            if (!p) return;
            if (p.stage === "range") {
              var pct = p.totalBytes ? Math.floor(p.doneBytes * 100 / p.totalBytes) : 0;
              self.status("正在" + (p.resumed ? "断点续传" : "分片下载") + "「" + p.pkg.name +
                "」… " + pct + "%（" + kb(p.doneBytes) + " / " + kb(p.totalBytes) +
                "，通道 " + p.channel + "，分片 " + p.chunksDone + "/" + p.chunksTotal + "）");
            }
            else if (p.stage === "download") self.status("正在下载「" + p.pkg.name + "」…（" + kb(p.pkg.bytes) + "）");
            else if (p.stage === "store") self.status("正在写入本机缓存…");
            else if (p.stage === "inject") self.status("正在装载世界内容…");
            else if (p.channel) self.status("下载通道：" + p.channel);
          }
        });
        toast("已安装「" + res.pkg.name + "」，" + (res.pkg.genres || []).length + " 个世界即刻可用", "success");
        self.status("安装完成。", "ok");
        self.render();
        /* v7.8.0 · 写作扩展包装完后，6 个创作模块需要各自初始化一次。 */
        if (pkgId === "writing-suite" && window.YJWritingSuite && window.YJWritingSuite.mountAll) {
          try { window.YJWritingSuite.mountAll(); }
          catch (e2) { console.warn("[dlc-ui] 写作扩展包挂载失败", e2); }
        }
      } catch (e) {
        self.status("安装失败：" + (e && e.message), "err");
        toast("安装失败：" + (e && e.message), "error");
        btn.disabled = false;
        btn.textContent = "下载安装";
      } finally {
        this.busy = false;
      }
    },

    async doUninstall(pkgId, btn) {
      if (this.busy) return;
      this.busy = true;
      var self = this;
      btn.disabled = true;
      btn.textContent = "卸载中…";
      try {
        await window.DLCR.uninstall(pkgId);
        toast("已卸载。刷新页面后完全生效。", "success");
        self.status("已卸载，刷新页面后生效。", "ok");
        self.render();
      } catch (e) {
        self.status("卸载失败：" + (e && e.message), "err");
        btn.disabled = false;
        btn.textContent = "卸载";
      } finally {
        this.busy = false;
      }
    },

    /* ---------- 大类「下载全部」：勾选该类全部未安装包后复用批量安装 ---------- */
    async doDownloadCategory(catName) {
      if (this.busy) return;
      var reg = window.DLCR && window.DLCR.registry;
      var installed = window.DLCR.installedList();
      var pkgs = ((reg && reg.packages) || []).filter(function (p) {
        var isCanon = String(p.id).indexOf("canon-") === 0;
        var inCat = catName === "同人世界" ? isCanon : !isCanon;
        return inCat && !installed[p.id];
      });
      if (!pkgs.length) { toast("「" + catName + "」已全部安装。"); return; }
      var ids = pkgs.map(function (p) { return p.id; });
      var boxes = this.modal.querySelectorAll(".yjDlcPick");
      for (var i = 0; i < boxes.length; i++) {
        boxes[i].checked = ids.indexOf(boxes[i].getAttribute("data-pkg-id")) >= 0;
      }
      this.status("开始下载「" + catName + "」全部 " + pkgs.length + " 个包…");
      await this.doBatchInstall();
    },

    /* ---------- 单世界「单独下载」/「卸载该世界」 ---------- */
    async doInstallWorld(genre, btn) {
      if (this.busy) return;
      this.busy = true;
      var self = this;
      btn.disabled = true;
      btn.textContent = "下载中…";
      try {
        var res = await window.DLCR.installWorld(genre, {
          onProgress: function (p) {
            if (!p) return;
            var name = (p.world && p.world.n) || genre;
            if (p.stage === "range") {
              var pct = p.totalBytes ? Math.floor(p.doneBytes * 100 / p.totalBytes) : 0;
              self.status("正在" + (p.resumed ? "断点续传" : "分片下载") + "「" + name +
                "」… " + pct + "%（" + kb(p.doneBytes) + " / " + kb(p.totalBytes) +
                "，通道 " + p.channel + "，分片 " + p.chunksDone + "/" + p.chunksTotal + "）");
            }
            else if (p.stage === "download") self.status("正在下载「" + name + "」…（" + kb((p.world && p.world.bytes) || p.pkg.bytes) + "）");
            else if (p.stage === "store") self.status("正在写入本机缓存…");
            else if (p.stage === "inject") self.status("正在装载世界内容…");
            else if (p.channel) self.status("下载通道：" + p.channel);
          }
        });
        var wName = (res.world && res.world.n) || genre;
        toast(res.fallback
          ? "「" + wName + "」暂无独立包，已下载整包「" + res.pkg.name + "」安装"
          : "已安装「" + wName + "」", "success");
        self.status(res.fallback
          ? "已用整包兜底安装「" + wName + "」。"
          : "单世界「" + wName + "」安装完成。", "ok");
        self.render();
      } catch (e) {
        self.status("单世界安装失败：" + (e && e.message), "err");
        toast("单世界安装失败：" + (e && e.message), "error");
        btn.disabled = false;
        btn.textContent = "单独下载";
      } finally {
        this.busy = false;
      }
    },

    async doUninstallWorld(genre, btn) {
      if (this.busy) return;
      this.busy = true;
      var self = this;
      btn.disabled = true;
      try {
        var res = await window.DLCR.uninstallWorld(genre);
        var msg = !res.removed
          ? "该世界随整包安装；要移除请点卡片右上角「卸载」卸掉所属整包。"
          : (res.stillFromBundle
            ? "已移除该世界的独立分片，但该世界仍随整包安装。"
            : "已卸载该世界，刷新页面后完全生效。");
        toast(msg, "success");
        self.status(msg, "ok");
        self.render();
      } catch (e) {
        self.status("卸载该世界失败：" + (e && e.message), "err");
        btn.disabled = false;
      } finally {
        this.busy = false;
      }
    },

    /* v7.8.x · 批量下载：把勾选的扩展包按大小降序逐个安装。
     * 逐个装（而非并发）——每装完一个就重渲染一次让「已安装」徽标即时翻出来，
     * 玩家看得见进度；且单个失败不影响其余包继续。
     * v7.8.9 · 核心已抽出为 UI.shared.runBatchInstall，供 workshop.html 复用；
     * 本实例方法行为完全不变。 */
    async doBatchInstall() {
      var checked = this.modal.querySelectorAll(".yjDlcPick:checked");
      var ids = [];
      for (var i = 0; i < checked.length; i++) ids.push(checked[i].getAttribute("data-pkg-id"));
      this.toast = toast;
      return UI.shared.runBatchInstall(this, ids);
    },

    /* 重试上一轮批量中失败的项 */
    async doRetryFailed() {
      if (this.busy || !this.lastFailedIds.length) return;
      var installed = window.DLCR.installedList();
      var ids = this.lastFailedIds.filter(function (id) { return !installed[id]; });
      if (!ids.length) { this.lastFailedIds = []; this.render(); return; }
      var boxes = this.modal.querySelectorAll(".yjDlcPick");
      for (var i = 0; i < boxes.length; i++) {
        boxes[i].checked = ids.indexOf(boxes[i].getAttribute("data-pkg-id")) >= 0;
      }
      this.status("重试 " + ids.length + " 个失败项…");
      await this.doBatchInstall();
    },

    /* 批量内部复用 doInstall 的核心（去掉对按钮的直写，避免 render 重建后按钮失联） */
    async doInstallOneForBatch(pkgId) {
      return UI.shared.installOneForBatch(pkgId, this.status.bind(this));
    }
  };

  /* ---------- 公共可复用函数（DOC1 §10：供 workshop.html 复用，YJDLCUI 行为不变） ----------
   * host 契约（runBatchInstall）：
   *   busy / lastFailedIds / status(msg,tone) / render()? / toast(msg,type)?
   */
  UI.shared = {
    esc: esc,
    kb: kb,
    toast: toast,
    categoryOf: function (pkg) {
      return String(pkg && pkg.id).indexOf("canon-") === 0 ? "同人世界" : "DLC / 扩展包";
    },
    renderCategoryHTML: function (label, pkgs, installed) {
      return UI.categoryHTML(label, pkgs, installed);
    },
    renderWorldRowHTML: function (w, pkg) {
      return UI.worldRowHTML(w, pkg);
    },
    renderCardHTML: function (pkg, isInstalled) {
      /* cardHTML 只依赖 this.worldRowHTML，这里给一个最小宿主，避免复制渲染逻辑 */
      return UI.cardHTML.call({ worldRowHTML: UI.worldRowHTML }, pkg, isInstalled);
    },
    installOneForBatch: async function (pkgId, onStatus) {
      var report = typeof onStatus === "function" ? onStatus : function () {};
      var res = await window.DLCR.install(pkgId, {
        onProgress: function (p) {
          if (!p) return;
          if (p.stage === "download") report("正在下载「" + p.pkg.name + "」…（" + kb(p.pkg.bytes) + "）");
          else if (p.stage === "store") report("正在写入本机缓存…");
          else if (p.stage === "inject") report("正在装载世界内容…");
        }
      });
      if (pkgId === "writing-suite" && window.YJWritingSuite && window.YJWritingSuite.mountAll) {
        try { window.YJWritingSuite.mountAll(); } catch (e2) { console.warn("[dlc-ui] 写作扩展包挂载失败", e2); }
      }
      return res;
    },
    runBatchInstall: async function (host, ids) {
      if (host.busy) return { ok: 0, fail: 0, failed: [] };
      host.busy = true;
      var reg = window.DLCR && window.DLCR.registry;
      var order = (ids || []).slice();
      var nameOf = function (id) {
        var p = reg && reg.packages ? reg.packages.filter(function (x) { return x.id === id; })[0] : null;
        return p ? p.name : id;
      };
      if (reg && reg.packages) {
        order.sort(function (a, b) {
          var pa = reg.packages.filter(function (x) { return x.id === a; })[0] || {};
          var pb = reg.packages.filter(function (x) { return x.id === b; })[0] || {};
          return (pb.bytes || 0) - (pa.bytes || 0);
        });
      }
      var okCount = 0, failCount = 0, failed = [];
      host.lastFailedIds = [];
      host.status("开始批量下载 " + order.length + " 个扩展包…");
      for (var k = 0; k < order.length; k++) {
        var pkgId = order[k];
        host.status("已装 " + k + "/" + order.length + " · 当前：" + nameOf(pkgId) + " · 成功 " + okCount + " / 失败 " + failCount);
        try {
          await UI.shared.installOneForBatch(pkgId, host.status.bind(host));
          okCount++;
          host.status("已装 " + (k + 1) + "/" + order.length + " · 当前：" + nameOf(pkgId) + " · 成功 " + okCount + " / 失败 " + failCount, "ok");
          if (host.render) { host.render(); host.busy = true; }
        } catch (e) {
          failCount++;
          failed.push(pkgId);
          host.lastFailedIds = failed.slice();
          host.status("「" + nameOf(pkgId) + "」失败：" + (e && e.message) +
            "，已装 " + (k + 1) + "/" + order.length + " · 成功 " + okCount + " / 失败 " + failCount + "，继续下一个…", "err");
        }
      }
      host.busy = false;
      var doneMsg = "批量下载完成：已装 " + okCount + " / " + order.length +
        "，成功 " + okCount + " 个" + (failCount ? "，失败 " + failCount + " 个（可点「重试失败项」）" : "") + "。";
      if (host.render) host.render();
      host.status(doneMsg, failCount ? "err" : "ok");
      if (host.toast) host.toast(doneMsg, failCount ? "error" : "success");
      return { ok: okCount, fail: failCount, failed: failed };
    }
  };

  window.YJDLCUI = UI;
  window.yjDLCUI = UI;

  /* 万象工坊（大页面）入口与名称归一（DOC1） */
  window.YJ_WORKSHOP_ENTRY = Object.freeze({
    page: "workshop.html",
    title: "万象工坊",
    forgeTitle: "造物中枢",
    deepLink: "?goto=workshop"
  });
})();
