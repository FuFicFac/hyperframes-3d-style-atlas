// styles/trail-profile/terrain-plan.js — the Node-safe planner for "Trail Profile". PURE: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera check, captions, SCORE in Node).
//
// 1. TERRAIN: a seeded height field in metres over a 4.6 x 2.6 m tabletop model: a main ridge along the back with two
//    summits and one saddle, one valley climbing from the front-left to a steep headwall under the saddle, a south spur
//    as the valley's far wall, ridged-noise rock on the high ground. Fictional land, no names.
// 2. TRAIL: least-cost path on a 4 cm grid (16 directions, state = node x heading so a turn costs extra), cost =
//    length x (1 + a g^2 + b max(0, g - g0)^2) with g = rise / run: steep straight lines cost more than a longer path at
//    grade g0, so the path switchbacks on the headwall. Chaikin-smoothed, resampled to equal horizontal arc length,
//    draped back onto the field. Slope = finite differences along s, Gaussian-smoothed, classed green / amber / red.
// 3. PLAN: every time in the demo (trail ink, pin run, ghosting, curtain drop, peel/unroll, red pulse) as closed forms of
//    t, the camera as a pure function camAt(t), and the event list SCORE is built from.
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, smoothstep, lerp } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ the model
export const MODEL = {
  x0: -2.6, x1: 2.6, z0: -1.95, z1: 1.4,
  base: 0,            // the curtain's flat base level = top of the plinth (the relief starts here)
  table: -0.14,       // table top = plinth bottom
  seg: [260, 168],    // terrain mesh segments (2 cm)
  contour: 0.1,       // contour interval (m) of the soft banding
};

export const TERRAIN = {
  offset: 0.07,
  crest: [[-2.8, -0.52], [-0.9, -0.7], [0.75, -0.62], [2.8, -0.42]],  // main ridge crest line (z as a function of x)
  ridge: { amp: 0.76, front: 0.26, back: 0.5 },                        // crest height and Gaussian half-widths (m)
  bumps: [
    { c: [-1.0, -0.76], amp: 0.3, s: [0.62, 0.4] },    // west summit (snow)
    { c: [1.95, -0.46], amp: 0.3, s: [0.5, 0.4] },     // east summit (snow)
    { c: [0.75, -0.62], amp: -0.3, s: [0.3, 0.45] },   // the saddle notch (carves the gully below it)
    { c: [1.8, 0.86], amp: 0.3, s: [0.55, 0.36] },     // south knob: the valley's far wall
    { c: [0.55, 0.22], amp: 0.2, s: [0.85, 0.45] },    // the valley floor rises toward its head
    { c: [-1.45, 1.18], amp: 0.07, s: [0.55, 0.3] },   // a low knoll at the front-left
    { c: [0.8, -0.98], amp: 0.085, s: [0.3, 0.22] },   // a small col behind the saddle
    { c: [-2.05, -0.6], amp: 0.16, s: [0.35, 0.3] },   // crest knobs: a broken skyline
    { c: [-0.05, -0.74], amp: 0.12, s: [0.28, 0.3] },
    { c: [2.45, -0.46], amp: 0.1, s: [0.3, 0.3] },
  ],
  spurs: [                                            // buttresses down the front face (break up the wall)
    { a: [-2.0, -0.5], b: [-1.75, 0.12], amp: [0.42, 0.04], w: 0.17 },
    { a: [-0.95, -0.66], b: [-0.62, 0.06], amp: [0.42, 0.04], w: 0.17 },
    { a: [1.95, -0.42], b: [2.2, 0.2], amp: [0.4, 0.04], w: 0.17 },
  ],
  // the only way up: a moderate apron (grade g along -z) below the saddle with steep sides; elsewhere the ridge front
  // is a cliff band. Blended in with a smooth max.
  ramp: { x: 0.75, z: -0.6, top: 0.6, g: 0.5, w: 0.4, drop: 0.9, soft: 0.05 },
  ridged: { amp: 0.2, scale: 0.42, seed: 168, octaves: 4 },
  fine: { amp: 0.014, scale: 0.14, seed: 169 },
  floor: 0.05,
};

