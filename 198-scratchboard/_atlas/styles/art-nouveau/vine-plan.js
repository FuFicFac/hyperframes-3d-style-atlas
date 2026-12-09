// styles/art-nouveau/vine-plan.js — the planner for "Art Nouveau" (style 191). Plain data and plain functions: no THREE,
// no window, no DOM. scene.config.js imports it (SCORE, framing, in Node) and style.js imports it (the picture, in Chrome).
//
// WHAT grows: seeded whiplash vines (curvature-profile "turtle" curves whose curvature reverses: S shapes), branches that
// merge tangentially into other lines (Bézier joins), free tendrils that end in a curl and a blossom, the lily stem and the
// two halo rings — the left half of everything is designed, the right half is its exact mirror (x -> -x).
// WHEN: every line has an arc-length growth schedule s(t) (a time window, an ease, and a curvature "cost" so the tip slows
// in tight curls); the right half runs a little later and slower than the left (never mechanical).
// WHERE ELSE: leaves at fixed arc positions unfurl when the tip passes; blossoms open at tendril ends; the lily's six petals
// open one by one inside the halo.
// CELLS: the finished lines are rasterised once (2.5 mm px) with each pixel's arrival time; the closed regions between them
// are found by flood fill; each cell's outline closes at the latest arrival on its boundary; each cell floods with flat
// colour from the point where it closed (geodesic chamfer distance inside the cell) after its outline is complete.
//
// Numerics: only + − × / and sqrt, Math.round/floor, polynomial sin/cos (psin/pcos below): Node and Chrome compute the
// same bits, and fingerprint() hashes the key results so the demo can check both sides agree.
import { rng, clamp } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

const PI = 3.141592653589793, TAU = 2 * PI, HPI = PI / 2, DEG = PI / 180;

/** sin by range reduction + Taylor to x^15 (|err| < 1e-12 on [-π/2, π/2]); identical in every JS engine */
export function psin(x) {
  let r = x - TAU * Math.round(x / TAU);
  if (r > HPI) r = PI - r; else if (r < -HPI) r = -PI - r;
  const q = r * r;
  return r * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - (q / 156) * (1 - q / 210)))))));
}
export const pcos = (x) => psin(x + HPI);

/** smoothstep and a "mostly linear, eased ends" growth profile g(u) = mix(u, smoothstep(u), m) and its inverse */
const sstep = (u) => u * u * (3 - 2 * u);
const gEase = (u, m) => u + m * (sstep(u) - u);
function gInv(y, m) {
  let a = 0, b = 1;
  for (let i = 0; i < 48; i++) { const c = 0.5 * (a + b); if (gEase(c, m) < y) a = c; else b = c; }
  return 0.5 * (a + b);
}

// ------------------------------------------------------------------------------------------------ curve construction
/** dense polyline [x0, y0, x1, y1, ...] from a curvature-profile turtle: pieces [[len, k0, k1], ...] (k in 1/m, + = left) */
function turtle(start, dir, pieces, step = 0.0015) {
  let x = start[0], y = start[1], dx = dir[0], dy = dir[1];
  const out = [x, y];
  for (const [L, k0, k1] of pieces) {
    const n = Math.max(1, Math.round(L / step)), d = L / n;
    for (let i = 0; i < n; i++) {
      const km = k0 + ((k1 - k0) * (i + 0.5)) / n;
      // rotate by half the turn, step, rotate by the other half (midpoint rule)
      const a = km * d * 0.5, c = pcos(a), s = psin(a);
      let ex = dx * c - dy * s, ey = dx * s + dy * c;
      x += ex * d; y += ey * d;
      const ex2 = ex * c - ey * s, ey2 = ex * s + ey * c;
      const l = Math.sqrt(ex2 * ex2 + ey2 * ey2);
      dx = ex2 / l; dy = ey2 / l;
      out.push(x, y);
    }
  }
  return out;
}

/** dense polyline from a chain of cubic Béziers [P0, C1, C2, P1, C1, C2, P2, ...] */
function bezier(cp, sub = 160) {
  const out = [cp[0][0], cp[0][1]];
  for (let k = 0; k + 3 < cp.length; k += 3) {
    const [p0, p1, p2, p3] = [cp[k], cp[k + 1], cp[k + 2], cp[k + 3]];
    for (let i = 1; i <= sub; i++) {
      const u = i / sub, v = 1 - u;
      const a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      out.push(a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]);
    }
  }
  return out;
}

/** resample a dense polyline at uniform arc length ds -> { X, Y, TX, TY, K, S, n, L } (K = smoothed signed curvature) */
function resample(dense, ds) {
  const m = dense.length / 2, cum = new Float64Array(m);
  for (let i = 1; i < m; i++) {
    const ax = dense[2 * i] - dense[2 * i - 2], ay = dense[2 * i + 1] - dense[2 * i - 1];
    cum[i] = cum[i - 1] + Math.sqrt(ax * ax + ay * ay);
  }
  const L = cum[m - 1], n = Math.max(2, Math.round(L / ds) + 1), step = L / (n - 1);
  const X = new Float64Array(n), Y = new Float64Array(n), S = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i === n - 1 ? L : i * step;
    while (j < m - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j], f = seg > 0 ? (s - cum[j]) / seg : 0;
    X[i] = dense[2 * j] + (dense[2 * j + 2] - dense[2 * j]) * f;
    Y[i] = dense[2 * j + 1] + (dense[2 * j + 3] - dense[2 * j + 1]) * f;
    S[i] = s;
  }
  const TX = new Float64Array(n), TY = new Float64Array(n), K0 = new Float64Array(n), K = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.sqrt(tx * tx + ty * ty) || 1;
    TX[i] = tx / l; TY[i] = ty / l;
  }
  for (let i = 1; i < n - 1; i++) {
    // signed curvature = cross(T_prev, T_next) / (2 step)
    K0[i] = (TX[i - 1] * TY[i + 1] - TY[i - 1] * TX[i + 1]) / (2 * step);
  }
  K0[0] = K0[1] ?? 0; K0[n - 1] = K0[n - 2] ?? 0;
  const R = Math.max(1, Math.round(0.03 / step)); // ±3 cm box smoothing
  for (let i = 0; i < n; i++) {
    let acc = 0, c = 0;
    for (let k = Math.max(0, i - R); k <= Math.min(n - 1, i + R); k++) { acc += K0[k]; c++; }
    K[i] = acc / c;
  }
  return { X, Y, TX, TY, K, S, n, L, ds: step };
}

