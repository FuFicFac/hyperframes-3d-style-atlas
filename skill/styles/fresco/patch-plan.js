// styles/fresco/patch-plan.js — THREE-free planner for the "Fresco" style (Node-safe, seeded).
// No Math.sin / cos / exp / pow / atan2 / hypot in any decision: the artwork, the patch seams, the trowel rows and the
// brush strokes use sinP / cosP (polynomials) and squared distances only, so Node (SCORE) and Chrome (picture) build
// bit-identical plans. The demo records plan.fingerprint() and checks it in both.
//
// Units: WALL METRES. The picture centre is the origin, x right, y up, the wall faces +Z. The artwork is drawn in
// "picture units" (2.4 x 1.35, generic landscape: sky, sun, far hills, two cypresses, an arcade with a tower, a tree,
// near hills, an ochre field with a path, a painted border) and scaled to cfg.picture.w metres.
//
//   createPatchPlan(cfg) -> plan
//     plan.lines             sinopia polylines [{ pts, cum, len, t0, dur }]: they sketch themselves on, by arc length
//     plan.patches[k]        day-patches (giornate): { k, plaster:[t0,t1], paint:[t0,t1], dryStart, drySpan, rows, strokes,
//                            vTrowel, vBrush, bbox, area }. Seams follow the picture's outlines, offset by a seeded wobble.
//     plan.trowelAt(t)       { visible, x, y, lift, s (signed lean / leading edge), patch }
//     plan.brushAt(t)        { visible, x, y, lift, theta (row angle), s (signed lean), region, contact }
//     plan.wetAt(k, t, dn)   wetness 0..1 at normalised inner distance dn (0 = patch edge, 1 = deepest) — the shader's form
//     plan.events()          sound events  ·  plan.bake(nx, ny)  per-texel tables for the shader  ·  plan.fingerprint()
// Every brush stroke must end while its patch is still wet (wetAt >= cfg.wetMin at the patch EDGE, which dries first):
// createPatchPlan throws otherwise.
import { clamp, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

// ---------------------------------------------------------------- deterministic trig (arithmetic only)
const PI = Math.PI, TAU = 2 * Math.PI, HP = Math.PI / 2;
export function sinP(x) {
  let r = x - TAU * Math.round(x / TAU);
  if (r > HP) r = PI - r; else if (r < -HP) r = -PI - r;
  const r2 = r * r;
  return r * (1 - (r2 / 6) * (1 - (r2 / 20) * (1 - (r2 / 42) * (1 - (r2 / 72) * (1 - (r2 / 110) * (1 - r2 / 156))))));
}
export const cosP = (x) => sinP(x + HP);
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- the artwork (picture units, 2.4 x 1.35)
export const REGION = { sky: 0, sun: 1, far: 2, cypress: 3, near: 4, wall: 5, roof: 6, opening: 7, crown: 8, trunk: 9, ground: 10, path: 11, borderH: 12, borderV: 13 };
export const REGION_NAMES = Object.keys(REGION);
// which band of the wall a region belongs to: 0 upper (sky), 1 middle (hills, buildings, tree), 2 lower (field)
const ZONE = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, -1, -1];

export const DESIGN = {
  unitW: 2.4, unitH: 1.35, border: 0, // a painted border band (picture units); 0 = none
  sun: [-0.64, 0.46, 0.068],
  crown: [[0.62, 0.2, 0.2], [0.47, 0.11, 0.14], [0.77, 0.11, 0.15], [0.55, 0.32, 0.13], [0.71, 0.31, 0.12], [0.63, 0.03, 0.13]],
  trunk: { y0: -0.395, y1: 0.0, xb: [0.6, 0.665], xt: [0.628, 0.648] },
  tower: { x: [-0.93, -0.74], top: 0.25, roofX: [-0.955, -0.715], apex: 0.34 },
  arcade: { x: [-0.74, -0.2], eave: 0.02 },
  roof: { y: [0.02, 0.075], xb: [-0.77, -0.17], xt: [-0.745, -0.195] },
  arches: { c: [-0.635, -0.47, -0.305], hw: 0.058, spring: -0.2 },
  towerWin: { c: -0.835, spring: 0.11, bottom: 0.05, hw: 0.024 },
  windows: { c: [-0.635, -0.47, -0.305], y: [-0.08, -0.03], hw: 0.017 },
  cypress: [[-0.6, 0.075, 0.03, 0.095], [-0.525, 0.06, 0.025, 0.078]], // x, height of centre above the far line, rx, ry
  path: { top: -0.47, bottom: 0.18, hw0: 0.022, hw1: 0.12 },
  seamB: [-0.36, 0.03, 8, 1.3], // upper band: P1 | P2
  seamC: [0.06, 0.035, 10, 0.4], // middle band: P3 | P4
};
const D = DESIGN;
export const farLine = (px) => 0.085 + 0.085 * sinP(2.2 * px + 0.5) + 0.03 * sinP(4.7 * px + 1.9);
export const nearLine = (px) => -0.15 + 0.055 * sinP(1.6 * px - 0.6) + 0.028 * sinP(3.7 * px + 2.4);
export const groundLine = (px) => -0.36 + 0.018 * sinP(2.6 * px + 0.3);
const CYP = D.cypress.map(([x, dy, rx, ry]) => [x, farLine(x) + dy, rx, ry]);
const seamB = (py) => D.seamB[0] + D.seamB[1] * sinP(D.seamB[2] * py + D.seamB[3]);
const seamC = (py) => D.seamC[0] + D.seamC[1] * sinP(D.seamC[2] * py + D.seamC[3]);

function buildingAt(px, py, g) {
  const T = D.tower, A = D.arcade, R = D.roof;
  if (py < g) return -1;
  // openings first (they are holes in the walls)
  const W = D.windows;
  for (const c of D.arches.c) {
    const dx = px - c;
    if (dx > -D.arches.hw && dx < D.arches.hw) {
      if (py < D.arches.spring) return REGION.opening;
      const dy = py - D.arches.spring;
      if (dx * dx + dy * dy < D.arches.hw * D.arches.hw) return REGION.opening;
    }
  }
  for (const c of W.c) if (px > c - W.hw && px < c + W.hw && py > W.y[0] && py < W.y[1]) return REGION.opening;
  {
    const w = D.towerWin, dx = px - w.c;
    if (dx > -w.hw && dx < w.hw && py > w.bottom) {
      if (py < w.spring) return REGION.opening;
      const dy = py - w.spring;
      if (dx * dx + dy * dy < w.hw * w.hw) return REGION.opening;
    }
  }
  // tower + its pyramid roof
  if (px > T.x[0] && px < T.x[1] && py < T.top) return REGION.wall;
  if (py >= T.top && py < T.apex) {
    const cx = (T.roofX[0] + T.roofX[1]) / 2, hw = (T.roofX[1] - T.roofX[0]) / 2;
    const ax = px - cx < 0 ? cx - px : px - cx;
    if (ax < hw && py < T.apex - ((T.apex - T.top) * ax) / hw) return REGION.roof;
  }
  // arcade wall + roof slab
  if (px > A.x[0] && px < A.x[1] && py < A.eave) return REGION.wall;
  if (py >= R.y[0] && py < R.y[1]) {
    const u = (py - R.y[0]) / (R.y[1] - R.y[0]);
    if (px > R.xb[0] + (R.xt[0] - R.xb[0]) * u && px < R.xb[1] + (R.xt[1] - R.xb[1]) * u) return REGION.roof;
  }
  return -1;
}

