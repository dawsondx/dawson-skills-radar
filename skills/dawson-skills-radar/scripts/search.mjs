#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import './search-engine.js';
import { CLIENT_VERSION, SITE as site, compact, loadCatalog, updateInfo } from './catalog.mjs';

const hosts = ['generic', 'codex', 'dsh', 'workbuddy', 'claude'];
export function normalizeTask(input) {
  const q = compact(input);
  if (/ppt|演示文稿|幻灯片|powerpoint/.test(q)) {
    if (/网页|html|发.{0,4}链接|浏览器|在线分享/.test(q) && !/不(想)?(要|用|做)?(网页|html)|网页转ppt/.test(q)) return '网页幻灯片';
    if (/公司模板|企业模板|套用.{0,6}模板|复用.{0,6}模板/.test(q)) return '公司模板';
    if (/能.{0,5}改|继续改|可编辑|原生|交付.{0,4}原件/.test(q)) return '可编辑PPTX';
  }
  if (/公众号|微信编辑器/.test(q) && /排版|粘贴|贴进|粘进/.test(q)) return '公众号排版';
  if (/写.{0,3}公众号|公众号.{0,4}写作/.test(q)) return '写公众号';
  if (/小红书/.test(q) && /封面/.test(q)) return '小红书封面';
  if (/pdf.{0,6}转.{0,6}(markdown|md)/.test(q)) return 'PDF转Markdown';
  if (/(markdown|md).{0,6}转.{0,4}pdf/.test(q)) return 'Markdown转PDF';
  if (/去掉?ai味|降低ai味|像人说的话/.test(q)) {
    if (/网页|设计|前端|网站/.test(q)) return '网页去AI味';
    return /英文|english/.test(q) ? '英文去AI味' : '中文去AI味';
  }
  if (/^[a-z0-9._/-]+$/i.test(q)) return input.trim();
  return input.trim().replace(/^(请)?(帮我|给我)?(找找?|推荐|搜搜?|有没有)(一下|几个|一款|一个)?(开源的)?/i, '')
    .replace(/(有哪些开源|的)?\s*(skills?|技能)[呢吗？?！!。]*$/i, '').trim();
}

