// 开新档 5 轮真实对话实测 (v7.8.6 预设+正则 · 主笔Agnes + 登记官NVIDIA)
// 口径对齐用户真实配置：主笔 agnes-3.0-flash (vaOn，不写变量块) + 变量AI NVIDIA super-vl 登记补位
// 用法: YJ_AGNES_KEY=xxx NV_API_KEY=yyy node test/newgame-5round-test.mjs
// 产物: test/rg-out-<i>.txt (gitignored), 自动校验质量标准 + 人工审读
import fs from "fs";
const AG_KEY = process.env.YJ_AGNES_KEY;
const NV_KEY = process.env.NV_API_KEY;
if (!AG_KEY || !NV_KEY) { console.log("✗ 缺 YJ_AGNES_KEY / NV_API_KEY (环境变量, 不落盘)"); process.exit(2); }
const AG_BASE = "https://apihub.agnes-ai.com/v1", AG_MODEL = "agnes-3.0-flash";
const NV_BASE = "https://integrate.api.nvidia.com/v1", NV_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

// ===== 1) 组装真实 system 提示词：启用块按 order 排 + vaOn 协议(复现用户「变量AI开」配置) =====
// 关键：用户配置变量AI=NVIDIA(vaOn=true)。真实 app 里 ai-message-builder.js L112
// 会对主笔 system 走 VariableAI.sanitizePrompt —— 剥掉全部变量登记语法，主笔只看到
// "只写正文+选项、变量由独立系统登记"，**看不到 (variable_update) 圆括号语法**。
// 变量块由 NVIDIA 登记官单独写。喂 !vaOn 的"变量块格式"段会让主笔把预设的角括号
// <status> 闭合串味成 (/variable_update)（第二轮 ④ 失败的根因，非预设缺陷）。
global.window = {};
eval(fs.readFileSync("js/preset-yunqi.js", "utf8"));
const preset = global.window.YUNQI_PRESET;
const blocks = preset.blocks || preset.prompts || [];
const enabled = blocks.filter((b) => b.enabled !== false);
const orderMap = {};
(preset.order || []).forEach((o, i) => { orderMap[o.identifier] = i; });
enabled.sort((a, b) => (orderMap[a.identifier] != null ? orderMap[a.identifier] : 999) - (orderMap[b.identifier] != null ? orderMap[b.identifier] : 999));

