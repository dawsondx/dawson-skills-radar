#!/usr/bin/env node
// Build from trusted repository snapshots. No upstream requests or npm dependencies.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { skillZip } from './skill-zip.mjs';
import { CLIENT_VERSION, validateCatalog } from '../skills/dawson-skills-radar/scripts/catalog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = path.join(root, 'skills/dawson-skills-radar');
const site = path.join(root, 'site');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const js = name => read(path.join(site, 'assets/js', name + '.js'));
const w = {};
for (const name of ['data','search-index','skillmd','skillmd-index','demo-images','pulse']) {
  vm.runInNewContext(js(name), { window: w }, { filename: name + '.js' });
}
const guides = JSON.parse(read(path.join(root, '_tools/guides-config.json'))).guides;
const skills = w.SKILLS.map(({ id, name, repo, cat, desc, tags, skill, img, path: subpath, subs, stars }) => {
  if (!Object.hasOwn(w.SEARCH_INDEX.docs, id)) throw Error('请先重建搜索索引 ' + id);
  const owner = repo.split('/')[0];
  const author = w.AUTHORS.find(a => a.owner.toLowerCase() === owner.toLowerCase());
  const demo = img || w.DEMO_IMGS[id];
  const hasSkill = w.SKILLMD_META[id] === 'md';
  const header = hasSkill && w.SKILLMD[id]?.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  const declared = header && header.match(/^name:[ \t]*["']?([\w.-]+)["']?[ \t]*\r?$/m)?.[1];
  return {
    id, name, repo, cat, desc, tags, stars, skill, subpath, subs, owner,
    author: author && { name: author.name, owner },
    img: demo && fs.existsSync(path.join(site, 'assets/img', demo)) ? demo : undefined,
    kind: cat === 'pack' || subs?.length ? 'collection' : hasSkill ? 'skill' : 'unverified',
    declared: declared || undefined
  };
});
const catalog = {
  version: 1, clientVersion: CLIENT_VERSION, updatedAt: w.UPS_FETCHED, total: skills.length, skills,
  cats: w.CATS.map(({ key, name }) => ({ key, name })),
  searchIndex: { ...w.SEARCH_INDEX, builtAt: undefined },
  pulse: { items: w.PULSE.items.map(({ id, week }) => ({ id, week })) },
  guides: guides.map(({ slug, items, relatedCats, selections = [] }) => ({ slug, items, relatedCats, selections }))
};
// An upstream snapshot date alone cannot order two editorial changes made on the same day.
// Preserve the timestamp on identical rebuilds, including CI builds of a committed snapshot.
const snapshot = path.join(src, 'references/catalog.json');
let previous;
try { previous = JSON.parse(read(snapshot)); } catch { /* first build */ }
catalog.generatedAt = previous?.generatedAt || new Date().toISOString();
if (JSON.stringify(previous) !== JSON.stringify(catalog)) catalog.generatedAt = new Date().toISOString();
validateCatalog(catalog);
const json = JSON.stringify(catalog) + '\n';
const guideText = ['# dawson-skills-radar · 离线选型简表', '', '随包目录生成于 ' + catalog.generatedAt.slice(0, 10) + '。本表供无法运行脚本时查阅，不含实时匹配结果。', ...guides.flatMap(g => [
  '', '## ' + g.shortTitle, '',
  ...(g.selections || []).filter(r => r.picks.length).map(r =>
    '- **' + r.queries[0] + '** · ' + r.picks.map(id => skills.find(s => s.id === id).name).join('、')),
  '',
  ...g.items.map(it => {
    const s = skills.find(s => s.id === it.id);
    return '- [' + s.name + '](https://skills.dawsondx.top/skill/' + it.id + '/) · ' +
      it.bestFor + ' · [源码](https://github.com/' + s.repo + (s.subpath ? '/' + s.subpath : '') + ')';
  })
])].join('\n') + '\n';

const files = {
  'SKILL.md': read(path.join(src, 'SKILL.md')),
  'agents/openai.yaml': read(path.join(src, 'agents/openai.yaml')),
  'scripts/search.mjs': read(path.join(src, 'scripts/search.mjs')),
  'scripts/catalog.mjs': read(path.join(src, 'scripts/catalog.mjs')),
  'scripts/search-engine.js': js('search-engine'),
  'references/catalog.json': json,
  'references/guides.md': guideText
};
const extra = `display_name: Skill 指北
display_name_en: dawson-skills-radar
description_zh: 「Skill 指北」开源技能选型助手：不知道用哪个 Skill？直接告诉我你想做什么，我会从 300+ 个精选开源技能中，为你推荐合适的工具，对比实际效果，提供源码和安装指引。技能库持续更新。
description_en: Compare curated open-source skills by deliverable and get setup guidance.
version: ${CLIENT_VERSION}
author: Dawson
examples_zh:
  - "帮我找一个能复用公司模板的 PPT 技能"
  - "公众号文章写好了，用哪个技能排版？"
  - "有没有适合画架构图的技能？"
examples_en:
  - "Find a skill for editable PowerPoint slides."
  - "Compare skills for WeChat formatting."
  - "Find a skill for architecture diagrams."`;

// Use an explicit allowlist so no local settings or personal cache can enter a release.
const buddy = { ...files };
delete buddy['agents/openai.yaml'];
buddy['SKILL.md'] = files['SKILL.md'].replace('\n---\n', '\n' + extra + '\n---\n');
const downloads = path.join(site, 'downloads');
const archives = [
  ['dawson-skills-radar.zip', skillZip(files)],
  ['dawson-skills-radar-workbuddy.zip', skillZip(buddy)]
];
fs.mkdirSync(downloads, { recursive: true });
fs.mkdirSync(path.join(site, 'api'), { recursive: true });
for (const [name, bytes] of archives) fs.writeFileSync(path.join(downloads, name), bytes);
for (const rel of ['scripts/search-engine.js','references/catalog.json','references/guides.md']) {
  const dest = path.join(src, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, files[rel]);
}
fs.writeFileSync(path.join(site, 'api/dawson-skills-radar.json'), json);
const packagePath = path.join(site, 'package.json');
const pkg = JSON.parse(read(packagePath));
if (pkg.version !== CLIENT_VERSION) {
  pkg.version = CLIENT_VERSION;
  fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
}
console.log('dawson-skills-radar · %d cards · %d guides · %s', skills.length, guides.length, downloads);
