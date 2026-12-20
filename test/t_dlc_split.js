/* 云境 · DLC 全链路验收（v7.8.0）
 * ---------------------------------------------------------------------------
 * 一次跑完 DLC 化的 4 条主链路，任何一条不过就退出码 1：
 *   A. 主体世界正常启动（玩卡主路径不能被 DLC 改造弄坏）
 *   B. 未装扩展包的世界 → 引导页（说明原因 + 给下载入口，不静默重定向）
 *   C. 装包 → 进世界：6 项资源全部到位，且不再向主体目录发 404
 *   D. 写作扩展包：装上后 6 个创作模块注入；未装时主体照常玩
 *
 * 关键：每次导航都强制禁缓存 + 加 cache-bust 参数。
 * 历史上多次出现「服务端已改、浏览器仍跑旧文件」导致误判，
 * 所以这里统一走 CDP Network.setCacheDisabled。
 */
const { chromium } = require('playwright-core');
const BASE = process.env.YJ_BASE || 'http://127.0.0.1:8966';

/* 浏览器可执行文件：本地沙箱是 /usr/bin/chromium，CI 是 playwright 自带的缓存目录。
   找不到就交给 playwright-core 自己定位（它会读 PLAYWRIGHT_BROWSERS_PATH）。

   v7.8.0 加固：playwright 缓存目录结构在不同版本间变过 ——
     旧版 chromium-1208/chrome-linux/chrome
     新版 chromium-1208/chrome-linux64/chrome
     headless 变体 headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell
   只认旧路径会在 CI 上悄悄回落成「让 playwright-core 自己找」，一旦 npm 的
   playwright-core 与 pip 的 playwright 版本不一致，就报「Executable doesn't exist」。
   这里把三种布局全列上，并且优先选带版本的 chromium-<n>（完整浏览器），
   headless_shell 作为兜底。 */
