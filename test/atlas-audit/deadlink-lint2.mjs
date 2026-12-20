// 功能死链静态校验 v2：定义集含HTML内联脚本；排除对象方法调用
import fs from 'fs';
const htmls=fs.readdirSync('.').filter(f=>/\.html$/.test(f)&&!/云境-v|报告|品牌/.test(f));
const allJs=[];
function walk(d){ fs.readdirSync(d,{withFileTypes:true}).forEach(e=>{ if(e.name==='node_modules'||e.name==='versions'||e.name.startsWith('.'))return; const p=d+'/'+e.name; if(e.isDirectory())walk(p); else if(/\.js$/.test(e.name))allJs.push(p); }); }
walk('js');
let src=allJs.map(f=>fs.readFileSync(f,'utf8')).join('\n');
// 加上所有HTML的内联<script>内容
htmls.forEach(f=>{ const s=fs.readFileSync(f,'utf8'); (s.match(/<script[^>]*>([\s\S]*?)<\/script>/g)||[]).forEach(b=>{ src+='\n'+b.replace(/<\/?script[^>]*>/g,''); }); });
const defined=new Set();
(src.match(/function\s+([A-Za-z_$][\w$]{1,})/g)||[]).forEach(m=>defined.add(m.replace(/function\s+/,'')));
(src.match(/(?:window\.|var\s+|let\s+|const\s+)([A-Za-z_$][\w$]{1,})\s*=/g)||[]).forEach(m=>defined.add(m.match(/([A-Za-z_$][\w$]{1,})\s*=$/)[0].replace(/\s*=$/,'')));
(src.match(/window\.([A-Za-z_$][\w$]{1,})\s*=/g)||[]).forEach(m=>defined.add(m.match(/window\.([\w$]+)/)[1]));
const BUILTIN=new Set(['if','for','return','typeof','alert','confirm','parseInt','parseFloat','String','Number','Boolean','event','localStorage','document','window','console','JSON','Math','Array','Object','setTimeout','setInterval','encodeURIComponent','decodeURIComponent']);
const dead=[];
htmls.forEach(f=>{
  const s=fs.readFileSync(f,'utf8');
  (s.match(/on(?:click|change|input|submit|load)\s*=\s*["']([^"']+)["']/g)||[]).forEach(m=>{
    const body=m.match(/["']([^"']+)["']$/)[1];
    // 只取"独立函数名("（前面不是 . 或 字母数字），排除对象方法
    (body.match(/(^|[^.\w$])([A-Za-z_$][\w$]{2,})\s*\(/g)||[]).forEach(c=>{
      const fn=c.match(/([A-Za-z_$][\w$]{2,})\s*\($/)[0].replace(/\s*\($/,'');
      if(BUILTIN.has(fn))return;
      if(!defined.has(fn)) dead.push({file:f,type:'onclick-fn',name:fn,body:body.slice(0,90)});
    });
  });
});
console.log('检查入口:',htmls.length,'JS:',allJs.length,'定义:',defined.size,'死函数候选:',dead.length);
fs.writeFileSync('test/atlas-audit/deadlink-candidates2.json',JSON.stringify(dead,null,2));
const uniq={};dead.forEach(d=>{(uniq[d.name]=uniq[d.name]||[]).push(d.file);});
Object.keys(uniq).sort().forEach(n=>console.log('  '+n.padEnd(22)+' -> '+[...new Set(uniq[n])].join(',')));
