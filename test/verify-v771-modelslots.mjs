/**
 * 云境 v7.7.1 · 配置界面「保存模型方案 + 一键切换」真实浏览器 E2E
 * 前置：python3 -m http.server 8941 --bind 127.0.0.1 （在仓库根）
 * 运行：NODE_PATH=/root/.config/yunjing-desktop/yj-content/node_modules node test/verify-v771-modelslots.mjs
 * 验证：①存两个档 ②下拉选中即切换（不点按钮）③storyApiConfig 真变了+表单回填 ④假切换防护 ⑤0 pageerror
 */
import { chromium } from '/root/.config/yunjing-desktop/yj-content/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8941';
const OUT = '/workspace/yunjing/test/atlas-audit/model-slots-v771-verify.json';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.error('  ✗ ' + m); } };

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

try {
  await page.goto(BASE + '/settings.html?dev=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.ConfigModal && window.ModelSlots), null, { timeout: 15000 });
  console.log('\n### 0. 清空档位、覆盖命名对话框');
  await page.evaluate(() => {
    localStorage.removeItem('yunjing.modelSlots');
    localStorage.removeItem('yunjing.modelSlotsActive');
    localStorage.removeItem('storyApiConfig');
    // 覆盖 UIDialog.prompt 让存档命名自动化（真实走 msSave 路径）
    if (window.UIDialog) window.UIDialog.prompt = async (o) => o.defaultValue || '自动命名档';
  });

  async function fillAndSave(endpoint, key, model, name) {
    await page.evaluate(({ endpoint, key, model, name }) => {
      document.getElementById('cfg_endpoint').value = endpoint;
      document.getElementById('cfg_key').value = key;
      document.getElementById('cfg_model').value = model;
      if (window.UIDialog) window.UIDialog.prompt = async () => name;
    }, { endpoint, key, model, name });
    await page.evaluate(() => window.ConfigModal.msSave());
    await page.waitForTimeout(150);
  }

  console.log('\n### 1. 存两个模型档（真实表单 → msSave）');
  await fillAndSave('https://api.deepseek.com/v1', 'sk-AAA', 'deepseek-chat', '档A');
  await fillAndSave('https://dashscope.aliyuncs.com/compatible-mode/v1', 'sk-BBB', 'qwen-max', '档B');
  const slots = await page.evaluate(() => window.ModelSlots.list());
  ok(slots.length === 2, `已保存 2 个档位（实际 ${slots.length}）`);
  const idA = slots.find(s => s.name === '档A')?.id;
  const idB = slots.find(s => s.name === '档B')?.id;
  ok(!!idA && !!idB, '两档各有独立 id');

  console.log('\n### 2. 下拉选中「档A」即切换（不点任何按钮）');
  await page.selectOption('#ms_slotSelect', idA);
  await page.waitForTimeout(250);
  let cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('storyApiConfig') || '{}'));
  ok(cfg.model === 'deepseek-chat' && cfg.endpoint === 'https://api.deepseek.com/v1',
     `切换后 storyApiConfig 变为档A（model=${cfg.model}）`);
  let formModel = await page.evaluate(() => document.getElementById('cfg_model').value);
  ok(formModel === 'deepseek-chat', `表单回填为档A模型（${formModel}）`);
  let active = await page.evaluate(() => window.ModelSlots.activeId());
  ok(active === idA, '激活档 id = 档A');

  console.log('\n### 3. 再切到「档B」，验证即时生效');
  await page.selectOption('#ms_slotSelect', idB);
  await page.waitForTimeout(250);
  cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('storyApiConfig') || '{}'));
  ok(cfg.model === 'qwen-max' && cfg.endpoint === 'https://dashscope.aliyuncs.com/compatible-mode/v1',
     `切换后 storyApiConfig 变为档B（model=${cfg.model}）`);
  formModel = await page.evaluate(() => document.getElementById('cfg_model').value);
  ok(formModel === 'qwen-max', `表单回填为档B模型（${formModel}）`);

  console.log('\n### 4. 假切换防护：注入无效档后选中，下拉应回退');
  await page.evaluate(() => {
    const arr = window.ModelSlots.list();
    arr.push({ id: 'bad_id', name: '坏档', ts: Date.now(), cfg: null });
    localStorage.setItem('yunjing.modelSlots', JSON.stringify(arr));
    window.ConfigModal.renderModelSlots();
  });
  await page.selectOption('#ms_slotSelect', 'bad_id');
  await page.waitForTimeout(250);
  const selNow = await page.evaluate(() => document.getElementById('ms_slotSelect').value);
  ok(selNow === idB, `无效档切换后下拉回退到真实生效档（当前=${selNow}）`);
  cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('storyApiConfig') || '{}'));
  ok(cfg.model === 'qwen-max', '无效档未污染 storyApiConfig，仍是档B');

  console.log('\n### 5. 0 pageerror');
  ok(pageErrors.length === 0, `无 pageerror（${pageErrors.length}）`);
  if (pageErrors.length) pageErrors.slice(0, 5).forEach(e => console.error('    ' + e));

} catch (e) {
  fail++;
  console.error('  ✗ 测试异常: ' + (e && e.stack || e));
} finally {
  const result = { generatedAt: new Date().toISOString(), pass, fail, pageErrors, verdict: fail === 0 ? 'PASS' : 'FAIL' };
  fs.mkdirSync('/workspace/yunjing/test/atlas-audit', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(`\n=== 结果：${pass} 通过 / ${fail} 失败 → ${result.verdict} ===`);
  await browser.close();
  process.exit(fail === 0 ? 0 : 1);
}
