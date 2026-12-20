import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
await page.evaluate(()=>{try{window.ImmersiveSuite&&window.ImmersiveSuite.init&&window.ImmersiveSuite.init();window.ImmersiveSuite&&window.ImmersiveSuite.toggle&&window.ImmersiveSuite.toggle(true);}catch(e){}}).catch(()=>{});await sleep(900);
const snapAll=()=>page.evaluate(()=>({bodyLen:(document.body.innerText||'').length,dialogs:[...document.querySelectorAll('[class*=dialog],[class*=modal],[class*=panel],[role=dialog]')].filter(e=>{const s=getComputedStyle(e);const r=e.getBoundingClientRect();return s.display!=='none'&&r.width>50&&r.height>50;}).map(e=>({cls:(e.className||'').toString().slice(0,26),len:(e.innerText||'').length,txt:(e.innerText||'').trim().slice(0,40)})).slice(0,8)}));
console.log('激活后',JSON.stringify(await snapAll()));
for(const t of ['众生相','羁绊图','藏宝阁','编年史']){
  try{const loc=page.locator('.imm-tab').filter({hasText:t}).first();await loc.click({timeout:1800,force:true});await sleep(400);
    const s=await snapAll();console.log('\n点['+t+'] bodyLen='+s.bodyLen+' dialogs='+JSON.stringify(s.dialogs));}
  catch(e){console.log(t+' 失败:',String(e).slice(0,90));}
}
console.log('\npageerror:',errs.join('||')||'无');
process.exit(0);
