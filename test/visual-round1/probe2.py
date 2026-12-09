import asyncio, json
from playwright.async_api import async_playwright

BASE='http://127.0.0.1:18888'
OUT='/workspace/yunjing/test/visual-round1'

async def prep(page):
    # 预置会话令牌绕过 entry-guard（模拟玩家已从封面进入）
    await page.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
    await page.add_init_script("localStorage.setItem('yj_skip_intro','1');")

async def main():
    result={}
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await browser.new_context(viewport={'width':1366,'height':768})
        for name in ['opening.html','index.html','studio.html','settings.html','xiaoyun.html','selftest.html','map-preview.html','map-verified.html']:
            page=await ctx.new_page(); await prep(page)
            errs=[];cons=[]
            page.on('pageerror',lambda e:errs.append(str(e)))
            page.on('console',lambda m:cons.append(m.text) if m.type=='error' else None)
            try:
                resp=await page.goto(f'{BASE}/{name}',wait_until='domcontentloaded',timeout=15000)
                await page.wait_for_timeout(500)
                # 尝试跳过片头
                skip=page.locator('text=跳过')
                if await skip.count()>0:
                    try: await skip.first.click(timeout=2000); await page.wait_for_timeout(600)
                    except: pass
                title=await page.title(); url=page.url.split('/')[-1]
                allbtn=await page.locator('button').count()
                visbtn=await page.locator('button:visible').count()
                # 检测横向溢出
                overflow=await page.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
                await page.screenshot(path=f'{OUT}/v2-{name}.png',full_page=False)
                result[name]={'http':resp.status,'title':title,'url':url,'buttons':allbtn,'visible_buttons':visbtn,'h_overflow':overflow,'pageerrors':errs[:5],'console_errors':cons[:5]}
            except Exception as e:
                result[name]={'error':str(e)[:200]}
            await page.close()
        await browser.close()
    open(f'{OUT}/report2.json','w',encoding='utf-8').write(json.dumps(result,ensure_ascii=False,indent=2))
    for k,v in result.items():
        if 'error' in v: print(f'{k:20} ERROR {v["error"][:70]}')
        else: print(f'{k:20} title={v["title"][:16]:16} btns={v["buttons"]}/{v["visible_buttons"]} overflow={v["h_overflow"]} errs={len(v["pageerrors"])}')

asyncio.run(main())
