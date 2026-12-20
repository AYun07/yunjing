import asyncio, json
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:18888'; OUT='/workspace/yunjing/test/visual-round1'
async def main():
    r={}
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        pg=await (await b.new_context(viewport={'width':1366,'height':900})).new_page()
        await pg.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(f'{BASE}/selftest.html',wait_until='domcontentloaded'); await pg.wait_for_timeout(1500)
        body0=(await pg.locator('body').inner_text())[:2500]
        btns=pg.locator('button:visible')
        clicked=[]
        for i in range(min(await btns.count(),3)):
            try:
                t=(await btns.nth(i).inner_text())[:30]
                await btns.nth(i).click(timeout=2000); await pg.wait_for_timeout(1500)
                clicked.append(t)
            except Exception as e: clicked.append('FAIL:'+str(e)[:40])
        body1=(await pg.locator('body').inner_text())[:4000]
        await pg.screenshot(path=f'{OUT}/selftest-result.png',full_page=False)
        r={'btns_clicked':clicked,'body_before':body0,'body_after':body1,'errors':errs[:5]}
        await b.close()
    open(f'{OUT}/selftest-probe.json','w',encoding='utf-8').write(json.dumps(r,ensure_ascii=False,indent=2))
    print('clicked:',r['btns_clicked'])
    print('--- body after ---')
    print(r['body_after'][:2000])
    print('errors:',r['errors'])
asyncio.run(main())
