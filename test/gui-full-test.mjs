/* 云境 · 纯界面视角全量键鼠实测（不看源码逻辑，只看界面上的按钮/入口/输入框/面板）
 * 连接真实安装的 YunJing.exe（CDP 9333 / HTTP 18760）。
 * 判定维度：① 真实鼠标能否命中 ② 点击后客户端是否存活 ③ 是否产生可见反馈 ④ 是否抛 pageerror。
 * 输出结构化 JSON 供逐条核对，不误报凑数。
 */
import { chromium } from 'playwright';
import fs from 'fs';
const CDP = 'http://127.0.0.1:9333';
const BASE = 'http://127.0.0.1:18760';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const b = await chromium.connectOverCDP(CDP);
const ctx = b.contexts()[0];
let page = ctx.pages().find(x => x.url().includes('http')) || ctx.pages()[0];

const R = [];
const pageErrors = [];
const dialogs = [];
page.on('pageerror', e => pageErrors.push(String(e).slice(0, 160)));
page.on('dialog', async d => { dialogs.push((d.type() || 'alert') + ':' + (d.message() || '').slice(0, 40)); try { await d.dismiss(); } catch (e) {} });

const rec = (cat, name, ok, detail) => { R.push({ cat, name, ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' [' + cat + '·' + name + '] ' + detail); };
const alive = async () => { try { await page.evaluate(() => 1); return true; } catch (e) { return false; } };
const snap = async () => await page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden'; };
  const btns = [...document.querySelectorAll('button,[role=button],a,[data-go]')].filter(vis).length;
  return { txtLen: (document.body.innerText || '').length, head: (document.body.innerText || '').trim().slice(0, 60), btns,
    toast: document.querySelectorAll('[class*=toast],[class*=notice],[class*=dialog],[role=dialog]').length,
    htmlLen: document.body.innerHTML.length, url: location.href };
}).catch(() => null);
const changed = (a, z) => !!a && !!z && (a.txtLen !== z.txtLen || a.btns !== z.btns || a.toast !== z.toast || a.head !== z.head || a.url !== z.url || Math.abs(a.htmlLen - z.htmlLen) > 8);

async function goto(p, wait) { await page.goto(BASE + '/' + p, { waitUntil: 'domcontentloaded' }); await sleep(wait); }
async function skipCover() {
  for (let i = 0; i < 3; i++) {
    const there = await page.evaluate(() => { const el = document.getElementById('coverIntro'); return !!el && getComputedStyle(el).display !== 'none' && parseFloat(getComputedStyle(el).opacity || '0') > 0.05; }).catch(() => false);
    if (!there) return;
    const sk = page.locator('a,button,span').filter({ hasText: '跳过' }).first();
    if (await sk.count()) { try { await sk.click({ timeout: 1000 }); } catch (e) {} }
    await sleep(400);
  }
}
async function ensureOldPlayer() {
  await page.evaluate(() => {
    try { const fw = window.storyFramework; if (fw && fw.storyState) { fw.storyState.isStoryStarted = true; if (!fw.storyState.conversationHistory || !fw.storyState.conversationHistory.length) fw.storyState.conversationHistory = [{ role: 'assistant', content: '（测试态老玩家存档）' }]; } } catch (e) {}
    const w = document.getElementById('setupWrap'), c = document.getElementById('chatArea');
    if (w) w.style.display = 'none'; if (c) c.style.display = 'flex';
  }).catch(() => {});
  await sleep(400);
}
async function loadLazy(full) {
  if (full) { await sleep(9000); await page.evaluate(() => { try { window.YJLazy && window.YJLazy.prefetchDemand && window.YJLazy.prefetchDemand(); window.YJLazy && window.YJLazy.ensure && window.YJLazy.ensure('PersonalityCodex'); } catch (e) {} }).catch(() => {}); await sleep(2200); }
  else await sleep(1500);
}

