// 05 / Languages - 10x10 grid, 1 square = 1% of repository code by bytes
import { Card, Motion, squareDef, use } from '../svg.mjs';
import { languageGrid } from '../data.mjs';
import { n2 } from '../util.mjs';

export const spec = { id: 'languages', w: 630, h: 420, label: '05 / languages' };

export function alt(ctx) {
  const g = languageGrid(ctx.data, ctx.cfg);
  if (!g.length) return 'Language breakdown: no repository language data available.';
  return `Language breakdown${ctx.data.isSample ? ' (sample data)' : ''}, each square is 1% of code by bytes: ${g.map((l) => `${l.name} ${l.units}%`).join(', ')}.`;
}

export async function render(ctx, themeName) {
  const { cfg, root, data } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root, title: 'Languages', desc: alt(ctx) });
  card.frame({ label: spec.label, sample: data.isSample });

  const grid = languageGrid(data, cfg);
  const S = 22, P = 25, gx = 32, gy = 78;
  card.def(squareDef('lq', S, 5));
  card.def(`<pattern id="lgp" width="${P}" height="${P}" patternUnits="userSpaceOnUse" x="${gx}" y="${gy}"><rect width="${S}" height="${S}" rx="5" fill="${th.empty}"/></pattern>`);
  card.add(`<rect x="${gx}" y="${gy}" width="${10 * P - (P - S)}" height="${10 * P - (P - S)}" fill="url(#lgp)"/>`);

  if (!grid.length) {
    card.t(spec.w / 2, 230, 'No repository language data yet', { size: 16, fill: th.secondary, anchor: 'middle' });
    return { svg: await card.render(), overflow: card.overflow };
  }
  const color = (i, name) => (name === 'Other' ? th.secondary : th.langs[i % th.langs.length]);
  let idx = 0;
  const groups = new Map();
  grid.forEach((l, li) => {
    for (let k = 0; k < l.units; k++, idx++) {
      const st = Math.round((0.4 + idx * 0.03) * 10) / 10;
      const key = `${li}|${st}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(idx);
    }
  });
  for (const [key, cells] of groups) {
    const [li, st] = key.split('|').map(Number);
    const cls = mo.cls('pop', st, { dur: 0.4 });
    card.add(`<g fill="${color(li, grid[li].name)}"${cls ? ` class="${cls}"` : ''}>${cells.map((i) => use('lq', gx + (i % 10) * P, gy + Math.floor(i / 10) * P)).join('')}</g>`);
  }
  // legend
  const lx = 320, ly0 = 92, lp = 36;
  grid.forEach((l, i) => {
    const y = ly0 + i * lp;
    const cls = mo.cls('slide', 0.9 + i * 0.18, { dur: 0.5 });
    card.add(`<g${cls ? ` class="${cls}"` : ''}><rect x="${lx}" y="${y - 12}" width="14" height="14" rx="4" fill="${color(i, l.name)}"/>` +
      card.txt(lx + 26, y, l.name, { size: 15, weight: 700 }) +
      card.txt(spec.w - 32, y, `${l.units}%`, { size: 15, fill: th.secondary, anchor: 'end' }) + '</g>');
  });
  card.t(32, 406, '1 square = 1% of repository code (bytes)', { size: 12, fill: th.secondary, opacity: 0.85 });
  return { svg: await card.render(), overflow: card.overflow };
}
