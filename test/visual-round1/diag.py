import asyncio, json
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:18888'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1366,'height':768})
        async def newpage(u):
            pg=await ctx.new_page(); await pg.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
            await pg.goto(f'{BASE}/{u}',wait_until='domcontentloaded'); await pg.wait_for_timeout(1200)
            sk=pg.locator('text=跳过')
            if await sk.count()>0:
                try: await sk.first.click(timeout=1500); await pg.wait_for_timeout(400)
                except: pass
            return pg
        # studio 顶栏全部按钮列举
        pg=await newpage('studio.html')
        tops=pg.locator('.top-btn')
        info=[]
        for i in range(await tops.count()):
            el=tops.nth(i)
            box=await el.bounding_box()
            info.append({'i':i,'text':(await el.inner_text())[:24].replace('\n',' '),'visible':await el.is_visible(),'box':box})
        print('STUDIO top-btns:',json.dumps(info,ensure_ascii=False)[:1200])
        await pg.close()
        # settings 配置模型：列出所有含"配置"的可见元素
        pg=await newpage('settings.html')
        els=pg.locator('text=配置')
        sinfo=[]
        for i in range(min(await els.count(),10)):
            el=els.nth(i)
            try: sinfo.append({'i':i,'text':(await el.inner_text())[:30],'tag':await el.evaluate('e=>e.tagName'),'visible':await el.is_visible()})
            except: pass
        print('SETTINGS 配置元素:',json.dumps(sinfo,ensure_ascii=False)[:1200])
        # 点第一个可见的配置模型
        clicked=False
        for i in range(min(await els.count(),10)):
            el=els.nth(i)
            if await el.is_visible():
                try:
                    await el.click(timeout=1500); clicked=True
                    await pg.wait_for_timeout(800)
                    # 检查所有可能的弹窗
                    for sel in ['#configModal','.modal','[id*=Modal]']:
                        vis=await pg.locator(sel+':visible').count()
                        if vis>0: print('MODAL opened via',sel); break
                    break
                except Exception as e: print('click fail',e)[:100]
        print('SETTINGS clicked=',clicked)
        await pg.close()
        # 小云可见按钮列举
        pg=await newpage('xiaoyun.html')
        bs=pg.locator('button:visible')
        xinfo=[]
        for i in range(min(await bs.count(),10)):
            el=bs.nth(i)
            xinfo.append({'i':i,'text':(await el.inner_text())[:20].replace('\n',' '),'disabled':await el.is_disabled(),'box':await el.bounding_box()})
        print('XIAOYUN visible btns:',json.dumps(xinfo,ensure_ascii=False)[:1500])
        await pg.close()
        await b.close()
asyncio.run(main())
