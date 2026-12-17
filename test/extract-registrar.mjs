// 提取 variable-ai.js 状态登记官完整模板(L742~L808, 行尾 `;)
import fs from "fs";
const lines = fs.readFileSync("js/variable-ai.js", "utf8").split("\n");
let start = -1, end = -1;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("你是小说工坊的\"状态登记官\"")) { start = i; break; }
}
for (let i = start + 1; i < lines.length; i++) {
  if (lines[i].includes("你只补引擎之外的事") && lines[i].trimEnd().endsWith("`;")) { end = i; break; }
}
if (start < 0 || end < 0) { console.log("✗ 边界未找到 start=" + (start + 1) + " end=" + (end + 1)); process.exit(1); }
const raw = lines.slice(start, end + 1).join("\n")
  .replace(/^[\s]*let sys = /, "")
  .replace(/`;\s*$/, "")
  .replace(/\s*$/, "");
console.log("提取 L" + (start + 1) + "~L" + (end + 1) + ", 长度 " + raw.length);
console.log("含铁律:", raw.includes("铁律"), "| 人物登记示例:", raw.includes("人物登记示例"), "| location:", raw.includes("location"), "| 输出协议:", raw.includes("【输出协议】"));
fs.writeFileSync("test/registrar-sys.txt", raw);
