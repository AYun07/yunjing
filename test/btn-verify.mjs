import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
const clickTest=async(p,label,wait)=>{
  await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});await sleep(wait);
  const loc=page.locator('button,a').filter({hasText:label}).first();
  const cnt=await loc.count();
  const before=await page.evaluate(()=>({len:(document.body.innerText||'').length,toast:document.querySelectorAll('[class*=toast]').length,url:location.href}));
  let ok=false,err='';
  try{await loc.click({timeout:2500});ok=true;await sleep(600);}catch(e){err=String(e).slice(0,100);}
  const after=await page.evaluate(()=>({len:(document.body.innerText||'').length,toast:document.querySelectorAll('[class*=toast]').length,url:location.href}));
  console.log(label+' ['+p+'] cnt='+cnt+' clicked='+ok+(err?' err='+err:'')+' before='+JSON.stringify(before)+' after='+JSON.stringify(after));
};
// 设置页
await clickTest('settings.html','存当前为新档',2200);
await clickTest('settings.html','切到选中档',2200);
await clickTest('settings.html','检查更新',2200);
await clickTest('settings.html','清理运行缓存',2200);
// 小云页
await clickTest('xiaoyun.html','前往原创工坊',2200);
await clickTest('xiaoyun.html','让小云开工',2200);
await clickTest('xiaoyun.html','授权 / 自检',2200);
// 向导态顶栏
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
for(const id of ['panelToggle','themeBtn','readingToggle','toolboxBtn']){
  const loc=page.locator('#'+id);const cnt=await loc.count();
  const before=await page.evaluate(()=>({len:(document.body.innerText||'').length,dlg:document.querySelectorAll('[class*=dialog],[class*=panel]:not(.panel-section):not(.panel-utils)').length}));
  let ok=false,err='';try{await loc.click({timeout:2000});ok=true;await sleep(500);}catch(e){err=String(e).slice(0,80);}
  const after=await page.evaluate(()=>({len:(document.body.innerText||'').length,dlg:document.querySelectorAll('[class*=dialog],[class*=panel]:not(.panel-section):not(.panel-utils)').length}));
  console.log('#'+id+' cnt='+cnt+' clicked='+ok+(err?' err='+err:'')+' before='+JSON.stringify(before)+' after='+JSON.stringify(after));
}
console.log('pageerror:',errs.join('||')||'无');
process.exit(0);
