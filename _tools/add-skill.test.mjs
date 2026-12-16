import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stageCollection } from './skill-stage.mjs';
import { parseGithubInput, skillKey, authorCheck, validateCard } from './skill-rules.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const w = { AUTHORS: [], SKILLS: [] };
vm.runInNewContext(fs.readFileSync(path.join(root, 'site/assets/js/card-template.js'), 'utf8'), { window: w });

const sample = {
  id: 'demo-amber', name: '琥珀标本归档', repo: 'ExampleLab/amber', cat: 'knowledge',
  desc: '把采集日期与产地整理为可查阅的琥珀标本档案，自动生成馆藏编号和存放位置表。适合自然博物馆整理标本时使用。',
  tags: ['标本归档', '琥珀档案', '馆藏编号'],
  searchIntents: ['琥珀标本归档', '制作琥珀馆藏编号', '标本存放位置表', '整理琥珀采集记录'],
  searchAliases: ['amberkeeper','hupobiaoben'],
  coverArt: { m: 'flow', accent: '#975724', s: 1, kicker: 'AMBER', right: '编目',
    t: '一块琥珀一张卡', sub: '标本入馆登记', steps: [['采集', '产地'], ['标本', '分类'], ['入库', '编号']] }
};
const valid = { ...sample, searchIntents: ['建立琥珀标本档案', ...sample.searchIntents.slice(1)] };

test('仓库、目录和源码链接归一；不误把文件或外部路径当成根目录', () => {
  const parsed = parseGithubInput('https://github.com/Foo/Bar/blob/main/skills/amber/SKILL.md');
  assert.deepEqual(parsed, { repo: 'Foo/Bar', path:'tree/main/skills/amber', skill:'amber' });
  assert.equal(skillKey(parsed), skillKey({ repo:'foo/bar', path:'tree/main/skills/amber' }));
  assert.notEqual(skillKey(parsed), skillKey(parseGithubInput('Foo/Bar')));
  assert.throws(() => parseGithubInput('https://github.com/foo/bar/issues/1'));
  assert.throws(() => parseGithubInput('https://example.test/foo/bar'));
});

test('编辑校验会拒绝空内容、重复场景、伪别名以及不匹配的子目录', () => {
  const check = item => validateCard(item, new Set(['knowledge']));
  check(valid);
  for (const bad of [
    sample, { ...valid, tags: ['甲', '乙', '丙'] }, { ...valid, desc: '太短' },
    { ...valid, searchAliases: ['AmBer', 'amber'] }, { ...valid, searchIntents: Array(4).fill('重复') },
    { ...valid, path:'tree/main/skills/x', skill:'y' }, { ...valid, subs:[{dir: 'absent'}] }
  ]) assert.throws(() => check(bad));
});

test('作者按仓库去重计星，合集按真实目录展开，组合准入看整批', () => {
  const parent = {repo:'Jane/pack', cat:'pack', stars:1100};
  const child = {repo:'jane/Pack', skill:'sub0', stars:1000};
  const assess = (...items) => authorCheck(w, 'Jane', items);
  assert.equal(assess(parent, child).status, 'skip');
  assert.equal(assess(parent, child).after.totalStars, 1100);
  const big = { ...parent, subs:Array.from({length:15}, (_,i) => ({dir:'sub' + i})) };
  assert.equal(assess(big, child).after.skillCount, 15);
  assert.equal(assess(big, child).status, 'suggest_add_author');
  assert.equal(assess(parent, {repo:'Jane/two'}, {repo:'Jane/three'}).status, 'suggest_add_author');
  assert.equal(assess({...parent, stars:50}, {repo:'Jane/two'}, {repo:'Jane/three'}).status, 'skip');
  assert.equal(authorCheck(w, 'microsoft', []).suggested.kind, 'official');
});

const fakeGitHub = `import fs from 'node:fs';
globalThis.fetch = async url => {
  const u = new URL(url);
  if (u.hostname === 'github.com') {
    if (u.pathname.endsWith('.atom')) return new Response('<feed><updated>2026-01-10T11:00:00Z</updated></feed>');
    return new Response('{"stargazerCount":1200,"isArchived":false}');
  }
  if (u.hostname !== 'raw.githubusercontent.com') throw Error('unexpected host');
  if (u.pathname.endsWith('/README.md')) return new Response('示例仓库中包含一张标本照片。![demo](./demo.png)');
  if (u.pathname.endsWith('/demo.png')) {
    return new Response(fs.readFileSync(process.env.FIXTURE_IMAGE), { headers: {'Content-Type':'image/png'} });
  }
  if (u.pathname.includes('/missing/')) return new Response('', { status:404 });
  if (u.pathname.endsWith('/SKILL.md')) return new Response('---\\nname: ' + (u.pathname.includes('/label/') ? 'label' : 'amber') +
    '\\ndescription: Fixture with a documented HTML example\\n---\\nExample: <html>test</html>.');
  return new Response('', { status:404 });
};`;

