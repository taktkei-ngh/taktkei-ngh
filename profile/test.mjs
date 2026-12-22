// Project checks. Run: npm test   (no network needed; GitHub calls are mocked)
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildAll, readConfig } from './render.mjs';
import { fetchGithub, FetchError } from './fetch.mjs';
import { computeStreaks, languageGrid, generateSample } from './lib/data.mjs';
import { allocate, addDays } from './lib/util.mjs';
import { rowsFor } from './lib/cards/stats.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const skipped = [];
const check = async (name, fn) => {
  try { await fn(); results.push([true, name]); } catch (e) { results.push([false, `${name}: ${e.message}`]); }
};
const ok = (c, m) => { if (!c) throw new Error(m); };
const exists = async (p) => { try { await stat(resolve(ROOT, p)); return true; } catch { return false; } };

/* minimal XML well-formedness check: balanced tags, quoted attributes, legal entities */
function wellFormed(xml) {
  const stack = [];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+|</g;
  let m, pos = 0;
  while ((m = re.exec(xml))) {
    if (m[0] === '<') throw new Error(`stray "<" at ${m.index}`);
    if (m[2]) {
      if (m[1]) { if (stack.pop() !== m[2]) throw new Error(`mismatched </${m[2]}> at ${m.index}`); }
      else if (!m[4]) stack.push(m[2]);
    } else if (!m[0].startsWith('<')) {
      const bad = m[0].replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, '').match(/&/);
      if (bad) throw new Error(`bare "&" near ${m.index}`);
    }
    pos = re.lastIndex;
  }
  if (pos !== xml.length) throw new Error('unparsed trailing content');
  if (stack.length) throw new Error(`unclosed <${stack.at(-1)}>`);
}

/* ---------- build once with sample data (no github.json yet) ---------- */
const cfg = await readConfig(ROOT);
const sampleBuild = await buildAll({ root: ROOT });
const SECTIONS = { header: 'header', about: 'about', stack: 'stack', stats: 'stats', languages: 'languages', streak: 'streak', projects: 'projects-heading', social: `social-${sampleBuild.links[0]?.key}`, footer: 'footer' };

