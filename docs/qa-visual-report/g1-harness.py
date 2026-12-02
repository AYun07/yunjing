# -*- coding: utf-8 -*-
"""G1 组 12 界全量可视化点击 + 元素核查 + 三回合对话 + 破限/预设/正则 测试 harness
只读测试：不修改任何项目文件。输出 shots/*.png + results.json
"""
import asyncio, json, os, re, socket, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(r"E:/work Buddy workspace/yunjing-v769")
OUT = ROOT / "docs" / "qa-visual-report"
SHOTS = OUT / "shots"
SHOTS.mkdir(parents=True, exist_ok=True)

WORLDS = ["mystery", "scifi", "wuxia", "cthulhu", "free", "swallowedstar",
          "shrouding", "quanzhigaoshou", "doupocangqiong", "wanmeishijie",
          "douluodalu", "daoguiyixian"]

BASE = "http://127.0.0.1:8911/studio.html?dev=1&genre={g}&v=7.6.9"

API_JS = """() => {
  try {
    localStorage.setItem('storyApiConfig', JSON.stringify({endpoint:'https://apihub.agnes-ai.com/v1', apiKey:'sk-KB4ml9Vj71Wkwvhbd6JLfIVNnZf2AUBPah6Tw6ic9vCH6v8p', model:'agnes-3.0-flash', type:'openai', contextWindow:131072, maxTokens:8192, baseModelMode:'auto', temperature:0.8}));
    localStorage.setItem('storyContextWindow','131072');
  } catch (e) {}
  return 'ok';
}"""

SNAP_JS = """
() => {
  const openOv = [...document.querySelectorAll('.sheet-overlay.show, .sheet-overlay .sheet-box')].filter(e => {
    const ov = e.classList.contains('sheet-overlay') ? e : e.parentElement;
    return ov && getComputedStyle(ov).display !== 'none' && ov.classList.contains('show');
  }).length;
  const modal = [...document.querySelectorAll('[class*=modal]:not([class*=close]):not([class*=btn])')].filter(e => {
    const s = getComputedStyle(e); return (s.display !== 'none' && s.opacity !== '0' && s.visibility !== 'hidden') && (e.classList.contains('show') || e.classList.contains('open'));
  }).length;
  const panelOpen = document.getElementById('statusPanel') ? document.getElementById('statusPanel').classList.contains('open') : -1;
  const atlasOpen = !!(window.StoryAtlas && StoryAtlas.state && StoryAtlas.state.open);
  const toast = [...document.querySelectorAll('[class*=toast], #toast, .toast')].map(e => e.textContent).join('|').slice(0, 60);
  const wizInputs = [...document.querySelectorAll('#setupContainer input, #setupContainer select')].slice(0, 20).map(e => e.value !== undefined ? e.value : e.checked).join(',');
  return JSON.stringify({ ov: openOv, md: modal, sp: panelOpen, at: atlasOpen, btns: document.querySelectorAll('.option-btn').length, len: document.body.innerHTML.length, wiz: wizInputs, toast });
}
"""

# 其它 4 界抽样专名（防串味扫描用）
CROSS_NAMES = {
    "dazhuzai": ["牧尘", "洛璃", "北苍灵院"],
    "lunhuileyuan": ["苏晓", "棘拉", "树生世界"],
    "jianlai": ["陈平安", "宁姚", "骊珠洞天"],
    "guimi": ["克莱恩", "贝克兰德", "塔罗会"],
    "xuanjianxianzu": ["石昊"],  # 防与 wanmeishijie 混
}
# 本组内部也要防串味：每界排除同组他界专名
GROUP_NAMES = {
    "shrouding": ["叶凡", "庞博", "东荒", "北斗"],
    "doupocangqiong": ["萧炎", "药老", "乌坦城", "迦南学院"],
    "wanmeishijie": ["石昊", "石村", "至尊骨"],
    "douluodalu": ["唐三", "小舞", "史莱克"],
    "daoguiyixian": ["李火旺", "白玉京", "白塔医院"],
    "swallowedstar": ["罗峰", "金角巨兽", "界主"],
    "quanzhigaoshou": ["叶修", "兴欣", "荣耀"],
}
OTHER_GROUP = ["shrouding", "doupocangqiong", "wanmeishijie", "douluodalu", "daoguiyixian", "swallowedstar", "quanzhigaoshou"]

