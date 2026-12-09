// styles/paper-tear/tear-plan.js — the planner for "Paper tear" (an engraved paper chart torn away in strips to show a
// glowing charcoal map of the same place beneath). Node-safe: no THREE, no window, no DOM. Imports only kit/time.js and
// kit/noise.js. scene.config.js imports it for the camera, the framing gates and the SCORE; style.js imports it for the
// picture, so sound and picture read the same tables.
//
// Sheet space ("units"): x runs 0..W from the sheet's left edge, y runs 0..H from its bottom edge (north is up). The
// under-map (the charcoal slab) uses the same coordinates and extends beyond the sheet on every side.
//
//   makeSheet(o)                -> sheet { W, H, h0, toWorld, fromWorld }
//   makeCoast(o)                -> the invented port: land rings (natural coast roughened by seeded midpoint
//                                  displacement, straight quays and a mole) and water rings (river, lake)
//   bakeCoastField(coast, o)    -> signed distance to the coast (+ at sea) and hatch angle on a grid, shared by the
//                                  engraved chart AND the under-map (same coastline on both)
//   tearLine(o)                 -> a seeded jagged tear path y = f(x) (wander + random-walk zig-zag + fine wobble)
//   stripPlan(defs, o)          -> per strip: fold position u(t) (monotone cubic, even speed while ripping), the time
//                                  it is torn through, lift-off, and expose(x) = when the slab under x comes into view
//   makeWake(o)                 -> wake(x, y): when the under-map at a point "wakes" (just behind the tear front; never
//                                  under the paper island; a late wave outside the sheet)
//   routesPlan(defs, wake)      -> right-angle cable / pipe routes, densified, with a per-vertex switch-on time
//   squaresPlan(groups, o)      -> the cut-out "ransom note" squares table
//   monotoneCurve / solveTime / fingerprint
import { rng, clamp, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

// ------------------------------------------------------------------------------------------------ sheet
/** makeSheet({ W, H, h0 }) -> sheet (h0 = height of the paper above the slab) */
export function makeSheet({ W = 108, H = 76, h0 = 0.5 } = {}) {
  return {
    W, H, h0,
    toWorld: (x, y) => [x - W / 2, -(y - H / 2)],
    fromWorld: (X, Z) => [X + W / 2, H / 2 - Z],
  };
}

// ------------------------------------------------------------------------------------------------ schedules
/** monotoneCurve([[t, v], ...]) -> f(t): Fritsch-Carlson monotone cubic; eases in/out at the end keys; flat outside */
export function monotoneCurve(keys) {
  const n = keys.length, X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = 0; m[n - 1] = 0;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const r = a * a + b * b;
    if (r > 9) { const tau = 3 / Math.sqrt(r); m[i] = tau * a * d[i]; m[i + 1] = tau * b * d[i]; }
  }
  return (t) => {
    if (t <= X[0]) return Y[0];
    if (t >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (i < n - 2 && t > X[i + 1]) i++;
    const h = X[i + 1] - X[i], u = (t - X[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
/** time when a monotone non-decreasing f(t) first reaches v on [t0, t1] (bisection, 50 steps); Infinity if never */
export function solveTime(f, v, t0, t1) {
  if (f(t0) >= v) return t0;
  if (f(t1) < v) return Infinity;
  let a = t0, b = t1;
  for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (f(m) >= v) b = m; else a = m; }
  return b;
}

// ------------------------------------------------------------------------------------------------ geometry helpers
/** even-odd point in polygon ([[x, y], ...]) */
export function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** seeded midpoint displacement of a polyline: ctrl = [[x, y, rough?], ...]; rough = displacement / segment length */
function roughen(ctrl, { seed = 1, rough = 0.18, minSeg = 0.7, closed = false } = {}) {
  const R = rng(seed);
  let pts = ctrl.map((p) => [p[0], p[1], p[2] ?? rough]);
  for (let pass = 0; pass < 9; pass++) {
    const out = [], n = pts.length;
    let changed = false;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      out.push(a);
      if (!closed && i === n - 1) break;
      const b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > minSeg) {
        const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, rr = Math.min(a[2], b[2]);
        const o = R.range(-1, 1) * rr * L;
        out.push([(a[0] + b[0]) / 2 + nx * o, (a[1] + b[1]) / 2 + ny * o, rr]);
        changed = true;
      }
    }
    pts = out;
    if (!changed) break;
  }
  // one round of corner cutting: an engraver's line, not a fractal
  const sm = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (!closed && i === n - 1) { sm.push([a[0], a[1]]); break; }
    if (!closed && i === 0) sm.push([a[0], a[1]]);
    sm.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  return sm;
}
function ellipseCtrl(cx, cy, rx, ry, n, R, j = 0.18) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, r = 1 + R.range(-j, j);
    return [cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)];
  });
}
/** a polygon around an open centreline with half-width w(s in 0..1) */
function ribbonPoly(line, w) {
  const L = [], Rr = [], n = line.length;
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const hw = w(i / (n - 1));
    L.push([line[i][0] - (ty / l) * hw, line[i][1] + (tx / l) * hw]);
    Rr.push([line[i][0] + (ty / l) * hw, line[i][1] - (tx / l) * hw]);
  }
  return [...L, ...Rr.reverse()];
}

