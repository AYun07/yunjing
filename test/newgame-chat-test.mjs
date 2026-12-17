// 开新档对话实测: 用 Agnes(主笔已配agnes-3.0-flash) + 云起预设全文 模拟真实玩家3轮交互
// 校验4标准: ①正文质量 ②思维链/reasoning ③变量块(variable_update成对闭合+英文键) ④填表(<status>/<selection>合规)
// 用法: YJ_AGNES_KEY=xxx node test/newgame-chat-test.mjs
import fs from "fs";
const KEY = process.env.YJ_AGNES_KEY;
if (!KEY) { console.log("✗ 缺 YJ_AGNES_KEY"); process.exit(2); }
const BASE = "https://apihub.agnes-ai.com/v1", MODEL = "agnes-3.0-flash";

// 载入云起预设全文(出厂版, 与引擎默认一致)
global.window = {};
eval(fs.readFileSync("js/preset-yunqi.js", "utf8"));
const preset = global.window.YUNQI_PRESET;
const blocks = preset.blocks || preset.prompts || [];

// 新档: 武侠世界, 玩家自定义开局

// ===== 协议块规范(运行时从 ai-message-builder.js 提取「变量块格式(!vaOn分支)」, 与真实app拼装同源) =====
function extractProtocol() {
  const src = fs.readFileSync("js/ai-message-builder.js", "utf8").split("\n");
  const seg = []; let started = false;
  for (const ln of src) {
    if (ln.includes("【变量块格式（系统解析依赖）】")) started = true;
    if (started) seg.push(ln);
    // 该分支以 错误示例行 结束(下一行是反引号闭合)
    if (started && ln.includes("错误示例（一律禁止）")) break;
  }
  let p = seg.join("\n").trim();
  p = p.replace(/^`/, "").replace(/\s*$/, "");
  if (!p.includes("(variable_update)")) throw new Error("协议段提取失败");
  return p;
}
const protocol = extractProtocol();
// 注入到系统提示词(真实app每轮都拼这段)
const sys = blocks.map((b) => b.content).join("\n\n") + "\n\n" + protocol;
console.log("系统提示词: " + sys.length + " 字符 (" + blocks.length + " 块 + 协议规范" + protocol.length + ")");

const opening = "【开局】世界观：武侠。我是云州府衙的刑房狱吏沈观澜，三十二岁，母亲刚被冤枉下狱。今晚我在牢里巡夜，听见最里面那间牢房的墙砖被凿开了一条缝。";
const playerMoves = [
  "我把耳朵贴在凿开的砖缝上听了很久，然后用官话敲了敲墙，说：'里面的人，报上名来。'",
  "我不报官，我假装什么都没听见，第二天故意把那只牢房的饭减半，看谁会先开口。",
  "我把凿下来的碎砖藏进袖袋，回牢房后翻出母亲狱中的旧案卷，把碎砖上刻的一道刻痕跟卷宗里的判押印对照。"
];

async function chat(messages, maxTok) {
  const r = await fetch(BASE + "/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.8, max_tokens: maxTok })
  });
  const j = await r.json();
  return {
    content: (j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : ""),
    reasoning: (j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.reasoning_content : null),
    finish: (j.choices && j.choices[0] ? j.choices[0].finish_reason : "?")
  };
}

const history = [];
for (let i = 0; i < 3; i++) {
  const user = i === 0 ? opening : playerMoves[i - 1];
  const full = i === 0
    ? [{ role: "user", content: user }]
    : [...history, { role: "user", content: user }];
  const res = await chat(
    [{ role: "system", content: sys }, ...full], 3000
  );
  history.push({ role: "user", content: user }, { role: "assistant", content: res.content });
  fs.writeFileSync("test/newgame-out-" + i + ".txt", res.content + (res.reasoning ? "\n\n---思维链---\n" + res.reasoning : ""));

  // ===== 自动校验 4 标准 =====
  const c = res.content;
  const checks = {
    "①正文≥400字且无截断": c.replace(/<[^>]+>/g, "").length >= 400 && !/[，、。]$/.test(c.trim()),
    "②思维链存在": !!res.reasoning && res.reasoning.length > 50,
    "③variable_update成对": (c.match(/\(variable_update\)/g) || []).length === 1 && (c.match(/\(\/variable_update\)/g) || []).length === 1,
    "③含chapter英文键": /chapter\s*[:=：]/.test(c),
    "③含wordCount增量(+N)": /\+?\d+/.test((c.match(/wordCount[^\n]*/i) || [""])[0]),
    "④<status>块成对": (c.match(/<status>/g) || []).length === 1 && (c.match(/<\/status>/g) || []).length === 1,
    "④<selection>2~4条": (() => { const m = c.match(/<selection>([\s\S]*?)<\/selection>/); if (!m) return false; const n = (m[1].match(/^[①②③④⑤⑥⑦⑧⑨⑩]/gm) || []).length; return n >= 2 && n <= 4; })(),
    "无{{}}宏残留": !/\{\{[a-z0-9_]+\}\}/.test(c)
  };
  console.log("\n第" + (i + 1) + "轮 (finish=" + res.finish + "):");
  let all = true;
  for (const [k, v] of Object.entries(checks)) { console.log("  " + (v ? "✓" : "✗") + " " + k); if (!v) all = false; }
  if (!all) console.log("  ↑ 未达标项, 输出存 test/newgame-out-" + i + ".txt 供人工审");
}
console.log("\n完成。人工审读 test/newgame-out-*.txt 评正文文学质量。");