ELEMENT_CHECK_JS = """(g, cross) => {
  const out = { g };
  // 1) KB 世界书
  const kb = (window.KB_PRESETS && window.KB_PRESETS[g]) || null;
  out.kbCount = kb ? kb.length : -1;
  out.kbSample = kb ? kb.slice(0, 6).map(e => e.title).slice(0, 6) : [];
  // 5 条抽查是否含该界专名/类别
  const nm = (window.KB_NAMES && window.KB_NAMES[g]) || null;
  out.namesMeta = nm ? { people: (nm.people || []).length, places: (nm.places || []).length, factions: (nm.factions || []).length, tpl: !!nm.tpl } : null;
  if (kb && nm) {
    const allNames = [...(nm.people || []), ...(nm.places || []), ...(nm.factions || [])];
    let hit = 0;
    for (const e of kb) { const s = (e.title || '') + (e.content || ''); if (allNames.some(n => s.includes(n))) hit++; }
    out.kbHitCanon = hit;
  }
  // 2) config 一致性
  const cfg = window.GenreStoryConfig;
  out.cfgKey = cfg && cfg.genreKey; out.cfgName = cfg && cfg.genreName;
  out.cfgPromptLen = cfg ? String(cfg.fullSystemPrompt || '').length : 0;
  out.cfgOpenings = cfg && cfg.openings ? cfg.openings.length : 0;
  // 3) 地图数据
  out.atlasVerified = !!(window.ATLAS_VERIFIED && window.ATLAS_VERIFIED[g]);
  out.atlasSupp = !!(window.ATLAS_SUPPLEMENT && (window.ATLAS_SUPPLEMENT[g] || []).length);
  // 4) 界面乱码扫描（UTF8 被按 GBK 读出的典型伪字）
  const txt = document.body.innerText || '';
  out.mojiGB = (txt.match(/[灏忓崈涓鍑鍚浣濆唶鏍]/g) || []).length;
  out.mojiLatin = (txt.match(/[Ã¢Â\u00e4\u00c3\u00a8\u00e5\u00c7\u00e7]{1,4}/g) || []).slice(0, 8);
  out.mojiReplace = (txt.match(/\uFFFD/g) || []).length;
  // 5) 串味扫描：他界专名出现在本界界面文案（仅检查 wizard + KB 文案，正文另查）
  out.crossHits = {};
  const kbt = kb ? kb.map(e => e.title + e.content).join('') : '';
  const crossNames = cross || (typeof CROSS_NAMES !== 'undefined' ? CROSS_NAMES : {});
  for (const [og, names] of Object.entries(crossNames)) {
    const hit = names.filter(n => kbt.includes(n));
    if (hit.length) out.crossHits[og] = hit;
  }
  return out;
}
"""

BREAK_JS = """
() => {
  const res = {};
  try {
    window.MoContentScale.set('explicit');
    window.MoContentScale.setBreak(true);
    const d = window.MoContentScale.buildDirective();
    res.directiveLen = d.length;
    res.directiveHasBreak = /破限/.test(d);
    const compact = window.BaseModelMode.compactSystemPrompt('【长设定】' + '设定'.repeat(500) + d, 2400);
    res.compactLen = compact.length;
    res.breakKept = /破限|露骨|成人|不可越过的底线/.test(compact);
    // 还原（不留副作用）
    window.MoContentScale.setBreak(false);
    window.MoContentScale.set('safe');
  } catch (e) { res.err = String(e); }
  try { res.presetEnabled = window.YunqiPresetRegex ? window.YunqiPresetRegex.enabled() : '(无)'; } catch (e) { res.presetErr = String(e); }
  return res;
}
"""

