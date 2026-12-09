// styles/strip-map/strip-plan.js — the planner for "Strip Map" (pure, Node-safe: no THREE, no window, no DOM).
// Imported by style.js (picture) AND by the demo's scene.config.js (camera fitting, SCORE), so sound and picture
// come from the same tables.
//
// The idea (an "exact warp"):
//   * The road is a smooth S given by its curvature k(s) (arc length s in [0, L]); its heading theta(s) is the integral.
//   * Every point of the rubber map band is addressed by road coordinates (s, d): arc length along the road and signed
//     distance from it. Its original position is P(s) + d·N(s) (N = left normal), which is exactly the inverse of the
//     nearest-point map for |d| < D < 1/k_max. The band mesh is generated directly on an (s, d) grid.
//   * Warp(e): the road unbends — every heading is scaled, theta_e(s) = (1 - e)·theta(s) — and the centreline is
//     re-integrated from the road's midpoint (which stays put). The band rides it: pos_e = P_e(s) + d·N_e(s), heights
//     kept. e = 0 is the original map; e = 1 is exactly (s - L/2, d) — the storyboard's straight strip. Along the way the
//     area element is (1 - (1 - e)·k(s)·d) ds dd > 0 for |d| < 1/k_max, so no triangle can flip (checked below).
//   * The far field (map outside |d| <= D) is not warped: it fades and sinks away before the pull starts.
// Everything time-dependent is a closed form of t: warpE(t), carS(t), hop(k, t), farFade(t), lift(t), ghost(t).
import { rng, clamp, smoothstep, hash01 } from "../../kit/time.js";
import { valueNoise2, fbm2 } from "../../kit/noise.js";

// ------------------------------------------------------------------ road (curvature profile)
export const ROAD = { L: 7.2, theta: 1.2, ramp: 0.1, width: 0.27, nf: 2880 };
export const BAND = { ns: 288, nd: 64, dr: 0.86 }; // D = dr / k_max
const L = ROAD.L, TH = ROAD.theta, RP = ROAD.ramp, NF = ROAD.nf;
const NB = BAND.ns, STEP = NF / NB, MIDF = NF / 2, DSF = L / NF;
const qf = (u) => smoothstep(0, RP, u) * (1 - smoothstep(0.5 - RP, 0.5, u));
/** peak curvature (1/m): the half-turn of 2·theta happens over (0.5 - ramp)·L of plateau-equivalent length */
export const KMAX = (2 * TH) / (L * (0.5 - RP));
export const RMIN = 1 / KMAX;
export const D = Math.round(BAND.dr * RMIN * 1e4) / 1e4;
/** curvature: negative over the first half (turns from +theta to -theta), positive over the second; 0 at ends and middle */
export const kappaAt = (s) => {
  const u = clamp(s / L);
  return u < 0.5 ? -KMAX * qf(u) : KMAX * qf(u - 0.5);
};
// heading on fine samples (trapezoid), first half integrated, second half mirrored -> exact point symmetry
const THF = new Float64Array(NF + 1);
{
  let th = TH, k0 = kappaAt(0);
  THF[0] = th;
  for (let i = 1; i <= MIDF; i++) {
    const k1 = kappaAt(i * DSF);
    th += 0.5 * (k0 + k1) * DSF;
    THF[i] = th;
    k0 = k1;
  }
  const drift = THF[MIDF] + TH; // quadrature error vs the exact -theta at the middle (~1e-7): spread it out linearly
  for (let i = 0; i <= MIDF; i++) THF[i] -= (drift * i) / MIDF;
  for (let i = 0; i < MIDF; i++) THF[NF - i] = THF[i]; // symmetric about the middle
  THF[MIDF] = -TH;
}
export const thetaAt = (s) => {
  const f = clamp(s / L) * NF, i = Math.min(NF - 1, Math.floor(f)), u = f - i;
  return THF[i] + (THF[i + 1] - THF[i]) * u;
};

