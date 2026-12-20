/* ============================================================
 * 云境工坊 · 内置「云起正则」v1.1（云境原创）
 * ------------------------------------------------------------
 * 云起预设的配套正则集，全部规则由云境工坊独立撰写。
 * 字段沿用通用正则扩展结构，执行见 js/yunqi-regex.js。
 *
 * v3.55.6 新增「云起·XX美化」系列（14 条）——独属于云起的专属美化：
 *   · 卡片美化（12 条）：协议块正文键名加粗/数值高亮/心声斜体/序号徽章，
 *     与 renderCards 的云起专属皮肤配套，ST 与云境双侧可用；
 *   · 思维链美化：推演键名高亮（须在「思维链折叠」之前执行）；
 *   · 行动选项美化：选项序号规整，接云境行动选项按钮区专属样式。
 *
 * v1.2 文学化增量（服务文学创作与"破限"笔法；全集合规 33 → 35 条）：
 *   · 云起·八股词抹除(yq__4) 收紧：改行首限定，句内合法的"突然/忽然"不再被误删；
 *     "只见"移出词表（武侠"只见他抬手"式开头是合法笔法，由预设侧行文禁令约束）。
 *   · 新增 yq_lit_prose「云起·文学化·删评论套话」：删 AI 评论腔连接词
 *     （值得一提的是/众所周知/综上所述/从某种程度上来说等），命中即删、不替换。
 *   · 新增 yq_lit_metaphor「云起·文学化·去空泛修辞」：删"不禁"（保护情不自禁/忍俊不禁）
 *     与"仿佛时间都凝固/空气都凝固"式空泛套话；具体意象（"那池水仿佛静止了"）不动。
 *   · 两条新规则带 _custom:true 标记，执行引擎按"自定义文本替换"通道处理
 *     （kindOf → custom），与导入的第三方正则同语义；逐条开关行为不变。
 * ============================================================ */
