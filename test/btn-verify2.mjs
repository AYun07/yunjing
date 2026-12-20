import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
let errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
// 检查更新：用 DOM click（等价玩家点击），观察是否有进度/提示反馈
await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'});await sleep(2000);
errs=[];
const before=await page.evaluate(()=>({t:(document.body.innerText||'').length,toast:document.querySelectorAll('[class*=toast]').length}));
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').includes('检查更新'));if(b)b.click();});
await sleep(1200);
const after=await page.evaluate(()=>({t:(document.body.innerText||'').length,toast:document.querySelectorAll('[class*=toast]').length,txt:(document.body.innerText||'').slice(-200)}));
console.log('检查更新 DOM点击 → err='+(errs.join('||')||'无')+' before='+JSON.stringify(before)+' after.len='+after.t+' toast='+after.toast);
// 向导态顶栏按钮：用 DOM click，看反馈（面板/弹窗出现）
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
for(const id of ['toolboxBtn','readingToggle','themeBtn','panelToggle']){
  errs=[];
  const r=await page.evaluate(k=>{
    const el=document.getElementById(k);if(!el)return{found:false};
    const st=()=>({t:(document.body.innerText||'').length,panels:document.querySelectorAll('[class*=toolbox],[class*=theme],[class*=status-panel],[class*=reading]').length});
    const b=st();el.click();return{found:true,b};
  },id);
  await sleep(500);
  const a=await page.evaluate(()=>({t:(document.body.innerText||'').length,panels:document.querySelectorAll('[class*=toolbox],[class*=theme],[class*=status-panel],[class*=reading]').length}));
  console.log('#'+id+' '+JSON.stringify(r)+' after='+JSON.stringify(a)+' err='+(errs.join('||')||'无'));
}
console.log('=== 完成 ===');
process.exit(0);
