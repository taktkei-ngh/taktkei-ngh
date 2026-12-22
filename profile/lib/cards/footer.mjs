// 09 / Terminal footer
import { Card, Motion, squareDef, use } from '../svg.mjs';
import { n2 } from '../util.mjs';

export const spec = { id: 'footer', w: 1280, h: 236, label: '09 / terminal' };
export const alt = () => 'Terminal footer: git push origin main, a square progress bar reaching 100 percent, then "Everything up-to-date".';

export async function render(ctx, themeName) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root, title: 'Terminal footer', desc: alt() });
  card.frame({ label: spec.label });
  const bg = th.isDark ? '#0B1424' : '#F6F9FE';
  card.add(`<rect x="32" y="52" width="${spec.w - 64}" height="154" rx="12" fill="${bg}" stroke="${th.border}"/>`);
  card.add([th.ramp[2], th.ramp[3], th.ramp[4]].map((f, i) => `<rect x="${52 + i * 18}" y="66" width="10" height="10" rx="3" fill="${f}" fill-opacity=".9"/>`).join(''));
  card.t(spec.w - 52, 76, `${cfg.identity.username}@profile: ~/${cfg.identity.username}`, { size: 12, fill: th.secondary, anchor: 'end', opacity: 0.8 });

  const tx = 56;
  const cmd = 'git push origin main';
  const typed = mo.cls('wipe', 0.8, { dur: 1.6, ease: 'steps(20,end)' });
  card.add(card.txt(tx, 112, '$', { size: 20, weight: 700, fill: th.accent }));
  card.add(card.txt(tx + 26, 112, cmd, { size: 20 }));
  if (typed) card.add(`<rect class="${typed}" style="transform-origin:right center" x="${tx + 24}" y="92" width="${n2(cmd.length * 12 + 10)}" height="28" fill="${bg}"/>`);

  // square progress bar
  const N = 48, bx = tx + 26, by = 132, P = 18, S = 14;
  card.def(squareDef('bq', S, 3.5));
  card.def(`<pattern id="bp" width="${P}" height="${P}" patternUnits="userSpaceOnUse" x="${bx}" y="${by}"><rect width="${S}" height="${S}" rx="3.5" fill="${th.empty}"/></pattern>`);
  card.add(`<rect x="${bx}" y="${by}" width="${N * P - (P - S)}" height="${S}" fill="url(#bp)"/>`);
  for (let i = 0; i < N; i += 2) {
    const cls = mo.cls('fade', 2.5 + (i / 2) * 0.05, { dur: 0.3 });
    const fill = th.ramp[Math.min(6, 2 + Math.floor((i / N) * 5))];
    card.add(`<g fill="${fill}"${cls ? ` class="${cls}"` : ''}>${use('bq', bx + i * P, by)}${use('bq', bx + (i + 1) * P, by)}</g>`);
  }
  const pc = mo.cls('fade', 3.8, { dur: 0.3 });
  card.add(`<g${pc ? ` class="${pc}"` : ''}>${card.txt(bx + N * P + 10, by + 12, '100%', { size: 15, weight: 700, fill: th.accent })}</g>`);

  const oc = mo.cls('rise', 4.1, { dur: 0.5 });
  card.add(`<g${oc ? ` class="${oc}"` : ''}>${card.txt(tx, 184, 'Everything up-to-date', { size: 20, fill: th.text })}<rect x="${n2(tx + 21 * 12 + 10)}" y="168" width="11" height="18" rx="2" fill="${th.accent}" class="${mo.enabled ? 'axb' : ''}"/></g>`);
  if (mo.enabled) card.style('@keyframes blk{0%,49%{opacity:1}50%,100%{opacity:0}}.axb{animation:blk 1.1s steps(1) infinite}');
  return { svg: await card.render(), overflow: card.overflow };
}