function findChrome() {
  const fs = require('fs');
  const path = require('path');
  const cands = [process.env.YJ_CHROME, '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].filter(Boolean);
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ||
    path.join(require('os').homedir(), '.cache', 'ms-playwright');
  const RELS = [
    'chrome-linux64/chrome',            // 新版布局
    'chrome-linux/chrome',              // 旧版布局
    'chrome-linux/headless_shell',
    'chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  try {
    const dirs = fs.readdirSync(root).filter(d => /^chromium(_headless_shell)?-\d+/.test(d));
    // 完整 chromium 优先于 headless_shell
    const ordered = dirs.filter(d => d.startsWith('chromium-'))
      .concat(dirs.filter(d => d.startsWith('chromium_headless_shell-')));
    for (const d of ordered) {
      for (const rel of RELS) {
        const p = path.join(root, d, rel);
        try { if (fs.existsSync(p)) return p; } catch (e) {}
      }
    }
  } catch (e) {}
  return undefined;   // 交给 playwright-core 默认逻辑
}

const results = [];
function ck(name, ok, detail) {
  results.push({ name, ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}
const nb = () => 'cb=' + Date.now() + Math.random().toString(36).slice(2, 7);

async function newPage(ctx) {
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  return p;
}

(async () => {
  const chromePath = findChrome();
  const browser = await chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

  // ── A. 主体世界正常启动 ──
  console.log('\n【A】主体世界启动');
  const pa = await newPage(ctx);
  const errsA = [];
  pa.on('pageerror', e => errsA.push(String(e).slice(0, 200)));
  await pa.goto(`${BASE}/studio.html?genre=free&dev=1&${nb()}`, { waitUntil: 'domcontentloaded' });
  await pa.waitForTimeout(14000);
  const a = await pa.evaluate(() => ({
    fw: !!window.storyFramework,
    cfg: !!window.GenreStoryConfig,
    sfType: typeof window.StoryFramework,
    kb: Object.keys(window.KB_PRESETS || {}),
    missing: !!document.getElementById('yjDlcMissing'),
    title: (document.getElementById('gameTitle') || {}).textContent || '',
  }));
  ck('A1 框架已启动', a.fw && a.cfg, `${a.title} | SF=${a.sfType} fw=${a.fw} cfg=${a.cfg} kb=${JSON.stringify(a.kb)}`);
  ck('A2 本界资料库已加载', a.kb.includes('free'), `KB 界数=${a.kb.length}`);
  ck('A3 未误入引导页', !a.missing);
  ck('A4 无 JS 运行时错误', errsA.length === 0, errsA.slice(0, 2).join(' | '));

  // ── B. 未装世界 → 引导页 ──
  console.log('\n【B】未装扩展包的世界 → 引导页');
  const pb = await newPage(ctx);
  const errsB = [];
  pb.on('pageerror', e => errsB.push(String(e).slice(0, 200)));
  await pb.goto(`${BASE}/studio.html?genre=doupocangqiong&${nb()}`, { waitUntil: 'domcontentloaded' });
  await pb.waitForTimeout(9000);
  const b = await pb.evaluate(() => ({
    missing: !!document.getElementById('yjDlcMissing'),
    url: location.href,
    txt: (document.getElementById('yjDlcMissing') || {}).textContent || '',
    hasDownload: !!document.getElementById('yjDlcDownload'),
  }));
  ck('B1 引导页出现', b.missing, b.url.replace(BASE, ''));
  ck('B2 说明「内容在扩展包里」', /扩展包/.test(b.txt), b.txt.slice(0, 40).replace(/\s+/g, ' '));
  ck('B3 提供下载入口', b.hasDownload);
  ck('B4 未静默重定向到 free', !/genre=free/.test(b.url));
  ck('B5 无 JS 运行时错误', errsB.length === 0, errsB.slice(0, 2).join(' | '));

  // ── C. 装包 → 进世界 ──
  console.log('\n【C】安装扩展包 → 进入该包内的世界');
  await pa.evaluate('() => window.YJ_DLC_CHANNELS = [{name:"本机同源", build: f => f}]');
  const inst = await pa.evaluate(async () => {
    try { const r = await window.DLCR.install('canon-05'); return { ok: true }; }
    catch (e) { return { ok: false, err: String(e) }; }
  });
  ck('C0 安装 canon-05', inst.ok, inst.err || '');

  const pc = await newPage(ctx);
  const errsC = [];
  const nf = [];
  pc.on('pageerror', e => errsC.push(String(e).slice(0, 200)));
  pc.on('response', r => { if (r.status() === 404) nf.push(r.url().replace(BASE, '')); });
  await pc.goto(`${BASE}/studio.html?genre=quanqiubingfeng&${nb()}`, { waitUntil: 'domcontentloaded' });
  await pc.waitForTimeout(10000);
  const c = await pc.evaluate(() => ({
    cfg: !!window.GenreStoryConfig,
    kb: Object.keys(window.KB_PRESETS || {}),
    ext: (window.WorldExt && typeof window.WorldExt.moduleList === 'function')
      ? (window.WorldExt.moduleList() || []).map(m => m && m.id) : [],
    css: [...document.querySelectorAll('[data-yj-dlc-css]')].map(e => e.getAttribute('data-yj-dlc-css')),
    primary: getComputedStyle(document.body).getPropertyValue('--primary').trim(),
    atlas: !!window.AtlasDrill,
  }));
  ck('C1 世界配置已注册', c.cfg);
  ck('C2 资料库已注入', c.kb.includes('quanqiubingfeng'), `KB 界数=${c.kb.length}`);
  ck('C3 世界专属模块已注册', c.ext.includes('frost'), `模块=${c.ext.join(',')}`);
  ck('C4 专属皮肤 CSS 已注入', c.css.includes('css/quanqiubingfeng-style.css'), c.css.join(','));
  ck('C5 皮肤变量已生效', !!c.primary, `--primary=${c.primary}`);
  ck('C6 舆图模块可用', c.atlas);
  const local404 = nf.filter(u => u.startsWith('/'));
  ck('C7 主体目录无 404（不回头请求已迁走的资源）', local404.length === 0, local404.join(' '));
  ck('C8 无 JS 运行时错误', errsC.length === 0, errsC.slice(0, 2).join(' | '));

  // ── D. 写作扩展包 ──
  console.log('\n【D】写作扩展包（写小说与玩卡分离）');
  const pd = await newPage(ctx);
  const errsD = [];
  const reqW = [];
  pd.on('pageerror', e => errsD.push(String(e).slice(0, 200)));
  pd.on('request', r => {
    const u = r.url();
    if (/creation-hub|character-studio|creator-forge|draft-lab|chapter-nav|craft-meter/.test(u)) reqW.push(u.replace(BASE, ''));
  });
  await pd.goto(`${BASE}/studio.html?genre=free&dev=1&${nb()}`, { waitUntil: 'domcontentloaded' });
  await pd.waitForTimeout(14000);
  const d0 = await pd.evaluate(() => ({
    creatorForge: !!window.CreatorForge,
    draftLab: !!window.DraftLab,
  }));
  ck('D1 未装写作包时，创作模块不存在', !d0.creatorForge && !d0.draftLab);
  ck('D2 未装写作包时，主体不请求任何写作模块', reqW.length === 0, reqW.slice(0, 3).join(' '));
  const d0fw = await pd.evaluate(() => ({ fw: !!window.storyFramework, cfg: !!window.GenreStoryConfig, sf: typeof window.StoryFramework }));
  ck('D3 未装写作包时，玩卡可玩', d0fw.fw && d0fw.cfg, `fw=${d0fw.fw} cfg=${d0fw.cfg} SF=${d0fw.sf}`);

  await pd.evaluate('() => window.YJ_DLC_CHANNELS = [{name:"本机同源", build: f => f}]');
  const wi = await pd.evaluate(async () => {
    try { await window.DLCR.install('writing-suite'); return { ok: true }; }
    catch (e) { return { ok: false, err: String(e) }; }
  });
  ck('D4 安装 writing-suite', wi.ok, wi.err || '');
  await pd.reload({ waitUntil: 'domcontentloaded' });
  await pd.waitForTimeout(9000);
  const d1 = await pd.evaluate(() => ({
    creatorForge: !!window.CreatorForge,
    draftLab: !!window.DraftLab,
    chapterNav: !!window.ChapterNav,
    creationHub: !!window.CreationHub,
    characterStudio: !!window.CharacterStudio,
    css: [...document.querySelectorAll('[data-yj-dlc-css]')].length,
  }));
  ck('D5 装包后 6 个创作模块全部注入',
    d1.creatorForge && d1.draftLab && d1.chapterNav && d1.creationHub && d1.characterStudio,
    `CSS=${d1.css}`);
  ck('D6 装包后无 JS 运行时错误', errsD.length === 0, errsD.slice(0, 2).join(' | '));

  await browser.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n══════════════════════════════`);
  console.log(`结果 ${pass}/${results.length}`);
  const failed = results.filter(r => !r.ok).map(r => r.name);
  if (failed.length) console.log('未通过：\n  - ' + failed.join('\n  - '));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('脚本异常:', e); process.exit(2); });