// ------------------------------------------------------------------------------------------------ the invented port
/**
 * makeCoast({ seed, quays }) -> { land: [{ name, pts, angle }], water: [{ name, pts }], quays: [{ x, tip, w }] }
 *   PORT ELMARA, invented: a mainland whose coast runs west to east across the sheet with a walled harbour front,
 *   four straight quays reaching south into the basin, a hooked mole on the east side, an offshore island and an
 *   islet, a river from the north into the harbour and a small lake inland. All coordinates in sheet units.
 */
export function makeCoast({ seed = 186, quays = [[34, 24.4], [46, 23.6], [58, 24.6], [70, 25.2]], quayW = 3.0, front = 34.8 } = {}) {
  const R = rng(seed);
  const nat = 0.2, wall = 0.035;
  const coastCtrl = [
    [-44, 30, nat], [-34, 28.5, nat], [-24, 31, nat], [-14, 29.5, nat], [-6, 27, nat], [1, 25, nat], [6, 23.6, nat], [9.5, 23.2, nat],
    [12.5, 24.6, nat], [15.5, 27.6, nat], [19, 30.6, nat], [22.5, 32.8, 0.1], [27, 33.8, wall], [33, 34.0, wall], [40, 34.25, wall],
    [47, 34.0, wall], [51, 33.7, wall], [56, 34.1, wall], [63, 34.35, wall], [70, 34.0, wall], [77, 34.2, wall], [83, 33.6, 0.08],
    [88, 32.6, 0.12], [92, 31.0, 0.12], [95, 30.0, nat], [99, 30.4, nat], [103, 31.6, nat], [107, 32.0, nat], [112, 30.8, nat],
    [118, 31.8, nat], [126, 33.5, nat], [134, 32.5, nat], [148, 34, nat],
  ];
  const coast = roughen(coastCtrl, { seed: seed + 1, minSeg: 0.6 });
  const mainland = [...coast, [148, 108], [-44, 108]];
  const island = roughen(ellipseCtrl(66, 9.5, 6.6, 2.8, 11, R), { seed: seed + 2, rough: 0.2, minSeg: 0.5, closed: true });
  const islet = roughen(ellipseCtrl(90.5, 13.4, 1.6, 1.05, 7, R), { seed: seed + 3, rough: 0.15, minSeg: 0.4, closed: true });
  const mole = roughen([[93.6, 31.0], [91.8, 28.4], [89.2, 26.3], [85.8, 25.0], [84.2, 25.1], [84.0, 26.3], [85.6, 26.4], [88.4, 27.6], [90.6, 29.6], [91.9, 31.5]],
    { seed: seed + 4, rough: 0.03, minSeg: 0.5, closed: true });
  const qs = quays.map(([x, tip]) => ({ x, tip, w: quayW, pts: [[x - quayW / 2, tip], [x + quayW / 2, tip], [x + quayW / 2, front], [x - quayW / 2, front]] }));
  const lake = roughen(ellipseCtrl(74, 68, 4.2, 2.4, 9, R), { seed: seed + 5, rough: 0.2, minSeg: 0.45, closed: true });
  const riverLine = roughen([[47.5, 108], [46.5, 94], [49.5, 84], [45.8, 74], [48.6, 64], [53.5, 57.5], [51.4, 49], [53, 41.5], [52, 36], [52, 31.0]],
    { seed: seed + 6, rough: 0.1, minSeg: 0.8 });
  const river = ribbonPoly(riverLine, (s) => 0.5 + 0.42 * s);
  return {
    land: [
      { name: "mainland", pts: mainland, angle: 0.79 },
      { name: "island", pts: island, angle: 2.36 },
      { name: "islet", pts: islet, angle: 2.36 },
      { name: "mole", pts: mole, angle: 2.36 },
      ...qs.map((q, i) => ({ name: "quay" + i, pts: q.pts, angle: 2.36 })),
    ],
    water: [{ name: "river", pts: river }, { name: "lake", pts: lake }],
    quays: qs.map(({ x, tip, w }) => ({ x, tip, w })),
    riverLine,
  };
}

