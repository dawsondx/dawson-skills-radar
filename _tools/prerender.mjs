#!/usr/bin/env node
/**
 * _tools/prerender.mjs —— 构建期首页静态注入（零依赖）
 *
 * 做四件事，全部幂等，可以反复跑：
 *   1. 把「推荐排序」前 24 张卡片直接写进 index.html 的 #grid，首屏不用等 JS 就有内容
 *   2. 编译站级 JSON-LD（@graph：WebSite + Person + CollectionPage + FAQPage + 精选 24 条 ItemList），
 *      大幅瘦身首页 HTML 并让全部条目回指 /skill/<id>/ 独立详情页
 *   3. 在 #grid 后补一份 <noscript> 全量目录（全部指向 /guides/ 与 /skill/<id>/），给百度/搜狗兜底
 *   4. 在 <footer> 上方注入静态全站目录导航区（场景选型指南 + 分类 + 创作者 + 关于页），确保爬虫 1 跳直达全站
 *
 * 用法：
 *   node _tools/prerender.mjs            # 写入 site/index.html
 *   node _tools/prerender.mjs --check    # 只校验，不写盘（CI 可用）
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { CLIENT_VERSION } from '../skills/dawson-skills-radar/scripts/catalog.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML_PATH = path.join(ROOT, 'site', 'index.html');
const DATA_PATH = path.join(ROOT, 'site', 'assets', 'js', 'data.js');
const DEMO_PATH = path.join(ROOT, 'site', 'assets', 'js', 'demo-images.js');
const ART_PATH = path.join(ROOT, 'site', 'assets', 'js', 'cover-art.js');
const TPL_PATH = path.join(ROOT, 'site', 'assets', 'js', 'card-template.js');
const GUIDES_CFG_PATH = path.join(ROOT, '_tools', 'guides-config.json');

const TOP_COUNT = 24;
const CHECK_ONLY = process.argv.includes('--check');
const SITE_URL = 'https://skills.dawsondx.top/';
const SEO_MARK_A = '<!--PRERENDER:SEO:START-->';
const SEO_MARK_B = '<!--PRERENDER:SEO:END-->';
const NOS_MARK_A = '<!--PRERENDER:NOSCRIPT:START-->';
const NOS_MARK_B = '<!--PRERENDER:NOSCRIPT:END-->';
const DIR_MARK_A = '<!--PRERENDER:DIR:START-->';
const DIR_MARK_B = '<!--PRERENDER:DIR:END-->';

/* ---------- 加载数据与模板（同一个沙箱，模拟浏览器 window） ---------- */
function loadSandbox() {
  const files = [DATA_PATH, TPL_PATH];
  if (fs.existsSync(DEMO_PATH)) files.splice(1, 0, DEMO_PATH);
  if (fs.existsSync(ART_PATH)) files.splice(files.length - 1, 0, ART_PATH);
  for (const f of files) {
    if (!fs.existsSync(f)) throw new Error('缺少文件：' + path.relative(ROOT, f));
  }
  const sandbox = {};
  vm.createContext(sandbox);
  Object.defineProperty(sandbox, 'window', { value: sandbox, writable: true, configurable: true });
  files.forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox, { filename: path.basename(f) }));
  return sandbox;
}

const sb = loadSandbox();
const SKILLS = sb.SKILLS || [];
const CATS = sb.CATS || [];
const AUTHORS = sb.AUTHORS || [];
const UPS = sb.UPS || {};
const UPS_AT = sb.UPS_FETCHED || '';
const CT = sb.CardTemplate;
const GUIDES = (JSON.parse(fs.readFileSync(GUIDES_CFG_PATH, 'utf8')).guides || []);

if (!SKILLS.length) throw new Error('data.js 里没有 SKILLS');
if (!CT) throw new Error('card-template.js 没有导出 CardTemplate');

