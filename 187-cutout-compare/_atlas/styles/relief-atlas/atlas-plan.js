// styles/relief-atlas/atlas-plan.js — the Node-safe planner for "Relief Atlas" (style 176). PURE: no THREE, no window,
// no DOM. Imported by style.js (the picture) and by the demo's scene.config.js (camera, framing check, SCORE in Node).
//
// 1. ISLAND: a seeded coast (jittered control polygon -> Chaikin -> signed distance, domain-warped, plus three octaves
//    of coast noise and a few islets). Positive inland. The land stands ISLAND.cliff proud of the paper.
// 2. RELIEF: one mountain spine (a Gaussian ridge along a seeded curve, broken into peaks by ridged noise), foothills
//    of ridged noise, rolling lowland hills, a small southern massif, and one river valley carved from a col on the
//    spine's south flank down to the east coast. Heights fade to zero toward the coast (a clean coastal step).
// 3. BORDER: a least-cost path coast to coast (Dijkstra, 16 directions, on a 2.5 cm grid). The cost of a step falls on
//    crest lines and valley floors (curvature of the blurred relief) and rises with side slope, so the line follows
//    the spine's crest and then the river valley. Chaikin + Gaussian smoothing, both ends extended to the exact coast,
//    resampled to equal steps. A scanline fill of (border + far extension) gives every grid vertex its side; a band
//    distance gives a signed distance near the line (crisp anti-aliased tint edge in the shader).
// 4. PLAN: every time (light sweep, border pen at even speed, beads, tints, labels, amber pulse), the camera as a pure
//    function camAt(t), and the event list SCORE is built from.
// Noise here is a local integer-hash value noise (Math.imul only), so the field is bit-identical in Node and Chrome.
import { clamp, lerp, smoothstep, ease, rng } from "../../kit/time.js";

export const SEED = 176;

// ------------------------------------------------------------------------------------------------ world
// x east, z south (the camera looks north, toward -z), y up; 1 unit = 1 m of a big tabletop atlas model.
export const GRID = { x0: -3.8, x1: 3.8, z0: -2.4, z1: 2.4, nx: 609, nz: 385 }; // relief mesh vertices (1.25 cm)
export const SHEET = { w: 26, d: 18 };                                         // the paper sheet (fills every shot)

export const ISLAND = {
  ctrl: [
    [-3.24, 0.2], [-3.08, -0.42], [-2.62, -0.95], [-1.85, -1.3], [-1.05, -1.38], [-0.45, -1.12], [0.1, -1.3],
    [0.62, -1.72], [1.45, -1.84], [2.3, -1.66], [2.95, -1.12], [3.26, -0.4], [3.12, 0.22], [3.02, 0.52],
    [3.2, 0.82], [2.72, 1.18], [2.0, 1.46], [1.2, 1.78], [0.36, 1.9], [-0.32, 1.62], [-0.95, 1.46],
    [-1.6, 1.56], [-2.15, 1.36], [-2.45, 1.05], [-2.85, 0.76],
  ],
  jitter: 0.09, chaikin: 3,
  warp: { amp: 0.2, scale: 0.95, seed: 17611 },
  noise: [{ amp: 0.16, scale: 0.62, seed: 17612 }, { amp: 0.05, scale: 0.19, seed: 17613 }, { amp: 0.016, scale: 0.065, seed: 17614 }],
  islets: [{ c: [-3.42, -0.98], r: 0.12 }, { c: [-1.05, -1.68], r: 0.08 }, { c: [2.62, -1.98], r: 0.1 }, { c: [-3.3, 0.86], r: 0.07 }, { c: [3.48, -0.62], r: 0.07 }],
  cliff: 0.026,      // the land stands this far proud of the paper (m)
  cliffW: 0.014,     // width of the coastal step (m)
  coastal: 0.3,      // inland distance over which the relief rises from zero (m)
};

export const RELIEF = {
  spine: {
    pts: [[-3.35, 0.36], [-2.5, 0.3], [-1.6, 0.04], [-0.65, 0.0], [0.15, -0.4], [0.95, -0.6], [1.75, -1.08], [2.45, -1.2], [2.95, -1.5]],
    amp: [0.1, 0.2, 0.25, 0.27, 0.26, 0.22, 0.17, 0.11, 0.05], width: 0.24,
    spurAlong: 0.26, spurAcross: 0.4, spurWarp: 0.15, peakScale: 0.5, spurMix: [0.25, 1.0], foot: 0.32, footReach: 0.45,
  },
  hills: {
    pts: [[0.85, 1.42], [1.4, 1.2], [2.0, 1.04], [2.55, 0.96], [2.95, 0.92]],
    amp: [0.035, 0.09, 0.115, 0.09, 0.04], width: 0.2,
    spurAlong: 0.22, spurAcross: 0.32, spurWarp: 0.12, peakScale: 0.45, spurMix: [0.3, 0.95], foot: 0.3, footReach: 0.38,
  },
  seed: 17621,
  lowland: { amp: 0.035, scale: 1.1, seed: 17622 },
  river: {
    pts: [[-0.42, 0.16], [0.0, 0.4], [0.5, 0.3], [1.0, 0.52], [1.5, 0.4], [2.0, 0.6], [2.5, 0.5], [2.95, 0.64], [3.35, 0.56]],
    width: 0.085, bed: [0.07, 0.0], floor: 0.8,
  },
  normalBoost: 2.4,  // the normals see the relief this much steeper than the geometry (crisp hillshade)
};

