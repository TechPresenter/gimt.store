/**
 * Small studio renderer: rasterises meshes from geom.mjs into a G-buffer, lights them with
 * a soft key light and a sky dome (both sampled with shadow maps) and drops them on a white floor.
 */
import sharp from 'sharp';
import { bounds, rest } from './geom.mjs';
import { rgb, toLinear, toSrgb } from './color.mjs';

const { min, max, sin, cos, hypot, sqrt, floor, ceil, abs, PI } = Math;
const SS = 2;
const TO_LIN = Float32Array.from({ length: 256 }, (_, v) => toLinear(v / 255));
const TO_SRGB = Uint8Array.from({ length: 4097 }, (_, v) => Math.round(255 * toSrgb(v / 4096)));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const smooth = (a, b, v) => {
  const t = min(1, max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const KEY = unit([-0.5, 0.74, 0.62]), RIM = unit([0.75, 0.35, -0.55]);
const DOME = Array.from({ length: 44 }, (_, k) => {
  const y = 0.06 + (0.92 * (k + 0.5)) / 44, r = sqrt(1 - y * y), g = k * 2.39996;
  return { d: [r * cos(g), y, r * sin(g)], key: 0 };
});
const KEYS = Array.from({ length: 24 }, (_, k) => {
  const r = 0.17 * sqrt((k + 0.5) / 24), g = k * 2.39996, u = unit(cross(KEY, [0, 1, 0])), v = cross(u, KEY);
  return { d: unit([0, 1, 2].map((q) => KEY[q] + u[q] * r * cos(g) + v[q] * r * sin(g))), key: 1 };
});

async function loadTexture({ svg, w, h }) {
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mips = [{ data, w, h }];
  while (min(mips.at(-1).w, mips.at(-1).h) > 8) {
    const a = mips.at(-1), nw = a.w >> 1, nh = a.h >> 1, out = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        const p = (y * 2 * a.w + x * 2) * 4, q = p + a.w * 4, o = (y * nw + x) * 4;
        for (let c = 0; c < 4; c++) out[o + c] = (a.data[p + c] + a.data[p + 4 + c] + a.data[q + c] + a.data[q + 4 + c] + 2) >> 2;
      }
    mips.push({ data: out, w: nw, h: nh });
  }
  return mips;
}

/** Studio reflections in camera-yaw space: bright sky, darker horizon, a big softbox and a strip light. */
function studio(x, y, z, rough) {
  const blur = 0.05 + rough * 0.7;
  let v = 0.32 + 0.5 * smooth(-0.05 - blur, 0.45 + blur, y) + 0.3 * smooth(0.05 - blur, -0.5, y);
  const f = x * -0.52 + y * 0.56 + z * 0.645;
  if (f > 0.05) {
    const a = abs((x * 0.78 + z * 0.626) / f), b = abs((x * 0.35 + y * 0.83 - z * 0.436) / f);
    v += (3.4 / (1 + rough * 5)) * smooth(0.05, 0.35, f) * smooth(0.42 + blur, 0.42 - blur, a) * smooth(0.5 + blur, 0.5 - blur, b);
  }
  if (x > 0.2) v += (1.3 / (1 + rough * 5)) * smooth(0.2, 0.6, x) * smooth(0.16 + blur, 0.16 - blur, abs(z / x - 0.25)) * smooth(-0.5, 0.1, y);
  return v;
}

const hash = (x, y, z) => {
  const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - floor(s);
};
/** Albedo multiplier that gives each surface family its grain. */
function grain(kind, x, y, z) {
  if (kind === 'cloth') return 0.93 + 0.07 * (sin(x * 21) * sin((y + z) * 21)) + 0.05 * (hash(floor(x * 9), floor(y * 9), floor(z * 9)) - 0.5);
  if (kind === 'wood') return 0.93 + 0.07 * sin(y * 5 + 2.2 * sin(x * 0.35 + z * 0.4) + 1.3 * sin(x * 0.9 + y)) + 0.05 * (hash(floor(x * 1.2), floor(y * 26), floor(z * 26)) - 0.5);
  return 1;
}

const lit = new Float32Array(3);
function shade(n, v, r, g, b, m, sky, key, view) {
  const { right, fwd } = view;
  const cx = n[0] * right[0] + n[2] * right[2], cy = n[1], cz = n[0] * fwd[0] + n[2] * fwd[2];
  const ndv = max(0.02, n[0] * v[0] + n[1] * v[1] + n[2] * v[2]);
  const wrap = m.soft;
  const kd = max(0, (cx * KEY[0] + cy * KEY[1] + cz * KEY[2] + wrap) / (1 + wrap)) * key;
  const amb = (0.47 + 0.2 * cy) * (0.18 + 0.82 * sky) + 0.17 * ndv * (0.45 + 0.55 * sky);
  const rim = max(0, cx * RIM[0] + cy * RIM[1] + cz * RIM[2]) * (1 - ndv) ** 2 * 0.6 * sky;
  const e = amb + kd * 0.66 + rim + m.glow;
  const rx = 2 * ndv * n[0] - v[0], ry = 2 * ndv * n[1] - v[1], rz = 2 * ndv * n[2] - v[2];
  const env = studio(rx * right[0] + rz * right[2], ry, rx * fwd[0] + rz * fwd[2], m.rough);
  const fres = (1 - ndv) ** 5 * (1 - m.rough * 0.85), occ = 0.35 + 0.65 * sky * (0.5 + 0.5 * key);
  if (m.metal) {
    const s = env * occ * 1.05, w = fres * 0.6;
    lit[0] = (r + (1 - r) * w) * s + r * kd * 0.18;
    lit[1] = (g + (1 - g) * w) * s + g * kd * 0.18;
    lit[2] = (b + (1 - b) * w) * s + b * kd * 0.18;
    return;
  }
  const s = (m.f0 + (1 - m.f0) * fres * 0.55) * max(0, env - 0.25) * occ * m.gloss + m.sheen * (1 - ndv) ** 3 * sky;
  lit[0] = r * e + s;
  lit[1] = g * e + s;
  lit[2] = b * e + s;
}

const tone = (v) => (v < 0.62 ? v : 0.62 + 0.38 * (1 - Math.exp((0.62 - v) / 0.38)));

const pool = {};
const buffer = (name, Type, n) => {
  if (pool[name]?.length !== n) pool[name] = new Type(n);
  return pool[name].fill(0);
};

function orbit({ az = 25, el = 16, roll = 0 }) {
  const [a, e, o] = [az, el, roll].map((d) => (d * PI) / 180);
  const D = [sin(a) * cos(e), sin(e), cos(a) * cos(e)], r0 = [cos(a), 0, -sin(a)], u0 = cross(D, r0);
  return {
    D,
    R: r0.map((v, k) => v * cos(o) + u0[k] * sin(o)),
    U: u0.map((v, k) => v * cos(o) - r0[k] * sin(o)),
    right: r0,
    fwd: [sin(a), 0, cos(a)],
  };
}

const finish = (m) => ({ rough: 0.5, metal: 0, f0: 0.04, gloss: 1, sheen: 0, soft: 0.12, glow: 0, alpha: 1, kind: '', ...m });

/**
 * Smooths stair-steps along edges (a directional blur in the style of FXAA) before the final downscale;
 * two samples per pixel alone leave long, nearly vertical book edges visibly jagged.
 */
function smoothEdges(src, S) {
  const out = Buffer.from(src), luma = (o) => src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114;
  const tap = (x, y, c) => {
    const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, o = (iy * S + ix) * 3 + c, d = S * 3;
    return (src[o] * (1 - fx) + src[o + 3] * fx) * (1 - fy) + (src[o + d] * (1 - fx) + src[o + d + 3] * fx) * fy;
  };
  const A = [0, 0, 0], B = [0, 0, 0], reach = 9, edge = reach + 2;
  for (let y = edge; y < S - edge; y++)
    for (let x = edge; x < S - edge; x++) {
      const o = (y * S + x) * 3, d = S * 3, m = luma(o), nw = luma(o - d - 3), ne = luma(o - d + 3), sw = luma(o + d - 3), se = luma(o + d + 3);
      const lo = min(m, nw, ne, sw, se), hi = max(m, nw, ne, sw, se);
      if (hi - lo < 14) continue;
      const dx = sw + se - nw - ne, dy = nw + sw - ne - se, k = 1 / (min(abs(dx), abs(dy)) + max(2, (nw + ne + sw + se) / 32));
      const ux = max(-reach, min(reach, dx * k)), uy = max(-reach, min(reach, dy * k));
      for (let c = 0; c < 3; c++) {
        A[c] = 0.5 * (tap(x - ux / 6, y - uy / 6, c) + tap(x + ux / 6, y + uy / 6, c));
        B[c] = 0.5 * A[c] + 0.25 * (tap(x - ux / 2, y - uy / 2, c) + tap(x + ux / 2, y + uy / 2, c));
      }
      const l = B[0] * 0.299 + B[1] * 0.587 + B[2] * 0.114, q = l < lo || l > hi ? A : B;
      out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2];
    }
  return out;
}

