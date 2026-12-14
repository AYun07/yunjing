/* 小云伙伴 · 逻辑（v3.83.0 全能版）
   · 本地意图路由：灵感 / 卡文急救 / 世界书 / 存档 / 预设 / 正文急救 / 体检；
   · 全能力走技能中枢 XiaoyunOps（云境有的小云都会做）；
   · 接入大模型 API 后：小云获得完整对话与工具调用（⟦tool⟧ 协议，最多2轮），
     可自主增补世界书条目、修格式、查变量、管存档、换预设、开发新模块。 */
(function () {
  /* v4.41.0 全局并发闸门：小云的三处大模型 fetch 直连（绕过 MoNetGuard），统一从这里过闸。
     run() 自带 acquire/finally-release；闸门未加载时（老缓存）无缝降级为原生 fetch。 */
  function gfetch(url, opts) {
    try {
      if (window.AIGovernor && window.AIGovernor.run) {
        return window.AIGovernor.run('小云', function () { return fetch(url, opts); });
      }
    } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
    return fetch(url, opts);
  }
  var FORMS = [
    { k: 'wenrou', n: '温柔', img: 'assets/xiaoyun-wenrou-happy.png', hi: '今天想写点什么呢？我在哦～', tips: ['需要帮忙吗？点我！', '卡文了？我可以急救～', '今天也要一起加油呀'] },
    { k: 'aojiao', n: '傲娇', img: 'assets/xiaoyun-aojiao-happy.png', hi: '哼、才不是特意等你的呢。想写什么？', tips: ['别磨蹭啦，点我！', '有本大小姐在，怕什么卡文', '快点开我啦！'] },
    { k: 'keai', n: '可爱', img: 'assets/xiaoyun-keai-happy.png', hi: '哇，你来啦！我们一起写故事吧！(๑•̀ㅂ•́)و✧', tips: ['嘿嘿，点我点我！', '今天灵感满满哦～', '一起写故事吧！'] },
    { k: 'gaoguai', n: '高傲', img: 'assets/xiaoyun-gaoguai-happy.png', hi: '哦？你来了。本小姐勉强陪你写一篇吧。', tips: ['本小姐在此，速来', '灵感？我有的是', '点我，别客气'] },
    { k: 'yu', n: '雨', img: 'assets/xiaoyun-yu-happy.png', hi: '下雨天，和写作最配了。想从哪界开始？', tips: ['雨天适合写作哦', '我在听着呢', '点我聊聊吧'] },
    { k: 'qingchun', n: '青春', img: 'assets/xiaoyun-qingchun-happy.png', hi: '元气满满！今天也要产出神作！', tips: ['冲呀！点我！', '灵感补给站在这里', '写起来写起来！'] }
  ];
  var INSPIRE = [
    '【灵感】深夜的旧书店里，每本书的第 137 页都写着同一个名字。',
    '【灵感】她发现自己每天做的梦，是另一个人遗失的日记。',
    '【灵感】江湖上传言：谁的刀最快，谁就记不住自己杀过的人。',
    '【灵感】飞船领航员收到了三十年前自己发出的求救信号。',
    '【灵感】小镇上所有镜子里的人，都比现实中的你慢半拍。',
    '【灵感】他在族谱最后一页，看到了自己明天的死讯。'
  ];
  var cur = 0, panelOn = false;
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }

  var root = el('div', 'xy-buddy'); root.id = 'xyBuddy';
  var panel = el('div', 'xy-panel');
  var orb = el('div', 'xy-orb');
  var img = el('img'); img.alt = '小云';
  var tip = el('span', 'xy-tip');
  orb.appendChild(img); orb.appendChild(tip);
  var head = el('div', 'xy-head');
  var chat = el('div', 'xy-chat'); var quick = el('div', 'xy-quick');
  var form = el('div', 'xy-form'); var forms = el('div', 'xy-forms');
  var modules = el('div', 'xy-modules');
  var input = el('input'); input.placeholder = '和小云说点什么…（可让我加世界书条目 / 修格式 / 管存档）';
  var send = el('button', null, '发送');
  form.appendChild(input); form.appendChild(send);
  panel.appendChild(head); panel.appendChild(chat); panel.appendChild(quick); panel.appendChild(modules); panel.appendChild(form); panel.appendChild(forms);
  root.appendChild(panel); root.appendChild(orb);
  document.body.appendChild(root);

  function face() { return FORMS[cur]; }
  function renderHead() {
    var f = face();
    head.innerHTML = '';
    /* v3.92.1：面板头不再放第二张小云头像，改用云朵符号——
       无论面板开合、无论在大厅还是创作室，全站任何时刻都只有右下角一只小云立绘。 */
    head.appendChild(el('span', 'xy-cloud-mark', '☁'));
    head.appendChild(el('b', null, '小云 · ' + f.n + '模式'));
    head.appendChild(el('span', 'xy-mood', apiCfg() ? 'AI 管家 · 全能' : 'AI 管家'));
    /* v4.37.0 归位按钮：拖动后一键回到右下角默认位 */
    var home = el('button', 'xy-home', '⟲ 归位');
    home.title = '把小云移回右下角默认位置';
    home.onclick = function (e) { e.stopPropagation(); xyResetPos(); say('好嘞，我回到右下角啦～'); };
    head.appendChild(home);
  }
  function renderForms() {
    forms.innerHTML = '';
    FORMS.forEach(function (f, i) {
      var b = el('button', 'xy-f' + (i === cur ? ' on' : ''), f.n);
      b.onclick = function () { setForm(i); };
      forms.appendChild(b);
    });
  }
  function setForm(i) {
    cur = i; var f = face();
    img.src = f.img; renderHead(); renderForms();
    bot(f.hi);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bot(t) { var m = el('div', 'xy-msg bot', esc(t).replace(/\n/g, '<br>')); chat.appendChild(m); chat.scrollTop = chat.scrollHeight; }
  function botHTML(h) { var m = el('div', 'xy-msg bot', h); chat.appendChild(m); chat.scrollTop = chat.scrollHeight; }
  function me(t) {
    var m = el('div', 'xy-msg me', t); chat.appendChild(m); chat.scrollTop = chat.scrollHeight;
  }

  /* ---------- API 配置（与造物工坊共用） ---------- */
  function apiCfg() {
    try {
      var c = JSON.parse(localStorage.getItem('xy_dev_cfg') || '{}');
      return (c.k && c.u) ? { key: c.k, base: c.u.replace(/\/$/, ''), model: c.m || 'gpt-4o-mini' } : null;
    } catch (e) { return null; }
  }
  function runTool(name, args) {
    if (window.XiaoyunOps) return window.XiaoyunOps.call(name, args);
    return { ok: false, msg: '技能中枢未加载，稍后再试。' };
  }

  /* ---------- 大模型工具循环（⟦tool⟧ 协议，最多 2 轮） ---------- */
  function sysPrompt() {
    var tools = window.XiaoyunOps ? window.XiaoyunOps.manifest().join('\n') : '';
    return '你是「小云」，云境的 AI 管家与全能助手：聊天解闷、剧情灵感、卡文急救，同时能操作整个云境系统。'
      + '\n\n你可以使用以下工具（都在用户本机执行）：\n' + tools
      + '\n\n工具调用协议：当需要使用工具时，单独一行输出：⟦tool⟧{"tool":"工具名","args":{...}}'
      + '\n· 可以连续输出多行调用多个工具；调用后停住等结果，不要假装已执行。'
      + '\n· 不需要工具就直接回复。所有回复用简体中文，称呼玩家为「主人」会显得太生分，直接自然说话即可。'
      + '\n· 隐私红线：绝不把用户的任何内容发往别处；涉及玩家源码的操作只在本地目录进行。';
  }
  function llm(messages, cb) {
    var a = apiCfg();
    if (!a) { cb(null); return; }
    gfetch(a.base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + a.key },
      body: JSON.stringify({ model: a.model, temperature: 0.7, messages: messages })
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error && j.error.message || ('HTTP ' + r.status)); return j; }); })
      .then(function (j) { var c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || ''; cb(String(c)); })
      .catch(function (e) { cb(null, e.message); });
  }
  function parseTools(text) {
    var out = [], re = /⟦tool⟧(\{[^\n⟦]*\})/g, m;
    while ((m = re.exec(text))) {
      try { var o = JSON.parse(m[1]); if (o && o.tool) out.push(o); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
    }
    return out;
  }
  var thinking = false;
  function think(userText) {
    var a = apiCfg();
    if (!a) { localReply(userText); return; }
    if (thinking) return;
    thinking = true;
    var msgs = [{ role: 'system', content: sysPrompt() }, { role: 'user', content: userText }];
    var round = 0;
    function step(ind) {
      llm(msgs, function (text, err) {
        if (ind) ind.remove();
        thinking = false;
        if (text == null) { bot('大模型接口这会儿没通：' + (err || '未知错误') + '。先用我的本地技能顶着～'); localReply(userText); return; }
        var calls = parseTools(text);
        if (calls.length && round < 2) {
          round++;
          /* v4.28.0：工具可能返回 Promise（如全量备份/容量体检），统一 await 后再汇总，
             避免把 [object Promise] 回灌给模型或显示在聊天里。 */
          Promise.all(calls.map(function (c) {
            return Promise.resolve(runTool(c.tool, c.args || {})).then(function (r) {
              return c.tool + ' → ' + (r && r.ok ? '成功：' + r.msg : '失败：' + (r && r.msg || '无返回'));
            }).catch(function (e) {
              return c.tool + ' → 失败：' + (e && e.message || e);
            });
          })).then(function (lines) {
            var results = lines.join('\n');
            bot(text.replace(/⟦tool⟧\{[^\n⟦]*\}/g, '').trim() || '好，我来动手…');
            msgs.push({ role: 'assistant', content: text });
            msgs.push({ role: 'user', content: '工具执行结果：\n' + results + '\n\n请基于以上结果回复我；如还需工具可继续按协议调用。' });
            thinking = true;
            var st2 = el('div', 'xy-msg bot xy-typing', '小云正在干活…'); chat.appendChild(st2); chat.scrollTop = chat.scrollHeight;
            setTimeout(function () { step(st2); }, 120);
          });
          return;
        }
        var clean = text.replace(/⟦tool⟧\{[^\n⟦]*\}/g, '').trim();
        if (clean) bot(clean);
        else bot(face().hi);
      });
    }
    var st = el('div', 'xy-msg bot xy-typing', '小云正在思考…'); chat.appendChild(st); chat.scrollTop = chat.scrollHeight;
    step(st);
  }

  /* ---------- 本地意图（未接 API 时的全技能直达） ---------- */
  function localReply(t) {
    setTimeout(function () {
      if (/加条目|补条目|世界书|资料库/.test(t)) {
        if (window.WorldBook) { bot('世界书面板这就打开——你可以手动加条目，也可以告诉我「加一条：XX」，我直接替你写进去。'); window.WorldBook.open(); }
        else bot('世界书系统在这个页面还没加载（去创作室里我就能直接操作）。');
      } else if (/全量备份|备份存档|备份所有|导出全部|搬家/.test(t)) {
        Promise.resolve(runTool('saves.backup')).then(function (r) {
          bot(r && r.ok ? r.msg : ((r && r.msg) || '备份失败，请到书架面板手动导出。'));
          if (window.SaveSlots) { try { SaveSlots.open(); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)} }
        });
      } else if (/容量|存储占用|还剩多少空间|存储体检/.test(t)) {
        Promise.resolve(runTool('saves.capacity')).then(function (r) { bot(r && r.msg || '容量信息不可用。'); });
      } else if (/存档|书档|存档管理/.test(t)) {
        var r = runTool('saves.ui');
        bot(r && r.ok ? r.msg : (window.SaveSlots ? '已帮你打开存档管理。' : (r && r.msg) || '存档系统未加载。'));
        if (r && !r.ok && window.SaveSlots) { try { SaveSlots.open(); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)} }
      } else if (/预设|前端|第三方/.test(t)) {
        var p = runTool('preset.info'); var g = runTool('regex.info');
        bot((p && p.msg || '') + '\n' + (g && g.msg || '') + '\n想换成你自己的预设？创作室 → 云起预设面板 → 导入预设，或直接把 JSON 发给我（接入 API 后我自己导）。');
      } else if (/格式|排版乱|修复正文|AI腔/.test(t)) {
        var r2 = runTool('format.repair');
        if (r2 && r2.ok) {
          if (r2.applied && r2.changes && r2.changes.length) { bot(r2.msg + ' 要我直接把修复稿替换进正文吗？（接入 API 后我可以自动替换）'); }
          else bot(r2.msg);
        } else bot((r2 && r2.msg) || '没有可修复的正文。');
      } else if (/变量|数据异常/.test(t)) {
        var r3 = runTool('vars.check'); bot(r3 ? r3.msg : '变量系统未加载。');
      } else if (/判定|掷骰|摇骰|成败|检定|roll/i.test(t)) {
        var ra = runTool('ui.actioncheck'); bot(ra && ra.ok ? ra.msg : ((ra && ra.msg) || '判定骰未加载。'));
      } else if (/召回|查资料|资料便签|回忆一下|整理资料|写前参考/.test(t)) {
        Promise.resolve(runTool('recall.brief', {})).then(function (r) { bot(r && r.msg || '召回暂无结果。'); });
      } else if (/灵感|没思路|写什么|点子/.test(t)) { bot(INSPIRE[Math.floor(Math.random() * INSPIRE.length)]); }
      else if (/卡文|卡住|写不下/.test(t)) { botHTML('卡文急救三步：① 回到上一幕的「钩子」 ② 让配角说一句反常的话 ③ 给场景换天气。还不行？<a href="studio.html" style="color:#b9c0ff">去创作室让我深度帮你 →</a>'); }
      else if (/体检|检查|问题/.test(t)) { var r4 = runTool('system.status'); bot(r4 ? r4.msg : '工坊体检：排版 ✅ · 存档 ✅ · 灵感库 ✅ · 主笔通道 ✅'); }
      else if (/直达|链接|入口链接|给我.*链接|怎么去|打开/.test(t)) {
        /* v7.0.0 T12：对话生成本地直达链接。从自然语言里抠出目标，交给 link.deep 工具白名单校验。 */
        var M = [
          [/观星|设置/, 'settings'], [/知识包|资料库|dlc/, 'dlc'],
          [/创作世界|原创工坊|forge/, 'forge'], [/造物|万象工坊|小云开发|开发界面|dev/, 'dev']
        ];
        var key = '';
        for (var i = 0; i < M.length; i++) { if (M[i][0].test(t)) { key = M[i][1]; break; } }
        if (!key) { bot('想要哪个入口的直达链接？说「观星 / 知识包 / 创作世界 / 小云开发」其中一个，我生成给你。'); }
        else {
          var dr = runTool('link.deep', { to: key });
          var a = dr && dr.data ? dr.data.url : null;
          /* v7.0.0 T12：a 来自工具白名单，非用户输入；用 botHTML 保留可点链接（bot() 会转义成字面文本） */
          botHTML(esc(dr && dr.msg || '直达链接已生成。') + (a ? ' <a href="' + a + '" style="color:#b9c0ff">点此直达 →</a>' : ''));
        }
      }
      else if (/工坊|创作|studio|写/.test(t)) { botHTML('这就带你去创作室～ <a href="studio.html" style="color:#b9c0ff">进入工坊 →</a>'); }
      else if (/界|世界|逛/.test(t)) { bot('廿八界任你挑：26 个原著小说世界 + 真实地球 + 自由世界。点击页面上方任一入口即可踏入。'); }
      else if (/你是谁|你好|hi|hello|嗨/.test(t)) { bot(face().n + '模式的小云，你的专属 AI 管家。聊天解闷、剧情灵感、卡文急救、世界书、存档、预设、格式急救、造物开发——云境有的我全都会，云境没有的我给你造。'); }
      else { bot(face().hi + ' （想深聊？<a href="studio.html" style="color:#b9c0ff">去创作室找我 →</a>）'); }
    }, 350);
  }
  function reply(text) {
    if (apiCfg()) { think(text); return; }
    localReply(text);
  }
  function buildQuick() {
    quick.innerHTML = '';
    /* v6.9.0 小云去重：这些功能在云境左栏/工具箱都有专门入口，小云不再重复摆一遍。
       小云只保留「AI 能帮你想、能替你改」这类独有的即时能力——聊天、灵感、召回、正文急救。
       世界书 / 行动判定 / 存档 / 预设 / 体检 / 造物工坊 / 进工坊 → 一律走左侧功能栏或顶栏。 */
    [['💡 剧情灵感', function () { bot(INSPIRE[Math.floor(Math.random() * INSPIRE.length)]); }],
     ['🔎 资料召回', function () { Promise.resolve(runTool('recall.brief', {})).then(function (r) { bot(r && r.msg || '召回暂无结果。'); }); }],
     ['🩹 正文急救', function () { var r = runTool('format.repair'); bot(r && r.ok ? r.msg : ((r && r.msg) || '没有可修复的正文。')); }],
     ['💬 聊聊剧情', function () { input.focus(); bot('想聊哪段剧情？直接说，我陪你捋。'); }]
    ].forEach(function (q) {
      var b = el('button', 'xy-q', q[0]); b.onclick = function () { me(q[0].replace(/^\S+\s/, '')); q[1](); };
      quick.appendChild(b);
    });
  }
  /* v3.92.1：统一对话出口——MoChibi.say 也路由到这里，保证全站只有一只云灵在说话 */
  function say(text, ms) {
    text = String(text == null ? "" : text);
    bot(text);
    flashTip(text, ms);
  }
  function flashTip(text, ms) {
    if (!tip) return;
    tip.textContent = String(text).slice(0, 60);
    tip.classList.add("on");
    clearTimeout(say._t);
    say._t = setTimeout(function () { tip.classList.remove("on"); }, ms || 4000);
  }
  function openPanel() {
    /* v3.92.1：已打开时也重建模块区，补齐懒加载完成后新出现的入口 */
    if (panelOn) { buildModules(); return; }
    panelOn = true; panel.classList.add("on"); tip.classList.remove("on");
    if (!chat.children.length) bot(face().hi);
    buildModules();
  }
  function closePanel() {
    if (!panelOn) return;
    panelOn = false; panel.classList.remove("on");
  }
  /* 模块区：复用 MoChibi.moduleEntries()（世界动态/手机/太虚阁/上下文/资料库/大势账本/
     行旅图鉴/灵宠/小队/身份/立场），让单只云灵也是「全功能」云灵 */
  function buildModules() {
    if (!modules) return;
    modules.innerHTML = '';
    var list = [];
    /* v6.9.0：创作室里这些模块（世界动态/上下文/资料库/大势/图鉴/灵宠/小队/身份/立场）
       已经全部收进左侧功能栏，小云不再重复列一遍——避免功能重合，也避免这一大块浮层挡正文。
       小云回归它真正的定位：AI 管家（聊天 / 灵感 / 卡文急救）。 */
    try {
      if (window.MoChibi && typeof window.MoChibi.moduleEntries === "function") {
        if (!/studio\.html/.test(location.pathname)) list = window.MoChibi.moduleEntries() || [];
      }
    } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
    if (!list.length) { modules.style.display = "none"; return; }
    modules.style.display = "";
    modules.appendChild(el('div', 'xy-sec-title', '🧰 模块'));
    var grid = el('div', 'xy-mod-grid');
    list.forEach(function (it) {
      var b = el('button', 'xy-mod');
      b.innerHTML = '<span class="xy-mod-ico">' + it.ico + '</span>' +
        '<span class="xy-mod-name">' + it.name + '</span>' +
        '<span class="xy-mod-note">' + it.note + '</span>';
      /* v3.92.1 按钮紧凑化后说明文字不占位，改由悬浮提示承载，信息不丢 */
      b.title = it.name + (it.note ? ' · ' + it.note : '');
      b.onclick = function () { try { if (it.act) it.act(); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)} };
      grid.appendChild(b);
    });
    modules.appendChild(grid);
  }
  send.onclick = function () { var v = input.value; if (!v) return; me(v); input.value = ''; reply(v); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') send.onclick(); });
  /* v3.92.1：打开面板时按需重建「模块」区，反映当前题材已加载的子系统 */
  orb.addEventListener('click', function () {
    if (__xyDragSuppressed) { __xyDragSuppressed = false; return; }
    if (panelOn) closePanel(); else openPanel();
  });

  /* ==========================================================================
     v4.37.0 · 小云位置可拖动并记忆
     - pointer 事件同时支持鼠标与触摸；位移 > 6px 视为拖拽，不触发打开面板；
     - 位置写入 localStorage，刷新后保持；贴近视口边缘自动回收，不拖丢；
     - 面板 .xy-panel 相对 root 绝对定位，拖动时自然跟随；
     - 面板头提供「⟲ 归位」按钮，一键回到右下角默认位。
     ========================================================================== */
  var XY_POS_KEY = 'yj_xybuddy_pos_v4';
  var __xyDragSuppressed = false;
  function xyApplyPos(x, y) {
    root.style.setProperty('left', x + 'px', 'important');
    root.style.setProperty('top', y + 'px', 'important');
    root.style.setProperty('right', 'auto', 'important');
    root.style.setProperty('bottom', 'auto', 'important');
    // 面板默认向上展开（bottom:132px）；当小云离顶部不足 340px 时改为向下展开
    if (root.classList) root.classList.toggle('flip-panel', y < 340);
  }
  function xyClearPos() {
    ['left', 'top', 'right', 'bottom'].forEach(function (p) { root.style.removeProperty(p); });
    if (root.classList) root.classList.remove('flip-panel');
  }
  function xyResetPos() {
    try { localStorage.removeItem(XY_POS_KEY); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
    xyClearPos();
  }
  function xyRestorePos() {
    try {
      var p = JSON.parse(localStorage.getItem(XY_POS_KEY) || 'null');
      if (p && typeof p.x === 'number' && typeof p.y === 'number') {
        // 视口尺寸变化时把旧坐标收回可视范围，避免拖到屏幕外找不回
        var w = Math.min(p.x, Math.max(0, window.innerWidth - 120));
        var h = Math.min(p.y, Math.max(0, window.innerHeight - 140));
        xyApplyPos(w, h);
      }
    } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
  }
  xyRestorePos();

  (function enableXyDrag() {
    /* v7.0.0 组1-T02：移除旧能力探测守卫。原 && 判断会在「有 touch 但无 PointerEvent」
       等混合环境里提前 return，导致整段拖拽监听不注册、小云拖不动。
       setPointerCapture 调用下方已有 try/catch 兜底，无需因此放弃注册；
       桌面鼠标与手机触摸统一由 PointerEvent 处理。 */
    var dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, pid = null;
    orb.style.touchAction = 'none';
    function down(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var r = root.getBoundingClientRect();
      dragging = true; moved = false; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; pid = e.pointerId;
      // 立刻切换到 left/top 定位，避免 fixed 的 right/bottom 让拖拽跳动
      xyApplyPos(r.left, r.top);
      try { orb.setPointerCapture(e.pointerId); } catch(err){console.warn("[swallowed] xiaoyun-buddy",err)}
    }
    function move(e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (e.cancelable) e.preventDefault();
      var r = root.getBoundingClientRect();
      var nx = Math.max(0, Math.min(window.innerWidth - r.width, ox + dx));
      var ny = Math.max(0, Math.min(window.innerHeight - r.height, oy + dy));
      xyApplyPos(nx, ny);
    }
    function up(e) {
      if (!dragging) return;
      dragging = false;
      try { if (pid != null) orb.releasePointerCapture(pid); } catch(err){console.warn("[swallowed] xiaoyun-buddy",err)}
      pid = null;
      if (!moved) return; // 纯点击：保持默认定位，交给 click 打开面板
      __xyDragSuppressed = true; // 拖拽结束的那次 click 不打开面板
      var r = root.getBoundingClientRect();
      try { localStorage.setItem(XY_POS_KEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch(err){console.warn("[swallowed] xiaoyun-buddy",err)}
      // 兜底清除抑制标记，防止某些浏览器拖拽后不再派发 click 导致下次点击被吞
      setTimeout(function () { __xyDragSuppressed = false; }, 350);
    }
    orb.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  })();
  function rotateTips() {
    if (panelOn) return;
    /* v3.92.1 视觉合理性：大厅首屏已有吉祥物与标题，右下角再自动轮播气泡会压住
       主题卡片（六套风格 × 桌面/手机实测会被遮挡）。大厅不自动弹，玩家点小云才出现；
       创作室保留轮播，那边是浮动助手、不承载版式构图。
       v4.17.7 手机修复：窄屏(<640px)创作室的输入框铺满整宽，气泡用 right:104px 向左横穿，
       实测正好盖住「主角小传」等输入框的 placeholder。窄屏一律不自动弹，玩家主动点小云
       仍照常出现（say() 独立路径），功能不丢，只是不再自动遮挡输入。 */
    /* v5.2.1（全量视觉审阅 P0）：创作室也不再自动轮播招呼气泡。
       气泡用 right:104px 向左横穿，实测在 1400px 宽创作室压住底部输入框与发送按钮（逐屏截图证实）。
       大厅/窄屏本就不弹；现统一为「全站不自动弹」，玩家主动点小云仍照常 say() 出现，功能不丢。 */
    return;
    if (document.body && document.body.classList.contains('page-index')) return;
    if (window.matchMedia && window.matchMedia('(max-width:640px)').matches) return;
    var f = face(); tip.textContent = f.tips[Math.floor(Math.random() * f.tips.length)];
    tip.classList.add('on');
    setTimeout(function () { tip.classList.remove('on'); }, 3200);
  }
  setForm(0); buildQuick();
  if (modules) modules.style.display = "none";
  /* v3.92.1：创作室 demand 懒加载组约 8s 后才就绪；玩家若提前点开小云，模块入口会缺且
     此前永不回补。此处在懒加载落地后自动补齐（仅当模块区已渲染过才刷，不打扰未打开状态）。 */
  function refreshModulesWhenReady() {
    try {
      if (!modules || !/studio\.html/.test(location.pathname)) return;
      /* 主动拉起 demand 组：玩家提前打开时 window.MoChibi 仍是懒加载桩，模块区会是空的。
         不能用「已渲染过 grid」当门槛，否则空区永远补不回来。 */
      if (window.YJLazy && window.YJLazy.ensure) { try { window.YJLazy.ensure('MoChibi'); } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)} }
      if (!window.MoChibi || typeof window.MoChibi.moduleEntries !== "function") return;
      var n = (window.MoChibi.moduleEntries() || []).length;
      var cur = modules.querySelectorAll('.xy-mod').length;
      if (n > cur) buildModules();
    } catch(e){console.warn("[swallowed] xiaoyun-buddy",e)}
  }
  if (/studio\.html/.test(location.pathname)) {
    setTimeout(refreshModulesWhenReady, 3000);
    setTimeout(refreshModulesWhenReady, 9000);
    setTimeout(refreshModulesWhenReady, 15000);
  }
  /* v3.92.1：暴露给 MoChibi 兼容层路由 say()，以及外部触发开关面板 */
  /* v4.31.0：currentImg 供情绪动作模块 reset 时恢复当前形态立绘 */
  window.XYBuddy = { say: say, open: openPanel, close: closePanel,
                     currentImg: function () { return face().img; } };
  img.src = face().img;
  setTimeout(rotateTips, 900); setInterval(rotateTips, 7000);
  /* v7.7.0 · P0 修复：gfetch 原是本 IIFE 私有函数，下方「造物工坊」IIFE 的
     handleErr(自修复) / go.onclick(点开工) 调它时跨 IIFE 解析不到 → 同步抛
     ReferenceError「gfetch is not defined」，填 key 点开工永久卡"正在开发中"、0 请求。
     暴露到 window（gfetch 内部走 window.AIGovernor.run 或原生 fetch，本身安全），
     第二个 IIFE 经全局作用域即可解析到，不再 ReferenceError。 */
  window.gfetch = gfetch;
})();

