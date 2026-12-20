// 内容条目全量校验器 v1：title世界前缀归属 + 占位符 + 版本硬编码
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import fs from 'fs';
global.window = {};
const dir='js/kb';
fs.readdirSync(dir).filter(f=>/\.(core|ext)\.js$/.test(f)).forEach(f=>{
  try{ require('../../js/kb/'+f); }catch(e){}
});
const P=global.window.KB_PRESETS||{};
const worlds=Object.keys(P).sort();
let total=0;

// A. 自动发现 title 前缀 "X·" 出现在哪些世界
const prefixWorlds={};  // prefix -> Set(world)
worlds.forEach(w=>(P[w]||[]).forEach(e=>{
  total++;
  const t=(e.title||'').trim();
  const m=t.match(/^([^·:：]{2,10})[·]/);
  if(m){ const pre=m[1]; (prefixWorlds[pre]=prefixWorlds[pre]||new Set()).add(w); }
}));
console.log('世界数:',worlds.length,'总条目:',total,'前缀种类:',Object.keys(prefixWorlds).length);

// 输出每个前缀出现的所有世界（供人工判定哪些是"世界名前缀"）
const preObj={};
Object.keys(prefixWorlds).sort().forEach(p=>{ preObj[p]=[...prefixWorlds[p]]; });
fs.writeFileSync('test/atlas-audit/prefix-worlds.json',JSON.stringify(preObj,null,2));
console.log('已写 prefix-worlds.json（前缀→出现世界清单）');

// B. 占位符残留（确定性：明确的未完成标记）
const placeholders=['TODO','待补','待定','XXX','xxxx','TBD','【待','占位符','待填写','待完善'];
const ph=[];
worlds.forEach(w=>(P[w]||[]).forEach((e,i)=>{
  const t=(e.title||'')+' '+(e.content||'');
  placeholders.forEach(k=>{ if(t.indexOf(k)>=0) ph.push({w,i,title:e.title,key:k,ctx:t.slice(Math.max(0,t.indexOf(k)-30),t.indexOf(k)+40)}); });
}));
console.log('占位符候选:',ph.length);
fs.writeFileSync('test/atlas-audit/placeholders.json',JSON.stringify(ph,null,2));

// C. 版本硬编码（core/ext 里写死旧版本号）
const verHits=[];
worlds.forEach(w=>(P[w]||[]).forEach((e,i)=>{
  const t=(e.title||'')+' '+(e.content||'');
  const mm=t.match(/v?\d+\.\d+\.\d+/g);
  if(mm) verHits.push({w,i,title:e.title,vers:[...new Set(mm)].slice(0,5)});
}));
console.log('含版本号条目:',verHits.length);
fs.writeFileSync('test/atlas-audit/version-in-content.json',JSON.stringify(verHits,null,2));

// D. 与 _index.json 条目数对账
const idx=JSON.parse(fs.readFileSync('js/kb/_index.json','utf8'));
const diff=[];
Object.keys(idx.genres).forEach(g=>{
  const actual=(P[g]||[]).length, expect=idx.genres[g];
  if(actual!==expect) diff.push({g,expect,actual,delta:actual-expect});
});
Object.keys(P).forEach(g=>{ if(!(g in idx.genres)) diff.push({g,expect:'(index无)',actual:P[g].length,delta:'-'}); });
console.log('条目数对账差异:',diff.length);
diff.forEach(d=>console.log('  ',d.g,'index='+d.expect,'actual='+d.actual,'Δ='+d.delta));
fs.writeFileSync('test/atlas-audit/count-diff.json',JSON.stringify(diff,null,2));
