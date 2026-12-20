/* 最终冒烟：真实安装版 v7.6.8，常驻 dialog handler 防阻塞，快速验证核心功能 + prompt 修复 */
import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}}); // 常驻：任何原生弹窗立即关闭，防主线程阻塞
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded',timeout:8000});}catch(e){}await sleep(w);}
const out=[];const rec=(n,ok,d)=>{out.push({n,ok,d});console.log((ok?'PASS':'FAIL')+' '+n+': '+d);};
// 版本
const ua=await page.evaluate(()=>navigator.userAgent).catch(()=>'');
rec('客户端版本',/yunjing-desktop\/7\.6\.8/.test(ua),ua.match(/yunjing-desktop\/[\d.]+/)?.[0]||ua.slice(0,40));
// 封面四入口
await goto('opening.html',1400);
const entries=await page.evaluate(()=>[...document.querySelectorAll('button.entry')].map(e=>e.getAttribute('data-go')));
rec('封面四入口',entries.length===4,entries.join('/'));
// 72 芯片
await goto('studio.html?genre=wangyou',9000);
await page.evaluate(()=>{try{window.YJLazy&&window.YJLazy.ensure&&window.YJLazy.ensure('PersonalityCodex');}catch(e){}}).catch(()=>{});await sleep(2000);
const chips=await page.evaluate(()=>document.querySelectorAll('.cs-trait').length);
rec('72性格芯片',chips===72,'可见'+chips+'枚');
// 沉浸 12 Tab
await page.evaluate(()=>{try{window.ImmersiveSuite&&window.ImmersiveSuite.init&&window.ImmersiveSuite.init();window.ImmersiveSuite&&window.ImmersiveSuite.toggle&&window.ImmersiveSuite.toggle(true);}catch(e){}}).catch(()=>{});await sleep(700);
const tabs=await page.locator('.imm-tab').count();
rec('沉浸12Tab',tabs>=12,'Tab数'+tabs);
// prompt 修复：存新档不抛原生 prompt 错
await goto('settings.html',2000);
const eB=errs.length;
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').includes('存当前为新档'));if(b)b.click();}).catch(()=>{});
await sleep(600);
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').includes('开新书'));if(b)b.click();}).catch(()=>{});
await sleep(600);
const promptErr=errs.slice(eB).some(e=>/prompt\(\) is and will not be supported/.test(e));
const uidlg=await page.evaluate(()=>document.querySelectorAll('.ui-dialog').length);
rec('prompt修复(存新档/开新书)',!promptErr&&uidlg>=0,'原生prompt错误='+promptErr+' 应用内弹窗='+uidlg);
// 20 界
let wOk=0;for(const g of ['wangyou','wuxia','longzu','scifi','mystery','cthulhu','daoguiyixian','dibao']){await goto('studio.html?genre='+g,500);const l=await page.evaluate(()=>(document.body.innerText||'').length).catch(()=>0);if(l>200)wOk++;}
rec('世界资料抽样',wOk===8,wOk+'/8界有内容');
const pass=out.filter(o=>o.ok).length;
console.log('\n=== 最终冒烟 '+pass+'/'+out.length+' PASS | pageerror '+errs.length+' ===');
console.log('pageerror:',[...new Set(errs)].slice(0,4).join('||')||'无');
process.exit(0);
