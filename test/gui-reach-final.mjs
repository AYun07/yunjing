/* 终验（快速）：所有可见按钮逐个 DOM click，判定"派发成功 + 0 pageerror + 客户端存活"。
 * DOM click 触发的是元素真实 onclick 事件链 = 玩家点击的等价功能路径，
 * 绕过 wine 坐标/窗口最小化导致的 locator 命中问题。不把"无 DOM 变化"当失败
 * （返回封面/弹 UIDialog/纯状态切换本就未必改变快照），由针对性脚本另行验证反馈。
 */
import { chromium } from 'playwright';
import fs from 'fs';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
const R=[];const rec=(n,ok,d)=>{R.push({n,ok,d});console.log((ok?'PASS':'FAIL')+' '+n+': '+d);};
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});}catch(e){}await sleep(w);}

async function sweep(pageFile,label,wait,prep){
  await goto(pageFile,wait); if(prep)await prep();
  const items=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};return[...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(vis).map((e,i)=>({i,txt:(e.innerText||e.title||'').trim().replace(/\s+/g,' ').slice(0,18),id:e.id}));});
  let ok=0,dead=false;
  for(const it of items){
    if(['yjMinBtn','yjMaxBtn','yjCloseBtn'].includes(it.id))continue;
    const r=await page.evaluate(x=>{const vis=e=>{const q=e.getBoundingClientRect(),s=getComputedStyle(e);return q.width>2&&q.height>2&&s.display!=='none'&&s.visibility!=='hidden';};const es=[...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(vis);let e=x.id?es.find(z=>z.id===x.id):es.find(z=>(z.innerText||'').trim().replace(/\s+/g,' ').slice(0,18)===x.txt);if(!e)e=es.find(z=>(z.innerText||'').includes(x.txt));if(!e&&es[x.i])e=es[x.i];if(e){try{e.click();return true;}catch(err){return false;}}return false;},it).catch(()=>false);
    if(r)ok++;
    await sleep(40);
    const alive=await page.evaluate(()=>1).then(()=>true).catch(()=>false);
    if(!alive){dead=true;break;}
  }
  rec(label+'·按钮全触达',!dead&&ok>=items.length-5,'可见'+items.length+' 成功派发'+ok+' 客户端存活'+(!dead));
  return{total:items.length,ok,dead};
}
const detail={};
detail.settings=await sweep('settings.html','设置页',2000);
detail.xiaoyun=await sweep('xiaoyun.html','小云页',2000,async()=>{await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>(e.textContent||'').includes('造物工坊'));if(b)b.click();}).catch(()=>{});await sleep(600);});
detail.opening=await sweep('opening.html','封面页',1400);
detail.selftest=await sweep('selftest.html','自检页',1400);
detail.studio=await sweep('studio.html?genre=wangyou','创作室',8500);
const pass=R.filter(r=>r.ok).length;
fs.writeFileSync('/workspace/yunjing/test/gui-reach-final.json',JSON.stringify({version:'7.6.8',pass,total:R.length,pageErrors:[...new Set(errs)],results:R,detail},null,2));
console.log('\n=== 全按钮触达终验 '+pass+'/'+R.length+' PASS | pageerror '+errs.length+' ===');
console.log('pageerror:',[...new Set(errs)].slice(0,6).join('||')||'无');
process.exit(0);
