/* P1-B markdown 通用清洗验证：喂典型残留，确认剥离；喂反例确认不误删 */
import { chromium } from 'playwright';
const BASE='http://127.0.0.1:18888';
const b=await chromium.launch({headless:true,executablePath:'/root/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome',args:['--no-sandbox','--disable-gpu']});
const ctx=await b.newContext();const page=await ctx.newPage();
await page.goto(BASE+'/studio.html?genre=free',{waitUntil:'domcontentloaded',timeout:15000}).catch(()=>{});
await page.waitForTimeout(1500);
const cases=[
  {name:'标题###', in:'### 星海终端 · 通讯面板\n叶凡睁开眼，星海无边。', bad:'###'},
  {name:'列表-**键**：值(单行)', in:'- **舰船状态**：氧气 100 / 燃料 85\n飞船驶入深空。', bad:'**舰船状态**'},
  {name:'面板字段行(无列表前缀)', in:'**当前通讯对象**：叶凡\n他按下通讯键。', bad:'**当前通讯对象**'},
  {name:'表格行', in:'| 境界 | 数值 |\n| 筑基 | 100 |\n他突破了。', bad:'| 境界'},
  {name:'反例：叙事含#号', in:'他看到墙上刻着一个 # 符号，心中一动，随即转身离开。', keep:'# 符号'},
  {name:'反例：叙事整句加粗强调', in:'**他不能回头，因为身后的脚步声越来越近了**：这是叶凡最后的念头。', keep:'他不能回头'},
];
const res=await page.evaluate((cases)=>{
  const H=window.StoryResponseHandler;
  if(!H||typeof H.extractBody!=='function') return {err:'no handler'};
  return cases.map(c=>{
    let out='';try{out=H.extractBody(c.in,{});}catch(e){out='ERR:'+e;}
    return {name:c.name,out:out.slice(0,120),badGone:c.bad?out.indexOf(c.bad)<0:null,keepOk:c.keep?out.indexOf(c.keep)>=0:null};
  });
},cases);
console.log(JSON.stringify(res,null,2));
await b.close();process.exit(0);
