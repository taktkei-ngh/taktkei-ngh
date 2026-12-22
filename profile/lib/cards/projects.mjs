// 07 / Projects - one heading card + four half-width repository cards
import { Card, Motion } from '../svg.mjs';
import { selectProjects } from '../projects.mjs';
import { wrap, ellipsize, n2, rng } from '../util.mjs';

export const heading = { id: 'projects-heading', w: 1280, h: 124, label: '07 / projects' };
export const cardSpec = { w: 630, h: 236 };

export function projectList(ctx) { return selectProjects(ctx.cfg, ctx.data); }

export function headingAlt(ctx) {
  const list = projectList(ctx);
  const sample = list.some((p) => p.sample);
  return `Projects section heading. Featured: ${list.map((p) => p.name).join(', ')}.${sample ? ' Some projects are sample data.' : ''}`;
}
export function cardAlt(ctx, i) {
  const p = projectList(ctx)[i];
  return `Project ${i + 1}: ${p.name}${p.sample ? ' (sample data)' : ''} - ${p.description}${p.language ? ` Main language: ${p.language}.` : ''}${p.tags.length ? ` Tags: ${p.tags.join(', ')}.` : ''}`;
}

export async function renderHeading(ctx, themeName) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const list = projectList(ctx);
  const sample = list.some((p) => p.sample);
  const card = new Card({ id: heading.id, width: heading.w, height: heading.h, theme: th, motion: mo, root, title: 'Projects', desc: headingAlt(ctx) });
  card.frame({ label: heading.label, sample });
  const c1 = mo.cls('rise', 0.4, { dur: 0.6 }), c2 = mo.cls('rise', 0.7, { dur: 0.6 });
  card.add(`<g${c1 ? ` class="${c1}"` : ''}>${card.txt(32, 84, 'Projects', { size: 32, weight: 700 })}</g>`);
  const real = list.filter((p) => !p.sample).length;
  const sub = real ? `${real} featured public ${real === 1 ? 'repository' : 'repositories'}${sample ? ' + placeholders' : ''}` : 'Placeholders - set real repositories in profile/config.json';
  card.add(`<g${c2 ? ` class="${c2}"` : ''}>${card.txt(32, 108, sub, { size: 14, fill: th.secondary })}</g>`);
  // decorative contribution-style strip (right)
  const R = rng('proj-strip-' + themeName);
  let strip = '';
  const cols = 22;
  for (let i = 0; i < cols; i++) {
    const lv = Math.floor(R() * R() * 5);
    const fill = lv === 0 ? th.empty : th.ramp[lv + 1];
    const cls = mo.cls('pop', 0.5 + i * 0.07, { dur: 0.35 });
    strip += `<rect${cls ? ` class="${cls}"` : ''} x="${heading.w - 32 - cols * 22 + i * 22}" y="${62}" width="18" height="18" rx="4.5" fill="${fill}"/>`;
  }
  card.add(strip);
  return { svg: await card.render(), overflow: card.overflow };
}

export async function renderCard(ctx, themeName, i) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const p = projectList(ctx)[i];
  const W = cardSpec.w, H = cardSpec.h;
  const card = new Card({ id: `project-${i + 1}`, width: W, height: H, theme: th, motion: mo, root, title: `Project: ${p.name}`, desc: cardAlt(ctx, i) });
  card.frame({ label: `07.${i + 1} / project`, sample: p.sample });
  const base = 0.3 + i * 0.25;
  const up = (s) => mo.cls('rise', base + s, { dur: 0.55 });
  const nameChars = Math.floor((W - 64 - 48) / (24 * 0.6));
  let c = up(0.1);
  card.add(`<g${c ? ` class="${c}"` : ''}>${card.txt(32, 86, ellipsize(p.name, nameChars), { size: 24, weight: 700, fill: th.accent, maxX: W - 90 })}</g>`);
  // link affordance (arrow in a rounded square)
  c = up(0.2);
  card.add(`<g${c ? ` class="${c}"` : ''}><rect x="${W - 32 - 30}" y="62" width="30" height="30" rx="8" fill="none" stroke="${th.border}"/><path d="M${W - 32 - 22} ${86}L${W - 32 - 8} ${68}M${W - 32 - 17} ${68}H${W - 32 - 8}V${77}" fill="none" stroke="${th.accent}" stroke-width="2" stroke-linecap="square" transform="translate(0 0)"/></g>`);
  c = up(0.3);
  const lines = wrap(p.description, 62, 3);
  card.add(`<g${c ? ` class="${c}"` : ''}>${lines.map((l, k) => card.txt(32, 122 + k * 24, l, { size: 15, fill: p.sample ? th.secondary : th.text })).join('')}</g>`);
  // bottom row: language + tags (+ stars)
  const y = 204;
  let x = 32;
  let g = '';
  if (p.language) {
    g += `<rect x="${x}" y="${y - 11}" width="12" height="12" rx="3.5" fill="${th.accent}"/>` + card.txt(x + 20, y, ellipsize(p.language, 14), { size: 14, weight: 700 });
    x += 20 + Math.min(p.language.length, 14) * 8.4 + 20;
  }
  card.add(`<g${(c = up(0.45)) ? ` class="${c}"` : ''}>${g}</g>`);
  p.tags.slice(0, 3).forEach((tag, k) => {
    const label = ellipsize(tag, 14);
    const w = label.length * 7.8 + 20;
    if (x + w > W - 32 - (p.stars != null ? 70 : 0)) return;
    const cls = mo.cls('pop', base + 0.6 + k * 0.15, { dur: 0.4 });
    card.add(`<g${cls ? ` class="${cls}"` : ''}><rect x="${n2(x)}" y="${y - 17}" width="${n2(w)}" height="24" rx="7" fill="${th.accent}" fill-opacity="${th.isDark ? 0.12 : 0.07}" stroke="${th.border}"/>${card.txt(x + w / 2, y, label, { size: 13, fill: th.secondary, anchor: 'middle' })}</g>`);
    x += w + 8;
  });
  if (p.stars != null) card.t(W - 32, y, `stars ${p.stars}`, { size: 13, fill: th.secondary, anchor: 'end' });
  return { svg: await card.render(), overflow: card.overflow };
}
