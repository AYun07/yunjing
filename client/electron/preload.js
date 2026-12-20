/**
 * 云境桌面客户端 · 预加载桥 (v7.0.0)
 * 暴露只读客户端信息与更新契约；更新动作全部在主进程执行，渲染进程只发指令、拿结果。
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('YunJingDesktop', {
  // 只读信息：getInfo 保留给既有 UI，getClientInfo 为契约新别名
  getInfo: () => ipcRenderer.invoke('client-info'),
  getClientInfo: () => ipcRenderer.invoke('client-info'),

  // checkUpdate({silent?}) → { ok, currentVersion, latestVersion, hasUpdate, releasePage, error? }
  checkUpdate: (options) => ipcRenderer.invoke('client-check-update', options || {}),

  // autoUpdate() → { ok, action:install|show-folder|later|open-page|open-failed, downloadedTo?, verified?, error? }
  autoUpdate: () => ipcRenderer.invoke('client-auto-update'),

  // 内容层热更新：getSyncStatus() → { version, lastSync, state }；syncNow() → { action, ok, version, downloaded, skipped, errors }
  getSyncStatus: () => ipcRenderer.invoke('content-sync-status'),
  syncNow: () => ipcRenderer.invoke('content-sync-now'),

  // DR-110 更新进度：onUpdateProgress(cb) 返回取消订阅函数。
  // 回调收到 { phase, percent, detail, error?, errors? }，用于设置页实时进度条与错误详情。
  onUpdateProgress: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_e, payload) => { try { cb(payload); } catch(_){console.warn("[swallowed] preload",_)} };
    ipcRenderer.on('update-progress', handler);
    return () => { try { ipcRenderer.removeListener('update-progress', handler); } catch(_){console.warn("[swallowed] preload",_)} };
  },

  // v7.8.x：内容层更新完成事件（云起预设随版本静默同步用）。
  // onContentUpdated(cb) 返回取消订阅函数；回调收到 { version }。纯通知，不需渲染层发指令。
  onContentUpdated: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_e, payload) => { try { cb(payload); } catch(_){console.warn("[swallowed] preload",_)} };
    ipcRenderer.on('content-updated', handler);
    return () => { try { ipcRenderer.removeListener('content-updated', handler); } catch(_){console.warn("[swallowed] preload",_)} };
  },

  // v7.8.x：文件桥 · 原生目录授权（仅桌面端；渲染层能力检测后优先走这些通道）
  // 所有方法返回结构化 Promise，错误已由主进程转中文，不抛异常堆栈。
  fileChooseProject: () => ipcRenderer.invoke('file-choose-project'),
  fileStatus: () => ipcRenderer.invoke('file-status'),
  fileList: () => ipcRenderer.invoke('file-list'),
  fileRead: (rel) => ipcRenderer.invoke('file-read', rel),
  fileWrite: (rel, text) => ipcRenderer.invoke('file-write', rel, text),
  fileRevoke: () => ipcRenderer.invoke('file-revoke'),

  // 无边框窗口控制：与 main.js 的 win-* 通道一一对应，均返回 Promise
  minimizeWindow: () => ipcRenderer.invoke('win-minimize'),
  maximizeWindow: () => ipcRenderer.invoke('win-maximize'),   // Promise<{maximized}>
  closeWindow: () => ipcRenderer.invoke('win-close'),
  isMaximized: () => ipcRenderer.invoke('win-is-maximized'),  // Promise<boolean>

  isDesktop: true
});
