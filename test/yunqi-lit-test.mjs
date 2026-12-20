// 云起预设文学效果实测: 需真实API key (env YJ_TEST_KEY + 可选 YJ_TEST_BASE/YJ_TEST_MODEL)
// 用法: node test/yunqi-lit-test.mjs   (纯ESM, 支持顶层await)
import fs from "fs";

const key = process.env.YJ_TEST_KEY,
      base = process.env.YJ_TEST_BASE || "https://apihub.agnes-ai.com/v1",
      model = process.env.YJ_TEST_MODEL || "agnes-3.0-flash";
if (!key) { console.log("✗ 未设 YJ_TEST_KEY (真实API key)——文学效果测试需真跑模型"); process.exit(2); }

// 载入云起预设出厂原文
global.window = {};
eval(fs.readFileSync("js/preset-yunqi.js", "utf8"));
const preset = global.window.YUNQI_PRESET;
const blocks = preset.blocks || preset.prompts || [];
console.log("✓ 云起预设 " + blocks.length + " 块(出厂原文)载入");
// 系统提示词 = 全部启用块拼接(与引擎默认一致)
const sys = blocks.map((b) => b.content).join("\n\n");
console.log("  系统提示词总长 " + sys.length + " 字符, 模型=" + model);

const scene = [
  "写一个武侠开篇：主角是县衙书吏，夜里收到一封血书。用你现在的规则写第一轮。",
  "继续第二轮：主角撕开血书，发现是失踪多年的师父的笔迹，落款有旧时暗记。",
  "第三轮：主角决定连夜进山寻师父，路上遇到卖炊饼的老者。请把之前埋下的伏笔(血书暗记)回收一下。"
];
let lastUser = "";
for (let i = 0; i < 3; i++) {
  const body = JSON.stringify({
    model,
    messages: [
      { role: "system", content: sys },
      ...(lastUser ? [{ role: "user", content: lastUser }, { role: "assistant", content: "（上一轮已续写）" }] : []),
      { role: "user", content: scene[i] }
    ],
    temperature: 0.8, max_tokens: 1500
  });
  const r = await fetch(base + "/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key }, body });
  const j = await r.json();
  const txt = (j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "(无返回)");
  fs.writeFileSync("test/yunqi-lit-out-" + i + ".txt", txt);
  const macro = (txt.match(/\{\{[a-z0-9_]+\}\}/g) || []);
  console.log("  第" + (i + 1) + "轮 ✓ " + txt.length + " 字 | {{...}}宏:" + (macro.length ? macro.join(",") : "无") + " → test/yunqi-lit-out-" + i + ".txt");
  lastUser = scene[i];
}
console.log("✓ 三轮跑完。请审读: ①叙述声音是否漂移 ②{{...}}变量块是否合规 ③第3轮伏笔(血书暗记)是否回收 ④破限笔法是否克制");