// ------------------------------------------------------------------ warped centreline (band samples, NB + 1)
/** a reusable centreline buffer */
export const newLine = () => ({ x: new Float64Array(NB + 1), z: new Float64Array(NB + 1), c: new Float64Array(NB + 1), n: new Float64Array(NB + 1), e: NaN });
/**
 * lineAt(e, out): the centreline of the road at warp e (0 = original S, 1 = straight along +x), sampled at the band's
 * s-samples. Integrated outward from the midpoint (fixed at the origin) on the fine grid. c/n = cos/sin of heading.
 * Pure function of e (no state carried between calls: `out` is fully overwritten).
 */
export function lineAt(e, out = newLine()) {
  const k = 1 - e;
  let x = 0, z = 0, pc = Math.cos(k * THF[MIDF]), ps = Math.sin(k * THF[MIDF]);
  const im = MIDF / STEP;
  out.x[im] = 0; out.z[im] = 0; out.c[im] = pc; out.n[im] = ps;
  for (let i = MIDF + 1; i <= NF; i++) {
    const a = k * THF[i], c = Math.cos(a), s = Math.sin(a);
    x += 0.5 * (pc + c) * DSF; z += 0.5 * (ps + s) * DSF;
    pc = c; ps = s;
    if (i % STEP === 0) { const j = i / STEP; out.x[j] = x; out.z[j] = z; out.c[j] = c; out.n[j] = s; }
  }
  x = 0; z = 0; pc = Math.cos(k * THF[MIDF]); ps = Math.sin(k * THF[MIDF]);
  for (let i = MIDF - 1; i >= 0; i--) {
    const a = k * THF[i], c = Math.cos(a), s = Math.sin(a);
    x -= 0.5 * (pc + c) * DSF; z -= 0.5 * (ps + s) * DSF;
    pc = c; ps = s;
    if (i % STEP === 0) { const j = i / STEP; out.x[j] = x; out.z[j] = z; out.c[j] = c; out.n[j] = s; }
  }
  out.e = e;
  return out;
}
/** point at road coords (s, d) on a centreline: [x, z, heading]. N = (-sin, cos) (the +d side). */
export function pointAt(line, s, d = 0) {
  const f = clamp(s / L) * NB, i = Math.min(NB - 1, Math.floor(f)), u = f - i;
  let x = line.x[i] + (line.x[i + 1] - line.x[i]) * u, z = line.z[i] + (line.z[i + 1] - line.z[i]) * u;
  let c = line.c[i] + (line.c[i + 1] - line.c[i]) * u, n = line.n[i] + (line.n[i + 1] - line.n[i]) * u;
  const l = Math.hypot(c, n) || 1; c /= l; n /= l;
  // beyond the ends: continue straight along the end tangent (only used by the painted road extension)
  if (s < 0) { x += c * s; z += n * s; } else if (s > L) { x += c * (s - L); z += n * (s - L); }
  return [x - d * n, z + d * c, Math.atan2(n, c)];
}
export const LINE0 = lineAt(0);
export const LINE1 = lineAt(1);
/** original (map) position of road coords */
export const orig = (s, d = 0) => pointAt(LINE0, s, d);

// fine original centreline for nearest-point queries
const X0F = new Float64Array(NF + 1), Z0F = new Float64Array(NF + 1);
{
  let x = 0, z = 0;
  X0F[MIDF] = 0; Z0F[MIDF] = 0;
  for (let i = MIDF + 1; i <= NF; i++) { x += 0.5 * (Math.cos(THF[i - 1]) + Math.cos(THF[i])) * DSF; z += 0.5 * (Math.sin(THF[i - 1]) + Math.sin(THF[i])) * DSF; X0F[i] = x; Z0F[i] = z; }
  x = 0; z = 0;
  for (let i = MIDF - 1; i >= 0; i--) { x -= 0.5 * (Math.cos(THF[i + 1]) + Math.cos(THF[i])) * DSF; z -= 0.5 * (Math.sin(THF[i + 1]) + Math.sin(THF[i])) * DSF; X0F[i] = x; Z0F[i] = z; }
}
/**
 * roadCoords(x, z) -> { s, d }: nearest point on the ORIGINAL road (with straight extensions beyond both ends, so s may be
 * < 0 or > L). Coarse scan every 8 fine samples, refine ±16, then project on the segment.
 */
