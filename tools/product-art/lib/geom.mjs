/**
 * Mesh primitives. Units are centimetres, y is up and +z faces the camera.
 * A part is { p: positions, n: normals, t: uvs, i: indices, m: material }; every
 * function returns an array of parts so that shapes can be nested freely.
 */
const { PI, sin, cos, tan, hypot, sqrt, min, max, abs } = Math;
const RAD = PI / 180;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = hypot(...a) || 1;
  return a.map((v) => v / l);
};

class Builder {
  constructor(m) {
    Object.assign(this, { p: [], n: [], t: [], i: [], m });
  }
  vert(p, n, u = 0, v = 0) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.t.push(u, v);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) {
    this.i.push(a, b, c, a, c, d);
  }
  done() {
    const { p, n, t, i, m } = this;
    return [{ p, n, t, i, m }];
  }
}

/** Moves parts: scale, then rotate about z, x, y (degrees), then translate. */
export function at(parts, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  const [cx, nx] = [cos(rx * RAD), sin(rx * RAD)];
  const [cy, ny] = [cos(ry * RAD), sin(ry * RAD)];
  const [cz, nz] = [cos(rz * RAD), sin(rz * RAD)];
  const rot = (a, b, c) => {
    const x1 = a * cz - b * nz, y1 = a * nz + b * cz;
    const y2 = y1 * cx - c * nx, z2 = y1 * nx + c * cx;
    return [x1 * cy + z2 * ny, y2, z2 * cy - x1 * ny];
  };
  return parts.flat(9).map((q) => {
    const p = new Array(q.p.length), n = new Array(q.n.length);
    for (let k = 0; k < p.length; k += 3) {
      const a = rot(q.p[k] * sx, q.p[k + 1] * sy, q.p[k + 2] * sz);
      const b = unit(rot(q.n[k] / sx, q.n[k + 1] / sy, q.n[k + 2] / sz));
      p[k] = a[0] + x; p[k + 1] = a[1] + y; p[k + 2] = a[2] + z;
      n[k] = b[0]; n[k + 1] = b[1]; n[k + 2] = b[2];
    }
    return { ...q, p, n };
  });
}

export function bounds(parts) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of parts.flat(9))
    for (let k = 0; k < q.p.length; k++) {
      lo[k % 3] = min(lo[k % 3], q.p[k]);
      hi[k % 3] = max(hi[k % 3], q.p[k]);
    }
  return { lo, hi };
}
/** Lifts or lowers parts so that they rest on height y. */
export const rest = (parts, y = 0) => at(parts, { y: y - bounds(parts).lo[1] });

