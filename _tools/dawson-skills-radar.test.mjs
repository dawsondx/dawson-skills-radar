import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { installedNames, recommend, status } from '../skills/dawson-skills-radar/scripts/search.mjs';
import { CLIENT_VERSION, loadCatalog, updateInfo, validateCatalog } from '../skills/dawson-skills-radar/scripts/catalog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = path.join(root, 'skills/dawson-skills-radar');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-qa-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const cliEnv = { ...process.env, LOCALAPPDATA: temp, XDG_CACHE_HOME: temp };
const offline = { offline: true, request: () => assert.fail('offline must not contact the network') };
const catalog = await loadCatalog({ ...offline, cacheFile: path.join(temp, 'empty.json') });
const byQuery = (data, query) => data.guides.flatMap(g => g.selections).find(r => r.queries.includes(query));
const search = (q, host, names) => recommend(catalog, q, host, names).results;
for (const [q, scene, id] of [
  ['我有一份Word方案和公司模板，想做成客户能继续改的PPT', '公司模板'],
  ['我要做一个能发链接给客户看的PPT', '网页幻灯片'],
  ['不要网页，想要可编辑 PPTX', '可编辑PPTX'],
  ['公众号文章写好了，怎么变成能直接粘贴的排版', '公众号排版'],
  ['帮我找一个能写公众号的技能', '写公众号'],
  ['做小红书封面', '小红书封面'],
  ['PDF 转 Markdown', 'PDF转Markdown'],
  ['Markdown 转 PDF', 'Markdown转PDF'],
  ['中文去 AI 味', '中文去AI味'],
  ['英文去AI味', '英文去AI味'],
  ['网页去AI味', '网页去AI味'],
  ['画架构图', '画架构图'],
  ['给我推荐一款开源的Excel分析技能', null, 'huashu-excel'],
  ['卡兹克有哪些开源 Skill？', null, 'khazix'],
  ['zarazhangrui/frontend-slides', null, 'frontend-slides']
]) {
  test(q, () => {
    const hits = search(q);
    if (scene) {
      const first = byQuery(catalog.data, scene).picks[0];
      if (first) assert.equal(hits[0]?.id, first);
    } else assert.equal(hits[0]?.id, id);
    assert.ok(hits.length <= 3);
    assert.equal(new Set(hits.map(x => x.id)).size, hits.length);
    assert.match(hits[0].details, /^https:\/\/skills\.dawsondx\.top\/skill\//);
    assert.match(hits[0].github, /^https:\/\/github\.com\//);
  });
}
test('no candidates for unrelated tasks or a blank query', () => {
  for (const q of ['','翻译火星文','zzzzzzz845nonsense']) assert.deepEqual(search(q), []);
});
test('site search code and public catalog stay in sync with the package', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('site/assets/js/search-engine.js'), read('skills/dawson-skills-radar/scripts/search-engine.js'));
  assert.equal(JSON.parse(read('site/package.json')).version, CLIENT_VERSION);
  assert.equal(JSON.parse(read('site/api/dawson-skills-radar.json')).clientVersion, CLIENT_VERSION);
  assert.ok(read('site/index.html').includes(`<span class="strip-pill">v${CLIENT_VERSION}</span>`));
  assert.equal(read('site/api/dawson-skills-radar.json'), read('skills/dawson-skills-radar/references/catalog.json'));
  for (const s of catalog.data.skills) {
    if (s.img) assert.ok(fs.existsSync(path.join(root, 'site/assets/img', s.img)));
    if (s.kind !== 'skill') assert.equal(search(s.id)[0].command, undefined, s.id);
  }
});
test('host setup and qualification', () => {
  assert.equal(search('khazix')[0].kind, 'collection');
  assert.equal(search('aihot')[0].kind, 'unverified');
  assert.match(search('anthropics-pptx','codex')[0].command, / --skill pptx -a codex$/);
  assert.match(search('grill-me')[0].command, / --skill grill-me$/);
  assert.match(search('ppt-master')[0].preview, /\/assets\/img\//);
  for (const host of ['workbuddy','dsh']) assert.equal(search('frontend-slides',host)[0].command, undefined);
});
test('local matching respects host scope, declared names and missing files', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dawson-skills-radar-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const folder = path.join(dir, '.agents/skills/renamed');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder,'SKILL.md'), '---\r\nname: "pptx"\r\ndescription: Example\r\n---\r\n');
  const names = installedNames('codex',dir,dir,{});
  const result = search('anthropics-pptx','codex',names)[0];
  assert.equal(result.sameName, 'pptx');
  assert.equal(result.command, undefined);
  assert.equal(installedNames('workbuddy',dir,dir,{}), null);
  assert.equal(installedNames('claude',dir,dir,{}), null);
  fs.cpSync(folder, path.join(dir,'.claude/skills/pptx'), {recursive:true});
  assert.ok(installedNames('claude',dir,dir,{}).has('pptx'));
  assert.match(search('frontend-slides','claude')[0].setup, /\.claude\/skills\//);
  assert.equal(installedNames('generic',dir,dir,{}), null);
  assert.equal(search('ppt-master','dsh',installedNames('dsh',dir,dir,{}))[0].sameName, undefined);
});
test('CLI works outside the skill directory with no host scan', () => {
  const out = execFileSync(process.execPath,[path.join(src,'scripts/search.mjs'),'--offline','--host','codex','--no-scan','公司模板'],{cwd:temp, env:cliEnv, encoding:'utf8'});
  const result = JSON.parse(out);
  assert.equal(result.localCheck,'unknown');
  assert.equal(result.source,'bundled');
  assert.equal(result.results[0].id,search('公司模板')[0].id);
});