export function roadCoords(x, z) {
  let best = 1e18, bi = 0;
  for (let i = 0; i <= NF; i += 8) { const dx = x - X0F[i], dz = z - Z0F[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
  let s = 0, dd = 1e18;
  for (let i = Math.max(0, bi - 16); i < Math.min(NF, bi + 16); i++) {
    const ax = X0F[i], az = Z0F[i], bx = X0F[i + 1], bz = Z0F[i + 1];
    const vx = bx - ax, vz = bz - az, ll = vx * vx + vz * vz;
    const u = clamp(((x - ax) * vx + (z - az) * vz) / ll);
    const px = ax + vx * u, pz = az + vz * u, q = (x - px) ** 2 + (z - pz) ** 2;
    if (q < dd) { dd = q; s = (i + u) * DSF; }
  }
  // the extensions (rays) beyond the ends
  for (const [s0, sgn, i0] of [[0, -1, 0], [L, 1, NF]]) {
    const th = THF[i0], cx = Math.cos(th) * sgn, cz = Math.sin(th) * sgn;
    const u = (x - X0F[i0]) * cx + (z - Z0F[i0]) * cz;
    if (u > 0) { const px = X0F[i0] + cx * u, pz = Z0F[i0] + cz * u, q = (x - px) ** 2 + (z - pz) ** 2; if (q < dd) { dd = q; s = s0 + sgn * u; } }
  }
  const [px, pz, th] = pointAt(LINE0, s, 0);
  const d = -(x - px) * Math.sin(th) + (z - pz) * Math.cos(th);
  return { s, d };
}

// ------------------------------------------------------------------ the map rectangle (original coords)
/** band outline at a centreline: both edges (s samples) and the two end caps, as [x, z] */
export function outline(line, every = 8) {
  const out = [];
  for (let i = 0; i <= NB; i += every) { const s = (i / NB) * L; out.push(pointAt(line, s, -D).slice(0, 2), pointAt(line, s, D).slice(0, 2)); }
  for (let j = 0; j <= 8; j++) { const d = -D + (2 * D * j) / 8; out.push(pointAt(line, 0, d).slice(0, 2), pointAt(line, L, d).slice(0, 2)); }
  return out;
}
const MARGIN = 0.22;
export const RECT = (() => {
  const pts = outline(LINE0, 1);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const r = (v) => Math.round(v * 1000) / 1000;
  const x0 = r(Math.min(...xs) - MARGIN), x1 = r(Math.max(...xs) + MARGIN), z0 = r(Math.min(...zs) - MARGIN), z1 = r(Math.max(...zs) + MARGIN);
  return { x0, x1, z0, z1, w: r(x1 - x0), h: r(z1 - z0) };
})();
/** map texture UV of an original point (v = 0 at z1, the near edge, so canvas y = (z - z0)) */
export const uvOf = (x, z) => [(x - RECT.x0) / RECT.w, 1 - (z - RECT.z0) / RECT.h];

// ------------------------------------------------------------------ landmarks (road coords) and features
export const MARK_D = -0.46;
// order along the road; the bridge sits at the S's inflection (zero curvature) so the river crosses the strip square
export const LANDMARKS = [
  { id: "church", s: 0.18 * L, d: MARK_D, r: 0.3 },
  { id: "windmill", s: 0.34 * L, d: MARK_D, r: 0.26 },
  { id: "bridge", s: 0.5 * L, d: 0, r: 0.3 },
  { id: "waterTower", s: 0.68 * L, d: MARK_D, r: 0.24 },
  { id: "lighthouse", s: 0.86 * L, d: MARK_D - 0.04, r: 0.24 },
];
export const BRIDGE_K = 2;
export const ROAD_HALF = ROAD.width / 2;

// river: crosses the road at the bridge, square to it inside the band, meandering beyond to the map's top and bottom edges
export const RIVER_W = 0.2;
export const RIVER_DEPTH = 0.04;
const catmull = (pts, step = 0.03) => {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out.map(([x, z]) => [Math.round(x * 1e4) / 1e4, Math.round(z * 1e4) / 1e4]);
};
/** the river: square across the band at the inflection (exactly along N there), then curving to the top and bottom edges */
export const RIVER = (() => {
  const sB = LANDMARKS[BRIDGE_K].s, e = D + 0.04;
  const mid = [];
  for (let k = -e; k <= e + 1e-9; k += e / 6) mid.push(orig(sB, k).slice(0, 2));
  return catmull([[-1.38, RECT.z0 - 0.4], [-1.3, -1.75], [-1.22, -1.15], [-1.12, -0.62], ...mid, [1.18, 0.82], [1.12, 1.45], [1.24, 2.0], [1.2, RECT.z1 + 0.4]]);
})();

// sea: beyond a coast that hugs the far (-d) side of the second bowl and the run-out, then bends away to the top edge
export const COAST_D = -0.74;
export const COAST = (() => {
  const s0 = 0.6 * L, [ax, az] = orig(s0, COAST_D);
  const pts = [];
  for (let k = 3.2; k > 0.02; k -= 0.05) pts.push([ax - 0.06 * k + 0.03 * Math.sin(k * 3.1), az - k]); // up to beyond the top edge
  for (let s = s0; s <= L + 3.5; s += 0.04) {
    const [x, z] = orig(s, COAST_D + 0.035 * Math.sin(s * 4.1));
    pts.push([x, z]);
  }
  return pts.map(([x, z]) => [Math.round(x * 1e4) / 1e4, Math.round(z * 1e4) / 1e4]);
})();
/** closed sea polygon: coast + far corners on the sea side */
export const SEA_POLY = (() => {
  const c = COAST, a = c[0], b = c[c.length - 1];
  const far = 30;
  return [...c, [b[0] + far * 0.0, b[1] + far], [RECT.x1 + far, RECT.z1 + far], [RECT.x1 + far, RECT.z0 - far], [a[0], RECT.z0 - far]];
})();
function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function polyDist(poly, x, z) {
  let best = 1e18;
  for (let i = 0; i + 1 < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[i + 1], vx = bx - ax, vz = bz - az, ll = vx * vx + vz * vz || 1;
    const u = clamp(((x - ax) * vx + (z - az) * vz) / ll), px = ax + vx * u, pz = az + vz * u, q = (x - px) ** 2 + (z - pz) ** 2;
    if (q < best) best = q;
  }
  return Math.sqrt(best);
}
export const riverDist = (x, z) => polyDist(RIVER, x, z);
/** signed distance to the coast: > 0 at sea */
export const seaDist = (x, z) => (inPoly(SEA_POLY, x, z) ? 1 : -1) * polyDist(COAST, x, z);

// woods: blobs in road coords (band) and map coords (far field); tufts sit on them
export const WOODS = [
  { s: 0.73 * L, d: 0.5, rs: 0.6, rd: 0.3, seed: 1 }, // inside the second bowl
  { s: 0.08 * L, d: 0.55, rs: 0.36, rd: 0.24, seed: 2 },
  { s: 0.26 * L, d: -0.74, rs: 0.3, rd: 0.17, seed: 3 },
  { s: 0.41 * L, d: 0.6, rs: 0.3, rd: 0.22, seed: 4 },
  { s: 0.95 * L, d: 0.6, rs: 0.22, rd: 0.2, seed: 7 },
  { x: RECT.x0 + 0.75, z: RECT.z1 - 0.7, rx: 0.65, rz: 0.42, seed: 5 }, // far field: near-left corner
  { x: RECT.x1 - 0.9, z: RECT.z1 - 0.55, rx: 0.55, rz: 0.32, seed: 6 }, // far field: near-right
  { x: RECT.x0 + 0.9, z: RECT.z0 + 0.55, rx: 0.6, rz: 0.3, seed: 8 }, // far field: far-left corner
].map((w) => {
  if (w.x !== undefined) return { ...w, rot: 0 };
  const [x, z, th] = orig(w.s, w.d);
  // ellipse aligned with the road there
  return { x, z, rx: w.rs, rz: w.rd, rot: th, seed: w.seed };
});
export function woodAt(x, z) {
  for (const w of WOODS) {
    const dx = x - w.x, dz = z - w.z, c = Math.cos(w.rot), s = Math.sin(w.rot);
    const u = (dx * c + dz * s) / w.rx, v = (-dx * s + dz * c) / w.rz;
    const r = Math.sqrt(u * u + v * v);
    if (r > 1.4) continue;
    const n = valueNoise2(x * 5.5 + w.seed * 7.1, z * 5.5, 4400 + w.seed) * 0.5 + valueNoise2(x * 11, z * 11, 4500 + w.seed) * 0.25;
    if (r < 0.78 + n * 0.55) return true;
  }
  return false;
}

// fields: a jittered-grid Voronoi patchwork over the map; hedges where two cells meet
export const FIELD = { cu: 0.82, cv: 0.5, rot: 0.3, jit: 0.42 };
const FCs = Math.cos(FIELD.rot), FSn = Math.sin(FIELD.rot);
const toFU = (x, z) => [(x * FCs + z * FSn) / FIELD.cu, (-x * FSn + z * FCs) / FIELD.cv];
export const FIELDS = (() => {
  const cs = [[RECT.x0, RECT.z0], [RECT.x1, RECT.z0], [RECT.x0, RECT.z1], [RECT.x1, RECT.z1]].map(([x, z]) => toFU(x, z));
  const u0 = Math.floor(Math.min(...cs.map((c) => c[0]))) - 2, u1 = Math.ceil(Math.max(...cs.map((c) => c[0]))) + 2;
  const v0 = Math.floor(Math.min(...cs.map((c) => c[1]))) - 2, v1 = Math.ceil(Math.max(...cs.map((c) => c[1]))) + 2;
  const nu = u1 - u0, nv = v1 - v0;
  const su = new Float64Array(nu * nv), sv = new Float64Array(nu * nv), col = new Uint8Array(nu * nv);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const k = j * nu + i;
    su[k] = u0 + i + 0.5 + FIELD.jit * (hash01(i, j, 17301) - 0.5);
    sv[k] = v0 + j + 0.5 + FIELD.jit * (hash01(i, j, 17302) - 0.5);
    col[k] = Math.floor(hash01(i, j, 17303) * 7);
  }
  return { nu, nv, u0, v0, su, sv, col };
})();
/** fieldAt(x, z) -> { k: cell index, col, edge: distance margin to the nearest field boundary (m) } */
export function fieldAt(x, z) {
  const F = FIELDS, [u, v] = toFU(x, z), ci = Math.floor(u) - F.u0, cj = Math.floor(v) - F.v0;
  let d1 = 1e9, d2 = 1e9, k1 = 0;
  for (let j = cj - 2; j <= cj + 2; j++) {
    if (j < 0 || j >= F.nv) continue;
    for (let i = ci - 2; i <= ci + 2; i++) {
      if (i < 0 || i >= F.nu) continue;
      const k = j * F.nu + i, du = (u - F.su[k]) * FIELD.cu, dv = (v - F.sv[k]) * FIELD.cv, q = du * du + dv * dv;
      if (q < d1) { d2 = d1; d1 = q; k1 = k; } else if (q < d2) d2 = q;
    }
  }
  return { k: k1, col: F.col[k1], edge: (Math.sqrt(d2) - Math.sqrt(d1)) * 0.5 };
}

// ------------------------------------------------------------------ relief (heights above the desk, metres)
export const H0 = 0.07; // map slab thickness at the sea-level plain
const HILLS = [
  { s: 0.34 * L, d: -0.62, r: 0.7, h: 0.075 }, // windmill hill
  { s: 0.62 * L, d: 0.68, r: 0.7, h: 0.05 },
  { s: 0.12 * L, d: -0.75, r: 0.7, h: 0.055 },
  { s: 0.86 * L, d: 0.75, r: 0.6, h: 0.05 },
].map((h) => { const [x, z] = orig(h.s, h.d); return { ...h, x, z }; });
const terrain = (x, z) => {
  let h = 0;
  for (const p of HILLS) { const q = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); if (q < 4) h += p.h * Math.exp(-q * 1.6); }
  h += 0.03 * (fbm2(x * 0.55 + 31.7, z * 0.55 + 12.2, { seed: 1731, octaves: 3 }) - 0.45);
  return h;
};
/** road surface height at arc length s (terrain under the centreline, river ignored) */
const roadH = (s) => { const [x, z] = orig(clamp(s, -2, L + 2), 0); return H0 + terrain(x, z) + 0.008; };
export const roadHeight = roadH;
/**
 * heightAt(x, z, s, d): top of the map at an original point with road coords (s, d). Sea and river are sunk, the road
 * is a flat raised ribbon that bridges the river.
 */