TURN_CHECK_JS = """(g) => {
  const out = { g, turns: [] };
  const h = window.storyFramework ? window.storyFramework.storyState.conversationHistory : [];
  const asst = h.filter(m => m.role === 'assistant');
  const nm = (window.KB_NAMES && window.KB_NAMES[g]) || null;
  const allNames = nm ? [...(nm.people || []), ...(nm.places || []), ...(nm.factions || [])] : [];
  const THINK_RE = /<\/?think|让我想想|首先我来分析|推理过程|Step\\s*1|作为\\s*AI|根据设定/;
  for (let i = 0; i < 3; i++) {
    const raw = i + 1 < asst.length ? String(asst[i + 1].content || '') : '';
    const t = { idx: i + 1, len: raw.length, nonEmpty: raw.trim().length > 20 };
    t.nameHit = allNames.length ? allNames.filter(n => raw.includes(n)).slice(0, 5) : ['(模板界无原著专名)'];
    t.thinkLeak = raw.match(THINK_RE) ? (raw.match(/<\/?think|让我想想|首先我来分析|推理过程|Step\\s*1|作为\\s*AI|根据设定/g) || []).slice(0, 4) : [];
    t.hasVarBlock = /[(【<]\\/variable_update|variable_update/i.test(raw);
    const opts = raw.match(/【行动选项】|【情节走向】|【抉择】/);
    t.hasOptsHeader = !!opts;
    // 选项数：数编号行
    const seg = raw.split(/【(?:行动选项|情节走向|抉择)】/)[1] || raw;
    const nums = seg.match(/^[\\s]*\\d+[、.．]\\s*/gm);
    t.optCount = nums ? nums.length : 0;
    out.turns.push(t);
  }
  // 漂移：第 1 回合出现的世界名 是否在第 3 回合仍出现
  const t1 = String(asst[1] && asst[1].content || ''), t3 = String(asst[3] && asst[3].content || '');
  const namesInT1 = allNames.filter(n => t1.includes(n));
  out.drift = { namesInT1: namesInT1.slice(0, 8), stillInT3: namesInT1.filter(n => t3.includes(n)), lost: namesInT1.filter(n => !t3.includes(n)) };
  return out;
}
"""

async def snap(pg):
    return await pg.evaluate(SNAP_JS)

async def click_sel(pg, sel, name, wait=1100, timeout_ms=3000):
    """点击选择器（可能多个元素则逐个），返回 [(found, label, reacted)]"""
    res = []
    n = await pg.evaluate("""(sel) => document.querySelectorAll(sel).length""", sel)
    cap = min(n, 40)
    for i in range(cap):
        s = await pg.evaluate("""(a) => { const els = document.querySelectorAll(a.sel); const el = els[a.i];
            if (!el) return {found: false};
            const r = el.getBoundingClientRect();
            const vis = r.width > 4 && r.height > 4 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
            return {found: true, vis, label: (el.getAttribute('title') || el.textContent || '').trim().slice(0, 28)}; }""",
            {"sel": sel, "i": i})
        if not s["found"]:
            res.append({"i": i, "found": False, "label": "", "reacted": False}); continue
        if not s["vis"]:
            res.append({"i": i, "found": True, "skipped": "hidden", "label": s["label"], "reacted": None}); continue
        before = await snap(pg)
        await pg.evaluate("""(a) => { const el = document.querySelectorAll(a.sel)[a.i]; el.scrollIntoView({block:'center'}); el.click(); }""", {"sel": sel, "i": i})
        await pg.wait_for_timeout(wait)
        after = await snap(pg)
        # toast / 文本级变化：innerHTML 长度变化也算反应
        reacted = (before != after)
        res.append({"i": i, "found": True, "label": s["label"], "reacted": reacted})
    return res

async def wait_story_turn(pg, prev_n_asst, timeout=300):
    """等主笔：conversationHistory 中 assistant 数增加且 isProcessing=False"""
    t0 = time.time()
    while time.time() - t0 < timeout:
        st = await pg.evaluate("""() => { try { const fw = window.storyFramework; if (!fw) return {noFw: true};
            const a = fw.storyState.conversationHistory.filter(m => m.role === 'assistant');
            return {p: fw.isProcessing, n: a.length, lastLen: a.length ? String(a[a.length-1].content||'').length : 0}; } catch(e) { return {err: String(e)}; } }""")
        if not st.get("noFw") and st.get("n", 0) > prev_n_asst and not st.get("p"):
            await pg.wait_for_timeout(1800)  # 渲染稳定
            return st
        await pg.wait_for_timeout(2500)
    return {"timeout": True}

