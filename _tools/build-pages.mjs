#!/usr/bin/env node
/**
 * _tools/build-pages.mjs —— P1 程序化静态页面矩阵生成器（零依赖）
 *
 * 从 site/assets/js/data.js + search-index.js + skillmd.js + pulse.js + _tools/guides-config.json
 * 构建全站独立可索引静态 HTML 页面（全部幂等，耗时 < 2 秒）：
 *   1. site/guides/index.html                —— 场景选型指南总览（1 页）
 *   2. site/guides/<slug>/index.html         —— 10 大高频场景选型对比页（TL;DR + 对比表 + FAQ Schema）
 *   3. site/category/<key>/index.html        —— 11 个产出物分类页
 *   4. site/author/<owner>/index.html        —— 精选创作者与官方作品集页
 *   5. site/skill/<id>/index.html            —— 全量 Skill 独立详情页（含 SKILL.md 摘要与 Top-5 同类替代）
 *   6. site/about/index.html                 —— 关于本站与收录方法论页（E-E-A-T 实体闭环）
 *
 * 用法：
 *   node _tools/build-pages.mjs              # 生成全部静态子页并做全站体检
 *   node _tools/build-pages.mjs --check      # 校验模式（不写盘）
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DIR = path.join(ROOT, 'site');
const DATA_PATH = path.join(SITE_DIR, 'assets', 'js', 'data.js');
const DEMO_PATH = path.join(SITE_DIR, 'assets', 'js', 'demo-images.js');
const TPL_PATH = path.join(SITE_DIR, 'assets', 'js', 'card-template.js');
const SKILLMD_PATH = path.join(SITE_DIR, 'assets', 'js', 'skillmd.js');
const SKILLMD_IDX_PATH = path.join(SITE_DIR, 'assets', 'js', 'skillmd-index.js');
const SEARCH_IDX_PATH = path.join(SITE_DIR, 'assets', 'js', 'search-index.js');
const PULSE_PATH = path.join(SITE_DIR, 'assets', 'js', 'pulse.js');
const GUIDES_CFG_PATH = path.join(ROOT, '_tools', 'guides-config.json');

export const SITE_URL = 'https://skills.dawsondx.top/';
const OG_COVER = `${SITE_URL}assets/brand/og-cover.png`;
const CSS_VER = '20261231r1';
const CHECK_ONLY = process.argv.includes('--check');

/* ---------- 加载全部快照数据 ---------- */
export function loadSiteBundle() {
  const files = [DATA_PATH, TPL_PATH];
  if (fs.existsSync(DEMO_PATH)) files.splice(1, 0, DEMO_PATH);
  if (fs.existsSync(SKILLMD_IDX_PATH)) files.push(SKILLMD_IDX_PATH);
  if (fs.existsSync(SKILLMD_PATH)) files.push(SKILLMD_PATH);
  if (fs.existsSync(SEARCH_IDX_PATH)) files.push(SEARCH_IDX_PATH);
  if (fs.existsSync(PULSE_PATH)) files.push(PULSE_PATH);

  const sb = {};
  vm.createContext(sb);
  Object.defineProperty(sb, 'window', { value: sb, writable: true, configurable: true });
  for (const f of files) {
    if (!fs.existsSync(f)) throw new Error('缺少文件：' + path.relative(ROOT, f));
    vm.runInContext(fs.readFileSync(f, 'utf8'), sb, { filename: path.basename(f) });
  }

  const SKILLS = sb.SKILLS || [];
  const CATS = sb.CATS || [];
  const AUTHORS = sb.AUTHORS || [];
  const UPS = sb.UPS || {};
  const UPS_FETCHED = sb.UPS_FETCHED || new Date().toISOString().slice(0, 10);
  const DEMO_IMGS = sb.DEMO_IMGS || {};
  const SKILLMD = sb.SKILLMD || {};
  const SKILLMD_META = sb.SKILLMD_META || {};
  const SEARCH_INDEX = sb.SEARCH_INDEX || { docs: {} };
  const PULSE_MAP = Object.fromEntries(((sb.PULSE && sb.PULSE.items) || []).map((p) => [p.id, p]));
  const CT = sb.CardTemplate;

  const CAT_MAP = Object.fromEntries(CATS.map((c) => [c.key, c]));
  const AUTHOR_MAP = Object.fromEntries(AUTHORS.map((a) => [a.owner.toLowerCase(), a]));

  for (const s of SKILLS) {
    if (!s.img && DEMO_IMGS[s.id]) s.img = DEMO_IMGS[s.id];
    s.owner = s.repo.split('/')[0];
    s.ownerSlug = s.owner.toLowerCase();
    s.author = AUTHOR_MAP[s.ownerSlug] || null;
    s.catObj = CAT_MAP[s.cat] || { key: s.cat, name: s.cat, color: '#888', desc: '' };
    s.catName = s.catObj.name;
    const u = UPS[s.repo] || [];
    s.upd = u[0] || '';
    s.ver = u[1] || '';
    s.verAt = u[2] || '';
    s.repoUrl = CT.repoUrl(s);
    s.installCli = CT.installCmd(s, 'npx');
    s.installClaude = CT.installCmd(s, 'claude');
    s.installCursor = CT.installCmd(s, 'cursor');
    s.installCodex = CT.installCmd(s, 'codex');
    s.installPrompt = CT.installPayload(s, 'prompt', 'npx');
    s.pagePath = `/skill/${encodeURIComponent(s.id)}/`;
    s.pageUrl = `${SITE_URL}skill/${encodeURIComponent(s.id)}/`;
    s.pulse = PULSE_MAP[s.id] || null;
    s.mdText = SKILLMD[s.id] || '';
    s.mdKind = SKILLMD_META[s.id] || '';
    const sdoc = (SEARCH_INDEX.docs && SEARCH_INDEX.docs[s.id]) || {};
    s.intents = Array.isArray(sdoc.i) ? sdoc.i : [];
    s.similarIds = Array.isArray(sdoc.s) ? sdoc.s : [];
  }

  const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
  const activeAuthors = AUTHORS.filter((a) =>
    SKILLS.some((s) => s.ownerSlug === a.owner.toLowerCase())
  ).map((a) => {
    const slug = a.owner.toLowerCase();
    const list = SKILLS.filter((s) => s.ownerSlug === slug).sort((x, y) => (y.stars || 0) - (x.stars || 0));
    return {
      ...a,
      slug,
      skills: list,
      ...CT.authorStats(list),
      pagePath: `/author/${encodeURIComponent(slug)}/`,
      pageUrl: `${SITE_URL}author/${encodeURIComponent(slug)}/`
    };
  });

  const guidesCfg = JSON.parse(fs.readFileSync(GUIDES_CFG_PATH, 'utf8'));
  const GUIDES = (guidesCfg.guides || []).map((g) => {
    const resolvedItems = (g.items || []).map((it) => {
      const skill = SKILL_BY_ID[it.id];
      if (!skill) throw new Error(`guides-config.json 中找不到 Skill ID：${it.id}（所属指南：${g.slug}）`);
      return { ...it, skill };
    });
    return {
      ...g,
      resolvedItems,
      pagePath: `/guides/${encodeURIComponent(g.slug)}/`,
      pageUrl: `${SITE_URL}guides/${encodeURIComponent(g.slug)}/`
    };
  });

  return {
    SKILLS, SKILL_BY_ID, CATS, CAT_MAP, AUTHORS: activeAuthors,
    GUIDES, UPS_FETCHED, CT
  };
}

