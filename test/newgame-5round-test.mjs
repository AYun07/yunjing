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

// ===== 1) 组装真实 system 提示词：启用块按 order 排 + 协议规范(与 app 同源) =====
global.window = {};
eval(fs.readFileSync("js/preset-yunqi.js", "utf8"));
const preset = global.window.YUNQI_PRESET;
const blocks = preset.blocks || preset.prompts || [];
const enabled = blocks.filter((b) => b.enabled !== false);
const orderMap = {};
(preset.order || []).forEach((o, i) => { orderMap[o.identifier] = i; });
enabled.sort((a, b) => (orderMap[a.identifier] != null ? orderMap[a.identifier] : 999) - (orderMap[b.identifier] != null ? orderMap[b.identifier] : 999));

function extractProtocol() {
  const src = fs.readFileSync("js/ai-message-builder.js", "utf8").split("\n");
  const seg = []; let started = false;
  for (const ln of src) {
    if (ln.includes("【变量块格式（系统解析依赖）】")) started = true;
    if (started) seg.push(ln);
    if (started && ln.includes("错误示例（一律禁止）")) break;
  }
  let p = seg.join("\n").trim().replace(/^`/, "").replace(/\s*$/, "");
  if (!p.includes("(variable_update)")) throw new Error("协议段提取失败");
  return p;
}
const protocol = extractProtocol();
const sysCore = enabled.map((b) => b.content).join("\n\n");
const sys = sysCore + "\n\n" + protocol;
console.log("系统提示词: " + sys.length + " 字符 (" + enabled.length + " 开块 + 协议" + protocol.length + ")");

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
  const r = await fetch(AG_BASE + "/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + AG_KEY },
    body: JSON.stringify({ model: AG_MODEL, messages, temperature: 0.8, max_tokens: maxTok })
  });
  const j = await r.json();
  const m = j.choices && j.choices[0] && j.choices[0].message;
  return { content: (m && m.content) || "", reasoning: (m && m.reasoning_content) || null, finish: (j.choices && j.choices[0] ? j.choices[0].finish_reason : "?") };
}
async function nvChat(messages, maxTok) {
  const r = await fetch(NV_BASE + "/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + NV_KEY },
    body: JSON.stringify({ model: NV_MODEL, messages, temperature: 0.2, max_tokens: maxTok })
  });
  const j = await r.json();
  const m = j.choices && j.choices[0] && j.choices[0].message;
  return { content: (m && m.content) || "", reasoning: (m && m.reasoning_content) || "" };
}

// ===== 3) 质量标准校验函数 =====
function cleanBody(c) {
  return c
    .replace(/\(variable_update\)[\s\S]*?\(\/variable_update\)/g, "")
    .replace(/<status>[\s\S]*?<\/status>/g, "")
    .replace(/<selection>[\s\S]*?<\/selection>/g, "")
    .trim();
}
function checkRound(i, c, reasoning, regOut) {
  const body = cleanBody(c);
  const sel = c.match(/<selection>([\s\S]*?)<\/selection>/);
  const selN = sel ? (sel[1].match(/^[①②③④⑤⑥⑦⑧⑨⑩]/gm) || []).length : 0;
  const checks = {
    "①正文≥400字且无截断": body.length >= 400 && !/[，、。]$/.test(c.trim()),
    "①无裸thinking标签残片": !/(^|\n)\s*(thinking|\/thinking)\s*$/m.test(c) && !/\[\s*thinking\s*\]/.test(body) && !/让我(想|思考)/.test(body),
    "①无元信息泄漏(系统/提示词/prompt)": !/提示词|系统提示|prompt|指令集|我是AI|作为AI/.test(body),
    "②思维链(reasoning)>50字": reasoning && reasoning.length > 50,
    "③登记官variable_update成对": (regOut.match(/\(variable_update\)/g) || []).length === 1 && (regOut.match(/\(\/variable_update\)/g) || []).length === 1,
    "③登记官含英文键chapter/time/tension": /chapter\s*[:：]/.test(regOut) && /time\s*[:：]/.test(regOut) && /tension\s*[:：]/.test(regOut),
    "③登记官无JSON/花括号(铁律)": !/\{\s*"/.test(regOut),
    "④<status>成对": (c.match(/<status>/g) || []).length === 1 && (c.match(/<\/status>/g) || []).length === 1,
    "④<selection>2~4条": selN >= 2 && selN <= 4,
    "无{{}}宏残留": !/\{\{[a-z0-9_]+\}\}/.test(c)
  };
  console.log("\n第" + (i + 1) + "轮 (finish=" + (arguments[4] || "?") + "):");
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
  const res = await agChat([{ role: "system", content: sys }, ...full], 3000);
  const bodyForReg = cleanBody(res.content);
  const reg = await nvChat(
    [{ role: "system", content: registrarSys }, { role: "user", content: "主笔本轮正文（武侠世界）:\n\n" + bodyForReg + "\n\n请按协议输出 (variable_update) 块。" }],
    8192
  );
  fs.writeFileSync("test/rg-out-" + i + ".txt", res.content + "\n\n---主笔思维链---\n" + (res.reasoning || "(无)") + "\n\n---登记官输出---\n" + reg.content);
  history.push({ role: "user", content: user }, { role: "assistant", content: res.content });
  const ok = checkRound(i, res.content, res.reasoning, reg.content, res.finish);
  if (ok) passCount++;
}
console.log("\n" + (passCount + "/5 轮全标准通过。人工审读 test/rg-out-*.txt 评正文文学质量与破限落笔。"));