export function heightAt(x, z, s, d) {
  let h = H0 + terrain(x, z);
  const sd = seaDist(x, z);
  const sea = smoothstep(-0.07, 0.03, sd);
  h = h * (1 - sea) + (H0 - 0.022) * sea;
  const rw = 1 - smoothstep(ROAD_HALF + 0.01, ROAD_HALF + 0.12, Math.abs(d));
  if (rw > 0) h = h * (1 - rw) + roadH(s) * rw;
  // the river channel cuts through everything, the road included (the bridge deck spans it)
  const rd = riverDist(x, z);
  h -= RIVER_DEPTH * (1 - smoothstep(RIVER_W * 0.5 - 0.02, RIVER_W * 0.5 + 0.07, rd));
  return h;
}

// ------------------------------------------------------------------ band mesh layout (built once)
export const ND = BAND.nd;
export const bandS = (i) => (i / NB) * L;
export const bandD = (j) => -D + (2 * D * j) / ND;
/** per-vertex static data: s, d, height, uv (original coords). Index = i * (ND + 1) + j. */
export function bandLayout() {
  const n = (NB + 1) * (ND + 1);
  const S = new Float32Array(n), Dd = new Float32Array(n), Hh = new Float32Array(n), UV = new Float32Array(n * 2);
  for (let i = 0; i <= NB; i++) for (let j = 0; j <= ND; j++) {
    const k = i * (ND + 1) + j, s = bandS(i), d = bandD(j);
    const [x, z] = pointAt(LINE0, s, d);
    S[k] = s; Dd[k] = d; Hh[k] = heightAt(x, z, s, d);
    const [u, v] = uvOf(x, z); UV[2 * k] = u; UV[2 * k + 1] = v;
  }
  const idx = [];
  for (let i = 0; i < NB; i++) for (let j = 0; j < ND; j++) {
    const a = i * (ND + 1) + j, b = a + ND + 1, c = b + 1, e = a + 1;
    idx.push(a, e, b, b, e, c); // winding: up-facing (checked by flippedCount at e = 0)
  }
  return { n, S, D: Dd, H: Hh, UV, index: idx, ns: NB, nd: ND };
}