/* ---------- 通用 HTML / JSON-LD 工具 ---------- */
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtStars(n) {
  if (!n) return '—';
  if (n >= 10000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

function breadcrumbLd(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: it.name,
      item: it.url
    }))
  };
}

function renderBreadcrumbHtml(items) {
  return `<nav class="sp-crumb" aria-label="面包屑导航">${items.map((it, idx) => {
    const sep = idx > 0 ? '<span aria-hidden="true">›</span>' : '';
    if (idx === items.length - 1) return `${sep}<span aria-current="page">${esc(it.name)}</span>`;
    return `${sep}<a href="${esc(it.href)}">${esc(it.name)}</a>`;
  }).join('')}</nav>`;
}

const BRAND_SVG = '<svg class="sp-mark" viewBox="0 0 64 64" role="img" aria-label="dawson-skills-radar"><defs><linearGradient id="bm-g" x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#E4693F"/><stop offset="1" stop-color="#A83A22"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#bm-g)"/><path d="M32 11 41 32 23 32Z" fill="#FFF9F0"/><path d="M32 53 41 32 23 32Z" fill="#FFF9F0" opacity=".45"/><circle cx="32" cy="32" r="2.6" fill="#8E2E19"/></svg>';

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('dawson-skills-radar-theme') || localStorage.getItem(Object.keys(localStorage).find(k=>/^skill-[a-z]+-theme$/.test(k)) || 'dawson-skills-radar-theme');var d=s?s==='dark':matchMedia('(prefers-color-scheme:dark)').matches;document.documentElement.setAttribute('data-theme',d?'dark':'light');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',d?'#15120E':'#D9553A');}catch(e){}})();`;

const SUBPAGE_INTERACT_SCRIPT = `(function(){
  var tb=document.getElementById('sp-theme-btn');
  var themeSeq=0,pendingTheme=null;
  function currentTheme(){return document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';}
  function applyTheme(mode){
    var dark=mode==='dark';
    document.documentElement.setAttribute('data-theme',dark?'dark':'light');
    if(tb)tb.setAttribute('aria-pressed',dark?'true':'false');
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute('content',dark?'#15120E':'#D9553A');
  }
  function commitTheme(mode){
    applyTheme(mode);
    try{localStorage.setItem('dawson-skills-radar-theme',mode);}catch(e){}
  }
  function commitThemeInstant(mode){
    var root=document.documentElement;
    root.classList.add('theme-switching');
    try{commitTheme(mode);void root.offsetHeight;}finally{root.classList.remove('theme-switching');}
  }
  function getRevealOrigin(btn){
    var vw=window.innerWidth,vh=window.innerHeight;
    if(btn){
      var r=btn.getBoundingClientRect();
      if(r.width>0&&r.height>0&&r.bottom>0&&r.top<vh&&r.right>0&&r.left<vw&&getComputedStyle(btn).visibility!=='hidden'){
        return {x:r.left+r.width/2,y:r.top+r.height/2};
      }
    }
    return {x:vw/2,y:vh/2};
  }
  function toggleTheme(){
    var base=pendingTheme||currentTheme();
    var next=base==='dark'?'light':'dark';
    var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var seq=++themeSeq;
    if(reduced||typeof document.startViewTransition!=='function'){
      pendingTheme=null;commitTheme(next);return;
    }
    var o=getRevealOrigin(tb);
    var endR=Math.hypot(Math.max(o.x,window.innerWidth-o.x),Math.max(o.y,window.innerHeight-o.y));
    pendingTheme=next;
    var tr;
    try{
      tr=document.startViewTransition(function(){
        if(seq!==themeSeq)return;
        commitThemeInstant(next);
        pendingTheme=null;
      });
    }catch(e){
      if(seq===themeSeq)pendingTheme=null;
      commitTheme(next);return;
    }
    if(tr&&tr.ready&&typeof tr.ready.then==='function'){
      tr.ready.then(function(){
        if(seq!==themeSeq)return;
        document.documentElement.animate(
          {clipPath:['circle(0px at '+o.x+'px '+o.y+'px)','circle('+endR+'px at '+o.x+'px '+o.y+'px)']},
          {duration:550,easing:'cubic-bezier(0.38, 0, 0.22, 1)',pseudoElement:'::view-transition-new(root)'}
        );
      }).catch(function(){});
    }
    if(tr&&tr.finished&&typeof tr.finished.then==='function'){
      tr.finished.then(
        function(){if(seq===themeSeq)pendingTheme=null;},
        function(){if(seq===themeSeq)pendingTheme=null;}
      );
    }
  }
  applyTheme(currentTheme());
  if(tb)tb.addEventListener('click',toggleTheme);
  document.addEventListener('keydown',function(e){
    if((e.key==='d'||e.key==='D')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      var t=e.target;
      if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
      e.preventDefault();
      toggleTheme();
    }
  });
  function copyText(text,btn){
    var done=function(){
      var orig=btn.dataset.orig||btn.textContent;
      btn.dataset.orig=orig;
      btn.textContent='✓ 已复制';
      setTimeout(function(){btn.textContent=orig;},1600);
    };
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done,function(){fallbackCopy(text,done);});
    }else{fallbackCopy(text,done);}
  }
  function fallbackCopy(text,cb){
    var ta=document.createElement('textarea');
    ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();
    try{document.execCommand('copy');cb();}catch(e){}
    document.body.removeChild(ta);
  }
  document.addEventListener('click',function(e){
    var tab=e.target.closest('.sp-inst-tab');
    if(tab){
      var box=tab.closest('.sp-inst');
      if(!box)return;
      box.querySelectorAll('.sp-inst-tab').forEach(function(b){b.setAttribute('aria-selected',b===tab?'true':'false');});
      var code=box.querySelector('.sp-inst-code');
      var btn=box.querySelector('.sp-copy-btn');
      var val=tab.dataset.val||'';
      if(code)code.textContent=val;
      if(btn)btn.dataset.copy=val;
      return;
    }
    var cp=e.target.closest('[data-copy]');
    if(cp){copyText(cp.dataset.copy||'',cp);}
  });
  if(window.matchMedia&&window.matchMedia('(hover: hover) and (pointer: fine)').matches&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    var activeCard=null,rafId=0,px=0,py=0;
    function paintSheen(){
      rafId=0;
      if(!activeCard)return;
      var r=activeCard.getBoundingClientRect();
      activeCard.style.setProperty('--mx',(px-r.left).toFixed(1)+'px');
      activeCard.style.setProperty('--my',(py-r.top).toFixed(1)+'px');
    }
    document.addEventListener('pointermove',function(e){
      if(e.pointerType&&e.pointerType!=='mouse'&&e.pointerType!=='pen')return;
      var c=e.target&&e.target.closest?e.target.closest('.sp-card, .sp-dec'):null;
      if(!c){activeCard=null;return;}
      activeCard=c;px=e.clientX;py=e.clientY;
      if(!rafId)rafId=requestAnimationFrame(paintSheen);
    },{passive:true});
  }
})();`;