export const BORDER = {
  step: 2,                        // Dijkstra grid = every 2nd mesh vertex (2.5 cm)
  from: [-3.3, 0.33], to: [3.3, 0.57],
  cost: { slope: 2.2, ridge: 0.8, valley: 0.84, curv: 0.2, reach: 0.07, lap: [0.6, 2.2], floor: 0.08, landMin: 0.035, coast: 2.5, coastReach: 0.45 },
  chaikin: 3, sigma: 0.045, stations: 1100, lift: 0.004,
  band: 0.06,                     // signed-distance band around the line (m)
};

// ------------------------------------------------------------------------------------------------ noise (local)
function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fbm in ~[0,1]; each octave rotated 36.87 degrees so the lattice does not show */
export function fbm(x, y, seed, oct = 4, gain = 0.5) {
  let s = 0, n = 0, a = 1, px = x, py = y;
  for (let o = 0; o < oct; o++) {
    s += a * vnoise(px, py, seed + o * 1013); n += a;
    const qx = 0.8 * px - 0.6 * py, qy = 0.6 * px + 0.8 * py;
    px = qx * 2.03 + 17.1; py = qy * 2.03 + 3.7; a *= gain;
  }
  return s / n;
}
// gradient (Perlin) noise: 16 fixed unit gradients typed as literals (no trig at run time)
const GR = [1, 0, 0.92388, 0.38268, 0.70711, 0.70711, 0.38268, 0.92388, 0, 1, -0.38268, 0.92388, -0.70711, 0.70711, -0.92388, 0.38268,
  -1, 0, -0.92388, -0.38268, -0.70711, -0.70711, -0.38268, -0.92388, 0, -1, 0.38268, -0.92388, 0.70711, -0.70711, 0.92388, -0.38268];
function gdot(ix, iy, seed, dx, dy) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = ((h ^ (h >>> 16)) >>> 0) & 15;
  return GR[2 * h] * dx + GR[2 * h + 1] * dy;
}
/** Perlin noise in ~[-1, 1] */
function perlin(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = gdot(ix, iy, seed, fx, fy), b = gdot(ix + 1, iy, seed, fx - 1, fy);
  const c = gdot(ix, iy + 1, seed, fx, fy - 1), d = gdot(ix + 1, iy + 1, seed, fx - 1, fy - 1);
  return 1.4 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}
/** ridged multifractal (Musgrave) on Perlin noise, ~[0, 1]: branching crests; finer octaves ride on the crests */
function ridged(x, y, seed, oct = 5) {
  let s = 0, n = 0, a = 1, px = x, py = y, w = 1;
  for (let o = 0; o < oct; o++) {
    let r = 1 - Math.abs(perlin(px, py, seed + o * 1013));
    r *= r;
    s += a * r * w; n += a;
    w = clamp(r * 1.8);
    const qx = 0.8 * px - 0.6 * py, qy = 0.6 * px + 0.8 * py;
    px = qx * 2.1 + 5.3; py = qy * 2.1 + 11.9; a *= 0.5;
  }
  return s / n;
}
/** smooth Perlin fbm in ~[-1, 1] */
function pfbm(x, y, seed, oct = 3) {
  let s = 0, n = 0, a = 1, px = x, py = y;
  for (let o = 0; o < oct; o++) {
    s += a * perlin(px, py, seed + o * 1013); n += a;
    const qx = 0.8 * px - 0.6 * py, qy = 0.6 * px + 0.8 * py;
    px = qx * 2.05 + 7.7; py = qy * 2.05 + 1.3; a *= 0.5;
  }
  return s / n;
}

// ------------------------------------------------------------------------------------------------ polylines
function chaikin(pts, iters, closed = false) {
  let p = pts;
  for (let k = 0; k < iters; k++) {
    const q = closed ? [] : [p[0]];
    const m = closed ? p.length : p.length - 1;
    for (let i = 0; i < m; i++) {
      const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length];
      q.push([0.75 * ax + 0.25 * bx, 0.75 * az + 0.25 * bz], [0.25 * ax + 0.75 * bx, 0.25 * az + 0.75 * bz]);
    }
    if (!closed) q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
/** a polyline packed for fast nearest-point queries: { ax, az, ex, ez, l2, u0, u1, n, L } */
function packLine(pts) {
  const n = pts.length - 1;
  const ax = new Float64Array(n), az = new Float64Array(n), ex = new Float64Array(n), ez = new Float64Array(n), l2 = new Float64Array(n), u0 = new Float64Array(n), u1 = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    ax[i] = pts[i][0]; az[i] = pts[i][1]; ex[i] = pts[i + 1][0] - ax[i]; ez[i] = pts[i + 1][1] - az[i];
    l2[i] = Math.max(1e-12, ex[i] * ex[i] + ez[i] * ez[i]);
    u0[i] = acc; acc += Math.sqrt(l2[i]); u1[i] = acc;
  }
  return { ax, az, ex, ez, l2, u0, u1, n, L: acc };
}
/** nearest point on a packed line: { d, s, side } (s = arc length of the nearest point, side = +1 left / -1 right) */
function nearest(Lp, x, z, out) {
  let best = Infinity, bs = 0, bc = 0, bi = 0, bu = 0;
  for (let i = 0; i < Lp.n; i++) {
    const px = x - Lp.ax[i], pz = z - Lp.az[i];
    const ur = (px * Lp.ex[i] + pz * Lp.ez[i]) / Lp.l2[i];
    const u = ur < 0 ? 0 : ur > 1 ? 1 : ur;
    const dx = px - u * Lp.ex[i], dz = pz - u * Lp.ez[i], d2 = dx * dx + dz * dz;
    if (d2 < best) { best = d2; bs = Lp.u0[i] + u * (Lp.u1[i] - Lp.u0[i]); bc = Lp.ex[i] * pz - Lp.ez[i] * px; bi = i; bu = ur; }
  }
  out.d = Math.sqrt(best); out.s = bs; out.side = bc >= 0 ? 1 : -1;
  // past either end: arc length and cross distance continue along the end segment's line (no rings round the ends)
  out.sx = bs; out.across = out.d * out.side;
  out.past = (bi === 0 && bu < 0) || (bi === Lp.n - 1 && bu > 1);
  if (out.past) {
    const l = Math.sqrt(Lp.l2[bi]);
    out.sx = Lp.u0[bi] + bu * l;
    out.across = bc / l;
  }
  return out;
}
/** even-odd point in polygon (closed, pts [[x,z]...]) */
function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const interpTable = (arr, u) => {
  const f = clamp(u) * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f));
  return lerp(arr[i], arr[i + 1], f - i);
};

