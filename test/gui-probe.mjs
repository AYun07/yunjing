/* 纯界面探查：枚举页面内所有真实可见的按钮/入口/输入框，不看源码逻辑 */
import { chromium } from 'playwright';
const CDP = 'http://127.0.0.1:9333';
const BASE = 'http://127.0.0.1:18760';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.connectOverCDP(CDP);
const ctx = b.contexts()[0];
const page = ctx.pages().find(x => x.url().includes('http')) || ctx.pages()[0];

const PAGES = ['opening.html', 'studio.html?genre=wangyou', 'settings.html', 'xiaoyun.html', 'selftest.html'];
for (const p of PAGES) {
  try {
    await page.goto(BASE + '/' + p, { waitUntil: 'domcontentloaded' });
    await sleep(p.startsWith('studio') ? 9000 : 2500);
    const dump = await page.evaluate(() => {
      const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'; };
      const txt = el => (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      const btns = [...document.querySelectorAll('button, [role=button], a, input[type=button], input[type=submit], .btn, [data-go], [class*=btn]')].filter(vis)
        .map(el => ({ tag: el.tagName.toLowerCase(), txt: txt(el), id: el.id, cls: (el.className||'').toString().slice(0,30), go: el.getAttribute('data-go') }));
      const inputs = [...document.querySelectorAll('input, textarea, select, [contenteditable=true]')].filter(vis)
        .map(el => ({ tag: el.tagName.toLowerCase(), type: el.getAttribute('type')||'', id: el.id, ph: el.getAttribute('placeholder')||'', cls: (el.className||'').toString().slice(0,26) }));
      const iframes = [...document.querySelectorAll('iframe')].map(el => ({ id: el.id, src: (el.src||'').split('/').pop().slice(0,40) }));
      return { title: document.title, url: location.href, btnCount: btns.length, btns, inputCount: inputs.length, inputs, iframes };
    });
    console.log('\n====== ' + p + ' ======');
    console.log('title:', dump.title, '| 按钮:', dump.btnCount, '| 输入:', dump.inputCount, '| iframe:', dump.iframes.length);
    dump.btns.forEach((x, i) => console.log('  B' + i, x.tag, '[' + x.txt + ']', 'id=' + x.id, 'go=' + (x.go||''), 'cls=' + x.cls));
    dump.inputs.forEach((x, i) => console.log('  I' + i, x.tag, x.type, 'id=' + x.id, 'ph=[' + x.ph + ']', 'cls=' + x.cls));
    dump.iframes.forEach((x, i) => console.log('  F' + i, 'id=' + x.id, 'src=' + x.src));
  } catch (e) { console.log('\n====== ' + p + ' ====== ERROR ' + e.message.slice(0, 100)); }
}
console.log('\n=== PROBE DONE ===');
process.exit(0);