/** regionAt(px, py, noBorder?, lines?) -> REGION id (picture units). lines = [far, near, ground] at px (cache) */
export function regionAt(px, py, noBorder = false, lines = null) {
  if (!noBorder && D.border > 0) {
    const bx = D.unitW / 2 - D.border, by = D.unitH / 2 - D.border;
    if (py > by || py < -by) return REGION.borderH;
    if (px > bx || px < -bx) return REGION.borderV;
  }
  let dx = px - D.sun[0], dy = py - D.sun[1];
  if (dx * dx + dy * dy < D.sun[2] * D.sun[2]) return REGION.sun;
  if (px > 0.3 && px < 0.95 && py > -0.12 && py < 0.48) {
    for (const c of D.crown) { dx = px - c[0]; dy = py - c[1]; if (dx * dx + dy * dy < c[2] * c[2]) return REGION.crown; }
  }
  const T = D.trunk;
  if (py > T.y0 && py < T.y1 && px > 0.59 && px < 0.67) {
    const s = (py - T.y0) / (T.y1 - T.y0);
    if (px > T.xb[0] + (T.xt[0] - T.xb[0]) * s && px < T.xb[1] + (T.xt[1] - T.xb[1]) * s) return REGION.trunk;
  }
  const g = lines ? lines[2] : groundLine(px);
  if (px > -0.96 && px < -0.16 && py < 0.35) { const b = buildingAt(px, py, g); if (b >= 0) return b; }
  for (const [cx, cy, rx, ry] of CYP) {
    dy = (py - cy) / ry;
    const r = rx * (dy > 0 ? 1 - 0.55 * dy : 1);
    dx = (px - cx) / r;
    if (dx * dx + dy * dy < 1) return REGION.cypress;
  }
  if (py > (lines ? lines[0] : farLine(px))) return REGION.sky;
  if (py > (lines ? lines[1] : nearLine(px))) return REGION.far;
  if (py > g) return REGION.near;
  const P = D.path, s = (g - py) / (g + D.unitH / 2);
  if (s > 0) {
    const cx = P.top + (P.bottom - P.top) * s * (0.55 + 0.45 * s) + 0.05 * sinP(5 * s);
    const hw = P.hw0 + (P.hw1 - P.hw0) * s;
    if (px > cx - hw && px < cx + hw) return REGION.path;
  }
  return REGION.ground;
}

/** patchAt(px, py, seed, wobble, rank?) -> 0..4, or -1 outside the picture (picture units). rank[k] = when patch k is laid:
 *  near a seam the LATER patch takes the sliver (a day-patch is cut along the outline of what comes next) */
const zonePatch = (z, px, py) => (z === 0 ? (px < seamB(py) ? 0 : 1) : z === 1 ? (px < seamC(py) ? 2 : 3) : 4);
export function patchAt(px, py, seed, wobble, rank = [0, 1, 2, 3, 4]) {
  const ax = px < 0 ? -px : px, ay = py < 0 ? -py : py;
  if (ax > D.unitW / 2 - 0.01 || ay > D.unitH / 2 - 0.01) {
    const ex = 0.008 * (2 * valueNoise2(py * 6 + 3, 1.5, seed + 5) - 1), ey = 0.008 * (2 * valueNoise2(px * 6 + 7, 4.5, seed + 6) - 1);
    if (ax > D.unitW / 2 + ex || ay > D.unitH / 2 + ey) return -1;
  }
  // probe a little off the point so the seams run near, not exactly on, the outlines (seeded, smooth)
  const ox = wobble * (2 * valueNoise2(px * 7 + 11, py * 7, seed) - 1);
  const oy = wobble * (2 * valueNoise2(px * 7, py * 7 + 23, seed + 1) - 1);
  const qx = clamp(px + ox, -D.unitW / 2 + 0.06, D.unitW / 2 - 0.06), qy = clamp(py + oy, -D.unitH / 2 + 0.06, D.unitH / 2 - 0.06);
  const k1 = zonePatch(ZONE[regionAt(qx, qy, true)], px, py);
  const k2 = zonePatch(ZONE[regionAt(clamp(px, -D.unitW / 2 + 0.06, D.unitW / 2 - 0.06), clamp(py, -D.unitH / 2 + 0.06, D.unitH / 2 - 0.06), true)], px, py);
  return rank[k2] > rank[k1] ? k2 : k1;
}

