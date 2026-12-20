#!/usr/bin/env node
/* 云境 · 零模型推荐校验器（v7.7.1）
 * 目标：运行时用户可见文案里，不得出现「针对具体大模型厂商/型号的褒扬、倾向、适配某用途」的表述。
 * 落实产品口径：云境不推荐任何模型，任何 OpenAI 兼容 / Gemini 兼容端点都能用。
 *
 * 判定范围（用户可见运行时文案）：js/config-modal.js 的 PROVIDERS[].tip / 可见模板字符串、
 *   settings.html / index.html / studio.html / opening.html / xiaoyun.html 可见文本、README.md 正文。
 * 明确排除（不算违规）：
 *   - 中性事实：申请地址、协议名、型号清单、免费额度、操作步骤（ollama pull / 接入点 ID）、
 *     聚合站客观覆盖范围（"含 Claude/GPT/Gemini"）；
 *   - 内部技术判据注释：base-model-mode.js 的 STRONG_KEYWORDS / STRONG_MODEL_HINTS（自适应机制，非产品推荐）；
 *   - 功能参数推荐："推荐开启流式 / 中思考（推荐）/ 自动适配（推荐）"（非模型）；
 *   - 世界观文案（如"最强地摊系统"）、历史档案 VERSIONS/changelog/release-notes。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 违规模式：对具体模型/厂商的褒扬、最佳化、绑定用途、倾向推荐
const BAD = [
  [/\b(最强|最快最省|最佳|极速|顶级|天花板)\b/, '绝对化褒扬'],
  [/(效果极佳|效果极好|中文理解佳|中文提示词效果好|出图快)/, '效果褒扬'],
  [/(适合主笔|适合变量|适合.{0,4}这类杂活)/, '绑定具体用途'],
  [/(首推|力荐|首选用|强烈建议用|优先用)\s*(deepseek|qwen|gemini|claude|gpt|kimi|豆包|glm|某)/i, '点名倾向推荐'],
  [/(免费|便宜|好用)\s*(gemini|deepseek|qwen|kimi|glm)[\w.\-]*\s*(皆可|即可|就行)/i, '免费型号倾向'],
  [/云境(推荐|首选|主力)\s*(大模型|模型|\w+模型)/, '云境推荐模型'],
];

const files = [
  'js/config-modal.js', 'settings.html', 'index.html', 'studio.html',
  'opening.html', 'xiaoyun.html', 'README.md',
];

let hits = [];
for (const f of files) {
  let text;
  try { text = read(f); } catch (e) { continue; }
  // README 的自动生成版本说明块会引用「删掉了哪些措辞」作元描述，不是界面倾向文案，跳过。
  if (f === 'README.md') {
    const a = text.indexOf('<!-- YJ_CHANGELOG_START -->');
    const b = text.indexOf('<!-- YJ_CHANGELOG_END -->');
    if (a !== -1 && b > a) text = text.slice(0, a) + text.slice(b);
  }
  text.split('\n').forEach((line, i) => {
    for (const [re, label] of BAD) {
      if (re.test(line)) hits.push({ file: f, line: i + 1, label, text: line.trim().slice(0, 120) });
    }
  });
}

const out = { generatedAt: new Date().toISOString(), scope: files, rules: BAD.map(([, l]) => l), violations: hits };
fs.writeFileSync(path.join(ROOT, 'test/atlas-audit/no-model-push-lint.json'), JSON.stringify(out, null, 2));

if (hits.length) {
  console.error(`✗ 发现 ${hits.length} 处模型倾向表述：`);
  for (const h of hits) console.error(`   ${h.file}:${h.line} [${h.label}] ${h.text}`);
  process.exit(1);
} else {
  console.log(`✓ 零模型推荐校验通过：扫描 ${files.length} 个运行时文件 × ${BAD.length} 条规则，0 违规`);
}
