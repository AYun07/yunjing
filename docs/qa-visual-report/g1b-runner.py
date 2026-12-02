# -*- coding: utf-8 -*-
"""G1 补测运行器（qa-g1b）：复用 g1-harness.py 的全部探针与流程，
新增 3 项协议：① 三回合间 15s 冷却；② 某界 429 连续>5 次→跳过标"限流未测"；③ 单界 660s 总限时。
只读测试，不修改任何项目文件；输出 g1_<g>.json + results-partial.json + shots/。
用法：python g1b-runner.py cthulhu shrouding quanzhigaoshou wanmeishijie douluodalu daoguiyixian
"""
import asyncio, importlib.util, json, time
from pathlib import Path

HERE = Path(__file__).resolve().parent

# ---- 载入 g1-harness.py 作为模块（模块级仅常量与目录创建，安全）----
spec = importlib.util.spec_from_file_location("g1h", HERE / "g1-harness.py")
g1h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g1h)

COOL = 15          # 三回合间冷却（秒）
LIMIT_429 = 5      # 429 连续>5 次→限流跳过
WORLD_TIMEOUT = 660

def n429(res):
    return sum(1 for e in res.get("netErrors", []) if e.startswith("429"))

def _save_partial(res, stage):
    """增量落盘：界内被 660s 限时的话，已完成阶段的数据不丢。"""
    p = g1h.OUT / f"g1b_partial_{res['g']}.json"
    data = dict(res)
    data["stage"] = stage
    p.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

def _load_partial(g):
    p = g1h.OUT / f"g1b_partial_{g}.json"
    if p.exists():
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            d.pop("stage", None)
            return d
        except Exception:
            pass
    return {}