/** Rounds the corners of a polyline; a point is [x, y, radius?]. */
export function fillet(points, closed = false, seg = 6) {
  const out = [], n = points.length;
  points.forEach((q, k) => {
    const r = q[2] ?? 0;
    if (!r || (!closed && (k === 0 || k === n - 1))) return out.push([q[0], q[1]]);
    const a = points[(k + n - 1) % n], b = points[(k + 1) % n];
    const da = hypot(a[0] - q[0], a[1] - q[1]), db = hypot(b[0] - q[0], b[1] - q[1]);
    const ua = [(a[0] - q[0]) / da, (a[1] - q[1]) / da], ub = [(b[0] - q[0]) / db, (b[1] - q[1]) / db];
    const half = Math.acos(max(-1, min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
    if (half > PI / 2 - 0.02) return out.push([q[0], q[1]]);
    const cut = min(r / tan(half), da * 0.499, db * 0.499), rr = cut * tan(half);
    const mid = unit([ua[0] + ub[0], ua[1] + ub[1], 0]);
    const c = [q[0] + (mid[0] * rr) / sin(half), q[1] + (mid[1] * rr) / sin(half)];
    const s = [q[0] + ua[0] * cut - c[0], q[1] + ua[1] * cut - c[1]];
    const e = [q[0] + ub[0] * cut - c[0], q[1] + ub[1] * cut - c[1]];
    const sweep = PI - 2 * half, dir = s[0] * e[1] - s[1] * e[0] > 0 ? 1 : -1;
    const steps = max(2, Math.ceil((seg * sweep) / (PI / 2)));
    for (let j = 0; j <= steps; j++) {
      const g = (dir * sweep * j) / steps;
      out.push([c[0] + s[0] * cos(g) - s[1] * sin(g), c[1] + s[0] * sin(g) + s[1] * cos(g)]);
    }
  });
  return out;
}

export const rrect = (w, h, r = 0, seg = 8) => {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  return fillet([[-w / 2, -h / 2, a], [w / 2, -h / 2, b], [w / 2, h / 2, c], [-w / 2, h / 2, d]], true, seg);
};
export const ngon = (r, n = 64, start = 0, ry = r) =>
  Array.from({ length: n }, (_, k) => [r * cos(start * RAD + (k * 2 * PI) / n), ry * sin(start * RAD + (k * 2 * PI) / n)]);

/** Normals at both ends of every segment, shared across joints flatter than the crease angle. */
function segmentNormals(pts, closed, crease) {
  const n = closed ? pts.length : pts.length - 1;
  const flat = Array.from({ length: n }, (_, k) => {
    const a = pts[k], b = pts[(k + 1) % pts.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
  });
  const lim = cos(crease * RAD);
  const joint = (k, o) => {
    const a = flat[k], j = closed ? (o + n) % n : o;
    const b = flat[j];
    if (!b || a[0] * b[0] + a[1] * b[1] < lim) return a;
    const l = hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  return flat.map((_, k) => [joint(k, k - 1), joint(k, k + 1)]);
}

/** Revolves a [radius, y] profile about the y axis; angle 0 faces the camera and is the texture centre. */
export function lathe(profile, m, { seg = 72, a0 = -180, a1 = 180, crease = 38, flat = 1 } = {}) {
  const b = new Builder(m), nrm = segmentNormals(profile, false, crease);
  const len = [0];
  for (let k = 1; k < profile.length; k++)
    len.push(len[k - 1] + hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]));
  const total = len.at(-1) || 1;
  nrm.forEach(([na, nb], k) => {
    const rows = [[profile[k], na, len[k]], [profile[k + 1], nb, len[k + 1]]].map(([q, nn, l]) => {
      const first = b.p.length / 3;
      for (let j = 0; j <= seg; j++) {
        const g = (a0 + ((a1 - a0) * j) / seg) * RAD;
        b.vert([q[0] * sin(g), q[1], q[0] * cos(g) * flat], unit([nn[0] * sin(g), nn[1], (nn[0] * cos(g)) / flat]), j / seg, l / total);
      }
      return first;
    });
    for (let j = 0; j < seg; j++) b.quad(rows[0] + j, rows[0] + j + 1, rows[1] + j + 1, rows[1] + j);
  });
  return b.done();
}
/** Solid cylinder with rounded rims, centred on the origin. */
export const cyl = (r, h, m, { r2 = r, bevel = min(r, h) * 0.12, ...o } = {}) =>
  lathe(fillet([[0, h / 2], [r2, h / 2, bevel], [r, -h / 2, bevel], [0, -h / 2]], false, 4), m, o);
export const sphere = (r, m, o = {}) =>
  lathe(Array.from({ length: 25 }, (_, k) => [r * sin((k * PI) / 24), r * cos((k * PI) / 24)]), m, { crease: 60, ...o });

const areaOf = (q) => q.reduce((s, a, k) => {
  const b = q[(k + 1) % q.length];
  return s + a[0] * b[1] - b[0] * a[1];
}, 0) / 2;
const orient = (q, ccw) => (areaOf(q) > 0 === ccw ? q : [...q].reverse());
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cuts = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Ear clipping over [x, y, vertexIndex] points; holes are bridged into the outline first. */
function triangulate(outer, holes) {
  let poly = [...outer];
  for (const hole of holes) {
    let best = null;
    const rings = [poly, ...holes];
    hole.forEach((h, hi) => poly.forEach((q, pi) => {
      const d = hypot(h[0] - q[0], h[1] - q[1]);
      if (best && d >= best.d) return;
      if (rings.some((ring) => ring.some((a, k) => cuts(h, q, a, ring[(k + 1) % ring.length])))) return;
      best = { d, hi, pi };
    }));
    const { hi, pi } = best;
    poly = [...poly.slice(0, pi + 1), ...hole.slice(hi), ...hole.slice(0, hi + 1), ...poly.slice(pi)];
  }
  const out = [];
  while (poly.length > 3) {
    const n = poly.length;
    let cut = -1;
    for (let k = 0; k < n && cut < 0; k++) {
      const a = poly[(k + n - 1) % n], b = poly[k], c = poly[(k + 1) % n];
      if (side(a, b, c) <= 1e-12) continue;
      const blocked = poly.some((q) => q[2] !== a[2] && q[2] !== b[2] && q[2] !== c[2]
        && side(a, b, q) >= 0 && side(b, c, q) >= 0 && side(c, a, q) >= 0);
      if (!blocked) cut = k;
    }
    if (cut < 0) cut = 0;
    out.push(poly[(cut + n - 1) % n][2], poly[cut][2], poly[(cut + 1) % n][2]);
    poly.splice(cut, 1);
  }
  return [...out, ...poly.map((q) => q[2])];
}

/** Extrudes a 2D outline along z with rounded edges. `front`/`back` may be other materials (textures map to the outline's box). */
export function extrude(shape, depth, m, { bevel = 0, holes = [], front = m, back = m, seg = 4, crease = 38 } = {}) {
  const rings = [orient(shape, true), ...holes.map((h) => orient(h, false))];
  const xs = shape.map((q) => q[0]), ys = shape.map((q) => q[1]);
  const [x0, x1, y0, y1] = [min(...xs), max(...xs), min(...ys), max(...ys)];
  const uv = (x, y) => [(x - x0) / (x1 - x0), (y1 - y) / (y1 - y0)];
  const body = new Builder(m);
  const steps = bevel ? Array.from({ length: seg + 1 }, (_, k) => (k / seg) * (PI / 2)) : [PI / 2];
  const profile = [
    ...steps.map((g) => [bevel * (1 - sin(g)), depth / 2 - bevel * (1 - cos(g)), sin(g), cos(g)]),
    ...steps.toReversed().map((g) => [bevel * (1 - sin(g)), -depth / 2 + bevel * (1 - cos(g)), sin(g), -cos(g)]),
  ];
  const inset = rings.map((ring) => {
    const nrm = segmentNormals(ring, true, 180), n = ring.length;
    const own = segmentNormals(ring, true, 0);
    return (o) => ring.map((q, k) => {
      const v = nrm[k][0], c = max(0.35, v[0] * own[k][0][0] + v[1] * own[k][0][1]);
      return [q[0] - (v[0] * o) / c, q[1] - (v[1] * o) / c, (k + n) % n];
    });
  });
  rings.forEach((ring, r) => {
    const nrm = segmentNormals(ring, true, crease), n = ring.length;
    const loops = profile.map(([o, z, a, c]) => {
      const pts = inset[r](o);
      return nrm.map(([na, nb], k) => [[pts[k], na], [pts[(k + 1) % n], nb]].map(([q, v]) =>
        body.vert([q[0], q[1], z], [v[0] * a, v[1] * a, c], ...uv(q[0], q[1]))));
    });
    for (let j = 0; j + 1 < loops.length; j++)
      for (let k = 0; k < n; k++) body.quad(loops[j][k][0], loops[j][k][1], loops[j + 1][k][1], loops[j + 1][k][0]);
  });
  let base = 0;
  const caps = inset.map((f) => f(bevel).map((q) => [q[0], q[1], base++]));
  const tris = triangulate(caps[0], caps.slice(1)), flat = caps.flat();
  const cap = (z, nz, mat) => {
    const b = new Builder(mat);
    flat.forEach((q) => b.vert([q[0], q[1], z], [0, 0, nz], nz > 0 ? uv(q[0], q[1])[0] : 1 - uv(q[0], q[1])[0], uv(q[0], q[1])[1]));
    b.i = [...tris];
    return b.done();
  };
  return [...body.done(), ...cap(depth / 2, 1, front), ...cap(-depth / 2, -1, back)];
}

/** Rounded box centred on the origin. `faces` maps front/back/left/right/top/bottom to materials. */
export function box(w, h, d, r, m, faces = {}, seg = 4) {
  r = min(r, w / 2, h / 2, d / 2);
  const half = [w / 2, h / 2, d / 2];
  const grid = (e) => [
    ...Array.from({ length: seg + 1 }, (_, k) => -e + r - r * tan(((seg - k) / seg) * (PI / 4))),
    ...Array.from({ length: seg + 1 }, (_, k) => e - r + r * tan((k / seg) * (PI / 4))),
  ];
  const defs = [
    ['front', 0, 1, 2, 1, 1], ['back', 0, 1, 2, -1, -1], ['right', 2, 1, 0, 1, -1],
    ['left', 2, 1, 0, -1, 1], ['top', 0, 2, 1, 1, 1], ['bottom', 0, 2, 1, -1, 1],
  ];
  return defs.flatMap(([name, a, b, c, sgn, du]) => {
    const g = new Builder(faces[name] ?? m), us = grid(half[a]), vs = grid(half[b]);
    for (const v of vs)
      for (const u of us) {
        const q = [0, 0, 0];
        q[a] = u; q[b] = v; q[c] = sgn * half[c];
        const core = q.map((x, k) => max(-half[k] + r, min(half[k] - r, x)));
        const n = r ? unit(sub(q, core)) : unit([0, 1, 2].map((k) => (k === c ? sgn : 0)));
        const tv = v / (2 * half[b]) + 0.5;
        g.vert(core.map((x, k) => x + n[k] * r), n, (du * u) / (2 * half[a]) + 0.5, name === 'top' ? tv : 1 - tv);
      }
    const n = us.length;
    for (let j = 0; j + 1 < n; j++) for (let k = 0; k + 1 < n; k++) g.quad(j * n + k, j * n + k + 1, (j + 1) * n + k + 1, (j + 1) * n + k);
    return g.done();
  });
}

/** Smooth curve through 3D points. */
export function spline(pts, per = 10, closed = false) {
  const n = pts.length, out = [], g = (k) => (closed ? pts[(k + n) % n] : pts[max(0, min(n - 1, k))]);
  for (let k = 0; k < (closed ? n : n - 1); k++)
    for (let j = 0; j < per; j++) {
      const t = j / per, [a, b, c, d] = [g(k - 1), g(k), g(k + 1), g(k + 2)];
      out.push([0, 1, 2].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3)));
    }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Sweeps an ellipse (r wide, ry thick) along a path; `r` may be a function of 0..1. */
export function tube(path, r, m, { ry, up = [0, 1, 0.001], seg = 16, closed = false, square = false } = {}) {
  const b = new Builder(m), n = path.length, rad = typeof r === 'function' ? r : () => r;
  const tan3 = (k) => unit(sub(path[closed ? (k + 1) % n : min(n - 1, k + 1)], path[closed ? (k + n - 1) % n : max(0, k - 1)]));
  let side3 = unit(cross(tan3(0), up));
  if (hypot(...cross(tan3(0), up)) < 1e-3) side3 = unit(cross(tan3(0), [1, 0, 0]));
  const ring = (c, T, s, a, bb, tilt, v) => {
    const f = cross(s, T);
    for (let j = 0; j <= seg; j++) {
      const g = (j / seg) * 2 * PI;
      let [x, y] = [cos(g), sin(g)], [nx, ny] = [x, y];
      if (square) {
        const e = 0.35;
        [x, y] = [Math.sign(x) * abs(x) ** e, Math.sign(y) * abs(y) ** e];
        [nx, ny] = [Math.sign(nx) * abs(nx) ** (2 - e), Math.sign(ny) * abs(ny) ** (2 - e)];
      }
      const p = [0, 1, 2].map((q) => c[q] + s[q] * x * a + f[q] * y * bb);
      const out = unit([0, 1, 2].map((q) => (s[q] * nx) / a + (f[q] * ny) / bb));
      b.vert(p, out.map((q, x2) => q * sqrt(1 - tilt * tilt) + T[x2] * tilt), j / seg, v);
    }
  };
  const count = closed ? n + 1 : n;
  let rows = 0;
  const frames = [];
  for (let k = 0; k < count; k++) {
    const T = tan3(k % n), d = side3[0] * T[0] + side3[1] * T[1] + side3[2] * T[2];
    side3 = unit([0, 1, 2].map((q) => side3[q] - T[q] * d));
    frames.push([path[k % n], T, side3, rad(k / (count - 1))]);
  }
  const thick = (a) => (ry === undefined ? a : (ry * a) / rad(0.5));
  const cap = ([c, T, s, a], dir) => {
    for (let j = 0; j <= 4; j++) {
      const g = ((dir < 0 ? j : 4 - j) * PI) / 8, e = max(sin(g), 1e-3), reach = dir * min(a, thick(a)) * cos(g);
      ring(c.map((x, q) => x + T[q] * reach), T, s, a * e, thick(a) * e, dir * cos(g), dir < 0 ? 0 : 1);
      rows++;
    }
  };
  if (!closed) cap(frames[0], -1);
  frames.forEach(([c, T, s, a], k) => { ring(c, T, s, a, thick(a), 0, k / (count - 1)); rows++; });
  if (!closed) cap(frames.at(-1), 1);
  for (let j = 0; j + 1 < rows; j++)
    for (let k = 0; k < seg; k++) b.quad(j * (seg + 1) + k, j * (seg + 1) + k + 1, (j + 1) * (seg + 1) + k + 1, (j + 1) * (seg + 1) + k);
  return b.done();
}
/** Straight rod between two points. */
export const rod = (a, b, r, m, o) => tube([a, b], r, m, o);

/** Parametric surface; f(u, v) returns a point, u runs right and v runs down in texture space. */
export function patch(f, nu, nv, m) {
  const b = new Builder(m), e = 1e-3;
  for (let j = 0; j <= nv; j++)
    for (let k = 0; k <= nu; k++) {
      const u = k / nu, v = j / nv;
      const du = sub(f(min(1, u + e), v), f(max(0, u - e), v)), dv = sub(f(u, min(1, v + e)), f(u, max(0, v - e)));
      b.vert(f(u, v), unit(cross(dv, du)), u, v);
    }
  for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) b.quad(j * (nu + 1) + k, j * (nu + 1) + k + 1, (j + 1) * (nu + 1) + k + 1, (j + 1) * (nu + 1) + k);
  return b.done();
}
/** Flat rectangle facing +z, for prints and screens. */
export const sheet = (w, h, m) => patch((u, v) => [(u - 0.5) * w, (0.5 - v) * h, 0], 1, 1, m);

export const repeat = (n, f) => Array.from({ length: n }, (_, k) => f(k, n > 1 ? k / (n - 1) : 0)).flat(9);
export const polar = (r, deg) => [r * cos(deg * RAD), r * sin(deg * RAD)];