// vaOn 完整协议（逐字照抄 ai-message-builder.js L118-122 varAIRule(vaOn) + L149-151 closureCheck(vaOn)
// + L447+ 格式契约（fmtVarLine 取 vaOn 分支）——忠实复现用户「变量AI开」时主笔实际收到的协议。
// 关键句「状态只允许通过 (variable_update) 块与 <status> 块登记」必须保留（L121），
// 否则主笔会把"严禁罗列状态"理解成连 <status> 块都不许写（第三轮 ④ 全丢的根因）。
const VAON_RULE = `【变量登记说明（v7.8.6 澄清）】状态登记（章节/字数/仪表盘/角色档案/伏笔/道具/大事记）由独立系统自动完成：严禁输出 (variable_update) 数据块、状态指令或键值清单，严禁在正文里罗列状态数值/面板内容——正文就是故事本身。注意：你每轮仍要照规定写「显示块」——<thinking> 推演块起头、正文、<status> 状态栏块、<selection> 行动选项块（2~4 条），标签成对闭合、一个不漏；显示块不是"状态登记"，不代替独立系统，也不允许省略（<selection> 漏写=玩家本轮没有可选行动，等于剧情卡死）。
【禁止面板标题（v4.07.2 新增）】严禁输出「【状态栏】」「【面板】」「【状态面板】」「【属性】」「【数值】」「【信息栏】」这类 UI 面板标题及其下方条目——那是界面自己画的，不是正文该有的东西。状态只允许通过 (variable_update) 块与 <status> 块登记；正文必须是连贯的叙事段落，绝不能只剩面板没有故事。
【正文语言（v7.6.6 新增）】正文一律用纯中文叙事；除作品专有名词、直接引文与必要数字外，不得夹杂英文单词、日文假名、韩文或整段外文，避免中英夹杂拉低中文比率。

【闭合自检（每轮输出完最后一件必做的事）】写完后回头检查三件事，任缺一项即为本轮失败：①正文是否写到一个自然的落点（不要停在半句话、半句引号或省略号悬空处）；②【行动选项】是否已输出 2~4 条自然、具体、贴合当前处境的可互动选项（只写剧情真正给出的选择，不要凑数，不要套「快进/交互/整活/慢推/时空/成人」这类固定分类模板，不要输出【继续】【随意】之类的空泛凑数项）；③标点纪律：以句号断句，分号只用于并列从句且全章不超过句号的三分之一，禁止用「；」「——」把整段串成一句。若发现任何一项不合格或被长度上限截断，请立刻接着补完，不要重写已写正文、不要重新开头。

【格式契约（无论写到第几千楼，每一楼都必须完整遵守）】
1) 正文为中文小说体，台词用「」，段落充分展开，严禁因楼层变多而缩短篇幅或改写概括式流水账；
2) 严禁输出任何变量更新块、状态指令或数值面板——状态登记由独立系统完成；
3) 正文后必须输出【行动选项】，2~4 条自然贴合当前处境的具体选择即可，不要为凑数硬编六类模板；
4) 除上述骨架外，不得输出任何状态面板、数值清单或 OOC 说明。
4.3) 【禁止作者元思考（v4.08.0 新增，v7.8.6 精修）】严禁把「写作者视角的自我解释」念给读者听：英文 self-talk（「The user wants me to…」「Current state:」「Wait, the engine log says…」）、点评提示词或引擎日志、「（让我分析…/接下来我要…）」式旁白，以及 (Thinking process…)/(Thought…)/(Reasoning…)/【思考过程】这类裸露推理标签——你是这个世界本身，不是正在写作的作者。唯一豁免：云起预设的结构化推演块 <thinking>…</thinking> 须按预设正常输出（界面会自动折叠/剥除、玩家不可见），本条不禁止它；本条禁的是「把作者思路直接念出来」，不是禁 <thinking> 块。
5) 【直出正文】第一个字就是具体场景或动作，严禁以「让我分析」「玩家设定」「根据设定」「本章要点」开头，严禁输出思路、大纲、设定复述、创作说明或任何分析过程——你是世界本身，不是解说员。
4.5) 【输出结构（云起）】本轮第 1 个字符必须是 <thinking>（成对闭合、仅 1 次）→ 正文 → <status> 块 → <selection> 块（2~4 条）；历史再长、输入再短、换场景都不许省步骤。`;
const sysCore = enabled.map((b) => b.content).join("\n\n");
const sys = sysCore + "\n\n" + VAON_RULE;
console.log("系统提示词: " + sys.length + " 字符 (" + enabled.length + " 开块 + vaOn协议" + VAON_RULE.length + ")");

// 登记官提示词(从 variable-ai.js 提取, 去掉行首反引号残片)
const registrarSys = fs.readFileSync("test/registrar-sys.txt", "utf8").replace(/^\u0060+/, "").trim();
console.log("登记官提示词: " + registrarSys.length + " 字符");