const gauss = (x, z, c, s) => { const dx = (x - c[0]) / s[0], dz = (z - c[1]) / s[1]; return Math.exp(-0.5 * (dx * dx + dz * dz)); };
function crestZ(x) {
  const C = TERRAIN.crest;
  if (x <= C[0][0]) return C[0][1];
  for (let i = 0; i < C.length - 1; i++) {
    const [ax, az] = C[i], [bx, bz] = C[i + 1];
    if (x <= bx) { const u = (x - ax) / (bx - ax); return az + (bz - az) * u * u * (3 - 2 * u) * 0.5 + (bz - az) * u * 0.5; }
  }
  return C[C.length - 1][1];
}
function spur(x, z, S) {
  const [ax, az] = S.a, [bx, bz] = S.b, vx = bx - ax, vz = bz - az;
  const u = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
  const dx = x - (ax + u * vx), dz = z - (az + u * vz);
  return lerp(S.amp[0], S.amp[1], u) * Math.exp(-(dx * dx + dz * dz) / (2 * S.w * S.w));
}
/** the smooth part of the field (no noise): used for masks */
function baseHeight(x, z) {
  const T = TERRAIN;
  let h = T.offset;
  const d = z - crestZ(x);
  const w = d > 0 ? T.ridge.front : T.ridge.back;
  h += T.ridge.amp * Math.exp(-0.5 * (d / w) * (d / w));
  for (const b of T.bumps) h += b.amp * gauss(x, z, b.c, b.s);
  for (const S of T.spurs) h += spur(x, z, S);
  const R = T.ramp, dx = (x - R.x) / R.w;
  const r = R.top - R.g * Math.max(0, z - R.z) - R.drop * (1 - Math.exp(-0.5 * dx * dx)) - 2 * Math.max(0, R.z - z);
  return 0.5 * (h + r + Math.sqrt((h - r) * (h - r) + R.soft * R.soft));
}
/** terrain height (m above the plinth top) at (x, z) */
export function heightAt(x, z) {
  const T = TERRAIN;
  const hb = baseHeight(x, z);
  const R = T.ridged;
  const n = fbm2(x / R.scale + 37, z / R.scale + 53, { seed: R.seed, octaves: R.octaves, period: 4096 });
  const r = 1 - Math.abs(2 * n - 1);
  // rock texture on the high ground, but the apron/saddle corridor stays smooth (the trail's way up)
  const Rp = T.ramp, cx = (x - Rp.x) / 0.42;
  const corridor = Math.exp(-0.5 * cx * cx) * (1 - smoothstep(0.15, 0.45, z)) * smoothstep(-1.5, -1.2, z);
  const mask = smoothstep(0.3, 0.75, hb) * (1 - 0.9 * corridor);
  const F = T.fine;
  const f = fbm2(x / F.scale + 11, z / F.scale + 7, { seed: F.seed, octaves: 2, period: 4096 }) - 0.5;
  return Math.max(T.floor, hb + R.amp * (r * r - 0.42) * mask + F.amp * f * 2);
}
/** analytic normal (finite differences) */
export function normalAt(x, z, e = 0.01) {
  const hx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), hz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  const l = Math.hypot(hx, 1, hz);
  return [-hx / l, 1 / l, -hz / l];
}

// ------------------------------------------------------------------------------------------------ the trail
export const TRAIL = {
  start: [-1.72, 0.62], goal: [0.9, -0.92],
  grid: 0.04, margin: 0.14,
  cost: { a: 3, b: 400, g0: 0.3, turn: 0.07, s0: 0.75, cs: 30 },
  chaikin: 4, stations: 481, lift: 0.003,
  gradeSigma: 0.09,             // Gaussian smoothing of the grade along s (m)
  classes: { amber: 0.1, red: 0.215 }, // |grade| thresholds: green below amber, red at or above red
  minRun: 0.12,                 // class runs shorter than this (m) merge into their neighbours
  cairns: 9,
};

const DIRS = (() => {
  const raw = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];
  return raw.map(([dx, dz]) => ({ dx, dz, len: Math.hypot(dx, dz) }));
})();

