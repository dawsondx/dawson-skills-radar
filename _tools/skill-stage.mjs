import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const inputs = [
  'README.md', '_tools', 'skills/dawson-skills-radar', 'site/index.html', 'site/package.json',
  'site/assets', 'site/server/seed.json', 'site/server/upstream.mjs'
];

function files(dir, prefix = '') {
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap(entry => {
    const rel = prefix + entry.name;
    if (entry.isSymbolicLink()) throw Error('收录目录不接受符号链接 ' + rel);
    return entry.isDirectory() ? files(dir, rel + '/') : [rel];
  });
}

function digest(file) {
  return fs.existsSync(file) ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null;
}

// 在本项目的忽略目录中运行真实构建。只回写有变化的输入及新生成的站点文件。
export async function stageCollection(root, dry, run) {
  const scratch = path.join(root, '_data');
  fs.mkdirSync(scratch, { recursive: true });
  const stage = fs.mkdtempSync(path.join(scratch, 'add-skill-'));
  const here = rel => path.join(root, rel);
  const copy = rel => path.join(stage, rel);
  const written = [];
  try {
    for (const rel of inputs) fs.cpSync(here(rel), copy(rel), { recursive: true });
    const before = new Map(files(stage).map(rel => [rel, digest(copy(rel))]));
    await run(stage);
    if (dry) return;
    const changes = files(stage).filter(rel => {
      if (!before.has(rel) && !rel.startsWith('site/')) return false;
      const hash = digest(copy(rel));
      return before.get(rel) !== hash && digest(here(rel)) !== hash;
    });
    for (const [rel, hash] of before) {
      if (hash !== digest(here(rel))) throw Error('构建期间文件已变化，请重试 ' + rel);
    }
    for (const rel of changes) {
      const target = here(rel);
      const original = fs.existsSync(target) ? fs.readFileSync(target) : null;
      if (original && rel.startsWith('site/assets/img/')) throw Error('图片同名，禁止覆盖 ' + rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      written.push({ target, original });
      fs.copyFileSync(copy(rel), target);
    }
  } catch (error) {
    const failures = [];
    for (const { target, original } of written.reverse()) {
      try {
        if (original) fs.writeFileSync(target, original);
        else fs.rmSync(target, { force: true });
      } catch (e) { failures.push(e); }
    }
    if (failures.length) throw new AggregateError([error, ...failures], '未能完整回滚，请核对工作区');
    throw error;
  } finally {
    if (path.dirname(stage) === scratch && path.basename(stage).startsWith('add-skill-')) {
      fs.rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
