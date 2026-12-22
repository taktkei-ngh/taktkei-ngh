// 03 / Technology stack - up to 16 square tiles, 8 per row, sequential flip reveal
import { Card, Motion } from '../svg.mjs';
import { techIcon } from '../icons.mjs';
import { n2, ellipsize } from '../util.mjs';

const PER_ROW = 8, TILE = 139, GAP = 14;
const items = (ctx) => ctx.cfg.stack.items.slice(0, 16);
const rowsOf = (ctx) => Math.ceil(items(ctx).length / PER_ROW);
export const spec = { id: 'stack', w: 1280, label: '03 / technology stack', h: (ctx) => 88 + rowsOf(ctx) * TILE + (rowsOf(ctx) - 1) * GAP + 32 };

export function alt(ctx) {
  const sample = !ctx.cfg.stack.confirmed;
  return `Technology stack: ${items(ctx).map((i) => i.name).join(', ')}.${sample ? ' Sample data - replace in profile/config.json.' : ''}`;
}

export async function render(ctx, themeName) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const H = spec.h(ctx);
  const card = new Card({ id: spec.id, width: spec.w, height: H, theme: th, motion: mo, root, title: 'Technology stack', desc: alt(ctx) });
  card.frame({ label: spec.label, sample: !cfg.stack.confirmed });

  const list = items(ctx);
  const x0 = (spec.w - (PER_ROW * TILE + (PER_ROW - 1) * GAP)) / 2;
  const tileFill = th.isDark ? '#0C1628' : '#F7FAFE';
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const col = i % PER_ROW, row = Math.floor(i / PER_ROW);
    const x = x0 + col * (TILE + GAP), y = 66 + row * (TILE + GAP);
    const icon = await techIcon(it);
    const cx = x + TILE / 2;
    let glyph;
    if (icon.kind === 'path') {
      const s = 46 / 24;
      glyph = `<path transform="translate(${n2(cx - 23)} ${n2(y + 28)}) scale(${n2(s)})" d="${icon.d}" fill="${th.accent}"/>`;
    } else {
      glyph = `<rect x="${n2(cx - 23)}" y="${y + 28}" width="46" height="46" rx="11" fill="none" stroke="${th.accent}" stroke-width="2.2"/>` +
        card.txt(cx, y + 59, icon.text, { size: 22, weight: 700, fill: th.accent, anchor: 'middle' });
    }
    const cls = mo.cls('flip', 0.35 + i * 0.2, { dur: 0.5 });
    out += `<g${cls ? ` class="${cls}"` : ''}><rect x="${n2(x)}" y="${y}" width="${TILE}" height="${TILE}" rx="14" fill="${tileFill}" stroke="${th.border}"/>` +
      `<rect x="${n2(x + 14)}" y="${y + TILE - 3}" width="${TILE - 28}" height="2" rx="1" fill="${th.accent}" fill-opacity="${th.isDark ? 0.55 : 0.4}"/>` +
      glyph + card.txt(cx, y + TILE - 28, ellipsize(it.name, 13), { size: 15, weight: 700, fill: th.text, anchor: 'middle' }) + '</g>';
  }
  card.add(out);
  return { svg: await card.render(), overflow: card.overflow };
}
