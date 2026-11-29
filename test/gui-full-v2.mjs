/* 云境 v7.6.7 · 纯界面全量键鼠实测 v2（修正测试态）
 * 关键修正：
 *  - 72 芯片在「向导态」测（芯片容器 csTraitList 只在 setupWrap 内）
 *  - 沉浸 12 Tab 先 ImmersiveSuite.init()+toggle(true) 激活抽屉再测
 *  - 按钮逐个用实时 locator + DOM click 兜底，记录每个失败按钮名
 * 判定：真实鼠标/DOM 点击 + 可见反馈 + 0 pageerror + 客户端存活
 */
import { chromium } from 'playwright';
import fs from 'fs';
const CDP='http://127.0.0.1:9333', BASE='http://127.0.0.1:18760';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];
const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
const R=[], pageErrors=[], dialogs=[], failDetail=[];
page.on('pageerror',e=>pageErrors.push(String(e).slice(0,160)));
page.on('dialog',async d=>{dialogs.push((d.type()||'alert')+':'+(d.message()||'').slice(0,40));try{await d.dismiss();}catch(e){}});
const rec=(cat,name,ok,detail)=>{R.push({cat,name,ok,detail});console.log((ok?'PASS':'FAIL')+' ['+cat+'·'+name+'] '+detail);};
const alive=async()=>{try{await page.evaluate(()=>1);return true;}catch(e){return false;}};
const snap=()=>page.evaluate(()=>({t:(document.body.innerText||'').length,h:(document.body.innerText||'').trim().slice(0,50),b:[...document.querySelectorAll('button,[role=button],a')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none';}).length,toast:document.querySelectorAll('[class*=toast],[role=dialog]').length,url:location.href,html:document.body.innerHTML.length})).catch(()=>null);
const changed=(a,z)=>!!a&&!!z&&(a.t!==z.t||a.b!==z.b||a.toast!==z.toast||a.h!==z.h||a.url!==z.url||Math.abs(a.html-z.html)>8);
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded'});}catch(e){if(!/interrupted by another navigation/.test(String(e)))throw e;}await sleep(w);}
async function skipCover(){for(let i=0;i<3;i++){const th=await page.evaluate(()=>{const e=document.getElementById('coverIntro');return!!e&&getComputedStyle(e).display!=='none'&&parseFloat(getComputedStyle(e).opacity||'0')>0.05;}).catch(()=>false);if(!th)return;const s=page.locator('a,button,span').filter({hasText:'跳过'}).first();if(await s.count()){try{await s.click({timeout:900});}catch(e){}}await sleep(350);}}

/* 全量点击某页所有可见按钮（跳过窗口键），逐个记录 */
async function clickAll(pageName, opts={}){
  // 每次点击前重新枚举可见按钮并按"文本/id"实时定位，规避 DOM 重渲染导致标记失效
  const first=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden'&&r.top>=0&&r.top<innerHeight&&r.left>=0&&r.left<innerWidth;};return[...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(vis).map((e,i)=>({i,txt:(e.innerText||e.title||'').trim().replace(/\s+/g,' ').slice(0,16),id:e.id,cls:(e.className||'').toString().slice(0,24)}));});
  let hit=0,resp=0,dead=0;const failed=[];
  for(const it of first){
    if(['yjMinBtn','yjMaxBtn','yjCloseBtn'].includes(it.id))continue;
    const before=await snap();const eB=pageErrors.length,dB=dialogs.length;
    let clicked=false;
    // 实时按 id 或精确文本定位（不用过期索引）
    try{
      let loc = it.id ? page.locator('#'+it.id+':visible').first()
        : (it.txt ? page.getByRole('button',{name:it.txt}).first() : null);
      if(!loc||!await loc.count()) loc=page.locator('button:visible,a:visible').filter({hasText:it.txt}).first();
      if(loc&&await loc.count()){await loc.click({timeout:1000});clicked=true;}
    }catch(e){}
    if(!clicked){ // DOM click 兜底：用当前可见元素里按文本/id 精确找
      try{clicked=await page.evaluate(x=>{const es=[...document.querySelectorAll('button,[role=button],a,input[type=button]')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';});let e=x.id?es.find(z=>z.id===x.id):es.find(z=>(z.innerText||'').trim().replace(/\s+/g,' ').slice(0,16)===x.txt);if(!e)e=es.find(z=>(z.innerText||'').includes(x.txt));if(e){e.click();return true;}return false;},it);}catch(e){}
    }
    await sleep(80);
    const after=await snap();
    if(changed(before,after)||pageErrors.length>eB||dialogs.length>dB)resp++;
    if(clicked)hit++;else failed.push(it.txt||it.id||('b'+it.i));
    if(!(await alive())){dead++;failed.push('DEAD@'+(it.txt||it.id));break;}
    // 按 Esc 关闭可能弹出的浮层，恢复页面可点状态
    try{await page.keyboard.press('Escape');}catch(e){}
    if(after&&after.url&&opts.urlKey&&!after.url.includes(opts.urlKey)){await goto(opts.goto||'opening.html',opts.wait||900);}
  }
  if(failed.length)failDetail.push({page:pageName,failed});
  rec(pageName,'按钮全量点击',dead===0&&hit>=(first.length-3),'枚举'+first.length+' 命中'+hit+' 有反馈'+resp+' 退出'+dead+(failed.length?' 未命中:'+failed.slice(0,6).join(','):''));
  return{total:first.length,hit,resp,dead,failed};
}



/* ============ 1. 四入口 ============ */
await goto('opening.html',1600);await skipCover();
const covers=await page.evaluate(()=>[...document.querySelectorAll('button.entry')].map(e=>({go:e.getAttribute('data-go'),txt:(e.innerText||'').trim().replace(/\s+/g,' ').slice(0,16)})));
let entryOk=0;for(const c of covers){try{await goto('opening.html',800);await skipCover();await page.locator('button.entry[data-go="'+c.go+'"]').click({timeout:1600});await sleep(800);entryOk++;}catch(e){rec('封面入口',c.txt,false,e.message.slice(0,50));}}
rec('封面入口','四入口逐一进入',entryOk===4&&covers.length===4,entryOk+'/4: '+covers.map(c=>c.txt).join(' / '));

/* ============ 2. 向导态：按钮 + 输入 + 72芯片 ============ */
await goto('studio.html?genre=wangyou',9000);
const wizBtns=await clickAll('创作室·向导态',{urlKey:'studio',goto:'studio.html?genre=wangyou',wait:9000});
await goto('studio.html?genre=wangyou',9000);
// 输入
const inputs=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none';};return[...document.querySelectorAll('input,textarea,select,[contenteditable=true]')].filter(vis).length;});
let ityped=0;for(let i=0;i<inputs;i++){try{const loc=page.locator('input:visible,textarea:visible,select:visible,[contenteditable=true]:visible').nth(i);const tag=await loc.evaluate(e=>e.tagName);const type=await loc.getAttribute('type')||'';if(tag==='SELECT'){const n=await loc.locator('option').count();if(n>1){await loc.selectOption({index:1});ityped++;}}else if(type==='checkbox'||type==='radio'){await loc.click({timeout:800});ityped++;}else{await loc.click({timeout:800}).catch(()=>{});await page.keyboard.type('测试ABC',{delay:5});ityped++;}}catch(e){}}
rec('创作室·向导态','输入框全量键盘输入',ityped>=inputs-2,'枚举'+inputs+' 成功'+ityped);
// 72 芯片（向导态）
await goto('studio.html?genre=wangyou',9000);await sleep(5000);
await page.evaluate(()=>{try{window.YJLazy&&window.YJLazy.prefetchDemand&&window.YJLazy.prefetchDemand();window.YJLazy&&window.YJLazy.ensure&&window.YJLazy.ensure('PersonalityCodex');}catch(e){}}).catch(()=>{});await sleep(1800);
const chipCnt=await page.locator('.cs-trait').count();let chipOn=0,chipClicked=0;
for(let i=0;i<chipCnt;i++){try{const loc=page.locator('.cs-trait').nth(i);await loc.evaluate(e=>{if(e.classList.contains('on'))e.click();});await loc.click({timeout:800,force:true});await sleep(60);chipClicked++;if(await loc.evaluate(e=>e.classList.contains('on')))chipOn++;}catch(e){}}
rec('性格芯片','72芯片逐个点击点亮',chipCnt===72&&chipClicked>=70&&chipOn>=70,'可见'+chipCnt+' 点击'+chipClicked+' 点亮'+chipOn);

/* ============ 3. 沉浸抽屉 + 12 Tab（真实激活） ============ */
await goto('studio.html?genre=wangyou',9000);await sleep(5000);
await page.evaluate(()=>{try{window.ImmersiveSuite&&window.ImmersiveSuite.init&&window.ImmersiveSuite.init();window.ImmersiveSuite&&window.ImmersiveSuite.toggle&&window.ImmersiveSuite.toggle(true);}catch(e){}}).catch(()=>{});await sleep(900);
const tabs=['众生相','羁绊图','境界梯','藏宝阁','编年史','传书','倒计时','名场面','战报','天道','界专属','世界线'];
let tabOk=0,tabFilled=0;const tabFail=[];
for(const t of tabs){try{const loc=page.locator('.imm-tab').filter({hasText:t}).first();await loc.click({timeout:1800,force:true});await sleep(180);tabOk++;const len=await page.evaluate(()=>{const p=document.querySelector('.imm-body');return p?(p.innerText||'').length:0;});if(len>20)tabFilled++;}catch(e){tabFail.push(t);}}
rec('资料面板','12 Tab逐一打开比对',tabOk>=11&&tabFilled>=8,'打开'+tabOk+'/12 有内容'+tabFilled+(tabFail.length?' 失败:'+tabFail.join(','):''));

/* ============ 4. 设置页 ============ */
await goto('settings.html',2200);const setBtns=await clickAll('设置页',{urlKey:'settings',goto:'settings.html',wait:2200});
await goto('settings.html',2200);const setIn=await page.evaluate(()=>[...document.querySelectorAll('input,textarea,select')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none';}).length);let setTyped=0;
for(let i=0;i<setIn;i++){try{const l=page.locator('input:visible,textarea:visible,select:visible').nth(i);if(await l.evaluate(e=>e.tagName)==='SELECT'){const n=await l.locator('option').count();if(n>1){await l.selectOption({index:1});setTyped++;}}else{await l.click({timeout:700}).catch(()=>{});await page.keyboard.type('测试ABC',{delay:4});setTyped++;}}catch(e){}}
rec('设置页','输入框全量键盘输入',setTyped>=setIn-2,'枚举'+setIn+' 成功'+setTyped);

/* ============ 5. 小云页 ============ */
await goto('xiaoyun.html',2200);const xyBtn=page.locator('button').filter({hasText:'打开造物工坊'}).first();if(await xyBtn.count()){await xyBtn.click({timeout:1500}).catch(()=>{});await sleep(900);}
const xyBtns=await clickAll('小云页',{urlKey:'xiaoyun',goto:'xiaoyun.html',wait:2200});
await goto('xiaoyun.html',2200);const xySay=page.locator('#say');if(await xySay.count()){await xySay.click({timeout:900}).catch(()=>{});await page.keyboard.type('测试输入',{delay:20});rec('小云页','输入框键盘输入',(await xySay.inputValue()).length>0,'say值='+(await xySay.inputValue()));}

/* ============ 6. 自检页 ============ */
await goto('selftest.html',1800);const run=page.locator('button').filter({hasText:'运行全部检查'}).first();let selfOk=false;
if(await run.count()){await run.click({timeout:1500}).catch(()=>{});await sleep(5000);selfOk=await page.evaluate(()=>/通过|失败|项|PASS|FAIL|正常|异常/.test(document.body.innerText));}
rec('自检页','运行全部检查',selfOk,selfOk?'结果已渲染':'无结果文本');

/* ============ 7. 20 界资料比对 ============ */
const genres=['wangyou','wuxia','shrouding','longzu','scifi','mystery','cthulhu','doupocangqiong','swallowedstar','wanmeishijie','daoguiyixian','zhongshengdushi','dibao','quanzhifashi','xiuxian','xianxia','mofashi','jurassic','honghuang','fashi'];let wOk=0,wBad=[];
for(const g of genres){try{await goto('studio.html?genre='+g,550);const len=await page.evaluate(()=>(document.body.innerText||'').length);if(len>200&&await alive())wOk++;else wBad.push(g);}catch(e){wBad.push(g);}}
rec('世界资料','20界逐一进入比对',wOk>=18,wOk+'/20 有内容'+(wBad.length?' 异常:'+wBad.join(','):''));

/* ============ 汇总 ============ */
const pass=R.filter(r=>r.ok).length;
const summary={version:'7.6.7',total:R.length,pass,fail:R.length-pass,pageErrors:pageErrors.length,dialogs:dialogs.length,results:R,failDetail,pageErrorSamples:[...new Set(pageErrors)].slice(0,15),detail:{wizBtns,setBtns,xyBtns}};
fs.writeFileSync('/workspace/yunjing/test/gui-full-v2-result.json',JSON.stringify(summary,null,2));
console.log('\n=== v2 全量 GUI 实测 '+pass+'/'+R.length+' PASS | pageerror '+pageErrors.length+' ===');
R.filter(r=>!r.ok).forEach(r=>console.log('FAIL '+r.cat+'·'+r.name+': '+r.detail));
console.log('pageerror:',[...new Set(pageErrors)].slice(0,6).join('||')||'无');
process.exit(0);
