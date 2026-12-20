import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
await page.evaluate(()=>{try{window.ImmersiveSuite&&window.ImmersiveSuite.init&&window.ImmersiveSuite.init();window.ImmersiveSuite&&window.ImmersiveSuite.toggle&&window.ImmersiveSuite.toggle(true);}catch(e){}}).catch(()=>{});await sleep(900);
const drawerText=()=>page.evaluate(()=>{const d=document.querySelector('.imm-drawer');return d?{len:(d.innerText||'').length,txt:(d.innerText||'').trim().slice(0,220),children:[...d.children].map(c=>(c.className||'').toString().slice(0,20))}:null;});
console.log('激活后 drawer:',JSON.stringify(await drawerText()));
for(const t of ['众生相','羁绊图','藏宝阁']){
  const loc=page.locator('.imm-tab').filter({hasText:t}).first();
  try{await loc.click({timeout:1800,force:true});await sleep(500);console.log('\n['+t+'] drawer:',JSON.stringify(await drawerText()));}
  catch(e){console.log(t+' 点击异常:',String(e).slice(0,90));}
}
// 检查 openTab 是否存在及调用结果
const api=await page.evaluate(()=>({openTab:typeof window.ImmersiveSuite?.openTab,state:window.ImmersiveSuite?._state?Object.keys(window.ImmersiveSuite._state):null}));
console.log('\nAPI',JSON.stringify(api));
console.log('pageerror:',errs.join('||')||'无');
process.exit(0);
