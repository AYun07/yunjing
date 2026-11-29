/* 核实视口尺寸与 imm-rail 布局：Tab 是否溢出屏幕（真缺陷 or 窗口太窄） */
import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333', BASE='http://127.0.0.1:18760';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP); const ctx=b.contexts()[0];
const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
async function goto(p,w){await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});await sleep(w);}

await goto('studio.html?genre=wangyou',9000); await sleep(8500);
const layout=await page.evaluate(()=>{
  const rail=document.querySelector('.imm-rail');
  const tabs=[...document.querySelectorAll('.imm-tab')];
  const rr=rail?rail.getBoundingClientRect():null;
  return {
    viewport:{w:innerWidth,h:innerHeight},
    rail: rr?{left:rr.left,right:rr.right,w:rr.width,top:rr.top,overflowX:getComputedStyle(rail).overflowX,flexWrap:getComputedStyle(rail).flexWrap}:null,
    tabs: tabs.map(t=>{const r=t.getBoundingClientRect();return {txt:(t.innerText||'').trim().replace(/\s+/g,'').slice(0,6),left:Math.round(r.left),right:Math.round(r.right),w:Math.round(r.width)};}),
    maxRight: Math.max(...tabs.map(t=>t.getBoundingClientRect().right)),
    overflowCount: tabs.filter(t=>t.getBoundingClientRect().right>innerWidth||t.getBoundingClientRect().left<0).length,
  };
});
console.log('=== 视口与 imm-rail 布局 ===');
console.log('viewport:',JSON.stringify(layout.viewport));
console.log('rail:',JSON.stringify(layout.rail));
console.log('tab 数:',layout.tabs.length,' 最大右边界:',Math.round(layout.maxRight),' 溢出Tab数:',layout.overflowCount);
console.log('tabs:',JSON.stringify(layout.tabs));

/* 打开性格面板路径 */
await page.evaluate(()=>{try{const fw=window.storyFramework;if(fw&&fw.storyState){fw.storyState.isStoryStarted=true;fw.storyState.conversationHistory=fw.storyState.conversationHistory||[{role:'assistant',content:'x'}];}}catch(e){}const w=document.getElementById('setupWrap'),c=document.getElementById('chatArea');if(w)w.style.display='none';if(c)c.style.display='flex';}).catch(()=>{});
await sleep(300);
const before=await page.evaluate(()=>{const c=[...document.querySelectorAll('.cs-trait')];return {total:c.length,vis:c.filter(e=>e.getBoundingClientRect().width>2).length};});
// 逐个点可能的面板入口（真实 locator click）
for(const key of ['toolboxBtn','panelToggle','rpgFab','csLook','themeBtn']){
  try{const loc=page.locator('#'+key);if(await loc.count()){await loc.click({timeout:1200});await sleep(500);const v=await page.evaluate(()=>[...document.querySelectorAll('.cs-trait')].filter(e=>e.getBoundingClientRect().width>2).length);console.log('点 '+key+' 后可见芯片:',v);}}catch(e){}
}
const after=await page.evaluate(()=>{const c=[...document.querySelectorAll('.cs-trait')];const v=c.filter(e=>e.getBoundingClientRect().width>2);return {vis:v.length,first:v[0]?(v[0].innerText||'').trim():null,wrapVis:v[0]?v[0].closest('[id]')?.id:null};});
console.log('=== 芯片 before/after ===',JSON.stringify(before),'->',JSON.stringify(after));
if(after.vis>0){const loc=page.locator('.cs-trait').filter({hasText:after.first}).first();try{await loc.click({timeout:2000});console.log('芯片点击成功 on=',await loc.evaluate(el=>el.classList.contains('on')));}catch(e){console.log('芯片点击异常:',String(e).slice(0,140));}}
process.exit(0);
