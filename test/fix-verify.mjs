import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
let errs=[];const dialogs=[];
page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
page.on('dialog',async d=>{dialogs.push('native:'+(d.message()||'').slice(0,30));try{await d.dismiss();}catch(e){}});
// 1. 存新档：应弹出应用内 UIDialog（.ui-dialog / .modal-overlay），不抛 prompt 错
await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'});await sleep(2000);
errs=[];
await page.locator('button').filter({hasText:'存当前为新档'}).first().click({timeout:2000}).catch(()=>{});
await sleep(800);
const uidlg=await page.evaluate(()=>document.querySelectorAll('.ui-dialog,.modal-overlay').length);
const promptErr=errs.some(e=>/prompt\(\) is and will not be supported/.test(e));
console.log('存新档 → 应用内弹窗数='+uidlg+' 原生prompt错误='+promptErr+' pageerror='+(errs.join('||')||'无'));
// 关闭应用内弹窗
await page.evaluate(()=>{document.querySelectorAll('.ui-dialog .modal-close,[data-act=cancel]').forEach(e=>{try{e.click();}catch(x){}});});
await sleep(300);
// 2. 小云自定义芯片：应弹应用内 UIDialog
await page.goto(BASE+'/xiaoyun.html',{waitUntil:'domcontentloaded'});await sleep(2000);
const go=page.locator('button').filter({hasText:'打开造物工坊'}).first();if(await go.count()){await go.click({timeout:1500}).catch(()=>{});await sleep(900);}
errs=[];
const chip=page.locator('span.chip,.chip,[class*=chip]').filter({hasText:'自定义'}).first();
if(await chip.count()){await chip.click({timeout:1500}).catch(()=>{});await sleep(500);}
const uidlg2=await page.evaluate(()=>document.querySelectorAll('.ui-dialog,.modal-overlay').length);
console.log('小云自定义芯片 → 应用内弹窗数='+uidlg2+' pageerror='+(errs.join('||')||'无'));
// 3. 各页 UIDialog 全局可用性
for(const p of ['settings.html','xiaoyun.html','index.html','studio.html?genre=wangyou']){
  await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});await sleep(1200);
  const has=await page.evaluate(()=>!!(window.UIDialog&&window.UIDialog.prompt));
  console.log('UIDialog 可用 ['+p+'] = '+has);
}
console.log('=== 验证完成 ===');
process.exit(0);
