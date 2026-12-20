/* 原生 Chromium 界面基线探针（绕开 wine CDP 转发，加载同一套前端页面） */
import { chromium } from 'playwright';
const BASE='http://127.0.0.1:18888';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const EXE='/root/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome';
const b=await chromium.launch({headless:true,executablePath:EXE,args:['--no-sandbox','--disable-gpu']});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const page=await ctx.newPage();
const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,160)));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded',timeout:15000});}catch(e){console.log('goto err',p,String(e).slice(0,80));}await sleep(w);}

const R={};
await goto('studio.html?genre=shrouding',3500);
R.shrouding_title=await page.evaluate(()=>{
  const t=document.querySelector('#worldPortal .wp-title');
  return {title:t?t.textContent.trim():'(无世界卡)', portal:!!t,
    cfgName:(window.GenreStoryConfig&&window.GenreStoryConfig.genreName)||'(无)',
    fwName:(window.storyFramework&&window.storyFramework.config&&window.storyFramework.config.genreName)||'(无)'};
});
await goto('studio.html?genre=wangyou',3000);
R.wangyou=await page.evaluate(()=>{
  const cfg=window.WangyouStoryConfig||window.GenreStoryConfig||{};
  const sm=cfg.setup||cfg.setupMeta||cfg;
  return {hasTimelines:!!(sm.timelines&&sm.timelines.length), nT:(sm.timelines||[]).length,
    hasIdentities:!!(sm.identities&&sm.identities.length), nI:(sm.identities||[]).length,
    hasAptitudes:!!(sm.aptitudes&&sm.aptitudes.length), nA:(sm.aptitudes||[]).length,
    cfgName:cfg.genreName||'(无)'};
});
await goto('settings.html',2000);
R.settings_buttons=await page.evaluate(()=>[...document.querySelectorAll('button')]
  .map(b=>(b.textContent||'').trim().replace(/\s+/g,' ')).filter(t=>/更新|同步|公告|版本/.test(t)).slice(0,30));
await goto('xiaoyun.html',2000);
R.xiaoyun=await page.evaluate(()=>{
  const forms=[...document.querySelectorAll('button,[data-form]')].filter(e=>{
    const t=(e.textContent||''); return /困倦|害羞|得意|思考|惊讶|撇嘴|校花|生气|知性|邻家|温柔|傲娇/.test(t);
  }).map(e=>(e.textContent||'').trim());
  return {formButtons:forms.slice(0,20), sendExists:[...document.querySelectorAll('button')].some(b=>/发送/.test(b.textContent||''))};
});
await goto('opening.html',1500);
R.entries=await page.evaluate(()=>[...document.querySelectorAll('button.entry')].map(e=>e.getAttribute('data-go')||(e.textContent||'').trim()));
console.log('BASELINE='+JSON.stringify(R,null,2));
console.log('PAGEERROR='+JSON.stringify([...new Set(errs)].slice(0,8)));
await b.close();
process.exit(0);
