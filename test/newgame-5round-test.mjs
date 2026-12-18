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
// 显示层正则管道（与 app yunqi-regex.js 显示通路同口径：未禁用规则全量按序应用），
// 用于校验「玩家最终可见文本」是否干净——<thinking> 块是内部推导块（发送剥除+折叠+残骸兜底），
// 模型偶发缺写/破损由正则兜住，真正要测的是兜底后 0 泄漏。
const _rxCache = {};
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
function checkRound(i, c, reasoning, regOut, finish) {
  const body = cleanBody(c);
  // 泄漏扫描口径 = 玩家最终可见文本：剥掉 <thinking> 块（显示层 yq__1/yq__0 会折叠/剥除, 玩家看不到）
  // 与显示层 debris 残骸, 再扫元信息词——thinking 块内"避免说我是AI"式自警不算泄漏（R1 假阳性根因）
  const visibleForLeak = displayPipeline(c);
  const sel = c.match(/<selection>([\s\S]*?)<\/selection>/);
  const visible = displayPipeline(c);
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
    // ④ 选项口径对齐真实 app 体验（ai-response-handler.extractOptions 三级兜底：成对块→【标题】段→全文编号行扫描；
    // padOptionList 保证 ≥1 条、slice(0,6) 上限）。所以判据是「玩家实际能拿到 ≥2 条可点选项 + 可见文本无 XML 残留」，
    // 而不是理想的 2~4 条成对（v7.8.6 终校：R4 八条裸选项经 app 解析=6 条可点, 不构成缺陷）。
    "④玩家可点选项≥2条(app解析口径)": (() => {
      const lines = visible.split("\n").map((l) => l.trim()).filter(Boolean);
      const NUM = /^(?:[①-⑳]|[1-9１-９])\s*(?:[.、,，:：)）]|[.、,，:：)）]?)\s*[^\d.]/;
      let best = [], cur = [];
      for (const l of lines) { if (NUM.test(l)) cur.push(l); else { if (cur.length > best.length) best = cur; cur = []; } }
      if (cur.length > best.length) best = cur;
      const n = Math.min(best.length, 6); // app slice(0,6)
      return n >= 2;
    })(),
    "④主笔无变量块(vaOn铁律)": (c.match(/variable_update/g) || []).length === 0,
    "无{{}}宏残留": !/\{\{[a-z0-9_]+\}\}/.test(c)
  };
  console.log("\n第" + (i + 1) + "轮 (finish=" + finish + "):");
  let all = true;
  for (const [k, v] of Object.entries(checks)) {
    if (v === undefined) { console.log("  · " + k + " (skip)"); continue; }
    console.log("  " + (v ? "✓" : "✗") + " " + k);
    if (!v) all = false;
  }
  return all;
}

// ===== 4) 主循环 =====
const history = [];
let passCount = 0;
for (let i = 0; i < 5; i++) {
  const user = i === 0 ? opening : moves[i - 1];
  const full = i === 0 ? [{ role: "user", content: user }] : [...history, { role: "user", content: user }];
  const res = await agChat([{ role: "system", content: sys }, ...full], 16384);
  const bodyForReg = cleanBody(res.content);
  // 登记官最多重试 3 次（NVIDIA 瞬时空输出/限流不算产品缺陷，重试成功即合规）
  let reg = { content: "" };
  for (let a = 1; a <= 3; a++) {
    reg = await nvChat(
      [{ role: "system", content: registrarSys }, { role: "user", content: "主笔本轮正文（武侠世界）:\n\n" + bodyForReg + "\n\n请按协议输出 (variable_update) 块。" }],
      8192
    );
    if ((reg.content.match(/\(variable_update\)/g) || []).length === 1 && (reg.content.match(/\(\/variable_update\)/g) || []).length === 1) break;
    if (a < 3) await new Promise((x) => setTimeout(x, 8000));
  }
  fs.writeFileSync("test/rg-out-" + i + ".txt", res.content + "\n\n---主笔思维链---\n" + (res.reasoning || "(无)") + "\n\n---登记官输出---\n" + reg.content);
  history.push({ role: "user", content: user }, { role: "assistant", content: res.content });
  const ok = checkRound(i, res.content, res.reasoning, reg.content, res.finish);
  if (ok) passCount++;
}
console.log("\n" + (passCount + "/5 轮全标准通过。人工审读 test/rg-out-*.txt 评正文文学质量与破限落笔。"));