function renderShell({
  title,
  description,
  keywords,
  canonical,
  ogImage = OG_COVER,
  ogType = 'website',
  navCurrent = '',
  jsonLd,
  bodyHtml,
  bundle
}) {
  const kwList = Array.isArray(keywords) ? keywords.join(', ') : (keywords || 'dawson-skills-radar, Agent Skills, Claude Code Skills, Cursor Skills, Codex Skills');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="keywords" content="${esc(kwList)}">
<meta name="applicable-device" content="pc,mobile">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" type="text/plain" title="LLMs.txt — AI 友好站点索引" href="${SITE_URL}llms.txt">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="dawson-skills-radar">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:locale" content="zh_CN">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="theme-color" content="#D9553A">
<script>${THEME_INIT_SCRIPT}</script>
<link rel="icon" href="/assets/brand/logo-mark.svg" type="image/svg+xml">
<link rel="icon" href="/assets/brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/assets/brand/icon-180.png">
<link rel="stylesheet" href="/assets/css/subpage.css?v=${CSS_VER}">
<script type="application/ld+json">
${safeJsonLd(jsonLd)}
</script>
</head>
<body>
<header class="sp-top">
  <div class="sp-top-in">
    <a class="sp-brand" href="/">
      ${BRAND_SVG}
      <span class="sp-brand-name">dawson-skills-radar</span>
      <span class="sp-brand-sub">开源 Agent Skills 目录</span>
    </a>
    <nav class="sp-nav" aria-label="主导航">
      <a href="/">全部目录</a>
      <a href="/guides/"${navCurrent === 'guides' ? ' aria-current="page"' : ''}>场景选型指南</a>
      <a href="/category/slides/"${navCurrent === 'category' ? ' aria-current="page"' : ''}>按产出物分类</a>
      <a href="/about/"${navCurrent === 'about' ? ' aria-current="page"' : ''}>关于与标准</a>
    </nav>
    <div class="sp-top-actions">
      <a class="sp-icon-btn sp-search-btn" href="/?focus=search" title="搜索全部 Skill" aria-label="搜索全部 Skill">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      </a>
      <button class="sp-icon-btn sp-theme-btn" id="sp-theme-btn" type="button" aria-pressed="false" title="切换日夜纸墨主题（快捷键 D）" aria-label="切换日夜纸墨主题">
        <svg class="i-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg>
        <svg class="i-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      </button>
    </div>
  </div>
</header>
<main class="sp-main">
${bodyHtml}
</main>
<footer class="sp-foot">
  <div class="sp-foot-in">
    <div class="sp-foot-links">
      <a href="/">dawson-skills-radar 首页</a>
      <a href="/guides/">场景选型指南</a>
      <a href="/guides/ppt-slides/">做 PPT</a>
      <a href="/guides/de-ai-writing/">去 AI 味</a>
      <a href="/guides/architecture-diagram/">画架构图</a>
      <a href="/guides/save-token/">省 Token</a>
      <a href="/guides/wechat-gzh/">公众号排版</a>
      <a href="/about/">关于本站</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="https://github.com/dawsondx/dawson-skills-radar" target="_blank" rel="noopener">GitHub 仓库</a>
    </div>
    <div><strong>dawson-skills-radar（skills.dawsondx.top）</strong> · 由 Dawson（公众号「Dawson聊AI提效」主理人）整理维护 · 收录 ${bundle.SKILLS.length} 个开源 Agent Skills · 快照日期 ${esc(bundle.UPS_FETCHED)}</div>
  </div>
</footer>
<script>${SUBPAGE_INTERACT_SCRIPT}</script>
<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "354ae12bd6d64622b9ef9efdf4006a74"}'></script>
</body>
</html>
`;
}

function renderSkillCard(s, badgeText) {
  const imgBlock = s.img
    ? `<div class="sp-card-img"><a href="${esc(s.pagePath)}"><img src="/assets/img/${esc(s.img)}" alt="${esc(s.name)} 效果演示" loading="lazy"></a></div>`
    : '';
  const topLeft = badgeText
    ? `<span class="sp-pill sp-pill-teal">${esc(badgeText)}</span>`
    : `<span class="sp-pill"><i class="sp-dot" style="background:${esc(s.catObj.color)}"></i>${esc(s.catName)}</span>`;
  return `<article class="sp-card">
  ${imgBlock}
  <div class="sp-card-body">
    <div class="sp-card-top">${topLeft}<span>★ ${esc(fmtStars(s.stars))}${s.upd ? ' · ' + esc(s.upd) : ''}</span></div>
    <h3 class="sp-card-title"><a href="${esc(s.pagePath)}">${esc(s.name)}</a></h3>
    <div class="sp-card-repo">${s.author ? `<a href="/author/${esc(s.ownerSlug)}/">${esc(s.author.name)}</a> · ` : ''}${esc(s.repo)}${s.skill ? ' / ' + esc(s.skill) : ''}</div>
    <p class="sp-card-desc">${esc(s.desc)}</p>
    <div class="sp-tags">${s.tags.map((t) => `<span class="sp-tag">${esc(t)}</span>`).join('')}</div>
    <div class="sp-card-foot">
      <a href="${esc(s.pagePath)}">查看详情与安装 →</a>
      <button class="sp-copy-mini" type="button" data-copy="${esc(s.installPrompt)}" title="复制提示词发给 AI 安装">✦ 发给 AI 装</button>
    </div>
  </div>
</article>`;
}

function renderInstaller(s) {
  return `<div class="sp-inst">
  <div class="sp-inst-head">
    <strong style="font-size:13px">一键安装 · 选择你的方式</strong>
    <div class="sp-inst-tabs" role="tablist" aria-label="选择安装方式">
      <button class="sp-inst-tab" type="button" role="tab" aria-selected="true" data-val="${esc(s.installPrompt)}">发给 AI 装（推荐）</button>
      <button class="sp-inst-tab" type="button" role="tab" aria-selected="false" data-val="${esc(s.installCli)}">命令行 npx</button>
      <button class="sp-inst-tab" type="button" role="tab" aria-selected="false" data-val="${esc(s.installClaude)}">Claude Code</button>
      <button class="sp-inst-tab" type="button" role="tab" aria-selected="false" data-val="${esc(s.installCursor)}">Cursor</button>
      <button class="sp-inst-tab" type="button" role="tab" aria-selected="false" data-val="${esc(s.repoUrl)}">GitHub 链接</button>
    </div>
  </div>
  <div class="sp-inst-body">
    <code class="sp-inst-code">${esc(s.installPrompt)}</code>
    <button class="sp-copy-btn" type="button" data-copy="${esc(s.installPrompt)}">复制</button>
  </div>
