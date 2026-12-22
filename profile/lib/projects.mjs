// Chooses the four featured projects: real public repositories first, labelled placeholders to fill gaps.
export function selectProjects(cfg, data) {
  const max = cfg.projects.max || 4;
  const picked = [];
  const profileRepos = `${cfg.identity.profileUrl}?tab=repositories`;
  const repos = (data.repositories || []).filter((r) => !r.isFork && !r.isArchived && !cfg.projects.excludeRepos.includes(r.name));
  const byName = new Map((data.repositories || []).map((r) => [r.name, r]));
  const used = new Set();
  const take = (r) => {
    if (!r || used.has(r.name) || picked.length >= max) return;
    used.add(r.name);
    const tags = (r.topics || []).slice(0, 3);
    picked.push({
      name: r.name,
      description: r.description || 'No description provided.',
      language: r.language || null,
      tags: tags.length ? tags : (r.language ? [r.language.toLowerCase()] : []),
      url: r.url,
      stars: r.stars ?? null,
      sample: false
    });
  };
  for (const name of cfg.projects.repos) take(byName.get(name));
  if (!cfg.projects.repos.length) {
    repos.filter((r) => r.pinned).forEach(take);
    [...repos].sort((a, b) => (b.stars - a.stars) || String(b.pushedAt).localeCompare(String(a.pushedAt)) || a.name.localeCompare(b.name)).forEach(take);
  }
  let i = 0;
  while (picked.length < max && i < cfg.projects.placeholders.length) {
    const p = cfg.projects.placeholders[i++];
    picked.push({ name: p.name, description: p.description, language: p.language, tags: p.tags.slice(0, 3), url: profileRepos, stars: null, sample: true });
  }
  return picked;
}
