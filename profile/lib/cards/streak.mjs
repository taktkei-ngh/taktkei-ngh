// 06 / Contribution streak - full-year calendar, totals, current + longest streak (progressively highlighted)
import { Card, Motion, squareDef, use } from '../svg.mjs';
import { visibleCalendar, computeStreaks } from '../data.mjs';
import { fmt, monthName, prettyRange, toDate, n2 } from '../util.mjs';

export const spec = { id: 'streak', w: 1280, h: 404, label: '06 / contribution streak' };

export function alt(ctx) {
  const s = computeStreaks(ctx.data);
  const range = (r) => (r.length ? `${r.length} days (${r.start} to ${r.end})` : '0 days');
  return `Contribution calendar for the last year${ctx.data.isSample ? ' (sample data)' : ''}: ${fmt(s.total)} contributions, current streak ${range(s.current)}, longest streak ${range(s.longest)}.`;
}

export async function render(ctx, themeName) {
  const { cfg, root, data } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root, title: 'Contribution streak', desc: alt(ctx) });
  card.frame({ label: spec.label, sample: data.isSample });

  const s = computeStreaks(data);
  const cal = visibleCalendar(data);

  // stat blocks
  const bw = (spec.w - 64) / 3;
  const blocks = [
    ['TOTAL CONTRIBUTIONS', fmt(s.total), 'in the last year'],
    ['CURRENT STREAK', `${s.current.length} ${s.current.length === 1 ? 'day' : 'days'}`, s.current.length ? prettyRange(s.current.start, s.current.end) : 'no active streak'],
    ['LONGEST STREAK', `${s.longest.length} ${s.longest.length === 1 ? 'day' : 'days'}`, s.longest.length ? prettyRange(s.longest.start, s.longest.end) : 'no contributions yet']
  ];
  blocks.forEach(([l, v, sub], i) => {
    const x = 32 + i * bw;
    const cls = mo.cls('rise', 0.4 + i * 0.25, { dur: 0.55 });
    card.add(`<g${cls ? ` class="${cls}"` : ''}>` +
      (i ? `<rect x="${n2(x - 16)}" y="62" width="1" height="74" fill="${th.border}"/>` : '') +
      card.txt(x, 74, l, { size: 12, weight: 700, fill: th.secondary, spacing: 1.4 }) +
      card.txt(x, 116, v, { size: 40, weight: 700, fill: i === 2 ? th.accent : th.text }) +
      card.txt(x, 138, sub, { size: 14, fill: th.secondary, maxX: x + bw - 24 }) + '</g>');
  });

  // calendar
  const P = 22, C = 18, cx0 = 66, cy0 = 196;
  card.def(squareDef('cq', C, 4.5));
  card.def(`<rect id="hq" x="-1" y="-1" width="${C + 2}" height="${C + 2}" rx="5.5" fill="none" stroke="${th.isDark ? '#FFFFFF' : th.ramp[6]}" stroke-width="2"/>`);
  const counts = cal.weeks.flat().map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => counts[Math.min(counts.length - 1, Math.floor(counts.length * p))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const level = (c) => (c <= 0 ? -1 : c <= q1 ? 0 : c <= q2 ? 1 : c <= q3 ? 2 : 3);

  const longestSet = new Set();
  if (s.longest.length) {
    let d = s.longest.start;
    for (let i = 0; i < s.longest.length; i++) { longestSet.add(d); d = toStr2(d); }
  }
  function toStr2(d) { const t = toDate(d); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); }

  let lastMonth = -1, lastLabelCol = -9;
  cal.weeks.forEach((week, c) => {
    const x = cx0 + c * P;
    const m = toDate(week[0].date).getUTCMonth();
    if (toDate(week[0].date).getUTCDate() <= 7 && m !== lastMonth && c - lastLabelCol >= 3) {
      card.t(x, cy0 - 12, monthName(week[0].date), { size: 12, fill: th.secondary });
      lastLabelCol = c; lastMonth = m;
    }
    lastMonth = m;
    const st = Math.round((0.3 + Math.floor(c / 2) * 0.1) * 10) / 10;
    const cls = mo.cls('fade', st, { dur: 0.45 });
    card.add(`<g${cls ? ` class="${cls}"` : ''}>${week.map((d, r) => {
      if (d.count === null) return '';
      const lv = level(d.count);
      return use('cq', x, cy0 + r * P, ` fill="${lv < 0 ? th.empty : th.contrib[lv]}"`);
    }).join('')}</g>`);
  });
  ['Mon', 'Wed', 'Fri'].forEach((d, i) => card.t(32, cy0 + (1 + i * 2) * P + 13, d, { size: 11, fill: th.secondary, maxX: 62 }));

  // progressive highlight of the longest streak (visible portion)
  const hl = new Map();
  cal.weeks.forEach((week, c) => week.forEach((d, r) => { if (longestSet.has(d.date)) { if (!hl.has(c)) hl.set(c, []); hl.get(c).push(r); } }));
  for (const [c, rowsArr] of [...hl.entries()].sort((a, b) => a[0] - b[0])) {
    const first = Math.min(...hl.keys());
    const cls = mo.cls('pop', Math.round((3.4 + (c - first) * 0.045) * 20) / 20, { dur: 0.35 });
    card.add(`<g${cls ? ` class="${cls}"` : ''}>${rowsArr.map((r) => use('hq', cx0 + c * P, cy0 + r * P)).join('')}</g>`);
  }

  // legend
  const ly = 372, right = spec.w - 32;
  const moreW = 4 * 12 * 0.6;
  const sqX0 = right - moreW - 10 - 5 * 22;
  card.t(sqX0 - 8, ly + 1, 'Less', { size: 12, fill: th.secondary, anchor: 'end' });
  [th.empty, ...th.contrib].forEach((f, i) => card.add(`<rect x="${n2(sqX0 + i * 22)}" y="${ly - 12}" width="14" height="14" rx="3.5" fill="${f}"/>`));
  card.t(right, ly + 1, 'More', { size: 12, fill: th.secondary, anchor: 'end' });
  card.add(`<rect x="33" y="${ly - 12}" width="16" height="16" rx="5" fill="none" stroke="${th.isDark ? '#FFFFFF' : th.ramp[6]}" stroke-width="2"/>`);
  const visibleHl = hl.size > 0;
  card.t(60, ly + 1, s.longest.length ? (visibleHl ? 'longest streak (highlighted)' : 'longest streak is outside the year shown') : 'longest streak', { size: 12, fill: th.secondary });
  return { svg: await card.render(), overflow: card.overflow };
}