const mirrorDense = (d) => d.map((v, i) => (i % 2 ? v : -v));

/** dense polyline through waypoints [[x, y, headingDeg, tension?], ...] (cubic Hermite as Béziers), then an optional
 *  curl: a turtle piece whose curvature ramps k0 -> k1 over len (a whiplash end spiralling in) */
function pathCurve(wps, curl) {
  const cp = [];
  for (let i = 0; i < wps.length - 1; i++) {
    const [x0, y0, h0, k0 = 1] = wps[i], [x1, y1, h1, k1 = 1] = wps[i + 1];
    const L = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 3;
    const d0 = [pcos(h0 * DEG), psin(h0 * DEG)], d1 = [pcos(h1 * DEG), psin(h1 * DEG)];
    if (!i) cp.push([x0, y0]);
    cp.push([x0 + d0[0] * L * k0, y0 + d0[1] * L * k0], [x1 - d1[0] * L * k1, y1 - d1[1] * L * k1], [x1, y1]);
  }
  const dense = bezier(cp, 220);
  if (!curl) return dense;
  const [xe, ye, he] = wps[wps.length - 1];
  const tail = turtle([xe, ye], [pcos(he * DEG), psin(he * DEG)], curl);
  return dense.concat(tail.slice(2));
}

/** monotone cubic (Fritsch–Carlson) through knots [[t, v], ...]: value and its knots' tangents */
function monoKeys(knots) {
  const n = knots.length, t = knots.map((k) => k[0]), v = knots.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (t[i + 1] - t[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const s = 3 / Math.sqrt(h); m[i] = s * a * d[i]; m[i + 1] = s * b * d[i]; }
  }
  return (x) => {
    if (x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0;
    while (i < n - 2 && x > t[i + 1]) i++;
    const h = t[i + 1] - t[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * v[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

// ------------------------------------------------------------------------------------------------ the composition
/**
 * The default composition (left half; the right half mirrors it). Seeded: interior curvatures and lengths get a small
 * seeded jitter, so another seed is another hand-drawn variant of the same design. All lengths in metres, field
 * coordinates: x right (0 = centre line), y up (0 = the field's bottom edge), the panel face is z = 0.
 */
export function defaultDesign(seed = 191) {
  const R = rng(seed);
  const j = (v, a) => v * (1 + a * (R.next() * 2 - 1));
  const field = { fx: 1.24, ys: 1.06, yc: 1.62, topC1: [-1.24, 1.34], topC2: [-0.62, 1.62] };
  const halo = { cx: 0, cy: 1.08, r1: 0.29, r2: 0.355 };
  const ang = (d) => [pcos(d * DEG), psin(d * DEG)];
  const W = { vine: [0.022, 0.032, 0.011], branch: [0.02, 0.022, 0.012], tendril: [0.016, 0.017, 0.008], stem: [0.028, 0.024, 0.02], ring: [0.02, 0.02, 0.02] };
  const jp = (v) => v + 0.012 * (R.next() * 2 - 1), jh = (v) => v + 3 * (R.next() * 2 - 1);
  const curves = [
    // the main whiplash vine: leaves the bottom corner, bows in, whips back out on itself (S), climbs the side, follows
    // the arch inward and ends in a tight curl above the halo. wps: [x, y, heading deg, tension]
    {
      id: "vine", role: "vine", kind: "path", w: W.vine, swell: 0.5, end: "curl",
      wps: [[-field.fx, 0, 56, 1.1], [jp(-0.68), jp(0.28), jh(10), 1.2], [jp(-0.42), jp(0.56), jh(100), 1.15], [jp(-0.66), jp(0.81), jh(170), 1.1],
        [jp(-0.97), jp(0.98), jh(116), 1.1], [jp(-1.0), jp(1.21), jh(72), 1.1], [jp(-0.7), jp(1.41), jh(14), 1.1], [-0.42, 1.44, -24, 1]],
      curl: [[0.12, -6, -12], [0.2, -12, -34]],
      // growth keys [t, fraction of length]: steady climb in beat 1, the S whip through beat 2, a quick finish in beat 3
      keys: [[0, 0.014], [1.0, 0.09], [2.0, 0.21], [3.0, 0.32], [4.5, 0.48], [5.8, 0.67], [6.5, 0.92], [6.9, 1]],
      leaves: [
        { at: 0.52, side: 1, type: "lance", len: 0.19, ang: 42 },
        { at: 1.1, side: 1, type: "broad", len: 0.16, ang: 52 },
        { at: 1.33, side: -1, type: "lance", len: 0.18, ang: 44 },
        { at: 1.74, side: 1, type: "broad", len: 0.15, ang: 50 },
        { at: 2.1, side: -1, type: "lance", len: 0.17, ang: 38 },
        { at: 2.52, side: -1, type: "broad", len: 0.13, ang: 46 },
      ],
    },
    // inner branch: leaves the vine at its first bow and merges tangentially into the stem (a vase with its mirror)
    {
      id: "inner", role: "branch", kind: "join", parent: "vine", at: 0.66, to: { stemY: 0.44 }, w: W.branch, swell: 0.3, end: "join",
      reach: [0.22, 0.24], leaves: [{ at: 0.4, side: -1, type: "broad", len: 0.12, ang: 50 }], speed: 0.3,
    },
    // upper branch: leaves the vine on the side and hooks down round the halo, merging into the outer ring
    {
      id: "upper", role: "branch", kind: "join", parent: "vine", at: 1.74, to: { ringDeg: 172, ring: "r2", dir: "ccw" }, w: W.branch, swell: 0.3,
      end: "join", reach: [0.2, 0.22], leaves: [], speed: 0.45,
    },
    // a free tendril that springs outward from the whip and curls toward the border, a blossom at its tip
    {
      id: "tendril", role: "tendril", kind: "turtle", parent: "vine", at: 1.22, turn: -28, w: W.tendril, swell: 0.3, end: "curl",
      pieces: [[0.1, -1.5, -4], [0.16, -4, -18]], blossom: { r: 0.05, petals: 5 }, speed: 0.34,
    },
    // a small tendril near the corner, curling down into the bottom cell (something more to watch in beat 1)
    {
      id: "tendril3", role: "tendril", kind: "turtle", parent: "vine", at: 0.36, turn: -24, w: W.tendril, swell: 0.3, end: "curl",
      pieces: [[0.1, -1.2, -4.5], [0.13, -4.5, -22]], blossom: { r: 0.04, petals: 5 }, speed: 0.3,
    },
    // a tendril from the inner branch curling up into the vase
    {
      id: "tendril2", role: "tendril", kind: "turtle", parent: "inner", at: 0.3, turn: 34, w: W.tendril, swell: 0.3, end: "curl",
      pieces: [[0.14, 2, 5], [0.14, 5, 18]], blossom: { r: 0.045, petals: 5 }, speed: 0.34,
    },
  ];
  // centre pieces (not mirrored): the stem and the two halo rings (each drawn as two mirrored halves from the bottom)
  const centre = [
    {
      id: "stem", role: "stem", kind: "turtle", start: [0, 0], dir: [0, 1], w: W.stem, swell: 0, end: "join",
      pieces: [[halo.cy - 0.04, 0, 0]], leaves: [{ at: 0.1, side: 1, type: "lance", len: 0.24, ang: 34, pair: true }, { at: 0.3, side: 1, type: "broad", len: 0.16, ang: 50, pair: true }],
      window: [3.7, 7.2], ease: 0.5, cost: 0,
    },
  ];
  const rings = [
    { id: "ring2", role: "ring", r: halo.r2, w: W.ring, window: [5.2, 6.9] },
    { id: "ring1", role: "ring", r: halo.r1, w: [0.016, 0.016, 0.016], window: [5.6, 7.3] },
  ];
  return { seed, field, halo, curves, centre, rings };
}

// ------------------------------------------------------------------------------------------------ placement
/**
 * panelToWorld(panel, x, y, z = 0) -> [X, Y, Z]: a point in field coordinates (x right, y up from the field's bottom edge,
 * z out of the face) to world coordinates, for a panel standing on the floor and leaning back by panel.lean (rad).
 * The panel's lowest outer edge (field y = -(border + frame), back face z = -depth) touches the floor y = 0 at z = z0.
 */
export function panelToWorld(P, x, y, z = 0) {
  const c = pcos(P.lean), s = psin(P.lean);
  const yb = -(P.border + P.frame);
  const yOff = -(yb * c + -P.depth * s);
  return [x, y * c + z * s + yOff, -y * s + z * c + P.z0 - (-yb * s)];
}

// ------------------------------------------------------------------------------------------------ outline helpers
/** offset a closed CCW polyline outward by d (miter joins, limited) */
export function offsetOutline(pts, d, { round = true } = {}) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1];
    const l1 = Math.sqrt(e1x * e1x + e1y * e1y) || 1, l2 = Math.sqrt(e2x * e2x + e2y * e2y) || 1;
    e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
    // outward normals of a CCW outline point to the right of travel: (ey, -ex)
    const n1x = e1y, n1y = -e1x, n2x = e2y, n2y = -e2x;
    const cross = e1x * e2y - e1y * e2x, dot = n1x * n2x + n1y * n2y;
    if (round && cross > 0 && dot < 0.94 && d > 0) {
      // convex corner: an arc of radius d round the vertex, from n1 to n2 (left turn = CCW sweep of the normal)
      const steps = Math.max(2, Math.ceil(Math.acos(Math.max(-1, Math.min(1, dot))) / 0.12));
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      for (let k = 0; k <= steps; k++) {
        const th = (ang * k) / steps, cs = Math.cos(th), sn = Math.sin(th);
        out.push([b[0] + (n1x * cs - n1y * sn) * d, b[1] + (n1x * sn + n1y * cs) * d]);
      }
      continue;
    }
    let mx = n1x + n2x, my = n1y + n2y;
    const ml = Math.sqrt(mx * mx + my * my) || 1;
    mx /= ml; my /= ml;
    const cosH = mx * n1x + my * n1y;
    const k = d / Math.max(0.5, cosH);
    out.push([b[0] + mx * k, b[1] + my * k]);
  }
  return out;
}

/** field outline, closed, CCW: bottom edge, right side, top arch (Bézier), left side */
export function fieldOutline(F, step = 0.01) {
  const top = bezier([[-F.fx, F.ys], F.topC1, F.topC2, [0, F.yc]], 80);
  const topR = [];
  for (let i = top.length - 2; i >= 0; i -= 2) topR.push(-top[i], top[i + 1]);
  // left half of the arch from the left corner to the centre, then mirror to the right corner
  const arch = [...top, ...topR.slice(2)];
  const pts = [];
  const push = (x, y) => pts.push([x, y]);
  const nB = Math.round((2 * F.fx) / step);
  for (let i = 0; i < nB; i++) push(-F.fx + (2 * F.fx * i) / nB, 0);
  const nS = Math.round(F.ys / step);
  for (let i = 0; i < nS; i++) push(F.fx, (F.ys * i) / nS);
  // arch from the right corner to the left corner
  for (let i = arch.length - 2; i >= 0; i -= 2) push(arch[i], arch[i + 1]);
  for (let i = 1; i < nS; i++) push(-F.fx, F.ys - (F.ys * i) / nS);
  return pts;
}
/** the arch's top height at x (field coordinates), from the Bézier (monotone in x on the left half) */
function archTable(F, n = 600) {
  const d = bezier([[-F.fx, F.ys], F.topC1, F.topC2, [0, F.yc]], n);
  return (x) => {
    const ax = -Math.abs(x);
    let k = 0;
    while (k < d.length / 2 - 2 && d[2 * k + 2] < ax) k++;
    const x0 = d[2 * k], x1 = d[2 * k + 2], f = x1 > x0 ? clamp((ax - x0) / (x1 - x0)) : 0;
    return d[2 * k + 1] + (d[2 * k + 3] - d[2 * k + 1]) * f;
  };
}

// ------------------------------------------------------------------------------------------------ templates (unit size)
/** leaf outlines: base at the origin, tip at (1, 0), closed polylines (unit length) */
export const LEAF_TEMPLATES = {
  lance: { upper: [[0, 0], [0.22, 0.2], [0.66, 0.17], [1, 0]], lower: [[1, 0], [0.7, -0.1], [0.3, -0.17], [0, 0]], vein: [[0.04, 0], [0.45, 0.035], [0.86, 0.0]] },
  broad: { upper: [[0, 0], [0.06, 0.38], [0.72, 0.36], [1, 0]], lower: [[1, 0], [0.74, -0.3], [0.1, -0.34], [0, 0]], vein: [[0.05, 0], [0.5, 0.04], [0.84, 0.0]] },
};
/** a blossom petal (unit radius): base at the origin, round tip at (1, 0) */
export const PETAL_TEMPLATE = { upper: [[0, 0], [0.18, 0.42], [1.02, 0.62], [1, 0]], lower: [[1, 0], [1.02, -0.62], [0.18, -0.42], [0, 0]] };

export function templateOutline(T, sub = 24) {
  const a = bezier(T.upper, sub), b = bezier(T.lower, sub);
  const pts = [];
  for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]]);
  for (let i = 2; i < b.length - 2; i += 2) pts.push([b[i], b[i + 1]]);
  return pts;
}
export function templateVein(T, sub = 24) {
  const [p0, p1, p2] = T.vein;
  const pts = [];
  for (let i = 0; i <= sub; i++) {
    const u = i / sub, v = 1 - u;
    pts.push([v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]);
  }
  return pts;
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createVinePlan({ design, timing, raster }) -> plan
 *   timing: { lag (s the right half runs behind), stretch (right half duration factor), fill: { from, to, minDur, maxDur,
 *             after }, lily: { bud:[t0,t1], open:[t0, step, dur], order:[...6 indices], stamens:[t0,t1] }, leafDur, bloomDur }
 *   raster: { px } (metres per cell pixel; default 0.0025)
 */
export function createVinePlan(cfg = {}) {
  const D = cfg.design ?? defaultDesign(cfg.seed ?? 191);
  const T = {
    lag: 0.22, stretch: 1.05, leafDur: 0.8, bloomDur: 0.9, ds: 0.004,
    fill: { from: 6.0, to: 8.7, minDur: 0.55, maxDur: 1.25, after: 0.12, step: 0.2 },
    lily: { bud: [7.4, 8.6], open: [9.05, 0.32, 0.95], order: [1, 5, 2, 4, 0, 3], stamens: [10.95, 11.55] },
    ...(cfg.timing ?? {}),
  };
  const F = D.field, H = D.halo, DS = T.ds;
  const curves = [];
  const byId = {};

  function finish(c, dense) {
    const g = resample(dense, DS);
    Object.assign(c, g);
    // width profile: start / peak / end widths, swell where the line runs straight, thin in tight curls
    const [w0, w1, w2] = c.w;
    const Wd = new Float64Array(g.n);
    for (let i = 0; i < g.n; i++) {
      const u = g.S[i] / g.L;
      const base = u < 0.35 ? w0 + (w1 - w0) * sstep(u / 0.35) : w1 + (w2 - w1) * sstep((u - 0.35) / 0.65);
      const k = Math.abs(g.K[i]);
      const straight = 1 - Math.min(1, k / 7);
      Wd[i] = base * (1 + (c.swell ?? 0) * (straight - 0.5));
    }
    c.W = Wd;
    // growth cost: the tip slows where the line curls
    const C = new Float64Array(g.n);
    for (let i = 1; i < g.n; i++) C[i] = C[i - 1] + g.ds * (1 + (c.cost ?? 0.5) * Math.min(Math.abs(g.K[i]), 40) / 10);
    c.C = C; c.Ctot = C[g.n - 1];
    curves.push(c); byId[c.id] = c;
    return c;
  }
  // curve timing helpers
  function costAtS(c, s) {
    const f = clamp(s / c.ds, 0, c.n - 1), i = Math.min(c.n - 2, Math.floor(f));
    return c.C[i] + (c.C[i + 1] - c.C[i]) * (f - i);
  }
  function sAt(c, t) {
    if (c.keyFn) return t >= c.t1 ? c.L : Math.min(c.L, Math.max(0, c.keyFn(t) * c.L)); // keyed: may start as a stub
    if (t <= c.t0) return 0;
    if (t >= c.t1) return c.L;
    const u = (t - c.t0) / (c.t1 - c.t0), target = gEase(u, c.ease) * c.Ctot;
    let a = 0, b = c.n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (c.C[m] <= target) a = m; else b = m; }
    const f = c.C[b] > c.C[a] ? (target - c.C[a]) / (c.C[b] - c.C[a]) : 0;
    return Math.min(c.L, (a + f) * c.ds);
  }
  function timeAtS(c, s) {
    if (s <= 0) return c.t0;
    if (s >= c.L) return c.t1;
    if (c.keyFn) {
      let a = c.t0, b = c.t1;
      for (let i = 0; i < 50; i++) { const m = 0.5 * (a + b); if (c.keyFn(m) * c.L < s) a = m; else b = m; }
      return 0.5 * (a + b);
    }
    return c.t0 + gInv(costAtS(c, s) / c.Ctot, c.ease) * (c.t1 - c.t0);
  }
  function pointAt(c, s) {
    const f = clamp(s / c.ds, 0, c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), r = f - i;
    return { x: c.X[i] + (c.X[i + 1] - c.X[i]) * r, y: c.Y[i] + (c.Y[i + 1] - c.Y[i]) * r, tx: c.TX[i] + (c.TX[i + 1] - c.TX[i]) * r, ty: c.TY[i] + (c.TY[i + 1] - c.TY[i]) * r, i };
  }

  // ---- build the left half from the design, then mirror it
  function buildSide(side) {
    const sx = side === "L" ? 1 : -1;
    const sfx = side === "L" ? "L" : "R";
    const lagT = side === "L" ? 0 : T.lag, str = side === "L" ? 1 : T.stretch;
    for (const d of D.curves) {
      const c = { ...d, id: `${d.id}${sfx}`, side, mirror: sx, base: d.id };
      let dense;
      if (d.kind === "path") {
        dense = pathCurve(d.wps, d.curl);
        const k0 = d.keys[0][0];
        const ks = d.keys.map(([t, v]) => [k0 + lagT + (t - k0) * str, v]);
        c.keyFn = monoKeys(ks);
        c.t0 = ks[0][0]; c.t1 = ks[ks.length - 1][0];
      } else if (d.kind === "turtle" && !d.parent) {
        dense = turtle(d.start, d.dir, d.pieces);
        c.t0 = d.window[0] + lagT; c.t1 = d.window[0] + lagT + (d.window[1] - d.window[0]) * str;
        c.ease = d.ease ?? 0.4;
      } else {
        const P = byId[`${d.parent}${sfx}`];
        // parents are built mirrored already; work in LEFT coordinates then mirror the dense result
        const pl = pointAt(P, d.at);
        const px = pl.x * sx, ptx = pl.tx * sx; // back to left-half coordinates
        if (d.kind === "turtle") {
          const a = d.turn * DEG, cs = pcos(a), sn = psin(a);
          dense = turtle([px, pl.y], [ptx * cs - pl.ty * sn, ptx * sn + pl.ty * cs], d.pieces);
        } else {
          // Bézier join: leave along the parent tangent, arrive tangent to the target line
          let P3, T3;
          if (d.to.stemY != null) { P3 = [0, d.to.stemY]; T3 = [0, 1]; }
          else {
            const r = d.to.ring === "r1" ? H.r1 : H.r2, a = d.to.ringDeg * DEG;
            P3 = [H.cx + r * pcos(a), H.cy + r * psin(a)];
            T3 = d.to.dir === "ccw" ? [-psin(a), pcos(a)] : [psin(a), -pcos(a)];
          }
          const [r0, r1] = d.reach;
          const P0 = [px, pl.y], Lr = Math.sqrt((P3[0] - P0[0]) ** 2 + (P3[1] - P0[1]) ** 2);
          dense = bezier([P0, [P0[0] + ptx * r0 * Lr * 2.2, P0[1] + pl.ty * r0 * Lr * 2.2], [P3[0] - T3[0] * r1 * Lr * 2.2, P3[1] - T3[1] * r1 * Lr * 2.2], P3]);
        }
        c.parentId = P.id;
        c.t0 = timeAtS(P, d.at) + 0.05;
        const L0 = resample(dense, DS).L;
        c.t1 = c.t0 + (L0 / d.speed) * str;
        c.ease = 0.3;
      }
      if (sx < 0) dense = mirrorDense(dense);
      finish(c, dense);
    }
  }
  buildSide("L");
  buildSide("R");
  for (const d of D.centre) {
    const c = { ...d, side: "C", mirror: 1, base: d.id };
    c.t0 = d.window[0]; c.t1 = d.window[1]; c.ease = d.ease ?? 0.4;
    finish(c, turtle(d.start, d.dir, d.pieces));
  }
  for (const d of D.rings) {
    for (const side of ["L", "R"]) {
      const sx = side === "L" ? -1 : 1;
      // half circle from the bottom of the ring to its top: left half turns clockwise, right half anticlockwise
      const dense = turtle([H.cx, H.cy - d.r], [sx, 0], [[PI * d.r, sx / d.r, sx / d.r]]);
      const c = { ...d, id: `${d.id}${side}`, base: d.id, side, mirror: side === "L" ? 1 : -1, kind: "ring", swell: 0, end: "join", cost: 0 };
      // the turtle's left turn is +k: moving -x at the bottom of a circle and curving up is a right turn (k < 0)
      c.t0 = d.window[0] + (side === "R" ? 0.06 : 0); c.t1 = d.window[1] + (side === "R" ? 0.06 : 0); c.ease = 0.45;
      finish(c, dense);
    }
  }

  // ---- leaves and blossoms (positions from the curves, unfurl times from when the tip passes)
  const leaves = [], blossoms = [];
  for (const c of curves) {
    for (const lf of c.leaves ?? []) {
      const sAtt = Math.min(c.L, lf.at);
      const p = pointAt(c, sAtt);
      const sides = lf.pair ? [1, -1] : [lf.side * c.mirror];
      for (const sd of sides) {
        // leaf axis: the tangent turned by ang toward side sd (sd = +1 left of the travel direction)
        const a = lf.ang * DEG * sd, cs = pcos(a), sn = psin(a);
        const ux = p.tx * cs - p.ty * sn, uy = p.tx * sn + p.ty * cs;
        const t0 = timeAtS(c, sAtt) + 0.04 + (lf.pair && sd < 0 ? 0.12 : 0);
        leaves.push({ id: `${c.id}-leaf${leaves.length}`, curve: c.id, s: sAtt, x: p.x, y: p.y, ux, uy, tx: p.tx, ty: p.ty, side: sd, mirror: lf.pair ? sd : c.mirror, type: lf.type, len: lf.len, t0, dur: T.leafDur });
      }
    }
    if (c.blossom) {
      const p = pointAt(c, c.L);
      blossoms.push({ id: `${c.id}-bloom`, curve: c.id, x: p.x, y: p.y, tx: p.tx, ty: p.ty, r: c.blossom.r, petals: c.blossom.petals, t0: c.t1 + 0.05, dur: T.bloomDur, mirror: c.mirror });
    }
  }

  // ---- the lily
  const L = T.lily;
  const lily = {
    cx: H.cx, cy: H.cy, bud: L.bud, stamens: L.stamens,
    petals: L.order.map((k, n) => ({ i: k, phi: (90 + 60 * k) * DEG, t0: L.open[0] + n * L.open[1], dur: L.open[2] })),
  };
  lily.openEnd = Math.max(...lily.petals.map((p) => p.t0 + p.dur));

  // ---- cells: rasterise every line with its arrival time, flood-fill the regions between them
  const cells = rasterCells(curves, F, H, cfg.raster?.px ?? 0.0025, T, timeAtS);

  const tipAt = (c, t) => {
    const s = sAt(c, t), p = pointAt(c, s);
    return { s, x: p.x, y: p.y, tx: p.tx, ty: p.ty, growing: t > c.t0 && t < c.t1, done: t >= c.t1 };
  };

  const plan = {
    design: D, timing: T, field: F, halo: H, curves, byId, leaves, blossoms, lily, cells,
    outline: fieldOutline(F), archY: archTable(F),
    sAt, timeAtS, pointAt, tipAt,
    growEnd: Math.max(...curves.map((c) => c.t1)),
    events() { return planEvents(plan); },
    fingerprint() { return fingerprint(plan); },
  };
  return plan;
}

