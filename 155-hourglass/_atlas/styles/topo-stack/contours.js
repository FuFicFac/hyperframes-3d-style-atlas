// styles/topo-stack/contours.js — the Node-safe planner for "Topo Stack". PURE: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera, captions, SCORE in Node).
//
// 1. TERRAIN: a kit heightField hill (steep cliff to the east, a long gentle slope to the west, a spur, a small
//    basin on the gentle side that holds a lake). Heights are in LAYER UNITS: contour level k sits at h = k + 0.5.
// 2. CONTOURS: marching squares on a fixed grid, once at load. For any scalar field f(x, z) (inside where f >= 0) it
//    returns the filled region as convex cell polygons (fan-triangulated: top faces), the boundary segments (walls)
//    and the boundary chained into closed loops (contour lines, the laser's path). Sheet k = { h >= level k }; the
//    lake layer has a hole where the basin dips below its level, filled by a blue acrylic piece.
// 3. PLAN: every time in the demo (spin, level sweep, flatten, blank, laser trace, lift, drops, sweep) as plain
//    numbers + the event list SCORE is built from. Everything the sound needs is table data (no geometry).
import { heightField } from "../../kit/heightfield.js";
import { clamp, ease, rng } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ the model
export const MODEL = {
  N: 14,                    // sheets: contour levels 0..13
  T: 0.062,                 // sheet thickness (m): one contour interval in the stack
  rim: 0.022,               // burnt-rim width on each sheet's top (m)
  grid: { x0: -1.8, x1: 1.8, z0: -1.1, z1: 1.1, step: 0.024 },
  terrain: {
    offset: -1.2,
    terms: [
      { type: "gauss", c: [0.62, -0.08], amp: 9.6, sigma: [0.33, 0.4] },       // the summit, steep to the east
      { type: "gauss", c: [-0.25, 0.05], amp: 6.4, sigma: [0.95, 0.56] },     // the long gentle western shoulder
      { type: "ridge", a: [0.6, -0.1], b: [-0.55, -0.5], amp: 2.0, width: 0.2 }, // a spur running south-west
      { type: "gauss", c: [-0.5, 0.05], amp: -2.6, sigma: [0.2, 0.15] },      // the lake basin
    ],
    noise: { amp: 0.42, scale: 0.42, octaves: 3, seed: 134 },
    island: { rx: 1.62, rz: 0.98, edge: 0.62, drop: 9 },
  },
  lake: { layer: 3, c: [-0.5, 0.05], r: 0.3 },    // blue acrylic fills the hole in sheet 3
};

const H = heightField(MODEL.terrain);
/** terrain height in layer units at (x, z) */
export const heightAt = (x, z) => H(x, z);
/** contour level of sheet k (layer units) */
export const levelOf = (k) => k + 0.5;
/** world y of a terrain height: level k sits on the TOP of sheet k, y = T (k + 1) */
export const yOf = (h) => MODEL.T * (h + 0.5);

// ------------------------------------------------------------------------------------------------ marching squares
/**
 * region(f, grid) -> { tris: [x, z, c, ...] (3 vertices per triangle, top-facing winding seen from +y, c = 1 on the
 *   boundary, 0 at grid corners: the burnt rim), segs: [[ax, az, bx, bz, nx, nz]] (outward normal),
 *   loops: [[[x, z], ...]] (closed, longest first), cells }
 * Inside where f >= 0. Grid-border samples are forced outside so every loop closes.
 */