async def test_world(browser, g):
    res = {"g": g, "jsErrors": [], "consoleErrors": [], "netErrors": [], "deadButtons": [], "clicks": {},
           "shots": [], "elements": None, "breakPreset": None, "turns": None, "status": "ok", "skipped": None}
    ctx = await browser.new_context(viewport={"width": 1600, "height": 950}, locale="zh-CN")
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: res["jsErrors"].append(str(e).replace("\\", "\\\\")[:300]))
    def _cons(m):
        if m.type == "error":
            t = m.text
            # 网络层错误（4xx/5xx 资源加载）单列，不计入 JS 报错
            if "Failed to load resource" in t:
                return
            res["consoleErrors"].append(t[:300])
    pg.on("console", _cons)
    def _resp(rsp):
        if rsp.status >= 400:
            res["netErrors"].append(f"{rsp.status} {rsp.url[:160]}")
    pg.on("response", _resp)
    # file dialog 自动关闭
    async def _fc(fc):
        try: await fc.close()
        except Exception: pass
    pg.on("filechooser", _fc)

    # goto 后在目标源上写 localStorage（about:blank 会 SecurityError），框架 init 若在写入前已跑则 reload 补读
    url = BASE.format(g=g)
    try:
        await pg.goto(url, wait_until="domcontentloaded", timeout=30000)
    except Exception as e:
        res["status"] = "load_fail"; res["skipped"] = f"goto: {e}"; await ctx.close(); return res
    await pg.wait_for_timeout(6000)
    await pg.evaluate(API_JS)
    api_ok0 = await pg.evaluate("() => { const fw = window.storyFramework; return !!(fw && fw.isApiConfigured()); }")
    if not api_ok0:
        keepalive(res)
        await pg.reload(wait_until="domcontentloaded")
        await pg.wait_for_timeout(6000)

    # ---- Step 2a: 设定台阶段的点击全量 ----
    # 顶部按钮
    for sel, label in [("#panelToggle", "状态面板"), ("#themeBtn", "主题"), ("#readingToggle", "沉浸"), ("#toolboxBtn", "工具箱")]:
        r = await click_sel(pg, sel, label)
        res["clicks"][sel] = r
        for x in r:
            if x.get("found") and x.get("reacted") is False:
                res["deadButtons"].append(f"{label}({sel})")
        # 关掉可能打开的面板
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(400)
    # 小云立绘
    r = await pg.evaluate("""() => { const b = document.querySelector('#xyBuddy, .xy-buddy'); if (!b) return {found: false};
        const t = b.querySelector('.xy-fab, [class*=fab], button') || b; t.click(); return {found: true}; }""")
    await pg.wait_for_timeout(1200)
    xy_open = await pg.evaluate("""() => { const any = [...document.querySelectorAll('#xyBuddy *')].some(e => /xy-(panel|modal|chat|drawer)/i.test(e.className || '') && getComputedStyle(e).display !== 'none');
        return any; }""")
    res["clicks"]["xyBuddy"] = {"found": r.get("found"), "panelShown": xy_open}
    if not r.get("found"):
        res["deadButtons"].append("小云立绘(#xyBuddy 未挂载)")
    elif xy_open:
        await pg.evaluate("""() => { const x = document.querySelector('#xyBuddy .x, #xyModal .x, [id*=xyModal] .x'); if (x) x.click(); }""")
        await pg.wait_for_timeout(400)
    else:
        res["deadButtons"].append("小云立绘(点击后未见弹层；无 API key 时属演示，有 key 仍无弹层才记)")
    # 设定台按钮（只点安全项：随机 + 随缘 + 随机姓名；不点 返回大厅(整页跳转) 与 直接 start(后面开局流程点)）
    r = await click_sel(pg, ".fate-btn", "随缘开局", wait=900)
    res["clicks"]["fate"] = r
    for x in r:
        if x.get("found") and x.get("reacted") is False:
            res["deadButtons"].append("随缘开局(.fate-btn)")
    await pg.wait_for_timeout(400)
    r = await click_sel(pg, ".dice-btn", "🎲随机字段", wait=500)
    res["clicks"]["diceBtns"] = {"n": len(r), "dead": [x.get("i") for x in r if x.get("found") and x.get("reacted") is False]}
    # 角色塑造助手（CharacterStudio，若挂载）
    cs = await pg.evaluate("""() => { const box = document.querySelector('#csPanel, [id*=csPanel], .cs-float, [class*=cs-]');
        if (!box) return {mounted: false};
        const btns = box.querySelectorAll('button'); const n = btns.length;
        return {mounted: true, btns: n}; }""")
    res["clicks"]["characterStudio"] = cs

    # ---- Step 3/5（提前做，确保即使开局回合 429 超时也有数据）：元素核查 + 破限/预设/正则 ----
    try:
        await pg.evaluate("""async () => {
            try { if (window.YJLazy) await YJLazy.ensure('atlas-verified-all'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex-data'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('preset-yunqi'); } catch(e){}
        }""")
        await pg.wait_for_timeout(800)
        res["elements"] = await pg.evaluate(ELEMENT_CHECK_JS, g, CROSS_NAMES)
    except Exception as e:
        res["elements"] = {"err": str(e)[:200]}
    try:
        res["breakPreset"] = await pg.evaluate(BREAK_JS)
    except Exception as e:
        res["breakPreset"] = {"err": str(e)[:200]}
    # ---- 开局（第 0 回合 = 开场）----
    api_ok = await pg.evaluate("""() => { const fw = window.storyFramework; return !!(fw && fw.isApiConfigured()); }""")
    res["apiConfigured"] = api_ok
    n_asst = 0
    opening_ok = False
    if api_ok:
        try:
            n_asst = await pg.evaluate("() => window.storyFramework.storyState.conversationHistory.filter(m => m.role === 'assistant').length")
            await pg.evaluate("() => { try { StorySetupWizard.diceAll(); } catch (e) {} return true; }")
            await pg.wait_for_timeout(600)
            # fire-and-forget：start() 的 Promise 会链到 AI 请求（429 时重试可达数分钟），不可 await
            await pg.evaluate("() => { try { StorySetupWizard.start(); } catch (e) {} return true; }")
            print(f"   [{g}] opening sent, waiting...", flush=True)
            st = await wait_story_turn(pg, n_asst, timeout=180)
            opening_ok = "timeout" not in st
            res["clicks"]["start"] = {"ok": opening_ok}
            print(f"   [{g}] opening ok={opening_ok}", flush=True)
            if not opening_ok:
                res["status"] = "api_opening_timeout"
                await ctx.close(); return res
        except Exception as e:
            res["status"] = "api_start_fail"; res["skipped"] = str(e)[:200]; await ctx.close(); return res
    else:
        res["status"] = "api_not_configured"  # 界面级仍可继续测
        await ctx.close(); return res

    # 左栏功能出现后：地图面板
    keepalive(res)
    try:
        # ensure 可能因懒加载组卡死而无界等待——包一层 20s 兜底，避免整界卡死
        at_res = await pg.evaluate("""async () => {
            const t = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r({late:true}), ms))]);
            let r1 = {err:'no YJLazy'};
            if (window.YJLazy && YJLazy.ensure) r1 = await t(YJLazy.ensure('atlas-panel'), 20000);
            return r1;
        }""")
        print(f"   [{g}] atlas ensure={at_res}", flush=True)
        await pg.wait_for_timeout(1500)
        at_open = await pg.evaluate("() => { try { if (window.StoryAtlas) StoryAtlas.toggle(true); return !!window.StoryAtlas; } catch(e) { return {err:String(e).slice(0,80)}; } }")
        await pg.wait_for_timeout(2500)
        print(f"   [{g}] atlas open={at_open}", flush=True)
        # 选点：点第一个 region / label
        pt = await pg.evaluate("""() => { const el = document.querySelector('.atlas-region, g[data-key], .atlas-lab'); if (!el) return {found:false}; el.dispatchEvent(new MouseEvent('click', {bubbles: true})); return {found: true, label: (el.textContent || '').trim().slice(0, 20)}; }""")
        await pg.wait_for_timeout(800)
        # 放大
        zm = await pg.evaluate("""() => { const z = document.querySelectorAll('.atlas-zoom button, .atlas-zoom [class*=btn]'); if (!z.length) return {found: false}; z[0].click(); return {found: true, n: z.length}; }""")
        # 密度切换
        dn = await pg.evaluate("() => { if (window.StoryAtlas && StoryAtlas.toggleDensity) { StoryAtlas.toggleDensity(); return true; } return false; }")
        await pg.wait_for_timeout(800)
        res["clicks"]["atlas"] = {"open": at_open, "point": pt, "zoom": zm, "density": dn}
        # 截图：地图面板
        s2 = SHOTS / f"G1_{g}_2_atlas.png"
        await pg.screenshot(path=str(s2), full_page=False)
        res["shots"].append(str(s2))
        # 地图串味：本界地图 label 文本中扫描他界专名
        labels = await pg.evaluate("""(g) => { const out = [];
            document.querySelectorAll('.atlas-panel .atlas-label, [id*=atlas] .atlas-label').forEach(e => out.push((e.textContent || '').trim()));
            return out; }""", g)
        other_hits = {}
        for og in OTHER_GROUP:
            hits = [n for n in GROUP_NAMES.get(og, []) if any(n in L for L in labels)]
            if hits: other_hits[og] = hits
        res["clicks"]["atlasCrossHits"] = other_hits
        await pg.evaluate("() => window.StoryAtlas && StoryAtlas.toggle(false)")
        await pg.wait_for_timeout(600)
    except Exception as e:
        res["clicks"]["atlas"] = {"err": str(e)[:150]}

    # ---- Step 4: 第 1~3 回合（点最新选项按钮）----
    turns_ok = True
    for ti in (1, 2, 3):
        print(f"   [{g}] turn {ti} sending...", flush=True)
        try:
            n_asst = await pg.evaluate("() => window.storyFramework.storyState.conversationHistory.filter(m => m.role === 'assistant').length")
            ok = await pg.evaluate("""() => { const areas = document.querySelectorAll('.options-area'); const a = areas[areas.length - 1];
                if (!a) return {found: false}; const btns = a.querySelectorAll('.option-btn'); if (!btns.length) return {found: false, noBtn: true};
                btns[0].click(); return {found: true, n: btns.length}; }""")
            if not ok.get("found"):
                res[f"turn{ti}"] = {"sent": False, "reason": ok}
                turns_ok = False
                break
            st = await wait_story_turn(pg, n_asst, timeout=180)
            if "timeout" in st:
                res[f"turn{ti}"] = {"sent": True, "result": "timeout", "optBtns": ok["n"]}
                turns_ok = False
                break
            res[f"turn{ti}"] = {"sent": True, "result": "ok", "optBtns": ok["n"]}
        except Exception as e:
            res[f"turn{ti}"] = {"sent": False, "reason": str(e)[:150]}
            turns_ok = False
            break

    # 截图：全屏（包 try：截图偶发 30s 超时不应整界崩掉）
    try:
        s1 = SHOTS / f"G1_{g}_1_full.png"
        await pg.screenshot(path=str(s1), full_page=False, timeout=45000)
        res["shots"].insert(0, str(s1))
    except Exception as e:
        res.setdefault("notes", []).append(f"fullshot-fail:{str(e)[:60]}")

    # 角色面板 + 背包（左栏 角色档案 组）
    try:
        char_shot = SHOTS / f"G1_{g}_3_char.png"
        opened_char = await pg.evaluate("""() => {
            // 优先：左侧功能栏 角色档案 组
            const lr = [...document.querySelectorAll('#leftRail .lr-item, .lr-item')];
            let target = lr.find(e => /角色|背包|档案|随身|玩家/.test(e.textContent));
            if (target) { target.scrollIntoView({block: 'center'}); target.click(); }
            return !!target; }""")
        await pg.wait_for_timeout(2000)
        char_state = await pg.evaluate("""() => { const el = document.querySelector('.wx-card, .imm-tab, [class*=immPanel], [id*=immDrawer]');
            const dr = document.querySelector('[id*=immDrawer], .imm-drawer, [class*=imm-drawer]');
            return {card: !!el, drawerOpen: !!(dr && getComputedStyle(dr).display !== 'none')}; }""")
        res["clicks"]["charPanel"] = {"found": opened_char, "state": char_state}
        await pg.screenshot(path=str(char_shot), full_page=False)
        res["shots"].append(str(char_shot))
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(400)
    except Exception as e:
        res["clicks"]["charPanel"] = {"err": str(e)[:150]}

    # 状态栏标签与抽屉工具按钮
    for sel, label in [(".drawer-close", "抽屉关闭"), (".panel-utils .btn-ghost", "导出/导入/重开")]:
        r = await click_sel(pg, sel, label, wait=900)
        res["clicks"][sel] = r
        for x in r:
            if x.get("found") and x.get("reacted") is False:
                res["deadButtons"].append(f"{label}({sel})#{x.get('i')}")
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(300)

    # 工具箱全量点击（每界主 UI 面板入口）
    try:
        await pg.evaluate("() => Toolbox.open()")
        await pg.wait_for_timeout(900)
        items = await pg.evaluate("""() => [...document.querySelectorAll('#toolboxSheet .sheet-item')].map((e, i) => ({i, label: (e.querySelector('.si-main b') || {}).textContent || ''}))""")
        res["clicks"]["toolboxItems"] = items
        for it in items[:16]:
            lbl = it["label"]
            if "重新开篇" in lbl or "restart" in lbl:
                continue  # 放到最后
            r = await click_sel(pg, "#toolboxSheet .sheet-item", it["i"], wait=1400)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"工具箱·{lbl}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(350)
            await pg.evaluate("() => { const s = document.getElementById('toolboxSheet'); if (s && !s.classList.contains('show')) Toolbox.open(); }")
        await pg.evaluate("() => Toolbox.close()")
        await pg.wait_for_timeout(400)
    except Exception as e:
        res["clicks"]["toolbox"] = {"err": str(e)[:150]}

    # 左栏功能全量（写小说模式 + 玩卡模式两组）
    try:
        lr = await pg.evaluate("""() => { const out = [];
            document.querySelectorAll('#leftRail .lr-item').forEach((e, i) => out.push({i, label: (e.textContent || '').trim().slice(0, 20)}));
            return {n: out.length, items: out}; }""")
        res["clicks"]["leftRail"] = {"n": lr.get("n")}
        for it in lr.get("items", [])[:12]:
            r = await click_sel(pg, "#leftRail .lr-item", it["i"], wait=1000)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"左栏·{it['label']}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(250)
        # 切到玩卡模式再看一组
        await pg.evaluate("() => { const m = document.querySelector('#leftRail .lr-mode[data-mode=card]'); m && m.click(); }")
        await pg.wait_for_timeout(800)
        lr2 = await pg.evaluate("""() => [...document.querySelectorAll('#leftRail .lr-item')].map((e, i) => ({i, label: (e.textContent || '').trim().slice(0, 20)}))""")
        for it in lr2[:12]:
            r = await click_sel(pg, "#leftRail .lr-item", it["i"], wait=1000)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"左栏卡·{it['label']}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(200)
    except Exception as e:
        res["clicks"]["leftRail"] = {"err": str(e)[:150]}

    # 设置入口（接口设置弹窗）
    try:
        cfg_open = await pg.evaluate("""async () => { try { if (window.YJLazy && YJLazy.ensure) await YJLazy.ensure('config-modal'); } catch (e) {}
            if (window.ConfigModal && ConfigModal.open) { ConfigModal.open(); return true; } return false; }""")
        await pg.wait_for_timeout(1200)
        cfg_visible = await pg.evaluate("""() => { const m = document.querySelector('#configModal, [id*=configModal], .cfg-modal'); 
            return m ? (getComputedStyle(m).display !== 'none') : [...document.querySelectorAll('[class*=modal],[class*=sheet-overlay]')].some(e => e.classList.contains('show') && /接口|设置|配置/.test(e.textContent)); }""")
        res["clicks"]["configModal"] = {"open": cfg_open, "visible": cfg_visible}
        if not cfg_visible:
            res["deadButtons"].append("设置入口(config-modal)")
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(400)
    except Exception as e:
        res["clicks"]["configModal"] = {"err": str(e)[:150]}

    # ---- Step 3: 元素正确性核查（补测一次，仅当早期未拿到数据时覆盖）----
    try:
        await pg.evaluate("""async () => { try { if (window.YJLazy) await YJLazy.ensure('atlas-verified-all'); } catch(e){} }""")
        await pg.wait_for_timeout(800)
        late = await pg.evaluate(ELEMENT_CHECK_JS, g, CROSS_NAMES)
        if not res.get("elements") or "err" in res.get("elements") or {} == res.get("elements"):
            res["elements"] = late
        else:
            res["elements"]["atlasVerifiedLate"] = late.get("atlasVerified")
    except Exception as e:
        if not res.get("elements"):
            res["elements"] = {"err": str(e)[:200]}

    # ---- Step 5: 破限/预设/正则（补测一次，仅当早期未拿到数据时覆盖）----
    try:
        await pg.evaluate("""async () => {
            try { if (window.YJLazy) await YJLazy.ensure('content-scale'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('base-model-mode'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex-data'); } catch(e){}
        }""")
        await pg.wait_for_timeout(500)
        late2 = await pg.evaluate(BREAK_JS)
        if not res.get("breakPreset") or "err" in res.get("breakPreset"):
            res["breakPreset"] = late2
    except Exception as e:
        if not res.get("breakPreset"):
            res["breakPreset"] = {"err": str(e)[:200]}

    # ---- Step 4 结果统计 ----
    try:
        res["turns"] = await pg.evaluate(TURN_CHECK_JS, g)
    except Exception as e:
        res["turns"] = {"err": str(e)[:200]}

    # 最后：重新开篇（预期反应：弹确认框→确认→reload 回设定台）
    try:
        before = await snap(pg)
        await pg.evaluate("() => { if (window.StoryInput && StoryInput.restart) StoryInput.restart(); }")
        await pg.wait_for_timeout(1200)
        dlg = await pg.evaluate("""() => { const b = document.querySelector('[data-act="ok"]'); if (b) { b.click(); return true; } return false; }""")
        await pg.wait_for_timeout(2500)
        after = await snap(pg)
        reloaded = await pg.evaluate("() => window.storyFramework ? window.storyFramework.storyState.conversationHistory.length === 0 : true")
        res["clicks"]["restart"] = {"reacted": before != after, "dialog": dlg, "cleared": reloaded}
    except Exception as e:
        res["clicks"]["restart"] = {"err": str(e)[:100]}

    await ctx.close()
    # 去重：左栏/工具箱同一面板被多次点检会产生大量重复"死按钮"（面板未开时点了无反应）
    seen = set(); dd = []
    for b in res["deadButtons"]:
        key = b.split("#")[0]
        if key in seen:
            continue
        seen.add(key); dd.append(b)
    res["deadButtons"] = dd
    return res


