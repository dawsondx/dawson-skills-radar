#!/usr/bin/env node
/**
 * _tools/fetch-skillmd.mjs —— 抓每个仓库的 SKILL.md 源码（零依赖）
 *
 * 抽屉里第二个 tab「SKILL.md 源码透视」用。仓库未必有，所以：
 *   · 优先精确目录下的 SKILL.md / skill.md / SKILL.MD
 *   · 子条目只尝试对应分支、目录，避免拿错合集说明
 *   · 全都没命中就退一步抓 README，洗成可读的纯文本摘要（丢掉 <img> / 徽章 /
 *     代码块 / 链接语法），前端用正文排版展示，不再把 HTML 源码当「节选」给用户看
 * SKILL.md 截前 24 行 / 2KB；README 扫全篇取前 18 句有意义正文 / 2KB。
 *
 * 用法：
 *   node _tools/fetch-skillmd.mjs                 # 全量
 *   node _tools/fetch-skillmd.mjs --limit 10      # 先试 10 个
 *   node _tools/fetch-skillmd.mjs --ids a,b       # 指定条目
 *   node _tools/fetch-skillmd.mjs --dry           # 只统计，不写盘
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { polishReadme } from './readme-clean.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_PATH = path.join(ROOT, 'site', 'assets', 'js', 'data.js');
const OUT_JS = path.join(ROOT, 'site', 'assets', 'js', 'skillmd.js');
const OUT_INDEX = path.join(ROOT, 'site', 'assets', 'js', 'skillmd-index.js');
const OUT_JSON = path.join(ROOT, '_data', 'skillmd.json');

const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const DRY = flag('--dry');
const LIMIT = Number(val('--limit', 0)) || 0;
const ONLY = (val('--ids', '') || '').split(',').filter(Boolean);

const CONCURRENCY = 8;
const MAX_LINES = 24;
const MAX_BYTES = 2 * 1024;
const README_KEEP = 18;
const UA = 'Mozilla/5.0 (compatible; dawson-skills-radar-skillmd/1.0; +https://skills.dawsondx.top/)';

function loadSkills() {
  const sb = {};
  vm.createContext(sb);
  Object.defineProperty(sb, 'window', { value: sb, writable: true, configurable: true });
  vm.runInContext(fs.readFileSync(DATA_PATH, 'utf8'), sb, { filename: 'data.js' });
  return sb.SKILLS || [];
}

async function getText(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, 'accept': 'text/plain, */*' },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) return null;
      const txt = await res.text();
      // 有些仓库把 HTML 错误页当 200 返，排掉
      if (/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(txt)) return null;
      if (txt.length < 40) return null;
      return txt;
    } catch (e) {
      if (attempt === 1) return null;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  return null;
}

function clip(txt) {
  let t = txt.replace(/\r\n/g, '\n').split('\n').slice(0, MAX_LINES).join('\n');
  if (Buffer.byteLength(t, 'utf8') > MAX_BYTES) {
    t = Buffer.from(t, 'utf8').subarray(0, MAX_BYTES).toString('utf8').replace(/\n[^\n]*$/, '') + '\n…';
  }
  return t.trimEnd() + '\n';
}

/* README 不能直接截前 N 行：很多仓库开头是一整屏 <img> / <p align="center"> / 徽章，
   截出来就是一堆 HTML 源码，看着像代码、读不出信息。这里把它洗成「可读的纯文本摘要」。
   顺序很关键：**先剥标记、再判噪声**，否则 `<a>🇨🇳 简体中文</a> |` 这种语言栏
   会因为行首是 `<` 而躲过所有过滤规则。 */