// ------------------------------------------------------------------------------------------------ cells
function rasterCells(curves, F, H, px, T, timeAtS) {
  const W = Math.round((2 * F.fx) / px), Hh = Math.round(F.yc / px);
  const N = W * Hh, x0 = -F.fx, INF = 1e9;
  const arr = new Float64Array(N).fill(INF); // line arrival time (INF = not a line pixel)
  const arch = archTable(F);
  const colTop = new Float64Array(W);
  for (let i = 0; i < W; i++) colTop[i] = arch(x0 + (i + 0.5) * px);
  // outside the field + the inner gold rule (1.4 cm, there from the start) = border lines at t = 0
  const rule = 0.007;
  for (let jy = 0; jy < Hh; jy++) {
    const y = (jy + 0.5) * px;
    for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * px;
      const top = colTop[i];
      const inside = y > rule && y < top - rule && Math.abs(x) < F.fx - rule;
      if (!inside) arr[jy * W + i] = 0;
    }
  }
  // stamp every line: discs of ~the drawn half-width (at least 1.6 px), arrival = when the tip passes
  for (const c of curves) {
    for (let k = 0; k < c.n; k += 1) {
      const t = timeAtS(c, c.S[k]);
      const r = Math.max(1.6, (0.45 * c.W[k]) / px);
      const cx = (c.X[k] - x0) / px - 0.5, cy = c.Y[k] / px - 0.5;
      const ia = Math.max(0, Math.floor(cx - r)), ib = Math.min(W - 1, Math.ceil(cx + r));
      const ja = Math.max(0, Math.floor(cy - r)), jb = Math.min(Hh - 1, Math.ceil(cy + r));
      const r2 = r * r;
      for (let jy = ja; jy <= jb; jy++) for (let i = ia; i <= ib; i++) {
        const dx = i - cx, dy = jy - cy;
        if (dx * dx + dy * dy <= r2) { const p = jy * W + i; if (t < arr[p]) arr[p] = t; }
      }
    }
  }
  // label 4-connected regions of non-line pixels
  const lab = new Int32Array(N).fill(-1);
  const queue = new Int32Array(N);
  const raw = [];
  for (let p0 = 0; p0 < N; p0++) {
    if (arr[p0] < INF || lab[p0] >= 0) continue;
    const id = raw.length;
    let qh = 0, qt = 0, sx = 0, sy = 0, cnt = 0, sr = 0;
    queue[qt++] = p0; lab[p0] = id;
    while (qh < qt) {
      const p = queue[qh++], i = p % W, jy = (p - i) / W;
      sx += i; sy += jy; cnt++;
      { const ddx = x0 + (i + 0.5) * px - H.cx, ddy = (jy + 0.5) * px - H.cy; sr += Math.sqrt(ddx * ddx + ddy * ddy); }
      if (i > 0 && arr[p - 1] >= INF && lab[p - 1] < 0) { lab[p - 1] = id; queue[qt++] = p - 1; }
      if (i < W - 1 && arr[p + 1] >= INF && lab[p + 1] < 0) { lab[p + 1] = id; queue[qt++] = p + 1; }
      if (jy > 0 && arr[p - W] >= INF && lab[p - W] < 0) { lab[p - W] = id; queue[qt++] = p - W; }
      if (jy < Hh - 1 && arr[p + W] >= INF && lab[p + W] < 0) { lab[p + W] = id; queue[qt++] = p + W; }
    }
    raw.push({ id, area: cnt * px * px, cx: x0 + (sx / cnt + 0.5) * px, cy: (sy / cnt + 0.5) * px, n: cnt, rMean: sr / cnt });
  }
  // slivers (< 6 cm^2) are absorbed into the lines
  const minArea = 0.0006;
  const keep = raw.filter((c) => c.area >= minArea);
  const remap = new Int32Array(raw.length).fill(-1);
  keep.forEach((c, k) => { remap[c.id] = k; c.id = k; });
  for (let p = 0; p < N; p++) if (lab[p] >= 0) lab[p] = remap[lab[p]];
  const cells = keep;
  // closure time = latest arrival on the boundary; seed = the cell pixel next to that boundary pixel
  for (const c of cells) { c.closure = -1; c.seed = -1; c.touchesBorder = false; }
  for (let p = 0; p < N; p++) {
    const id = lab[p];
    if (id < 0) continue;
    const i = p % W, jy = (p - i) / W;
    const nb = [i > 0 ? p - 1 : -1, i < W - 1 ? p + 1 : -1, jy > 0 ? p - W : -1, jy < Hh - 1 ? p + W : -1];
    for (const q of nb) {
      if (q < 0) { cells[id].touchesBorder = true; continue; }
      if (lab[q] >= 0 || arr[q] >= INF) continue;
      if (arr[q] === 0) cells[id].touchesBorder = true;
      if (arr[q] >= cells[id].closure) { cells[id].closure = arr[q]; cells[id].seed = p; }
    }
  }
  // colours and the flood schedule
  assignColours(cells, F, H);
  // mirror partners: every right-half cell takes its left partner's slot (+0.09 s); order = the left cells' closure
  const filled = cells.filter((c) => c.colour !== "ground");
  const lefts = filled.filter((c) => c.cx <= 0.005);
  lefts.sort((a, b) => a.closure - b.closure || a.cy - b.cy || a.cx - b.cx);
  const Fq = T.fill;
  lefts.forEach((c, k) => { c.slot = Fq.from + k * Fq.step; });
  for (const c of filled) {
    if (c.cx <= 0.005) continue;
    let best = null, bd = Infinity;
    for (const l of lefts) {
      const d = Math.abs(l.cx + c.cx) + Math.abs(l.cy - c.cy) + Math.abs(l.area - c.area) * 4;
      if (d < bd) { bd = d; best = l; }
    }
    c.partner = best ? best.id : -1;
    c.slot = (best ? best.slot : Fq.from) + 0.09;
  }
  for (const c of filled) {
    c.start = Math.max(c.closure + Fq.after, c.slot);
    c.dur = clamp(0.5 + 1.1 * Math.sqrt(c.area), Fq.minDur, Fq.maxDur);
  }
  for (const c of cells) if (c.colour === "ground") { c.start = INF; c.dur = 1; }
  // geodesic chamfer distance (3/4) from each cell's seed, inside the cell (Dial's bucket queue)
  const dist = new Int32Array(N).fill(-1);
  const buckets = [];
  const pushB = (d, p) => { (buckets[d] ??= []).push(p); };
  for (const c of cells) if (c.start < INF && c.seed >= 0) { dist[c.seed] = 0; pushB(0, c.seed); }
  const dmax = new Int32Array(cells.length);
  for (let d = 0; d < buckets.length; d++) {
    const B = buckets[d];
    if (!B) continue;
    for (let b = 0; b < B.length; b++) {
      const p = B[b];
      if (dist[p] !== d) continue;
      const id = lab[p];
      if (d > dmax[id]) dmax[id] = d;
      const i = p % W, jy = (p - i) / W;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const ii = i + ox, jj = jy + oy;
        if (ii < 0 || ii >= W || jj < 0 || jj >= Hh) continue;
        const q = jj * W + ii;
        if (lab[q] !== id) continue;
        const nd = d + (ox && oy ? 4 : 3);
        if (dist[q] < 0 || nd < dist[q]) { dist[q] = nd; pushB(nd, q); }
      }
    }
    buckets[d] = null;
  }
  // per-pixel flood time (cells); then line/border pixels take the nearest cell's colour and time (multi-source BFS)
  const time = new Float32Array(N).fill(99);
  const colourIdx = new Uint8Array(N);
  const owner = new Int32Array(N).fill(-1);
  let qh = 0, qt = 0;
  for (let p = 0; p < N; p++) {
    const id = lab[p];
    if (id < 0) continue;
    const c = cells[id];
    owner[p] = id;
    if (c.start < INF && dist[p] >= 0) {
      // a flowing front: the geodesic arrival fraction warped by smooth value noise (~9 cm features), pinned to 0 at the seed
      const f = Math.pow(dist[p] / Math.max(1, dmax[id]), 0.85);
      const i = p % W, jy = (p - i) / W;
      const n = 0.8 * valueNoise2(i * px / 0.09, jy * px / 0.09, 31) + 0.2 * valueNoise2(i * px / 0.04, jy * px / 0.04, 57);
      const fw = clamp(f + 0.17 * (n - 0.5) * Math.min(1, f / 0.08));
      time[p] = c.start + c.dur * fw;
    }
    queue[qt++] = p;
  }
  while (qh < qt) {
    const p = queue[qh++], i = p % W, jy = (p - i) / W;
    const nb = [i > 0 ? p - 1 : -1, i < W - 1 ? p + 1 : -1, jy > 0 ? p - W : -1, jy < Hh - 1 ? p + W : -1];
    for (const q of nb) {
      if (q < 0 || owner[q] >= 0) continue;
      owner[q] = owner[p]; time[q] = time[p]; queue[qt++] = q;
    }
  }
  const PAL = COLOUR_KEYS;
  for (let p = 0; p < N; p++) colourIdx[p] = owner[p] >= 0 ? PAL.indexOf(cells[owner[p]].colour) : 0;
  return { W, H: Hh, px, x0, y0: 0, time, colourIdx, owner, cells, palette: PAL, dmax: Array.from(dmax) };
}

