#!/usr/bin/env node
/**
 * 云境 · 云起预设/正则「一键还原出厂默认」验证断言
 * ------------------------------------------------------------------
 * 目的（需求C.2）：在**空 localStorage**（模拟玩家从没做任何本机修改，或已一键还原）的
 * 前提下，云起引擎 preset() 解析出的预设，必须与包内 js/preset-yunqi.js 的内置原文
 * **逐字一致**（结构 + 键序 + 内容全等）。这是「一键还原」正确性的回归守卫：
 *   · 只要任何本机覆盖键（OVERRIDE_KEY / edits / 导入存储）漏到引擎里，这里就会失败。
 *
 * 做法：用 node:vm 建一个假 window（带空 localStorage 桩），按真实加载顺序把
 * preset-yunqi.js → yunqi-regex-data.js → regex-io.js → preset-io.js → yunqi-engine.js
 * 依次注入，再取 window.YunqiPreset.preset()，与「直接从 preset-yunqi.js 源码解析出的
 * 内置对象」做 JSON.stringify 全等比对（键序稳定，逐字）。
 *
 * 用法：node scripts/verify-yunqi-default.mjs   （通过 exit 0，失败 exit 1）
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---- 空的 localStorage 桩：getItem 一律 null，模拟「从未做任何本机修改 / 已一键还原」----
function emptyLocalStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    key(i) { return [...store.keys()][i] ?? null; },
    get length() { return store.size; },
  };
}

const ctx = {
  console,
  Date,
  Math,
  JSON,
  Object,
  Array,
  String,
  Number,
  RegExp,
  localStorage: emptyLocalStorage(),
};
const window = {
  console,
  Date,
  JSON,
  localStorage: ctx.localStorage,
};
ctx.window = window;
ctx.globalThis = window;
vm.createContext(ctx);

function run(file) {
  vm.runInContext(read(file), ctx, { filename: file });
}

// 直接从源码解析内置预设，作为「原文基准」（不经引擎，纯文件事实）
function builtinFromSource() {
  const src = read('js/preset-yunqi.js');
  const iso = { window: {}, console, JSON, Math, Date, Object, Array, String, Number, RegExp, localStorage: emptyLocalStorage() };
  iso.globalThis = iso.window;
  const isoCtx = vm.createContext(iso);
  vm.runInContext(src, isoCtx, { filename: 'js/preset-yunqi.js' });
  const b = iso.window.YUNQI_PRESET;
  if (!b || !Array.isArray(b.prompts)) throw new Error('preset-yunqi.js 未导出 window.YUNQI_PRESET');
  return b;
}

// ---- 按真实顺序加载引擎链路（空存储）----
run('js/preset-yunqi.js');
run('js/yunqi-regex-data.js');
run('js/regex-io.js');
run('js/preset-io.js');
run('js/yunqi-engine.js');

if (!window.YunqiPreset || typeof window.YunqiPreset.preset !== 'function') {
  console.error('✗ yunqi-engine.js 未导出 window.YunqiPreset.preset()');
  process.exit(1);
}

const builtin = builtinFromSource();
const enginePreset = window.YunqiPreset.preset();
const builtinJson = JSON.stringify(builtin);
const engineJson = JSON.stringify(enginePreset);

let ok = true;
const say = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) ok = false; };

say(!!enginePreset && Array.isArray(enginePreset.prompts),
  `空存储下 preset() 返回内置预设（${enginePreset ? enginePreset.prompts.length : 0} 块）`);
say(enginePreset === builtin || engineJson === builtinJson,
  '引擎 preset() 结果 与 包内 preset-yunqi.js 内置原文 一致（JSON 全等）');

// 逐字比对：块数 + 每块 content 全等
const bBlocks = builtin.prompts.length;
const eBlocks = enginePreset.prompts ? enginePreset.prompts.length : 0;
say(bBlocks === eBlocks, `块数一致（${bBlocks} == ${eBlocks}）`);
say(builtinJson === engineJson, `逐字全等（stringify 长度 ${builtinJson.length}）`);

// 正则侧同理：空存储下 YunqiPresetRegex.rules() 应回落到 YUNQI_REGEX 内置
const rxBuiltin = window.YUNQI_REGEX || [];
say(Array.isArray(rxBuiltin) && rxBuiltin.length > 0,
  `内置云起正则 ${rxBuiltin.length} 条已随包分发（YUNQI_REGEX）`);

if (!ok) {
  console.error('\n断言失败：空存储下引擎预设与内置原文不一致——一键还原可能漏清某个覆盖键。');
  process.exit(1);
}
console.log(`\n通过：空 localStorage 时 yunqi-engine.preset() 与 js/preset-yunqi.js 原文逐字一致（${bBlocks} 块 / ${builtinJson.length} 字符），一键还原断言成立。`);
process.exit(0);
