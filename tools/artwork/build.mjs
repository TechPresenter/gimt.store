// Turns the crops and mattes into final WebP files plus manifest.json: node build.mjs [name filter...]
import { globSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { jobs } from './jobs.mjs';
import { crop, loadSharp, outDir, workDir } from './lib.mjs';

const sharp = loadSharp();
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const each = (width, height, visit) => {
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) visit(x, y, y * width + x);
};

// Paths in design pixels -> 0..1 coverage at output size.
const paint = async (job, shapes, width, height) => {
  const [x0, y0, x1, y1] = job.box;
  const paths = [shapes].flat().map((d) => `<path d="${d}" fill="#fff"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}"><rect x="${x0}" y="${y0}" width="100%" height="100%"/>${paths}</svg>`;
  const raw = await sharp(Buffer.from(svg)).greyscale().blur(0.3 * job.scale).raw().toBuffer();
  return Float32Array.from(raw, (v) => v / 255);
};

const levels = (raw, [lo, hi]) => Float32Array.from(raw, (v) => clamp((v - lo) / (hi - lo)));

const neuralAlpha = async (job, width, height) => {
  const raw = await sharp(path.join(workDir, 'matte', `${job.matte ?? job.out}.png`))
    .extractChannel('alpha')
    .resize(width, height, { fit: 'fill' })
    .blur(0.6 * job.scale)
    .raw()
    .toBuffer();
  return Float32Array.from(raw, (v) => v / 255);
};

// Marks every pixel reachable from `starts` while `open(i)` holds.
const flood = (width, height, starts, open) => {
  const reached = new Uint8Array(width * height);
  const queue = starts.filter((i) => open(i) && (reached[i] = 1));
  while (queue.length) {
    const i = queue.pop();
    const x = i % width;
    for (const j of [x > 0 && i - 1, x < width - 1 && i + 1, i >= width && i - width, i < width * (height - 1) && i + width]) {
      if (j === false || reached[j] || !open(j)) continue;
      reached[j] = 1;
      queue.push(j);
    }
  }
  return reached;
};

// Uncertain specks inside an object become opaque; with `holes`, so does everything the outside cannot reach.
const closeGaps = (alpha, width, height, holes) => {
  const starts = [];
  each(width, height, (x, y, i) => {
    const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    if (border || (!holes && alpha[i] < 0.5)) starts.push(i);
  });
  const outside = flood(width, height, starts, (i) => alpha[i] < 0.98);
  return alpha.map((v, i) => (outside[i] ? v : 1));
};

// Distance from every opaque pixel to the nearest see-through one (two-pass chamfer). Image borders do not count as edges.
const edgeDistance = (alpha, width, height) => {
  const dist = Float32Array.from(alpha, (a) => (a < 0.98 ? 0 : 1e9));
  const relax = (x, y, i, steps) => {
    for (const [dx, dy, cost] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height) dist[i] = Math.min(dist[i], dist[ny * width + nx] + cost);
    }
  };
  const before = [[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2]];
  const after = before.map(([dx, dy, cost]) => [-dx, -dy, cost]);
  each(width, height, (x, y, i) => relax(x, y, i, before));
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) relax(x, y, y * width + x, after);
  return dist;
};

// Gaussian blur of interleaved floats, as three running-sum box passes per axis (cost does not grow with sigma).
const blur = (src, channels, width, height, sigma) => {
  const radius = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const size = radius * 2 + 1;
  let from = Float32Array.from(src);
  let to = new Float32Array(src.length);
  const axis = (lines, length, line, step) => {
    for (let n = 0; n < lines; n++)
      for (let c = 0; c < channels; c++) {
        const start = n * line + c;
        let sum = 0;
        for (let k = 0; k < Math.min(radius, length); k++) sum += from[start + k * step];
        for (let k = 0; k < length; k++) {
          if (k + radius < length) sum += from[start + (k + radius) * step];
          to[start + k * step] = sum / size;
          if (k >= radius) sum -= from[start + (k - radius) * step];
        }
      }
    [from, to] = [to, from];
  };
  for (let pass = 0; pass < 3; pass++) {
    axis(height, width, width * channels, channels);
    axis(width, height, channels, width * channels);
  }
  return from;
};

