import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
const dump=tag=>page.evaluate(t=>{const r=document.querySelector('.imm-rail');const rr=r?r.getBoundingClientRect():null;const tabs=[...document.querySelectorAll('.imm-tab')];const vis=tabs.filter(x=>{const q=x.getBoundingClientRect();return q.width>2&&q.left>=0&&q.right<=innerWidth;});return{tag:t,body:document.body.className,railLeft:rr?Math.round(rr.left):null,railRight:rr?Math.round(rr.right):null,parent:r?.parentElement?.className||'',tabTotal:tabs.length,tabVisible:vis.length,panel:document.querySelector('.imm-panel')?.className||'none'};},tag);
console.log('向导态',JSON.stringify(await dump('setup')));
// 模拟真实开笔后的游玩态：移除 in-setup，显示 chatArea，隐藏 setupWrap
await page.evaluate(()=>{document.body.classList.remove('in-setup');const w=document.getElementById('setupWrap'),c=document.getElementById('chatArea');if(w)w.style.display='none';if(c)c.style.display='flex';try{const fw=window.storyFramework;if(fw&&fw.storyState){fw.storyState.isStoryStarted=true;fw.storyState.conversationHistory=[{role:'assistant',content:'（测试态）'}];}}catch(e){}}).catch(()=>{});
await sleep(1000);
console.log('游玩态',JSON.stringify(await dump('play')));
// 尝试点众生相 Tab
const tab=page.locator('.imm-tab').filter({hasText:'众生相'}).first();
try{await tab.click({timeout:2000});await sleep(500);console.log('Tab点击成功, panel=',await page.evaluate(()=>document.querySelector('.imm-panel')?.className||'none'));}
catch(e){console.log('Tab点击异常:',String(e).slice(0,140));}
console.log('pageerror:',errs.join('||')||'无');
process.exit(0);