/* ---------- 补齐 app.js 运行时才算的派生字段 ---------- */
const CAT_MAP = {};
CATS.forEach((c) => { CAT_MAP[c.key] = c; });
const AUTHOR_MAP = {};
AUTHORS.forEach((a) => { AUTHOR_MAP[a.owner.toLowerCase()] = a; });

const NOW = new Date();
const DEMO_IMGS = sb.DEMO_IMGS || {};
SKILLS.forEach((s) => {
  if (!s.img && DEMO_IMGS[s.id]) s.img = DEMO_IMGS[s.id];
  s.owner = s.repo.split('/')[0];
  s.author = AUTHOR_MAP[s.owner.toLowerCase()] || null;
  s.catName = (CAT_MAP[s.cat] || {}).name || s.cat;
  const u = UPS[s.repo] || [];
  s.upd = u[0] || '';
  s.ver = u[1] || '';
  s.verAt = u[2] || '';
  s.days = CT.daysSince(s.upd, NOW);
});

const repoUrl = (s) => 'https://github.com/' + s.repo + (s.path ? '/' + s.path : '');
const skillUrl = (s) => `${SITE_URL}skill/${encodeURIComponent(s.id)}/`;
const nSkills = SKILLS.length;
const nImgs = SKILLS.filter((s) => s.img).length;
const activeAuthors = AUTHORS.filter((a) =>
  SKILLS.some((s) => s.owner.toLowerCase() === a.owner.toLowerCase())
);
const nAuthors = activeAuthors.length;

/* ---------- 1. 首屏卡片 ---------- */
const ordered = CT.recommendOrder(SKILLS, CATS.map((c) => c.key), { seedDate: UPS_AT });
const top = ordered.slice(0, TOP_COUNT);
if (top.length < TOP_COUNT) {
  console.warn(`⚠ 只有 ${top.length} 条数据，不足 ${TOP_COUNT} 张`);
}

const gridInner =
  '\n    <!-- 构建期生成：node _tools/prerender.mjs 会整段重写，别手改 -->\n    ' +
  top.map((s) => CT.cardHTML(s, { cat: CAT_MAP[s.cat], mark: '' })).join('\n    ') +
  '\n  ';

/* ---------- 2. 首页 JSON-LD（瘦身聚焦：WebSite + Person + CollectionPage + FAQPage + 精选 24 条 ItemList） ---------- */
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const byId = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
const siteDesc = `收录 ${nSkills} 个开源 Agent Skills，精选 ${nAuthors} 位创作者与官方仓库，按产出物分类：做 PPT、去 AI 味、画架构图、省 Token、公众号排版、做视频、管知识。附真实效果预览，支持 Claude Code、Cursor、Codex、Gemini CLI 一键安装。`;

