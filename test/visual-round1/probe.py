import asyncio, os, json
from playwright.async_api import async_playwright

BASE='http://127.0.0.1:18888'
OUT='/workspace/yunjing/test/visual-round1'
PAGES=['opening.html','index.html','studio.html','settings.html','xiaoyun.html','selftest.html','map-preview.html','map-verified.html']

async def main():
    result={}
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await browser.new_context(viewport={'width':1366,'height':768},device_scale_factor=1)
        for page_name in PAGES:
            page=await ctx.new_page()
            errs=[]; cons=[]
            page.on('pageerror',lambda e: errs.append(str(e)))
            page.on('console',lambda m: cons.append(m.text) if m.type=='error' else None)
            try:
                resp=await page.goto(f'{BASE}/{page_name}',wait_until='domcontentloaded',timeout=15000)
                await page.wait_for_timeout(1200)
                title=await page.title()
                # 进入态：有些页面有守卫会弹回封面
                url=page.url
                btns=await page.locator('button, [data-go], .entry, .top-btn').count()
                vis=await page.locator('button:visible, [data-go]:visible, .entry:visible').count()
                await page.screenshot(path=f'{OUT}/{page_name}.png',full_page=False)
                result[page_name]={'http':resp.status if resp else None,'title':title,'url':url.split('/')[-1],'buttons':btns,'visible':vis,'pageerrors':errs[:5],'console_errors':cons[:5]}
            except Exception as e:
                result[page_name]={'error':str(e)[:200]}
            await page.close()
        await browser.close()
    open(f'{OUT}/report.json','w',encoding='utf-8').write(json.dumps(result,ensure_ascii=False,indent=2))
    for k,v in result.items():
        if 'error' in v: print(f'{k:20} ERROR {v["error"][:80]}')
        else: print(f'{k:20} http={v["http"]} btns={v["buttons"]}/{v["visible"]} errs={len(v["pageerrors"])} title={v["title"][:20]}')

asyncio.run(main())
