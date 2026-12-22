// Technology logos: simple-icons when installed; otherwise a monogram tile (never a fake logo).
// Social icons are custom line icons (24x24, stroke-based) so they never depend on brand-icon removals.
let index; // slug -> icon, or null if simple-icons is unavailable
export let iconBackend = 'unresolved';

async function load() {
  if (index !== undefined) return index;
  try {
    const mod = await import('simple-icons');
    index = new Map();
    for (const v of Object.values(mod)) if (v && typeof v === 'object' && v.slug && v.path) index.set(v.slug, v);
    iconBackend = `simple-icons (${index.size} icons)`;
  } catch {
    index = null;
    iconBackend = 'monogram fallback (simple-icons not installed)';
  }
  return index;
}

export async function techIcon(item) {
  const idx = await load();
  const hit = idx && item.slug ? idx.get(item.slug) : null;
  if (hit) return { kind: 'path', d: hit.path, title: hit.title };
  const letters = String(item.name).replace(/[^A-Za-z0-9]/g, '');
  const mono = letters.slice(0, 1).toUpperCase() + letters.slice(1, 2);
  return { kind: 'mono', text: mono || '?' };
}

export const SOCIAL = {
  github: {
    label: 'GitHub',
    svg: '<circle cx="6" cy="5.5" r="2.3"/><circle cx="6" cy="18.5" r="2.3"/><circle cx="18" cy="8.5" r="2.3"/><path d="M6 7.8v8.4M18 10.8c0 4.6-9.6 2.4-11.2 6"/>'
  },
  instagram: {
    label: 'Instagram',
    svg: '<rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.3" cy="6.7" r=".7" fill="currentColor"/>'
  },
  linkedin: {
    label: 'LinkedIn',
    svg: '<rect x="3" y="3" width="18" height="18" rx="3.2"/><path d="M8 10.5V17M8 7.4v.2M12 17v-6.5M12 13.4c0-1.7 1-2.9 2.6-2.9s2.4 1.1 2.4 2.9V17"/>'
  },
  email: {
    label: 'Email',
    svg: '<rect x="3" y="5" width="18" height="14" rx="2.6"/><path d="m3.6 7.4 8.4 6 8.4-6"/>'
  }
};
