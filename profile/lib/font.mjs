// Embeds a subsetted JetBrains Mono (Regular + Bold) as base64 @font-face CSS.
// Primary path: `subset-font` (npm, WOFF2). Dev fallback: python fontTools (WOFF) when subset-font
// is not installed - only so the project can be built/tested in an offline sandbox.
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const FILES = { 400: 'JetBrainsMono-Regular.ttf', 700: 'JetBrainsMono-Bold.ttf' };
const cache = new Map();
let subsetFontMod; // undefined = not tried, null = missing
export let fontBackend = 'unresolved';

async function loadSubsetFont() {
  if (subsetFontMod === undefined) {
    try { subsetFontMod = (await import('subset-font')).default; } catch { subsetFontMod = null; }
  }
  return subsetFontMod;
}

async function subsetWithPython(ttfPath, text) {
  const dir = await mkdtemp(join(tmpdir(), 'jbm-'));
  const out = join(dir, 'out.woff');
  const args = ['-m', 'fontTools.subset', ttfPath, `--text=${text}`, '--flavor=woff', `--output-file=${out}`,
    '--layout-features=', '--no-hinting', '--desubroutinize', '--name-IDs=', '--no-notdef-outline'];
  let lastErr;
  for (const py of process.platform === 'win32' ? ['py', 'python'] : ['python3', 'python']) {
    try { execFileSync(py, py === 'py' ? ['-3', ...args] : args, { stdio: 'pipe' }); lastErr = null; break; } catch (e) { lastErr = e; }
  }
  if (lastErr) { await rm(dir, { recursive: true, force: true }); throw lastErr; }
  const buf = await readFile(out);
  await rm(dir, { recursive: true, force: true });
  return buf;
}

export async function embeddedFontCss(root, chars) {
  const text = [...new Set([' ', ...chars])].sort().join('');
  if (cache.has(text)) return cache.get(text);
  const subset = await loadSubsetFont();
  let css = '';
  for (const [weight, file] of Object.entries(FILES)) {
    const ttfPath = resolve(root, 'profile/assets/fonts', file);
    let buf, mime, format;
    if (subset) {
      buf = await subset(await readFile(ttfPath), text, { targetFormat: 'woff2' });
      mime = 'font/woff2'; format = 'woff2'; fontBackend = 'subset-font (woff2)';
    } else {
      try { buf = await subsetWithPython(ttfPath, text); } catch {
        throw new Error('Cannot subset the font: install dependencies with `npm install` (subset-font is missing).');
      }
      mime = 'font/woff'; format = 'woff'; fontBackend = 'DEV FALLBACK: python fontTools (woff)';
    }
    css += `@font-face{font-family:"JBM";font-weight:${weight};src:url(data:${mime};base64,${Buffer.from(buf).toString('base64')}) format("${format}")}`;
  }
  cache.set(text, css);
  return css;
}