// Match only top-level skill names. No recursive scans, file bodies in output or source claims.
export function installedNames(host, cwd = process.cwd(), home = os.homedir(), env = process.env) {
  if (host === 'generic') return null;
  const shared = [path.join(cwd, '.agents/skills'), path.join(home, '.agents/skills')];
  const roots = {
    workbuddy: [path.join(home, '.workbuddy/skills')],
    claude: [path.join(cwd, '.claude/skills'), path.join(home, '.claude/skills')],
    codex: [...shared, path.join(env.CODEX_HOME || path.join(home, '.codex'), 'skills')],
    dsh: [...shared, path.join(cwd, '.dsh/skills'), path.join(env.DSH_HOME || path.join(home, '.dsh'), 'skills')]
  }[host];
  const names = new Set();
  let readable = false;
  for (const root of new Set(roots)) {
    let entries;
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    readable = true;
    for (const entry of entries) {
      if (entry.name.startsWith('.') || !(entry.isDirectory() || entry.isSymbolicLink())) continue;
      let fd;
      try {
        fd = fs.openSync(path.join(root, entry.name, 'SKILL.md'), 'r');
        if (!fs.fstatSync(fd).isFile()) continue;
        const buf = Buffer.alloc(2048);
        const text = buf.toString('utf8', 0, fs.readSync(fd, buf)).replace(/^\uFEFF/, '');
        const header = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
        const name = header?.match(/^name:[ \t]*["']?([\w.-]+)["']?[ \t]*\r?$/m)?.[1];
        names.add((name || entry.name).toLowerCase());
      } catch { /* Broken links and unavailable files are inconclusive. */ }
      finally { if (fd !== undefined) fs.closeSync(fd); }
    }
  }
  return readable ? names : null;
}

function guidance(s, host, detected) {
  if (s.kind === 'collection') return '先选具体子技能，核实子目录，不整仓安装。';
  if (detected) return '本地发现同名技能，先核实来源和可用性，优先复用。';
  const check = s.kind === 'skill' ? '核对原仓依赖和权限。' : '仅有目录线索，先核实原仓是否提供可安装的 SKILL.md。';
  if (host === 'workbuddy') return check + '优先查 WorkBuddy 市场，外部技能需将对应技能目录打包后用「添加技能 → 上传技能」导入。';
  if (host === 'dsh') return check + '将选定的完整技能目录放入项目 .dsh/skills/，再检查是否识别。';
  if (host === 'claude') return check + '将选定的完整技能目录放入项目 .claude/skills/，再检查是否识别。';
  if (s.kind !== 'skill') return check + '按原作者说明操作。';
  if (host === 'codex') return check + '将选定的完整技能目录放入项目 .agents/skills/。';
  return check + '按当前宿主支持的方式导入选定的完整技能目录。';
}

const engines = new WeakMap();
function searchCatalog(data, query) {
  if (!engines.has(data)) engines.set(data, globalThis.SkillSearch.createEngine(data.skills, data));
  return engines.get(data).search(query).items;
}

function selectionFor(data, input) {
  const key = compact(input);
  for (const guide of data.guides) {
    const rule = guide.selections.find(r => r.queries.some(q => compact(q) === key));
    if (rule) return { guide, rule };
  }
}

// Consider the whole catalog even when a guide has three or more picks.
// Each signal group must have evidence. Combining "PDF" and "Markdown" alone
// would include converters that only work in the opposite direction.
function blend(data, query, { guide, rule }) {
  const curated = rule.picks.map(id => ({ skill: data.skills.find(s => s.id === id), basis: 'editorial' }));
  const results = new Map(searchCatalog(data, query).map(hit => [hit.skill.id, hit]));
  const queries = rule.queries.map(compact);
  const dynamic = [];
  for (const skill of data.skills) {
    if (rule.picks.includes(skill.id) || skill.kind === 'collection' || !guide.relatedCats.includes(skill.cat)) continue;
    const hit = results.get(skill.id);
    const intents = data.searchIndex.docs[skill.id].i || [];
    const facts = [skill.name, ...skill.tags, ...intents, skill.desc].map(compact);
    const exactIntent = intents.some(i => queries.includes(compact(i)));
    const signals = rule.signals.map(group => group.find(t => facts.some(f => f.includes(compact(t)))));
    if (!exactIntent && !signals.every(Boolean)) continue;
    dynamic.push({
      skill, basis: 'search', badge: exactIntent ? query : signals.join(' · '),
      exactIntent, score: hit?.score || 0
    });
  }
  dynamic.sort((a, b) => Number(b.exactIntent) - Number(a.exactIntent) || b.score - a.score);
  return [...curated.slice(0, dynamic.length ? 2 : 3), ...dynamic].slice(0, 3);
}

function exactMatches(data, input) {
  const key = input.trim().toLowerCase();
  const byId = data.skills.find(s => s.id === key);
  if (byId) return [byId];
  const named = data.skills.filter(s => [s.repo, s.name].some(v => v.toLowerCase() === key));
  if (named.length) return named.sort((a, b) => Number(!!a.subpath) - Number(!!b.subpath));
  return data.skills.filter(s => [s.owner, s.author?.name].some(v => v?.toLowerCase() === key));
}

function findCandidates(data, input) {
  const raw = input.trim().replace(/[？?！!。]+$/, '');
  const direct = exactMatches(data, raw);
  const typed = selectionFor(data, raw);
  const normalized = direct.length ? raw : normalizeTask(raw);
  const selection = typed || selectionFor(data, normalized);
  if (selection && !direct.some(s => [s.id, s.repo].includes(raw.toLowerCase()))) {
    const query = selection.rule.queries[0];
    return { query, topic: selection.guide, hits: blend(data, query, selection) };
  }
  const exact = direct.length ? direct : exactMatches(data, normalized);
  if (exact.length) return { query: normalized, hits: exact.map(skill => ({ skill, basis: 'exact' })) };
  const hits = !normalized ? [] : searchCatalog(data, normalized)
    .filter(h => h.matchedSlots === h.totalSlots && (h.tier === 2 || h.reason !== 'body'));
  return { query: normalized, hits };
}

export function status({ data, source, reason, cacheWarning }, host) {
  return {
    source, reason, cacheWarning, updatedAt: data.updatedAt, generatedAt: data.generatedAt,
    total: data.total, version: CLIENT_VERSION, update: updateInfo(data.clientVersion, host)
  };
}

export function recommend(catalog, input, host = 'generic', local = null) {
  const { data } = catalog;
  const { query, topic, hits } = findCandidates(data, input);
  const results = hits.slice(0, 3).map(({ skill: s, badge, basis = 'search' }) => {
    const guide = topic || data.guides.find(g => g.items.some(it => it.id === s.id));
    const match = s.kind !== 'collection' && local && (s.skill || s.declared ?
      [s.skill || s.declared] : [s.id, s.repo.split('/')[1]]).find(n => local.has(n.toLowerCase()));
    const repo = 'https://github.com/' + s.repo + (s.subpath ? '/' + s.subpath : '');
    const target = s.skill || s.declared;
    const command = !match && target && s.kind === 'skill' && ['codex','generic'].includes(host)
      ? 'npx skills add ' + s.repo + ' --skill ' + target + (host === 'codex' ? ' -a codex' : '')
      : undefined;
    return {
      id: s.id, name: s.name, basis, kind: s.kind, description: s.desc, tags: s.tags,
      bestFor: guide?.items.find(it => it.id === s.id)?.bestFor, matched: badge || undefined,
      details: site + '/skill/' + encodeURIComponent(s.id) + '/',
      preview: s.img ? site + '/assets/img/' + encodeURIComponent(s.img) : undefined,
      guide: guide && site + '/guides/' + guide.slug + '/', github: repo,
      sameName: match || undefined, setup: guidance(s, host, match), command
    };
  });
  return { ...status(catalog, host), query, host, localCheck: local ? 'partial' : 'unknown', results };
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    offline: { type: 'boolean' }, host: { type: 'string', default: 'generic' },
    'no-scan': { type: 'boolean' }, help: { type: 'boolean' },
    'check-update': { type: 'boolean' }, version: { type: 'boolean' }
  } });
  const input = positionals.join(' ').trim();
  if (values.version) {
    console.log(CLIENT_VERSION);
  } else if (values.help || !hosts.includes(values.host) || (!input && !values['check-update']) || input.length > 300) {
    console.log('node search.mjs [--offline] [--no-scan] [--host ' + hosts.join('|') + '] "需求或名称（1–300 字）"\nnode search.mjs --version | --check-update [--host ...]');
    if (!values.help) process.exitCode = 1;
  } else {
    const catalog = await loadCatalog({ offline: values.offline });
    const output = values['check-update'] ? status(catalog, values.host) :
      recommend(catalog, input, values.host, values['no-scan'] ? null : installedNames(values.host));
    console.log(JSON.stringify(output, null, 2));
  }
}
