/* ============================================================
   云境 · 开局档案（官方开局剧本库）面板  v7.8.x 新增
   ------------------------------------------------------------
   职责（对应 design/gdd/world-archive-gdd.md + world-archive-terms.md）：
   · 面板本体「开局档案 · 官方开局」：两 Tab（新手开局 / 进阶开局）+ 卡片 2x2
     （移动端 1 列）+ 两态（未入档蓝点 / 已入档橙点，localStorage 持久、可撤销）
     + 主按钮「收入档案」+ 次按钮「看详情」。
   · 挂载点（不新开 html 页）：
     ① studio.html 设置台侧栏（#statusPanel 底部 #yjWaCard 小卡，点开同面板）
     ② xiaoyun.html 工坊六宫格新增 1 格「开局档案」（与「DLC 与扩展包」并列）
   · 看详情 → 进创作室：带 ?genre=<world>&preset=<id> 跳 studio.html，
     设定台按 preset 预填（剧本=默认值，玩家可逐条改，非锁死）。

   设计铁律（GDD 支柱，本文件不得违背）：
   1. 一物一名：本面板动词=「收入档案 / 已入档 / 未入档 / 移除」；
      术语表三域隔离——「安装」只用于扩展包语境，本面板一律用「入档」系动词，
      概念稿里的 4 个旧占位专名是假名（全仓 0 匹配），本面板一律不用，
      卡片名与副文案全部取云境真实数据源现成文案（见 CARDS 各卡 liveSub/静态 sub）。
   2. 官方预制优先：只收录官方剧本，卡副文案直接取 configs 数据源
      现成文案（live getter 优先、静态兜底与源逐字一致），不另写第二套。
   3. 数据跟随世界：卡片只在其所属世界"已安装/内置"时显示，
      判定唯一走 DLCR（isGenreAvailable → core 名单 ∪ isWorldInstalled，
      与 T3 世界类目同源，不发明新状态源）。

   持久化：localStorage 键 yjWorldArchive = { [cardId]: 入档时间戳 }。
   零依赖纯模块：studio / xiaoyun 两页共用；UI 异常一律吞掉不影响宿主页。
   ============================================================ */