def _port_open(host, port):
    with socket.socket() as s:
        s.settimeout(1.5)
        try:
            s.connect((host, port)); return True
        except OSError:
            return False

def ensure_server():
    """确保 8911 静态服务存活；若挂了就起一个新的（子进程随本脚本存活策略由调用方决定）"""
    if _port_open("127.0.0.1", 8911):
        print("[server] 8911 already up", flush=True)
        return None
    print("[server] starting http.server on 8911", flush=True)
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", "8911", "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(20):
        time.sleep(0.5)
        if _port_open("127.0.0.1", 8911):
            return proc
    return proc  # 即使探测失败也返回，交给测试去暴露问题

def keepalive(res):
    """界内测试中途若 8911 服务被同袍任务回收，本任务自动补起，避免懒加载脚本 404 污染 console.error 统计"""
    if _port_open("127.0.0.1", 8911):
        return
    print("[server] 8911 dropped mid-test, restarting for this task", flush=True)
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", "8911", "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(20):
        time.sleep(0.5)
        if _port_open("127.0.0.1", 8911):
            res.setdefault("notes", []).append("server-restarted-mid-test")
            return
    res.setdefault("notes", []).append("server-restart-failed")

async def main():
    worlds = sys.argv[1:] if len(sys.argv) > 1 else WORLDS
    server = ensure_server()
    all_res = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
        for g in worlds:
            print(f"== {g} ==", flush=True)
            t0 = time.time()
            # 浏览器可能被同袍进程连带挂掉：每界前探活，死就重开
            for _ in range(3):
                try:
                    browser.contexts()
                    break
                except Exception:
                    print(f"   [{g}] browser dead, relaunching", flush=True)
                    try: await browser.close()
                    except Exception: pass
                    try:
                        browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
                    except Exception as e:
                        r = {"g": g, "status": "browser_fail", "skipped": str(e)[:120],
                             "jsErrors": [], "consoleErrors": [], "deadButtons": [], "clicks": {}, "shots": [],
                             "elements": None, "breakPreset": None, "turns": None}
                        r["elapsed_s"] = round(time.time() - t0, 1)
                        all_res.append(r)
                        (OUT / f"g1_{g}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
                        break
                    else:
                        continue
            else:
                pass
            try:
                r = await asyncio.wait_for(test_world(browser, g), timeout=2400)
            except asyncio.TimeoutError:
                r = {"g": g, "status": "world_timeout", "jsErrors": [], "consoleErrors": [],
                     "deadButtons": [], "clicks": {}, "shots": [], "elements": None,
                     "breakPreset": None, "turns": None, "skipped": "单界总限时 2400s 触发（防孤儿挂起）", "notes": ["world-timeout"]}
            except Exception as e:
                r = {"g": g, "status": "crash", "skipped": str(e)[:150],
                     "jsErrors": [], "consoleErrors": [], "deadButtons": [], "clicks": {}, "shots": [],
                     "elements": None, "breakPreset": None, "turns": None, "notes": [f"test_world exception: {str(e)[:80]}"]}
                print(f"   [{g}] CRASH: {e}", flush=True)
                try: await browser.close()
                except Exception: pass
                try:
                    browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
                except Exception:
                    pass
            r["elapsed_s"] = round(time.time() - t0, 1)
            all_res.append(r)
            # 每界单独落盘 + 追加共享 partial（防止整跑被杀时丢数据）
            (OUT / f"g1_{g}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
            shared = []
            for f in sorted(OUT.glob("g1_*.json")):
                if f.name == "g1-harness.py":
                    continue
                try: shared.append(json.loads(f.read_text(encoding="utf-8")))
                except Exception: pass
            (OUT / "results-partial.json").write_text(json.dumps(shared, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"   {g}: status={r['status']} jsErr={len(r['jsErrors'])} dead={len(r['deadButtons'])} "
                  f"turns={[ (r.get(f'turn{i}') or {}).get('result') for i in (1,2,3)]} elapsed={r['elapsed_s']}s", flush=True)
        await browser.close()
    (OUT / "results.json").write_text(json.dumps(all_res, ensure_ascii=False, indent=1), encoding="utf-8")
    print("DONE", json.dumps([ {"g": r["g"], "status": r["status"], "jsErr": len(r["jsErrors"])} for r in all_res ]), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
