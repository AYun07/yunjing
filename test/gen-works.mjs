// 用 Agnes(agnes-3.0-flash) 开发创造 5 个实用插件 + 5 个 DLC 知识包
// key 从环境变量 YJ_AGNES_KEY 读入(不硬编码, 防泄漏)
// 产物: test/works/plugins/*.html (单文件模块) + test/works/dlc/*.json (知识包)
import fs from "fs";
const KEY = process.env.YJ_AGNES_KEY;
if (!KEY) { console.log("✗ 缺 YJ_AGNES_KEY"); process.exit(2); }
const BASE = "https://apihub.agnes-ai.com/v1", MODEL = "agnes-3.0-flash";
const SYS = "你是「小云」，云境项目的独立开发AI。生成一个完整、可直接运行的单文件HTML模块（所有CSS/JS内联，无外部依赖，界面中文、风格精致美观、深浅自适应、移动端可用）。只输出HTML代码本身，不要markdown围栏、不要解释文字。必须输出完整文件直到</html>结尾，不得中途省略。";
const OUT = "test/works";
fs.mkdirSync(OUT + "/plugins", { recursive: true });
fs.mkdirSync(OUT + "/dlc", { recursive: true });

async function chat(user, maxTok, temp) {
  const r = await fetch(BASE + "/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
    body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: SYS }, { role: "user", content: user }], temperature: temp, max_tokens: maxTok })
  });
  const j = await r.json();
  return (j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "");
}

/* ---------- 5 个实用插件（服务文学创作） ---------- */
const plugins = [
  { slug: "yj-chapter-outline", title: "章节大纲板", wish: "做一个「章节大纲板」模块：按章节列出标题/字数/状态(草稿/定稿/待修)，可拖调顺序、点击编辑、统计全篇进度条，localStorage 持久化，可导出 Markdown 大纲。深色主题金点缀，移动端可用。" },
  { slug: "yj-name-forge", title: "原创人名生成器", wish: "做一个「原创人名生成器」模块：按题材(武侠/仙侠/科幻/都市/克苏鲁)+性别+辈分字，随机生成不撞原著的原创人名，附一句该人名的气质注释，支持收藏到本地名单(最多50)，可复制。深色精致，移动端可用。" },
  { slug: "yj-style-duel", title: "文风对照台", wish: "做一个「文风对照台」模块：左侧粘一段文字，右侧选两种文风档位(白描/华丽/冷峻/市井)，并排渲染出两种风格改写版供对比，一键切换，localStorage 记住最近对比。深色主题，移动端可用。" },
  { slug: "yj-spark-note", title: "灵感速记", wish: "做一个「灵感速记」模块：快速记碎片灵感(一句话/意象/对白)，按标签(人/物/景/情)分堆，支持搜索，可一键把某堆整理成结构化设定清单，localStorage 持久化，可导出。深色金点缀，移动端可用。" },
  { slug: "yj-hook-checker", title: "章末钩子诊断", wish: "做一个「章末钩子诊断」模块：粘贴章节结尾，按 5 个维度(悬念/反差/代价/反转/承诺)评分并给出改进建议，标注最强与最弱钩子，localStorage 记住历史诊断。深色主题，移动端可用。" }
];
for (const p of plugins) {
  let ok = false;
  for (let a = 1; a <= 3 && !ok; a++) {
    let html = (await chat(p.wish, 16000, 0.5)).replace(/^```html?\n?|\n?```\s*$/g, "").trim();
    if (html.includes("</html>") && html.length > 3000) {
      fs.writeFileSync(OUT + "/plugins/" + p.slug + ".html", html);
      console.log("  ✓ 插件 " + p.title + " (" + html.length + "字)");
      ok = true;
    } else console.log("  尝试" + a + " 截断(" + html.length + ")");
  }
  if (!ok) console.log("  ✗ 插件 " + p.title + " 仍不完整");
}

/* ---------- 5 个 DLC 知识包（文学创作资料, 供玩家导入云境） ---------- */
const dlcs = [
  { id: "yj-dlc-aesthetics", name: "中式美学意象库", desc: "诗词意象、节气物候、器物美学的可引用条目，支撑白描落到可指认的物", cat: "设定", items: "生成8条: 每条含一个可引用的中式意象/物候/器物, 配一句'写作用法'(怎么落到具体场景)" },
  { id: "yj-dlc-villain", name: "反派动机谱", desc: "多类反派的动机结构、弧光写法与避免脸谱化的细则", cat: "技法", items: "生成8条: 每类一种反派动机(复仇/秩序/绝望/信仰/爱/权力/求存/赎罪), 配动机成立的前提+弧光节点+易踩的坑" },
  { id: "yj-dlc-multiline", name: "多线叙事时间轴", desc: "多视角切换、时间错位、倒叙与补叙的处理守则", cat: "技法", items: "生成8条: 多POV切换锚点/时间线错位标记/倒叙收束/闪回长度控制/视角信息差等, 每条给可执行规则" },
  { id: "yj-dlc-sensory", name: "感官白描素材", desc: "五感细节速查，配合'落到可指认的物'的文风总则", cat: "文风", items: "生成8条: 视觉/听觉/触觉/嗅觉/温度各给速查细节素材+一句示范(怎么把抽象情绪落到感官细节)" },
  { id: "yj-dlc-subtext", name: "对话潜台词技法", desc: "潜台词、留白、言外之意的写法，让人物不直白说破", cat: "技法", items: "生成8条: 潜台词三层(字面/所指/未说)/留白时机/答非所问的用法/打断与沉默等, 每条给示范句" }
];
for (const d of dlcs) {
  const prompt = "为云境(互动文学创作工具)生成一个知识包「" + d.name + "」(" + d.desc + ")。" + d.items + "。要求: 只输出一个JSON数组, 每个元素是 {title, content, category:'" + d.cat + "', tags:[2-3个], alwaysInclude:false, priority:''}。content 是可注入提示词的祈使/规则体, 80-160字, 具体可执行, 不写空话。不要markdown围栏, 不要解释。";
  let ok = false;
  for (let a = 1; a <= 3 && !ok; a++) {
    let raw = await chat(prompt, 9000, 0.7);
    raw = raw.replace(/^```(json)?\n?|\n?```\s*$/g, "").trim();
    let arr = null;
    try {
      const m = raw.match(/\[[\s\S]*\]/);
      arr = JSON.parse(m ? m[0] : raw);
      if (!Array.isArray(arr) || !arr.length) throw 0;
    } catch (e) { arr = null; }
    if (arr) {
      const pack = { id: d.id, name: d.name, description: d.desc, version: "1.0", source: "小云(Agnes)开发", createdAt: new Date().toISOString(), knowledgeItems: arr.map(i => ({ id: (i.id || d.id + "_" + Math.random().toString(36).slice(2, 7)), title: String(i.title || "").trim(), content: String(i.content || ""), category: i.category || d.cat, tags: Array.isArray(i.tags) ? i.tags : [], alwaysInclude: false, priority: "" })) };
      fs.writeFileSync(OUT + "/dlc/" + d.id + ".json", JSON.stringify(pack, null, 2));
      console.log("  ✓ DLC " + d.name + " (" + pack.knowledgeItems.length + "条)");
      ok = true;
    } else console.log("  尝试" + a + " JSON解析失败");
  }
  if (!ok) console.log("  ✗ DLC " + d.name + " 生成失败");
}
console.log("gen done");