/** least-cost path (grid nodes as [x, z]) from TRAIL.start to TRAIL.goal */
function searchPath() {
  const M = MODEL, P = TRAIL, st = P.grid, Cc = P.cost;
  const nx = Math.round((M.x1 - M.x0) / st) + 1, nz = Math.round((M.z1 - M.z0) / st) + 1;
  const N = nx * nz;
  const hq = new Float64Array(N), ok = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = M.x0 + i * st, z = M.z0 + j * st;
    hq[j * nx + i] = Math.round(heightAt(x, z) * 1e5) / 1e5;
    ok[j * nx + i] = x > M.x0 + P.margin - 1e-9 && x < M.x1 - P.margin + 1e-9 && z > M.z0 + P.margin - 1e-9 && z < M.z1 - P.margin + 1e-9 ? 1 : 0;
  }
  // terrain steepness penalty per node (a trail is not built across a cliff)
  const sp = new Float64Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = hq[j * nx + Math.max(0, i - 1)], b = hq[j * nx + Math.min(nx - 1, i + 1)];
    const c = hq[Math.max(0, j - 1) * nx + i], d = hq[Math.min(nz - 1, j + 1) * nx + i];
    const S = Math.hypot((b - a) / (2 * st), (d - c) / (2 * st)), o = Math.max(0, S - Cc.s0);
    sp[j * nx + i] = Cc.cs * o * o;
  }
  const node = ([x, z]) => Math.round((z - M.z0) / st) * nx + Math.round((x - M.x0) / st);
  const s0 = node(P.start), g0 = node(P.goal);
  ok[s0] = 1; ok[g0] = 1;
  const S = N * 16;
  const dist = new Float64Array(S).fill(Infinity), prev = new Int32Array(S).fill(-1);
  // binary heap of (cost, state)
  let hc = new Float64Array(1 << 16), hs = new Int32Array(1 << 16), hn = 0;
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
  for (let d = 0; d < 16; d++) { dist[s0 * 16 + d] = 0; push(0, s0 * 16 + d); }
  let end = -1;
  while (hn > 0) {
    const [c, s] = pop();
    if (c > dist[s]) continue;
    const n = s >> 4, d = s & 15;
    if (n === g0) { end = s; break; }
    const i = n % nx, j = (n - i) / nx;
    for (let e = 0; e < 16; e++) {
      const D = DIRS[e], ni = i + D.dx, nj = j + D.dz;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const m = nj * nx + ni;
      if (!ok[m]) continue;
      const L = D.len * st, g = Math.abs(hq[m] - hq[n]) / L, over = Math.max(0, g - Cc.g0);
      const k = Math.min(Math.abs(e - d), 16 - Math.abs(e - d));
      const c2 = c + L * (1 + Cc.a * g * g + Cc.b * over * over + 0.5 * (sp[n] + sp[m])) + Cc.turn * (k * k) / 16;
      const s2 = m * 16 + e;
      if (c2 < dist[s2]) { dist[s2] = c2; prev[s2] = s; push(c2, s2); }
    }
  }
  if (end < 0) throw new Error("terrain-plan: no trail found");
  const out = [];
  for (let s = end; s >= 0; s = prev[s]) {
    const n = s >> 4, i = n % nx, j = (n - i) / nx;
    const p = [M.x0 + i * st, M.z0 + j * st];
    if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
  }
  out.reverse();
  return { nodes: out, cost: dist[end] };
}

function chaikin(pts, iters) {
  let p = pts;
  for (let k = 0; k < iters; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      q.push([0.75 * ax + 0.25 * bx, 0.75 * az + 0.25 * bz], [0.25 * ax + 0.75 * bx, 0.25 * az + 0.75 * bz]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
function resample(pts, n) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1], out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (L * i) / (n - 1);
    while (k < pts.length - 2 && cum[k + 1] < s) k++;
    const u = (s - cum[k]) / Math.max(1e-12, cum[k + 1] - cum[k]);
    out.push([pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]);
  }
  return { pts: out, L };
}

const CLASS = { green: 0, amber: 1, red: 2 };
export const CLASS_NAMES = ["green", "amber", "red"];