// ---------------------------------------------------------------- defaults
export const PAINT_ORDER = ["sky", "sun", "far", "cypress", "near", "wall", "opening", "roof", "crown", "trunk", "ground", "path", "borderH", "borderV"].map((n) => REGION[n]);
export const PLAN_DEFAULTS = {
  seed: 195,
  picture: { w: 2.0, bakeMargin: 0.15, arricioMargin: 0.09 },
  grid: 0.006, // planning grid (m)
  seamWobble: 0.012, // picture units
  // sinopia: lines sketch themselves on with `pens` pens in parallel inside [start, end]
  sinopia: { start: 0.15, end: 2.7, pens: 3, gap: 0.05, width: 0.0085 },
  trowel: { rowH: [0.12, 0.2, 0.2, 0.2, 0.2], pad: 0.035, enter: 0.36, leave: 0.34, hopBase: 0.05, hopSpeed: 7, hopScale: [1, 0.6, 0.6, 0.6, 0.6], hopShare: 0.3, hopLift: 0.03, idleGap: 1.3, travelLift: 0.04 },
  brush: { width: 0.1, pad: 0.012, enter: 0.36, leave: 0.34, hopBase: 0.04, hopSpeed: 8, hopScale: [1, 0.6, 0.6, 0.6, 0.6], hopShare: 0.3, hopLift: 0.025, idleGap: 1.3, travelLift: 0.05, wobble: 0.005, splitGap: 0.05, spacingMul: [1, 1.5, 1.5, 1.5, 1.5],
    minArea: 0.006 }, // m²: smaller slivers of a region inside a patch get no strokes of their own (painted with the patch's main frame)
  // per-region brush row spacing (m) and stroke angle (rad, in the wall plane)
  spacing: { sky: 0.14, sun: 0.07, far: 0.12, cypress: 0.05, near: 0.13, wall: 0.11, opening: 0.1, roof: 0.06, crown: 0.13, trunk: 0.05, ground: 0.2, path: 0.09, borderH: 0.06, borderV: 0.06 },
  frameOf: { opening: "wall" }, // regions painted with another region's strokes (their own colour)
  angle: { sky: 0.04, sun: 0, far: 0.12, cypress: 1.5708, near: -0.07, wall: 1.5708, opening: 1.5708, roof: 0.0, crown: 0.7, trunk: 1.5708, ground: 0.05, path: 0.55, borderH: 0, borderV: 1.5708 },
  bleed: 0.6, // m/s: how fast pigment spreads sideways beyond the brush into the wet plaster
  front: 0.025, // s: ragged-front jitter
  // per-patch windows (s): plaster [t0, t1], paint [t0, t1], dry start + span (edges first, centre last)
  patches: [
    { plaster: [2.9, 5.35], paint: [5.6, 8.3], dry: [8.85, 1.1] },
    { plaster: [6.9, 8.35], paint: [8.45, 9.9], dry: [10.3, 0.8] },
    { plaster: [8.5, 9.6], paint: [9.95, 10.95], dry: [11.25, 0.8] },
    { plaster: [9.75, 10.8], paint: [11.05, 11.95], dry: [12.2, 0.75] },
    { plaster: [10.95, 11.9], paint: [12.05, 12.95], dry: [13.1, 0.7] },
  ],
  dryLen: 0.45, preDry: 1.0, preK: 0.18, wetMin: 0.6, dryJitter: 0.3,
  hand: 0.005, // picture units: outline wobble of the painted shapes (bake only)
  patchTone: 0.025, // each day's mix of pigment is a touch lighter or darker (the seams read faintly)
  park: { trowel: [2.5, 0.25, 0.14], brush: [2.5, 0.35, 0.16] }, // [x, y, lift]: off to the right, skimming the wall
};

function merge(a, b) {
  if (b === undefined) return a;
  if (Array.isArray(a) || Array.isArray(b) || typeof a !== "object" || typeof b !== "object" || a === null || b === null) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = merge(a[k], b[k]);
  return o;
}

