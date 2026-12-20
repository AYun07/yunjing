import fs from "fs";
const htmls = ["index.html", "opening.html", "studio.html", "settings.html", "xiaoyun.html"];
let missing = [], refs = 0;
const seen = new Set();
for (const h of new Set(htmls)) {
  if (!fs.existsSync(h)) continue;
  const s = fs.readFileSync(h, "utf8");
  // 抓全值再 split('?')，兼容 ?v= 查询串与 data-src 惰性加载
  const re = /(?:src|href|data-src)\s*=\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(s))) {
    let p = m[1].split("?")[0].trim();
    if (!p) continue;
    if (p.startsWith("http") || p.startsWith("data:") || p.startsWith("//") || p.startsWith("blob:")) continue;
    if (!/\.(js|css)$/.test(p)) continue; // 只看 js/css 引用
    if (!p.startsWith(".")) p = "./" + p;
    const key = h + "|" + p;
    if (seen.has(key)) continue;
    seen.add(key);
    refs++;
    if (!fs.existsSync(p)) missing.push(h + " → " + p);
  }
}
if (!missing.length) console.log("  ✓ 所有 html 引用的 js/css 均存在（共 " + refs + " 处引用）");
else { console.log("  ✗ 引用了但不存在的文件:"); missing.forEach((x) => console.log("    " + x)); }