/** count band triangles whose 2D (x, z) orientation flips (or collapses) at warp e — must be 0 for every e */
export function flippedCount(eList = Array.from({ length: 49 }, (_, k) => -0.06 + (k / 48) * 1.12)) {
  const lay = { NB, ND };
  let flips = 0, minRatio = Infinity;
  const area = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const ref = [];
  // reference orientation sign at e = 0
  for (const e of eList) {
    const line = lineAt(e);
    const P = new Float64Array((lay.NB + 1) * (lay.ND + 1) * 2);
    for (let i = 0; i <= lay.NB; i++) for (let j = 0; j <= lay.ND; j++) {
      const k = i * (lay.ND + 1) + j, d = bandD(j), c = line.c[i], n = line.n[i];
      P[2 * k] = line.x[i] - d * n; P[2 * k + 1] = line.z[i] + d * c;
    }
    let t = 0;
    for (let i = 0; i < lay.NB; i++) for (let j = 0; j < lay.ND; j++) {
      const a = i * (lay.ND + 1) + j, b = a + lay.ND + 1, c = b + 1, f = a + 1;
      for (const [p, q, r] of [[a, f, b], [b, f, c]]) {
        const A = area(P[2 * p], P[2 * p + 1], P[2 * q], P[2 * q + 1], P[2 * r], P[2 * r + 1]);
        if (ref.length < 2 * lay.NB * lay.ND) ref.push(A);
        else {
          const R = A / ref[t];
          if (!(R > 0)) flips++;
          if (R < minRatio) minRatio = R;
        }
        t++;
      }
    }
  }
  return { flips, minAreaRatio: Math.round(minRatio * 1000) / 1000, samples: eList.length };
}

