/* 云境 · 写作扩展包 · writing-suite
 * 本文件由 scripts/dlc/build-writing-pack.mjs 自动生成，勿手改。
 * 内容：7 个文件 —— 写小说 / 长篇创作 / 原创设计工坊。
 * 主体是玩卡；这套创作功能是可选扩展，装上后创作模式可用。
 * 安装方式：下载本文件 → 注入 <script>。
 */
;(function(){
"use strict";
if (!window.__YJ_DLC__) {
  window.__YJ_DLC__ = { meta: {}, css: [], loaded: [] };
  window.__YJ_DLC_META__ = function (m) { window.__YJ_DLC__.meta[m.g] = m; };
  window.__YJ_DLC_CSS__ = function (name, css) {
    if (window.__YJ_DLC__.css.indexOf(name) >= 0) return;
    window.__YJ_DLC__.css.push(name);
    var st = document.createElement("style");
    st.setAttribute("data-yj-dlc-css", name);
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  };
}
})();
// --- js/creation-hub.js ---
;(function(){
/* ============================================================
 * 云境 · 二创版块 v1.0（v6.4.0）
 * ------------------------------------------------------------
 * 玩家可见：浏览/下载二创作品（按时间倒序）、发布向导（确认→打包→上传）。
 * 依赖：ZipWriter、GithubClient、storyFramework（读本机二创内容）。
 * 数据不上传密钥：manifest 与包体经扫描确认无 token / apiKey。
 * 版权：云境独立实现，无第三方源码。
 * ============================================================ */
(function () {
  'use strict';

  var host = null;
  /* 全局名统一为 CreationHub（与 studio.html 调用一致）；StoryHub 保留为兼容别名。
     在对象创建之初即注册，避免 IIFE 中途异常导致 CreationHub 缺失、入口走失败分支。 */
  var CH = globalThis.CreationHub = globalThis.StoryHub = {};

  function toast(t, type) { try { window.showToast && window.showToast(t, type || 'info'); } catch (e) { console.debug('[CreationHub]', t); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtTime(iso) {
    try { var d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    catch (e) { return iso || ''; }
  }

  /* ---------- 安全提醒（常驻） ---------- */
  function safetyBar() {
    return '<div style="background:rgba(220,80,80,.1);border:1px solid rgba(220,120,120,.4);border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:12.5px;line-height:1.8;color:#f0d7d7;">' +
      '<b style="color:#ff9b9b">⚠ 安全提醒</b> · 二创作品由玩家自行上传，云境开发者<b>不审核、不参与、不担责</b>。' +
      '下载与运行前请自行查看源码，谨防病毒或恶意代码；所有作品默认<b>开源、非盈利</b>，如发现违规内容请向 GitHub 仓库举报。' +
      '</div>';
  }

  /* ---------- 面板骨架 ---------- */
  function shell() {
    return '<div style="max-width:900px;margin:0 auto;padding:8px 4px 40px;font-family:inherit;">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">' +
        '<h2 style="margin:0;font-size:22px;color:#f4d896;font-family:' + "'Noto Serif CJK SC',serif" + ';">✦ 云境 · 创意工坊</h2>' +
        '<span style="font-size:12px;color:#9a94c0;">唯一文件夹 community/works/ · 按时间排列 · 云境内下载安装 · 开发者不参与</span>' +
        '<span style="flex:1"></span>' +
        '<button id="ch-publish" style="cursor:pointer;border:1px solid #f4d896;background:#f4d896;color:#1a1530;font-weight:700;border-radius:9px;padding:8px 16px;font-size:13px;">＋ 发布我的二创</button>' +
      '</div>' +
      safetyBar() +
      '<div id="ch-tokenbar" style="font-size:12px;color:#bfb9d4;margin-bottom:12px;"></div>' +
      '<div id="ch-list" style="display:grid;gap:12px;"><div style="color:#9a94c0;font-size:13px;">正在加载二创列表…</div></div>' +
      '<div id="ch-wizard" style="display:none;margin-top:22px;border-top:1px dashed rgba(244,216,150,.3);padding-top:18px;"></div>' +
      '</div>';
  }

  function tokenBar() {
    var GC = globalThis.GithubClient;
    if (!GC) return '（ GitHub 客户端未就绪 ）';
    if (GC.hasToken()) {
      return '✅ 已连接 GitHub' + (GC.getUser() ? '（' + esc(GC.getUser()) + '）' : '') +
        ' · <a href="#" id="ch-logout" style="color:#c9b6ff;">断开</a>';
    }
    return '未连接 GitHub — 浏览/下载无需连接；<b style="color:#c9b6ff">发布</b>需填自己的 token（只存本机）。';
  }

  /* ---------- 浏览列表（v6.6.0：数据源=唯一总文件夹 community/works 的清单） ---------- */
  var LIST_SEQ = 0; // 防止旧的异步渲染覆盖新的
  async function renderList() {
    var box = document.getElementById('ch-list');
    if (!box) return;
    var mySeq = ++LIST_SEQ;
    var tb = document.getElementById('ch-tokenbar');
    if (tb) tb.innerHTML = tokenBar();
    var lo = document.getElementById('ch-logout');
    if (lo) lo.onclick = function (e) { e.preventDefault(); if (confirm('断开 GitHub 连接？（仅清除本机 token，不影响作品）')) { globalThis.GithubClient.clearToken(); renderList(); } };
    var GC = globalThis.GithubClient;
    if (!GC || !GC.listWorks) { box.innerHTML = '<div style="color:#f0b0b0;font-size:13px;">创意工坊组件未就绪，请刷新页面。</div>'; return; }
    var res;
    try {
      res = await Promise.race([
        GC.listWorks(),
        new Promise(function (r) { setTimeout(function () { r({ ok: false, error: '连接超时' }); }, 14000); })
      ]);
    } catch (e) { res = { ok: false, error: (e && e.message) || '网络错误' }; }
    if (mySeq !== LIST_SEQ) return; // 已被新一次渲染取代
    // v7.4.1：网络/缓存/内置清单都失败时（含 Promise.race 超时），读随包基线清单显示正常空态，
    // 而不是让整个二创板块报「加载失败」——这是「二创无法加载」的根因修复。
    if (!res.ok) {
      try {
        var lr = await fetch('community/works/catalog.json?_=' + Date.now(), { cache: 'no-store' });
        if (lr && lr.ok) {
          var lo = await lr.json();
          res = { ok: true, items: (lo && Array.isArray(lo.items)) ? lo.items : [], local: true };
        }
      } catch(e){console.warn("[swallowed] creation-hub",e)}
    }
    if (!res.ok) {
      box.innerHTML = '<div style="color:#f0b0b0;font-size:13px;line-height:1.8;">创意工坊清单加载失败：' + esc(res.error || '网络不通') +
        '<br>浏览/下载在云境内完成（已内置多线路自动切换与本机缓存）；首次需联网，断网时读上次缓存。上传需填自己的 token。</div>';
      return;
    }
    var items = res.items || [];
    if (!items.length) {
      box.innerHTML = '<div style="color:#9a94c0;font-size:13px;">创意工坊还没有作品。成为第一个发布者吧 ✦<br><span style="font-size:12px;color:#8f89a8;">（作品统一存于仓库 community/works/ 单一文件夹，按时间排列）</span></div>'
        + (res.local ? '<div style="font-size:11px;color:#7f7a9a;margin-top:6px;">（当前离线 · 显示内置清单；联网后可看到社区最新作品）</div>' : '');
      return;
    }
    box.innerHTML = items.map(function (it, idx) {
      var sec = it._sec; // 由下方并发读取填充
      var rawUrl = GC.getPackageUrl(it.slug);
      var na = '';
      function row(label, val, color) {
        return '<div style="margin:5px 0;font-size:12.5px;line-height:1.65;color:' + (color || '#c6c0d6') + ';"><b style="color:#e7c899;">' + label + '：</b><span style="white-space:pre-wrap;">' + esc(val || na || '—') + '</span></div>';
      }
      var pkgDisp = (it.package || ('community/works/' + it.slug + '/package.zip')) +
        (it.size ? ' · ' + Math.round(it.size / 1024) + ' KB' : '') + ' · 真 zip 包体与说明同处';
      return '<div class="ch-work" data-idx="' + idx + '" style="background:rgba(24,20,48,.72);border:1px solid rgba(244,216,150,.28);border-radius:14px;padding:14px 16px;">' +
        '<div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;">' +
          '<b style="color:#f4d896;font-size:15px;">' + esc(it.title) + '</b>' +
          '<span style="font-size:11px;color:#9a94c0;">by ' + esc(it.author || '匿名') + ' · ' + fmtTime(it.createdAt) + '</span>' +
        '</div>' +
        row('① 简介', (sec && sec.intro) || it.summary, '#c6c0d6') +
        row('② 特点', sec && sec.feature, '#bfb9d4') +
        row('③ 二创内容', sec && sec.content, '#c9bfe0') +
        row('📦 打包源码', pkgDisp, '#8fd6a8') +
        '<div style="font-size:11px;color:#7f7a9a;margin-top:4px;">作品路径：' + esc('community/works/' + it.slug + '/') + '</div>' +
        '<div style="display:flex;gap:12px;align-items:center;margin-top:9px;flex-wrap:wrap;">' +
          '<button class="ch-install" data-idx="' + idx + '" style="cursor:pointer;border:1px solid #c9b6ff;background:rgba(201,182,255,.14);color:#d9c9ff;border-radius:8px;padding:6px 12px;font-size:12px;">⚡ 一键下载安装</button>' +
          '<a href="' + esc(rawUrl) + '" target="_blank" rel="noopener" style="color:#8fd6a8;font-size:12px;text-decoration:none;">⬇ 下载包体</a>' +
        '</div>' +
      '</div>';
    }).join('') + (res.cached ? '<div style="color:#f0c98f;font-size:12px;margin-top:10px;">⚠ 离线 · 显示上次缓存的清单</div>' : '');

    // 并发（上限 5）读每个作品的 README 解析四段，回填后再刷新文本（不影响已显示的时间/标题/下载）
    var queue = items.slice();
    async function worker() {
      while (queue.length) {
        var work = queue.shift();
        var i = items.indexOf(work);
        try {
          var r = await GC.readWorkFile(work.slug, 'README.md');
          if (r.ok) work._sec = parseSections(r.text);
        } catch(e){console.warn("[swallowed] creation-hub",e)}
        if (mySeq !== LIST_SEQ) return;
        // 就地更新该卡片的三段文本
        var card = box.querySelector('.ch-work[data-idx="' + i + '"]');
        if (card && work._sec) {
          var spans = card.querySelectorAll('span[style*="white-space"]');
          if (spans[0]) spans[0].textContent = work._sec.intro || work.summary || '—';
          if (spans[1]) spans[1].textContent = work._sec.feature || '—';
          if (spans[2]) spans[2].textContent = work._sec.content || '—';
        }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker(), worker()]);

    [].slice.call(box.querySelectorAll('.ch-install')).forEach(function (btn) {
      btn.onclick = function () {
        var i = parseInt(btn.getAttribute('data-idx'), 10);
        var it = items[i];
        if (!it) return;
        openInstall({ slug: it.slug, rawUrl: GC.getPackageUrl(it.slug) }, { title: it.title });
      };
    });
  }

  /* Issue body 里用约定标记解析 */
  function parseNote(body) {
    var m = String(body || '').match(/<!--YJ_NOTE-->([\s\S]*?)<!--\/YJ_NOTE-->/);
    return m ? m[1].trim() : '';
  }
  /** 四段式解析：有 YJ_V2 走四段，否则用老 note 回退（A7 兼容） */
  function parseSections(body) {
    var PE = globalThis.PatchEngine;
    var four = PE && PE.parseFourSectionBody ? PE.parseFourSectionBody(body) : null;
    if (four) return { v2: true, intro: four.intro, feature: four.feature, content: four.content, pkg: four.pkgText };
    // 老作品单段回退
    return { v2: false, intro: parseNote(body), feature: '', content: '', pkg: '' };
  }
  function parseGist(body) {
    var m = String(body || '').match(/<!--YJ_GIST-->([\s\S]*?)<!--\/YJ_GIST-->/);
    if (!m) return null;
    try { return JSON.parse(m[1].trim()); } catch (e) { return null; }
  }

  /* ---------- 增量安装（v6.5.0）：下载→解包→三方差异预览→选处置→备份→应用→回滚 ---------- */
  function b64ToBytes(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  async function fetchPackage(gist) {
    var GC = globalThis.GithubClient;
    if (!gist) return { ok: false, error: '该作品没有可用的包体链接' };
    // v6.6.0：works 作品优先走 contents API 取字节（无 raw CDN 缓存、始终最新、带 token 绕限流）
    if (gist.slug && GC.getWorkPackageBytes) {
      var wb = await GC.getWorkPackageBytes(gist.slug);
      if (wb.ok) return { ok: true, u8: wb.bytes, via: 'contents' };
      // contents 失败（如匿名限流）再回退 raw
    }
    if (!gist.rawUrl) return { ok: false, error: '该作品没有可用的包体链接' };
    var parts = gist.parts && gist.parts.length ? gist.parts : [{ rawUrl: gist.rawUrl }];
    var segs = [], rawBytes = [];
    for (var i = 0; i < parts.length; i++) {
      var r = await GC.downloadGistRaw(parts[i].rawUrl);
      if (!r.ok) return { ok: false, error: '下载第 ' + (i + 1) + '/' + parts.length + ' 卷失败：' + (r.error || '') };
      segs.push(r.text);
      rawBytes.push(r.bytes);
    }
    // v6.5.1 兼容：包体若以 zip 魔数 PK\x03\x04 开头 → GitHub 存的是原始二进制，直接用；
    // 否则是 b64 文本（旧版 Gist / 分卷片段），按 base64 解码。
    var first = String(segs[0] || '');
    if (first.charCodeAt(0) === 0x50 && first.charCodeAt(1) === 0x4b && first.charCodeAt(2) === 0x03) {
      var all = [], off = 0, k;
      for (k = 0; k < rawBytes.length; k++) {
        var b = rawBytes[k] || b64ToBytes(segs[k]);
        for (var j = 0; j < b.length; j++) all[off++] = b[j];
      }
      return { ok: true, u8: new Uint8Array(all) };
    }
    try { return { ok: true, u8: b64ToBytes(segs.join('')) }; }
    catch (e) { return { ok: false, error: '包体 base64 解码失败' }; }
  }

  async function openInstall(gist, meta) {
    var PE = globalThis.PatchEngine, ZW = globalThis.ZipWriter, CA = globalThis.ContentAdapters;
    var root = document.getElementById('ch-root');
    if (!PE || !ZW || !CA) { toast('补丁组件未就绪，请刷新', 'error'); return; }
    var panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;inset:0;z-index:9500;background:rgba(8,6,20,.98);overflow:auto;padding:24px;';
    panel.innerHTML = '<div style="max-width:820px;margin:0 auto;font-family:inherit;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">' +
        '<h2 style="color:#f4d896;font-size:20px;margin:0;">⚙ 增量安装 · ' + esc(meta.title || '二创作品') + '</h2>' +
        '<button id="ins-close" style="cursor:pointer;border:1px solid rgba(244,216,150,.4);background:transparent;color:#e7c899;border-radius:9px;padding:6px 14px;">✕ 关闭</button>' +
      '</div>' + safetyBar() +
      '<div id="ins-body" style="color:#c6c0d6;font-size:13px;line-height:1.9;">正在下载并解析补丁包…</div>' +
      '</div>';
    document.body.appendChild(panel);
    document.getElementById('ins-close').onclick = function () { panel.remove(); };
    var body = document.getElementById('ins-body');
    try {
      var pkg = await fetchPackage(gist);
      if (!pkg.ok) { body.innerHTML = '<span style="color:#f0b0b0">下载失败：' + esc(pkg.error) + '</span>'; return; }
      var files = await ZW.unzip(pkg.u8);
      var mf = files.find(function (f) { return f.name === 'manifest.json'; });
      if (!mf) { body.innerHTML = '<span style="color:#f0b0b0">包内缺少 manifest.json，不是合法的增量补丁包。</span>'; return; }
      var manifest;
      try { manifest = JSON.parse(ZW.entryText(mf)); } catch (e) { body.innerHTML = '<span style="color:#f0b0b0">manifest.json 解析失败。</span>'; return; }
      // 还原 theirs 内容项
      var theirs = (manifest.changes || []).map(function (c) {
        var f = files.find(function (x) { return x.name === c.file; });
        var data = PE.TOMB;
        if (f) { try { data = JSON.parse(ZW.entryText(f)).data; } catch(e){console.warn("[swallowed] creation-hub",e)} }
        return { key: c.key, kind: c.kind, hash: c.newHash || PE.hash(data), data: data };
      });
      // 本机现状 + 基线
      var ours = CA.collect({}).items;
      var baseList = readLocalBaseline() || theirs.map(function (t) { return { key: t.key, kind: t.kind, hash: manifest.changes.find(function (c) { return c.key === t.key; }).baseHash || PE.TOMB }; });
      var decisions = PE.plan(baseList, ours, theirs);
      var sum = PE.summarize(decisions);
      var vc = PE.versionCheck(manifest.baseVersion, window.YJ_VER || 'unknown', manifest.baseVersion);

      // 密钥二次扫描（下载端也扫一遍，防发布端绕过）
      var bad = PE.scanSecrets(theirs);
      if (bad.length) {
        body.innerHTML = '<span style="color:#ff9b9b">安全拦截：包内检测到疑似密钥字段（' + bad.map(esc).join(', ') + '），已中止安装。</span>';
        return;
      }

      var vcColor = vc.level === 'ok' ? '#8fd6a8' : '#f0c98f';
      var rows = decisions.map(function (d, i) {
        var label = { sync:'已一致·跳过', overwrite:'直接覆盖', keep:'保留我的', merge:'自动合并', conflict:'冲突·需你选' }[d.action];
        var color = { sync:'#8f89a8', overwrite:'#8fd6a8', keep:'#bfb9d4', merge:'#c9b6ff', conflict:'#ff9b9b' }[d.action];
        var choice = d.action === 'conflict'
          ? ' <label style="color:#e7c899"><input type="radio" name="c' + i + '" value="ours" checked>保留我的</label> <label style="color:#e7c899"><input type="radio" name="c' + i + '" value="theirs">用作者的</label>'
          : '';
        return '<div style="border-bottom:1px solid rgba(255,255,255,.06);padding:5px 0;">' +
          '<span style="color:' + color + '">● ' + label + '</span> · ' + esc(d.key) +
          (d.conflictKeys && d.conflictKeys.length ? ' <span style="color:#f0b0b0">冲突字段:' + d.conflictKeys.map(esc).join(',') + '</span>' : '') +
          choice + '</div>';
      }).join('');

      body.innerHTML =
        '<div style="background:rgba(244,216,150,.08);border:1px solid rgba(244,216,150,.25);border-radius:10px;padding:10px 14px;margin-bottom:14px;">' +
          '<div style="color:' + vcColor + '">版本检查：' + esc(vc.msg) + '</div>' +
          '<div style="margin-top:6px;">改动统计：' + sum.total + ' 项 · 覆盖 ' + sum.overwrite + ' · 合并 ' + sum.merge + ' · 保留 ' + sum.keep + ' · 已同步 ' + sum.sync + ' · <b style="color:#ff9b9b">冲突 ' + sum.conflict + '</b></div>' +
          (manifest.unscanned && manifest.unscanned.length ? '<div style="color:#8f89a8;font-size:12px;margin-top:6px;">发布方未纳入的类型：' + manifest.unscanned.map(function(u){return esc(u.kind||'?')}).join(', ') + '</div>' : '') +
        '</div>' +
        '<div style="max-height:320px;overflow:auto;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 12px;margin-bottom:14px;">' + (rows || '（无改动项）') + '</div>' +
        '<div style="font-size:12.5px;color:#bfb9d4;margin-bottom:12px;">安装前会自动<b>备份</b>将被改动的原始内容；装完若不满意可<b>一键回滚</b>。冲突项未选择则保持原样。</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
          '<button id="ins-apply" style="cursor:pointer;border:1px solid #f4d896;background:#f4d896;color:#1a1530;font-weight:700;border-radius:9px;padding:9px 18px;">备份并安装</button>' +
          '<button id="ins-rollback" style="cursor:pointer;border:1px solid rgba(244,216,150,.4);background:transparent;color:#e7c899;border-radius:9px;padding:9px 18px;">↩ 回滚到安装前</button>' +
        '</div>' +
        '<div id="ins-log" style="color:#8fd6a8;font-size:12.5px;margin-top:12px;line-height:1.8;"></div>';

      var log = document.getElementById('ins-log');
      var lastBackup = null;
      document.getElementById('ins-apply').onclick = function () {
        // 收集冲突裁决
        var resolutions = {};
        decisions.forEach(function (d, i) {
          if (d.action === 'conflict') {
            var sel = panel.querySelector('input[name="c' + i + '"]:checked');
            if (sel) resolutions[d.key] = sel.value;
          }
        });
        var ops = PE.applyList(decisions, resolutions);
        if (!ops.length) { log.style.color = '#f0c98f'; log.textContent = '没有需要应用的操作（可能全部已同步/保留/冲突未选）。'; return; }
        lastBackup = PE.makeBackup(decisions, 'install ' + new Date().toLocaleString());
        // 备份入栈（固定上限）
        var stack = [];
        try { stack = JSON.parse((globalThis.MoStore || localStorage).getItem(K_BACKUPS) || '[]'); } catch(e){console.warn("[swallowed] creation-hub",e)}
        stack = PE.pushBackup(stack, lastBackup);
        try { (globalThis.MoStore || localStorage).setItem(K_BACKUPS, JSON.stringify(stack)); } catch(e){console.warn("[swallowed] creation-hub",e)}
        var res = CA.apply(ops, CA.localWriter());
        if (res.errors.length) { log.style.color = '#ff9b9b'; log.textContent = '部分写入失败：' + res.errors.map(function(e){return e.key}).join(', '); return; }
        log.style.color = '#8fd6a8'; log.textContent = '✅ 已应用 ' + res.done.length + ' 项。原始内容已备份；若有问题点"回滚到安装前"。';
      };
      document.getElementById('ins-rollback').onclick = function () {
        var stack = [];
        try { stack = JSON.parse((globalThis.MoStore || localStorage).getItem(K_BACKUPS) || '[]'); } catch(e){console.warn("[swallowed] creation-hub",e)}
        if (!stack.length) { log.style.color = '#f0c98f'; log.textContent = '没有可回滚的备份。'; return; }
        var bak = stack[stack.length - 1];
        var res = CA.apply(PE.rollbackList(bak), CA.localWriter());
        stack.pop();
        try { (globalThis.MoStore || localStorage).setItem(K_BACKUPS, JSON.stringify(stack)); } catch(e){console.warn("[swallowed] creation-hub",e)}
        log.style.color = res.errors.length ? '#ff9b9b' : '#8fd6a8';
        log.textContent = res.errors.length ? ('回滚部分失败：' + res.errors.map(function(e){return e.key}).join(', ')) : ('↩ 已回滚 ' + res.done.length + ' 项到安装前。');
      };
    } catch (e) {
      body.innerHTML = '<span style="color:#ff9b9b">安装异常：' + esc((e && e.message) || e) + '</span>';
    }
  }
  CH._openInstall = openInstall;

  /* ---------- 收集本机二创内容（增量包，全平台可行） ---------- */
  function collectLocalContent() {
    var picked = [];
    var ls = window.localStorage;
    // 只收玩家创作类键，排除 token/接口密钥/存档大正文
    var SAFE = /^(yunjing(p personality|Regex|RegexCustom|Custom|Ext|KB|Knowledge|DLC|Forge|Creator|WorldBook)|yj_.*(dlc|forge|creation|worldbook|regex))/i;
    var BLOCK = /(token|apikey|api_key|secret|password|存档|storySave_|transcript|yunjing_.*_tr$)/i;
    var found = [];
    try {
      for (var i = 0; i < ls.length; i++) {
        var k = ls.key(i);
        if (!k || BLOCK.test(k)) continue;
        if (/^(xy_|yunjing|DLC|Creator|forge|storyKB|worldExt|regex)/i.test(k)) found.push(k);
      }
    } catch(e){console.warn("[swallowed] creation-hub",e)}
    // IDB 里的长文本/DLC 若可枚举，交给上层异步补；这里先收 localStorage
    found.slice(0, 200).forEach(function (k) {
      try { picked.push({ name: 'local/' + k.replace(/[^\w.\-]/g, '_') + '.json', data: ls.getItem(k) || '' }); } catch(e){console.warn("[swallowed] creation-hub",e)}
    });
    return picked;
  }

  /* ---------- 本地基线（v6.5.0） ---------- */
  var K_BASE = 'yj_patch_baseline';
  var K_BACKUPS = 'yj_patch_backups';
  function readLocalBaseline() {
    try {
      var raw = (globalThis.MoStore || localStorage).getItem(K_BASE);
      if (!raw) return null;
      var o = JSON.parse(raw);
      return Array.isArray(o.items) ? o.items : null;
    } catch (e) { return null; }
  }
  function writeLocalBaseline(items) {
    try {
      var PE = globalThis.PatchEngine;
      (globalThis.MoStore || localStorage).setItem(K_BASE, JSON.stringify(PE.baseline(window.YJ_VER || 'unknown', items)));
    } catch(e){console.warn("[swallowed] creation-hub",e)}
  }
  CH._readLocalBaseline = readLocalBaseline;
  CH._writeLocalBaseline = writeLocalBaseline;

  /* ---------- 包体密钥扫描（硬门禁） ---------- */
  function scanSecrets(entries) {
    var bad = [];
    var PAT = /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9]{20,}|api[_-]?key\s*[:=]\s*['"][^'"]{12,}|Authorization\s*[:=])/i;
    entries.forEach(function (e) {
      var s = typeof e.data === 'string' ? e.data : '';
      if (s && PAT.test(s)) bad.push(e.name);
    });
    return bad;
  }

  /* ---------- 发布向导 ---------- */
  function openWizard() {
    var GC = globalThis.GithubClient;
    var w = document.getElementById('ch-wizard');
    if (!w) return;
    w.style.display = 'block';
    w.innerHTML =
      '<h3 style="color:#e7c899;font-size:17px;margin:0 0 12px;">发布二创作品</h3>' +
      '<div style="font-size:12.5px;color:#bfb9d4;line-height:1.8;margin-bottom:12px;">' +
        '作品以<b>增量补丁包</b>形式打包：以当前云境为基线，<b>只打包你改动过的部分</b>（新增/修改/删除），未动的不传。' +
        '覆盖 DLC/插件/小云工具/预设/世界书/世界/新内容/资源包/图片/视频/文件等；存档默认<b>剔除密钥</b>。token 永不入包。' +
        '<br>发布后落到创意工坊<b>唯一总文件夹</b> <code>community/works/时间戳-作品名/</code>，四段式说明（README.md）和包体（package.zip）<b>同处一个文件夹</b>，其它玩家在云境内即可一键下载安装。' +
      '</div>' +
      '<label style="display:block;font-size:12.5px;color:#c6c0d6;margin-bottom:6px;">作品名称</label>' +
      '<input id="wz-title" placeholder="例如：剑来·武夫境界增强版" style="width:100%;box-sizing:border-box;background:#16132e;border:1px solid rgba(244,216,150,.3);color:#efeaf8;border-radius:9px;padding:9px 11px;font-size:13px;font-family:inherit;margin-bottom:10px;">' +
      '<div style="font-size:11.5px;color:#8f89a8;margin:2px 0 10px;">以下四段为作品正文固定结构（简介 / 特点 / 二创内容 / 打包源码），缺一不可发布。</div>' +
      '<label style="display:block;font-size:12.5px;color:#c6c0d6;margin-bottom:6px;">① 简介（一句话概述，必填）</label>' +
      '<textarea id="wz-intro" rows="2" placeholder="例如：为剑来世界补充武夫十一境的完整突破体系。" style="width:100%;box-sizing:border-box;background:#16132e;border:1px solid rgba(244,216,150,.3);color:#efeaf8;border-radius:9px;padding:9px 11px;font-size:13px;font-family:inherit;resize:vertical;margin-bottom:10px;"></textarea>' +
      '<label style="display:block;font-size:12.5px;color:#c6c0d6;margin-bottom:6px;">② 特点（亮点，必填）</label>' +
      '<textarea id="wz-feature" rows="3" placeholder="例如：十一境数值细化；剑气长城地图考据；新增 8 个 DLC 词条。" style="width:100%;box-sizing:border-box;background:#16132e;border:1px solid rgba(244,216,150,.3);color:#efeaf8;border-radius:9px;padding:9px 11px;font-size:13px;font-family:inherit;resize:vertical;margin-bottom:10px;"></textarea>' +
      '<div style="background:rgba(201,182,255,.07);border:1px solid rgba(201,182,255,.22);border-radius:10px;padding:10px 13px;margin-bottom:10px;font-size:12px;color:#c9bfe0;line-height:1.8;">' +
        '<b style="color:#d9c9ff;">③ 二创内容</b>：发布时由系统自动比对基线生成改动清单（改了哪些 DLC / 世界书 / 预设 / 存档等），只读、不可手填。<br>' +
        '<b style="color:#d9c9ff;">④ 打包源码</b>：发布时自动打包你改动过的内容层明文（manifest + 逐项 JSON）为 package.zip，与四段式 README.md 一起放进 <code>community/works/时间戳-作品名/</code>。这是"玩家可继续修改的源码"，<b>不是</b>云境主程序 .js（浏览器读不到，主程序归开发者）。' +
      '</div>' +
      '<div style="background:rgba(220,80,80,.08);border:1px solid rgba(220,120,120,.3);border-radius:10px;padding:12px 14px;margin:12px 0;font-size:12.5px;color:#f0d7d7;line-height:1.9;">' +
        '<b style="color:#ff9b9b">发布前确认（四项必须全勾）</b>' +
        '<label style="display:block"><input type="checkbox" class="wz-ck"> 我同意本作品以<b>开源、非盈利</b>方式公开分享</label>' +
        '<label style="display:block"><input type="checkbox" class="wz-ck"> 我确认包内<b>不含</b>任何 API 密钥、密码或个人隐私</label>' +
        '<label style="display:block"><input type="checkbox" class="wz-ck"> 我理解下载者需<b>自行承担风险</b>，谨防病毒/恶意代码，作者与云境开发者不担责</label>' +
        '<label style="display:block"><input type="checkbox" class="wz-ck"> 我已如实填写简介、特点，并理解二创内容与打包源码由系统自动生成</label>' +
      '</div>' +
      '<div id="wz-token" style="font-size:12.5px;color:#c6c0d6;margin-bottom:10px;"></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
        '<button id="wz-go" style="cursor:pointer;border:1px solid #f4d896;background:#f4d896;color:#1a1530;font-weight:700;border-radius:9px;padding:9px 18px;font-size:13px;">确认并发布</button>' +
        '<button id="wz-cancel" style="cursor:pointer;border:1px solid rgba(244,216,150,.4);background:transparent;color:#e7c899;border-radius:9px;padding:9px 18px;font-size:13px;">取消</button>' +
      '</div>' +
      '<div id="wz-log" style="font-size:12.5px;color:#8fd6a8;margin-top:12px;line-height:1.8;"></div>';

    var tokBox = document.getElementById('wz-token');
    tokBox.innerHTML = GC.hasToken()
      ? '✅ 将用 GitHub 账号 <b style="color:#c9b6ff">' + esc(GC.getUser() || '已连接') + '</b> 发布'
      : '发布需 GitHub token：' +
        '<input id="wz-token-input" type="password" placeholder="粘贴 fine-grained token（只存本机）" style="width:100%;box-sizing:border-box;background:#16132e;border:1px solid rgba(244,216,150,.3);color:#efeaf8;border-radius:9px;padding:8px 10px;font-size:12.5px;font-family:inherit;margin-top:6px;">' +
        '<div style="font-size:11px;color:#8f89a8;margin-top:4px;">' + esc(GC.scopeHint()) + '</div>';

    document.getElementById('wz-cancel').onclick = function () { w.style.display = 'none'; };
    document.getElementById('wz-go').onclick = doPublish;
    w.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function doPublish() {
    var GC = globalThis.GithubClient;
    var log = document.getElementById('wz-log');
    var title = (document.getElementById('wz-title').value || '').trim();
    var intro = (document.getElementById('wz-intro').value || '').trim();
    var feature = (document.getElementById('wz-feature').value || '').trim();
    var cks = [].slice.call(document.querySelectorAll('.wz-ck'));
    if (!title) { log.style.color = '#ff9b9b'; log.textContent = '请填作品名称。'; return; }
    if (!intro) { log.style.color = '#ff9b9b'; log.textContent = '请填写①简介。'; return; }
    if (!feature) { log.style.color = '#ff9b9b'; log.textContent = '请填写②特点。'; return; }
    if (cks.length < 4 || cks.some(function (c) { return !c.checked; })) { log.style.color = '#ff9b9b'; log.textContent = '请勾选全部四项确认。'; return; }
    var tin = document.getElementById('wz-token-input');
    if (!GC.hasToken() && tin && tin.value.trim()) GC.setToken(tin.value.trim());
    if (!GC.hasToken()) { log.style.color = '#ff9b9b'; log.textContent = '请先填写 GitHub token。'; return; }

    try {
      var PE = globalThis.PatchEngine, CA = globalThis.ContentAdapters;
      if (!PE || !CA) { log.style.color = '#ff9b9b'; log.textContent = '补丁引擎未就绪，请刷新页面重试。'; return; }

      log.style.color = '#8fd6a8'; log.textContent = '① 正在采集本机二创内容…';
      var collected = CA.collect({});
      var items = collected.items || [];
      if (!items.length) { log.style.color = '#f0c98f'; log.textContent = '没有检测到改动过的内容。请先在云境里创建/修改 DLC、预设、世界书等内容再发布。'; return; }

      log.textContent = '② 正在比对基线，只挑改动项…';
      // 基线：优先读本机记录的官方基线；无则把当前采集项整体视为 add（首次发布退化为整包，符合 DR-049 兜底）
      var baseList = readLocalBaseline() || [];
      var changes = PE.diff(baseList, items);
      if (!baseList.length) changes = items.map(function (it) { return { op: 'add', key: it.key, kind: it.kind, baseHash: '', newHash: it.hash }; });
      if (!changes.length) { log.style.color = '#f0c98f'; log.textContent = '与基线相比没有改动，无需发布。'; return; }
      var itemMap = {}; items.forEach(function (it) { itemMap[it.key] = it; });
      // 逐改动项生成内容文件；delete 项写 tombstone
      var entries = [];
      var manifestChanges = [];
      changes.forEach(function (c, idx) {
        var fn = 'content/' + idx + '.json';
        var payload = c.op === 'delete' ? { key: c.key, kind: c.kind, data: PE.TOMB }
          : { key: c.key, kind: c.kind, data: (itemMap[c.key] || {}).data || '' };
        entries.push({ name: fn, data: JSON.stringify(payload) });
        manifestChanges.push({ op: c.op, key: c.key, kind: c.kind, baseHash: c.baseHash, newHash: c.newHash, file: fn });
      });
      var fullSize = entries.reduce(function (s, e) { return s + (e.data ? new Blob([e.data]).size : 0); }, 0);
      var vols = PE.suggestVolumes(fullSize);
      var containsSave = changes.some(function (c) { return c.kind === 'save'; });
      // 二创内容摘要（③段）：由改动清单自动生成，逐项 kind + key
      var kindCount = {};
      changes.forEach(function (c) { kindCount[c.kind] = (kindCount[c.kind] || 0) + 1; });
      var kindLabel = { dlc:'DLC', plugin:'插件', tool:'小云工具', save:'存档', preset:'预设', worldbook:'世界书', world:'世界', content:'新内容', pack:'资源包', image:'图片', video:'视频', file:'文件' };
      var contentLines = Object.keys(kindCount).map(function (k) { return (kindLabel[k] || k) + '×' + kindCount[k]; });
      var contentSummary = contentLines.join('；') + '\n' + changes.map(function (c) {
        return '· [' + (kindLabel[c.kind] || c.kind) + '] ' + c.key + '（' + c.op + '）';
      }).join('\n');
      var manifest = {
        app: 'yunjing-patch', schema: 3, title: title, note: intro,
        intro: intro, features: feature, contentSummary: contentSummary,
        baseVersion: (window.YJ_VER || 'unknown'), author: GC.getUser() || '',
        createdAt: new Date().toISOString(), license: '开源·非盈利',
        changes: manifestChanges, volumes: vols.count, containsSave: containsSave, stripKeys: true,
        unscanned: collected.unscanned || []
      };
      entries.unshift({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });

      log.textContent = '③ 正在扫描密钥/隐私…';
      var bad = scanSecrets(entries);
      if (bad.length) { log.style.color = '#ff9b9b'; log.textContent = '检测到疑似密钥/隐私字段，已中止：' + bad.join(', '); return; }

      log.textContent = '④ 正在打包（' + changes.length + ' 项改动' + (vols.needSplit ? '，分 ' + vols.count + ' 卷' : '') + '）…';
      var zip = await globalThis.ZipWriter.makeZip(entries);
      var b64 = bytesToBase64(zip);

      log.textContent = '⑤ 正在验证 GitHub 账号…';
      var who = await GC.whoami();
      if (!who.ok) { log.style.color = '#ff9b9b'; log.textContent = 'token 验证失败：' + (who.error || '请检查权限'); return; }
      GC.setUser(who.login);

      // 超过总分卷上限 → 不静默失败，明确提示改用网盘链接
      if (vols.overCap) {
        log.style.color = '#f0c98f';
        log.textContent = '作品体积过大（约 ' + Math.round(fullSize / 1024 / 1024) + 'MB，需 ' + vols.count + ' 卷，超过上限 ' + vols.count + '>32）。请改用网盘链接发布：把包下载到本地后上传网盘，在说明里贴链接。本次未上传。';
        return;
      }

      // 超过分卷上限 → 明确提示（works 每件作品单包，超大走外链），不静默失败
      if (vols.count > 1) {
        log.style.color = '#f0c98f';
        log.textContent = '作品体积较大（约 ' + Math.round(fullSize / 1024 / 1024) + 'MB），单文件建议 < 20MB。请把大图片/视频改为网盘外链写在特点里后再发布（文本/metadata 仍可打包）。本次未上传。';
        return;
      }

      log.textContent = '⑥ 正在写入创意工坊 community/works/…';
      var ts = Date.now();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var d = new Date(ts);
      var stamp = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
      var slug = stamp + '-' + String(title || 'work').replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 20);
      var hash = PE.hash(zip && zip.length ? String(zip.length) : String(fullSize));
      // ④ 打包源码段：可读文件清单 + 路径 + 哈希
      var pkgMeta = {
        dir: GC.WORKS_DIR + '/' + slug,
        files: ['package.zip'],
        innerFiles: entries.map(function (e) { return e.name; }),
        path: GC.WORKS_DIR + '/' + slug + '/package.zip',
        size: zip ? zip.length : fullSize,
        hash: hash,
        note: '内容层明文源码（manifest + 逐项 JSON），非云境主程序 .js'
      };
      // README.md = 四段式正文（玩家直接可读），与 package.zip 同处一个文件夹
      var readme = PE.buildFourSectionBody({ intro: intro, feature: feature, content: contentSummary, pkg: pkgMeta }) +
        '\n\n---\n由云境·二创版块自动发布 · 四段式(schema 3) · 基于云境 v' + (window.YJ_VER || '?') + ' · 唯一区域 community/works/ · 开源非盈利 · 风险自负\n' +
        (containsSave ? '> ⚠ 本作品含私密存档，密钥已剔除；如需完整存档请向作者另行索取。\n' : '');
      var meta = {
        title: title, author: GC.getUser() || '匿名', createdAt: new Date(ts).toISOString(),
        baseVersion: window.YJ_VER || 'unknown', license: '开源·非盈利',
        slug: slug, package: 'package.zip', size: zip ? zip.length : fullSize, hash: hash,
        changes: manifest.changes.length, containsSave: !!containsSave
      };
      var toB64 = function (textOrBytes) {
        var u8 = typeof textOrBytes === 'string' ? new TextEncoder().encode(textOrBytes) : textOrBytes;
        var chunk = 0x8000, ss = [];
        for (var i = 0; i < u8.length; i += chunk) ss.push(String.fromCharCode.apply(null, u8.subarray(i, i + chunk)));
        return btoa(ss.join(''));
      };
      var files = [
        { name: 'README.md', b64: toB64(readme) },
        { name: 'meta.json', b64: toB64(JSON.stringify(meta, null, 2)) },
        { name: 'package.zip', b64: bytesToBase64(zip) }
      ];
      var pub = await GC.publishWork(
        { slug: slug, title: title, author: GC.getUser() || '匿名', createdAt: meta.createdAt,
          summary: intro, size: meta.size, hash: hash },
        files
      );
      if (pub.ok) {
        log.style.color = '#8fd6a8'; log.textContent = '✅ 发布成功！作品已存入 community/works/' + slug + '/，四段式说明与包体同处，其它玩家可在云境内一键下载安装。';
        setTimeout(function () { document.getElementById('ch-wizard').style.display = 'none'; renderList(); }, 2200);
      } else {
        log.style.color = '#ff9b9b'; log.textContent = '发布失败：' + (pub.error || '未知错误') + '（token 需有 Contents 读写权限）。';
      }
    } catch (e) {
      log.style.color = '#ff9b9b'; log.textContent = '发布异常：' + (e && e.message || e);
    }
  }

  function bytesToBase64(u8) {
    var chunk = 0x8000, parts = [];
    for (var i = 0; i < u8.length; i += chunk) parts.push(String.fromCharCode.apply(null, u8.subarray(i, i + chunk)));
    return btoa(parts.join(''));
  }

  /* ---------- 打开/关闭 ---------- */
  function open(container) {
    host = container || document.body;
    var existed = document.getElementById('ch-root');
    if (existed) existed.remove();
    var root = document.createElement('div');
    root.id = 'ch-root';
    root.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(10,8,24,.97);overflow:auto;padding:20px;';
    root.innerHTML = '<div style="max-width:960px;margin:0 auto;display:flex;justify-content:flex-end;"><button id="ch-close" style="cursor:pointer;border:1px solid rgba(244,216,150,.4);background:transparent;color:#e7c899;border-radius:9px;padding:6px 14px;font-size:13px;">✕ 关闭</button></div>' + shell();
    host.appendChild(root);
    document.getElementById('ch-close').onclick = close;
    document.getElementById('ch-publish').onclick = openWizard;
    renderList();
    // 有队列则提示补发
    if (globalThis.GithubClient && globalThis.GithubClient.queueSize() > 0) {
      toast('有 ' + globalThis.GithubClient.queueSize() + ' 条待发作品，正在尝试补发', 'info');
      globalThis.GithubClient.flushQueue().then(function (r) { if (r.done) { toast('已补发 ' + r.done + ' 条', 'ok'); renderList(); } });
    }
  }
  function close() { var r = document.getElementById('ch-root'); if (r) r.remove(); host = null; }

  CH.open = open;
  CH.close = close;
  CH._renderList = renderList;
  CH._collectLocalContent = collectLocalContent;
  CH._scanSecrets = scanSecrets;
  CH._parseSections = parseSections;
  globalThis.CreationHub = CH;
  if (typeof module !== 'undefined' && module.exports) module.exports = CH;
})();

})();
// --- js/draft-lab.js ---
;(function(){
(function() {
  "use strict";
  const DraftLab = {
    KEY: "storyDraftLab",
    defaults: { reviewOn: false, reviewEvery: 3, multiN: 3 },
    get() {
      try {
        return { ...this.defaults, ...JSON.parse(localStorage.getItem(this.KEY) || "{}") };
      } catch (e) {
        return { ...this.defaults };
      }
    },
    save(cfg) {
      try {
        localStorage.setItem(this.KEY, JSON.stringify({ ...this.get(), ...cfg }));
      } catch(e){console.warn("[swallowed] draft-lab",e)}
    },
    esc(s) {
      return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    },
    extractBody(raw) {
      const h = window.StoryResponseHandler;
      if (h && h.extractBody) return String(h.extractBody(raw) || "");
      return String(raw || "").replace(/\(variable_update\)[\s\S]*?\(\/variable_update\)/gi, "").trim();
    },
    /* ================================================================ */
    /* ① 自审修订管线                                                   */
    /* ================================================================ */
    _busy: false,
    /** 每轮钩子（requestAI 接线）：按频率自动触发 */
    async onTurnComplete(reply, turnIdx) {
      var _a;
      const fw = window.storyFramework;
      const cfg = this.get();
      if (!cfg.reviewOn || !((_a = fw == null ? void 0 : fw.storyState) == null ? void 0 : _a.isStoryStarted)) return;
      const tc = fw.storyState.turnCount || 0;
      const every = Math.max(1, Number(cfg.reviewEvery) || 3);
      if (!tc || tc % every !== 0) return;
      await this._review(reply);
    },
    /** 手动自审（面板按钮）：审最近一章正文 */
    async reviewOnce() {
      var _a, _b, _c, _d;
      const fw = window.storyFramework;
      const hist = ((_a = fw == null ? void 0 : fw.storyState) == null ? void 0 : _a.conversationHistory) || [];
      let last = null;
      for (let i = hist.length - 1; i >= 0; i--) {
        if (((_b = hist[i]) == null ? void 0 : _b.role) === "assistant") {
          last = hist[i].content;
          break;
        }
      }
      if (!last) {
        (_c = window.showToast) == null ? void 0 : _c.call(window, "还没有正文可审——先写一章", "info");
        return;
      }
      await this._review(last);
      try {
        (_d = window.QualitySuite) == null ? void 0 : _d.open("review");
      } catch(e){console.warn("[swallowed] draft-lab",e)}
    },
    /** 责编质检主流程：责编官通道（责编官 → 登记官 → 主笔）评审 → 卡片 + 手记回流 */
    async _review(reply) {
      var _a, _b;
      const fw = window.storyFramework;
      if (!fw) return;
      const va = window.VariableAI;
      const hubReady = window.ChannelHub && window.ChannelHub.canCall("critic");
      if (!hubReady && !(va == null ? void 0 : va.recapReady())) {
        (_a = window.showToast) == null ? void 0 : _a.call(window, "自审需要 AI 接口：请先配置主笔接口或变量AI第三接口", "error");
        return;
      }
      if (this._busy) return;
      const body = this.extractBody(reply);
      if (body.replace(/\s/g, "").length < 200) return;
      this._busy = true;
      try {
        const v = fw.storyState.variables || {};
        const ch = v.chapter || "?";
        const msgs = [
          { role: "system", content: `你是严苛的小说责编，只质检不改写。对给出的章节正文做质检，用中文严格按以下格式输出（不要多余内容）：
评分: 0到100的整数（逻辑自洽30/人物一致30/节奏张力25/文笔质感15）
问题:
1. （每条一行，指出逻辑漏洞/人物崩坏/节奏拖沓/文笔套话，最多4条；无问题只写"无"）
建议: （一句话，下一章如何规避，30字内）` },
          { role: "user", content: `【书名《${v.title || "未命名"}》· 第 ${ch} 章 · 伏笔未回收 ${(v.foreshadowings || []).filter((f) => f.status !== "resolved").length} 条】
${body.slice(0, 6e3)}` }
        ];
        const out = hubReady ? await window.ChannelHub.call("critic", msgs) : await va.recapCall(msgs);
        const r = this.parseReview(out);
        this.renderCard(r, v.chapter);
      } catch (e) {
        console.warn("[DraftLab·自审] 失败:", e.message);
        (_b = window.StoryResponseHandler) == null ? void 0 : _b.renderSystemMessage(`🔍 责编自审失败：${e.message}（下一周期自动重试）`, "info");
      } finally {
        this._busy = false;
      }
    },
    /** 宽松解析责编输出（模型偶尔不守格式也不至于全丢） */
    parseReview(out) {
      const t = String(out || "").trim();
      const scoreM = t.match(/评分[:：]?\s*(\d{1,3})/);
      const issueBlock = (t.split(/问题[:：]/)[1] || "").split(/建议[:：]/)[0];
      const issues = [];
      issueBlock.split(/\n+/).forEach((l) => {
        const s = l.replace(/^\s*(?:\d+[.、）)]\s*)?/, "").replace(/^[-·*]\s*/, "").trim();
        if (s && s !== "无" && s.length > 3) issues.push(s);
      });
      const advice = (t.split(/建议[:：]/)[1] || "").split(/\n/)[0].trim();
      return {
        score: scoreM ? Math.min(100, Number(scoreM[1])) : null,
        issues: issues.slice(0, 4),
        advice: advice.slice(0, 60)
      };
    },
    /** 责编卡 + 手记回流（reviewNotes 取后即清，同 driftNotes 语义） */
    renderCard(r, chapter) {
      var _a;
      const fw = window.storyFramework;
      const scoreTxt = r.score != null ? `${r.score} 分${r.score >= 85 ? " 🏆" : r.score >= 75 ? " ✓" : r.score < 60 ? " ⚠" : ""}` : "—";
      const body = [
        `🔍 责编自审 · 第 ${chapter != null ? chapter : "?"} 章：${scoreTxt}`,
        r.issues.length ? r.issues.map((x, i) => `${i + 1}. ${x}`).join("\n") : "未发现明显问题",
        r.advice ? `下章规避：${r.advice}` : ""
      ].filter(Boolean).join("\n");
      (_a = window.StoryResponseHandler) == null ? void 0 : _a.renderSystemMessage(body, "info");
      if (r.issues.length || r.advice) {
        fw.storyState.reviewNotes = [...r.issues.map((i) => i.slice(0, 80)), r.advice].filter(Boolean).slice(0, 3);
      }
      const rl = fw.storyState.reviewLog || [];
      rl.push({ ch: chapter != null ? chapter : 0, score: r.score, n: r.issues.length, at: Date.now() });
      fw.storyState.reviewLog = rl.slice(-10);
      fw.saveStory();
    },
    /* ================================================================ */
    /* ② 多候选择优                                                     */
    /* ================================================================ */
    _armed: false,
    /** 创作倾向变体：差异化比温度采样噪声更有意义（callOpenAI 不支持按次覆盖温度） */
    VARIANTS: [
      { name: "基准版", tag: "", dir: "" },
      { name: "凌厉版", tag: "节奏凌厉", dir: "\n\n【本版创作倾向】节奏更凌厉：冲突前置、句式短促、砍掉铺垫直入现场。" },
      { name: "丰沛版", tag: "细节丰沛", dir: "\n\n【本版创作倾向】细节更丰沛：环境与感官细节更密、人物心理更细腻，剧情推进与其他版一致。" }
    ],
    multiArmed() {
      return this._armed;
    },
    armMulti(on) {
      var _a, _b;
      this._armed = on === void 0 ? !this._armed : !!on;
      (_a = window.showToast) == null ? void 0 : _a.call(window, this._armed ? `🎯 多候选已武装：下一轮指令将并行生成 ${Math.min(3, Math.max(2, this.get().multiN || 3))} 版供择优` : "已解除多候选武装", "info");
      try {
        (_b = window.QualitySuite) == null ? void 0 : _b.open("multi");
      } catch(e){console.warn("[swallowed] draft-lab",e)}
    },
    /** 本地速评（启发式：字数区间/对话占比/句密度——仅排序参考，不是真理） */
    quickScore(t) {
      const body = this.extractBody(t);
      const len = body.replace(/\s/g, "").length;
      const dlgs = body.match(/[「『“"][^」』”"]{2,}[」』”"]/g) || [];
      const dlg = len ? Math.round(dlgs.reduce((s2, d) => s2 + d.length, 0) / len * 100) : 0;
      const sents = body.split(/[。！？…!?]+/).filter((s2) => s2.trim()).length;
      let s = 50;
      if (len >= 800 && len <= 3e3) s += 25;
      else if (len > 3e3) s += 15;
      else if (len >= 400) s += 10;
      if (dlg >= 15 && dlg <= 55) s += 15;
      else if (dlg > 0) s += 5;
      if (sents >= 10) s += 10;
      return { score: Math.min(99, s), len, dlg };
    },
    /**
     * 并行多候选（requestAI 接线：武装时替代单发 callStoryAI）。
     * 变体只附加在"本轮指令"段——历史里已是干净版指令，存档零污染。
     * @returns {Promise<string>} 玩家选定的版本
     */
    async runMulti(message) {
      var _a, _b;
      const n = Math.min(3, Math.max(2, Number(this.get().multiN) || 3));
      const vs = this.VARIANTS.slice(0, n);
      this._armed = false;
      (_a = window.StoryResponseHandler) == null ? void 0 : _a.renderSystemMessage(`🎯 多候选择优：并行生成 ${n} 版（${vs.map((v) => v.name).join(" / ")}），完成后请在弹窗中择优…`, "info");
      /* v3.38.1 兼容：Promise.allSettled 需 Chrome 76+，旧内核无此方法——
         用 then 双回调手工模拟 allSettled（任何一版失败不拖垮其余并行候选） */
      const settled = await Promise.all(vs.map((v) => callStoryAI(message + v.dir, false, {}).then(
        (value) => ({ status: "fulfilled", value }),
        (reason) => ({ status: "rejected", reason })
      )));
      const drafts = [];
      settled.forEach((s, i) => {
        var _a2;
        if (s.status === "fulfilled" && String(s.value || "").trim()) {
          drafts.push({ name: vs[i].name, tag: vs[i].tag, text: String(s.value).trim() });
        } else if (s.status === "rejected") {
          console.warn(`[DraftLab·多候选] ${vs[i].name} 生成失败:`, (_a2 = s.reason) == null ? void 0 : _a2.message);
        }
      });
      if (!drafts.length) throw new Error("全部候选版生成失败（接口异常）");
      if (drafts.length === 1) {
        (_b = window.showToast) == null ? void 0 : _b.call(window, `仅 1 版成功（其余失败），直接采用`, "info");
        return drafts[0].text;
      }
      return await this._choose(drafts);
    },
    /** 择优弹窗：速评参考 + 全文预览 + 采用/放弃 */
    _choose(drafts) {
      return new Promise((resolve, reject) => {
        const cards = drafts.map((d, i) => {
          const q = this.quickScore(d.text);
          const body = this.extractBody(d.text);
          return `<div class="dl-card">
                        <div class="dl-card-head">
                            <b>${this.esc(d.name)}</b>
                            <span class="dl-q">${q.score} 速评 · ${q.len} 字 · 对话 ${q.dlg}%</span>
                        </div>
                        <div class="dl-prev" id="dlPrev${i}">${this.esc(body.slice(0, 380))}${body.length > 380 ? `……<span class="dl-more" onclick="document.getElementById('dlFull` + i + "').style.display='block';document.getElementById('dlPrev" + i + `').style.display='none'">展开全文</span>` : ""}</div>
                        <pre class="dl-full" id="dlFull${i}" style="display:none">${this.esc(body)}</pre>
                        <button class="dl-pick" onclick="DraftLab._pick(${i})">✓ 采用此版</button>
                    </div>`;
        }).join("");
        const html = `
                <div class="dl-overlay">
                    <div class="dl-modal">
                        <div class="dl-head">
                            <b>🎯 多候选择优 · ${drafts.length} 版已就绪</b>
                            <button class="dl-x" onclick="DraftLab._abandon()">✕</button>
                        </div>
                        <div class="dl-body">
                            <p class="dl-tip">速评是本地启发式（字数区间/对话占比/句密度），仅作排序参考——<b>以你的阅读直觉为准</b>。择优后正常登记变量、触发灵感与世界动态。</p>
                            ${cards}
                        </div>
                        <div class="dl-foot">
                            <button class="dl-abandon" onclick="DraftLab._abandon()">✕ 放弃全部（还原本轮）</button>
                        </div>
                    </div>
                </div>`;
        const old = document.getElementById("dlModal");
        if (old) old.remove();
        const wrap = document.createElement("div");
        wrap.id = "dlModal";
        wrap.innerHTML = html;
        document.body.appendChild(wrap);
        this._pending = { drafts, resolve, reject };
      });
    },
    _pick(i) {
      var _a, _b;
      const p = this._pending;
      if (!p || !p.drafts[i]) return;
      (_a = document.getElementById("dlModal")) == null ? void 0 : _a.remove();
      this._pending = null;
      (_b = window.showToast) == null ? void 0 : _b.call(window, `✅ 已采用「${p.drafts[i].name}」（其余 ${p.drafts.length - 1} 版已弃）`, "success");
      p.resolve(p.drafts[i].text);
    },
    _abandon() {
      var _a;
      const p = this._pending;
      (_a = document.getElementById("dlModal")) == null ? void 0 : _a.remove();
      this._pending = null;
      if (p) p.reject(new Error("已放弃全部候选版，本轮还原"));
    },
    /* ==================== 质检面板页签（注册进 QualitySuite） ==================== */
    _reviewTabHTML() {
      var _a, _b;
      const fw = window.storyFramework;
      const cfg = this.get();
      const va = window.VariableAI;
      const hub = window.ChannelHub;
      const channel = (hub == null ? void 0 : hub.canCall("critic")) ? `责编官链（${hub.chainText("critic")}，当前走：${((_a = hub.resolveUsed("critic")) == null ? void 0 : _a.name) || "自动"}）` : (va == null ? void 0 : va.isEnabled()) ? "第三接口（变量AI）" : (va == null ? void 0 : va.recapReady()) ? "主笔接口兜底" : "未配置";
      const rl = (((_b = fw == null ? void 0 : fw.storyState) == null ? void 0 : _b.reviewLog) || []).slice().reverse();
      const rows = rl.map((r) => `<tr><td>第 ${r.ch} 章</td><td>${r.score != null ? r.score : "—"}</td><td>${r.n} 条</td></tr>`).join("");
      const opts = [2, 3, 5].map((n) => `<option value="${n}" ${cfg.reviewEvery == n ? "selected" : ""}>每 ${n} 轮</option>`).join("");
      return `
            <label class="qs-switch"><input type="checkbox" ${cfg.reviewOn ? "checked" : ""} onchange="DraftLab.setCfg('reviewOn',this.checked)"><i></i><span>责编自审（每 N 轮自动质检，消耗接口调用）</span></label>
            <p class="qs-tip">刚完成的章节交给独立通道当"责编"评审：评分 + 问题清单 + 规避建议。问题自动存为
            <b>责编手记</b>，下一轮回流提示词（取后即清）。通道：${channel}。<b>默认关闭——每 N 轮多一次接口调用。</b></p>
            <div class="dl-row">
                <label class="dl-lab">自审频率</label>
                <select class="dl-sel" onchange="DraftLab.setCfg('reviewEvery',Number(this.value))">${opts}</select>
                <button class="dl-btn" onclick="DraftLab.reviewOnce()">🔍 立即自审最近一章</button>
            </div>
            ${rows ? `<table class="qs-table"><thead><tr><th>章节</th><th>评分</th><th>问题</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="qs-empty">开启后每 N 轮自动评审，历史成绩在此留痕</div>'}`;
    },
    _multiTabHTML() {
      const cfg = this.get();
      const armed = this._armed;
      const opts = [2, 3].map((n2) => `<option value="${n2}" ${cfg.multiN == n2 ? "selected" : ""}>${n2} 版</option>`).join("");
      const n = Math.min(3, Math.max(2, cfg.multiN || 3));
      return `
            <div class="dl-row" style="margin-bottom:10px;">
                <button class="dl-btn ${armed ? "armed" : ""}" onclick="DraftLab.armMulti()">${armed ? "✓ 已武装——下一轮生效（点此解除）" : "🎯 下一轮启用多候选"}</button>
                <label class="dl-lab">候选数</label>
                <select class="dl-sel" onchange="DraftLab.setCfg('multiN',Number(this.value))">${opts}</select>
            </div>
            <p class="qs-tip">关键章节（高潮/转折/开篇）值得多花接口费：并行生成 ${n} 版——<b>基准版 / 节奏凌厉版 / 细节丰沛版</b>（n=2 时取前两版），
            弹窗速评预览择优，弃版即弃。变体只附加本轮指令，<b>存档历史零污染</b>；按次武装，用完自动解除。
            <b>每轮成本 ×${n}，慎用于日常推进。</b></p>
            <div class="qs-empty">点击上方按钮武装 → 正常发送指令 → 弹窗择优</div>`;
    },
    setCfg(k, v) {
      var _a, _b;
      this.save({ [k]: v });
      (_a = window.showToast) == null ? void 0 : _a.call(window, "已保存", "info");
      try {
        (_b = window.QualitySuite) == null ? void 0 : _b.open(k === "multiN" ? "multi" : "review");
      } catch(e){console.warn("[swallowed] draft-lab",e)}
    },
    /* ==================== 启动：挂页签 + 样式 ==================== */
    init() {
      const qs = window.QualitySuite;
      if (qs && qs.registerTab) {
        qs.registerTab("review", "🔍", "责编自审", () => this._reviewTabHTML());
        qs.registerTab("multi", "🎯", "多候选择优", () => this._multiTabHTML());
      }
      if (!document.getElementById("dlStyle")) {
        const st = document.createElement("style");
        st.id = "dlStyle";
        st.textContent = `
.dl-overlay{position:fixed;inset:0;background:rgba(0,0,0,.66);backdrop-filter:blur(3px);z-index:9992;display:flex;align-items:center;justify-content:center;padding:18px}
.dl-modal{width:min(760px,94vw);max-height:86vh;display:flex;flex-direction:column;background:linear-gradient(160deg,#1d1a15,#141210);border:1px solid #c9a86a45;border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.6);overflow:hidden}
.dl-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #c9a86a25}
.dl-head b{color:#e8dcc0;font-size:15px;letter-spacing:1px}
.dl-x{background:none;border:none;color:#9a8c6e;font-size:16px;cursor:pointer;padding:4px 8px}
.dl-x:hover{color:#e8dcc0}
.dl-body{padding:14px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px}
.dl-tip{font-size:12px;line-height:1.8;color:#9a8c6e;margin:0}
.dl-tip b{color:#d8cba8}
.dl-card{background:#c9a86a0d;border:1px solid #c9a86a28;border-radius:12px;padding:12px 14px}
.dl-card-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.dl-card-head b{color:#e8dcc0;font-size:13.5px}
.dl-q{font-size:11.5px;color:#c9a86a;background:#c9a86a15;border-radius:12px;padding:3px 10px}
.dl-prev{font-size:12.5px;line-height:2;color:#d8cba8;max-height:180px;overflow:hidden;position:relative}
.dl-more{display:block;color:#c9a86a;cursor:pointer;font-size:11.5px;margin-top:6px}
.dl-more:hover{text-decoration:underline}
.dl-full{font-family:inherit;font-size:12.5px;line-height:2;color:#d8cba8;white-space:pre-wrap;max-height:320px;overflow-y:auto;background:rgba(0,0,0,.3);border-radius:8px;padding:10px;margin:0}
.dl-pick{margin-top:10px;width:100%;background:#c9a86a20;border:1px solid #c9a86a66;color:#e8dcc0;border-radius:9px;padding:9px 0;font-size:13px;cursor:pointer;letter-spacing:2px}
.dl-pick:hover{background:#c9a86a38}
.dl-foot{display:flex;justify-content:center;padding:12px 18px;border-top:1px solid #c9a86a25}
.dl-abandon{background:none;border:1px solid #6e6a5e55;color:#9a8c6e;border-radius:9px;padding:8px 18px;font-size:12px;cursor:pointer}
.dl-abandon:hover{color:#e07070;border-color:#e0707066}
.dl-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dl-lab{font-size:12px;color:#9a8c6e}
.dl-sel{background:#1d1a15;border:1px solid #c9a86a45;color:#d8cba8;border-radius:8px;padding:6px 10px;font-size:12px;outline:none}
.dl-btn{background:#c9a86a18;border:1px solid #c9a86a55;color:#c9a86a;border-radius:9px;padding:8px 16px;font-size:12.5px;cursor:pointer;letter-spacing:1px}
.dl-btn:hover{background:#c9a86a2a}
.dl-btn.armed{background:#c9a86a38;border-color:#c9a86aaa;color:#e8dcc0}`;
        document.head.appendChild(st);
      }
    }
  };
  DraftLab.init();
  window.DraftLab = DraftLab;
})();

})();
// --- js/creator-forge.js ---
;(function(){
/* 云境 · 原创设计工坊 CreatorForge v1.0.0（v3.53.0）
   ---------------------------------------------------------------------------
   用户诉求：「如果我有原创设计，想要添加自设势力或者人物、道具技能等等的，
             也得支持对应的世界书条目创建」
   解决：把"脑子里有设定但写不成条目"这件事变成填表。

   设计要点
   1) 八类结构化模板：势力 / 人物 / 道具 / 技能 / 地点 / 血脉·种族 / 事件 / 关系·伏笔，
      外加「自定义」自由字段行——任何一类东西都能落进世界书。
   2) 表单 → 条目正文：按模板拼成 AI 好读的 Markdown（标题 + 分节 + 要点），
      不做花哨排版，保证注入上下文后模型能准确取用。
   3) 关联自动入标签：所属势力、核心成员、敌对、掌握者等关联字段会同时写进 tags
      ——世界书的关键词触发靠 tags 兜底，填了关联就能被提及时自动召回。
   4) 注入方式默认给建议（势力/世界观默认常驻，道具/事件默认检索），可现场改。
   5) AI 补稿：填了骨架点「让 AI 补完」，用当前接口把字段扩写成完整条目正文（可反复）。
   6) 原创包导入导出：只导自己设计的条目（source=forge），换设备/换世界可搬家。
   7) 双存域：可存「本界」或「🌐 全局」（全局条目 33 界通用）。
*/
(function () {
  'use strict';

  var KEY_TPL = 'yunjingForgeTemplates';   // 用户自存模板
  var SRC = 'forge';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lines(v) {
    return String(v || '').split(/[\n,，、;；]/).map(function (x) { return String(x).trim(); })
      .filter(function (x) { return x && x.length <= 40; }).slice(0, 40);
  }
  function val(v) { return String(v == null ? '' : v).trim(); }

  /* ==================== 模板定义 ==================== */
  /* field: {k, label, ph, type: text|textarea|tags|select|num, opts?, req?, half?} */
  var TYPES = {
    faction: {
      name: '势力', icon: '🏛', cat: '势力', prio: 'high',
      tip: '有地盘、有立场、有旗号的一方力量（宗门 / 家族 / 帝国 / 财团 / 隐秘结社）',
      keys: ['alias', 'tier', 'align', 'territory', 'leader', 'members', 'power', 'resource', 'rule', 'foe', 'secret', 'motto'],
      fields: [
        { k: 'name', label: '势力名', type: 'text', req: true, ph: '例：北溟剑宗' },
        { k: 'alias', label: '别称 / 代号', type: 'text', ph: '例：北溟、雪中十三楼（外界叫法）' },
        { k: 'tier', label: '规模层级', type: 'select', opts: ['独行者/小队', '地方门派', '一流宗门', '顶级势力', '隐秘结社', '国家机器', '跨世界组织'] },
        { k: 'align', label: '立场倾向', type: 'select', opts: ['正道', '中立', '邪道', '灰色', '立场不明', '随利益摇摆'] },
        { k: 'territory', label: '地盘 / 据点', type: 'text', ph: '例：北溟三岛、山门「沉雪台」' },
        { k: 'leader', label: '首脑', type: 'text', ph: '例：宗主 沈负雪' },
        { k: 'members', label: '核心成员', type: 'tags', ph: '每行或逗号一个：大师兄 裴照 / 长老 枯木' },
        { k: 'power', label: '招牌手段', type: 'textarea', ph: '镇派功法、独门兵器、看家阵法…' },
        { k: 'resource', label: '资源与产业', type: 'textarea', ph: '灵矿、商路、情报网、钱庄…' },
        { k: 'rule', label: '内部规矩 / 禁忌', type: 'textarea', ph: '入门试炼、不可背叛、违者如何…' },
        { k: 'foe', label: '敌对 / 盟友', type: 'tags', ph: '敌：血河教；友：江南沈家' },
        { k: 'secret', label: '隐秘与软肋', type: 'textarea', ph: '外人不知道的事、一击即溃之处' },
        { k: 'motto', label: '信条 / 口号', type: 'text', ph: '例：剑出无悔，雪落无声' }
      ]
    },
    character: {
      name: '人物', icon: '👤', cat: '人物', prio: 'high',
      tip: '角色卡：长得怎样、想要什么、怕什么、说话什么味儿',
      keys: ['alias', 'faction', 'role', 'age', 'appearance', 'personality', 'motive', 'fear', 'ability', 'item', 'relation', 'secret', 'arc', 'tone'],
      fields: [
        { k: 'name', label: '姓名', type: 'text', req: true, ph: '例：裴照' },
        { k: 'alias', label: '称号 / 化名', type: 'text', ph: '例：雪中一刀、裴七' },
        { k: 'faction', label: '所属势力', type: 'text', ph: '例：北溟剑宗' },
        { k: 'role', label: '身份 / 职位', type: 'text', ph: '例：大师兄 / 刑名捕头 / 御前侍卫' },
        { k: 'age', label: '年龄 / 外表年龄', type: 'text', ph: '例：二十七（看着像三十五）' },
        { k: 'appearance', label: '外貌特征', type: 'textarea', ph: '身量、疤、手、眼神、身上常带的气味' },
        { k: 'personality', label: '性格内核', type: 'textarea', ph: '两三个能互相对冲的词，别写成好人坏人' },
        { k: 'motive', label: '欲望 / 目标', type: 'textarea', ph: '他此刻最想要的那件事' },
        { k: 'fear', label: '恐惧 / 底线', type: 'textarea', ph: '他绝不松口的东西' },
        { k: 'ability', label: '能力 / 技能', type: 'textarea', ph: '会什么、到什么程度、有什么代价' },
        { k: 'item', label: '随身之物', type: 'tags', ph: '例：断刀「霜降」、半块玉佩' },
        { k: 'relation', label: '关系网', type: 'tags', ph: '师：沈负雪；妹：裴晚；仇：血河教左使' },
        { k: 'secret', label: '秘密', type: 'textarea', ph: '不能让别人知道的事' },
        { k: 'arc', label: '成长弧线', type: 'textarea', ph: '从哪来、要变成什么样' },
        { k: 'tone', label: '说话方式', type: 'text', ph: '例：话少，急了才骂人，从不解释' }
      ]
    },
    item: {
      name: '道具', icon: '🎁', cat: '道具', prio: '',
      tip: '拿在手上的东西：来历、能做什么、要付什么代价',
      keys: ['tier', 'kind', 'origin', 'effect', 'cost', 'owner', 'place', 'secret'],
      fields: [
        { k: 'name', label: '名称', type: 'text', req: true, ph: '例：霜降（断刀）' },
        { k: 'tier', label: '品阶', type: 'select', opts: ['凡品', '常见', '良品', '珍品', '绝品', '神物'] },
        { k: 'kind', label: '类型', type: 'select', opts: ['兵器', '防具', '丹药', '符咒', '典籍', '信物', '钥匙', '消耗品', '载具', '材料', '其它'] },
        { k: 'origin', label: '来历', type: 'textarea', ph: '谁铸的、怎么流传到今天' },
        { k: 'effect', label: '效果 / 用途', type: 'textarea', ph: '具体能做什么，触发条件是什么' },
        { k: 'cost', label: '代价 / 限制', type: 'textarea', ph: '每次使用的损耗、反噬、次数上限' },
        { k: 'owner', label: '持有者', type: 'text', ph: '当前在谁手上' },
        { k: 'place', label: '所在 / 封存处', type: 'text', ph: '例：沉雪台剑冢第三层' },
        { k: 'secret', label: '隐藏属性', type: 'textarea', ph: '未觉醒的第二形态、封印的东西' }
      ]
    },
    skill: {
      name: '技能 / 功法', icon: '✦', cat: '技能', prio: '',
      tip: '长在人身上的本事：招式、法术、天赋、被动',
      keys: ['level', 'kind', 'owner', 'cost', 'effect', 'require', 'drawback', 'origin'],
      fields: [
        { k: 'name', label: '名称', type: 'text', req: true, ph: '例：覆雪十三式' },
        { k: 'level', label: '品级 / 层级', type: 'text', ph: '例：地阶中品 / 第三层' },
        { k: 'kind', label: '类型', type: 'select', opts: ['攻击', '防御', '身法', '辅助', '感知', '炼制', '领域', '被动天赋', '禁咒'] },
        { k: 'owner', label: '掌握者', type: 'tags', ph: '谁会、谁创的' },
        { k: 'cost', label: '消耗', type: 'text', ph: '例：三成真元，每日一次' },
        { k: 'effect', label: '效果', type: 'textarea', ph: '具体表现、命中判定、威力边界' },
        { k: 'require', label: '前置条件', type: 'text', ph: '例：需先修《北溟心法》第五层' },
        { k: 'drawback', label: '反噬 / 破绽', type: 'textarea', ph: '用多了会怎样，怎么被破' },
        { k: 'origin', label: '传承', type: 'text', ph: '例：北溟剑宗不传之秘' }
      ]
    },
    place: {
      name: '地点', icon: '🗺', cat: '地点', prio: 'medium',
      tip: '故事发生的那块地方：什么味儿、谁说了算、藏着什么',
      keys: ['kind', 'region', 'faction', 'feature', 'danger', 'resource', 'secret'],
      fields: [
        { k: 'name', label: '名称', type: 'text', req: true, ph: '例：沉雪台' },
        { k: 'kind', label: '类型', type: 'select', opts: ['城池', '村落', '山门', '荒野', '秘境', '建筑', '街区', '交通线', '异空间'] },
        { k: 'region', label: '所属地域', type: 'text', ph: '例：北溟三岛·中岛' },
        { k: 'faction', label: '控制势力', type: 'text', ph: '例：北溟剑宗' },
        { k: 'feature', label: '地貌与氛围', type: 'textarea', ph: '一眼望去是什么、什么声音、什么气味' },
        { k: 'danger', label: '危险', type: 'textarea', ph: '这里会要人命的东西' },
        { k: 'resource', label: '产出 / 资源', type: 'text', ph: '例：寒铁、雪莲' },
        { k: 'secret', label: '隐藏之处', type: 'textarea', ph: '密室、地道、被封的东西' }
      ]
    },
    bloodline: {
      name: '血脉 / 种族', icon: '🧬', cat: '血脉', prio: '',
      tip: '天生的东西：传承方式、天赋、诅咒、弱点',
      keys: ['kind', 'origin', 'inherit', 'rank', 'trait', 'weakness', 'famous'],
      fields: [
        { k: 'name', label: '名称', type: 'text', req: true, ph: '例：霜寒之血' },
        { k: 'kind', label: '类型', type: 'select', opts: ['血脉', '种族', '体质', '天赋', '诅咒'] },
        { k: 'origin', label: '起源', type: 'textarea', ph: '怎么来的，第一位是谁' },
        { k: 'inherit', label: '传承方式', type: 'text', ph: '例：母系单传，隔代觉醒' },
        { k: 'rank', label: '阶位划分', type: 'text', ph: '例：初醒 / 凝霜 / 覆雪 / 绝境' },
        { k: 'trait', label: '天赋表现', type: 'textarea', ph: '觉醒后能做什么' },
        { k: 'weakness', label: '代价 / 弱点', type: 'textarea', ph: '反噬、克星、寿命损耗' },
        { k: 'famous', label: '知名持有者', type: 'tags', ph: '例：沈负雪、裴照' }
      ]
    },
    event: {
      name: '事件', icon: '📜', cat: '事件', prio: '',
      tip: '已经发生或将要发生的事：谁干的、影响了什么',
      keys: ['time', 'place', 'actors', 'cause', 'process', 'result', 'impact'],
      fields: [
        { k: 'name', label: '事件名', type: 'text', req: true, ph: '例：雪夜围杀' },
        { k: 'time', label: '时间', type: 'text', ph: '例：开篇前十九年 / 第三卷冬' },
        { k: 'place', label: '地点', type: 'text', ph: '例：沉雪台' },
        { k: 'actors', label: '参与者', type: 'tags', ph: '谁在场、谁动的手' },
        { k: 'cause', label: '起因', type: 'textarea', ph: '为什么会发生' },
        { k: 'process', label: '经过', type: 'textarea', ph: '关键转折与顺序' },
        { k: 'result', label: '结果', type: 'textarea', ph: '谁活下来、谁背了锅' },
        { k: 'impact', label: '后续影响', type: 'textarea', ph: '至今还在生效的后果' }
      ]
    },
    thread: {
      name: '关系 / 伏笔', icon: '🪢', cat: '关系', prio: '',
      tip: '两人之间的线，或埋下去等着响的那把枪',
      keys: ['kind', 'from', 'to', 'nature', 'evolution', 'payoff', 'deadline'],
      fields: [
        { k: 'name', label: '名称', type: 'text', req: true, ph: '例：裴照 × 沈负雪 / 玉佩的第二块' },
        { k: 'kind', label: '类型', type: 'select', opts: ['人物关系', '伏笔', '债务', '约定', '仇恨', '误解'] },
        { k: 'from', label: '甲方', type: 'text', ph: '例：裴照' },
        { k: 'to', label: '乙方', type: 'text', ph: '例：沈负雪' },
        { k: 'nature', label: '性质', type: 'textarea', ph: '师徒？救命恩？杀父仇？说不清的那种' },
        { k: 'evolution', label: '变化轨迹', type: 'textarea', ph: '从什么变成什么' },
        { k: 'payoff', label: '回收方式', type: 'textarea', ph: '打算在哪儿、怎么响' },
        { k: 'deadline', label: '回收期限', type: 'text', ph: '例：最迟第五卷，过时不候' }
      ]
    },
    custom: {
      name: '自定义', icon: '🧩', cat: '通用', prio: '',
      tip: '上面都不合适时，自己加字段行——键 / 值对，照样落进世界书',
      keys: [],
      fields: [
        { k: 'name', label: '条目标题', type: 'text', req: true, ph: '例：本界的货币与物价' },
        { k: 'summary', label: '概要', type: 'textarea', ph: '先写两句，剩下的用下面自定义字段补' }
      ]
    }
  };

  var ORDER = ['faction', 'character', 'item', 'skill', 'place', 'bloodline', 'event', 'thread', 'custom'];

  /* ==================== 状态 ==================== */
  var S = { type: 'faction', editingId: null, extra: [] };

  /* ==================== 正文生成 ==================== */
  function buildContent(type, v) {
    var t = TYPES[type];
    var out = [];
    function sec(label, body) {
      var b = val(body);
      if (b) out.push('**' + label + '**：' + b.replace(/\n/g, '\n> '));
    }
    function secLines(label, body) {
      var ls = lines(body);
      if (ls.length) out.push('**' + label + '**：' + ls.join('、'));
    }
    out.push('## ' + (val(v.name) || '未命名'));
    t.fields.forEach(function (f) {
      if (f.k === 'name') return;
      var raw = val(v[f.k]);
      if (!raw) return;
      if (f.type === 'tags') secLines(f.label, raw);
      else sec(f.label, raw);
    });
    (S.extra || []).forEach(function (ex) {
      if (val(ex.k) && val(ex.v)) sec(val(ex.k), ex.v);
    });
    return out.join('\n\n');
  }

  function buildTags(type, v) {
    var tags = [];
    var push = function (x) { x = val(x); if (x && tags.indexOf(x) === -1) tags.push(x); };
    push(val(v.name));
    push(TYPES[type].cat);
    // 关联字段入标签：提及时能被关键词触发召回
    ['alias', 'faction', 'leader', 'territory', 'region', 'owner', 'place', 'from', 'to', 'actors', 'members', 'foe', 'relation', 'famous'].forEach(function (k) {
      lines(v[k]).forEach(push);
    });
    (S.extra || []).forEach(function (ex) {
      if (val(ex.k) && val(ex.v) && /势力|成员|敌|友|持有|掌握|所在/.test(ex.k)) push(ex.v.split(/[\n,，、]/)[0]);
    });
    return tags.slice(0, 30);
  }

  /* ==================== 用户模板 ==================== */
  function loadTpls() {
    try { return JSON.parse(localStorage.getItem(KEY_TPL) || '[]'); } catch (e) { return []; }
  }
  function saveTpls(list) {
    try { localStorage.setItem(KEY_TPL, JSON.stringify(list.slice(-30))); } catch(e){console.warn("[swallowed] creator-forge",e)}
  }

  /* ==================== 导入导出 ==================== */
  function exportPack() {
    var KB = window.StoryKnowledge;
    if (!KB) return;
    var list = (KB.knowledgeBase || []).filter(function (i) { return i.source === SRC; });
    if (!list.length) {
      alert('还没有原创条目可导出。先用上面的模板建一个吧。');
      return;
    }
    var pkg = {
      app: '云境', kind: 'forge-pack', version: 1,
      genre: KB.genre, exportedAt: new Date().toISOString(), entries: list
    };
    var blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '云境-原创设定-' + KB.genre + '-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  function importPack(file) {
    var KB = window.StoryKnowledge;
    if (!KB || !file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var pkg;
      try { pkg = JSON.parse(String(fr.result)); } catch (e) { alert('不是合法的 JSON 文件'); return; }
      var list = Array.isArray(pkg) ? pkg : (pkg.entries || pkg.knowledge || []);
      if (!list.length) { alert('文件里没有条目'); return; }
      var n = 0;
      list.forEach(function (e) {
        if (!e || !e.title) return;
        KB.addItem({
          title: e.title, content: e.content || '', category: e.category || '通用',
          tags: e.tags || [], keys: e.keys || [], alwaysInclude: e.alwaysInclude === true,
          priority: e.priority || '', source: SRC, isGlobal: e.isGlobal === true
        });
        n++;
      });
      alert('已导入 ' + n + ' 条原创设定。');
      CreatorForge.close();
      if (KB.open) KB.open();
    };
    fr.readAsText(file);
  }

  /* ==================== 弹窗 ==================== */
  function ensure() {
    var m = document.getElementById('forgeModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'forgeModal';
      m.className = 'modal-overlay';
      m.addEventListener('click', function (e) { if (e.target === m) CreatorForge.close(); });
      document.body.appendChild(m);
    }
    return m;
  }

  function typeStripHTML() {
    return ORDER.map(function (k) {
      var t = TYPES[k];
      return '<button class="fg-type' + (S.type === k ? ' on' : '') + '" onclick="CreatorForge.pick(\'' + k + '\')" title="' + esc(t.tip) + '">' +
        '<span class="fg-ticon">' + t.icon + '</span><span>' + t.name + '</span></button>';
    }).join('');
  }

  function fieldHTML(f, v) {
    var cur = val(v[f.k]);
    var lab = '<label>' + esc(f.label) + (f.req ? ' <i class="fg-req">*</i>' : '') + '</label>';
    var body;
    if (f.type === 'textarea') {
      body = '<textarea class="fg-in" data-k="' + f.k + '" rows="3" placeholder="' + esc(f.ph || '') + '">' + esc(cur) + '</textarea>';
    } else if (f.type === 'select') {
      body = '<select class="fg-in" data-k="' + f.k + '">' +
        '<option value="">（未填）</option>' +
        f.opts.map(function (o) { return '<option' + (cur === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
        '</select>';
    } else if (f.type === 'tags') {
      body = '<textarea class="fg-in" data-k="' + f.k + '" rows="2" placeholder="' + esc(f.ph || '') + '">' + esc(cur) + '</textarea>' +
        '<div class="fg-hint">一行一个（或逗号分隔），会自动变成召回关键词</div>';
    } else {
      body = '<input class="fg-in" type="text" data-k="' + f.k + '" placeholder="' + esc(f.ph || '') + '" value="' + esc(cur) + '">';
    }
    return '<div class="fg-row' + (f.type === 'textarea' ? ' wide' : '') + '">' + lab + body + '</div>';
  }

  function bodyHTML() {
    var t = TYPES[S.type];
    var v = readForm();
    return `
        <div class="modal-box forge-box">
            <div class="modal-header">
                <span>🧬 原创设计工坊 · ${esc(t.name)}</span>
                <button class="modal-close" onclick="CreatorForge.close()">✕</button>
            </div>
            <div class="modal-body fg-body">
                <div class="fg-strip">${typeStripHTML()}</div>
                <div class="fg-tip">${esc(t.tip)}</div>
                <div class="fg-grid" id="fgGrid">
                    ${t.fields.map(function (f) { return fieldHTML(f, v); }).join('')}
                    <div class="fg-row wide fg-extra-wrap">
                        <label>自定义字段（可选）</label>
                        <div id="fgExtra">
                            ${(S.extra || []).map(function (ex, i) {
                              return '<div class="fg-extra"><input class="fg-in short" placeholder="字段名" value="' + esc(ex.k) + '" data-ex="k" data-i="' + i + '"><input class="fg-in" placeholder="内容" value="' + esc(ex.v) + '" data-ex="v" data-i="' + i + '"><button class="fg-del" onclick="CreatorForge.delExtra(' + i + ')">✕</button></div>';
                            }).join('')}
                        </div>
                        <button class="btn-ghost btn-mini" onclick="CreatorForge.addExtra()">＋ 加一行字段</button>
                    </div>
                </div>
                <div class="fg-foot">
                    <div class="fg-row">
                        <label>存到哪里</label>
                        <select class="fg-in" id="fgScope">
                            <option value="local"${S.scope !== 'global' ? ' selected' : ''}>本界（${esc((window.StoryKnowledge && window.StoryKnowledge.genre) || '')}）</option>
                            <option value="global"${S.scope === 'global' ? ' selected' : ''}>🌐 全局（33 界通用）</option>
                        </select>
                    </div>
                    <div class="fg-row">
                        <label>注入方式</label>
                        <select class="fg-in" id="fgPrio">
                            <option value=""${(S.prio || t.prio) === '' ? ' selected' : ''}>🔎 按需检索（提及时才注入）</option>
                            <option value="key"${S.prio === 'key' ? ' selected' : ''}>🗝 关键词触发</option>
                            <option value="top"${(S.prio || t.prio) === 'top' ? ' selected' : ''}>👑 核心常驻（每轮最高优先）</option>
                            <option value="high"${(S.prio || t.prio) === 'high' ? ' selected' : ''}>⭐ 重点常驻</option>
                            <option value="medium"${(S.prio || t.prio) === 'medium' ? ' selected' : ''}>📌 次重点常驻</option>
                            <option value="low"${(S.prio || t.prio) === 'low' ? ' selected' : ''}>📋 一般常驻</option>
                        </select>
                    </div>
                </div>
                <div class="fg-preview-wrap">
                    <div class="fg-prev-head">
                        <span>条目正文预览（可直接手改）</span>
                        <button class="btn-ghost btn-mini" id="fgAiBtn" onclick="CreatorForge.aiDraft()">✨ 让 AI 补完</button>
                    </div>
                    <textarea class="fg-in fg-preview" id="fgPreview" rows="9" placeholder="填完上面的字段，点「生成正文」即可预览；也可以直接在这里手写。"></textarea>
                </div>
            </div>
            <div class="modal-footer fg-actions">
                <button class="btn-ghost btn-mini" onclick="CreatorForge.gen()">🔄 生成正文</button>
                <button class="btn-ghost btn-mini" onclick="CreatorForge.exportPack()">📤 导出原创包</button>
                <button class="btn-ghost btn-mini" onclick="document.getElementById('fgFile').click()">📥 导入原创包</button>
                <input type="file" id="fgFile" accept=".json" style="display:none" onchange="CreatorForge.importPack(this.files[0])">
                <span class="fg-spacer"></span>
                <button class="btn-solid btn-mini" onclick="CreatorForge.save()">💾 存入世界书</button>
            </div>
        </div>`;
  }

  function readForm() {
    var v = {};
    var grid = document.getElementById('fgGrid');
    if (grid) {
      grid.querySelectorAll('[data-k]').forEach(function (el) { v[el.getAttribute('data-k')] = el.value; });
    }
    return v;
  }
  function readExtra() {
    var out = [];
    var box = document.getElementById('fgExtra');
    if (!box) return S.extra || [];
    var rows = box.querySelectorAll('.fg-extra');
    var map = {};
    rows.forEach(function (r) {
      var ki = r.querySelector('[data-ex="k"]'), vi = r.querySelector('[data-ex="v"]');
      if (!ki || !vi) return;
      var idx = ki.getAttribute('data-i');
      map[idx] = { k: ki.value, v: vi.value };
    });
    Object.keys(map).forEach(function (i) { out.push(map[i]); });
    return out;
  }

  var CreatorForge = {
    TYPES: TYPES,
    open: function (type) {
      S.type = TYPES[type] ? type : 'faction';
      S.editingId = null;
      S.extra = [];
      S.cache = {};
      S.scope = 'local';
      S.prio = TYPES[S.type].prio;
      var m = ensure();
      m.innerHTML = bodyHTML();
      m.style.display = 'flex';
      this.gen();
    },
    close: function () {
      var m = document.getElementById('forgeModal');
      if (m) m.style.display = 'none';
    },
    pick: function (k) {
      /* 累积缓存：切走再切回不丢内容（各类型字段不同，只回填同名字段会漏掉
         上一个类型独有的输入，例如填了势力成员再切人物、切回来成员就没了） */
      S.cache = Object.assign(S.cache || {}, readForm());
      S.extra = readExtra();
      S.type = k;
      S.prio = TYPES[k].prio;
      var v = S.cache;
      var m = ensure();
      m.innerHTML = bodyHTML();
      m.style.display = 'flex';
      var grid = document.getElementById('fgGrid');
      if (grid && v) {
        grid.querySelectorAll('[data-k]').forEach(function (el) {
          var kk = el.getAttribute('data-k');
          if (v[kk]) el.value = v[kk];
        });
      }
      this.gen();
    },
    addExtra: function () {
      S.extra = readExtra();
      S.extra.push({ k: '', v: '' });
      var box = document.getElementById('fgExtra');
      if (!box) return;
      var i = S.extra.length - 1;
      var d = document.createElement('div');
      d.className = 'fg-extra';
      d.innerHTML = '<input class="fg-in short" placeholder="字段名" data-ex="k" data-i="' + i + '">' +
        '<input class="fg-in" placeholder="内容" data-ex="v" data-i="' + i + '">' +
        '<button class="fg-del" onclick="CreatorForge.delExtra(' + i + ')">✕</button>';
      box.appendChild(d);
    },
    delExtra: function (i) {
      S.extra = readExtra();
      S.cache = Object.assign(S.cache || {}, readForm());
      S.extra.splice(i, 1);
      var m = ensure();
      var v = S.cache;
      m.innerHTML = bodyHTML();
      m.style.display = 'flex';
      var grid = document.getElementById('fgGrid');
      if (grid) grid.querySelectorAll('[data-k]').forEach(function (el) {
        var kk = el.getAttribute('data-k');
        if (v[kk]) el.value = v[kk];
      });
    },
    gen: function () {
      S.extra = readExtra();
      var v = readForm();
      var pv = document.getElementById('fgPreview');
      if (pv) pv.value = buildContent(S.type, v);
    },
    aiDraft: function () {
      var self = this;
      S.extra = readExtra();
      var v = readForm();
      var t = TYPES[S.type];
      var btn = document.getElementById('fgAiBtn');
      var skeleton = buildContent(S.type, v);
      if (!val(v.name)) { alert('先填一个名称，AI 才知道要给谁写。'); return; }
      var prompt = '你要为一条网络小说的世界书（设定库）写条目。\n\n' +
        '【条目类型】' + t.name + '\n【已有字段（作者填的骨架，不要改写事实，只做补全与润色）】\n' + skeleton +
        '\n\n【要求】\n1. 输出纯条目正文，Markdown，第一行是「## 名称」；\n2. 保留上面已有字段的全部信息，空缺处按设定合理补全（自己编，但要自洽）；\n3. 用「**字段名**：内容」分节，语言精炼，总分不超过 600 字；\n4. 不写任何与设定无关的说明、客套、前后缀；\n5. 不写性内容，不涉及未成年人。\n\n直接输出条目正文：';
      if (btn) { btn.disabled = true; btn.textContent = '✍️ AI 补写中…'; }
      var done = function (txt) {
        var pv = document.getElementById('fgPreview');
        var clean = String(txt || '').replace(/^[\s\S]*?(?=##\s)/, '');
        if (!/^##\s/.test(clean)) clean = String(txt || '').trim();
        if (pv && clean) pv.value = clean;
        if (btn) { btn.disabled = false; btn.textContent = '✨ 让 AI 补完'; }
      };
      try {
        var p = window.callStoryAI ? window.callStoryAI(prompt, false, { maxTokens: 1200 }) : null;
        if (p && p.then) p.then(done).catch(function (e) {
          if (btn) { btn.disabled = false; btn.textContent = '✨ 让 AI 补完'; }
          alert('AI 补写失败：' + (e && e.message ? e.message : e));
        });
        else { alert('未配置可用的 AI 接口，或接口调用不可用。可以先手填，或到「⚙ 接口」配好再来。'); if (btn) { btn.disabled = false; btn.textContent = '✨ 让 AI 补完'; } }
      } catch (e) {
        if (btn) { btn.disabled = false; btn.textContent = '✨ 让 AI 补完'; }
        alert('AI 补写失败：' + (e && e.message ? e.message : e));
      }
    },
    save: function () {
      var KB = window.StoryKnowledge;
      if (!KB) { alert('知识库尚未就绪，请稍后再试。'); return; }
      S.extra = readExtra();
      var v = readForm();
      var name = val(v.name);
      if (!name) { alert('名称是必填的。'); return; }
      var pv = document.getElementById('fgPreview');
      var content = pv ? pv.value.trim() : '';
      if (!content) content = buildContent(S.type, v);
      var scopeEl = document.getElementById('fgScope');
      var prioEl = document.getElementById('fgPrio');
      var prio = prioEl ? prioEl.value : '';
      var always = ['top', 'high', 'medium', 'low'].indexOf(prio) !== -1;
      var entry = {
        title: name,
        content: content,
        category: TYPES[S.type].cat,
        tags: buildTags(S.type, v),
        keys: buildTags(S.type, v).slice(0, 20),
        alwaysInclude: always,
        priority: always ? prio : (prio === 'key' ? '' : ''),
        source: SRC,
        isGlobal: scopeEl && scopeEl.value === 'global'
      };
      if (prio === 'key') { entry.alwaysInclude = false; entry.priority = ''; }
      KB.addItem(entry);
      if (window.showToast) window.showToast('已存入世界书：' + name, 'ok');
      this.close();
      if (KB.open) KB.open();
    },
    exportPack: exportPack,
    importPack: importPack,
    /** 统计：本界原创条目数 */
    count: function () {
      var KB = window.StoryKnowledge;
      if (!KB) return 0;
      return (KB.knowledgeBase || []).filter(function (i) { return i.source === SRC; }).length;
    }
  };

  window.CreatorForge = CreatorForge;
})();

})();
// --- js/chapter-nav.js ---
;(function(){
(function() {
  "use strict";
  const BM_MAX = 30;
  const ChapterNav = {
    esc(s) {
      return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },
    /** 高亮关键词（先转义再包标记，防 XSS） */
    mark(text, kw) {
      const safe = this.esc(text);
      if (!kw) return safe;
      const e = this.esc(kw).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      try {
        return safe.replace(new RegExp(e, "g"), (m) => `<mark class="cn-mark">${m}</mark>`);
      } catch (err) {
        return safe;
      }
    },
    /* ==================== 目录数据（扫描 DOM） ==================== */
    /**
     * 扫描聊天流全部正文卡 → [{ch, words, excerpt, el, turn}]
     * 章号取 .chapter-badge 文本（"第 N 章"）；无章号的归入上一章
     */
    scan() {
      const box = document.getElementById("chatMessages");
      if (!box) return [];
      const out = [];
      let lastCh = 0;
      box.querySelectorAll(".ai-card").forEach((el) => {
        var _a;
        const badge = el.querySelector(".chapter-badge");
        const body = el.querySelector(".story-body");
        if (!badge || !body) return;
        const m = String(badge.textContent || "").match(/第\s*([0-9一二三四五六七八九十百]+)\s*章/);
        let ch = m ? this.cnNum(m[1]) : lastCh;
        if (!ch) ch = lastCh;
        lastCh = ch;
        const wm = String(((_a = el.querySelector(".word-badge")) == null ? void 0 : _a.textContent) || "").match(/(\d+)/);
        const words = wm ? Number(wm[1]) : 0;
        const text = String(body.textContent || "").replace(/\s+/g, " ").trim();
        out.push({
          ch,
          words,
          excerpt: text.slice(0, 60),
          turn: el.getAttribute("data-turn"),
          density: window.CraftMeter && CraftMeter.densityOf ? CraftMeter.densityOf(text) : null,
          el
        });
      });
      return out;
    },
    /** 中文数字 → 阿拉伯（章节徽标可能是"第十二章"；'零'跳过） */
    cnNum(s) {
      const n = Number(s);
      if (!Number.isNaN(n) && s.trim() !== "") return n;
      const map = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "百": 100 };
      let total = 0, cur = 0;
      for (const c of String(s)) {
        if (c === "零") continue;
        const v = map[c];
        if (v == null) return 0;
        if (v === 10 || v === 100) {
          total += (cur || 1) * v;
          cur = 0;
        } else cur = v;
      }
      return total + cur;
    },
    /* ==================== 书签（随档保存） ==================== */
    bookmarks() {
      var _a, _b;
      const b = (_b = (_a = window.storyFramework) == null ? void 0 : _a.storyState) == null ? void 0 : _b.bookmarks;
      return Array.isArray(b) ? b : [];
    },
    addBookmark(item) {
      var _a, _b;
      const fw = window.storyFramework;
      if (!fw) {
        (_a = window.showToast) == null ? void 0 : _a.call(window, "尚未开篇，无档可存书签", "error");
        return;
      }
      const list = this.bookmarks().filter((b) => b.turn !== item.turn);
      list.push(item);
      if (list.length > BM_MAX) list.splice(0, list.length - BM_MAX);
      fw.storyState.bookmarks = list;
      try {
        fw.saveStory();
      } catch(e){console.warn("[swallowed] chapter-nav",e)}
      (_b = window.showToast) == null ? void 0 : _b.call(window, `🔖 已收藏名场面（第 ${item.chapter} 章）`, "success");
      this.render();
    },
    removeBookmark(turn) {
      const fw = window.storyFramework;
      if (!fw) return;
      fw.storyState.bookmarks = this.bookmarks().filter((b) => String(b.turn) !== String(turn));
      try {
        fw.saveStory();
      } catch(e){console.warn("[swallowed] chapter-nav",e)}
      this.render();
    },
    /* ==================== 跳转 ==================== */
    /** 滚到卡片并高亮闪烁；找不到（已回退）给可读提示 */
    jumpTo(el, fallbackTurn) {
      var _a;
      const target = el || (fallbackTurn != null ? document.querySelector(`#chatMessages [data-turn="${String(fallbackTurn).replace(/[^0-9]/g, "")}"]`) : null);
      if (!target) {
        (_a = window.showToast) == null ? void 0 : _a.call(window, "该轮卡片已不存在（可能被「回退本轮」删除）", "info");
        return;
      }
      try {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) {
        target.scrollIntoView();
      }
      target.classList.remove("cn-flash");
      void target.offsetWidth;
      target.classList.add("cn-flash");
      setTimeout(() => target.classList.remove("cn-flash"), 1800);
      this.close();
    },
    /* ==================== 全文搜索 ==================== */
    /**
     * @param kw 关键词（≥2 字才检索）
     * @returns {prose:[{ch,excerpt,el}], people:[{name,role,desc}], plots:[{name,status}]}
     */
    search(kw) {
      var _a, _b;
      const res = { prose: [], people: [], plots: [] };
      if (!kw || kw.length < 2) return res;
      const cards = this.scan();
      cards.forEach((c) => {
        var _a2;
        const text = String(((_a2 = c.el.querySelector(".story-body")) == null ? void 0 : _a2.textContent) || "");
        if (text.includes(kw)) {
          const i = text.indexOf(kw);
          res.prose.push({
            ch: c.ch,
            excerpt: text.slice(Math.max(0, i - 18), i + 42).replace(/\s+/g, " ").trim(),
            el: c.el
          });
        }
      });
      const imm = window.ImmersiveSuite && ImmersiveSuite._state || {};
      Object.values(imm.gallery || {}).forEach((g) => {
        const blob = `${g.name || ""} ${g.role || ""} ${g.desc || g.description || ""}`;
        if (blob.includes(kw)) res.people.push({ name: g.name, role: g.role, desc: g.desc || g.description });
      });
      const v = ((_b = (_a = window.storyFramework) == null ? void 0 : _a.storyState) == null ? void 0 : _b.variables) || {};
      (Array.isArray(v.foreshadowings) ? v.foreshadowings : []).forEach((p) => {
        const name = typeof p === "object" ? p.name || p.desc || "" : String(p);
        if (name.includes(kw)) res.plots.push({ name, status: typeof p === "object" ? p.status : "" });
      });
      return res;
    },
    /* ==================== 主面板 ==================== */
    open() {
      var _a;
      (_a = document.getElementById("cnDrawer")) == null ? void 0 : _a.remove();
      const wrap = document.createElement("div");
      wrap.id = "cnDrawer";
      wrap.innerHTML = `
            <div class="cn-overlay" onclick="if(event.target===this)ChapterNav.close()">
                <div class="cn-drawer">
                    <div class="cn-head">
                        <b>📑 章节目录</b>
                        <span class="cn-sub" id="cnSub"></span>
                        <button class="cn-x" onclick="ChapterNav.close()">✕</button>
                    </div>
                    <div class="cn-search-row">
                        <input id="cnSearch" type="text" placeholder="全文搜索：正文 / 角色 / 伏笔…"
                            oninput="ChapterNav.onSearch(this.value)">
                    </div>
                    <div class="cn-body" id="cnBody"></div>
                </div>
            </div>`;
      document.body.appendChild(wrap);
      this.render();
      const inp = document.getElementById("cnSearch");
      if (inp && !(document.body.classList && document.body.classList.contains("mobile"))) {
        setTimeout(() => {
          try {
            inp.focus();
          } catch(e){console.warn("[swallowed] chapter-nav",e)}
        }, 60);
      }
    },
    close() {
      var _a;
      (_a = document.getElementById("cnDrawer")) == null ? void 0 : _a.remove();
    },
    /** 主渲染：无关键词出目录+书签墙；有关键词出搜索结果 */
    render() {
      var _a;
      const body = document.getElementById("cnBody");
      const kw = String(((_a = document.getElementById("cnSearch")) == null ? void 0 : _a.value) || "").trim();
      if (!body) return;
      if (kw.length >= 2) {
        body.innerHTML = this.searchHTML(kw);
        return;
      }
      body.innerHTML = this.tocHTML();
      const sub = document.getElementById("cnSub");
      if (sub) {
        const cards = this.scan();
        const chs = new Set(cards.map((c) => c.ch));
        sub.textContent = `${chs.size} 章 · ${cards.reduce((s, c) => s + c.words, 0).toLocaleString()} 字 · ${this.bookmarks().length} 书签`;
      }
    },
    /** 目录 + 书签墙 */
    tocHTML() {
      var _a, _b, _c;
      const cards = this.scan();
      if (!cards.length) {
        return `<div class="cn-empty">尚无正文——开篇写起来，目录会随章节自动生长。</div>`;
      }
      const groups = /* @__PURE__ */ new Map();
      cards.forEach((c) => {
        if (!groups.has(c.ch)) groups.set(c.ch, []);
        groups.get(c.ch).push(c);
      });
      const curCh = Number((_c = (_b = (_a = window.storyFramework) == null ? void 0 : _a.storyState) == null ? void 0 : _b.variables) == null ? void 0 : _c.chapter) || 0;
      const bms = this.bookmarks();
      const rows = [...groups.entries()].map(([ch, list]) => {
        const words = list.reduce((s, c) => s + c.words, 0);
        const first = list[0];
        const dens = window.CraftMeter && CraftMeter.densityOf ? CraftMeter.densityOf(list.map((c) => {
          var _a2;
          return String(((_a2 = c.el.querySelector(".story-body")) == null ? void 0 : _a2.textContent) || "");
        }).join(" ")) : null;
        const densHTML = dens != null ? `<span class="cn-dens" title="本章对话密度 ${Math.round(dens * 100)}%（黄金区间 30%-60%）">💬 ${Math.round(dens * 100)}%</span>` : "";
        const isCur = ch === curCh;
        return `<div class="cn-row${isCur ? " cur" : ""}" onclick="ChapterNav.jumpTo(null, ${Number(first.turn) || 0})">
                    <span class="cn-ch">${isCur ? "▶ " : ""}第 ${ch} 章${isCur ? " <i>连载中</i>" : ""}</span>
                    <span class="cn-exc">${this.esc(first.excerpt)}</span>
                    <span class="cn-meta">${words.toLocaleString()} 字${densHTML}</span>
                    <button class="cn-bm" title="收藏本章名场面" onclick="event.stopPropagation();ChapterNav.bmHere(${ch}, ${Number(first.turn) || 0})">🔖</button>
                </div>`;
      }).join("");
      const bmHTML = bms.length ? `
                <div class="cn-sec">🔖 名场面书签（${bms.length}）</div>
                ${[...bms].reverse().map((b) => `
                <div class="cn-row bm" onclick="ChapterNav.jumpTo(null, ${Number(b.turn) || 0})">
                    <span class="cn-ch">第 ${b.chapter} 章</span>
                    <span class="cn-exc">${this.esc(b.excerpt)}</span>
                    <span class="cn-meta">${this.ago(b.ts)}</span>
                    <button class="cn-bm del" title="删除书签" onclick="event.stopPropagation();ChapterNav.removeBookmark('${this.esc(String(b.turn))}')">✕</button>
                </div>`).join("")}` : "";
      return bmHTML + `<div class="cn-sec">📖 章节目录（${groups.size} 章）</div>` + rows;
    },
    /** 从章首卡快速打书签 */
    bmHere(ch, turn) {
      const cards = this.scan();
      const c = cards.find((x) => Number(x.turn) === Number(turn)) || cards.find((x) => x.ch === ch);
      this.addBookmark({
        turn: String(turn),
        chapter: ch,
        excerpt: c ? c.excerpt : `第 ${ch} 章`,
        ts: Date.now()
      });
    },
    /** 搜索结果渲染 */
    searchHTML(kw) {
      const r = this.search(kw);
      const total = r.prose.length + r.people.length + r.plots.length;
      if (!total) {
        return `<div class="cn-empty">「${this.esc(kw)}」在正文 / 角色 / 伏笔中均无命中。</div>`;
      }
      const parts = [];
      if (r.prose.length) {
        parts.push(`<div class="cn-sec">📖 正文命中（${r.prose.length}）</div>` + r.prose.slice(0, 40).map((p, i) => `
                    <div class="cn-row hit" onclick="ChapterNav.jumpTo(ChapterNav._hits[${i}])">
                        <span class="cn-ch">第 ${p.ch} 章</span>
                        <span class="cn-exc">…${this.mark(p.excerpt, kw)}…</span>
                    </div>`).join(""));
      }
      if (r.people.length) {
        parts.push(`<div class="cn-sec">👥 角色命中（${r.people.length}）</div>` + r.people.slice(0, 20).map((p) => `
                    <div class="cn-row">
                        <span class="cn-ch">🎭 ${this.mark(p.name, kw)}</span>
                        <span class="cn-exc">${this.esc(p.role || "")} ${this.esc(String(p.desc || "").slice(0, 50))}</span>
                    </div>`).join(""));
      }
      if (r.plots.length) {
        parts.push(`<div class="cn-sec">🧵 伏笔命中（${r.plots.length}）</div>` + r.plots.slice(0, 20).map((p) => `
                    <div class="cn-row">
                        <span class="cn-ch">🪢 ${this.mark(p.name, kw)}</span>
                        <span class="cn-exc">${this.esc(String(p.status || "未回收"))}</span>
                    </div>`).join(""));
      }
      this._hits = r.prose.map((p) => p.el);
      return parts.join("");
    },
    onSearch() {
      this.render();
    },
    /** 相对时间 */
    ago(ts) {
      const d = Date.now() - (Number(ts) || 0);
      if (d < 36e5) return "刚刚";
      if (d < 864e5) return `${Math.floor(d / 36e5)} 小时前`;
      if (d < 6048e5) return `${Math.floor(d / 864e5)} 天前`;
      return new Date(ts).toLocaleDateString("zh-CN");
    }
  };
  if (!document.getElementById("chapterNavStyle")) {
    const st = document.createElement("style");
    st.id = "chapterNavStyle";
    st.textContent = `
.cn-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);z-index:9990;display:flex;justify-content:flex-end}
.cn-drawer{width:min(480px,94vw);height:100vh;display:flex;flex-direction:column;background:linear-gradient(170deg,#211d17,#17140f);border-left:1px solid #c9a86a45;box-shadow:-18px 0 54px rgba(0,0,0,.5);animation:cnSlide .3s cubic-bezier(.22,.9,.36,1) both}
@keyframes cnSlide{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}
.cn-head{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #c9a86a28}
.cn-head b{color:#e8dcc0;font-size:15px;letter-spacing:1.5px}
.cn-sub{font-size:11px;color:#9a8c6e;margin-right:auto}
.cn-x{background:none;border:none;color:#9a8c6e;font-size:16px;cursor:pointer;padding:4px 8px}
.cn-x:hover{color:#e8dcc0}
.cn-search-row{padding:12px 16px;border-bottom:1px solid #c9a86a20}
#cnSearch{width:100%;box-sizing:border-box;background:rgba(0,0,0,.32);border:1px solid #c9a86a40;border-radius:10px;color:#e0d6bc;font-size:13px;padding:9px 13px;outline:none}
#cnSearch:focus{border-color:#c9a86a80}
#cnSearch::placeholder{color:#8a7d63}
.cn-body{flex:1;overflow-y:auto;padding:10px 12px 20px}
.cn-empty{font-size:12.5px;color:#9a8c6e;background:rgba(0,0,0,.2);border:1px dashed #c9a86a38;border-radius:10px;padding:18px 14px;text-align:center;line-height:1.9}
.cn-sec{font-size:11px;color:#c9a86a;letter-spacing:2px;margin:14px 6px 7px;display:flex;align-items:center;gap:6px}
.cn-sec::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,#c9a86a33,transparent)}
.cn-row{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:10px;cursor:pointer;border:1px solid transparent;transition:background .15s,border-color .15s;margin-bottom:3px}
.cn-row:hover{background:#c9a86a12;border-color:#c9a86a35}
.cn-row.cur{background:#c9a86a16;border-color:#c9a86a55}
.cn-row.cur .cn-ch{color:#e8c87a}
.cn-ch{flex:0 0 auto;font-size:12px;color:#d8cba8;letter-spacing:.5px;white-space:nowrap}
.cn-ch i{font-style:normal;font-size:10px;color:#c9a86a;margin-left:3px}
.cn-exc{flex:1;min-width:0;font-size:11.5px;color:#9a8c6e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cn-row.hit .cn-exc{color:#bdb08e}
.cn-meta{flex:0 0 auto;font-size:10.5px;color:#8a7d63;display:flex;gap:8px;align-items:center}
.cn-dens{color:#a8b8c8}
.cn-bm{flex:0 0 auto;background:#c9a86a14;border:1px solid #c9a86a44;color:#c9a86a;border-radius:7px;padding:2px 8px;font-size:11px;cursor:pointer;opacity:.75}
.cn-bm:hover{opacity:1;background:#c9a86a26}
.cn-bm.del{border-color:#e0707055;background:#e0707014;color:#e8a0a0;font-size:10px;padding:2px 7px}
.cn-mark{background:#e8c87a40;color:#f0e2b8;border-radius:3px;padding:0 1px}
.cn-flash{animation:cnFlash 1.6s ease}
@keyframes cnFlash{0%,60%{box-shadow:0 0 0 2px #c9a86a99,0 0 34px #c9a86a55}100%{box-shadow:none}}
@media (max-width:760px){.cn-drawer{width:100vw}.cn-exc{font-size:11px}.cn-meta .cn-dens{display:none}}`;
    document.head.appendChild(st);
  }
  window.ChapterNav = ChapterNav;
})();

})();
// --- js/craft-meter.js ---
;(function(){
(function() {
  "use strict";
  const CraftMeter = {
    esc(s) {
      return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    },
    /* ==================== 对话密度 ==================== */
    /**
     * 对白占比：引号内字符数 / 总字符数（去空白后）
     * @returns {number|null} 0-1；正文太短（<40 字）返回 null 不误判
     */
    densityOf(text) {
      const t = String(text || "").replace(/\s+/g, "");
      if (t.length < 40) return null;
      let inQ = 0;
      const pairs = [["「", "」"], ["『", "』"], ["“", "”"], ['"', '"'], ['"', '"']];
      const stack = [];
      for (const c of t) {
        const open = pairs.find((p) => p[0] === c && !(p[0] === p[1] && stack[stack.length - 1] === c && stack._q === c));
        const close = pairs.find((p) => p[1] === c);
        if (open && (!close || open[0] !== open[1] || stack[stack.length - 1] !== c)) {
          stack.push(c);
          stack._q = c;
          inQ++;
        } else if (close && stack.length && stack[stack.length - 1] === close[0]) {
          stack.pop();
          inQ++;
        } else if (close) {
          inQ++;
        } else if (stack.length) {
          inQ++;
        }
      }
      const ratio = inQ / t.length;
      return ratio > 1 ? 1 : ratio;
    },
    /** 密度评语 */
    densityVerdict(d) {
      if (d == null) return { txt: "样本过短", cls: "" };
      const p = Math.round(d * 100);
      if (p < 15) return { txt: `${p}% · 叙述主导`, cls: "low" };
      if (p < 30) return { txt: `${p}% · 偏静`, cls: "midlow" };
      if (p <= 60) return { txt: `${p}% · 黄金区间`, cls: "good" };
      if (p <= 75) return { txt: `${p}% · 偏闹`, cls: "midhigh" };
      return { txt: `${p}% · 剧本化`, cls: "high" };
    },
    /* ==================== 三幕结构地图 ==================== */
    /**
     * 全书张力 → 三幕横幅 SVG
     * @param chapters {number} 当前总章数（分母）
     */
    actMapSVG(chapters) {
      var _a, _b, _c;
      const imm = window.ImmersiveSuite && ImmersiveSuite._state || {};
      const tens = (Array.isArray(imm.tensions) ? imm.tensions : []).filter((t) => Number(t.v) >= 0);
      const ch = Number(chapters) || Number((_c = (_b = (_a = window.storyFramework) == null ? void 0 : _a.storyState) == null ? void 0 : _b.variables) == null ? void 0 : _c.chapter) || 0;
      const W = 640, H = 120, PAD = 8, bw = W - PAD * 2;
      const acts = [
        { x: PAD, w: bw * 0.25, c: "#5a7a9a22", label: "开端", ly: "#8aa8c8" },
        { x: PAD + bw * 0.25, w: bw * 0.5, c: "#c9a86a1a", label: "发展", ly: "#c9a86a" },
        { x: PAD + bw * 0.75, w: bw * 0.25, c: "#b0604022", label: "高潮·收束", ly: "#d89878" }
      ];
      const actRects = acts.map((a) => `<rect x="${a.x.toFixed(1)}" y="6" width="${a.w.toFixed(1)}" height="${H - 34}" fill="${a.c}" rx="4"/><text x="${(a.x + a.w / 2).toFixed(1)}" y="${H - 12}" fill="${a.ly}" font-size="10" text-anchor="middle" letter-spacing="2">${a.label}</text>`).join("");
      let line = "";
      if (tens.length >= 2) {
        const maxY = Math.max(...tens.map((t) => Number(t.round) || 0), 1);
        const pts = tens.map((t, i) => {
          const x = PAD + i / (tens.length - 1) * bw;
          const y = H - 40 - Number(t.v) / 100 * (H - 52);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        line = `<polyline points="${pts.join(" ")}" fill="none" stroke="#e8c87a" stroke-width="1.6" stroke-linejoin="round" opacity=".9"/><polyline points="${PAD},${H - 40} ${pts.join(" ")} ${W - PAD},${H - 40}" fill="#e8c87a14" stroke="none"/>`;
      } else {
        line = `<text x="${W / 2}" y="${H / 2}" fill="#8a7d63" font-size="10.5" text-anchor="middle">张力描点不足 2 轮——变量 AI 每轮上报 tension 后自动描线</text>`;
      }
      let cursor = "";
      const cur = ch || (tens.length ? Math.max(...tens.map((t) => Number(t.round) || 0)) : 0);
      const total = Math.max(ch, tens.length ? Math.max(...tens.map((t) => Number(t.round) || 0)) : 0, 1);
      if (cur > 0) {
        const cx = PAD + Math.min(1, cur / total) * bw;
        cursor = `<line x1="${cx.toFixed(1)}" y1="4" x2="${cx.toFixed(1)}" y2="${H - 28}" stroke="#f0d8a0" stroke-width="1.4" stroke-dasharray="3 3"/><circle cx="${cx.toFixed(1)}" cy="8" r="3.4" fill="#f0d8a0"/><text x="${cx.toFixed(1)}" y="${H - 12}" fill="#f0d8a0" font-size="9.5" text-anchor="middle">第${cur}章</text>`;
      }
      return `<svg class="cm-actmap" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${actRects}${line}${cursor}</svg>`;
    },
    /* ==================== 质量面板 ==================== */
    open() {
      var _a, _b, _c;
      (_a = document.getElementById("cmPanel")) == null ? void 0 : _a.remove();
      const fw = window.storyFramework;
      const chapters = Number((_c = (_b = fw == null ? void 0 : fw.storyState) == null ? void 0 : _b.variables) == null ? void 0 : _c.chapter) || 0;
      const acts = this.actMapSVG(chapters);
      /* v7.3.0：ChapterNav 是 YJLazy 懒加载代理，未就绪时 scan() 经代理返回 undefined，
         直接 forEach 会抛 "Cannot read properties of undefined" —— 玩家快速点「质量仪表」
         必现打不开。这里强制数组兜底，代理没准备好就渲染空仪表，不抛错。 */
      let cards = [];
      try { const scanned = window.ChapterNav && ChapterNav.scan ? ChapterNav.scan() : []; if (Array.isArray(scanned)) cards = scanned; } catch (e) { cards = []; }
      const groups = /* @__PURE__ */ new Map();
      cards.forEach((c) => {
        var _a2;
        const txt = String(((_a2 = c.el.querySelector(".story-body")) == null ? void 0 : _a2.textContent) || "");
        if (!groups.has(c.ch)) groups.set(c.ch, []);
        groups.get(c.ch).push(txt);
      });
      const bars = [...groups.entries()].slice(-30).map(([ch, texts]) => {
        const d = this.densityOf(texts.join(" "));
        const v = this.densityVerdict(d);
        const pct = d == null ? 0 : Math.round(d * 100);
        return `<div class="cm-bar-row">
                    <span class="cm-bar-ch">第${ch}章</span>
                    <div class="cm-bar-track">
                        <div class="cm-bar-zone"></div>
                        <div class="cm-bar-fill ${v.cls}" style="width:${pct}%"></div>
                    </div>
                    <span class="cm-bar-val ${v.cls}">${v.txt}</span>
                </div>`;
      }).join("");
      const avg = cards.length ? this.densityOf(cards.map((c) => {
        var _a2;
        return String(((_a2 = c.el.querySelector(".story-body")) == null ? void 0 : _a2.textContent) || "");
      }).join(" ")) : null;
      const avgV = this.densityVerdict(avg);
      const tens = (window.ImmersiveSuite && ImmersiveSuite._state || {}).tensions || [];
      const peak = tens.length ? Math.max(...tens.map((t) => Number(t.v) || 0)) : null;
      const html = `
            <div class="cm-overlay" onclick="if(event.target===this)CraftMeter.close()">
                <div class="cm-modal">
                    <div class="cm-head">
                        <b>📐 质量仪表</b>
                        <span class="cm-sub">对话密度 · 三幕结构 · 张力总览</span>
                        <button class="cm-x" onclick="CraftMeter.close()">✕</button>
                    </div>
                    <div class="cm-body">
                        <div class="cm-sec">🗺 三幕结构地图 <i>全书张力压缩视图</i></div>
                        <div class="cm-actmap-box">${acts}</div>
                        <div class="cm-note">游标 = 当前章所在位置；折线 = 全书张力描点。写到发展段中后程若曲线长期趴平（<30），就该酝酿一次高潮了。</div>

                        <div class="cm-sec">💬 对话密度 · 逐章 <i>黄金区间 30%-60%</i></div>
                        ${bars || '<div class="cm-empty">尚无正文——开篇后逐章密度自动出图。</div>'}

                        <div class="cm-sec">📊 全书总览</div>
                        <div class="cm-stats">
                            <span class="cm-chip ${avgV.cls}">💬 全书密度 ${avgV.txt}</span>
                            ${peak != null ? `<span class="cm-chip">⚡ 张力峰值 ${peak}</span>` : ""}
                            <span class="cm-chip">📖 ${groups.size} 章</span>
                            <span class="cm-chip">✒ ${cards.reduce((s, c) => s + c.words, 0).toLocaleString()} 字</span>
                        </div>
                        <div class="cm-note">密度过低（&lt;15%）像设定集，过高（&gt;75%）像剧本——指令里补一句「多写环境与心理」或「推进情节少寒暄」即可纠偏。</div>
                    </div>
                </div>
            </div>`;
      const wrap = document.createElement("div");
      wrap.id = "cmPanel";
      wrap.innerHTML = html;
      document.body.appendChild(wrap);
    },
    close() {
      var _a;
      (_a = document.getElementById("cmPanel")) == null ? void 0 : _a.remove();
    }
  };
  if (!document.getElementById("craftMeterStyle")) {
    const st = document.createElement("style");
    st.id = "craftMeterStyle";
    st.textContent = `
.cm-overlay{position:fixed;inset:0;background:rgba(0,0,0,.62);backdrop-filter:blur(3px);z-index:9992;display:flex;align-items:center;justify-content:center;padding:18px}
.cm-modal{width:min(720px,94vw);max-height:86vh;display:flex;flex-direction:column;background:linear-gradient(160deg,#211d17,#17140f);border:1px solid #c9a86a45;border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.6);overflow:hidden;animation:cmIn .3s ease both}
@keyframes cmIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.cm-head{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #c9a86a25}
.cm-head b{color:#e8dcc0;font-size:15px;letter-spacing:1px}
.cm-sub{font-size:11px;color:#9a8c6e;margin-right:auto}
.cm-x{background:none;border:none;color:#9a8c6e;font-size:16px;cursor:pointer;padding:4px 8px}
.cm-x:hover{color:#e8dcc0}
.cm-body{padding:14px 18px 18px;overflow-y:auto;flex:1}
.cm-sec{font-size:12px;color:#c9a86a;letter-spacing:2px;margin:14px 2px 9px;display:flex;align-items:baseline;gap:8px}
.cm-sec i{font-style:normal;font-size:10px;color:#8a7d63;letter-spacing:1px}
.cm-sec::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,#c9a86a33,transparent)}
.cm-actmap-box{background:rgba(0,0,0,.28);border:1px solid #c9a86a30;border-radius:12px;padding:12px}
.cm-actmap{width:100%;height:auto;display:block}
.cm-note{font-size:11px;color:#8a7d63;line-height:1.9;margin:8px 2px 0}
.cm-bar-row{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.cm-bar-ch{flex:0 0 52px;font-size:11px;color:#d8cba8;text-align:right}
.cm-bar-track{flex:1;height:14px;background:rgba(0,0,0,.35);border-radius:7px;position:relative;overflow:hidden;border:1px solid #c9a86a22}
.cm-bar-zone{position:absolute;left:30%;width:30%;top:0;bottom:0;background:#c9a86a18;border-left:1px dashed #c9a86a44;border-right:1px dashed #c9a86a44}
.cm-bar-fill{height:100%;border-radius:7px 0 0 7px;transition:width .4s ease}
.cm-bar-fill.good{background:linear-gradient(90deg,#7aa87888,#7aa878cc)}
.cm-bar-fill.low{background:linear-gradient(90deg,#6888a888,#6888a8cc)}
.cm-bar-fill.midlow{background:linear-gradient(90deg,#8898a866,#8898a8aa)}
.cm-bar-fill.midhigh{background:linear-gradient(90deg,#c8a05866,#c8a058cc)}
.cm-bar-fill.high{background:linear-gradient(90deg,#c0785888,#c07858cc)}
.cm-bar-val{flex:0 0 96px;font-size:10.5px;color:#9a8c6e}
.cm-bar-val.good{color:#98c098}
.cm-bar-val.low{color:#8aa8c8}
.cm-bar-val.high{color:#d89888}
.cm-stats{display:flex;flex-wrap:wrap;gap:7px}
.cm-chip{font-size:11px;color:#d8cba8;background:#c9a86a12;border:1px solid #c9a86a30;border-radius:999px;padding:3px 11px}
.cm-chip.good{border-color:#7aa87866;color:#a8c8a8;background:#7aa87812}
.cm-chip.low{border-color:#6888a866;color:#a0b8d0;background:#6888a812}
.cm-chip.high{border-color:#c0785866;color:#d8a898;background:#c0785812}
.cm-empty{font-size:12px;color:#9a8c6e;background:rgba(0,0,0,.2);border:1px dashed #c9a86a38;border-radius:10px;padding:16px;text-align:center;line-height:1.9}
@media (max-width:760px){.cm-bar-ch{flex-basis:44px;font-size:10.5px}.cm-bar-val{flex-basis:84px;font-size:10px}}`;
    document.head.appendChild(st);
  }
  window.CraftMeter = CraftMeter;
})();

})();
// --- js/character-studio.js ---
;(function(){
/* ============================================================
   云境 · 角色塑造助手（CharacterStudio） v7.0.3
   ------------------------------------------------------------
   玩家原话（v7.0.3）：
     「下方的生成样貌、性格和角色图标，我说过要让玩家自己填；
       咱之前不是有性格世界书吗，再填性格那里让玩家自己选，不限个数；
       角色图标也就是头像，是要通过生图模型根据玩家设定生成的。」
   落地：
   · 挂载：小说模式(wiz_heroSection)与扮演模式(身份设定台)都挂，不再只找 heroSection。
   · 样貌：文本输入框，玩家自己填；「AI 润色」仅辅助，可不用。
   · 性格：从性格世界书 PersonalityCodex.TRAIT_CODEX 点选，不限个数；
     选中项以 chip 展示并可删除；也可手填补充。生成结果写入小传。
   · 角色图标(头像)：按玩家设定(姓名+样貌+性格+世界)拼 prompt，调生图模块
     StoryImageGen.generate() 真正生图；未配置绘图接口时明确提示去设置，
     canvas 程序化仅作离线兜底并在状态里说明，不再冒充"生图模型"。
   兼容：保留 v6.9 的 genLook/genPersona/genIcon/icon/look/persona 导出。
   ============================================================ */
(function (G) {
  "use strict";
  var ICON_KEY = "yunjingHeroIcon";
  var LOOK_KEY = "yunjingHeroLook";
  var PERSONA_KEY = "yunjingHeroPersona";
  var TRAITS_KEY = "yunjingHeroTraits"; // JSON array of trait names

  var LOOKS_F = [
    "眉如远山，眸色清浅，肤色白皙，长发以一根素簪挽起，着一身月白长裙，气质清冷而疏离。",
    "眼尾微挑，顾盼生辉，乌发垂肩，常着淡青劲装，笑起来时有浅浅梨涡，灵动中藏着三分狡黠。",
    "面容温婉，眉目柔和，一袭素色长衫干净利落，腕间常缠一圈细银镯，举手投足间透着书卷气。"
  ];
  var LOOKS_M = [
    "剑眉星目，鼻梁挺直，一身玄色劲装束腰，长发以玉冠束起，肩背笔直，眉宇间自有股桀骜。",
    "相貌清俊，肤如玉，眉眼间带几分温润笑意，常着青衫，袖口绣暗纹，气质出尘而不失亲和。",
    "轮廓深邃，目光沉静，短发利落，着一身灰布长袍，腰间悬一枚旧玉佩，举手投足沉稳有力。"
  ];

  function $(id) { return document.getElementById(id); }
  function read(key) { try { return localStorage.getItem(key) || ""; } catch (e) { return ""; } }
  function write(key, val) { try { localStorage.setItem(key, val); } catch(e){console.warn("[swallowed] character-studio",e)} }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function name() {
    var n = $("wiz_heroName") || $("wiz_playerName");
    return (n && n.value.trim()) || "无名";
  }
  function gender() {
    var g = $("wiz_heroGender") || $("wiz_gender");
    return g ? g.value : "男";
  }
  function genreName() {
    try { var c = window.storyFramework && window.storyFramework.config; return (c && c.genreName) || ""; }
    catch (e) { return ""; }
  }
  /* v7.6.6：性格选中态的唯一真源改为模块内 _traitState。
     v7.6.3/7.6.5 把 localStorage 当唯一真源，但配额满/隐私模式下 write() 静默失败，
     下一次 renderTraits 从 localStorage 回读到旧值 → 玩家看到「点了闪一下就没了」、
     检测脚本持有重建前旧节点更读不到高亮。改为内存态为真源，localStorage 仅作持久化，
     写失败时明确提示「本次仅会话有效」，不再让静默失败抹掉选中态。 */
  var _traitState = null;
  function getTraits() {
    if (_traitState) return _traitState.slice();
    try { var a = JSON.parse(read(TRAITS_KEY) || "[]"); _traitState = Array.isArray(a) ? a : []; }
    catch (e) { _traitState = []; }
    return _traitState.slice();
  }
  function setTraits(a) {
    _traitState = a.slice();
    try { localStorage.setItem(TRAITS_KEY, JSON.stringify(a)); }
    catch (e) {
      if (window.showToast) window.showToast("性格已选中，但本机存储写入失败（空间不足），刷新后可能不保留", "warn");
    }
  }

  /* ---------- 文本 AI 辅助（主笔模型），失败返回 null ---------- */
  function aiText(prompt) {
    var cfg;
    try { cfg = JSON.parse(read("storyApiConfig") || "{}"); } catch (e) { cfg = {}; }
    if (!cfg.endpoint || !cfg.apiKey && cfg.provider !== "ollama") return Promise.resolve(null);
    var ep = String(cfg.endpoint).replace(/\/+$/, "") + "/chat/completions";
    var body = {
      model: cfg.model || "gpt-4o-mini",
      messages: [
        { role: "system", content: "你是角色设定助手。只输出设定文字本身，不要解释、不要加标题、不要引号。" },
        { role: "user", content: prompt }
      ],
      temperature: 0.9, max_tokens: 260
    };
    var headers = { "Content-Type": "application/json" };
    if (cfg.apiKey) headers.Authorization = "Bearer " + cfg.apiKey;
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    return fetch(ep, { method: "POST", headers: headers, body: JSON.stringify(body), signal: ctl && ctl.signal })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (timer) clearTimeout(timer);
        var t = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
        return t ? String(t).trim() : null;
      })
      .catch(function () { if (timer) clearTimeout(timer); return null; });
  }
  function pickLocal(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ---------- 样貌：优先用玩家输入框的值；AI 润色仅辅助 ---------- */
  function genLook() {
    var input = $("csLookInput");
    var typed = input && input.value.trim();
    var n = name(), g = gender(), world = genreName();
    if (typed) { write(LOOK_KEY, typed); mergeBio("【样貌】" + typed); renderPreview(); return Promise.resolve(typed); }
    var pool = g === "女" ? LOOKS_F : LOOKS_M;
    var prompt = "为" + (world ? "《" + world + "》世界里的" : "") + "角色「" + n + "」（" + g +
      "）写一段外貌描写：眉眼、肤色、发型、衣着与气质，60 字以内，中文。";
    return aiText(prompt).then(function (t) {
      var look = t || pickLocal(pool);
      if (input) input.value = look;
      write(LOOK_KEY, look);
      mergeBio("【样貌】" + look);
      renderPreview();
      return look;
    });
  }

  /* ---------- 性格：玩家从世界书多选（不限个数）+ 手填补充 ---------- */
  function genPersona() {
    var traits = getTraits();
    var extra = ($("csPersonaInput") && $("csPersonaInput").value.trim()) || "";
    var parts = [];
    var codex = (window.PersonalityCodex && window.PersonalityCodex.TRAIT_CODEX) || [];
    traits.forEach(function (tname) {
      var t = null;
      for (var i = 0; i < codex.length; i++) if (codex[i].name === tname) { t = codex[i]; break; }
      parts.push(t ? (tname + "（" + t.feature + "）") : tname);
    });
    if (extra) parts.push(extra);
    var persona = parts.join("；") || "性格由玩家自行设定（尚未选择性格特质）";
    write(PERSONA_KEY, persona);
    mergeBio("【性格】" + persona);
    renderPreview();
    return Promise.resolve(persona);
  }

  /* 让玩家从性格世界书点选/取消，不限个数
   * v7.6.3：点击瞬间即在被点按钮上切换 on 类 + aria-pressed，
   * 不依赖 renderTraits 的整段 innerHTML 重建（重建会换掉按钮节点，
   * 令持有旧引用的检测/辅助工具读到 stateChanged:false 的假象）。 */
  function toggleTrait(tname, btn) {
    var a = getTraits();
    var idx = a.indexOf(tname);
    var nowOn = idx < 0;
    if (idx >= 0) a.splice(idx, 1); else a.push(tname);
    setTraits(a);
    if (btn && btn.classList) {
      if (nowOn) btn.classList.add("on"); else btn.classList.remove("on");
      btn.setAttribute("aria-pressed", nowOn ? "true" : "false");
    }
    renderTraits();
    genPersona(); // 同步刷新性格文本与小传
  }
  var _traitRetryTimer = null;
  function renderTraits() {
    var box = $("csTraitList");
    if (!box) return;
    var codex = (window.PersonalityCodex && window.PersonalityCodex.TRAIT_CODEX) || [];
    /* v7.6.6 真机 exe 实测：personality-codex.js 是 lazy 加载，常晚于本模块 mount。
       此前 renderTraits 读到空 codex 就直接渲染成「没有匹配」，且 v7.6.6 去掉定时重建后
       再无人重绘 → 玩家看到 72 芯片区永久空白（这才是「点了无高亮」的真正根因，
       上两版按「测试持旧节点」误判结案）。这里在 codex 未就绪时轮询等待并自动重绘；
       选中态以 _traitState 为真源，重绘不会丢失玩家已选。 */
    if (!codex.length) {
      if (!_traitRetryTimer) {
        _traitRetryTimer = setTimeout(function () {
          _traitRetryTimer = null;
          renderTraits();
        }, 300);
      }
      box.innerHTML = '<div style="opacity:.6;font-size:12px;padding:6px 0">性格库加载中…</div>';
      return;
    }
    var selected = getTraits();
    var cats = { positive: "正向", negative: "负向", neutral: "中性", complex: "复杂" };
    var kw = (($("csTraitSearch") && $("csTraitSearch").value) || "").trim().toLowerCase();
    var filter = ($("csTraitFilter") && $("csTraitFilter").value) || "";
    var html = "";
    var groups = {};
    codex.forEach(function (t) {
      if (filter && t.cat !== filter) return;
      if (kw && (String(t.name).toLowerCase().indexOf(kw) < 0 && String(t.feature || "").toLowerCase().indexOf(kw) < 0)) return;
      (groups[t.cat] = groups[t.cat] || []).push(t);
    });
    var shown = 0;
    Object.keys(groups).forEach(function (cat) {
      html += '<div class="cs-trait-cat">' + esc(cats[cat] || cat) + '</div><div class="cs-trait-row">';
      groups[cat].forEach(function (t) {
        shown++;
        var on = selected.indexOf(t.name) >= 0;
        html += '<button type="button" class="cs-trait' + (on ? ' on' : '') + '" data-trait="' + esc(t.name) +
          '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(t.feature) + '">' + esc(t.name) + '</button>';
      });
      html += '</div>';
    });
    if (!shown) html = '<div style="opacity:.6;font-size:12px;padding:6px 0">没有匹配「' + esc(kw) + '」的性格点，换个词试试</div>';
    if (box.innerHTML !== html) box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll('.cs-trait'), function (b) {
      b.onclick = function () { toggleTrait(b.getAttribute('data-trait'), b); };
    });
    var cnt = $("csTraitCount");
    if (cnt) cnt.textContent = "已选 " + selected.length + " 项（不限个数）" + (kw || filter ? " · 显示 " + shown + " / " + codex.length : "");
  }
  /* 全选/清空：作用于当前搜索+筛选结果，避免误动看不见的项 */
  function setVisibleTraits(on) {
    var codex = (window.PersonalityCodex && window.PersonalityCodex.TRAIT_CODEX) || [];
    var kw = (($("csTraitSearch") && $("csTraitSearch").value) || "").trim().toLowerCase();
    var filter = ($("csTraitFilter") && $("csTraitFilter").value) || "";
    var visible = codex.filter(function (t) {
      if (filter && t.cat !== filter) return false;
      if (kw && (String(t.name).toLowerCase().indexOf(kw) < 0 && String(t.feature || "").toLowerCase().indexOf(kw) < 0)) return false;
      return true;
    }).map(function (t) { return t.name; });
    var a = getTraits().slice();
    if (on) { visible.forEach(function (n) { if (a.indexOf(n) < 0) a.push(n); }); }
    else { a = a.filter(function (n) { return visible.indexOf(n) < 0; }); }
    setTraits(a);
    renderTraits();
    genPersona();
  }

  /* 切换原著立场时，先清掉上一次写入的【原著…】行，避免主角/配角设定混在一处 */
  function clearCanonBioLines() {
    var bio = $("wiz_heroBio");
    if (!bio) return;
    var kept = bio.value.split(/\r?\n/).filter(function (l) { return !/^【原著[^】]*】/.test(l.trim()); });
    bio.value = kept.join("\n").replace(/^\n+/, "");
  }

  function mergeBio(line) {
    var bio = $("wiz_heroBio");
    if (!bio) {
      var wrap = $("csWrap");
      if (!wrap) return;
      bio = document.createElement("textarea");
      bio.id = "wiz_heroBio"; bio.className = "wiz-input"; bio.rows = 3;
      bio.placeholder = "角色小传（可手改）：样貌、性格、来历…写多细，AI 执行多细";
      bio.style.cssText = "width:100%;margin-top:10px;font-size:12px;line-height:1.6";
      var label = document.createElement("div");
      label.className = "cs-biolabel"; label.textContent = "📖 角色小传（生成内容写到这里，开局注入主笔）";
      wrap.insertBefore(label, $("csStatus"));
      wrap.insertBefore(bio, $("csStatus"));
    }
    var old = bio.value.trim();
    if (old.indexOf(line) >= 0) return;
    bio.value = (old ? old + "\n" : "") + line;
  }

  /* ---------- 角色图标(头像)：生图模型按玩家设定生成 ---------- */
  function buildPortraitPrompt() {
    var n = name(), g = gender(), world = genreName();
    var look = ($("csLookInput") && $("csLookInput").value.trim()) || read(LOOK_KEY) || "";
    var traits = getTraits();
    var extra = ($("csPersonaInput") && $("csPersonaInput").value.trim()) || "";
    var personaText = traits.join("、") + (extra ? "，" + extra : "");
    return "角色肖像特写，正面半身，" + (world ? "《" + world + "》题材风格，" : "") +
      "角色名「" + n + "」，" + g + "性。" +
      (look ? "外貌：" + look + "。" : "") +
      (personaText ? "气质性格：" + personaText + "。" : "") +
      "精致五官，自然光影，居中构图，干净背景，头像肖像画。";
  }
  function genIcon() {
    var prompt = buildPortraitPrompt();
    var SG = window.StoryImageGen;
    setStatus("正在调用生图模型生成头像…");
    if (SG && typeof SG.generate === "function" && SG.isConfigured && SG.isConfigured()) {
      return Promise.resolve(SG.generate(prompt, { finalPrompt: prompt })).then(function (entry) {
        var url = entry && (entry.url || entry.dataURL || entry.image);
        if (!url) throw new Error("生图接口未返回图片");
        write(ICON_KEY, url);
        renderPreview();
        setStatus("✓ 已按设定生成头像（生图模型）");
        return url;
      }).catch(function (e) {
        setStatus("生图失败：" + ((e && e.message) || "未知错误") + "，已用离线头像兜底");
        var url = genIconFallback();
        return url;
      });
    }
    // 未配置生图接口：明确提示，仍给离线兜底头像，绝不谎称"生图模型生成"
    setStatus("未配置生图接口（设置→绘图引擎），当前用离线草稿头像；配置后可重新生成");
    return Promise.resolve(genIconFallback());
  }
  /* 离线兜底：程序化头像（仅在没有生图配置或生图失败时用） */
  function genIconFallback() {
    var n = name(), g = gender();
    var seed = 0; for (var i = 0; i < n.length; i++) seed = (seed * 31 + n.charCodeAt(i)) >>> 0;
    var rnd = (function (s) { return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })(seed);
    var palettes = [["#2b3a67", "#d9b46a"], ["#3a2b52", "#c8a7e0"], ["#2b4a44", "#8fd6bd"],
                    ["#5a2b34", "#e0a08c"], ["#3d3a2b", "#e0d08c"], ["#2b3f5a", "#9fc4e8"]];
    var pal = palettes[seed % palettes.length];
    var cv = document.createElement("canvas"); cv.width = cv.height = 128;
    var x = cv.getContext("2d");
    x.fillStyle = pal[0]; x.beginPath(); x.arc(64, 64, 64, 0, 6.2832); x.fill();
    var grd = x.createRadialGradient(64, 50, 8, 64, 64, 64);
    grd.addColorStop(0, pal[1] + "55"); grd.addColorStop(1, "#00000000");
    x.fillStyle = grd; x.fillRect(0, 0, 128, 128);
    x.fillStyle = pal[1]; x.beginPath();
    x.moveTo(24, 128); x.quadraticCurveTo(30, 88, 64, 86); x.quadraticCurveTo(98, 88, 104, 128); x.closePath(); x.fill();
    x.fillStyle = "#f0d9c0"; x.beginPath(); x.ellipse(64, 60, 22, 27, 0, 0, 6.2832); x.fill();
    x.fillStyle = pal[0]; x.beginPath();
    if (g === "女") { x.ellipse(64, 46, 26, 22, 0, 0, 6.2832); x.fill(); x.fillRect(38, 46, 12, 52); x.fillRect(78, 46, 12, 52); }
    else { x.ellipse(64, 45, 24, 18, 0, 0, 6.2832); x.fill(); }
    if (rnd() > .4) { x.fillStyle = pal[1]; x.fillRect(60, 30, 8, 6); }
    x.fillStyle = "#3a2b22";
    x.fillRect(54, 60, 5, 3); x.fillRect(70, 60, 5, 3);
    x.strokeStyle = "#b07a68"; x.lineWidth = 2; x.beginPath(); x.arc(64, 70, 6, 0.2, Math.PI - 0.2); x.stroke();
    var url = cv.toDataURL("image/png");
    write(ICON_KEY, url);
    renderPreview();
    return url;
  }

  function renderPreview() {
    var box = $("csPreview");
    if (!box) return;
    var icon = read(ICON_KEY);
    var look = read(LOOK_KEY), persona = read(PERSONA_KEY);
    var traits = getTraits();
    var html = (icon ? '<img class="cs-avatar" src="' + icon + '" alt="角色图标">' : '<div class="cs-avatar cs-ph">🖼</div>') +
      '<div class="cs-info">' +
        (look ? '<div class="cs-line"><b>样貌</b>' + esc(look.slice(0, 46)) + '</div>' : "") +
        (traits.length ? '<div class="cs-line"><b>性格</b>' + esc(traits.join("、")) + '</div>' : "") +
        (persona && !traits.length ? '<div class="cs-line"><b>性格</b>' + esc(persona.slice(0, 46)) + '</div>' : "") +
        (!look && !traits.length ? '<div class="cs-empty">填样貌 / 选性格 / 生成头像，设定会写进小传</div>' : "") +
      '</div>';
    if (box.innerHTML === html) return;
    box.innerHTML = html;
  }

  function setStatus(t) {
    var s = $("csStatus");
    if (!s) return;
    s.textContent = t;
    clearTimeout(setStatus._t);
    setStatus._t = setTimeout(function () { s.textContent = ""; }, 4200);
  }

  /* ---------- 原著角色设定联动：选原著主角/配角后，其余设定跟着走 ---------- */
  function applyCanon(forceStance) {
    var SS = window.StoryStance;
    if (!SS) return false;
    var stance = forceStance || SS.get();
    var heroName = (typeof SS.canonHeroName === "function" ? SS.canonHeroName() : "") || "原著主角";
    var world = genreName();
    var bioLines = [];
    var look = "", persona = "", traits = [];
    clearCanonBioLines(); // 先清掉上一次立场写入的原著行

    if (stance === "hero") {
      // 原著主角：姓名=原著主角名；身份/来历按原著写，不臆造具体样貌
      var nm = $("wiz_playerName") || $("wiz_heroName");
      if (nm) nm.value = heroName;
      look = (world ? "《" + world + "》原著主角，" : "") + heroName + "，原著既定身份与际遇，样貌随原著设定。";
      persona = "原著主角本色，性格与行事严格遵循原著人设";
      bioLines.push("【原著身份】你就是" + heroName + "本人，亲历原著主线；大势不可改、小势可调。");
      bioLines.push("【原著设定】身份、来历、资质、羁绊与命运走向均以原著为准，AI 主笔按原著逻辑推演。");
    } else if (stance === "side") {
      // 原著配角：用完整配角数据填姓名/身份/性格/命运
      var info = (typeof SS.getSideCharInfo === "function" ? SS.getSideCharInfo() : null);
      if (!info) return false;
      var nm2 = $("wiz_playerName") || $("wiz_heroName");
      if (nm2) nm2.value = info.name || nm2.value;
      look = (info.role || "") + (info.realm ? "，" + info.realm : "") + "，原著既定身份与实力位阶。";
      persona = info.disposition || "";
      if (info.disposition) traits = info.disposition.split(/[、,，;；]/).map(function (s) { return s.trim(); }).filter(Boolean);
      bioLines.push("【原著身份】" + info.name + " · " + (info.role || "") + (info.realm ? "（" + info.realm + "）" : ""));
      if (info.fate) bioLines.push("【原著命运】" + info.fate);
      if (info.rel) bioLines.push("【关系底子】" + info.rel);
      if (info.hook) bioLines.push("【人生钩子】" + info.hook);
    } else {
      return false; // 完全原创：不填，交给玩家
    }

    // 写入样貌/性格输入与本地存储
    var lookInput = $("csLookInput");
    if (lookInput) lookInput.value = look;
    write(LOOK_KEY, look);
    var personaInput = $("csPersonaInput");
    if (personaInput) personaInput.value = persona;
    write(PERSONA_KEY, persona);
    if (traits.length) setTraits(traits);
    // 写入小传（去重追加）
    bioLines.forEach(function (l) { mergeBio(l); });
    renderTraits(); renderPreview();
    setStatus("✓ 已按原著" + (stance === "hero" ? "主角" : "配角") + "设定填充其余字段，可继续手改");
    return true;
  }

  /* ---------- 挂载：覆盖小说模式与扮演模式 ---------- */
  function findHost() {
    return $("wiz_heroSection")            // 小说模式主角设定区
      || ($("wiz_playerName") && $("wiz_playerName").closest(".wiz-section")) // 扮演模式身份区
      || ($("setupWrap"));                  // 兜底：整个设定台
  }
  function mount() {
    if ($("csWrap")) return;
    var host = findHost();
    if (!host) return;
    var wrap = document.createElement("div");
    wrap.id = "csWrap";
    wrap.className = "cs-wrap";
    wrap.innerHTML =
      '<div class="cs-title">🎨 角色塑造 <span>自己填样貌 / 从性格世界书选性格（不限个）/ 生图模型生成头像</span></div>' +
      '<div class="cs-field"><label>样貌（自己填）</label>' +
        '<input type="text" id="csLookInput" aria-label="角色外貌描述" placeholder="例：剑眉星目，玄色劲装，气质桀骜…" value="' + esc(read(LOOK_KEY)) + '">' +
        '<button type="button" id="csLook">✨ AI 润色</button></div>' +
      '<div class="cs-field"><label>性格（世界书点选，不限个数）</label>' +
        '<div class="cs-trait-tools">' +
          '<input type="text" id="csTraitSearch" aria-label="搜索性格点" placeholder="🔍 搜索性格点…" style="flex:1;min-width:120px">' +
          '<select id="csTraitFilter" style="max-width:96px"><option value="">全部分类</option><option value="positive">正向</option><option value="negative">负向</option><option value="neutral">中性</option><option value="complex">复杂</option></select>' +
          '<button type="button" id="csTraitAll" class="cs-mini">全选</button>' +
          '<button type="button" id="csTraitNone" class="cs-mini">清空</button>' +
        '</div>' +
        '<div class="cs-trait-count" id="csTraitCount"></div>' +
        '<div class="cs-trait-list" id="csTraitList"></div>' +
        '<input type="text" id="csPersonaInput" aria-label="补充性格" placeholder="补充性格（自己填，选填）" value=""></div>' +
      '<div class="cs-field"><label>角色头像（按上面设定生图）</label>' +
        '<button type="button" id="csIcon">🖼 用生图模型生成头像</button>' +
        '<button type="button" id="csIconAgain" class="cs-mini">↻ 重生成</button></div>' +
      '<div class="cs-preview" id="csPreview"></div>' +
      '<div class="cs-status" id="csStatus"></div>' +
      '<button type="button" id="csApply" class="cs-apply">✓ 写进角色小传并应用性格</button>';
    host.appendChild(wrap);
    $("csLook").onclick = function () {
      setStatus("生成中…"); genLook().then(function () { setStatus("✓ 样貌已就绪"); });
    };
    $("csIcon").onclick = function () { genIcon(); };
    /* v7.6.6：无头像/无设定时「重生成」原本静默兜底生成，玩家看不出差别。
       先给出明确提示，避免被当成死按钮；仍允许继续生成兜底图。 */
    $("csIconAgain").onclick = function () {
      if (!read(ICON_KEY) && !read(LOOK_KEY) && !read(PERSONA_KEY)) {
        setStatus("还没有生成过头像，先点「用生图模型生成头像」再重生成");
        if (window.showToast) window.showToast("先生成一次头像，才能重生成", "info");
      }
      genIcon();
    };
    $("csApply").onclick = function () {
      genPersona();
      setStatus("✓ 已写入角色小传，性格已应用");
    };
    if ($("csTraitSearch")) $("csTraitSearch").oninput = function () { renderTraits(); };
    if ($("csTraitFilter")) $("csTraitFilter").onchange = function () { renderTraits(); };
    if ($("csTraitAll")) $("csTraitAll").onclick = function () { setVisibleTraits(true); };
    if ($("csTraitNone")) $("csTraitNone").onclick = function () { setVisibleTraits(false); };
    renderTraits();
    renderPreview();
  }
  function boot() {
    mount();
    if (window.MutationObserver && $("setupWrap")) {
      var mo = new MutationObserver(function () { if (findHost()) mount(); });
      mo.observe($("setupWrap"), { childList: true, subtree: true });
    }
    /* v7.6.6：codex/图库 lazy 加载晚于本脚本，延时补挂载即可；
       不再每次都裸调 renderTraits()——那会在玩家已点选后重建列表覆盖选中态（真源已在内存，
       但重建仍会换掉按钮节点，让手持旧引用的检测/辅助读到假象）。mount() 内部已渲染，
       且渲染读的是 _traitState，选中态稳定保留。 */
    [400, 1200, 2600].forEach(function (ms) {
      setTimeout(function () { mount(); }, ms);
    });
  }

  G.CharacterStudio = {
    version: "7.0.3", boot: boot, mount: mount, refresh: renderPreview,
    genLook: genLook, genPersona: genPersona, genIcon: genIcon,
    applyCanon: applyCanon,
    toggleTrait: toggleTrait, buildPortraitPrompt: buildPortraitPrompt,
    icon: function () { return read(ICON_KEY); },
    look: function () { return read(LOOK_KEY); },
    persona: function () { return read(PERSONA_KEY); },
    traits: getTraits
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);

})();
// --- css/character-studio.css ---
__YJ_DLC_CSS__("css/character-studio.css", "/* 云境 · 角色塑造助手 v7.0.3 */\n.cs-wrap{margin-top:12px;padding:12px 14px;border:1px solid rgba(217,180,106,.22);border-radius:12px;\n  background:linear-gradient(150deg,rgba(217,180,106,.07),rgba(255,255,255,.02))}\n.cs-title{font-size:12.5px;font-weight:700;color:var(--jade,#d9b46a);letter-spacing:.5px;margin-bottom:10px}\n.cs-title span{font-weight:400;color:var(--text-faint,#8a8578);font-size:10.5px;margin-left:6px;letter-spacing:0}\n.cs-btns{display:flex;gap:8px;flex-wrap:wrap}\n.cs-btns button{background:rgba(217,180,106,.12);border:1px solid rgba(217,180,106,.32);color:#f0d9a0;\n  border-radius:9px;padding:7px 13px;font-size:11.5px;cursor:pointer;transition:.15s}\n.cs-btns button:hover{background:rgba(217,180,106,.24);transform:translateY(-1px)}\n\n/* v7.0.3 自己填 + 性格世界书多选 + 生图头像 */\n.cs-field{margin:10px 0}\n.cs-field > label{display:block;font-size:11.5px;color:var(--jade,#d9b46a);margin-bottom:6px;font-weight:600}\n.cs-field input[type=text]{width:100%;background:rgba(255,255,255,.06);border:1px solid rgba(232,228,216,.14);\n  border-radius:8px;color:var(--ink,#e8e4d8);font-size:12px;padding:8px 10px;outline:none;font-family:inherit;box-sizing:border-box}\n.cs-field input[type=text]:focus{border-color:rgba(217,180,106,.5)}\n.cs-field button{background:rgba(217,180,106,.14);border:1px solid rgba(217,180,106,.34);color:#f0d9a0;\n  border-radius:8px;padding:7px 12px;font-size:11.5px;cursor:pointer;margin-top:6px;transition:.15s}\n.cs-field button:hover{background:rgba(217,180,106,.26)}\n.cs-field button.cs-mini{background:transparent;color:var(--text-muted,#a8a290);margin-left:6px}\n.cs-trait-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px}\n.cs-trait-tools input,.cs-trait-tools select{background:rgba(255,255,255,.06);border:1px solid rgba(232,228,216,.16);\n  border-radius:8px;color:var(--ink,#e8e4d8);padding:6px 9px;font-size:11.5px;font-family:inherit}\n.cs-trait-tools input::placeholder{color:var(--text-faint,#8a8578)}\n.cs-trait-tools button.cs-mini{margin-left:0;background:rgba(217,180,106,.12);border:1px solid rgba(217,180,106,.28);\n  border-radius:8px;padding:6px 10px}\n.cs-trait-count{font-size:10.5px;color:var(--text-faint,#8a8578);margin-bottom:5px}\n.cs-trait-list{max-height:180px;overflow:auto;border:1px solid rgba(232,228,216,.1);border-radius:9px;\n  padding:8px;margin-bottom:7px;background:rgba(0,0,0,.12)}\n.cs-trait-cat{font-size:10px;color:var(--text-faint,#8a8578);margin:6px 0 4px;letter-spacing:1px}\n.cs-trait-row{display:flex;flex-wrap:wrap;gap:5px}\n.cs-trait{background:rgba(255,255,255,.05);border:1px solid rgba(232,228,216,.16);color:var(--ink,#e8e4d8);\n  border-radius:99px;padding:4px 10px;font-size:11px;cursor:pointer;transition:.14s}\n.cs-trait:hover{border-color:rgba(217,180,106,.45);background:rgba(217,180,106,.12)}\n.cs-trait.on{background:rgba(217,180,106,.28);border-color:rgba(217,180,106,.6);color:#fff2cf;font-weight:600}\n.cs-apply{width:100%;margin-top:8px;background:linear-gradient(135deg,rgba(217,180,106,.3),rgba(217,180,106,.14));\n  border:1px solid rgba(217,180,106,.5);color:#fff2cf;border-radius:9px;padding:9px;font-size:12px;font-weight:600;cursor:pointer}\n.cs-apply:hover{background:rgba(217,180,106,.32)}\n\n.cs-preview{display:flex;gap:12px;align-items:center;margin-top:12px}\n.cs-avatar{width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid rgba(217,180,106,.4);flex:0 0 auto}\n.cs-avatar.cs-ph{display:flex;align-items:center;justify-content:center;font-size:26px;background:rgba(255,255,255,.05);border-style:dashed}\n.cs-info{flex:1;min-width:0;font-size:11px;color:var(--text-muted,#a8a290);line-height:1.6}\n.cs-line b{color:var(--jade,#d9b46a);margin-right:6px;font-weight:600}\n.cs-empty{color:var(--text-faint,#8a8578);font-style:italic}\n.cs-status{font-size:11px;color:#7fd8a0;min-height:15px;margin-top:6px;line-height:1.5}\n@media(max-width:520px){.cs-btns button{flex:1;min-width:96px}.cs-title span{display:block;margin:4px 0 0}}\n");
