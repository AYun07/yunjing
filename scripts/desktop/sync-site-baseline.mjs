#!/usr/bin/env node
/**
 * 把仓库根的最新站点内容同步到 Electron 打包基线（build-resources/yunjing）。
 * 用于发版前刷新内置离线基线，避免"版本号升了但内置内容是旧的"假更新。
 *
 * 规则：
 * - 排除开发/构建/备份/测试快照目录与文件（与 gen-content-manifest 口径一致，另加媒体大包例外）
 * - v7.7.0 起：versions/、qa-visual-report/、_reports/、_legacy-screenshots/、
 *   assets/videos/（469MB）与 assets/map-art/（139MB）不进离线基线
 *   （前者是旧版本残留，后两类改由 App 首次联网按需下载/CDN 直取）
 * - 只覆盖"源存在"的文件；但会主动清理 PRUNE_DIRS 里已存在的旧条目，
 *   避免"源排除了、基线里却还留着"的假排除（APK 装不上/包太大的实际根因之一）
 * - 复制后打印每个变更文件，并校验关键文件存在
 * 用法：node scripts/desktop/sync-site-baseline.mjs [源根] [目标基线]
 */
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(process.argv[2] || process.cwd());
const DST = path.resolve(process.argv[3] || path.join(SRC, 'client/electron/build-resources/yunjing'));

const EXCLUDE_DIRS = new Set([
  'node_modules', '.git', '.codebuddy', '_bak', 'shots', 'shots-v6312', 'shots-v6314',
  'shots-v640', 'shots-v700', 'dist', 'build', 'client', 'scripts', 'tools', 'test',
  'tests', 'docs-src', '__pycache__', 'vendor', 'android-sdk',
  // v7.7.0 纯净发布：旧版本快照 / QA 报告 / 备份截图 / 大视频一律不进基线
  'versions', 'qa-visual-report', '_reports', '_legacy-screenshots', 'videos', 'map-art',
  // v7.7.1 DLC 化：dlc/ 下的包体与构建源都只存在于 GitHub 仓库（供玩家下载），
  // 不进安装包——否则 EXE 会因带上 32MB 扩展包而反增。
  // 注意 dlc/registry.json 要保留：客户端要拉它才知道有哪些扩展包。
  'dlc/packages', 'dlc/src'
]);

// 这些是"基线里即使已存在也必须删掉"的旧条目（保守复制不会自动删，必须显式清理）
const PRUNE_DIRS = [
  'versions', 'assets/videos', 'assets/map-art', 'docs/qa-visual-report', 'docs-src',
  '_reports', '_legacy-screenshots'
];
const EXCLUDE_FILES = new Set([
  'package-lock.json', 'pnpm-lock.yaml', '.env', '.env.local'
]);

function excluded(rel) {
  const parts = rel.split(/[\\/]/);
  for (const p of parts) {
    const lp = p.toLowerCase();
    if (EXCLUDE_DIRS.has(p) || EXCLUDE_DIRS.has(lp)) return true;
    if (lp.startsWith('_bak') || lp.startsWith('shots')) return true;
  }
  /* v7.7.1 DLC 化：扩展包与构建源只留在 GitHub 仓库（供玩家下载），
   * 不进安装包基线 —— 否则 EXE 体积因带上 32MB 扩展包而反增。
   * 按路径前缀排除（按段名匹配抓不到 dlc/packages/xxx.js）。
   * dlc/registry.json 保留：客户端要拉它才知道有哪些扩展包。 */
  const lowRel = rel.replace(/\\/g, "/").toLowerCase();
  if (lowRel.startsWith("dlc/packages/") || lowRel.startsWith("dlc/src/")) return true;
  const base = path.basename(rel);
  if (EXCLUDE_FILES.has(base)) return true;
  if (base.includes('_bak') || base.includes('_legacy')) return true;
  if (/\.log$/i.test(base)) return true;
  if (/\.(apk|zip|7z|exe|dmg)$/i.test(base)) return true;
  return false;
}