/** landAt(coast, x, y) -> true on (drawn) land */
export function landAt(coast, x, y) {
  if (coast.water.some((w) => inPoly(w.pts, x, y))) return false;
  return coast.land.some((p) => inPoly(p.pts, x, y));
}

// ------------------------------------------------------------------------------------------------ the engraving field
/**
 * bakeCoastField(coast, { x0, y0, x1, y1, step, band }) -> { x0, y0, w, h, step, sd: Float32Array, ang: Float32Array }
 *   sd: signed distance to the coast in units (+ at sea), clamped to +-30; exact within `band` of the coast (segment
 *   distances), Euclidean distance transform of the land mask elsewhere. ang: hatch angle of the landmass (radians),
 *   spread a few cells into the sea so filtering never mixes in a stray value. Rows bottom-up from y0.
 *   (Adapted from collage-atlas' world bake: scanline fill + Felzenszwalb EDT + bucketed exact band.)
 */
export function bakeCoastField(coast, { x0 = -36, y0 = -24, x1 = 144, y1 = 100, step = 0.1, band = 1.6 } = {}) {
  const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step), N = nx * ny;
  const land = new Uint8Array(N), ang = new Float32Array(N).fill(NaN);
  function scan(ring, set) {
    let ymin = Infinity, ymax = -Infinity;
    for (const p of ring) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const j0 = Math.max(0, Math.floor((ymin - y0) / step - 0.5)), j1 = Math.min(ny - 1, Math.ceil((ymax - y0) / step - 0.5));
    const xs = [];
    for (let j = j0; j <= j1; j++) {
      const yc = y0 + (j + 0.5) * step;
      xs.length = 0;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [xa, ya] = ring[a], [xb, yb] = ring[b];
        if (ya > yc !== yb > yc) xs.push(xa + ((yc - ya) * (xb - xa)) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const i0 = Math.max(0, Math.ceil((xs[m] - x0) / step - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[m + 1] - x0) / step - 0.5));
        for (let i = i0; i <= i1; i++) set(j * nx + i);
      }
    }
  }
  for (const p of coast.land) scan(p.pts, (c) => { land[c] = 1; ang[c] = p.angle; });
  for (const w of coast.water) scan(w.pts, (c) => { land[c] = 0; ang[c] = NaN; });

  const INF = 1e20, M = Math.max(nx, ny);
  const fLine = new Float64Array(M), dLine = new Float64Array(M), v = new Int32Array(M), z = new Float64Array(M + 1);
  function edt1(n) {
    let kk = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]);
      while (s <= z[kk]) { kk--; s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]); }
      kk++; v[kk] = q; z[kk] = s; z[kk + 1] = INF;
    }
    kk = 0;
    for (let q = 0; q < n; q++) { while (z[kk + 1] < q) kk++; dLine[q] = (q - v[kk]) * (q - v[kk]) + fLine[v[kk]]; }
  }
  function edt(feature) {
    const D = new Float64Array(N);
    for (let c = 0; c < N; c++) D[c] = feature(c) ? 0 : INF;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) fLine[j] = D[j * nx + i];
      edt1(ny);
      for (let j = 0; j < ny; j++) D[j * nx + i] = dLine[j];
    }
    for (let j = 0; j < ny; j++) {
      const o2 = j * nx;
      for (let i = 0; i < nx; i++) fLine[i] = D[o2 + i];
      edt1(nx);
      for (let i = 0; i < nx; i++) D[o2 + i] = dLine[i];
    }
    return D;
  }
  const toLand = edt((c) => land[c] === 1), toSea = edt((c) => land[c] === 0);
  const sd = new Float32Array(N);
  for (let c = 0; c < N; c++) sd[c] = land[c] ? -(Math.sqrt(toSea[c]) - 0.5) * step : (Math.sqrt(toLand[c]) - 0.5) * step;

  // exact distances near the coast (edges shared by two land rings, e.g. a quay's root inside the mainland, are skipped)
  const isLandAt = (x, y) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((y - y0) / step);
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    return land[j * nx + i] === 1;
  };
  const segs = [];
  for (const p of [...coast.land, ...coast.water]) {
    const r = p.pts;
    for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
      const [xa, ya] = r[b], [xb, yb] = r[a];
      const mx = (xa + xb) / 2, my = (ya + yb) / 2, dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy) || 1;
      const e = 0.3, nxn = -dy / l, nyn = dx / l;
      if (isLandAt(mx + nxn * e, my + nyn * e) === isLandAt(mx - nxn * e, my - nyn * e)) continue; // not a coast edge
      segs.push([xa, ya, xb, yb]);
    }
  }
  const bs = 2, bnx = Math.ceil((nx * step) / bs), bny = Math.ceil((ny * step) / bs);
  const buckets = Array.from({ length: bnx * bny }, () => []);
  segs.forEach((sg, si) => {
    const xa = Math.min(sg[0], sg[2]) - band, xb = Math.max(sg[0], sg[2]) + band;
    const ya = Math.min(sg[1], sg[3]) - band, yb = Math.max(sg[1], sg[3]) + band;
    const i0 = Math.max(0, Math.floor((xa - x0) / bs)), i1 = Math.min(bnx - 1, Math.floor((xb - x0) / bs));
    const j0 = Math.max(0, Math.floor((ya - y0) / bs)), j1 = Math.min(bny - 1, Math.floor((yb - y0) / bs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) buckets[j * bnx + i].push(si);
  });
  for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * step, bj = Math.floor((y - y0) / bs);
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      if (Math.abs(sd[c]) > band) continue;
      const x = x0 + (i + 0.5) * step, bi = Math.floor((x - x0) / bs);
      let best = Infinity;
      for (const si of buckets[bj * bnx + bi]) {
        const [xa, ya, xb, yb] = segs[si];
        const dx = xb - xa, dy = yb - ya, l2 = dx * dx + dy * dy || 1e-12;
        const u = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / l2));
        const ex = xa + dx * u - x, ey = ya + dy * u - y, d2 = ex * ex + ey * ey;
        if (d2 < best) best = d2;
      }
      if (best < Infinity) sd[c] = (land[c] ? -1 : 1) * Math.sqrt(best);
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    const src = ang.slice();
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i;
      if (!Number.isNaN(src[c])) continue;
      const nb = [c - 1, c + 1, c - nx, c + nx].find((q) => !Number.isNaN(src[q]));
      if (nb !== undefined) ang[c] = src[nb];
    }
  }
  for (let c = 0; c < N; c++) { sd[c] = Math.max(-30, Math.min(30, sd[c])); if (Number.isNaN(ang[c])) ang[c] = 0; }
  return { x0, y0, w: nx, h: ny, step, sd, ang, segs: segs.length };
}