export async function render(scene, view = {}, size = 800) {
  const S = size * SS, H = S >> 1;
  const parts = rest(scene).filter((q) => q.i.length);
  const mats = [...new Set(parts.map((q) => q.m))];
  const looks = await Promise.all(mats.map(async (m) => ({ ...finish(m), base: rgb(m.c), mips: m.tex && (await loadTexture(m.tex)) })));

  const cam = orbit(view), { D, R, U } = cam, { lo, hi } = bounds(parts);
  const C = lo.map((v, k) => (v + hi[k]) / 2), radius = hypot(...hi.map((v, k) => v - C[k]));
  const dist = radius * (view.dist ?? 6.5), E = C.map((v, k) => v + D[k] * dist);

  const count = parts.reduce((s, q) => s + q.p.length / 3, 0);
  const P = new Float32Array(count * 3), P0 = new Float32Array(count * 3), X = new Float32Array(count), Y = new Float32Array(count), W = new Float32Array(count);
  let k = 0, box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const q of parts) {
    q.first = k;
    for (let j = 0; j < q.p.length; j += 3, k++) {
      const v = [q.p[j] - C[0], q.p[j + 1] - C[1], q.p[j + 2] - C[2]], zd = dist - dot(v, D);
      P[k * 3] = q.p[j]; P[k * 3 + 1] = q.p[j + 1]; P[k * 3 + 2] = q.p[j + 2];
      X[k] = dot(v, R) / zd; Y[k] = dot(v, U) / zd; W[k] = 1 / zd;
      box = [min(box[0], X[k]), max(box[1], X[k]), min(box[2], Y[k]), max(box[3], Y[k])];
    }
  }
  const [fw, fh] = [view.w ?? 0.82, view.h ?? 0.82];
  const F = min((fw * S) / (box[1] - box[0]), (fh * S) / (box[3] - box[2]));
  const ox = S / 2 - (F * (box[0] + box[1])) / 2, oy = S * (view.cy ?? 0.495) + (F * (box[2] + box[3])) / 2;
  for (let j = 0; j < count; j++) { X[j] = ox + X[j] * F; Y[j] = oy - Y[j] * F; }

  const depth = buffer('depth', Float32Array, S * S), nrm = buffer('nrm', Int16Array, S * S * 3);
  const col = buffer('col', Uint8Array, S * S * 3), mat = buffer('mat', Uint8Array, S * S);

  const ray = (px, py) => {
    const a = (px - ox) / F, b = (oy - py) / F;
    return [a * R[0] + b * U[0] - D[0], a * R[1] + b * U[1] - D[1], a * R[2] + b * U[2] - D[2]];
  };

  function raster(q, id, plot) {
    const { t, n, i, first } = q, look = looks[id], mips = look.mips, [br, bg, bb] = look.base;
    for (let f = 0; f < i.length; f += 3) {
      const a = i[f], b = i[f + 1], c = i[f + 2], A = a + first, B = b + first, G = c + first;
      const area = (X[B] - X[A]) * (Y[G] - Y[A]) - (Y[B] - Y[A]) * (X[G] - X[A]);
      if (abs(area) < 1e-7) continue;
      const y0 = max(0, ceil(min(Y[A], Y[B], Y[G]) - 0.5013)), y1 = min(S - 1, floor(max(Y[A], Y[B], Y[G]) - 0.5013));
      if (y0 > y1) continue;
      const e1 = [P[B * 3] - P[A * 3], P[B * 3 + 1] - P[A * 3 + 1], P[B * 3 + 2] - P[A * 3 + 2]];
      const e2 = [P[G * 3] - P[A * 3], P[G * 3 + 1] - P[A * 3 + 1], P[G * 3 + 2] - P[A * 3 + 2]];
      const g = cross(e1, e2), toCam = [E[0] - P[A * 3], E[1] - P[A * 3 + 1], E[2] - P[A * 3 + 2]];
      const avg = [0, 1, 2].map((x) => n[a * 3 + x] + n[b * 3 + x] + n[c * 3 + x]);
      const flip = dot(g, toCam) * dot(g, avg) < 0 ? -1 : 1;
      const inv = 1 / area;
      const ax = (Y[B] - Y[G]) * inv, ay = (X[G] - X[B]) * inv, bx = (Y[G] - Y[A]) * inv, by = (X[A] - X[G]) * inv;
      let mip = null;
      if (mips) {
        const tw = mips[0].w * mips[0].h * abs((t[b * 2] - t[a * 2]) * (t[c * 2 + 1] - t[a * 2 + 1]) - (t[b * 2 + 1] - t[a * 2 + 1]) * (t[c * 2] - t[a * 2]));
        mip = mips[max(0, min(mips.length - 1, Math.round(0.5 * Math.log2(tw / abs(area) || 1) - 0.25)))];
      }
      for (let y = y0; y <= y1; y++) {
        const cy = y + 0.5013;
        let s0 = max(0, ceil(min(X[A], X[B], X[G]) - 0.5017)), s1 = min(S - 1, floor(max(X[A], X[B], X[G]) - 0.5017));
        const wa0 = ax * (0.5017 - X[G]) + ay * (cy - Y[G]), wb0 = bx * (0.5017 - X[G]) + by * (cy - Y[G]);
        const wc0 = 1 - wa0 - wb0, cx = -ax - bx;
        for (const [o, d] of [[wa0, ax], [wb0, bx], [wc0, cx]]) {
          if (d > 1e-12) s0 = max(s0, ceil(-o / d));
          else if (d < -1e-12) s1 = min(s1, floor(-o / d));
          else if (o < 0) s1 = -1;
        }
        for (let x = s0; x <= s1; x++) {
          let wa = wa0 + ax * x, wb = wb0 + bx * x, wc = 1 - wa - wb;
          const w = wa * W[A] + wb * W[B] + wc * W[G], o = y * S + x;
          if (w <= depth[o]) continue;
          wa *= W[A] / w; wb *= W[B] / w; wc *= W[G] / w;
          let cr = br, cg = bg, cb = bb;
          if (mip) {
            const { data, w: mw, h: mh } = mip;
            const tu = min(mw - 1.001, max(0, (wa * t[a * 2] + wb * t[b * 2] + wc * t[c * 2]) * mw - 0.5));
            const tv = min(mh - 1.001, max(0, (wa * t[a * 2 + 1] + wb * t[b * 2 + 1] + wc * t[c * 2 + 1]) * mh - 0.5));
            const iu = tu | 0, iv = tv | 0, fu = tu - iu, fv = tv - iv, p = (iv * mw + iu) * 4, r = p + mw * 4;
            const k0 = (1 - fu) * (1 - fv), k1 = fu * (1 - fv), k2 = (1 - fu) * fv, k3 = fu * fv;
            const al = (data[p + 3] * k0 + data[p + 7] * k1 + data[r + 3] * k2 + data[r + 7] * k3) / 255;
            if (look.cut && al < 0.5) continue;
            const cover = look.cut ? 1 : al;
            cr += (data[p] * k0 + data[p + 4] * k1 + data[r] * k2 + data[r + 4] * k3 - cr) * cover;
            cg += (data[p + 1] * k0 + data[p + 5] * k1 + data[r + 1] * k2 + data[r + 5] * k3 - cg) * cover;
            cb += (data[p + 2] * k0 + data[p + 6] * k1 + data[r + 2] * k2 + data[r + 6] * k3 - cb) * cover;
          }
          let nx = (wa * n[a * 3] + wb * n[b * 3] + wc * n[c * 3]) * flip;
          let ny = (wa * n[a * 3 + 1] + wb * n[b * 3 + 1] + wc * n[c * 3 + 1]) * flip;
          let nz = (wa * n[a * 3 + 2] + wb * n[b * 3 + 2] + wc * n[c * 3 + 2]) * flip;
          const l = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
          nx *= l; ny *= l; nz *= l;
          if (plot) { plot(o, x, y, w, nx, ny, nz, cr, cg, cb, look); continue; }
          depth[o] = w;
          nrm[o * 3] = nx * 32767; nrm[o * 3 + 1] = ny * 32767; nrm[o * 3 + 2] = nz * 32767;
          col[o * 3] = cr + 0.5; col[o * 3 + 1] = cg + 0.5; col[o * 3 + 2] = cb + 0.5;
          mat[o] = id + 1;
        }
      }
    }
  }
  const ids = new Map(mats.map((m, j) => [m, j]));
  const solid = parts.filter((q) => looks[ids.get(q.m)].alpha >= 1), clear = parts.filter((q) => !solid.includes(q));
  for (const q of solid) raster(q, ids.get(q.m));

  // Visibility is gathered at half resolution for surfaces and on a coarse grid for the floor.
  const cell = buffer('cell', Int32Array, H * H), at3 = [], GRID = 200;
  let live = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < H; x++) {
      const p = (y * S + x) * 2 , hit = [p, p + S + 1, p + 1, p + S].find((o) => depth[o] > 0);
      if (hit !== undefined) { cell[y * H + x] = ++live; at3.push(hit); }
    }
  const total = live + GRID * GRID;
  const pos = buffer('pos', Float32Array, total * 3), dir = buffer('dir', Float32Array, total * 3);
  at3.forEach((o, j) => {
    const d = ray((o % S) + 0.5, floor(o / S) + 0.5), z = 1 / depth[o];
    for (let q = 0; q < 3; q++) { pos[j * 3 + q] = E[q] + d[q] * z; dir[j * 3 + q] = nrm[o * 3 + q] / 32767; }
  });
  const floorAt = (px, py) => {
    const d = ray(px, py), t = d[1] < -1e-4 ? min(-E[1] / d[1], dist * 6) : dist * 6;
    return [E[0] + d[0] * t, 0, E[2] + d[2] * t];
  };
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      const j = live + y * GRID + x, p = floorAt((x * S) / (GRID - 1), (y * S) / (GRID - 1));
      pos.set(p, j * 3); dir[j * 3 + 1] = 1;
    }

  const RES = 320, map = buffer('map', Float32Array, RES * RES), span = (RES / 2 - 2) / radius, bias = 1.6 / span;
  const [sky, key, sum] = ['sky', 'key', 'sum'].map((s) => buffer(s, Float32Array, total));
  const U2 = new Float32Array(count), V2 = new Float32Array(count), Z2 = new Float32Array(count);
  // Points are nudged off their surface and centred once, so the per-light loops stay cheap.
  const probe = buffer('probe', Float32Array, total * 3);
  for (let j = 0; j < total * 3; j++) probe[j] = pos[j] + dir[j] * bias - C[j % 3];
  for (let j = 0; j < count * 3; j++) P0[j] = P[j] - C[j % 3];
  [...DOME, ...KEYS].forEach((light, li) => {
    const l = [0, 1, 2].map((q) => cam.right[q] * light.d[0] + (q === 1 ? light.d[1] : 0) + cam.fwd[q] * light.d[2]);
    const a = unit(cross(abs(l[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], l)), b = cross(l, a);
    const [l0, l1, l2] = l, [a0, a1, a2] = a.map((v) => v * span), [b0, b1, b2] = b.map((v) => v * span), mid = RES / 2;
    map.fill(-1e9);
    for (let j = 0, p = 0; j < count; j++, p += 3) {
      const x = P0[p], y = P0[p + 1], z = P0[p + 2];
      U2[j] = x * a0 + y * a1 + z * a2 + mid;
      V2[j] = x * b0 + y * b1 + z * b2 + mid;
      Z2[j] = x * l0 + y * l1 + z * l2;
    }
    for (const q of parts) {
      if (looks[ids.get(q.m)].alpha < 1 && li % 3) continue;
      const { i, first } = q;
      for (let f = 0; f < i.length; f += 3) {
        const A = i[f] + first, B = i[f + 1] + first, G = i[f + 2] + first;
        const ua = U2[A], ub = U2[B], ug = U2[G], va = V2[A], vb = V2[B], vg = V2[G];
        const x0 = ceil(min(ua, ub, ug) - 0.5), x1 = floor(max(ua, ub, ug) - 0.5);
        const y0 = ceil(min(va, vb, vg) - 0.5), y1 = floor(max(va, vb, vg) - 0.5);
        if (x0 > x1 || y0 > y1) continue;
        const area = (ub - ua) * (vg - va) - (vb - va) * (ug - ua);
        if (abs(area) < 1e-6) continue;
        const inv = 1 / area, za = Z2[A], zb = Z2[B], zg = Z2[G];
        const ax = (vb - vg) * inv, ay = (ug - ub) * inv, bx = (vg - va) * inv, by = (ua - ug) * inv;
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - ug, dy = y + 0.5 - vg, wa = ax * dx + ay * dy, wb = bx * dx + by * dy;
            if (wa < 0 || wb < 0 || wa + wb > 1) continue;
            const z = wa * za + wb * zb + (1 - wa - wb) * zg, o = y * RES + x;
            if (z > map[o]) map[o] = z;
          }
      }
    }
    const share = 1 / KEYS.length, slack = bias * 0.6;
    for (let j = 0, p = 0; j < total; j++, p += 3) {
      const c = dir[p] * l0 + dir[p + 1] * l1 + dir[p + 2] * l2;
      if (c <= 0 && !light.key) continue;
      const x = probe[p], y = probe[p + 1], z = probe[p + 2];
      const u = x * a0 + y * a1 + z * a2 + mid, v = x * b0 + y * b1 + z * b2 + mid;
      const open = u < 0 || v < 0 || u >= RES || v >= RES || map[(v | 0) * RES + (u | 0)] <= x * l0 + y * l1 + z * l2 + slack;
      if (light.key) { if (open) key[j] += share; }
      else { if (open) sky[j] += c; sum[j] += c; }
    }
  });
  for (let j = 0; j < total; j++) sky[j] = sum[j] > 0 ? sky[j] / sum[j] : 0.35;

  const near = (i, j) => {
    const d = dir[i * 3] * dir[j * 3] + dir[i * 3 + 1] * dir[j * 3 + 1] + dir[i * 3 + 2] * dir[j * 3 + 2];
    if (d < 0.8) return 0;
    const gap = abs((pos[i * 3] - pos[j * 3]) * dir[i * 3] + (pos[i * 3 + 1] - pos[j * 3 + 1]) * dir[i * 3 + 1] + (pos[i * 3 + 2] - pos[j * 3 + 2]) * dir[i * 3 + 2]);
    return gap < radius * 0.012 ? d : 0;
  };
  const [sky2, key2] = ['sky2', 'key2'].map((s) => buffer(s, Float32Array, live));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < H; x++) {
      const i = cell[y * H + x] - 1;
      if (i < 0) continue;
      let a = 0, b = 0, w = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = (cell[(y + dy) * H + x + dx] || 0) - 1, g = j < 0 ? 0 : near(i, j);
          if (g) { a += sky[j] * g; b += key[j] * g; w += g; }
        }
      sky2[i] = w ? a / w : sky[i]; key2[i] = w ? b / w : key[i];
    }
  const soften = (src) => {
    const out = new Float32Array(GRID * GRID);
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        let a = 0, w = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const u = x + dx, v = y + dy;
            if (u >= 0 && v >= 0 && u < GRID && v < GRID) { a += src[live + v * GRID + u]; w++; }
          }
        out[y * GRID + x] = a / w;
      }
    return out;
  };
  const floorSky = soften(sky), floorKey = soften(key);

  const hdr = buffer('hdr', Float32Array, S * S * 3);
  const n = [0, 0, 0], v = [0, 0, 0];
  const viewDir = (x, y) => {
    const d = ray(x + 0.5, y + 0.5), l = 1 / hypot(d[0], d[1], d[2]);
    v[0] = -d[0] * l; v[1] = -d[1] * l; v[2] = -d[2] * l;
    return d;
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const o = y * S + x;
      if (!mat[o]) {
        const gx = min(GRID - 1.001, (x / S) * (GRID - 1)), gy = min(GRID - 1.001, (y / S) * (GRID - 1));
        const ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, p = iy * GRID + ix;
        const lerp = (s) => (s[p] * (1 - fx) + s[p + 1] * fx) * (1 - fy) + (s[p + GRID] * (1 - fx) + s[p + GRID + 1] * fx) * fy;
        // The faint tail of the shadow goes to pure white: WebP would turn it into visible flat patches.
        const cast = min(0.8, (1 - lerp(floorKey)) * 0.26 + (1 - lerp(floorSky)) ** 1.1 * 0.72) * smooth(0, 0.12, min(x, y, S - 1 - x, S - 1 - y) / S);
        const dark = cast * smooth(0.01, 0.1, cast);
        hdr[o * 3] = 1 - dark * 0.98; hdr[o * 3 + 1] = 1 - dark * 0.95; hdr[o * 3 + 2] = 1 - dark * 0.84;
        continue;
      }
      const m = looks[mat[o] - 1], d = viewDir(x, y);
      n[0] = nrm[o * 3] / 32767; n[1] = nrm[o * 3 + 1] / 32767; n[2] = nrm[o * 3 + 2] / 32767;
      let gs = 1;
      if (m.kind) {
        const z = 1 / depth[o], q = 30 / radius;
        gs = grain(m.kind, (E[0] + d[0] * z) * q, (E[1] + d[1] * z) * q, (E[2] + d[2] * z) * q);
      }
      const c = min(H * H - 1, (y >> 1) * H + (x >> 1)), i = cell[c] - 1;
      let a = 0, b = 0, w = 0;
      for (const j of [i, cell[c + (x & 1 ? 1 : -1)] - 1, cell[c + (y & 1 ? H : -H)] - 1]) {
        if (!(j >= 0)) continue;
        const g = max(0.001, n[0] * dir[j * 3] + n[1] * dir[j * 3 + 1] + n[2] * dir[j * 3 + 2]) ** 4;
        a += sky2[j] * g; b += key2[j] * g; w += g;
      }
      shade(n, v, TO_LIN[col[o * 3]] * gs, TO_LIN[col[o * 3 + 1]] * gs, TO_LIN[col[o * 3 + 2]] * gs, m, w ? a / w : 1, w ? b / w : 1, cam);
      hdr[o * 3] = tone(lit[0]); hdr[o * 3 + 1] = tone(lit[1]); hdr[o * 3 + 2] = tone(lit[2]);
    }

  const far = (q) => q.p.reduce((s, c, j) => s + c * D[j % 3], 0) / q.p.length;
  for (const q of clear.map((c) => [far(c), c]).sort((a, b) => a[0] - b[0]).map((c) => c[1]))
    raster(q, ids.get(q.m), (o, x, y, w, nx, ny, nz, r, g, b, m) => {
      viewDir(x, y);
      n[0] = nx; n[1] = ny; n[2] = nz;
      shade(n, v, TO_LIN[r | 0], TO_LIN[g | 0], TO_LIN[b | 0], m, 1, 1, cam);
      const ndv = max(0, nx * v[0] + ny * v[1] + nz * v[2]), a = m.alpha + (1 - m.alpha) * (1 - ndv) ** 2.5 * 0.7;
      for (let c = 0; c < 3; c++) hdr[o * 3 + c] = min(1, hdr[o * 3 + c] * (1 - a) + lit[c] * a);
    });

  const out = Buffer.allocUnsafe(S * S * 3);
  for (let j = 0; j < out.length; j++) out[j] = TO_SRGB[(min(1, max(0, hdr[j])) * 4096) | 0];
  return sharp(smoothEdges(out, S), { raw: { width: S, height: S, channels: 3 } }).resize(size, size, { kernel: 'lanczos3' }).sharpen({ sigma: 0.5, m1: 0.1, m2: 0.3 });
}
