/* 针对 4 个 FAIL 做元素级诊断：可见性、视口内、遮挡、真实 click 异常 */
import { chromium } from 'playwright';
const CDP = 'http://127.0.0.1:9333', BASE = 'http://127.0.0.1:18760';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.connectOverCDP(CDP);
const ctx = b.contexts()[0];
const page = ctx.pages().find(x => x.url().includes('http')) || ctx.pages()[0];
const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
async function goto(p, w) { await page.goto(BASE + '/' + p, { waitUntil: 'domcontentloaded' }); await sleep(w); }
async function ensureOld() { await page.evaluate(() => { try { const fw = window.storyFramework; if (fw && fw.storyState) { fw.storyState.isStoryStarted = true; fw.storyState.conversationHistory = fw.storyState.conversationHistory || [{ role: 'assistant', content: 'x' }]; } } catch (e) {} const w = document.getElementById('setupWrap'), c = document.getElementById('chatArea'); if (w) w.style.display = 'none'; if (c) c.style.display = 'flex'; }).catch(()=>{}); await sleep(400); }

/* --- 芯片诊断 --- */
await goto('studio.html?genre=wangyou', 9000); await sleep(9000);
await page.evaluate(() => { try { window.YJLazy && window.YJLazy.prefetchDemand && window.YJLazy.prefetchDemand(); window.YJLazy && window.YJLazy.ensure && window.YJLazy.ensure('PersonalityCodex'); } catch(e){} }).catch(()=>{});
await sleep(2500); await ensureOld();
const chipDiag = await page.evaluate(() => {
  const chips = [...document.querySelectorAll('.cs-trait')];
  return chips.slice(0, 3).map(el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    const cx = r.left + r.width/2, cy = r.top + r.height/2;
    const top = document.elementFromPoint(cx, cy);
    return { txt: (el.innerText||'').trim(), w: r.width, h: r.height, top: r.top, left: r.left, display: s.display, vis: s.visibility, opacity: s.opacity,
      inViewport: r.top>=0 && r.top<innerHeight && r.left>=0 && r.left<innerWidth,
      topEl: top ? (top.tagName+'.'+(top.className||'').toString().slice(0,20)) : 'null',
      coveredByOther: top && !el.contains(top) && !top.contains(el) };
  });
});
console.log('=== 芯片诊断（前3枚）===');
chipDiag.forEach((d,i)=>console.log(i, JSON.stringify(d)));
// 真实点击第 1 枚，打印异常
try { const loc = page.locator('.cs-trait').nth(0); console.log('  count=', await loc.count()); await loc.click({ timeout: 2500 }); console.log('  点击成功, on=', await loc.evaluate(el=>el.classList.contains('on'))); }
catch(e) { console.log('  点击异常:', String(e).slice(0, 260)); }

/* --- imm-tab 诊断 --- */
await goto('studio.html?genre=wangyou', 9000); await sleep(9000); await ensureOld();
const tabDiag = await page.evaluate(() => {
  const tabs = [...document.querySelectorAll('.imm-tab')];
  return tabs.map(el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return { txt: (el.innerText||'').trim(), w: r.width, h: r.height, top: Math.round(r.top), display: s.display, vis: s.visibility,
      inViewport: r.top>=0 && r.top<innerHeight, parent: (el.parentElement?.className||'').toString().slice(0,24) };
  });
});
console.log('\n=== imm-tab 诊断 (' + tabDiag.length + ') ===');
tabDiag.slice(0,6).forEach((d,i)=>console.log(i, JSON.stringify(d)));
try { const btn = page.locator('.imm-tab').filter({ hasText: '众生相' }).first(); console.log('  众生相 count=', await btn.count()); await btn.click({ timeout: 2500 }); console.log('  点击成功'); }
catch(e) { console.log('  点击异常:', String(e).slice(0, 260)); }

console.log('\npageerror:', errs.slice(0,6).join(' || ') || '无');
process.exit(0);