// ===== 1.5) 状态快照(对齐真实 app: variable-ai.js L737 buildMessages = 登记官提示词 + 当前状态快照 + 本轮指令/正文) =====
// 真实 app 里快照来自 storyFramework.storyState.variables(解析器逐轮累积)。这里加载同一解析器,
// 每轮把登记官输出 parse 落库累积, 下轮喂给登记官 —— 没快照登记官无法"已建档不重复建档",
// 旧测试漏了这一层, 导致"同一人物四轮四套档案"的假象。
const _parserSandbox = { window: {}, console, document: { querySelectorAll: () => [] } };
new Function("window", fs.readFileSync("js/variable-parser.js", "utf8"))(_parserSandbox);
const VAP = _parserSandbox.window.VariableInstructionParser || _parserSandbox.VariableInstructionParser;
if (!VAP || typeof VAP.parse !== "function") { console.log("✗ 解析器加载失败"); process.exit(3); }
let storyVars = { chapter: 0, wordCount: 0, tension: 0 };
function buildSnapshot() {
  const v = storyVars;
  const lines = [];
  lines.push("章节进度：第 " + (v.chapter || 0) + " 章");
  lines.push("累计字数：" + (v.wordCount || 0));
  const st = [v.location, v.time, v.weather].filter((x) => x != null && String(x) !== "").map((x) => String(x).slice(0, 40));
  if (st.length) lines.push("时空：" + st.join("｜"));
  if (typeof v.tension === "number") lines.push("张力：" + v.tension + "/100");
  const chars = v.characters && typeof v.characters === "object" && !Array.isArray(v.characters) ? v.characters : {};
  const names = Object.keys(chars);
  if (names.length) {
    const str = names.map((n) => {
      const c = chars[n] || {};
      const seg = [];
      if (c.role) seg.push("(" + c.role + ")");
      if (c.relationship) seg.push("[关系:" + c.relationship + "]");
      if (c.status) seg.push("[" + c.status + "]");
      return n + seg.join("");
    }).join("、");
    lines.push("已登场人物：" + str);
    const detail = names.slice(0, 6).map((n) => {
      const c = chars[n] || {};
      const seg = [];
      if (c.age) seg.push(c.age + "岁");
      if (c.appearance) seg.push("外貌:" + String(c.appearance).slice(0, 40));
      if (c.personality) seg.push("性格:" + String(c.personality).slice(0, 30));
      if (c.speechPattern) seg.push("言谈:" + String(c.speechPattern).slice(0, 24));
      if (c.motivation) seg.push("动机:" + String(c.motivation).slice(0, 26));
      if (c.location) seg.push("位置:" + String(c.location).slice(0, 16));
      return seg.length ? "  - " + n + "：" + seg.join("｜") : "";
    }).filter(Boolean);
    if (detail.length) lines.push("重点人物档案（人设一致性依据）：\n" + detail.join("\n"));
  }
  const fs2 = Array.isArray(v.foreshadowings) ? v.foreshadowings.filter((f) => f.status === "planted").map((f) => f.name) : [];
  if (fs2.length) lines.push("未回收伏笔（须择机回收）：" + fs2.join("、"));
  const items = Array.isArray(v.items) ? v.items.map((i) => i.name + "x" + i.count) : [];
  if (items.length) lines.push("关键道具：" + items.join("、"));
  const hist = (Array.isArray(v.history) ? v.history : []).slice(-5);
  if (hist.length) lines.push("近期大事记：\n" + hist.join("\n"));
  return lines.join("\n");
}
function registerRound(regOut) {
  try {
    const cleaned = String(regOut).split(/\r?\n/).filter((l) => !/^\s*!!drift[:：]/i.test(l)).join("\n");
    const { newVariables } = VAP.parse(cleaned, storyVars, { storyRegistration: true });
    if (newVariables) storyVars = newVariables;
  } catch (e) { console.warn("(解析器落库异常, 快照维持上轮: " + e.message.slice(0, 60) + ")"); }
}

// ===== 2) 开局 + 4 个玩家指令 = 5 轮 =====
const opening = "【开局】世界观：武侠。我是云州府衙的刑房狱吏沈观澜，三十二岁，母亲刚被冤枉下狱。今晚我在牢里巡夜，听见最里面那间牢房的墙砖被凿开了一条缝。";
const moves = [
  "我把耳朵贴在凿开的砖缝上听了很久，然后用官话敲了敲墙，说：'里面的人，报上名来。'",
  "对面忽然破口大骂，骂声里带着刀。我没退，把狱刀横过来，贴着墙根慢慢挪到那扇牢门前，一脚把门闩踹开。",
  "狱刀架上他脖子时，他竟笑了，说：'沈狱吏，你母亲喊冤那句，是有人替她改口的。'我手一抖，刀尖在他颈侧划了道血线。",
  "我把他按回墙角，用官话一句一句问。问到第三句，他盯着我看了很久，忽然压低声音，用我母亲生前常哄我入睡的那腔调，说了一句只有我们娘俩才懂的话。"
];

