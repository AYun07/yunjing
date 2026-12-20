import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
await page.evaluate(()=>{try{window.YJLazy&&window.YJLazy.prefetchDemand&&window.YJLazy.prefetchDemand();window.YJLazy&&window.YJLazy.ensure&&window.YJLazy.ensure('PersonalityCodex');}catch(e){}}).catch(()=>{});await sleep(3000);
const before=await page.evaluate(()=>({chips:document.querySelectorAll('.cs-trait').length,codex:window.PersonalityCodex?.TRAIT_CODEX?.length,on:document.querySelectorAll('.cs-trait.on').length,ls:localStorage.getItem('yunjingHeroTraits')?.slice?localStorage.getItem('yunjingHeroTraits').slice(0,80):null}));
console.log('BEFORE',JSON.stringify(before));
// 点第一枚，等足够久，看 on 与 localStorage
const loc=page.locator('.cs-trait').first();
await loc.click({timeout:2000}).catch(e=>console.log('click err',String(e).slice(0,80)));
await sleep(1200);
const after1=await page.evaluate(()=>({on:document.querySelectorAll('.cs-trait.on').length,firstClass:document.querySelector('.cs-trait')?.className,ls:localStorage.getItem('yunjingHeroTraits')?.slice?localStorage.getItem('yunjingHeroTraits').slice(0,120):null,codex:window.PersonalityCodex?.TRAIT_CODEX?.length}));
console.log('AFTER click1 +1.2s',JSON.stringify(after1));
await sleep(3000);
const after2=await page.evaluate(()=>({on:document.querySelectorAll('.cs-trait.on').length,firstClass:document.querySelector('.cs-trait')?.className,ls:localStorage.getItem('yunjingHeroTraits')?.slice?localStorage.getItem('yunjingHeroTraits').slice(0,120):null}));
console.log('AFTER +3s',JSON.stringify(after2));
console.log('pageerror:',errs.join('||')||'无');
process.exit(0);
