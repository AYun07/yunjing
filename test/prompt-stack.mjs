import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
let errs=[];page.on('pageerror',e=>errs.push({msg:String(e).slice(0,120),stack:(e.stack||'').split('\n').slice(0,5).join(' | ')}));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
await page.goto(BASE+'/settings.html',{waitUntil:'domcontentloaded'});await sleep(2200);
console.log('UIDialog=',await page.evaluate(()=>!!window.UIDialog?.prompt));
// 真实路径：先开书架
await page.locator('#openShelfBtn').click({timeout:1500}).catch(()=>{});await sleep(700);
const btns=await page.evaluate(()=>[...document.querySelectorAll('button')].map(e=>({t:(e.textContent||'').trim(),oc:(e.getAttribute('onclick')||'')})).filter(x=>/档|新书|开新/.test(x.t)).slice(0,8));
console.log('存档按钮:',JSON.stringify(btns));
// 逐个点，带栈
for(const label of ['存当前为新档','开新书','切到选中档','删除']){
  errs=[];
  const r=await page.evaluate(l=>{const es=[...document.querySelectorAll('button')];const e=es.find(z=>(z.textContent||'').trim().includes(l));if(e){e.click();return (e.getAttribute('onclick')||'no-onclick');}return 'NOT_FOUND';},label);
  await sleep(600);
  console.log('['+label+'] onclick='+r+' errs='+JSON.stringify(errs));
}
process.exit(0);