export function region(f, grid = MODEL.grid, { rim = MODEL.rim } = {}) {
  const { x0, x1, z0, z1, step } = grid;
  const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
  const X = (i) => x0 + i * step, Z = (j) => z0 + j * step;
  const v = new Float64Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const border = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
    let s = border ? -1 : f(X(i), Z(j));
    if (s === 0) s = 1e-9; // no sample exactly on the threshold
    v[j * nx + i] = s;
  }
  // burnt rim: 1 on the boundary, fading over `rim` metres of (estimated) distance inside it -> no per-cell teeth
  const rimAt = (a, b) => {
    const s0 = v[b * nx + a];
    const gx = (v[b * nx + Math.min(a + 1, nx - 1)] - v[b * nx + Math.max(a - 1, 0)]) / (2 * step);
    const gz = (v[Math.min(b + 1, nz - 1) * nx + a] - v[Math.max(b - 1, 0) * nx + a]) / (2 * step);
    const d = s0 / Math.max(Math.hypot(gx, gz), 1e-6);
    return clamp(1 - d / rim) ** 2;
  };
  const tris = [], segs = [];
  const next = new Map(), pt = new Map();
  const cross = (key, ax, az, va, bx, bz, vb) => {
    if (!pt.has(key)) { const u = va / (va - vb); pt.set(key, [ax + (bx - ax) * u, az + (bz - az) * u]); }
    return key;
  };
  let cells = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const val = c.map(([a, b]) => v[b * nx + a]);
    const ins = val.map((s) => s >= 0);
    if (!ins[0] && !ins[1] && !ins[2] && !ins[3]) continue;
    cells++;
    // edge keys: e01 = H(i,j), e12 = V(i+1,j), e23 = H(i,j+1), e30 = V(i,j)
    const ek = [(j * nx + i) * 2, (j * nx + i + 1) * 2 + 1, ((j + 1) * nx + i) * 2, (j * nx + i) * 2 + 1];
    const poly = []; // [x, z, char, key (-1 = grid corner)]
    for (let k = 0; k < 4; k++) {
      const [a, b] = c[k], [a2, b2] = c[(k + 1) % 4];
      if (ins[k]) poly.push([X(a), Z(b), rimAt(a, b), -1]);
      if (ins[k] !== ins[(k + 1) % 4]) {
        const key = cross(ek[k], X(a), Z(b), val[k], X(a2), Z(b2), val[(k + 1) % 4]);
        const p = pt.get(key);
        poly.push([p[0], p[1], 1, key]);
      }
    }
    for (let k = 1; k + 1 < poly.length; k++) {
      const A = poly[0], B = poly[k + 1], C = poly[k];  // reversed fan: faces +y
      tris.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
    }
    // boundary segments = consecutive crossing points in the walk (incl. wrap-around)
    for (let k = 0; k < poly.length; k++) {
      const P = poly[k], Q = poly[(k + 1) % poly.length];
      if (P[3] >= 0 && Q[3] >= 0) {
        let nxv = -(Q[1] - P[1]), nzv = Q[0] - P[0];
        const L = Math.hypot(nxv, nzv) || 1; nxv /= L; nzv /= L;
        const mx = (P[0] + Q[0]) / 2, mz = (P[1] + Q[1]) / 2;
        // outward = toward the cell's outside corners: the walk is ordered, so one side is constant; test once
        const outSide = f(mx + nxv * step * 0.25, mz + nzv * step * 0.25) < f(mx - nxv * step * 0.25, mz - nzv * step * 0.25);
        if (!outSide) { nxv = -nxv; nzv = -nzv; }
        segs.push([P[0], P[1], Q[0], Q[1], nxv, nzv]);
        next.set(P[3], Q[3]);
      }
    }
  }
  // chain the boundary into closed loops
  const loops = [], used = new Set();
  for (const start of [...next.keys()].sort((a, b) => a - b)) {
    if (used.has(start)) continue;
    const loop = [];
    let k = start, guard = 0;
    while (!used.has(k) && guard++ < 1e6) { used.add(k); loop.push(pt.get(k)); k = next.get(k); if (k === undefined) break; }
    if (loop.length > 2) loops.push(loop);
  }
  loops.sort((a, b) => loopLength(b) - loopLength(a));
  return { tris, segs, loops, cells };
}

