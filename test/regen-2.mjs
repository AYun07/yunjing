import fs from "fs";
// key 从环境变量 YJ_AGNES_KEY 读入(不硬编码, 防泄漏)
const KEY=process.env.YJ_AGNES_KEY;
if(!KEY){console.log('✗ 缺环境变量 YJ_AGNES_KEY');process.exit(2);}
const BASE="https://apihub.agnes-ai.com/v1", MODEL="agnes-3.0-flash";
const SYS="你是「小云」，云境项目的独立开发AI。根据用户需求，生成一个完整、可直接运行的单文件HTML模块（所有CSS/JS内联，无外部依赖，界面中文、风格精致美观、深浅自适应、移动端可用）。只输出HTML代码本身，不要markdown围栏、不要解释文字。生成时必须输出完整文件直到</html>结尾，不得中途省略。";
const tasks=[
  {slug:"yj-foreshadow-ledger",title:"伏笔台账",wish:"做一个「伏笔台账」模块：登记伏笔(埋设点/预计回收章节/状态:未回收/已回收)，支持按世界筛选、按状态筛选、统计已回收比例(进度条)，localStorage持久化，可导出JSON。界面精致，深色主题金点缀，移动端可用。"},
  {slug:"yj-worldbuilding-cards",title:"设定卡牌生成器",wish:"做一个「设定卡牌生成器」模块：点按钮随机生成角色/场景/道具卡(名称+一句话设定+3个标签)，4组可切换题材(武侠/科幻/都市/克苏鲁)，精美卡片展示可复制，localStorage持久化最近12张历史。深色主题，移动端可用。"}
];
for(const t of tasks){
  for(let attempt=1; attempt<=3; attempt++){
    const r=await fetch(BASE+"/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+KEY},body:JSON.stringify({model:MODEL,messages:[{role:"system",content:SYS},{role:"user",content:t.wish}],temperature:0.5,max_tokens:16000})});
    const j=await r.json();
    let html=(j.choices&&j.choices[0]&&j.choices[0].message?j.choices[0].message.content:"").replace(/^```html?\n?|\n?```\s*$/g,"").trim();
    const finish=j.choices&&j.choices[0].finish_reason;
    if(html.includes("</html>")||html.includes("</body>")){ fs.writeFileSync("test/plugins/"+t.slug+".html",html); console.log("  ✓ "+t.slug+" 完整 "+html.length+"字 (尝试"+attempt+")"); break; }
    console.log("  尝试"+attempt+" 仍截断("+html.length+"字, finish="+finish+")");
    if(attempt===3) fs.writeFileSync("test/plugins/"+t.slug+".html",html);
  }
}
console.log("regen done");
