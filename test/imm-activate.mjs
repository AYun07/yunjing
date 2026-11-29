import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
// 探查全局对象与存档
const probe=await page.evaluate(()=>({
  globals:['ImmersiveSuite','ImmersionPlus','storyFramework','StoryFramework','YJLazy'].filter(k=>!!window[k]),
  immFabCS:(()=>{const f=document.getElementById('immFab');return f?{display:getComputedStyle(f).display,opacity:getComputedStyle(f).opacity,vis:getComputedStyle(f).visibility}:null;})(),
  lsKeys:Object.keys(localStorage).slice(0,30),
  saveKeys:Object.keys(localStorage).filter(k=>/save|story|world|hero|trait|progress/i.test(k)),
  immApi:window.ImmersiveSuite?Object.keys(window.ImmersiveSuite).slice(0,20):null,
}));
console.log('PROBE',JSON.stringify(probe,null,1));
// 尝试真实激活 ImmersiveSuite
const act=await page.evaluate(()=>{
  const out=[];
  try{
    if(window.ImmersiveSuite){
      out.push('has init:'+typeof window.ImmersiveSuite.init+' open:'+typeof window.ImmersiveSuite.open+' toggle:'+typeof window.ImmersiveSuite.toggle);
      if(typeof window.ImmersiveSuite.init==='function'){try{window.ImmersiveSuite.init();out.push('init() ok');}catch(e){out.push('init err:'+e.message);}}
      if(typeof window.ImmersiveSuite.toggle==='function'){try{window.ImmersiveSuite.toggle(true);out.push('toggle(true) ok');}catch(e){out.push('toggle err:'+e.message);}}
    } else out.push('no ImmersiveSuite');
  }catch(e){out.push('err:'+e.message);}
  return out;
});
console.log('ACTIVATE',JSON.stringify(act));
await sleep(800);
const after=await page.evaluate(()=>{const d=document.querySelector('.imm-drawer');const tabs=[...document.querySelectorAll('.imm-tab')];const vis=tabs.filter(x=>{const q=x.getBoundingClientRect();return q.width>2&&q.left>=0&&q.right<=innerWidth;});const f=document.getElementById('immFab');const fr=f?f.getBoundingClientRect():null;return{dLeft:d?Math.round(d.getBoundingClientRect().left):null,tabVis:vis.length,fab:fr?{w:Math.round(fr.width),h:Math.round(fr.height)}:null};});
console.log('AFTER',JSON.stringify(after));
console.log('pageerror:',errs.slice(0,5).join('||')||'无');
process.exit(0);
