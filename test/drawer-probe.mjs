import { chromium } from 'playwright';
const CDP='http://127.0.0.1:9333',BASE='http://127.0.0.1:18760';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await chromium.connectOverCDP(CDP);const ctx=b.contexts()[0];const page=ctx.pages().find(x=>x.url().includes('http'))||ctx.pages()[0];
await page.goto(BASE+'/studio.html?genre=wangyou',{waitUntil:'domcontentloaded'});await sleep(9000);
// 查抽屉容器和所有可能打开它的元素
const info=await page.evaluate(()=>{
  const d=document.querySelector('.imm-drawer');
  const ds=d?{cls:d.className,left:Math.round(d.getBoundingClientRect().left),w:Math.round(d.getBoundingClientRect().width),style:d.getAttribute('style')||'',trans:getComputedStyle(d).transform}:null;
  // 找 onclick 里含 Imm/immers/drawer/rail 的按钮
  const btns=[...document.querySelectorAll('button,a,[role=button]')].map(el=>({txt:(el.innerText||'').trim().replace(/\s+/g,' ').slice(0,20),id:el.id,oc:(el.getAttribute('onclick')||'').slice(0,90),cls:(el.className||'').toString().slice(0,22)})).filter(x=>/imm|drawer|rail|沉浸|万象|rpg|面板|open/i.test(x.oc+x.txt+x.id));
  return {drawer:ds,btns:btns.slice(0,20)};
});
console.log('=== 抽屉状态 ===',JSON.stringify(info.drawer));
console.log('=== 相关入口按钮 ===');info.btns.forEach((x,i)=>console.log(i,JSON.stringify(x)));
process.exit(0);