/** the colour keys a cell can take (style.js maps them to the spec palette); index 0 = bare ground */
export const COLOUR_KEYS = ["ground", "sage", "rose", "teal", "gold", "sagePale", "rosePale", "cream"];

/** colour by place (mirrored cells get the same colour): halo disc teal, halo band gold, outer strips sage, ... */
function assignColours(cells, F, H) {
  for (const c of cells) {
    const ax = Math.abs(c.cx);
    if (c.rMean < H.r1 * 0.8) c.colour = "teal"; // the halo disc
    else if (c.rMean < H.r2 + 0.01) c.colour = "gold"; // the band between the rings
    else if (c.area > 0.7) c.colour = "sage"; // the big outer field round the vines and over the arch
    else if (c.cy < 0.3) c.colour = "rose"; // the bottom cells
    else if (ax > 0.5 && c.touchesBorder) c.colour = "sage";
    else if (c.area < 0.03) c.colour = "rosePale";
    else c.colour = "ground"; // the vase between vine and stem stays bare cream
  }
}

// ------------------------------------------------------------------------------------------------ sound events
function planEvents(plan) {
  const ev = [];
  for (const c of plan.curves) {
    if (c.role === "vine") {
      // a harp pluck every 0.3 m of the main vine, pitch rising with height
      for (let s = 0.02, k = 0; s < c.L; s += 0.3, k++) ev.push({ kind: "pluck", t: plan.timeAtS(c, s), k, y: plan.pointAt(c, s).y, pan: c.side === "L" ? -0.45 : 0.45, line: c.id });
    } else if (c.role === "stem") {
      for (let s = 0.02, k = 0; s < c.L; s += 0.35, k++) ev.push({ kind: "pluckLow", t: plan.timeAtS(c, s), k, y: plan.pointAt(c, s).y, pan: 0, line: c.id });
    } else if (c.role === "ring") {
      if (c.side === "L") ev.push({ kind: "ring", t: c.t0, dur: c.t1 - c.t0, r: c.r, pan: 0 });
    } else {
      ev.push({ kind: "branch", t: c.t0, dur: c.t1 - c.t0, pan: c.side === "L" ? -0.35 : 0.35, line: c.id });
    }
  }
  for (const l of plan.leaves) ev.push({ kind: "leaf", t: l.t0 + 0.05, pan: Math.max(-0.6, Math.min(0.6, l.x * 0.5)) });
  for (const b of plan.blossoms) ev.push({ kind: "bloom", t: b.t0 + 0.1, pan: Math.max(-0.6, Math.min(0.6, b.x * 0.5)) });
  for (const c of plan.cells.cells) if (c.start < 1e8) ev.push({ kind: "fill", t: c.start, dur: c.dur, area: c.area, pan: Math.max(-0.5, Math.min(0.5, c.cx * 0.45)) });
  ev.push({ kind: "bud", t: plan.lily.bud[0], dur: plan.lily.bud[1] - plan.lily.bud[0], pan: 0 });
  plan.lily.petals.forEach((p, n) => ev.push({ kind: "petal", t: p.t0 + 0.08, n, pan: Math.max(-0.4, Math.min(0.4, pcos(p.phi) * 0.4)) }));
  ev.push({ kind: "bloomLily", t: plan.lily.openEnd - 0.2, pan: 0 });
  ev.push({ kind: "stamens", t: plan.lily.stamens[0], pan: 0 });
  ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return ev;
}

// ------------------------------------------------------------------------------------------------ fingerprint
function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => {
    const s = (Math.round(v * 1e6) | 0) >>> 0;
    h ^= s; h = Math.imul(h, 16777619) >>> 0;
  };
  for (const c of plan.curves) { mix(c.L); mix(c.t0); mix(c.t1); mix(c.X[c.n - 1]); mix(c.Y[c.n - 1]); }
  for (const l of plan.leaves) { mix(l.t0); mix(l.x); mix(l.y); }
  for (const c of plan.cells.cells) { mix(c.area); mix(c.closure); mix(c.start); mix(c.seed); }
  mix(plan.cells.cells.length);
  return h.toString(16).padStart(8, "0");
}
