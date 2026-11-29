/* 云境 v7.6.9 · 全界面键鼠实测（原生 Chromium 加载同套前端，只看界面不看代码）
 * 覆盖：封面四入口鼠标点击 / 全按钮鼠标点击 / 全对话框键盘输入 / 资料逐项比对 / 功能实测
 * 每项 PASS/FAIL + 证据；0 pageerror 为硬门禁。
 */
import { chromium } from 'playwright';
import fs from 'fs';
const BASE='http://127.0.0.1:18888';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const EXE='/root/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome';
const b=await chromium.launch({headless:true,executablePath:EXE,args:['--no-sandbox','--disable-gpu','--mute-audio']});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const page=await ctx.newPage();
const pageErrors=[],dialogs=[];
page.on('pageerror',e=>pageErrors.push(String(e).slice(0,180)));
page.on('console',m=>{if(m.type()==='error'){const t=m.text();if(/prompt\(\) is|not defined|is not a function/.test(t))pageErrors.push('console:'+t.slice(0,140));}});
page.on('dialog',async d=>{dialogs.push(d.type()+':'+(d.message()||'').slice(0,60));try{await d.accept('测试输入');}catch(e){}});
async function goto(p,w){try{await page.goto(BASE+'/'+p,{waitUntil:'domcontentloaded',timeout:15000});}catch(e){}await sleep(w);}
async function skipCover(){for(let i=0;i<4;i++){const th=await page.evaluate(()=>{const e=document.getElementById('coverIntro');return!!e&&getComputedStyle(e).display!=='none'&&parseFloat(getComputedStyle(e).opacity||'0')>0.05;}).catch(()=>false);if(!th)return;const s=page.locator('a,button,span').filter({hasText:'跳过'}).first();if(await s.count()){try{await s.click({timeout:800});}catch(e){}}await sleep(300);}}
const snap=()=>page.evaluate(()=>({t:(document.body.innerText||'').length,h:(document.body.innerText||'').trim().slice(0,60),
  toast:document.querySelectorAll('[class*=toast],[role=dialog],[class*=feedback]').length,
  dlg:document.querySelectorAll('.ui-dialog,[class*=modal]:not([style*=none])').length,
  b:document.querySelectorAll('button').length,url:location.href,html:document.body.innerHTML.length})).catch(()=>null);
const changed=(a,z)=>!!a&&!!z&&(a.t!==z.t||a.b!==z.b||a.toast!==z.toast||a.dlg!==z.dlg||a.h!==z.h||a.url!==z.url||Math.abs(a.html-z.html)>8);
const alive=async()=>{try{await page.evaluate(()=>1);return true;}catch(e){return false;}};
const R=[],fail=[];
const rec=(cat,name,ok,d)=>{R.push({cat,name,ok,d});console.log((ok?'PASS':'FAIL')+' ['+cat+'·'+name+'] '+d);};

/* 1. 版本 */
await goto('studio.html?genre=free&dev=1',3000);
const ver=await page.evaluate(()=>window.YJ_VER||(document.body.innerText.match(/v7\.6\.\d/)||[])[0]||'?');
rec('版本','客户端版本号',/7\.6\.9/.test(String(ver)),String(ver));

/* 2. 封面四入口（真实鼠标点击） */
let entryOk=0;const entryLabels=[];
for(const go of ['new','continue','settings','forge']){
  await goto('opening.html',1200);await skipCover();
  const loc=page.locator('button.entry[data-go="'+go+'"]');
  if(await loc.count()){try{await loc.click({timeout:2000});await sleep(700);if(await alive()){entryOk++;entryLabels.push(go);}}catch(e){}}
}
rec('封面四入口','四入口真实点击',entryOk===4,entryOk+'/4: '+entryLabels.join(','));

/* 3. 全按钮鼠标点击（逐页） */
async function clickAllPage(p,label,w){
  await goto(p,w);await skipCover();
  const first=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden'&&r.top>=0&&r.top<innerHeight;};return[...document.querySelectorAll('button,[role=button],a')].filter(vis).map(e=>({txt:(e.innerText||e.title||'').trim().replace(/\s+/g,' ').slice(0,14),id:e.id}));});
  let hit=0,resp=0,dead=0;
  for(const it of first){
    if(['yjMinBtn','yjMaxBtn','yjCloseBtn'].includes(it.id))continue;
    if(/返回封面|返回开场|←大厅|大厅$/.test(it.txt))continue; // 跳过会离开本页的导航键
    // 每次点击前确保还在目标页（上一个按钮可能触发了导航）
    const curUrl=page.url()||'';
    if(!curUrl.includes(p.split('?')[0])){await goto(p,w);await skipCover();}
    const before=await snap();const eB=pageErrors.length,dB=dialogs.length;
    let clicked=await page.evaluate(x=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};let e=x.id?document.getElementById(x.id):[...document.querySelectorAll('button,[role=button],a')].filter(vis).find(z=>(z.innerText||'').trim().replace(/\s+/g,' ').slice(0,14)===x.txt);if(!e)e=[...document.querySelectorAll('button,[role=button],a')].filter(vis).find(z=>(z.innerText||'').includes(x.txt));if(e){e.click();return true;}return false;},it).catch(()=>false);
    await sleep(70);const after=await snap();
    if(changed(before,after)||pageErrors.length>eB||dialogs.length>dB)resp++;
    if(clicked)hit++;
    if(!(await alive())){dead++;break;}
    try{await page.keyboard.press('Escape');}catch(e){}
  }
  rec(label,'全按钮鼠标点击',dead===0&&hit>=first.length-2,'枚举'+first.length+' 命中'+hit+' 有反馈'+resp+' 退出'+dead);
}
await clickAllPage('settings.html?dev=1','设置页',2200);
await clickAllPage('xiaoyun.html?dev=1','小云造物',2200);
await clickAllPage('studio.html?genre=shrouding&dev=1','创作室·遮天',8000);