</div>`;
}

/* ---------- 1. 生成 /guides/ 指南总览页 ---------- */
function renderGuidesIndex(bundle) {
  const { GUIDES, SKILLS, UPS_FETCHED } = bundle;
  const canonical = `${SITE_URL}guides/`;
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: '场景选型指南', href: '/guides/', url: canonical }
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbLd(crumbs),
      {
        '@type': 'CollectionPage',
        name: '开源 Agent Skills 场景选型指南 · dawson-skills-radar',
        url: canonical,
        description: `围绕做 PPT、去 AI 味、画架构图、省 Token、公众号排版、小红书、思维蒸馏等 ${GUIDES.length} 大高频真实任务，横向对比 ${SKILLS.length} 个开源 Agent Skills 并给出明确选型结论。`,
        dateModified: UPS_FETCHED,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: GUIDES.length,
          itemListElement: GUIDES.map((g, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: g.title,
            url: g.pageUrl,
            description: g.tldr
          }))
        }
      }
    ]
  };

  const priorityGuides = GUIDES.filter((g) => g.priority);
  const moreGuides = GUIDES.filter((g) => !g.priority);

  const cardOf = (g) => `<article class="sp-card">
    <div class="sp-card-body">
      <div class="sp-card-top">
        <span class="sp-pill ${g.priority ? 'sp-pill-teal' : ''}">${g.priority ? '高频核心场景' : '热门专题'}</span>
        <span>精选 ${g.resolvedItems.length} 个开源方案</span>
      </div>
      <h3 class="sp-card-title"><a href="${esc(g.pagePath)}">${esc(g.title)}</a></h3>
      <p class="sp-card-desc">${esc(g.tldr)}</p>
      <div class="sp-tags">${g.resolvedItems.slice(0, 4).map((x) => `<span class="sp-tag">${esc(x.skill.name)}</span>`).join('')}</div>
      <div class="sp-card-foot">
        <a href="${esc(g.pagePath)}">查看完整对比表与选型结论 →</a>
      </div>
    </div>
  </article>`;

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker">场景选型指南 · ${GUIDES.length} 大高频任务</div>
  <h1>先看结论，再装开源 Agent Skill</h1>
  <p class="sp-lead">不用自己翻几百个 GitHub 仓库：我们从站内 ${SKILLS.length} 个开源 Skills 中按真实痛点挑出 ${GUIDES.length} 个高频场景，每一篇都给出首屏选型结论、标准对比表、适用边界与一键安装命令。</p>
  <div class="sp-meta-row">
    <span>适用宿主：<b>Claude Code · Cursor · Codex · Gemini CLI</b></span>
    <span>数据快照：<b>${esc(UPS_FETCHED)}</b></span>
  </div>
</section>

<section class="sp-sec">
  <h2>五大优先高频场景 <span class="sp-sec-sub">最多人问、ROI 最高的 5 个方向</span></h2>
  <div class="sp-grid">${priorityGuides.map(cardOf).join('\n')}</div>
</section>

<section class="sp-sec">
  <h2>更多热门场景专题 <span class="sp-sec-sub">自媒体、思维蒸馏、文档清洗、视频与 UI 设计</span></h2>
  <div class="sp-grid">${moreGuides.map(cardOf).join('\n')}</div>
</section>`;

  return renderShell({
    title: `开源 Agent Skills 场景选型指南（${GUIDES.length} 大高频场景横向对比）· dawson-skills-radar`,
    description: `精选 ${GUIDES.length} 个 Claude Code / Cursor / Codex 高频任务选型指南：做 PPT、去 AI 味、画架构图、省 Token、公众号排版、小红书封面、思维蒸馏、PDF 转 Markdown、产品宣传片与 UI 设计。`,
    keywords: GUIDES.flatMap((g) => g.keywords.slice(0, 2)),
    canonical,
    navCurrent: 'guides',
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 2. 生成 /guides/<slug>/ 场景选型对比页 ---------- */
function renderGuidePage(g, bundle) {
  const { GUIDES, CAT_MAP, UPS_FETCHED } = bundle;
  const canonical = g.pageUrl;
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: '场景选型指南', href: '/guides/', url: `${SITE_URL}guides/` },
    { name: g.shortTitle, href: g.pagePath, url: canonical }
  ];

  const firstImgItem = g.resolvedItems.find((x) => x.skill.img);
  const ogImage = firstImgItem ? `${SITE_URL}assets/img/${firstImgItem.skill.img}` : OG_COVER;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbLd(crumbs),
      {
        '@type': 'Article',
        headline: g.h1,
        description: g.seoDesc,
        url: canonical,
        inLanguage: 'zh-CN',
        dateModified: UPS_FETCHED,
        author: { '@type': 'Person', name: 'Dawson', url: 'https://view.dawsondx.top/' },
        publisher: { '@type': 'Organization', name: 'dawson-skills-radar', url: SITE_URL },
        image: ogImage
      },
      {
        '@type': 'ItemList',
        name: g.title,
        numberOfItems: g.resolvedItems.length,
        itemListElement: g.resolvedItems.map((x, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'SoftwareSourceCode',
            name: x.skill.name,
            description: x.skill.desc,
            url: x.skill.pageUrl,
            codeRepository: x.skill.repoUrl
          }
        }))
      },
      {
        '@type': 'FAQPage',
        mainEntity: (g.faqs || []).map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a }
        }))
      }
    ]
  };

  const tableRows = g.resolvedItems.map((x) => {
    const s = x.skill;
    return `<tr>
      <td><a class="t-name" href="${esc(s.pagePath)}">${esc(s.name)}</a><span class="t-repo">${esc(s.repo)}</span></td>
      <td><span class="sp-pill sp-pill-teal">${esc(x.role)}</span></td>
      <td>${esc(x.bestFor)}</td>
      <td class="t-num">★ ${esc(fmtStars(s.stars))}</td>
      <td class="t-num">${esc(s.upd || '—')}</td>
      <td><button class="sp-copy-mini" type="button" data-copy="${esc(s.installCli)}" title="${esc(s.installCli)}">复制 npx</button></td>
    </tr>`;
  }).join('\n');

  const otherGuides = GUIDES.filter((og) => og.slug !== g.slug);
  const relCatLinks = (g.relatedCats || [])
    .map((k) => CAT_MAP[k])
    .filter(Boolean)
    .map((c) => `<a class="sp-btn" href="/category/${esc(c.key)}/">浏览「${esc(c.name)}」全部分类 →</a>`)
    .join('');

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker">场景选型指南 · 精选 ${g.resolvedItems.length} 个开源 Skill</div>
  <h1>${esc(g.h1)}</h1>
  <p class="sp-lead">${esc(g.seoDesc)}</p>
  <div class="sp-tldr">
    <div class="sp-tldr-label">TL;DR 一句话选型结论</div>
    <p>${esc(g.tldr)}</p>
  </div>
  <div class="sp-meta-row" style="margin-top:16px">
    <span>适用宿主：<b>Claude Code · Cursor · Codex · Gemini CLI</b></span>
    <span>最近同步：<b>${esc(UPS_FETCHED)}</b></span>
    <a href="/?q=${encodeURIComponent(g.query)}">在首页实时搜索「${esc(g.query)}」全部结果 →</a>
  </div>
</section>

<section class="sp-sec">
  <h2>按你的具体需求直接选 <span class="sp-sec-sub">4 个子场景快速分流</span></h2>
  <div class="sp-decisions">
    ${(g.decisions || []).map((d) => `<div class="sp-dec">
      <div class="sp-dec-need">如果你的需求是：${esc(d.need)}</div>
      <div class="sp-dec-pick">→ 选 ${esc(d.pick)}</div>
      <p class="sp-dec-why">${esc(d.reason)}</p>
    </div>`).join('\n')}
  </div>
</section>

<section class="sp-sec">
  <h2>核心候选横向对比表 <span class="sp-sec-sub">点击名称查看完整 SKILL.md 摘要与安装方式</span></h2>
  <div class="sp-table-wrap">
    <table class="sp-table">
      <thead>
        <tr>
          <th>Skill 名称 / 仓库</th>
          <th>核心定位</th>
          <th>最适合什么场景</th>
          <th>Stars</th>
          <th>最近更新</th>
          <th>一键命令</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  </div>
</section>

<section class="sp-sec">
  <h2>逐项详解与效果预览 <span class="sp-sec-sub">均支持开源免费使用与一键安装</span></h2>
  <div class="sp-grid">
    ${g.resolvedItems.map((x) => renderSkillCard(x.skill, x.role)).join('\n')}
  </div>