// ------------------------------------------------------------------------------------------------ coast
const COAST = (() => {
  const R = rng(SEED);
  const ctrl = ISLAND.ctrl.map(([x, z]) => [x + R.range(-1, 1) * ISLAND.jitter, z + R.range(-1, 1) * ISLAND.jitter]);
  const pts = chaikin(ctrl, ISLAND.chaikin, true);
  return { pts, line: packLine([...pts, pts[0]]) };
})();
const SPINE = packLine(chaikin(RELIEF.spine.pts, 3));
const HILLS = packLine(chaikin(RELIEF.hills.pts, 3));
const RIVER_PTS = chaikin(RELIEF.river.pts, 3);
const RIVER = packLine(RIVER_PTS);
const _q = { d: 0, s: 0 };
const RIV = { d: 9, u: 0 }; // scratch: the last river query (distance, fraction along) from reliefAt

/** coast field: ~signed distance to the coast in metres, positive on land */
export function coastField(x, z) {
  const I = ISLAND, W = I.warp;
  const wx = x + W.amp * (fbm(x / W.scale, z / W.scale, W.seed, 3) - 0.5) * 2;
  const wz = z + W.amp * (fbm(x / W.scale + 31.7, z / W.scale + 7.3, W.seed + 7, 3) - 0.5) * 2;
  nearest(COAST.line, wx, wz, _q);
  let f = inPoly(COAST.pts, wx, wz) ? _q.d : -_q.d;
  for (const N of I.noise) f += N.amp * (fbm(x / N.scale, z / N.scale, N.seed, 3) - 0.5) * 2;
  for (const S of I.islets) {
    const g = S.r - Math.hypot(x - S.c[0], z - S.c[1]) + 0.05 * (fbm(x / 0.09, z / 0.09, 17619, 2) - 0.5) * 2;
    if (g > f) f = g;
  }
  return f;
}

/**
 * one mountain range along a packed curve: an exponential tent (sharp crest) modulated by spurs (ridged noise stretched
 * across the range, warped along it) and peaks/cols along the crest, plus lower, wider foothill spurs.
 */
function rangeAt(Lp, Sp, x, z, seed) {
  nearest(Lp, x, z, _q);
  const ds = _q.d, us = _q.s / Lp.L, across = _q.across, along = _q.sx;
  const wob = Sp.spurWarp * pfbm(along / 0.5 + 2.2, across / 0.4 + 5.1, seed + 3, 2);
  // ridged multifractal in the range's own frame, a little stretched across it so spurs tend to run down the flanks
  const spurs = ridged((along + wob) / Sp.spurAlong + 3.1, across / Sp.spurAcross - 7.7, seed, 5);
  const peaks = 0.75 + 0.5 * (0.5 + 0.5 * pfbm(along / Sp.peakScale + 1.3, 0.37, seed + 9, 2));
  const amp = interpTable(Sp.amp, us) * peaks;
  let h = amp * Math.exp(-ds / Sp.width) * (Sp.spurMix[0] + Sp.spurMix[1] * spurs);
  h += Sp.foot * amp * Math.exp(-ds / Sp.footReach) * spurs;
  return h;
}

/** relief height (m above the land's top surface) at (x, z), given the coast field f there */
export function reliefAt(x, z, f) {
  const R = RELIEF, I = ISLAND;
  if (f <= 0) return 0;
  const inland = smoothstep(0, I.coastal, f);
  // the spine and the low southern hills: sharp crests cut into spurs that run down both flanks like drainage
  let h = rangeAt(SPINE, R.spine, x, z, R.seed) + rangeAt(HILLS, R.hills, x, z, R.seed + 40);
  // rolling lowland swells (smooth: plains stay quiet, the mountains carry the texture)
  const Lw = R.lowland;
  h += Lw.amp * (0.5 + 0.5 * pfbm(x / Lw.scale - 4.2, z / Lw.scale + 9.1, Lw.seed, 3));
  // the river valley: carve toward a bed that falls from the col to the mouth
  nearest(RIVER, x, z, _q);
  const ur = _q.s / RIVER.L, rw = R.river.width;
  RIV.d = Math.min(_q.d, 0.05); RIV.u = ur; // unsigned, saturating at 5 cm; buildGrid signs it by side
  const carve = R.river.floor * Math.exp(-0.5 * (_q.d / rw) * (_q.d / rw));
  const bed = lerp(R.river.bed[0], R.river.bed[1], ur);
  h = h * (1 - carve) + bed * carve;
  return h * inland;
}

/** full surface height at (x, z): coastal step + relief */
export function heightAt(x, z) {
  const f = coastField(x, z);
  return ISLAND.cliff * smoothstep(-ISLAND.cliffW * 0.5, ISLAND.cliffW * 0.5, f) + reliefAt(x, z, f);
}

