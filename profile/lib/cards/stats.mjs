// 04 / GitHub statistics - stacked-square towers, logarithmic scale, sequential block drop
import { Card, Motion, squareDef, use } from '../svg.mjs';
import { fmt, n2 } from '../util.mjs';

export const spec = { id: 'stats', w: 630, h: 420, label: '04 / github statistics' };
const METRICS = [['commits', 'COMMITS'], ['pullRequests', 'PRS'], ['issues', 'ISSUES'], ['stars', 'STARS'], ['repositories', 'REPOS']];

export function rowsFor(value, maxRows, decades) {
  if (!(value > 0)) return 0;
  return Math.max(1, Math.min(maxRows, Math.ceil((Math.log10(value + 1) / decades) * maxRows)));
}

export function alt(ctx) {
  const t = ctx.data.totals;
  const sample = ctx.data.isSample;
  return `GitHub statistics${sample ? ' (sample data)' : ''}: ${METRICS.map(([k, l]) => `${fmt(t[k])} ${l.toLowerCase()}`).join(', ')}. Towers use a logarithmic scale.`;
}

export async function render(ctx, themeName) {
  const { cfg, root, data } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root, title: 'GitHub statistics', desc: alt(ctx) });
  card.frame({ label: spec.label, sample: data.isSample });

  const { maxRows, decadesToFull } = cfg.stats;
  const S = 19, P = 22, COLS = 3;
  const base = 352;
  const colW = (spec.w - 64) / METRICS.length;
  card.def(squareDef('sb', S, 4.5));
  card.def(`<pattern id="tg" width="${P}" height="${P}" patternUnits="userSpaceOnUse"><rect width="${S}" height="${S}" rx="4.5" fill="${th.empty}"/></pattern>`);
  const towerW = COLS * P - (P - S);
  METRICS.forEach(([key, label], t) => {
    const v = data.totals[key] ?? 0;
    const rows = rowsFor(v, maxRows, decadesToFull);
    const cx = 32 + colW * t + colW / 2;
    const x = cx - towerW / 2;
    const topAll = base - maxRows * P + (P - S);
    card.add(`<rect transform="translate(${n2(x)} ${n2(topAll)})" width="${towerW}" height="${n2(maxRows * P - (P - S))}" fill="url(#tg)"/>`);
    for (let r = 0; r < rows; r++) {
      const y = base - (r + 1) * P + (P - S);
      const fill = th.ramp[Math.min(6, Math.floor((r * 7) / maxRows))];
      const cls = mo.cls('drop', Math.round((0.5 + r * 0.2 + t * 0.05) * 20) / 20, { dur: 0.45 });
      card.add(`<g fill="${fill}"${cls ? ` class="${cls}"` : ''}>${[0, 1, 2].map((c) => use('sb', x + c * P, y)).join('')}</g>`);
    }
    const topY = rows ? base - rows * P + (P - S) : base;
    const vc = mo.cls('rise', 0.5 + rows * 0.2 + t * 0.05 + 0.2, { dur: 0.5 });
    card.add(`<g${vc ? ` class="${vc}"` : ''}>${card.txt(cx, topY - 12, fmt(v), { size: 20, weight: 700, fill: th.text, anchor: 'middle' })}</g>`);
    card.t(cx, base + 30, label, { size: 12, weight: 700, fill: th.secondary, anchor: 'middle', spacing: 1.3 });
  });
  card.t(32, 406, `log scale - each row = x${n2(Math.pow(10, decadesToFull / maxRows))}`, { size: 12, fill: th.secondary, opacity: 0.85 });
  return { svg: await card.render(), overflow: card.overflow };
}
