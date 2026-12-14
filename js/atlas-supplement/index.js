/* 云境 · 舆图补录数据加载器
 * 自动生成：scripts/dlc/split-atlas-supplement.mjs
 * 主体世界的补录数据在 _core.js；DLC 世界的在 <genre>.js，
 * 装扩展包时由包内代码直接挂载（无需再请求本文件）。 */
(function(){
"use strict";
var loaded = {};
function ensure(genre, cb) {
  if (!genre) { if (cb) cb(false); return; }
  if (window.ATLAS_SUPPLEMENT && window.ATLAS_SUPPLEMENT[genre]) { if (cb) cb(true); return; }
  if (loaded[genre]) { if (cb) cb(true); return; }
  loaded[genre] = true;
  var s = document.createElement("script");
  s.src = "js/atlas-supplement/" + genre + ".js" + (window.YJ_ASSET_V || "");
  s.onload = function () { if (cb) cb(!!(window.ATLAS_SUPPLEMENT && window.ATLAS_SUPPLEMENT[genre])); };
  s.onerror = function () { if (cb) cb(false); };
  (document.head || document.documentElement).appendChild(s);
}
window.ATLAS_SUPPLEMENT_LOADER = { ensure: ensure };
})();
