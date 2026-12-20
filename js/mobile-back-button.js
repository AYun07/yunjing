/* 云境 v7.7.0 · 移动端物理返回键处理（Capacitor 套壳 APK 专用）
   ---------------------------------------------------------------------------
   用户实测反馈：手机（APK 套壳）按物理返回键没有可用动作，体验像"卡死"。

   实现要点
   1) 只在 Capacitor 原生壳里生效：window.Capacitor 由原生桥自动注入；
      桌面浏览器 / PWA / Electron 里没有它，本模块首行 return，零副作用。
   2) 监听 @capacitor/app 的 'backButton'（native 侧一旦注册 listener 就不再
      自动退栈，需本模块自己决定：先关弹层 → 再退子页 → 最后才退出 App）。
   3) 关弹层用"幂等隐藏"：同时去掉 .show/.al-open/.open 类并把 inline display 置 none，
      与页面自身的开合机制兼容（再次点开会重新 set visible），不会破坏状态。
   4) 暴露 window.__YJ_MOBILE__ 环境标记，供其它模块（如设置页"浏览器版/PWA"提示）
      识别"这是 Capacitor 套壳，不是浏览器"，屏蔽误报文案。

   依赖：npm i @capacitor/app（已装；capacitor.config.json 的 android.includePlugins
         把原生 App 插件编进 APK，npx cap sync 重新生成原生接线）。
*/
(function () {
  'use strict';

  // 仅 Capacitor 原生壳才装返回键逻辑；浏览器 / Electron / PWA 直接退出，零影响。
  var C = (typeof window !== 'undefined') ? window.Capacitor : null;
  if (!C) { return; }
  var App = (C.Plugins && C.Plugins.App) ? C.Plugins.App : (C.Plugins ? C.Plugins.App : null);
  // 原生 App 插件由 cap sync 注入（capacitor.plugins.json 含 App）。拿不到就静默退出，绝不抛错。
  if (!App || typeof App.addListener !== 'function') {
    console.warn('[mobile-back] Capacitor App 插件不可用（需 npx cap sync 重新生成），返回键走系统默认');
    return;
  }

  // 环境标记：其它模块可据此判断"Capacitor 套壳 APK"（既非浏览器也非 PWA）。
  window.__YJ_MOBILE__ = true;

  /* ---- 弹层幂等关闭：去掉开合类 + 清 inline display，二者都安全且可重复 ---- */
  function closeOne(el) {
    if (!el) return false;
    try {
      var cs = (typeof getComputedStyle === 'function') ? getComputedStyle(el) : null;
      var display = cs ? cs.display : 'none';
      // 已不可见就跳过；可见的才需要关。
      if (display === 'none') {
        // 某些弹层用 display:flex/block 但被 ancestor 遮住——保守起见仍标记为"已关"，返回 true
        // 避免重复关闭同一层导致误退。
        return true;
      }
      if (el.classList) {
        el.classList.remove('show', 'al-open', 'open', 'is-open');
      }
      el.style.display = 'none';
      return true;
    } catch (e) {
      return false;
    }
  }

  // 按"最上层优先"的顺序尝试关闭；命中一个就停（一次返回只退一层，符合直觉）。
  function closeTopOverlay() {
    var sel = [
      '#alEditModal',              // 舆图编辑弹窗（z 最高）
      '.ui-dialog',               // 应用内对话框
      '#fbModal',                 // 文件工坊
      '.ctx-panel',              // 剧情上下文
      '.mc-modules',            // 小云模块二级面板
      '#atlasLibraryOverlay',     // 世界舆图资料库
      '.ad-overlay',             // 五线深度舆图下钻
      '.ce-overlay',            // 实体编辑器
      '.config-overlay',        // 配置弹层
      '.sheet-overlay',          // 工具箱抽屉
      '.modal-overlay'           // 通用弹窗
    ];
    for (var i = 0; i < sel.length; i++) {
      var els = document.querySelectorAll(sel[i]);
      for (var j = 0; j < els.length; j++) {
        var el = els[j];
        var cs = (typeof getComputedStyle === 'function') ? getComputedStyle(el) : null;
        var visible = cs && cs.display !== 'none';
        // 类驱动的弹层（.show/.al-open/.open）即使此刻 display 已是 none 也算"开合态残留"，
        // 一并清掉，避免下次返回时误判"还有层开着"而反复空关、退不进子页。
        var classOpen = el.classList &&
          (el.classList.contains('show') || el.classList.contains('al-open') ||
           el.classList.contains('open') || el.classList.contains('is-open'));
        if (visible || classOpen) {
          closeOne(el);
          return true;   // 关了一层即视为本次返回已被消费
        }
      }
    }
    return false;
  }

  function onBack(evt) {
    var canGoBack = !!(evt && evt.canGoBack);
    try {
      // ① 有弹层/抽屉开着 → 先退回它（最符合手机直觉：返回=关当前浮层）
      if (closeTopOverlay()) { return; }
      // ② WebView 还有子页历史 → 退回上一级页面（如 settings → opening）
      if (canGoBack) {
        // 用系统历史退栈，尊重真实导航；失败则兜底回封面。
        if (typeof window.history === 'object' && window.history.back) {
          window.history.back();
        } else {
          location.href = 'opening.html';
        }
        return;
      }
      // ③ 已在首页/无子页 → 才真正退出 App
      if (typeof App.exitApp === 'function') { App.exitApp(); }
    } catch (e) {
      // 任何意外都降级到"尝试关闭/退出"，绝不把异常抛回 WebView 崩掉。
      try { if (typeof App.exitApp === 'function') { App.exitApp(); } } catch (e2) { /* 兜底兜底 */ }
    }
  }

  // 幂等：重复加载页面/模块时不重复挂监听。
  if (!window.__YJ_BACK_WIRED__) {
    window.__YJ_BACK_WIRED__ = true;
    App.addListener('backButton', onBack).catch(function (e) {
      console.warn('[mobile-back] backButton 监听注册失败，走系统默认返回', e);
    });
  }
})();
