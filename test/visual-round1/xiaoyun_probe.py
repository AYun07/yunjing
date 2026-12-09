import asyncio, json
from playwright.async_api import async_playwright
BASE='http://127.0.0.1:18888'; OUT='/workspace/yunjing/test/visual-round1'
async def main():
    r={}
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1366,'height':768})
        for label in ['授权 / 自检','尝试巡检','前往 DLC 工坊','查看插件规范']:
            pg=await ctx.new_page(); await pg.add_init_script("sessionStorage.setItem('yunjing_cover_seen','1');")
            errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(f'{BASE}/xiaoyun.html',wait_until='domcontentloaded'); await pg.wait_for_timeout(1200)
            sk=pg.locator('text=跳过')
            if await sk.count()>0:
                try: await sk.first.click(timeout=1500); await pg.wait_for_timeout(400)
                except: pass
            loc=pg.locator(f'button:has-text("{label}")')
            res={'found':await loc.count()>0}
            if res['found']:
                try:
                    await loc.first.click(timeout=2000); await pg.wait_for_timeout(1000)
                    # 收集新出现的可见文本/弹窗/iframe
                    body=(await pg.locator('body').inner_text())
                    vis_modal=await pg.locator('[class*=modal]:visible,[id*=Modal]:visible,.fb-modal:visible').count()
                    res.update({'clicked':True,'visible_modal':vis_modal,'body_has_授权':('授权' in body),'body_has_自检':('自检' in body),'body_has_DLC':('DLC' in body),'body_snippet':body[-350:]})
                except Exception as e: res.update({'clicked':False,'err':str(e)[:120]})
            res['errors']=errs[:4]
            r[label]=res
            await pg.close()
        await b.close()
    open(f'{OUT}/xiaoyun-probe.json','w',encoding='utf-8').write(json.dumps(r,ensure_ascii=False,indent=2))
    for k,v in r.items(): print(f'\n=== {k} ===\n{json.dumps(v,ensure_ascii=False)[:500]}')
asyncio.run(main())
