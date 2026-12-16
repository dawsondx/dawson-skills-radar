// 收录和重新验收复用同一套约束。这里不访问网络。
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEGMENT = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/;
const COLOR = /^#[a-f0-9]{6}$/i;
const OFFICIAL = new Set([
  'anthropics', 'microsoft', 'vercel-labs', 'vercel', 'larksuite', 'google', 'google-gemini',
  'openai', 'github', 'aws', 'opensensenova', 'wecomteam', 'wechatpay-apiv3', 'alibaba', 'bytedance'
]);
export const ownerOf = s => s.repo.split('/')[0].toLowerCase();
export const skillKey = s => (s.repo + '::' + (s.skill || s.path?.split('/').at(-1) || '')).toLowerCase();
export const compact = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

function check(ok, message) {
  if (!ok) throw Error(message);
}

function validText(value, min = 1, max = Infinity) {
  return typeof value === 'string' && value.trim() === value && !/[<>"\x00-\x1F]/u.test(value) &&
    [...value].length >= min && [...value].length <= max;
}

function terms(items, min, max, label, length = Infinity) {
  check(Array.isArray(items) && items.length >= min && items.length <= max &&
    items.every(t => validText(t, 2, length)) && new Set(items.map(compact)).size === items.length,
    label + ' 须提供 ' + (min === max ? min : max === Infinity ? '至少 ' + min : min + '–' + max) + ' 条不重复的有效文本');
}

export function parseGithubInput(raw) {
  const input = String(raw || '').trim();
  const u = new URL(input.includes('://') ? input : 'https://github.com/' + input);
  check(['https:', 'http:'].includes(u.protocol) && /^(www\.)?github\.com$/.test(u.hostname) &&
    !u.username && !u.password && !u.port, '请提供 GitHub 仓库或子目录链接');
  const parts = u.pathname.slice(1).replace(/\/+$/, '').split('/').map(decodeURIComponent);
  if (parts[2] === 'blob' && /^(?:skill|readme(?:[._-][\w-]+)?)\.md$/i.test(parts.at(-1))) {
    parts.pop();
    parts[2] = 'tree';
  }
  check(parts.length >= 2 && (parts.length === 2 || parts[2] === 'tree' && parts.length >= 4)
    && parts.every(p => SEGMENT.test(p) || /^\.[a-z0-9_-]+$/i.test(p)), '请核对仓库、分支及目录 ' + raw);
  const repo = parts[0] + '/' + parts[1].replace(/\.git$/, '');
  check(/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(repo), '仓库名无效 ' + raw);
  return { repo, path: parts.length > 4 ? parts.slice(2).join('/') : '', skill: parts.length > 4 ? parts.at(-1) : '' };
}

export function validateCard(item, cats) {
  check(typeof item.id === 'string' && ID.test(item.id) && !Object.hasOwn(Object.prototype, item.id), 'id 必须为小写 kebab-case');
  check(cats.has(item.cat), '分类无效 ' + item.cat);
  check(validText(item.name, 4, 18), 'name 应为 4–18 字');
  check(validText(item.desc, 40, 120), 'desc 应为 40–120 字');
  terms(item.tags, 3, 3, 'tags（每条 2–8 字）', 8);
  terms(item.searchIntents, 4, Infinity, 'searchIntents');
  check(item.searchIntents.every(q => !/\s/.test(q)), 'searchIntents 请去掉空格');
  terms(item.searchAliases, 2, 6, 'searchAliases');
  const identities = new Set([item.name, item.repo, item.id, ...item.searchAliases].map(compact));
  check(item.searchIntents.filter(q => !identities.has(compact(q))).length >= 4, '请提供至少 4 条区别于名称和别名的真实需求');
  if (item.skill || item.path) {
    const parsed = parseGithubInput(item.repo + '/' + item.path);
    check(item.path && parsed.path === item.path && SEGMENT.test(item.skill) && item.skill === parsed.skill, 'skill 必须与子目录 path 对应');
  }
  if (item.subs != null) {
    check(!item.path && Array.isArray(item.subs) && item.subs.length &&
      item.subs.every(s => s && typeof s.dir === 'string' && s.dir.split('/').every(p => SEGMENT.test(p)) && cats.has(s.cat)
        && validText(s.name) && validText(s.one)) &&
      new Set(item.subs.map(s => s.dir.toLowerCase())).size === item.subs.length,
      'subs 需要有效且不重复的 dir、cat、name、one');
  }
  check(!item.fit || item.fit === 'contain', 'fit 只支持 contain');
}

export function validateArt(s, art, w) {
  check(art && typeof art === 'object' && /^[a-z0-9-]+$/.test(art.m) && COLOR.test(art.accent) &&
    [0, 1, 2].includes(art.s) && ['kicker','right','t','sub'].every(k => validText(art[k])),
    'coverArt 需要有效的 m、accent、s、kicker、right、t、sub');
  const fields = Object.keys(art).filter(k => !['m','accent','s','kicker','right','t','sub'].includes(k));
  check(fields.length && fields.every(k => /^[a-z][a-z0-9]*$/i.test(k) && !Object.hasOwn(Object.prototype, k)
    && [art[k]].flat(Infinity).every(x => Number.isFinite(x) || typeof x === 'string' && !/[<>"{};\x00-\x1F]/u.test(x))),
    '请补充并检查母题的专用内容');
  const html = w.CardTemplate.coverHTML(s, w.CATS.find(c => c.key === s.cat));
  check(html.includes('cv-art art-' + art.m + ' ') && !/undefined|NaN|class="cv-body"><\/div>/.test(html),
    '封面母题或绘制结果无效，请核对 card-template.js');
}

export function validateEditorial(s, taxonomy) {
  if (s.newTaxonomyTerms != null) {
    check(Array.isArray(s.newTaxonomyTerms), 'newTaxonomyTerms 应为数组');
    for (const x of s.newTaxonomyTerms) {
      check(taxonomy.concepts.some(c => c.id === x?.conceptId), '概念不存在 ' + x?.conceptId);
      terms(x.terms, 1, Infinity, 'terms');
    }
  }
  if (s.newAuthor) {
    const a = s.newAuthor;
    check(validText(a.owner) && a.owner.toLowerCase() === ownerOf(s) && validText(a.name) &&
      validText(a.note) && ['creator','official'].includes(a.kind) && (!a.color || COLOR.test(a.color)) &&
      (a.aliases == null || Array.isArray(a.aliases) && a.aliases.every(x => validText(x))),
      '请核对 newAuthor 的 owner、name、note、kind、color、aliases');
  }
}

export function authorCheck(w, owner, additions) {
  const low = owner.toLowerCase();
  const author = w.AUTHORS.find(a => a.owner.toLowerCase() === low);
  const works = w.SKILLS.filter(s => ownerOf(s) === low);
  const list = [...works, ...additions.filter(s => ownerOf(s) === low)];
  const before = w.CardTemplate.authorStats(works);
  const after = w.CardTemplate.authorStats(list);
  const eligible = (after.repoCount >= 3 || (after.count >= 2 && after.hasBigPack)) &&
    (after.totalStars >= 1500 || after.maxStar >= 1000);
  const kind = OFFICIAL.has(low) ? 'official' : eligible ? 'creator' : null;
  return {
    status: author ? 'already_listed' : kind ? 'suggest_add_author' : 'skip',
    author, before, after,
    works: works.map(({ id, name, repo }) => ({ id, name, repo })),
    suggested: !author && kind ? { owner, name: owner, kind, note: '' } : undefined,
    reason: author ? '已有作者，自动更新作品集' : kind === 'official' ? '一级生态官方组织，待编辑确认'
      : eligible ? '达到多产和口碑门槛，待编辑确认' : '未达作者准入门槛，仍可正常收录作品'
  };
}

export function readmeStats(w) {
  const repos = new Set(w.SKILLS.map(s => s.repo.toLowerCase())).size;
  return '收录 **' + w.SKILLS.length + '** 张技能卡片 · **' + repos + '** 个独立仓库 · **' +
    w.CATS.length + '** 个产出物分类 · **' + w.AUTHORS.length + '** 位创作者';
}