// ---------------------------------------------------------------- the plan
export function createPatchPlan(cfgIn = {}) {
  const cfg = merge(PLAN_DEFAULTS, cfgIn);
  const S = cfg.picture.w / D.unitW; // metres per picture unit
  const HW = cfg.picture.w / 2, HH = (D.unitH * S) / 2;
  const regionM = (x, y) => regionAt(x / S, y / S);
  const NP = cfg.patches.length;
  const rank = cfg.patches.map((P) => P.plaster[0]);
  const patchM = (x, y) => patchAt(x / S, y / S, cfg.seed, cfg.seamWobble, rank);

  // ---- coarse planning grid over the picture
  const g = cfg.grid, gx = Math.round((2 * HW) / g), gy = Math.round((2 * HH) / g);
  const samples = []; // per (patch, region): [x, y, ...]
  const perPatch = Array.from({ length: NP }, () => []);
  const per = Array.from({ length: NP }, () => Array.from({ length: REGION_NAMES.length }, () => []));
  for (let j = 0; j < gy; j++) {
    const y = -HH + (j + 0.5) * g;
    for (let i = 0; i < gx; i++) {
      const x = -HW + (i + 0.5) * g;
      const k = patchM(x, y);
      if (k < 0) continue;
      const r = regionM(x, y);
      perPatch[k].push(x, y);
      per[k][r].push(x, y);
    }
  }
  samples.length = 0;

  // ---- trowel rows (horizontal serpentine, top to bottom) per patch
  const T = cfg.trowel, B = cfg.brush;
  const patches = cfg.patches.map((P, k) => {
    const pts = perPatch[k];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    const yTop = y1 + g / 2, yBot = y0 - g / 2;
    const n = Math.max(1, Math.ceil((yTop - yBot) / T.rowH[k] - 1e-9)), h = (yTop - yBot) / n;
    const rows = Array.from({ length: n }, (_, j) => ({ j, y: yTop - (j + 0.5) * h, x0: Infinity, x1: -Infinity }));
    for (let i = 0; i < pts.length; i += 2) {
      const j = clamp(Math.floor((yTop - pts[i + 1]) / h), 0, n - 1);
      const r = rows[j];
      if (pts[i] < r.x0) r.x0 = pts[i];
      if (pts[i] > r.x1) r.x1 = pts[i];
    }
    return { k, ...P, bbox: [x0 - g / 2, y0 - g / 2, x1 + g / 2, y1 + g / 2], area: (pts.length / 2) * g * g, yTop, rowH: h, rows };
  });

  // trowel sweeps: one per non-empty row, alternating direction, timed by constant speed inside the plaster window
  for (const P of patches) {
    const live = P.rows.filter((r) => r.x1 >= r.x0);
    const d0 = P.startDir ?? 1;
    const sweeps = live.map((r, i) => {
      const dir = i % 2 === 0 ? d0 : -d0;
      const xs = dir > 0 ? r.x0 - g / 2 - T.pad : r.x1 + g / 2 + T.pad, xe = dir > 0 ? r.x1 + g / 2 + T.pad : r.x0 - g / 2 - T.pad;
      r.dir = dir; r.xs = xs; r.xe = xe;
      return { row: r, dir, xs, xe, y: r.y, len: Math.abs(xe - xs) };
    });
    const hops = sweeps.slice(1).map((s, i) => { const a = sweeps[i]; const dx = s.xs - a.xe, dy = s.y - a.y; return (T.hopBase + Math.sqrt(dx * dx + dy * dy) / T.hopSpeed) * T.hopScale[P.k]; });
    const L = sweeps.reduce((a, s) => a + s.len, 0), H0 = hops.reduce((a, h) => a + h, 0);
    const cap = T.hopShare * (P.plaster[1] - P.plaster[0]);
    if (H0 > cap) for (let i = 0; i < hops.length; i++) hops[i] *= cap / H0;
    const H = Math.min(H0, cap), v = L / (P.plaster[1] - P.plaster[0] - H);
    if (!(v > 0)) throw new Error(`fresco plan: patch ${P.k} plaster window too short`);
    let t = P.plaster[0];
    sweeps.forEach((s, i) => { s.t0 = t; s.t1 = t + s.len / v; s.row.t0 = s.t0; s.row.t1 = s.t1; t = s.t1 + (hops[i] ?? 0); });
    P.sweeps = sweeps; P.vTrowel = v; P.trowelLen = L;
  }

  // ---- brush strokes per patch: per region, serpentine rows across the region's own angle, split at gaps
  const regionKey = (n) => REGION_NAMES[n];
  for (const P of patches) {
    const k = P.k, strokes = [], frames = {};
    for (const r of PAINT_ORDER) {
      if (cfg.frameOf[REGION_NAMES[r]]) continue; // painted with its leader's strokes
      let pts = per[k][r];
      for (const [m, lead] of Object.entries(cfg.frameOf)) if (lead === REGION_NAMES[r]) pts = pts.concat(per[k][REGION[m]]);
      if ((pts.length / 2) * g * g < B.minArea) continue;
      const name = regionKey(r), th = cfg.angle[name], cs = cosP(th), sn = sinP(th);
      const sp = cfg.spacing[name] * B.spacingMul[k];
      let wMin = Infinity, wMax = -Infinity;
      const U = new Float64Array(pts.length / 2), Wv = new Float64Array(pts.length / 2);
      for (let i = 0, q = 0; i < pts.length; i += 2, q++) {
        const x = pts[i], y = pts[i + 1];
        U[q] = x * cs + y * sn; Wv[q] = -x * sn + y * cs;
        if (Wv[q] < wMin) wMin = Wv[q];
        if (Wv[q] > wMax) wMax = Wv[q];
      }
      const wTop = wMax + g / 2, span = wMax - wMin + g;
      const n = Math.max(1, Math.ceil(span / sp - 1e-9)), s = span / n;
      const buckets = Array.from({ length: n }, () => []);
      for (let q = 0; q < U.length; q++) buckets[clamp(Math.floor((wTop - Wv[q]) / s), 0, n - 1)].push(U[q]);
      const rows = [];
      let live = 0;
      for (let j = 0; j < n; j++) {
        const us = buckets[j].sort((a, b) => a - b);
        const segs = [];
        if (us.length) {
          let a = us[0], prev = us[0];
          for (let q = 1; q <= us.length; q++) {
            if (q === us.length || us[q] - prev > B.splitGap) { segs.push({ uMin: a - g / 2, uMax: prev + g / 2 }); if (q < us.length) a = us[q]; }
            if (q < us.length) prev = us[q];
          }
        }
        const dir = live % 2 === 0 ? 1 : -1;
        if (segs.length) live++;
        const ordered = dir > 0 ? segs : [...segs].reverse();
        const wc = wTop - (j + 0.5) * s, ph = 1.7 * r + 0.9 * j;
        for (const sg of ordered) {
          const u0 = dir > 0 ? sg.uMin - B.pad : sg.uMax + B.pad, u1 = dir > 0 ? sg.uMax + B.pad : sg.uMin - B.pad;
          sg.stroke = strokes.length;
          strokes.push({ region: r, patch: k, row: j, th, cs, sn, wc, ph, dir, u0, u1, len: Math.abs(u1 - u0) });
        }
        rows.push(segs);
      }
      frames[r] = { th, cs, sn, wTop, s, n, rows };
    }
    // hops + timing inside the paint window
    const endPt = (st) => strokePoint(st, st.u1), startPt = (st) => strokePoint(st, st.u0);
    const hops = strokes.slice(1).map((st, i) => { const a = endPt(strokes[i]), b = startPt(st); const dx = b[0] - a[0], dy = b[1] - a[1]; return (B.hopBase + Math.sqrt(dx * dx + dy * dy) / B.hopSpeed) * B.hopScale[k]; });
    const L = strokes.reduce((a, st) => a + st.len, 0), H0 = hops.reduce((a, h) => a + h, 0);
    const cap = B.hopShare * (P.paint[1] - P.paint[0]);
    if (H0 > cap) for (let i = 0; i < hops.length; i++) hops[i] *= cap / H0; // time-lapse: hops get at most hopShare of the window
    const H = Math.min(H0, cap), v = L / (P.paint[1] - P.paint[0] - H);
    let t = P.paint[0];
    strokes.forEach((st, i) => { st.t0 = t; st.t1 = t + st.len / v; st.v = v; t = st.t1 + (hops[i] ?? 0); });
    P.strokes = strokes; P.frames = frames; P.vBrush = v; P.brushLen = L;
    let dom = -1, dn = -1;
    for (const r of Object.keys(frames)) if (per[k][r].length > dn) { dn = per[k][r].length; dom = +r; }
    for (const [m, lead] of Object.entries(cfg.frameOf)) if (frames[REGION[lead]]) frames[REGION[m]] = frames[REGION[lead]];
    P.dominant = dom;
    P.dryStart = P.dry[0]; P.drySpan = P.dry[1];
  }
  function strokePoint(st, u) {
    const w = st.wc + B.wobble * sinP(u * 9 + st.ph);
    return [u * st.cs - w * st.sn, u * st.sn + w * st.cs];
  }

  // ---- wetness (the shader uses the same closed form with a per-texel dry time) and the "paint only while wet" rule
  const wetCurve = (dT, t) => (1 - cfg.preK * sstep(dT - cfg.preDry, dT, t)) * (1 - sstep(dT, dT + cfg.dryLen, t));
  const wetAt = (k, t, dn = 0) => wetCurve(patches[k].dryStart + patches[k].drySpan * dn, t);
  for (const P of patches) {
    if (P.paint[0] < P.plaster[1] + 0.05) throw new Error(`fresco plan: patch ${P.k} painted before it is plastered`);
    for (const st of P.strokes) {
      const w = wetAt(P.k, st.t1, 0); // the patch EDGE dries first: the strictest test
      if (w < cfg.wetMin) throw new Error(`fresco plan: patch ${P.k} stroke at ${st.t1.toFixed(2)} s lands on dry plaster (wet ${w.toFixed(2)} < ${cfg.wetMin})`);
    }
  }

  // ---- sinopia: the outlines as polylines (metres), dealt to parallel pens, revealed by arc length
  const lines = sinopiaLines(S).map((pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1]; cum.push(cum[i - 1] + Math.sqrt(dx * dx + dy * dy)); }
    return { pts, cum, len: cum[cum.length - 1] };
  }).filter((l) => l.len > 0.01);
  let sinopiaSpeed = 0;
  {
    const SN = cfg.sinopia;
    const schedule = (v) => {
      const free = Array(SN.pens).fill(SN.start);
      let end = 0;
      for (const l of lines) {
        let p = 0;
        for (let q = 1; q < free.length; q++) if (free[q] < free[p]) p = q;
        l.t0 = free[p]; l.dur = l.len / v; l.pen = p; free[p] = l.t0 + l.dur + SN.gap;
        end = Math.max(end, l.t0 + l.dur);
      }
      return end;
    };
    let lo = 0.05, hi = 50;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (schedule(m) <= SN.end) hi = m; else lo = m; }
    schedule(hi);
    sinopiaSpeed = hi;
  }

  // ---- tool timelines: jobs -> work / hop / travel / enter / leave segments
  // each job may enter from its own side (job.park); a tool that idles longer than idleGap goes back where it came from
  function toolTimeline(jobs, park, o) {
    const segs = [];
    let prev = null, prevPark = park;
    jobs.forEach((job, ji) => {
      const first = job.segs[0], last = job.segs[job.segs.length - 1], jp = job.park ?? park;
      if (!prev) segs.push({ kind: "enter", t0: first.t0 - o.enter, t1: first.t0, from: jp, to: first.from, toPose: first });
      else if (first.t0 - prev.t1 <= o.idleGap) segs.push({ kind: "travel", t0: prev.t1, t1: first.t0, from: prev.to, to: first.from, a: prev, b: first });
      else {
        segs.push({ kind: "leave", t0: prev.t1, t1: prev.t1 + o.leave, from: prev.to, to: prevPark, fromPose: prev });
        segs.push({ kind: "enter", t0: first.t0 - o.enter, t1: first.t0, from: jp, to: first.from, toPose: first });
      }
      segs.push(...job.segs);
      prev = last; prevPark = jp;
      if (ji === jobs.length - 1) segs.push({ kind: "leave", t0: last.t1, t1: last.t1 + o.leave, from: last.to, to: park, fromPose: last });
    });
    return segs;
  }
  // trowel jobs
  const trowelJobs = patches.map((P) => {
    const segs = [];
    P.sweeps.forEach((s, i) => {
      if (i > 0) { const a = P.sweeps[i - 1]; segs.push({ kind: "hop", t0: a.t1, t1: s.t0, from: [a.xe, a.y], to: [s.xs, s.y], sA: a.dir, sB: s.dir, patch: P.k }); }
      segs.push({ kind: "work", t0: s.t0, t1: s.t1, from: [s.xs, s.y], to: [s.xe, s.y], s: s.dir, patch: P.k, sweep: s });
    });
    return { segs, park: P.trowelFrom };
  });
  const brushJobs = patches.map((P) => {
    const segs = [];
    P.strokes.forEach((st, i) => {
      if (i > 0) { const a = P.strokes[i - 1]; segs.push({ kind: "hop", t0: a.t1, t1: st.t0, from: strokePoint(a, a.u1), to: strokePoint(st, st.u0), a, b: st, patch: P.k }); }
      segs.push({ kind: "work", t0: st.t0, t1: st.t1, from: strokePoint(st, st.u0), to: strokePoint(st, st.u1), stroke: st, patch: P.k });
    });
    return { segs, park: P.brushFrom };
  });
  // jobs run in time order (the patch index is a place on the wall, not an order)
  const byStart = (a, b) => a.segs[0].t0 - b.segs[0].t0;
  const trowelSegs = toolTimeline(trowelJobs.sort(byStart), cfg.park.trowel, T);
  const brushSegs = toolTimeline(brushJobs.sort(byStart), cfg.park.brush, B);
  const segAt = (segs, t) => {
    let lo = 0, hi = segs.length - 1, f = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (segs[m].t0 <= t) { f = m; lo = m + 1; } else hi = m - 1; }
    if (f < 0 || t > segs[f].t1) return null;
    return segs[f];
  };
  const easeIO = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
  const eOut = (u) => 1 - (1 - u) * (1 - u) * (1 - u), eIn = (u) => u * u * u;
  const lerp = (a, b, u) => a + (b - a) * u;

  function trowelAt(t) {
    const sg = segAt(trowelSegs, t);
    if (!sg) return { visible: false, x: cfg.park.trowel[0], y: cfg.park.trowel[1], lift: cfg.park.trowel[2], s: 1, patch: -1, contact: 0 };
    const u = clamp((t - sg.t0) / Math.max(1e-6, sg.t1 - sg.t0));
    if (sg.kind === "work") return { visible: true, x: lerp(sg.from[0], sg.to[0], u), y: sg.from[1], lift: 0, s: sg.s, patch: sg.patch, contact: 1 };
    if (sg.kind === "hop") { const e = easeIO(u); return { visible: true, x: lerp(sg.from[0], sg.to[0], e), y: lerp(sg.from[1], sg.to[1], e), lift: T.hopLift * sinP(PI * u), s: lerp(sg.sA, sg.sB, e), patch: sg.patch, contact: 0 }; }
    if (sg.kind === "travel") { const e = easeIO(u); return { visible: true, x: lerp(sg.from[0], sg.to[0], e), y: lerp(sg.from[1], sg.to[1], e), lift: T.travelLift * sinP(PI * u), s: lerp(sg.a.s, sg.b.s, e), patch: sg.b.patch, contact: 0 }; }
    const ent = sg.kind === "enter", e = ent ? eOut(u) : eIn(u);
    const P0 = sg.from, P1 = sg.to;
    const lift = ent ? lerp(P0[2], 0, e) : lerp(0, P1[2], e);
    const s = ent ? sg.toPose.s : sg.fromPose.s;
    return { visible: true, x: lerp(P0[0], P1[0], e), y: lerp(P0[1], P1[1], e), lift, s, patch: ent ? sg.toPose.patch : sg.fromPose.patch, contact: 0 };
  }

  function brushAt(t) {
    const sg = segAt(brushSegs, t);
    if (!sg) return { visible: false, x: cfg.park.brush[0], y: cfg.park.brush[1], lift: cfg.park.brush[2], theta: 0, s: 1, region: 0, contact: 0 };
    const u = clamp((t - sg.t0) / Math.max(1e-6, sg.t1 - sg.t0));
    if (sg.kind === "work") {
      const st = sg.stroke, uu = st.u0 + st.dir * st.v * (t - st.t0);
      const p = strokePoint(st, st.dir > 0 ? Math.min(uu, st.u1) : Math.max(uu, st.u1));
      return { visible: true, x: p[0], y: p[1], lift: 0, theta: st.th, s: st.dir, region: st.region, contact: 1 };
    }
    if (sg.kind === "hop" || sg.kind === "travel") {
      const e = easeIO(u), a = sg.kind === "hop" ? sg.a : sg.a.stroke, b = sg.kind === "hop" ? sg.b : sg.b.stroke;
      const lift = (sg.kind === "hop" ? B.hopLift : B.travelLift) * sinP(PI * u);
      return { visible: true, x: lerp(sg.from[0], sg.to[0], e), y: lerp(sg.from[1], sg.to[1], e), lift, theta: lerp(a.th, b.th, e), s: lerp(a.dir, b.dir, e), region: u < 0.5 ? a.region : b.region, contact: 0 };
    }
    const ent = sg.kind === "enter", e = ent ? eOut(u) : eIn(u);
    const st = ent ? sg.toPose.stroke : sg.fromPose.stroke;
    const lift = ent ? lerp(sg.from[2], 0, e) : lerp(0, sg.to[2], e);
    return { visible: true, x: lerp(sg.from[0], sg.to[0], e), y: lerp(sg.from[1], sg.to[1], e), lift, theta: st.th, s: st.dir, region: st.region, contact: 0 };
  }

  // ---- sound events (all from the same tables)
  function events() {
    const ev = [];
    for (const l of lines) ev.push({ t: l.t0, kind: "sketch", dur: l.dur, len: l.len, pan: clamp(l.pts[0][0] / HW, -1, 1) * 0.5 });
    for (const sg of trowelSegs) {
      if (sg.kind === "enter") ev.push({ t: sg.t0, kind: "toolIn", dur: sg.t1 - sg.t0, tool: "trowel" });
      if (sg.kind === "leave") ev.push({ t: sg.t0, kind: "toolOut", dur: sg.t1 - sg.t0, tool: "trowel" });
      if (sg.kind === "work") ev.push({ t: sg.t0, kind: "row", dur: sg.t1 - sg.t0, patch: sg.patch, pan: clamp((sg.from[0] + sg.to[0]) / (2 * HW), -1, 1) * 0.5 });
    }
    for (const sg of brushSegs) {
      if (sg.kind === "enter") ev.push({ t: sg.t0, kind: "toolIn", dur: sg.t1 - sg.t0, tool: "brush" });
      if (sg.kind === "leave") ev.push({ t: sg.t0, kind: "toolOut", dur: sg.t1 - sg.t0, tool: "brush" });
      if (sg.kind === "work") ev.push({ t: sg.t0, kind: "stroke", dur: sg.t1 - sg.t0, patch: sg.patch, region: sg.stroke.region, pan: clamp((sg.from[0] + sg.to[0]) / (2 * HW), -1, 1) * 0.5 });
    }
    for (const P of patches) ev.push({ t: P.dryStart, kind: "dry", patch: P.k, dur: P.drySpan + cfg.dryLen });
    return ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  }

  // ---- per-texel tables for the shader (Chrome only, ~1 s): bake domain = picture + bakeMargin
  function bake(nx, ny, colors) {
    const M = cfg.picture.bakeMargin, X0 = -HW - M, Y0 = -HH - M, W = 2 * (HW + M), Hh = 2 * (HH + M);
    const dx = W / nx, dy = Hh / ny, N = nx * ny;
    const pid = new Int8Array(N), reg = new Uint8Array(N);
    const colOf = colors.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
    for (let i = 0; i < nx; i++) {
      const x = X0 + (i + 0.5) * dx, px = x / S;
      const lines3 = [farLine(px), nearLine(px), groundLine(px)];
      for (let j = 0; j < ny; j++) {
        const y = Y0 + (j + 0.5) * dy, q = j * nx + i, py = y / S;
        const k = patchAt(px, py, cfg.seed, cfg.seamWobble, rank);
        pid[q] = k;
        if (k < 0) { reg[q] = 255; continue; }
        // a painted outline is never exact: probe the artwork a few millimetres off, smoothly (hand wobble)
        const hx = cfg.hand * (2 * valueNoise2(px * 26, py * 26, 41) - 1), hy = cfg.hand * (2 * valueNoise2(px * 26 + 9, py * 26, 42) - 1);
        reg[q] = regionAt(px + hx, py + hy, false, hx === 0 ? lines3 : null);
      }
    }
    const NEVER = 1e4;
    // trowel arrival per texel
    const tro = new Float32Array(N).fill(NEVER);
    for (let j = 0; j < ny; j++) {
      const y = Y0 + (j + 0.5) * dy;
      for (let i = 0; i < nx; i++) {
        const q = j * nx + i, k = pid[q];
        if (k < 0) continue;
        const P = patches[k], x = X0 + (i + 0.5) * dx;
        const rj = clamp(Math.floor((P.yTop - y) / P.rowH), 0, P.rows.length - 1);
        let row = P.rows[rj];
        for (let dj = 1; !(row.x1 >= row.x0) && dj < P.rows.length; dj++) {
          const a = P.rows[rj - dj], b = P.rows[rj + dj];
          if (a && a.x1 >= a.x0) row = a; else if (b && b.x1 >= b.x0) row = b;
        }
        tro[q] = row.t0 + clamp((x - row.xs) * row.dir, 0, Math.abs(row.xe - row.xs)) / P.vTrowel;
      }
    }
    // seam distance (texels): two-pass chamfer from texels whose 4-neighbour is in another patch (or outside); it also
    // carries the trowel time of the patch ACROSS that seam (nbr), so a patch edge can ramp down while its neighbour is
    // bare and settle into a faint groove once the neighbour is laid
    const INF = 1e9, dist = new Float32Array(N), nbr = new Float32Array(N).fill(NEVER);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i, k = pid[q];
      if (k < 0) { dist[q] = 0; continue; }
      let edge = false, tn = Infinity;
      const look = (qq, ok) => { if (!ok) { edge = true; return; } if (pid[qq] !== k) { edge = true; tn = Math.min(tn, pid[qq] < 0 ? NEVER : tro[qq]); } };
      look(q - 1, i > 0); look(q + 1, i < nx - 1); look(q - nx, j > 0); look(q + nx, j < ny - 1);
      dist[q] = edge ? 0.5 : INF;
      if (edge) nbr[q] = Number.isFinite(tn) ? tn : NEVER;
    }
    const a1 = 1, a2 = Math.SQRT2;
    const relax = (q, qq, w) => { const d = dist[qq] + w; if (d < dist[q]) { dist[q] = d; nbr[q] = nbr[qq]; } };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i; if (pid[q] < 0) continue;
      if (i > 0) relax(q, q - 1, a1);
      if (j > 0) { relax(q, q - nx, a1); if (i > 0) relax(q, q - nx - 1, a2); if (i < nx - 1) relax(q, q - nx + 1, a2); }
    }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
      const q = j * nx + i; if (pid[q] < 0) continue;
      if (i < nx - 1) relax(q, q + 1, a1);
      if (j < ny - 1) { relax(q, q + nx, a1); if (i < nx - 1) relax(q, q + nx + 1, a2); if (i > 0) relax(q, q + nx - 1, a2); }
    }
    const dMax = new Float64Array(NP);
    for (let q = 0; q < N; q++) if (pid[q] >= 0) dMax[pid[q]] = Math.max(dMax[pid[q]], dist[q]);

    const TT = new Float32Array(N * 4), DD = new Float32Array(N * 4), CC = new Uint8Array(N * 4), SS = new Uint8Array(N * 4);
    const am = cfg.picture.arricioMargin;
    for (let j = 0; j < ny; j++) {
      const y = Y0 + (j + 0.5) * dy;
      for (let i = 0; i < nx; i++) {
        const x = X0 + (i + 0.5) * dx, q = j * nx + i, o = q * 4, k = pid[q];
        // static: arriccio taper (rough coat ends in a crumbly edge), sand, wet ripple
        const sd0 = Math.min(HW + am - Math.abs(x), HH + am - Math.abs(y));
        const sd = sd0 > 0.06 ? 1 : sd0 + 0.014 * (2 * valueNoise2(x * 9, y * 9, 61) - 1) + 0.006 * (2 * valueNoise2(x * 40, y * 40, 62) - 1);
        SS[o] = Math.round(255 * sstep(0, 0.03, sd));
        SS[o + 1] = SS[o + 2] = 0; SS[o + 3] = 255;
        TT[o + 2] = NEVER; TT[o + 3] = 0;
        if (k < 0) { TT[o] = NEVER; TT[o + 1] = NEVER; DD[o] = NEVER; DD[o + 1] = 0; DD[o + 2] = NEVER; CC[o] = CC[o + 1] = CC[o + 2] = 200; CC[o + 3] = 128; continue; }
        const P = patches[k];
        TT[o] = tro[q];
        // paint arrival: the stroke of this texel's row in its region frame, + sideways bleed + a ragged front
        const r = reg[q], F = P.frames[r] ?? P.frames[P.dominant];
        let tp = P.paint[1], streak = 0.5;
        if (F) {
          const u = x * F.cs + y * F.sn, w = -x * F.sn + y * F.cs;
          const nz = valueNoise2(u * 14, w * 14, 71), jit = 0.012 * (2 * nz - 1);
          let jr = clamp(Math.floor((F.wTop - w - jit) / F.s), 0, F.n - 1);
          let segs = F.rows[jr];
          for (let dj = 1; !segs.length && dj < F.n; dj++) {
            if (F.rows[jr - dj]?.length) { jr -= dj; segs = F.rows[jr]; } else if (F.rows[jr + dj]?.length) { jr += dj; segs = F.rows[jr]; }
          }
          if (segs.length) {
            let best = segs[0], bd = Infinity;
            for (const sg of segs) { const d = u < sg.uMin ? sg.uMin - u : u > sg.uMax ? u - sg.uMax : 0; if (d < bd) { bd = d; best = sg; } }
            const st = P.strokes[best.stroke];
            const wc = st.wc + B.wobble * sinP(u * 9 + st.ph);
            const side = Math.max(0, Math.abs(w - wc) - B.width / 2);
            tp = st.t0 + clamp((u - st.u0) * st.dir, 0, st.len) / st.v + Math.min(0.4, side / cfg.bleed) + cfg.front * nz;
            streak = valueNoise2(u * 12, w * 150, 73);
          }
        }
        TT[o + 1] = tp;
        // drying: edges first, centre last, a little blotchy
        const dn = dMax[k] > 0 ? dist[q] / dMax[k] : 0;
        DD[o] = P.dryStart + P.drySpan * clamp(dn + cfg.dryJitter * (valueNoise2(x * 7, y * 7, 75) - 0.5) * (0.3 + dn));
        DD[o + 1] = dist[q] * dx; // metres
        DD[o + 2] = nbr[q]; DD[o + 3] = k;
        // colour (dry, sRGB): region colour, sky gradient, gentle mottle; alpha = brush streak
        let c = colOf[r];
        if (r === REGION.sky) {
          const top = colOf[REGION_NAMES.length], hor = colOf[REGION_NAMES.length + 1];
          const u = clamp((y / S - 0.05) / (D.unitH / 2 - 0.05));
          c = [lerp(hor[0], top[0], u), lerp(hor[1], top[1], u), lerp(hor[2], top[2], u)];
        }
        const m = (1 + 0.07 * (2 * valueNoise2(x * 11, y * 11, 76) - 1)) * modelling(r, x / S, y / S) * (1 + cfg.patchTone * ((k * 37) % 5 - 2) / 2);
        CC[o] = clamp(Math.round(c[0] * m), 0, 255); CC[o + 1] = clamp(Math.round(c[1] * m), 0, 255); CC[o + 2] = clamp(Math.round(c[2] * m), 0, 255);
        CC[o + 3] = Math.round(255 * streak);
      }
    }
    // sinopia: stamp every segment; keep the earliest arrival and the strongest coverage
    const hw = cfg.sinopia.width / 2, aa = 0.0016;
    for (const l of lines) {
      const v = l.len / l.dur;
      for (let s = 1; s < l.pts.length; s++) {
        const A = l.pts[s - 1], Bp = l.pts[s], ex = Bp[0] - A[0], ey = Bp[1] - A[1], L2 = ex * ex + ey * ey, sl = Math.sqrt(L2);
        if (L2 < 1e-12) continue;
        const i0 = Math.max(0, Math.floor((Math.min(A[0], Bp[0]) - hw - aa - X0) / dx)), i1 = Math.min(nx - 1, Math.ceil((Math.max(A[0], Bp[0]) + hw + aa - X0) / dx));
        const j0 = Math.max(0, Math.floor((Math.min(A[1], Bp[1]) - hw - aa - Y0) / dy)), j1 = Math.min(ny - 1, Math.ceil((Math.max(A[1], Bp[1]) + hw + aa - Y0) / dy));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * dx, y = Y0 + (j + 0.5) * dy;
          const u = clamp(((x - A[0]) * ex + (y - A[1]) * ey) / L2);
          const px = A[0] + ex * u - x, py = A[1] + ey * u - y, d = Math.sqrt(px * px + py * py);
          const arc = l.cum[s - 1] + u * sl;
          const dryBrush = 0.72 + 0.28 * valueNoise2(arc * 60, d * 400, 81);
          const width = hw * (0.75 + 0.5 * valueNoise2(arc * 7, 0.5, 82));
          let cov = 1 - sstep(width - aa, width + aa, d);
          if (cov <= 0.02) continue;
          cov *= dryBrush;
          const o = (j * nx + i) * 4, tt = l.t0 + arc / v;
          if (tt < TT[o + 2]) TT[o + 2] = tt;
          if (cov > TT[o + 3]) TT[o + 3] = cov;
        }
      }
    }
    return { nx, ny, T: TT, D: DD, C: CC, S: SS, domain: [X0, Y0, W, Hh], dMax: Array.from(dMax) };
  }

  function fingerprint() {
    const f = (v) => (Number.isFinite(v) ? v.toFixed(5) : String(v));
    const parts = [];
    for (const P of patches) {
      parts.push(P.k, P.rows.length, f(P.vTrowel), f(P.vBrush), P.strokes.length, f(P.area));
      for (const s of P.sweeps) parts.push(f(s.t0), f(s.xs), f(s.xe));
      for (const st of P.strokes) parts.push(st.region, f(st.t0), f(st.u0), f(st.u1), f(st.wc));
    }
    for (const l of lines) parts.push(f(l.t0), f(l.len));
    return hashString(parts.join(",")).toString(16).padStart(8, "0");
  }

  return {
    cfg, scale: S, halfW: HW, halfH: HH, patches, lines, sinopiaSpeed,
    trowelSegs, brushSegs, trowelAt, brushAt, wetAt, events, bake, fingerprint, regionAt: regionM, patchAt: patchM,
  };
}

