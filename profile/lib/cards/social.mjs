// 08 / Social links - compact clickable logo cards (only configured links)
import { Card, Motion } from '../svg.mjs';
import { SOCIAL } from '../icons.mjs';
import { ellipsize, n2 } from '../util.mjs';

export const size = { w: 294, h: 118 };

/** Returns configured links only: [{key,label,url,sub}] */
export function configuredLinks(cfg) {
  const s = cfg.social, out = [];
  const add = (key, url, sub) => { if (url && String(url).trim()) out.push({ key, label: SOCIAL[key].label, url: String(url).trim(), sub }); };
  const strip = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  add('instagram', s.instagram, s.instagram && strip(s.instagram));
  add('github', s.github, s.github && strip(s.github));
  add('linkedin', s.linkedin, s.linkedin && strip(s.linkedin));
  if (s.email && s.email.trim()) out.push({ key: 'email', label: SOCIAL.email.label, url: `mailto:${s.email.trim()}`, sub: s.email.trim() });
  return out;
}

export const alt = (l) => `${l.label} link: ${l.sub}`;

export async function render(ctx, themeName, link, idx = 0) {
  const { cfg, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const card = new Card({ id: `social-${link.key}`, width: size.w, height: size.h, theme: th, motion: mo, root, radius: 16, title: link.label, desc: alt(link) });
  card.frame({ label: link.key, sweep: true });
  const base = 0.4 + idx * 0.2;
  const ic = mo.cls('pop', base, { dur: 0.5 });
  card.add(`<g${ic ? ` class="${ic}"` : ''}><rect x="32" y="52" width="46" height="46" rx="12" fill="${th.accent}" fill-opacity="${th.isDark ? 0.14 : 0.08}" stroke="${th.border}"/>` +
    `<g transform="translate(41 61) scale(1.125)" fill="none" stroke="${th.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" color="${th.accent}">${SOCIAL[link.key].svg}</g></g>`);
  const tc = mo.cls('slide', base + 0.2, { dur: 0.5 });
  card.add(`<g${tc ? ` class="${tc}"` : ''}>${card.txt(94, 72, link.label, { size: 18, weight: 700 })}${card.txt(94, 93, ellipsize(link.sub, 24), { size: 12, fill: th.secondary, maxX: size.w - 16 })}</g>`);
  return { svg: await card.render(), overflow: card.overflow };
}