(function (G) {
  "use strict";

  /* ---------- 世界可见性：唯一状态源 DLCR（core 内置 ∪ 已装扩展包） ----------
   * 与 T3 / studio.html 判定同源，但补一层本地兜底（与 studio 的 CORE_FALLBACK 同款）：
   * registry 是异步拉取的——若此刻还没拉到（离线/弱网/刚进页），isGenreAvailable 对
   * 内置世界会误判 false；内置 6 世界「恒显示」，判定取「兜底名单 ∪ DLCR」并集，
   * 只有 registry 已就绪且 DLCR 明确说不可用、又不在兜底名单里的扩展包世界才隐藏。 */
  var CORE_FALLBACK = ["free", "earth", "scifi", "wuxia", "freeworld", "wangyou"];

  function worldVisible(genre) {
    if (CORE_FALLBACK.indexOf(genre) >= 0) return true;
    try {
      var D = G.DLCR;
      if (!D) return false;
      if (D.registry && typeof D.isGenreAvailable === "function") return !!D.isGenreAvailable(genre);
      if (typeof D.isWorldInstalled === "function") return !!D.isWorldInstalled(genre);
    } catch (e) {}
    return false;
  }

  /* ---------- 世界首字徽（y 字 + h 色值）：取自 registry/catalog，静态兜底同源 ---------- */
  var WORLD_GLYPH = {
    wuxia: { y: "侠", h: "#d8b878" },
    earth: { y: "地", h: "#5a9e7f" },
    scifi: { y: "科", h: "#9ec6e8" },
    freeworld: { y: "凿", h: "#b98fd8" },
    free: { y: "笔", h: "#e3a9c2" },
    wangyou: { y: "寰", h: "#6fc9d8" }
  };

  function glyphOf(genre) {
    try {
      var D = G.DLCR;
      if (D && D.registry && D.registry.packages) {
        for (var i = 0; i < D.registry.packages.length; i++) {
          var ws = D.registry.packages[i].worlds || [];
          for (var j = 0; j < ws.length; j++) {
            if (ws[j].g === genre && ws[j].y) return { y: ws[j].y, h: ws[j].h || "#c9a86a" };
          }
        }
      }
    } catch (e) {}
    return WORLD_GLYPH[genre] || { y: "档", h: "#c9a86a" };
  }

  function hexA(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").replace(/^#/, "#") || "#c9a86a");
    if (!m) return "rgba(201,168,106," + a + ")";
    var n = parseInt(m[1], 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  /* ---------- 4 张定稿卡（用户设计稿命名：陆离卷宗/灯笼札记/武库系统/及尔芬格；
   * 副文案取云境真实数据源现成文案，保证「改配置即改面板」） ----------
   * live 文案：宿主页已加载对应世界 config（studio 选定世界后）时从 config 现取，
   * 保证「改配置即改面板」；静态兜底逐字抄自对应 config 文件（2026-12 核对）。 */
  var CARDS = [
    {
      id: "doc-start",
      name: "陆离卷宗",
      tab: "novice",
      genre: "wuxia",
      worldName: "武侠仙侠",
      liveSub: function () {
        var c = G.WuxiaStoryConfig;
        var list = c && c.setupMeta && c.setupMeta.perspectives;
        for (var i = 0; i < (list || []).length; i++) {
          if (list[i].id === "doc") return list[i].desc;
        }
        return null;
      },
      sub: "刑部卷宗、门派信笺与说书人掌故拼出一桩旧案",
      /* 详情=完整设定（数据源：configs/wuxia-config.js setupMeta.perspectives#doc） */
      detail: [
        { k: "所属世界", v: "武侠仙侠（wuxia，内置世界）" },
        { k: "叙述视角", v: "文档体（卷宗·书信·掌故）——刑部卷宗、门派信笺与说书人掌故拼出一桩旧案", src: "configs/wuxia-config.js · setupMeta.perspectives#doc" }
      ],
      prefill: [
        { select: "wiz_perspective", value: "doc", syncField: "perspective" }
      ]
    },
    {
      id: "slice-entry",
      name: "灯笼札记",
      tab: "novice",
      genre: "earth",
      worldName: "地球开放世界",
      liveSub: function () {
        var c = G.EarthStoryConfig;
        var ph = c && c.roleplayPlaceholders;
        return ph && ph.entry ? ph.entry.replace(/^自定义入场第一幕——例：/, "").split("（写清场景与处境")[0].replace(/…$/g, "") : null;
      },
      sub: "开场结构六选一，每局都不重样：清晨醒来 / 进行中的劳作 / 一句对话直入 / 抵达某地 / 一件小事的尾声 / 单一感官特写；入场第一幕由你亲笔",
      /* 详情（数据源：configs/earth-config.js 开场六选一机制 + 入场第一幕 entry） */
      detail: [
        { k: "所属世界", v: "地球开放世界（earth，内置世界）" },
        { k: "开场结构", v: "六选一随机——清晨醒来的一刻 / 一段进行中的劳作 / 一句对话直入 / 抵达某地的一瞬 / 一件小事的尾声 / 单一感官细节特写（严禁每局同款）", src: "configs/earth-config.js · defaultSystemPrompt 第2条" },
        { k: "入场第一幕", v: "玩家亲笔：写清场景与处境，AI 按此开场（预填默认值可逐条改）", src: "configs/earth-config.js · roleplayPlaceholders.entry" }
      ],
      prefill: [
        { openingCustom: true, textId: "wiz_custom_entry",
          liveValue: function () {
            var c = G.EarthStoryConfig;
            return c && c.roleplayPlaceholders && c.roleplayPlaceholders.entry ? c.roleplayPlaceholders.entry : null;
          },
          value: "自定义入场第一幕——例：清晨五点半，灶披间的煤炉还没生起来，楼下传来隔壁娘姨倒马桶的声音。米行今天盘货，掌柜的昨夜说了，做得好这月多赏两块……（写清场景与处境，AI 按此开场）" }
      ]
    },
    {
      id: "scifi-sys",
      name: "武库系统",
      tab: "adv",
      genre: "scifi",
      worldName: "科幻未来",
      liveSub: function () {
        var c = G.ScifiStoryConfig;
        var meta = c && c.setupMeta;
        var apt = null, keys = null;
        if (meta && meta.aptitudes) for (var i = 0; i < meta.aptitudes.length; i++) if (meta.aptitudes[i].id === "tech") apt = meta.aptitudes[i].desc;
        if (c && c.statKeys) keys = c.statKeys.map(function (s) { return s.label; }).join(" / ");
        if (apt && keys) return apt + " · 六维（" + keys + "）即行文权重";
        return null;
      },
      sub: "技术直觉——再复杂的系统，你听一遍运转声就能指出哪里不对 · 六维（想象 / 逻辑 / 文笔 / 节奏 / 情感 / 哲思）即行文权重",
      /* 详情（数据源：configs/scifi-config.js aptitudes#tech + statKeys 六维） */
      detail: [
        { k: "所属世界", v: "科幻未来（scifi，内置世界）" },
        { k: "资质天赋", v: "技术直觉——再复杂的系统，你听一遍运转声就能指出哪里不对", src: "configs/scifi-config.js · setupMeta.aptitudes#tech" },
        { k: "六维仪表盘", v: "想象 / 逻辑 / 文笔 / 节奏 / 情感 / 哲思（权重 0-100，高维即该气质浓）", src: "configs/scifi-config.js · statKeys" },
        { k: "文风基调", v: "硬核推想（技术细节严密）——每个设定可考，推演诚实到残酷", src: "configs/scifi-config.js · setupMeta.styles#hard" }
      ],
      prefill: [
        { select: "wiz_aptitude", value: "tech", syncField: "aptitude" },
        { select: "wiz_style", value: "hard", syncField: "style" }
      ]
    },
    {
      id: "fw-city",
      name: "及尔芬格",
      tab: "adv",
      genre: "freeworld",
      worldName: "自由世界",
      liveSub: function () {
        var c = G.FreeWorldStoryConfig;
        var seeds = c && c.nameSeeds;
        var souls = seeds && seeds.souls;
        return souls && souls.length ? souls[0] : null;
      },
      sub: "一座城邦的地理、势力与规矩：世界之魂 + 力量体系 + 势力版图进世界书，世界自走不八股",
      /* 详情（数据源：configs/freeworld-config.js 创世台/世界书 kb：地点/势力/规则条目） */
      detail: [
        { k: "所属世界", v: "自由世界（freeworld，内置世界 · 无界创世台）" },
        { k: "世界之魂（预填）", v: "修真界的边陲小城：灵气稀薄的穷乡，仙门不入流的俗世——凡人在仙凡夹缝里过日子", src: "configs/freeworld-config.js · nameSeeds.souls[0]" },
        { k: "力量体系（预填）", v: "武道/内力：吃苦练出来的真功夫，境界有阶梯，受肉体极限约束", src: "configs/freeworld-config.js · nameSeeds.powers" },
        { k: "势力 / 规则", v: "最多四家势力各记立场；地点/势力/规则条目落世界书 kb，开局后 AI 按世界书引用", src: "configs/freeworld-config.js · 创世台 + 世界书 kb（StoryKnowledge）" }
      ],
      prefill: [
        { textId: "fw_soul",
          liveValue: function () {
            var c = G.FreeWorldStoryConfig;
            return c && c.nameSeeds && c.nameSeeds.souls && c.nameSeeds.souls.length ? c.nameSeeds.souls[0] : null;
          },
          value: "修真界的边陲小城：灵气稀薄的穷乡，仙门不入流的俗世——凡人在仙凡夹缝里过日子" },
        { select: "fw_power",
          liveValue: function () {
            var c = G.FreeWorldStoryConfig;
            var ps = c && c.nameSeeds && c.nameSeeds.powers;
            if (!ps) return null;
            for (var i = 0; i < ps.length; i++) if (String(ps[i]).indexOf("武道/内力") === 0) return ps[i];
            return null;
          },
          value: "武道/内力：吃苦练出来的真功夫，境界有阶梯，受肉体极限约束" }
      ]
    }
  ];

  function liveSub(card) {
    var s = null;
    try { if (typeof card.liveSub === "function") s = card.liveSub(); } catch (e) {}
    return (typeof s === "string" && s.length >= 6) ? s : card.sub;
  }

  /* ---------- 两态持久化：localStorage 键 yjWorldArchive = { id: ts } ---------- */
  var LS_KEY = "yjWorldArchive";
  function readArchived() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === "object") ? o : {};
    } catch (e) { return {}; }
  }
  function writeArchived(o) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(o || {})); }
    catch (e) { console.warn("[swallowed] world-archive", e); }
  }
  function isArchived(id) { return !!readArchived()[id]; }
  function archiveCount() {
    var o = readArchived(); var n = 0;
    for (var k in o) if (o[k]) n++;
    return n;
  }
  function archive(id) {
    var o = readArchived(); o[id] = Date.now(); writeArchived(o);
    try { G.dispatchEvent(new CustomEvent("yj-world-archive-change")); } catch (e) {}
  }
  function unarchive(id) {
    var o = readArchived(); delete o[id]; writeArchived(o);
    try { G.dispatchEvent(new CustomEvent("yj-world-archive-change")); } catch (e) {}
  }

  /* ---------- 文案工具 ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function say(msg, type) {
    if (G.showToast) { try { G.showToast(msg, type || "info"); return; } catch (e) {} }
    /* 无全局 toast 的宿主页（xiaoyun 早期）：自绘一条 */
    var t = document.getElementById("__waToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "__waToast";
      t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(20px);opacity:0;" +
        "background:#241f42;border:1px solid rgba(201,168,106,.5);color:#efeaf8;padding:12px 20px;border-radius:12px;" +
        "font-size:13px;z-index:2147482100;pointer-events:none;transition:.25s;max-width:90vw;text-align:center;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("on");
    t.style.opacity = "1"; t.style.transform = "translateX(-50%) translateY(0)";
    clearTimeout(say._t);
    say._t = setTimeout(function () { t.style.opacity = "0"; t.style.transform = "translateX(-50%) translateY(20px)"; }, 2600);
  }
  function askConfirm(opts) {
    /* 复用 UIDialog（studio/xiaoyun 均加载）；不可用时退原生 confirm */
    if (G.UIDialog && typeof G.UIDialog.confirm === "function") {
      return G.UIDialog.confirm(opts).then(function (ok) { return !!ok; });
    }
    return Promise.resolve(G.confirm(opts.message));
  }

  /* ---------- 空态 → 去工坊（本页在 xiaoyun 时直接开 DLC 与扩展包面板，不跳页） ---------- */
  function goWorkshopDlc() {
    var m = location.pathname.toLowerCase();
    if (m.indexOf("xiaoyun") >= 0 && typeof G.openDlcExt === "function") { G.openDlcExt(); return; }
    location.href = "xiaoyun.html?goto=dlc";
  }

  /* ---------- 面板本体（overlay，单例） ---------- */
  var overlay = null;

  function cardHTML(card) {
    var g = glyphOf(card.genre);
    var arch = isArchived(card.id);
    var sub = esc(liveSub(card));
    return '<div class="wa-card' + (arch ? " archived" : "") + '" data-id="' + card.id + '">' +
      '<div class="wa-card-top">' +
        '<div class="wa-glyph" style="color:' + g.h + ';background:' + hexA(g.h, 0.14) + ';border-color:' + hexA(g.h, 0.4) + '">' + esc(g.y) + '</div>' +
        '<div class="wa-card-tt">' +
          '<div class="wa-card-name">' + esc(card.name) + '</div>' +
          '<div class="wa-card-sub">' + sub + '</div>' +
        '</div>' +
        (arch ? '<a class="wa-remove" href="javascript:void(0)" data-act="remove" title="移除出档案">移除</a>' : '') +
      '</div>' +
      '<div class="wa-foot">' +
        '<span class="wa-state' + (arch ? " done" : "") + '"><i class="wa-dot"></i>' + (arch ? "已入档" : "未入档") + '</span>' +
        '<button class="wa-main' + (arch ? " disabled" : "") + '" data-act="' + (arch ? "none" : "archive") + '" ' + (arch ? "disabled" : "") + '>' + (arch ? "已入档" : "收入档案") + '</button>' +
        '<button class="wa-ghost" data-act="detail">看详情</button>' +
      '</div>' +
    '</div>';
  }

  function emptyHTML() {
    return '<div class="wa-empty">' +
      '<div class="wa-empty-ico">📂</div>' +
      '<b>这个 Tab 下还没有开局剧本</b>' +
      '<p>回工坊看看你装了哪些世界，装完这里会自动多出来。</p>' +
      '<button class="wa-ghost" data-act="workshop">去工坊</button>' +
    '</div>';
  }

  function visibleCards() {
    return CARDS.filter(function (c) { return worldVisible(c.genre); });
  }

  function renderGrid(tab) {
    var list = visibleCards().filter(function (c) { return c.tab === tab; });
    var grid = document.getElementById("waGrid");
    if (!grid) return;
    grid.innerHTML = list.length ? list.map(cardHTML).join("") : emptyHTML();
    /* Tab 计数与「一键开局」可用性 */
    var noviceN = visibleCards().filter(function (c) { return c.tab === "novice"; }).length;
    var advN = visibleCards().filter(function (c) { return c.tab === "adv"; }).length;
    var t1 = document.querySelector('.wa-tab[data-tab="novice"]');
    var t2 = document.querySelector('.wa-tab[data-tab="adv"]');
    if (t1) t1.textContent = "新手开局 (" + noviceN + ")";
    if (t2) t2.textContent = "进阶开局 (" + advN + ")";
    var one = document.getElementById("waOneShot");
    if (one) {
      one.disabled = archiveCount() === 0;
      one.title = archiveCount() === 0 ? "先收入一份开局剧本" : "以最近一份已入档剧本进创作室";
    }
  }

  function openDetail(cardId) {
    var card = null;
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === cardId) { card = CARDS[i]; break; }
    if (!card) return;
    var rows = (card.detail || []).map(function (r) {
      return '<div class="wa-drow"><b>' + esc(r.k) + '</b><span>' + esc(r.v) + '</span>' +
        (r.src ? '<i>数据源：' + esc(r.src) + '</i>' : '') + '</div>';
    }).join("");
    var pre = '<div class="wa-dpre">进创作室后按此剧本预填设定台（默认值，可逐条改）；' +
      '剧本 = 这个世界怎么开场的官方预制。</div>';
    var d = document.createElement("div");
    d.className = "wa-detail-overlay";
    d.innerHTML =
      '<div class="wa-detail" role="dialog" aria-modal="true">' +
        '<div class="wa-dhead"><b>' + esc(card.name) + '</b><button class="wa-close" data-x="1" aria-label="关闭">✕</button></div>' +
        pre + rows +
        '<div class="wa-dfoot">' +
          '<button class="wa-main" data-go="1">进创作室</button>' +
          '<span class="wa-dhint">设定台按剧本预填 · 每条仍可改</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);
    var go = function () {
      location.href = "studio.html?genre=" + encodeURIComponent(card.genre) + "&preset=" + encodeURIComponent(card.id);
    };
    d.querySelector("[data-go]").addEventListener("click", go);
    d.querySelector("[data-x]").addEventListener("click", function () { d.remove(); });
    d.addEventListener("click", function (e) { if (e.target === d) d.remove(); });
    /* 未入档时「进创作室」也放行——剧本是默认值不是锁死值，未入档只表示不进一键开局下拉 */
  }

  function open(opts) {
    opts = opts || {};
    if (overlay && overlay.isConnected) {
      renderGrid(opts.tab || "novice");
      return;
    }
    overlay = document.createElement("div");
    overlay.className = "wa-overlay";
    overlay.innerHTML =
      '<div class="wa-panel" role="dialog" aria-modal="true" aria-label="开局档案">' +
        '<div class="wa-head">' +
          '<div class="wa-title">开局档案 · 官方开局</div>' +
          '<div class="wa-head-acts">' +
            '<button class="wa-one" id="waOneShot">一键开局</button>' +
            '<button class="wa-close" aria-label="关闭">✕</button>' +
          '</div>' +
        '</div>' +
        '<div class="wa-tabs" role="tablist">' +
          '<button class="wa-tab" data-tab="novice" role="tab">新手开局</button>' +
          '<button class="wa-tab" data-tab="adv" role="tab">进阶开局</button>' +
        '</div>' +
        '<div class="wa-grid" id="waGrid"></div>' +
        '<div class="wa-note">你的旅程由你的开局档案决定：挑一份官方开局剧本收入档案，进创作室即可一键开局，不必从零填设定。世界本身去「造物 · 万象工坊」下载扩展包，剧本跟着世界走。</div>' +
      '</div>';
    document.body.appendChild(overlay);

    var curTab = (opts.tab === "adv" ? "adv" : "novice");
    function selectTab(t) {
      curTab = t;
      var tabs = overlay.querySelectorAll(".wa-tab");
      for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle("on", tabs[i].getAttribute("data-tab") === t);
      renderGrid(t);
    }
    overlay.querySelectorAll(".wa-tab").forEach(function (b) {
      b.addEventListener("click", function () { selectTab(b.getAttribute("data-tab")); });
    });
    overlay.querySelector(".wa-close").addEventListener("click", close);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    overlay.querySelector("#waOneShot").addEventListener("click", function () {
      var o = readArchived();
      var lastId = null, lastAt = 0;
      for (var k in o) { if (o[k] > lastAt) { lastAt = o[k]; lastId = k; } }
      var card = null;
      for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === lastId) card = CARDS[i];
      if (!card || !worldVisible(card.genre)) { say("先收入一份开局剧本", "info"); return; }
      location.href = "studio.html?genre=" + encodeURIComponent(card.genre) + "&preset=" + encodeURIComponent(card.id);
    });
    /* 卡片内动作（事件委托） */
    overlay.querySelector("#waGrid").addEventListener("click", function (e) {
      var actEl = e.target.closest("[data-act]");
      var cardEl = e.target.closest(".wa-card");
      if (!actEl) return;
      var act = actEl.getAttribute("data-act");
      if (act === "workshop") { goWorkshopDlc(); return; }
      if (!cardEl) return;
      var id = cardEl.getAttribute("data-id");
      if (act === "archive") {
        archive(id);
        say("已收入档案，创作室可直接一键开局");
        renderGrid(curTab);
      } else if (act === "remove") {
        askConfirm({ title: "移除出档案", message: "把这份开局剧本从档案里移除？移除后创作室的一键开局将不再列出它（已开始的章节不受影响）。", confirmText: "移除", cancelText: "先留着" })
          .then(function (ok) {
            if (!ok) return;
            unarchive(id);
            say("已移除，可随时重新收入档案");
            renderGrid(curTab);
          });
      } else if (act === "detail") {
        openDetail(id);
      }
    });

    selectTab(curTab);
    /* 面板滚动锁 */
    document.body.style.overflow = "hidden";
  }

  function close() {
    if (!overlay) return;
    var el = overlay;
    overlay = null;
    el.remove();
    try { document.body.style.overflow = ""; } catch (e) {}
  }

  /* ---------- studio 设置台侧栏小卡（#yjWaCard 由 studio.html 挂在 #statusPanel 内） ---------- */
  function mountStudioCard() {
    var host = document.getElementById("yjWaCard");
    if (!host) return;
    function fill() {
      var n = archiveCount();
      host.innerHTML =
        '<div class="wa-sc">' +
          '<div class="wa-sc-head"><span class="wa-sc-ico">档</span><b>开局档案</b>' +
            (n ? '<span class="wa-sc-badge">' + n + '</span>' : '') + '</div>' +
          '<div class="wa-sc-sub">' + (n ? "已入档 " + n + " 份 · 一键开局" : "官方开局剧本 · 收入档案") + '</div>' +
          '<button class="wa-sc-btn" type="button">打开开局档案</button>' +
        '</div>';
      host.querySelector(".wa-sc-btn").addEventListener("click", function () { open({}); });
    }
    fill();
    try { G.addEventListener("yj-world-archive-change", fill); } catch (e) {}
  }

  /* ---------- 看详情→进创作室：设定台按 preset 预填（默认值，可逐条改） ---------- */
  function applyUrlPreset() {
    var pid;
    try { pid = new URLSearchParams(location.search).get("preset"); } catch (e) { return false; }
    if (!pid) return false;
    var card = null;
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === pid) { card = CARDS[i]; break; }
    if (!card) return false;
    var cur = "";
    try { cur = (G.storyFramework && G.storyFramework.config && G.storyFramework.config.genreKey) || ""; } catch (e) {}
    /* 剧本归属世界 ≠ 当前世界：不预填（跳转已带 genre 参数，正常不会走到这里） */
    if (cur && card.genre && cur !== card.genre) return false;

    (card.prefill || []).forEach(function (pf) {
      var val = pf.value;
      if (typeof pf.liveValue === "function") {
        try { var lv = pf.liveValue(); if (typeof lv === "string" && lv) val = lv; } catch (e) {}
      }
      if (pf.select) {
        var sel = document.getElementById(pf.select);
        if (sel) {
          var ok = false;
          for (var oi = 0; oi < sel.options.length; oi++) if (sel.options[oi].value === val) ok = true;
          /* 创世台 fw_power 之类选项值是整段字符串，逐个匹配 */
          if (!ok && sel.options.length) {
            for (var oi2 = 0; oi2 < sel.options.length; oi2++) {
              if (sel.options[oi2].value.indexOf(val.slice(0, 8)) === 0) { sel.value = sel.options[oi2].value; ok = true; break; }
            }
          }
          if (ok) sel.value = val;
        }
      }
      if (pf.textId) {
        var ta = document.getElementById(pf.textId);
        if (ta) { ta.value = val; if (ta.style.display === "none") ta.style.display = "block"; }
      }
      if (pf.openingCustom) {
        var cust = document.querySelector('.opening-item[data-id="custom"]');
        if (cust && G.StorySetupWizard && typeof G.StorySetupWizard.selectOpening === "function") {
          G.StorySetupWizard.selectOpening(cust);
        }
      }
    });
    /* 同步说明文字与自定义框显隐（剧本=默认值，玩家可逐条改） */
    var Wiz = G.StorySetupWizard;
    if (Wiz && typeof Wiz.updateDesc === "function") {
      ["perspective", "style", "aptitude"].forEach(function (f) {
        var st = document.getElementById("wiz_" + f);
        if (st) { try { Wiz.updateDesc(f); } catch (e) {} }
      });
    }
    say("已按「" + card.name + "」预填开局剧本——设定台每条都可改");
    return true;
  }

  /* ---------- 公共 API ---------- */
  G.WorldArchive = {
    version: "7.8.0-wa1",
    open: open,
    close: close,
    mountStudioCard: mountStudioCard,
    applyUrlPreset: applyUrlPreset,
    isArchived: isArchived,
    archiveCount: archiveCount,
    cards: CARDS.slice(),
    worldVisible: worldVisible
  };

  /* 自启动：studio 侧栏小卡（有宿主才挂）；面板本体一律由入口显式 open()。
     同时广播就绪事件：left-rail 的「开局档案」入口 need() 依赖 WorldArchive 存在，
     宿主监听后补一次 render，避免首帧判空把入口藏掉。 */
  function boot() {
    try { mountStudioCard(); } catch (e) { console.warn("[swallowed] world-archive", e); }
    try { G.dispatchEvent(new CustomEvent("yj-world-archive-ready")); } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

})(window);
