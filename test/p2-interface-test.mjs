/* P2 纯界面实测：原生 Chromium 加载同套前端，逐按钮点击看真实反馈 */
import { chromium } from 'playwright';
const BASE='http://127.0.0.1:18888';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome',args:['--no-sandbox','--disable-gpu']});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const page=await ctx.newPage();
const pageErrors=[],dialogs=[];
page.on('pageerror',e=>pageErrors.push(String(e).slice(0,160)));
page.on('dialog',async d=>{dialogs.push(d.type()+':'+(d.message()||'').slice(0,50));try{await d.dismiss();}catch(e){}});
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded',timeout:15000});}catch(e){}await sleep(w);}
const snap=()=>page.evaluate(()=>({t:(document.body.innerText||'').length,h:(document.body.innerText||'').trim().slice(0,80),
  toast:document.querySelectorAll('[class*=toast],[role=dialog],[class*=feedback],[class*=hint]').length,
  dlg:document.querySelectorAll('.ui-dialog,[class*=modal]:not([style*=none])').length,
  b:document.querySelectorAll('button').length, url:location.href, html:document.body.innerHTML.length})).catch(()=>null);
const changed=(a,z)=>!!a&&!!z&&(a.t!==z.t||a.b!==z.b||a.toast!==z.toast||a.dlg!==z.dlg||a.h!==z.h||a.url!==z.url||Math.abs(a.html-z.html)>8);
const out=[];
const rec=(cat,name,ok,d)=>{out.push({cat,name,ok,d});console.log((ok?'PASS':'FAIL')+' ['+cat+'·'+name+'] '+d);};

/* --- studio 向导态死按钮（清单 P2-B） --- */
await goto('studio.html?genre=shrouding',9000);
const studioTargets=['完全原创','穿越者','随机','状态','导入存档','主题','沉浸','工具'];
for(const kw of studioTargets){
  const before=await snap();const eB=pageErrors.length,dB=dialogs.length;
  let clicked=false;
  clicked=await page.evaluate(k=>{
    const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};
    const e=[...document.querySelectorAll('button,[role=button],a')].filter(vis).find(z=>(z.innerText||'').includes(k));
    if(e){e.click();return true;}return false;
  },kw).catch(()=>false);
  await sleep(300);const after=await snap();
  const resp=changed(before,after)||pageErrors.length>eB||dialogs.length>dB;
  rec('studio',kw,clicked&&resp,'点击='+clicked+' 反馈='+resp);
  try{await page.keyboard.press('Escape');}catch(e){}
}

/* --- settings 更新区（清单 P2-A） --- */
await goto('settings.html',2000);
const settingInfo=await page.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(b=>/更新|同步|公告|版本/.test((b.textContent||'')));
  return {count:btns.length,labels:btns.map(b=>(b.textContent||'').trim().replace(/\s+/g,' ').slice(0,24)),
    bodyHasLatest:/最新|当前版本|7\.6\./.test(document.body.innerText||'')};
});
rec('settings','更新区按钮收敛',settingInfo.count<=3,settingInfo.count+'个: '+settingInfo.labels.join(' | '));
// 点检查更新看是否显示最新版本号
const beforeChk=await snap();
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(z=>/检查更新/.test(z.textContent||''));if(b)b.click();}).catch(()=>{});
await sleep(800);const afterChk=await snap();
rec('settings','检查更新显示版本',changed(beforeChk,afterChk),'文本变化='+(beforeChk.t!==afterChk.t));

/* --- xiaoyun 形态按钮（清单 P2-C） --- */
await goto('xiaoyun.html',2000);
const forms=['困倦','害羞','得意','思考','惊讶','撇嘴','校花','生气','知性','邻家','温柔','傲娇'];
let formResp=0;
for(const f of forms){
  const before=await page.evaluate(()=>{const el=document.querySelector('[class*=form],[class*=mood],[class*=state],#xiaoyunForm,#xfForm');return {txt:(el?.textContent||document.body.innerText).slice(0,120),cls:el?.className||''};}).catch(()=>({txt:'',cls:''}));
  const clicked=await page.evaluate(k=>{
    const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none';};
    const e=[...document.querySelectorAll('button,[data-form],[role=button]')].filter(vis).find(z=>(z.innerText||'').trim()===k||z.getAttribute('data-form')===k);
    if(e){e.click();return true;}return false;
  },f).catch(()=>false);
  await sleep(150);
  const after=await page.evaluate(()=>{const el=document.querySelector('[class*=form],[class*=mood],[class*=state],#xiaoyunForm,#xfForm');return {txt:(el?.textContent||document.body.innerText).slice(0,120),cls:el?.className||''};}).catch(()=>({txt:'',cls:''}));
  if(clicked&&(before.txt!==after.txt||before.cls!==after.cls))formResp++;
}
rec('xiaoyun','12形态切换反馈',formResp>=10,formResp+'/12 有可见变化');

console.log('\n=== P2 界面实测 ' + out.filter(o=>o.ok).length + '/' + out.length + ' PASS | pageerror ' + pageErrors.length + ' ===');
console.log('PAGEERRORS='+JSON.stringify([...new Set(pageErrors)].slice(0,6)));
await b.close();process.exit(0);