// ------------------------------------------------------------------ tufts (trees): band tufts ride the warp, far ones fade
export function tuftPlan() {
  const R = rng(17377), out = [];
  const step = 0.105;
  for (const w of WOODS) {
    const ext = Math.max(w.rx, w.rz) * 1.5;
    for (let gz = -ext; gz <= ext; gz += step) for (let gx = -ext; gx <= ext; gx += step) {
      const x = w.x + gx + (R.next() - 0.5) * step * 0.8, z = w.z + gz + (R.next() - 0.5) * step * 0.8;
      const r = 0.045 + R.next() * 0.03, hs = 0.8 + R.next() * 0.5, col = Math.floor(R.next() * 3);
      if (x < RECT.x0 + 0.08 || x > RECT.x1 - 0.08 || z < RECT.z0 + 0.08 || z > RECT.z1 - 0.08) continue;
      if (!woodAt(x, z)) continue;
      const { s, d } = roadCoords(x, z);
      if (Math.abs(d) < ROAD_HALF + 0.09 && s > -0.5 && s < L + 0.5) continue;
      if (riverDist(x, z) < RIVER_W * 0.5 + 0.06) continue;
      if (seaDist(x, z) > -0.06) continue;
      if (LANDMARKS.some((m) => { const [mx, mz] = orig(m.s, m.d); return Math.hypot(x - mx, z - mz) < m.r + 0.06; })) continue;
      const inBand = s > 0.04 && s < L - 0.04 && Math.abs(d) < D - 0.07;
      const outBand = !(s > -0.1 && s < L + 0.1 && Math.abs(d) < D + 0.1);
      if (!inBand && !outBand) continue;
      out.push({ x, z, s, d, r, hs, col, band: inBand, h: heightAt(x, z, s, d) });
    }
  }
  return out;
}

