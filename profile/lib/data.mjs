// Loads fetched GitHub data (profile/data/github.json) or falls back to clearly-labelled sample data.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { rng, addDays, diffDays, toDate, toStr, allocate } from './util.mjs';

const DATA_PATH = 'profile/data/github.json';

export async function loadGithubData(root, cfg) {
  try {
    const raw = JSON.parse(await readFile(resolve(root, DATA_PATH), 'utf8'));
    if (raw && raw.schema === 1 && raw.source === 'github-graphql' && raw.totals && raw.calendar) {
      return { ...raw, isSample: false };
    }
  } catch { /* fall through to sample */ }
  return generateSample(cfg);
}

/** Deterministic placeholder data. Everything derived from it must carry a 'Sample data' label. */
export function generateSample(cfg) {
  const r = rng('taktkei-sample-v1');
  const to = cfg.sample.anchorDate;
  const from = addDays(to, -364 * 2);
  const days = {};
  let burst = 0;
  for (let i = 0; i <= diffDays(from, to); i++) {
    const d = addDays(from, i);
    const dow = toDate(d).getUTCDay();
    if (r() < 0.012) burst = 4 + Math.floor(r() * 9);
    let p = dow === 0 || dow === 6 ? 0.34 : 0.7;
    if (burst > 0) { p = 0.97; burst--; }
    if (r() < p) days[d] = 1 + Math.floor(Math.pow(r(), 2.1) * 12);
  }
  const langs = [
    ['TypeScript', 412000], ['JavaScript', 305000], ['HTML', 150000], ['CSS', 128000],
    ['GLSL', 61000], ['Python', 38000], ['Shell', 17000], ['Vue', 11000]
  ].map(([name, bytes]) => ({ name, bytes }));
  return {
    schema: 1,
    source: 'sample',
    isSample: true,
    user: { login: cfg.identity.username, followers: 42 },
    totals: { commits: 1248, pullRequests: 96, issues: 41, stars: 187, repositories: 24, followers: 42 },
    languages: langs,
    calendar: { from, to, days },
    repositories: []
  };
}

/* ---------- derived values ---------- */

export function visibleCalendar(data) {
  const to = data.calendar.to;
  // Align to full weeks (Sun..Sat), 53 columns ending with the week that contains `to`.
  const dowTo = toDate(to).getUTCDay();
  const lastWeekStart = addDays(to, -dowTo);
  const start = addDays(lastWeekStart, -52 * 7);
  const weeks = [];
  for (let w = 0; w < 53; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const future = date > to;
      col.push({ date, count: future ? null : data.calendar.days[date] || 0 });
    }
    weeks.push(col);
  }
  return { start, to, weeks };
}

export function computeStreaks(data) {
  const { from, to, days } = data.calendar;
  const n = diffDays(from, to) + 1;
  let longest = { length: 0, start: null, end: null };
  let run = 0, runStart = null;
  let lastRun = { length: 0, start: null, end: null };
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    if (days[d] > 0) {
      if (run === 0) runStart = d;
      run++;
      lastRun = { length: run, start: runStart, end: d };
      if (run > longest.length) longest = { length: run, start: runStart, end: d };
    } else run = 0;
  }
  // Current streak: still alive if the last run ends today or yesterday (today may not be over yet).
  let current = { length: 0, start: null, end: null };
  if (lastRun.length > 0 && diffDays(lastRun.end, to) <= 1) current = lastRun;
  // Total over the 365 days ending at `to`.
  let total = 0;
  for (let i = 0; i < 365; i++) total += days[addDays(to, -i)] || 0;
  return { total, current, longest };
}

export function languageGrid(data, cfg, maxLegend = cfg.languages.maxLegend) {
  const merged = new Map();
  for (const l of data.languages) merged.set(l.name, (merged.get(l.name) || 0) + l.bytes);
  const items = [...merged.entries()].map(([name, bytes]) => ({ key: name, name, weight: bytes }));
  const alloc = allocate(items, 100).filter((i) => i.units > 0).sort((a, b) => b.units - a.units || a.name.localeCompare(b.name));
  if (alloc.length <= maxLegend) return alloc.map(({ name, units }) => ({ name, units }));
  const head = alloc.slice(0, maxLegend).map(({ name, units }) => ({ name, units }));
  head.push({ name: 'Other', units: alloc.slice(maxLegend).reduce((s, i) => s + i.units, 0) });
  return head;
}