/** buildTrail() -> { x, y, z, s (horizontal arc length), l3 (3D cumulative), L, L3, grade, cls, runs, red: {i0, i1, s0, s1}, cairns, iTop } */
export function buildTrail() {
  const P = TRAIL;
  const { nodes, cost } = searchPath();
  const sm = chaikin(nodes, P.chaikin);
  const { pts, L } = resample(sm, P.stations);
  const n = pts.length;
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = pts[i][0]; z[i] = pts[i][1]; y[i] = heightAt(x[i], z[i]); s[i] = (L * i) / (n - 1); }
  const l3 = new Float64Array(n);
  for (let i = 1; i < n; i++) l3[i] = l3[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]);
  // grade by central differences, Gaussian-smoothed along s
  const ds = L / (n - 1);
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    raw[i] = (y[b] - y[a]) / ((b - a) * ds);
  }
  const sig = P.gradeSigma / ds, R = Math.ceil(sig * 3);
  const grade = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0, wsum = 0;
    for (let k = -R; k <= R; k++) {
      const j = Math.min(n - 1, Math.max(0, i + k)), w = Math.exp(-0.5 * (k / sig) * (k / sig));
      acc += w * raw[j]; wsum += w;
    }
    grade[i] = acc / wsum;
  }
  // classes, then merge short runs into the longer neighbour
  const cls = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const g = Math.abs(grade[i]); cls[i] = g >= P.classes.red ? CLASS.red : g >= P.classes.amber ? CLASS.amber : CLASS.green; }
  const runsOf = () => {
    const r = [];
    let a = 0;
    for (let i = 1; i <= n; i++) if (i === n || cls[i] !== cls[a]) { r.push({ c: cls[a], i0: a, i1: i - 1 }); a = i; }
    return r;
  };
  const minN = Math.round(P.minRun / ds);
  for (let pass = 0; pass < 4; pass++) {
    const r = runsOf();
    let changed = false;
    for (let k = 0; k < r.length; k++) {
      const q = r[k];
      if (q.i1 - q.i0 + 1 >= minN) continue;
      const left = r[k - 1], right = r[k + 1];
      const tgt = !left ? right : !right ? left : (left.i1 - left.i0 >= right.i1 - right.i0 ? left : right);
      if (!tgt) continue;
      for (let i = q.i0; i <= q.i1; i++) cls[i] = tgt.c;
      changed = true;
      break;
    }
    if (!changed) break;
  }
  const runs = runsOf().map((q) => ({ cls: CLASS_NAMES[q.c], i0: q.i0, i1: q.i1, s0: s[q.i0], s1: s[q.i1] }));
  const reds = runs.filter((q) => q.cls === "red");
  const red = reds.reduce((a, b) => (!a || b.i1 - b.i0 > a.i1 - a.i0 ? b : a), null);
  let iTop = 0;
  for (let i = 1; i < n; i++) if (y[i] > y[iTop]) iTop = i;
  // cairns: evenly along s, nudged off the exact ends
  const cairns = [];
  for (let k = 0; k < P.cairns; k++) {
    const i = Math.round(((k + 0.5) / P.cairns) * (n - 1));
    // sit beside the line (left of travel), 2.6 cm off it
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    const tx = x[b] - x[a], tz = z[b] - z[a], tl = Math.hypot(tx, tz) || 1;
    const cx = x[i] - (tz / tl) * 0.032, cz = z[i] + (tx / tl) * 0.032;
    cairns.push({ i, s: s[i], x: cx, z: cz, y: heightAt(cx, cz) });
  }
  return { n, x, y, z, s, l3, L, L3: l3[n - 1], grade, cls, runs, reds: reds.length, red, iTop, cairns, nodes: nodes.length, cost };
}

/** station index at horizontal arc length s (fractional) */
export const stationAt = (TR, s) => clamp(s / TR.L) * (TR.n - 1);
/** point on the trail at arc length s (linear between stations) -> [x, y, z] */
export function trailPoint(TR, s) {
  const f = stationAt(TR, s), i = Math.min(TR.n - 2, Math.floor(f)), u = f - i;
  return [lerp(TR.x[i], TR.x[i + 1], u), lerp(TR.y[i], TR.y[i + 1], u), lerp(TR.z[i], TR.z[i + 1], u)];
}

