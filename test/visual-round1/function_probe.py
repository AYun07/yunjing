import asyncio, json
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:18888'; OUT='/workspace/yunjing/test/visual-round1'
async def main():
    r={}
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1366,'height':768})
        async def newpage(u):
            pg=await ctx.new_page(); await pg.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
            errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(f'{BASE}/{u}',wait_until='domcontentloaded'); await pg.wait_for_timeout(1200)
            sk=pg.locator('text=跳过')
            if await sk.count()>0:
                try: await sk.first.click(timeout=1500); await pg.wait_for_timeout(500)
                except: pass
            return pg,errs
        # 1. studio 顶栏按钮真实点击
        pg,errs=await newpage('studio.html')
        clicked=[]
        for sel in ['#btnTheme','.top-btn','[data-act]']:
            loc=pg.locator(sel)
            n=min(await loc.count(),3)
            for i in range(n):
                try:
                    txt=(await loc.nth(i).inner_text())[:20]
                    await loc.nth(i).click(timeout=1500); clicked.append(f'{sel}:{txt}')
                    await pg.wait_for_timeout(200)
                except Exception as e: clicked.append(f'{sel}:{i}:FAIL')
        r['studio_clicks']={'clicked':clicked[:8],'errors':errs[:5]}
        await pg.close()
        # 2. settings 配置弹窗
        pg,errs=await newpage('settings.html')
        # 找"配置模型"按钮
        mc=pg.locator('text=配置模型')
        opened=False
        if await mc.count()>0:
            try:
                await mc.first.click(timeout=2000)
                await pg.wait_for_timeout(600)
                modal = pg.locator('#configModal:visible')
                opened = await modal.count() > 0
            except Exception as e:
                opened = str(e)[:80]
        r['settings_config_modal']={'opened':opened,'errors':errs[:5]}
        await pg.close()
        # 3. 小云页面卡片按钮
        pg,errs=await newpage('xiaoyun.html')
        xb=pg.locator('button:visible')
        xclick=[]
        n=min(await xb.count(),6)
        for i in range(n):
            try:
                txt=(await xb.nth(i).inner_text())[:16]
                await xb.nth(i).click(timeout=1500); xclick.append(txt); await pg.wait_for_timeout(250)
            except: xclick.append('FAIL')
        r['xiaoyun_clicks']={'clicked':xclick,'errors':errs[:5]}
        await pg.close()
        await b.close()
    open(f'{OUT}/function-probe.json','w',encoding='utf-8').write(json.dumps(r,ensure_ascii=False,indent=2))
    print(json.dumps(r,ensure_ascii=False,indent=2)[:2500])
asyncio.run(main())