export function loopLength(loop) {
  let s = 0;
  for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** a closed loop as an open polyline that returns to its start, rotated to begin nearest `from` */
export function closedPath(loop, from = null) {
  let k = 0;
  if (from) { let best = Infinity; loop.forEach((p, i) => { const d = Math.hypot(p[0] - from[0], p[1] - from[1]); if (d < best) { best = d; k = i; } }); }
  const out = [];
  for (let i = 0; i <= loop.length; i++) out.push(loop[(k + i) % loop.length]);
  return out;
}
/** point at arc fraction u (0..1) along an open polyline [[x, z]...] */
export function along(path, u) {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const s = clamp(u) * cum[cum.length - 1];
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const f = (s - cum[i - 1]) / Math.max(cum[i] - cum[i - 1], 1e-9);
  return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f];
}

// ------------------------------------------------------------------------------------------------ the sheets
const rectSDF = (x, z, hw, hd, r) => {
  const qx = Math.abs(x) - (hw - r), qz = Math.abs(z) - (hd - r);
  return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r); // inside > 0
};
export const BLANK = { hw: 1.72, hd: 1.04, r: 0.06 };

/** buildSheets() -> { sheets: [{ k, ...region }], lake, offcut, blankOutline } (~0.3 s in Node) */
export function buildSheets() {
  const sheets = [];
  for (let k = 0; k < MODEL.N; k++) sheets.push({ k, ...region((x, z) => H(x, z) - levelOf(k)) });
  const L = MODEL.lake, lv = levelOf(L.layer);
  const lake = region((x, z) => Math.min(lv - H(x, z), L.r - Math.hypot(x - L.c[0], z - L.c[1])));
  const l0 = levelOf(0);
  const offcut = region((x, z) => Math.min(rectSDF(x, z, BLANK.hw, BLANK.hd, BLANK.r), l0 - H(x, z)));
  return { sheets, lake, offcut };
}

// ------------------------------------------------------------------------------------------------ timing plan
// Beat starts follow the storyboard: 0 / 3 / 6 / 9 / 12.
export const TIMES = {
  spin: { t0: 0, t1: 3.1, from: -0.75 },          // the smooth hill turns slowly to rest
  sweep: { t0: 2.92, t1: 4.62 },                  // a level plane rises through the hill (linear)
  flatten: { t0: 4.8, t1: 5.75 },                 // the hill flattens to a map on the bench
  blank: { t0: 6.0, t1: 6.35 },                   // the plywood blank rises under the map
  laserIn: { t0: 6.1, t1: 6.5 },
  trace: { t0: 6.55, t1: 8.05 },                  // the dot traces contour 0 (constant speed)
  laserOut: { t0: 8.1, t1: 8.6 },
  lift: { t0: 8.1, t1: 8.45, h: 0.16 },           // the piece lifts out, edge smoking
  offcut: { t0: 8.3, t1: 8.75 },                  // the offcut sinks away
  settle: { t0: 8.6, t1: 8.92 },                  // the piece settles back onto the bench (the base of the stack)
  drop: { t0: 8.95, step: 0.19, dur: 0.3, from: 1.05 },   // sheets 1..N-1 drop in order
  lakeLag: 0.1,                                   // the blue acrylic drops just after its sheet
  done: 11.62,                                    // the stack is complete (chime)
};
/** start of sheet k's drop (k >= 1) */
export const dropStart = (k) => TIMES.drop.t0 + (k - 1) * TIMES.drop.step;
export const dropLand = (k) => dropStart(k) + TIMES.drop.dur;
export const lakeStart = () => dropStart(MODEL.lake.layer) + TIMES.lakeLag;
/** height above rest of a dropping sheet at t (inQuad fall, a tiny 6 mm rebound) */
export function dropOffset(t, start) {
  const D = TIMES.drop;
  if (t < start) return Infinity;
  const u = (t - start) / D.dur;
  if (u < 1) return D.from * (1 - u * u);
  const w = (t - start - D.dur) / 0.12;
  return w < 1 ? 0.006 * Math.sin(Math.PI * w) : 0;
}
/** time at which the sweep plane passes the top of sheet k */
export const sweepY = (t) => {
  const S = TIMES.sweep, top = MODEL.T * (MODEL.N + 0.35);
  return top * clamp((t - S.t0) / (S.t1 - S.t0));
};
export const lineTime = (k) => {
  const S = TIMES.sweep, top = MODEL.T * (MODEL.N + 0.35);
  return S.t0 + ((MODEL.T * (k + 1)) / top) * (S.t1 - S.t0);
};
export const spinAngle = (t) => TIMES.spin.from * (1 - ease.outSine(clamp((t - TIMES.spin.t0) / (TIMES.spin.t1 - TIMES.spin.t0))));