/** fingerprint of the planned trail (Node and the page must agree) */
export function fingerprint(TR) {
  const parts = [TR.n, TR.nodes, TR.L.toFixed(4), TR.reds, TR.red ? `${TR.red.i0}-${TR.red.i1}` : "none", TR.iTop];
  for (let i = 0; i < TR.n; i += 16) parts.push(`${TR.x[i].toFixed(4)},${TR.y[i].toFixed(4)},${TR.z[i].toFixed(4)}`);
  for (const r of TR.runs) parts.push(`${r.cls[0]}${r.i0}`);
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// ------------------------------------------------------------------------------------------------ the chart
// The flattened curtain stands on its own walnut plinth in front of the model, at the SAME base level (y = 0) as the
// curtain on the model: x = distance along the trail (compressed to W), y = height above the base level x E
// (vertical exaggeration on top of the model's own).
// The panel leans back by `lean` (radians) like a display board, so it faces the raised hero camera squarely.
export const CHART = { w: 3.25, z: 1.64, base: 0, E: 2.4, lean: 0.24, lift: 0.55, stand: { d: 0.14, rim: 0.06 } };
export const chartX = (TR, s) => -CHART.w / 2 + (CHART.w * s) / TR.L;
/** chart height (along the leaning panel) of a trail point at height y */
export const chartH = (y) => CHART.E * (y - MODEL.base);
export const chartY = (y) => CHART.base + chartH(y) * Math.cos(CHART.lean);
export const chartZ = (y) => CHART.z - chartH(y) * Math.sin(CHART.lean);

// ------------------------------------------------------------------------------------------------ the timeline
export const TIMES = {
  draw: { t0: -0.35, t1: 2.55 },                // bold trail ink runs from the valley floor (head by horizontal s)
  run: { t0: 2.75, t1: 5.95 },                  // the map pin runs from the trailhead to the saddle (the high point)
  pin: { in0: 2.45, in1: 2.75, out0: 6.0, out1: 6.3 },
  ghost: { in0: 5.4, in1: 5.9, out0: 11.5, out1: 12.1, level: 0.22 }, // terrain over the curtain goes see-through (x-ray window)
  drop: { t0: 5.6, span: 2.3, dur: 0.6 },      // curtain columns fall in order along s
  peel: { t0: 8.72, span: 1.9, dur: 1.1 },      // columns peel off and unroll into the chart in order along s
  chart: { t0: 11.55, t1: 11.95 },              // base rail and elevation lines come up once the chart is flat
  pulse: { t0: 11.75, period: 1.0 },            // the red stretch pulses (chart + the trail on the model)
  stepEvery: 0.2,                               // boot-step tick spacing along the trail (m)
};

/** trail draw head (horizontal arc length) at t */
export const drawS = (TR, t) => TR.L * ease.inOutSine(clamp((t - TIMES.draw.t0) / (TIMES.draw.t1 - TIMES.draw.t0)));
/** fraction of the 3D line length drawn at horizontal arc length s (screenLines progress) */
export function l3At(TR, s) {
  const f = stationAt(TR, s), i = Math.min(TR.n - 2, Math.floor(f));
  return lerp(TR.l3[i], TR.l3[i + 1], f - i) / TR.L3;
}
/** pin position along the trail (horizontal s) */
export const pinS = (TR, t) => TR.s[TR.iTop] * ease.inOutSine(clamp((t - TIMES.run.t0) / (TIMES.run.t1 - TIMES.run.t0)));
/** pin scale 0..1 */
export const pinScale = (t) => ease.outBack(clamp((t - TIMES.pin.in0) / (TIMES.pin.in1 - TIMES.pin.in0))) * (1 - ease.inCubic(clamp((t - TIMES.pin.out0) / (TIMES.pin.out1 - TIMES.pin.out0))));
/** terrain opacity */
export function ghostAt(t) {
  const G = TIMES.ghost;
  const a = smoothstep(G.in0, G.in1, t), b = smoothstep(G.out0, G.out1, t);
  return 1 - (1 - G.level) * a * (1 - b);
}
/** true while the curtain must be drawn BEFORE the see-through terrain (it lives inside the model) */
export const curtainFirst = (t) => t < TIMES.ghost.out1;
/** invert a monotone time -> s function by bisection (planner use: sound cue times) */
function timeOf(f, target, a, b) {
  let lo = a, hi = b;
  for (let k = 0; k < 50; k++) { const m = 0.5 * (lo + hi); if (f(m) < target) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}

const outBounceSoft = (u) => {
  // one fall with two small rebounds (Penner outBounce with the rebounds halved)
  const b = ease.outBounce(u);
  return u < 1 / 2.75 ? b : 1 - 0.5 * (1 - b);
};

/**
 * columnAt(TR, i, t) -> { x, zTop, zBot, yTop, yBot, flat } — one curtain column at time t, all closed forms.
 *   drop: bottom falls from the trail to the base level (outBounce, rebounds halved), in order along s;
 *   peel: the column lifts on an arc and lands at its chart station (x = distance, height x E), in order along s.
 */
export function columnAt(TR, i, t, out = {}) {
  const f = TR.s[i] / TR.L;
  const D = TIMES.drop, P = TIMES.peel, C = CHART;
  const d = outBounceSoft(clamp((t - (D.t0 + D.span * f)) / D.dur));
  const up = clamp((t - (P.t0 + P.span * f)) / P.dur);
  const u = ease.inOutCubic(up), arc = C.lift * Math.sin(Math.PI * u);
  const y = TR.y[i] + TRAIL.lift;
  const topMap = y, botMap = y - (y - MODEL.base) * d;
  out.x = lerp(TR.x[i], chartX(TR, TR.s[i]), u);
  out.zTop = lerp(TR.z[i], chartZ(y), u);
  out.zBot = lerp(TR.z[i], C.z, u);
  out.yTop = lerp(topMap, chartY(y), u) + arc;
  out.yBot = lerp(botMap, C.base, u) + arc;
  out.flat = u;
  return out;
}
/** red pulse 0..1 at t (0 before the pulse starts) */
export function pulseAt(t) {
  const P = TIMES.pulse;
  if (t < P.t0) return 0;
  const a = smoothstep(P.t0, P.t0 + 0.35, t);
  return a * (0.55 + 0.45 * Math.cos((2 * Math.PI * (t - P.t0 - 0.35)) / P.period));
}

// ------------------------------------------------------------------------------------------------ the camera
// camAt(t) is a pure function: hand-set shots blended with smoothsteps. The chase rides a heavily smoothed copy of the
// trail (a "rail") so the switchbacks do not whip the camera: the pin zig-zags across the frame instead.
export const SHOTS = {
  open: { target: [-0.2, 0.25, -0.15], az0: 0.22, az1: 0.04, el: 0.86, d: 3.9, fov: 36 },
  chase: { off0: [-0.75, 0.62, 1.25], off1: [-0.45, 1.4, 1.0], ahead: 0.35, look: 0.04, fov: 36, fov1: 38, sigma: 0.45 },
  curtain: { target: [-0.55, 0.22, 0.5], az0: -0.28, az1: -0.16, el: 0.72, d0: 4.3, d1: 4.0, fov: 35 },
  hero: { target: [0.0, 0.4, 0.85], az: 0.0, el: 0.5, d0: 4.92, d1: 4.74, fov: 28 },
  blends: [[2.55, 3.35], [5.4, 6.0], [9.0, 11.7]],
};
const sph = (T, az, el, d) => [T[0] + d * Math.sin(az) * Math.cos(el), T[1] + d * Math.sin(el), T[2] + d * Math.cos(az) * Math.cos(el)];

/** rail: Gaussian-smoothed trail (x, y, z) per station, extrapolated linearly past both ends */
export function buildRail(TR, sigma = SHOTS.chase.sigma) {
  const n = TR.n, ds = TR.L / (n - 1), sg = sigma / ds, R = Math.ceil(sg * 3);
  const rx = new Float64Array(n), ry = new Float64Array(n), rz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let ax = 0, ay = 0, az = 0, w = 0;
    for (let k = -R; k <= R; k++) {
      const j = i + k, wk = Math.exp(-0.5 * (k / sg) * (k / sg));
      // reflect past the ends so the ends keep their direction
      const jj = j < 0 ? 0 : j >= n ? n - 1 : j;
      const ex = j < 0 ? 2 * TR.x[0] - TR.x[Math.min(n - 1, -j)] : j >= n ? 2 * TR.x[n - 1] - TR.x[Math.max(0, 2 * (n - 1) - j)] : TR.x[jj];
      const ez = j < 0 ? 2 * TR.z[0] - TR.z[Math.min(n - 1, -j)] : j >= n ? 2 * TR.z[n - 1] - TR.z[Math.max(0, 2 * (n - 1) - j)] : TR.z[jj];
      ax += wk * ex; ay += wk * TR.y[jj]; az += wk * ez; w += wk;
    }
    rx[i] = ax / w; ry[i] = ay / w; rz[i] = az / w;
  }
  const at = (s) => {
    if (s < 0) { const dx = rx[1] - rx[0], dz = rz[1] - rz[0], l = Math.hypot(dx, dz) || 1; return [rx[0] + (dx / l) * s, ry[0], rz[0] + (dz / l) * s]; }
    if (s > TR.L) { const dx = rx[n - 1] - rx[n - 2], dz = rz[n - 1] - rz[n - 2], l = Math.hypot(dx, dz) || 1, e = s - TR.L; return [rx[n - 1] + (dx / l) * e, ry[n - 1], rz[n - 1] + (dz / l) * e]; }
    const f = s / ds, i = Math.min(n - 2, Math.floor(f)), u = f - i;
    return [lerp(rx[i], rx[i + 1], u), lerp(ry[i], ry[i + 1], u), lerp(rz[i], rz[i + 1], u)];
  };
  return { rx, ry, rz, at };
}

export function makeCamera(TR) {
  const S = SHOTS, rail = buildRail(TR);
  const sTop = TR.s[TR.iTop];
  const open = (t) => {
    const O = S.open, u = clamp(t / 3.2);
    return { pos: sph(O.target, lerp(O.az0, O.az1, u), O.el, O.d), target: O.target, fov: O.fov };
  };
  const chase = (t) => {
    // a crane that rides the smoothed rail at a fixed bearing from the front-left, rising and tilting down as the pin
    // nears the saddle; it looks between the rail and the pin, a little ahead
    const C = S.chase, s = pinS(TR, t), k = smoothstep(0.35, 1, s / sTop);
    const r = rail.at(s), a = rail.at(s + C.ahead), pp = trailPoint(TR, s);
    const off = C.off0.map((v, i) => lerp(v, C.off1[i], k));
    const tg = [lerp(a[0], pp[0], 0.5), lerp(a[1], pp[1], 0.5) + C.look, lerp(a[2], pp[2], 0.5)];
    return { pos: [r[0] + off[0], r[1] + off[1], r[2] + off[2]], target: tg, fov: lerp(C.fov, C.fov1, k) };
  };
  const curtain = (t) => {
    const C = S.curtain, u = ease.inOutSine(clamp((t - 6) / 3));
    return { pos: sph(C.target, lerp(C.az0, C.az1, u), C.el, lerp(C.d0, C.d1, u)), target: C.target, fov: C.fov };
  };
  const hero = (t) => {
    const H = S.hero, u = ease.inOutSine(clamp((t - 11.7) / 3.3));
    return { pos: sph(H.target, H.az, H.el, lerp(H.d0, H.d1, u)), target: H.target, fov: H.fov };
  };
  const mix = (A, B, w) => ({ pos: A.pos.map((v, k) => lerp(v, B.pos[k], w)), target: A.target.map((v, k) => lerp(v, B.target[k], w)), fov: lerp(A.fov, B.fov, w) });
  const [b1, b2, b3] = S.blends;
  /** camAt(t) -> { pos, target, fov } */
  const camAt = (t) => {
    if (t < b1[0]) return open(t);
    if (t < b1[1]) return mix(open(t), chase(t), ease.inOutSine((t - b1[0]) / (b1[1] - b1[0])));
    if (t < b2[0]) return chase(t);
    if (t < b2[1]) return mix(chase(t), curtain(t), ease.inOutSine((t - b2[0]) / (b2[1] - b2[0])));
    if (t < b3[0]) return curtain(t);
    if (t < b3[1]) return mix(curtain(t), hero(t), ease.inOutSine((t - b3[0]) / (b3[1] - b3[0])));
    return hero(t);
  };
  return { camAt, rail };
}

// ------------------------------------------------------------------------------------------------ sound events
/** planEvents(TR) -> [{ kind, t, k? }] — every cue from the same plan as the picture */
export function planEvents(TR) {
  const ev = [];
  const D = TIMES.draw;
  TR.cairns.forEach((c, k) => ev.push({ kind: "cairn", k, t: timeOf((t) => drawS(TR, t), c.s, D.t0, D.t1) }));
  const sTop = TR.s[TR.iTop], R = TIMES.run;
  for (let k = 1; k * TIMES.stepEvery < sTop; k++) ev.push({ kind: "step", k, t: timeOf((t) => pinS(TR, t), k * TIMES.stepEvery, R.t0, R.t1) });
  ev.push({ kind: "pinIn", t: TIMES.pin.in0 });
  ev.push({ kind: "dropSwish", t: TIMES.drop.t0 });
  ev.push({ kind: "dropCloth", t: TIMES.drop.t0 + 0.1, dur: TIMES.drop.span + TIMES.drop.dur - 0.2 });
  ev.push({ kind: "peelSwish", t: TIMES.peel.t0 });
  ev.push({ kind: "peelCloth", t: TIMES.peel.t0 + 0.15, dur: TIMES.peel.span + TIMES.peel.dur - 0.3 });
  ev.push({ kind: "snap", t: TIMES.peel.t0 + TIMES.peel.span + TIMES.peel.dur });
  ev.push({ kind: "redNote", t: TIMES.pulse.t0 + 0.3 });
  return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
}
