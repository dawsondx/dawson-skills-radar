#!/usr/bin/env node
// 收录规范见 AGENTS.md。inspect 仅保存候选，commit 在副本中构建，verify 只读验收。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stageCollection } from './skill-stage.mjs';
import { selectedCandidate, writeDemos } from './cover-review.mjs';
import { authorCheck, ownerOf, parseGithubInput, skillKey, readmeStats, validateCard, validateEditorial, validateArt } from './skill-rules.mjs';
import { fetchOne } from '../site/server/upstream.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_PATH = path.join(ROOT, 'site', 'assets', 'js', 'data.js');
const SEED_PATH = path.join(ROOT, 'site', 'server', 'seed.json');
const ENRICH_PATH = path.join(ROOT, '_tools', 'search-enrich.json');
const TAXONOMY_PATH = path.join(ROOT, '_tools', 'search-taxonomy.json');
const README_PATH = path.join(ROOT, 'README.md');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const AUTHOR_PALETTE = [
  '#C2410C', '#0D9488', '#E2603F', '#B45309', '#BE185D',
  '#7C3AED', '#0F766E', '#1D4ED8', '#4B5563', '#9F1239',
  '#0891B2', '#166534', '#92400E', '#1E40AF'
];

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
}
function slugify(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function escJS(s) {
  return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}


function loadCurrentData() {
  const w = {};
  w.window = w;
  for (const name of ['data','cover-art','demo-images','card-template']) {
    const filename = path.join(ROOT, 'site/assets/js', name + '.js');
    vm.runInNewContext(fs.readFileSync(filename, 'utf8'), w, { filename });
  }
  return w;
}

async function fetchRepoHtmlMeta(repo) {
  const url = `https://github.com/${repo}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) return { ok: false, status: res.status, finalRepo: repo };
  const html = await res.text();
  const num = (k) => {
    const m = html.match(new RegExp('"' + k + '":(\\d+)'));
    return m ? Number(m[1]) : null;
  };
  const str = (k) => {
    const m = html.match(new RegExp('"' + k + '":"((?:[^"\\\\]|\\\\.)*)"'));
    if (!m) return null;
    try { return JSON.parse('"' + m[1] + '"'); } catch { return m[1]; }
  };
  const finalRepo = (() => {
    const m = res.url.match(/github\.com\/([^/]+)\/([^/?#]+)/);
    return m ? `${m[1]}/${m[2]}` : repo;
  })();
  // 顺手判断仓库 HTML 里常见的 star 兜底（当内嵌 JSON 缺 stargazerCount 时）
  let stars = num('stargazerCount');
  if (stars == null) {
    const mStar = html.match(/id="repo-stars-counter-star"[^>]*title="([0-9,]+)"/i)
      || html.match(/aria-label="([0-9,]+) users starred this repository"/i);
    if (mStar) stars = Number(mStar[1].replace(/,/g, ''));
  }
  const isOrg = /"owner":\{[^}]*"__typename":"Organization"/.test(html)
    || /<meta name="octolytics-dimension-user_login"[^>]*>/i.test(html) && /"organization":\{/.test(html);
  return {
    ok: true,
    status: 200,
    finalRepo,
    stars,
    githubDesc: str('description') || '',
    archived: /"isArchived":true|This repository was archived by the owner/i.test(html),
    isOrg
  };
}

async function fetchRawFirst(candidates) {
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000)
      });
      if (res.ok) {
        const text = await res.text();
        if (text.trim() && !/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(text)) return { url, text };
      }
    } catch {}
  }
  return null;
}

async function fetchRepoDocs(s) {
  const base = 'https://raw.githubusercontent.com/' + s.repo + '/' + (s.path?.slice(5) || 'HEAD') + '/';
  const tryFiles = names => fetchRawFirst(names.map(name => base + name));
  const [skillMd, readme] = await Promise.all([
    tryFiles(['SKILL.md','skill.md','SKILL.MD']),
    tryFiles(['README.md','readme.md','README.MD','README_CN.md','README.zh-CN.md'])
  ]);
  return { hasSkillMd: !!skillMd, skillMdPreview: skillMd?.text.slice(0, 2200) || '',
    readmePreview: readme?.text.slice(0, 2600) || '' };
}

function parentFor(s, list) {
  if (!s.path) return;
  return list.find(x => !x.path && x.repo.toLowerCase() === s.repo.toLowerCase());
}

function inspectCovers(items) {
  if (!items.length) return [];
  return JSON.parse(execFileSync(process.execPath, [
    path.join(ROOT, '_tools/fetch-demo-images.mjs'), '--preview', '--stdin', '--ids', items.map(s => s.id).join(',')
  ], { input: JSON.stringify(items), encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 8e6 }));
}

async function cmdInspect(inputs) {
  if (!inputs.length) throw Error('用法：node _tools/add-skill.mjs inspect <github-url> [url2 ...]');
  const w = loadCurrentData();
  const taxonomy = JSON.parse(fs.readFileSync(TAXONOMY_PATH, 'utf8'));
  const existingIds = new Set(w.SKILLS.map(s => s.id));
  const results = [];
  const additions = [];
  for (const input of inputs) {
    const parsed = parseGithubInput(input);
    const meta = await fetchRepoHtmlMeta(parsed.repo).catch(e => ({
      ok: false, finalRepo: parsed.repo, error: e.message
    }));
    const repo = meta.finalRepo;
    const s = { ...parsed, repo };
    const duplicate = [...w.SKILLS, ...additions].find(x => skillKey(x) === skillKey(s));
    const baseId = slugify(s.skill ? repo + '-' + s.skill : repo);
    let id = baseId;
    for (let n = 2; existingIds.has(id); n++) id = baseId + '-' + n;
    existingIds.add(id);
    const [ups, docs] = meta.ok ? await Promise.all([fetchOne(repo), fetchRepoDocs(s)]) : [null, {}];
    const item = { input, accessible: meta.ok, httpStatus: meta.status, error: meta.error,
      duplicate: duplicate ? { id: duplicate.id, name: duplicate.name, repo: duplicate.repo, cat: duplicate.cat,
        inBatch: additions.includes(duplicate) } : null,
      repo, path: s.path || undefined, skill: s.skill || undefined, suggestedId: id, stars: meta.stars,
      archived: meta.archived, githubDesc: meta.githubDesc, ...docs,
      upstream: ups ? { upd: ups.row[0], ver: ups.row[1], verAt: ups.row[2], partial: ups.error } : null };
    results.push(item);
    if (meta.ok && !meta.archived && !duplicate) additions.push({ ...s, id, stars: meta.stars });
  }
  const covers = inspectCovers(additions);
  for (const s of results) {
    s.from = parentFor(s, [...w.SKILLS, ...additions])?.id;
    s.authorCheck = authorCheck(w, s.repo.split('/')[0], additions);
    s.coverReview = covers.find(r => r.id === s.suggestedId);
  }
  console.log(JSON.stringify({
    inspectedAt: todayStr(), totalSkillsBefore: w.SKILLS.length,
    categories: w.CATS.map(({key, name, desc}) => ({ key, name, desc })),
    existingConcepts: taxonomy.concepts.map(({id, label}) => ({ id, label })),
    items: results,
    decision: '见 AGENTS.md，选 demoKey 或定制 coverArt，提供 4 条以上真实意图与 2–6 个别名。'
  }, null, 2));
}

/* ---------- 写入辅助函数（严格保持原文件风格与 CRLF） ---------- */
function insertAuthorInDataJs(src, author, eol) {
  const skillsMark = 'window.SKILLS = [';
  const sIdx = src.indexOf(skillsMark);
  if (sIdx < 0) throw new Error('data.js 中找不到 window.SKILLS');
  const endIdx = src.lastIndexOf('];', sIdx);
  if (endIdx < 0) throw new Error('data.js 中找不到 window.AUTHORS 结尾');
  const head = src.slice(0, endIdx).replace(/[\s,]+$/, '');
  const line = `  { owner: '${escJS(author.owner)}', name: '${escJS(author.name)}', kind: '${author.kind}', color: '${author.color}', note: '${escJS(author.note)}' }`;
  return head + ',' + eol + line + eol + src.slice(endIdx);
}

function insertSkillsInDataJs(src, items, eol) {
  const resIdx = src.indexOf('/* 站外延伸资源');
  if (resIdx < 0) throw new Error('data.js 中找不到「站外延伸资源」标记');
  const skillsEnd = src.lastIndexOf('];', resIdx);
  if (skillsEnd < 0) throw new Error('data.js 中找不到 SKILLS 数组结尾');

  const body = items.map((s) => {
    const extras = [];
    if (s.path) extras.push(`path: '${escJS(s.path)}'`);
    if (s.skill) extras.push(`skill: '${escJS(s.skill)}'`);
    if (s.from) extras.push(`from: '${escJS(s.from)}'`);
    if (s.subs) extras.push('subs: ' + JSON.stringify(s.subs));
    if (s.fit) extras.push("fit: 'contain'");
    const extraLine = extras.length ? `${eol}    ${extras.join(', ')},` : '';
    return [
      '  {',
      `    id: '${escJS(s.id)}', name: '${escJS(s.name)}', repo: '${escJS(s.repo)}',`,
      `    cat: '${escJS(s.cat)}', stars: ${s.stars}, img: '${escJS(s.img || '')}',${extraLine}`,
      `    desc: '${escJS(s.desc)}',`,
      `    tags: [${s.tags.map((t) => `'${escJS(t)}'`).join(', ')}]`,
      '  }'
    ].join(eol);
  }).join(',' + eol);

  const comment = `  /* ---------- ${todayStr()} 新增：由 add-skill.mjs 自动收录 ${items.length} 条 ---------- */`;
  const head = src.slice(0, skillsEnd).replace(/[\s,]+$/, '');
  return head + ',' + eol + eol + comment + eol + body + eol + src.slice(skillsEnd);
}

function updateUpsInDataJs(src, upsMap, newFetched, eol) {
  const upsStart = src.indexOf('window.UPS = {');
  if (upsStart < 0) throw new Error('data.js 中找不到 window.UPS');
  const upsEnd = src.indexOf('};', upsStart);
  if (upsEnd < 0) throw new Error('data.js 中找不到 window.UPS 结尾');

  const keys = Object.keys(upsMap).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const body = keys.map((r) => {
    const [a = '', b = '', c = ''] = upsMap[r] || [];
    return `  '${escJS(r)}': ['${escJS(a)}', '${escJS(b)}', '${escJS(c)}']`;
  }).join(',' + eol);

  let next = src.slice(0, upsStart) + `window.UPS = {${eol}${body}${eol}` + src.slice(upsEnd);
  if (newFetched) {
    next = next.replace(/window\.UPS_FETCHED = '[^']*';/, `window.UPS_FETCHED = '${newFetched}';`);
  }
  return next;
}

function runNodeScript(relScript, args = []) {
  execFileSync(process.execPath, [path.join(ROOT, relScript), ...args], {
    cwd: ROOT,
    stdio: 'inherit'
  });
}

function normalize(raw, w, taxonomy) {
  const parsed = parseGithubInput(raw.repo);
  const item = { ...raw, repo: parsed.repo, path: raw.path || parsed.path, skill: raw.skill || parsed.skill };
  if (parsed.path && parsed.path !== item.path) throw Error('链接与 path 不匹配 ' + raw.repo);
  if (item.path && !item.skill) item.skill = item.path.split('/').at(-1);
  item.id ||= slugify(item.repo + '-' + item.skill);
  try {
    validateCard(item, new Set(w.CATS.map(c => c.key)));
    validateEditorial(item, taxonomy);
    if (item.img || !!item.demoKey === !!item.coverArt) throw Error('请选择一张候选 demoKey 或提供 coverArt');
    if (item.coverArt) {
      if (item.fit) throw Error('fit 仅适用于真实演示图');
      w.COVER_ART[item.id] = item.coverArt;
      validateArt(item, item.coverArt, w);
    }
  } catch (e) { throw Error('[' + item.id + '] ' + e.message); }
  return item;
}

function checkUnique(w, list) {
  const keys = new Set(w.SKILLS.map(skillKey));
  const ids = new Set(w.SKILLS.map(s => s.id));
  for (const s of list) {
    if (ids.has(s.id)) throw Error('id 冲突 ' + s.id);
    if (keys.has(skillKey(s))) throw Error('重复收录 ' + skillKey(s));
    keys.add(skillKey(s));
    ids.add(s.id);
  }
}

async function refreshItems(w, list) {
  const byRepo = new Map();
  for (const s of list) {
    const key = s.repo.toLowerCase();
    if (!byRepo.has(key)) {
      const meta = await fetchRepoHtmlMeta(s.repo);
      if (!meta.ok || meta.archived) throw Error(s.repo + ' 不可访问或已归档，暂不收录');
      const repo = w.SKILLS.find(x => x.repo.toLowerCase() === meta.finalRepo.toLowerCase())?.repo || meta.finalRepo;
      if (!Number.isSafeInteger(meta.stars) || meta.stars < 0) throw Error(repo + ' 未能核实 Star 数，请重新 inspect');
      const ups = await fetchOne(repo, { prevRow: w.UPS[repo] });
      if (!ups.row[0]) throw Error(repo + ' 未能核实最近提交日期，请重试');
      if (ups.error) console.warn(repo + ' 部分上游元数据不可用，沿用已知值或留空');
      byRepo.set(key, { repo, stars: meta.stars, upstream: ups.row });
    }
    Object.assign(s, byRepo.get(key));
  }
  checkUnique(w, list);
  for (const s of list) {
    const from = parentFor(s, [...w.SKILLS, ...list])?.id;
    if (s.from && from !== s.from) throw Error(s.id + ' 父卡不在同一仓库');
    s.from = from;
  }
}

function updateCovers(w, list, sourceRoot) {
  const dir = path.join(ROOT, 'site/assets/js');
  const artFile = path.join(dir, 'cover-art.js');
  const artLines = [];
  const sources = w.DEMO_SOURCES || {};
  for (const item of list) {
    if (item.coverArt) {
      artLines.push('  ' + JSON.stringify(item.id) + ': ' + JSON.stringify(item.coverArt));
    } else {
      const { buf, file, source } = selectedCandidate(sourceRoot, item);
      if (Object.values(sources).includes(source)) throw Error(item.id + ' 已有其他条目使用该原图，请另选');
      fs.writeFileSync(path.join(ROOT, 'site/assets/img', file), buf, { flag: 'wx' });
      w.DEMO_IMGS[item.id] = file;
      sources[item.id] = source;
    }
  }
  if (artLines.length) {
    const src = fs.readFileSync(artFile, 'utf8');
    const eol = src.includes('\r\n') ? '\r\n' : '\n';
    if (!/\n};\s*$/.test(src)) throw Error('cover-art.js 结构异常');
    fs.writeFileSync(artFile, src.replace(/,?\r?\n};\s*$/, () =>
      ',' + eol + artLines.join(',' + eol) + eol + '};' + eol));
  }
  if (list.some(s => s.demoKey)) writeDemos(path.join(dir, 'demo-images.js'), w.DEMO_IMGS, sources);
}

function updateCatalog(w, items, taxonomy) {
  let src = fs.readFileSync(DATA_PATH, 'utf8');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const enrichment = JSON.parse(fs.readFileSync(ENRICH_PATH, 'utf8'));
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  const authors = new Set();
  // 已有合集首次补齐明细，必须能逐一对应到同仓的子卡，避免把其他仓库的说明写进父卡。
  for (const s of items.filter(item => item.parentCatalog)) {
    const parent = w.SKILLS.find(p => p.id === s.from && p.repo === s.repo);
    if (!parent || parent.cat !== 'pack' || parent.subs) throw Error('父卡不存在或已有明细 ' + s.id);
    const { desc, subs } = s.parentCatalog;
    validateCard({ ...parent, desc, subs, searchIntents:s.searchIntents, searchAliases:s.searchAliases },
      new Set(w.CATS.map(c => c.key)));
    const dirs = [...w.SKILLS, ...items].filter(x => x.from === parent.id).map(x => x.path.split('/').slice(2).join('/'));
    if (!subs || subs.length !== dirs.length || !subs.every(x => dirs.includes(x.dir))) throw Error('合集明细与子卡不一致');
    const start = src.indexOf("id: '" + parent.id + "', name:");
    const previous = "desc: '" + escJS(parent.desc) + "',";
    const at = src.indexOf(previous, start);
    if (start < 0 || at < 0 || at > src.indexOf('tags:', start)) throw Error('未找到父卡文案 ' + parent.id);
    src = src.slice(0, at) + "desc: '" + escJS(desc) + "'," + eol + '    subs: ' + JSON.stringify(subs) + ',' + src.slice(at + previous.length);
    parent.subs = subs;
  }
  for (const s of items) {
    const owner = ownerOf(s);
    const check = authorCheck(w, s.repo.split('/')[0], items);
    const a = s.newAuthor;
    if (a) {
      if (check.author || authors.has(owner)) throw Error('重复声明作者 ' + owner);
      if (ownerOf({repo:a.owner}) !== owner || (check.suggested?.kind !== a.kind && s.authorOverride !== true)) {
        throw Error(owner + ' 不符合该作者类型的准入条件，' + check.reason);
      }
      const used = w.AUTHORS.map(x => x.color);
      const color = a.color || AUTHOR_PALETTE.find(x => !used.includes(x)) || AUTHOR_PALETTE[authors.size % AUTHOR_PALETTE.length];
      src = insertAuthorInDataJs(src, { ...a, color }, eol);
      authors.add(owner);
      taxonomy.authorAliases[owner] = [...new Set([...(taxonomy.authorAliases[owner] || []), a.name, a.owner, ...(a.aliases || [])])];
    }
    w.UPS[s.repo] = seed.data[s.repo] = s.upstream;
    enrichment[s.id] = { i: s.searchIntents, a: s.searchAliases };
    for (const nt of s.newTaxonomyTerms || []) {
      const target = taxonomy.concepts.find(c => c.id === nt.conceptId);
      target.terms = [...new Set([...target.terms, ...nt.terms])];
    }
    console.log('[' + s.id + '] ' + s.name + ' · ' + owner + ' ' + check.before.count + ' → ' + check.after.count +
      ' 张卡片，' + check.after.repoCount + ' 个仓库，★ ' + check.after.totalStars + ' · ' + check.status);
  }
  src = insertSkillsInDataJs(src, items, eol);
  fs.writeFileSync(DATA_PATH, updateUpsInDataJs(src, w.UPS, w.UPS_FETCHED, eol));
  fs.writeFileSync(SEED_PATH, JSON.stringify(seed));
  enrichment._meta = { ...enrichment._meta, updated: todayStr() };
  fs.writeFileSync(ENRICH_PATH, JSON.stringify(enrichment, null, 2) + '\n');
  if (authors.size || items.some(s => s.newTaxonomyTerms?.length)) {
    fs.writeFileSync(TAXONOMY_PATH, JSON.stringify(taxonomy, null, 2) + '\n');
  }
  const updated = loadCurrentData();
  if (updated.SKILLS.length !== w.SKILLS.length + items.length || updated.AUTHORS.length !== w.AUTHORS.length + authors.size) {
    throw Error('写入后卡片或作者数量不符');
  }
  const readme = fs.readFileSync(README_PATH, 'utf8');
  if (!readme.includes(readmeStats(w))) throw Error('README 原计数与数据不符');
  fs.writeFileSync(README_PATH, readme.replace(readmeStats(w), readmeStats(updated)));
}

// 通过动态导入让脚本、子进程与所有输出路径都指向隔离副本。
export async function collect(input, sourceRoot) {
  const w = loadCurrentData();
  const taxonomy = JSON.parse(fs.readFileSync(TAXONOMY_PATH, 'utf8'));
  const items = input.map(raw => normalize(raw, w, taxonomy));
  checkUnique(w, items);
  await refreshItems(w, items);
  updateCovers(w, items, sourceRoot);
  updateCatalog(w, items, taxonomy);
  const ids = items.map(s => s.id).join(',');
  const sources = [ids, ...items.filter(s => s.parentCatalog).map(s => s.from)];
  runNodeScript('_tools/fetch-skillmd.mjs', ['--ids', sources.join(',')]);
  runNodeScript('_tools/build-search-index.mjs');
  runNodeScript('_tools/prerender.mjs');
  runNodeScript('_tools/prerender.mjs', ['--check']);
  runNodeScript('_tools/build-pages.mjs');
  runNodeScript('_tools/build-seo.mjs');
  runNodeScript('_tools/build-dawson-skills-radar.mjs');
  runNodeScript('_tools/verify-skills.mjs', ['--ids', ids]);
  runNodeScript('_tools/eval-search.mjs', ['--strict']);
  execFileSync(process.execPath, ['--test', '_tools/dawson-skills-radar.test.mjs'], { cwd: ROOT, stdio: 'inherit' });
}

async function main([command, ...args]) {
  if (command === 'inspect') return cmdInspect(args);
  if (command === 'verify') return runNodeScript('_tools/verify-skills.mjs', args);
  if (command !== 'commit') throw Error('用法：node _tools/add-skill.mjs inspect <url...> | commit <JSON 文件或 -> [--dry] | verify [--ids a,b]');
  const dry = args.includes('--dry');
  const files = args.filter(x => x !== '--dry');
  if (files.length !== 1 || files[0].startsWith('--')) throw Error('请指定决策文件或 -，仅支持 --dry，不能跳过抓取与验收');
  const data = JSON.parse(fs.readFileSync(files[0] === '-' ? 0 : files[0], 'utf8').replace(/^\uFEFF/, ''));
  const input = Array.isArray(data) ? data : data.items || [data];
  if (!Array.isArray(input) || !input.length) throw Error('决策列表为空');
  await stageCollection(ROOT, dry, async stage => {
    const worker = await import(pathToFileURL(path.join(stage, '_tools/add-skill.mjs')).href);
    await worker.collect(input, ROOT);
  });
  console.log(dry ? '预演通过，未写回任何文件。' : '本地收录完成，共 ' + input.length + ' 张卡片，尚未发布。');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => {
    console.error('收录操作失败，' + e.message);
    process.exitCode = 1;
  });
}