/** smoke puffs: born along the trace (at the dot) and around the whole rim at the lift. Seeded, table data. */
export function smokePlan(path, { seed = 134 } = {}) {
  const R = rng(seed), out = [];
  const Tr = TIMES.trace, nTrace = 120;
  for (let i = 0; i < nTrace; i++) {
    const u = (i + 0.5) / nTrace, tb = Tr.t0 + u * (Tr.t1 - Tr.t0);
    const [x, z] = along(path, u);
    out.push({ tb, x, z, life: 1.0 + R.range(0, 0.5), rise: 0.24 + R.range(0, 0.14), dx: R.range(-0.05, 0.05), dz: R.range(-0.05, 0.05), size: R.range(0.6, 1.1), lift: 0 });
  }
  const Lf = TIMES.lift, nLift = 110;
  for (let i = 0; i < nLift; i++) {
    const u = R.next(), tb = Lf.t0 - 0.05 + R.range(0, 0.6);
    const [x, z] = along(path, u);
    out.push({ tb, x, z, life: 0.9 + R.range(0, 0.5), rise: 0.3 + R.range(0, 0.14), dx: R.range(-0.04, 0.04), dz: R.range(-0.04, 0.04), size: R.range(0.7, 1.2), lift: 1 });
  }
  return out;
}

/** the event list SCORE is built from (times only from TIMES + integer sheet indices) */
export function planEvents() {
  const E = [];
  E.push({ kind: "spin", t: 0.05 });
  E.push({ kind: "sweep", t: TIMES.sweep.t0 });
  for (let k = 0; k < MODEL.N; k++) E.push({ kind: "line", t: lineTime(k), k });
  E.push({ kind: "flatten", t: TIMES.flatten.t0, dur: TIMES.flatten.t1 - TIMES.flatten.t0 });
  E.push({ kind: "mapDown", t: TIMES.flatten.t1 - 0.12 });
  E.push({ kind: "blank", t: TIMES.blank.t1 - 0.05 });
  E.push({ kind: "laserIn", t: TIMES.laserIn.t0 });
  E.push({ kind: "burn", t: TIMES.trace.t0, dur: TIMES.trace.t1 - TIMES.trace.t0 });
  E.push({ kind: "lift", t: TIMES.lift.t0 });
  E.push({ kind: "settle", t: TIMES.settle.t1 - 0.02 });
  for (let k = 1; k < MODEL.N; k++) E.push({ kind: "drop", t: dropLand(k), k });
  E.push({ kind: "lake", t: lakeStart() + TIMES.drop.dur, k: MODEL.lake.layer });
  E.push({ kind: "done", t: TIMES.done });
  return E.sort((a, b) => a.t - b.t);
}

/** short fingerprint of the geometry plan (page vs Node) */
export function fingerprint(S) {
  const parts = S.sheets.map((s) => `${s.k}:${s.loops.length}:${s.cells}:${loopLength(s.loops[0] ?? []).toFixed(2)}`);
  parts.push(`L:${S.lake.loops.length}:${S.lake.cells}`, `O:${S.offcut.loops.length}:${S.offcut.cells}`);
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
