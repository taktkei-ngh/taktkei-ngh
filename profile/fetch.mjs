// Fetches real GitHub data via the GraphQL API and saves it to profile/data/github.json.
// Never throws on missing token / rate limit / API errors: it keeps the previous file and exits 0.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'profile/data/github.json';
const ENDPOINT = 'https://api.github.com/graphql';

export class FetchError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const REPOS_QUERY = `query($login:String!,$after:String){
  user(login:$login){
    login name createdAt
    followers{totalCount}
    pullRequests{totalCount}
    issues{totalCount}
    pinnedItems(first:6,types:REPOSITORY){nodes{... on Repository{name}}}
    repositories(first:50,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,orderBy:{field:PUSHED_AT,direction:DESC}){
      totalCount
      pageInfo{hasNextPage endCursor}
      nodes{
        name description url isFork isArchived stargazerCount pushedAt
        primaryLanguage{name}
        repositoryTopics(first:3){nodes{topic{name}}}
        languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}
      }
    }
  }
}`;

const yearQuery = (years) => `query($login:String!){ user(login:$login){ ${years.map((y) => `
  y${y.year}: contributionsCollection(from:"${y.from}",to:"${y.to}"){
    totalCommitContributions
    contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}
  }`).join('')} } }`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function makeClient({ token, fetchImpl = fetch, maxWaitMs = 60000, sleepImpl = sleep }) {
  return async function gql(query, variables) {
    let lastErr;
    for (let attempt = 0; attempt < 4; attempt++) {
      let res;
      try {
        res = await fetchImpl(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
          body: JSON.stringify({ query, variables })
        });
      } catch (e) { lastErr = new FetchError('network', `Network error: ${e.message}`); await sleepImpl(500 * 2 ** attempt); continue; }

      if (res.status === 401) throw new FetchError('auth', 'GitHub rejected the token (HTTP 401).');
      if (res.status === 403 || res.status === 429) {
        const retryH = res.headers.get('retry-after');
        const resetH = res.headers.get('x-ratelimit-reset');
        const remaining = res.headers.get('x-ratelimit-remaining');
        let waitMs = null; // null = no usable hint
        if (retryH !== null && Number.isFinite(Number(retryH))) waitMs = Number(retryH) * 1000;
        else if (resetH !== null && Number.isFinite(Number(resetH))) waitMs = Math.max(0, Number(resetH) * 1000 - Date.now()) + 1000;
        if (waitMs !== null && waitMs <= maxWaitMs && attempt < 3) { await sleepImpl(waitMs); continue; }
        throw new FetchError('rate_limited', `GitHub rate limit or access restriction (HTTP ${res.status}${remaining === '0' ? ', quota exhausted' : ''}).`);
      }
      if (res.status >= 500) { lastErr = new FetchError('server', `GitHub server error (HTTP ${res.status}).`); await sleepImpl(500 * 2 ** attempt); continue; }
      if (!res.ok) throw new FetchError('http', `Unexpected HTTP ${res.status}.`);

      const body = await res.json();
      const errs = body.errors || [];
      if (errs.some((e) => e.type === 'RATE_LIMITED')) throw new FetchError('rate_limited', 'GitHub GraphQL rate limit reached.');
      if (errs.some((e) => e.type === 'NOT_FOUND') && !body.data?.user) throw new FetchError('not_found', 'GitHub user not found.');
      if (!body.data || (errs.length && !body.data.user)) throw new FetchError('graphql', `GraphQL error: ${errs.map((e) => e.message).join('; ') || 'no data'}`);
      return { data: body.data, warnings: errs.map((e) => e.message) };
    }
    throw lastErr || new FetchError('unknown', 'Request failed.');
  };
}

const iso = (d) => d.toISOString().slice(0, 10);