// ------------------------------------------------------------------------------------------------ tear lines
/**
 * tearLine({ y0, slope, wander, wave, jag, seg, fine, seed, x0, x1 }) -> { y0, f(x), smooth(x) }
 *   A tear runs roughly straight: a slow wander (smooth value noise, wavelength `wave`), a zig-zag of straight pieces
 *   0.5-2.2 units long (a mean-reverting random walk, amplitude `jag`) and a fine wobble (wavelength ~1.1). Smooth enough
 *   at the 0.2-unit mesh columns; the finer teeth and fibres are cut by the paper shader, not here.
 */
export function tearLine({ y0, slope = 0, wander = 1.2, wave = 26, jag = 0.42, seg = [0.5, 2.2], fine = 0.12, seed = 1, x0 = -10, x1 = 122 } = {}) {
  const R = rng(seed);
  const jx = [x0], jy = [0];
  let y = 0;
  while (jx[jx.length - 1] < x1) {
    const L = R.range(seg[0], seg[1]);
    y = y * 0.5 + R.range(-1, 1) * jag;
    jx.push(jx[jx.length - 1] + L); jy.push(y);
  }
  const jagAt = (x) => {
    if (x <= jx[0]) return jy[0];
    if (x >= jx[jx.length - 1]) return jy[jy.length - 1];
    let lo = 0, hi = jx.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (jx[m] <= x) lo = m; else hi = m; }
    const u = (x - jx[lo]) / (jx[hi] - jx[lo]);
    return jy[lo] + (jy[hi] - jy[lo]) * u;
  };
  const smooth = (x) => y0 + slope * x + wander * (2 * valueNoise2(x / wave + 3.1, 0.5, seed, 4096) - 1);
  const f = (x) => smooth(x) + jagAt(x) + fine * (2 * valueNoise2(x / 1.1 + 7.3, 2.5, seed + 9, 4096) - 1);
  return { y0, f, smooth };
}
/** sampleLines(lines, { x0, x1, step }) -> { x0, x1, n, rows: [Float32Array(n)] } (y - y0 per line; + smoothed row of line 0) */
export function sampleLines(lines, { x0 = -6, x1 = 114, step = 0.05, penLine = 0 } = {}) {
  const n = Math.round((x1 - x0) / step) + 1;
  const rows = lines.map((L) => Float32Array.from({ length: n }, (_, i) => L.f(x0 + i * step) - L.y0));
  const P = lines[penLine];
  rows.push(Float32Array.from({ length: n }, (_, i) => P.smooth(x0 + i * step) - P.y0));
  return { x0, x1: x0 + (n - 1) * step, n, step, rows };
}

