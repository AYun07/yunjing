import asyncio, json
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:18888'; OUT='/workspace/yunjing/test/visual-round1'
async def main():
    r={}
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1366,'height':768})
        pg=await ctx.new_page(); await pg.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(f'{BASE}/map-verified.html',wait_until='domcontentloaded')
        await pg.wait_for_timeout(1500)
        # 点击右侧列表里的"杀戮之都"
        for label in ['杀戮之都','沙漠之地']:
            loc=pg.locator(f'text={label}')
            n=await loc.count()
            if n>0:
                try:
                    await loc.first.click(timeout=2000); await pg.wait_for_timeout(500)
                    r[label]={'clicked':True,'visible_text':(await pg.locator('body').inner_text())[-400:]}
                except Exception as e: r[label]={'clicked':False,'err':str(e)[:100]}
            else: r[label]={'found':False}
        await pg.screenshot(path=f'{OUT}/atlas-click.png')
        r['pageerrors']=errs[:5]
        await b.close()
    open(f'{OUT}/atlas-probe.json','w',encoding='utf-8').write(json.dumps(r,ensure_ascii=False,indent=2))
    for k,v in r.items(): print(k, str(v)[:200])
asyncio.run(main())
