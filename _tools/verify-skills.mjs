#!/usr/bin/env node
// 只读检查落盘结果；无需联网或最初的决策文件。存量卡也检查可搜性及产物完整性。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { isImageSource } from './cover-review.mjs';
import { ownerOf, readmeStats, skillKey, validateCard, validateArt } from './skill-rules.mjs';
import { recommend } from '../skills/dawson-skills-radar/scripts/search.mjs';
import { loadCatalog } from '../skills/dawson-skills-radar/scripts/catalog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const json = rel => JSON.parse(read(rel));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const w = {};
w.window = w;
for (const file of ['data','demo-images','cover-art','card-template','skillmd','skillmd-index','search-index','search-engine','pulse']) {
  vm.runInNewContext(read('site/assets/js/' + file + '.js'), w, { filename: file + '.js' });
}
const { SKILLS: list, CATS, AUTHORS, CardTemplate: CT } = w;
const { values } = parseArgs({ options: { ids: { type: 'string' }, base: { type: 'string' } } });
const required = new Set(values.ids?.split(',') || []);
if (values.base !== undefined) {
  if (!/^[a-f0-9]{40}$/i.test(values.base)) throw Error('--base 需要上一版完整提交 SHA');
  const old = JSON.parse(execFileSync('git', ['show', values.base + ':site/api/skills.json'], {cwd:root, encoding:'utf8', maxBuffer:32e6}));
  const previous = new Map(old.skills.map(s => [s.id, s]));
  for (const s of list) {
    const prev = previous.get(s.id);
    if (!prev || prev.repo !== s.repo || prev.skill !== s.skill) required.add(s.id);
  }
}
for (const id of required) if (!list.some(s => s.id === id)) throw Error('无效的 --ids 条目 ' + JSON.stringify(id));
const api = json('site/api/skills.json');
const online = read('site/api/dawson-skills-radar.json');
const catalog = await loadCatalog({ offline: true, cacheFile: path.join(root, '_data/unused-verification-cache') });
const seed = json('site/server/seed.json').data;
const enriched = json('_tools/search-enrich.json');
const taxonomy = json('_tools/search-taxonomy.json');
const home = read('site/index.html'), sitemap = read('site/sitemap.xml'), full = read('site/llms-full.txt');
const categories = new Map(CATS.map(c => [c.key, read('site/category/' + c.key + '/index.html')]));
const authors = new Map(AUTHORS.map(a => [a.owner.toLowerCase(), a]));
const errors = [];
const expect = (ok, why) => { if (!ok) errors.push(why); };
const count = list.length;
expect(new Set(list.map(s => s.id)).size === count && new Set(list.map(skillKey)).size === count, '卡片 ID 或仓库子目录重复');
expect(authors.size === AUTHORS.length && api.authors.length === AUTHORS.length, '作者重复或作品集数量不符');
expect(read('README.md').includes(readmeStats(w)), 'README 计数未同步');
expect(api.total === count && api.skills.length === count && catalog.data.total === count, '目录总数不一致');
expect(online === read('skills/dawson-skills-radar/references/catalog.json') && same(catalog.data, JSON.parse(online)), '在线与离线选型目录不同');
expect(same(catalog.data.searchIndex.docs, w.SEARCH_INDEX.docs), 'dawson-skills-radar 搜索索引未同步');
expect(Object.keys(w.SEARCH_INDEX.docs).length === count, '搜索文档数量不符');

for (const s of list) {
  s.owner = s.repo.split('/')[0];
  s.author = authors.get(ownerOf(s)) || null;
  s.catName = CATS.find(c => c.key === s.cat)?.name;
  s.upd = w.UPS[s.repo]?.[0];
}
const engine = w.SkillSearch.createEngine(list, { cats: CATS, searchIndex: w.SEARCH_INDEX, pulse: w.PULSE });
const ranks = new Map();
function rank(s, q) {
  if (!ranks.has(q)) ranks.set(q, engine.search(q).items.map(hit => hit.skill.id));
  return ranks.get(q).indexOf(s.id) + 1;
}
const top3 = r => r > 0 && r <= 3;

for (const [owner, author] of authors) {
  const works = list.filter(s => ownerOf(s) === owner);
  const stats = CT.authorStats(works);
  const a = api.authors.find(x => x.slug === owner);
  const page = read('site/author/' + owner + '/index.html');
  expect(['count','repoCount','totalStars','skillCount','lastUpdated'].every(k => a?.[k] === stats[k]) &&
    page.includes(stats.count + ' 张技能卡片') && page.includes(stats.repoCount + ' 个独立仓库') &&
    page.includes(stats.lastUpdated) && works.every(s => page.includes('/skill/' + s.id + '/')), owner + ' 作者页或统计未同步');
  expect(taxonomy.authorAliases[owner]?.length && a?.name === author.name, owner + ' 缺作者索引或别名');
  expect(works.every(s => rank(s, author.name) > 0), owner + ' 按创作者显示名检索时作品不全');
}

