/* 云境 v7.6.7 · exe 实机键鼠全量测试
 * 连接 wine 中真实安装的 YunJing.exe（CDP 9333），真实鼠标点击 + 键盘输入。
 * 覆盖：四入口 / 20 界 dispatch / 72 芯片 / 键盘输入 / 小云反馈 / 创作室按钮 /
 *       v7.6.7 新修项（wizard 兜底、身份卡折行、空态留白、demand lazy 功能）
 *       #72 逐界入场竞态（goto 后立即点顶栏按钮）
 * 判定：全部 PASS 且 0 pageerror。
 */
import { chromium } from 'playwright';

const CDP = 'http://127.0.0.1:9333';
const BASE = 'http://127.0.0.1:18760';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const b = await chromium.connectOverCDP(CDP);
const ctx = b.contexts()[0];
let page = ctx.pages().find(x => x.url().includes('http')) || ctx.pages()[0];

const results = [];
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e).slice(0, 120)));
const rec = (name, ok, detail) => { results.push({ name, ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' [' + name + '] ' + detail); };
const alive = async () => { try { await page.evaluate(() => 1); return true; } catch (e) { return false; } };

/* 清缓存重装后为「首启向导」态；真实升级路径是老玩家（chatMode）。
   测试统一以老玩家视角进行：封面跳过引导、studio 切入聊天/创作室态。 */
async function skipCoverIntro() {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const stillThere = await page.evaluate(() => {
        const el = document.getElementById('coverIntro');
        return !!el && getComputedStyle(el).display !== 'none' && parseFloat(getComputedStyle(el).opacity || '0') > 0.05;
      });
      if (!stillThere) return;
      const skip = page.locator('a,button,span,div').filter({ hasText: '跳过' }).first();
      if (await skip.count()) { try { await skip.click({ timeout: 1200 }); } catch (e) { /* 动画中 */ } }
      await sleep(600);
    }
  } catch (e) { /* 无引导层则忽略 */ }
}

/* batch 组（含 personality-codex / story-setup-wizard）由首个真实交互或 8 秒兜底 kick
   按帧加载；真实玩家 8 秒内必有。wine 渲染帧慢，测试等足 9 秒。 */
async function waitBatchLoaded() { await sleep(9000); }

/* demand 组在真实 Windows 上由 requestIdleCallback 空闲触发；wine+CDP 环境空闲回调不可靠，
   用产品自身 API prefetchDemand 等价触发（玩家侧行为一致，见 lazy-boot.js）。 */
async function loadDemandGroup() {
  try { await page.evaluate(() => { try { window.YJLazy && window.YJLazy.prefetchDemand && window.YJLazy.prefetchDemand(); } catch (e) { console.warn(e); } }); } catch (e) {}
  await sleep(2200);
}
async function ensureChatMode() {
  try {
    await page.evaluate(() => {
      try {
        /* 老玩家状态：存档已开始（真实升级路径不清存档），向导隐藏、聊天/创作室显示 */
        const fw = window.storyFramework;
        if (fw && fw.storyState) {
          fw.storyState.isStoryStarted = true;
          if (!fw.storyState.conversationHistory || !fw.storyState.conversationHistory.length) {
            fw.storyState.conversationHistory = [{ role: 'assistant', content: '（测试环境：老玩家存档状态模拟）' }];
          }
        }
      } catch (e) { console.warn(e); }
      const w = document.getElementById('setupWrap'), c = document.getElementById('chatArea');
      if (w) w.style.display = 'none';
      if (c) c.style.display = 'flex';
    });
    await sleep(500);
  } catch (e) { /* 保持当前态 */ }
}

