// 串界检测 v2：按"宇宙"分组，同宇宙角色客串合法；只报跨宇宙命中；排除文风/规则模板
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import fs from 'fs';
global.window={};
const dir='js/kb';
fs.readdirSync(dir).filter(f=>/\.(core|ext)\.js$/.test(f)).forEach(f=>{try{require('../../js/kb/'+f);}catch(e){}});
const P=global.window.KB_PRESETS||{};

// 宇宙分组：同组内角色互相出现合法
const UNIVERSE={
 土豆大千世界:['doupocangqiong','wudongqiankun','dazhuzai','yuanzun','wanxiangzhiwang'],
 辰东三部曲:['shrouding','shengxu','wanmeishijie'],
 番茄宇宙:['swallowedstar'],
 诡秘宇宙:['guimi'],
 斗罗宇宙:['douluodalu'],
 全职宇宙:['quanzhifashi','quanzhigaoshou'],
};
const w2u={}; Object.keys(UNIVERSE).forEach(u=>UNIVERSE[u].forEach(w=>w2u[w]=u));

// 独占主角 -> 宇宙（不是单世界！）
const HERO_U={
  萧炎:'土豆大千世界',药老:'土豆大千世界',纳兰嫣然:'土豆大千世界',云岚宗:'土豆大千世界',魂殿:'土豆大千世界',美杜莎:'土豆大千世界',林动:'土豆大千世界',周元:'土豆大千世界',李洛:'土豆大千世界',牧尘:'土豆大千世界',洛璃:'土豆大千世界',苍穹榜:'土豆大千世界',
  石昊:'辰东三部曲',柳神:'辰东三部曲',火灵儿:'辰东三部曲',叶凡:'辰东三部曲',荒古圣体:'辰东三部曲',楚风:'辰东三部曲',大黑牛:'辰东三部曲',
  罗峰:'番茄宇宙',混沌城主:'番茄宇宙',
  克莱恩:'诡秘宇宙',塔罗会:'诡秘宇宙',灰雾之上:'诡秘宇宙',奥黛丽:'诡秘宇宙',
  唐三:'斗罗宇宙',史莱克:'斗罗宇宙',小舞:'斗罗宇宙',
  莫凡:'全职宇宙',穆宁雪:'全职宇宙',叶秋:'全职宇宙',
  韩立:'fanrenxiuxian',南宫婉:'fanrenxiuxian',厉飞雨:'fanrenxiuxian',墨大夫:'fanrenxiuxian',
  王林:'xianni',李慕婉:'xianni',
  方源:'guzhenren',古月家族:'guzhenren',青茅山:'guzhenren',
  杨间:'shenmifusu',王小明:'shenmifusu',
  路明非:'longzu',楚子航:'longzu',尼伯龙根:'longzu',
  陈平安:'jianlai',齐静春:'jianlai',骊珠洞天:'jianlai',
  李火旺:'daoguiyixian',白灵淼:'daoguiyixian',
  苏晓:'lunhuileyuan',
  张奕:'quanqiubingfeng',
  林七夜:'zhanhen',赵空城:'zhanhen',
  拜伦:'limingzhijian',
  陆江仙:'xuanjianxianzu',
  杨开:'wulianfengdian',
  陈凡:'zhongshengdushi',
  赵信:'chaoshenxueyuan',鹤熙:'chaoshenxueyuan',
};
// 文风/规则类 category 的条目会合法举例跨世界专名，排除
const SKIP_CAT=/^(文风|规则)$/;
const hits=[];
Object.keys(P).forEach(w=>(P[w]||[]).forEach((e,i)=>{
  if(SKIP_CAT.test(e.category||'')) return;
  // 特别注意：这些是"跨世界通用工具条目"，即使 category 不是文风也应该排除
  const t=(e.title||'');
  if(/禁词|套话|防八股|主持提示|GM自检|自检清单| Universal|通用|宇宙联动边界|跨界联动|客串/.test(t)) return;
  const c=(e.content||''); const text=t+' || '+c;
  Object.keys(HERO_U).forEach(h=>{
    const hu=HERO_U[h], wu=w2u[w]||w;
    if(wu===hu) return;
    const idx=text.indexOf(h);
    if(idx>=0) hits.push({w,hu,hero:h,cat:e.category,i,title:t,ctx:text.slice(Math.max(0,idx-45),idx+h.length+45).replace(/\n/g,' ')});
  });
}));
console.log('跨宇宙串界候选:',hits.length);
const byW={};hits.forEach(x=>byW[x.w]=(byW[x.w]||0)+1);
console.log('按世界:',JSON.stringify(byW));
fs.writeFileSync('test/atlas-audit/crossover-hits2.json',JSON.stringify(hits,null,2));
hits.forEach((x,n)=>console.log('\n['+(n+1)+'] ['+x.w+'] 出现['+x.hero+'](属'+x.hu+') cat='+x.cat+' | '+x.title+'\n    '+x.ctx));