let images = 0, rich = 0, history = 0;
for (const s of list) {
  const { id, repo } = s;
  const strict = required.has(id);
  const item = api.skills.find(x => x.id === id);
  const companion = catalog.data.skills.find(x => x.id === id);
  const { i: intents = [], a: aliases = [] } = enriched[id] || {};
  if (intents.length >= 4 && aliases.length >= 2) rich++;
  const image = s.img || w.DEMO_IMGS[id], art = w.COVER_ART[id];
  const doc = w.SEARCH_INDEX.docs[id], source = w.SKILLMD_FROM[id];
  const detail = read('site/skill/' + id + '/index.html');
  const link = '/skill/' + id + '/';
  const test = (ok, msg) => expect(ok, id + ' · ' + msg);
  const fromHistory = w.SKILLMD[id]?.startsWith('【历史快照');
  if (fromHistory) history++;
  test(home.includes(id) && categories.get(s.cat)?.includes(link) && sitemap.includes(link) && full.includes(link), '首页、分类、sitemap 或 llms-full 缺少链接');
  test(item?.repo === repo && item?.name === s.name && item?.category === s.cat && item?.github === CT.repoUrl(s) &&
    item?.installCli === CT.installCmd(s, 'npx') && detail.includes(CT.repoUrl(s)) && item?.author === s.author?.name &&
    (!s.author || detail.includes('/author/' + ownerOf(s) + '/')), '详情、作者、安装目标或目录 API 不一致');
  test(companion?.repo === repo && companion?.name === s.name && companion?.subpath === s.path &&
    companion?.skill === s.skill && companion?.img === (image || undefined) && companion?.author?.name === s.author?.name, '选型目录卡片未同步');
  test(s.upd && same(seed[repo], w.UPS[repo]) && item?.updatedAt === s.upd, 'UPS、seed 或 API 的更新时间不一致');
  test(w.SKILLMD[id]?.trim() && source?.toLowerCase().startsWith(repo.toLowerCase() + '/') &&
    w.SKILLMD_META[id] === (/^readme/i.test(source.split('/').at(-1)) ? 'readme' : 'md'), '源码快照或元信息无效');
  test(doc?.s?.length === 5 && doc.s.every(k => k !== id && w.SEARCH_INDEX.docs[k]), '语义近邻有缺失');
  if (image) {
    images++;
    const file = path.join(root, 'site/assets/img', image);
    test(path.basename(image) === image && fs.existsSync(file) && fs.statSync(file).size > 0, '演示图文件缺失');
  } else {
    const html = CT.coverHTML(s, CATS.find(c => c.key === s.cat));
    test(art && html.includes('cv-art art-') && !/undefined|NaN/.test(html), '仅有通用占位图或示意图无效');
  }
  const nameRank = rank(s, s.name), repoRank = rank(s, repo), ownerRank = rank(s, s.owner);
  test(top3(nameRank) && repoRank && ownerRank, '名称未进前三，或仓库、作者账号搜不到');
  if (!strict) continue;
  try {
    validateCard({ ...s, searchIntents: intents, searchAliases: aliases }, new Set(categories.keys()));
    if (image) test(!art && isImageSource(w.DEMO_SOURCES?.[id]) && detail.includes('/assets/img/' + image), '原图来源缺失或封面冲突');
    else validateArt(s, art, w);
  } catch (e) { test(false, e.message); }
  const expectedSource = repo + '/' + (s.path?.slice(5) || 'HEAD') + '/';
  test(!fromHistory && source?.startsWith(expectedSource) &&
    /^(skill|readme(?:[._-][\w-]+)?)\.md$/i.test(source.slice(expectedSource.length)), '源码不属于本次收录的仓库或目录');
  if (s.path) {
    const parent = list.find(x => !x.path && x.repo.toLowerCase() === repo.toLowerCase());
    test(s.from === parent?.id && item?.installCli.includes('--skill ' + s.skill), '父卡关联或子技能安装命令错误');
  }
  test(same(doc?.i, intents), '需求词未编入搜索索引');
  const probe = words => words.map(q => [q, rank(s, q)]);
  const needs = probe(intents), names = probe(aliases);
  const authorNames = s.author ? probe(taxonomy.authorAliases[ownerOf(s)] || []) : [];
  const format = rows => rows.map(([q, r]) => q + ' #' + (r || '未命中')).join('、');
  console.log('[' + id + '] ' + w.SKILLMD_META[id] + ' · ' + (image || '示意图 ' + art?.m) +
    ' · 名称 #' + nameRank + ' · 仓库 #' + repoRank + ' · 作者 #' + ownerRank +
    '\n  场景 ' + format(needs) + '\n  别名 ' + format(names) + (authorNames.length ? '\n  作者 ' + format(authorNames) : ''));
  test(needs.filter(([,r]) => top3(r)).length >= 2, '少于 2 条真实场景进入前三');
  test(names.some(([,r]) => top3(r)), '没有别名进入前三');
  test(!s.author || authorNames.some(([,r]) => r > 0), '作者别名未命中');
  test([id, s.name].every(q => recommend(catalog, q).results.some(x => x.id === id)), '选型 Skill 按名称或 ID 未命中');
}
console.log('全站 ' + count + ' 张卡片，' + images + ' 张原图，' + (count - images) + ' 张示意图，' + history +
  ' 份标记为历史的快照，' + AUTHORS.length + ' 位作者。场景词与别名数量达标 ' + rich + '/' + count + '。');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else console.log('全库一致性及名称、仓库、账号检索通过。本次严格验收 ' + required.size + ' 张。');