export async function fetchGithub({ token, login, fetchImpl, now = new Date(), sleepImpl, includeForkLanguages = false }) {
  const gql = makeClient({ token, fetchImpl, sleepImpl });
  const warnings = [];

  // 1) profile + repositories (paginated)
  let after = null, user = null;
  const repos = [];
  for (let page = 0; page < 20; page++) {
    const { data, warnings: w } = await gql(REPOS_QUERY, { login, after });
    warnings.push(...w);
    if (!data.user) throw new FetchError('not_found', `GitHub user "${login}" not found.`);
    user = user || data.user;
    repos.push(...(data.user.repositories.nodes || []).filter(Boolean));
    const pi = data.user.repositories.pageInfo;
    if (!pi.hasNextPage) break;
    after = pi.endCursor;
  }

  // 2) contributions per calendar year since account creation (API windows are max 1 year)
  const createdYear = new Date(user.createdAt).getUTCFullYear();
  const thisYear = now.getUTCFullYear();
  const years = [];
  for (let y = createdYear; y <= thisYear; y++) {
    years.push({ year: y, from: `${y}-01-01T00:00:00Z`, to: y === thisYear ? now.toISOString().replace(/\.\d+Z$/, 'Z') : `${y}-12-31T23:59:59Z` });
  }
  const days = {};
  let commits = 0, first = null, last = null;
  for (let i = 0; i < years.length; i += 5) {
    const batch = years.slice(i, i + 5);
    const { data, warnings: w } = await gql(yearQuery(batch), { login });
    warnings.push(...w);
    for (const y of batch) {
      const c = data.user?.[`y${y.year}`];
      if (!c) { warnings.push(`No contribution data for ${y.year}`); continue; }
      commits += c.totalCommitContributions || 0;
      for (const wk of c.contributionCalendar.weeks) for (const d of wk.contributionDays) {
        if (!first || d.date < first) first = d.date;
        if (!last || d.date > last) last = d.date;
        if (d.contributionCount > 0) days[d.date] = d.contributionCount;
      }
    }
  }
  if (!first) throw new FetchError('no_data', 'No contribution calendar data returned.');

  const pinned = new Set((user.pinnedItems?.nodes || []).map((n) => n?.name).filter(Boolean));
  const langBytes = new Map();
  for (const r of repos) {
    if (r.isFork && !includeForkLanguages) continue;
    for (const e of r.languages?.edges || []) langBytes.set(e.node.name, (langBytes.get(e.node.name) || 0) + e.size);
  }
  const sortedDays = Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)));
  const result = {
    schema: 1,
    source: 'github-graphql',
    user: { login: user.login, followers: user.followers.totalCount },
    totals: {
      commits,
      pullRequests: user.pullRequests.totalCount,
      issues: user.issues.totalCount,
      stars: repos.reduce((s, r) => s + (r.stargazerCount || 0), 0),
      repositories: user.repositories.totalCount,
      followers: user.followers.totalCount
    },
    languages: [...langBytes.entries()].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name)),
    calendar: { from: first, to: last, days: sortedDays },
    repositories: repos.map((r) => ({
      name: r.name, description: r.description, url: r.url, language: r.primaryLanguage?.name || null,
      topics: (r.repositoryTopics?.nodes || []).map((n) => n.topic.name),
      stars: r.stargazerCount, isFork: r.isFork, isArchived: r.isArchived, pushedAt: r.pushedAt, pinned: pinned.has(r.name)
    }))
  };
  return { result, warnings };
}

const stable = (o) => JSON.stringify(o, null, 2) + '\n';

async function main() {
  const cfg = JSON.parse(await readFile(resolve(ROOT, 'profile/config.json'), 'utf8'));
  const token = process.env.GITHUB_TOKEN;
  const ci = process.env.GITHUB_ACTIONS === 'true';
  const warn = (m) => console.warn(ci ? `::warning::${m}` : `Warning: ${m}`);

  if (!token) {
    console.log('GITHUB_TOKEN is not set - skipping the GitHub fetch.');
    console.log('Local rendering still works: stats, languages, streak and projects will use clearly-labelled Sample data.');
    console.log('To fetch real data: set GITHUB_TOKEN (PowerShell: $env:GITHUB_TOKEN = "<token>") and run `npm run fetch`.');
    return;
  }
  try {
    const { result, warnings } = await fetchGithub({ token, login: cfg.identity.username, includeForkLanguages: cfg.languages.includeForks });
    warnings.forEach((w) => warn(`GitHub GraphQL: ${w}`));
    const path = resolve(ROOT, OUT);
    let prev = null;
    try { prev = JSON.parse(await readFile(path, 'utf8')); } catch { /* none */ }
    const same = prev && stable({ ...prev, fetchedAt: undefined }) === stable({ ...result, fetchedAt: undefined });
    if (same) { console.log('GitHub data unchanged.'); return; }
    await mkdir(dirname(path), { recursive: true });
    const tmp = path + '.tmp';
    await writeFile(tmp, stable({ ...result, fetchedAt: new Date().toISOString() }));
    await rename(tmp, path);
    console.log(`Saved ${OUT}: ${result.totals.commits} commits, ${result.totals.repositories} repositories, ${Object.keys(result.calendar.days).length} active days.`);
  } catch (e) {
    const msg = String(e.message || e).replaceAll(token, '***');
    warn(`GitHub fetch failed (${e.code || 'error'}): ${msg}. Keeping the previous data file; rendering will use it, or labelled Sample data if none exists.`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