// ------------------------------------------------------------------ far field (the map outside the band)
/** grid over RECT; vertices inside the band drop below the desk; triangles wholly inside the band are skipped */
export function farLayout(cell = 0.045) {
  const nx = Math.ceil(RECT.w / cell), nz = Math.ceil(RECT.h / cell);
  const n = (nx + 1) * (nz + 1);
  const P = new Float32Array(n * 3), UV = new Float32Array(n * 2), B = new Float32Array(n);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, x = RECT.x0 + (i / nx) * RECT.w, z = RECT.z0 + (j / nz) * RECT.h;
    const { s, d } = roadCoords(x, z);
    // signed distance to the band (< 0 inside): the far field's fragments with B < 0 are discarded, so the two never overlap
    B[k] = Math.max(Math.abs(d) - D, -s, s - L);
    P[3 * k] = x; P[3 * k + 1] = heightAt(x, z, s, d); P[3 * k + 2] = z;
    const [u, v] = uvOf(x, z); UV[2 * k] = u; UV[2 * k + 1] = v;
  }
  const idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
    if (!(B[a] < -0.02 && B[b] < -0.02 && B[c] < -0.02)) idx.push(a, c, b);
    if (!(B[b] < -0.02 && B[c] < -0.02 && B[e] < -0.02)) idx.push(b, c, e);
  }
  return { nx, nz, P, UV, B, index: idx };
}

