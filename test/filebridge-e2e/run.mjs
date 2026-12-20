/* FileBridge 端到端算法验证：用 fs 模拟 FS Access API handle，加载真实 file-bridge.js 执行 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import os from 'os';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'yj-fb-e2e-'));
fs.mkdirSync(path.join(ROOT, 'js'));
fs.writeFileSync(path.join(ROOT, 'js', 'demo.js'), 'var a = 1;\nvar b = 2;\n');
fs.writeFileSync(path.join(ROOT, 'index.html'), '<html><body>hi</body></html>\n');

// 模拟 FileSystemFileHandle / DirectoryHandle
class FileHandle {
  constructor(p){ this.path=p; this.name=path.basename(p); this.kind='file'; }
  async getFile(){ const buf=fs.readFileSync(this.path); return {text:async()=>buf.toString('utf8'), size:buf.length}; }
  async createWritable(){ const p=this.path; return {
    async write(t){ fs.writeFileSync(p, t); },
    async close(){}
  };}
}
class DirHandle {
  constructor(p){ this.path=p; this.name=path.basename(p); this.kind='directory'; }
  async getFileHandle(name,opt){ const p=path.join(this.path,name);
    if(!fs.existsSync(p)){ if(opt?.create) fs.writeFileSync(p,''); else throw new Error('not found '+name); }
    return new FileHandle(p); }
  async getDirectoryHandle(name,opt){ const p=path.join(this.path,name);
    if(!fs.existsSync(p)){ if(opt?.create) fs.mkdirSync(p,{recursive:true}); else throw new Error('dir not found '+name); }
    return new DirHandle(p); }
  async removeEntry(name){ fs.rmSync(path.join(this.path,name),{recursive:true,force:true}); }
  async queryPermission(){ return 'granted'; }
  async requestPermission(){ return 'granted'; }
  async *entries(){ for(const n of fs.readdirSync(this.path)){
    const p=path.join(this.path,n); yield [n, fs.statSync(p).isDirectory()?new DirHandle(p):new FileHandle(p)]; } }
}
const rootHandle=new DirHandle(ROOT);

// 浏览器环境 shim
const localStorageMap=new Map();
const localStorage={getItem:k=>localStorageMap.has(k)?localStorageMap.get(k):null,setItem:(k,v)=>localStorageMap.set(k,String(v)),removeItem:k=>localStorageMap.delete(k)};
const fakeDoc={getElementById:()=>null, createElement:()=>({style:{},setAttribute(){},appendChild(){},addEventListener(){}}), body:{appendChild(){}}, addEventListener(){}};
const ctx={ console, setTimeout, clearTimeout, Date, Math, JSON, String, Number, Object, Array, Promise, RegExp, Error,
  window:{ showDirectoryPicker:async()=>rootHandle, localStorage, showToast(){}, addEventListener(){}, location:{protocol:'https:'} },
  document:fakeDoc, localStorage, indexedDB:{ open(){ const rq={onsuccess:null,onerror:null,onupgradeneeded:null,result:null}; setTimeout(()=>{ if(rq.onerror) rq.onerror(); },0); return rq; } }, navigator:{userAgent:'Mozilla/5.0 Chrome'},
};
ctx.window.window=ctx.window; ctx.globalThis=ctx;
vm.createContext(ctx);
const code=fs.readFileSync('/workspace/yunjing/js/file-bridge.js','utf8');
vm.runInContext(code,ctx,{filename:'file-bridge.js'});
const FB=ctx.window.FileBridge;
if(!FB){ console.error('FAIL: FileBridge 未暴露'); process.exit(1); }

(async()=>{
  const out=[];
  // 1. 直接注入 root（绕过 showDirectoryPicker 的授权对话框，句柄逻辑本身仍走真实代码）
  // 通过 authorize() 走完整授权路径
  await FB.authorize();
  out.push(['authorize -> hasRoot', FB.hasRoot()===true]);
  // 2. 读
  const r=await FB.read('js/demo.js');
  out.push(['read 内容正确', r.text.includes('var a = 1;')]);
  // 3. 写（含备份）
  const w=await FB.write('js/demo.js','var a = 99;\nvar b = 2;\n');
  const after=fs.readFileSync(path.join(ROOT,'js','demo.js'),'utf8');
  out.push(['write 生效', after.includes('var a = 99;')]);
  out.push(['write 返回备份路径', !!w.backup && w.backup.startsWith('.yj-backups/')]);
  out.push(['备份文件真实存在', fs.existsSync(path.join(ROOT,'.yj-backups','js','demo.js'))]);
  // 4. 回滚
  await FB.undoAt(0);
  const rolled=fs.readFileSync(path.join(ROOT,'js','demo.js'),'utf8');
  out.push(['undo 回滚到原文', rolled.includes('var a = 1;')]);
  // 5. 路径安全（越界拒绝）
  let rejected=false; try{ await FB.write('../evil.js','x'); }catch(e){ rejected=true; }
  out.push(['越界路径被拒绝', rejected]);
  // 6. 补丁解析 + 校验
  const patches=FB.parsePatches('```yj-patch\n{"path":"index.html","find":"hi","replace":"hello"}\n```');
  out.push(['补丁解析出条目', Array.isArray(patches)&&patches.length===1]);
  const chk=await FB.checkPatch(patches[0]);
  out.push(['补丁校验通过', chk.ok===true]);
  // 输出
  let pass=0;
  for(const [name,ok] of out){ console.log((ok?'PASS':'FAIL')+'  '+name); if(ok)pass++; }
  console.log(`\n${pass}/${out.length} passed. ROOT=${ROOT}`);
  process.exit(pass===out.length?0:1);
})().catch(e=>{ console.error('ERROR',e); process.exit(2); });
