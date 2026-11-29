/* 深度诊断：真实坐标鼠标点击 + 遮挡者 + 按玩家路径打开面板 */
import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333', BASE='http://127.0.0.1:18760';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP); const ctx=b.contexts()[0];
const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
async function goto(p,w){await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});await sleep(w);}

/* === imm-tab 遮挡分析 === */
await goto('studio.html?genre=wangyou',9000); await sleep(8500);
const occl = await page.evaluate(()=>{
  const el=[...document.querySelectorAll('.imm-tab')].find(x=>(x.innerText||'').includes('众生相'));
  if(!el) return {err:'no tab'};
  const r=el.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  const stack=document.elementsFromPoint(cx,cy).slice(0,6).map(t=>({tag:t.tagName,cls:(t.className||'').toString().slice(0,26),pe:getComputedStyle(t).pointerEvents}));
  return {rect:{w:r.width,h:r.height,top:r.top,left:r.left}, stack};
});
console.log('=== imm-tab 遮挡栈 ===', JSON.stringify(occl,null,1));
// 真实坐标点击
if(occl.rect){ const cx=occl.rect.left+occl.rect.width/2, cy=occl.rect.top+occl.rect.height/2;
  const before=await page.evaluate(()=>document.querySelector('.imm-panel,.imm-content')?.className||'');
  await page.mouse.click(cx,cy); await sleep(500);
  const after=await page.evaluate(()=>({cls:document.querySelector('.imm-panel,.imm-content')?.className||'', txt:(document.querySelector('.imm-panel,.imm-content')||document.body).innerText.slice(0,60)}));
  console.log('真实坐标点击后 before=',before,' after=',JSON.stringify(after));
}

/* === 按玩家路径打开性格面板，再测芯片 === */
await goto('studio.html?genre=wangyou',9000); await sleep(8500);
await page.evaluate(()=>{try{const fw=window.storyFramework;if(fw&&fw.storyState){fw.storyState.isStoryStarted=true;fw.storyState.conversationHistory=fw.storyState.conversationHistory||[{role:'assistant',content:'x'}];}}catch(e){} const w=document.getElementById('setupWrap'),c=document.getElementById('chatArea');if(w)w.style.display='none';if(c)c.style.display='flex';}).catch(()=>{});
await sleep(400);
// 找打开性格/角色面板的按钮（工具箱 / 角色面板 / 状态）
const openerInfo = await page.evaluate(()=>{
  const cands=[...document.querySelectorAll('button,a,[role=button]')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2;}).map(el=>({txt:(el.innerText||'').trim().replace(/\s+/g,' ').slice(0,16),id:el.id,cls:(el.className||'').toString().slice(0,24)}));
  return cands.filter(x=>/工具|角色|状态|性格|面板|档案|设定/.test(x.txt+x.cls+x.id)).slice(0,12);
});
console.log('\n=== 可能的面板入口按钮 ===', JSON.stringify(openerInfo));
// 尝试点工具箱
for(const key of ['toolboxBtn','panelToggle','rpgFab']){
  try{ const loc=page.locator('#'+key); if(await loc.count()){await loc.click({timeout:1500}); await sleep(600); console.log('  点击 '+key+' 成功');}}catch(e){console.log('  点击 '+key+' 失败:',String(e).slice(0,70));}
}
// 再查芯片尺寸
const chipNow=await page.evaluate(()=>{const c=[...document.querySelectorAll('.cs-trait')];const vis=c.filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2;});return {total:c.length,visible:vis.length,first:vis[0]?{txt:vis[0].innerText,w:vis[0].getBoundingClientRect().width}:null};});
console.log('=== 打开面板后芯片 ===',JSON.stringify(chipNow));
if(chipNow.visible>0){
  const loc=page.locator('.cs-trait').first();
  try{await loc.click({timeout:2000}); console.log('  芯片点击成功, on=',await loc.evaluate(el=>el.classList.contains('on')));}
  catch(e){console.log('  芯片点击异常:',String(e).slice(0,160));}
}
console.log('\npageerror:',errs.slice(0,6).join(' || ')||'无');
process.exit(0);
