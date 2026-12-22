// 01 / Header: 40x40 pixel portrait + 5x7 pixel name with restrained holographic effects.
import { Card, Motion, squareDef, use } from '../svg.mjs';
import { layoutText } from '../pixelfont.mjs';
import { rng, n2, wrap, clamp } from '../util.mjs';

export const spec = { id: 'header', w: 1280, h: 420, label: '01 / header' };

export function alt(ctx) {
  const { identity } = ctx.cfg;
  return `${identity.displayName} (@${identity.username}) - pixel-art portrait and pixel-font name header. ${identity.role} Based in ${identity.location}.`;
}

export async function render(ctx, themeName) {
  const { cfg, portrait, root } = ctx;
  const th = ctx.themes[themeName];
  const mo = new Motion(cfg.animation);
  const { identity } = cfg;
  const card = new Card({ id: spec.id, width: spec.w, height: spec.h, theme: th, motion: mo, root,
    title: `${identity.displayName} - developer profile header`,
    desc: alt(ctx) });
  card.frame({ label: spec.label });
  const R = rng('header-' + themeName);

  /* ---------------- portrait (left) ---------------- */
  const G = portrait.grid;
  const pitch = 8.8, cs = 7.4, px0 = 56, py0 = 50, rx = 1.8;
  card.def(squareDef('pq', cs, rx));
  card.def(`<pattern id="pgrid" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" x="${px0}" y="${py0}"><rect width="${cs}" height="${cs}" rx="${rx}" fill="${th.empty}"/></pattern>`);
  card.def(`<radialGradient id="pglow" cx="${px0 + G * pitch / 2}" cy="${py0 + G * pitch / 2}" r="${G * pitch * 0.62}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${th.accent}" stop-opacity="${th.isDark ? 0.28 : 0.12}"/><stop offset="1" stop-color="${th.accent}" stop-opacity="0"/></radialGradient>`);
  const pw = G * pitch;
  card.add(`<circle cx="${px0 + pw / 2}" cy="${py0 + pw / 2}" r="${pw * 0.66}" fill="url(#pglow)"/>`);
  card.add(`<rect x="${px0}" y="${py0}" width="${n2(pw - (pitch - cs))}" height="${n2(pw - (pitch - cs))}" fill="url(#pgrid)"/>`);

  // Group lit cells by (level, quantised start); each group is a single animated <g> of <use>.
  const levels = portrait.levels[themeName];
  const groups = new Map();
  const lit = [];
  for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
    const lv = levels[r * G + c];
    if (!lv) continue;
    const start = Math.round((0.25 + (r / G) * 2.3 + R() * 0.6) * 10) / 10;
    const key = `${lv}|${start}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([c, r]);
    if (lv >= 5) lit.push([c, r]);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    const [la, sa] = a.split('|').map(Number), [lb, sb] = b.split('|').map(Number);
    return sa - sb || la - lb;
  });
  let out = '';
  for (const key of keys) {
    const [lv, start] = key.split('|').map(Number);
    const cls = mo.cls('fade', start, { dur: 0.45, ease: 'ease-out' });
    out += `<g fill="${th.ramp[lv - 1]}"${cls ? ` class="${cls}"` : ''}>${groups.get(key).map(([c, r]) => use('pq', px0 + c * pitch, py0 + r * pitch)).join('')}</g>`;
  }
  card.add(`<g>${out}</g>`);

  // Individual pixel illumination (glints) on bright cells, inside the Hold window.
  if (mo.enabled && lit.length) {
    let gl = '';
    const picks = Math.min(26, lit.length);
    const used = new Set();
    for (let i = 0; i < picks; i++) {
      const [c, r] = lit[Math.floor(R() * lit.length)];
      if (used.has(c + ',' + r)) continue;
      used.add(c + ',' + r);
      const cls = mo.glint(3.6 + Math.floor(R() * 10) * 0.5, { dur: 1.0 });
      gl += use('pq', px0 + c * pitch, py0 + r * pitch, ` fill="${th.isDark ? '#FFFFFF' : th.accent}" opacity="0" class="${cls}"`);
    }
    card.add(`<g>${gl}</g>`);
  }

  // Scanlines + travelling scan band (clipped to portrait).
  const pe = n2(pw - (pitch - cs));
  card.def(`<clipPath id="pclip"><rect x="${px0}" y="${py0}" width="${pe}" height="${pe}"/></clipPath>`);
  card.def(`<pattern id="scl" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${th.isDark ? '#9CC6FF' : th.accent}" opacity="${th.isDark ? 0.05 : 0.035}"/></pattern>`);
  card.def(`<linearGradient id="scb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.accent}" stop-opacity="0"/><stop offset=".85" stop-color="${th.isDark ? '#9CC6FF' : th.accent}" stop-opacity="${th.isDark ? 0.22 : 0.14}"/><stop offset="1" stop-color="${th.isDark ? '#CFE3FF' : th.accent}" stop-opacity="${th.isDark ? 0.5 : 0.3}"/></linearGradient>`);
  const scanCls = mo.scanClass(py0 - 40, py0 + pw, 3.8, 2.4);
  card.add(`<g clip-path="url(#pclip)" pointer-events="none"><rect x="${px0}" y="${py0}" width="${pe}" height="${pe}" fill="url(#scl)"/>${scanCls ? `<rect class="${scanCls}" x="${px0}" y="${py0}" width="${pe}" height="40" fill="url(#scb)"/>` : ''}</g>`);

  // Corner brackets
  const b = 14, o = 10, x1 = px0 - o, y1 = py0 - o, x2 = px0 + pw - (pitch - cs) + o, y2 = py0 + pw - (pitch - cs) + o;
  const bcls = mo.cls('fade', 0.2, { dur: 0.6 });
  card.add(`<path${bcls ? ` class="${bcls}"` : ''} d="M${x1} ${y1 + b}V${y1}H${x1 + b}M${x2 - b} ${y1}H${x2}V${y1 + b}M${x2} ${y2 - b}V${y2}H${x2 - b}M${x1 + b} ${y2}H${x1}V${y2 - b}" fill="none" stroke="${th.accent}" stroke-width="2" stroke-linecap="square" stroke-opacity=".85"/>`);

  // Minimal particles drifting up beside the portrait
  if (mo.enabled) {
    card.style('@keyframes pfl{0%{opacity:0;transform:translateY(0)}18%{opacity:.85}100%{opacity:0;transform:translateY(-58px)}}.axp1{animation:pfl 4.4s linear infinite}.axp2{animation:pfl 5.6s linear infinite}.axp3{animation:pfl 6.8s linear infinite}');
    let ps = '';
    for (let i = 0; i < 12; i++) {
      const onRight = i % 2;
      const x = onRight ? x2 + 6 + R() * 22 : x1 - 6 - R() * 18;
      const y = y1 + 60 + R() * (y2 - y1 - 60);
      const sz = 2.4 + Math.floor(R() * 2);
      ps += `<rect class="axp${1 + (i % 3)}" style="animation-delay:-${(R() * 6).toFixed(1)}s" x="${n2(Math.max(10, x))}" y="${n2(y)}" width="${sz}" height="${sz}" rx=".6" fill="${th.isDark ? '#8DBBFF' : th.accent}" opacity="0"/>`;
    }
    card.add(`<g>${ps}</g>`);
  }

  /* ---------------- name (right) ---------------- */
  const text = layoutText(identity.displayName);
  const nx0 = 492, availW = 1236 - nx0;
  const np = Math.min(17.6, Math.floor((availW / Math.max(1, text.cols)) * 10) / 10);
  const ns = np - 2.6, nrx = 3, ny0 = 126;
  card.def(squareDef('nq', ns, nrx));
  card.def(`<pattern id="ngrid" width="${np}" height="${np}" patternUnits="userSpaceOnUse" x="${nx0}" y="${ny0}"><rect width="${n2(ns)}" height="${n2(ns)}" rx="${nrx}" fill="${th.empty}"/></pattern>`);
  card.def(`<linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="0" y1="${ny0}" x2="0" y2="${n2(ny0 + 7 * np)}"><stop offset="0" stop-color="${th.ramp[th.isDark ? 5 : 4]}"/><stop offset="1" stop-color="${th.isDark ? th.accent : th.ramp[5]}"/></linearGradient>`);
  const nw = text.cols * np - (np - ns), nh = 7 * np - (np - ns);
  card.add(`<rect x="${nx0}" y="${ny0}" width="${n2(nw)}" height="${n2(nh)}" fill="url(#ngrid)"/>`);

  const letterSet = new Set(text.cells.map((c) => c.c + ',' + c.r));
  const colStart = (c) => Math.round((0.9 + (c / Math.max(1, text.cols - 1)) * 2.5) * 20) / 20;
  // randomised contribution-grid pattern that dissolves as the reveal passes
  const rg = new Map();
  for (let c = 0; c < text.cols; c++) for (let r = 0; r < 7; r++) {
    const v = R();
    if (v < 0.52) continue;
    const lv = 1 + Math.floor((v - 0.52) / 0.48 * 4);
    const key = `${lv}|${colStart(c)}`;
    if (!rg.has(key)) rg.set(key, []);
    rg.get(key).push([c, r]);
  }
  let rnd = '';
  for (const key of [...rg.keys()].sort((a, b) => Number(a.split('|')[1]) - Number(b.split('|')[1]))) {
    const [lv, st] = key.split('|').map(Number);
    const cls = mo.inv(Math.max(0.2, st - 0.25), { dur: 0.5 });
    rnd += `<g fill="${th.ramp[lv - 1]}"${cls ? ` class="${cls}"` : ''}>${rg.get(key).map(([c, r]) => use('nq', nx0 + c * np, ny0 + r * np)).join('')}</g>`;
  }
  card.add(`<g>${rnd}</g>`);
  // letters, revealed left to right
  const lgrp = new Map();
  for (const { c, r } of text.cells) {
    const st = colStart(c);
    if (!lgrp.has(st)) lgrp.set(st, []);
    lgrp.get(st).push([c, r]);
  }
  let lt = '';
  for (const st of [...lgrp.keys()].sort((a, b) => a - b)) {
    const cls = mo.cls('pop', st, { dur: 0.42 });
    lt += `<g fill="url(#lg)"${cls ? ` class="${cls}"` : ''}>${lgrp.get(st).map(([c, r]) => use('nq', nx0 + c * np, ny0 + r * np)).join('')}</g>`;
  }
  card.add(`<g>${lt}</g>`);
  // glints on letter cells
  if (mo.enabled) {
    let gl = '';
    for (let i = 0; i < 9; i++) {
      const cell = text.cells[Math.floor(R() * text.cells.length)];
      const cls = mo.glint(4.2 + Math.floor(R() * 8) * 0.5, { dur: 0.9 });
      gl += use('nq', nx0 + cell.c * np, ny0 + cell.r * np, ` fill="#FFFFFF" opacity="0" class="${cls}"`);
    }
    card.add(`<g>${gl}</g>`);
  }

  /* ---------------- text block ---------------- */
  const tcls = (s) => mo.cls('rise', s, { dur: 0.55 });
  const wrapAt = Math.floor(availW / (18 * 0.6));
  const lines = wrap(identity.role, wrapAt, 3);
  const handle = tcls(3.6);
  card.add(`<g${handle ? ` class="${handle}"` : ''}>${card.txt(nx0, 100, '@' + identity.username, { size: 16, weight: 700, fill: th.accent, spacing: 0.6 })}</g>`);
  const rcls = tcls(3.9);
  card.add(`<g${rcls ? ` class="${rcls}"` : ''}>${lines.map((l, i) => card.txt(nx0, 296 + i * 27, l, { size: 18, fill: th.text })).join('')}</g>`);
  const lcls = tcls(4.2);
  const ly = 296 + lines.length * 27 + 24;
  card.add(`<g${lcls ? ` class="${lcls}"` : ''}><rect x="${nx0}" y="${ly - 12}" width="11" height="11" rx="3" fill="${th.accent}"/>${card.txt(nx0 + 22, ly - 2, identity.location, { size: 17, fill: th.secondary })}${card.txt(1236, ly - 2, identity.profileUrl.replace(/^https?:\/\//, ''), { size: 15, fill: th.secondary, anchor: 'end' })}</g>`);

  const svg = await card.render();
  return { svg, overflow: card.overflow };
}