// ------------------------------------------------------------------------------------------------ the grid
/**
 * buildGrid() -> { nx, nz, dx, dz, F (coast field), H (height), R (relief), N (boosted normals, xyz), T (relief tone),
 *   RD / RU (signed distance across the river line, fraction along it: the printed river) }
 * Everything the mesh needs, computed once.
 */
export function buildGrid() {
  const G = GRID, nx = G.nx, nz = G.nz, N = nx * nz;
  const dx = (G.x1 - G.x0) / (nx - 1), dz = (G.z1 - G.z0) / (nz - 1);
  const F = new Float32Array(N), H = new Float32Array(N), R = new Float32Array(N), RD = new Float32Array(N), RU = new Float32Array(N);
  const I = ISLAND;
  for (let j = 0; j < nz; j++) {
    const z = G.z0 + j * dz;
    for (let i = 0; i < nx; i++) {
      const x = G.x0 + i * dx, k = j * nx + i;
      const f = coastField(x, z);
      const r = reliefAt(x, z, f);
      F[k] = f; R[k] = r;
      RD[k] = f > 0 ? RIV.d : 0.05; RU[k] = f > 0 ? RIV.u : 0;
      H[k] = I.cliff * smoothstep(-I.cliffW * 0.5, I.cliffW * 0.5, f) + r;
    }
  }
  // the printed river's distance gets a sign from a scanline fill (river, far east, far south, far west, back to the
  // col): it then interpolates linearly through the centreline (a crisp line, no dots) and never flips anywhere else
  // except on the closing edge west of the col, where the print is faded out (fraction along = 0 there)
  {
    const rp = RIVER_PTS, h = rp[0], m = rp[rp.length - 1];
    const inside = scanInside({ nx, nz, dx, dz, x0: G.x0, z0: G.z0 }, [...rp, [m[0] + 12, m[1]], [m[0] + 12, 30], [h[0] - 12, 30], [h[0] - 12, h[1]]]);
    for (let k = 0; k < N; k++) RD[k] = inside[k] ? RD[k] : -RD[k];
  }
  // boosted normals (the relief steeper than the geometry) and a relief tone (valleys a little darker, crests lighter)
  const Nn = new Float32Array(N * 3), T = new Float32Array(N);
  const B = RELIEF.normalBoost;
  const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const hx = (B * (at(i + 1, j) - at(i - 1, j))) / (2 * dx), hz = (B * (at(i, j + 1) - at(i, j - 1))) / (2 * dz);
    const l = Math.hypot(hx, 1, hz);
    Nn[3 * k] = -hx / l; Nn[3 * k + 1] = 1 / l; Nn[3 * k + 2] = -hz / l;
    // Laplacian on a 3-cell stencil (a little blur built in)
    const s = 6, lap = (at(i + s, j) + at(i - s, j) + at(i, j + s) + at(i, j - s) - 4 * at(i, j)) / (s * s * dx * dz);
    T[k] = clamp(1 - 0.035 * lap, 0.84, 1.06);
  }
  return { nx, nz, dx, dz, x0: G.x0, z0: G.z0, F, H, R, N: Nn, T, RD, RU };
}

// ------------------------------------------------------------------------------------------------ the border
function heapSearch(nx, nz, cost, ok, s0, g0, h) {
  const DIRS = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]]
    .map(([a, b]) => ({ a, b, l: Math.hypot(a, b) * h }));
  const N = nx * nz;
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  let hc = new Float64Array(1 << 15), hs = new Int32Array(1 << 15), hn = 0;
  const push = (c, s) => {
    if (hn === hc.length) { const a = new Float64Array(hn * 2); a.set(hc); hc = a; const b = new Int32Array(hn * 2); b.set(hs); hs = b; }
    let i = hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] < c || (hc[p] === c && hs[p] <= s)) break; hc[i] = hc[p]; hs[i] = hs[p]; i = p; }
    hc[i] = c; hs[i] = s;
  };
  const pop = () => {
    const c = hc[0], s = hs[0];
    hn--;
    if (hn > 0) {
      const lc = hc[hn], ls = hs[hn];
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= hn) break;
        if (k + 1 < hn && (hc[k + 1] < hc[k] || (hc[k + 1] === hc[k] && hs[k + 1] < hs[k]))) k++;
        if (hc[k] > lc || (hc[k] === lc && hs[k] >= ls)) break;
        hc[i] = hc[k]; hs[i] = hs[k]; i = k;
      }
      hc[i] = lc; hs[i] = ls;
    }
    return [c, s];
  };
  dist[s0] = 0; push(0, s0);
  while (hn > 0) {
    const [c, n] = pop();
    if (c > dist[n]) continue;
    if (n === g0) break;
    const i = n % nx, j = (n - i) / nx;
    for (const D of DIRS) {
      const ni = i + D.a, nj = j + D.b;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const m = nj * nx + ni;
      if (!ok[m]) continue;
      const c2 = c + D.l * 0.5 * (cost[n] + cost[m]);
      if (c2 < dist[m]) { dist[m] = c2; prev[m] = n; push(c2, m); }
    }
  }
  if (!Number.isFinite(dist[g0])) throw new Error("atlas-plan: no border path found");
  const out = [];
  for (let n = g0; n >= 0; n = prev[n]) out.push(n);
  out.reverse();
  return { nodes: out, cost: dist[g0] };
}