test('all guide aliases resolve, with no duplicate results or opposite conversions', () => {
  for (const g of catalog.data.guides) {
    for (const rule of g.selections) {
      for (const q of rule.queries) {
        const hits = search(q);
        assert.ok(hits.length > 0 && hits.length <= 3, q);
        assert.equal(new Set(hits.map(h => h.id)).size, hits.length);
        if (rule.picks.length) assert.equal(hits[0].id, rule.picks[0], q);
        assert.ok(hits.every(h => h.guide.endsWith('/' + g.slug + '/')), q);
      }
    }
  }
  assert.ok(!search('PDF转Markdown').some(s => s.id === 'lovstudio-any2pdf'));
  assert.ok(!search('Markdown转PDF').some(s => s.id === 'markitdown'));
  assert.ok(!search('公众号排版').some(s => s.id === 'tjxj-z-life-trajectory'));
  assert.ok(!search('小红书封面').some(s => s.id === 'agent-reach'));
});

const newer = data => new Date(Date.parse(data.generatedAt) + 1000).toISOString();
function feed(data) {
  return async (url, options) => {
    assert.equal(url, 'https://skills.dawsondx.top/api/dawson-skills-radar.json');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body, undefined);
    return Response.json(data);
  };
}

test('same installed client follows editorial reordering, additions, removals and aliases', async () => {
  const data = structuredClone(catalog.data);
  const scene = byQuery(data, '可编辑PPTX');
  scene.picks = ['anthropics-pptx','ppt-master'];
  scene.queries.push('验收样例用词');
  data.generatedAt = newer(data);
  const cacheFile = path.join(temp, 'rerank/catalog.json');
  const updated = await loadCatalog({ request: feed(data), cacheFile });
  assert.equal(updated.source, 'online');
  assert.equal(recommend(updated,'可编辑PPTX').results[0].id, 'anthropics-pptx');
  assert.equal(recommend(updated,'验收样例用词').results[0].id, 'anthropics-pptx');
  scene.picks = [];
  data.generatedAt = newer(data);
  const next = await loadCatalog({ request: feed(data), cacheFile });
  const hits = recommend(next, '可编辑PPTX').results;
  assert.ok(hits.length && hits.every(h => h.basis === 'search'));
  assert.equal(next.data.updatedAt, catalog.data.updatedAt);
});