// 某些宿主给 fs.rmSync/rmdirSync/unlinkSync 挂了"移到回收站"钩子，删 469MB 的
// assets/videos 会 spawnSync 超时。改为「移出基线到隔离区」——非破坏性、可恢复，
// 且同样达到"不进 APK"的目的（只作用于白名单路径）。
const QUARANTINE = path.join(path.dirname(DST), '_pruned-baseline');
function hardDelete(abs) {
  const rel = path.relative(DST, abs);
  const dest = path.join(QUARANTINE, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let final = dest, i = 1;
  while (fs.existsSync(final)) final = dest + '.' + (i++);
  fs.renameSync(abs, final);
}

// 先清理目标基线里的旧残留，再做保守复制。只删白名单路径 + _bak/_legacy 目录，
// 不碰其它历史素材，避免误删。
function pruneDst() {
  if (!fs.existsSync(DST)) return;
  for (const rel of PRUNE_DIRS) {
    const target = path.join(DST, rel);
    if (fs.existsSync(target)) {
      hardDelete(target);
      console.log('  · 移出基线旧条目: ' + rel + ' → ' + QUARANTINE);
    }
  }
  function sweep(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const ent of entries) {
      const abs = path.join(dir, ent.name);
      const rel = path.relative(DST, abs).split(path.sep).join('/');
      const low = ent.name.toLowerCase();
      if (!ent.isDirectory()) {
        if (low.includes('_bak') || low.includes('_legacy')) {
          hardDelete(abs);
          console.log('  · 移出基线旧文件: ' + rel);
        }
        continue;
      }
      if (low.startsWith('_bak') || low.includes('_legacy') || low === 'versions' ||
          low === 'videos' || low === 'map-art') {
        hardDelete(abs);
        console.log('  · 移出基线旧条目: ' + rel);
      } else sweep(abs);
    }
  }
  sweep(DST);
}

let copied = 0, skipped = 0, bytes = 0;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    const rel = path.relative(SRC, abs).split(path.sep).join('/');
    if (excluded(rel)) { skipped++; continue; }
    if (ent.isDirectory()) { walk(abs); continue; }
    if (ent.isSymbolicLink()) { skipped++; continue; }
    const dst = path.join(DST, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const st = fs.statSync(abs);
    fs.copyFileSync(abs, dst);
    fs.utimesSync(dst, st.atime, st.mtime);
    copied++; bytes += st.size;
  }
}

console.log('源:', SRC);
console.log('目标:', DST);
pruneDst();
walk(SRC);
console.log(`复制 ${copied} 个文件（${(bytes / 1024 / 1024).toFixed(1)}MB），跳过 ${skipped} 项`);

// 关键文件校验
const CRITICAL = [
  'index.html', 'opening.html', 'studio.html', 'settings.html', 'xiaoyun.html', 'sw.js',
  'release-notes.json', 'content-manifest.json', 'manifest.webmanifest',
  'js/config-modal.js', 'js/status-skins.js', 'js/desktop-shell.js', 'css/occlusion-fix.css'
];
let bad = 0;
for (const f of CRITICAL) {
  if (!fs.existsSync(path.join(DST, f))) { console.error('✗ 关键文件缺失: ' + f); bad++; }
}
if (bad) { console.error(`基线校验失败：${bad} 个关键文件缺失`); process.exit(1); }
const sw = fs.readFileSync(path.join(DST, 'sw.js'), 'utf8').match(/SW_VER = '([^']+)'/);
const mf = JSON.parse(fs.readFileSync(path.join(DST, 'content-manifest.json'), 'utf8'));
console.log('✓ 基线 SW_VER:', sw ? sw[1] : '?');
console.log('✓ 基线 content-manifest version:', mf.version);
console.log('✅ 基线同步完成');