/** extend an open end of a polyline along its tangent to the exact coast (f = 0) */
function extendToCoast(p, q) {
  // p = end point (on land), q = the point before it; march outward along (p - q) until the field goes negative
  const tx = p[0] - q[0], tz = p[1] - q[1], tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl;
  let a = 0, b = 0.02;
  while (coastField(p[0] + ux * b, p[1] + uz * b) > 0 && b < 0.6) { a = b; b += 0.02; }
  for (let k = 0; k < 30; k++) { const m = 0.5 * (a + b); if (coastField(p[0] + ux * m, p[1] + uz * m) > 0) a = m; else b = m; }
  const s = 0.5 * (a + b);
  return [p[0] + ux * s, p[1] + uz * s];
}

/**
 * buildBorder(grid) -> { n, x, z, y, s (horizontal arc length), l3 (3D cumulative), L, L3, nodes, cost, ends }
 */
export function buildBorder(grid) {
  const B = BORDER, C = B.cost, st = B.step;
  const nx = Math.floor((grid.nx - 1) / st) + 1, nz = Math.floor((grid.nz - 1) / st) + 1, N = nx * nz;
  const h = grid.dx * st;
  // coarse relief (rounded so Node and Chrome agree bit for bit), blurred twice (box radius 2)
  let r = new Float64Array(N), f = new Float64Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, g = j * st * grid.nx + i * st;
    r[k] = Math.round(grid.R[g] * 1e5) / 1e5; f[k] = grid.F[g];
  }
  const blur = (a) => {
    const t = new Float64Array(N), o = new Float64Array(N), R = 2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let s = 0, c = 0;
      for (let d = -R; d <= R; d++) { const ii = i + d; if (ii >= 0 && ii < nx) { s += a[j * nx + ii]; c++; } }
      t[j * nx + i] = s / c;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let s = 0, c = 0;
      for (let d = -R; d <= R; d++) { const jj = j + d; if (jj >= 0 && jj < nz) { s += t[jj * nx + i]; c++; } }
      o[j * nx + i] = s / c;
    }
    return o;
  };
  const rb = blur(blur(r));
  const cost = new Float64Array(N), ok = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const a = rb[j * nx + Math.max(0, i - 1)], b = rb[j * nx + Math.min(nx - 1, i + 1)];
    const c = rb[Math.max(0, j - 1) * nx + i], d = rb[Math.min(nz - 1, j + 1) * nx + i];
    const gx = (b - a) / (2 * h), gz = (d - c) / (2 * h);
    const lap = (a + b + c + d - 4 * rb[k]) / (h * h);
    const curv = Math.max(smoothstep(C.lap[0], C.lap[1], -lap), smoothstep(C.lap[0], C.lap[1], lap));
    // the spine's crest line and the river's valley floor are the cheap ground (watershed and thalweg)
    const x = grid.x0 + i * h, z = grid.z0 + j * h;
    const crest = Math.exp(-((nearest(SPINE, x, z, _q).d / C.reach) ** 2));
    const river = Math.exp(-((nearest(RIVER, x, z, _q).d / C.reach) ** 2));
    const coast = 1 + C.coast * (1 - smoothstep(C.landMin, C.coastReach, f[k])); // borders leave the coast, not hug it
    const bonus = Math.min(0.92, C.ridge * crest + C.valley * river + C.curv * curv);
    cost[k] = Math.max(C.floor, (1 + C.slope * (gx * gx + gz * gz)) * (1 - bonus)) * coast;
    cost[k] = Math.round(cost[k] * 1e6) / 1e6;
    ok[k] = f[k] > C.landMin ? 1 : 0;
  }
  const nodeNear = ([x, z]) => {
    let best = -1, bd = Infinity;
    for (let k = 0; k < N; k++) {
      if (!ok[k]) continue;
      const i = k % nx, j = (k - i) / nx;
      const d = Math.hypot(grid.x0 + i * h - x, grid.z0 + j * h - z);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  };
  const s0 = nodeNear(B.from), g0 = nodeNear(B.to);
  const { nodes, cost: pathCost } = heapSearch(nx, nz, cost, ok, s0, g0, h);
  let pts = nodes.map((k) => { const i = k % nx, j = (k - i) / nx; return [grid.x0 + i * h, grid.z0 + j * h]; });
  pts = chaikin(pts, B.chaikin);
  // Gaussian smoothing of positions along the line (ends fixed)
  {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const sg = B.sigma, out = pts.map((p) => p.slice());
    for (let i = 1; i < pts.length - 1; i++) {
      let ax = 0, az = 0, w = 0;
      for (let k = i; k >= 0 && cum[i] - cum[k] < 3 * sg; k--) { const wk = Math.exp(-0.5 * ((cum[i] - cum[k]) / sg) ** 2); ax += wk * pts[k][0]; az += wk * pts[k][1]; w += wk; }
      for (let k = i + 1; k < pts.length && cum[k] - cum[i] < 3 * sg; k++) { const wk = Math.exp(-0.5 * ((cum[k] - cum[i]) / sg) ** 2); ax += wk * pts[k][0]; az += wk * pts[k][1]; w += wk; }
      const e = Math.min(1, Math.min(cum[i], cum[cum.length - 1] - cum[i]) / (2 * sg)); // fade the smoothing in near the ends
      out[i] = [lerp(pts[i][0], ax / w, e), lerp(pts[i][1], az / w, e)];
    }
    pts = out;
  }
  // both ends to the exact coast
  const w0 = extendToCoast(pts[0], pts[Math.min(3, pts.length - 1)]);
  const w1 = extendToCoast(pts[pts.length - 1], pts[Math.max(0, pts.length - 4)]);
  pts = [w0, ...pts, w1];
  // resample to equal horizontal steps and drape
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1], n = B.stations;
  const x = new Float64Array(n), z = new Float64Array(n), y = new Float64Array(n), s = new Float64Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const si = (L * i) / (n - 1);
    while (k < pts.length - 2 && cum[k + 1] < si) k++;
    const u = (si - cum[k]) / Math.max(1e-12, cum[k + 1] - cum[k]);
    x[i] = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u; z[i] = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u; s[i] = si;
    y[i] = heightAt(x[i], z[i]) + B.lift;
  }
  const l3 = new Float64Array(n);
  for (let i = 1; i < n; i++) l3[i] = l3[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]);
  return { n, x, y, z, s, l3, L, L3: l3[n - 1], nodes: nodes.length, cost: pathCost, ends: [[x[0], y[0], z[0]], [x[n - 1], y[n - 1], z[n - 1]]] };
}

