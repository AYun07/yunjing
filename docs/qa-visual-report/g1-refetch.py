# -*- coding: utf-8 -*-
"""补齐已落盘但 elements 缺失/浏览器崩溃界的 elements/breakPreset 字段"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(r"E:/work Buddy workspace/yunjing-v769")
OUT = ROOT / "docs" / "qa-visual-report"
import importlib.util
spec = importlib.util.spec_from_file_location("g1h", str(OUT / "g1-harness.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

CROSS = m.CROSS_NAMES

async def refetch(g):
    f = OUT / f"g1_{g}.json"
    d = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"g": g}
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1600, "height": 950}, locale="zh-CN")
        pg = await ctx.new_page()
        await pg.goto(f"http://127.0.0.1:8911/studio.html?dev=1&genre={g}", wait_until="domcontentloaded")
        await pg.wait_for_timeout(6000)
        await pg.evaluate(m.API_JS)
        ok = await pg.evaluate("() => { const fw = window.storyFramework; return !!(fw && fw.isApiConfigured()); }")
        if not ok:
            await pg.reload()
            await pg.wait_for_timeout(6000)
        ENS = """async () => {
            try { if (window.YJLazy) await YJLazy.ensure('atlas-verified-all'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('yunqi-regex-data'); } catch(e){}
            try { if (window.YJLazy) await YJLazy.ensure('preset-yunqi'); } catch(e){}
        }"""
        await pg.evaluate(ENS)
        await pg.wait_for_timeout(1000)
        el = await pg.evaluate(m.ELEMENT_CHECK_JS, g, CROSS)
        d["elements"] = el
        bp = await pg.evaluate(m.BREAK_JS)
        d["breakPreset"] = bp
        f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        print(g, "kbCount=", el.get("kbCount"), "cfg=", el.get("cfgName"), "mojiGB=", el.get("mojiGB"),
              "| breakKept=", bp.get("breakKept"), "preset=", bp.get("presetEnabled"), flush=True)
        await b.close()

if __name__ == "__main__":
    ws = sys.argv[1:] or ["mystery"]
    for g in ws:
        asyncio.run(refetch(g))
    print("REFETCH-DONE", ws, flush=True)