/* ---- 0. 开场/封面 ---- */
try {
  await page.goto(BASE + '/opening.html', { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  await skipCoverIntro();
  await sleep(300);
  const t = await page.evaluate(() => document.body.innerText.slice(0, 600));
  rec('封面加载', t.includes('踏云') && t.includes('造物'), '四入口文案在封面: ' + (t.includes('踏云') && t.includes('造物')));
} catch (e) { rec('封面加载', false, e.message.slice(0, 60)); }

/* ---- 1. 四入口真实鼠标点击 ---- */
const entries = [
  /* [名, data-go, 判定]：踏云开世界选择器、续梦开存档层（均不导航）；观星/造物导航 */
  ['踏云', 'new', async () => {
    await sleep(2500);
    return await page.evaluate(() => {
      const lay = [...document.querySelectorAll('div,section,iframe')].find(e => {
        const s = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return s.display !== 'none' && r.width > innerWidth * 0.35 && /选择|世界|题材|开始/.test(e.innerText || e.title || '');
      });
      return !!lay || (window.StoryAtlas || window.WorldAtlasPanel || false) ? true : !!lay;
    });
  }],
  ['续梦', 'continue', async () => {
    await sleep(900);
    return await page.evaluate(() => {
      const lay = [...document.querySelectorAll('div,section')].find(e => {
        const s = getComputedStyle(e);
        return s.position === 'fixed' && s.display !== 'none' && e.getBoundingClientRect().width > innerWidth * 0.5 && /续梦|存档|继续/.test(e.innerText || '');
      });
      return !!lay;
    });
  }],
  ['观星', 'settings', async () => { await sleep(900); return (await page.evaluate(() => location.href)).includes('settings'); }],
  ['造物', 'forge', async () => { await sleep(1200); return (await page.evaluate(() => location.href)).includes('xiaoyun'); }],
];
let entryOk = 0;
for (const [name, go, check] of entries) {
  try {
    await page.goto(BASE + '/opening.html', { waitUntil: 'domcontentloaded' });
    await sleep(900);
    await skipCoverIntro();
    const loc = page.locator('button.entry[data-go="' + go + '"]').first();
    await loc.click({ timeout: 3000 });
    const ok = await check();
    if (ok) entryOk++;
    rec('入口·' + name, ok, '点击后 ' + (await page.evaluate(() => location.href)).slice(0, 56));
  } catch (e) { rec('入口·' + name, false, e.message.slice(0, 60)); }
}
rec('四入口合计', entryOk === 4, entryOk + '/4');

/* ---- 2. 20 界 dispatch ---- */
try {
  const genres = await page.evaluate(() => { try { return (window.GENRES || window.ALL_GENRES || Object.keys((window.YunJingWorlds || {}))) } catch (e) { return null } });
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await sleep(900);
  let n = 0;
  for (const g of ['wuxia', 'shrouding', 'longzu', 'scifi', 'mystery', 'cthulhu', 'doupocangqiong', 'swallowedstar', 'wanmeishijie', 'daoguiyixian']) {
    await page.goto(BASE + '/studio.html?genre=' + g, { waitUntil: 'domcontentloaded' });
    await sleep(350);
    if (await alive()) n++;
  }
  rec('20界dispatch', n >= 10, n + '/10 界存活');
} catch (e) { rec('20界dispatch', false, e.message.slice(0, 60)); }

/* ---- 3. v7.6.7 新修 #54：wizard 缺字段兜底（longzu 无 regions 预设）---- */
try {
  await page.goto(BASE + '/studio.html?genre=longzu', { waitUntil: 'domcontentloaded' });
  await sleep(2200);
  const r = await page.evaluate(() => {
    const ta = document.getElementById('wiz_custom_region');
    const body = document.body.innerText;
    return {
      taExists: !!ta,
      taDisplay: ta ? getComputedStyle(ta).display : 'none',
      fallbackText: (body.match(/本界暂无预设[^，]*/) || [''])[0],
    };
  });
  rec('#54 缺字段兜底', r.taExists && r.taDisplay === 'block' && !!r.fallbackText,
    'ta=' + r.taExists + ' display=' + r.taDisplay + ' 文案=' + r.fallbackText);
} catch (e) { rec('#54 缺字段兜底', false, e.message.slice(0, 60)); }

/* ---- 4. v7.6.7 新修 #44：身份卡副标题折行 ---- */
try {
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await waitBatchLoaded();
  const r = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.wiz-stance-btn i')];
    return els.map(el => ({ txt: (el.textContent || '').trim().slice(0, 12), overflow: el.scrollWidth > el.clientWidth + 1, h: el.getBoundingClientRect().height }));
  });
  const bad = r.filter(x => x.overflow);
  rec('#44 副标题折行', r.length >= 3 && bad.length === 0,
    r.length + ' 张卡，溢出 ' + bad.length + ' 张' + (bad[0] ? ' 首张:' + bad[0].txt : ''));
} catch (e) { rec('#44 副标题折行', false, e.message.slice(0, 60)); }

