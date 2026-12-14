/* 云境 · 舆图校对数据按需加载器
 *
 * v7.7.1 · DLC 化：原先 41 界校对数据打成一个 1.3MB 的 atlas-verified-all.js，
 * 主体每次都要背它。DLC 化后改成：
 *   · 主体世界 → js/atlas-verified/<genre>.js（按需单世界加载）
 *   · DLC 世界 → 随扩展包下载，装包时由包内代码挂到 window.ATLAS_VERIFIED
 * 全量汇总文件移到 dlc/src/ 作为构建源与旧部署兼容兜底。
 */
(function () {
  "use strict";
  var loaded = {};
  function ensure(genre, cb) {
    if (!genre) { if (cb) cb(false); return; }
    if (window.ATLAS_VERIFIED && window.ATLAS_VERIFIED[genre]) { if (cb) cb(true); return; }
    if (loaded[genre]) { if (cb) cb(true); return; }
    loaded[genre] = true;
    var s = document.createElement("script");
    s.src = "js/atlas-verified/" + genre + ".js" + (window.YJ_ASSET_V || "");
    s.onload = function () { if (cb) cb(!!(window.ATLAS_VERIFIED && window.ATLAS_VERIFIED[genre])); };
    s.onerror = function () { if (cb) cb(false); };
    (document.head || document.documentElement).appendChild(s);
  }
  window.ATLAS_VERIFIED_LOADER = { ensure: ensure };
})();
