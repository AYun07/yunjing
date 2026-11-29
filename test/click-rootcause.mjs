import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'});await sleep(2200);
const list=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden'&&r.top>=0&&r.top<innerHeight;};return[...document.querySelectorAll('button,[role=button],a')].filter(vis).map((e,i)=>({i,txt:(e.innerText||'').trim().replace(/\s+/g,' ').slice(0,16),id:e.id}));});
console.log('枚举',list.length,'个');
for(const it of list){
  const url0=await page.evaluate(()=>location.href).catch(()=>'DEAD');
  let loc, cnt=-1, clicked=false, err='';
  try{
    loc=it.id?page.locator('#'+it.id+':visible').first():page.locator('button:visible,a:visible').filter({hasText:it.txt}).first();
    cnt=await loc.count();
    await loc.click({timeout:900});clicked=true;
  }catch(e){err=String(e).split('\n')[0].slice(0,60);}
  const url1=await page.evaluate(()=>location.href).catch(()=>'DEAD');
  console.log('['+it.txt+'] id='+it.id+' cnt='+cnt+' clicked='+clicked+' url:'+url0.split('/').pop()+' -> '+url1.split('/').pop()+' err='+err);
  // 每次点后回退到设置页，确保下一按钮在同页
  await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'}).catch(()=>{});await sleep(400);
}
process.exit(0);
