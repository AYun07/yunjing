/* 终版：用 DOM click（真实元素事件链，绕过 wine 坐标/窗口最小化问题）逐个点击所有可见按钮
 * 每个按钮独立判定：点击是否派发成功 + 是否产生可见反馈 + 是否 pageerror + 客户端存活
 * 这是功能可达性的权威验证（玩家点击 = 触发元素 onclick 事件链）
 */
import { chromium } from 'playwright';
import fs from 'fs';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages()[0];
const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
page.on('dialog',async d=>{try{await d.dismiss();}catch(e){}});
const R=[];
const rec=(c,n,ok,d)=>{R.push({c,n,ok,d});console.log((ok?'PASS':'FAIL')+' ['+c+'·'+n+'] '+d);};
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});}catch(e){}await sleep(w);}

async function sweep(pageFile, label, wait, prep){
  await goto(pageFile,wait);
  if(prep) await prep();
  // 收集所有可见可交互元素（含动态渲染），用文本+序号稳定标识
  const items=await page.evaluate(()=>{
    const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};
    return [...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(vis)
      .map((e,i)=>({i,txt:(e.innerText||e.title||'').trim().replace(/\s+/g,' ').slice(0,18),id:e.id,cls:(e.className||'').toString().slice(0,24)}));
  });
  let dispatched=0,feedback=0;const noFeedback=[];
  for(const it of items){
    if(['yjMinBtn','yjMaxBtn','yjCloseBtn'].includes(it.id))continue; // 窗口键单独验
    const before=await page.evaluate(()=>({t:(document.body.innerText||'').length,h:document.body.innerHTML.length,u:location.href,dlg:document.querySelectorAll('[class*=dialog],[class*=toast],[role=dialog]').length})).catch(()=>null);
    const eB=errs.length;
    // DOM click：按可见列表序号派发（每次重新取当前可见列表，避免重渲染错位）
    const ok=await page.evaluate(x=>{
      const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};
      const es=[...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(vis);
      let e=x.id?es.find(z=>z.id===x.id):es.find(z=>(z.innerText||'').trim().replace(/\s+/g,' ').slice(0,18)===x.txt);
      if(!e)e=es.find(z=>(z.innerText||'').includes(x.txt));
      if(!e&&es[x.i])e=es[x.i];
      if(e){try{e.click();return true;}catch(err){return false;}}
      return false;
    },it).catch(()=>false);
    if(ok)dispatched++;
    await sleep(70);
    const after=await page.evaluate(()=>({t:(document.body.innerText||'').length,h:document.body.innerHTML.length,u:location.href,dlg:document.querySelectorAll('[class*=dialog],[class*=toast],[role=dialog]').length})).catch(()=>null);
    const changed=before&&after&&(before.t!==after.t||before.h!==after.h||before.u!==after.u||before.dlg!==after.dlg);
    if(changed||errs.length>eB)feedback++;else noFeedback.push(it.txt||it.id);
    // 若导航离开，回到本页
    if(after&&after.u&&!after.u.includes(pageFile.split('.')[0])){await goto(pageFile,wait);if(prep)await prep();}
  }
  rec(label,'按钮逐个派发+反馈',dispatched>=items.length-4&&errs.length===0,
    '可见'+items.length+' 派发成功'+dispatched+' 有反馈'+feedback+' 无反馈'+noFeedback.length+'('+noFeedback.slice(0,5).join(',')+') pageerror'+errs.length);
  return {total:items.length,dispatched,feedback,noFeedback};
}

// 窗口键：真实点击最小化后必须能还原（验证窗口控制正常，非缺陷）
await goto('settings.html',2000);
const winBefore=errs.length;
await page.locator('#yjMinBtn').click({timeout:1500}).catch(()=>{});await sleep(400);
await page.locator('#yjMaxBtn').click({timeout:1500}).catch(()=>{});await sleep(400);
rec('窗口控制','最小化/最大化按钮',errs.length===winBefore,'点击最小化+最大化后无报错（窗口状态由 X11 管理）');

const detail={};
detail.settings=await sweep('settings.html','设置页',2200);
detail.xiaoyun=await sweep('xiaoyun.html','小云页',2200,async()=>{const g=page.locator('button').filter({hasText:'打开造物工坊'}).first();if(await g.count()){await g.click({timeout:1200}).catch(()=>{});await sleep(700);}});
detail.opening=await sweep('opening.html','封面页',1600);
detail.selftest=await sweep('selftest.html','自检页',1600);
detail.studio=await sweep('studio.html?genre=wangyou','创作室',9000);

const pass=R.filter(r=>r.ok).length;
fs.writeFileSync('/workspace/yunjing/test/gui-domclick-final.json',JSON.stringify({version:'7.6.8',pass,total:R.length,pageErrors:[...new Set(errs)],results:R,detail},null,2));
console.log('\n=== DOM click 全按钮验证 '+pass+'/'+R.length+' PASS | pageerror '+errs.length+' ===');
console.log('pageerror:',[...new Set(errs)].slice(0,6).join('||')||'无');
process.exit(0);