test('real isolated site rebuild adds an uncurated skill to older installed clients and their offline cache', async () => {
  const copy = path.join(temp, 'website');
  const file = rel => path.join(copy, rel);
  for (const rel of [
    '_tools/build-search-index.mjs','_tools/build-dawson-skills-radar.mjs','_tools/skill-zip.mjs',
    '_tools/search-enrich.json','_tools/search-taxonomy.json','_tools/guides-config.json',
    'site/assets/js/data.js','site/assets/js/skillmd.js','site/assets/js/skillmd-index.js',
    'site/assets/js/demo-images.js','site/assets/js/pulse.js','site/assets/js/search-engine.js',
    'skills/dawson-skills-radar','site/package.json'
  ]) fs.cpSync(path.join(root, rel), file(rel), {recursive:true});
  const item = {id:'example-deck-qa', name:'隔离测试演示工具', cat:'slides', stars:1,
    repo:'example/deck-qa', desc:'用公司模板制作可编辑的演示文件。', tags:['公司模板','演示','汇报']};
  fs.appendFileSync(file('site/assets/js/data.js'), '\nwindow.SKILLS.push(' + JSON.stringify(item) + ');\n');
  const enriched = file('_tools/search-enrich.json');
  const terms = JSON.parse(fs.readFileSync(enriched, 'utf8'));
  terms[item.id] = {i:['公司模板','复用PPT模板','幻灯片套版','定制汇报'],a:['deckqa','exampledeck']};
  fs.writeFileSync(enriched, JSON.stringify(terms));
  for (const step of ['build-search-index','build-dawson-skills-radar']) {
    execFileSync(process.execPath,[file('_tools/'+step+'.mjs')], {cwd:copy});
  }
  const release = JSON.parse(fs.readFileSync(file('site/api/dawson-skills-radar.json'),'utf8'));
  assert.equal(release.total, catalog.data.total + 1);
  assert.ok(!byQuery(release, '公司模板').picks.includes(item.id));
  const cacheFile = path.join(temp, 'rebuild/catalog.json');
  const online = await loadCatalog({request:feed(release), cacheFile});
  assert.equal(online.source, 'online');
  assert.equal(online.cacheWarning, undefined);
  for (const active of [online, await loadCatalog({ ...offline, cacheFile }),
    await loadCatalog({ cacheFile, request: async () => { throw Error('no network'); } })]) {
    if (active !== online) assert.equal(active.source, 'cache');
    assert.equal(recommend(active, item.name).results[0].id,item.id);
    const hits = recommend(active, '公司模板').results;
    assert.ok(hits.some(s => s.id === item.id && s.basis === 'search'));
    assert.equal(hits[0].basis, 'editorial');
  }
  assert.equal(recommend(catalog, item.id).results.some(s => s.id === item.id), false);
  assert.equal(fs.readFileSync(cacheFile, 'utf8'), JSON.stringify(release));
});

test('bad response, old snapshots and malformed rules do not overwrite the good cache', async () => {
  const cacheFile = path.join(temp, 'protected.json');
  const data = structuredClone(catalog.data);
  data.generatedAt = newer(data);
  await loadCatalog({ request: feed(data), cacheFile });
  const malformed = structuredClone(data);
  malformed.generatedAt = newer(data);
  malformed.guides[0].selections[0].picks.push('missing-id');
  const invalid = structuredClone(data);
  invalid.skills[0].repo = 'a/b;foo';
  const incomplete = structuredClone(data);
  incomplete.skills.pop();
  for (const request of [feed(catalog.data),feed(invalid),feed(incomplete),feed(malformed),
    async () => new Response('unavailable',{status:503}), async () => new Response('<html>')]) {
    const c = await loadCatalog({ request, cacheFile });
    assert.equal(c.source,'cache');
    assert.equal(c.data.generatedAt, data.generatedAt);
    assert.deepEqual(JSON.parse(fs.readFileSync(cacheFile,'utf8')),data);
  }
  fs.writeFileSync(cacheFile,'{broken');
  assert.equal((await loadCatalog({...offline,cacheFile})).source, 'bundled');
  assert.equal((await loadCatalog({request: feed(data),cacheFile})).source, 'online');
  assert.equal((await loadCatalog({...offline,cacheFile})).source, 'cache');
  const uncached = await loadCatalog({cacheFile:path.join(cacheFile,'blocked'), request:feed(data)});
  assert.equal(uncached.source,'online');
  assert.ok(uncached.cacheWarning);
});