</section>

<section class="sp-sec">
  <h2>常见选型问题（FAQ）</h2>
  <div class="sp-faq">
    ${(g.faqs || []).map((f, idx) => `<details${idx === 0 ? ' open' : ''}>
      <summary>${esc(f.q)}</summary>
      <p>${esc(f.a)}</p>
    </details>`).join('\n')}
  </div>
</section>

<section class="sp-sec">
  <h2>继续探索其他高频场景</h2>
  <div class="sp-actions" style="margin-bottom:14px">
    ${relCatLinks}
    <a class="sp-btn" href="/guides/">查看全部 ${GUIDES.length} 篇选型指南</a>
    <a class="sp-btn sp-btn-primary" href="/">返回首页逛全部 ${bundle.SKILLS.length} 个 Skill</a>
  </div>
  <div class="sp-intents">
    ${otherGuides.map((og) => `<a class="sp-intent" href="${esc(og.pagePath)}">${esc(og.shortTitle)}</a>`).join('')}
  </div>
</section>`;

  return renderShell({
    title: g.seoTitle,
    description: g.seoDesc,
    keywords: g.keywords,
    canonical,
    ogImage,
    ogType: 'article',
    navCurrent: 'guides',
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 3. 生成 /category/<key>/ 产出物分类页 ---------- */
function renderCategoryPage(cat, bundle) {
  const { SKILLS, CATS, GUIDES, UPS_FETCHED } = bundle;
  const list = SKILLS.filter((s) => s.cat === cat.key).sort((a, b) => (b.stars || 0) - (a.stars || 0));
  const canonical = `${SITE_URL}category/${encodeURIComponent(cat.key)}/`;
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: cat.name, href: `/category/${encodeURIComponent(cat.key)}/`, url: canonical }
  ];
  const relGuides = GUIDES.filter((g) => (g.relatedCats || []).includes(cat.key));
  const topNames = list.slice(0, 4).map((s) => s.name).join('、');
  const desc = `精选 ${list.length} 个「${cat.name}」类开源 Agent Skills（${cat.desc}），代表项目包括 ${topNames} 等。支持 Claude Code、Cursor、Codex、Gemini CLI 一键安装，附中文说明与效果预览。`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbLd(crumbs),
      {
        '@type': 'CollectionPage',
        name: `${cat.name}开源 Agent Skills 合集（共 ${list.length} 个）· dawson-skills-radar`,
        url: canonical,
        description: desc,
        dateModified: UPS_FETCHED,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: list.length,
          itemListElement: list.map((s, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: {
              '@type': 'SoftwareSourceCode',
              name: s.name,
              description: s.desc,
              url: s.pageUrl,
              codeRepository: s.repoUrl
            }
          }))
        }
      }
    ]
  };

  const guideBanner = relGuides.length
    ? `<section class="sp-sec">
  <h2>本分类精选选型指南 <span class="sp-sec-sub">先看横向对比表再决定装哪个</span></h2>
  <div class="sp-decisions">
    ${relGuides.map((g) => `<div class="sp-dec">
      <div class="sp-dec-need">深度横向对比</div>
      <div class="sp-dec-pick"><a href="${esc(g.pagePath)}">${esc(g.title)} →</a></div>
      <p class="sp-dec-why">${esc(g.tldr)}</p>
    </div>`).join('\n')}
  </div>
</section>`
    : '';

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker"><i class="sp-dot" style="background:${esc(cat.color)}"></i>按产出物分类 · 共 ${list.length} 张技能卡片</div>
  <h1>${esc(cat.name)}开源 Agent Skills 精选合集</h1>
  <p class="sp-lead">${esc(cat.desc)}。本页汇总 dawson-skills-radar 收录的全部 ${list.length} 个「${esc(cat.name)}」开源 Skill（按 GitHub Stars 排序），代表项目包括 ${esc(topNames)}。</p>
  <div class="sp-meta-row">
    <span>收录数量：<b>${list.length} 个</b></span>
    <span>最近同步：<b>${esc(UPS_FETCHED)}</b></span>
    <a href="/?cat=${encodeURIComponent(cat.key)}">在首页交互画廊筛选本类 →</a>
  </div>
</section>

${guideBanner}

<section class="sp-sec">
  <h2>全部「${esc(cat.name)}」Skill 清单 <span class="sp-sec-sub">共 ${list.length} 个</span></h2>
  <div class="sp-grid">
    ${list.map((s) => renderSkillCard(s)).join('\n')}
  </div>
</section>

<section class="sp-sec">
  <h2>切换其他产出物分类</h2>
  <div class="sp-intents">
    ${CATS.map((c) => `<a class="sp-intent" href="/category/${esc(c.key)}/"${c.key === cat.key ? ' style="border-color:var(--accent);color:var(--accent-ink);font-weight:700"' : ''}>${esc(c.name)}</a>`).join('')}
  </div>
</section>`;

  return renderShell({
    title: `${cat.name}开源 Agent Skills 合集（${list.length} 个精选）· dawson-skills-radar`,
    description: desc,
    keywords: [cat.name, `${cat.name} Skill`, 'Agent Skills', 'Claude Code Skills', ...list.slice(0, 5).map((s) => s.name)],
    canonical,
    navCurrent: 'category',
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 4. 生成 /author/<owner>/ 创作者作品集页 ---------- */
function renderAuthorPage(author, bundle) {
  const { AUTHORS, UPS_FETCHED } = bundle;
  const canonical = author.pageUrl;
  const kindLabel = author.kind === 'official' ? '官方生态团队' : '精选创作者';
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: `${author.name} 作品集`, href: author.pagePath, url: canonical }
  ];
  const topNames = author.skills.slice(0, 4).map((s) => s.name).join('、');
  const desc = `${author.name}（GitHub @${author.owner}）在 dawson-skills-radar 共收录 ${author.count} 张技能卡片，来自 ${author.repoCount} 个独立仓库，累计 ★ ${fmtStars(author.totalStars)}。代表方向：${author.note}，涵盖 ${topNames} 等，附完整速查表与一键安装命令。`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbLd(crumbs),
      {
        '@type': 'ProfilePage',
        name: `${author.name} 开源 Agent Skills 作品集（共 ${author.count} 个）· dawson-skills-radar`,
        url: canonical,
        description: desc,
        dateModified: UPS_FETCHED,
        mainEntity: {
          '@type': author.kind === 'official' ? 'Organization' : 'Person',
          name: author.name,
          alternateName: author.owner,
          url: `https://github.com/${author.owner}`,
          description: author.note
        }
      },
      {
        '@type': 'ItemList',
        name: `${author.name} 开源 Skills 清单`,
        numberOfItems: author.count,
        itemListElement: author.skills.map((s, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'SoftwareSourceCode',
            name: s.name,
            description: s.desc,
            url: s.pageUrl,
            codeRepository: s.repoUrl
          }
        }))
      }
    ]
  };

  const tableRows = author.skills.map((s) => `<tr>
    <td><a class="t-name" href="${esc(s.pagePath)}">${esc(s.name)}</a><span class="t-repo">${esc(s.repo)}${s.skill ? ' / ' + esc(s.skill) : ''}</span></td>
    <td><a href="/category/${esc(s.cat)}/">${esc(s.catName)}</a></td>
    <td>${esc(s.desc)}</td>
    <td class="t-num">★ ${esc(fmtStars(s.stars))}</td>
    <td class="t-num">${esc(s.upd || '—')}</td>
    <td><button class="sp-copy-mini" type="button" data-copy="${esc(s.installCli)}">复制 npx</button></td>
  </tr>`).join('\n');

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker sp-kicker-author" style="--author-c:${esc(author.color)}">${esc(kindLabel)} · @${esc(author.owner)}</div>
  <h1>${esc(author.name)} 开源 Agent Skills 全集汇总</h1>
  <p class="sp-lead">${esc(author.note)}。本站共收录 <b>${author.count} 张技能卡片</b>，来自 ${author.repoCount} 个独立仓库，合计 <b>★ ${esc(fmtStars(author.totalStars))}</b>。${author.lastUpdated ? '最近一次作品更新于 ' + esc(author.lastUpdated) + '。' : ''}</p>
  <div class="sp-meta-row">
    <span>GitHub：<a href="https://github.com/${esc(author.owner)}" target="_blank" rel="noopener">github.com/${esc(author.owner)} ↗</a></span>
    <span>最近同步：<b>${esc(UPS_FETCHED)}</b></span>
    <a href="/?author=${encodeURIComponent(author.owner)}">在首页画廊查看全部 →</a>
  </div>
