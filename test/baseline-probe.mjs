/* 基线界面探针：只看界面 DOM/文本，验证清单关键问题在当前安装版的真实表现 */
import { chromium } from 'playwright';
import fs from 'fs';
const BASE='http://127.0.0.1:18760';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let CDP='http://127.0.0.1:9333';
try{const log=fs.readFileSync('/tmp/yj-wine-run5.log','utf8');const m=log.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:9333\/devtools\/browser\/[^\s]+)/);if(m)CDP=m[1].trim();}catch(e){}
console.log('CDP='+CDP);
const b=await chromium.connectOverCDP(CDP);
const ctx=b.contexts()[0];
const page=ctx.pages()[0] || await ctx.newPage();
const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,160)));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded',timeout:10000});}catch(e){console.log('goto err',p,String(e).slice(0,80));}await sleep(w);}

const R={};
// 1) 遮天正式模式世界卡标题（不带 dev=1）
await goto('studio.html?genre=shrouding',2500);
R.shrouding_title=await page.evaluate(()=>{
  const t=document.querySelector('#worldPortal .wp-title');
  return {title:t?t.textContent.trim():'(无世界卡)', portal:!!t,
    cfgName:(window.GenreStoryConfig&&window.GenreStoryConfig.genreName)||'(无)',
    fwName:(window.storyFramework&&window.storyFramework.config&&window.storyFramework.config.genreName)||'(无)'};
});
// 2) wangyou 创建角色台三字段（看界面文本）
await goto('studio.html?genre=wangyou',2500);
R.wangyou=await page.evaluate(()=>{
  const txt=document.body.innerText||'';
  const cfg=window.WangyouStoryConfig||window.GenreStoryConfig||{};
  const sm=cfg.setup||cfg.setupMeta||cfg;
  return {hasTimelines:!!(sm.timelines&&sm.timelines.length), nT:(sm.timelines||[]).length,
    hasIdentities:!!(sm.identities&&sm.identities.length), nI:(sm.identities||[]).length,
    hasAptitudes:!!(sm.aptitudes&&sm.aptitudes.length), nA:(sm.aptitudes||[]).length,
    textHasShidai:/时代|纪元/.test(txt), textHasShenfen:/身份/.test(txt), textHasTianfu:/天赋/.test(txt)};
});
// 3) settings 更新区按钮清单
await goto('settings.html',1800);
R.settings_buttons=await page.evaluate(()=>[...document.querySelectorAll('button')]
  .map(b=>(b.textContent||'').trim().replace(/\s+/g,' ')).filter(t=>/更新|同步|公告|版本/.test(t)).slice(0,30));
// 4) xiaoyun 形态按钮
await goto('xiaoyun.html',1800);
R.xiaoyun=await page.evaluate(()=>{
  const forms=[...document.querySelectorAll('button,[data-form]')].filter(e=>{
    const t=(e.textContent||''); return /困倦|害羞|得意|思考|惊讶|撇嘴|校花|生气|知性|邻家|温柔|傲娇/.test(t);
  }).map(e=>(e.textContent||'').trim());
  return {formButtons:forms.slice(0,20), sendExists:[...document.querySelectorAll('button')].some(b=>/发送/.test(b.textContent||''))};
});
// 5) studio 工具按钮存在性
await goto('studio.html?genre=wangyou',1800);
R.studio_buttons=await page.evaluate(()=>[...document.querySelectorAll('button')]
  .map(b=>(b.textContent||'').trim().replace(/\s+/g,' ')).filter(t=>/原创|穿越|随机|状态|导入|完全/.test(t)).slice(0,25));

console.log('BASELINE='+JSON.stringify(R,null,2));
console.log('PAGEERROR='+JSON.stringify([...new Set(errs)].slice(0,6)));
process.exit(0);
