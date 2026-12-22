// 02 / About - git log
import { Card, Motion } from '../svg.mjs';
import { shortHash, ellipsize } from '../util.mjs';

export const spec = { id: 'about', w: 1280, h: 364, label: '02 / about / git log' };

const entries = (ctx) => ctx.cfg.about.entries.slice(0, 4);
const isSample = (ctx) => entries(ctx).some((e) => e.sample);

export function alt(ctx) {
  const { about, identity } = ctx.cfg;
  const list = entries(ctx).map((e, i) => `${i === 0 ? `(HEAD -> ${about.branch}) ` : ''}${e.kind}: ${e.message}${e.date ? ` (${e.date})` : ''}`).join('; ');
  return `About ${identity.displayName}, shown as a git log, newest first: ${list}.${isSample(ctx) ? ' Some entries are sample data.' : ''}`;
}

export async function render(ctx, themeName) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root, title: 'About - git log', desc: alt(ctx) });
  card.frame({ label: spec.label, sample: isSample(ctx) });

  const rows = entries(ctx);
  const top0 = 82, rowH = 64, gx = 62;
  const lineCls = mo.cls('fade', 0.3, { dur: 0.8 });
  card.add(`<rect${lineCls ? ` class="${lineCls}"` : ''} x="${gx - 1}" y="${top0 + 14}" width="2" height="${rowH * (rows.length - 1)}" fill="${th.secondary}" fill-opacity=".45"/>`);

  rows.forEach((e, i) => {
    const y = top0 + i * rowH;
    const hash = shortHash(`${cfg.identity.username}:${rows.length - i}:${e.message}`);
    const st = 0.55 + i * 0.5;
    const rc = mo.cls('slide', st, { dur: 0.55 });
    const nc = mo.cls('pop', st - 0.1, { dur: 0.4 });
    const head = i === 0;
    let g = '';
    g += card.txt(98, y + 19, hash, { size: 17, weight: 700, fill: th.accent });
    let kx = 98 + 7 * 17 * 0.6 + 16;
    if (head) {
      const label = `(HEAD -> ${cfg.about.branch})`;
      const w = label.length * 14 * 0.6 + 16;
      g += `<rect x="${kx}" y="${y + 3}" width="${w}" height="22" rx="6" fill="${th.accent}" fill-opacity="${th.isDark ? 0.16 : 0.1}" stroke="${th.accent}" stroke-opacity=".5"/>`;
      g += card.txt(kx + w / 2, y + 18.5, label, { size: 14, weight: 700, fill: th.accent, anchor: 'middle' });
      kx += w + 14;
    }
    g += card.txt(kx, y + 18.5, e.kind.toUpperCase(), { size: 12, weight: 700, fill: th.secondary, spacing: 1.4 });
    const date = e.date ? e.date : 'date not set';
    g += card.txt(spec.w - 32, y + 18.5, `${cfg.about.author}  ${date}`, { size: 14, fill: th.secondary, anchor: 'end', opacity: e.date ? 1 : 0.75 });
    g += card.txt(98, y + 47, ellipsize(e.message, 104), { size: 18, fill: e.sample ? th.secondary : th.text });
    card.add(`<g${rc ? ` class="${rc}"` : ''}>${g}</g>`);
    const node = head
      ? `<rect x="${gx - 9}" y="${y + 5}" width="18" height="18" rx="5" fill="none" stroke="${th.accent}" stroke-opacity=".55"/><rect x="${gx - 6}" y="${y + 8}" width="12" height="12" rx="3.5" fill="${th.accent}"/>`
      : `<rect x="${gx - 6}" y="${y + 8}" width="12" height="12" rx="3.5" fill="${th.card}" stroke="${th.isDark ? th.ramp[5] : th.ramp[4]}" stroke-width="2"/>`;
    card.add(`<g${nc ? ` class="${nc}"` : ''}>${node}</g>`);
  });

  return { svg: await card.render(), overflow: card.overflow };
}
