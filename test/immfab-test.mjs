import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
const st=()=>page.evaluate(()=>{const d=document.querySelector('.imm-drawer');const tabs=[...document.querySelectorAll('.imm-tab')];const vis=tabs.filter(x=>{const q=x.getBoundingClientRect();return q.width>2&&q.left>=0&&q.right<=innerWidth;});return{dLeft:d?Math.round(d.getBoundingClientRect().left):null,tabVis:vis.length,tabTotal:tabs.length,fab:(()=>{const f=document.getElementById('immFab');if(!f)return null;const r=f.getBoundingClientRect();return{w:Math.round(r.width),h:Math.round(r.height),left:Math.round(r.left),top:Math.round(r.top)};})()};});
console.log('BEFORE',JSON.stringify(await st()));
const fab=page.locator('#immFab');
try{await fab.click({timeout:2000});await sleep(900);console.log('immFab点击成功 AFTER',JSON.stringify(await st()));}
catch(e){console.log('immFab点击异常:',String(e).slice(0,180));}
// 逐个点 Tab
const tabs=['众生相','羁绊图','境界梯','藏宝阁','编年史','传书','倒计时','名场面','战报','天道','界专属','世界线'];
let ok=0;for(const t of tabs){try{const b2=page.locator('.imm-tab').filter({hasText:t}).first();await b2.click({timeout:1500});await sleep(180);ok++;}catch(e){console.log('  Tab失败 '+t+':',String(e).slice(0,70));}}
console.log('Tab逐个点击成功:',ok+'/12');
console.log('pageerror:',errs.join('||')||'无');
process.exit(0);
