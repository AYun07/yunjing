// 全量舆图方位/层级校验器：输出候选矛盾，人工逐条证伪后再修
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
global.window = {};
require('../../js/atlas-verified-all.js');
const A = global.window.ATLAS_VERIFIED;

// y 小 = 北（绝大多数世界一致）；南在上例外暂列白名单
const NORTH_SMALL_Y = true;
const DIR = {
  北: ['北部','北方','北边','北面','以北','正北','最北','极北','北端'],
  南: ['南部','南方','南边','南面','以南','正南','最南','极南','南端'],
  东: ['东部','东方','东边','东面','以东','正东','最东','极东','东端'],
  西: ['西部','西方','西边','西面','以西','正西','最西','极西','西端'],
};
const EXTREME = ['最北','极北','北端','最南','极南','南端','最东','极东','东端','最西','极西','西端'];

function has(s, arr){ return arr.some(function(k){ return s.indexOf(k)>=0; }); }
function whichDir(s){
  for (const d of Object.keys(DIR)) if (has(s, DIR[d])) return d;
  return null;
}
// 在同 era 找参照地名（精确或包含匹配）
function findRef(places, refName){
  refName = refName.replace(/[·•、\s]/g,'');
  if (!refName) return null;
  let hit = places.find(function(p){ return p.n===refName; });
  if (hit) return hit;
  hit = places.find(function(p){ return p.n.indexOf(refName)>=0 && refName.length>=2; });
  if (hit) return hit;
  hit = places.find(function(p){ return refName.indexOf(p.n)>=0 && p.n.length>=2; });
  return hit || null;
}

const candidates=[];
let scanned=0;
for (const g of Object.keys(A)){
  const v=A[g];
  for (const e of (v.eras||[])){
    const places=e.places||[];
    const ys=places.map(function(p){return p.y;}).filter(function(y){return Number.isFinite(y);}).sort(function(a,b){return a-b;});
    const yMed = ys.length?ys[Math.floor(ys.length/2)]:50;
    for (const p of places){
      scanned++;
      const where=p.where||'', rg=p.rg||'';
      const text = where+' '+rg;
      const dir = whichDir(text);
      if (!dir) continue;
      // 参照物：rg 里方位词前的地名
      let ref=null, refSrc='';
      for (const d of Object.keys(DIR)){
        for (const kw of DIR[d]){
          const i=rg.indexOf(kw);
          if(i>0){ ref=findRef(places, rg.slice(0,i)); refSrc=rg.slice(0,i); break; }
        }
        if(ref) break;
      }
      if (ref && ref!==p && Number.isFinite(ref.x) && Number.isFinite(p.x)){
        const dx=p.x-ref.x, dy=p.y-ref.y;
        let bad=false;
        if (dir==='北' && NORTH_SMALL_Y && dy>2) bad=true;
        if (dir==='南' && NORTH_SMALL_Y && dy<-2) bad=true;
        if (dir==='东' && dx<-2) bad=true;
        if (dir==='西' && dx>2) bad=true;
        if (bad) candidates.push({g,era:e.id||e.name,n:p.n,type:'RG_DIR',dir,p:{x:p.x,y:p.y,lv:p.lv},ref:ref.n,refXY:{x:ref.x,y:ref.y},dx,dy,where:where.slice(0,60),rg});
      }
      // 极值词 vs 中位数
      if (has(text, EXTREME)){
        let bad=false;
        if (has(text,['最北','极北','北端']) && p.y>yMed+8) bad=true;
        if (has(text,['最南','极南','南端']) && p.y<yMed-8) bad=true;
        if (bad && !ref) candidates.push({g,era:e.id||e.name,n:p.n,type:'EXTREME',dir,yMed,p:{x:p.x,y:p.y,lv:p.lv},where:where.slice(0,60),rg});
      }
    }
  }
}
console.log('扫描地点数:',scanned,'候选矛盾数:',candidates.length);
const byType={};
candidates.forEach(function(c){byType[c.type]=(byType[c.type]||0)+1;});
console.log('分类:',JSON.stringify(byType));
const byWorld={};
candidates.forEach(function(c){byWorld[c.g]=(byWorld[c.g]||0)+1;});
console.log('按世界:',JSON.stringify(byWorld));
import fs from 'fs';
fs.writeFileSync('test/atlas-audit/candidates.json', JSON.stringify(candidates,null,2));
console.log('已写 test/atlas-audit/candidates.json');