</section>

<section class="sp-sec">
  <h2>${esc(author.name)} 开源 Skill 速查表 <span class="sp-sec-sub">共 ${author.count} 个</span></h2>
  <div class="sp-table-wrap">
    <table class="sp-table">
      <thead>
        <tr>
          <th>Skill 名称 / 仓库</th>
          <th>产出物分类</th>
          <th>用途与适用场景</th>
          <th>Stars</th>
          <th>最近更新</th>
          <th>一键安装</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  </div>
</section>

<section class="sp-sec">
  <h2>作品卡片一览</h2>
  <div class="sp-grid">
    ${author.skills.map((s) => renderSkillCard(s)).join('\n')}
  </div>
</section>

<section class="sp-sec">
  <h2>浏览其他精选创作者与一线官方</h2>
  <div class="sp-intents">
    ${AUTHORS.map((a) => `<a class="sp-intent" href="${esc(a.pagePath)}"${a.slug === author.slug ? ' style="border-color:var(--accent);color:var(--accent-ink);font-weight:700"' : ''}>${esc(a.name)}（${a.count}）</a>`).join('')}
  </div>
</section>`;

  return renderShell({
    title: `${author.name} 开源 Agent Skills 汇总（${author.count} 张卡片 · ${author.repoCount} 个仓库）· dawson-skills-radar`,
    description: desc,
    keywords: [author.name, `${author.name} Skills`, `${author.name} 开源 Skill`, author.owner, 'Agent Skills', ...author.skills.slice(0, 4).map((s) => s.name)],
    canonical,
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 5. 生成 /skill/<id>/ 单品独立详情页 ---------- */
function renderSkillPage(s, bundle) {
  const { SKILL_BY_ID, AUTHORS, GUIDES, UPS_FETCHED } = bundle;
  const canonical = s.pageUrl;
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: s.catName, href: `/category/${encodeURIComponent(s.cat)}/`, url: `${SITE_URL}category/${encodeURIComponent(s.cat)}/` },
    { name: s.name, href: s.pagePath, url: canonical }
  ];

  const ogImage = s.img ? `${SITE_URL}assets/img/${s.img}` : OG_COVER;
  const similarSkills = s.similarIds.map((id) => SKILL_BY_ID[id]).filter((x) => x && x.id !== s.id).slice(0, 5);
  const authorObj = s.author ? AUTHORS.find((a) => a.slug === s.ownerSlug) : null;
  const siblingSkills = authorObj ? authorObj.skills.filter((x) => x.id !== s.id).slice(0, 6) : [];
  const relatedGuides = GUIDES.filter((g) => g.resolvedItems.some((it) => it.id === s.id));

  const seoDesc = `${s.name}（${s.repo}）：${s.desc} 分类：${s.catName}，GitHub ★ ${fmtStars(s.stars)}，支持 Claude Code / Cursor / Codex / Gemini CLI 一键安装。`;
  const keywords = [s.name, s.repo, s.catName, ...s.tags, ...s.intents.slice(0, 4), 'Agent Skill', 'Claude Code'];

  const softwareItem = {
    '@type': 'SoftwareSourceCode',
    name: s.name,
    description: s.desc,
    url: canonical,
    codeRepository: s.repoUrl,
    applicationCategory: s.catName,
    keywords: s.tags.concat(s.catName).join(', '),
    isAccessibleForFree: true,
    ...(s.ver ? { version: s.ver } : {}),
    ...(s.upd ? { dateModified: s.upd } : {}),
    ...(s.img ? { image: ogImage } : {}),
    ...(s.author ? {
      author: {
        '@type': s.author.kind === 'official' ? 'Organization' : 'Person',
        name: s.author.name,
        url: `${SITE_URL}author/${encodeURIComponent(s.ownerSlug)}/`
      }
    } : {})
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [breadcrumbLd(crumbs), softwareItem]
  };

  const mediaBlock = s.img
    ? `<figure class="sp-detail-media">
  <img src="/assets/img/${esc(s.img)}" alt="${esc(s.name)} 真实效果演示图">
  <figcaption>${esc(s.name)} 效果演示（原图来自开源仓库 ${esc(s.repo)}）</figcaption>
</figure>`
    : '';

  const intentsBlock = s.intents.length
    ? `<section class="sp-sec">
  <h2>适用场景与高频需求</h2>
  <div class="sp-box">
    <p style="margin:0 0 12px;color:var(--ink-2)">当你在 Claude Code、Cursor、Codex 或 Gemini CLI 中遇到以下任务时，可以直接调用 <strong>${esc(s.name)}</strong>：</p>
    <div class="sp-intents">${s.intents.map((t) => `<span class="sp-intent">${esc(t)}</span>`).join('')}</div>
  </div>
</section>`
    : '';

  const mdClean = s.mdText.trim();
  const mdBlock = mdClean
    ? `<section class="sp-sec">
  <h2>${s.mdKind === 'md' ? 'SKILL.md 源码摘要' : '仓库说明摘要'} <span class="sp-sec-sub">截取自上游开源仓库快照</span></h2>
  <div class="sp-box">
    <pre class="sp-pre">${esc(mdClean.slice(0, 2200))}${mdClean.length > 2200 ? '\n…（完整内容请前往 GitHub 原仓库查看）' : ''}</pre>
  </div>
</section>`
    : '';

  const guidesBlock = relatedGuides.length
    ? `<section class="sp-sec">
  <h2>收录于横向选型指南</h2>
  <div class="sp-decisions">
    ${relatedGuides.map((g) => `<div class="sp-dec">
      <div class="sp-dec-need">横向对比与避坑</div>
      <div class="sp-dec-pick"><a href="${esc(g.pagePath)}">${esc(g.title)} →</a></div>
      <p class="sp-dec-why">${esc(g.tldr)}</p>
    </div>`).join('\n')}
  </div>
</section>`
    : '';

  const similarBlock = similarSkills.length
    ? `<section class="sp-sec">
  <h2>同类替代与对比方案 <span class="sp-sec-sub">基于站内语义检索自动匹配的 Top ${similarSkills.length} 近邻</span></h2>
  <div class="sp-grid">
    ${similarSkills.map((alt) => renderSkillCard(alt)).join('\n')}
  </div>