/**
 * sideField(grid, BD) -> Float32Array signed distance to the border (m, clamped to +-band): + north, - south.
 * Side by a scanline fill of the polygon (border, then far east, far north, far west); distance only near the line.
 */
/** scanInside(grid, P) -> Uint8Array: 1 where a grid vertex is inside the closed polygon P (scanline, even-odd) */
function scanInside(grid, P) {
  const { nx, nz, dx, dz, x0, z0 } = grid, out = new Uint8Array(nx * nz), xs = [];
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * dz;
    xs.length = 0;
    for (let a = 0, b = P.length - 1; a < P.length; b = a++) {
      const [xa, za] = P[a], [xb, zb] = P[b];
      if ((za > z) !== (zb > z)) xs.push(xa + ((z - za) / (zb - za)) * (xb - xa));
    }
    xs.sort((p, q) => p - q);
    let c = 0;
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * dx;
      while (c < xs.length && xs[c] < x) c++;
      out[j * nx + i] = c % 2;
    }
  }
  return out;
}

export function sideField(grid, BD) {
  const { nx, nz, dx, dz, x0, z0 } = grid, band = BORDER.band;
  const P = [];
  for (let i = 0; i < BD.n; i++) P.push([BD.x[i], BD.z[i]]);
  const e = P[P.length - 1], w = P[0];
  P.push([e[0] + 12, e[1]], [e[0] + 12, -30], [w[0] - 12, -30], [w[0] - 12, w[1]]);
  const S = new Float32Array(nx * nz);
  const inside = scanInside(grid, P);
  for (let q = 0; q < S.length; q++) S[q] = inside[q] ? band : -band;
  // exact distance within the band
  const D = new Float32Array(nx * nz).fill(band);
  const r = Math.ceil(band / dx) + 1;
  for (let k = 0; k < BD.n - 1; k++) {
    const ax = BD.x[k], az = BD.z[k], ex = BD.x[k + 1] - ax, ez = BD.z[k + 1] - az, l2 = Math.max(1e-12, ex * ex + ez * ez);
    const i0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - x0) / dx) - r), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, ax + ex) - x0) / dx) + r);
    const j0 = Math.max(0, Math.floor((Math.min(az, az + ez) - z0) / dz) - r), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, az + ez) - z0) / dz) + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i * dx - ax, pz = z0 + j * dz - az;
      const u = clamp((px * ex + pz * ez) / l2);
      const d = Math.hypot(px - u * ex, pz - u * ez);
      const q = j * nx + i;
      if (d < D[q]) D[q] = d;
    }
  }
  for (let q = 0; q < S.length; q++) S[q] = Math.sign(S[q]) * D[q];
  return S;
}

/** fingerprint of the planned border (Node and the page must agree) */
export function fingerprint(BD) {
  const parts = [BD.n, BD.nodes, BD.L.toFixed(4), BD.cost.toFixed(4)];
  for (let i = 0; i < BD.n; i += 25) parts.push(`${BD.x[i].toFixed(4)},${BD.y[i].toFixed(4)},${BD.z[i].toFixed(4)}`);
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// ------------------------------------------------------------------------------------------------ labels
// Two-scale labels, floating a few centimetres above the relief: the big one over the bigger (north) side, the small
// one inside the smaller (south) side. cap = cap height (m); lift = float above the highest ground under the label.
export const LABELS = {
  north: { text: "ARVENTA", at: [-1.0, -0.9], cap: 0.4, track: 0.16, lift: 0.06 },
  south: { text: "OSTRIL", at: [0.22, 0.98], cap: 0.15, track: 0.14, lift: 0.05 },
  advance: 0.64,      // condensed heavy caps: mean advance per character / cap (planner estimate; the page measures)
};
/** label footprint (x0, x1, z0, z1) from the planner's width estimate */
export function labelBox(L) {
  const n = L.text.length, w = L.cap * (LABELS.advance + L.track) * n, h = L.cap * 1.4;
  return { x0: L.at[0] - w / 2, x1: L.at[0] + w / 2, z0: L.at[1] - h / 2, z1: L.at[1] + h / 2, w, h };
}
/** float height of a label: max ground under its footprint + lift */
export function labelY(grid, L) {
  const b = labelBox(L);
  let m = 0;
  const i0 = Math.max(0, Math.floor((b.x0 - grid.x0) / grid.dx)), i1 = Math.min(grid.nx - 1, Math.ceil((b.x1 - grid.x0) / grid.dx));
  const j0 = Math.max(0, Math.floor((b.z0 - grid.z0) / grid.dz)), j1 = Math.min(grid.nz - 1, Math.ceil((b.z1 - grid.z0) / grid.dz));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) m = Math.max(m, grid.H[j * grid.nx + i]);
  return m + L.lift;
}

