import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
const cdp=await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled',{cacheDisabled:true}); // 禁用缓存
let errs=[];page.on('pageerror',e=>errs.push({msg:String(e).slice(0,120),stack:(e.stack||'').split('\n').slice(0,3).join(' | ')}));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
await page.goto(BASE+'/settings.html?nocache='+Date.now(),{waitUntil:'domcontentloaded'});await sleep(2200);
const code=await page.evaluate(async()=>{const r=await fetch('js/config-modal.js?v='+Date.now());const t=await r.text();return t.split('\n').slice(74,79).join('\n');}).catch(()=>'fetch fail');
console.log('页面实际加载的 msSave 代码:\n'+code);
await page.locator('#openShelfBtn').click({timeout:1500}).catch(()=>{});await sleep(600);
errs=[];
await page.evaluate(()=>{const e=[...document.querySelectorAll('button')].find(z=>(z.textContent||'').trim().includes('存当前为新档'));if(e)e.click();});
await sleep(700);
console.log('存新档 errs='+JSON.stringify(errs));
const uidlg=await page.evaluate(()=>document.querySelectorAll('.ui-dialog').length);
console.log('应用内弹窗数='+uidlg);
process.exit(0);