// Backdrop colour bleeds into the outer pixel of every object. Replace the rim with the colour just inside it,
// averaged with weights that grow with depth so thin parts keep the colour of their own centre line.
const cleanRim = (rgb, alpha, repair, width, height, scale, rimSize) => {
  const inside = edgeDistance(alpha, width, height);
  const rim = rimSize * scale;
  const seeds = new Float32Array(width * height * 4);
  each(width, height, (x, y, i) => {
    const weight = repair?.[i] > 0.02 ? 0 : smooth(0, rim * 1.3, inside[i]) ** 3;
    seeds[i * 4 + 3] = weight;
    for (let c = 0; c < 3; c++) seeds[i * 4 + c] = rgb[i * 3 + c] * weight;
  });
  // Wider passes count for little, so they only decide where the narrow one finds nothing.
  const fills = [[0.6, 1], [1.8, 1e-2], [repair ? 6 : 4, 1e-4]].map(([reach, share]) => [blur(seeds, 4, width, height, reach * scale), share]);
  each(width, height, (x, y, i) => {
    const [r, g, b, sum] = [0, 1, 2, 3].map((c) => fills.reduce((total, [field, share]) => total + field[i * 4 + c] * share, 0));
    if (sum < 1e-6) return;
    const mix = repair?.[i] > 0.02 ? 1 : 1 - smooth(0.4 * rim, rim, inside[i]);
    [r, g, b].forEach((v, c) => (rgb[i * 3 + c] += (v / sum - rgb[i * 3 + c]) * mix));
  });
};

// Loose hair: solve each pixel as a mix of a nearby object colour (hair, or skin where that fits better) and the backdrop.
const solveHair = (rgb, alpha, raw, region, width, height, scale) => {
  const inside = edgeDistance(raw, width, height);
  // Mean colour of the chosen pixels nearby, falling back to their overall mean where none is close.
  const average = (chosen, reach) => {
    const seeds = new Float32Array(raw.length * 4);
    const overall = [0, 0, 0, 0];
    raw.forEach((_, i) => {
      if (!chosen(i)) return;
      for (let c = 0; c < 4; c++) {
        seeds[i * 4 + c] = c < 3 ? rgb[i * 3 + c] : 1;
        if (region[i] >= 0.5) overall[c] += seeds[i * 4 + c];
      }
    });
    return blur(seeds, 4, width, height, reach * scale).map((v, k) => v + (1e-3 * overall[k % 4]) / overall[3]);
  };
  const luma = (i) => 0.3 * rgb[i * 3] + 0.6 * rgb[i * 3 + 1] + 0.1 * rgb[i * 3 + 2];
  const core = (i) => inside[i] > 2 * scale;
  const objects = [average((i) => core(i) && luma(i) < 70, 2.6), average(core, 2)];
  const backdrop = average((i) => raw[i] < 0.01, 4);
  const colour = (field, i) => [0, 1, 2].map((c) => field[i * 4 + c] / field[i * 4 + 3]);
  raw.forEach((_, i) => {
    if (region[i] < 0.5 || inside[i] > 2.4 * scale) return;
    const back = colour(backdrop, i);
    const seen = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    let best = null;
    for (const field of objects) {
      const own = colour(field, i);
      const span = own.map((v, c) => v - back[c]);
      const mix = clamp(span.reduce((sum, v, c) => sum + (seen[c] - back[c]) * v, 0) / span.reduce((sum, v) => sum + v * v, 1));
      const error = seen.reduce((sum, v, c) => sum + (v - back[c] - span[c] * mix) ** 2, 0);
      if (!best || error < best.error) best = { own, mix, error };
    }
    if (!best) return;
    const deep = smooth(1.6 * scale, 2.4 * scale, inside[i]);
    alpha[i] = deep + (1 - deep) * smooth(0.12, 0.8, best.mix);
    for (let c = 0; c < 3; c++) {
      const lifted = clamp(back[c] + (seen[c] - back[c]) / Math.max(best.mix, 0.2), 0, 255);
      rgb[i * 3 + c] += (best.own[c] + (lifted - best.own[c]) * best.mix - seen[c]) * (1 - deep);
    }
  });
};

// GIMP-style colour-to-alpha: the least opaque layer that reproduces the picture over `base`.
const colourToAlpha = (rgb, base, alpha) => {
  for (let i = 0; i < alpha.length; i++) {
    let a = 0;
    for (let c = 0; c < 3; c++) {
      const v = rgb[i * 3 + c];
      a = Math.max(a, v > base[c] ? (v - base[c]) / (255 - base[c]) : (base[c] - v) / base[c]);
    }
    alpha[i] = a;
    if (a > 0) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = clamp((rgb[i * 3 + c] - base[c]) / a + base[c], 0, 255);
  }
};

const applySmear = async (job, image) => {
  for (const [shape, column] of job.smear ?? []) {
    const mask = await paint({ ...job, scale: 1 }, shape, image.width, image.height);
    const source = Uint8Array.from(image.data);
    each(image.width, image.height, (x, y, i) => {
      if (mask[i] < 0.02) return;
      const from = (y * image.width + column - job.box[0]) * 3;
      for (let c = 0; c < 3; c++) image.data[i * 3 + c] = source[from + c];
    });
  }
};