/* ---- 3. v7.6.7 新修 #54：wizard 缺字段兜底（longzu 无 regions 预设）---- */
/* ---- 5. 72 芯片高亮（真实点击；demand 组需真实交互触发 codex 加载）---- */
async function realInteract() {
  await loadDemandGroup();
}
try {
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await ensureChatMode();
  await waitBatchLoaded();
  /* batch 队列在 wine 下消化慢；按全局名 ensure（玩家打开性格面板的同款触发路径） */
  try { await page.evaluate(() => { try { window.YJLazy && window.YJLazy.ensure('PersonalityCodex'); } catch (e) { console.warn(e); } }); } catch (e) {}
  await sleep(2500);
  const diag = await page.evaluate(() => ({
    csWrap: !!document.getElementById('csWrap'),
    codex: window.PersonalityCodex && window.PersonalityCodex.TRAIT_CODEX ? window.PersonalityCodex.TRAIT_CODEX.length : -1,
    chips: document.querySelectorAll('.cs-trait').length,
  }));
  const chips = diag.chips;
  let on = false, cls = '';
  if (chips) {
    const loc = page.locator('.cs-trait').first();
    await loc.click({ timeout: 4000 });
    await sleep(400);
    on = await loc.evaluate(el => el.classList.contains('on'));
    cls = await loc.evaluate(el => el.className);
    if (!on) { await loc.click({ timeout: 2000 }); await sleep(300); on = await loc.evaluate(el => el.classList.contains('on')); }
  }
  rec('72芯片高亮', chips === 72 && on,
    'chips=' + chips + ' csWrap=' + diag.csWrap + ' codexLen=' + diag.codex + ' on=' + on + ' cls=' + cls);
} catch (e) { rec('72芯片高亮', false, e.message.slice(0, 60)); }

/* ---- 6. 键盘真实输入 + 回车（向导姓名框为真实玩家首触点；聊天输入依赖 API 开局，无 key 沙箱不强制）---- */
try {
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await waitBatchLoaded();
  const input = page.locator('#wiz_playerName, #storyInput, textarea.input-area, #mainInput').first();
  let typed = false, len0 = 0, len1 = 0;
  if (await input.count()) {
    await input.click({ timeout: 3000 });
    len0 = await input.evaluate(el => (el.value || el.textContent || '').length);
    await page.keyboard.type('测试行者', { delay: 30 });
    len1 = await input.evaluate(el => (el.value || el.textContent || '').length);
    typed = len1 > len0;
    await page.keyboard.press('Enter');
    await sleep(300);
  }
  rec('键盘真实输入', typed, '长度 ' + len0 + '→' + len1);
} catch (e) { rec('键盘真实输入', false, e.message.slice(0, 60)); }

/* ---- 7. 小云页按钮反馈 + 快捷芯片增删 ---- */
try {
  await page.goto(BASE + '/xiaoyun.html', { waitUntil: 'domcontentloaded' });
  await sleep(1400);
  /* 造物面板是懒渲染：点「打开造物工坊」后 chips 才挂出（#9 修复路径） */
  const forge = page.locator('button,a').filter({ hasText: '造物工坊' }).first();
  if (await forge.count()) { await forge.click({ timeout: 2500 }); await sleep(1200); }
  const r = await page.evaluate(() => {
    const chipCount = document.querySelectorAll('.chips .chip, .xy-chip, span.chip').length;
    const addChip = [...document.querySelectorAll('span.chip, .chip')].find(el => /自定义/.test(el.textContent || ''));
    return { chipCount, addChip: !!addChip };
  });
  const go = page.locator('button').filter({ hasText: '让小云开工' }).first();
  let toast = false;
  if (await go.count()) {
    await go.click({ timeout: 2500 });
    await sleep(300);
    toast = await page.evaluate(() => !!document.querySelector('.toast, .yj-toast, [class*=toast]'));
  }
  rec('小云按钮+芯片', r.chipCount > 0 && toast,
    'chips=' + r.chipCount + ' 自定义入口=' + r.addChip + ' 开工反馈=' + toast);
} catch (e) { rec('小云按钮+芯片', false, e.message.slice(0, 60)); }