// ------------------------------------------------------------------------------------------------ strips and the peel
/**
 * stripPlan(defs, { W, R }) -> strips
 *   def = { id, band, line, dir (+1 tears left to right, -1 right to left), keys: [[t, u], ...], lift: { dur, vec } }
 *   u = dir * x is the coordinate along the tear; the fold (where the paper leaves the slab and bends round a cylinder
 *   of radius R) sits at u = fold(t); paper at u < fold is peeled. fold(t) is a monotone cubic through the keys (a slow
 *   creep, a quick start, then even speed). A strip is torn through when the fold passes its far end + 2R (tDone,
 *   rounded to 0.01 s so Node and Chrome share it); then it lifts off along `lift.vec` over `lift.dur` (accelerating).
 *   expose(x) = first time the fold is R past u = dir * x (the slab there has come into view behind the curl).
 */
export function stripPlan(defs, { W, R }) {
  return defs.map((d) => {
    const fold = monotoneCurve(d.keys);
    const uNear = d.dir > 0 ? 0 : -W, uFar = d.dir > 0 ? W : 0;
    const tStart = d.keys[0][0], tEnd = d.keys[d.keys.length - 1][0];
    const tDone = +(Math.round(solveTime(fold, uFar + 2 * R, tStart, tEnd) * 100) / 100).toFixed(2);
    if (!Number.isFinite(tDone)) throw new Error(`stripPlan: strip ${d.id} never tears through (its last key must pass u = ${uFar + 2 * R})`);
    const liftAt = (t) => { const u = clamp((t - tDone) / d.lift.dur, 0, 1); return u * u * (3 - 2 * u) * 0.35 + u * u * 0.65; };
    const expose = (x) => solveTime(fold, d.dir * x + R, tStart, tEnd);
    // the tear front's x over time (for the sound's rip table and the camera)
    const frontX = (t) => d.dir * clamp(fold(t), uNear, uFar);
    const ripStart = solveTime((t) => fold(t) - fold(tStart), 6, tStart, tEnd); // when it really starts to run
    return { ...d, fold, uNear, uFar, tDone, liftAt, expose, frontX, ripStart: +ripStart.toFixed(2) };
  });
}

// ------------------------------------------------------------------------------------------------ wake
/**
 * makeWake({ sheet, lines, strips, bandStrip, outside: { t0, speed }, delay }) -> wake(x, y)
 *   Inside the sheet the band at (x, y) is found from the tear lines (0 below line 0, ... 3 above line 2); its strip's
 *   expose(x) + delay is when the under-map there wakes. The band left as the paper island never wakes (Infinity).
 *   Outside the sheet (never under paper) a slow wave from the sheet's edge, starting at outside.t0.
 */
export function makeWake({ sheet, lines, strips, bandStrip, outside = { t0: 11.6, speed: 40 }, delay = 0.06 }) {
  const { W, H } = sheet;
  const bandAt = (x, y) => {
    let b = 0;
    for (const L of lines) if (y >= L.f(x)) b++;
    return b;
  };
  function wake(x, y) {
    if (x < 0 || x > W || y < 0 || y > H) {
      const dx = Math.max(0, -x, x - W), dy = Math.max(0, -y, y - H);
      return outside.t0 + Math.hypot(dx, dy) / outside.speed;
    }
    const si = bandStrip[bandAt(x, y)];
    if (si == null) return Infinity;
    return strips[si].expose(x) + delay;
  }
  return { wake, bandAt };
}