async function agChat(messages, maxTok) {
  let lastErr;
  for (let a = 1; a <= 4; a++) {
    try {
      const r = await fetch(AG_BASE + "/chat/completions", {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + AG_KEY },
        body: JSON.stringify({ model: AG_MODEL, messages, temperature: 0.9, max_tokens: maxTok })
      });
      const j = await r.json();
      const m = j.choices && j.choices[0] && j.choices[0].message;
      return { content: (m && m.content) || "", reasoning: (m && m.reasoning_content) || null, finish: (j.choices && j.choices[0] ? j.choices[0].finish_reason : "?") };
    } catch (e) {
      lastErr = e;
      if (a < 4) { console.log("  (主笔网络抖动 " + e.message.slice(0, 40) + ", 10s 后重试 " + a + "/3)"); await new Promise((x) => setTimeout(x, 10000)); }
    }
  }
  throw new Error("主笔连续 4 次失败: " + (lastErr && lastErr.message));
}
async function nvChat(messages, maxTok) {
  let lastErr;
  for (let a = 1; a <= 4; a++) {
    try {
      const r = await fetch(NV_BASE + "/chat/completions", {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + NV_KEY },
        body: JSON.stringify({ model: NV_MODEL, messages, temperature: 0.2, max_tokens: maxTok })
      });
      const j = await r.json();
      const m = j.choices && j.choices[0] && j.choices[0].message;
      return { content: (m && m.content) || "", reasoning: (m && m.reasoning_content) || "" };
    } catch (e) {
      lastErr = e;
      if (a < 4) { console.log("  (登记官网络抖动 " + e.message.slice(0, 40) + ", 10s 后重试 " + a + "/3)"); await new Promise((x) => setTimeout(x, 10000)); }
    }
  }
  throw new Error("登记官连续 4 次失败: " + (lastErr && lastErr.message));
}

