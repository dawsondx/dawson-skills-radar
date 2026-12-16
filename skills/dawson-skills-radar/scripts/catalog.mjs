import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const CLIENT_VERSION = '2.0.0';
export const SITE = 'https://skills.dawsondx.top';
const bundled = new URL('../references/catalog.json', import.meta.url);
const maxBytes = 5 * 1024 * 1024;
const semver = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const text = x => typeof x === 'string' && !!x.trim();
const id = x => text(x) && /^[a-z0-9_][\w.-]*$/i.test(x) && !Object.hasOwn(Object.prototype, x);
const words = a => Array.isArray(a) && a.length > 0 && a.every(text);
const check = (ok, field) => {
  if (!ok) throw Error('无效的 dawson-skills-radar 目录 · ' + field);
};

// The feed contains data, never executable code. Validate before use and before replacing a good cache.
export function validateCatalog(c) {
  check(c?.version === 1 && semver.test(c.clientVersion) && text(c.clientVersion), 'version');
  check(/^\d{4}-\d{2}-\d{2}$/.test(c.updatedAt) && text(c.updatedAt) &&
    text(c.generatedAt) && new Date(c.generatedAt).toISOString() === c.generatedAt, 'date');
  const idx = c.searchIndex;
  check(idx?.v === 1 && idx.docs && words(idx.stopwords) && Array.isArray(idx.concepts) &&
    idx.concepts.every(k => id(k.id) && words(k.t) && (!k.r || Array.isArray(k.r) && k.r.every(text))), 'index');
  check(Array.isArray(c.cats) && c.cats.every(cat => id(cat.key) && text(cat.name)), 'categories');
  check(Array.isArray(c.pulse?.items) && c.pulse.items.every(p => id(p.id) && Number.isFinite(p.week)), 'pulse');
  check(Array.isArray(c.skills) && c.total === c.skills.length && c.total > 0 &&
    Object.keys(idx.docs).length === c.total, 'total');
  const ids = new Set();
  for (const s of c.skills) {
    check(id(s.id) && !ids.has(s.id) && text(s.name) && text(s.desc) && words(s.tags) &&
      id(s.owner) && text(s.repo) && s.repo.split('/').length === 2 && s.repo.split('/').every(id) &&
      s.repo.startsWith(s.owner + '/') && c.cats.some(cat => cat.key === s.cat) &&
      ['collection', 'skill', 'unverified'].includes(s.kind) && Number.isFinite(s.stars), s.id);
    ids.add(s.id);
    check((!s.author || text(s.author.name) && id(s.author.owner)) &&
      (!s.skill || id(s.skill)) && (!s.declared || id(s.declared)) &&
      (!s.subpath || text(s.subpath) && /^tree\/[\w./-]+$/.test(s.subpath) && !s.subpath.includes('..')) &&
      (!s.img || text(s.img) && /^[^/\\]+$/.test(s.img)) &&
      (!s.subs || Array.isArray(s.subs) && s.subs.every(x => text(x.name))), s.id + ' metadata');
    const doc = idx.docs[s.id];
    check(doc && ['a','b','c','i','s'].every(k => doc[k] === undefined ||
      Array.isArray(doc[k]) && doc[k].every(text)), s.id + ' search');
  }
  const queryKeys = new Set();
  check(Array.isArray(c.guides) && c.guides.length > 0, 'guides');
  for (const g of c.guides) {
    check(id(g.slug) && Array.isArray(g.items) && g.items.every(i => ids.has(i.id) && text(i.bestFor)) &&
      Array.isArray(g.selections) && words(g.relatedCats) &&
      g.relatedCats.every(k => c.cats.some(cat => cat.key === k)), g.slug);
    for (const rule of g.selections) {
      check(words(rule.queries) && Array.isArray(rule.picks) && new Set(rule.picks).size === rule.picks.length &&
        rule.picks.every(key => g.items.some(it => it.id === key)) &&
        Array.isArray(rule.signals) && rule.signals.length > 0 && rule.signals.every(words), g.slug + ' selections');
      for (const q of rule.queries) {
        const key = compact(q);
        check(!queryKeys.has(key), '重复的选型词 ' + q);
        queryKeys.add(key);
      }
    }
  }
  return c;
}

export const compact = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

export function updateInfo(latest, host) {
  const installed = CLIENT_VERSION.split('.').map(Number);
  const available = latest.split('.').map(Number);
  const diff = available.findIndex((value, i) => value !== installed[i]);
  if (diff < 0 || available[diff] < installed[diff]) return undefined;
  const zip = host === 'workbuddy' ? 'dawson-skills-radar-workbuddy.zip' : 'dawson-skills-radar.zip';
  return { installed: CLIENT_VERSION, latest, download: SITE + '/downloads/' + zip };
}

function cachePath() {
  const base = process.platform === 'win32' ? process.env.LOCALAPPDATA : process.env.XDG_CACHE_HOME;
  return path.join(base && path.isAbsolute(base) ? base : path.join(os.homedir(), '.cache'),
    'dawson-skills-radar', 'catalog-v1.json');
}

function readFile(file) {
  if (fs.statSync(file).size > maxBytes) throw Error('目录过大');
  return validateCatalog(JSON.parse(fs.readFileSync(file, 'utf8')));
}

function saveCache(file, data) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
    // A slower request must not replace a newer response from another query.
    let prior;
    try { prior = readFile(file); } catch { /* missing or broken cache */ }
    if (!prior || prior.generatedAt < data.generatedAt) fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

async function fetchCatalog(request) {
  const response = await request(SITE + '/api/dawson-skills-radar.json', {
    signal: AbortSignal.timeout(4000), redirect: 'error', cache: 'no-cache'
  });
  if (!response.ok || !response.body) throw Error('HTTP ' + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw Error('目录过大');
    chunks.push(chunk);
  }
  return validateCatalog(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

// Never send the query, workspace path or installed names. Offline mode performs no requests.
export async function loadCatalog({ offline = false, request = fetch, cacheFile = cachePath() } = {}) {
  const local = readFile(bundled);
  let cached;
  try { cached = readFile(cacheFile); } catch { /* first run or corrupt cache */ }
  const useCache = cached && cached.generatedAt >= local.generatedAt;
  const data = useCache ? cached : local;
  let reason = 'offline';
  if (!offline) {
    try {
      const remote = await fetchCatalog(request);
      if (remote.generatedAt >= data.generatedAt && remote.updatedAt >= data.updatedAt) {
        let cacheWarning;
        if (!cached || cached.generatedAt !== remote.generatedAt) {
          try { saveCache(cacheFile, remote); }
          catch { cacheWarning = '本次在线目录可用，但未能写入本机缓存。'; }
        }
        return { data: remote, source: 'online', cacheWarning };
      }
      reason = 'stale';
    } catch { reason = 'unavailable'; }
  }
  return { data, source: useCache ? 'cache' : 'bundled', reason };
}