// ------------------------------------------------------------------------------------------------ the timeline
export const TIMES = {
  light: { t0: 0, t1: 3.0 },                 // the low sun swings from the west to the north-west (rakes the relief)
  draw: { t0: 3.0, t1: 5.85 },               // the border pen, even speed along its 3D length
  bead: { dur: 0.36 },                       // white beads: west at draw.t0, east at draw.t1
  tintN: { t0: 6.0, dur: 1.0 },              // north cross-fades to terracotta
  labelN: { t0: 6.35, dur: 0.5, rise: 0.06 },
  tintS: { t0: 9.0, dur: 1.0 },              // south cross-fades to slate navy
  labelS: { t0: 9.35, dur: 0.45, rise: 0.04 },
  dimN: { t0: 9.0, t1: 9.9, back0: 12.0, back1: 12.8, level: 0.74 }, // the north steps back while the south arrives
  pulse: { t0: 12.3, rise: 0.45, hold: 0.3, fall: 1.4 },             // the border pulses once in amber
};
const tween = (t, t0, dur, e = "outCubic") => ease[e](clamp((t - t0) / dur));
/** pen progress 0..1 along the border's 3D length (even speed) */
export const drawP = (t) => clamp((t - TIMES.draw.t0) / (TIMES.draw.t1 - TIMES.draw.t0));
/** pen head station (fractional index) at progress p */
export function headIndex(BD, p) {
  const target = p * BD.L3;
  let lo = 0, hi = BD.n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (BD.l3[m] <= target) lo = m; else hi = m; }
  return lo + clamp((target - BD.l3[lo]) / Math.max(1e-9, BD.l3[hi] - BD.l3[lo]));
}
/** point on the border at fractional station f -> [x, y, z] */
export function borderPoint(BD, f) {
  const i = Math.min(BD.n - 2, Math.max(0, Math.floor(f))), u = clamp(f - i);
  return [lerp(BD.x[i], BD.x[i + 1], u), lerp(BD.y[i], BD.y[i + 1], u), lerp(BD.z[i], BD.z[i + 1], u)];
}
/** bead pop scale (0..~1.1) */
export const beadW = (t) => ease.outBack(clamp((t - TIMES.draw.t0) / TIMES.bead.dur));
export const beadE = (t) => ease.outBack(clamp((t - TIMES.draw.t1) / TIMES.bead.dur));
/** tint amounts */
export const tintN = (t) => tween(t, TIMES.tintN.t0, TIMES.tintN.dur);
export const tintS = (t) => tween(t, TIMES.tintS.t0, TIMES.tintS.dur);
/** north strength while the south arrives (1 = full) */
export function dimN(t) {
  const D = TIMES.dimN;
  return 1 - (1 - D.level) * smoothstep(D.t0, D.t1, t) * (1 - smoothstep(D.back0, D.back1, t));
}
/** label fade (0..1) and rise (m below its rest height) */
export function labelState(t, which) {
  const T = which === "north" ? TIMES.labelN : TIMES.labelS;
  const a = tween(t, T.t0, T.dur);
  return { a, drop: (1 - a) * T.rise };
}
/** amber pulse 0..1 */
export function pulseAt(t) {
  const P = TIMES.pulse;
  if (t < P.t0) return 0;
  const up = ease.outCubic(clamp((t - P.t0) / P.rise));
  const down = ease.inOutSine(clamp((t - P.t0 - P.rise - P.hold) / P.fall));
  return up * (1 - down);
}
/** sun direction (unit vector toward the sun): azimuth swings from west to north-west during the opening */
export const SUN = { el: 0.62, az0: -1.95, az1: -2.42 }; // azimuth in the xz plane: atan2(z, x) of the light direction
export function sunDir(t) {
  const u = ease.outCubic(clamp((t - TIMES.light.t0) / (TIMES.light.t1 - TIMES.light.t0)));
  const a = lerp(SUN.az0, SUN.az1, u), c = Math.cos(SUN.el);
  return [c * Math.cos(a), Math.sin(SUN.el), c * Math.sin(a)];
}

// ------------------------------------------------------------------------------------------------ the camera
// camAt(t) is a pure function: hand-set shots blended with eased weights. The pass rides a heavily smoothed copy of the
// border (a rail) and follows the pen head part of the way, so the head sweeps across the frame.
export const SHOTS = {
  open: { target: [-0.12, 0.05, 0.16], az: [-0.2, -0.1], el: 1.04, d: [7.25, 6.95], fov: 30 },
  pass: { el: 0.98, az: -0.24, d: [4.6, 4.35], follow: 0.6, ahead: 0.3, centre: [0.0, 0.08, 0.2], fov: 32, sigma: 0.75 },
  north: { target: [0.0, 0.05, -0.1], az: [-0.05, 0.03], el: 1.05, d: [6.95, 6.72], fov: 30 },
  south: { target: [0.1, 0.05, 0.22], az: [0.04, 0.1], el: 1.02, d: [6.7, 6.5], fov: 30 },
  hero: { target: [-0.14, 0.05, 0.22], az: [0.0, 0.03], el: 1.09, d: [7.92, 7.72], fov: 30 },
  blends: [[2.5, 3.55], [5.55, 6.75], [8.75, 9.75], [11.85, 13.25]],
};
const sph = (T, az, el, d) => [T[0] + d * Math.sin(az) * Math.cos(el), T[1] + d * Math.sin(el), T[2] + d * Math.cos(az) * Math.cos(el)];

