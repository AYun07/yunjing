/* 验证：① 向导态直接测芯片可见+点击 ② 点沉浸按钮后 rail 滑入 + Tab 可点 */
import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333', BASE='http://127.0.0.1:18760';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP); const ctx=b.contexts()[0];
const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const errs=[]; page.on('pageerror',e=>errs.push(String(e).slice(0,140)));
async function goto(p,w){await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});await sleep(w);}

/* ① 向导态（不隐藏任何区）芯片 */
await goto('studio.html?genre=wangyou',9000); await sleep(8500);
await page.evaluate(()=>{try{window.YJLazy&&window.YJLazy.prefetchDemand&&window.YJLazy.prefetchDemand();window.YJLazy&&window.YJLazy.ensure&&window.YJLazy.ensure('PersonalityCodex');}catch(e){}}).catch(()=>{});
await sleep(2000);
const chip=await page.evaluate(()=>{const c=[...document.querySelectorAll('.cs-trait')];const v=c.filter(e=>e.getBoundingClientRect().width>2);return {total:c.length,vis:v.length,first:v[0]?(v[0].innerText||'').trim():null,wrap:v[0]?v[0].closest('[id]')?.id||v[0].parentElement?.id:null};});
console.log('=== 向导态芯片 ===',JSON.stringify(chip));
if(chip.vis>0){
  const loc=page.locator('.cs-trait').first();
  try{await loc.click({timeout:2000});console.log('芯片点击成功, on=',await loc.evaluate(el=>el.classList.contains('on')));}
  catch(e){console.log('芯片点击异常:',String(e).slice(0,180));}
  // 全选/清空
  for(const id of ['csTraitAll','csTraitNone']){try{const l=page.locator('#'+id);if(await l.count()){await l.click({timeout:1200});console.log('点 '+id+' 成功, on数=',await page.evaluate(()=>document.querySelectorAll('.cs-trait.on').length));}}catch(e){console.log('点 '+id+' 异常:',String(e).slice(0,90));}}
}

/* ② 沉浸按钮激活 rail */
await goto('studio.html?genre=wangyou',9000); await sleep(8500);
const railBefore=await page.evaluate(()=>{const r=document.querySelector('.imm-rail');return r?Math.round(r.getBoundingClientRect().left):null;});
const readBtn=page.locator('#readingToggle');
let readClicked=false;
if(await readBtn.count()){try{await readBtn.click({timeout:1500});readClicked=true;await sleep(700);}catch(e){console.log('沉浸按钮点击异常:',String(e).slice(0,120));}}
const railAfter=await page.evaluate(()=>{const r=document.querySelector('.imm-rail');if(!r)return null;const rr=r.getBoundingClientRect();return {left:Math.round(rr.left),vw:innerWidth,tabVis:[...document.querySelectorAll('.imm-tab')].filter(t=>{const q=t.getBoundingClientRect();return q.left>=0&&q.right<=innerWidth&&q.width>2;}).length};});
console.log('=== 沉浸激活 rail left ===',railBefore,'->',JSON.stringify(railAfter),' buttonClicked=',readClicked);
if(railAfter&&railAfter.tabVis>0){
  const tab=page.locator('.imm-tab').filter({hasText:'众生相'}).first();
  try{await tab.click({timeout:1800});console.log('Tab 众生相点击成功');const panel=await page.evaluate(()=>{const p=document.querySelector('.imm-panel,.imm-content,[class*=imm-body]');return p?{cls:p.className,txtLen:(p.innerText||'').length}:null;});console.log('面板:',JSON.stringify(panel));}
  catch(e){console.log('Tab 点击异常:',String(e).slice(0,160));}
}
console.log('pageerror:',errs.slice(0,5).join(' || ')||'无');
process.exit(0);
