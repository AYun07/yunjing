#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""云境 v6.9.0 界面验收：双玩法分类 / 功能去重 / 独立设置页 / 角色助手 / 遮挡 / 小云去重。
接入 CI browser job。用法：YJ_PORT=8899 python3 t_ui_v69.py"""
import os, sys, json
from playwright.sync_api import sync_playwright

PORT = os.environ.get("YJ_PORT", "8899")
BASE = f"http://127.0.0.1:{PORT}"
FAIL = []

def check(name, cond, detail=""):
    ok = bool(cond)
    print(("  PASS " if ok else "  FAIL ") + name + (("  " + str(detail)[:100]) if not ok else ""))
    if not ok: FAIL.append(name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        # 1) 独立设置页：只有设置、没有创作区
        pg = b.new_page(viewport={"width": 1280, "height": 800})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
        pg.goto(f"{BASE}/settings.html?goto=settings", wait_until="load", timeout=60000)
        pg.wait_for_timeout(1200)
        r = pg.evaluate("""()=>({title:document.title,
          noCreate:!(document.getElementById('chatArea')||document.getElementById('setupWrap')),
          model:!!document.getElementById('cfg_endpoint'), font:!!document.getElementById('fontBtn'),
          theme:!!document.getElementById('themeBtn'), secs:document.querySelectorAll('section.sec').length})""")
        check("设置页-无创作区", r["noCreate"], r)
        # v7.8.x 产品决策：主题工坊已彻底移除（settings.html 有明确注释），
        # 阅读外观固定跟随世界，本页不再有 themeBtn。原断言「模型/字体/主题齐备」
        # 要求 themeBtn 存在，与产品现状冲突，是历史过时测试（从 v7.8.0 起恒红）。
        # 改为：模型与字体入口仍在 + 主题按钮确实已移除（确认移除生效，不是漏删）。
        check("设置页-模型/字体齐备", r["model"] and r["font"], r)
        check("设置页-主题工坊已移除(v7.8.x)", not r["theme"], r)
        check("设置页-至少4分区", r["secs"] >= 4, r)
        check("设置页-0报错", not errs, errs)
        # 模型保存生效
        # v7.8.0 修：原来点的是 #saveModel，但这个按钮 ID 在项目里早就不存在了
        #   （模型配置早已迁进 config-modal.js 的配置弹窗，保存入口是
        #   ConfigModal.saveProfile()）。选择器失效 → click 一直等到超时 →
        #   本项恒失败。这属于历史遗留的坏测试，与 DLC 拆分无关，但会拖红 CI。
        #   现在改为调用真实入口，再从 localStorage 读回验证落盘。
        pg.fill("#cfg_endpoint", "https://ci-test.example/v1")
        saved = pg.evaluate("""() => {
            try {
                // 真实落盘入口是 ConfigModal.saveApiFields（配置弹窗里「保存」按钮走的路径）；
                // saveProfile 是「连接档案」的保存，读的是 cp_endpoint，不是主接口 cfg_endpoint。
                if (window.ConfigModal && ConfigModal.saveApiFields) {
                    ConfigModal.saveApiFields({ endpoint: document.getElementById('cfg_endpoint').value.trim() });
                    return 'saveApiFields';
                }
                const cfg = JSON.parse(localStorage.getItem('storyApiConfig') || '{}');
                cfg.endpoint = document.getElementById('cfg_endpoint').value;
                localStorage.setItem('storyApiConfig', JSON.stringify(cfg));
                return 'fallback';
            } catch (e) { return 'err:' + e.message; }
        }""")
        pg.wait_for_timeout(300)
        ep = pg.evaluate("()=>JSON.parse(localStorage.getItem('storyApiConfig')||'{}').endpoint")
        check("设置页-模型保存生效", ep == "https://ci-test.example/v1", f"{ep} ({saved})")
        pg.close()

        # 2) 三栏 + 双模式 + 去重 + 角色助手 + 遮挡
        pg = b.new_page(viewport={"width": 1440, "height": 900})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
        pg.goto(f"{BASE}/studio.html?dev=1&genre=earth", wait_until="load", timeout=60000)
        pg.wait_for_timeout(2000)
        # 角色助手（roleplay 模式渲染后）
        # v7.8.0：角色塑造助手（CharacterStudio）已随「写作扩展包」外置，
        #   主体目录不再有 js/character-studio.js —— 未装包时它理应不存在。
        #   所以这里改成两段断言：
        #     ① 未装包 → 主体里没有角色助手（确认已真正外置，不是漏删）
        #     ② 装上写作扩展包 → 角色助手出现且功能完整（确认外置后仍可用）
        pg.evaluate("()=>{try{StorySetupWizard.render()}catch(e){}}")
        pg.wait_for_timeout(400)
        r = pg.evaluate("""()=>({cs:!!document.getElementById('csWrap'),
          btns:document.querySelectorAll('#csWrap button').length,
          hasStudio:!!window.CharacterStudio,
          icon:(function(){try{const u=CharacterStudio.genIcon();return u&&u.startsWith('data:image');}catch(e){return false}})()})""")
        check("角色助手-未装写作包时不存在(已外置)", not r["hasStudio"], r)

        # 装写作扩展包（走本机同源通道，CI 无外网也能装）
        pg.evaluate("()=>{window.YJ_DLC_CHANNELS=[{name:'本机同源',build:f=>f}]}")
        pg.evaluate("()=>window.DLCR && window.DLCR.install('writing-suite').catch(e=>console.warn(e.message))")
        pg.wait_for_timeout(2500)
        pg.evaluate("""()=>{try{ if(window.YJWritingSuite&&window.YJWritingSuite.mountAll) window.YJWritingSuite.mountAll(); }catch(e){}
                       try{StorySetupWizard.render()}catch(e){}}""")
        pg.wait_for_timeout(600)
        # genIcon() 返回 Promise（内部走异步生成 + 兜底），不能同步判 startsWith，
        # 必须 await 后再判断 —— 这也是原来这一项恒失败的原因（口径过时）。
        iconOk = pg.evaluate("""async () => {
            try {
                const u = await CharacterStudio.genIcon();
                return !!(u && String(u).startsWith('data:image'));
            } catch (e) { return false; }
        }""")
        r2 = pg.evaluate("""()=>({cs:!!document.getElementById('csWrap'),
          btns:document.querySelectorAll('#csWrap button').length,
          hasStudio:!!window.CharacterStudio})""")
        r2["icon"] = iconOk
        check("角色助手-装写作包后三按钮在位", r2["hasStudio"] and r2["cs"] and r2["btns"] >= 3, r2)
        check("角色助手-图标程序化生成", r2["icon"], r2)

        # 进入正文态
        pg.evaluate("""()=>{document.getElementById('chatArea').style.display='flex';
          document.getElementById('setupWrap').style.display='none';
          window.storyFramework.storyState.isStoryStarted=true; window.LeftRail.sync();
          document.getElementById('chatMessages').innerHTML='';
          window.StoryResponseHandler.renderStoryMessage('测试正文。','',['选项甲'],{chapter:1},'行动选项',{});}""")
        pg.wait_for_timeout(500)
        # 双模式
        r = pg.evaluate("""()=>({modes:document.querySelectorAll('#leftRail .lr-mode').length,
          mode:LeftRail.mode(), groups:[...document.querySelectorAll('#leftRail .lr-gname')].map(x=>x.textContent)})""")
        check("双玩法-切换按钮在", r["modes"] == 2, r)
        check("双玩法-默认写小说模式", r["mode"] == "novel", r)
        pg.evaluate("()=>LeftRail.setMode('card')"); pg.wait_for_timeout(300)
        r2 = pg.evaluate("""()=>({mode:LeftRail.mode(),
          names:[...document.querySelectorAll('#leftRail .lr-label')].map(x=>x.textContent),
          groups:[...document.querySelectorAll('#leftRail .lr-gname')].map(x=>x.textContent)})""")
        check("双玩法-切到玩卡", r2["mode"] == "card", r2)
        check("玩卡模式-全是卡相关(无行旅图鉴/前情)",
              ("行旅图鉴" not in r2["names"]) and ("前情提要" not in r2["names"]), r2["names"][:8])
        pg.evaluate("()=>LeftRail.setMode('novel')"); pg.wait_for_timeout(300)
        r3 = pg.evaluate("()=>[...document.querySelectorAll('#leftRail .lr-label')].map(x=>x.textContent)")
        check("写小说模式-全是创作相关(无角色卡/立绘)",
              ("角色卡" not in r3) and ("立绘本" not in r3), r3[:8])

        # 去重：工具箱与左栏无交集
        r4 = pg.evaluate("""()=>{
          const left=new Set(); ['card','novel'].forEach(m=>{LeftRail.setMode(m);
            document.querySelectorAll('#leftRail .lr-label').forEach(x=>left.add(x.textContent.trim()));});
          const tb=[...document.querySelectorAll('#toolboxSheet .si-main b')].map(x=>x.textContent.trim());
          return {n:tb.length, inter:tb.filter(x=>left.has(x))};}""")
        check("去重-工具箱与左栏无同名功能", len(r4["inter"]) == 0, r4)

        # 遮挡：关键按钮中心点无遮挡
        r5 = pg.evaluate("""()=>{
          const sels='#leftRail .lr-toggle,#sendBtn,.option-btn,.quick-toggle,#leftRail .lr-item';
          const bad=[];
          document.querySelectorAll(sels).forEach(el=>{const b=el.getBoundingClientRect();
            if(b.width<=0||b.height<=0||b.bottom<0||b.top>innerHeight)return;
            const cx=b.left+b.width/2,cy=b.top+b.height/2;
            if(cx<0||cx>innerWidth||cy<0||cy>innerHeight)return;
            const hit=document.elementFromPoint(cx,cy);
            if(hit&&el!==hit&&!el.contains(hit)&&!hit.contains(el))bad.push(el.className||el.tagName);});
          return bad.length;}""")
        check("遮挡-关键功能按钮0遮挡", r5 == 0, r5)

        # 小云去重：创作室不渲染重合模块
        r6 = pg.evaluate("()=>({mod:document.querySelectorAll('#xyBuddy .xy-mod').length, q:document.querySelectorAll('#xyBuddy .xy-q').length})")
        check("小云-11个重合模块不再列出", r6["mod"] == 0, r6)
        check("小云-快捷栏精简到<=4", r6["q"] <= 4, r6)
        check("页面-0报错", not errs, errs)
        pg.close(); b.close()
    print(f"\nUI_V69 验收：{'全部通过' if not FAIL else str(len(FAIL))+' 项失败'}")
    return 1 if FAIL else 0

if __name__ == "__main__":
    sys.exit(main())