const pixels = (data, width, height, channels) => sharp(data, { raw: { width, height, channels } });
const enlarge = (image, scale) => pixels(image.data, image.width, image.height, 3).resize({ width: image.width * scale, kernel: 'mitchell' });
const crisp = (picture, scale) => picture.sharpen({ sigma: 0.4 * scale, m1: 0.4, m2: 1.4 });

const buildLogo = async (job, image, file) => {
  // Lift the card's near-white to white, cut to the logo and frame it evenly.
  const lifted = await crisp(enlarge(image, job.scale), job.scale).linear(255 / 249, 0).png().toBuffer();
  const margin = 2 * job.scale;
  const logo = await sharp(lifted).trim({ background: '#fff', threshold: 24 }).toBuffer();
  await sharp(logo)
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background: '#fff' })
    .webp({ quality: 90, smartSubsample: true, effort: 6 })
    .toFile(file);
};

const build = async (job) => {
  const file = path.join(outDir, `${job.out}.webp`);
  mkdirSync(path.dirname(file), { recursive: true });
  const image = await crop(sharp, job);
  await applySmear(job, image);
  if (job.mode === 'logo') return buildLogo(job, image, file);

  const { scale, flush = '' } = job;
  const { data, info } = await enlarge(image, scale).raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let rgb = Uint8Array.from(data);
  let alpha = new Float32Array(width * height);

  if (job.mode === 'glow') colourToAlpha(rgb, job.base, alpha);
  const neural = job.mode === 'ai' && (await neuralAlpha(job, width, height));
  if (neural) alpha = levels(neural, job.edge ?? [0.62, 0.98]);
  if (job.badge) {
    const [x0, y0, x1, y1, r] = job.badge;
    job.solid = `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
  }
  const solid = job.solid && (await paint(job, job.solid, width, height));
  const drop = job.drop && (await paint(job, job.drop, width, height));
  const repair = job.repair && (await paint(job, job.repair, width, height));
  if (solid) alpha = alpha.map((a, i) => Math.max(a, solid[i]));
  if (neural) alpha = closeGaps(alpha, width, height, job.fill);
  const px = (x) => job.box[0] + (x + 0.5) / scale;
  const py = (y) => job.box[1] + (y + 0.5) / scale;
  each(width, height, (x, y, i) => {
    if (drop) alpha[i] *= 1 - drop[i];
    if (job.shelf) alpha[i] = Math.max(alpha[i], smooth(...job.shelf, px(x)));
  });
  if (job.mode !== 'glow') {
    const untouched = Uint8Array.from(rgb);
    cleanRim(rgb, alpha, repair, width, height, scale, job.rim ?? 1.3);
    if (job.hair) {
      const region = await paint(job, job.hair, width, height);
      region.forEach((r, i) => r >= 0.5 && rgb.set(untouched.subarray(i * 3, i * 3 + 3), i * 3));
      solveHair(rgb, alpha, neural, region, width, height, scale);
    }
    // Sharpen after the rim is clean, so backdrop colour is not amplified along the outline.
    rgb = await crisp(pixels(rgb, width, height, 3), scale).raw().toBuffer();
  }
  each(width, height, (x, y, i) => {
    if (job.fadeX) alpha[i] *= smooth(...job.fadeX, px(x));
    if (job.fadeY) alpha[i] *= smooth(...job.fadeY, py(y));
    if (job.fadeBottom) alpha[i] *= 1 - smooth(...job.fadeBottom, py(y));
  });

  const margin = Math.round(scale * 0.7);
  let [l, t, r, b] = [width, height, 0, 0];
  each(width, height, (x, y, i) => {
    if (alpha[i] < 0.06) return;
    (l = Math.min(l, x)), (r = Math.max(r, x)), (t = Math.min(t, y)), (b = Math.max(b, y));
  });
  l = Math.max(0, l - margin);
  t = flush.includes('top') ? 0 : Math.max(0, t - margin);
  r = flush.includes('right') ? width : Math.min(width, r + 1 + margin);
  b = flush.includes('bottom') ? height : Math.min(height, b + 1 + margin);

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < alpha.length; i++) {
    rgba.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
    rgba[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  await pixels(rgba, width, height, 4)
    .extract({ left: l, top: t, width: r - l, height: b - t })
    .webp({ quality: 88, alphaQuality: 95, smartSubsample: true, effort: 6 })
    .toFile(file);
};

const filters = process.argv.slice(2);
await Promise.all(jobs.filter((j) => !filters.length || filters.some((f) => j.out.includes(f))).map(build));

const manifest = {};
for (const name of globSync('**/*.{webp,svg,png,jpg,ico}', { cwd: outDir }).map((f) => f.replaceAll('\\', '/')).sort()) {
  if (name.endsWith('.ico')) continue;
  const { width, height } = await sharp(path.join(outDir, name)).metadata();
  manifest[name] = { w: width, h: height };
}
writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(Object.keys(manifest).length, 'images in manifest.json');
