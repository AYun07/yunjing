// 用 Agnes(免费) + 小云同款SYS 开发创造3个实用插件/模块
// key 从环境变量 YJ_AGNES_KEY 读入(不硬编码, 防泄漏)
import fs from "fs";
const KEY=process.env.YJ_AGNES_KEY;
if(!KEY){console.log('✗ 缺环境变量 YJ_AGNES_KEY (Agnes key, 本地测试用, 勿写入本文件)');process.exit(2);}
const BASE="https://apihub.agnes-ai.com/v1", MODEL="agnes-3.0-flash";
// 小云同款 SYS(取自 js/xiaoyun-buddy.js:452)
const SYS="你是「小云」，云境项目的独立开发AI。根据用户需求，生成一个完整、可直接运行的单文件HTML模块（所有CSS/JS内联，无外部依赖，界面中文、风格精致美观、深浅自适应、移动端可用）。只输出HTML代码本身，不要markdown围栏、不要解释文字。";
const tasks=[
  {slug:"yj-foreshadow-ledger",title:"伏笔台账",wish:"做一个「伏笔台账」模块：玩家可以登记伏笔(埋设点/预计回收章节/状态:未回收/已回收)，支持按世界筛选、按状态筛选、统计已回收比例(进度条)，localStorage持久化，可导出JSON。界面精致，深色主题金点缀，移动端可用。"},
  {slug:"yj-focus-timer",title:"写作专注计时器",wish:"做一个「写作专注计时器」模块：开始/暂停/重置的番茄钟，支持自定义专注时长与休息时长(默认25/5)，顶部大字倒计时+进度环，专注结束轻提示，记录今日累计专注时长，localStorage持久化。深色精致主题，移动端可用。"},
  {slug:"yj-worldbuilding-cards",title:"设定卡牌生成器",wish:"做一个「设定卡牌生成器」模块：点按钮随机生成一张角色卡/场景卡/道具卡(名称+一句话设定+3个标签)，提供4组可切换的题材(武侠/科幻/都市/克苏鲁)，生成结果以精美卡片展示(可复制文本)，localStorage持久化最近12张历史。深色主题，移动端可用。"}
];
for(const t of tasks){
  const r=await fetch(BASE+"/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+KEY},body:JSON.stringify({model:MODEL,messages:[{role:"system",content:SYS},{role:"user",content:t.wish}],temperature:0.6,max_tokens:6000})});
  const j=await r.json();
  let html=(j.choices&&j.choices[0]&&j.choices[0].message?j.choices[0].message.content:"");
  html=html.replace(/^```html?\n?|\n?```\s*$/g,"").trim();
  if(!html.startsWith("<")||html.length<800){ fs.writeFileSync("test/plugins/"+t.slug+".fail.txt",html); console.log("  ✗ "+t.slug+" 生成异常(长度"+html.length+")"); continue;}
  fs.writeFileSync("test/plugins/"+t.slug+".html",html);
  console.log("  ✓ "+t.slug+" ("+t.title+") 生成 "+html.length+" 字");
}
console.log("done");
