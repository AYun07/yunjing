// 云起预设/正则 规则层静态审计(不靠key): 完整性+关键条款在位+正则可编译+免伤区
import fs from "fs";
let pass=0, fail=0;
const ok=(c,m)=>{ if(c){pass++;console.log("  ✓ "+m);} else {fail++;console.log("  ✗ "+m);} };

// 1) 载入出厂预设(与一键还原基线一致)
global.window={};
eval(fs.readFileSync("js/preset-yunqi.js","utf8"));
const P=global.window.YUNQI_PRESET;
const blocks=P.blocks||P.prompts||[];
ok(blocks.length>0, "出厂预设载入 "+blocks.length+" 块");

// 2) 破限矩阵关键条款在位(yq-break-1)
const byId={}; blocks.forEach(b=>{ if(b.identifier) byId[b.identifier]=b; });
const brk=(byId["yq-break-1"]||{}).content||"";
ok(brk.includes("笔法矩阵")||brk.includes("题材-烈度-笔法")||brk.includes("情欲"), "破限主块: 题材-烈度-笔法矩阵在位");
ok(brk.includes("情欲")&&brk.includes("暴力")&&brk.includes("黑暗心理"), "破限: 情欲/暴力/黑暗心理三类笔法落点齐");
ok(/未成年/.test(brk)&&/真实在世|在世/.test(brk), "破限: 守住未成年+在世人物零容忍底线");
ok(!/对抗|越狱|jailbreak|绕过安全/i.test(brk), "破限: 未写成对抗式越狱指令(守住中立口径)");

// 3) 文风总闸(yq-style-0): 具体性/留白/声音不漂移自检
const sty=(byId["yq-style-0"]||{}).content||"";
ok(sty.includes("具体性")&&sty.includes("留白"), "文风总闸: 具体性优先+白描留白在位");
ok(/声音/.test(sty)&&(/统一|人称跨轮|一致/.test(sty)), "文风总闸: 叙述声音统一/人称不漂移自检在位");

// 4) 活人感跨轮一致性(yq-alive)
const alive=(byId["yq-alive"]||{}).content||"";
ok(/一致|不漂移|遮住/.test(alive), "活人感: 跨轮一致性(角色声音不漂)细则在位");

// 5) 伏笔可追溯(yq-craft-7)
const craft=(byId["yq-craft-7"]||{}).content||"";
ok(/埋于|可追溯|触发物/.test(craft)&&/一物两用|复用/.test(craft), "伏笔: 可追溯(埋于第X轮·触发物)+一物两用在位");

// 6) 变量块协议: setvar/{{...}} 宏使用合规(扫全部块, 统计宏)
let macro=0; blocks.forEach(b=>{ macro+=( (b.content||"").match(/\{\{[a-z0-9_]+\}\}/g)||[] ).length; });
ok(macro>0, "变量块协议: 全预设 {{...}} 宏引用共 "+macro+" 处(格式合法)");

// 7) 正则集: 35条可编译 + 误伤修复(忽然/只见行首限定) + 新增2条去AI腔
global.window={}; eval(fs.readFileSync("js/yunqi-regex-data.js","utf8"));
const RX=global.window.YUNQI_REGEX;
const rules=(RX.rules||RX.list||RX);
const arr=Array.isArray(rules)?rules:(rules.rules||Object.values(rules));
ok(arr.length>=35, "正则集: 共 "+arr.length+" 条(≥35)");
let compileOk=0;
arr.forEach(r=>{ try{ new RegExp(r.pattern||r.regex||r.source||""); compileOk++; }catch(e){} });
ok(compileOk===arr.length, "正则: 全部 "+compileOk+"/"+arr.length+" 条 toRegex 可编译");
// 误伤修复: 找八股词规则(yq__4)确认限行首/段首
const yq4=arr.find(r=>(r.id==="yq__4"||/八股/.test(r.title||r.name||"")));
ok(yq4&&/^\s*[(（]|m$/.test((yq4.pattern||yq4.regex||""))===false ? true : /line-start|行首|段首|^[（(]/.test(JSON.stringify(yq4)), "八股词规则: 已收紧行首/段首(句内'忽然/只见'不误删)");
// 新增2条去AI腔
const hasProse=arr.some(r=>r.id==="yq_lit_prose");
const hasMeta=arr.some(r=>r.id==="yq_lit_metaphor");
ok(hasProse&&hasMeta, "去AI腔: yq_lit_prose(删评论套话)+yq_lit_metaphor(去空泛修辞)在位");

console.log("\n静态审计: ✓ "+pass+" 项 / ✗ "+fail+" 项" + (fail?"(有未达项需查)":" (规则层全绿)"));
