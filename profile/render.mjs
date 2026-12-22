// Reads config + GitHub data, processes the portrait, writes every light/dark SVG card, README.md and the preview page.
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildThemes } from './lib/theme.mjs';
import { processPortrait } from './lib/portrait.mjs';
import { loadGithubData } from './lib/data.mjs';
import * as header from './lib/cards/header.mjs';
import * as about from './lib/cards/about.mjs';
import * as stack from './lib/cards/stack.mjs';
import * as stats from './lib/cards/stats.mjs';
import * as languages from './lib/cards/languages.mjs';
import * as streak from './lib/cards/streak.mjs';
import * as projects from './lib/cards/projects.mjs';
import * as social from './lib/cards/social.mjs';
import * as footer from './lib/cards/footer.mjs';
import { renderReadme, renderPreview } from './lib/readme.mjs';
import { fontBackend } from './lib/font.mjs';
import { iconBackend } from './lib/icons.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const THEMES = ['light', 'dark'];

export async function readConfig(root = ROOT) {
  return JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
}

/** Builds every artifact in memory. Nothing is written here (so tests can call it with overridden config/data). */
export async function buildAll({ root = ROOT, config, data } = {}) {
  const cfg = config || (await readConfig(root));
  const ctx = {
    cfg, root,
    themes: buildThemes(cfg),
    data: data || (await loadGithubData(root, cfg)),
    portrait: await processPortrait(cfg.portrait, resolve(root, cfg.identity.avatar))
  };
  const files = new Map();   // "id-theme.svg" -> svg
  const overflow = [];
  const sections = [];       // for README / checks
  const put = async (id, fn) => {
    for (const t of THEMES) {
      const r = await fn(t);
      files.set(`${id}-${t}.svg`, r.svg);
      overflow.push(...r.overflow);
    }
  };

  await put('header', (t) => header.render(ctx, t));
  await put('about', (t) => about.render(ctx, t));
  await put('stack', (t) => stack.render(ctx, t));
  await put('stats', (t) => stats.render(ctx, t));
  await put('languages', (t) => languages.render(ctx, t));
  await put('streak', (t) => streak.render(ctx, t));
  await put('projects-heading', (t) => projects.renderHeading(ctx, t));
  const plist = projects.projectList(ctx);
  for (let i = 0; i < plist.length; i++) await put(`project-${i + 1}`, (t) => projects.renderCard(ctx, t, i));
  const links = social.configuredLinks(cfg);
  for (let i = 0; i < links.length; i++) await put(`social-${links[i].key}`, (t) => social.render(ctx, t, links[i], i));
  await put('footer', (t) => footer.render(ctx, t));

  const profile = cfg.identity.profileUrl;
  const blocks = [
    { width: '100%', row: [{ id: 'header', alt: header.alt(ctx), href: profile }] },
    { width: '100%', row: [{ id: 'about', alt: about.alt(ctx) }] },
    { width: '100%', row: [{ id: 'stack', alt: stack.alt(ctx) }] },
    { width: '49%', row: [{ id: 'stats', alt: stats.alt(ctx) }, { id: 'languages', alt: languages.alt(ctx) }] },
    { width: '100%', row: [{ id: 'streak', alt: streak.alt(ctx) }] },
    { width: '100%', row: [{ id: 'projects-heading', alt: projects.headingAlt(ctx) }] }
  ];
  for (let i = 0; i < plist.length; i += 2) {
    blocks.push({ width: '49%', row: plist.slice(i, i + 2).map((p, k) => ({ id: `project-${i + k + 1}`, alt: projects.cardAlt(ctx, i + k), href: p.url })) });
  }
  if (links.length) blocks.push({ width: '23%', row: links.map((l) => ({ id: `social-${l.key}`, alt: social.alt(l), href: l.url })) });
  blocks.push({ width: '100%', row: [{ id: 'footer', alt: footer.alt() }] });

  const meta = ctx.data.isSample ? 'GitHub data: SAMPLE (no fetched data found).' : 'GitHub data: fetched from the GitHub GraphQL API.';
  return {
    cfg, ctx, files, overflow, blocks, links, projects: plist,
    readme: renderReadme(blocks, cfg),
    preview: renderPreview(blocks, cfg, meta),
    meta: { fontBackend, iconBackend, dataIsSample: ctx.data.isSample }
  };
}

async function main() {
  const out = await buildAll();
  const cardsDir = resolve(ROOT, 'profile/cards');
  const prevDir = resolve(ROOT, 'profile/preview');
  await mkdir(cardsDir, { recursive: true });
  await mkdir(prevDir, { recursive: true });
  for (const [name, svg] of out.files) await writeFile(resolve(cardsDir, name), svg);
  // Remove stale generated cards (e.g. a social link that is no longer configured) - only *.svg inside profile/cards.
  for (const f of await readdir(cardsDir)) if (f.endsWith('.svg') && !out.files.has(f)) await unlink(resolve(cardsDir, f));
  await writeFile(resolve(ROOT, out.cfg.readme.output), out.readme);
  await writeFile(resolve(prevDir, 'index.html'), out.preview);

  const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1).padStart(6) + ' KB';
  console.log(`Rendered ${out.files.size} SVG cards -> profile/cards/`);
  for (const [n, s] of out.files) console.log('  ' + n.padEnd(30) + kb(s));
  console.log(`Wrote ${out.cfg.readme.output} and profile/preview/index.html`);
  console.log(`Font backend: ${out.meta.fontBackend}`);
  console.log(`Icon backend: ${out.meta.iconBackend}`);
  if (out.meta.dataIsSample) console.log('NOTE: no fetched GitHub data - stats, languages, streak and projects use labelled SAMPLE data.');
  if (out.overflow.length) {
    console.error(`\n${out.overflow.length} text overflow warning(s):`);
    for (const o of out.overflow) console.error(`  [${o.card}] "${o.text}" spans ${o.left}..${o.right} (limit ${o.limit})`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message || e); process.exit(1); });
}
