// Shared SVG card framework: frame, text with overflow checks, deterministic CSS-keyframe motion.
import { esc, n2, clamp } from './util.mjs';
import { embeddedFontCss } from './font.mjs';

const ADV = 0.6; // JetBrains Mono advance width in em

const KINDS = {
  fade:  { from: 'opacity:0', out: 'opacity:0' },
  drop:  { from: 'opacity:0;transform:translateY(-16px)', out: 'opacity:0;transform:translateY(6px)' },
  rise:  { from: 'opacity:0;transform:translateY(14px)', out: 'opacity:0;transform:translateY(-4px)' },
  pop:   { from: 'opacity:0;transform:scale(.35)', out: 'opacity:0;transform:scale(.6)' },
  flip:  { from: 'opacity:0;transform:scaleX(0)', out: 'opacity:0;transform:scaleX(0)' },
  slide: { from: 'opacity:0;transform:translateX(-20px)', out: 'opacity:0;transform:translateX(10px)' },
  wipe:  { from: 'transform:scaleX(1)', out: 'transform:scaleX(1)', to: 'transform:scaleX(0)', back: 'transform:scaleX(1)' }
};

/** Generates the Build -> Hold -> Clear -> Rebuild loop as shared @keyframes + classes. */
export class Motion {
  constructor(cfg = {}) {
    this.enabled = cfg.enabled !== false;
    this.T = clamp(Number(cfg.cycleSeconds) || 12, 10, 14);
    this.clearStart = +(this.T * 0.78).toFixed(2);
    this.clearDur = 0.55;
    this.map = new Map();
    this.frames = [];
  }
  pct(sec) { return +(clamp(sec, 0, this.T) / this.T * 100).toFixed(2); }
  /** Returns a class name that builds in at `start`s, holds, clears, and rebuilds each cycle. */
  cls(kind, start, { dur = 0.5, ease = 'cubic-bezier(.22,.8,.3,1)', clearAt } = {}) {
    if (!this.enabled) return '';
    start = +clamp(start, 0, this.clearStart - dur - 0.1).toFixed(2);
    const c = +(clearAt ?? this.clearStart + Math.min(0.5, start * 0.1)).toFixed(2);
    const key = [kind, start, dur, c, ease].join('|');
    if (this.map.has(key)) return this.map.get(key);
    const name = `ax${this.map.size}`;
    const k = KINDS[kind];
    const P = (s) => this.pct(s);
    let frames;
    if (kind === 'wipe') {
      frames = `0%,${P(start)}%{${k.from}}${P(start + dur)}%,${P(c)}%{${k.to}}${P(c + this.clearDur)}%,100%{${k.back}}`;
    } else {
      frames = `0%,${P(start)}%{${k.from}}${P(start + dur)}%,${P(c)}%{opacity:1;transform:none}${P(c + this.clearDur)}%,100%{${k.out}}`;
    }
    this.frames.push(`@keyframes ${name}{${frames}}`);
    this.frames.push(`.${name}{animation:${name} ${this.T}s ${ease} infinite both}`);
    this.map.set(key, name);
    return name;
  }
  /** Inverse: visible at rest, fades away at `start`, returns during Clear. */
  inv(start, { dur = 0.5 } = {}) {
    if (!this.enabled) return '';
    start = +clamp(start, 0, this.clearStart - dur - 0.1).toFixed(2);
    const c = +(this.clearStart + Math.min(0.5, start * 0.08)).toFixed(2);
    const key = ['inv', start, dur, c].join('|');
    if (this.map.has(key)) return this.map.get(key);
    const name = `ax${this.map.size}`;
    const P = (s) => this.pct(s);
    this.frames.push(`@keyframes ${name}{0%,${P(start)}%{opacity:1}${P(start + dur)}%,${P(c)}%{opacity:0}${P(c + this.clearDur)}%,100%{opacity:1}}`);
    this.frames.push(`.${name}{animation:${name} ${this.T}s ease-in-out infinite both}`);
    this.map.set(key, name);
    return name;
  }
  /** A glint that pulses once per cycle inside the Hold window. */
  glint(at, { dur = 1.1 } = {}) {
    if (!this.enabled) return '';
    at = +clamp(at, 0, this.clearStart - dur - 0.1).toFixed(1);
    const key = ['glint', at, dur].join('|');
    if (this.map.has(key)) return this.map.get(key);
    const name = `ax${this.map.size}`;
    const P = (s) => this.pct(s);
    this.frames.push(`@keyframes ${name}{0%,${P(at)}%{opacity:0}${P(at + dur * 0.3)}%{opacity:.95}${P(at + dur)}%,100%{opacity:0}}`);
    this.frames.push(`.${name}{animation:${name} ${this.T}s ease-in-out infinite both}`);
    this.map.set(key, name);
    return name;
  }
  /** One diagonal light sweep per cycle: moves a gradient band across the card. */
  sweepClass(from, to, at, dur = 1.8) {
    if (!this.enabled) return '';
    const key = ['sweep', from, to, at, dur].join('|');
    if (this.map.has(key)) return this.map.get(key);
    const name = `ax${this.map.size}`;
    const P = (s) => this.pct(s);
    this.frames.push(`@keyframes ${name}{0%,${P(at)}%{opacity:1;transform:translateX(${from}px)}${P(at + dur)}%,100%{opacity:1;transform:translateX(${to}px)}}`);
    this.frames.push(`.${name}{animation:${name} ${this.T}s ease-in-out infinite both}`);
    this.map.set(key, name);
    return name;
  }
  /** Vertical scan band travelling from fromY to toY once per cycle. */
  scanClass(fromY, toY, at, dur = 2.2) {
    if (!this.enabled) return '';
    const key = ['scan', fromY, toY, at, dur].join('|');
    if (this.map.has(key)) return this.map.get(key);
    const name = `ax${this.map.size}`;
    const P = (s) => this.pct(s);
    this.frames.push(`@keyframes ${name}{0%,${P(at)}%{opacity:1;transform:translateY(${fromY}px)}${P(at + dur)}%,100%{opacity:1;transform:translateY(${toY}px)}}`);
    this.frames.push(`.${name}{animation:${name} ${this.T}s linear infinite both}`);
    this.map.set(key, name);
    return name;
  }
  css() {
    if (!this.enabled || !this.frames.length) return '';
    return this.frames.join('') + '[class*="ax"]{transform-box:fill-box;transform-origin:center}' +
      '@media (prefers-reduced-motion:reduce){[class*="ax"]{animation:none!important}}';
  }
}

