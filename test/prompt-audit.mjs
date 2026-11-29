import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
let errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
// dialog 会阻塞，自动接受
page.on('dialog',async d=>{try{await d.accept('测试');}catch(e){}});
async function step(pageFile,label,act){
  await page.goto(BASE+'/'+pageFile,{waitUntil:'domcontentloaded'});await sleep(2000);
  errs=[];
  try{await act();await sleep(700);}catch(e){}
  console.log(label+' → pageerror: '+(errs.length?[...new Set(errs)].join(' || '):'无'));
}
await step('settings.html','设置页·存当前为新档',async()=>{await page.locator('button').filter({hasText:'存当前为新档'}).first().click({timeout:2000}).catch(()=>{});});
await step('settings.html','设置页·模型档位存档(msSave)',async()=>{await page.evaluate(()=>{try{window.ConfigModal&&window.ConfigModal.msSave&&window.ConfigModal.msSave();}catch(e){}});});
await step('xiaoyun.html','小云页·＋自定义芯片',async()=>{const go=page.locator('button').filter({hasText:'打开造物工坊'}).first();if(await go.count()){await go.click({timeout:1500}).catch(()=>{});await sleep(600);}await page.evaluate(()=>{const a=[...document.querySelectorAll('span.chip,.chip,[class*=chip]')].find(e=>(e.textContent||'').includes('自定义'));if(a)a.click();});});
await step('studio.html?genre=wangyou','创作室·状态字段编辑',async()=>{await sleep(6000);await page.evaluate(()=>{try{const f=window.StatusSchema; if(f&&f.editField){const k=(f.activeGroups?f.activeGroups()[0]?.fields?.[0]?.k:null);if(k)f.editField(k);}}catch(e){}});});
await step('studio.html?genre=wangyou','创作室·云起仓库(uiRepo)',async()=>{await sleep(6000);await page.evaluate(()=>{try{window.YunqiSync&&window.YunqiSync.uiRepo&&window.YunqiSync.uiRepo();}catch(e){}});});
console.log('=== 审计完成 ===');
process.exit(0);