// ------------------------------------------------------------------------------------------------ routes
/** densify an orthogonal polyline into pieces of at most `step`; returns pts + cumulative length */
function densify(pts, step) {
  const P = [pts[0]], S = [0];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / step));
    for (let j = 1; j <= m; j++) { P.push([a[0] + ((b[0] - a[0]) * j) / m, a[1] + ((b[1] - a[1]) * j) / m]); S.push(S[S.length - 1] + L / m); }
  }
  return { pts: P, s: S };
}
/**
 * routesPlan(defs, wake, { step }) -> routes
 *   def = { id, pts: [[x, y], ...] (right angles), draw?: { start, speed } , family }
 *   route = { id, family, pts, s, on: [switch-on time per vertex], length, drawEnd }
 *   on = max(wake(p), draw.start + s / draw.speed): a line lights where the paper has gone AND (for a drawn route) the
 *   growing line has arrived. Never-waking points get on = 1e5.
 */
export function routesPlan(defs, wake, { step = 0.5 } = {}) {
  return defs.map((d) => {
    const { pts, s } = densify(d.pts, step);
    const on = pts.map((p, i) => {
      const w = wake(p[0], p[1]);
      const dr = d.draw ? d.draw.start + s[i] / d.draw.speed : -Infinity;
      const v = Math.max(w, dr);
      return Number.isFinite(v) ? +v.toFixed(4) : 1e5;
    });
    const length = s[s.length - 1];
    return { id: d.id, family: d.family ?? "cable", pts, s, on, length, drawEnd: d.draw ? d.draw.start + length / d.draw.speed : null };
  });
}

// ------------------------------------------------------------------------------------------------ cut-out squares
/**
 * squaresPlan(groups, { seed, faces, papers }) -> rows   (from collage-atlas; the accent paper is "accent")
 *   group = { id, lines, x, y, size, start, step, gap, lineGap, accent: [indices], tilt (deg), jitter }
 */
export function squaresPlan(groups, { seed = 186, faces, papers = ["black", "white"] } = {}) {
  const R = rng(seed), rows = [];
  for (const g of groups) {
    const lines = g.lines ?? [g.text];
    const gap = g.gap ?? 1.06, lineGap = g.lineGap ?? 1.12, tilt = ((g.tilt ?? 7) * Math.PI) / 180, jit = g.jitter ?? 0.1;
    let i = 0, lastFace = -1, lastPaper = "";
    lines.forEach((line, li) => {
      const space = g.space ?? 0.42;
      const adv = [...line].map((ch) => (ch === " " ? space : 1) * g.size * gap);
      const w = adv.reduce((a2, b2) => a2 + b2, 0);
      const x0 = g.align === "left" ? g.x : g.x - w / 2;
      let cursor = x0;
      [...line].forEach((ch, ci) => {
        const cx = cursor + adv[ci] / 2;
        cursor += adv[ci];
        if (ch === " ") return;
        let f = R.int(0, faces.length - 1);
        if (f === lastFace) f = (f + 1 + R.int(0, faces.length - 2)) % faces.length;
        lastFace = f;
        let paper = (g.accent ?? []).includes(i) ? "accent" : papers[R.int(0, papers.length - 1)];
        if (paper === lastPaper && paper !== "accent") paper = papers.find((p) => p !== lastPaper) ?? paper;
        lastPaper = paper;
        const sz = g.size * (1 + R.range(-0.08, 0.1));
        rows.push({
          group: g.id, ch, i, line: li, face: f, paper,
          angle: R.range(-tilt, tilt),
          x: cx + R.range(-jit, jit) * g.size,
          y: g.y - li * g.size * lineGap + R.range(-jit, jit) * g.size,
          size: +sz.toFixed(4),
          land: +(g.start + i * g.step).toFixed(3),
          rot3: [R.range(-0.035, 0.035), R.range(-0.035, 0.035)],
          spin: R.range(-0.5, 0.5),
        });
        i++;
      });
    });
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------ misc
/** fingerprint(any JSON-able) -> 8-hex hash (Node and Chrome compute the same plan: compare these) */
export function fingerprint(obj) {
  return (hashString(JSON.stringify(obj)) >>> 0).toString(16).padStart(8, "0");
}