/** rail: Gaussian-smoothed border (x, y, z) per station, flat-extrapolated past both ends */
function buildRail(BD, sigma) {
  const n = BD.n, ds = BD.L / (n - 1), sg = sigma / ds, R = Math.ceil(sg * 3);
  const rx = new Float64Array(n), ry = new Float64Array(n), rz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let ax = 0, ay = 0, az = 0, w = 0;
    for (let k = -R; k <= R; k++) {
      const j = Math.min(n - 1, Math.max(0, i + k)), wk = Math.exp(-0.5 * (k / sg) * (k / sg));
      ax += wk * BD.x[j]; ay += wk * BD.y[j]; az += wk * BD.z[j]; w += wk;
    }
    rx[i] = ax / w; ry[i] = ay / w; rz[i] = az / w;
  }
  return (f) => {
    const g = clamp(f, 0, n - 1), i = Math.min(n - 2, Math.floor(g)), u = g - i;
    return [lerp(rx[i], rx[i + 1], u), lerp(ry[i], ry[i + 1], u), lerp(rz[i], rz[i + 1], u)];
  };
}

export function makeCamera(BD) {
  const S = SHOTS, rail = buildRail(BD, S.pass.sigma);
  const shot = (Sh, t, t0, t1, e = "inOutSine") => {
    const u = ease[e](clamp((t - t0) / (t1 - t0)));
    return { pos: sph(Sh.target, lerp(Sh.az[0], Sh.az[1], u), Sh.el, lerp(Sh.d[0], Sh.d[1], u)), target: Sh.target, fov: Sh.fov };
  };
  const open = (t) => shot(S.open, t, 0, 3.6, "outSine"); // moving from the first frame
  const north = (t) => shot(S.north, t, 5.8, 9.4);
  const south = (t) => shot(S.south, t, 8.8, 12.4);
  const hero = (t) => shot(S.hero, t, 11.9, 15);
  const pass = (t) => {
    const P = S.pass, p = drawP(t);
    const f = headIndex(BD, p) + (P.ahead / BD.L) * (BD.n - 1);
    const r = rail(f);
    const tg = [lerp(P.centre[0], r[0], P.follow), lerp(P.centre[1], r[1], 0.5), lerp(P.centre[2], r[2], P.follow)];
    const u = clamp((t - 2.85) / 3.2);
    return { pos: sph(tg, P.az, P.el, lerp(P.d[0], P.d[1], u)), target: tg, fov: P.fov };
  };
  const mix = (A, B, w) => ({ pos: A.pos.map((v, k) => lerp(v, B.pos[k], w)), target: A.target.map((v, k) => lerp(v, B.target[k], w)), fov: lerp(A.fov, B.fov, w) });
  const [b1, b2, b3, b4] = S.blends;
  const wt = (t, b) => ease.inOutSine(clamp((t - b[0]) / (b[1] - b[0])));
  /** camAt(t) -> { pos, target, fov } */
  const camAt = (t) => {
    if (t < b1[0]) return open(t);
    if (t < b1[1]) return mix(open(t), pass(t), wt(t, b1));
    if (t < b2[0]) return pass(t);
    if (t < b2[1]) return mix(pass(t), north(t), wt(t, b2));
    if (t < b3[0]) return north(t);
    if (t < b3[1]) return mix(north(t), south(t), wt(t, b3));
    if (t < b4[0]) return south(t);
    if (t < b4[1]) return mix(south(t), hero(t), wt(t, b4));
    return hero(t);
  };
  return { camAt, rail };
}

// ------------------------------------------------------------------------------------------------ sound events
/** planEvents() -> [{ kind, t, dur? }] — every cue from the same TIMES as the picture */
export function planEvents() {
  const T = TIMES, ev = [];
  ev.push({ kind: "beadW", t: T.draw.t0 });
  ev.push({ kind: "scratch", t: T.draw.t0 + 0.02, dur: T.draw.t1 - T.draw.t0 - 0.04 });
  ev.push({ kind: "beadE", t: T.draw.t1 });
  ev.push({ kind: "swellN", t: T.tintN.t0 });
  ev.push({ kind: "labelN", t: T.labelN.t0 });
  ev.push({ kind: "swellS", t: T.tintS.t0 });
  ev.push({ kind: "labelS", t: T.labelS.t0 });
  ev.push({ kind: "chime", t: T.pulse.t0 + 0.12 });
  ev.push({ kind: "camDown", t: SHOTS.blends[0][0] });
  ev.push({ kind: "camUp", t: SHOTS.blends[1][0] + 0.1 });
  ev.push({ kind: "camLift", t: SHOTS.blends[3][0] });
  return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
}

/** buildAtlas() -> { grid, border, side, fp, labelY } (everything, once) */
export function buildAtlas() {
  const grid = buildGrid();
  const border = buildBorder(grid);
  const side = sideField(grid, border);
  return { grid, border, side, fp: fingerprint(border), labelY: { north: labelY(grid, LABELS.north), south: labelY(grid, LABELS.south) } };
}
/** atlas() -> the same buildAtlas() result for every caller in one page or process (memo of a constant input) */
let MEMO = null;
export const atlas = () => (MEMO ??= buildAtlas());

/** coastSamples(grid, every) -> [[x, y, z]...] points on the real coast (zero crossings of the field along rows/columns) */
export function coastSamples(grid, every = 6) {
  const out = [], { nx, nz, dx, dz, x0, z0, F } = grid;
  for (let j = 0; j < nz; j += every) for (let i = 0; i < nx - 1; i++) {
    const a = F[j * nx + i], b = F[j * nx + i + 1];
    if ((a > 0) !== (b > 0)) out.push([x0 + (i + a / (a - b)) * dx, ISLAND.cliff, z0 + j * dz]);
  }
  for (let i = 0; i < nx; i += every) for (let j = 0; j < nz - 1; j++) {
    const a = F[j * nx + i], b = F[(j + 1) * nx + i];
    if ((a > 0) !== (b > 0)) out.push([x0 + i * dx, ISLAND.cliff, z0 + (j + a / (a - b)) * dz]);
  }
  return out;
}