const priorityGuides = GUIDES.filter((g) => g.priority);
const faqEntries = [
  {
    q: 'dawson-skills-radar（skills.dawsondx.top）是什么网站？',
    a: `dawson-skills-radar（${SITE_URL}）是面向 Claude Code、Cursor、Codex、Gemini CLI 等 AI Agent 的开源 Skills 中文精选导航库，由 Dawson 维护。目前收录 ${nSkills} 张技能卡片，来自 ${new Set(SKILLS.map(s => s.repo.toLowerCase())).size} 个独立仓库，按「最终交付物」分为 ${CATS.length} 大类，提供真实效果预览、中文人话说明、${GUIDES.length} 篇场景选型对比指南与一键安装命令，数据快照每日自动同步。`
  },
  ...priorityGuides.map((g) => ({
    q: `AI Agent / Claude Code ${g.shortTitle}有哪些好用的开源 Skill 推荐？`,
    a: `${g.tldr} 完整横向对比表与一键安装命令见专题指南：${SITE_URL}guides/${encodeURIComponent(g.slug)}/。`
  }))
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}#website`,
      name: 'dawson-skills-radar',
      alternateName: ['开源 Agent Skills 精选库'],
      url: SITE_URL,
      inLanguage: 'zh-CN',
      description: siteDesc,
      publisher: { '@id': `${SITE_URL}#person` },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${SITE_URL}?q={search_term_string}`
        },
        'query-input': 'required name=search_term_string'
      }
    },
    {
      '@type': 'Person',
      '@id': `${SITE_URL}#person`,
      name: 'Dawson',
      alternateName: 'Dawson聊AI提效',
      url: 'https://view.dawsondx.top/',
      sameAs: [
        'https://view.dawsondx.top/',
        'https://github.com/dawsondx',
        'https://github.com/dawsondx/dawson-skills-radar'
      ]
    },
    {
      '@type': 'CollectionPage',
      '@id': `${SITE_URL}#webpage`,
      url: SITE_URL,
      name: `dawson-skills-radar · ${nSkills} 个开源 Agent Skills 精选库`,
      description: siteDesc,
      inLanguage: 'zh-CN',
      isPartOf: { '@id': `${SITE_URL}#website` },
      author: { '@id': `${SITE_URL}#person` },
      ...(UPS_AT ? { dateModified: UPS_AT } : {}),
      about: ['Agent Skills', 'Claude Code Skills', 'Cursor Skills', 'Codex Skills', 'Gemini CLI Skills'],
      mainEntity: { '@id': `${SITE_URL}#itemlist` }
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}#faq`,
      mainEntity: faqEntries.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    },
    {
      '@type': 'ItemList',
      '@id': `${SITE_URL}#itemlist`,
      name: `dawson-skills-radar · 首屏精选 ${top.length} 个开源 Agent Skills（全站共 ${nSkills} 个）`,
      description: siteDesc,
      numberOfItems: top.length,
      itemListElement: top.map((s, i) => {
        const item = {
          '@type': 'SoftwareSourceCode',
          name: s.name,
          description: s.desc,
          url: skillUrl(s),
          codeRepository: repoUrl(s),
          applicationCategory: s.catName,
          keywords: s.tags.concat(s.catName).join(', ')
        };
        if (s.author) {
          item.author = {
            '@type': s.author.kind === 'official' ? 'Organization' : 'Person',
            name: s.author.name,
            url: `${SITE_URL}author/${encodeURIComponent(s.owner.toLowerCase())}/`
          };
        }
        return { '@type': 'ListItem', position: i + 1, item };
      })
    }
  ]
};
const jsonLdText = JSON.stringify(jsonLd).replace(/<\//g, '<\\/');
const seoBlock = `${SEO_MARK_A}\n<script type="application/ld+json">\n${jsonLdText}\n</script>\n${SEO_MARK_B}`;

/* ---------- 3. noscript 全量目录（给百度/搜狗兜底，全部链接回指本站静态页） ---------- */
const nosGuides = GUIDES.map((g) => {
  const pickLinks = (g.items || [])
    .map((it) => byId[it.id])
    .filter(Boolean)
    .slice(0, 5)
    .map((s) => `<a href="/skill/${escapeHtml(encodeURIComponent(s.id))}/">${escapeHtml(s.name)}</a>`)
    .join(' · ');
  return `      <li><strong><a href="/guides/${escapeHtml(encodeURIComponent(g.slug))}/">${escapeHtml(g.title)}</a></strong>：${escapeHtml(g.tldr)}（代表：${pickLinks}）</li>`;
}).join('\n');

const nosFaqs = faqEntries.map((f) =>
  `      <dt>${escapeHtml(f.q)}</dt>\n      <dd>${escapeHtml(f.a)}</dd>`
).join('\n');

const nosBlock = `${NOS_MARK_A}
<noscript>
  <section class="seo-index" aria-label="dawson-skills-radar 场景选型与全部目录">
    <h2>十大高频场景开源 Skill 选型指南</h2>
    <ul>
${nosGuides}
    </ul>
    <h2>常见问题（FAQ）</h2>
    <dl>
${nosFaqs}
    </dl>
    <h2>全部收录的开源 Agent Skills（共 ${nSkills} 个）</h2>
    <p class="seo-index-note">以下为全量静态目录，每条均可直达独立详情页与安装说明；亦可访问 <a href="/guides/">场景选型指南</a>、<a href="/about/">关于本站</a> 或 <a href="/llms.txt">llms.txt</a>。</p>
    <ul>
${SKILLS.map((s) => {
  const meta = [s.catName, s.author ? s.author.name : '', s.stars ? '★ ' + s.stars : '']
    .filter(Boolean)
    .join(' · ');
  const href = `/skill/${encodeURIComponent(s.id)}/`;
  return `      <li><a href="${escapeHtml(href)}">${escapeHtml(s.name)}</a>（<a href="${escapeHtml(repoUrl(s))}" rel="noopener">GitHub</a>）：${escapeHtml(s.desc)}<span class="seo-meta">（${escapeHtml(meta)}）</span></li>`;
}).join('\n')}
    </ul>
  </section>
</noscript>
${NOS_MARK_B}`;

/* ---------- 4. 静态全站目录导航区（页脚上方，确保爬虫与用户 1 跳直达全站矩阵） ---------- */
const dirBlock = `${DIR_MARK_A}
<section class="site-dir" aria-label="全站专题、分类与创作者直达索引">
  <div class="site-dir-box">
    <div class="site-dir-head">
      <h3>专题指南与全站索引</h3>
      <a href="/guides/">查看全部 ${GUIDES.length} 篇场景选型指南 →</a>
    </div>
    <div class="site-dir-rows">
      <div class="site-dir-row">
        <span class="site-dir-k">场景选型指南</span>
        <div class="site-dir-links">
          ${GUIDES.map((g) => `<a href="/guides/${escapeHtml(encodeURIComponent(g.slug))}/"${g.priority ? ' class="sd-hot"' : ''}>${escapeHtml(g.shortTitle)}</a>`).join('')}
        </div>
      </div>
      <div class="site-dir-row">
        <span class="site-dir-k">按产出物分类</span>
        <div class="site-dir-links">
          ${CATS.map((c) => `<a href="/category/${escapeHtml(encodeURIComponent(c.key))}/">${escapeHtml(c.name)}</a>`).join('')}
        </div>
      </div>
      <div class="site-dir-row">
        <span class="site-dir-k">精选创作者</span>
        <div class="site-dir-links">
          ${activeAuthors.map((a) => `<a href="/author/${escapeHtml(encodeURIComponent(a.owner.toLowerCase()))}/">${escapeHtml(a.name)}</a>`).join('')}
        </div>
      </div>
      <div class="site-dir-row">
        <span class="site-dir-k">站点与接口</span>
        <div class="site-dir-links">
          <a href="/about/">关于与收录标准</a>
          <a href="/llms.txt">llms.txt（AI 索引）</a>
          <a href="/llms-full.txt">llms-full.txt（全量清单）</a>
          <a href="/api/skills.json">skills.json</a>
          <a href="/sitemap.xml">sitemap.xml</a>
        </div>
      </div>
    </div>
  </div>
</section>
${DIR_MARK_B}`;

/* ---------- 写入 index.html ---------- */
let html = fs.readFileSync(HTML_PATH, 'utf8');
const before = html;

function replaceGridInner(src, inner) {
  const open = src.indexOf('<div class="grid" id="grid"');
  if (open < 0) throw new Error('index.html 里找不到 <div class="grid" id="grid">');
  const start = src.indexOf('>', open) + 1;
  let depth = 1;
  let i = start;
  while (i < src.length) {
    const nextOpen = src.indexOf('<div', i);
    const nextClose = src.indexOf('</div>', i);
    if (nextClose < 0) break;
    if (nextOpen >= 0 && nextOpen < nextClose) { depth++; i = nextOpen + 4; }
    else { depth--; i = nextClose + 6; if (depth === 0) break; }
  }
  if (depth !== 0) throw new Error('#grid 容器标签不配平，请检查 index.html');
  return src.slice(0, start) + inner + src.slice(i - 6);
}
html = replaceGridInner(html, gridInner);

function replaceMarkedBlock(src, markA, markB, block, fallbackAnchor) {
  if (src.indexOf(markA) >= 0) {
    return src.replace(
      new RegExp(markA.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?' +
        markB.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      block
    );
  }
  const idx = src.indexOf(fallbackAnchor);
  if (idx < 0) throw new Error(`index.html 里找不到 ${fallbackAnchor}`);
  return src.slice(0, idx) + block + '\n' + src.slice(idx);
}

html = replaceMarkedBlock(html, NOS_MARK_A, NOS_MARK_B, nosBlock, '</main>');
html = replaceMarkedBlock(html, SEO_MARK_A, SEO_MARK_B, seoBlock, '</head>');
html = replaceMarkedBlock(html, DIR_MARK_A, DIR_MARK_B, dirBlock, '<footer>');

/* 静态数字跟上数据 */
function setNum(src, id, val) {
  const re = new RegExp('(id="' + id + '"[^>]*>)\\d+');
  return re.test(src) ? src.replace(re, '$1' + val) : src;
}
html = setNum(html, 'stat-total', nSkills);
html = setNum(html, 's1', nSkills);
html = setNum(html, 's2', nImgs);
html = setNum(html, 's3', CATS.length);
html = setNum(html, 's4', nAuthors);
html = setNum(html, 'hero-total', nSkills);
html = html.replace(/(<title>dawson-skills-radar · )\d+( 个开源 Agent Skills 精选库)/, `$1${nSkills}$2`);
html = html.replace(/(收录 )\d+( 个开源 Agent Skills，精选 )\d+( 位创作者)/, `$1${nSkills}$2${nAuthors}$3`);
html = html.replace(/(筛出 )\d+( 个开源 Agent Skills)/, `$1${nSkills}$2`);
html = html.replace(/(content=")\d+( 个开源 Agent Skills)/g, `$1${nSkills}$2`);
html = html.replace(/(content="dawson-skills-radar · )\d+( 个开源 Agent Skills 精选库")/g, `$1${nSkills}$2`);
html = html.replace(/(id="result-text">共 )\d+( 个)/, `$1${nSkills}$2`);
html = html.replace(/(id="result-text">展示 <b>)\d+(<\/b> 个（共收录 <b>)\d+(<\/b> 个）)/, `$1${nSkills}$2${nSkills}$3`);
html = html.replace(/(id="author-label">全部 )\d+( 位作者)/, `$1${nAuthors}$2`);
html = html.replace(/(，共 )\d+( 个 skill；)/, `$1${nSkills}$2`);

html = html.replace(/<span class="strip-pill">[^<]*<\/span>/, `<span class="strip-pill">v${CLIENT_VERSION}</span>`);
if (/^\d{4}-\d{2}-\d{2}$/.test(UPS_AT)) {
  const [y, m, d] = UPS_AT.split('-');
  html = html
    .replace(/(<span class="brand-vol"[^>]*>)[^<]*(<\/span>)/, `$1${y}.${m}.${d}$2`)
    .replace(/(<span class="brand-vol"[^>]*title=")[^"]*(")/, `$1数据快照 · ${y} 年 ${+m} 月 ${+d} 日$2`);
}

if (html === before) {
  console.log('· 内容无变化，index.html 未改动');
} else if (CHECK_ONLY) {
  console.log('· 校验模式：index.html 需要重新生成（未写盘）');
  process.exitCode = 0;
} else {
  fs.writeFileSync(HTML_PATH, html, 'utf8');
  console.log('· 已写入 site/index.html');
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(
  `✅ 预渲染完成：首屏 ${top.length} 张卡片（共 ${nSkills} 条）` +
  ` · HTML ${kb(Buffer.byteLength(html, 'utf8'))} · JSON-LD ${kb(jsonLdText.length)} · 数据日期 ${UPS_AT || '未知'}`
);
