// Portrait -> 40x40 pixel mosaic levels (0 = empty, 1..7 = blue shades).
// Deterministic: same input image + config => same output.
import sharp from 'sharp';

const SUPER = 8; // each mosaic cell is sampled from an 8x8 block

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))];
}

function gaussianBlurPlane(plane, size, sigma) {
  // Separable box-ish blur approximated with three box passes (fast, deterministic).
  const r = Math.max(1, Math.round(sigma * 1.2));
  const tmp = new Float32Array(plane.length);
  let src = Float32Array.from(plane);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < size; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[y * size + Math.min(size - 1, Math.max(0, x))];
      for (let x = 0; x < size; x++) {
        tmp[y * size + x] = acc / (2 * r + 1);
        acc += src[y * size + Math.min(size - 1, x + r + 1)] - src[y * size + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < size; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(size - 1, Math.max(0, y)) * size + x];
      for (let y = 0; y < size; y++) {
        src[y * size + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(size - 1, y + r + 1) * size + x] - tmp[Math.max(0, y - r) * size + x];
      }
    }
  }
  return src;
}

export async function processPortrait(portraitCfg, avatarPath) {
  const G = portraitCfg.grid;
  const S = G * SUPER;
  const c = portraitCfg.crop;
  const meta = await sharp(avatarPath).rotate().metadata();
  const left = Math.max(0, Math.min(c.left, meta.width - 1));
  const top = Math.max(0, Math.min(c.top, meta.height - 1));
  const size = Math.min(c.size, meta.width - left, meta.height - top);

  const { data } = await sharp(avatarPath)
    .rotate()
    .extract({ left, top, width: size, height: size })
    .grayscale()
    .resize(S, S, { kernel: 'lanczos3', fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let lum = Float32Array.from(data, (v) => v / 255);

  // Local contrast: lum + k * (lum - largeBlur(lum)) keeps glasses/eyes readable.
  const k = portraitCfg.localContrast;
  if (k > 0) {
    const blur = gaussianBlurPlane(lum, S, S * 0.07);
    lum = lum.map((v, i) => Math.min(1, Math.max(0, v + k * (v - blur[i]))));
  }

  // Fine-scale detail pass: brings out thin dark structure (glasses frames, brows, nose, lips).
  const k2 = portraitCfg.detail || 0;
  if (k2 > 0) {
    const fine = gaussianBlurPlane(lum, S, S * 0.022);
    lum = lum.map((v, i) => Math.min(1, Math.max(0, v + k2 * (v - fine[i]))));
  }

  // Block pooling: mix of mean and darkest-quartile so thin dark frames survive downsampling.
  const cell = new Float32Array(G * G);
  const bias = portraitCfg.shadowBias;
  const buf = new Float32Array(SUPER * SUPER);
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let n = 0, sum = 0;
      for (let y = 0; y < SUPER; y++) for (let x = 0; x < SUPER; x++) {
        const v = lum[(gy * SUPER + y) * S + gx * SUPER + x];
        buf[n++] = v; sum += v;
      }
      const sorted = Float32Array.from(buf).sort();
      const low = (sorted[8] + sorted[12] + sorted[16]) / 3;
      cell[gy * G + gx] = (1 - bias) * (sum / n) + bias * low;
    }
  }

  // Soft elliptical vignette centred on the head; background fades to empty squares.
  const vg = portraitCfg.vignette;
  const mask = new Float32Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const dx = ((x + 0.5) / G - vg.cx) / vg.rx;
    const dy = ((y + 0.5) / G - vg.cy) / vg.ry;
    const d = Math.sqrt(dx * dx + dy * dy);
    mask[y * G + x] = Math.min(1, Math.max(0, (vg.edge - d) / (vg.edge - vg.core)));
  }

  // Percentile stretch computed over the head region only, so the face uses the full tonal range.
  const inside = [];
  for (let i = 0; i < G * G; i++) if (mask[i] > 0.6) inside.push(cell[i]);
  inside.sort((a, b) => a - b);
  const lo = percentile(inside, portraitCfg.clipLow);
  const hi = percentile(inside, 1 - portraitCfg.clipHigh);
  const stretched = cell.map((v) => Math.min(1, Math.max(0, (v - lo) / Math.max(1e-6, hi - lo))));
  // Blend linear tone with a rank (histogram-equalised) tone measured over the head region,
  // so the face is spread across all shades even though hair dominates the extremes.
  const insideTone = [];
  for (let i = 0; i < G * G; i++) if (mask[i] > 0.6) insideTone.push(stretched[i]);
  insideTone.sort((a, b) => a - b);
  const eq = portraitCfg.equalize;
  const rank = (v) => {
    let a = 0, b = insideTone.length;
    while (a < b) { const m = (a + b) >> 1; if (insideTone[m] < v) a = m + 1; else b = m; }
    return a / Math.max(1, insideTone.length - 1);
  };
  const tone = stretched.map((v) => (1 - eq) * v + eq * Math.min(1, rank(v)));

  const levels = { dark: new Uint8Array(G * G), light: new Uint8Array(G * G) };
  const quant = (ink) => Math.min(7, Math.floor(ink * 8)); // 0..7, 0 = empty
  const lift = portraitCfg.shadowLift; // keeps lighter skin visible as dim blue on the dark card (same polarity as light theme: hair and frames glow)
  for (let i = 0; i < G * G; i++) {
    const dInk = (lift + (1 - lift) * Math.pow(1 - tone[i], portraitCfg.gammaDark)) * mask[i];
    const lInk = Math.pow(1 - tone[i], portraitCfg.gammaLight) * mask[i];
    levels.dark[i] = quant(dInk);
    levels.light[i] = quant(lInk);
  }
  return { grid: G, levels, crop: { left, top, size } };
}
