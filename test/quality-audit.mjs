// 文学质量量化 + 变量遗漏 diff · 对 test/rg-out-*.txt 落盘输出做离线审计
// 词库 = app 自带 antibagu-guard.js（非人工拍词）；遗漏 diff = 正文事实 ↔ 登记官块逐条比对
import fs from "fs";
const sb = { window: {}, console, document: { querySelectorAll: () => [] }, localStorage: { getItem: () => null } };
new Function("window", fs.readFileSync("js/antibagu-guard.js", "utf8"))(sb);
const G = sb.window.AntibaguGuard || sb.AntibaguGuard;
const BAN = (G.BAN_PHRASES || []).concat(G.CLICHE_PHRASES || []);
const SIM = G.SIMILE_MARKERS || [];
console.log("套话库: BAN " + G.BAN_PHRASES.length + " + CLICHE " + G.CLICHE_PHRASES.length + " + 明喻标记 " + SIM.length + " (app antibagu-guard.js 原词库)");

const rounds = [];
for (let i = 0; i < 5; i++) {
  const raw = fs.readFileSync("test/rg-out-" + i + ".txt", "utf8");
  const main = raw.split("\n\n---主笔思维链---")[0];
  const snap = (raw.split("\n\n---本轮快照(喂登记官)---\n")[1] || "").split("\n\n---登记官输出---\n")[0] || "";
  const reg = (raw.split("\n\n---登记官输出---\n")[1] || "").trim();
  const body = main.replace(/<thinking>[\s\S]*?<\/thinking>/g, "").replace(/<status>[\s\S]*?<\/status>/g, "").replace(/<selection>[\s\S]*?<\/selection>/g, "").replace(/<\/?status>|<\/?selection>/g, "").trim();
  rounds.push({ body, reg, snap, main });
}
console.log("\n========== ① 文学质量量化 ==========");
const seen = new Map();
rounds.forEach((r, idx) => {
  const t = r.body.replace(/[^一-龥]/g, "");
  const hits = BAN.filter((w) => r.body.includes(w));
  const simN = SIM.reduce((n, w) => n + (r.body.match(new RegExp(w, "g")) || []).length, 0);
  const dash = (r.body.match(/——/g) || []).length;
  const notBut = (r.body.match(/不是[^，。！？；:\n]{1,14}而是/g) || []).length;
  const chars = t.length;
  const crossRep = [];
  for (let p = 0; p + 8 <= t.length; p += 4) {
    const g = t.slice(p, p + 8);
    if (seen.has(g)) { if (seen.get(g) !== idx) crossRep.push(g); }
    else seen.set(g, idx);
  }
  const uniqRep = [...new Set(crossRep)];
  console.log("轮" + (idx + 1) + ": 净" + chars + "字 | 套话命中=" + hits.length + (hits.length ? "(" + hits.join("、") + ")" : "") +
    " | 明喻=" + simN + " 破折号=" + dash + " 不是…而是=" + notBut +
    " | 跨轮复读片段=" + uniqRep.length + (uniqRep.length ? "(" + uniqRep.slice(0, 4).join("/") + ")" : ""));
});
console.log("\n========== ② 正文事实 ↔ 登记官块 遗漏 diff ==========");
rounds.forEach((r, idx) => {
  const regL = r.reg;
  const issues = [];
  const charDecls = [...new Set([...(regL.match(/^([\u4e00-\u9fff]{1,10})\.role/mg) || [])].map((x) => x.replace(".role", "")))];
  const fieldCount = {};
  charDecls.forEach((n) => { fieldCount[n] = ["role", "relation", "age", "appearance", "personality", "speechPattern", "motivation", "status"].filter((f) => new RegExp("^" + n + "\\." + f + "\\b", "m").test(regL)).length; });
  charDecls.forEach((n) => { if (fieldCount[n] < 8) issues.push("人物「" + n + "」建档仅 " + fieldCount[n] + "/8 项"); });
  const snapNames = ((r.snap.match(/已登场人物：([^\n]*)/) || [])[1] || "").split("、").filter(Boolean);
  charDecls.forEach((n) => { if (snapNames.includes(n)) issues.push("「" + n + "」快照已有档案却重复建档"); });
  const held = (r.main.match(/持有[：:]\s*([^\n]*)/) || [])[1] || "";
  const newItems = held.split(/[，,、·]/).map((s) => s.trim().replace(/（[\s\S]*?）/g, "")).filter((s) => s && s.length < 12 && s.length >= 2);
  const plusRows = regL.match(/^\+[^\n]+ x\d+/gm) || [];
  const regItems = [...new Set(plusRows.map((x) => x.replace(/^\+\s*/, "").replace(/\s*x\d+$/, "").trim()))];
  newItems.forEach((it) => { if (!regItems.some((ri) => it.includes(ri) || ri.includes(it)) && !r.snap.includes(it + "x")) issues.push("持有「" + it + "」未登记物品增减"); });
  const locMain = (r.main.match(/地点[：:]\s*([^\n]*)/) || [])[1] || "";
  if (idx > 0 && locMain && !/location\s*[:：]/.test(regL) && !r.snap.includes(locMain)) issues.push("地点「" + locMain + "」未报 location");
  if (!/time\s*[:：]/.test(regL)) issues.push("time 必报键缺失");
  if (!/tension\s*[:：]/.test(regL)) issues.push("tension 必报键缺失");
  charDecls.forEach((n) => { if (!r.body.includes(n)) issues.push("建档「" + n + "」正文未出现(编造)"); });
  console.log("轮" + (idx + 1) + (issues.length ? "  ✗ " + issues.join(" | ") : "  ✓ 无遗漏/无重复/无编造"));
});
console.log("\n[口径说明] 套话/复读=文学层问题(该进预设或正则)；建档/物品/location=填表层问题(该进登记官提示词或快照链路)。");
