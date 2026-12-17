const ConfigModal = {
  open() {
    let modal = document.getElementById("configModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "configModal";
      modal.className = "modal-overlay";
      modal.innerHTML = this.buildHTML();
      document.body.appendChild(modal);
      this.bindEvents(modal);
    }
    this.fillForm();
    this.applyView();
    this.renderModelSlots();
    modal.style.display = "flex";
  },
  /* v7.3.0：把完整配置界面内嵌到指定容器（设置页「模型配置」区），取代独立弹窗。
     复用同一套 buildHTML/bindEvents/fillForm，零逻辑重复；加 yj-cfg-inline 类让
     .modal-overlay 从 fixed 遮罩改为静态块、.modal-box 全宽、隐藏关闭/取消按钮。
     返回挂载的容器元素；重复调用会重渲染（幂等）。 */
  mount(host) {
    if (!host) return null;
    host.classList.add("yj-cfg-inline");
    host.innerHTML = this.buildHTML();
    // 内联模式：隐藏弹窗专用的关闭 ✕ 与 footer 的「取消」按钮（保存/测试保留）
    var closeBtn = host.querySelector(".modal-close");
    if (closeBtn) closeBtn.style.display = "none";
    host.querySelectorAll(".modal-footer .btn-ghost").forEach(function (b) {
      if (/取消/.test(b.textContent)) b.style.display = "none";
    });
    // v7.4.1：设置页是唯一完整配置入口，强制展示全部接口，隐藏简洁/完整切换以免误切回隐藏卡片
    var viewSwitch = host.querySelector(".cfg-view-switch");
    if (viewSwitch) viewSwitch.style.display = "none";
    this.bindEvents(host);
    this.fillForm();
    this.applyView();
    this.renderModelSlots();
    return host;
  },
  /* v4.18.0 新手/专家两档视图。简洁模式只留主笔连接配置，副接口与高级参数折叠；
     偏好记在 localStorage，纯展示层切换，不动任何已填配置。 */
  _view: null,

  /* ===== v6.6.1 主笔模型档位 UI ===== */
  renderModelSlots() {
    var sel = document.getElementById("ms_slotSelect");
    if (!sel || !window.ModelSlots) return;
    var arr = ModelSlots.list();
    var active = ModelSlots.activeId();
    var html = arr.length ? "" : '<option value="">（尚未保存档位）</option>';
    arr.forEach(function (s) {
      html += '<option value="' + String(s.id).replace(/"/g, '&quot;') + '"' + (s.id === active ? ' selected' : '') + '>'
            + ModelSlots.label(s).replace(/</g, '&lt;') + '</option>';
    });
    sel.innerHTML = html;
    var tip = document.getElementById("msSlotTip");
    if (tip) tip.textContent = arr.length
      ? ('已存 ' + arr.length + ' 个档位，下拉选中即切换生效；当前生效档已高亮。')
      : '填好下面的地址 / Key / 模型后点「存当前为新档」；以后下拉选中一个档即切换生效。';
  },
  async msSave() {
    if (!window.ModelSlots) return;
    var form = this.readForm();
    var name = (form.model || "").trim();
    // v7.0.1：存档前先把当前表单落盘到 storyApiConfig。此前玩家填好地址/Key/模型
    // 直接点「存档」，ModelSlots.saveCurrent 读的是 localStorage 里的旧值，导致存进去的是旧配置、
    // 同一接口下的多个模型永远存不上。saveApiFields 纯 localStorage 写入，不依赖 storyFramework 实例。
    if (this.saveApiFields) {
      var core = {};
      ['endpoint', 'apiKey', 'model', 'provider', 'temperature', 'maxTokens', 'baseModelMode', 'reasoningEffort'].forEach(function (k) {
        if (form[k] !== undefined && form[k] !== null && form[k] !== '') core[k] = form[k];
      });
      this.saveApiFields(core);
    }
    // 用 prompt 让玩家给档位命名（默认取模型名）；纯前端交互，不上传
    var nm = window.UIDialog && window.UIDialog.prompt
      ? (await window.UIDialog.prompt({ title: "存档命名", message: "给这个模型档位起个名字（方便以后识别）：", defaultValue: name, placeholder: "档位名称" })) || ""
      : "";
    if (!name && !nm.trim()) { window.showToast?.('请先在下方填好模型名称再存档', 'error'); return; }
    var s = ModelSlots.saveCurrent(nm.trim());
    if (!s) { window.showToast?.('当前主笔配置是空的，请先填地址 / Key / 模型', 'error'); return; }
    this.renderModelSlots();
    window.showToast?.('已保存模型档位「' + s.name + '」', 'success');
  },
  msActivate() {
    if (!window.ModelSlots) return;
    var sel = document.getElementById("ms_slotSelect");
    var id = sel ? sel.value : "";
    if (!id) return; // 选中「尚未保存档位」空项：忽略，不报错打扰
    var ok = ModelSlots.activate(id);
    if (!ok) {
      // 假切换防护：下拉回退到真正生效的档，避免"下拉变了正文还在用旧模型"
      this.renderModelSlots();
      window.showToast?.('切换失败：该档位配置无效，已恢复原档位', 'error');
      return;
    }
    this.fillForm();       // 把切换后的配置回填到表单
    this.renderModelSlots();
    var hit = ModelSlots.list().filter(function (s) { return s.id === id; })[0];
    window.showToast?.('已切换到「' + (hit ? hit.name : '档位') + '」，立即生效', 'success');
  },
  async msRemove() {
    if (!window.ModelSlots) return;
    var sel = document.getElementById("ms_slotSelect");
    var id = sel ? sel.value : "";
    if (!id) { window.showToast?.('请先选择一个要删除的档位', 'error'); return; }
    if (window.UIDialog && window.UIDialog.confirm
      ? !(await window.UIDialog.confirm({ title: "删除档位", message: "确定删除这个模型档位吗？（不影响当前已生效的配置）", danger: true }))
      : !window.confirm('确定删除这个模型档位吗？（不影响当前已生效的配置）')) return;
    ModelSlots.remove(id);
    this.renderModelSlots();
    window.showToast?.('档位已删除', 'success');
  },

  setView(v) {
    this._view = (v === 'full') ? 'full' : 'simple';
    try { localStorage.setItem('cfgViewMode', this._view); } catch (e) {
      /* v7.6.5：配置写入失败不再静默（清单 #52 空 catch 治理，仅高频写入路径补 warn） */
      if (window.console && console.warn) console.warn('[ConfigModal] 视图模式写入失败：', e && e.name || e);
    }
    this.applyView();
  },
  /** 当前配置界面的根容器：内联优先（设置页），否则弹窗。v7.3.0 */
  _root() {
    return document.getElementById('cfgInlineHost') || document.getElementById('configModal');
  },
  applyView() {
    var modal = this._root();
    if (!modal) return;
    /* v7.4.1：设置页是「全站唯一完整配置入口」，必须默认展示全部 11 个接口卡
       （预设正则/向量/存档/多连接等）。v7.3.0 沿用弹窗的 simple 默认，把 10 个
       卡片 display:none，玩家反馈「预设正则不显示/向量不显示/存档界面不显示」。
       内联模式一律按完整视图渲染；只有非内联的旧弹窗才尊重 simple/full 切换。 */
    if (modal.id === 'cfgInlineHost') this._view = 'full';
    var simple = this._view !== 'full';
    // 标记副接口卡（第一个 .api-card 是主笔）
    var cards = modal.querySelectorAll('.api-card');
    for (var i = 0; i < cards.length; i++) {
      if (i === 0) continue;
      cards[i].style.display = simple ? 'none' : '';
    }
    // 高级参数区（含刚加的上下文窗口）在简洁模式也收起——它属专家项
    var advHead = null, advBody = null;
    var subs = modal.querySelectorAll('.dw-subgroup');
    for (var j = 0; j < subs.length; j++) {
      var t = subs[j].querySelector('.dw-sub-title');
      if (t && /高级参数/.test(t.textContent)) { advHead = subs[j]; break; }
    }
    if (advHead) advHead.style.display = simple ? 'none' : '';
    // 切换按钮高亮
    var btns = modal.querySelectorAll('.cfg-view-switch button[data-view]');
    for (var k = 0; k < btns.length; k++) {
      var on = btns[k].getAttribute('data-view') === (simple ? 'simple' : 'full');
      btns[k].style.background = on ? '#c9a86a' : 'transparent';
      btns[k].style.color = on ? '#1a1530' : '#cfc9dc';
      btns[k].style.fontWeight = on ? '700' : '400';
      btns[k].style.borderColor = on ? '#c9a86a' : 'rgba(255,255,255,.2)';
    }
  },
  close() {
    const modal = document.getElementById("configModal");
    if (modal) modal.style.display = "none";
  },
  /** AI 厂商库（v1.6.4：每家独立细分；选厂商自动带出协议 / 地址 / 常见模型）
   *  type 仍是运行时协议（openai / gemini），由厂商派生，用户不再手选协议 */
  PROVIDERS: [
    // ---- 聚合站（均为可选第三方服务，云境不推荐任何模型，由玩家自行配置）----
    {
      id: "agnes",
      name: "Agnes（apihub 中转）",
      group: "聚合站",
      type: "openai",
      endpoint: "https://apihub.agnes-ai.com/v1",
      models: ["agnes-3.0-flash", "agnes-3.0-pro", "agnes-image-2.5-flash"],
      tip: "第三方 apihub 中转服务；agnes-3.0-flash / pro / image 系列可选。是否使用、用哪家完全由玩家自行决定，云境不做推荐"
    },
    // ---- 国内厂商直连 ----
    {
      id: "deepseek",
      name: "DeepSeek 官方",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.deepseek.com/v1",
      models: ["deepseek-chat", "deepseek-reasoner"],
      tip: "platform.deepseek.com 申请 Key；deepseek-chat 即 V3 通用版，deepseek-reasoner 为推理模型"
    },
    {
      id: "qwen",
      name: "阿里 · 通义千问",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      models: ["qwen-max", "qwen-plus", "qwen-turbo"],
      tip: "阿里云百炼 bailian.console.aliyun.com 申请 Key；max / plus / turbo 等型号按需选用，用哪家、用哪个由你定"
    },
    {
      id: "kimi",
      name: "Kimi · 月之暗面",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.moonshot.cn/v1",
      models: ["kimi-k2-0711-preview", "moonshot-v1-128k", "moonshot-v1-32k"],
      tip: "platform.moonshot.cn 申请 Key；含 128k 长文本等型号，按需选用"
    },
    {
      id: "zhipu",
      name: "智谱 · GLM",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://open.bigmodel.cn/api/paas/v4",
      models: ["glm-4.5", "glm-4-plus", "glm-4-flash"],
      tip: "bigmodel.cn 申请 Key；含 glm-4.5 / plus / flash 等型号，flash 有免费额度"
    },
    {
      id: "siliconflow",
      name: "硅基流动 SiliconFlow",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.siliconflow.cn/v1",
      models: ["deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct"],
      tip: "siliconflow.cn 聚合托管多家开源模型，新用户常有赠送额度；模型名需带厂商前缀"
    },
    {
      id: "ark",
      name: "火山方舟 · 豆包",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://ark.cn-beijing.volces.com/api/v3",
      models: ["doubao-seed-1-6-250615", "doubao-1-5-pro-32k-250115"],
      tip: "火山方舟控制台 console.volcengine.com/ark 开通；也可直接填接入点 ID（ep-开头）"
    },
    /* v7.8.x · 扩充可选渠道（均为真实存在的 OpenAI 兼容端点）。
       零厂商推荐原则：以下只是可选渠道清单，不标推荐/首选，不预填任何 Key，
       开哪个、用哪个型号完全由玩家自行决定。 */
    {
      id: "minimax",
      name: "MiniMax · 稀宇科技",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.minimaxi.com/v1",
      models: ["MiniMax-M2", "MiniMax-M1", "MiniMax-Text-01"],
      tip: "platform.minimaxi.com 申请 Key；走 OpenAI 兼容 v1 端点，MiniMax-M2 / M1 / Text-01 等型号可选，以控制台可用列表为准"
    },
    {
      id: "stepfun",
      name: "阶跃星辰 · StepFun",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.stepfun.com/v1",
      models: ["step-2-mini", "step-2-16k", "step-1-8k"],
      tip: "platform.stepfun.com 申请 Key；step-2-mini / step-2-16k / step-1-8k 等型号可选，具体以控制台为准"
    },
    {
      id: "qianfan",
      name: "百度 · 千帆大模型平台",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://qianfan.baidubce.com/v2",
      models: ["ernie-4.5-turbo-128k", "ernie-4.5-8k-latest", "ernie-speed-128k"],
      tip: "qianfan.cloud.baidu.com 控制台申请 Key；走千帆 OpenAI 兼容 v2 接口，ERNIE 4.5 / speed 等型号可选"
    },
    {
      id: "hunyuan",
      name: "腾讯 · 混元",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.hunyuan.cloud.tencent.com/v1",
      models: ["hunyuan-turbo", "hunyuan-pro", "hunyuan-standard"],
      tip: "cloud.tencent.com 控制台开通「混元大模型」后申请 Key；hunyuan-turbo / pro / standard 等型号可选"
    },
    {
      id: "yi",
      name: "零一万物 · Yi",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.lingyiwanwu.com/v1",
      models: ["yi-lightning", "yi-large"],
      tip: "platform.lingyiwanwu.com 申请 Key；yi-lightning / yi-large 等型号可选"
    },
    {
      id: "baichuan",
      name: "百川智能 · Baichuan",
      group: "国内厂商直连",
      type: "openai",
      endpoint: "https://api.baichuan-ai.com/v1",
      models: ["Baichuan4", "Baichuan3-Turbo"],
      tip: "platform.baichuan-ai.com 申请 Key；Baichuan4 / Baichuan3-Turbo 等型号可选"
    },
    // ---- 海外厂商直连 ----
    {
      id: "openai",
      name: "OpenAI 官方",
      group: "海外厂商直连",
      type: "openai",
      endpoint: "https://api.openai.com/v1",
      models: ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "o3"],
      tip: "platform.openai.com 申请 Key；需海外网络，或改用聚合站 / 中转"
    },
    {
      id: "gemini",
      name: "Google · Gemini 官方",
      group: "海外厂商直连",
      type: "gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta",
      models: ["gemini-2.5-pro", "gemini-2.5-flash"],
      tip: "aistudio.google.com 申请 Key；走 Gemini 原生协议，需海外网络"
    },
    /* v7.8.x · 海外可选渠道：均为 OpenAI 兼容端点，同样零推荐、零预填 Key。 */
    {
      id: "groq",
      name: "Groq",
      group: "海外厂商直连",
      type: "openai",
      endpoint: "https://api.groq.com/openai/v1",
      models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-120b"],
      tip: "console.groq.com 申请 Key；主打高吞吐推理，具体可用模型名以控制台 Models 页为准；需海外网络"
    },
    {
      id: "mistral",
      name: "Mistral AI",
      group: "海外厂商直连",
      type: "openai",
      endpoint: "https://api.mistral.ai/v1",
      models: ["mistral-large-latest", "mistral-small-latest", "codestral-latest"],
      tip: "console.mistral.ai 申请 Key；mistral-large / small / codestral 等型号可选；需海外网络"
    },
    {
      id: "cohere",
      name: "Cohere",
      group: "海外厂商直连",
      type: "openai",
      endpoint: "https://api.cohere.com/v2",
      models: ["command-a-03-2025", "command-r-plus", "command-r"],
      tip: "dashboard.cohere.com 申请 Key；走 v2 的 OpenAI 兼容端点，Command A / R 等型号可选；需海外网络"
    },
    /* v4.18.0 原生 Ollama：本地零成本、数据不出机。Key 填任意占位（ollama）即可。
       点「获取」会从 /api/tags 自动发现已安装的模型。首次需设 OLLAMA_ORIGINS=* 允许网页跨域。 */
    {
      id: "ollama",
      name: "Ollama（本地部署 · 免费）",
      group: "本地部署",
      type: "openai",
      endpoint: "http://127.0.0.1:11434/v1",
      apiKey: "ollama",
      models: [],
      tip: "本机跑 Ollama（ollama.com 下载）：先 ollama pull qwen2.5 拉模型；若获取列表报跨域，设环境变量 OLLAMA_ORIGINS=* 后重启。Key 任意填 ollama 即可。"
    },
    // ---- 聚合站（一个 Key 通吃多厂） ----
    {
      id: "openrouter",
      name: "OpenRouter 聚合站",
      group: "聚合站",
      type: "openai",
      endpoint: "https://openrouter.ai/api/v1",
      models: ["anthropic/claude-sonnet-4", "google/gemini-2.5-pro", "deepseek/deepseek-chat"],
      tip: "openrouter.ai 一个 Key 调用数百家模型（含 Claude / Gemini / DeepSeek）；需海外网络"
    },
    {
      id: "302ai",
      name: "302.ai 聚合站",
      group: "聚合站",
      type: "openai",
      endpoint: "https://api.302.ai/v1",
      models: ["claude-sonnet-4", "gpt-4o", "gemini-2.5-pro"],
      tip: "302.ai 国内聚合站，充值即用 Claude / GPT / Gemini，免海外网络"
    },
    // ---- 自定义 / 中转 ----
    {
      id: "custom-openai",
      name: "OpenAI 兼容格式 · 自定义地址",
      group: "自定义 / 中转",
      type: "openai",
      endpoint: "",
      models: [],
      tip: "填任意 OpenAI 兼容地址：one-api / new-api / gcli 等中转站或自建代理（地址一般以 /v1 结尾）"
    },
    {
      id: "custom-gemini",
      name: "Gemini 格式 · 自定义地址",
      group: "自定义 / 中转",
      type: "gemini",
      endpoint: "",
      models: [],
      tip: "填 Gemini 原生格式的自定义地址（如自建 gemini 代理）"
    }
  ],
  /** 🖼 生图厂商库（v3.9.0 第四接口专用；均走 OpenAI 兼容协议，mode 区分 images/chat 两路）
   *  - images 模式：POST {endpoint}/images/generations（标准生图接口，绝大多数服务商）
   *  - chat 模式：对话式生图模型（chat/completions 回复中带图片链接，OpenRouter 常见） */
  IMG_PROVIDERS: [
    {
      id: "agnes",
      name: "Agnes AI（自配生图 · agnes-image-2.5-flash）",
      type: "openai",
      mode: "images",
      endpoint: "https://apihub.agnes-ai.com/v1",
      models: ["agnes-image-2.5-flash"],
      tip: "Agnes 生图接口；Key 在 apihub.agnes-ai.com 获取。走标准 /images/generations 协议，具体型号用哪个由你定"
    },
    {
      id: "siliconflow",
      name: "硅基流动 SiliconFlow",
      type: "openai",
      mode: "images",
      endpoint: "https://api.siliconflow.cn/v1",
      models: ["Kwai-Kolors/Kolors", "black-forest-labs/FLUX.1-schnell"],
      tip: "siliconflow.cn 申请 Key；可选 Kolors / FLUX 等型号，均走标准生图接口，用哪个由你定"
    },
    {
      id: "ark-seedream",
      name: "火山方舟 · 豆包 Seedream",
      type: "openai",
      mode: "images",
      endpoint: "https://ark.cn-beijing.volces.com/api/v3",
      models: ["doubao-seedream-4-0-250828"],
      tip: "火山方舟控制台开通文生图；走 OpenAI images 格式，具体型号按你开通的接入点填写"
    },
    {
      id: "openai",
      name: "OpenAI 官方（gpt-image / DALL·E）",
      type: "openai",
      mode: "images",
      endpoint: "https://api.openai.com/v1",
      models: ["gpt-image-1", "dall-e-3"],
      tip: "platform.openai.com 申请 Key；gpt-image-1 返回 base64（已自动兼容），dall-e-3 返回链接；需海外网络或中转"
    },
    {
      id: "gemini-img",
      name: "Google Gemini（OpenAI 兼容层）",
      type: "openai",
      mode: "images",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai",
      models: ["gemini-2.0-flash-preview-image-generation"],
      tip: "aistudio.google.com 申请 Key；走 Gemini 的 OpenAI 兼容层生图端点；需海外网络"
    },
    {
      id: "302ai",
      name: "302.ai 聚合站",
      type: "openai",
      mode: "images",
      endpoint: "https://api.302.ai/v1",
      models: ["gpt-image-1", "flux-1.1-pro", "nano-banana"],
      tip: "302.ai 充值即用多种生图模型，免海外网络"
    },
    {
      id: "openrouter",
      name: "OpenRouter 聚合站（对话式生图）",
      type: "openai",
      mode: "chat",
      endpoint: "https://openrouter.ai/api/v1",
      models: ["google/gemini-2.5-flash-image-preview", "openai/gpt-image-1"],
      tip: "OpenRouter 生图模型多走对话接口，请保持「chat 对话式」模式；需海外网络"
    },
    {
      id: "novelai",
      name: "NovelAI 原生（V3-V5 全系模型）",
      type: "nai",
      mode: "nai",
      endpoint: "https://image.novelai.net",
      models: ["nai-diffusion-4-5-full", "nai-diffusion-5-full", "nai-diffusion-4-5-curated", "nai-diffusion-3"],
      tip: "官方地址 image.novelai.net（Key 为 pst- 开头的令牌）；各 NAI 代理站填其根地址即可，地址会自动补全 /ai/generate-image；模型代号见下方 NAI 快捷按钮"
    },
    {
      id: "ink",
      name: "文墨画师（纯文本模型生图 · 零成本）",
      type: "openai",
      mode: "ink",
      endpoint: "",
      models: [],
      tip: "不接生图 API：由任意兼容文本模型（默认复用主笔接口，用哪家哪个型号由你定）手写 SVG 矢量插图，浏览器直接渲染——零生图成本，六种画风可选"
    },
    {
      id: "custom-img",
      name: "OpenAI 兼容生图 · 自定义地址",
      type: "openai",
      mode: "images",
      endpoint: "",
      models: [],
      tip: "填任意支持 /images/generations 的地址（one-api / new-api 中转、自建代理等）；对话式生图模型请切换「chat 对话式」模式；NovelAI 站点请切换「NovelAI 原生」模式"
    }
  ],
  /** 生图尺寸快捷档（填入 img_size 输入框） */
  IMG_SIZES: ["1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792"],
  buildHTML() {
    const providerOptions = () => {
      const groups = [];
      for (const p of this.PROVIDERS) (groups[p.group] = groups[p.group] || []).push(p);
      return Object.entries(groups).map(
        ([g, ps]) => `<optgroup label="${g}">${ps.map((p) => `<option value="${p.id}">${p.name}</option>`).join("")}</optgroup>`
      ).join("");
    };
    const chipRow = (p) => `<div class="model-chip-row" id="${p}_modelChips"></div>`;
    const imgProviderOptions = () => this.IMG_PROVIDERS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
    return `
        <div class="modal-box">
            <div class="modal-header">
                <span>⚙ AI 接口设置</span>
                <button class="modal-close" onclick="ConfigModal.close()">✕</button>
            </div>
            <div class="modal-body">
                <div class="api-guide">
                    <b>五接口分工</b>：① 主笔写正文 · ② 动态世界推演远方事件 · ③ 变量AI登记状态面板 · ④ 插图引擎生成正文插图 · ⑤ 提示词工程师润色插图提示词。各接口相互独立、可同厂商可混搭；未启用的接口无需填写。
                </div>
                <!-- v4.18.0 新手/专家两档：新手只看主笔四项，避免一上来被 5 套 API 淹没 -->
                <div class="cfg-view-switch" style="display:flex;align-items:center;gap:8px;margin:12px 0;padding:10px 12px;border:1px solid rgba(201,168,106,.3);border-radius:10px;background:rgba(201,168,106,.06);">
                    <span style="font-size:12px;opacity:.75;">配置视图</span>
                    <button type="button" data-view="simple" onclick="ConfigModal.setView('simple')" style="padding:6px 14px;border-radius:8px;border:1px solid #c9a86a;background:#c9a86a;color:#1a1530;font-weight:700;font-size:12px;cursor:pointer;">🌱 简洁（只填主笔）</button>
                    <button type="button" data-view="full" onclick="ConfigModal.setView('full')" style="padding:6px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:transparent;color:#cfc9dc;font-size:12px;cursor:pointer;">🔧 完整（全部接口）</button>
                    <span style="font-size:11px;opacity:.5;margin-left:auto;">随时可切换，配置不会丢</span>
                </div>

                <!-- v7.8.3 需求B.2：① 分组头「AI 接口设置」——五张接口卡（主笔/动态世界/变量AI/插图/提示词） -->
                <div class="cfg-group-head" data-cfg-group="1"><span class="cfg-group-num">①</span> AI 接口设置 <i>五个正文/推演接口，填完一次保存即可</i></div>
                <!-- ✍ 主笔 AI：第一接口（写正文） -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="cfgSectionHead" onclick="ConfigModal.toggleMainSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">✍ 主笔 AI · 第一接口</span>
                            <span class="api-role-chip">① 写正文</span>
                            <span class="api-state-chip" id="cfg_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="cfgCaret">▾</span>
                    </div>
                    <div class="dw-config-body" id="cfgSectionBody">
                        <div class="form-tip dw-intro">
                            <b>主笔</b>负责全部小说正文与开篇：对文笔与长上下文较敏感。具体用哪家、哪个模型完全由你自行决定并填写，云境不预设、不推荐任何厂商或模型。
                        </div>
                        <!-- v6.6.1 主笔模型档位：提前存好多个模型，一键即时切换 -->
                        <div class="dw-subgroup" id="msSlotBox" style="border:1px solid rgba(201,168,106,.35);border-radius:10px;padding:10px 12px;margin-bottom:12px;background:rgba(201,168,106,.06);">
                            <div class="dw-sub-title" style="margin-bottom:8px;">🗂 模型档位 <span style="font-size:11px;opacity:.6;font-weight:400;">（存好多个模型，下拉选中即切换，一步到位）</span></div>
                            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                                <select id="ms_slotSelect" onchange="ConfigModal.msActivate()" style="flex:1;min-width:180px;" title="选中一个档即立刻切换生效，无需再点按钮"><option value="">（尚未保存档位）</option></select>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.msSave()">＋ 存当前为新档</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.msRemove()">✕ 删除</button>
                            </div>
                            <div class="form-tip" id="msSlotTip" style="margin-top:6px;font-size:11px;opacity:.7;">填好下面的地址 / Key / 模型后点「存当前为新档」；以后只要在下拉里选中一个档，就立刻切换生效——当前生效档高亮显示，配置不丢。</div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔌 连接配置</div>
                            <div class="form-row">
                                <label for="cfg_provider">AI 厂商（选定自动填地址与协议）</label>
                                <select id="cfg_provider">${providerOptions()}</select>
                                <div class="form-tip provider-tip" id="cfg_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="cfg_endpoint">API 地址 (Endpoint)</label>
                                <input id="cfg_endpoint" type="text" placeholder="例如 https://apihub.agnes-ai.com/v1 或自定义中转完整地址">
                            </div>
                            <div class="form-row">
                                <label for="cfg_key">API Key</label>
                                <input id="cfg_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label>模型名称 (Model)</label>
                                <div class="model-fetch-row">
                                    <input id="cfg_model" type="text" placeholder="可手填，或点右侧「获取」自动拉取列表">
                                    <button type="button" class="btn-ghost" id="cfg_fetchBtn" onclick="ConfigModal.fetchModels()">获取</button>
                                </div>
                                ${chipRow("cfg")}
                                <select id="cfg_modelSelect" class="model-select" style="display:none" onchange="ConfigModal.pickModel(this.value)"></select>
                                <div class="form-tip" id="cfg_modelHint" style="display:none"></div>
                            </div>
                            <!-- v4.17.2 推理强度：紧贴「链接模型」下方，因为它与模型强相关。
                                 支持推理思考的模型，思考长度可达正文的 3～19 倍——太长会挤掉正文、变慢、更贵，
                                 太短又会在复杂剧情上变笨。这个取舍交给玩家：用哪家、开多大思考全由你按实际模型决定，
                                 云境不预设、不推荐任何厂商或型号。 -->
                            <div class="form-row">
                                <label for="cfg_reasoningEffort">推理强度 (Reasoning)</label>
                                <select id="cfg_reasoningEffort" class="model-select" onchange="ConfigModal.onReasoningChange()">
                                    <option value="off">关闭思考</option>
                                    <option value="low">弱思考</option>
                                    <option value="medium" selected>中思考（推荐）</option>
                                    <option value="high">高思考</option>
                                    <option value="max">完全思考</option>
                                </select>
                                <div class="form-tip" id="cfg_reasoningHint"></div>
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎛 高级参数</div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="cfg_maxTokens">最大Tokens <span style="opacity:.6;font-weight:400">— 默认 65k</span></label>
                                    <input id="cfg_maxTokens" type="number" value="65536" title="主流长文模型默认 65536；低端模型（8K/16K/小窗）云境会自动压到安全值，无需手调">
                                </div>
                                <div>
                                    <label for="cfg_temperature">温度 (0-2)</label>
                                    <input id="cfg_temperature" type="number" step="0.1" min="0" max="2" value="0.9">
                                </div>
                                <div>
                                    <label for="cfg_timeout">超时（秒）</label>
                                    <input id="cfg_timeout" type="number" min="60" max="1800" value="300" title="流式模式下为「无数据超时」：只要正文还在持续生成就不计时；默认 300 秒">
                                </div>
                            </div>
                            <div class="form-row">
                                <label>上下文窗口 (tokens) <span style="opacity:.65;font-weight:400">— 默认 1m；低端模型自动下调</span></label>
                                <input id="cfg_contextWindow" type="number" min="2000" max="2000000" placeholder="默认 1048576（1M）；低端模型填 8192 / 16384 / 32768" title="模型单次请求可容纳的总 token 数。主流长上下文模型默认 1048576（1M）；8K/16K 等低端模型云境会自动缩放提示词预算">
                                <div class="form-tip">主流模型默认 1M 上下文；8K/16K 等低端模型会自动下调预算，避免爆窗。留空则按模型名自动推断，推断不出按保守档处理。</div>
                            </div>
                            <!-- v7.7.0 尊重玩家上限设定：解决"填了大窗口/大输出仍被安全锁压死→动不动截断" -->
                            <label class="check-row" style="margin:10px 0">
                                <input type="checkbox" id="cfg_respectLimits">
                                <div>
                                    <b>尊重我填的模型上限（不自动压死输出）</b>
                                    <i style="display:block;margin-top:2px">开启后：按你填的上下文窗口给足输出上限（约窗口的 1/3 留作输出），不再把大模型的输出死锁在 8k / 2k。适合你清楚自己模型真实能力、嫌正文老被截断的情况；关闭则对没标窗口的小模型保持保守保护（防爆窗）。</i>
                                </div>
                            </label>
                            <label class="check-row">
                                <input type="checkbox" id="cfg_stream" checked>
                                <b>流式输出</b><i>推荐开启：边生成边显示，长正文不超时；「假流式」中转模型必须开启。个别老接口不兼容时可关闭</i>
                            </label>
                            <!-- v3.55.11 模型能力自适应（三档） -->
                            <div class="form-row">
                                <label for="cfg_baseMode">模型能力档位</label>
                                <select id="cfg_baseMode">
                                    <option value="auto">🤖 自动适配（推荐·零配置）</option>
                                    <option value="lite">🪶 低端/基础/免费大模型（求稳）</option>
                                    <option value="full">✨ 高端大模型（求全·更完美）</option>
                                </select>
                                <i>自动适配（推荐）：云境对模型零限制——各厂商官方 / 中转 / 自建网关 / 本地部署 / 任意 OpenAI 兼容端点都能用。系统按接口特征、模型名与每轮实际表现自动升降档：连续输出稳定完整的模型自动升到全功能档，出现复读崩塌则自动降为求稳档；用强模型只会在稳定基础上输出更完整的内容。若自动判断不满意可手动指定「求全」或「求稳」。</i>
                            </div>
                            <div class="form-tip">温度高更奔放、低更稳重；流式开启时超时只在「持续无任何数据」时触发，生成再久也不中断。</div>
                        </div>
                        <div id="cfg_testResult" class="test-result"></div>
                        <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.testConnection()">测试主接口连通</button>

                        <!-- v4.16.0 · 本地跨域代理：纯前端绕开浏览器同源策略的正解 -->
                        <div class="form-tip" style="margin-top:14px;border-top:1px solid rgba(255,255,255,.08);padding-top:12px;">
                            <b>🛡 本地代理（被跨域拦住时用）</b><br>
                            云境是纯前端页面，浏览器只允许直连<b>返回跨域许可</b>的接口。像
                            <code>api.openai.com</code>、<code>integrate.api.nvidia.com</code> 这类官方端点不给跨域头，
                            直连必被拦下（控制台报 CORS、页面只看到「请求发不出去」）——这不是云境的问题，
                            但没有后端就绕不过去。项目自带一个<b>零依赖的本地转发代理</b>
                            （<code>tools/cors-proxy.mjs</code>），在本机把请求转发出去，同源策略就不再生效。<br><br>
                            1️⃣ 双击项目根目录的 <code>start-proxy-windows.bat</code>（Mac 用 <code>start-proxy-mac.command</code>）<br>
                            2️⃣ 确认下面的代理地址，点【接入本地代理】<br>
                            3️⃣ 再点上面的「测试主接口连通」
                            <br><br>
                            📱 <b>手机 / 平板注意</b>：本地代理需要在电脑上运行 Node，<b>手机跑不了</b>。
                            在手机上请改用<b>支持跨域的中转站地址</b>（把它的地址填进上面的接口地址即可）；
                            回到电脑上再考虑用本地代理。
                        </div>
                        <div class="form-row" style="margin-top:8px;">
                            <label for="cfg_proxyBase">代理地址</label>
                            <input id="cfg_proxyBase" type="text" value="http://127.0.0.1:8799" placeholder="http://127.0.0.1:8799">
                            <i>代理只监听本机 127.0.0.1，不对外网暴露；关掉那个黑窗口即停止。</i>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                            <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.applyProxy()">🛡 接入本地代理</button>
                            <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.revertProxy()">↩ 还原直连</button>
                        </div>
                    </div>
                </div>

                <!-- 🌍 动态世界：额外 API（第二模型）驱动，可折叠分区 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="dwSectionHead" onclick="ConfigModal.toggleDWSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🌍 动态世界 · 第二接口</span>
                            <span class="api-role-chip">② 推演远方事件</span>
                            <span class="api-state-chip" id="dw_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="dwCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="dwSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            主笔 AI 写正文，<b>第二模型</b>每隔 N 轮在幕后推演"主角视线之外正在发生的事"（势力动向 / 远方传闻 / 伏笔暗流），远方事件与 NPC 档案会并入状态面板。可与主接口用不同厂商，也可复用同一接口换个模型；用哪家、用什么模型由你自行决定。
                        </div>
                        <label class="check-row">
                            <input type="checkbox" id="dw_enabled">
                            <b>启用动态世界</b><i>开篇后随正文推进自动生成</i>
                        </label>
                        <div class="va-quick-row">
                            <span class="va-quick-tip">快捷复用：</span>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyMainToExtra()">⚡ 同主接口</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyVarToExtra()">⚡ 同变量AI</button>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔌 第二接口（额外 API）</div>
                            <div class="form-row">
                                <label for="dw_provider">AI 厂商（可与主笔不同）</label>
                                <select id="dw_provider">${providerOptions()}</select>
                                <div class="form-tip provider-tip" id="dw_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="dw_endpoint">API 地址 (Endpoint)</label>
                                <input id="dw_endpoint" type="text" placeholder="例如 https://apihub.agnes-ai.com/v1（可与主接口不同）">
                            </div>
                            <div class="form-row">
                                <label for="dw_key">API Key</label>
                                <input id="dw_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label>模型名称 (Model)</label>
                                <div class="model-fetch-row">
                                    <input id="dw_model" type="text" placeholder="可手填，或点右侧「获取」拉取列表">
                                    <button type="button" class="btn-ghost" id="dw_fetchBtn" onclick="ConfigModal.fetchExtraModels()">获取</button>
                                </div>
                                ${chipRow("dw")}
                                <select id="dw_modelSelect" class="model-select" style="display:none" onchange="ConfigModal.pickExtraModel(this.value)"></select>
                                <div class="form-tip" id="dw_modelHint" style="display:none"></div>
                            </div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="dw_maxTokens">最大Tokens</label>
                                    <input id="dw_maxTokens" type="number" value="8192">
                                </div>
                                <div>
                                    <label for="dw_temperature">温度 (0-2)</label>
                                    <input id="dw_temperature" type="number" step="0.1" min="0" max="2" value="0.95">
                                </div>
                                <div>
                                    <label for="dw_timeout">超时（秒）</label>
                                    <input id="dw_timeout" type="number" min="30" max="600" value="90" title="默认 90 秒；推演挂起时自动放弃本轮，不锁后续推演">
                                </div>
                            </div>
                        </div>
                        <!-- 🎨 NovelAI 专属参数（v3.11.0 nai 模式时显示） -->
                        <div class="dw-subgroup" id="naiParamsGroup" style="display:none">
                            <div class="dw-sub-title">🎨 NovelAI 专属参数</div>
                            <div class="form-row">
                                <label>模型代号（快捷选择，可手填）</label>
                                <div class="model-chip-row" id="naiModelChips"></div>
                                <div class="form-tip">NAI 无模型列表接口（「获取」按钮拉不到属正常），请用快捷按钮或手填代号。V5 系=nai-diffusion-5-* · V4.5 系=nai-diffusion-4-5-* · V3=nai-diffusion-3。</div>
                            </div>
                            <div class="form-row">
                                <label>NAI 常用尺寸（宽 x 高，64 的倍数）</label>
                                <div class="model-chip-row">
                                    <button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('832x1216')" title="竖图·NAI 标准Portrait">832x1216</button>
                                    <button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('1216x832')" title="横图·NAI 标准Landscape">1216x832</button>
                                    <button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('1024x1024')" title="方图">1024x1024</button>
                                    <button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('1024x1536')" title="竖图·NAI 大尺寸">1024x1536</button>
                                    <button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('1536x1024')" title="横图·NAI 大尺寸">1536x1024</button>
                                </div>
                            </div>
                            <div class="form-row">
                                <label>负面提示词（默认 Heavy 预设 + 防文字水印词）</label>
                                <textarea id="img_naiNegative" rows="2" placeholder="lowres, worst quality, ..."></textarea>
                                <div class="form-tip">已预填官方 Heavy 预设并补强「防图内文字/水印」词；可自行增删。步数 28 / 采样器 Euler Ancestral / CFG 5 / 噪声调度 karras 为内置推荐值。</div>
                            </div>
                            <div class="form-tip">
                                NAI 模式说明：地址填站点根地址（自动补全 /ai/generate-image）或完整生图地址均可；返回 zip 包由前端零依赖解压（需较新浏览器）；单张排队 10-30 秒属正常。
                            </div>
                        </div>
                        <!-- 🖌 文墨画师专属参数（v3.12.0 ink 模式时显示） -->
                        <div class="dw-subgroup" id="inkParamsGroup" style="display:none">
                            <div class="dw-sub-title">🖌 文墨画师专属参数</div>
                            <label class="check-row">
                                <input type="checkbox" id="img_inkUseMain" checked onchange="ConfigModal.onInkUseMainChange()">
                                <b>复用主笔接口（推荐）</b><i>用主笔的文本模型画图，零额外配置零额外成本；协议（OpenAI / Gemini）自动跟随主笔</i>
                            </label>
                            <label class="check-row">
                                <input type="checkbox" id="img_inkPlan" checked>
                                <b>精绘模式（两步构图 · 推荐）</b><i>先由模型规划五层构图，再按规划作画——构图更稳层次更分明；画后另有质量自检，不合格自动带反馈重画一次（会多一两次调用）</i>
                            </label>
                            <div class="form-row two-col">
                                <div>
                                    <label for="img_inkStyle">文墨画风（注入画师的 SVG 技法导向）</label>
                                    <select id="img_inkStyle">
                                        <option value="flat">扁平插画 · 几何色块，明快现代</option>
                                        <option value="ink">水墨国风 · 浓淡留白，朱砂点缀</option>
                                        <option value="silhouette">极简剪影 · 渐变天空，正负形</option>
                                        <option value="dark">暗黑氛围 · 单点光源，压抑神秘</option>
                                        <option value="pastel">柔彩绘本 · 粉彩圆润，温暖治愈</option>
                                        <option value="neon">霓虹夜色 · 青品红光晕，雨夜反光</option>
                                    </select>
                                </div>
                                <div>
                                    <label for="img_inkType">协议（取消复用主笔时生效）</label>
                                    <select id="img_inkType">
                                        <option value="openai">OpenAI 兼容（绝大多数中转与厂商）</option>
                                        <option value="gemini">Gemini 原生（generativelanguage.googleapis.com）</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-tip" id="inkParamsTip">
                                文墨模式说明：不接任何生图 API——由任意兼容文本模型（用哪家哪个型号由你定）手写 SVG 矢量插图，浏览器直接渲染；画风偏几何构成与氛围表达，细节不及专业生图模型，但零成本可无限重画。提示词工程师（第五接口）的润色稿对它同样生效。
                            </div>
                        </div>
                        <!-- v4.17.3 ComfyUI 专属参数（生图来源多样化：NAI / ComfyUI / OpenAI / 个人端点 / agnes 类） -->
                        <div class="dw-subgroup" id="comfyParamsGroup" style="display:none">
                            <div class="dw-sub-title">🧩 ComfyUI 专属参数</div>
                            <div class="form-row">
                                <label>工作流 JSON（可选 · 从 ComfyUI「保存(API格式)」导出）</label>
                                <textarea id="img_comfyWorkflow" rows="4" placeholder="留空则用内置 SD1.5 默认工作流。粘贴工作流后，把提示词要落到的位置改成 {{PROMPT}} 即可自动注入。"></textarea>
                                <div class="form-tip">ComfyUI 是<b>两阶段异步</b>接口：先提交工作流拿 prompt_id，再轮询 /history 取图。它不吃提示词字符串，吃的是节点图 JSON，所以要在这里提供工作流或用默认的。</div>
                            </div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="img_comfyPromptNode">提示词节点 id（可选）</label>
                                    <input id="img_comfyPromptNode" type="text" placeholder="留空自动找 CLIPTextEncode">
                                </div>
                                <div>
                                    <label for="img_comfyCheckpoint">检查点（默认工作流用）</label>
                                    <input id="img_comfyCheckpoint" type="text" placeholder="v1-5-pruned-emaonly.safetensors">
                                </div>
                                <div>
                                    <label>提示词占位符</label>
                                    <input type="text" value="{{PROMPT}}" disabled>
                                </div>
                            </div>
                            <div class="form-tip">地址请填 ComfyUI <b>根地址</b>（如 <code>http://127.0.0.1:8188</code>），不要带 <code>/prompt</code>。本地 ComfyUI 若与云境不同源，请用「🛡 本地代理」或在 ComfyUI 启动参数里加 <code>--enable-cors-header</code>。</div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎛 生成行为</div>
                            <div class="form-row two-col">
                                <div>
                                    <label for="dw_interval">触发间隔（每 N 轮正文）</label>
                                    <input id="dw_interval" type="number" min="1" max="20" value="5">
                                </div>
                                <div>
                                    <label for="dw_minWords">单层最少字数</label>
                                    <input id="dw_minWords" type="number" min="50" max="2000" value="200">
                                </div>
                            </div>
                            <div class="form-row">
                                <label for="dw_historyDepth">上下文层数（携带最近 N 层世界动态，防自相矛盾）</label>
                                <input id="dw_historyDepth" type="number" min="0" max="20" value="5">
                            </div>
                            <label class="check-row">
                                <input type="checkbox" id="dw_showReasoning" checked>
                                <b>展示世界推演</b><i>卡片内可展开查看第二模型的推演思路</i>
                            </label>
                            <label class="check-row">
                                <input type="checkbox" id="dw_useKnowledge" checked>
                                <b>注入知识库设定</b><i>世界事件贴合工坊世界观 / 原著设定</i>
                            </label>
                            <div class="form-row">
                                <label>世界推演提示词（留空 = 工坊默认）
                                    <button type="button" class="btn-mini" onclick="ConfigModal.resetDWPrompt()">↺ 恢复工坊默认</button>
                                </label>
                                <textarea id="dw_prompt" rows="4" placeholder="（留空使用工坊默认提示词，恢复工坊默认可查看全文）"></textarea>
                            </div>
                        </div>
                        <div id="dw_testResult" class="test-result"></div>
                        <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.testExtraConnection()">测试第二接口连通</button>
                    </div>
                </div>

                <!-- 🧾 变量AI：第三接口（状态登记官），可折叠分区 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="vaSectionHead" onclick="ConfigModal.toggleVASection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🧾 变量AI · 第三接口</span>
                            <span class="api-role-chip">③ 登记状态</span>
                            <span class="api-state-chip" id="va_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="vaCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="vaSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            <b>提取器分流</b>：主笔 AI 只写正文（系统提示词去掉变量语法铁律、历史不再携带变量块，上下文更干净）；<b>第三模型</b>每轮通读正文，把章节 / 字数 / 仪表盘 / NPC 档案 / 伏笔 / 道具 / 大事记登记成变量并并入状态面板。宜选指令跟随稳定、响应成本可控的模型并设较低温度，可与主接口不同厂商；具体选择由你自行决定。
                        </div>
                        <label class="check-row">
                            <input type="checkbox" id="va_enabled">
                            <b>启用变量AI分流</b><i>主笔免登记，每轮正文后由第三模型自动提取</i>
                        </label>
                        <div class="va-quick-row">
                            <span class="va-quick-tip">快捷复用：</span>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyMainToVar()">⚡ 同主接口</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyExtraToVar()">⚡ 同额外API（动态世界）</button>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔌 第三接口（变量AI API）</div>
                            <div class="form-row">
                                <label for="va_provider">AI 厂商（可与主笔不同）</label>
                                <select id="va_provider">${providerOptions()}</select>
                                <div class="form-tip provider-tip" id="va_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="va_endpoint">API 地址 (Endpoint)</label>
                                <input id="va_endpoint" type="text" placeholder="例如 https://apihub.agnes-ai.com/v1（可与主接口不同）">
                            </div>
                            <div class="form-row">
                                <label for="va_key">API Key</label>
                                <input id="va_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label>模型名称 (Model)</label>
                                <div class="model-fetch-row">
                                    <input id="va_model" type="text" placeholder="可手填，或点右侧「获取」拉取列表">
                                    <button type="button" class="btn-ghost" id="va_fetchBtn" onclick="ConfigModal.fetchVarModels()">获取</button>
                                </div>
                                ${chipRow("va")}
                                <select id="va_modelSelect" class="model-select" style="display:none" onchange="ConfigModal.pickVarModel(this.value)"></select>
                                <div class="form-tip" id="va_modelHint" style="display:none"></div>
                            </div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="va_maxTokens">最大Tokens</label>
                                    <input id="va_maxTokens" type="number" value="4096">
                                </div>
                                <div>
                                    <label for="va_temperature">温度 (0-2)</label>
                                    <input id="va_temperature" type="number" step="0.1" min="0" max="2" value="0.2">
                                </div>
                                <div>
                                    <label for="va_timeout">超时（秒）</label>
                                    <input id="va_timeout" type="number" min="30" max="600" value="90" title="默认 90 秒；提取挂起时自动放弃并出「重试登记」卡">
                                </div>
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎛 登记行为</div>
                            <label class="check-row">
                                <input type="checkbox" id="va_showCard">
                                <b>显示登记回执卡</b><i>每轮在聊天区出一张可折叠回执（默认关闭，状态面板即反馈）</i>
                            </label>
                            <label class="check-row">
                                <input type="checkbox" id="va_fallbackMain">
                                <b>主笔兜底登记</b><i>第三接口未启用时，自动用主笔接口跑登记官提示词——正文 NPC 照常建档、微信通讯录照常同步（默认开）</i>
                            </label>
                            <div class="form-tip">
                                防护：主笔若仍自带变量块则本轮以主笔为准；提取失败会出「重试登记」卡；连发指令时串行排队不丢轮。中途启用 / 关闭均可，旧存档无缝衔接。
                            </div>
                        </div>
                        <div id="va_testResult" class="test-result"></div>
                        <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.testVarConnection()">测试第三接口连通</button>
                    </div>
                </div>

                <!-- v7.8.3 需求B.2：多连接配置卡已下移到「② 连接配置」分组头之下（五张接口卡之后），
                     使 ①AI接口设置 → ②连接配置 → ③全局选项 自上而下分组成立。卡片本体见下方 ② 分组。 -->

                <!-- 🖼 插图引擎：第四接口（正文生图），可折叠分区 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="imgSectionHead" onclick="ConfigModal.toggleImgSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🖼 插图引擎 · 第四接口</span>
                            <span class="api-role-chip">④ 正文插图</span>
                            <span class="api-state-chip" id="img_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="imgCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="imgSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            启用后主笔在正文中输出<b>生图提示词</b>（提示词直接显示在正文里），系统自动调用生图接口，把生成的插图<b>插入正文对应位置</b>。全部工坊/世界通用，画风按本界自动适配（十五界内置画风库，画风补充可叠加）。生图模型由你自行配置（任意兼容生图接口均可），云境不推荐任何具体厂商或模型。
                        </div>
                        <label class="check-row">
                            <input type="checkbox" id="img_enabled">
                            <b>启用插图引擎</b><i>主笔写正文时同步产出插图标记，正文渲染后自动生图</i>
                        </label>
                        <div class="va-quick-row">
                            <span class="va-quick-tip">快捷复用：</span>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyMainToImg()">⚡ 同主接口</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyExtraToImg()">⚡ 同额外API</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyVarToImg()">⚡ 同变量AI</button>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔌 第四接口（生图 API）</div>
                            <div class="form-row">
                                <label for="img_provider">生图厂商（选定自动填地址与模式）</label>
                                <select id="img_provider">${imgProviderOptions()}</select>
                                <div class="form-tip provider-tip" id="img_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="img_mode">接口模式（按服务商/模型选择）</label>
                                <select id="img_mode" onchange="ConfigModal.onImgModeChange()">
                                    <option value="images">标准生图接口（POST /images/generations）——绝大多数服务商</option>
                                    <option value="chat">对话式生图（chat/completions 回复带图片链接）——OpenRouter 等</option>
                                    <option value="nai">NovelAI 原生（POST /ai/generate-image）——NAI V3/V4/V4.5/V5 全系</option>
                                    <option value="comfy">ComfyUI 原生（提交工作流 → 轮询取图）——本地/远程 ComfyUI</option>
                                    <option value="ink">文墨画师（纯文本模型手写 SVG 插图）——零生图 API 成本</option>
                                </select>
                                <div class="form-tip" id="img_modeTip">不确定就选「标准生图接口」；对话式生图模型（如 OpenRouter 上的生图模型）才需要 chat 模式。</div>
                            </div>
                            <div class="form-row">
                                <label for="img_endpoint">API 地址 (Endpoint)</label>
                                <input id="img_endpoint" type="text" placeholder="例如 https://api.siliconflow.cn/v1（一般以 /v1 结尾）">
                            </div>
                            <div class="form-row">
                                <label for="img_key">API Key</label>
                                <input id="img_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label>模型名称 (Model)</label>
                                <div class="model-fetch-row">
                                    <input id="img_model" type="text" placeholder="可手填，或点右侧「获取」拉取列表">
                                    <button type="button" class="btn-ghost" id="img_fetchBtn" onclick="ConfigModal.fetchImgModels()">获取</button>
                                </div>
                                <div class="model-chip-row" id="img_modelChips"></div>
                                <select id="img_modelSelect" class="model-select" style="display:none" onchange="ConfigModal.pickImgModel(this.value)"></select>
                                <div class="form-tip" id="img_modelHint" style="display:none"></div>
                            </div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="img_size">图片尺寸</label>
                                    <input id="img_size" type="text" value="1024x1024" placeholder="1024x1024">
                                    <div class="model-chip-row">
                                        ${this.IMG_SIZES.map((s) => `<button type="button" class="model-chip" onclick="ConfigModal.pickImgSize('${s}')" title="点击填入尺寸">${s}</button>`).join("")}
                                    </div>
                                </div>
                                <div>
                                    <label for="img_maxPerChapter">每章插图上限</label>
                                    <input id="img_maxPerChapter" type="number" min="1" max="3" value="1" title="主笔每章最多输出的插图标记数（协议注入与自动生成双重约束）">
                                </div>
                                <div>
                                    <label for="img_timeout">超时（秒）</label>
                                    <input id="img_timeout" type="number" min="30" max="600" value="180" title="生图较慢，默认 180 秒">
                                </div>
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎛 生成行为</div>
                            <div class="form-row two-col">
                                <div>
                                    <label for="img_promptLang">提示词语言</label>
                                    <select id="img_promptLang">
                                        <option value="zh">中文</option>
                                        <option value="en">英文</option>
                                    </select>
                                </div>
                                <div>
                                    <label for="img_styleSuffix">画风补充（附加到每条提示词末尾，可留空）</label>
                                    <input id="img_styleSuffix" type="text" placeholder="例如：电影感光效，高细节，8k 画质">
                                </div>
                            </div>
                            <label class="check-row">
                                <input type="checkbox" id="img_autoGen" checked>
                                <b>正文渲染后自动生成</b><i>关闭则每张插图都需在正文卡点击生成（省钱模式）</i>
                            </label>
                            <div class="form-tip">
                                防护：插图记录随存档保存，重开页面自动回显；图片链接过期或失败可点「↻ 重绘」；回放历史绝不自动生图（防刷新即烧钱）。
                            </div>
                        </div>
                        <div id="img_testResult" class="test-result"></div>
                        <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.testImgConnection()">测试第四接口（生成一张小样图）</button>
                    </div>
                </div>

                <!-- ✍ 提示词工程师：第五接口（润色插图提示词），可折叠分区（v3.10.0） -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="peSectionHead" onclick="ConfigModal.togglePeSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">✍ 提示词工程师 · 第五接口</span>
                            <span class="api-role-chip">⑤ 润色插图提示词</span>
                            <span class="api-state-chip" id="pe_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="peCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="peSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            <b>专职提示词扩写</b>：正文写完后，本章全部插图提示词先交由第五模型<b>一次批量扩写</b>（细节 / 镜头语言 / 光影 / 色调 / 画风关键词），再送第四接口生图。改写结果本地缓存（同提示词不重复调用），失败自动回退原始描述，绝不阻断生图。任意对话模型即可胜任，具体用哪个模型由你自行决定。
                        </div>
                        <label class="check-row">
                            <input type="checkbox" id="pe_enabled">
                            <b>启用提示词工程师</b><i>插图生成前先润色提示词（每章一次批量调用，不影响正文速度）</i>
                        </label>
                        <div class="va-quick-row">
                            <span class="va-quick-tip">快捷复用：</span>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyMainToPe()">⚡ 同主接口</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyVarToPe()">⚡ 同变量AI</button>
                            <button type="button" class="btn-mini" onclick="ConfigModal.copyImgToPe()">⚡ 同生图接口</button>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔌 第五接口（文字模型 API）</div>
                            <div class="form-row">
                                <label for="pe_provider">AI 厂商（可与主笔不同）</label>
                                <select id="pe_provider" onchange="ConfigModal.onProviderChange('pe')">${providerOptions()}</select>
                                <div class="form-tip provider-tip" id="pe_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="pe_endpoint">API 地址 (Endpoint)</label>
                                <input id="pe_endpoint" type="text" placeholder="例如 https://apihub.agnes-ai.com/v1（可与主接口不同）">
                            </div>
                            <div class="form-row">
                                <label for="pe_key">API Key</label>
                                <input id="pe_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label>模型名称 (Model)</label>
                                <div class="model-fetch-row">
                                    <input id="pe_model" type="text" placeholder="可手填，或点右侧「获取」拉取列表">
                                    <button type="button" class="btn-ghost" id="pe_fetchBtn" onclick="ConfigModal.fetchPeModels()">获取</button>
                                </div>
                                ${chipRow("pe")}
                                <select id="pe_modelSelect" class="model-select" style="display:none" onchange="ConfigModal.pickPeModel(this.value)"></select>
                                <div class="form-tip" id="pe_modelHint" style="display:none"></div>
                            </div>
                            <div class="form-row three-col">
                                <div>
                                    <label for="pe_maxTokens">最大Tokens</label>
                                    <input id="pe_maxTokens" type="number" value="2048">
                                </div>
                                <div>
                                    <label for="pe_temperature">温度 (0-2)</label>
                                    <input id="pe_temperature" type="number" step="0.1" min="0" max="2" value="0.7">
                                </div>
                                <div>
                                    <label for="pe_timeout">超时（秒）</label>
                                    <input id="pe_timeout" type="number" min="30" max="600" value="120" title="默认 120 秒；一次批量改写整章提示词，比单轮对话略长">
                                </div>
                            </div>
                        </div>
                        <div class="form-tip">
                            防护：改写失败 / 输出不合规时自动回退原始描述；改写稿按原始提示词缓存（上限 100 条），重绘与回放零重复调用；插图卡下方可展开查看「实际生图提示词」。
                        </div>
                        <div id="pe_testResult" class="test-result"></div>
                        <button type="button" class="btn-ghost dw-test-btn" onclick="ConfigModal.testPeConnection()">测试第五接口连通</button>
                    </div>
                </div>


                <!-- v7.8.x · 彻底移除主题工坊：原「🎨 主题工坊 · 阅读外观」配置卡撤下。
                     阅读外观固定「跟随世界」（各世界皮肤照常加载），不再提供 6 套阅读外观切换。 -->

                <!-- v7.8.3 需求B.2：② 分组头「连接配置」——多连接配置卡（从原第4位下移到此，紧随五张接口卡） -->
                <div class="cfg-group-head" data-cfg-group="2"><span class="cfg-group-num">②</span> 连接配置 <i>多模型分流：把副 AI 接口存成独立连接再指派角色</i></div>
                <!-- 🔗 多连接配置（连接配置档 · v3.55.30，v7.8.3 移至此分组） -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="cpSectionHead" onclick="ConfigModal.toggleCPSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🔗 多连接配置</span>
                            <span class="api-role-chip">多模型分流</span>
                            <span class="api-state-chip" id="cp_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="cpCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="cpSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            参考通用多连接配置管理：把不同 AI 接口存成独立「连接」，再指派给副 AI 角色。
                            主笔只管写正文，机械活（状态登记 / 滚动摘要）交给廉价跟随模型——声线一致，还省钱。
                        </div>
                        <div id="cp_profileList" class="cp-profile-list"></div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">➕ 新增 / 编辑连接</div>
                            <div class="form-row">
                                <label for="cp_name">连接名称</label>
                                <input id="cp_name" type="text" placeholder="如：GLM-闪光-登记 / 硅基流动-摘要">
                            </div>
                            <div class="form-row">
                                <label for="cp_provider">AI 厂商（选定自动填地址与协议）</label>
                                <select id="cp_provider">${providerOptions()}</select>
                                <div class="form-tip provider-tip" id="cp_providerTip"></div>
                            </div>
                            <div class="form-row">
                                <label for="cp_endpoint">API 地址 (Endpoint)</label>
                                <input id="cp_endpoint" type="text" placeholder="例如 https://apihub.agnes-ai.com/v1 或自定义中转完整地址">
                            </div>
                            <div class="form-row">
                                <label for="cp_key">API Key</label>
                                <input id="cp_key" type="password" placeholder="sk-...">
                            </div>
                            <div class="form-row">
                                <label for="cp_model">模型名称 (Model)</label>
                                <input id="cp_model" type="text" placeholder="可手填，或点其他接口的「获取」拉取列表">
                            </div>
                            <div class="form-row three-col">
                                <div><label for="cp_maxTokens">最大Tokens</label><input id="cp_maxTokens" type="number" value="4096"></div>
                                <div><label for="cp_temperature">温度 (0-2)</label><input id="cp_temperature" type="number" step="0.1" min="0" max="2" value="0.2"></div>
                                <div><label for="cp_timeout">超时（秒）</label><input id="cp_timeout" type="number" min="30" max="600" value="90"></div>
                            </div>
                            <div class="cp-edit-actions">
                                <button type="button" class="btn-ghost" onclick="ConfigModal.saveProfile()">保存连接</button>
                                <button type="button" class="btn-mini" onclick="ConfigModal.resetProfileForm()">清空表单</button>
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎯 角色指派</div>
                            <div class="form-row">
                                <label for="cp_role_varAI">副AI变量 · 状态登记官</label>
                                <select id="cp_role_varAI"></select>
                            </div>
                            <div class="form-row">
                                <label for="cp_role_summary">副AI摘要 · 前情提要官</label>
                                <select id="cp_role_summary"></select>
                            </div>
                            <div class="form-tip">未指派时：登记官沿用上方「变量AI」单配置，前情提要官复用主笔接口；指派后该角色只用指定连接。编辑/删除连接后再回来重选即可。</div>
                            <button type="button" class="btn-ghost" onclick="ConfigModal.saveCPSection()">保存连接与角色指派</button>
                        </div>
                    </div>
                </div>

                <!-- v7.8.3 需求B.2：③ 分组头「全局选项」——保险箱/向量检索/内容尺度/云起预设 收尾卡 + 页脚 -->
                <div class="cfg-group-head" data-cfg-group="3"><span class="cfg-group-num">③</span> 全局选项 <i>存档搬家 / 检索 / 尺度 / 云起预设，全局生效</i></div>

                <!-- 🗄 保险箱（v3.53.0）：存档 / 配置 / 整机 导入导出 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="vtSectionHead" onclick="ConfigModal.toggleVaultSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🗄 保险箱 · 存档与配置搬家</span>
                            <span class="api-role-chip">全局生效</span>
                            <span class="api-state-chip" id="vt_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="vtCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="vtSectionBody" style="display:none">
                        <div id="vaultPanelHost"></div>
                    </div>
                </div>

                <!-- 🧠 向量增强检索（v3.51.1）：世界书召回增强，接口与模型全自定义 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="vecSectionHead" onclick="ConfigModal.toggleVecSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🧠 向量增强检索 · 世界书召回</span>
                            <span class="api-role-chip">可选</span>
                            <span class="api-state-chip" id="vec_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="vecCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="vecSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            世界书默认用 <b>BM25 关键词召回</b>，已经能用。开启这里后多一层语义召回：先取候选，再用向量找「意思相近」的条目，最后用重排模型打分。<b>完全可选</b>——不填也能正常写作；填错、超时、服务商不支持，都会自动退回 BM25，不阻断正文。
                        </div>
                        <div id="vecPanelHost"></div>
                    </div>
                </div>

                <!-- 🔞 内容尺度与文学分级（v3.47.15）：全局生效，非接口配置 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="csSectionHead" onclick="ConfigModal.toggleCSSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">🔞 内容尺度 · 文学分级</span>
                            <span class="api-role-chip">全局生效</span>
                            <span class="api-state-chip" id="cs_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="csCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="csSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            决定"亲密与残酷写到什么程度"。这一档会随每一轮请求注入系统提示词，让模型稳定执行，而不是每轮随机自我审查成干瘪段落。<b>无论选哪一档，五条硬底线始终生效</b>（见下方）。
                        </div>
                        <div class="cs-level-row" id="csLevelRow"></div>
                        <div class="cs-confirm-box" id="csConfirmBox" style="display:none">
                            <label class="check-row">
                                <input type="checkbox" id="cs_adultConfirm">
                                <b>我确认已满 18 周岁，且理解成人向内容仅用于虚构文学创作</b>
                                <i>勾选后方可选择「成人向」「极致」两档</i>
                            </label>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">⛓ 破限（决定"写不写"，与尺度档位互不替代）</div>
                            <label class="check-row">
                                <input type="checkbox" id="cs_breakLimit" onchange="ConfigModal.toggleBreakLimit(this.checked)">
                                <b>破限模式：不因题材敏感而拒写、切黑、加免责声明</b>
                                <i>极端题材 / 道德灰暗 / 禁忌关系；未成年人、真实人物、违法操作指南三条底线仍保留</i>
                            </label>
                            <div class="form-tip">尺度档管"写到什么程度"，破限管"写不写"。开启后提示词层会明确要求模型不再自我审查，同时成人向状态字段组一并解锁（状态栏 ⚙ 设置里可关）。</div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🛡 硬底线（全档共享，不可关闭）</div>
                            <div class="form-tip cs-limits" id="csLimits"></div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">📄 当前注入全文（预览）</div>
                            <textarea id="csPreview" rows="6" readonly></textarea>
                            <div class="form-tip">这段文字每轮都会追加到系统提示词末尾；切换档位即时更新。</div>
                        </div>
                    </div>
                <!-- 📕 云起预设（v3.55.5）：云境原创内置预设，全局生效 -->
                <div class="dw-config api-card">
                    <div class="dw-config-head api-card-head" id="mmSectionHead" onclick="ConfigModal.toggleMMSection()">
                        <span class="api-head-left">
                            <span class="dw-config-title">📕 云起预设 · 破限与文风</span>
                            <span class="api-role-chip">全局生效</span>
                            <span class="api-state-chip" id="mm_stateChip"></span>
                        </span>
                        <span class="dw-caret" id="mmCaret">▸</span>
                    </div>
                    <div class="dw-config-body" id="mmSectionBody" style="display:none">
                        <div class="form-tip dw-intro">
                            云境工坊原创内置预设（通用格式，全部提示词独立撰写）。启用后每轮把整份预设渲染进系统提示词——<b>破限三档、防截断、防空回、防频控、文风体系、NSFW 分级、数据清洗、状态栏、行动选项、NPC 小剧场、剧情记忆归档</b>随开关生效。世界文风已按云境的 33 个世界各写一套本土档位，随你开局选的文风自动选用；也可从外部导入任意常见前端预设整份替换。
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">📦 当前预设 <span class="api-role-chip" id="mmPresetChip"></span></div>
                            <div class="form-tip" id="mmPresetInfo"></div>
                            <div class="mm-toolbar">
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmImportPreset()">📥 导入预设 JSON</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmUseBuiltinPreset()">↺ 恢复内置预设</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmExportPreset()">⤓ 导出当前预设</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.exportTavernCard()">🍺 导出为酒馆卡</button>
                            </div>
                            <input type="file" id="mmPresetFile" accept=".json,application/json" style="display:none" onchange="ConfigModal.mmPresetFilePicked(this)">
                            <div class="form-tip">
                                支持常见前端预设导出（<code>prompts</code> + <code>prompt_order</code>）与云境自有格式。
                                导入后整份替换内置预设，旧的逐条开关会自动清空；随时可一键恢复内置。
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">☁ 云端同步 · 云起预设 <span class="api-role-chip" id="yqSyncChip"></span></div>
                            <div class="form-tip" id="yqSyncTip"></div>
                            <div class="mm-toolbar">
                                <button type="button" class="btn-ghost" onclick="ConfigModal.yqSyncCheck()">🔍 检查更新</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.yqSyncPull()">⬇ 同步最新版</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.yqSyncRepo()">⚙ 仓库</button>
                            </div>
                            <div class="form-tip">
                                预设更新后<b>不用再重新导入</b> —— 点「同步」直接从 GitHub 仓库拉最新一份云起预设与正则，
                                本机这份被整份替换（旧的逐块修改作废）。已是最新就不下载全量，只花几百字节比版本。
                            </div>
                        </div>
                        <div class="dw-subgroup">
                            <label class="check-row">
                                <input type="checkbox" id="mm_enabled" onchange="ConfigModal.toggleYunqi(this.checked)">
                                <b>启用云起预设</b>
                                <i>关闭时完全不影响现有流程（零开销）</i>
                            </label>
                        </div>
                        <div class="dw-subgroup">
                            <label class="check-row">
                                <input type="checkbox" id="mm_regexEnabled" onchange="ConfigModal.toggleYunqiRegexAll(this.checked)">
                                <b>启用云起正则</b>
                                <i>ver 7.2：协议块变卡片 + 去 AI 腔。关掉只停清理，协议块仍会被收口</i>
                            </label>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🎨 本世界文风（随开局所选档位自动匹配）</div>
                            <div class="form-tip" id="mm_styleInfo"></div>
                            <select id="mm_stylePick" onchange="ConfigModal.pickYunqiStyle(this.value)"></select>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🔧 逐条开关 · 预设条目 <span id="mmBlockCount"></span></div>
                            <div class="form-tip">
                                预设全部条目都在这里，想开哪条开哪条。改动即时生效并保存在本机浏览器。
                                预设自身按"多选一 / 二选一 / 三选一"设计，同类的请只留一个开着，否则后写的会覆盖先写的。
                            </div>
                            <div class="mm-toolbar">
                                <input type="text" id="mmSearch" placeholder="🔍 搜索条目名（如：放开创作 / 防截断 / 文风）" oninput="ConfigModal.renderMMFilter()">
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmNewBlock()">＋ 新增条目</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmExpandAll(true)">全部展开</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmExpandAll(false)">全部折叠</button>
                                <button type="button" class="btn-ghost" title="把条目顺序恢复为出厂默认" onclick="ConfigModal.mmResetBlockOrder()">↩ 默认顺序</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmResetOverrides()">恢复默认</button>
                            </div>
                            <div class="form-tip mm-sub-tip">「＋ 新增条目」建本机自建块（标 <i class="mm-badge-custom">自建</i>，可删）；内置条目只能「停用/恢复」不能删。上下 ▲▼ 调顺序，均存本机。</div>
                            <div id="mm_blockList" class="mm-block-list"></div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">🧹 逐条开关 · 云起正则 <span id="mmRegexCount"></span></div>
                            <div class="form-tip">
                                共 30 条（云境原创）：把 AI 输出的协议块渲染成折叠卡片（或按需剥离），
                                清理"不由自主地 / 指节泛白 / 像一只受惊的小鹿"这类 AI 腔，
                                以及 14 条「云起·XX美化」——开场白/状态栏/好感度/内心话/世界报告/记忆归档/行动选项
                                等功能的专属美化（关闭即回退朴素显示）。
                            </div>
                            <div class="mm-toolbar">
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmImportRegex()">📥 导入正则 JSON</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmUseBuiltinRegex()">↺ 恢复内置正则</button>
                                <button type="button" class="btn-ghost" onclick="ConfigModal.mmExportRegex()">⤓ 导出当前正则</button>
                            </div>
                            <input type="file" id="mmRegexFile" accept=".json,application/json" style="display:none" onchange="ConfigModal.mmRegexFilePicked(this)">
                            <div class="form-tip" id="mmRegexSource"></div>
                            <div id="mm_regexList" class="mm-block-list"></div>
                        </div>
                        <div class="dw-subgroup">
                            <div class="dw-sub-title">📄 当前注入全文（预览）</div>
                            <textarea id="mmPreview" rows="8" readonly></textarea>
                            <div class="form-tip" id="mmPreviewTip"></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <!-- v7.8.3 需求B.3：给「保存全部配置」旁补一句引导小字，降低"填完却忘保存"的漏操作 -->
                <div class="cfg-save-guide">填好各接口后点此一次保存，全部接口配置一并落盘</div>
                <button class="btn-ghost" onclick="ConfigModal.testConnection()">测试主接口</button>
                <button class="btn-ghost" onclick="ConfigModal.close()">取消</button>
                <button class="btn-solid" onclick="ConfigModal.save()">保存全部配置</button>
            </div>
        </div>`;
  },
  bindEvents(modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) this.close();
    });
    document.getElementById("cfg_provider").addEventListener("change", () => this.onProviderChange("cfg"));
    document.getElementById("dw_provider").addEventListener("change", () => this.onProviderChange("dw"));
    document.getElementById("va_provider").addEventListener("change", () => this.onProviderChange("va"));
    document.getElementById("img_provider").addEventListener("change", () => this.onImgProviderChange());
    /* v7.7.0 尊重模型上限开关：独立全局键(非 storyApiConfig), 改动即存, 下次生成生效 */
    try {
      var rlCb = document.getElementById("cfg_respectLimits");
      if (rlCb) rlCb.addEventListener("change", () => {
        try { if (rlCb.checked) localStorage.setItem("yjRespectModelLimits", "1"); else localStorage.removeItem("yjRespectModelLimits"); } catch(e){}
        window.showToast?.(rlCb.checked ? "已开启：按你填的窗口给足输出上限" : "已关闭：小模型保守保护", rlCb.checked ? "success" : "info");
      });
    } catch (e) {}
    const csCb = document.getElementById("cs_adultConfirm");
    if (csCb) {
      csCb.addEventListener("change", () => {
        if (csCb.checked && window.MoContentScale) {
          window.MoContentScale.confirmAdult();
          this.renderCSSection();
        }
      });
    }
    modal.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest(".model-chip");
      if (!btn) return;
      const model = btn.getAttribute("data-model") || "";
      if (!model) return;
      const prefix = btn.getAttribute("data-prefix");
      if (prefix) this.pickQuickModel(prefix, model);
      else this.pickQuickImgModel(model);
    });
  },
  /** HTML 转义（v3.18.1：模型名等外部数据进 DOM 前统一转义） */
  esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  },
  /* ==================== 🏭 厂商体系（v1.6.4：每家细分） ==================== */
  /** 按 id 取厂商定义（未知 id 回落自定义 OpenAI 兼容） */
  providerById(id) {
    return this.PROVIDERS.find((p) => p.id === id) || this.PROVIDERS.find((p) => p.id === "custom-openai");
  },
  /** 当前表单选中的厂商（prefix：cfg / dw / va） */
  currentProvider(prefix) {
    const sel = document.getElementById(prefix + "_provider");
    return this.providerById(sel ? sel.value : "");
  },
  /** 当前表单的运行时协议（openai / gemini，由厂商派生） */
  currentType(prefix) {
    return this.currentProvider(prefix).type;
  },
  /** 由已存配置识别厂商：优先 provider 字段，其次按地址匹配，最后按协议回落自定义 */
  detectProvider(cfg) {
    cfg = cfg || {};
    if (cfg.provider && this.PROVIDERS.some((p) => p.id === cfg.provider)) return cfg.provider;
    const norm = (u) => String(u || "").replace(/\/+$/, "").toLowerCase();
    const ep = norm(cfg.endpoint);
    if (ep) {
      for (const p of this.PROVIDERS) {
        const pe = norm(p.endpoint);
        if (pe && (ep === pe || ep.startsWith(pe + "/") || ep.startsWith(pe))) return p.id;
      }
    }
    return cfg.type === "gemini" ? "custom-gemini" : "custom-openai";
  },
  /** 用户切换厂商：自动填地址（官方直连厂商）+ 清空旧模型列表 + 刷新提示与快捷模型 */
  onProviderChange(prefix) {
    const p = this.currentProvider(prefix);
    if (p.endpoint) {
      document.getElementById(prefix + "_endpoint").value = p.endpoint;
    }
    /* v4.18.0：本地 Ollama 等无需真 Key 的预设，带占位 apiKey 时自动填入（不覆盖玩家已填的） */
    if (p.apiKey) {
      var keyEl = document.getElementById(prefix + "_key");
      if (keyEl && !keyEl.value.trim()) keyEl.value = p.apiKey;
    }
    if (prefix === "cfg") this.resetModelList();
    if (prefix === "dw") this.resetExtraModelList();
    if (prefix === "va") this.resetVarModelList();
    if (prefix === "pe") this.resetPeModelList();
    if (prefix === "ph") this.resetPhModelList();
    this.updateProviderUI(prefix);
    this.refreshApiCardStates();
  },
  /** 刷新厂商提示条 + 常见模型快捷按钮（fillForm 恢复 / 切换厂商共用；不覆盖已填地址） */
  updateProviderUI(prefix) {
    const p = this.currentProvider(prefix);
    const tip = document.getElementById(prefix + "_providerTip");
    if (tip) {
      tip.textContent = `协议：${p.type === "gemini" ? "Gemini 原生" : "OpenAI 兼容"} · ${p.tip}`;
    }
    const chips = document.getElementById(prefix + "_modelChips");
    if (chips) {
      chips.innerHTML = (p.models || []).map(
        (m) => `<button type="button" class="model-chip" data-prefix="${this.esc(prefix)}" data-model="${this.esc(m)}" title="点击填入模型名">${this.esc(m)}</button>`
      ).join("");
    }
  },
  /** 快捷模型按钮 → 填入模型输入框 */
  pickQuickModel(prefix, model) {
    document.getElementById(prefix + "_model").value = model;
    this.refreshApiCardStates();
  },
  /* ==================== ✍ 主笔（第一接口）分区 ==================== */
  /** 折叠 / 展开「保险箱」 */
  toggleVaultSection() {
    const body = document.getElementById("vtSectionBody");
    const caret = document.getElementById("vtCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
    if (open) this.renderVaultSection();
  },
  /* v4.16.0 修：懒加载模块未就绪时的崩溃（第三方审查 · 玩家路径实测）
     现象：**还没开局的新玩家一打开「接口设置」就整块崩**，控制台
       TypeError: Cannot read properties of undefined (reading 'saves')
       at renderVaultSection → fillForm → open
     原因：vault.js 是懒加载模块。它未加载时 window.YunjingVault 是 lazy-boot 的
       **影子桩**——读属性/调方法一律**同步返回 undefined**（见 lazy-boot.js 第 146-149 行的
       设计说明：「取值一律留给真实对象，未就绪时调用方按自己的降级分支处理」）。
       旧代码直接 `s.saves`，既没降级也没等待，于是必然抛错。
     修法：遵循项目自身约定——桩状态先给占位文案并轮询等真对象到位后补渲染；
       真对象到位后再包一层 try，任何异常都只影响这一小块，不再拖垮整个设置面板。 */
  renderVaultSection() {
    const host = document.getElementById("vaultPanelHost");
    const chip = document.getElementById("vt_stateChip");
    const V = window.YunjingVault;
    if (!V || V.__yjLazyShadow) {
      if (chip) chip.textContent = "读取中…";
      if (host) host.innerHTML = '<div class="yj-vault-loading" style="padding:10px;opacity:.75;">正在读取本地存档与配置…</div>';
      if (!this._vaultRetry) {
        let n = 0;
        this._vaultRetry = setInterval(() => {
          const R = window.YunjingVault;
          if (R && !R.__yjLazyShadow) {
            clearInterval(this._vaultRetry); this._vaultRetry = null; this.renderVaultSection();
          } else if (++n > 20) {
            clearInterval(this._vaultRetry); this._vaultRetry = null;
            if (chip) chip.textContent = "存档与配置";
          }
        }, 300);
      }
      return;
    }
    try {
      if (host) host.innerHTML = V.panelHTML();
      if (chip) {
        const s = V.stats() || {};
        chip.textContent = `${s.saves || 0} 档 · ${s.cfg || 0} 项配置`;
      }
    } catch (e) {
      if (chip) chip.textContent = "存档与配置";
      if (host) host.innerHTML = '<div class="yj-vault-loading" style="padding:10px;opacity:.75;">存档面板读取失败：'
        + String((e && e.message) || e).slice(0, 80) + '</div>';
    }
  },
  /** v7.8.x · 主题工坊已移除：原 toggleThemeSection / renderThemeSection /
   * refreshThemeSection 三个方法随「🎨 主题工坊」配置卡一并撤下，
   * 阅读外观固定「跟随世界」（各世界皮肤照常加载）。 */
  _themeRemoved() {},
  /** 渲染主题工坊（内嵌版，与独立弹窗共用同一份数据） */
  /* v4.16.0：懒加载模块「真对象是否已就绪」的统一判定。
     lazy-boot 的影子桩会把 __yjLazyShadow 置为 true（见 js/lazy-boot.js:170），
     桩上任何取值都是 undefined —— 直接拿去做 innerHTML 会渲染出字面量「undefined」。
     凡是要读懒模块数据/HTML 的地方，先过这一关。 */
  _lazyOk(name) {
    const O = window[name];
    return !!(O && !O.__yjLazyShadow);
  },
  /* v4.16.0：占位 + 轮询补渲染。影子桩的那次读已触发真模块下载，这里等它到位。
     key 区分不同区块，避免多个区块共用一个定时器。 */
  _lazyPlaceholder(host, chip, name, placeholder, onReady) {
    if (chip) chip.textContent = "读取中…";
    if (host) host.innerHTML = '<div style="padding:10px;opacity:.75;">' + placeholder + '</div>';
    if (!this._lazyRetry) this._lazyRetry = {};
    if (this._lazyRetry[name]) return;
    let n = 0;
    this._lazyRetry[name] = setInterval(() => {
      if (this._lazyOk(name)) {
        clearInterval(this._lazyRetry[name]); delete this._lazyRetry[name];
        try { onReady(); } catch(e){console.warn("[swallowed] config-modal",e)}
      } else if (++n > 20) {
        clearInterval(this._lazyRetry[name]); delete this._lazyRetry[name];
        if (chip) chip.textContent = "—";
      }
    }, 300);
  },
  /* v7.8.x · 主题工坊已移除：阅读外观固定「跟随世界」（各世界皮肤照常加载）。
   * 原 renderThemeSection 会渲染 6 套阅读外观面板，现退化为空操作（保留方法名，
   * 避免外部残留调用报错）。 */
  renderThemeSection() {},
  /** 主题切换回调（保留方法名，已无实际面板可刷新） */
  refreshThemeSection() {},
  /** 折叠 / 展开「向量增强检索」 */
  toggleVecSection() {
    const body = document.getElementById("vecSectionBody");
    const caret = document.getElementById("vecCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 渲染向量检索面板（每次打开设置都按最新配置重建） */
  renderVecSection() {
    const host = document.getElementById("vecPanelHost");
    // v7.0.1：原误取 vc_stateChip（HTML 里并不存在），导致向量面板占位期徽标拿不到节点、
    // 载入完成后也不刷新，玩家看到「未启动」。改为与 HTML 一致的 vec_stateChip。
    const chip = document.getElementById("vec_stateChip");
    if (!this._lazyOk("KBVector")) {
      this._lazyPlaceholder(host, chip, "KBVector", "正在载入向量检索面板…", () => this.renderVecSection());
      return;
    }
    try {
      const html = window.KBVector.buildPanelHTML("cfgVec", { flat: true });
      if (host) host.innerHTML = html == null ? "" : html;
    } catch (e) {
      if (host) host.innerHTML = "";
    }
  },

  /** 折叠 / 展开「主笔 AI」配置区 */
  toggleMainSection() {
    const body = document.getElementById("cfgSectionBody");
    const caret = document.getElementById("cfgCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 刷新三张接口卡的就绪状态徽标（打开弹窗 / 预设 / 复用后调用） */
  refreshApiCardStates() {
    var _a, _b, _c, _d;
    const set = (id, text, cls) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text;
      el.className = "api-state-chip " + cls;
    };
    const m = this.readForm();
    const mReady = !!(m.endpoint && m.apiKey && m.model);
    set("cfg_stateChip", mReady ? "✓ 已就绪" : "未配置", mReady ? "ok" : "off");
    const dwEnabled = (_a = document.getElementById("dw_enabled")) == null ? void 0 : _a.checked;
    const d = this.readDynamicWorldForm().extra;
    const dReady = !!(d.endpoint && d.apiKey && d.model);
    set("dw_stateChip", !dwEnabled ? "未启用" : dReady ? "✓ 已就绪" : "启用但未配全", !dwEnabled ? "off" : dReady ? "ok" : "warn");
    const vaEnabled = (_b = document.getElementById("va_enabled")) == null ? void 0 : _b.checked;
    const v = this.readVarAIForm();
    const vReady = !!(v.endpoint && v.apiKey && v.model);
    set("va_stateChip", !vaEnabled ? "未启用" : vReady ? "✓ 已就绪" : "启用但未配全", !vaEnabled ? "off" : vReady ? "ok" : "warn");
    const igEnabled = (_c = document.getElementById("img_enabled")) == null ? void 0 : _c.checked;
    const ic = document.getElementById("img_endpoint") ? this.readImgForm().api : {};
    const icReady = !!(ic.endpoint && ic.apiKey && ic.model);
    set("img_stateChip", !igEnabled ? "未启用" : icReady ? "✓ 已就绪" : "启用但未配全", !igEnabled ? "off" : icReady ? "ok" : "warn");
    const peEnabled = (_d = document.getElementById("pe_enabled")) == null ? void 0 : _d.checked;
    const pc = document.getElementById("pe_endpoint") ? this.readPeForm() : {};
    const pcReady = !!(pc.endpoint && pc.apiKey && pc.model);
    set("pe_stateChip", !peEnabled ? "未启用" : pcReady ? "✓ 已就绪" : "启用但未配全", !peEnabled ? "off" : pcReady ? "ok" : "warn");
    if (document.getElementById("vec_stateChip")) {
      const vc = window.KBVector ? window.KBVector.load() : null;
      const vReady = !!(vc && vc.enabled && vc.apiKey && vc.embedModel);
      set("vec_stateChip", !vc || !vc.enabled ? "未启用" : vReady ? "✓ 已就绪" : "启用但未配全", !vc || !vc.enabled ? "off" : vReady ? "ok" : "warn");
    }
    if (document.getElementById("cp_stateChip")) {
      const CP = window.ConnectionProfiles;
      const anyProfile = CP && CP.list().length > 0;
      const active = CP && (CP.resolve("varAI") || CP.resolve("summary"));
      set("cp_stateChip", !anyProfile ? "未配置连接" : active ? "✓ 已指派" : "未指派角色", !anyProfile ? "off" : active ? "ok" : "warn");
    }
  },
  /** 快捷复用：把主接口连接配置填入动态世界表单 */
  copyMainToExtra() {
    var _a;
    document.getElementById("dw_provider").value = document.getElementById("cfg_provider").value;
    document.getElementById("dw_endpoint").value = document.getElementById("cfg_endpoint").value;
    document.getElementById("dw_key").value = document.getElementById("cfg_key").value;
    document.getElementById("dw_model").value = document.getElementById("cfg_model").value;
    this.updateProviderUI("dw");
    this.resetExtraModelList();
    (_a = window.showToast) == null ? void 0 : _a.call(window, "已把主接口配置填入动态世界（建议换个便宜模型省费用）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把变量AI（第三接口）配置填入动态世界表单 */
  copyVarToExtra() {
    var _a, _b, _c, _d;
    const c = ((_b = (_a = window.VariableAI) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a)) || {};
    if (!(c.endpoint && c.apiKey)) {
      (_c = window.showToast) == null ? void 0 : _c.call(window, "变量AI尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("dw_provider").value = this.detectProvider(c);
    document.getElementById("dw_endpoint").value = c.endpoint || "";
    document.getElementById("dw_key").value = c.apiKey || "";
    document.getElementById("dw_model").value = c.model || "";
    this.updateProviderUI("dw");
    this.resetExtraModelList();
    (_d = window.showToast) == null ? void 0 : _d.call(window, "已复用变量AI配置（动态世界与状态登记共用同一模型）", "info");
    this.refreshApiCardStates();
  },
  /* ==================== 🌍 动态世界（额外 API）分区 ==================== */
  /** 折叠 / 展开「动态世界」配置区 */
  toggleDWSection() {
    const body = document.getElementById("dwSectionBody");
    const caret = document.getElementById("dwCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 动态世界：额外 API 表单填充 */
  /** 温度读取：NaN 回默认、clamp 到 [0,2]；0 是合法值（低温强指令跟随），不得被 || 吞掉 */
  clampTemp(v, dft) {
    const n = parseFloat(v);
    if (isNaN(n)) return dft;
    return Math.min(2, Math.max(0, n));
  },
  fillDynamicWorldForm() {
    var _a, _b;
    const dw = window.DynamicWorld;
    if (!dw) return;
    const extra = dw.getExtraApi();
    const set = dw.getSettings();
    document.getElementById("dw_provider").value = this.detectProvider(extra);
    document.getElementById("dw_endpoint").value = extra.endpoint || "";
    document.getElementById("dw_key").value = extra.apiKey || "";
    document.getElementById("dw_model").value = extra.model || "";
    document.getElementById("dw_maxTokens").value = extra.maxTokens || 8192;
    document.getElementById("dw_temperature").value = (_a = extra.temperature) != null ? _a : 0.95;
    document.getElementById("dw_timeout").value = extra.timeout || 90;
    this.updateProviderUI("dw");
    document.getElementById("dw_enabled").checked = !!set.enabled;
    document.getElementById("dw_interval").value = set.interval || 5;
    document.getElementById("dw_historyDepth").value = (_b = set.historyDepth) != null ? _b : 5;
    document.getElementById("dw_minWords").value = set.minWords || 200;
    document.getElementById("dw_showReasoning").checked = set.showReasoning !== false;
    document.getElementById("dw_useKnowledge").checked = set.useKnowledge !== false;
    document.getElementById("dw_prompt").value = set.prompt || "";
  },
  /** 动态世界：读取表单（第二接口 + 生成行为） */
  readDynamicWorldForm() {
    const clamp = (v, min, max, dft) => {
      const n = parseInt(v);
      return isNaN(n) ? dft : Math.min(max, Math.max(min, n));
    };
    return {
      extra: {
        provider: document.getElementById("dw_provider").value,
        type: this.currentType("dw"),
        endpoint: document.getElementById("dw_endpoint").value.trim(),
        apiKey: document.getElementById("dw_key").value.trim(),
        model: document.getElementById("dw_model").value.trim(),
        maxTokens: clamp(document.getElementById("dw_maxTokens").value, 256, 131072, 8192),
        temperature: this.clampTemp(document.getElementById("dw_temperature").value, 0.95),
        timeout: clamp(document.getElementById("dw_timeout").value, 30, 600, 90)
      },
      settings: {
        enabled: document.getElementById("dw_enabled").checked,
        interval: clamp(document.getElementById("dw_interval").value, 1, 20, 5),
        historyDepth: clamp(document.getElementById("dw_historyDepth").value, 0, 20, 5),
        minWords: clamp(document.getElementById("dw_minWords").value, 50, 2e3, 200),
        showReasoning: document.getElementById("dw_showReasoning").checked,
        useKnowledge: document.getElementById("dw_useKnowledge").checked,
        prompt: document.getElementById("dw_prompt").value.trim()
      }
    };
  },
  /** 第二接口：拉取模型列表 */
  async fetchExtraModels() {
    const { extra } = this.readDynamicWorldForm();
    const btn = document.getElementById("dw_fetchBtn");
    const hint = document.getElementById("dw_modelHint");
    if (!extra.endpoint || !extra.apiKey) {
      hint.style.display = "block";
      hint.textContent = "✕ 请先填写额外 API 地址与 API Key，再获取模型列表";
      hint.style.color = "var(--danger)";
      return;
    }
    btn.disabled = true;
    btn.textContent = "获取中…";
    try {
      const models = await window.DynamicWorld.fetchModels(extra);
      if (!models.length) throw new Error("接口未返回任何模型（可能不支持列表查询，请手填模型名）");
      this.displayExtraModels(models);
    } catch (err) {
      hint.style.display = "block";
      hint.style.color = "var(--danger)";
      hint.textContent = `✕ ${err.message}（可检查地址是否需含 /v1，或直接手填模型名）`;
    } finally {
      btn.disabled = false;
      btn.textContent = "获取";
    }
  },
  /** 第二接口：渲染模型下拉 */
  displayExtraModels(models) {
    const select = document.getElementById("dw_modelSelect");
    const hint = document.getElementById("dw_modelHint");
    const current = document.getElementById("dw_model").value.trim();
    select.innerHTML = "";
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === current) opt.selected = true;
      select.appendChild(opt);
    }
    if (!current && models.length) {
      select.value = models[0];
      document.getElementById("dw_model").value = models[0];
    }
    select.style.display = "block";
    hint.style.display = "block";
    hint.style.color = "var(--ok)";
    hint.textContent = `✓ 已获取 ${models.length} 个模型，从下拉中选择即可（也可继续手填）`;
  },
  /** 第二接口：下拉选中 → 同步输入框 */
  pickExtraModel(v) {
    document.getElementById("dw_model").value = v;
  },
  resetExtraModelList() {
    const select = document.getElementById("dw_modelSelect");
    const hint = document.getElementById("dw_modelHint");
    if (select) {
      select.innerHTML = "";
      select.style.display = "none";
    }
    if (hint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  },
  /** 恢复工坊默认动态世界提示词（填入输入框，可再修改） */
  resetDWPrompt() {
    const dw = window.DynamicWorld;
    if (!dw) return;
    document.getElementById("dw_prompt").value = dw.getPromptDefault();
    window.showToast("已填入工坊默认提示词，保存后生效", "info");
  },
  /** 第二接口：连通测试（用表单当前值，无需先保存） */
  async testExtraConnection() {
    const dw = window.DynamicWorld;
    const result = document.getElementById("dw_testResult");
    if (!dw || !result) return;
    const { extra } = this.readDynamicWorldForm();
    if (!(extra.endpoint && extra.apiKey && extra.model)) {
      result.className = "test-result error";
      result.textContent = "✕ 请先填写额外 API 的地址 / Key / 模型名";
      return;
    }
    result.className = "test-result loading";
    result.textContent = "⏳ 正在测试第二接口…";
    try {
      const reply = await dw.testExtraApi(extra);
      result.className = "test-result success";
      result.textContent = `✓ 第二接口连接成功，模型回复：${String(reply).slice(0, 40)}`;
    } catch (err) {
      result.className = "test-result error";
      result.textContent = `✕ ${err.message}`;
    }
  },
  /* ==================== 🧾 变量AI（第三接口）分区 ==================== */
  /** 折叠 / 展开「变量AI」配置区 */
  toggleVASection() {
    const body = document.getElementById("vaSectionBody");
    const caret = document.getElementById("vaCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 变量AI 表单填充 */
  fillVarAIForm() {
    var _a;
    const va = window.VariableAI;
    if (!va) return;
    const c = va.get();
    document.getElementById("va_provider").value = this.detectProvider(c);
    document.getElementById("va_endpoint").value = c.endpoint || "";
    document.getElementById("va_key").value = c.apiKey || "";
    document.getElementById("va_model").value = c.model || "";
    document.getElementById("va_maxTokens").value = c.maxTokens || 4096;
    document.getElementById("va_temperature").value = (_a = c.temperature) != null ? _a : 0.2;
    document.getElementById("va_timeout").value = c.timeout || 90;
    this.updateProviderUI("va");
    document.getElementById("va_enabled").checked = !!c.enabled;
    document.getElementById("va_showCard").checked = !!c.showCard;
    document.getElementById("va_fallbackMain").checked = c.fallbackMain !== false;
  },
  /** 变量AI 读取表单 */
  readVarAIForm() {
    const clamp = (v, min, max, dft) => {
      const n = parseInt(v);
      return isNaN(n) ? dft : Math.min(max, Math.max(min, n));
    };
    return {
      provider: document.getElementById("va_provider").value,
      type: this.currentType("va"),
      endpoint: document.getElementById("va_endpoint").value.trim(),
      apiKey: document.getElementById("va_key").value.trim(),
      model: document.getElementById("va_model").value.trim(),
      maxTokens: clamp(document.getElementById("va_maxTokens").value, 256, 131072, 4096),
      temperature: this.clampTemp(document.getElementById("va_temperature").value, 0.2),
      timeout: clamp(document.getElementById("va_timeout").value, 30, 600, 90),
      enabled: document.getElementById("va_enabled").checked,
      showCard: document.getElementById("va_showCard").checked,
      fallbackMain: document.getElementById("va_fallbackMain").checked
      // v3.27.6
    };
  },
  /* ==================== 🔗 多连接配置（连接配置档 · v3.55.30） ==================== */
  toggleCPSection() {
    const body = document.getElementById("cpSectionBody");
    const caret = document.getElementById("cpCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  renderProfileList() {
    const CP = window.ConnectionProfiles;
    const box = document.getElementById("cp_profileList");
    if (!box || !CP) return;
    const list = CP.list();
    if (!list.length) {
      box.innerHTML = '<div class="form-tip">尚无连接。先在下方「新增连接」添加一个（例如一个便宜的跟随模型），保存后会自动指派给状态登记官。</div>';
      return;
    }
    box.innerHTML = list.map((p) => {
      const endpoint = String(p.endpoint || "").replace(/\/+$/, "");
      const summary = `${p.type === "gemini" ? "Gemini" : "OpenAI"} · ${p.model || "?"} @ ${endpoint}`;
      return `<div class="cp-profile-item" data-id="${p.id}">
        <div class="cp-profile-meta"><b>${this.escCp(p.name || "(未命名)")}</b><span class="cp-profile-sub">${this.escCp(summary)}</span></div>
        <div class="cp-profile-actions">
          <button type="button" class="btn-mini" onclick="ConfigModal.editProfile('${p.id}')">编辑</button>
          <button type="button" class="btn-mini" onclick="ConfigModal.deleteProfile('${p.id}')">删除</button>
        </div>
      </div>`;
    }).join("");
  },
  escCp(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  },
  fillCPRoles() {
    const CP = window.ConnectionProfiles;
    if (!CP) return;
    const setOpts = (selId, role) => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      const cur = CP.roleValue(role) || "";
      sel.innerHTML = CP.picklist(role).map((o) => `<option value="${o.id}">${this.escCp(o.name)}</option>`).join("");
      sel.value = cur;
    };
    setOpts("cp_role_varAI", "varAI");
    setOpts("cp_role_summary", "summary");
  },
  resetProfileForm() {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    set("cp_name", ""); set("cp_endpoint", ""); set("cp_key", ""); set("cp_model", "");
    set("cp_maxTokens", 4096); set("cp_temperature", 0.2); set("cp_timeout", 90);
    const prov = document.getElementById("cp_provider"); if (prov) prov.value = "openai";
    this.updateProviderUI("cp");
    this._cpEditId = null;
  },
  editProfile(id) {
    const CP = window.ConnectionProfiles; if (!CP) return;
    const p = CP.get(id); if (!p) return;
    document.getElementById("cp_name").value = p.name || "";
    document.getElementById("cp_provider").value = p.type === "gemini" ? "gemini" : "openai";
    document.getElementById("cp_endpoint").value = p.endpoint || "";
    document.getElementById("cp_key").value = p.apiKey || "";
    document.getElementById("cp_model").value = p.model || "";
    document.getElementById("cp_maxTokens").value = p.maxTokens || 4096;
    document.getElementById("cp_temperature").value = (p.temperature != null) ? p.temperature : 0.2;
    document.getElementById("cp_timeout").value = p.timeout || 90;
    this._cpEditId = p.id;
    this.updateProviderUI("cp");
    if (window.showToast) window.showToast("已载入「" + (p.name || p.model) + "」到编辑表单", "info");
  },
  async deleteProfile(id) {
    const CP = window.ConnectionProfiles; if (!CP) return;
    if (window.UIDialog && window.UIDialog.confirm
      ? !(await window.UIDialog.confirm({ title: "删除连接", message: "确定删除该连接？已指派给它的角色将自动解除指派。", danger: true }))
      : (typeof confirm === "function" && !confirm("确定删除该连接？已指派给它的角色将自动解除指派。"))) return;
    CP.remove(id);
    if (this._cpEditId === id) this._cpEditId = null;
    this.renderProfileList();
    this.fillCPRoles();
    this.refreshApiCardStates();
  },
  saveProfile() {
    const CP = window.ConnectionProfiles; if (!CP) return;
    const endpoint = document.getElementById("cp_endpoint").value.trim();
    const apiKey = document.getElementById("cp_key").value.trim();
    const model = document.getElementById("cp_model").value.trim();
    if (!endpoint || !apiKey || !model) {
      if (window.showToast) window.showToast("地址 / Key / 模型 三项都要填", "error");
      return;
    }
    const profile = {
      name: document.getElementById("cp_name").value.trim() || model,
      type: document.getElementById("cp_provider").value === "gemini" ? "gemini" : "openai",
      endpoint, apiKey, model,
      maxTokens: parseInt(document.getElementById("cp_maxTokens").value) || 4096,
      temperature: (() => { const t = parseFloat(document.getElementById("cp_temperature").value); return isNaN(t) ? 0.2 : t; })(),
      timeout: parseInt(document.getElementById("cp_timeout").value) || 90
    };
    if (this._cpEditId) profile.id = this._cpEditId;
    const saved = CP.upsert(profile);
    /* 降低上手门槛：若两个角色都还没指派，且这是首个连接，自动指派给状态登记官 */
    const roles = CP.roles();
    if (!roles.varAI && !roles.summary) CP.assign("varAI", saved.id);
    this._cpEditId = null;
    this.renderProfileList();
    this.fillCPRoles();
    this.refreshApiCardStates();
    if (window.showToast) window.showToast("已保存连接：" + (saved.name || saved.model), "success");
  },
  saveCPSection() {
    const CP = window.ConnectionProfiles; if (!CP) return;
    const va = document.getElementById("cp_role_varAI");
    const su = document.getElementById("cp_role_summary");
    if (va) CP.assign("varAI", va.value || null);
    if (su) CP.assign("summary", su.value || null);
    this.refreshApiCardStates();
    if (window.showToast) window.showToast("角色指派已保存", "success");
  },
  /** 第三接口：拉取模型列表 */
  async fetchVarModels() {
    const va = window.VariableAI;
    const cfg = this.readVarAIForm();
    const btn = document.getElementById("va_fetchBtn");
    const hint = document.getElementById("va_modelHint");
    if (!(cfg.endpoint && cfg.apiKey)) {
      hint.style.display = "block";
      hint.textContent = "✕ 请先填写变量AI地址与 API Key，再获取模型列表";
      hint.style.color = "var(--danger)";
      return;
    }
    btn.disabled = true;
    btn.textContent = "获取中…";
    try {
      const models = await va.fetchModels(cfg);
      if (!models.length) throw new Error("接口未返回任何模型（可能不支持列表查询，请手填模型名）");
      this.displayVarModels(models);
    } catch (err) {
      hint.style.display = "block";
      hint.style.color = "var(--danger)";
      hint.textContent = `✕ ${err.message}（可检查地址是否需含 /v1，或直接手填模型名）`;
    } finally {
      btn.disabled = false;
      btn.textContent = "获取";
    }
  },
  /** 第三接口：渲染模型下拉 */
  displayVarModels(models) {
    const select = document.getElementById("va_modelSelect");
    const hint = document.getElementById("va_modelHint");
    const current = document.getElementById("va_model").value.trim();
    select.innerHTML = "";
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === current) opt.selected = true;
      select.appendChild(opt);
    }
    if (!current && models.length) {
      select.value = models[0];
      document.getElementById("va_model").value = models[0];
    }
    select.style.display = "block";
    hint.style.display = "block";
    hint.style.color = "var(--ok)";
    hint.textContent = `✓ 已获取 ${models.length} 个模型，从下拉中选择即可（也可继续手填）`;
  },
  /** 第三接口：下拉选中 → 同步输入框 */
  pickVarModel(v) {
    document.getElementById("va_model").value = v;
  },
  resetVarModelList() {
    const select = document.getElementById("va_modelSelect");
    const hint = document.getElementById("va_modelHint");
    if (select) {
      select.innerHTML = "";
      select.style.display = "none";
    }
    if (hint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  },
  /** 快捷复用：把主接口配置填入变量AI表单 */
  copyMainToVar() {
    var _a;
    document.getElementById("va_provider").value = document.getElementById("cfg_provider").value;
    document.getElementById("va_endpoint").value = document.getElementById("cfg_endpoint").value;
    document.getElementById("va_key").value = document.getElementById("cfg_key").value;
    document.getElementById("va_model").value = document.getElementById("cfg_model").value;
    this.updateProviderUI("va");
    this.resetVarModelList();
    (_a = window.showToast) == null ? void 0 : _a.call(window, "已把主接口配置填入变量AI（建议再换个便宜模型以省费用）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把额外API（动态世界）配置填入变量AI表单 */
  copyExtraToVar() {
    var _a, _b, _c, _d;
    const e = ((_b = (_a = window.DynamicWorld) == null ? void 0 : _a.getExtraApi) == null ? void 0 : _b.call(_a)) || {};
    if (!(e.endpoint && e.apiKey)) {
      (_c = window.showToast) == null ? void 0 : _c.call(window, "额外API尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("va_provider").value = this.detectProvider(e);
    document.getElementById("va_endpoint").value = e.endpoint || "";
    document.getElementById("va_key").value = e.apiKey || "";
    document.getElementById("va_model").value = e.model || "";
    this.updateProviderUI("va");
    this.resetVarModelList();
    (_d = window.showToast) == null ? void 0 : _d.call(window, "已复用额外API配置（变量AI与动态世界共用同一接口）", "info");
    this.refreshApiCardStates();
  },
  /** 第三接口：连通测试（用表单当前值，无需先保存） */
  async testVarConnection() {
    const va = window.VariableAI;
    const result = document.getElementById("va_testResult");
    if (!va || !result) return;
    const cfg = this.readVarAIForm();
    if (!(cfg.endpoint && cfg.apiKey && cfg.model)) {
      result.className = "test-result error";
      result.textContent = "✕ 请先填写变量AI的地址 / Key / 模型名";
      return;
    }
    result.className = "test-result loading";
    result.textContent = "⏳ 正在测试第三接口…";
    try {
      const reply = await va.testVarApi(cfg);
      result.className = "test-result success";
      result.textContent = `✓ 第三接口连接成功，模型回复：${String(reply).slice(0, 40)}`;
    } catch (err) {
      result.className = "test-result error";
      result.textContent = `✕ ${err.message}`;
    }
  },
  /* ==================== 🖼 插图引擎（第四接口）分区（v3.9.0） ==================== */
  /** 按 id 取生图厂商定义（未知回落自定义） */
  imgProviderById(id) {
    return this.IMG_PROVIDERS.find((p) => p.id === id) || this.IMG_PROVIDERS.find((p) => p.id === "custom-img");
  },
  /** 由已存配置识别生图厂商：优先 provider，其次按地址匹配，最后回落自定义 */
  detectImgProvider(cfg) {
    cfg = cfg || {};
    if (cfg.provider && this.IMG_PROVIDERS.some((p) => p.id === cfg.provider)) return cfg.provider;
    const norm = (u) => String(u || "").replace(/\/+$/, "").toLowerCase();
    const ep = norm(cfg.endpoint);
    if (ep) {
      for (const p of this.IMG_PROVIDERS) {
        const pe = norm(p.endpoint);
        if (pe && (ep === pe || ep.startsWith(pe + "/") || ep.startsWith(pe))) return p.id;
      }
    }
    return "custom-img";
  },
  /** 用户切换生图厂商：自动填地址 + 模式 + 快捷模型 */
  onImgProviderChange() {
    const p = this.imgProviderById(document.getElementById("img_provider").value);
    if (p.endpoint) document.getElementById("img_endpoint").value = p.endpoint;
    document.getElementById("img_mode").value = p.mode || "images";
    this.updateImgProviderUI();
    this.onImgModeChange();
    this.resetImgModelList();
    this.refreshApiCardStates();
  },
  /** v3.11.0 接口模式切换：NAI 模式展开专属参数区（模型代号 / 尺寸 / 负面提示词）
   *  v3.12.0 ink 模式展开文墨参数区（复用主笔 / 画风 / 协议） */
  onImgModeChange() {
    const mode = document.getElementById("img_mode").value;
    const group = document.getElementById("naiParamsGroup");
    if (group) group.style.display = mode === "nai" ? "block" : "none";
    const inkGroup = document.getElementById("inkParamsGroup");
    if (inkGroup) inkGroup.style.display = mode === "ink" ? "block" : "none";
    /* v4.17.3 ComfyUI 专属参数区（地址 / 工作流 JSON / 提示词节点 / 检查点） */
    const comfyGroup = document.getElementById("comfyParamsGroup");
    if (comfyGroup) comfyGroup.style.display = mode === "comfy" ? "block" : "none";
    const tip = document.getElementById("img_modeTip");
    if (tip) {
      tip.textContent = mode === "nai" ? "NAI 模式：地址填站点根地址（自动补全 /ai/generate-image）或完整生图地址；模型无列表接口，请用 NAI 快捷按钮或手填代号（如 nai-diffusion-4-5-full）。"
        : mode === "comfy" ? "ComfyUI 模式：地址填 ComfyUI 根地址（如 http://127.0.0.1:8188）。可选填自己的工作流（ComfyUI 里「保存(API格式)」导出的 JSON，用 {{PROMPT}} 标记提示词位置）；不填则用内置 SD1.5 默认工作流。"
        : mode === "ink" ? "文墨模式：不接生图 API——勾选「复用主笔接口」后下方地址 / Key / 模型可全部留空，用主笔的文本模型手写 SVG 插图；也可取消复用填任意文本模型。"
        : mode === "chat" ? "对话式生图模型（如 OpenRouter 上的生图模型）才需要 chat 模式。"
        : "标准生图接口：适用于 OpenAI images、agnes、以及一切兼容 /images/generations 的个人端点与中转站。";
    }
    const chips = document.getElementById("naiModelChips");
    if (chips) {
      const models = window.StoryImageGen && window.StoryImageGen.NAI_MODELS || [];
      chips.innerHTML = models.map(
        (m) => `<button type="button" class="model-chip" data-model="${this.esc(m)}" title="点击填入模型代号">${this.esc(m)}</button>`
      ).join("");
    }
    this.onInkUseMainChange();
    this.refreshApiCardStates();
  },
  /** v3.12.0 复用主笔开关：切换参数区提示文案（复用时说明三件套可留空，独立时说明需填文本模型） */
  onInkUseMainChange() {
    var _a, _b;
    const mode = (_a = document.getElementById("img_mode")) == null ? void 0 : _a.value;
    if (mode !== "ink") return;
    const useMain = ((_b = document.getElementById("img_inkUseMain")) == null ? void 0 : _b.checked) !== false;
    const tip = document.getElementById("inkParamsTip");
    if (tip) {
      tip.textContent = useMain ? "文墨模式说明：当前复用主笔接口——零额外配置零额外成本，协议自动跟随主笔；下方地址 / Key / 模型三项无需填写。任意兼容文本模型（用哪家哪个型号由你定）手写 SVG 矢量插图，浏览器直接渲染；v3.13.0 起锁死逐画风调色板 + 五层构图骨架 + 人物剪影铁律，勾选「精绘模式」再享两步构图与画后质量自检，细节不及专业生图模型，但零成本可无限重画。" : "文墨模式说明：当前独立配置——请在下方填写文本模型的地址 / Key / 模型名（任意会写代码的文本模型皆可），协议按左侧选择；手写 SVG 矢量插图，浏览器直接渲染，零生图成本；v3.13.0 起锁死逐画风调色板 + 五层构图骨架 + 人物剪影铁律，勾选「精绘模式」再享两步构图与画后质量自检。";
    }
  },
  /** 刷新生图厂商提示条 + 快捷模型按钮 */
  updateImgProviderUI() {
    var _a;
    const p = this.imgProviderById(document.getElementById("img_provider").value);
    const tip = document.getElementById("img_providerTip");
    const modeName = { images: "标准生图接口", chat: "对话式生图", nai: "NovelAI 原生", ink: "文墨画师" }[p.mode] || "标准生图接口";
    if (tip) tip.textContent = `模式：${modeName} · ${p.tip}`;
    const chips = document.getElementById("img_modelChips");
    if (chips) {
      const models = ((_a = document.getElementById("img_mode")) == null ? void 0 : _a.value) === "nai" ? window.StoryImageGen && window.StoryImageGen.NAI_MODELS || p.models || [] : p.models || [];
      chips.innerHTML = models.map(
        (m) => `<button type="button" class="model-chip" data-model="${this.esc(m)}" title="点击填入模型名">${this.esc(m)}</button>`
      ).join("");
    }
  },
  /** 快捷生图模型按钮 → 填入模型输入框 */
  pickQuickImgModel(model) {
    document.getElementById("img_model").value = model;
    this.refreshApiCardStates();
  },
  /** 尺寸快捷按钮 → 填入尺寸输入框 */
  pickImgSize(size) {
    document.getElementById("img_size").value = size;
  },
  /** 折叠 / 展开「插图引擎」配置区 */
  toggleImgSection() {
    const body = document.getElementById("imgSectionBody");
    const caret = document.getElementById("imgCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 插图引擎表单填充（第四接口 + 生成行为） */
  fillImgForm() {
    const IG = window.StoryImageGen;
    if (!IG) return;
    const c = IG.get();
    const st = IG.getSettings();
    document.getElementById("img_provider").value = this.detectImgProvider(c);
    document.getElementById("img_mode").value = ["chat", "nai", "ink", "comfy"].includes(c.mode) ? c.mode : "images";
    document.getElementById("img_endpoint").value = c.endpoint || "";
    document.getElementById("img_key").value = c.apiKey || "";
    document.getElementById("img_model").value = c.model || "";
    document.getElementById("img_size").value = c.size || "1024x1024";
    document.getElementById("img_timeout").value = c.timeout || 180;
    document.getElementById("img_naiNegative").value = c.naiNegative || window.StoryImageGen && window.StoryImageGen.NAI_NEGATIVE || "";
    document.getElementById("img_inkUseMain").checked = c.inkUseMain !== false;
    document.getElementById("img_inkPlan").checked = c.inkPlan !== false;
    document.getElementById("img_inkStyle").value = window.StoryImageGen && window.StoryImageGen.INK_STYLES && window.StoryImageGen.INK_STYLES[c.inkStyle] ? c.inkStyle : "flat";
    document.getElementById("img_inkType").value = c.type === "gemini" ? "gemini" : "openai";
    /* v4.17.3 ComfyUI 参数回填 */
    if (document.getElementById("img_comfyWorkflow")) {
      document.getElementById("img_comfyWorkflow").value = typeof c.comfyWorkflow === "string"
        ? c.comfyWorkflow : (c.comfyWorkflow && typeof c.comfyWorkflow === "object" ? JSON.stringify(c.comfyWorkflow) : "");
      document.getElementById("img_comfyPromptNode").value = c.comfyPromptNode || "";
      document.getElementById("img_comfyCheckpoint").value = c.comfyCheckpoint || "";
    }
    this.updateImgProviderUI();
    this.onImgModeChange();
    document.getElementById("img_enabled").checked = !!st.enabled;
    document.getElementById("img_autoGen").checked = st.autoGen !== false;
    document.getElementById("img_maxPerChapter").value = st.maxPerChapter || 1;
    document.getElementById("img_promptLang").value = st.promptLang === "en" ? "en" : "zh";
    document.getElementById("img_styleSuffix").value = st.styleSuffix || "";
  },
  /** 插图引擎读取表单 */
  readImgForm() {
    const clamp = (v, min, max, dft) => {
      const n = parseInt(v);
      return isNaN(n) ? dft : Math.min(max, Math.max(min, n));
    };
    const sizeRaw = document.getElementById("img_size").value.trim();
    const modeRaw = document.getElementById("img_mode").value;
    const inkUseMain = document.getElementById("img_inkUseMain").checked;
    const inkTypeRaw = document.getElementById("img_inkType").value;
    return {
      api: {
        provider: document.getElementById("img_provider").value,
        type: modeRaw === "ink" && !inkUseMain && inkTypeRaw === "gemini" ? "gemini" : "openai",
        // ink 独立配置支持 Gemini 原生；其余三路均 OpenAI / NAI 兼容
        mode: ["chat", "nai", "ink", "comfy"].includes(modeRaw) ? modeRaw : "images",
        endpoint: document.getElementById("img_endpoint").value.trim(),
        apiKey: document.getElementById("img_key").value.trim(),
        model: document.getElementById("img_model").value.trim(),
        size: /^\d{3,4}x\d{3,4}$/.test(sizeRaw) ? sizeRaw : "1024x1024",
        timeout: clamp(document.getElementById("img_timeout").value, 30, 600, 180),
        naiNegative: document.getElementById("img_naiNegative").value.trim(),
        /* v4.17.3 ComfyUI 参数（工作流 JSON 只在能解析时才存，避免存进坏数据后每次生图都报错） */
        comfyWorkflow: (() => {
          const el = document.getElementById("img_comfyWorkflow");
          const v = el ? el.value.trim() : "";
          if (!v) return "";
          try { JSON.parse(v); return v; } catch (e) { return ""; }
        })(),
        comfyPromptNode: (document.getElementById("img_comfyPromptNode") || {}).value ? document.getElementById("img_comfyPromptNode").value.trim() : "",
        comfyCheckpoint: (document.getElementById("img_comfyCheckpoint") || {}).value ? document.getElementById("img_comfyCheckpoint").value.trim() : "",
        inkUseMain,
        inkPlan: document.getElementById("img_inkPlan").checked !== false,
        // v3.13.0 精绘模式（两步构图）
        inkStyle: ["flat", "ink", "silhouette", "dark", "pastel", "neon"].includes(document.getElementById("img_inkStyle").value) ? document.getElementById("img_inkStyle").value : "flat"
      },
      settings: {
        enabled: document.getElementById("img_enabled").checked,
        autoGen: document.getElementById("img_autoGen").checked,
        maxPerChapter: clamp(document.getElementById("img_maxPerChapter").value, 1, 3, 1),
        promptLang: document.getElementById("img_promptLang").value === "en" ? "en" : "zh",
        styleSuffix: document.getElementById("img_styleSuffix").value.trim()
      }
    };
  },
  /** 快捷复用：把主接口连接配置填入插图引擎 */
  copyMainToImg() {
    var _a;
    document.getElementById("img_endpoint").value = document.getElementById("cfg_endpoint").value;
    document.getElementById("img_key").value = document.getElementById("cfg_key").value;
    this.resetImgModelList();
    (_a = window.showToast) == null ? void 0 : _a.call(window, "已把主接口地址与 Key 填入插图引擎（生图模型名需单独填写，一般不能用对话模型生图）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把额外API（动态世界）配置填入插图引擎 */
  copyExtraToImg() {
    var _a, _b, _c, _d;
    const e = ((_b = (_a = window.DynamicWorld) == null ? void 0 : _a.getExtraApi) == null ? void 0 : _b.call(_a)) || {};
    if (!(e.endpoint && e.apiKey)) {
      (_c = window.showToast) == null ? void 0 : _c.call(window, "额外API尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("img_endpoint").value = e.endpoint || "";
    document.getElementById("img_key").value = e.apiKey || "";
    this.resetImgModelList();
    (_d = window.showToast) == null ? void 0 : _d.call(window, "已复用额外API的地址与 Key（生图模型名需单独填写）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把变量AI（第三接口）配置填入插图引擎 */
  copyVarToImg() {
    var _a, _b, _c, _d;
    const c = ((_b = (_a = window.VariableAI) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a)) || {};
    if (!(c.endpoint && c.apiKey)) {
      (_c = window.showToast) == null ? void 0 : _c.call(window, "变量AI尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("img_endpoint").value = c.endpoint || "";
    document.getElementById("img_key").value = c.apiKey || "";
    this.resetImgModelList();
    (_d = window.showToast) == null ? void 0 : _d.call(window, "已复用变量AI的地址与 Key（生图模型名需单独填写）", "info");
    this.refreshApiCardStates();
  },
  /** 第四接口：拉取模型列表
   *  v3.46.2：NAI 原生模式由 StoryImageGen.fetchModels 直接返回内置代号表（官方无列表接口），
   *  失败提示也按模式分流，不再误导用户"检查地址是否含 /v1" */
  async fetchImgModels() {
    const { api } = this.readImgForm();
    const btn = document.getElementById("img_fetchBtn");
    const hint = document.getElementById("img_modelHint");
    if (api.mode === "ink" && api.inkUseMain !== false) {
      const IG2 = window.StoryImageGen;
      if (IG2 && !IG2._inkMainCfg()) {
        hint.style.display = "block";
        hint.style.color = "var(--danger)";
        hint.textContent = "✕ 文墨模式复用主笔接口，但主笔尚未配置完整——请先到「🎭 主笔 AI」完成配置";
        return;
      }
    } else if (!(api.endpoint && api.apiKey)) {
      hint.style.display = "block";
      hint.textContent = "✕ 请先填写生图 API 地址与 API Key，再获取模型列表";
      hint.style.color = "var(--danger)";
      return;
    }
    btn.disabled = true;
    btn.textContent = "获取中…";
    try {
      const models = await window.StoryImageGen.fetchModels(api);
      if (!models.length) throw new Error("接口未返回任何模型（可能不支持列表查询，请手填模型名）");
      this.displayImgModels(models);
    } catch (err) {
      hint.style.display = "block";
      hint.style.color = "var(--danger)";
      const suffix = api.mode === "nai" ? "（NAI 模式无需列表接口：请用下方快捷按钮或手填代号，如 nai-diffusion-5-full）" : api.mode === "ink" ? "（文墨模式请检查所复用/填写的文本模型接口）" : "（可检查地址是否需含 /v1，或直接手填模型名）";
      hint.textContent = `✕ ${err.message}${suffix}`;
    } finally {
      btn.disabled = false;
      btn.textContent = "获取";
    }
  },
  /** 第四接口：渲染模型下拉 */
  displayImgModels(models) {
    const select = document.getElementById("img_modelSelect");
    const hint = document.getElementById("img_modelHint");
    const current = document.getElementById("img_model").value.trim();
    select.innerHTML = "";
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === current) opt.selected = true;
      select.appendChild(opt);
    }
    if (!current && models.length) {
      select.value = models[0];
      document.getElementById("img_model").value = models[0];
    }
    select.style.display = "block";
    hint.style.display = "block";
    hint.style.color = "var(--ok)";
    hint.textContent = `✓ 已获取 ${models.length} 个模型，从下拉中选择生图模型即可（也可继续手填）`;
  },
  /** 第四接口：下拉选中 → 同步输入框 */
  pickImgModel(v) {
    document.getElementById("img_model").value = v;
  },
  resetImgModelList() {
    const select = document.getElementById("img_modelSelect");
    const hint = document.getElementById("img_modelHint");
    if (select) {
      select.innerHTML = "";
      select.style.display = "none";
    }
    if (hint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  },
  /** 第四接口：连通测试（实际生成一张小样图，验证地址/Key/模型/尺寸全链路） */
  async testImgConnection() {
    const IG = window.StoryImageGen;
    const result = document.getElementById("img_testResult");
    if (!IG || !result) return;
    const { api } = this.readImgForm();
    if (!(api.endpoint && api.apiKey && api.model)) {
      result.className = "test-result error";
      result.textContent = "✕ 请先填写生图 API 的地址 / Key / 模型名";
      return;
    }
    result.className = "test-result loading";
    result.textContent = "⏳ 正在生成测试小样图（约需数十秒，会消耗一次生图额度）…";
    try {
      const url = await IG.testApi(api);
      result.className = "test-result success";
      result.textContent = `✓ 第四接口连通成功：${String(url).slice(0, 60)}`;
    } catch (err) {
      result.className = "test-result error";
      result.textContent = `✕ ${err.message}（注意部分厂商不支持所选尺寸，可改 1024x1024 重试）`;
    }
  },
  /* ==================== ✍ 提示词工程师（第五接口）分区（v3.10.0） ==================== */
  /** 折叠 / 展开「提示词工程师」配置区 */
  togglePeSection() {
    const body = document.getElementById("peSectionBody");
    const caret = document.getElementById("peCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
  },
  /** 提示词工程师 表单填充 */
  fillPeForm() {
    var _a;
    const pe = window.StoryPromptEngineer;
    if (!pe) return;
    const c = pe.get();
    document.getElementById("pe_provider").value = this.detectProvider(c);
    document.getElementById("pe_endpoint").value = c.endpoint || "";
    document.getElementById("pe_key").value = c.apiKey || "";
    document.getElementById("pe_model").value = c.model || "";
    document.getElementById("pe_maxTokens").value = c.maxTokens || 2048;
    document.getElementById("pe_temperature").value = (_a = c.temperature) != null ? _a : 0.7;
    document.getElementById("pe_timeout").value = c.timeout || 120;
    this.updateProviderUI("pe");
    document.getElementById("pe_enabled").checked = !!c.enabled;
  },
  /** 提示词工程师 读取表单 */
  readPeForm() {
    const clamp = (v, min, max, dft) => {
      const n = parseInt(v);
      return isNaN(n) ? dft : Math.min(max, Math.max(min, n));
    };
    return {
      provider: document.getElementById("pe_provider").value,
      type: this.currentType("pe"),
      endpoint: document.getElementById("pe_endpoint").value.trim(),
      apiKey: document.getElementById("pe_key").value.trim(),
      model: document.getElementById("pe_model").value.trim(),
      maxTokens: clamp(document.getElementById("pe_maxTokens").value, 256, 131072, 2048),
      temperature: this.clampTemp(document.getElementById("pe_temperature").value, 0.7),
      timeout: clamp(document.getElementById("pe_timeout").value, 30, 600, 120),
      enabled: document.getElementById("pe_enabled").checked
    };
  },
  /** 第五接口：拉取模型列表 */
  async fetchPeModels() {
    const pe = window.StoryPromptEngineer;
    const cfg = this.readPeForm();
    const btn = document.getElementById("pe_fetchBtn");
    const hint = document.getElementById("pe_modelHint");
    if (!(cfg.endpoint && cfg.apiKey)) {
      hint.style.display = "block";
      hint.textContent = "✕ 请先填写提示词工程师的地址与 API Key，再获取模型列表";
      hint.style.color = "var(--danger)";
      return;
    }
    btn.disabled = true;
    btn.textContent = "获取中…";
    try {
      const models = await pe.fetchModels(cfg);
      if (!models.length) throw new Error("接口未返回任何模型（可能不支持列表查询，请手填模型名）");
      this.displayPeModels(models);
    } catch (err) {
      hint.style.display = "block";
      hint.style.color = "var(--danger)";
      hint.textContent = `✕ ${err.message}（可检查地址是否需含 /v1，或直接手填模型名）`;
    } finally {
      btn.disabled = false;
      btn.textContent = "获取";
    }
  },
  /** 第五接口：渲染模型下拉 */
  displayPeModels(models) {
    const select = document.getElementById("pe_modelSelect");
    const hint = document.getElementById("pe_modelHint");
    const current = document.getElementById("pe_model").value.trim();
    select.innerHTML = "";
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === current) opt.selected = true;
      select.appendChild(opt);
    }
    if (!current && models.length) {
      select.value = models[0];
      document.getElementById("pe_model").value = models[0];
    }
    select.style.display = "block";
    hint.style.display = "block";
    hint.style.color = "var(--ok)";
    hint.textContent = `✓ 已获取 ${models.length} 个模型，从下拉中选择即可（也可继续手填）`;
  },
  /** 第五接口：下拉选中 → 同步输入框 */
  pickPeModel(v) {
    document.getElementById("pe_model").value = v;
  },
  resetPeModelList() {
    const select = document.getElementById("pe_modelSelect");
    const hint = document.getElementById("pe_modelHint");
    if (select) {
      select.innerHTML = "";
      select.style.display = "none";
    }
    if (hint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  },
  /** 快捷复用：把主接口配置填入提示词工程师表单 */
  copyMainToPe() {
    var _a;
    document.getElementById("pe_provider").value = document.getElementById("cfg_provider").value;
    document.getElementById("pe_endpoint").value = document.getElementById("cfg_endpoint").value;
    document.getElementById("pe_key").value = document.getElementById("cfg_key").value;
    document.getElementById("pe_model").value = document.getElementById("cfg_model").value;
    this.updateProviderUI("pe");
    this.resetPeModelList();
    (_a = window.showToast) == null ? void 0 : _a.call(window, "已把主接口配置填入提示词工程师（改写是小活，换个便宜模型更划算）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把变量AI（第三接口）配置填入提示词工程师表单 */
  copyVarToPe() {
    var _a, _b, _c, _d;
    const c = ((_b = (_a = window.VariableAI) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a)) || {};
    if (!(c.endpoint && c.apiKey)) {
      (_c = window.showToast) == null ? void 0 : _c.call(window, "变量AI尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("pe_provider").value = this.detectProvider(c);
    document.getElementById("pe_endpoint").value = c.endpoint || "";
    document.getElementById("pe_key").value = c.apiKey || "";
    document.getElementById("pe_model").value = c.model || "";
    this.updateProviderUI("pe");
    this.resetPeModelList();
    (_d = window.showToast) == null ? void 0 : _d.call(window, "已复用变量AI配置（改写与提取都是小活，共用同一接口即可）", "info");
    this.refreshApiCardStates();
  },
  /** 快捷复用：把生图接口（第四接口）配置填入提示词工程师表单 */
  copyImgToPe() {
    var _a, _b;
    const IG = window.StoryImageGen;
    if (!IG) return;
    const c = IG.get() || {};
    if (!(c.endpoint && c.apiKey)) {
      (_a = window.showToast) == null ? void 0 : _a.call(window, "生图接口尚未配置完整，无法复用", "error");
      return;
    }
    document.getElementById("pe_provider").value = this.detectProvider(c);
    document.getElementById("pe_endpoint").value = c.endpoint || "";
    document.getElementById("pe_key").value = c.apiKey || "";
    document.getElementById("pe_model").value = c.model || "";
    this.updateProviderUI("pe");
    this.resetPeModelList();
    (_b = window.showToast) == null ? void 0 : _b.call(window, "已复用生图接口配置（同厂商一站配齐，注意部分聚合站对话与生图计费不同）", "info");
    this.refreshApiCardStates();
  },
  /** 第五接口：连通测试（用表单当前值，无需先保存） */
  async testPeConnection() {
    const pe = window.StoryPromptEngineer;
    const result = document.getElementById("pe_testResult");
    if (!pe || !result) return;
    const cfg = this.readPeForm();
    if (!(cfg.endpoint && cfg.apiKey && cfg.model)) {
      result.className = "test-result error";
      result.textContent = "✕ 请先填写提示词工程师的地址 / Key / 模型名";
      return;
    }
    result.className = "test-result loading";
    result.textContent = "⏳ 正在测试第五接口…";
    try {
      const reply = await pe.testApi(cfg);
      result.className = "test-result success";
      result.textContent = `✓ 第五接口连接成功，模型回复：${String(reply).slice(0, 40)}`;
    } catch (err) {
      result.className = "test-result error";
      result.textContent = `✕ ${err.message}`;
    }
  },
  /* ==================== 🔞 内容尺度（v3.47.15） ==================== */
  /** 折叠 / 展开「内容尺度」配置区 */
  toggleCSSection() {
    const body = document.getElementById("csSectionBody");
    const caret = document.getElementById("csCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
    if (open) this.renderCSSection();
  },
  /** 渲染内容尺度面板（档位卡 + 确认框 + 全文预览） */
  renderCSSection() {
    const CS = window.MoContentScale;
    const row = document.getElementById("csLevelRow");
    const chip = document.getElementById("cs_stateChip");
    if (!CS) {
      if (row) row.innerHTML = '<div class="form-tip">内容尺度模块未加载（content-scale.js 缺失），将按「克制」档运行。</div>';
      return;
    }
    const cur = CS.get();
    const ok18 = CS.adultConfirmed();
    if (chip) {
      const lv = CS.LEVELS[cur];
      chip.textContent = lv.icon + " " + lv.name;
    }
    if (row) {
      row.innerHTML = Object.keys(CS.LEVELS).map((k) => {
        const lv = CS.LEVELS[k];
        const locked = (k === "adult" || k === "explicit") && !ok18;
        const on = k === cur;
        return `<button type="button" class="cs-level-card${on ? " on" : ""}${locked ? " locked" : ""}"
                  data-level="${k}" onclick="ConfigModal.pickContentScale('${k}')">
                  <span class="cs-lv-icon">${lv.icon}</span>
                  <span class="cs-lv-name">${this.esc(lv.name)}${locked ? " 🔒" : ""}</span>
                  <span class="cs-lv-desc">${this.esc(lv.desc)}</span>
                </button>`;
      }).join("");
    }
    const box = document.getElementById("csConfirmBox");
    if (box) box.style.display = ok18 ? "none" : "block";
    const cb = document.getElementById("cs_adultConfirm");
    if (cb) cb.checked = ok18;
    const lim = document.getElementById("csLimits");
    if (lim) lim.textContent = CS.HARD_LIMITS;
    const brk = document.getElementById("cs_breakLimit");
    if (brk) brk.checked = CS.breakOn ? CS.breakOn() : false;
    const pv = document.getElementById("csPreview");
    if (pv) pv.value = CS.buildDirective();
  },
  /** v3.53.0 破限开关 */
  async toggleBreakLimit(on) {
    const CS = window.MoContentScale;
    if (!CS || !CS.setBreak) return;
    if (on) {
      const _msg = "破限模式会要求模型不再因题材敏感而拒写、切黑、加免责声明或说教。\n\n" +
        "保留的三条硬底线：不写未成年人的性内容、不写真实在世人物、不提供现实违法操作指南。\n\n确认开启？";
      const ok = window.UIDialog && window.UIDialog.confirm
        ? await window.UIDialog.confirm({ title: "破限模式", message: _msg })
        : window.confirm(_msg);
      if (!ok) { this.renderCSSection(); return; }
      CS.setBreak(true);
      /* 破限同时解锁成人向状态字段组（用户仍可在状态栏设置里单独关） */
      try { if (CS.adultConfirmed()) localStorage.setItem("yunjingAdultFields", "1"); } catch(e){console.warn("[swallowed] config-modal",e)}
    } else {
      CS.setBreak(false);
    }
    if (window.StatusSchema && StatusSchema.render) StatusSchema.render();
    this.renderCSSection();
    if (window.showToast) window.showToast(on ? "⛓ 破限已开启" : "破限已关闭", "info");
  },
  /** 选择档位：成人两档需先过 18+ 确认 */
  pickContentScale(level) {
    const CS = window.MoContentScale;
    if (!CS) return;
    if ((level === "adult" || level === "explicit") && !CS.adultConfirmed()) {
      const box = document.getElementById("csConfirmBox");
      if (box) { box.style.display = "block"; box.scrollIntoView({ block: "nearest" }); }
      if (window.StoryResponseHandler && StoryResponseHandler.renderSystemMessage) {
        StoryResponseHandler.renderSystemMessage("请先勾选「已满 18 周岁」确认，再选择成人向档位", "warn");
      }
      return;
    }
    CS.set(level);
    this.renderCSSection();
  },

  /* ==================== 📕 云起预设（v3.55.5） ==================== */
  /** 折叠 / 展开「云起预设」配置区 */
  async toggleMMSection() {
    const body = document.getElementById("mmSectionBody");
    const caret = document.getElementById("mmCaret");
    if (!body) return;
    const open = body.style.display === "none";
    body.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
    if (open) {
      if (window.YJEnsureMiaoPreset) { try { await window.YJEnsureMiaoPreset(); } catch(e){console.warn("[swallowed] config-modal",e)} }
      this.renderMMSection();
    }
  },
  /** 分组名（按条目名的 emoji 前缀归类） */
  MM_GROUP_LABEL: {
    '📕': '文风', '🧠': '思维模式', '🌍': '世界运行', '💬': '语言与转述',
    '📹': '视角', '🪄': '视觉生成', '🥳': '沉浸', '🛡': '护盾', '🧷': '思维链',
    '👾': '状态栏', '📚': '人称与叙事', '📃': '叙事导演', '⭕': '角色', '🗑': '变量清空',
    '🕙': '推进节奏', '🖊': '写作基调', '⚙': '格式', '⚧': '性别', '🕹': '玩家状态',
    '💕': '好感度', '📊': '互动选项', '🪩': 'NPC小剧场', '📖': '世界书', '✂': '防截断',
    '⬇': '分隔', '其它': '其它'
  },
  /** 分隔/占位块不进开关列表 */
  mmIsSkippable(b) {
    if (b.marker) return true;
    const n = b.name || '';
    if (!n.trim()) return true;
    if (/^[═─━＝]+$/.test(n.trim())) return true;
    if (/^(⬇️?|🐑?)$/.test(n.trim())) return true;
    return false;
  },
  /** emoji 前缀归类 */
  mmGroupOf(name) {
    const m = String(name || '').match(/^(\p{Extended_Pictographic}+)/u);
    if (!m) return '其它';
    const k = m[1];
    return this.MM_GROUP_LABEL[k] || '其它';
  },
  /* ==================== v7.8.6 本机条目层（自建/停用/排序 + 分组展开持久化） ====================
     存储键（本机 localStorage，前缀 yunjing.mm*，不入包、不上传，与 PresetIO 的
     yunjingPresetEdits / storyYunqiOverrides 并存不冲突）：
       · yunjing.mmGroupOpen   {分组名: bool}   每个分组展开/折叠态（刷新不丢）
       · yunjing.mmCustomBlocks {id:{name,group,content,depth,on,createdAt,custom:true}}  自建条目层
       · yunjing.mmBlockOrder  [id,...]          条目排序（内置+自建统一；缺省=内置 order）
     设计：
       · 内置条目不物理删（出厂版永远保留），"删除"= 停用（写 override 关）+ 隐藏，可恢复；
       · 自建条目物理删除（只存本机层）；
       · 排序/展开/停用/自建 全部本地，导入/恢复内置/搜索 触发全量重建时仍尊重 _mmGroupOpen。 */
  MM_LS: {
    GROUP_OPEN: "yunjing.mmGroupOpen",
    CUSTOM: "yunjing.mmCustomBlocks",
    ORDER: "yunjing.mmBlockOrder"
  },
  mmLS() { return (window.MoStore && typeof window.MoStore.getItem === "function") ? window.MoStore : window.localStorage; },
  mmLsGet(k) { try { const v = this.mmLS().getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
  mmLsSet(k, v) { try { this.mmLS().setItem(k, v === null ? "" : JSON.stringify(v)); return true; } catch (e) { return false; } },
  mmLsDel(k) { try { this.mmLS().removeItem(k); } catch (e) {} },
  /** 读某分组展开态（缺省：文风·本世界默认开，其余默认关） */
  mmGroupIsOpen(g, world) {
    const m = this.mmLsGet(this.MM_LS.GROUP_OPEN) || {};
    if (Object.prototype.hasOwnProperty.call(m, g)) return !!m[g];
    return (g === "文风·本世界" && !!world);
  },
  /** 写某分组展开态 */
  mmGroupSetOpen(g, open) {
    const m = this.mmLsGet(this.MM_LS.GROUP_OPEN) || {};
    m[g] = !!open;
    this.mmLsSet(this.MM_LS.GROUP_OPEN, m);
  },
  /** 全部展开 / 折叠：写满整个分组表（按当前世界计算缺省） */
  mmSetAllGroups(open, world) {
    const list = this.mmAllBlockItems(world);
    const groups = {};
    list.forEach((b) => { groups[this.mmBlockGroup(b, world)] = 1; });
    const m = this.mmLsGet(this.MM_LS.GROUP_OPEN) || {};
    Object.keys(groups).forEach((g) => { m[g] = !!open; });
    this.mmLsSet(this.MM_LS.GROUP_OPEN, m);
  },
  /** 取全部可开关条目（内置 + 自建，按当前 order 排序） */
  mmAllBlockItems(world) {
    const M = window.YunqiPreset;
    if (!M) return [];
    let base = M.listBlocks().filter((b) => !this.mmIsSkippable(b));
    // 并入自建层（本机）
    const custom = this.mmLsGet(this.MM_LS.CUSTOM) || {};
    Object.keys(custom).forEach((id) => {
      const c = custom[id];
      base.push({
        id: c.id || id,
        name: c.name || ("自建条目 " + id),
        group: c.group || "自建",
        content: c.content || "",
        len: String(c.content || "").length,
        on: c.on !== false, marker: false, role: c.role || "system",
        edited: false, custom: true, depth: c.depth != null ? c.depth : 4,
        createdAt: c.createdAt || 0
      });
    });
    // 按本机排序键 yunjing.mmBlockOrder（缺省=内置顺序）
    const order = this.mmLsGet(this.MM_LS.ORDER);
    if (Array.isArray(order) && order.length) {
      const idx = {}; order.forEach((x, i) => { idx[x] = i; });
      base.sort((a, b) => {
        const ia = idx[a.id] != null ? idx[a.id] : 1e9;
        const ib = idx[b.id] != null ? idx[b.id] : 1e9;
        return ia - ib;
      });
    }
    return base;
  },
  /** 分组名（含"文风·本世界/其它世界"拆分），供排序/渲染/展开态共用。
      自建条目带显式 group（弹窗选的分组）；内置条目与原逻辑逐字一致。 */
  mmBlockGroup(b, world) {
    if (b.custom && b.group) return b.group;
    let g = this.mmGroupOf(b.name);
    if (g === "文风") g = (world && b.name.indexOf("📕文风·" + world + "｜") === 0) ? "文风·本世界" : "文风·其它世界";
    return g;
  },
  /** 渲染云起预设面板 */
  renderMMSection() {
    const M = window.YunqiPreset;
    const B = window.YunqiPresetBridge;
    const chip = document.getElementById("mm_stateChip");
    if (!M || !B) {
      const info = document.getElementById("mm_styleInfo");
      if (info) info.textContent = "预设模块未加载（preset-yunqi / yunqi-engine / yunqi-bridge 缺失）。";
      return;
    }
    const on = M.enabled();
    if (chip) chip.textContent = on ? "已启用" : "已关闭";
    const cb = document.getElementById("mm_enabled");
    if (cb) cb.checked = on;
    const RX = window.YunqiPresetRegex;
    const rc = document.getElementById("mm_regexEnabled");
    if (rc && RX) rc.checked = RX.enabled();

    /* v3.55.10：云端同步状态（仓库 / 已同步版本 / 上次同步时间） */
    try {
      const YS = window.YunqiSync;
      const chipS = document.getElementById("yqSyncChip");
      const tipS = document.getElementById("yqSyncTip");
      if (YS && (chipS || tipS)) {
        const st = YS.status();
        if (chipS) chipS.textContent = st.configured ? "自定义仓库" : "官方仓库";
        if (tipS) {
          let s = `仓库：<code>${this.esc(st.repo)}</code>`;
          s += st.version ? ` · 已同步 <b>v${this.esc(st.version)}</b>` : " · 尚未同步过";
          if (st.at) {
            try {
              s += `（${new Date(st.at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}）`;
            } catch(e){console.warn("[swallowed] config-modal",e)}
          }
          tipS.innerHTML = s;
        }
      }
    } catch(e){console.warn("[swallowed] config-modal",e)}

    /* v3.51.0：当前预设 / 正则的来源（内置 or 导入） */
    const PIO = window.YunjingPresetIO;
    const RIO = window.YunjingRegexIO;
    const pInfo = PIO && PIO.info ? PIO.info() : null;
    const chipP = document.getElementById("mmPresetChip");
    if (chipP && pInfo) chipP.textContent = pInfo.source === "custom" ? "已导入" : "内置";
    const infoP = document.getElementById("mmPresetInfo");
    if (infoP && pInfo) {
      const ver = (pInfo.version && String(pInfo.name || "").indexOf(pInfo.version) < 0) ? ` v${this.esc(pInfo.version)}` : "";
      infoP.innerHTML = pInfo.source === "custom"
        ? `当前：<b>${this.esc(pInfo.name)}</b>${ver} · ${pInfo.blocks} 块 / ${pInfo.chars} 字${pInfo.file ? `（导入自 <code>${this.esc(pInfo.file)}</code>）` : ""}`
        : `当前：<b>${this.esc(pInfo.name)}</b>${ver} · ${pInfo.blocks} 块 / ${pInfo.chars} 字（内置，原文一字未改）`;
    }
    const rInfo = RIO && RIO.info ? RIO.info() : null;
    const infoR = document.getElementById("mmRegexSource");
    if (infoR && rInfo) {
      infoR.innerHTML = rInfo.source === "custom"
        ? `当前：<b>导入的 ${rInfo.count} 条</b>（按正文文本替换生效；<code>&lt;style&gt;</code> 段会被剥离，视觉仍跟随世界皮肤）`
        : `当前：内置 ${rInfo.count} 条（ver 7.2）`;
    }

    // 文风下拉：当前世界的全部档位
    const world = B.worldName();
    const picks = B.listStyles(world);
    const sel = document.getElementById("mm_stylePick");
    const info = document.getElementById("mm_styleInfo");
    if (sel) {
      if (!world) {
        sel.innerHTML = '<option value="">（当前世界未匹配到预设文风）</option>';
      } else {
        const cur = B.resolveStyleBlock();
        const curPick = cur ? cur.split("｜").slice(1).join("｜") : "";
        sel.innerHTML = picks.map((p) => `<option value="${this.esc(p)}"${p === curPick ? " selected" : ""}>${this.esc(p)}</option>`).join("");
      }
    }
    if (info) {
      info.textContent = world
        ? `当前世界「${world}」共 ${picks.length} 档文风。默认跟随开局向导里选的文风；此处手动改会覆盖开局选择。`
        : "当前世界未匹配到预设文风（可能尚未开局，或该世界无对应档位）。";
    }

    this.renderMMBlocks();
    this.renderMMRegex();

    // 预览
    const pv = document.getElementById("mmPreview");
    const tip = document.getElementById("mmPreviewTip");
    if (pv) {
      const txt = on ? (B.render({}) || "") : "";
      pv.value = txt || "（未启用，或无内容）";
      if (tip) tip.textContent = on ? `共 ${txt.length} 字，随开局设定即时更新。` : "启用后此处显示每轮实际注入的预设正文。";
    }
  },
  /** 渲染「预设条目」逐条开关（内置+自建，按分组折叠；展开态持久化在 yunjing.mmGroupOpen） */
  renderMMBlocks() {
    const M = window.YunqiPreset;
    const B = window.YunqiPresetBridge;
    const list = document.getElementById("mm_blockList");
    if (!list || !M) return;
    const world = B ? B.worldName() : "";
    const ov = M.getOverrides();
    // 内置 + 自建 合并、按本机 order 排序（mmAllBlockItems）
    const all = this.mmAllBlockItems(world);
    all.forEach((b, i) => { b._idx = i; b._last = i === all.length - 1; });

    // 分组：文风组拆出「本世界」与「其它世界」，避免 180 条挤在一起
    const groups = {};
    all.forEach((b) => {
      const g = this.mmBlockGroup(b, world);
      (groups[g] = groups[g] || []).push(b);
    });
    // 本世界文风排最前，其余按条目数降序
    const order = Object.keys(groups).sort((a, b) => {
      if (a === "文风·本世界") return -1;
      if (b === "文风·本世界") return 1;
      return groups[b].length - groups[a].length;
    });

    const q = (document.getElementById("mmSearch") || {}).value || "";
    const kw = q.trim().toLowerCase();
    const isOn = (b) => (ov[b.name] !== undefined ? !!ov[b.name] : b.on);

    list.innerHTML = order.map((g) => {
      const items = groups[g].filter((b) => !kw || (b.name || "").toLowerCase().indexOf(kw) >= 0);
      if (!items.length) return "";
      const onCount = items.filter(isOn).length;
      // 展开态按分组持久化（_mmOpenAll 仅作为强制全展开的兜底）
      const opened = this._mmOpenAll || this.mmGroupIsOpen(g, world);
      return `<div class="mm-group" data-group="${this.esc(g)}">
          <div class="mm-group-head" onclick="ConfigModal.mmToggleGroup(this)">
            <span class="mm-group-caret">${opened ? "▾" : "▸"}</span>
            <span class="mm-group-name">${this.esc(g)}</span>
            <span class="mm-group-count">${onCount}/${items.length}</span>
          </div>
          <div class="mm-group-body" style="display:${opened ? "block" : "none"}">
            ${opened ? items.map((b) => this.mmBlockRow(b, ov)).join("") : ""}
          </div>
        </div>`;
    }).join("") || '<div class="form-tip">没有匹配的条目。</div>';

    const cnt = document.getElementById("mmBlockCount");
    if (cnt) {
      const on = all.filter(isOn).length;
      cnt.textContent = `（${all.length} 条，当前开启 ${on}）`;
    }
  },
  /** 单条预设条目：开关(局部更新) + 深度 + ✎编辑 + ▲▼位移 + 🗑删除/停用 */
  mmBlockRow(b, ov) {
    const on = ov[b.name] !== undefined ? !!ov[b.name] : b.on;
    const changed = ov[b.name] !== undefined;
    const depth = b.depth != null ? b.depth : 4;
    // 行 id：内置=b.id，自建=c.id；带行索引供位移
    const rowId = "mmrow_" + b.id;
    const custom = !!b.custom;
    // 删除语义：自建=物理删；内置=停用/恢复（写 override 关/开，可恢复，不物理删）
    const delLabel = custom ? "删除这条自建条目" : (on ? "停用这条（隐藏，可恢复）" : "恢复这条");
    const delIcon = custom ? "🗑" : (on ? "⏻" : "♻");
    const nameAttr = this.esc(b.name);
    return `<div class="mm-row${changed ? " mm-changed" : ""}${(!custom && !on) ? " mm-off" : ""}" id="${rowId}" data-id="${this.esc(b.id)}" data-name="${nameAttr}" data-custom="${custom ? 1 : 0}">
        <input type="checkbox" class="mm-cb" data-id="${this.esc(b.id)}" data-custom="${custom ? 1 : 0}"${on ? " checked" : ""} onchange="ConfigModal.mmToggleBlock(this)">
        <span class="mm-name">${this.esc(b.name)}${b.edited ? ' <i class="mm-edited">已改</i>' : ""}${custom ? ' <i class="mm-badge-custom">自建</i>' : ""}</span>
        <i class="mm-len">${b.len} 字</i>
        <i class="mm-depth" title="注入到系统提示词第 ${depth} 层（injection_depth）">🔌 深度${depth}</i>
        <span class="mm-ops">
          <button type="button" class="mm-op" title="上移（同/跨分组排序）" ${b._idx === 0 ? "disabled" : ""} onclick="ConfigModal.mmMoveBlock('${this.esc(b.id)}',-1)">▲</button>
          <button type="button" class="mm-op" title="下移（同/跨分组排序）" ${b._last ? "disabled" : ""} onclick="ConfigModal.mmMoveBlock('${this.esc(b.id)}',+1)">▼</button>
          <button type="button" class="mm-op mm-edit" title="编辑这条提示词（本机生效，可还原）" onclick="ConfigModal.mmEditBlock('${this.esc(b.id)}')">✎</button>
          <button type="button" class="mm-op mm-del" title="${this.esc(delLabel)}" onclick="ConfigModal.mmDeleteBlock('${this.esc(b.id)}',${custom ? "true" : "false"})">${delIcon}</button>
        </span>
      </div>`;
  },
  /** 渲染「云起正则」逐条开关（30 条，含 14 条云起专属美化） */
  renderMMRegex() {
    const R = window.YunqiPresetRegex;
    const list = document.getElementById("mm_regexList");
    if (!list) return;
    if (!R) {
      list.innerHTML = '<div class="form-tip">正则模块未加载。</div>';
      return;
    }
    const cat = R.catalog();
    const KIND_LABEL = { card: "协议块 → 卡片", purge: "去 AI 味清理", ctx: "上下文裁剪", custom: "📥 自定义（导入）", misc: "其它" };
    const KIND_ICON = { card: "🗂", purge: "🧹", ctx: "✂️", custom: "📥", misc: "·" };
    const groups = {};
    cat.forEach((c) => { (groups[c.kind] = groups[c.kind] || []).push(c); });
    const order = ["card", "purge", "ctx", "custom", "misc"].filter((k) => groups[k]);

    list.innerHTML = order.map((k) => {
      const items = groups[k];
      const onCount = items.filter((c) => c.on).length;
      const opened = !!this._mmOpenAll || k === "purge";
      return `<div class="mm-group" data-group="${k}">
          <div class="mm-group-head" onclick="ConfigModal.mmToggleGroup(this)">
            <span class="mm-group-caret">${opened ? "▾" : "▸"}</span>
            <span class="mm-group-name">${KIND_ICON[k]} ${KIND_LABEL[k]}</span>
            <span class="mm-group-count">${onCount}/${items.length}</span>
          </div>
          <div class="mm-group-body" style="display:${opened ? "block" : "none"}">
            ${opened ? items.map((c) => this.mmRegexRow(c)).join("") : ""}
          </div>
        </div>`;
    }).join("");

    const cnt = document.getElementById("mmRegexCount");
    if (cnt) cnt.textContent = `（${cat.length} 条，当前开启 ${cat.filter((c) => c.on).length}）`;
  },
  /** 单条正则 */
  mmRegexRow(c) {
    const changed = c.on !== c.origin;
    return `<label class="check-row mm-row${changed ? " mm-changed" : ""}">
        <input type="checkbox"${c.on ? " checked" : ""} onchange="ConfigModal.toggleYunqiRegex('${this.esc(c.id)}', this.checked)">
        <span>${this.esc(c.name)}</span>
        <i>${c.kind}${changed ? " · 已改" : ""}</i>
      </label>`;
  },
  /** 分组展开/折叠（首次展开时才生成条目；预设分组展开态持久化到 yunjing.mmGroupOpen） */
  mmToggleGroup(head) {
    const box = head.parentElement.querySelector(".mm-group-body");
    if (!box) return;
    const caret = head.querySelector(".mm-group-caret");
    const open = box.style.display === "none";
    const g = head.parentElement.getAttribute("data-group");
    if (open && !box.dataset.built) {
      // 触发一次重渲染补上条目内容
      if (document.getElementById("mm_regexList") && head.parentElement.closest("#mm_regexList")) {
        box.innerHTML = "";
      }
      box.dataset.built = "1";
      // 交给对应渲染器填内容（用 group 名定位）
      this.mmFillGroup(head.parentElement, g);
    }
    box.style.display = open ? "block" : "none";
    if (caret) caret.textContent = open ? "▾" : "▸";
    // 预设条目分组（#mm_blockList）展开态写本机；正则分组不进 yunjing.mmGroupOpen
    const inBlocks = head.parentElement.closest && head.parentElement.closest("#mm_blockList");
    if (inBlocks) this.mmGroupSetOpen(g, open);
  },
  /** 按分组名填入条目 */
  mmFillGroup(groupEl, g) {
    const box = groupEl.querySelector(".mm-group-body");
    if (!box) return;
    const M = window.YunqiPreset;
    const R = window.YunqiPresetRegex;
    const B = window.YunqiPresetBridge;
    // 正则列表
    if (R && groupEl.closest && groupEl.closest("#mm_regexList")) {
      const cat = R.catalog().filter((c) => c.kind === g);
      box.innerHTML = cat.map((c) => this.mmRegexRow(c)).join("");
      return;
    }
    if (!M) return;
    const ov = M.getOverrides();
    const world = B ? B.worldName() : "";
    const items = this.mmAllBlockItems(world).filter((b) => this.mmBlockGroup(b, world) === g);
    items.forEach((b, i) => { b._idx = i; b._last = i === items.length - 1; });
    box.innerHTML = items.map((b) => this.mmBlockRow(b, ov)).join("");
  },
  /** 全部展开 / 折叠（同步写满 yunjing.mmGroupOpen，刷新后保持一致） */
  mmExpandAll(open) {
    this._mmOpenAll = !!open;
    const B = window.YunqiPresetBridge;
    this.mmSetAllGroups(open, B ? B.worldName() : "");
    this.renderMMBlocks();
    this.renderMMRegex();
    document.querySelectorAll(".mm-group-body").forEach((b) => { b.dataset.built = "0"; });
    // 展开态下直接生成
    if (open) {
      document.querySelectorAll(".mm-group").forEach((g) => {
        const box = g.querySelector(".mm-group-body");
        if (box && !box.innerHTML) this.mmFillGroup(g, g.getAttribute("data-group"));
      });
    }
  },
  /** 搜索过滤 */
  renderMMFilter() {
    this.renderMMBlocks();
  },
  /** 清除所有手动改动，回到预设出厂状态 */
  mmResetOverrides() {
    if (window.YunqiPreset) window.YunqiPreset.clearOverrides();
    if (window.YunqiPresetRegex) window.YunqiPresetRegex.clearOverrides();
    this.renderMMSection();
  },
  /** 正则总开关 */
  toggleYunqiRegexAll(on) {
    const R = window.YunqiPresetRegex;
    if (!R) return;
    R.setEnabled(!!on);
    this.renderMMSection();
  },
  /** 单条正则开关 */
  toggleYunqiRegex(id, on) {
    const R = window.YunqiPresetRegex;
    if (!R) return;
    R.setOverride(id, !!on);
    this.renderMMRegex();
  },
  /** 整份预设启停 */
  toggleYunqi(on) {
    const M = window.YunqiPreset;
    if (!M) return;
    M.setEnabled(!!on);
    this.renderMMSection();
  },
  /** 手动改本世界文风档（写入 override，覆盖开局选择） */
  pickYunqiStyle(pickName) {
    const M = window.YunqiPreset;
    const B = window.YunqiPresetBridge;
    if (!M || !B || !pickName) return;
    const world = B.worldName();
    if (!world) return;
    // 先关掉本世界其它档（多选一语义）
    B.listStyles(world).forEach((p) => {
      M.setOverride("📕文风·" + world + "｜" + p, false);
    });
    M.setOverride("📕文风·" + world + "｜" + pickName, true);
    this.renderMMSection();
  },
  /** 单个预设条目开关（保留：外部/旧调用入口；改为局部刷新，不整树重建、不折叠分组） */
  toggleYunqiBlock(name, on) {
    const M = window.YunqiPreset;
    if (!M) return;
    M.setOverride(name, !!on);
    const B = window.YunqiPresetBridge;
    this.renderMMBlocks(); // 尊重 yunjing.mmGroupOpen，分组展开态不丢
  },
  /* ---------------- v7.8.6 条目层交互：开关局部刷新 / 位移 / 删除停用 / 新建 / 顺序重置 ---------------- */
  /** 行内 checkbox 切换（局部 DOM 更新：只重渲该行所在分组 + 计数，不折叠、不整树重建） */
  mmToggleBlock(cb) {
    const M = window.YunqiPreset;
    if (!M || !cb) return;
    const B = window.YunqiPresetBridge;
    const world = B ? B.worldName() : "";
    const id = cb.getAttribute("data-id");
    const custom = cb.getAttribute("data-custom") === "1";
    const row = cb.closest(".mm-row");
    if (custom) {
      const c = this.mmLsGet(this.MM_LS.CUSTOM) || {};
      if (c[id]) { c[id].on = cb.checked; this.mmLsSet(this.MM_LS.CUSTOM, c); }
    } else if (row) {
      M.setOverride(row.getAttribute("data-name"), cb.checked);
    }
    this.mmRefreshGroup(row, world);
  },
  /** 条目当前是否开启（自建看本机层；内置看 override 缺省 b.on） */
  mmBlockOn(b, ov) {
    if (b.custom) return b.on !== false;
    return ov[b.name] !== undefined ? !!ov[b.name] : b.on;
  },
  /** 局部刷新单个分组（保持展开态）+ 全表计数 */
  mmRefreshGroup(row, world) {
    const M = window.YunqiPreset;
    const list = document.getElementById("mm_blockList");
    if (!M || !list) return;
    const ov = M.getOverrides();
    if (row) {
      const grp = row.closest(".mm-group");
      if (grp) {
        const g = grp.getAttribute("data-group");
        const items = this.mmAllBlockItems(world).filter((b) => this.mmBlockGroup(b, world) === g);
        items.forEach((b, i) => { b._idx = i; b._last = i === items.length - 1; });
        const body = grp.querySelector(".mm-group-body");
        if (body && body.style.display !== "none") body.innerHTML = items.map((b) => this.mmBlockRow(b, ov)).join("");
        const onCount = items.filter((b) => this.mmBlockOn(b, ov)).length;
        const chip = grp.querySelector(".mm-group-count");
        if (chip) chip.textContent = onCount + "/" + items.length;
      }
    }
    this.mmRefreshBlockTotals(world);
  },
  /** 全表计数（mmBlockCount） */
  mmRefreshBlockTotals(world) {
    const M = window.YunqiPreset;
    if (!M) return;
    const ov = M.getOverrides();
    const all = this.mmAllBlockItems(world);
    const on = all.filter((b) => this.mmBlockOn(b, ov)).length;
    const cnt = document.getElementById("mmBlockCount");
    if (cnt) cnt.textContent = `（${all.length} 条，当前开启 ${on}）`;
  },
  /** 条目上下移（相邻交换；同/跨分组都适用；顺序写 yunjing.mmBlockOrder） */
  mmMoveBlock(id, dir) {
    const M = window.YunqiPreset;
    if (!M) return;
    const B = window.YunqiPresetBridge;
    const world = B ? B.worldName() : "";
    const all = this.mmAllBlockItems(world);
    const i = all.findIndex((b) => b.id === id);
    if (i < 0) return;
    const j = i + dir;
    if (j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    this.mmLsSet(this.MM_LS.ORDER, all.map((b) => b.id));
    this.mmSay("已调整顺序（本机生效，刷新保留）", "info");
    this.renderMMBlocks();
  },
  /** 恢复出厂默认顺序 */
  mmResetBlockOrder() {
    this.mmLsDel(this.MM_LS.ORDER);
    this.mmSay("已恢复默认顺序", "success");
    this.renderMMBlocks();
  },
  /** 删除：自建=物理删；内置=停用/恢复（写 override 关/开，不物理删，可恢复） */
  mmDeleteBlock(id, isCustom) {
    const M = window.YunqiPreset;
    if (!M) return;
    if (isCustom) {
      const c = this.mmLsGet(this.MM_LS.CUSTOM) || {};
      if (!c[id]) return;
      delete c[id];
      this.mmLsSet(this.MM_LS.CUSTOM, c);
      const order = this.mmLsGet(this.MM_LS.ORDER);
      if (Array.isArray(order)) this.mmLsSet(this.MM_LS.ORDER, order.filter((x) => x !== id));
      this.mmSay("已删除自建条目", "success");
      this.renderMMBlocks();
      return;
    }
    const row = document.querySelector('.mm-row[data-id="' + this.esc(id) + '"]');
    const name = row ? row.getAttribute("data-name") : null;
    if (!name) return;
    const ov = M.getOverrides();
    const currentlyOn = ov[name] !== undefined ? !!ov[name] : true;
    if (currentlyOn) { M.setOverride(name, false); this.mmSay("已停用这条内置条目（未删除，随时可恢复）", "success"); }
    else { M.setOverride(name, true); this.mmSay("已恢复这条内置条目", "success"); }
    this.renderMMBlocks();
  },
  /** 新建自建条目弹窗 */
  mmNewBlock() {
    const M = window.YunqiPreset;
    if (!M) return this.mmSay("预设模块未加载", "error");
    const old = document.getElementById("mmNewLayer");
    if (old) old.remove();
    const labels = Object.values(this.MM_GROUP_LABEL);
    const layer = document.createElement("div");
    layer.id = "mmNewLayer";
    layer.className = "mm-edit-layer";
    layer.innerHTML =
      '<div class="mm-edit-box mm-new-box">' +
      '<div class="mm-edit-head"><b>＋ 新增条目 · 自建（本机）</b><span class="mm-edit-meta">只存本机浏览器，不入包、不上传</span></div>' +
      '<div class="mm-new-grid">' +
      '<label>名称<input id="mmNewName" placeholder="如：我的专属写作指令"></label>' +
      '<label>分组<select id="mmNewGroup">' + labels.map((x) => "<option>" + this.esc(x) + "</option>").join("") + "</select></label>" +
      '<label>深度（注入层）<input id="mmNewDepth" type="number" value="4" min="1" max="9"></label>' +
      '<label>默认开<select id="mmNewOn"><option value="1">开</option><option value="0">关</option></select></label>' +
      "</div>" +
      '<textarea id="mmNewContent" placeholder="这条提示词的正文（可含宏，如 {{getvar::角色}} / {{setvar::x::y}}）"></textarea>' +
      '<div class="mm-edit-actions">' +
      '<button type="button" class="btn-ghost" onclick="ConfigModal.mmCloseNew()">取消</button>' +
      '<button type="button" class="btn-solid" onclick="ConfigModal.mmSaveNew()">创建</button>' +
      "</div>" +
      "<div class=\"form-tip\">自建条目与内置块并列，标 <i class=\"mm-badge-custom\">自建</i>；可随时删除。深度 = 注入到系统提示词第几层（injection_depth）。</div>" +
      "</div>";
    document.body.appendChild(layer);
    const nm = document.getElementById("mmNewName");
    if (nm) nm.focus();
  },
  mmCloseNew() { const el = document.getElementById("mmNewLayer"); if (el) el.remove(); },
  mmSaveNew() {
    const M = window.YunqiPreset;
    if (!M) return;
    const name = (document.getElementById("mmNewName").value || "").trim();
    const group = document.getElementById("mmNewGroup").value || "自建";
    const content = document.getElementById("mmNewContent").value || "";
    const depth = parseInt(document.getElementById("mmNewDepth").value || "4", 10);
    const on = document.getElementById("mmNewOn").value === "1";
    if (!name) return this.mmSay("名称不能为空", "error");
    if (!content.trim()) return this.mmSay("内容不能为空", "error");
    const c = this.mmLsGet(this.MM_LS.CUSTOM) || {};
    const id = "cb_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36);
    c[id] = { id: id, name: name, group: group, content: content, depth: isNaN(depth) ? 4 : depth, on: on, createdAt: Date.now(), custom: true };
    this.mmLsSet(this.MM_LS.CUSTOM, c);
    // 追加到 order 末尾（缺省时先铺内置顺序，再挂新条目）
    const order = this.mmLsGet(this.MM_LS.ORDER);
    const newOrder = Array.isArray(order) ? order.slice() : this.mmAllBlockItems("").map((b) => b.id);
    newOrder.push(id);
    this.mmLsSet(this.MM_LS.ORDER, newOrder);
    this.mmCloseNew();
    this.mmSay("已新增自建条目「" + name + "」", "success");
    this.renderMMBlocks();
  },

  /* ==================== v3.51.0 预设 / 正则：导入替换 + 逐块编辑 ==================== */
  mmSay(msg, type) {
    if (window.showToast) window.showToast(msg, type || "info");
    else console.debug("[MM]", msg);
  },
  /** 下载一段文本为 JSON 文件 */
  mmDownload(name, text) {
    try {
      const blob = new Blob([text], { type: "application/json;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch (e) { this.mmSay("导出失败：" + e.message, "error"); }
  },
  /** v7.4.1 C8：把云境导出为 SillyTavern 酒馆卡（chara_card_v2）——取内置 releases/yunqi-latest.json */
  async exportTavernCard() {
    try {
      let txt = null;
      const paths = ["releases/yunqi-latest.json", "./releases/yunqi-latest.json"];
      for (const p of paths) {
        try {
          const r = await fetch(p, { cache: "no-store" });
          if (r.ok) { txt = await r.text(); if (txt && txt.trim().charAt(0) === "{") break; }
        } catch(e){console.warn("[swallowed] config-modal",e)}
      }
      if (!txt) {
        // 兜底：运行时用内存里的云起预设构造最小 v2 卡
        const preset = window.YUNQI_PRESET || null;
        if (!preset) { this.mmSay("酒馆卡源缺失（releases/yunqi-latest.json 未找到，且云起预设未加载）", "error"); return; }
        txt = JSON.stringify({
          spec: "chara_card_v2", spec_version: "2.0",
          data: { name: "云境·云起", description: (window.YUNQI_PRESET && "云境原创云起预设") || "",
            personality: "", scenario: "", first_mes: "", mes_example: "",
            prompts: preset.prompts || [], prompt_order: preset.prompt_order || [],
            character_book: undefined, extensions: {} }
        }, null, 2);
      }
      this.mmDownload("云境·云起_酒馆卡.json", txt);
      this.mmSay("✅ 已导出酒馆卡（SillyTavern chara_card_v2），可直接导入", "success");
    } catch (e) { this.mmSay("导出酒馆卡失败：" + (e && e.message), "error"); }
  },
  /* ---------- 预设整份替换 ---------- */
  /* ---------- v3.55.10 云起预设 · 云端同步（不用重新导入的更新方式） ---------- */
  yqSyncCheck() {
    const YS = window.YunqiSync;
    if (!YS) {
      try { window.showToast && window.showToast("云端同步模块未加载", "error"); } catch(e){console.warn("[swallowed] config-modal",e)}
      return;
    }
    YS.uiCheck().then(() => this.renderMMSection());
  },
  yqSyncPull() {
    const YS = window.YunqiSync;
    if (!YS) {
      try { window.showToast && window.showToast("云端同步模块未加载", "error"); } catch(e){console.warn("[swallowed] config-modal",e)}
      return;
    }
    YS.uiSync(false).then((r) => { if (r) this.renderMMSection(); });
  },
  yqSyncRepo() {
    const YS = window.YunqiSync;
    if (!YS) return;
    if (YS.uiRepo()) this.renderMMSection();
  },
  mmImportPreset() {
    if (!window.YunjingPresetIO) return this.mmSay("预设导入模块未加载（preset-io.js）", "error");
    const el = document.getElementById("mmPresetFile");
    if (el) el.click();
  },
  mmPresetFilePicked(input) {
    const f = input && input.files && input.files[0];
    if (!f) return;
    const IO = window.YunjingPresetIO;
    const done = () => { try { input.value = ""; } catch(e){console.warn("[swallowed] config-modal",e)} };
    if (!IO) { done(); return this.mmSay("预设导入模块未加载", "error"); }
    IO.importFile(f).then((info) => {
      const rx = info && info.regexes ? `，配套正则 ${info.regexes} 条已一并装载` : "";
      const ck = info && info.check && info.check.warns && info.check.warns.length
        ? `\n⚠ 适配自检：\n· ` + info.check.warns.join("\n· ") + "\n（引擎宏适配层已兜底，以上为预防性提示）" : "\n✓ 适配自检通过：宏零泄漏、顺序完整，可放心用。";
      this.mmSay(`✅ 已导入「${info.name}」：${info.blocks} 块 / ${info.chars} 字${rx}。旧预设的逐条开关已清空，可重新逐条调整。${ck}`, "success");
      this._mmOpenAll = false;
      this.renderMMSection();
      done();
    }).catch((e) => {
      this.mmSay("❌ 导入失败：" + (e && e.message ? e.message : e), "error");
      done();
    });
  },
  async mmUseBuiltinPreset() {
    const IO = window.YunjingPresetIO;
    if (!IO) return;
    const cur = IO.info ? IO.info() : null;
    if (cur && cur.source !== "custom") return this.mmSay("当前已经是内置预设", "info");
    const _msg = "恢复内置云起预设？\n\n· 导入的整份预设会被移除\n· 你对单条提示词的改写也会一并清除\n（恢复后即云起原版）";
    if (window.UIDialog && window.UIDialog.confirm
      ? !(await window.UIDialog.confirm({ title: "恢复内置预设", message: _msg, danger: true }))
      : !window.confirm(_msg)) return;
    IO.useBuiltin();
    this.mmSay("↺ 已恢复内置云起预设", "success");
    this.renderMMSection();
  },
  mmExportPreset() {
    const IO = window.YunjingPresetIO;
    if (!IO) return;
    const txt = IO.exportCurrent ? IO.exportCurrent() : "";
    if (!txt) return this.mmSay("当前没有可导出的预设", "error");
    this.mmDownload("云境预设_" + new Date().toISOString().slice(0, 10) + ".json", txt);
  },
  /* ---------- 正则整份替换 ---------- */
  mmImportRegex() {
    if (!window.YunjingRegexIO) return this.mmSay("正则导入模块未加载（regex-io.js）", "error");
    const el = document.getElementById("mmRegexFile");
    if (el) el.click();
  },
  mmRegexFilePicked(input) {
    const f = input && input.files && input.files[0];
    if (!f) return;
    const R = window.YunjingRegexIO;
    const done = () => { try { input.value = ""; } catch(e){console.warn("[swallowed] config-modal",e)} };
    if (!R) { done(); return this.mmSay("正则导入模块未加载", "error"); }
    R.importFile(f).then((info) => {
      this.mmSay(`✅ 已导入 ${info.count} 条正则，整份替换内置云起正则`, "success");
      this._mmOpenAll = false;
      this.renderMMSection();
      done();
    }).catch((e) => {
      this.mmSay("❌ 导入失败：" + (e && e.message ? e.message : e), "error");
      done();
    });
  },
  async mmUseBuiltinRegex() {
    const R = window.YunjingRegexIO;
    if (!R) return;
    const cur = R.info ? R.info() : null;
    if (cur && cur.source !== "custom") return this.mmSay("当前已经是内置正则", "info");
    const _msg = "恢复内置云起正则（30 条）？导入的那份会被移除（逐条开关也会重置）。";
    if (window.UIDialog && window.UIDialog.confirm
      ? !(await window.UIDialog.confirm({ title: "恢复内置正则", message: _msg, danger: true }))
      : !window.confirm(_msg)) return;
    R.useBuiltin();
    this.mmSay("↺ 已恢复内置云起正则", "success");
    this.renderMMSection();
  },
  mmExportRegex() {
    const R = window.YunjingRegexIO;
    if (!R) return;
    const txt = R.exportCurrent ? R.exportCurrent() : "";
    if (!txt) return this.mmSay("当前没有可导出的正则", "error");
    this.mmDownload("云境正则_" + new Date().toISOString().slice(0, 10) + ".json", txt);
  },
  /* ---------- 单条提示词改写 ---------- */
  async mmEditBlock(id) {
    const M = window.YunqiPreset;
    const IO = window.YunjingPresetIO;
    if (!M || !IO) return;
    if (window.YJEnsureMiaoPreset) { try { await window.YJEnsureMiaoPreset(); } catch(e){console.warn("[swallowed] config-modal",e)} }
    const p = M.preset ? M.preset() : null;
    const blk = p && p.prompts ? p.prompts.filter((b) => b.identifier === id)[0] : null;
    if (!blk) return this.mmSay("找不到这条提示词", "error");
    const def = blk.content || "";
    const cur = IO.editOf(id);
    const old = document.getElementById("mmEditLayer");
    if (old) old.remove();
    const layer = document.createElement("div");
    layer.id = "mmEditLayer";
    layer.className = "mm-edit-layer";
    layer.innerHTML = `
      <div class="mm-edit-box">
        <div class="mm-edit-head">
          <b>✎ ${this.esc(blk.name || "未命名块")}</b>
          <span class="mm-edit-meta">${def.length} 字 · ${cur != null ? "已改写" : "默认版"}</span>
        </div>
        <textarea id="mmEditText" spellcheck="false"></textarea>
        <div class="mm-edit-actions">
          <button type="button" class="btn-ghost" onclick="ConfigModal.mmResetBlock('${this.esc(id)}')">↺ 还原默认</button>
          <button type="button" class="btn-ghost" onclick="ConfigModal.mmCloseEdit()">取消</button>
          <button type="button" class="btn-solid" onclick="ConfigModal.mmSaveBlock('${this.esc(id)}')">保存这条</button>
        </div>
        <div class="form-tip">
          改的是本机副本：内置原文一字不动，「还原默认」随时回到原版。
          <code>{{getvar::…}}</code> / <code>{{setvar::…}}</code> 这类宏照常展开。
        </div>
      </div>`;
    document.body.appendChild(layer);
    const ta = document.getElementById("mmEditText");
    ta.value = cur != null ? cur : def;
    ta.focus();
    try { ta.setSelectionRange(0, 0); ta.scrollTop = 0; } catch(e){console.warn("[swallowed] config-modal",e)}
  },
  mmSaveBlock(id) {
    const IO = window.YunjingPresetIO;
    const ta = document.getElementById("mmEditText");
    if (!IO || !ta) return;
    const v = ta.value;
    if (!v.trim()) return this.mmSay("内容为空的话不如直接把这条关掉（开关在左侧）", "error");
    IO.setEdit(id, v);
    this.mmCloseEdit();
    this.mmSay("✅ 已保存这条提示词（仅本机）", "success");
    this.renderMMSection();
  },
  mmResetBlock(id) {
    const IO = window.YunjingPresetIO;
    if (!IO) return;
    IO.clearEdit(id);
    this.mmCloseEdit();
    this.mmSay("↺ 已还原为默认版", "success");
    this.renderMMSection();
  },
  mmCloseEdit() {
    const el = document.getElementById("mmEditLayer");
    if (el) el.remove();
  },

  /** 拉取模型列表（对应原框架 fetchModels） */
  async fetchModels() {
    const endpoint = document.getElementById("cfg_endpoint").value.trim();
    const apiKey = document.getElementById("cfg_key").value.trim();
    const type = this.currentType("cfg");
    /* v4.18.0 原生 Ollama 支持：本地 Ollama 不需要 Key，且原生模型发现端点是 /api/tags
       （返回的字段是 name 而非 id）。识别到 Ollama 端点就走原生发现，Key 可留空。 */
    const isOllama = /11434|ollama/i.test(endpoint);
    if (!endpoint || (!apiKey && !isOllama)) {
      const hint = document.getElementById("cfg_modelHint");
      hint.style.display = "block";
      hint.textContent = isOllama ? "✕ 请填写 Ollama 地址" : "✕ 请先填写 API 地址与 API Key，再获取模型列表";
      hint.style.color = "var(--danger)";
      return;
    }
    const btn = document.getElementById("cfg_fetchBtn");
    btn.disabled = true;
    btn.textContent = "获取中…";
    try {
      let models;
      if (isOllama) {
        models = await this.fetchOllamaModels(endpoint);
      } else {
        models = type === "gemini" ? await fetchGeminiModels(endpoint, apiKey) : await fetchOpenAIModels(endpoint, apiKey);
      }
      if (!models.length) throw new Error("接口未返回任何模型（可能不支持列表查询，请手填模型名）");
      this.displayModels(models);
    } catch (err) {
      const hint = document.getElementById("cfg_modelHint");
      hint.style.display = "block";
      hint.style.color = "var(--danger)";
      hint.textContent = `✕ ${err.message}（可检查地址是否需含 /v1，或直接手填模型名）`;
    } finally {
      btn.disabled = false;
      btn.textContent = "获取";
    }
  },
  /** v4.18.0：从 Ollama 原生 /api/tags 发现本地模型（无需 Key、无需 /v1） */
  async fetchOllamaModels(endpoint) {
    var base = String(endpoint || '').replace(/\/v1\/?$/, '').replace(/\/$/, '');
    var url = /\/api\/tags$/.test(base) ? base : (base + '/api/tags');
    var resp = await fetch(url, { method: 'GET' });
    if (!resp.ok) throw new Error('Ollama /api/tags 返回 ' + resp.status + '（确认 Ollama 已启动并允许跨域：OLLAMA_ORIGINS=*）');
    var data = await resp.json();
    var models = (data && Array.isArray(data.models)) ? data.models.map(function (m) { return m.name || m.model; }).filter(Boolean) : [];
    return models;
  },
  /** 渲染模型下拉（对应原框架 displayModels，当前已填模型自动选中） */
  displayModels(models) {
    const select = document.getElementById("cfg_modelSelect");
    const hint = document.getElementById("cfg_modelHint");
    const current = document.getElementById("cfg_model").value.trim();
    select.innerHTML = "";
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === current) opt.selected = true;
      select.appendChild(opt);
    }
    if (!current && models.length) {
      select.value = models[0];
      document.getElementById("cfg_model").value = models[0];
    }
    select.style.display = "block";
    hint.style.display = "block";
    hint.style.color = "var(--ok)";
    hint.textContent = `✓ 已获取 ${models.length} 个模型，从下拉中选择即可（也可继续手填）`;
  },
  /** 下拉选中 → 同步到输入框 */
  pickModel(v) {
    document.getElementById("cfg_model").value = v;
  },
  resetModelList() {
    const select = document.getElementById("cfg_modelSelect");
    const hint = document.getElementById("cfg_modelHint");
    if (select) {
      select.innerHTML = "";
      select.style.display = "none";
    }
    if (hint) {
      hint.style.display = "none";
      hint.textContent = "";
    }
  },
  /* v4.17.2 推理强度：切换时更新提示，并把「该档位建议的输出额度」告知玩家。
     不同厂商参数名不同（OpenAI 用 reasoning_effort、Claude 用 thinking.budget_tokens、
     Gemini 用 thinkingConfig、DeepSeek/GLM 用 thinking.type），具体由
     js/reasoning-effort.js 按端点+模型名自动映射，玩家不需要知道这些差别。 */
  onReasoningChange() {
    const sel = document.getElementById("cfg_reasoningEffort");
    const tip = document.getElementById("cfg_reasoningHint");
    if (!sel || !tip || !window.ReasoningEffort) return;
    const lv = sel.value;
    const R = window.ReasoningEffort;
    let v = '自动适配：';
    try { v = '将按接口地址与模型名自动适配该厂商的参数（' + R.vendorOf(document.getElementById("cfg_endpoint").value, document.getElementById("cfg_model").value) + '）｜'; } catch(e){console.warn("[swallowed] config-modal",e)}
    tip.textContent = v + R.hint(lv) + '　建议最大Tokens ≥ ' + R.tokenFloor(lv) + '（思考与正文共享额度，额度太小会导致正文为空）';
  },

  fillForm() {
    var _a;
    // v4.18.0：恢复视图偏好（默认简洁，新手友好）
    if (this._view === null) { try { this._view = localStorage.getItem('cfgViewMode') || 'simple'; } catch (e) { this._view = 'simple'; } }
    /* v7.7.1 假切换修复：settings.html 是全站唯一配置入口，但本页不加载 story-framework.js，
       旧代码只读 window.storyFramework.apiConfig → 在设置页永远回填空；一键切换后
       存储变了、表单还是空的，看着像没切。改以落盘的 storyApiConfig 为唯一真相
       （ModelSlots.activate / saveApiFields 切换后都会写它），storyFramework 仅兜底。 */
    var c = null;
    try { c = JSON.parse(localStorage.getItem("storyApiConfig") || "{}") || {}; } catch (e) { c = null; }
    if ((!c || (!c.endpoint && !c.apiKey && !c.model)) && window.storyFramework && window.storyFramework.apiConfig) {
      c = window.storyFramework.apiConfig;
    }
    if (!c) c = {};
    document.getElementById("cfg_provider").value = this.detectProvider(c);
    document.getElementById("cfg_endpoint").value = c.endpoint || "";
    document.getElementById("cfg_key").value = c.apiKey || "";
    document.getElementById("cfg_model").value = c.model || "";
    /* v7.3.0：最大输出默认 65536（65k）；低端模型由 BaseModelMode.clampParams 运行时自动压到安全值 */
    document.getElementById("cfg_maxTokens").value = c.maxTokens || 65536;
    document.getElementById("cfg_temperature").value = (_a = c.temperature) != null ? _a : 0.9;
    document.getElementById("cfg_timeout").value = c.timeout || 300;
    /* v4.18.0 上下文窗口回填：apiConfig → 独立 CTX_KEY。留空表示自动推断。 */
    try {
      const ctxEl = document.getElementById("cfg_contextWindow");
      if (ctxEl) {
        let cv = c.contextWindow || c.ctxWindow || c.context_length || '';
        if (!cv) { const s = Number(localStorage.getItem('storyContextWindow') || 0); cv = s > 0 ? s : ''; }
        ctxEl.value = cv || '';
      }
    } catch(e){console.warn("[swallowed] config-modal",e)}
    document.getElementById("cfg_stream").checked = c.stream !== false;
    /* v7.7.0 尊重模型上限开关回填（独立全局键 yjRespectModelLimits，默认关=小模型保守保护） */
    try { var _rl = document.getElementById("cfg_respectLimits"); if (_rl) _rl.checked = localStorage.getItem("yjRespectModelLimits") === "1"; } catch(e){}
    /* v3.55.11 模型能力档位回填（apiConfig 优先，其次 localStorage；默认 auto） */
    const tierVal = (typeof c.baseModelMode === 'string' && (c.baseModelMode === 'auto' || c.baseModelMode === 'lite' || c.baseModelMode === 'full')) ? c.baseModelMode : (window.BaseModelMode && BaseModelMode.getTier ? BaseModelMode.getTier() : 'auto');
    document.getElementById("cfg_baseMode").value = tierVal;
    /* v4.17.2 推理强度回填（默认中思考） */
    try {
      const re = document.getElementById("cfg_reasoningEffort");
      if (re) re.value = (typeof c.reasoningEffort === 'string' && window.ReasoningEffort
        && ReasoningEffort.LEVELS.indexOf(c.reasoningEffort) >= 0) ? c.reasoningEffort : 'medium';
      this.onReasoningChange();
    } catch(e){console.warn("[swallowed] config-modal",e)}
    this.updateProviderUI("cfg");
    this.fillDynamicWorldForm();
    this.fillVarAIForm();
    this.renderProfileList();
    this.fillCPRoles();
    this.fillImgForm();
    this.fillPeForm();
    this.renderCSSection();
    this.renderMMSection();
    this.renderVecSection();
    this.renderVaultSection();
    this.refreshApiCardStates();
  },
  readForm() {
    const clamp = (v, min, max, dft) => {
      const n = parseInt(v);
      return isNaN(n) ? dft : Math.min(max, Math.max(min, n));
    };
    return {
      provider: document.getElementById("cfg_provider").value,
      type: this.currentType("cfg"),
      endpoint: document.getElementById("cfg_endpoint").value.trim(),
      apiKey: document.getElementById("cfg_key").value.trim(),
      model: document.getElementById("cfg_model").value.trim(),
      // v1.6.8 修复：主笔 maxTokens 此前无 clamp（负数/超大值直通 API → 400），
      // temperature 的 || 会把合法的 0 吞成 0.9
      /* v7.3.0：默认 65k 输出；低端模型运行时由 BaseModelMode 自动 clamp，无需在此区分 */
      maxTokens: clamp(document.getElementById("cfg_maxTokens").value, 256, 131072, 65536),
      temperature: this.clampTemp(document.getElementById("cfg_temperature").value, 0.9),
      timeout: clamp(document.getElementById("cfg_timeout").value, 60, 1800, 300),
      /* v4.18.0 上下文窗口：0/空表示自动推断；手填值同步写入独立键供预算器优先采用。 */
      contextWindow: (() => {
        try {
          const el = document.getElementById("cfg_contextWindow");
          const raw = el ? String(el.value || '').trim() : '';
          if (!raw) { localStorage.removeItem('storyContextWindow'); return 0; }
          const n = parseInt(raw, 10);
          if (isNaN(n) || n < 2000) { localStorage.removeItem('storyContextWindow'); return 0; }
          const v = Math.min(2000000, n);
          localStorage.setItem('storyContextWindow', String(v));
          return v;
        } catch (e) { return 0; }
      })(),
      stream: document.getElementById("cfg_stream").checked,
      /* v3.55.11 模型能力档位随「保存」落盘 */
      baseModelMode: document.getElementById("cfg_baseMode").value,
      /* v4.17.2 推理强度随「保存」落盘。缺失/非法一律回落 medium——它是最平衡的档位。 */
      reasoningEffort: (() => {
        try {
          const v = document.getElementById("cfg_reasoningEffort").value;
          return (window.ReasoningEffort && ReasoningEffort.LEVELS.indexOf(v) >= 0) ? v : 'medium';
        } catch (e) { return 'medium'; }
      })()
    };
  },
  save() {
    /* v7.3.0：配置已内嵌到设置页，那里没有 storyFramework 实例。旧码直接 fw.apiConfig 会抛
       "Cannot read properties of undefined"，玩家点「保存全部配置」无反应。改为 fw 缺失时
       纯 localStorage 落盘，字段口径与 readApiConfig/saveApiFields 完全一致；fw 存在时走原路径。 */
    const form = this.readForm();
    const fw = window.storyFramework;
    if (fw) {
      fw.apiConfig = { ...(fw.apiConfig || {}), ...form };
      if (typeof fw.saveApiConfig === 'function') fw.saveApiConfig();
    } else {
      try {
        const cfg = this.readApiConfig();
        Object.assign(cfg, form);
        localStorage.setItem("storyApiConfig", JSON.stringify(cfg));
      } catch (e) {
        this.setTestResult && this.setTestResult("error", "✕ 保存失败：本机存储不可用");
        return false;
      }
    }
    // 统一的安全配置来源：fw 存在用内存对象，否则用刚落盘的 form（设置页无 fw 场景）
    const effCfg = fw ? (fw.apiConfig || {}) : form;
    /* v4.17.2 推理强度：额度自查。思考与正文**共享** max_tokens —— 玩家把档位调到
       「高/完全思考」却仍留着 4096 额度，结果会是正文一直为空（实测推理模型思考可达
       正文的 3～19 倍）。这里只提醒、不擅自改玩家的值，把选择权留给他。 */
    try {
      const R = window.ReasoningEffort;
      const lv = effCfg.reasoningEffort;
      if (R && lv && R.isOn(lv)) {
        const floor = R.tokenFloor(lv);
        const cur = effCfg.maxTokens || 0;
        if (cur < floor) {
          this.setTestResult("info",
            `💡 当前推理强度「${R.label(lv)}」建议最大Tokens ≥ <b>${floor}</b>，你设的是 ${cur}。`
            + `思考与正文共享这份额度，额度偏小会导致<b>正文为空</b>（推理模型的思考常是正文的 3～19 倍）。`);
        }
      }
    } catch(e){console.warn("[swallowed] config-modal",e)}
    /* v4.16.0：保存时对「已知不给跨域头」的官方端点给出预警。
       不阻止保存（真有中转站复用同域名也能用），只提前把代价说清楚——
       免得玩家配好后开局，才发现请求根本发不出去、还以为是云境坏了。 */
    try {
      if (window.CorsGuard) {
        const ep = effCfg.endpoint || "";
        if (window.CorsGuard.isProxied(ep)) {
          this.setTestResult("info", "🛡 已通过本地代理接入，跨域不再受限。");
        } else if (window.CorsGuard.isKnownNoCors(ep)) {
          this.setTestResult("error",
            `⚠ 这个地址（<code>${window.CorsGuard.hostOf(ep)}</code>）通常<b>不返回跨域许可</b>，`
            + `浏览器直连会被拦下，正文将无法生成。<br>请向下滚动到「🛡 本地代理」点【接入本地代理】`
            + `（需先双击 <code>start-proxy-windows.bat</code>），或改用支持跨域的中转站地址。`);
        }
      }
    } catch(e){console.warn("[swallowed] config-modal",e)}
    /* v3.51.1：设置页里的向量检索也随「保存全部配置」一起落盘，
       免得改完忘了点那块小号的「保存」 */
    if (window.KBVector && document.getElementById("cfgVecKey")) {
      try { window.KBVector.saveFromUI("cfgVec", true); } catch(e){console.warn("[swallowed] config-modal",e)}
    }
    let dwMsg = "";
    const dw = window.DynamicWorld;
    if (dw) {
      const { extra, settings } = this.readDynamicWorldForm();
      dw.saveExtraApi({ ...dw.getExtraApi(), ...extra, enabled: !!(extra.endpoint && extra.apiKey && extra.model) });
      dw.saveSettings(settings);
      if (settings.enabled && !(extra.endpoint && extra.apiKey && extra.model)) {
        dwMsg = "🌍 动态世界已勾选启用，但额外 API 尚未填全（地址 / Key / 模型），暂不会触发生成。";
      } else if (settings.enabled) {
        dwMsg = `🌍 动态世界已启用：每 ${settings.interval} 轮正文由第二模型自动推演远方事件。`;
      }
    }
    let vaMsg = "";
    const va = window.VariableAI;
    if (va) {
      const cfg = this.readVarAIForm();
      va.save({ ...va.get(), ...cfg });
      if (cfg.enabled && !(cfg.endpoint && cfg.apiKey && cfg.model)) {
        vaMsg = "🧾 变量AI已勾选启用，但第三接口尚未填全（地址 / Key / 模型），暂不会分流。";
      } else if (cfg.enabled) {
        vaMsg = "🧾 变量AI已启用：主笔只写正文，状态由第三模型自动登记。";
      } else if (cfg.fallbackMain) {
        vaMsg = va.isFallbackActive() ? "🧾 变量AI未启用，主笔兜底生效中：状态登记改由主笔接口执行，正文 NPC 照常建档。" : "🧾 变量AI未启用，主笔兜底待主接口配置后生效（正文 NPC 登记走主笔）。";
      }
    }
    let imgMsg = "";
    const IG = window.StoryImageGen;
    if (IG) {
      const { api, settings } = this.readImgForm();
      IG.save({ ...IG.get(), ...api });
      IG.saveSettings(settings);
      if (settings.enabled && !IG.isConfigured()) {
        imgMsg = api.mode === "ink" ? "🖼 插图引擎已勾选启用，文墨模式复用主笔接口但主笔尚未配置完整（🎭 主笔 AI 的地址 / Key / 模型）。" : "🖼 插图引擎已勾选启用，但第四接口尚未填全（地址 / Key / 模型），主笔暂不会输出插图标记。";
      } else if (settings.enabled) {
        imgMsg = `🖼 插图引擎已启用：主笔正文中输出插图标记，每章上限 ${settings.maxPerChapter} 张${settings.autoGen ? "，渲染后自动生成" : "（手动点击生成）"}。` + (api.mode === "ink" ? "文墨画师模式：零生图 API 成本，由文本模型手写 SVG 插图。" : "");
      }
    }
    let peMsg = "";
    const PE = window.StoryPromptEngineer;
    if (PE) {
      const cfg = this.readPeForm();
      PE.save(cfg);
      if (cfg.enabled && !(cfg.endpoint && cfg.apiKey && cfg.model)) {
        peMsg = "✍ 提示词工程师已勾选启用，但第五接口尚未填全（地址 / Key / 模型），插图暂用原始描述直接生图。";
      } else if (cfg.enabled) {
        peMsg = "✍ 提示词工程师已启用：每章插图提示词先批量润色扩写，再送生图模型（同一提示词只调用一次）。";
      }
    }
    const doneMsg = "✓ AI 接口配置已保存，可以开始创作了。" + (dwMsg ? "\n" + dwMsg : "") + (vaMsg ? "\n" + vaMsg : "") + (imgMsg ? "\n" + imgMsg : "") + (peMsg ? "\n" + peMsg : "");
    // v7.3.0：内联在设置页时无 StoryResponseHandler / 无弹窗，改为就地反馈，绝不抛错
    var inline = !!document.getElementById('cfgInlineHost');
    if (!inline) {
      this.close();
      try {
        if (window.StoryResponseHandler && StoryResponseHandler.renderSystemMessage)
          StoryResponseHandler.renderSystemMessage(doneMsg, "success");
      } catch(e){console.warn("[swallowed] config-modal",e)}
    } else {
      try {
        this.setTestResult && this.setTestResult("success", String(doneMsg).replace(/\n/g, "<br>"));
        var note = document.getElementById('switchNote');
        if (note) note.textContent = '✓ 配置已保存到本机';
      } catch(e){console.warn("[swallowed] config-modal",e)}
    }
  },
  async testConnection() {
    const result = document.getElementById("cfg_testResult");
    const cfg = this.readForm();
    if (!result) return;
    // v7.3.0：未填接口地址/Key 时不发请求（旧码拿空地址打相对路径 /chat/completions，
    // 既浪费一次必失败的请求，也污染日志）。给明确提示即可。
    if (!cfg.endpoint || !cfg.apiKey) {
      result.className = "test-result error";
      result.textContent = "✕ 请先填写接口地址和 API Key 再测试。";
      return;
    }
    result.className = "test-result loading";
    result.textContent = "⏳ 正在测试连接…";
    try {
      const reply = await testApiConnection(cfg.endpoint, cfg.apiKey, cfg.model, cfg.type, cfg.maxTokens);
      result.className = "test-result success";
      result.textContent = `✓ 连接成功，模型回复：${String(reply).slice(0, 40)}`;
      return;
    } catch (err) {
      /* v4.16.0：失败不再只甩一句报错。先用跨域守卫把原因分细——
         是「被浏览器同源策略拦了」，还是 Key 错 / 模型名错 / 限流 / 超时 / 连不上，
         并给出可执行下一步（本地代理 or 换中转站）。 */
      if (window.CorsGuard && cfg.endpoint) {
        result.className = "test-result loading";
        result.textContent = "⏳ 连接失败，正在判定原因…";
        let p = null;
        try { p = await window.CorsGuard.probeCors(cfg.endpoint, cfg.apiKey); } catch (e) { p = null; }
        if (p && p.kind && p.kind !== 'ok') {
          result.className = "test-result error";
          result.innerHTML = `✕ ${String(err.message || err).slice(0, 130)}<br><br>`
            + window.CorsGuard.verdictHtml(p.kind)
            + `<br><span style="opacity:.65;font-size:12px;">（探测结论：${p.detail}${p.http ? ' · HTTP ' + p.http : ''} · ${p.ms}ms）</span>`;
          return;
        }
      }
      result.className = "test-result error";
      result.textContent = `✕ ${err.message}（浏览器直连要求接口允许跨域；可用项目自带的本地代理 tools/cors-proxy.mjs）`;
    }
  },
  /* v4.16.0 · 本地代理一键接入 / 还原
     纯前端页面无法直连不给跨域头的官方端点；项目自带 tools/cors-proxy.mjs，
     在本机起一个有 CORS 头的转发服务，把接口地址包成 <proxy>/<原地址> 即可。 */
  _proxyBase() {
    const el = document.getElementById("cfg_proxyBase");
    const v = el && el.value ? String(el.value).trim() : "";
    return v || (window.CorsGuard ? window.CorsGuard.PROXY_DEFAULT : "http://127.0.0.1:8799");
  },
  applyProxy() {
    if (!window.CorsGuard) return;
    const ep = document.getElementById("cfg_endpoint");
    if (!ep) return;
    const base = this._proxyBase();
    if (window.CorsGuard.isProxied(ep.value)) {
      this.setTestResult("info", "当前已经是代理地址，无需重复接入。点【还原直连】可退回原始地址。");
      return;
    }
    const up = String(ep.value || "").trim();
    if (!up) { this.setTestResult("error", "请先填写接口地址，再接入本地代理。"); return; }
    ep.value = window.CorsGuard.toProxy(up, base);
    this.setTestResult("info",
      `🛡 已接入本地代理：${base}<br>请确认已运行 <code>start-proxy-windows.bat</code>（Mac: <code>start-proxy-mac.command</code>），然后点「测试主接口连通」。`);
  },
  revertProxy() {
    if (!window.CorsGuard) return;
    const ep = document.getElementById("cfg_endpoint");
    if (!ep) return;
    if (!window.CorsGuard.isProxied(ep.value)) { this.setTestResult("info", "当前不是代理地址。"); return; }
    ep.value = window.CorsGuard.fromProxy(ep.value);
    this.setTestResult("info", "已还原为直连地址。若该端点不给跨域头，直连会被浏览器拦下。");
  },
  setTestResult(kind, html) {
    const r = document.getElementById("cfg_testResult");
    if (!r) return;
    r.className = "test-result " + (kind === "error" ? "error" : kind === "ok" ? "success" : "loading");
    r.innerHTML = html;
  },
  /* 统一落盘入口：观星设置页(settings.html)与主配置弹窗共用同一份字段与存储键。
     纯 localStorage 读写，不依赖 storyFramework 实例；实例存在时同步内存对象，
     避免弹窗 fillForm 读到旧值。字段与主链路一致（apiKey/endpoint/model/provider）。 */
  readApiConfig() {
    try { return JSON.parse(localStorage.getItem("storyApiConfig") || "{}") || {}; }
    catch (e) { return {}; }
  },
  saveApiFields(fields) {
    const cfg = this.readApiConfig();
    Object.assign(cfg, fields || {});
    try {
      localStorage.setItem("storyApiConfig", JSON.stringify(cfg));
      const fw = window.storyFramework;
      if (fw) fw.apiConfig = cfg;
      return true;
    } catch (e) { return false; }
  }
};
window.ConfigModal = ConfigModal;
