/* 云境 · 万象工坊④玩家分享 → 引擎真实装载适配器（v7.8.8）
 *
 * 职责：把社区下载的作品文件字节，接入引擎**既有**的导入/装载能力，不另起一套并行状态。
 *   · map       → window.AtlasUserData.importJSON(text)（舆图资料库玩家扩展数据层）
 *   · save      → window.SaveSlots._importPkg(pkg)（存档书架，收进新档位、绝不覆盖现有档）
 *   · character → window.CardIO.normalize + window.CardHub.importCard（众生相 + 知识库 + 世界书）
 *   · assistant → 独立单文件 HTML 工具：引擎无可编程"安装"入口，诚实实现为
 *                 「下载到本机 + 沙箱 iframe 打开」，不伪造已安装标记
 *
 * preset / regex / worldbook 仍由 workshop-ui.js 直接调 YunjingPresetIO / YunjingRegexIO /
 * StoryDLCManager，保持原行为不变。
 *
 * 所有导入失败都抛明确原因；只有确认写入引擎数据后才返回 installed:true。
 */
(function () {
  "use strict";

  var VER = "7.8.8";
  var loaded = {};

  function ensureScript(src) {
    if (loaded[src]) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.querySelector('script[src="' + src.split("?")[0] + '"]');
      if (s && window.__yjScriptsLoaded && window.__yjScriptsLoaded[src]) {
        loaded[src] = true; return resolve();
      }
      var el = document.createElement("script");
      el.src = src;
      el.onload = function () {
        loaded[src] = true;
        window.__yjScriptsLoaded = window.__yjScriptsLoaded || {};
        window.__yjScriptsLoaded[src] = true;
        resolve();
      };
      el.onerror = function () { reject(new Error("引擎模块加载失败：" + src)); };
      document.head.appendChild(el);
    });
  }
  function mod(name) {
    return ensureScript("js/" + name + ".js?v=" + VER);
  }
  function toText(bytes) {
    try { return new TextDecoder("utf-8").decode(bytes); }
    catch (e) { throw new Error("文件不是有效的 UTF-8 文本"); }
  }
  function parseJson(text, label) {
    try {
      var o = JSON.parse(text);
      if (!o || typeof o !== "object") throw new Error("空对象");
      return o;
    } catch (e) { throw new Error(label + " JSON 解析失败：" + (e && e.message)); }
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function fileNameOf(item, bytes) {
    var p = String(item.package || item.file || "");
    var base = p.split("/").pop() || "";
    if (/\.(json|html|htm|gz|zip)$/i.test(base)) return base;
    var ext = bytes && /^\s*\{/.test(toText(bytes)) ? "json" : "html";
    return (item.title || item.slug || "work") + "." + ext;
  }

  /* ---------- map：舆图玩家扩展数据 ---------- */
  async function installMap(item, bytes) {
    await mod("atlas-userdata");
    var obj = parseJson(toText(bytes), "地图数据");
    var d = obj.data && typeof obj.data === "object" ? obj.data : obj;
    var isAtlas = obj.app === "yunjing-atlas-userdata" ||
      ["edits", "addPlaces", "delPlaces", "worlds"].some(function (k) { return d[k] && typeof d[k] === "object"; });
    if (!isAtlas) throw new Error("不是舆图玩家数据包（缺少 edits/addPlaces/delPlaces/worlds）");
    var res = window.AtlasUserData && window.AtlasUserData.importJSON(toText(bytes));
    if (!res || !res.ok) throw new Error((res && res.msg) || "舆图数据导入失败");
    return {
      ok: true, installed: true, kind: "map",
      msg: "已导入地图「" + (item.title || item.slug) + "」到舆图资料库（" + res.msg + "）"
    };
  }

  /* ---------- save：存档书架单档导入（收新档，不覆盖） ---------- */
  async function installSave(item, bytes) {
    await mod("save-codec");
    await mod("save-slots");
    var text = window.SaveCodec && window.SaveCodec.gunzip
      ? await window.SaveCodec.gunzip(bytes) : toText(bytes);
    var pkg = parseJson(text, "存档");
    var okApp = window.YunjingID && window.YunjingID.acceptApp
      ? window.YunjingID.acceptApp(pkg.app)
      : (pkg.app === "yunjing" || pkg.app === "moshu");
    /* 全量备份会覆盖本机全部数据，绝不一键自动执行：诚实降级为下载 + 明确路径 */
    if (pkg.type === "full" || pkg.ls) {
      downloadBlob(new Blob([bytes], { type: "application/octet-stream" }), fileNameOf(item, bytes));
      return {
        ok: true, installed: false, downloaded: true, kind: "save",
        msg: "这是全量备份（会覆盖本机全部数据），已下载到本机；请到「创作室 → 书架 → 全量恢复」手动导入（导入前会自动备份）"
      };
    }
    if (!okApp || !pkg.save) throw new Error("不是云境单档存档文件（缺少 app/save 字段）");
    var SS = window.SaveSlots;
    if (pkg.genre && pkg.genre !== SS._fwGenre()) {
      throw new Error("该存档属于「" + pkg.genre + "」工坊，请打开对应工坊导入");
    }
    var before = SS.list().length;
    await SS._importPkg(pkg);
    /* workshop.html 没有书架样式，导入成功后立即移除自动弹出的书架浮层，避免无样式遮挡 */
    try { SS.close(); } catch (e) {}
    var after = SS.list().length;
    if (after <= before) throw new Error("存档未真正写入书架");
    var name = (pkg.meta && (pkg.meta.name || pkg.meta.title)) || (item.title || "导入档");
    return {
      ok: true, installed: true, kind: "save",
      msg: "已导入存档「" + name + "」为新档位（未覆盖现有存档，可到创作室书架查看）"
    };
  }

  /* ---------- character：标准角色卡（V2/V3 JSON） ---------- */
  async function installCharacter(item, bytes) {
    var text = toText(bytes);
    var obj = parseJson(text, "角色卡");
    if (!obj.data && !obj.name) throw new Error("不是角色卡结构（缺少 data 或 name 字段）");
    await mod("card-io");
    await mod("knowledge-manager");
    await mod("immersive-suite");
    await mod("card-hub");
    /* CardIO.normalize 内部 cardData() 同时兼容 V2(data 包裹) / V3(顶层) / 裸 JSON */
    var norm = window.CardIO && window.CardIO.normalize(obj);
    if (!norm || !norm.name) throw new Error("角色卡解析失败：读不到角色名");
    var KM = window.StoryKnowledge;
    var kbBefore = KM && Array.isArray(KM.knowledgeBase) ? KM.knowledgeBase.length : 0;
    var res = await window.CardHub.importCard(norm, { gallery: true, knowledge: true, book: true, greeting: false });
    var kbAfter = KM && Array.isArray(KM.knowledgeBase) ? KM.knowledgeBase.length : 0;
    if (!res || !res.ok || (!res.results.length && kbAfter <= kbBefore)) {
      throw new Error("角色卡未写入任何引擎数据（知识库与众生相均未落地）");
    }
    return {
      ok: true, installed: true, kind: "character",
      msg: "已导入角色「" + norm.name + "」：" + (res.results.join("；") || "知识库已建档")
    };
  }

  /* ---------- assistant：独立单文件 HTML 工具（下载 + 沙箱打开，不伪造安装） ---------- */
  function openAssistantSandbox(item, text) {
    var modal = document.getElementById("wjAssistantModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "wjAssistantModal";
      modal.className = "wj-modal";
      modal.style.display = "none";
      modal.innerHTML =
        '<div class="wj-modal-box" style="width:min(920px,96vw);height:min(760px,92vh);display:flex;flex-direction:column">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">' +
        '<h2 id="wjAssistantTitle" style="margin:0">辅助器</h2>' +
        '<div style="display:flex;gap:8px">' +
        '<button type="button" class="wj-btn" id="wjAssistantDownload">⬇ 下载到本机</button>' +
        '<button type="button" class="wj-btn" id="wjAssistantClose">关闭</button>' +
        '</div></div>' +
        '<div style="font-size:11.5px;opacity:.7;margin-bottom:8px">独立单文件 HTML 工具在隔离沙箱中运行，不读取云境本地存储，也不会写入引擎安装状态。</div>' +
        '<iframe id="wjAssistantFrame" title="辅助器沙箱" sandbox="allow-scripts allow-forms allow-modals" ' +
        'style="flex:1;width:100%;border:1px solid var(--wj-line);border-radius:10px;background:#fff"></iframe>' +
        '</div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", function (e) { if (e.target === modal) modal.style.display = "none"; });
      document.getElementById("wjAssistantClose").onclick = function () { modal.style.display = "none"; };
      document.getElementById("wjAssistantDownload").onclick = function () {
        var cur = modal._current;
        if (cur) downloadBlob(new Blob([cur.bytes], { type: "text/html;charset=utf-8" }), cur.name);
      };
    }
    var name = fileNameOf(item, null);
    modal._current = { bytes: text, name: name };
    document.getElementById("wjAssistantTitle").textContent = "辅助器 · " + (item.title || item.slug);
    var frame = document.getElementById("wjAssistantFrame");
    /* 沙箱无 allow-same-origin：社区工具若直接访问 localStorage 会抛异常。
       注入隔离的内存 storage 垫片，既不泄漏云境本地数据，也保证工具零报错运行。 */
    var shim = '<script>(function(){try{void window.localStorage;}catch(e){' +
      'var m={};Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return{' +
      'getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},' +
      'setItem:function(k,v){m[k]=String(v);},removeItem:function(k){delete m[k];},' +
      'clear:function(){m={};},key:function(i){return Object.keys(m)[i]||null;},' +
      'get length(){return Object.keys(m).length;}};}});}})();<\/script>\n';
    frame.srcdoc = shim + text;
    modal.style.display = "flex";
  }
  async function installAssistant(item, bytes) {
    var text = toText(bytes);
    if (!/<!doctype|<html|<body|<script/i.test(text)) {
      throw new Error("辅助器不是单文件 HTML 工具");
    }
    var name = fileNameOf(item, bytes);
    downloadBlob(new Blob([bytes], { type: "text/html;charset=utf-8" }), name);
    openAssistantSandbox(item, text);
    return {
      ok: true, installed: false, downloaded: true, opened: true, kind: "assistant",
      msg: "已下载「" + (item.title || item.slug) + "」到本机并在沙箱面板打开（辅助器为独立 HTML 工具，不写入引擎）"
    };
  }

  /* ---------- 统一分派 ---------- */
  async function install(kind, item, bytes) {
    if (!(bytes && bytes.length)) throw new Error("作品文件为空");
    if (kind === "map") return await installMap(item, bytes);
    if (kind === "save") return await installSave(item, bytes);
    if (kind === "character") return await installCharacter(item, bytes);
    if (kind === "assistant") return await installAssistant(item, bytes);
    throw new Error("不支持的适配器类型：" + kind);
  }

  window.YJWorkshopAdapters = {
    install: install,
    openAssistantSandbox: openAssistantSandbox,
    fileNameOf: fileNameOf
  };
})();
