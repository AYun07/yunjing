/* 云境 v7.7.0 · 外部资源按需加载引导
   ------------------------------------------------------------------
   背景：APK 内嵌 469MB 小云动作视频 + 139MB 地图底图，导致手机/平板安装失败、
   包体 695MB。v7.7.0 起这两类资源不进安装包，运行时按原相对路径从 GitHub CDN
   拉取，首选 CDN 失败自动回退 raw.githubusercontent。

   策略：
   · 地图底图（assets/map-art/*）：直接把相对路径改写成 CDN 绝对 URL，靠 CDN +
     浏览器 HTTP 缓存复用；离线时各调用点自带矢量地形/隐藏兜底，不影响交互。
   · 小云动作视频（assets/videos/*）：YJVideo.resolve() 先查 Cache Storage，
     未命中则联网下载并缓存到本地，之后用 blob URL 播放 —— 即"首次联网按需下载"。
     下载失败时回退 CDN 直链，仍有机会播放；彻底断网则回退静态立绘。

   对外 API：
   · window.YJAsset(rel)            相对路径 → CDN 绝对 URL（非外部资源原样返回）
   · window.YJVideo.url(rel)        同上
   · window.YJVideo.resolve(rel,cb) 异步解析为可播放 URL（带本机缓存）
   · window.YJVideo.prefetch(rel)   预热缓存（返回 Promise）

   无网络时：文字、对话、存档、地图交互全部正常，仅视频不播、底图回退。 */
(function () {
  'use strict';

  var CDN = [
    'https://gcore.jsdelivr.net/gh/AYun07/yunjing@main/',
    'https://cdn.jsdelivr.net/gh/AYun07/yunjing@main/',
    'https://raw.githubusercontent.com/AYun07/yunjing/main/'
  ];
  var EXTERNAL_RE = /(?:^|\/)(?:assets\/(?:videos|map-art)\/)/;
  var CACHE_NAME = 'yunjing-external-v1';

  function norm(rel) {
    return String(rel).replace(/^\.\//, '').replace(/^\//, '');
  }

  function url(rel) {
    if (typeof rel !== 'string') return rel;
    var p = norm(rel);
    if (!EXTERNAL_RE.test(p)) return rel;
    return CDN[0] + p;
  }

  function fetchOne(u, ms) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (!settled) { settled = true; reject(new Error('timeout')); }
      }, ms || 15000);
      try {
        fetch(u, { mode: 'cors' }).then(function (r) {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (!r.ok) reject(new Error('HTTP ' + r.status)); else resolve(r);
        }).catch(function (e) {
          if (!settled) { settled = true; clearTimeout(timer); reject(e); }
        });
      } catch (e) {
        if (!settled) { settled = true; clearTimeout(timer); reject(e); }
      }
    });
  }

  function fetchAny(rel) {
    var p = norm(rel);
    var i = 0;
    function next() {
      if (i >= CDN.length) return Promise.reject(new Error('all sources failed'));
      var u = CDN[i++] + p;
      return fetchOne(u).catch(next);
    }
    return next();
  }

  function store(rel, response) {
    if (!window.caches) return Promise.resolve();
    return caches.open(CACHE_NAME).then(function (c) {
      return c.put(rel, response.clone());
    }).catch(function () { /* 缓存配额满：忽略，视频仍可直链播放 */ });
  }

  function prefetch(rel) {
    return fetchAny(rel).then(function (r) { return store(rel, r); });
  }

  function resolve(rel, cb) {
    var remote = url(rel);
    if (remote === rel || !window.caches || typeof URL.createObjectURL !== 'function') {
      cb(remote);
      return;
    }
    caches.open(CACHE_NAME).then(function (c) {
      return c.match(rel).then(function (hit) {
        if (hit) return hit.blob();
        return fetchAny(rel).then(function (r) {
          store(rel, r); /* 不等待 */
          return r.blob();
        });
      });
    }).then(function (blob) {
      cb(blob && blob.size ? URL.createObjectURL(blob) : remote);
    }).catch(function () {
      cb(remote);
    });
  }

  window.YJAsset = url;
  window.YJVideo = { url: url, resolve: resolve, prefetch: prefetch, cacheName: CACHE_NAME };
})();
