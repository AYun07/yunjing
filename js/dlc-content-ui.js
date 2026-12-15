/* 云境 · DLC 内容管理界面（v7.7.1 新增）
 * 玩家在这里浏览、下载、安装、卸载「世界内容 DLC」。
 * 与 js/dlc-manager.js 的「DLC 知识包」是两套 UI：
 *   · 知识包 = 玩家自建的世界观资料（本地数据）
 *   · 内容包 = 官方世界（从 GitHub 仓库下载的完整世界）
 * 两者入口分开，避免玩家混淆。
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
        '其余世界按题材打包成扩展包，<b style="color:#c9a86a">按需下载安装</b>——' +
        '下载源为本项目的 GitHub 仓库，装完立刻可用，装过的包会留在本机，离线也能开。' +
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

        /* v7.8.x · 扩展包机制调整：补「勾选下载」——每张未安装的包卡片带一个
         * 复选框，顶部工具条可「全选可下载」并一键批量下载所选；已安装的包
         * 不出复选框（只显示「已安装」并给「卸载」），天然禁用重复下载。 */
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

        for (var i = 0; i < pkgs.length; i++) {
          html += this.cardHTML(pkgs[i], !!installed[pkgs[i].id]);
        }
      }

      html += '<div id="yjDlcStatus" style="margin-top:12px;font-size:12px;min-height:18px;opacity:.85"></div>';
      html += '</div>';
      this.modal.innerHTML = html;
      this.bind();
    },

    cardHTML(pkg, isInstalled) {
      var worlds = (pkg.worlds || []).map(function (w) {
        return '<span style="display:inline-block;padding:1px 7px;margin:2px 4px 2px 0;' +
          'border-radius:6px;font-size:11px;background:rgba(201,168,106,.12);' +
          'border:1px solid rgba(201,168,106,.25)">' + esc(w.n) + '</span>';
      }).join("");
      /* v7.8.x · 未安装的包：卡片左侧加一个复选框，供批量「勾选下载」。
       * 已安装的包：无复选框，只显示「已安装」徽标 + 卸载按钮（禁用重复下载）。 */
      var pickInput = isInstalled
        ? ""
        : '<input type="checkbox" class="yjDlcPick" data-pkg-id="' + esc(pkg.id) + '" ' +
            'style="width:15px;height:15px;flex:none;cursor:pointer;margin-top:3px;align-self:flex-start">';
      return '<div data-pkg="' + esc(pkg.id) + '" style="border:1px solid rgba(201,168,106,.28);' +
        'border-radius:11px;padding:12px 14px;margin-bottom:10px;background:rgba(255,255,255,.02)">' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">' +
        '<div style="flex:1;min-width:0;display:flex;gap:8px;align-items:flex-start">' +
        pickInput +
        '<div style="flex:1;min-width:0">' +
        '<div style="font-size:14.5px;font-weight:600;color:#e8dcc8">' + esc(pkg.name) + '</div>' +
        '<div style="font-size:12px;opacity:.72;margin-top:3px;line-height:1.6">' + esc(pkg.desc || "") + '</div>' +
        '<div style="margin-top:7px">' + worlds + '</div>' +
        '<div style="font-size:11px;opacity:.55;margin-top:6px">' +
        '大小 ' + kb(pkg.bytes) + ' · ' + (pkg.genres || []).length + ' 个世界' +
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
        '</div></div></div>';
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
      });
      /* v7.8.x · 勾选批量下载：勾选框变化时刷新「已选 N 个」与批量按钮可用性；
       * 「全选可下载」一键勾上所有未安装的包；批量按钮按序逐个安装所选。 */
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
            if (p.stage === "download") self.status("正在下载「" + p.pkg.name + "」…（" + kb(p.pkg.bytes) + "）");
            else if (p.stage === "store") self.status("正在写入本机缓存…");
            else if (p.stage === "inject") self.status("正在装载世界内容…");
            else if (p.channel) self.status("下载通道：" + p.channel);
          }
        });
        toast("已安装「" + res.pkg.name + "」，" + res.pkg.genres.length + " 个世界即刻可用", "success");
        self.status("安装完成。", "ok");
        self.render();
        /* v7.8.0 · 写作扩展包装完后，6 个创作模块需要各自初始化一次。
         * install() 只负责把包体注入（脚本已执行、CSS 已插入），
         * 但 CharacterStudio.mount / DraftLab.init 这类「挂载」动作要显式调用，
         * 否则玩家看到的是「装成功了但面板还是不出来」。
         * 世界包不需要这一步——它们进界时由 studio.html 的启动流程自行挂载。 */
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

    /* v7.8.x · 批量下载：把勾选的扩展包按大小降序逐个安装。
     * 逐个装（而非并发）——每装完一个就重渲染一次让「已安装」徽标即时翻出来，
     * 玩家看得见进度；且单个失败不影响其余包继续。 */
    async doBatchInstall() {
      if (this.busy) return;
      this.busy = true;
      var self = this;
      var checked = this.modal.querySelectorAll(".yjDlcPick:checked");
      var ids = [];
      for (var i = 0; i < checked.length; i++) ids.push(checked[i].getAttribute("data-pkg-id"));
      /* 按体积大的先装（与列表排序一致，玩家先看到大头进度） */
      var reg = window.DLCR && window.DLCR.registry;
      var order = ids.slice();
      if (reg && reg.packages) {
        order.sort(function (a, b) {
          var pa = reg.packages.filter(function (x) { return x.id === a; })[0] || {};
          var pb = reg.packages.filter(function (x) { return x.id === b; })[0] || {};
          return (pb.bytes || 0) - (pa.bytes || 0);
        });
      }
      var okCount = 0, failCount = 0;
      this.status("开始批量下载 " + order.length + " 个扩展包…");
      for (var k = 0; k < order.length; k++) {
        var pkgId = order[k];
        var btn = this.modal.querySelector('[data-act="install"][data-pkg-id="' + pkgId + '"]');
        if (btn) { btn.disabled = true; btn.textContent = "下载中…"; }
        try {
          await this.doInstallOneForBatch(pkgId);
          okCount++;
          this.status("已装 " + (k + 1) + "/" + order.length + "，" + okCount + " 个成功。", "ok");
          this.render();   /* 翻出已装徽标 + 重置勾选框；当前包已装好 */
          this.busy = true; /* render 会重绑，busy 仍保持，避免并发 */
        } catch (e) {
          failCount++;
          this.status("「" + pkgId + "」失败：" + (e && e.message) + "，继续下一个…", "err");
        }
      }
      this.busy = false;
      this.status("批量下载完成：成功 " + okCount + " 个" + (failCount ? "，失败 " + failCount + " 个" : "") + "。", failCount ? "err" : "ok");
      toast("批量下载完成：成功 " + okCount + " 个" + (failCount ? "，失败 " + failCount + " 个" : ""), failCount ? "error" : "success");
      this.render();
    },

    /* 批量内部复用 doInstall 的核心（去掉对按钮的直写，避免 render 重建后按钮失联） */
    async doInstallOneForBatch(pkgId) {
      var self = this;
      var res = await window.DLCR.install(pkgId, {
        onProgress: function (p) {
          if (!p) return;
          if (p.stage === "download") self.status("正在下载「" + p.pkg.name + "」…（" + kb(p.pkg.bytes) + "）");
          else if (p.stage === "store") self.status("正在写入本机缓存…");
          else if (p.stage === "inject") self.status("正在装载世界内容…");
        }
      });
      /* 写作包装完要显式挂载创作模块（与单个安装路径一致） */
      if (pkgId === "writing-suite" && window.YJWritingSuite && window.YJWritingSuite.mountAll) {
        try { window.YJWritingSuite.mountAll(); } catch (e2) { console.warn("[dlc-ui] 写作扩展包挂载失败", e2); }
      }
      return res;
    }
  };

  window.YJDLCUI = UI;
  window.yjDLCUI = UI;
})();