function cleanReadme(txt) {
  const lines = txt.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;

  for (const raw of lines) {
    let l = raw.trim();
    if (!l) continue;
    if (/^(```|~~~)/.test(l)) { inCode = !inCode; continue; }
    if (inCode) continue;

    // ── 第一步：先把所有标记剥干净，拿到「人眼看到的文字」 ──
    l = l.replace(/<[^>]*>/g, '');                            // HTML 标签（含 <img> <p align>）
    l = l.replace(/!\[[^\]]*\]\([^)]*\)/g, '');              // Markdown 图片 / 徽章
    l = l.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');           // 链接只留锚文本（空锚文本会变成空串）
    l = l.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');           // 引用式链接
    l = l.replace(/\[([^\]]+)\]/g, '$1');                     // 残留方括号
    l = l.replace(/\]\([^)]*\)/g, '');                        // 跨行链接留下的孤立 ](url)
    l = l.replace(/\*\*|__|~~|`/g, '');                       // 强调 / 行内代码符号
    l = l.replace(/^#{1,6}\s+/, '');                          // 标题井号
    l = l.replace(/^\s*>\s*/, '');                            // 引用符号
    l = l.replace(/^\s*[-*+]\s+/, '· ');                      // 列表符号
    l = l.replace(/\s{2,}/g, ' ').trim();

    // ── 第二步：再按纯文本判噪声 ──
    if (!l || l.length < 8) continue;
    if (!/[\u4e00-\u9fa5a-zA-Z]/.test(l)) continue;           // 没有实际文字
    if (/^[.\-{}\[\]();:<>/\\|·～~_\s]+$/.test(l)) continue;   // 纯符号 / 分隔符
    if (/^https?:\/\/\S+$/.test(l)) continue;                 // 纯 URL
    if (/^[-=*_~]{3,}$/.test(l)) continue;                    // 分隔线
    if (/^\|?[\s:|-]+\|?$/.test(l)) continue;                 // 表格分隔行
    if (/shields\.io|badge\.fury|travis-ci|coveralls|codecov/i.test(l)) continue;
    if (/^\s*(\$\s|npm |npx |yarn |pnpm |pip |git |curl |brew )/.test(l)) continue; // 命令行
    // 语言切换栏 / 站点导航 / 分隔式链接列表
    if (/^[\u{1F1E6}-\u{1F1FF}\p{Extended_Pictographic}]/u.test(l)) continue;
    if (/^.{0,80}$/.test(l) && (l.match(/\|/g) || []).length >= 2) continue;
    if (/^\S+\s+·\s+\S+\s+·/.test(l)) continue;               // English · 简体中文 · 日本語
    if (/^(other projects|links|sponsors|contributors|table of contents|contents|navigation)$/i.test(l)) continue;
    if (/^(website|docs|demo|homepage|link|repository)\s*:\s*https?:/i.test(l)) continue;
    if (/^(if you find this useful|consider supporting|star this repo|follow me)/i.test(l)) continue;
    if (out.length && out[out.length - 1] === l) continue;    // 相邻重复

    out.push(l);
    if (out.length >= README_KEEP) break;
  }

  if (out.length < 2) return '';                             // 全是图，交给前端走空态
  // 二次抛光：提示块 / HTML 实体 / 语言栏 / 表格竖线 / 漏网井号，规则集中在 readme-clean.mjs
  return polishReadme(out.join('\n'));
}

function candidates(s) {
  const location = s.path ? s.path.replace(/^tree\//, '') : 'HEAD';
  const base = 'https://raw.githubusercontent.com/' + s.repo + '/' + location + '/';
  return ['SKILL.md','skill.md','SKILL.MD','README.md','readme.md','README.MD','README_CN.md','README.zh-CN.md']
    .map(f => ({ file: base + f, isReadme: /^readme/i.test(f) }));
}

async function work(s) {
  for (const c of candidates(s)) {
    const txt = await getText(c.file);
    if (!txt) continue;
    const text = c.isReadme ? cleanReadme(txt) : clip(txt);
    if (!text.trim()) continue;
    return {
      id: s.id,
      text,
      from: c.file.replace(/^https:\/\/raw\.githubusercontent\.com\//, '')
    };
  }
  return null;
}

function loadExistingSkillMd() {
  if (!fs.existsSync(OUT_JS)) return { found: {}, meta: {} };
  try {
    const sb = {};
    vm.createContext(sb);
    Object.defineProperty(sb, 'window', { value: sb, writable: true, configurable: true });
    vm.runInContext(fs.readFileSync(OUT_JS, 'utf8'), sb, { filename: 'skillmd.js' });
    return {
      found: Object.assign({}, sb.SKILLMD || {}),
      meta: Object.assign({}, sb.SKILLMD_FROM || {})
    };
  } catch (e) {
    throw new Error('现有源码快照无法读取，停止合并：' + e.message);
  }
}

async function main() {
  let list = loadSkills();
  if (flag('--ids') && (!ONLY.length || ONLY.some(id => !list.some(s => s.id === id)))) throw Error('请指定有效的 --ids');
  const activeIds = new Set(list.map(s => s.id));
  if (ONLY.length) list = list.filter((s) => ONLY.includes(s.id));
  if (LIMIT) list = list.slice(0, LIMIT);

  // 局部抓取（--ids / --limit）时必须先加载现有全量快照再增量合并，严禁覆盖清空其他条目
  const prev = loadExistingSkillMd();
  // 定时全量刷新时也保留暂时无法访问的仓库上次的有效内容。
  for (const key of Object.keys(prev.found)) {
    if (!activeIds.has(key) && !ONLY.length && !LIMIT) { delete prev.found[key]; delete prev.meta[key]; }
  }
  const found = prev.found;
  const meta = prev.meta;
  let done = 0, hits = 0, cursor = 0;

  async function runner() {
    while (cursor < list.length) {
      const s = list[cursor++];
      let r = null;
      try { r = await work(s); } catch (e) { /* 单条失败不影响整批 */ }
      done++;
      if (r) { found[r.id] = r.text; meta[r.id] = r.from; hits++; }
      else if (ONLY.length) console.warn(s.id + (found[s.id] ? ' 抓取失败，保留原快照' : ' 无可用快照'));
      if (done % 25 === 0 || done === list.length) {
        console.log(`  ${done}/${list.length} · 命中 ${hits}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, runner));

  console.log(`✅ SKILL.md 命中 ${hits}/${list.length}`);
  if (DRY) {
    console.log(Object.keys(meta).slice(0, 8).map((k) => k + ' ← ' + meta[k]).join('\n'));
    return;
  }

  const keys = Object.keys(found).sort();
  const body = keys.map((k) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(found[k])).join(',\n');
  const js = `/* SKILL.md 源码快照 —— 由 _tools/fetch-skillmd.mjs 生成，别手改\n` +
    `   命中 ${keys.length} 个仓库；SKILL.md 截前 ${MAX_LINES} 行，README 已洗成纯文本摘要。 */\n` +
    `window.SKILLMD = {\n${body}\n};\n` +
    `window.SKILLMD_FROM = ${JSON.stringify(meta, null, 0)};\n`;
  fs.mkdirSync(path.dirname(OUT_JS), { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JS, js, 'utf8');
  fs.writeFileSync(OUT_JSON, JSON.stringify({ texts: found, from: meta }, null, 2), 'utf8');
  // 轻量索引（几 KB）随首屏加载：只记「有没有 / 是 SKILL.md 还是 README」，
  // 真正的正文放在 skillmd.js 里，点开「源码透视」tab 才注入，别把几百 KB 压在首屏。
  const kind = {};
  keys.forEach((k) => { kind[k] = /\/SKILL\.md$/i.test(meta[k]) ? 'md' : 'readme'; });
  fs.writeFileSync(OUT_INDEX,
    `/* 源码快照索引 —— _tools/fetch-skillmd.mjs 生成。md=真 SKILL.md，readme=README 节选 */\n` +
    `window.SKILLMD_META = ${JSON.stringify(kind)};\n`, 'utf8');
  console.log(`· 已写入 site/assets/js/skillmd.js (${(Buffer.byteLength(js) / 1024).toFixed(1)} KB)`);
  console.log(`· 已写入 site/assets/js/skillmd-index.js (${Object.keys(kind).length} 条索引)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