async def test_world(browser, g):
    """与 g1h.test_world 同构（同协议），追加 15s 冷却 + 429 门控。"""
    res = {"g": g, "jsErrors": [], "consoleErrors": [], "netErrors": [], "deadButtons": [], "clicks": {},
           "shots": [], "elements": None, "breakPreset": None, "turns": None, "status": "ok", "skipped": None}
    ctx = await browser.new_context(viewport={"width": 1600, "height": 950}, locale="zh-CN")
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: res["jsErrors"].append(str(e).replace("\\", "\\\\")[:300]))
    def _cons(m):
        if m.type == "error":
            t = m.text
            if "Failed to load resource" in t:
                return
            res["consoleErrors"].append(t[:300])
    pg.on("console", _cons)
    def _resp(rsp):
        if rsp.status >= 400:
            res["netErrors"].append(f"{rsp.status} {rsp.url[:160]}")
    pg.on("response", _resp)
    async def _fc(fc):
        try: await fc.close()
        except Exception: pass
    pg.on("filechooser", _fc)

    url = g1h.BASE.format(g=g)
    try:
        await pg.goto(url, wait_until="domcontentloaded", timeout=30000)
    except Exception as e:
        res["status"] = "load_fail"; res["skipped"] = f"goto: {e}"; await ctx.close(); return res
    await pg.wait_for_timeout(6000)
    await pg.evaluate(g1h.API_JS)
    api_ok0 = await pg.evaluate("() => { const fw = window.storyFramework; return !!(fw && fw.isApiConfigured()); }")
    if not api_ok0:
        g1h.keepalive(res)
        await pg.reload(wait_until="domcontentloaded")
        await pg.wait_for_timeout(6000)

    # ---- Step 2a: 设定台阶段的点击全量 ----
    for sel, label in [("#panelToggle", "状态面板"), ("#themeBtn", "主题"), ("#readingToggle", "沉浸"), ("#toolboxBtn", "工具箱")]:
        r = await g1h.click_sel(pg, sel, label)
        res["clicks"][sel] = r
        for x in r:
            if x.get("found") and x.get("reacted") is False:
                res["deadButtons"].append(f"{label}({sel})")
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(400)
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
    r = await g1h.click_sel(pg, ".fate-btn", "随缘开局", wait=900)
    res["clicks"]["fate"] = r
    for x in r:
        if x.get("found") and x.get("reacted") is False:
            res["deadButtons"].append("随缘开局(.fate-btn)")
    await pg.wait_for_timeout(400)
    r = await g1h.click_sel(pg, ".dice-btn", "🎲随机字段", wait=500)
    res["clicks"]["diceBtns"] = {"n": len(r), "dead": [x.get("i") for x in r if x.get("found") and x.get("reacted") is False]}
    cs = await pg.evaluate("""() => { const box = document.querySelector('#csPanel, [id*=csPanel], .cs-float, [class*=cs-]');
        if (!box) return {mounted: false};
        const btns = box.querySelectorAll('button'); const n = btns.length;
        return {mounted: true, btns: n}; }""")
    res["clicks"]["characterStudio"] = cs

    # ---- 元素核查 + 破限/预设/正则（提前做，确保即使回合 429 超时也有数据）----
    try:
        await pg.evaluate("""async () => {
            try { if (window.YJLazy) await YJLazy.ensure('atlas-verified-all'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex-data'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('preset-yunqi'); } catch(e){}
        }""")
        await pg.wait_for_timeout(800)
        res["elements"] = await pg.evaluate(g1h.ELEMENT_CHECK_JS, g, g1h.CROSS_NAMES)
    except Exception as e:
        res["elements"] = {"err": str(e)[:200]}
    try:
        res["breakPreset"] = await pg.evaluate(g1h.BREAK_JS)
    except Exception as e:
        res["breakPreset"] = {"err": str(e)[:200]}
    _save_partial(res, "elements+break")
    # ---- 开局（第 0 回合）----
    api_ok = await pg.evaluate("""() => { const fw = window.storyFramework; return !!(fw && fw.isApiConfigured()); }""")
    res["apiConfigured"] = api_ok
    n_asst = 0
    opening_ok = False
    if api_ok:
        try:
            n_asst = await pg.evaluate("() => window.storyFramework.storyState.conversationHistory.filter(m => m.role === 'assistant').length")
            await pg.evaluate("() => { try { StorySetupWizard.diceAll(); } catch (e) {} return true; }")
            await pg.wait_for_timeout(600)
            await pg.evaluate("() => { try { StorySetupWizard.start(); } catch (e) {} return true; }")
            print(f"   [{g}] opening sent, waiting...", flush=True)
            st = await g1h.wait_story_turn(pg, n_asst, timeout=180)
            opening_ok = "timeout" not in st
            res["clicks"]["start"] = {"ok": opening_ok}
            print(f"   [{g}] opening ok={opening_ok} 429={n429(res)}", flush=True)
            if not opening_ok:
                if n429(res) > LIMIT_429:
                    res["status"] = "rate_limited"
                    res["skipped"] = f"开场 429 连续 {n429(res)} 次，跳过该界（限流未测）"
                else:
                    res["status"] = "api_opening_timeout"
                await ctx.close(); return res
        except Exception as e:
            res["status"] = "api_start_fail"; res["skipped"] = str(e)[:200]; await ctx.close(); return res
    else:
        res["status"] = "api_not_configured"
        await ctx.close(); return res

    # 左栏功能出现后：地图面板
    g1h.keepalive(res)
    try:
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
        pt = await pg.evaluate("""() => { const el = document.querySelector('.atlas-region, g[data-key], .atlas-lab'); if (!el) return {found:false}; el.dispatchEvent(new MouseEvent('click', {bubbles: true})); return {found: true, label: (el.textContent || '').trim().slice(0, 20)}; }""")
        await pg.wait_for_timeout(800)
        zm = await pg.evaluate("""() => { const z = document.querySelectorAll('.atlas-zoom button, .atlas-zoom [class*=btn]'); if (!z.length) return {found: false}; z[0].click(); return {found: true, n: z.length}; }""")
        dn = await pg.evaluate("() => { if (window.StoryAtlas && StoryAtlas.toggleDensity) { StoryAtlas.toggleDensity(); return true; } return false; }")
        await pg.wait_for_timeout(800)
        res["clicks"]["atlas"] = {"open": at_open, "point": pt, "zoom": zm, "density": dn}
        s2 = g1h.SHOTS / f"G1_{g}_2_atlas.png"
        await pg.screenshot(path=str(s2), full_page=False)
        res["shots"].append(str(s2))
        labels = await pg.evaluate("""(g) => { const out = [];
            document.querySelectorAll('.atlas-panel .atlas-label, [id*=atlas] .atlas-label').forEach(e => out.push((e.textContent || '').trim()));
            return out; }""", g)
        other_hits = {}
        for og in g1h.OTHER_GROUP:
            hits = [n for n in g1h.GROUP_NAMES.get(og, []) if any(n in L for L in labels)]
            if hits: other_hits[og] = hits
        res["clicks"]["atlasCrossHits"] = other_hits
        await pg.evaluate("() => window.StoryAtlas && StoryAtlas.toggle(false)")
        await pg.wait_for_timeout(600)
        _save_partial(res, "atlas")
    except Exception as e:
        res["clicks"]["atlas"] = {"err": str(e)[:150]}

    # ---- Step 4: 第 1~3 回合（15s 冷却 + 429 门控）----
    turns_ok = True
    for ti in (1, 2, 3):
        print(f"   [{g}] turn {ti} sending... 429={n429(res)}", flush=True)
        if n429(res) > LIMIT_429:
            res[f"turn{ti}"] = {"sent": False, "result": "rate_limited", "reason": f"429 连续 {n429(res)} 次，跳过（限流未测）"}
            turns_ok = False
            res["status"] = "rate_limited"
            print(f"   [{g}] 429 x{n429(res)} > {LIMIT_429} → 该界标 限流未测，停止剩余回合", flush=True)
            break
        await pg.wait_for_timeout(COOL * 1000)   # 15s 冷却防 429
        try:
            n_asst = await pg.evaluate("() => window.storyFramework.storyState.conversationHistory.filter(m => m.role === 'assistant').length")
            ok = await pg.evaluate("""() => { const areas = document.querySelectorAll('.options-area'); const a = areas[areas.length - 1];
                if (!a) return {found: false}; const btns = a.querySelectorAll('.option-btn'); if (!btns.length) return {found: false, noBtn: true};
                btns[0].click(); return {found: true, n: btns.length}; }""")
            if not ok.get("found"):
                res[f"turn{ti}"] = {"sent": False, "reason": ok}
                turns_ok = False
                break
            st = await g1h.wait_story_turn(pg, n_asst, timeout=180)
            if "timeout" in st:
                res[f"turn{ti}"] = {"sent": True, "result": "timeout", "optBtns": ok["n"]}
                turns_ok = False
                break
            res[f"turn{ti}"] = {"sent": True, "result": "ok", "optBtns": ok["n"]}
            print(f"   [{g}] turn {ti} ok", flush=True)
            _save_partial(res, f"turn{ti}")
        except Exception as e:
            res[f"turn{ti}"] = {"sent": False, "reason": str(e)[:150]}
            turns_ok = False
            break

    # 截图：全屏
    try:
        s1 = g1h.SHOTS / f"G1_{g}_1_full.png"
        await pg.screenshot(path=str(s1), full_page=False, timeout=45000)
        res["shots"].insert(0, str(s1))
    except Exception as e:
        res.setdefault("notes", []).append(f"fullshot-fail:{str(e)[:60]}")

    # 角色面板 + 背包
    try:
        char_shot = g1h.SHOTS / f"G1_{g}_3_char.png"
        opened_char = await pg.evaluate("""() => {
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
        r = await g1h.click_sel(pg, sel, label, wait=900)
        res["clicks"][sel] = r
        for x in r:
            if x.get("found") and x.get("reacted") is False:
                res["deadButtons"].append(f"{label}({sel})#{x.get('i')}")
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(300)

    # 工具箱全量点击
    try:
        await pg.evaluate("() => Toolbox.open()")
        await pg.wait_for_timeout(900)
        items = await pg.evaluate("""() => [...document.querySelectorAll('#toolboxSheet .sheet-item')].map((e, i) => ({i, label: (e.querySelector('.si-main b') || {}).textContent || ''}))""")
        res["clicks"]["toolboxItems"] = items
        for it in items[:12]:
            lbl = it["label"]
            if "重新开篇" in lbl or "restart" in lbl:
                continue
            r = await g1h.click_sel(pg, "#toolboxSheet .sheet-item", it["i"], wait=1200)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"工具箱·{lbl}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(300)
            await pg.evaluate("() => { const s = document.getElementById('toolboxSheet'); if (s && !s.classList.contains('show')) Toolbox.open(); }")
        await pg.evaluate("() => Toolbox.close()")
        await pg.wait_for_timeout(400)
    except Exception as e:
        res["clicks"]["toolbox"] = {"err": str(e)[:150]}

    # 左栏功能全量
    try:
        lr = await pg.evaluate("""() => { const out = [];
            document.querySelectorAll('#leftRail .lr-item').forEach((e, i) => out.push({i, label: (e.textContent || '').trim().slice(0, 20)}));
            return {n: out.length, items: out}; }""")
        res["clicks"]["leftRail"] = {"n": lr.get("n")}
        for it in lr.get("items", [])[:8]:
            r = await g1h.click_sel(pg, "#leftRail .lr-item", it["i"], wait=1000)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"左栏·{it['label']}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(250)
        await pg.evaluate("() => { const m = document.querySelector('#leftRail .lr-mode[data-mode=card]'); m && m.click(); }")
        await pg.wait_for_timeout(800)
        lr2 = await pg.evaluate("""() => [...document.querySelectorAll('#leftRail .lr-item')].map((e, i) => ({i, label: (e.textContent || '').trim().slice(0, 20)}))""")
        for it in lr2[:12]:
            r = await g1h.click_sel(pg, "#leftRail .lr-item", it["i"], wait=1000)
            for x in r:
                if x.get("found") and x.get("reacted") is False:
                    res["deadButtons"].append(f"左栏卡·{it['label']}")
            await pg.keyboard.press("Escape")
            await pg.wait_for_timeout(200)
    except Exception as e:
        res["clicks"]["leftRail"] = {"err": str(e)[:150]}

    # 设置入口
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

    # ---- 元素核查 / 破限补测（仅当早期未拿到数据时覆盖）----
    try:
        await pg.evaluate("""async () => { try { if (window.YJLazy) await YJLazy.ensure('atlas-verified-all'); } catch(e){} }""")
        await pg.wait_for_timeout(800)
        late = await pg.evaluate(g1h.ELEMENT_CHECK_JS, g, g1h.CROSS_NAMES)
        if not res.get("elements") or "err" in res.get("elements") or {} == res.get("elements"):
            res["elements"] = late
        else:
            res["elements"]["atlasVerifiedLate"] = late.get("atlasVerified")
    except Exception as e:
        if not res.get("elements"):
            res["elements"] = {"err": str(e)[:200]}
    try:
        await pg.evaluate("""async () => {
            try { if (window.YJLazy) await YJLazy.ensure('content-scale'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('base-model-mode'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex-data'); } catch(e){}
        }""")
        await pg.wait_for_timeout(500)
        late2 = await pg.evaluate(g1h.BREAK_JS)
        if not res.get("breakPreset") or "err" in res.get("breakPreset"):
            res["breakPreset"] = late2
    except Exception as e:
        if not res.get("breakPreset"):
            res["breakPreset"] = {"err": str(e)[:200]}

    # ---- 结果统计 ----
    try:
        res["turns"] = await pg.evaluate(g1h.TURN_CHECK_JS, g)
    except Exception as e:
        res["turns"] = {"err": str(e)[:200]}

    # 最后：重新开篇
    try:
        before = await g1h.snap(pg)
        await pg.evaluate("() => { if (window.StoryInput && StoryInput.restart) StoryInput.restart(); }")
        await pg.wait_for_timeout(1200)
        dlg = await pg.evaluate("""() => { const b = document.querySelector('[data-act="ok"]'); if (b) { b.click(); return true; } return false; }""")
        await pg.wait_for_timeout(2500)
        after = await g1h.snap(pg)
        reloaded = await pg.evaluate("() => window.storyFramework ? window.storyFramework.storyState.conversationHistory.length === 0 : true")
        res["clicks"]["restart"] = {"reacted": before != after, "dialog": dlg, "cleared": reloaded}
    except Exception as e:
        res["clicks"]["restart"] = {"err": str(e)[:100]}

    await ctx.close()
    seen = set(); dd = []
    for b in res["deadButtons"]:
        key = b.split("#")[0]
        if key in seen:
            continue
        seen.add(key); dd.append(b)
    res["deadButtons"] = dd
    res["net429"] = n429(res)
    return res


def _port_open(host, port):
    import socket
    with socket.socket() as s:
        s.settimeout(1.5)
        try:
            s.connect((host, port)); return True
        except OSError:
            return False

def main():
    import sys
    worlds = sys.argv[1:] or g1h.WORLDS[3:9]
    server = g1h.ensure_server()
    all_res = []
    async def run():
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
            for g in worlds:
                print(f"== {g} ==", flush=True)
                t0 = time.time()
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
                                 "jsErrors": [], "consoleErrors": [], "netErrors": [], "deadButtons": [], "clicks": {}, "shots": [],
                                 "elements": None, "breakPreset": None, "turns": None}
                            r["elapsed_s"] = round(time.time() - t0, 1)
                            all_res.append(r)
                            (g1h.OUT / f"g1_{g}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
                            break
                        else:
                            continue
                else:
                    pass
                try:
                    r = await asyncio.wait_for(test_world(browser, g), timeout=WORLD_TIMEOUT)
                except asyncio.TimeoutError:
                    r = _load_partial(g)
                    r.setdefault("g", g)
                    r["status"] = "world_timeout"
                    r["skipped"] = f"单界总限时 {WORLD_TIMEOUT}s 触发（已完成阶段数据已保留）"
                    r.setdefault("jsErrors", []); r.setdefault("consoleErrors", []); r.setdefault("netErrors", [])
                    r.setdefault("deadButtons", []); r.setdefault("clicks", {}); r.setdefault("shots", [])
                    r.setdefault("elements", None); r.setdefault("breakPreset", None); r.setdefault("turns", None)
                    r["notes"] = ["world-timeout"]
                    r["net429"] = n429(r)
                except Exception as e:
                    r = _load_partial(g)
                    r.setdefault("g", g)
                    r["status"] = "crash"; r["skipped"] = str(e)[:150]
                    r.setdefault("jsErrors", []); r.setdefault("consoleErrors", []); r.setdefault("netErrors", [])
                    r.setdefault("deadButtons", []); r.setdefault("clicks", {}); r.setdefault("shots", [])
                    r.setdefault("elements", None); r.setdefault("breakPreset", None); r.setdefault("turns", None)
                    r["notes"] = [f"test_world exception: {str(e)[:80]}"]
                    r["net429"] = n429(r)
                    print(f"   [{g}] CRASH: {e}", flush=True)
                    try: await browser.close()
                    except Exception: pass
                    try:
                        browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
                    except Exception:
                        pass
                r["elapsed_s"] = round(time.time() - t0, 1)
                all_res.append(r)
                (g1h.OUT / f"g1_{g}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
                shared = []
                for f in sorted(g1h.OUT.glob("g1_*.json")):
                    if f.name == "g1-harness.py":
                        continue
                    try: shared.append(json.loads(f.read_text(encoding="utf-8")))
                    except Exception: pass
                (g1h.OUT / "results-partial.json").write_text(json.dumps(shared, ensure_ascii=False, indent=1), encoding="utf-8")
                print(f"   {g}: status={r['status']} jsErr={len(r['jsErrors'])} 429={r.get('net429', sum(1 for e in r.get('netErrors',[]) if e.startswith('429'))) } "
                      f"dead={len(r['deadButtons'])} "
                      f"turns={[ (r.get(f'turn{i}') or {}).get('result') for i in (1,2,3)]} elapsed={r['elapsed_s']}s", flush=True)
            await browser.close()
    asyncio.run(run())
    print("DONE", json.dumps([{"g": r["g"], "status": r["status"], "jsErr": len(r.get("jsErrors", []))} for r in all_res]), flush=True)

if __name__ == "__main__":
    main()