export class Card {
  constructor({ id, width, height, theme, motion, title, desc, root, radius = 18 }) {
    Object.assign(this, { id, W: width, H: height, th: theme, mo: motion, title, desc, root, radius });
    this.body = [];
    this.defs = [];
    this.styles = [];
    this.chars = new Set();
    this.overflow = [];
    this.pad = 32;
  }
  add(s) { this.body.push(s); return this; }
  def(s) { this.defs.push(s); return this; }
  style(s) { this.styles.push(s); return this; }

  /** Returns <text> markup; registers glyphs and checks horizontal bounds. */
  txt(x, y, str, { size = 16, weight = 400, fill, anchor = 'start', cls = '', opacity, spacing, maxX } = {}) {
    str = String(str);
    for (const ch of str) this.chars.add(ch);
    const w = [...str].length * ADV * size + (spacing ? spacing * [...str].length : 0);
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    const right = left + w;
    const limit = maxX ?? this.W - 8;
    if (left < 8 - 0.5 || right > limit + 0.5) this.overflow.push({ card: this.id, text: str, left: Math.round(left), right: Math.round(right), limit });
    const a = [`x="${n2(x)}"`, `y="${n2(y)}"`, `font-size="${size}"`];
    if (weight !== 400) a.push(`font-weight="${weight}"`);
    a.push(`fill="${fill || this.th.text}"`);
    if (anchor !== 'start') a.push(`text-anchor="${anchor}"`);
    if (opacity != null) a.push(`opacity="${opacity}"`);
    if (spacing) a.push(`letter-spacing="${spacing}"`);
    if (cls) a.push(`class="${cls}"`);
    return `<text ${a.join(' ')}>${esc(str)}</text>`;
  }
  t(x, y, str, o) { return this.add(this.txt(x, y, str, o)); }

