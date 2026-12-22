import { createHash } from 'node:crypto';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed) {
  let a = typeof seed === 'string' ? hashSeed(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const shortHash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 7);

export const n2 = (v) => String(Math.round(v * 100) / 100);

export function compact(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return String(n);
}

export const fmt = (n) => Number(n).toLocaleString('en-US');

/* ---- UTC date helpers (YYYY-MM-DD strings) ---- */
export const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const toStr = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (s) => MON[toDate(s).getUTCMonth()];
export function prettyRange(a, b) {
  const [ya, yb] = [a.slice(0, 4), b.slice(0, 4)];
  const f = (s, y) => `${monthName(s)} ${String(toDate(s).getUTCDate()).padStart(2, '0')}${y ? ', ' + s.slice(0, 4) : ''}`;
  return ya === yb ? `${f(a, false)} - ${f(b, true)}` : `${f(a, true)} - ${f(b, true)}`;
}

/** Largest-remainder allocation of `total` units across weights; deterministic tie-breaks by key. */
export function allocate(items, total = 100) {
  const sum = items.reduce((s, i) => s + i.weight, 0);
  if (sum <= 0) return items.map((i) => ({ ...i, units: 0 }));
  const rows = items.map((i) => {
    const exact = (i.weight / sum) * total;
    return { ...i, units: Math.floor(exact), rem: exact - Math.floor(exact) };
  });
  let left = total - rows.reduce((s, r) => s + r.units, 0);
  const order = [...rows].sort((a, b) => b.rem - a.rem || b.weight - a.weight || String(a.key).localeCompare(String(b.key)));
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) order[i].units++;
  return rows.map(({ rem, ...r }) => r);
}

/** Wrap text to a max number of monospace characters per line, ellipsizing past maxLines. */
export function wrap(text, maxChars, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length <= maxChars) cur = next;
    else { if (cur) lines.push(cur); cur = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    if (last.length > maxChars - 1) last = last.slice(0, maxChars - 1);
    kept[maxLines - 1] = last.replace(/[\s.,;:]+$/, '') + '…';
    return kept;
  }
  return lines;
}

export const ellipsize = (s, max) => (s.length <= max ? s : s.slice(0, Math.max(1, max - 1)).replace(/\s+$/, '') + '…');
