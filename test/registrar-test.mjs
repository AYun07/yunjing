// 登记官实测: 你真实配置下 主笔(Agnes,vaOn不写变量块) → 变量AI(NVIDIA super) 登记补位
// 从 variable-ai.js 运行时提取"状态登记官"提示词, 喂主笔正文, 验证NVIDIA能否产出合规(variable_update)块
import fs from "fs";
const NV_KEY = process.env.NV_API_KEY;
if (!NV_KEY) { console.log("✗ 缺 NV_API_KEY (环境变量)"); process.exit(2); }
const NV_BASE = "https://integrate.api.nvidia.com/v1";
const NV_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

// 1) 读完整提取的登记官提示词(L742~808全协议, test/extract-registrar.mjs 产物)
const registrarSys = fs.readFileSync("test/registrar-sys.txt", "utf8");
console.log("登记官提示词: " + registrarSys.length + " 字符 (完整协议含铁律/示例)");

// 2) 主笔第2轮正文(来自newgame-out-1.txt, 真实Agnes产出, 含老赵等NPC)
const body = fs.readFileSync("test/newgame-out-1.txt", "utf8").split("\n\n---思维链---")[0];

// 3) 调NVIDIA登记官(推理模型给足思考额度: maxTokens 8192, 与variable-ai.js v4.16.0修法一致)
const r = await fetch(NV_BASE + "/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + NV_KEY },
  body: JSON.stringify({
    model: NV_MODEL, temperature: 0.2, max_tokens: 8192,
    messages: [
      { role: "system", content: registrarSys },
      { role: "user", content: "主笔本轮正文（武侠世界）:\n\n" + body + "\n\n请按协议输出 (variable_update) 块。" }
    ]
  })
});
const j = await r.json();
const msg = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message : {};
const out = msg.content || "";
const reasoning = msg.reasoning_content ? msg.reasoning_content.length : 0;
fs.writeFileSync("test/registrar-out.txt", "reasoning: " + reasoning + " 字\ncontent:\n" + out);

// 4) 校验
const c = out;
const checks = {
  "思维链(reasoning)产生": reasoning > 100,
  "正文为空/纯变量块(协议要求块外无文字)": c.replace(/(variable_update)[\s\S]*\(\/variable_update\)/, "").trim().length < 40,
  "(variable_update)成对": (c.match(/\(variable_update\)/g) || []).length === 1 && (c.match(/\(\/variable_update\)/g) || []).length === 1,
  "无JSON/花括号(铁律)": !/\{\s*"/.test(c),
  "含chapter/tension必报键": /chapter\s*[:：]/.test(c) && /tension\s*[:：]/.test(c),
  "NPC建档(老赵等多字段)": /老赵\.[a-z]+/i.test(c) || /老赵/.test(c),
  "含location结尾位置": /location\s*[:：]/.test(c)
};
console.log("\n=== NVIDIA 登记官实测 (super-vl, maxTokens=8192) ===");
let all = true;
for (const [k, v] of Object.entries(checks)) { console.log("  " + (v ? "✓" : "✗") + " " + k); if (!v) all = false; }
console.log("\n变量块实际输出(节选):");
console.log(c.slice(0, 500));
console.log("\n" + (all ? "✅ 登记官通路验证通过" : "⚠️ 有未达标项, 全文见 test/registrar-out.txt"));