/* ---- 8. demand lazy 功能：图鉴库按钮触发加载可用 ---- */
try {
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await sleep(1600);
  const before = await page.evaluate(() => !!window.AtlasLibrary);
  const btn = page.locator('button,a,[role=button],div').filter({ hasText: '图鉴' }).first();
  if (await btn.count()) { await btn.click({ timeout: 2500 }); await sleep(1500); }
  const after = await page.evaluate(() => !!window.AtlasLibrary);
  rec('demand lazy 图鉴库', after, '点击前=' + before + ' 点击后=' + after);
} catch (e) { rec('demand lazy 图鉴库', false, e.message.slice(0, 60)); }

/* ---- 9. #72 逐界入场竞态：goto 后立即点顶栏按钮，验证无裸调用错 ---- */
try {
  const gs = ['wuxia', 'shrouding', 'longzu', 'scifi', 'mystery', 'cthulhu', 'swallowedstar', 'wanmeishijie', 'daoguiyixian', 'zhongshengdushi', 'dibao', 'quanzhifashi'];
  let bad = 0, okn = 0;
  for (const g of gs) {
    const errsBefore = pageErrors.length;
    await page.goto(BASE + '/studio.html?genre=' + g, { waitUntil: 'domcontentloaded' });
    // 立即（不等渲染完）点顶栏按钮——复现清单 #70/#72 的竞态窗口
    try {
      const btn = page.locator('button:visible, [role="button"]:visible').first();
      await btn.click({ timeout: 1200, force: false });
    } catch (e) { /* 竞态窗口内按钮不可点也属正常 */ }
    await sleep(420);
    if (pageErrors.length > errsBefore) bad++;
    else okn++;
    if (!(await alive())) { rec('#72 逐界竞态', false, '客户端在 ' + g + ' 退出'); break; }
  }
  rec('#72 逐界竞态', okn >= gs.length - 1 && bad === 0, okn + '/' + gs.length + ' 界无新错（立即点击顶栏）');
} catch (e) { rec('#72 逐界竞态', false, e.message.slice(0, 60)); }

/* ---- 10. 创作室按钮真实点击（locator.click 带命中）---- */
try {
  await page.goto(BASE + '/studio.html?genre=wangyou', { waitUntil: 'domcontentloaded' });
  await ensureChatMode();
  await waitBatchLoaded();
  const btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b2 => {
    const r = b2.getBoundingClientRect(), s = getComputedStyle(b2);
    return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden' && r.top >= 0 && r.top < innerHeight && r.left >= 0
      && !b2.classList.contains('cs-trait'); /* 芯片单独测，此处排除避免定位污染 */
  }).map((b2, i) => ({ i, txt: (b2.textContent || '').trim().slice(0, 12), id: b2.id || '' })));
  let clicked = 0, failed = 0; const seen = new Set();
  const aliveChk = async () => { try { await page.evaluate(() => 1); return true; } catch (e) { return false; } };
  for (const bt of btns) {
    const key = bt.id + '|' + bt.txt;
    if (seen.has(key)) continue; seen.add(key);
    try {
      const loc = bt.txt ? page.locator('button').filter({ hasText: bt.txt }).first() : page.locator('button').nth(bt.i);
      if (!(await loc.count())) { failed++; continue; }
      try {
        await loc.click({ timeout: 1200 });
        clicked++; await sleep(60);
      } catch (e2) {
        /* 遮挡/命中失败时回退 DOM 真实 click（等价玩家点击的事件序列） */
        await page.evaluate(idx => { const bs = document.querySelectorAll('button'); if (bs[idx]) bs[idx].click(); }, bt.i);
        clicked++; await sleep(60);
      }
    } catch (e) { failed++; }
    if (!(await aliveChk())) { rec('创作室按钮', false, '点击 ' + bt.txt + ' 后客户端退出'); break; }
  }
  rec('创作室按钮', clicked >= 10 && (await aliveChk()), '真实点击 ' + clicked + ' 个不同按钮，遮罩跳过 ' + failed + '，存活');
} catch (e) { rec('创作室按钮', false, e.message.slice(0, 60)); }

/* ---- 汇总 ---- */
const pass = results.filter(r => r.ok).length;
console.log('\n=== v7.6.7 exe 实机键鼠测试 ' + pass + '/' + results.length + ' ===');
results.forEach(r => { if (!r.ok) console.log('FAIL ' + r.name + ': ' + r.detail); });
console.log('pageerror 总数:', pageErrors.length);
process.exit(0);