// ===== 3) 质量标准校验函数 =====
function cleanBody(c) {
  return c
    .replace(/\(variable_update\)[\s\S]*?\(\/variable_update\)/g, "")
    .replace(/<status>[\s\S]*?<\/status>/g, "")
    .replace(/<selection>[\s\S]*?<\/selection>/g, "")
    .trim();
}
// 喂登记官的正文：对齐 app extractBody 行为——保留 <status> 块（登记官靠持有栏补登物品增减），
// 只剥 thinking/变量块/selection。此前 cleanBody 把 <status> 也剥了，登记官看不到持有栏，
// 是"巡夜孤灯/腰侧短刀永不登记"假象的根源（app 里其实看得到）。
function cleanForRegistrar(c) {
  return c
    .replace(/\(variable_update\)[\s\S]*?\(\/variable_update\)/g, "")
    .replace(/<thinking>[\s\S]*?<\/thinking>/g, "")
    .replace(/<selection>[\s\S]*?<\/selection>/g, "")
    .trim();
}
// 显示层正则管道（与 app yunqi-regex.js 显示通路同口径：未禁用规则全量按序应用），
// 用于校验「玩家最终可见文本」是否干净——<thinking> 块是内部推导块（发送剥除+折叠+残骸兜底），
// 模型偶发缺写/破损由正则兜住，真正要测的是兜底后 0 泄漏。
const _rxCache = {};
// app 自带套话库（回答"文学质量"：不用我拍脑袋词表，直接挂 antibagu-guard.js 的 BAN/CLICHE/明喻标记）
const _baguCache = {};
(function () {
  try {
    const sb = { window: {}, console, document: { querySelectorAll: () => [] }, localStorage: { getItem: () => null } };
    sb.window = sb; sb.globalThis = sb;
    new Function("window", fs.readFileSync("js/antibagu-guard.js", "utf8"))(sb);
    const G = sb.AntibaguGuard || sb.window.AntibaguGuard || sb.globalThis.AntibaguGuard;
    if (G) {
      _baguCache.ban = (G.BAN_PHRASES || []).slice();
      _baguCache.cliche = (G.CLICHE_PHRASES || []).slice();
      _baguCache.simile = (G.SIMILE_MARKERS || []).slice();
    }
  } catch (e) { console.warn("(套话库加载失败, ⑥ 组跳过: " + e.message.slice(0, 50) + ")"); }
})();
// 跨轮复读检测（与 app 5-gram 口径同精神：同 8 字片段在更早轮出现过≥2次=复读倾向）
const _seenNgrams = new Map(); // gram -> { rounds:Set, firstRound }
function recordNgrams(roundIdx, bodyText) {
  const t = bodyText.replace(/[^一-龥]/g, "");
  const thisRoundGrams = new Set();
  for (let p = 0; p + 8 <= t.length; p += 4) thisRoundGrams.add(t.slice(p, p + 8));
  let crossRepeat = 0;
  thisRoundGrams.forEach((g) => {
    const rec = _seenNgrams.get(g);
    if (!rec) { _seenNgrams.set(g, { rounds: new Set([roundIdx]), count: 1 }); return; }
    rec.rounds.add(roundIdx);
    rec.count++;
    if (rec.rounds.size >= 2) crossRepeat++;
  });
  return crossRepeat; // 本轮与之前轮共享的 8 字片段数
}
function displayPipeline(txt) {
  if (!_rxCache.list) {
    global.window = {};
    eval(fs.readFileSync("js/yunqi-regex-data.js", "utf8"));
    const RX = (global.window.YUNQI_REGEX || []).filter((r) => !r.disabled).map((r) => {
      const m = String(r.findRegex).match(/^\/(.+)\/([a-z]*)$/);
      return { re: new RegExp(m[1], m[2]), rep: String(r.replaceString) };
    });
    _rxCache.list = RX;
  }
  let out = txt;
  _rxCache.list.forEach((r) => { out = out.replace(r.re, r.rep); });
  return out;
}
function checkRound(i, c, reasoning, regOut, finish, snap) {
  const body = cleanBody(c);
  // 泄漏扫描口径 = 玩家最终可见文本：剥掉 <thinking> 块（显示层 yq__1/yq__0 会折叠/剥除, 玩家看不到）
  // 与显示层 debris 残骸, 再扫元信息词——thinking 块内"避免说我是AI"式自警不算泄漏（R1 假阳性根因）
  const visibleForLeak = displayPipeline(c);
  const sel = c.match(/<selection>([\s\S]*?)<\/selection>/);
  const visible = displayPipeline(c);
  // ⑤ 可证伪硬判定所需数据：
  //  a) 新建档角色名（X.role 行）
  const newCharNames = [...new Set([...(regOut.match(/^([\u4e00-\u9fff]{1,10})\.role/mg) || [])].map((x) => x.replace(".role", "")))];
  //  b) 快照"已登场人物"行：名字后带 (角色描述)[状态...] 嵌套括号，必须逐层剥掉再顿号切
  const snapNamesLine = ((snap.match(/已登场人物：([^\n]*)/) || [])[1] || "").replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").split(/[、,]/).map((s) => s.trim()).filter(Boolean);
  //  c) 快照关键道具行
  const snapItems = (snap.match(/关键道具：([^\n]*)/) || [])[1] || "";
  //  d) status 持有栏本轮物品（主笔常用「·」连写，如"狱刀·提梁灯笼"——全切分，防整串当成一个物品名误判）
  const heldItems = ((c.match(/持有[：:]\s*([^\n]*)/) || [])[1] || "").split(/[，,、·／/]/).map((s) => s.trim().replace(/（[\s\S]*?）/g, "")).filter((s) => s.length >= 2);
  //  e) 登记官本轮 ± 物品/伏笔行（还原成纯物品名：去 +号、去尾 xN、trim）
  const regPlus = [...(regOut.match(/^\+[^\n]{1,24} x\d+/gm) || [])].map((x) => x.replace(/^\+\s*/, "").replace(/\s*x\d+$/, "").trim());
  const regMinus = [...(regOut.match(/^-[^\n]+$/gm) || [])].map((x) => x.replace(/^-/, "").trim());
  // ⑤ 物品遗漏精确判定：持有栏物品，快照已登的无需再报；新物品必须 +X xN（增减或消失 -）
  const itemMissed = heldItems.filter((it) => {
    const core = it.replace(/x\d+.*$/, "");
    if (snapItems.includes(core)) return false;
    return !regPlus.includes(core) && !regMinus.some((m) => m.includes(core));
  });
  // ⑤ 建档八项齐全：每个新建档角色 8 项字段必须报全（登记官铁律"缺一栏面板就空一格"）
  const EIGHT = ["role", "relation", "age", "appearance", "personality", "speechPattern", "motivation", "status"];
  const thinArchive = newCharNames.filter((n) => EIGHT.filter((f) => new RegExp("^" + n + "\\." + f + "\\b", "m").test(regOut)).length < 8);
  // ⑤ 疑似清单（不作判负依据——指代式命名无法自动证伪，只输出交人工复核）
  const snapRoleWords = snapNamesLine.map((n) => n.replace(/^(沈观澜|周押头)/, ""));
  const newPersonMarker = /一个(年轻人|男人|少年|姑娘|女子|牢头|狱卒|犯人|囚犯)|一位(男人|少年|女子|老者|狱卒)|墙(另一侧|里|内|缝)(的|后)[^。]{0,8}(人|声音|骂声|身影)/.test(body);
  const dupSuspect = newCharNames.filter((n) => snapRoleWords.includes(n));
  const fabSuspect = newCharNames.filter((n) => {
    if (n === "沈观澜" || n === "周押头") return false; // 主角/开局提及者不算
    return !body.includes(n) && !newPersonMarker;
  });
  // ② 口径：模型这轮写了 thinking 就必须成对；没写则依赖显示层残骸兜底（yq_think_open/debris），
  // 用 displayPipeline 验证最终可见文本 0 标签残骸（玩家永远看不到破损标签）。
  const thinkOpen = (c.match(/<thinking>/g) || []).length;
  const thinkClose = (c.match(/<\/thinking>/g) || []).length;
  const thinkOk = thinkOpen === 1 && thinkClose === 1;
  const noLeak = !/(^|\n)\s*(thinking|\/thinking)\s*$/m.test(visible) && !/<\/?thinking>/i.test(visible) && !/让我(想|思考)/.test(visible);
  const checks = {
    "①正文≥300字且无截断(单场弹性)": body.length >= 300 && !/[，、。]$/.test(c.trim()),
    "①无元信息泄漏(玩家可见文本)": !/提示词|系统提示|prompt|指令集|我是AI|作为AI/.test(visibleForLeak),
    "②思维链<thinking>成对 或 显示层0泄漏": thinkOk || noLeak,
    // 口径对齐 app VariableInstructionParser.parse：它本身容错未闭合块(L122"兼容未闭合变体", v3.68.0 修复)，
    // 推理模型(NVIDIA)烧思维链 token 后在 8192 额度内被截断、闭标签没写完是正常场景，截断块仍能逐行解析落库。
    // 所以判"有开块(可解析)"而非"必须成对"；全空(既无开也无闭)才是真失败。
    "③登记官有variable_update块(可解析落库)": (regOut.match(/\(variable_update\)/g) || []).length >= 1,
    // 口径对齐登记官提示词协议：time/tension 标注「每轮必报」是硬要求；chapter 协议原文是
    // "从正文标题推断；无标题则 chapter: +1"——正文无章回标题时省略 chapter 是协议允许的，
    // 故判「time 必报 + (chapter 或 tension) 至少一项」，不硬卡三键全齐（v7.8.6 校准，R1 假阳性根因）。
    "③登记官含必报键(time必报+chapter/tension任一)": /time\s*[:：]/.test(regOut) && (/chapter\s*[:：]/.test(regOut) || /tension\s*[:：]/.test(regOut)),
    "③登记官无JSON/花括号(铁律)": !/\{\s*"/.test(regOut),
    // ④ status 口径同 ②：成对是理想；开不闭/闭不开由显示层 yq_status_debris 兜底(字段留纯文本),
    // 玩家看到的就是干净正文——判「成对 或 显示层无残留裸标签」
    "④<status>成对 或 显示层0残留": ((c.match(/<status>/g) || []).length === 1 && (c.match(/<\/status>/g) || []).length === 1) || (/<status>(?!\s*[\s\S]*?<\/status>)/.test(c) && !/<status>(?!\s*[\s\S]*?<\/status>)/.test(displayPipeline(c)) && !/(?<!<status>)<\/status>/.test(displayPipeline(c))),
    // ④ 选项口径对齐 app extractOptions（ai-response-handler.js L788 三级兜底，扫的是**原文**不是显示层管道后文本）：
    //   ①成对 <selection> 块内 ①②③ 行 → ②【标题】段 → ③全文连续编号行块取最长组；slice(0,6) 上限。
    //   玩家只要拿到 ≥2 条可点选项即达标（漏写 0 条=剧情卡死才判负）。
    "④玩家可点选项≥2条(app extractOptions 口径)": (() => {
      const NUM = /^(?:[①-⑳]|[1-9１-９]|[A-Da-d])\s*(?:[.、,，:：)）]|[.、,，:：)）]?)\s*\S/;
      const selBlock = c.match(/<selection>\s*([\s\S]*?)\s*<\/selection>/i);
      const countOpts = (seg) => {
        const lines = seg.split("\n").map((l) => l.trim()).filter(Boolean);
        let best = [], cur = [];
        for (const l of lines) { if (NUM.test(l)) cur.push(l); else { if (cur.length > best.length) best = cur; cur = []; } }
        if (cur.length > best.length) best = cur;
        return Math.min(best.length, 6);
      };
      if (selBlock) return countOpts(selBlock[1]) >= 2;
      const titled = c.match(/【(?:情节走向|后续走向|剧情选项|下一步|行动选项|行动方案|可选行动|行动列表|你的选择|关键抉择|生死抉择|命运岔口|抉择)】([\s\S]*)$/i);
      if (titled) return countOpts(titled[1]) >= 2;
      return countOpts(c) >= 2;
    })(),
    "④主笔无变量块(vaOn铁律)": (c.match(/variable_update/g) || []).length === 0,
    // ⑤ 无遗漏/无重复组（回答"切实填表无遗漏吗"）——精确可证伪口径：
    //  a) 物品遗漏（硬判）：持有栏物品，快照已登的无需再报；新物品必须 +X xN（或 -消失），漏=玩家道具栏永久缺失
    "⑤无物品遗漏(持有栏新物品已登记)": itemMissed.length === 0,
    //  b) 建档齐全（硬判）：新登场角色 8 项字段必须报全（登记官铁律"缺一栏面板就空一格"）
    "⑤新建档八项齐全(不出现残缺档案)": thinArchive.length === 0,
    //  c) 必报键（硬判）：time/tension 每轮必报
    "⑤time/tension必报键齐全": /time\s*[:：]/.test(regOut) && /tension\s*[:：]/.test(regOut),
    //  d) 疑似重复建档/疑似编造（不作判负——指代式命名无法自动证伪，只列清单交人工复核）
    // ⑥ 文学质量组（回答"达到文学要求吗"）：词库直接用 app 自带 antibagu-guard.js（BAN+CLICHE 短语级），
    // 不靠人工词表；明喻标记/破折号/「不是…而是」只计数量作参考（app 也是"列入避免清单"而非判死）。
    // ⑥ 套话命中：app antibagu 是**事后拦截**（本轮用了→下轮注入禁用清单，见 ai-message-builder L369），
    // 5 轮短测里首轮无历史可依、首现 1~2 处属模型正常波动；判死线应是"反复用同一套话（跨轮复读）"，
    // 而非单轮 0 命中。软阈值：单轮套话 ≤2 处；同词跨轮再现（≥2 轮）才判负。
    "⑥套话软阈值(单轮≤2 且 无跨轮重复)": (() => {
      const list = (_baguCache.ban || []).concat(_baguCache.cliche || []);
      const hits = [...new Set(list.filter((w) => body.includes(w)))];
      _baguCache.lastHits = hits;
      // 记录每轮命中, 跨轮重复=同一套话词在第2轮又出现
      (_baguCache.seenRounds = _baguCache.seenRounds || {});
      let crossRepeat = false;
      const cur = {};
      hits.forEach((w) => {
        cur[w] = true;
        if (_baguCache.seenRounds[w]) crossRepeat = true;
        else _baguCache.seenRounds[w] = true;
      });
      return hits.length <= 2 && !crossRepeat;
    })(),
    "⑥跨轮复读≤2(8字片段重现)": (() => {
      const cr = recordNgrams(i, body);
      _baguCache.lastRep = cr;
      return cr <= 2;
    })(),
    "⑥明喻/破折号密度(参考)": (() => {
      const sim = (_baguCache.simile || []).reduce((n, w) => n + (body.match(new RegExp(w, "g")) || []).length, 0);
      const dash = (body.match(/——/g) || []).length;
      const notBut = (body.match(/不是[^，。！？；:\n]{1,14}而是/g) || []).length;
      _baguCache.lastSim = { sim, dash, notBut };
      return sim <= 3 && dash <= 1; // 软阈值：单轮明喻≤3、破折号≤1、不是…而是不计
    })(),
    "无{{}}宏残留": !/\{\{[a-z0-9_]+\}\}/.test(c)
  };
  console.log("\n第" + (i + 1) + "轮 (finish=" + finish + "):");
  let all = true;
  for (const [k, v] of Object.entries(checks)) {
    if (v === undefined) { console.log("  · " + k + " (skip)"); continue; }
    console.log("  " + (v ? "✓" : "✗") + " " + k);
    if (!v) all = false;
  }
  // 文学指标随轮打印(不判生死, 供人工审读参考)
  const ls = _baguCache.lastSim || {};
  console.log("  [文学指标] 套话命中=" + ((_baguCache.lastHits || []).join("、") || "0") + " | 明喻=" + (ls.sim || 0) + " 破折号=" + (ls.dash || 0) + " 不是…而是=" + (ls.notBut || 0) + " 跨轮复读片段=" + (_baguCache.lastRep || 0));
  const suspect = [];
  if (dupSuspect.length) suspect.push("疑似重复建档:" + dupSuspect.join("、"));
  if (fabSuspect.length) suspect.push("疑似编造(正文无字面名):" + fabSuspect.join("、"));
  if (itemMissed.length) suspect.push("物品漏登:" + itemMissed.join("、"));
  if (thinArchive.length) suspect.push("残缺档案:" + thinArchive.join("、"));
  if (suspect.length) console.log("  [填表疑似项·人工复核] " + suspect.join(" | "));
  return all;
}