  /** Card background, ambient lighting, border and a small section label (+ optional Sample data pill). */
  frame({ label, sample = false, sweep = true }) {
    const { W, H, th } = this;
    const r = this.radius;
    this.def(`<clipPath id="cp"><rect width="${W}" height="${H}" rx="${r}"/></clipPath>`);
    this.def(`<radialGradient id="amb1" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${W * 0.08} ${-H * 0.1}) scale(${W * 0.55} ${H * 0.9})"><stop offset="0" stop-color="${th.accent}" stop-opacity="${th.isDark ? 0.16 : 0.09}"/><stop offset="1" stop-color="${th.accent}" stop-opacity="0"/></radialGradient>`);
    this.def(`<radialGradient id="amb2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${W * 0.96} ${H * 1.08}) scale(${W * 0.45} ${H * 0.8})"><stop offset="0" stop-color="${th.accent}" stop-opacity="${th.isDark ? 0.1 : 0.06}"/><stop offset="1" stop-color="${th.accent}" stop-opacity="0"/></radialGradient>`);
    const head = [];
    head.push(`<g clip-path="url(#cp)"><rect width="${W}" height="${H}" fill="${th.card}"/><rect width="${W}" height="${H}" fill="url(#amb1)"/><rect width="${W}" height="${H}" fill="url(#amb2)"/></g>`);
    this.body.unshift(...head);
    this.add(`<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${r - 0.5}" fill="none" stroke="${th.border}"/>`);
    // section label: three squares + mono caption
    const c = this.mo.cls('fade', 0.1, { dur: 0.4 });
    const sq = [th.ramp[2], th.ramp[4], th.ramp[5]].map((f, i) => `<rect x="${this.pad + i * 12}" y="27" width="8" height="8" rx="2" fill="${f}"/>`).join('');
    this.add(`<g${c ? ` class="${c}"` : ''}>${sq}${this.txt(this.pad + 44, 35, label.toUpperCase(), { size: 12, weight: 700, fill: th.secondary, spacing: 1.6, maxX: sample ? W - 200 : W - 32 })}</g>`);
    if (sample) {
      const word = 'Sample data';
      const pw = word.length * ADV * 12 + 18;
      const px = W - this.pad - pw;
      this.add(`<g${c ? ` class="${c}"` : ''}><rect x="${n2(px)}" y="21" width="${n2(pw)}" height="21" rx="5" fill="none" stroke="${th.secondary}" stroke-opacity=".55" stroke-dasharray="3 3"/>${this.txt(px + pw / 2, 35.5, word, { size: 12, fill: th.secondary, anchor: 'middle' })}</g>`);
    }
    if (sweep) this.sweep();
  }

  /** Subtle diagonal light band travelling across the card once per cycle. */
  sweep({ at = 3.4, dur = 2.0 } = {}) {
    const { W, H, th } = this;
    const cls = this.mo.sweepClass(-500, W + 300, at, dur);
    if (!cls) return;
    this.def(`<linearGradient id="swp" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${th.accent}" stop-opacity="0"/><stop offset=".5" stop-color="${th.isDark ? '#9CC6FF' : th.accent}" stop-opacity="${th.isDark ? 0.13 : 0.08}"/><stop offset="1" stop-color="${th.accent}" stop-opacity="0"/></linearGradient>`);
    this.style('.sw{opacity:0}');
    this.sweepMarkup = `<g clip-path="url(#cp)" pointer-events="none"><g transform="skewX(-18)"><rect class="sw ${cls}" x="0" y="-20" width="260" height="${H + 40}" fill="url(#swp)"/></g></g>`;
  }

  async render() {
    const { W, H } = this;
    const fontCss = await embeddedFontCss(this.root, this.chars);
    const base = `text{font-family:"JBM",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0}`;
    const css = fontCss + base + this.styles.join('') + this.mo.css();
    const sweep = this.sweepMarkup || '';
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">` +
      `<title id="t">${esc(this.title)}</title><desc id="d">${esc(this.desc)}</desc>` +
      `<defs><style>${css}</style>${this.defs.join('')}</defs>${this.body.join('')}${sweep}</svg>`;
  }
}

/** Rounded-square symbol used for all pixel grids (referenced via <use>). */
export const squareDef = (id, size, rx) => `<rect id="${id}" width="${size}" height="${size}" rx="${rx}"/>`;
export const use = (id, x, y, extra = '') => `<use href="#${id}" x="${n2(x)}" y="${n2(y)}"${extra}/>`;
