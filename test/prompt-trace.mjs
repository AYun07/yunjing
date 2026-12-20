import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
let errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,300)+'\n'+(e.stack||'').split('\n').slice(0,4).join('\n')));
page.on('dialog',async d=>{console.log('  [原生dialog]',d.type(),(d.message()||'').slice(0,40));try{await d.dismiss();}catch(e){}});
await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'});await sleep(2000);
console.log('UIDialog=',await page.evaluate(()=>!!(window.UIDialog&&window.UIDialog.prompt)));
// 打开存档书架
const shelf=page.locator('#openShelfBtn');
if(await shelf.count()){await shelf.click({timeout:1500}).catch(()=>{});await sleep(800);}
console.log('书架打开后按钮:',await page.evaluate(()=>[...document.querySelectorAll('button')].map(e=>(e.textContent||'').trim()).filter(t=>/档|新书|新档|开新/.test(t)).slice(0,10)));
// 逐个点存档类按钮
for(const label of ['存当前为新档','开新书','切到选中档']){
  errs=[];
  const loc=page.locator('button').filter({hasText:label}).first();
  const cnt=await loc.count();
  if(cnt){await loc.click({timeout:1500}).catch(()=>{});await sleep(700);}
  const uidlg=await page.evaluate(()=>document.querySelectorAll('.ui-dialog,.modal-overlay').length);
  console.log('['+label+'] cnt='+cnt+' 应用内弹窗='+uidlg+' err='+(errs.join(' || ')||'无'));
  await page.evaluate(()=>{document.querySelectorAll('.ui-dialog .modal-close,[data-act=cancel]').forEach(e=>{try{e.click();}catch(x){}});});
}
process.exit(0);