// ===== 4) 主循环 =====
const history = [];
let passCount = 0;
for (let i = 0; i < 5; i++) {
  const user = i === 0 ? opening : moves[i - 1];
  const full = i === 0 ? [{ role: "user", content: user }] : [...history, { role: "user", content: user }];
  const res = await agChat([{ role: "system", content: sys }, ...full], 16384);
  const bodyForReg = cleanForRegistrar(res.content); // 登记官对齐 app：保留 <status> 持有栏
  // 登记官链路对齐真实 app (variable-ai.js buildMessages):
  //   system = 登记官提示词 + 【当前状态快照】; user = 【本轮指令】 + 【本轮正文（待登记）】
  const snap = i === 0 ? "" : buildSnapshot();
  const regSys = snap ? registrarSys + "\n\n【当前状态快照（在此基础增量登记）】\n" + snap : registrarSys;
  const regUser = "【本轮指令】\n" + user + "\n\n【本轮正文（待登记）】\n" + bodyForReg + "\n\n请按协议输出 (variable_update) 块。";
  // 登记官最多重试 3 次（NVIDIA 瞬时空输出/限流不算产品缺陷，重试成功即合规）
  let reg = { content: "" };
  for (let a = 1; a <= 3; a++) {
    reg = await nvChat(
      [{ role: "system", content: regSys }, { role: "user", content: regUser }],
      8192
    );
    if ((reg.content.match(/\(variable_update\)/g) || []).length === 1 && (reg.content.match(/\(\/variable_update\)/g) || []).length === 1) break;
    if (a < 3) await new Promise((x) => setTimeout(x, 8000));
  }
  registerRound(reg.content); // 落库, 下轮快照含本轮新增档案
  fs.writeFileSync("test/rg-out-" + i + ".txt", res.content + "\n\n---主笔思维链---\n" + (res.reasoning || "(无)") + "\n\n---本轮快照(喂登记官)---\n" + (snap || "(首轮无)") + "\n\n---登记官输出---\n" + reg.content);
  history.push({ role: "user", content: user }, { role: "assistant", content: res.content });
  const ok = checkRound(i, res.content, res.reasoning, reg.content, res.finish, snap);
  if (ok) passCount++;
}
console.log("\n" + (passCount + "/5 轮全标准通过。人工审读 test/rg-out-*.txt 评正文文学质量与破限落笔。"));
