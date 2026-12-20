/* t_md_cleanup.cjs · v7.7.0 · 正文 markdown 面板结构通用剥离 回归
 *
 * 背景：v7.6.9 把清洗从"逐界打地鼠"改通用剥离（headRe 标题/tableRe 表格/
 * listFieldRe 列表字段/boldFieldRe 加粗字段 + 新增 emojiHeadRe 裸 emoji 标题）。
 * 本测试**从 js/ai-response-handler.js 实时提取这些正则还原**（不手抄，防漂移），
 * 复刻 filter 判定，断言：面板结构行 → 剥；正常叙事 → 留。
 * 末尾加"防回退哨兵"：确保源码里 emojiHeadRe 真实存在且含排除集（防被人改回）。
 *
 * offline 级：纯 node、不起浏览器、不调接口。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const MODULE = path.join(__dirname, "../../js/ai-response-handler.js");
const src = fs.readFileSync(MODULE, "utf8");

/* 从源码里抠出 "var NAME = /.../flags;" 的正则，还原为 RegExp（防手抄漂移） */
function grabRe(name) {
  const re = new RegExp("var\\s+" + name + "\\s*=\\s*(/[^\\n]+?/[a-z]*)\\s*;");
  const m = src.match(re);
  if (!m) throw new Error("源码里没找到正则 " + name + "（清洗逻辑是否被移动？需更新本测试）");
  const lit = m[1]; // 形如  /^\p{...}/u
  const lastSlash = lit.lastIndexOf("/");
  const body = lit.slice(1, lastSlash);
  const flags = lit.slice(lastSlash + 1) || "";
  return new RegExp(body, flags);
}
const headRe = grabRe("headRe");
const tableRe = grabRe("tableRe");
const listFieldRe = grabRe("listFieldRe");
const boldFieldRe = grabRe("boldFieldRe");
const emojiHeadRe = grabRe("emojiHeadRe");

/* 复刻源码 isPanelField（L360-367）：键内不含句读才判面板字段，避免误伤叙事加粗 */
function isPanelField(t) {
  if (listFieldRe.test(t)) return true;
  var m = t.match(boldFieldRe);
  if (!m) return false;
  return !/[。！？!?，,；;、]/.test(m[1]);
}
/* 复刻源码 filter 的"是否结构行"判定（L368-373） */
function isStruct(line) {
  var t = String(line).trim();
  return headRe.test(t) || tableRe.test(t) || isPanelField(t) || emojiHeadRe.test(t);
}

let fails = 0;
function expectStruct(label, line) {
  if (isStruct(line)) { console.log("  ✓ 剥 " + label + "  「" + line + "」"); }
  else { console.log("  ✗ 应剥未剥 " + label + "  「" + line + "」"); fails++; }
}
function expectKeep(label, line) {
  if (!isStruct(line)) { console.log("  ✓ 留 " + label + "  「" + line + "」"); }
  else { console.log("  ✗ 误删 " + label + "  「" + line + "」"); fails++; }
}

console.log("t_md_cleanup · 通用面板剥离（正则从源码实时提取还原）");
/* —— 该剥的面板结构行（模型漏网、v7.6.9 前会残留）—— */
console.log("  [应剥]");
expectStruct("标题", "### 第一章：纸上的裂痕");
expectStruct("emoji面板标题", "📊 世界观状态推演");
expectStruct("emoji战斗", "⚔️ 战斗结算");
expectStruct("emoji地图", "🗺 世界状态");
expectStruct("表格头", "| 属性 | 值 |");
expectStruct("表格行", "| 氧气 | 100 |");
expectStruct("列表加粗字段", "- **舰船状态**：氧气 100 / 燃料 85");
expectStruct("加粗字段", "**当前通讯对象**：叶凡");
/* —— 该留的正常叙事（防误伤）—— */
console.log("  [应留]");
expectKeep("行内加粗", "他**握紧**了剑，目光如炬。");
expectKeep("章节回合", "第2回合：他踏入雪夜。");
expectKeep("普通叙事", "雪落在屋檐上，他推开门走进去。");
expectKeep("emoji完整句(句末)", "📊 他查看状态后松了口气。");
expectKeep("emoji感叹句", "⚔️ 战斗一触即发！");
expectKeep("emoji带全角冒号字段", "📊 当前血量：120 / 200");
expectKeep("emoji带半角冒号字段", "📊 当前血量: 120 / 200");
expectKeep("emoji短字段", "📊 状态：良好");

/* —— 防回退哨兵：确认源码里的 emojiHeadRe 没被改回（含排除冒号/句读的字符类）—— */
console.log("  [防回退哨兵]");
var srcEmoji = src.match(/var\s+emojiHeadRe\s*=\s*([^;]+);/);
if (srcEmoji && /\p\{Extended_Pictographic\}/.test(srcEmoji[1]) && /[：:]/.test(srcEmoji[1]) && /[。！？]/.test(srcEmoji[1])) {
  console.log("  ✓ 源码 emojiHeadRe 存在且排除集含冒号/句末（不会误删 emoji 带值字段/完整句）");
} else {
  console.log("  ✗ 源码 emojiHeadRe 缺失或排除集不完整（清洗可能被回退）"); fails++;
}
if (src.indexOf("if (emojiHeadRe.test(t)) return false;") < 0) {
  console.log("  ✗ filter 未接入 emojiHeadRe（判定没生效）"); fails++;
} else {
  console.log("  ✓ filter 已接入 emojiHeadRe");
}

console.log(fails === 0 ? "\n✅ MD_CLEANUP_OK · 通用剥离全部通过" : "\n❌ 有 " + fails + " 项不符");
process.exit(fails === 0 ? 0 : 1);