// ------------------------------------------------------------------ timeline (closed forms of t)
export const T = {
  farFade: [3.0, 3.6], // far field fades and sinks
  lift: [3.05, 3.9], // band rises a little off the desk
  warp: [3.25, 8.35], // e: 0 -> 1 (slow start, faster in beat 3)
  wobble: { amp: 0.045, period: 0.44, decay: 0.21 },
  car1: [0.0, 3.2, 0.015 * L, 0.13 * L],
  hops: [9.45, 9.95, 10.45, 10.95, 11.45],
  carEnd: [12.05, 0.895 * L],
  hopDur: 0.5,
  hopH: 0.13,
  ghost: [12.2, 12.85],
  clamps: [3.0, 3.3], // the two end clamps snap on as the pull begins
  sail: 1.7, // windmill sail speed (rad/s)
};
export const WARP_POW = 1.5;
/** warp amount e(t): 0 before the pull, a skewed smoothstep to 1 at T.warp[1], then a short rubbery wobble */
export function warpE(t) {
  const [a, b] = T.warp;
  if (t <= a) return 0;
  if (t < b) { const u = Math.pow((t - a) / (b - a), WARP_POW); return u * u * (3 - 2 * u); }
  const W = T.wobble, v = t - b;
  return 1 + W.amp * Math.sin((2 * Math.PI * v) / W.period) * Math.exp(-v / W.decay);
}
/** the time the road first becomes straight (the thud) */
export const STRAIGHT_T = T.warp[1];
export const farFade = (t) => 1 - smoothstep(T.farFade[0], T.farFade[1], t);
export const farSink = (t) => 0.06 * smoothstep(T.farFade[0], T.farFade[1] + 0.1, t);
export const lift = (t) => 0.035 * smoothstep(T.lift[0], T.lift[1], t);
const hermite = (t, t0, t1, p0, p1, v0, v1) => {
  const h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * v0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * h * v1;
};
/** car arc length: runs the first bend in beat 1, parks through the warp, drives past every landmark in beat 4 */
export function carS(t) {
  const [a, b, s0, s1] = T.car1;
  if (t <= a) return s0;
  if (t < b) { const u = (t - a) / (b - a); return s0 + (s1 - s0) * (0.5 - 0.5 * Math.cos(Math.PI * u)); }
  const H = T.hops, S = LANDMARKS.map((m) => m.s);
  const tk = [9.0, ...H, T.carEnd[0]], sk = [s1, ...S, T.carEnd[1]];
  const knots = tk.map((t, k) => [t, sk[k], k === 0 || k === tk.length - 1 ? 0 : (sk[k + 1] - sk[k - 1]) / (tk[k + 1] - tk[k - 1])]);
  if (t <= knots[0][0]) return s1;
  for (let k = 0; k + 1 < knots.length; k++) {
    const [ta, pa, va] = knots[k], [tb, pb, vb] = knots[k + 1];
    if (t < tb) return hermite(t, ta, tb, pa, pb, va, vb);
  }
  return T.carEnd[1];
}
/** hop of landmark k: { y, sq } — a parabola up T.hopH with a squash on landing (0 outside the hop) */
export function hop(k, t) {
  const t0 = T.hops[k], u = (t - t0) / T.hopDur;
  if (u <= 0 || u >= 1.35) return { y: 0, sq: 1 };
  if (u < 1) return { y: T.hopH * 4 * u * (1 - u), sq: 1 + 0.08 * Math.sin(Math.PI * u) };
  const v = (u - 1) / 0.35;
  return { y: 0, sq: 1 - 0.14 * Math.sin(Math.PI * v) };
}
export const ghostOn = (t) => smoothstep(T.ghost[0], T.ghost[1], t);
export const clampOn = (t) => clamp((t - T.clamps[0]) / (T.clamps[1] - T.clamps[0]));
export const sailAngle = (t) => T.sail * t;

// ------------------------------------------------------------------ fingerprint (Node and page must agree)
export function fingerprint() {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  mix(D * 100); mix(RECT.w * 100); mix(RECT.h * 100);
  for (let i = 0; i <= NB; i += 12) { mix(LINE0.x[i] * 100); mix(LINE0.z[i] * 100); }
  for (const e of [0.25, 0.5, 0.75]) { const l = lineAt(e); for (let i = 0; i <= NB; i += 24) { mix(l.x[i] * 100); mix(l.z[i] * 100); } }
  for (const t of [0, 4, 6, 7.2, 8.6, 9.7, 11, 13]) { mix(warpE(t) * 1000); mix(carS(t) * 100); }
  mix(RIVER.length); mix(COAST.length);
  return (h >>> 0).toString(16).padStart(8, "0");
}