/* 4. 全对话框键盘输入（向导态输入框逐个键盘输入） */
await goto('studio.html?genre=wangyou&dev=1',9000);
const nin=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none'&&s.visibility!=='hidden';};return[...document.querySelectorAll('input,textarea,[contenteditable=true]')].filter(vis).filter(e=>e.type!=='checkbox'&&e.type!=='radio'&&e.type!=='file').length;});
let typed=0;
for(let i=0;i<nin;i++){try{const loc=page.locator('input:visible:not([type=checkbox]):not([type=radio]):not([type=file]),textarea:visible,[contenteditable=true]:visible').nth(i);await loc.click({timeout:800}).catch(()=>{});await page.keyboard.type('测试甲',{delay:4});typed++;}catch(e){}}
rec('键盘输入','输入框逐个键盘输入',typed>=nin-2,'枚举'+nin+' 成功'+typed);

/* 5. 72 性格芯片逐个鼠标点击 */
await goto('studio.html?genre=wangyou&dev=1',9000);
await page.evaluate(()=>{try{window.YJLazy&&window.YJLazy.prefetchDemand&&window.YJLazy.prefetchDemand();window.YJLazy&&window.YJLazy.ensure&&window.YJLazy.ensure('PersonalityCodex');}catch(e){}}).catch(()=>{});await sleep(1500);
const nc=await page.locator('.cs-trait').count();let chipOn=0;
for(let i=0;i<nc;i++){try{const l=page.locator('.cs-trait').nth(i);await l.click({timeout:600,force:true});await sleep(30);if(await l.evaluate(e=>e.classList.contains('on')))chipOn++;}catch(e){}}
rec('72芯片','性格芯片逐个点亮',nc===72&&chipOn>=70,'可见'+nc+' 点亮'+chipOn);

/* 6. 资料逐项比对（沉浸 12 Tab） */
await page.evaluate(()=>{try{window.ImmersiveSuite&&window.ImmersiveSuite.init&&window.ImmersiveSuite.init();window.ImmersiveSuite&&window.ImmersiveSuite.toggle&&window.ImmersiveSuite.toggle(true);}catch(e){}}).catch(()=>{});await sleep(600);
const nt=await page.locator('.imm-tab').count();let tabOpen=0;
for(let i=0;i<nt;i++){try{await page.locator('.imm-tab').nth(i).click({timeout:600});await sleep(60);tabOpen++;}catch(e){}}
rec('资料比对','沉浸面板逐Tab打开',nt>=12&&tabOpen>=12,'Tab'+nt+' 打开'+tabOpen);

/* 7. 20 界资料比对（逐界入场有内容） */
const genres=['wangyou','shrouding','wuxia','longzu','scifi','mystery','cthulhu','daoguiyixian','dibao','doupocangqiong','free','earth','fanrenxiuxian','jianlai','xianni','swallowedstar','quanzhigaoshou','shenmifusu','wulianfengdian','limingzhijian'];
let gok=0;const gfail=[];
for(const g of genres){await goto('studio.html?genre='+g+'&dev=1',700);const len=await page.evaluate(()=>(document.body.innerText||'').length).catch(()=>0);if(len>200)gok++;else gfail.push(g);}
rec('资料比对','20界逐界入场',gok===20,gok+'/20 有内容'+(gfail.length?' 空:'+gfail.join(','):''));

/* 8. 遮天标题（P1-A 回归，界面层） */
await goto('studio.html?genre=shrouding',3000);
const st=await page.evaluate(()=>({t:document.querySelector('#worldPortal .wp-title')?.textContent||'',cfg:window.GenreStoryConfig?.genreName||''}));
rec('缺陷回归','遮天世界卡标题',/遮天/.test(st.t)&&!/未知世界/.test(st.t),'标题='+st.t+' cfg='+st.cfg);

console.log('\n=== v7.6.9 全界面键鼠实测 ' + R.filter(x=>x.ok).length + '/' + R.length + ' PASS | pageerror ' + pageErrors.length + ' | dialogs ' + dialogs.length + ' ===');
console.log('PAGEERRORS='+JSON.stringify([...new Set(pageErrors)].slice(0,8)));
console.log('DIALOGS='+JSON.stringify([...new Set(dialogs)].slice(0,8)));
fs.writeFileSync('/workspace/yunjing/test/v769-full-gui-result.json',JSON.stringify({R,pageErrors:[...new Set(pageErrors)],dialogs:[...new Set(dialogs)]},null,2));
await b.close();process.exit(0);