await check('all nine sections render in light and dark', async () => {
  for (const [sec, id] of Object.entries(SECTIONS)) for (const t of ['light', 'dark']) ok(sampleBuild.files.has(`${id}-${t}.svg`), `${sec}: ${id}-${t}.svg missing`);
  ok(sampleBuild.projects.length === 4, 'expected 4 project cards');
  for (let i = 1; i <= 4; i++) for (const t of ['light', 'dark']) ok(sampleBuild.files.has(`project-${i}-${t}.svg`), `project-${i}-${t}`);
});
await check('every SVG is well-formed XML', () => { for (const [n, s] of sampleBuild.files) { try { wellFormed(s); } catch (e) { throw new Error(`${n}: ${e.message}`); } } });
await check('required files and relative paths exist', async () => {
  for (const f of ['profile/config.json', 'profile/fetch.mjs', 'profile/render.mjs', 'profile/data/github.json', '.github/workflows/profile-cards.yml', '.gitignore', 'package.json', cfg.identity.avatar, 'profile/assets/fonts/JetBrainsMono-Regular.ttf', 'profile/assets/fonts/JetBrainsMono-Bold.ttf']) ok(await exists(f), `${f} missing`);
  if (await exists('package-lock.json')) results.push([true, 'package-lock.json present']); else skipped.push('package-lock.json is not present: it cannot be generated offline. Run `npm install` once and commit it.');
  const pkg = JSON.parse(await readFile(resolve(ROOT, 'package.json'), 'utf8'));
  for (const [k, v] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) ok(/^\d+\.\d+\.\d+$/.test(v), `${k} is not pinned to an exact version (${v})`);
  ok(pkg.type === 'module' && />=22/.test(pkg.engines.node), 'ESM + node>=22 required');
});
await check('portrait processing: 40x40 grid, 7 shades + empty, both themes', () => {
  const p = sampleBuild.ctx.portrait;
  ok(p.grid === 40, 'grid must be 40');
  for (const t of ['light', 'dark']) {
    ok(p.levels[t].length === 1600, `${t} level count`);
    const used = new Set(p.levels[t]);
    ok(used.has(0), `${t}: no empty squares`);
    ok([1, 2, 3, 4, 5, 6, 7].filter((l) => used.has(l)).length >= 6, `${t}: fewer than 6 blue shades used`);
  }
});
await check('header: 1280x420, real avatar processed, pixel name present', () => {
  const s = sampleBuild.files.get('header-dark.svg');
  ok(/width="1280" height="420"/.test(s), 'header size');
 ok(/<title id="t">TAKTKEI/.test(s), 'title');
  ok(((s.match(/<use /g) || []).length) > 1000, 'portrait cells missing');
});
await check('card sizes: 1280 full, 630 half, projects 630, social compact', () => {
  const dim = (n) => sampleBuild.files.get(n).match(/width="(\d+)" height="(\d+)" viewBox/).slice(1).map(Number);
  for (const id of ['header', 'about', 'stack', 'streak', 'projects-heading', 'footer']) ok(dim(`${id}-light.svg`)[0] === 1280, `${id} width`);
  for (const id of ['stats', 'languages', 'project-1', 'project-2', 'project-3', 'project-4']) ok(dim(`${id}-dark.svg`)[0] === 630, `${id} width`);
  ok(dim('stats-light.svg')[1] === dim('languages-light.svg')[1], 'stats/languages heights must match');
  const sw = dim(`social-${sampleBuild.links[0].key}-light.svg`)[0];
  ok(Math.abs(sw / 1280 - 0.23) < 0.01, `social width ${sw} not ~23%`);
});
await check('animation: keyframes, 10-14s cycle, static fallback, reduced motion', () => {
  for (const [n, s] of sampleBuild.files) {
    ok(/@keyframes ax\d+/.test(s), `${n}: no keyframes`);
    ok(/prefers-reduced-motion:reduce/.test(s), `${n}: no reduced-motion rule`);
    const cycles = [...s.matchAll(/animation:ax\d+ ([\d.]+)s/g)].map((m) => Number(m[1]));
    ok(cycles.length && cycles.every((c) => c >= 10 && c <= 14), `${n}: cycle outside 10-14s`);
    ok(!/<[^>]+class="ax\d+"[^>]*opacity="0"[^>]*fill="url\(#bg/.test(s), `${n}`);
  }
});
await check('GitHub compatibility: no script, external refs, hover, heavy filters; font embedded; size sane', () => {
  for (const [n, s] of sampleBuild.files) {
    ok(!/<script|onload=|onclick=|javascript:/i.test(s), `${n}: script`);
    ok(!/(href|src)="https?:/i.test(s) && !/url\(https?:/i.test(s) && !/@import/.test(s), `${n}: external reference`);
    ok(!/:hover/.test(s), `${n}: hover dependency`);
    ok((s.match(/<filter/g) || []).length === 0, `${n}: filter used`);
    ok(/@font-face\{font-family:"JBM"[^}]*base64,/.test(s), `${n}: embedded font missing`);
    ok(Buffer.byteLength(s) < 180 * 1024, `${n}: ${(Buffer.byteLength(s) / 1024).toFixed(0)}KB too large`);
    ok(/<title id="t">.+<\/title><desc id="d">.+<\/desc>/.test(s), `${n}: title/desc`);
  }
});
await check('no text overflow or clipping (monospace metrics)', () => ok(sampleBuild.overflow.length === 0, JSON.stringify(sampleBuild.overflow.slice(0, 3))));
await check('sample data is labelled everywhere it is shown', () => {
  for (const id of ['about', 'stack', 'stats', 'languages', 'streak', 'projects-heading', 'project-1']) for (const t of ['light', 'dark']) ok(sampleBuild.files.get(`${id}-${t}.svg`).includes('>Sample data<'), `${id}-${t} lacks label`);
  for (const id of ['header', 'footer']) ok(!sampleBuild.files.get(`${id}-dark.svg`).includes('Sample data'), `${id} must not be labelled`);
  ok(/sample data/i.test(sampleBuild.readme), 'README alt text should say sample data');
});
await check('README: picture/prefers-color-scheme, alt text, widths, existing relative paths', async () => {
  const r = sampleBuild.readme;
  ok((r.match(/<picture>/g) || []).length === sampleBuild.files.size / 2, 'picture count');
  ok(r.includes('(prefers-color-scheme: dark)') && r.includes('(prefers-color-scheme: light)'), 'media queries');
  ok(!/alt=""/.test(r) && (r.match(/alt="[^"]{12,}"/g) || []).length === sampleBuild.files.size / 2, 'alt text');
  ok(r.includes('width="49%"') && r.includes('width="23%"') && r.includes('width="100%"'), 'widths');
  for (const m of r.matchAll(/(?:srcset|src)="(profile\/cards\/[^"]+)"/g)) ok(sampleBuild.files.has(m[1].replace('profile/cards/', '')), `README points to missing ${m[1]}`);
  for (const m of r.matchAll(/href="([^"]+)"/g)) ok(/^(https:\/\/|mailto:[^@\s]+@[^@\s]+)/.test(m[1].replace(/&amp;/g, '&')), `bad link ${m[1]}`);
  ok((r.match(/<a href=/g) || []).length >= 1 + 4 + sampleBuild.links.length, 'project/social cards need their own links');
});
await check('preview page lists every card in light and dark', () => {
  const p = sampleBuild.preview;
  for (const n of sampleBuild.files.keys()) ok(p.includes(`../cards/${n}`), `${n} missing from preview`);
});
await check('only configured social links are rendered; all four render when configured', async () => {
  ok(sampleBuild.links.map((l) => l.key).join() === 'github', 'default config should show GitHub only');
  const full = structuredClone(cfg);
  Object.assign(full.social, { instagram: 'https://instagram.com/example', linkedin: 'https://linkedin.com/in/example', email: 'me@example.com' });
  const b = await buildAll({ root: ROOT, config: full });
  ok(b.links.length === 4, 'four links');
  for (const k of ['instagram', 'github', 'linkedin', 'email']) ok(b.files.has(`social-${k}-dark.svg`), k);
  ok(b.readme.includes('mailto:me@example.com'), 'mailto link');
  ok(b.overflow.length === 0, 'overflow in social cards');
});

/* ---------- data logic ---------- */
await check('log scale towers, deterministic 100% language rounding, streak maths', () => {
  ok(rowsFor(0, 12, 5) === 0 && rowsFor(1, 12, 5) === 1 && rowsFor(100000, 12, 5) === 12 && rowsFor(10, 12, 5) < rowsFor(1000, 12, 5), 'rowsFor');
  const a = allocate([{ key: 'a', weight: 1 }, { key: 'b', weight: 1 }, { key: 'c', weight: 1 }], 100);
  ok(a.reduce((s, i) => s + i.units, 0) === 100, 'allocate sum');
  ok(JSON.stringify(a) === JSON.stringify(allocate([{ key: 'a', weight: 1 }, { key: 'b', weight: 1 }, { key: 'c', weight: 1 }], 100)), 'allocate deterministic');
  const g = languageGrid(sampleBuild.ctx.data, cfg);
  ok(g.reduce((s, l) => s + l.units, 0) === 100, 'language squares must total 100');
  const days = { '2026-12-01': 1, '2026-12-02': 2, '2026-12-03': 1, '2026-12-10': 4, '2026-12-20': 1, '2026-12-21': 3 };
  const s = computeStreaks({ calendar: { from: '2026-11-25', to: '2026-12-21', days } });
  ok(s.longest.length === 3 && s.longest.start === '2026-12-01' && s.longest.end === '2026-12-03', 'longest');
  ok(s.current.length === 2 && s.current.end === '2026-12-21', 'current');
  const s2 = computeStreaks({ calendar: { from: '2026-11-25', to: '2026-12-21', days: { '2026-12-19': 1, '2026-12-20': 1 } } });
  ok(s2.current.length === 2, 'streak stays alive when today has no contributions yet');
});

/* ---------- GraphQL parsing, errors, fallback (mocked) ---------- */
function mockFetch({ failWith, rate } = {}) {
  let rateHits = 0;
  return async (url, init) => {
    const { query, variables } = JSON.parse(init.body);
    const json = (body, status = 200, headers = {}) => ({ ok: status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });
    if (failWith) return json({}, failWith);
    if (rate && rateHits++ === 0) return json({}, 403, { 'retry-after': '0' });
    if (query.includes('repositories(')) {
      return json({ data: { user: { login: 'taktkei-ngh', name: 'T', createdAt: '2025-03-01T00:00:00Z', followers: { totalCount: 3 }, pullRequests: { totalCount: 7 }, issues: { totalCount: 2 }, pinnedItems: { nodes: [{ name: 'alpha' }] },
        repositories: { totalCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [
          { name: 'alpha', description: 'first', url: 'https://github.com/taktkei-ngh/alpha', isFork: false, isArchived: false, stargazerCount: 5, pushedAt: '2026-01-02T00:00:00Z', primaryLanguage: { name: 'TypeScript' }, repositoryTopics: { nodes: [{ topic: { name: 'web' } }] }, languages: { edges: [{ size: 900, node: { name: 'TypeScript' } }, { size: 100, node: { name: 'CSS' } }] } },
          { name: 'beta', description: null, url: 'https://github.com/taktkei-ngh/beta', isFork: true, isArchived: false, stargazerCount: 0, pushedAt: '2026-01-01T00:00:00Z', primaryLanguage: null, repositoryTopics: { nodes: [] }, languages: { edges: [{ size: 5000, node: { name: 'Go' } }] } }] } } } });
    }
    const u = {};
    for (const m of query.matchAll(/y(\d{4}):/g)) {
      const y = Number(m[1]);
      u[`y${y}`] = { totalCommitContributions: y === 2025 ? 10 : 4, contributionCalendar: { totalContributions: 3, weeks: [{ contributionDays: [{ date: `${y}-06-01`, contributionCount: 2 }, { date: `${y}-06-02`, contributionCount: 0 }, { date: `${y}-06-03`, contributionCount: 1 }] }] } };
    }
    return json({ data: { user: u } });
  };
}
await check('fetch: parses GraphQL responses into the saved schema', async () => {
  const { result } = await fetchGithub({ token: 't', login: 'taktkei-ngh', fetchImpl: mockFetch(), now: new Date('2026-12-21T10:00:00Z'), sleepImpl: async () => {} });
  ok(result.totals.commits === 10 + 4 && result.totals.pullRequests === 7 && result.totals.stars === 5 && result.totals.repositories === 2, `totals ${JSON.stringify(result.totals)}`);
  ok(result.calendar.from === '2025-06-01' && result.calendar.to === '2026-06-03' && result.calendar.days['2025-06-02'] === undefined, 'calendar');
  ok(result.languages.every((l) => l.name !== 'Go') && result.languages[0].name === 'TypeScript', 'fork languages excluded');
  ok(result.repositories.find((r) => r.name === 'alpha').pinned === true, 'pinned');
  const b = await buildAll({ root: ROOT, data: { ...result, isSample: false } });
  ok(b.overflow.length === 0, 'overflow with real data');
  ok(!b.files.get('stats-dark.svg').includes('Sample data') && !b.files.get('streak-dark.svg').includes('Sample data') && !b.files.get('languages-dark.svg').includes('Sample data'), 'real data must not be labelled sample');
  ok(b.files.get('project-1-dark.svg').includes('>alpha<') && !b.files.get('project-1-dark.svg').includes('Sample data'), 'real repo shown');
  ok(b.files.get('project-2-dark.svg').includes('Sample data'), 'placeholder fills missing slots and is labelled');
});
await check('fetch: auth failure, rate limit retry, server errors handled', async () => {
  let err;
  try { await fetchGithub({ token: 'bad', login: 'x', fetchImpl: mockFetch({ failWith: 401 }), sleepImpl: async () => {} }); } catch (e) { err = e; }
  ok(err instanceof FetchError && err.code === 'auth', 'auth');
  const { result } = await fetchGithub({ token: 't', login: 'x', fetchImpl: mockFetch({ rate: true }), now: new Date('2026-12-21T00:00:00Z'), sleepImpl: async () => {} });
  ok(result.totals.commits > 0, 'recovered after rate limit');
  err = null;
  try { await fetchGithub({ token: 't', login: 'x', fetchImpl: mockFetch({ failWith: 502 }), sleepImpl: async () => {} }); } catch (e) { err = e; }
  ok(err && err.code === 'server', 'server error');
});
await check('fetch.mjs without a token exits 0 with a clear message (no crash)', () => {
  const env = { ...process.env }; delete env.GITHUB_TOKEN;
  const r = spawnSync(process.execPath, [resolve(ROOT, 'profile/fetch.mjs')], { env, encoding: 'utf8' });
  ok(r.status === 0, `exit ${r.status}`);
  ok(/GITHUB_TOKEN is not set/.test(r.stdout) && /Sample data/.test(r.stdout), 'message');
});

/* ---------- workflow ---------- */
await check('workflow YAML is valid and safe', async () => {
  const text = await readFile(resolve(ROOT, '.github/workflows/profile-cards.yml'), 'utf8');
  let doc;
  try { const { parse } = await import('yaml'); doc = parse(text); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') { skipped.push('workflow YAML parse skipped: `yaml` devDependency not installed (run npm install). Text checks still ran.'); } else throw e; }
  ok(/permissions:\s*\n\s+contents: write/.test(text), 'contents: write');
  ok(/schedule:/.test(text) && /workflow_dispatch:/.test(text) && /npm ci/.test(text) && /secrets\.GITHUB_TOKEN/.test(text), 'triggers / npm ci / token');
  ok(!/paths-ignore/.test(text) && /!profile\/cards\/\*\*/.test(text), 'generated cards excluded from push trigger without mixing paths-ignore');
  ok(/git diff --cached --quiet/.test(text) && /\[skip ci\]/.test(text), 'commit only on diff, skip ci');
  if (doc) { ok(doc.on && doc.jobs.build.steps.length >= 6, 'structure'); ok(doc.permissions.contents === 'write', 'permissions'); }
});

const failed = results.filter(([p]) => !p);
for (const [p, n] of results) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}`);
for (const s of skipped) console.log(`SKIP  ${s}`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${skipped.length ? `, ${skipped.length} skipped/limited` : ''}.`);
console.log(`Font backend: ${sampleBuild.meta.fontBackend} | Icon backend: ${sampleBuild.meta.iconBackend}`);
process.exit(failed.length ? 1 : 0);