// ---------------------------------------------------------------- painterly modelling: a value multiplier per region (picture units)
function modelling(r, px, py) {
  const R = REGION;
  switch (r) {
    case R.far: { const f = farLine(px), n = nearLine(px); return 0.9 + 0.16 * clamp((py - n) / Math.max(0.02, f - n)); }
    case R.near: { const n = nearLine(px), g = groundLine(px); return 0.86 + 0.2 * clamp((py - g) / Math.max(0.02, n - g)); }
    case R.ground: { const g = groundLine(px); return 1.04 - 0.16 * clamp((g - py) / (g + D.unitH / 2)); }
    case R.path: return 1.02;
    case R.crown: return 0.84 + 0.3 * clamp(0.5 + ((py - 0.18) * 0.75 - (px - 0.62) * 0.66) / 0.42);
    case R.trunk: return px < 0.633 ? 1.08 : 0.86;
    case R.wall: {
      let m = 1;
      if (px > D.arcade.x[0] && py < D.arcade.eave && py > D.arcade.eave - 0.035) m *= 0.84; // shade under the eave
      if (px > D.tower.x[0] && px < D.tower.x[1]) m *= px < -0.88 ? 0.86 : 1.04; // the tower's shaded side
      return m;
    }
    case R.roof: return 0.92 + 0.12 * clamp((py - D.roof.y[0]) / 0.07);
    case R.cypress: return 1.05 - 0.18 * clamp(0.5 + (px - (CYP[0][0] + CYP[1][0]) / 2) * 6);
    case R.sun: { const dx = px - D.sun[0], dy = py - D.sun[1]; return 1.04 - 0.08 * clamp((dx * dx + dy * dy) / (D.sun[2] * D.sun[2])); }
    default: return 1;
  }
}