</section>`
    : '';

  const siblingBlock = siblingSkills.length
    ? `<section class="sp-sec">
  <h2>${esc(authorObj.name)} 的其他开源作品 <span class="sp-sec-sub"><a href="${esc(authorObj.pagePath)}">查看全部 ${authorObj.count} 个 →</a></span></h2>
  <div class="sp-intents">
    ${siblingSkills.map((sib) => `<a class="sp-intent" href="${esc(sib.pagePath)}">${esc(sib.name)}（★ ${esc(fmtStars(sib.stars))}）</a>`).join('')}
  </div>
</section>`
    : '';

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker"><i class="sp-dot" style="background:${esc(s.catObj.color)}"></i>${esc(s.catName)}${s.ver ? ' · ' + esc(s.ver) : ''}</div>
  <h1>${esc(s.name)}</h1>
  <p class="sp-lead">${esc(s.desc)}</p>
  <div class="sp-tags">${s.tags.map((t) => `<span class="sp-tag">${esc(t)}</span>`).join('')}</div>
  <div class="sp-meta-row">
    <span>仓库：<code>${esc(s.repo)}${s.skill ? ' / ' + esc(s.skill) : ''}</code></span>
    ${authorObj ? `<span>创作者：<a href="${esc(authorObj.pagePath)}"><b>${esc(authorObj.name)}</b></a></span>` : ''}
    <span>GitHub Stars：<b>★ ${esc(fmtStars(s.stars))}</b></span>
    ${s.upd ? `<span>最近提交：<b>${esc(s.upd)}</b></span>` : ''}
    ${s.pulse ? `<span class="sp-pill sp-pill-teal">近一周安装 ${esc(fmtStars(s.pulse.week))} 次</span>` : ''}
  </div>
  <div class="sp-actions">
    <a class="sp-btn sp-btn-primary" href="${esc(s.repoUrl)}" target="_blank" rel="noopener noreferrer">访问 GitHub 原仓库 ↗</a>
    <a class="sp-btn" href="/?open=${encodeURIComponent(s.id)}">在首页画廊打开抽屉</a>
    <a class="sp-btn" href="/category/${esc(s.cat)}/">浏览同类「${esc(s.catName)}」</a>
  </div>
</section>

${mediaBlock}

<section class="sp-sec">
  <h2>如何安装 ${esc(s.name)} <span class="sp-sec-sub">支持 Claude Code · Cursor · Codex · Gemini CLI</span></h2>
  ${renderInstaller(s)}
</section>

${intentsBlock}
${mdBlock}
${guidesBlock}
${similarBlock}
${siblingBlock}`;

  return renderShell({
    title: `${s.name}（${s.repo}）· ${s.catName}开源 Agent Skill 介绍与安装 · dawson-skills-radar`,
    description: seoDesc,
    keywords,
    canonical,
    ogImage,
    navCurrent: '',
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 6. 生成 /about/ 关于与方法论页 ---------- */
function renderAboutPage(bundle) {
  const { SKILLS, CATS, AUTHORS, GUIDES, UPS_FETCHED } = bundle;
  const canonical = `${SITE_URL}about/`;
  const crumbs = [
    { name: 'dawson-skills-radar', href: '/', url: SITE_URL },
    { name: '关于本站与收录标准', href: '/about/', url: canonical }
  ];
  const desc = `dawson-skills-radar（skills.dawsondx.top）是由 Dawson 独立选题、设计与长期维护的开源 Agent Skills 中文精选导航库：收录 ${SKILLS.length} 张技能卡片、${CATS.length} 类产出物、${AUTHORS.length} 位创作者与官方，每日自动刷新上游快照。`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumbLd(crumbs),
      {
        '@type': 'AboutPage',
        name: '关于 dawson-skills-radar（skills.dawsondx.top）与收录标准',
        url: canonical,
        description: desc,
        dateModified: UPS_FETCHED,
        mainEntity: {
          '@type': 'Person',
          name: 'Dawson',
          alternateName: 'Dawson聊AI提效',
          url: 'https://view.dawsondx.top/',
          sameAs: [
            'https://view.dawsondx.top/',
            'https://github.com/dawsondx',
            'https://github.com/dawsondx/dawson-skills-radar'
          ]
        }
      }
    ]
  };

  const bodyHtml = `${renderBreadcrumbHtml(crumbs)}
<section class="sp-hero">
  <div class="sp-kicker">关于本站 · 方法论与实体声明</div>
  <h1>什么是 dawson-skills-radar（skills.dawsondx.top）？</h1>
  <p class="sp-lead"><strong>dawson-skills-radar</strong>是面向 Claude Code、Cursor、Codex、Gemini CLI 等 AI Agent 的开源 Skills 中文精选导航库，由 <strong>Dawson</strong>（公众号「Dawson聊AI提效」主理人）独立选题、整理、设计与长期维护。</p>
  <div class="sp-meta-row">
    <span>收录规模：<b>${SKILLS.length} 张卡片 · ${new Set(SKILLS.map(s => s.repo.toLowerCase())).size} 个仓库</b></span>
    <span>分类维度：<b>${CATS.length} 个最终交付物</b></span>
    <span>精选创作者与官方：<b>${AUTHORS.length} 位</b></span>
    <span>最新快照：<b>${esc(UPS_FETCHED)}</b></span>
  </div>
</section>

<section class="sp-sec">
  <h2>我们的收录与分类原则</h2>
  <div class="sp-decisions">
    <div class="sp-dec">
      <div class="sp-dec-need">原则 01</div>
      <div class="sp-dec-pick">按「最终交付物」分类，不按技术栈</div>
      <p class="sp-dec-why">用户找 Skill 时脑子里想的是「我要做 PPT / 去 AI 味 / 画架构图 / 排公众号」，因此全站按 11 类最终产出物组织。</p>
    </div>
    <div class="sp-dec">
      <div class="sp-dec-need">原则 02</div>
      <div class="sp-dec-pick">每一条都写清「产出什么 + 什么时候用」</div>
      <p class="sp-dec-why">拒绝直接搬运英文 README 或吹嘘营销词；每条由编辑通读 SKILL.md 与源码后写成 40–120 字中文人话判断。</p>
    </div>
    <div class="sp-dec">
      <div class="sp-dec-need">原则 03</div>
      <div class="sp-dec-pick">真实效果图优先 + 每日自动化同步</div>
      <p class="sp-dec-why">优先自托管仓库真实演示图；GitHub Actions 每日自动同步提交时间、版本号、SKILL.md 摘要与 skills.sh 安装热度。</p>
    </div>
    <div class="sp-dec">
      <div class="sp-dec-need">原则 04</div>
      <div class="sp-dec-pick">纯静态、零追踪、版权归原作者</div>
      <p class="sp-dec-why">站点纯静态托管、不登录、收藏夹仅存本地浏览器；所有开源仓库与演示图版权均归原作者所有，本站仅作导航索引。</p>
    </div>
  </div>
</section>

<section class="sp-sec">
  <h2>面向 AI 与开发者的公开数据入口</h2>
  <div class="sp-box">
    <p style="margin:0 0 12px;color:var(--ink-2)">除网页版外，dawson-skills-radar 同步提供零噪音机器可读接口，方便 AI Agent、MCP 工具与搜索引擎直接读取：</p>
    <ul style="margin:0;padding-left:20px;color:var(--ink-2)">
      <li><a href="/llms.txt">/llms.txt</a> — 面向大模型的精简站点地图与高频场景选型索引</li>
      <li><a href="/llms-full.txt">/llms-full.txt</a> — 全量 ${SKILLS.length} 个开源 Skill 纯文本 Markdown 清单</li>
      <li><a href="/api/skills.json">/api/skills.json</a> — 结构化静态 JSON 目录</li>
      <li><a href="/sitemap.xml">/sitemap.xml</a> — 全站 XML 站点地图</li>
    </ul>
  </div>
</section>

<section class="sp-sec">
  <h2>维护者与投稿反馈</h2>
  <div class="sp-box">
    <p style="margin:0 0 12px;color:var(--ink-2)">维护者：<strong>Dawson</strong>（公众号「Dawson聊AI提效」主理人，个人站 <a href="https://view.dawsondx.top/" target="_blank" rel="noopener me">view.dawsondx.top ↗</a>）。</p>
    <p style="margin:0;color:var(--ink-2)">如果你想推荐值得收录的开源 Skill，或发现任何条目信息过期，欢迎直接到 <a href="https://github.com/dawsondx/dawson-skills-radar/issues/new" target="_blank" rel="noopener">GitHub 提 Issue ↗</a>，也可以浏览我们的 <a href="/guides/">${GUIDES.length} 篇场景选型指南</a>。</p>
  </div>
</section>`;

  return renderShell({
    title: `关于 dawson-skills-radar（skills.dawsondx.top）· 开源 Agent Skills 精选库与收录标准`,
    description: desc,
    keywords: ['dawson-skills-radar', 'Dawson', 'Dawson聊AI提效', 'Agent Skills 导航', '开源 Skills 收录标准'],
    canonical,
    navCurrent: 'about',
    jsonLd,
    bodyHtml,
    bundle
  });
}

