import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

function reviewKey(s, buffer) {
  return createHash('sha256').update(JSON.stringify([s.repo.toLowerCase(), s.path || ''])).update(buffer).digest('hex');
}

export function isImageSource(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
      /^(github\.com|raw\.githubusercontent\.com|user-images\.githubusercontent\.com|private-user-images\.githubusercontent\.com|media\.githubusercontent\.com)$/.test(u.hostname)
      && (!u.search || /^\?raw=(?:true|1)$/.test(u.search));
  } catch { return false; }
}

export function reviewCandidate(root, s, got, source, readme) {
  const demoKey = reviewKey(s, got.buf);
  const dir = path.join(root, '_data/cover-review');
  fs.mkdirSync(dir, { recursive: true });
  const preview = path.join(dir, demoKey + '.' + got.ext);
  const meta = { demoKey, source, readme, ext: got.ext, width: got.w, height: got.h, bytes: got.buf.length };
  fs.writeFileSync(preview, got.buf);
  fs.writeFileSync(path.join(dir, demoKey + '.json'), JSON.stringify(meta));
  return { ...meta, preview };
}

// 只发布 Agent 看过的那份文件；同名但内容已变、或来自另一子目录的候选均拒绝。
export function selectedCandidate(root, s) {
  if (!/^[a-f0-9]{64}$/.test(s.demoKey)) throw Error(s.id + ' demoKey 无效，请重新 inspect');
  const prefix = path.join(root, '_data/cover-review', s.demoKey);
  const meta = JSON.parse(fs.readFileSync(prefix + '.json', 'utf8'));
  if (!/^(png|webp|jpg|gif)$/.test(meta.ext) || !isImageSource(meta.source)) throw Error(s.id + ' 图片来源无效');
  const buf = fs.readFileSync(prefix + '.' + meta.ext);
  if (s.demoKey !== reviewKey(s, buf)) throw Error(s.id + ' 图片或所属仓库已变化，请重新 inspect');
  return { buf, file: s.id + '.' + meta.ext, source: meta.source };
}

export function writeDemos(dest, map, sources) {
  const sorted = obj => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(dest,
    '/* 补图清单 · 由 _tools/fetch-demo-images.mjs 生成，别手改\n' +
    '   只收录 data.js 里本来没有 img 的仓库；加载后由 app.js 合并进 SKILLS */\n' +
    'window.DEMO_IMGS = ' + JSON.stringify(sorted(map)) + ';\n' +
    'window.DEMO_SOURCES = ' + JSON.stringify(sorted(sources)) + ';\n');
}