test('隔离收录实测：批量查重、选图、预演、失败无残留、成功写回及离线复验', {timeout: 180000}, async () => {
  await stageCollection(root, true, async dir => {
    const file = name => path.join(dir, name);
    const fake = file('fixture.mjs');
    fs.writeFileSync(fake, fakeGitHub);
    const env = { ...process.env, NODE_OPTIONS: '--import=' + pathToFileURL(fake).href,
      FIXTURE_IMAGE: file('site/assets/img/gnipbao-knowledge-cat-ppt-skill.png') };
    delete env.NODE_TEST_CONTEXT;
    const cli = (args, input, message) => {
      const r = spawnSync(process.execPath, ['_tools/add-skill.mjs', ...args], {
        cwd:dir, env, input:JSON.stringify(input), encoding:'utf8', maxBuffer: 4e6, windowsHide:true
      });
      const log = r.stdout + '\n' + r.stderr;
      if (!message) assert.equal(r.status, 0, log.slice(-3000));
      else {
        assert.notEqual(r.status, 0);
        assert.match(log, message);
      }
      return r.stdout;
    };
    const after = file('site/api/skills.json');
    const db = () => fs.readFileSync(file('site/assets/js/data.js'),'utf8');
    const old = db();
    const inspected = JSON.parse(cli(['inspect', valid.repo, valid.repo.toLowerCase(), 'https://github.com/ExampleLab/amber/tree/main/label'])).items;
    assert.equal(inspected[1].duplicate.inBatch, true);
    assert.equal(inspected[2].from, inspected[0].suggestedId);
    const candidate = inspected[2].coverReview.candidates[0];
    assert.equal(candidate.width, 1280);
    const child = {
      ...valid, id:'demo-label', name:'标本标签制版', path:'tree/main/label', skill:'label',
      searchIntents:['打印琥珀标签','生成标本标签版式','标本标签排版','给琥珀贴编号'],
      searchAliases:['labelamber','biaoqianpaiban'], coverArt:undefined, demoKey:candidate.demoKey
    };
    const batch = [{ ...valid, subs:Array.from({length:15}, (_, i) => ({
      dir:i ? 'child' + i : 'label', cat:'knowledge', name:'标本记录' + i, one:'记录馆藏编号'
    })), newAuthor: {owner:'ExampleLab', name:'示例研究室', kind:'creator', note:'标本编目', aliases:['标本实验室']} }, child];
    cli(['commit','-'], {...valid, coverArt:null}, /demoKey/);
    cli(['commit','-'], {...child, repo:'ExampleLab/different'}, /图片或所属仓库/);
    cli(['commit','-'], {...valid, searchIntents:['做PPT','小红书封面','英文去AI味','公众号排版'],
      searchAliases:['ppt','word']}, /少于 2 条真实场景进入前三|没有别名进入前三/);
    assert.equal(db(), old);
    assert.ok(!fs.existsSync(after));
    cli(['commit','-','--dry'], batch);
    assert.equal(db(), old);
    assert.ok(!fs.existsSync(after));
    cli(['commit','-'], batch);
    const api = JSON.parse(fs.readFileSync(after, 'utf8'));
    const author = api.authors.find(x => x.slug === 'examplelab');
    assert.equal(author.count, 2);
    assert.equal(author.repoCount, 1);
    assert.equal(author.totalStars, 1200);
    assert.equal(author.lastUpdated, '2026-01-10');
    assert.equal(author.skillCount, 15);
    assert.ok(db().includes("from: 'demo-amber'"));
    assert.ok(fs.existsSync(file('site/assets/img/demo-label.png')));
    assert.ok(fs.existsSync(file('site/author/examplelab/index.html')));
    const verify = ['verify','--ids','demo-amber,demo-label'];
    assert.match(cli(verify), /严格验收 2 张/);
    cli(['commit','-'], batch, /id 冲突/);
    fs.writeFileSync(file('site/assets/img/demo-label.png'), '');
    cli(verify, undefined, /演示图文件缺失/);
  });
});
