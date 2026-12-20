// 世界说明/简介 确定性校验：从简介提取"替代XX"主角名，主角归属世界 vs 条目世界
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import fs from 'fs'; import vm from 'vm';
const code=fs.readFileSync('js/world-catalog.js','utf8');
const s={window:{}}; vm.createContext(s); vm.runInContext(code,s);
const C=s.window.WorldCatalog.categories;
// 主角名 -> 归属世界（高辨识度）
const HERO={
  '萧炎':'doupocangqiong','药老':'doupocangqiong','林动':'wudongqiankun','牧尘':'dazhuzai',
  '周元':'yuanzun','李洛':'wanxiangzhiwang','石昊':'wanmeishijie','叶凡':'shrouding',
  '楚风':'shengxu','唐三':'douluodalu','小舞':'douluodalu','戴沐白':'douluodalu',
  '韩立':'fanrenxiuxian','王林':'xianni','方源':'guzhenren','罗峰':'swallowedstar',
  '克莱恩':'guimi','路明非':'longzu','陈平安':'jianlai','李火旺':'daoguiyixian',
  '张奕':'quanqiubingfeng','杨间':'shenmifusu','苏晓':'lunhuileyuan','莫凡':'quanzhifashi',
  '叶秋':'quanzhigaoshou','唐三打':'quanzhigaoshou','林七夜':'zhanhen','拜伦':'limingzhijian',
  '陆江仙':'xuanjianxianzu','杨开':'wulianfengdian','陈凡':'zhongshengdushi',
  '赵信':'chaoshenxueyuan','鹤熙':'chaoshenxueyuan','李七夜':'dibao','唐舞麟':'douluodalu',
};
const issues=[];
let scanned=0;
C.forEach(function(cat){(cat.groups||[]).forEach(function(g){(g.worlds||[]).forEach(function(w){
  scanned++;
  var d=w.d||'';
  // 提取"替代XX"/"成为XX"/"我是XX"后2-4字人名
  var m=d.match(/(?:替代|成为|化身|我是|扮演)([\u4e00-\u9fa5]{2,4})/);
  if(m){
    var name=m[1], home=HERO[name];
    if(home && home!==w.g) issues.push({g:w.g,n:w.n,type:'HERO_MISMATCH',name:name,home:home,d:d.slice(0,70)});
  }
  // 简介里出现其他世界独占主角（非本世界）
  Object.keys(HERO).forEach(function(h){
    if(d.indexOf(h)>=0 && HERO[h]!==w.g && w.g!==HERO[h]){
      // 排除同宇宙客串说明
      if(/大千世界|联动|跨界|同人宇宙/.test(d)) return;
      issues.push({g:w.g,n:w.n,type:'HERO_IN_DESC',name:h,home:HERO[h],d:d.slice(0,70)});
    }
  });
});});});
console.log('扫描世界:',scanned,'候选:',issues.length);
issues.forEach(function(x,i){console.log('['+(i+1)+'] '+x.type+' '+x.g+'/'+x.n+' 出现['+x.name+'](属'+x.home+')\n    '+x.d);});
fs.writeFileSync('test/atlas-audit/world-desc-issues.json',JSON.stringify(issues,null,2));