test('version check compares numeric components and selects the matching ZIP', async () => {
  assert.equal(updateInfo(CLIENT_VERSION,'codex'), undefined);
  assert.equal(updateInfo('0.1.99','dsh'), undefined);
  const data = structuredClone(catalog.data);
  const [major, minor] = CLIENT_VERSION.split('.').map(Number);
  data.clientVersion = [major, minor + 10, 0].join('.');
  data.generatedAt = newer(data);
  const c = await loadCatalog({request:feed(data),cacheFile:path.join(temp,'version.json')});
  assert.equal(status(c,'workbuddy').update.download,'https://skills.dawsondx.top/downloads/dawson-skills-radar-workbuddy.zip');
  assert.equal(recommend(c,'公司模板','dsh').update.download,'https://skills.dawsondx.top/downloads/dawson-skills-radar.zip');
  assert.throws(()=>validateCatalog({...data,clientVersion:'malformed'}));
  const cli = args => execFileSync(process.execPath, [path.join(src,'scripts/search.mjs'),...args], {env:cliEnv,encoding:'utf8'});
  assert.equal(cli(['--version']).trim(), CLIENT_VERSION);
  const check = JSON.parse(cli(['--offline','--check-update']));
  assert.equal(check.version, CLIENT_VERSION);
  assert.equal(check.results, undefined);
});

test('both downloads contain exactly the release files and matching client / catalog versions', () => {
  const homepage = fs.readFileSync(path.join(root,'site/index.html'),'utf8');
  for (const buddy of [false, true]) {
    const file = buddy ? 'dawson-skills-radar-workbuddy.zip' : 'dawson-skills-radar.zip';
    assert.ok(homepage.includes('downloads/' + file));
    const bytes = fs.readFileSync(path.join(root, 'site/downloads', file));
    const end = bytes.length - 22;
    assert.equal(bytes.readUInt32LE(end), 0x06054b50);
    let pos = bytes.readUInt32LE(end + 16);
    const files = new Map();
    for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
      assert.equal(bytes.readUInt32LE(pos), 0x02014b50);
      const size = bytes.readUInt16LE(pos + 28);
      const name = bytes.toString('utf8',pos + 46,pos + 46 + size);
      const start = bytes.readUInt32LE(pos + 42);
      assert.equal(bytes.readUInt32LE(start),0x04034b50);
      const offset = start + 30 + size;
      const body = inflateRawSync(bytes.subarray(offset,offset + bytes.readUInt32LE(pos + 20)));
      assert.equal(body.length,bytes.readUInt32LE(pos + 24));
      assert.ok(name.startsWith('dawson-skills-radar/'));
      files.set(name.slice('dawson-skills-radar/'.length), body.toString('utf8'));
      pos += 46 + size;
    }
    assert.equal(pos,end);
    const expected = ['SKILL.md','references/catalog.json','references/guides.md','scripts/catalog.mjs','scripts/search.mjs','scripts/search-engine.js'];
    if (!buddy) expected.push('agents/openai.yaml');
    assert.deepEqual([...files.keys()].sort(), expected.sort());
    for (const [name, text] of files) {
      const original = fs.readFileSync(path.join(src,name),'utf8').replace(/\r\n/g,'\n');
      if (name === 'SKILL.md') {
        assert.match(text, /^---\nname: dawson-skills-radar\n/);
        const frontmatter = text.split('\n---\n')[0];
        assert.match(frontmatter, /^description:.*Skill 指北/m);
        assert.match(frontmatter, /^description:.*指北/m);
      }
      if (name === 'agents/openai.yaml') {
        assert.ok(text.includes('Skill 指北'));
        assert.ok(text.includes('dawson-skills-radar'));
      }
      if (name === 'references/catalog.json') {
        assert.equal(JSON.parse(text).clientVersion, CLIENT_VERSION);
      }
      if (buddy && name === 'SKILL.md') {
        assert.ok(text.includes('\nversion: ' + CLIENT_VERSION + '\n'));
        assert.ok(text.includes('\ndisplay_name: Skill 指北\n'));
        assert.ok(text.includes('\ndisplay_name_en: dawson-skills-radar\n'));
        const frontmatter = text.split('\n---\n')[0];
        assert.match(frontmatter, /^description_zh:.*「Skill 指北」/m);
        assert.equal(text.split('\n---\n')[1], original.split('\n---\n')[1]);
      } else assert.equal(text, original);
    }
  }
});