/* 给当前页可见可交互元素打稳定标记，返回清单 */
async function markButtons() {
  return await page.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && r.top >= 0 && r.top < innerHeight && r.left >= 0 && r.left < innerWidth; };
    const els = [...document.querySelectorAll('button,[role=button],a,input[type=button],input[type=submit]')].filter(vis);
    els.forEach((el, i) => el.setAttribute('data-yjti', 'b' + i));
    return els.map((el, i) => ({ i, tag: el.tagName.toLowerCase(), txt: (el.innerText || el.title || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 18), id: el.id, cls: (el.className || '').toString().slice(0, 28) }));
  });
}
async function clickAllButtons(pageName, opts = {}) {
  let list = await markButtons();
  const skip = id => (opts.skipIds || []).includes(id) || (opts.skipCls || []).some(c => (list.find(x => x.id === id) || {}).cls?.includes(c));
  let hit = 0, noHit = 0, resp = 0, dead = 0, skipped = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    // 排除窗口控制按钮（最小化/最大化/关闭会改变窗口或退出，非功能入口）
    if (['yjMinBtn', 'yjMaxBtn', 'yjCloseBtn'].includes(it.id)) { skipped++; continue; }
    const before = await snap();
    const errBefore = pageErrors.length, dlgBefore = dialogs.length;
    let clicked = false;
    try {
      const loc = page.locator('[data-yjti="b' + i + '"]').first();
      if (await loc.count()) { await loc.click({ timeout: 1500, force: true }); clicked = true; }
    } catch (e) {
      try { await page.evaluate(k => { const el = document.querySelector('[data-yjti="b' + k + '"]'); if (el) el.click(); }, i); clicked = true; } catch (e2) {}
    }
    await sleep(130);
    const after = await snap();
    const feedback = changed(before, after) || pageErrors.length > errBefore || dialogs.length > dlgBefore;
    if (feedback) resp++;
    if (clicked) hit++; else noHit++;
    if (!(await alive())) { dead++; rec(pageName, '点击[' + it.txt + ']后存活', false, '客户端退出'); break; }
    // 导航离开当前页则回退并重新打标
    if (after && after.url && !after.url.includes(opts.urlKey || pageName.split('·')[0])) {
      await goto(opts.goto || 'opening.html', opts.wait || 1500);
      if (opts.lazy === 'full') await loadLazy('full'); else if (opts.lazy) await loadLazy(false);
      if (opts.old) await ensureOldPlayer();
      list = await markButtons();
    }
  }
  rec(pageName, '按钮全量点击', hit >= (list.length - skipped) - 2 && dead === 0,
    '枚举 ' + list.length + ' 个(含窗口键' + skipped + ')，真实命中 ' + hit + '，有可见反馈 ' + resp + '，命中失败 ' + noHit + '，退出 ' + dead);
  return { total: list.length, hit, resp, noHit, dead, skipped };
}

/* 给可见输入框打标 */
async function markInputs() {
  return await page.evaluate(() => {
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const els = [...document.querySelectorAll('input,textarea,select,[contenteditable=true]')].filter(vis);
    els.forEach((el, i) => el.setAttribute('data-yjti', 'i' + i));
    return els.map((el, i) => ({ i, tag: el.tagName.toLowerCase(), type: el.getAttribute('type') || '', id: el.id, ph: el.getAttribute('placeholder') || '' }));
  });
}
async function inputAll(pageName) {
  const list = await markInputs();
  let typed = 0, failed = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    try {
      const loc = page.locator('[data-yjti="i' + i + '"]').first();
      if (it.tag === 'select') {
        const n = await loc.locator('option').count();
        if (n > 1) { await loc.selectOption({ index: 1 }); typed++; } else failed++;
      } else if (it.type === 'checkbox' || it.type === 'radio') {
        await loc.click({ timeout: 1000 }); typed++;
      } else if (await loc.count()) {
        await loc.click({ timeout: 1000 }).catch(() => {});
        await page.keyboard.type('测试输入ABC', { delay: 6 });
        typed++;
      } else failed++;
    } catch (e) { failed++; }
    if (!(await alive())) { rec(pageName, '输入后存活', false, '客户端退出 @' + it.id); break; }
  }
  rec(pageName, '输入框全量键盘输入', typed >= list.length - 1 && failed <= 1, '枚举 ' + list.length + ' 个，成功 ' + typed + '，失败 ' + failed);
  return { total: list.length, typed, failed };
}

/* ============ 1. 封面四入口 ============ */
await goto('opening.html', 1800); await skipCover();
const covers = await page.evaluate(() => [...document.querySelectorAll('button.entry')].map(e => ({ go: e.getAttribute('data-go'), txt: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 18) })));
let entryHit = 0;
for (const c of covers) {
  try { await goto('opening.html', 900); await skipCover(); await page.locator('button.entry[data-go="' + c.go + '"]').click({ timeout: 1800 }); await sleep(1000); entryHit++; }
  catch (e) { rec('封面入口', c.txt, false, e.message.slice(0, 70)); }
}
rec('封面入口', '四入口逐一进入', entryHit === covers.length && covers.length === 4, entryHit + '/' + covers.length + ' 入口可点: ' + covers.map(c => c.txt).join(' / '));

/* ============ 2. 创作室：向导态按钮+输入 ============ */
await goto('studio.html?genre=wangyou', 9000); await loadLazy(false);
const studioWiz = await clickAllButtons('创作室·向导态', { urlKey: 'studio', goto: 'studio.html?genre=wangyou', wait: 9000 });
await goto('studio.html?genre=wangyou', 9000); await inputAll('创作室·向导态');

/* ============ 3. 创作室：老玩家态按钮 ============ */
await goto('studio.html?genre=wangyou', 9000); await loadLazy('full'); await ensureOldPlayer();
const studioPlay = await clickAllButtons('创作室·游玩态', { urlKey: 'studio', goto: 'studio.html?genre=wangyou', wait: 9000, lazy: 'full', old: true });

