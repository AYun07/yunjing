#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""云境 v7.8.x · 文件桥授权修复 静态契约测试（零第三方依赖，纯文本断言）

覆盖三件事：
  ① file-bridge.js 授权失败路径全部有行动指引、无裸异常；
     并优先走 Electron 原生 dialog IPC（desktop() 检测 + 桌面读写分流）。
  ② client/electron/main.js + preload.js 提供原生 dialog IPC 全套通道，
     且含路径白名单、3MB 上限、写前备份、必须含 index.html。
  ③ release-notes.json 前置 4 条公告、current 唯一；settings.html 去掉「立即同步内容」。

每个断言失败打印原因，进程退出码非 0；全过打印摘要并退出 0。
用法：python test/file-bridge-authorize-test.py
"""
import json
import os
import sys

ROOT = os.environ.get("YJ_ROOT") or os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

fails = []
checks = 0


def ok(cond, msg):
    global checks
    checks += 1
    if not cond:
        fails.append(msg)


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


def has(text, needle, label):
    ok(needle in text, "%s：缺少 %r" % (label, needle))


# ---------- ① file-bridge.js ----------
fb = read("js/file-bridge.js")
has(fb, "function desktop()", "file-bridge 桌面检测")
has(fb, "window.YunJingDesktop", "file-bridge 桌面 IPC 命名空间")
has(fb, "fileChooseProject", "file-bridge 桌面选目录")
has(fb, "desktopMode", "file-bridge 桌面模式标记")
ok("authErrorText" in fb, "file-bridge 缺少授权错误分类器 authErrorText")
for token in ("NotAllowedError", "NotFoundError", "AbortError", "SecurityError"):
    has(fb, token, "file-bridge 失败路径分类")
# 无裸异常文案：不得出现把 e.message 直接拼接给用户
ok("授权失败：' + (e && e.message" not in fb,
   "file-bridge 仍有裸异常文案拼接（授权失败：e.message）")
has(fb, "authErrorText(e)", "file-bridge 授权失败走中文分类器")
# IndexedDB 失败不弹栈：idbSet / idbDel 均在 try 内且 console.warn 吞掉
ok(fb.count("await idbSet(KEY, h)") >= 1, "file-bridge 未持久化句柄")
ok("[swallowed] file-bridge" in fb, "file-bridge IndexedDB 失败未静默")

# ---------- ② Electron dialog IPC ----------
main = read("client/electron/main.js")
pre = read("client/electron/preload.js")
for ch in ("file-choose-project", "file-status", "file-list", "file-read", "file-write", "file-revoke"):
    has(main, "ipcMain.handle('%s'" % ch, "main.js IPC 通道")
    has(pre, "'%s'" % ch if ch not in ("file-choose-project",) else "file-choose-project", "preload IPC 通道")
has(main, "dialog.showOpenDialog", "main.js 原生 dialog")
has(main, "index.html", "main.js 选目录必须含 index.html")
has(main, "FB_MAX_WRITE", "main.js 3MB 上限")
has(main, "fbSafePath", "main.js 路径白名单")
has(main, ".yj-backups", "main.js 写前备份")
has(main, "abs.startsWith(root + path.sep)", "main.js 越界双重校验")
for api in ("fileChooseProject", "fileStatus", "fileList", "fileRead", "fileWrite", "fileRevoke"):
    has(pre, api, "preload 暴露 " + api)
# 内容更新事件
has(main, "sendContentUpdated", "main.js 内容更新通知")
has(pre, "onContentUpdated", "preload 内容更新订阅")

# ---------- ③ 公告 + 去内容同步 ----------
notes = read("release-notes.json")
data = json.loads(notes)
vers = data.get("versions", [])
ok(len(vers) >= 4, "公告不足 4 条")
ok([v.get("version") for v in vers[:4]] == ["v7.8.8", "v7.8.7", "v7.8.6", "v7.8.0"],
   "公告前 4 条版本不对")
cur = [v.get("version") for v in vers if v.get("current")]
ok(cur == ["v7.8.8"], "current 不唯一或不为 v7.8.8：%r" % cur)
ok(vers[0].get("date") == "2026-12-18", "v7.8.8 日期不对")
ok(all(v.get("current") is False for v in vers[1:]), "v7.7.0 及更早未置 current:false")

cfg = read("js/config-modal.js")
ok("云端同步 · 云起预设" not in cfg, "config-modal 仍有云端同步整块")
ok("yqSyncTip" not in cfg, "config-modal 仍有 yqSyncTip 渲染")
sync = read("js/yunqi-sync.js")
has(sync, "autoAfterContentUpdate", "yunqi-sync 静默同步入口")
has(sync, "AUTO_THROTTLE_MS", "yunqi-sync 节流")
has(sync, "updatefound", "yunqi-sync SW 更新触发")
has(sync, "onContentUpdated", "yunqi-sync 桌面更新触发")

st = read("settings.html")
ok("立即同步内容" not in st, "settings.html 仍有「立即同步内容」按钮")
ok("syncNowBtn" not in st, "settings.html 仍有 syncNowBtn")
has(st, "随版本更新自动到位", "settings.html 内容版本口径")

# ---------- 汇总 ----------
if fails:
    print("FAIL %d/%d" % (len(fails), checks))
    for m in fails:
        print("  - " + m)
    sys.exit(1)
print("PASS %d/%d 文件桥授权修复静态契约全部通过" % (checks, checks))