/* ============ 造物工坊：小云独立开发模式 ============ */
(function () {
  var PRESETS = [
    { n: 'Agnes（apihub 中转）', u: 'https://apihub.agnes-ai.com/v1', m: 'agnes-3.0-flash' },
    { n: 'OpenAI', u: 'https://api.openai.com/v1', m: 'gpt-4o-mini' },
    { n: 'DeepSeek', u: 'https://api.deepseek.com/v1', m: 'deepseek-chat' },
    { n: '智谱 GLM', u: 'https://open.bigmodel.cn/api/paas/v4', m: 'glm-4-flash' },
    { n: '自定义兼容端点', u: '', m: '' }
  ];
  var SYS = '你是「小云」，云境项目的独立开发AI。根据用户需求，生成一个完整、可直接运行的单文件HTML模块（所有CSS/JS内联，无外部依赖，界面中文、风格精致美观、深浅自适应、移动端可用）。只输出HTML代码本身，不要markdown围栏、不要解释文字。';
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function cfg() { try { return JSON.parse(localStorage.getItem('xy_dev_cfg') || '{}'); } catch (e) { return {}; } }
  function saveCfg(c) { localStorage.setItem('xy_dev_cfg', JSON.stringify(c)); }
  function mods() { try { return JSON.parse(localStorage.getItem('xy_modules') || '[]'); } catch (e) { return []; } }
  function saveMods(m) { localStorage.setItem('xy_modules', JSON.stringify(m)); }

  /* ===== v7.7.0 后台开发任务：跨页状态 + 完成提醒 =====
     问题：造物请求绑定发起页，玩家点开工后去创作室(studio.html)，完成弹窗因闭包丢失弹不出来，
     只能傻等。方案：把任务状态写 localStorage，跨页用 storage 事件监听；
     任何加载本脚本的页面（大厅/创作室/造物页）收到 done 事件都能弹全局完成提醒。
     模块只存元信息(name/status/时间)，不存 HTML 正文（正文在发起页内存里，避免 localStorage 膨胀）。 */
  var TASK_KEY = 'xy_dev_task';
  function taskSet(t) { try { localStorage.setItem(TASK_KEY, JSON.stringify(t)); } catch (e) { console.warn('[swallowed] xiaoyun-buddy', e); } }
  function taskGet() { try { return JSON.parse(localStorage.getItem(TASK_KEY) || 'null'); } catch (e) { return null; } }
  function taskNew(wish, name, demoMode) {
    taskSet({ id: Date.now(), wish: wish, name: name, demoMode: !!demoMode, status: 'running', startedAt: Date.now(), updatedAt: Date.now() });
  }
  function taskDone(name, demoMode) {
    taskSet({ id: Date.now(), wish: '', name: name, demoMode: !!demoMode, status: 'done', startedAt: 0, updatedAt: Date.now() });
  }
  /* 全局完成提醒：不依赖造物工坊是否打开，任何页面都能弹。多个入口按钮：
     「查看/装进大厅」按当前页是否持有模块正文决定可用性，未提供则只提醒去造物页收。 */
  function globalDoneToast(name, demoMode) {
    try {
      var old = document.getElementById('xyGlobalDone');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var m = document.createElement('div');
      m.id = 'xyGlobalDone';
      m.style.cssText = 'position:fixed;right:22px;bottom:22px;z-index:2147483000;max-width:330px;' +
        'background:linear-gradient(150deg,#221c38,#171426);color:#efeaf8;border:1px solid rgba(228,200,116,.45);' +
        'border-radius:14px;padding:16px 18px;box-shadow:0 16px 44px rgba(0,0,0,.5);font-family:inherit';
      var title = demoMode ? '小云演示模块做好了' : '小云把模块做好啦';
      m.innerHTML = '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">' +
        '<span style="font-size:24px">✅</span><b style="font-size:14px">' + title + '</b></div>' +
        '<div style="font-size:12.5px;color:#c9c2e8;line-height:1.6;margin-bottom:12px">「' +
        String(name).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) +
        '」已生成完成，去造物工坊查看 / 装进大厅。</div>' +
        '<div style="display:flex;gap:8px"><button id="xyGDBtn" style="cursor:pointer;border:1px solid #e4c874;background:#e4c874;color:#1a1530;font-weight:700;border-radius:8px;padding:7px 13px;font-size:12.5px">去造物工坊收</button>' +
        '<button id="xyGDX" style="cursor:pointer;border:1px solid rgba(233,223,196,.35);background:transparent;color:#9a94c0;border-radius:8px;padding:7px 13px;font-size:12.5px">收起</button></div>';
      document.body.appendChild(m);
      function close() { if (m.parentNode) m.parentNode.removeChild(m); }
      var b = document.getElementById('xyGDBtn');
      if (b) b.onclick = function () {
        close();
        try { window.XYDev.open(); } catch (e) {}
        var mb = document.getElementById('xyDoneMount');
        if (mb) mb.click();
      };
      var x = document.getElementById('xyGDX'); if (x) x.onclick = close;
      clearTimeout(globalDoneToast._t);
      globalDoneToast._t = setTimeout(close, 20000);
    } catch (e) { console.warn('[swallowed] xiaoyun-buddy', e); }
  }
  /* 跨页监听：同源其它页写入 status=done 时，本页弹提醒（排除发起页自己重复弹） */
  try {
    window.addEventListener('storage', function (e) {
      if (e.key !== TASK_KEY || !e.newValue) return;
      var t; try { t = JSON.parse(e.newValue); } catch (err) { return; }
      if (t && t.status === 'done') globalDoneToast(t.name, t.demoMode);
    });
  } catch (e) { console.warn('[swallowed] xiaoyun-buddy', e); }

  var ov = el('div', 'xy-dev'); var box = el('div', 'xy-dev-box');
  ov.appendChild(box); document.body.appendChild(ov);
  var DEV = { html: '', wish: '', fix: 0, api: null, busy: false, st: null, varifr: null, ptitle: null, prev: null, tt: null, progressTimer: null };
  var CAP = '<script>window.addEventListener("error",function(e){try{parent.postMessage({xyerr:(e.message||"script error")+(e.lineno?" @line "+e.lineno:"")},"*")}catch(_){console.warn("[swallowed] xiaoyun-buddy",_)}},true)<\/script>';
  function mountHTML(html) {
    DEV.html = html;
    if (!DEV.varifr) return;
    var wrapped = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + CAP; }) : CAP + html;
    DEV.varifr.srcdoc = wrapped;
  }
  function handleErr(msg) {
    var st = DEV.st;
    if (!st || !DEV.html || DEV.busy) return;
    if (DEV.fix < 2 && DEV.api && DEV.api.key && DEV.api.base) {
      DEV.fix++; DEV.busy = true;
      st.className = 'status'; st.textContent = '⚠ 自检出运行错误，小云正在自修复（第 ' + DEV.fix + '/2 轮）…';
      gfetch(DEV.api.base.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + DEV.api.key },
        body: JSON.stringify({ model: DEV.api.model, temperature: 0.4, messages: [
          { role: 'system', content: SYS },
          { role: 'user', content: DEV.wish },
          { role: 'assistant', content: DEV.html },
          { role: 'user', content: '该模块运行时发生错误：' + msg + '。请修复并重新输出完整可运行的HTML（仍然只输出代码本身，不要解释）。' }
        ] })
      }).then(function (r) { return r.json(); }).then(function (j) {
        DEV.busy = false;
        var html = j.choices && j.choices[0] && j.choices[0].message.content.replace(/^```[a-z]*\n?|```\n?$/g, '');
        if (html) { mountHTML(html); st.textContent = '🔧 修复完成，重新自检中…'; }
        else throw new Error('empty');
      }).catch(function () { DEV.busy = false; st.className = 'status err'; st.textContent = '修复请求未成功——错误详情已显示在预览中，可调整需求重新生成。'; });
    } else {
      st.className = 'status err';
      st.textContent = '⚠ 模块运行报错：' + String(msg).slice(0, 70) + '（接入 API 后小云可自动修复）';
    }
  }
  window.addEventListener('message', function (ev) { if (ev && ev.data && ev.data.xyerr) handleErr(ev.data.xyerr); });

  function build() {
    var c = cfg();
    box.innerHTML = '';
    var h = el('h3', null, '🛠 造物工坊 <small style="font-weight:400;color:#9a94c0">— 小云 · 独立开发模式</small><span class="x" title="关闭">×</span>');
    h.querySelector('.x').onclick = close;
    box.appendChild(h);
    box.appendChild(el('div', 'sub', '说出你想要的新模块 · 小云接入大模型 API 后独立完成开发'));

    var f1 = el('fieldset'); f1.appendChild(el('legend', null, '① 大模型接入'));
    var r1 = el('div', 'row'); var sel = el('select');
    PRESETS.forEach(function (p, i) { var o = el('option', null, p.n); o.value = i; sel.appendChild(o); });
    r1.appendChild(sel);
    f1.appendChild(r1);
    var r2 = el('div', 'row');
    var inU = el('input'); inU.placeholder = 'API 地址 (base url)'; inU.value = c.u || PRESETS[0].u;
    var inM = el('input'); inM.placeholder = '模型名'; inM.value = c.m || PRESETS[0].m;
    var inK = el('input'); inK.placeholder = 'API Key（仅存本机浏览器）'; inK.type = 'password'; inK.value = c.k || '';
    r2.appendChild(inU); r2.appendChild(inM);
    f1.appendChild(r2); f1.appendChild(el('div', 'row')).appendChild(inK);
    sel.onchange = function () { var p = PRESETS[sel.value]; if (p.u) { inU.value = p.u; inM.value = p.m; } };
    box.appendChild(f1);

    var f2 = el('fieldset'); f2.appendChild(el('legend', null, '② 想要什么模块？'));
    var ta = el('textarea'); ta.placeholder = '例：加一个「每日签到」模块，签到领灵感积分，有连续签到日历…';
    f2.appendChild(ta);
    var chips = el('div', 'chips');
    var DEFAULT_CHIPS = ['每日签到日历','专注写作番茄钟','随机世界骰子','灵感碎片收集罐','角色关系图谱','打字机小游戏'];
    var CHIPS_KEY = 'xy_custom_chips';
    function customChips(){ try{ var a=JSON.parse(localStorage.getItem(CHIPS_KEY)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
    function saveCustomChips(a){ try{ localStorage.setItem(CHIPS_KEY,JSON.stringify(a.slice(0,30))); }catch(e){console.warn("[swallowed] xiaoyun-buddy",e)} }
    function renderChips(){
      chips.innerHTML='';
      DEFAULT_CHIPS.concat(customChips()).forEach(function (s) {
        var cp = el('span', 'chip', s);
        cp.onclick = function () { ta.value = '加一个「' + s + '」模块，要求界面精致、交互完整、贴合云境世界观。'; };
        var isCustom = customChips().indexOf(s)>=0;
        if(isCustom){ cp.title='点一下填入；长按/双击删除'; cp.ondblclick=function(){ saveCustomChips(customChips().filter(function(x){return x!==s;})); renderChips(); }; }
        chips.appendChild(cp);
      });
      var add=el('span','chip','＋ 自定义');
      add.style.opacity='.7'; add.title='添加你常用的需求芯片';
      add.onclick=function(){
        var v=window.prompt('添加一个常用需求芯片（最多30个，双击芯片可删除）：','');
        if(v&&v.trim()){ var a=customChips(); if(a.indexOf(v.trim())<0){a.push(v.trim());saveCustomChips(a);renderChips();} }
      };
      chips.appendChild(add);
    }
    renderChips();
    f2.appendChild(chips);
    var go = el('button', 'go', '⚡ 让小云开工');
    f2.appendChild(go);
    var st = el('div', 'status');
    f2.appendChild(st);
    box.appendChild(f2);

    var prev = el('div', 'prev');
    var pbar = el('div', 'bar');
    var ptitle = el('b', null, '模块预览');
    var bMount = el('button', 'pbtn', '装进大厅');
    var bDisk = el('button', 'pbtn', '导出到文件夹');
    var bOpen = el('button', 'pbtn', '放大预览');
    pbar.appendChild(ptitle); pbar.appendChild(bMount); pbar.appendChild(bDisk); pbar.appendChild(bOpen);
    DEV.varifr = el('iframe');
    prev.appendChild(pbar); prev.appendChild(DEV.varifr);
    box.appendChild(prev);

    var f3 = el('fieldset'); f3.appendChild(el('legend', null, '③ 已装模块'));
    var ul = el('ul', 'installed');
    function renderList() {
      ul.innerHTML = '';
      var ms = mods();
      /* v7.6.7 #46：空态文案此前紧贴上一区块（模块预览），视觉挤；加留白并弱化句尾 */
      if (!ms.length) ul.appendChild(el('li', null, '<span style="color:#8a84b0;display:block;padding:10px 4px 2px;">还没有装上模块——点上方「⚡ 让小云开工」造第一个吧。</span>'));
      ms.forEach(function (m, i) {
        var li = el('li');
        li.appendChild(el('b', null, m.name));
        var b1 = el('button', 'pbtn', '运行'); b1.onclick = function () { run(m); };
        var b2 = el('button', 'pbtn', '移除'); b2.onclick = function () { var a = mods(); a.splice(i, 1); saveMods(a); renderList(); };
        li.appendChild(b1); li.appendChild(b2);
        ul.appendChild(li);
      });
    }
    renderList();
    f3.appendChild(ul);
    box.appendChild(f3);
    /* v7.6.2 措辞精简：长段隐私说明压成玩家读得进去的短句，保留「本机运行、不上传」要点 */
    box.appendChild(el('div', 'hint', '·「装进大厅」：存进你的模块库，随时运行，刷新不丢。<br>·「导出到文件夹」：想要文件就导出到自己选的文件夹，不导出也能用。<br>·「放大预览」：大屏看效果。<br>🔒 模块只在你本机运行，不上传、不外传；唯一的外发是把需求发给你自己配置的 AI。'));

    var lastHTML = '', lastName = '';

    go.onclick = function () {
      var wish = ta.value.trim();
      if (!wish) {
        st.className = 'status err'; st.textContent = '先说说你想要什么模块～';
        if (window.showToast) window.showToast('先写下你想要的小工具，再让小云开工', 'info');
        return;
      }
      /* v7.7.0 后台化：点开工不再锁死界面（去掉 go.disabled=true），玩家可继续游玩；
         LLM 在后台生成，完成时弹醒目弹窗提醒（notifyDone）。用 DEV.busy 防重复点，
         整页不被锁死——玩家点了可去创作室继续玩，做好了小云弹窗叫你回来收。 */
      if (DEV.busy) { if (window.showToast) window.showToast('小云还在后台做一个，做好会弹窗提醒你', 'info'); return; }
      DEV.busy = true;
      saveCfg({ u: inU.value.trim(), m: inM.value.trim(), k: inK.value.trim() });
      var t0 = Date.now();
      taskNew(wish, '新模块', false);
      /* 动态进度：每 1s 更新耗时 + 阶段轮播，让玩家看到真实在推进，不再是一行静态字 */
      var STAGES = ['分析需求', '设计界面结构', '编写 HTML / CSS', '编写交互逻辑', '自检与优化'];
      var si = 0;
      function paintProgress() {
        var sec = Math.floor((Date.now() - t0) / 1000);
        var stage = STAGES[si % STAGES.length];
        st.className = 'status';
        st.innerHTML = '⚡ 小云后台开发中 · 第 ' + (si + 1) + '/' + STAGES.length + ' 步「' + stage + '」· 已用时 ' + sec + 's' +
          '<div style="height:4px;background:rgba(255,255,255,.1);border-radius:3px;margin-top:7px;overflow:hidden">' +
          '<div style="height:100%;width:' + Math.min(95, (si + 1) / STAGES.length * 100) + '%;background:linear-gradient(90deg,#7e8cff,#b78cff);transition:width .4s"></div></div>' +
          '<span style="font-size:11px;opacity:.75">可放心离开——做好后任意页面都会弹提醒 · <a href="studio.html" style="color:#b9c0ff">先去创作室玩 →</a></span>';
      }
      paintProgress();
      clearInterval(DEV.progressTimer);
      DEV.progressTimer = setInterval(function () { si++; paintProgress(); }, 3500);
      var key = inK.value.trim(), base = inU.value.trim(), model = inM.value.trim();
      curAPI = (key && base) ? { key: key, base: base, model: model } : null;
      if (key && base) {
        gfetch(base.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
          body: JSON.stringify({ model: model, messages: [{ role: 'system', content: SYS }, { role: 'user', content: wish }], temperature: 0.7 })
        }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error && j.error.message || ('HTTP ' + r.status)); return j; }); })
          .then(function (j) {
            var html = j.choices[0].message.content.replace(/^```[a-z]*\n?|```\n?$/g, '');
            done(html, wish, false);
          })
          .catch(function (e) { st.className = 'status err'; st.textContent = 'API 调用失败：' + e.message + '（已改用内置模板生成演示模块）'; done(demo(wish), wish, true); });
      } else {
        /* v7.6.2：未配置模型 Key 时此前只有一句笼统的「正在开发中」，玩家以为按钮没反应。
           明确告知将走内置模板，并稍作停留让提示可读，再生成演示模块。 */
        st.className = 'status';
        st.textContent = '未配置模型 Key，将用内置模板生成演示模块…（填上方 API 地址与 Key 可按任意需求独立开发）';
        setTimeout(function () { done(demo(wish), wish, true); }, 1200);
      }
    };
    function done(html, wish, demoMode) {
      lastHTML = html; lastName = (wish.match(/[「"]([^」"]{2,12})[」"]/) || [])[1]
        || wish.replace(/^(加一个|做一个|添加)?[「"?]?([^\s，。,「」"]{2,10})[」"?]?.*$/, '$2')
        || ('模块' + Date.now() % 1000);
      DEV.wish = wish; DEV.api = curAPI; DEV.fix = 0; DEV.busy = false;
      clearInterval(DEV.progressTimer); DEV.progressTimer = null;
      go.disabled = false;
      /* v7.7.0：写完成状态触发跨页提醒——玩家若在创作室等，那边也会收到通知 */
      taskDone(lastName, demoMode);
      st.className = 'status';
      st.textContent = demoMode ? '✅ 演示模块已生成——自检中…' : '✅ 开发完成——自检中…';
      ptitle.textContent = '模块预览 · ' + lastName;
      mountHTML(html);
      prev.classList.add('on');
      clearTimeout(DEV.tt);
      DEV.tt = setTimeout(function () {
        if (DEV.html === html && !DEV.busy && st.className === 'status') {
          st.textContent = demoMode ? '✅ 做好了（内置模板演示）——接入 AI 后就能按你的想法自由创作' : '✅ 做好了，运行正常——可以装进大厅或导出保存';
        }
      }, 2200);
      /* v7.7.0 后台化收尾：生成完成 → 弹醒目提醒弹窗（玩家可能在别处游玩，做完了主动叫回来收） */
      notifyDone(lastName, demoMode);
    }
    /* v7.7.0 · 后台生成完成弹窗：不锁界面，做好后主动提醒玩家来收模块。
       玩家点开工后可去创作室继续玩，完成时此弹窗弹出（含"查看/装进大厅"入口），
       12 秒不处理自动收起，不打断游玩。 */
    function notifyDone(name, demoMode) {
      function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
      var old = document.getElementById('xyDoneModal');
      if (old) { old.parentNode.removeChild(old); }
      var m = document.createElement('div');
      m.id = 'xyDoneModal';
      m.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(10,8,20,.42);display:flex;align-items:flex-end;justify-content:center;padding:24px;box-sizing:border-box';
      var card = el('div', null,
        '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">' +
          '<span style="font-size:30px">✅</span>' +
          '<b style="font-size:16px;color:#efeaf8">' + (demoMode ? '小云演示模块做好了' : '小云把模块做好啦') + '：「' + escHtml(name) + '」</b>' +
        '</div>' +
        '<div style="font-size:13px;color:#c9c2e8;margin-bottom:14px;line-height:1.6">' +
          (demoMode ? '这是内置演示（未填模型 Key）。填上你自己的 API 就能按你的想法真生成。' : '已调你配的模型生成，可装进大厅随时运行，或导出到文件夹。') +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button id="xyDoneView" style="cursor:pointer;border:1px solid var(--gold,#e4c874);background:var(--gold,#e4c874);color:#1a1530;font-weight:700;border-radius:9px;padding:8px 16px">查看模块</button>' +
          '<button id="xyDoneMount" style="cursor:pointer;border:1px solid rgba(233,223,196,.5);background:transparent;color:#e9dfc4;border-radius:9px;padding:8px 16px">装进大厅</button>' +
          '<button id="xyDoneClose" style="cursor:pointer;border:1px solid rgba(233,223,196,.3);background:transparent;color:#9a94c0;border-radius:9px;padding:8px 16px">收起</button>' +
        '</div>');
      m.appendChild(card);
      document.body.appendChild(m);
      function close() { if (document.getElementById('xyDoneModal')) document.getElementById('xyDoneModal').remove(); }
      function goView() {
        /* 定位到模块预览区(作用域内的 prev, class='prev') */
        if (prev && prev.scrollIntoView) prev.scrollIntoView({ behavior: 'smooth', block: 'center' });
        close();
      }
      document.getElementById('xyDoneView').onclick = goView;
      document.getElementById('xyDoneMount').onclick = function () { bMount.onclick(); goView(); };
      document.getElementById('xyDoneClose').onclick = close;
      m.onclick = function (e) { if (e.target === m) close(); };
      clearTimeout(DEV.modalT);
      DEV.modalT = setTimeout(close, 12000);
    }
    bMount.onclick = function () {
      if (!DEV.html) return;
      var a = mods(); a.unshift({ name: lastName, html: DEV.html, at: Date.now() }); saveMods(a);
      renderList(); st.textContent = '✅「' + lastName + '」已装进大厅模块库';
    };
    bOpen.onclick = function () { if (DEV.html) run({ name: lastName, html: DEV.html }); };
    bDisk.onclick = function () {
      if (!DEV.html) return;
      if (!window.showDirectoryPicker) { st.className = 'status err'; st.textContent = '当前浏览器不支持导出到文件夹（需 Chrome/Edge 桌面版）。可以改用「装进大厅」，一样随时能用。'; return; }
      window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dir) {
        return dir.getDirectoryHandle('modules', { create: true }).then(function (md) {
          var fname = 'xy-' + Date.now().toString(36) + '.html';
          return md.getFileHandle(fname, { create: true }).then(function (fh) {
            return fh.createWritable().then(function (w) { w.write(DEV.html); return w.close(); }).then(function () {
              return md.getFileHandle('registry.json', { create: true }).then(function (rh) {
                return rh.createWritable().then(function (w2) {
                  return w2.write(JSON.stringify({ modules: [{ file: 'modules/' + fname, name: lastName }] }, null, 2)).then(function () { return w2.close(); });
                });
              }).then(function () { st.textContent = '✅ 已导出到文件夹：modules/' + fname + ' + registry.json'; });
            });
          });
        });
      }).catch(function (e) { if (e.name !== 'AbortError') { st.className = 'status err'; st.textContent = '写入失败：' + e.message; } });
    };
  }
  function run(m) {
    var r = el('div', 'xy-dev on'); r.style.zIndex = 9999;
    var b = el('div', 'xy-dev-box'); b.style.padding = '0'; b.style.overflow = 'hidden'; b.style.height = '82vh'; b.style.display = 'flex'; b.style.flexDirection = 'column';
    var bar = el('div', 'bar'); bar.style.cssText = 'padding:12px 16px;display:flex;gap:10px;align-items:center';
    bar.appendChild(el('b', null, '🧩 ' + m.name));
    var x = el('span', 'pbtn', '关闭'); x.style.marginLeft = 'auto'; x.onclick = function () { r.remove(); };
    bar.appendChild(x);
    var fr = el('iframe'); fr.srcdoc = m.html; fr.style.cssText = 'flex:1;border:none;width:100%;background:#fff';
    b.appendChild(bar); b.appendChild(fr); r.appendChild(b); document.body.appendChild(r);
  }
  function demo(wish) {
    var name = (wish.match(/[「"]([^」"]{2,12})[」"]/) || [])[1]
      || (wish.match(/^(?:加一个|做一个|添加)?([^\s，。,"「」]{2,10})/) || [])[1] || '新模块';
    var feats = /签到|日历/.test(wish) ? ['连续签到日历','每日灵感积分','补签卡'] : /钟|专注/.test(wish) ? ['25 分钟专注','番茄统计','白噪音开关'] : /骰|随机/.test(wish) ? ['廿八界随机漫游','命运三连抽','结果回溯'] : ['条目收集','标签归类','灵感回顾'];
    var li = feats.map(function (f) { return '<li>✦ ' + f + '</li>'; }).join('');
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'
      + '*{margin:0;padding:0;box-sizing:border-box}body{font-family:"Noto Sans SC",sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;'
      + 'background:linear-gradient(160deg,#eef1ff,#fdeef6);color:#33304a;padding:28px}'
      + '.c{max-width:420px;width:100%;background:#fff;border-radius:20px;padding:28px;box-shadow:0 18px 44px rgba(90,80,180,.18)}'
      + 'h1{font-size:22px;letter-spacing:.05em}h1 i{font-style:normal;color:#8a7bf0}'
      + 'ul{list-style:none;margin:18px 0}li{padding:11px 0;border-bottom:1px dashed #e4e0f4;font-size:14.5px}'
      + '.b{width:100%;border:none;border-radius:12px;padding:13px;font-size:15px;font-weight:700;color:#fff;cursor:pointer;'
      + 'background:linear-gradient(120deg,#7e8cff,#b78cff)}</style></head><body><div class="c">'
      + '<h1>🧩 ' + name + ' <i>· 小云演示版</i></h1>'
      + '<p style="font-size:12px;color:#9a94b8;margin-top:6px">需求：' + wish.slice(0, 60) + '</p>'
      + '<ul>' + li + '</ul>'
      + '<button class="b" onclick="this.textContent=\'✅ 已记录（演示交互）\'">开始使用</button>'
      + '<p style="font-size:11px;color:#b0aac8;margin-top:14px;line-height:1.7">内置模板演示 —— 接入大模型 API 后，小云将按完整需求独立编写真正可用的模块代码。</p>'
      + '</div></body></html>';
  }
  function open() { build(); ov.classList.add('on'); }
  function close() { ov.classList.remove('on'); }
  ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
  window.XYDev = { open: open, close: close };
})();