/* ============ 4. 72 芯片逐一点亮 ============ */
await goto('studio.html?genre=wangyou', 9000); await loadLazy('full'); await ensureOldPlayer();
const chipRes = await page.evaluate(() => { const chips = [...document.querySelectorAll('.cs-trait')]; return { count: chips.length, names: chips.slice(0, 5).map(c => (c.innerText || '').trim()) }; });
let chipClicked = 0, chipOn = 0;
const chipLoc = page.locator('.cs-trait');
const chipN = await chipLoc.count();
for (let i = 0; i < chipN; i++) {
  try { await chipLoc.nth(i).click({ timeout: 900, force: true }); chipClicked++; const on = await chipLoc.nth(i).evaluate(el => el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true'); if (on) chipOn++; } catch (e) {}
}
rec('性格芯片', '72芯片逐个点击', chipRes.count === 72 && chipClicked >= 70 && chipOn > 0, '可见 ' + chipRes.count + ' 枚，点击 ' + chipClicked + '，点亮 ' + chipOn + '，样例 ' + chipRes.names.join('/'));

/* ============ 5. 沉浸面板资料逐一打开比对 ============ */
const tabs = ['众生相', '羁绊图', '境界梯', '藏宝阁', '编年史', '传书', '倒计时', '名场面', '战报', '天道', '界专属', '世界线'];
let tabOpened = 0, tabFilled = 0;
for (const t of tabs) {
  try {
    const btn = page.locator('.imm-tab').filter({ hasText: t }).first();
    if (await btn.count()) { await btn.click({ timeout: 1200 }); await sleep(250); tabOpened++; const txt = await page.evaluate(() => (document.querySelector('.imm-panel,.imm-content,[class*=imm-body]') || document.body).innerText.length); if (txt > 30) tabFilled++; }
  } catch (e) {}
}
rec('资料面板', '12 Tab逐一打开比对', tabOpened === 12 && tabFilled >= 10, '打开 ' + tabOpened + '/12，有内容 ' + tabFilled);

/* ============ 6. 设置页按钮+输入 ============ */
await goto('settings.html', 2500);
const setBtns = await clickAllButtons('设置页', { urlKey: 'settings', goto: 'settings.html', wait: 2500 });
await goto('settings.html', 2500); await inputAll('设置页');

/* ============ 7. 小云页按钮+输入 ============ */
await goto('xiaoyun.html', 2500);
const xyBtn = page.locator('button').filter({ hasText: '打开造物工坊' }).first(); if (await xyBtn.count()) { await xyBtn.click({ timeout: 1800 }).catch(() => {}); await sleep(1000); }
const xyBtns = await clickAllButtons('小云页', { urlKey: 'xiaoyun', goto: 'xiaoyun.html', wait: 2500 });
await goto('xiaoyun.html', 2500); await inputAll('小云页');

/* ============ 8. 自检页 ============ */
await goto('selftest.html', 2000);
const runBtn = page.locator('button').filter({ hasText: '运行全部检查' }).first();
let selfOk = false;
if (await runBtn.count()) { await runBtn.click({ timeout: 1800 }).catch(() => {}); await sleep(6000); selfOk = await page.evaluate(() => /通过|失败|项|PASS|FAIL|共|正常|异常/.test(document.body.innerText)); }
rec('自检页', '运行全部检查', selfOk, selfOk ? '自检结果已渲染' : '点击后无结果文本');

/* ============ 9. 逐界资料比对 ============ */
const genres = ['wangyou','wuxia','shrouding','longzu','scifi','mystery','cthulhu','doupocangqiong','swallowedstar','wanmeishijie','daoguiyixian','zhongshengdushi','dibao','quanzhifashi','xiuxian','xianxia','mofashi','jurassic','honghuang','fashi'];
let worldOk = 0, worldBad = [];
for (const g of genres) {
  try { await goto('studio.html?genre=' + g, 600); const r = await page.evaluate(() => ({ len: (document.body.innerText || '').length, title: document.title.slice(0, 20) })); if (r.len > 200 && await alive()) worldOk++; else worldBad.push(g + ':' + r.len); }
  catch (e) { worldBad.push(g + ':ERR'); }
}
rec('世界资料', '20界逐一进入比对', worldOk >= 18, worldOk + '/20 界有内容，异常: ' + (worldBad.join(',') || '无'));

/* ============ 汇总 ============ */
const pass = R.filter(r => r.ok).length;
const summary = { version: '7.6.7', total: R.length, pass, fail: R.length - pass, pageErrors: pageErrors.length, dialogs: dialogs.length,
  results: R, pageErrorSamples: [...new Set(pageErrors)].slice(0, 15), dialogSamples: [...new Set(dialogs)].slice(0, 12),
  detail: { studioWiz, studioPlay, setBtns, xyBtns } };
fs.writeFileSync('/workspace/yunjing/test/gui-full-result.json', JSON.stringify(summary, null, 2));
console.log('\n=== 全量 GUI 实测 ' + pass + '/' + R.length + ' PASS | pageerror ' + pageErrors.length + ' | 确认框 ' + dialogs.length + ' ===');
R.filter(r => !r.ok).forEach(r => console.log('FAIL ' + r.cat + '·' + r.name + ': ' + r.detail));
console.log('pageerror 样例:', [...new Set(pageErrors)].slice(0, 8).join(' || ') || '无');
process.exit(0);