/* ---------- 写盘、清理残留与全站体检 ---------- */
function syncWrite(absPath, content, stats) {
  const prev = fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : null;
  if (prev !== content) {
    stats.changed++;
    if (!CHECK_ONLY) {
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, content, 'utf8');
    }
  } else {
    stats.unchanged++;
  }
  stats.total++;
  stats.bytes += Buffer.byteLength(content, 'utf8');
}

function cleanStaleHtml(dirRel, expectedAbsSet) {
  if (CHECK_ONLY) return 0;
  const base = path.join(SITE_DIR, dirRel);
  if (!fs.existsSync(base)) return 0;
  let removed = 0;
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(p);
        if (fs.readdirSync(p).length === 0) fs.rmdirSync(p);
      } else if (ent.isFile() && ent.name.endsWith('.html') && !expectedAbsSet.has(path.resolve(p))) {
        fs.unlinkSync(p);
        removed++;
      }
    }
  }
  walk(base);
  return removed;
}

function auditPages(pageMap) {
  const titles = new Map();
  const errors = [];
  const validStaticPaths = new Set(['/']);
  for (const rel of pageMap.keys()) {
    const webPath = '/' + rel.replace(/\\/g, '/').replace(/index\.html$/, '');
    validStaticPaths.add(webPath);
  }

  for (const [rel, html] of pageMap.entries()) {
    const tm = html.match(/<title>([^<]+)<\/title>/);
    const dm = html.match(/<meta name="description" content="([^"]+)">/);
    const cm = html.match(/<link rel="canonical" href="([^"]+)">/);
    const lm = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
    if (!tm) errors.push(`${rel}: 缺少 <title>`);
    else if (titles.has(tm[1])) errors.push(`${rel}: 重复 <title>（与 ${titles.get(tm[1])} 冲突）`);
    else titles.set(tm[1], rel);
    if (!dm || dm[1].length < 20) errors.push(`${rel}: meta description 缺失或过短`);
    if (!cm || !cm[1].startsWith(SITE_URL)) errors.push(`${rel}: canonical 异常`);
    if (!lm) errors.push(`${rel}: 缺少 JSON-LD`);
    else {
      try { JSON.parse(lm[1].replace(/<\\\//g, '</')); }
      catch (e) { errors.push(`${rel}: JSON-LD 解析失败 (${e.message})`); }
    }

    // 站内绝对路径链接零死链检查
    const hrefRe = /\b(?:href|src)="(\/[^"#?]+)"/g;
    let m;
    while ((m = hrefRe.exec(html))) {
      const p = m[1];
      if (p === '/llms.txt' || p === '/llms-full.txt' || p === '/sitemap.xml' || p === '/api/skills.json') continue;
      if (validStaticPaths.has(p)) continue;
      const diskPath = path.join(SITE_DIR, decodeURIComponent(p.replace(/^\/+/, '')));
      if (!fs.existsSync(diskPath)) {
        errors.push(`${rel}: 死链 ${p}`);
      }
    }
  }

  if (errors.length) {
    throw new Error(`静态页体检发现 ${errors.length} 个问题：\n  - ` + errors.slice(0, 10).join('\n  - '));
  }
}

function main() {
  const t0 = Date.now();
  const bundle = loadSiteBundle();
  const pageMap = new Map();

  pageMap.set(path.join('guides', 'index.html'), renderGuidesIndex(bundle));
  for (const g of bundle.GUIDES) {
    pageMap.set(path.join('guides', g.slug, 'index.html'), renderGuidePage(g, bundle));
  }
  for (const c of bundle.CATS) {
    pageMap.set(path.join('category', c.key, 'index.html'), renderCategoryPage(c, bundle));
  }
  for (const a of bundle.AUTHORS) {
    pageMap.set(path.join('author', a.slug, 'index.html'), renderAuthorPage(a, bundle));
  }
  for (const s of bundle.SKILLS) {
    pageMap.set(path.join('skill', s.id, 'index.html'), renderSkillPage(s, bundle));
  }
  pageMap.set(path.join('about', 'index.html'), renderAboutPage(bundle));

  // 全站自动化体检（在写盘前兜底）
  auditPages(pageMap);

  const stats = { total: 0, changed: 0, unchanged: 0, bytes: 0 };
  const expectedAbs = new Set();
  for (const [rel, html] of pageMap.entries()) {
    const abs = path.resolve(SITE_DIR, rel);
    expectedAbs.add(abs);
    syncWrite(abs, html, stats);
  }

  let removed = 0;
  for (const dir of ['guides', 'category', 'author', 'skill', 'about']) {
    removed += cleanStaleHtml(dir, expectedAbs);
  }

  const mb = (stats.bytes / 1024 / 1024).toFixed(2);
  const ms = Date.now() - t0;
  if (CHECK_ONLY) {
    console.log(`· 校验模式：共 ${stats.total} 页（${stats.changed} 处需更新 · ${mb} MB · 体检 0 错 · ${ms} ms）`);
  } else {
    console.log(
      `✅ 静态页矩阵生成完成：共 ${stats.total} 页` +
      `（1 指南总览 + ${bundle.GUIDES.length} 场景页 + ${bundle.CATS.length} 分类页 + ${bundle.AUTHORS.length} 创作者页 + ${bundle.SKILLS.length} 详情页 + 1 关于页）` +
      ` · 写入 ${stats.changed} / 跳过 ${stats.unchanged}${removed ? ` / 清理 ${removed}` : ''}` +
      ` · 总计 ${mb} MB · 体检 0 错 · ${ms} ms`
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
  // ESA 直接构建站点，不使用 GitHub Pages 的部署产物。页面中的下载链接要同时可用。
  if (!CHECK_ONLY) await import('./build-dawson-skills-radar.mjs');
}