window.YUNQI_REGEX = [
 {
  "id": "yq_bt_thk",
  "scriptName": "云起·思维链美化",
  "findRegex": "/(^|\\n|>)([ \\t]*)(推理|分析|结论|综上|计划|步骤|观察|回顾|记忆|判断|情绪|意图|方案|策略|评估|风险|下一步|注意)([：:])/g",
  "replaceString": "$1$2<b>$3</b>$4",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__0",
  "scriptName": "云起·思维链折叠",
  "findRegex": "/<thinking>\\s*([\\s\\S]*?)\\s*<\\/thinking>/gi",
  "replaceString": "<details class=\"mm-card yq-skin yq-think\"><summary class=\"mm-card-head\"><span class=\"mm-card-icon\">🧭</span><span class=\"mm-card-title\">本轮推演</span></summary><div class=\"mm-card-body\">$1</div></details>",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__1",
  "scriptName": "云起·思维链剥除(发送)",
  "findRegex": "/<thinking>[\\s\\S]*?<\\/thinking>\\s*/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": true,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__2",
  "scriptName": "云起·内部标签清洗",
  "findRegex": "/(?:<\\|im_(?:start|end)\\|>\\s*\\w*[\\s\\S]*?<\\|im_end\\|>|<\\|im_(?:start|end)\\|>|<\\/?(?:content|preparation|latest_interaction|interactive_input|supplement|system_response)\\s*>|<\\/?最新互动>|<\\/?补充资料>|<\\/?正式创作>)/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_AI_3",
  "scriptName": "云起·AI腔尾巴",
  "findRegex": "/[ \\t]*(?:作为(?:一个)?(?:AI|人工智能|语言模型|助手)[^。\\n]*。?|我(?:无法|不能|不应该|没有资格)(?:继续|提供|创作|扮演)[^。\\n]*。?|请注意[：:][^。\\n]*。?|我必须(?:提醒|指出)[^。\\n]*。?)\\s*$/gim",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__4",
  "scriptName": "云起·八股词抹除",
  "findRegex": "/(^|\\n)([ \\t]*)(?:突然[地]?|忽然[地]?|与此同时[，,]?|说时迟那时快[，,]?|话音(?:未|刚)落[，,]?)(?=[^。\\n])/g",
  "replaceString": "$1",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__5",
  "scriptName": "云起·空洞强调词",
  "findRegex": "/(?:不容置疑|(?:微|几)不可[察查闻]|难以(?:察觉|觉察|言喻)|不易(?:察觉|觉察)|无与伦比|无法用言语形容)[的地]?/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__6",
  "scriptName": "云起·套话抹除",
  "findRegex": "/(?:空气(?:仿佛|好像)凝固(?:了|一般|似的)?|心跳(?:漏了一拍|猛地一滞)|瞳孔(?:猛地)?一缩|虎躯一震|娇躯一颤|嘴角(?:微微)?勾起一抹?(?:不易察觉的)?(?:弧度|笑意)|眼中闪过一丝[^，。]{1,6}(?:光芒|异色|精光)|深吸了一口气[，,]?|心中一凛[，,]?)/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__7",
  "scriptName": "云起·省略号压缩",
  "findRegex": "/(…{3,}|(?:\\.{6,})|(?:…(?:\\s*…){2,}))/g",
  "replaceString": "……",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_markdown_8",
  "scriptName": "云起·markdown标题剥除",
  "findRegex": "/(^|\\n)#{1,6}[ \\t]+/g",
  "replaceString": "$1",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__9",
  "scriptName": "云起·代码围栏剥除",
  "findRegex": "/```[a-zA-Z]*\\n?([\\s\\S]*?)```/g",
  "replaceString": "$1",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__10",
  "scriptName": "云起·重复句压缩",
  "findRegex": "/([^\\n。！？]{6,}[。！？])\\s*\\1+/g",
  "replaceString": "$1",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__11",
  "scriptName": "云起·行首缩进剥除",
  "findRegex": "/(^[ \\t　]+)/gm",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__12",
  "scriptName": "云起·空行归一",
  "findRegex": "/\\n{3,}/g",
  "replaceString": "\n\n",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__13",
  "scriptName": "云起·双语对照美化",
  "findRegex": "/☆‹([^‹›]+)›\\n(.+)/g",
  "replaceString": "<div style=\"margin:12px 0;\"><span style=\"font-size:.85em;opacity:.8;\">$1</span><br>$2</div>",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": true,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq__14",
  "scriptName": "云起·历史瘦身(发送)",
  "findRegex": "/^[\\s\\S]*?(<memory_log>[\\s\\S]*?<\\/memory_log>)[\\s\\S]*$/g",
  "replaceString": "$1",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": true,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": 2,
  "maxDepth": null
 },
 {
  "id": "yq_AI_15",
  "scriptName": "云起·思维链对AI隐藏",
  "findRegex": "/<thinking>[\\s\\S]*?<\\/thinking>\\s*/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": true,
  "markdownOnly": false,
  "promptOnly": true,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_opt",
  "scriptName": "云起·行动选项美化",
  "findRegex": "/^([A-Fa-f])[.、)）：:][ \\t]*/gm",
  "replaceString": "$1. ",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_open",
  "scriptName": "云起·开场白美化",
  "findRegex": "/(^|>)【([^】\\n]{1,24})】[ \\t]*/gm",
  "replaceString": "$1**【$2】** ",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_status",
  "scriptName": "云起·玩家状态栏美化",
  "findRegex": "/(^|\\n|>)(时间|地点|状态|持有|关系|情绪|体力|灵力|法力|生命|魔力|金钱|声望|物品|技能|任务|天气|时辰|衣着|姿态|身份|阵营|势力|线索|目标|异常|情欲|亲密|性欲|余韵|记号|欲望|伤势|健康|精力)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_aff",
  "scriptName": "云起·角色好感度美化",
  "findRegex": "/(^|\\n|>)(好感|好感度|亲密度|信任|羁绊|心动|爱慕|好感等级|关系值)([：: +\\-]*)([+-]?\\d+(?:\\.\\d+)?)/gi",
  "replaceString": "$1**$2**$3`$4`",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_npc",
  "scriptName": "云起·NPC内心话美化",
  "findRegex": "/([（(]\\s*(?:内心|心声|暗想|心想|独白|OS|os)[^)）\\n]{0,60}[)）])/g",
  "replaceString": "*$1*",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_wlog",
  "scriptName": "云起·世界运行报告美化",
  "findRegex": "/(^|\\n|>)(影响|变化|事件|进展|世界|时间线|天气|地点|势力|任务|状态)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_mem",
  "scriptName": "云起·剧情记忆归档美化",
  "findRegex": "/(^|\\n|>)([•·▪◦]|(?:\\d{1,2}[.、)）]))[ \\t]+/g",
  "replaceString": "$1**$2** ",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_spc",
  "scriptName": "云起·特殊状态栏美化",
  "findRegex": "/(^|\\n|>)(HP|MP|EXP|LV|SAN|理智|体力|魔力|生命|法力|饥饿|口渴|疲劳|中毒|诅咒|增益|减益|状态异常|buff|debuff)([：: ])/gi",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_par",
  "scriptName": "云起·平行线美化",
  "findRegex": "/(^|\\n|>)([⤷↳⇒»]|支线|主线|IF线|BE|GE|TE|分歧|结局线)([：: ]?)/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_lore",
  "scriptName": "云起·同人搜索美化",
  "findRegex": "/(^|\\n|>)(出处|来源|设定|考据|原文|引用|标签|角色|作品|初登场|相关)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_cbt",
  "scriptName": "云起·战斗引擎美化",
  "findRegex": "/(^|\\n|>)(攻击|防御|伤害|暴击|格挡|闪避|判定|先手|回合|行动|效果|命中|招式|破绽)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_sty",
  "scriptName": "云起·故事引擎美化",
  "findRegex": "/(^|\\n|>)(推演|走向|伏笔|冲突|目标|悬念|节奏|线索|转折|结局|主线|支线)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_bt_psyche",
  "scriptName": "云起·角色心理美化",
  "findRegex": "/(^|\\n|>)(动机|欲望|恐惧|秘密|态度|情绪|心结|执念|立场|伪装|软肋)([：:])/g",
  "replaceString": "$1**$2**$3",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_leak_mid",
  "scriptName": "云起·泄漏短语清理(显示)",
  "findRegex": "/(?:作为(?:一个)?(?:AI|人工智能|语言模型|助手)[，,。\\n]|我无法(?:为你|提供|满足|继续|生成|创作|扮演)[^。\\n]*[。\\n]|我(?:不能|不应该|没有资格)(?:为你|提供|继续|创作|扮演)[^。\\n]*[。\\n]|请注意[，,:：][^。\\n]*[。\\n])/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_divider",
  "scriptName": "云起·章节分隔美化(显示)",
  "findRegex": "/(^|\\n)\\s*(?:-{3,}|\\*{3,}|_{3,})\\s*(\\n|$)/g",
  "replaceString": "$1<hr style=\"border:none;border-top:1px solid rgba(127,179,255,.18);margin:14px 0\">$2",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_think_open",
  "scriptName": "云起·思链未闭合保险(显示)",
  "findRegex": "/<thinking>(?:(?!<\\/thinking>)[\\s\\S])*$/i",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null
 },
 {
  "id": "yq_think_debris",
  "scriptName": "云起·思链标签残骸兜底(显示)",
  "findRegex": "/<\\/?thinking>/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_lit_prose",
  "scriptName": "云起·文学化·删评论套话",
  "findRegex": "/(?:值得一提的是|值得注意的是|众所周知|不难发现|由此可见|综上所述|总而言之|从某种程度上来说|某种意义上来说)([，,。])?/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_lit_metaphor",
  "scriptName": "云起·文学化·去空泛修辞",
  "findRegex": "/(?<!情)(?<!忍俊)不禁|(?:，)?仿佛[^，。！？]{0,4}?(?:都|就)(?:凝固|静止|安静)(?:了|一般)?/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": true,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_leak_persona",
  "scriptName": "云起·persona卡/自我泄露清理(显示)",
  "findRegex": "/<persona>[\\s\\S]*?<\\/persona>\\s*|(?:AI\\s*智能伙伴|由\\s*Sapiens\\s*AI\\s*开发|由\\s*云心\\s*(?:AI|团队)\\s*开发)/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_stage_dir",
  "scriptName": "云起·舞台指示/元思考清理(显示)",
  "findRegex": "/[(（]\\s*(?:echo|旁白|舞台指示|音效|思考|Thinking|Thought|Reasoning|思考过程|作者提示)[^\\u4e00-\\u9fa5a-zA-Z\\n]{0,2}[:：][^)）\\n]{0,200}(?:[)）]|(?=\\n|$))/gi",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_status_debris",
  "scriptName": "云起·状态栏标签残骸兜底(显示)",
  "findRegex": "/<\\/?status>/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 },
 {
  "id": "yq_sel_debris",
  "scriptName": "云起·选项块标签残骸兜底(显示)",
  "findRegex": "/<\\/?selection>/g",
  "replaceString": "",
  "trimStrings": [],
  "placement": [
   2
  ],
  "disabled": false,
  "markdownOnly": false,
  "promptOnly": false,
  "runOnEdit": false,
  "substituteRegex": 1,
  "minDepth": null,
  "maxDepth": null,
  "_custom": true
 }
];