// ---------------------------------------------------------------- sinopia polylines (picture units in, metres out)
function sinopiaLines(S) {
  const out = [];
  const m = (pts) => pts.map(([x, y]) => [x * S, y * S]);
  const covered = (px, py, set) => set.includes(regionAt(px, py, true));
  // a curve y = f(x), kept only where it borders what it should (split where something stands in front)
  const curve = (f, x0, x1, hide) => {
    let run = [];
    for (let i = 0; i <= 240; i++) {
      const x = x0 + ((x1 - x0) * i) / 240, y = f(x);
      if (covered(x, y + 0.004, hide) || covered(x, y - 0.004, hide)) { if (run.length > 2) out.push(m(run)); run = []; continue; }
      run.push([x, y]);
    }
    if (run.length > 2) out.push(m(run));
  };
  const front = [REGION.wall, REGION.roof, REGION.opening, REGION.crown, REGION.trunk, REGION.cypress];
  const X = D.unitW / 2 - D.border - 0.01;
  curve(farLine, -X, X, front);
  curve(nearLine, -X, X, front);
  curve(groundLine, -X, X, [REGION.trunk, REGION.opening, REGION.path]);
  // buildings
  const T = D.tower, A = D.arcade, R = D.roof, gL = groundLine;
  out.push(m([[T.x[0], gL(T.x[0])], [T.x[0], T.top], [T.roofX[0], T.top], [(T.roofX[0] + T.roofX[1]) / 2, T.apex], [T.roofX[1], T.top], [T.x[1], T.top], [T.x[1], R.y[0] + 0.012]]));
  out.push(m([[R.xb[0] + 0.03, R.y[0]], [R.xb[1], R.y[0]], [R.xt[1], R.y[1]], [T.x[1], R.y[1]]]));
  out.push(m([[A.x[1], R.y[0]], [A.x[1], gL(A.x[1])]]));
  for (const c of D.arches.c) {
    const pts = [[c - D.arches.hw, gL(c - D.arches.hw)], [c - D.arches.hw, D.arches.spring]];
    for (let i = 1; i < 12; i++) { const a = PI - (PI * i) / 12; pts.push([c + D.arches.hw * cosP(a), D.arches.spring + D.arches.hw * sinP(a)]); }
    pts.push([c + D.arches.hw, D.arches.spring], [c + D.arches.hw, gL(c + D.arches.hw)]);
    out.push(m(pts));
  }
  // tree crown: the outer boundary of the union of circles, as runs
  for (const [cx, cy, r] of D.crown) {
    let run = [];
    for (let i = 0; i <= 64; i++) {
      const a = (TAU * i) / 64, x = cx + r * cosP(a), y = cy + r * sinP(a);
      const inside = D.crown.some(([ox, oy, orr]) => (ox !== cx || oy !== cy) && (x - ox) * (x - ox) + (y - oy) * (y - oy) < (orr - 0.004) * (orr - 0.004));
      if (inside) { if (run.length > 2) out.push(m(run)); run = []; continue; }
      run.push([x, y]);
    }
    if (run.length > 2) out.push(m(run));
  }
  const Tr = D.trunk;
  out.push(m([[Tr.xb[0], Tr.y0], [Tr.xt[0], -0.08]]), m([[Tr.xb[1], Tr.y0], [Tr.xt[1], -0.08]]));
  // sun and cypresses
  { const [cx, cy, r] = D.sun, pts = []; for (let i = 0; i <= 40; i++) { const a = (TAU * i) / 40 + 0.4; pts.push([cx + r * cosP(a), cy + r * sinP(a)]); } out.push(m(pts)); }
  for (const [cx, cy, rx, ry] of CYP) {
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const a = (TAU * i) / 28 - HP, x0 = cosP(a), y0 = sinP(a);
      const rr = rx * (y0 > 0 ? 1 - 0.55 * y0 : 1), x = cx + rr * x0, y = cy + ry * y0;
      if (y < R.y[1] && x > R.xb[0] && x < R.xb[1]) continue;
      pts.push([x, y]);
    }
    if (pts.length > 2) out.push(m(pts));
  }
  // path edges
  for (const sgn of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const s = i / 30, py = groundLine(-0.47) - s * (groundLine(-0.47) + D.unitH / 2 - D.border - 0.01);
      const g = groundLine(-0.47), ss = (g - py) / (g + D.unitH / 2);
      const P = D.path, cx = P.top + (P.bottom - P.top) * ss * (0.55 + 0.45 * ss) + 0.05 * sinP(5 * ss), hw = P.hw0 + (P.hw1 - P.hw0) * ss;
      pts.push([cx + sgn * hw, py]);
    }
    out.push(m(pts));
  }
  // the painted border's inner edge
  if (D.border > 0) {
    const bx = D.unitW / 2 - D.border, by = D.unitH / 2 - D.border;
    out.push(m([[-bx, by], [bx, by], [bx, -by], [-bx, -by], [-bx, by]]));
  }
  return out;
}
