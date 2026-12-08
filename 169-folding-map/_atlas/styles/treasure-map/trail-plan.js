// styles/treasure-map/trail-plan.js — the planner for "Treasure Map" (pure, Node-safe, seeded: no THREE, no window,
// no DOM). Everything on screen and every sound cue comes from this plan:
//   * the parchment: a torn outline, and a height grid (curled edges, two fold ridges, gentle undulation, the island
//     embossed a few millimetres, hills raised, the creek pressed in as a channel);
//   * the island: a seeded noise-perturbed blob (polar Fourier series), hills, a creek that crosses the trail;
//   * the trail: a smooth spline through hand-placed control points; dashes placed by ARC LENGTH (period, duty) with
//     the creek gap removed; the pen head s(t) is a monotone cubic Hermite through timed keys (only + - * / sqrt, so
//     Node and Chrome compute identical dash times; the scene records a fingerprint and checks it in both);
//   * the landmarks (oak, skull rock, five palms): card silhouettes as SDF unions -> marching squares outlines, and the
//     time each one hinges up (when the pen tip reaches it), with one closed-form overshoot (outBack);
//   * the X: two brush strokes and a wax blot; the pen's path between, and its exit;
//   * fields for the GPU: per-texel nearest trail arc length + signed distance (+ dash phase as cos/sin, so the dash
//     pattern is exact at any zoom), the same for the creek, and the pass-time table s -> t.
// Coordinates: paper centred at the origin on the table (y = 0), x = east, z = south (the camera looks north, -z).
import { rng, clamp, lerp, smoothstep, ease } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";

const { sqrt, floor, ceil, min, max, abs, PI } = Math;
const len2 = (x, z) => sqrt(x * x + z * z);

export const PLAN_DEFAULTS = {
  seed: 76, // island phases + torn edge (picked from a sweep: layout clear of the coast by >= 4 cm)
  paper: {
    w: 1.78, d: 1.18, segX: 568, segZ: 376, thick: 0.0022, base: 0.0024,
    tear: 0.013, // mean inset of the torn edge (m)
    corners: { NW: 0.034, NE: 0.09, SE: 0.026, SW: 0.05 }, // torn-off corner radii
    curl: { width: 0.15, W: 0.02, E: 0.016, N: 0.012, S: 0.006, cornerR: 0.25, NW: 0.012, NE: 0.036, SE: 0.008, SW: 0.02 },
    undulate: 0.0024,
    crease: { x: 0.03, z: -0.02, ridgeX: 0.0028, ridgeZ: 0.0022, sharp: 0.0008, sharpW: 0.006 },
  },
  island: {
    cx: 0.0, cz: -0.005, rx: 0.648, rz: 0.378, n: 720,
    terms: [[2, 0.07], [3, 0.065], [4, 0.045], [5, 0.04], [6, 0.03], [8, 0.02], [11, 0.014], [15, 0.009], [23, 0.005]],
    emboss: 0.0026, shoulder: 0.018,
  },
  hills: [
    { x: -0.215, z: -0.22, r: 0.05, h: 0.0045 },
    { x: -0.1, z: -0.252, r: 0.056, h: 0.005 },
    { x: 0.015, z: -0.228, r: 0.046, h: 0.0042 },
    { x: 0.122, z: -0.256, r: 0.04, h: 0.0036 },
  ],
  trail: {
    ctrl: [
      [-0.43, 0.115], [-0.4, 0.165], [-0.345, 0.195], [-0.285, 0.19], [-0.235, 0.155], [-0.195, 0.11], [-0.15, 0.085],
      [-0.1, 0.08], [-0.05, 0.088], [0.0, 0.104], [0.05, 0.116], [0.1, 0.113], [0.14, 0.088], [0.158, 0.045],
      [0.162, -0.003], [0.18, -0.047], [0.22, -0.068], [0.27, -0.064], [0.315, -0.045], [0.36, -0.03], [0.405, -0.026],
      [0.443, -0.006], [0.464, 0.033], [0.47, 0.082], [0.47, 0.13],
    ],
    samples: 24, // spline samples per control segment (then resampled by arc length)
    step: 0.0015,
    period: 0.021, duty: 0.6, half: 0.0029, start: 0.007,
    endGap: 0.036, // last dash ends this far before the X centre
    paces: 20, // dashes from the oak to the creek
  },
  creek: {
    // control points relative to the trail crossing (x, z); source (north, in the hills) to the sea (south)
    rel: [[0.045, -0.3], [0.055, -0.235], [0.025, -0.165], [0.035, -0.09], [0.01, -0.035], [0, 0], [-0.012, 0.045],
      [-0.03, 0.105], [-0.012, 0.17], [-0.03, 0.235], [-0.02, 0.33]],
    samples: 20, step: 0.0015, hw0: 0.0032, hw1: 0.0105, depth: 0.0017, margin: 0.012,
  },
  landmarks: [
    { id: "oak", kind: "oak", x: -0.478, z: 0.084, yaw: 0.08 },
    { id: "rock", kind: "rock", x: 0.075, z: 0.04, yaw: -0.06 },
    { id: "palm1", kind: "palm", x: 0.2, z: -0.122, yaw: 0.1, flip: false },
    { id: "palm2", kind: "palm", x: 0.262, z: -0.112, yaw: -0.08, flip: true },
    { id: "palm3", kind: "palm", x: 0.322, z: -0.1, yaw: 0.06, flip: false },
    { id: "palm4", kind: "palm", x: 0.378, z: -0.088, yaw: -0.1, flip: true },
    { id: "palm5", kind: "palm", x: 0.428, z: -0.074, yaw: 0.08, flip: false },
  ],
  cards: { margin: 0.0036, res: 0.0007, thick: 0.0012 },
  xmark: { at: [0.47, 0.13], arm: 0.031, rot: 0.12, w: 0.0064 },
  compass: { at: [0.6, 0.335], r: 0.085 },
  timing: {
    oakStand: 0.15, standDur: 0.62, // landmark hinge time (outBack, one overshoot)
    penIn: [0.0, 0.55], // pen descends to the start
    creekArrive: 4.3, // the pen stops at the west bank after the 20th dash
    flood: [4.3, 5.55], // the creek fills from its source to the sea
    hop: [5.45, 5.85], // the pen hops the creek (no ink)
    rock: 7.15, // the pen is closest to the rock (it rises as it passes)
    palm1: 9.32, palm5: 10.86, trailEnd: 11.72,
    stroke1: [12.0, 12.28], stroke2: [12.4, 12.68], // the X, two brush strokes
    blot: [12.84, 12.96, 13.2], // wax blot: drop starts, lands, splat settles
    away: [12.72, 13.55], // the quill lifts away
    standLead: 0.12, // a card starts to rise this long before the pen is closest
  },
};

// ---------------------------------------------------------------- small maths
const merge = (a, b) => {
  if (b === undefined) return a;
  if (Array.isArray(a) || typeof a !== "object" || a === null) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = merge(a[k], b[k]);
  return o;
};

/** uniform Catmull-Rom through pts ([x, z]), then resampled to an even arc-length step. */
function splinePolyline(ctrl, samples, step) {
  const P = ctrl, n = P.length, dense = [];
  const at = (i) => P[max(0, min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < samples; k++) {
      const t = k / samples, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(P[n - 1].slice());
  return resample(dense, step);
}

function cumulative(pts) {
  const cum = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + len2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return cum;
}

function resample(pts, step) {
  const cum = cumulative(pts), L = cum[cum.length - 1];
  const n = max(2, Math.round(L / step) + 1), out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (L * i) / (n - 1);
    while (j < pts.length - 2 && cum[j + 1] < s) j++;
    const u = (s - cum[j]) / max(1e-12, cum[j + 1] - cum[j]);
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u]);
  }
  return out;
}

/** arc-length table over a polyline: at(s) -> { p: [x, z], dir: [dx, dz] }, closest(x, z, s0, s1) -> s */
function arcPath(pts) {
  const cum = cumulative(pts), L = cum[cum.length - 1];
  const seg = (s) => {
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    return lo;
  };
  const at = (s) => {
    const ss = clamp(s, 0, L), i = min(pts.length - 2, seg(ss));
    const a = pts[i], b = pts[i + 1], l = max(1e-12, cum[i + 1] - cum[i]), u = (ss - cum[i]) / l;
    return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
  };
  const closest = (x, z, s0 = 0, s1 = L) => {
    let best = Infinity, bs = 0;
    for (let i = 0; i < pts.length; i++) {
      if (cum[i] < s0 || cum[i] > s1) continue;
      const d = len2(pts[i][0] - x, pts[i][1] - z);
      if (d < best) { best = d; bs = cum[i]; }
    }
    return { s: bs, d: best };
  };
  return { pts, cum, length: L, at, closest };
}

/**
 * bandField(pts, cum, grid, band, closed) -> { dist (unsigned), s, sd (signed: + = left of travel when looking along
 *   the path with z down... i.e. cross(dir, p - a) > 0) } on grid { nx, nz, x0, z0, dx, dz }: nearest-segment search
 *   restricted to a band around the polyline (texels outside keep dist = band, s = -1).
 */
function bandField(pts, cum, grid, band, closed = false) {
  const { nx, nz, x0, z0, dx, dz } = grid, N = nx * nz;
  const dist = new Float32Array(N).fill(band), s = new Float32Array(N).fill(-1), sd = new Float32Array(N).fill(band);
  const nseg = closed ? pts.length : pts.length - 1;
  for (let k = 0; k < nseg; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez, L = sqrt(L2);
    if (L2 < 1e-14) continue;
    const i0 = max(0, floor((min(a[0], b[0]) - band - x0) / dx)), i1 = min(nx - 1, ceil((max(a[0], b[0]) + band - x0) / dx));
    const j0 = max(0, floor((min(a[1], b[1]) - band - z0) / dz)), j1 = min(nz - 1, ceil((max(a[1], b[1]) + band - z0) / dz));
    const sBase = cum ? cum[k] : 0;
    for (let j = j0; j <= j1; j++) {
      const pz = z0 + j * dz;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * dx;
        let u = ((px - a[0]) * ex + (pz - a[1]) * ez) / L2;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const qx = a[0] + ex * u - px, qz = a[1] + ez * u - pz, d = sqrt(qx * qx + qz * qz);
        const idx = j * nx + i;
        if (d < dist[idx]) {
          dist[idx] = d;
          s[idx] = sBase + u * L;
          const side = ex * (pz - a[1]) - ez * (px - a[0]);
          sd[idx] = side >= 0 ? d : -d;
        }
      }
    }
  }
  return { dist, s, sd };
}

function pointInPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Hermite pieces through keys [{ t, s, v? }]: free v = Fritsch-Carlson (monotone); returns s(t) clamped to the ends. */
function monotoneHermite(keys) {
  const K = keys.map((k) => ({ ...k }));
  const n = K.length, sec = [];
  for (let i = 0; i < n - 1; i++) sec.push((K[i + 1].s - K[i].s) / (K[i + 1].t - K[i].t));
  for (let i = 0; i < n; i++) {
    if (K[i].v !== undefined) continue;
    const a = i > 0 ? sec[i - 1] : sec[0], b = i < n - 1 ? sec[i] : sec[n - 2];
    K[i].v = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  // Fritsch-Carlson limiter: keep each piece monotone
  for (let i = 0; i < n - 1; i++) {
    const d = sec[i];
    if (d === 0) { K[i].v = K[i].v && sec[i - 1] === 0 ? 0 : K[i].v; continue; }
    const al = K[i].v / d, be = K[i + 1].v / d, r = al * al + be * be;
    if (r > 9) { const tau = 3 / sqrt(r); K[i].v = tau * al * d; K[i + 1].v = tau * be * d; }
  }
  const f = (t) => {
    if (t <= K[0].t) return K[0].s;
    if (t >= K[n - 1].t) return K[n - 1].s;
    let i = 0;
    while (i < n - 2 && t >= K[i + 1].t) i++;
    const a = K[i], b = K[i + 1], h = b.t - a.t, u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
    if (a.s === b.s) return a.s;
    return (2 * u3 - 3 * u2 + 1) * a.s + (u3 - 2 * u2 + u) * h * a.v + (-2 * u3 + 3 * u2) * b.s + (u3 - u2) * h * b.v;
  };
  f.keys = K;
  return f;
}

// ---------------------------------------------------------------- marching squares (card silhouettes)
/** contour of sdf(x, y) = level over bbox [x0, y0, x1, y1] at step res; returns the longest closed loop [[x, y]...] */
export function contourLoop(sdf, [x0, y0, x1, y1], res, level = 0) {
  const nx = Math.round((x1 - x0) / res) + 1, ny = Math.round((y1 - y0) / res) + 1;
  const v = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    // the outer ring is forced outside so every loop closes
    const edge = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
    v[j * nx + i] = edge ? 1 : sdf(x0 + i * res, y0 + j * res) - level;
  }
  const P = (i, j) => [x0 + i * res, y0 + j * res];
  const lerpE = (i0, j0, i1, j1) => {
    const a = v[j0 * nx + i0], b = v[j1 * nx + i1], u = a / (a - b);
    const p = P(i0, j0), q = P(i1, j1);
    return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  };
  // segments keyed by edge ids so they chain
  const segs = new Map();
  const eid = (i0, j0, i1, j1) => (i0 === i1 ? `v${i0},${min(j0, j1)}` : `h${min(i0, i1)},${j0}`);
  const pts = new Map();
  const add = (e1, e2) => {
    if (!segs.has(e1)) segs.set(e1, []);
    if (!segs.has(e2)) segs.set(e2, []);
    segs.get(e1).push(e2); segs.get(e2).push(e1);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v[j * nx + i] < 0, b = v[j * nx + i + 1] < 0, c = v[(j + 1) * nx + i + 1] < 0, d = v[(j + 1) * nx + i] < 0;
    const E = [
      [a !== b, [i, j, i + 1, j]], [b !== c, [i + 1, j, i + 1, j + 1]], [c !== d, [i, j + 1, i + 1, j + 1]], [d !== a, [i, j, i, j + 1]],
    ].filter((e) => e[0]).map((e) => e[1]);
    for (const e of E) { const k = eid(...e); if (!pts.has(k)) pts.set(k, lerpE(...e)); }
    if (E.length === 2) add(eid(...E[0]), eid(...E[1]));
    else if (E.length === 4) {
      const centre = (v[j * nx + i] + v[j * nx + i + 1] + v[(j + 1) * nx + i + 1] + v[(j + 1) * nx + i]) / 4 < 0;
      const [e0, e1, e2, e3] = E.map((e) => eid(...e));
      if (centre === a) { add(e0, e1); add(e2, e3); } else { add(e0, e3); add(e1, e2); }
    }
  }
  const seen = new Set(), loops = [];
  for (const start of segs.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let cur = start, prev = null;
    while (cur && !seen.has(cur)) {
      seen.add(cur); loop.push(pts.get(cur));
      const nb = segs.get(cur).filter((x) => x !== prev && !seen.has(x));
      prev = cur; cur = nb[0];
    }
    if (loop.length > 8) loops.push(loop);
  }
  loops.sort((p, q) => q.length - p.length);
  return loops[0] ?? [];
}

/** Ramer-Douglas-Peucker on a closed loop */
export function simplifyLoop(pts, tol) {
  const rdp = (a, b) => {
    let best = -1, bi = -1;
    const A = pts[a], B = pts[b % pts.length];
    const ex = B[0] - A[0], ey = B[1] - A[1], L = sqrt(ex * ex + ey * ey) || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const p = pts[i], d = abs((p[0] - A[0]) * ey - (p[1] - A[1]) * ex) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) return [...rdp(a, bi), ...rdp(bi, b).slice(1)];
    return [a, b];
  };
  const half = floor(pts.length / 2);
  const idx = [...rdp(0, half), ...rdp(half, pts.length).slice(1)];
  idx.pop();
  return idx.map((i) => pts[i % pts.length]);
}

// ---------------------------------------------------------------- card silhouettes (card metres: x right, y up, base y = 0)
const sdCircle = (x, y, cx, cy, r) => len2(x - cx, y - cy) - r;
function sdSeg(x, y, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
  const u = clamp(((x - ax) * ex + (y - ay) * ey) / (l2 || 1e-12));
  return [len2(x - ax - ex * u, y - ay - ey * u), u];
}
const sunion = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); };

/** Silhouette primitives per card kind (plain data, also used by style.js to draw the ink art). */
export const CARD_ART = {
  oak: {
    w: 0.124, h: 0.138,
    canopy: [[0, 0.09, 0.04], [-0.034, 0.076, 0.03], [0.036, 0.075, 0.031], [-0.02, 0.11, 0.028], [0.022, 0.108, 0.029], [0.0, 0.12, 0.022], [-0.045, 0.098, 0.018], [0.047, 0.096, 0.019]],
    trunk: { y0: 0, y1: 0.062, w0: 0.011, w1: 0.0072, flare: 0.012 },
  },
  rock: {
    w: 0.112, h: 0.086,
    cranium: [0, 0.053, 0.046, 0.033],
    outline: [[-0.054, 0], [-0.057, 0.013], [-0.05, 0.029], [-0.048, 0.046], [-0.04, 0.063], [-0.026, 0.077], [-0.006, 0.085],
      [0.016, 0.083], [0.033, 0.075], [0.045, 0.06], [0.05, 0.043], [0.046, 0.028], [0.055, 0.014], [0.057, 0]],
    eyes: [[-0.0175, 0.047, 0.0112, 0.0088], [0.0175, 0.047, 0.0112, 0.0088]], nose: [0, 0.031, 0.0055],
  },
  palm: {
    w: 0.096, h: 0.112,
    trunk: [[0, 0], [0.003, 0.026], [0.009, 0.052], [0.014, 0.076]], trunkR: [0.0056, 0.0042],
    crown: [0.014, 0.079],
    // fronds: [angle (rad, 0 = right), length, droop]
    fronds: [[3.0, 0.047, 0.026], [2.45, 0.043, 0.02], [1.88, 0.036, 0.012], [1.25, 0.037, 0.012], [0.68, 0.044, 0.02], [0.12, 0.047, 0.026]],
  },
};

/** signed distance to a card's inked shape (negative inside) */
export function cardSdf(kind) {
  const A = CARD_ART[kind];
  if (kind === "oak") {
    const T = A.trunk;
    return (x, y) => {
      let d = Infinity;
      for (const [cx, cy, r] of A.canopy) d = sunion(d === Infinity ? 1 : d, sdCircle(x, y, cx, cy, r), 0.006);
      const u = clamp((y - T.y0) / (T.y1 - T.y0));
      const hw = lerp(T.w0, T.w1, u) + T.flare * (1 - smoothstep(0, 0.018, y)) ** 2;
      const dt = max(abs(x) - hw, max(T.y0 - y, y - T.y1));
      d = sunion(d, dt, 0.008);
      return max(d, -y); // flat base on y = 0
    };
  }
  if (kind === "rock") {
    const poly = A.outline;
    return (x, y) => {
      let d = Infinity, inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [ax, ay] = poly[j], [bx, by] = poly[i];
        d = min(d, sdSeg(x, y, ax, ay, bx, by)[0]);
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return max((inside ? -d : d) + 0.0015, -y); // slightly rounded lumps, flat base on y = 0
    };
  }
  // palm
  const segs = [];
  for (let i = 0; i < A.trunk.length - 1; i++) segs.push([...A.trunk[i], ...A.trunk[i + 1], lerp(A.trunkR[0], A.trunkR[1], i / (A.trunk.length - 2))]);
  const [kx, ky] = A.crown;
  const frondPts = palmFronds(A);
  return (x, y) => {
    let d = 1;
    for (const [ax, ay, bx, by, r] of segs) d = min(d, sdSeg(x, y, ax, ay, bx, by)[0] - r);
    for (const pts of frondPts) {
      for (let k = 0; k < pts.length - 1; k++) {
        const [dd, u] = sdSeg(x, y, ...pts[k], ...pts[k + 1]);
        const t = (k + u) / (pts.length - 1);
        const r = 0.0058 * Math.sin(PI * clamp(0.1 + 0.9 * t)) ** 0.6 + 0.0008;
        d = sunion(d, dd - r, 0.0015);
      }
    }
    d = sunion(d, sdCircle(x, y, kx + 0.004, ky - 0.004, 0.0055), 0.002);
    return max(d, -y);
  };
}
/** palm frond centre lines: each an arched, drooping curve from the crown (5 points) */
export function palmFronds(A = CARD_ART.palm) {
  const [kx, ky] = A.crown;
  return A.fronds.map(([ang, L, droop]) => {
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      pts.push([kx + Math.cos(ang) * L * u, ky + Math.sin(ang) * L * u + 0.006 * Math.sin(PI * u) - droop * u * u]);
    }
    return pts;
  });
}

/** card outline (cut line) = the inked shape grown by margin; returns { loop, bbox } in card metres */
export function cardOutline(kind, margin, res) {
  const A = CARD_ART[kind], f = cardSdf(kind);
  const box = [-A.w / 2 - margin - 0.012, -0.004, A.w / 2 + margin + 0.012, A.h + margin + 0.012];
  const cut = simplifyLoop(contourLoop(f, box, res, margin), res * 0.35).map(([x, y]) => [x, max(0, y)]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of cut) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }
  return { loop: cut, bbox: { minX: x0, maxX: x1, minY: y0, maxY: y1, w: x1 - x0, h: y1 - y0 } };
}

// ---------------------------------------------------------------- the plan
export function createTrailPlan(cfgIn = {}) {
  const cfg = merge(PLAN_DEFAULTS, cfgIn);
  const R = rng(cfg.seed);
  const PA = cfg.paper, IS = cfg.island, TR = cfg.trail, CR = cfg.creek, TM = cfg.timing;
  const W = PA.w, D = PA.d;

  // ---- island coast (polar Fourier series around an ellipse; star-shaped, so inside() is exact)
  const phases = IS.terms.map(() => R.range(0, 2 * PI));
  const fTheta = (th) => {
    let f = 1;
    IS.terms.forEach(([k, a], i) => { f += a * Math.sin(k * th + phases[i]); });
    return f;
  };
  const coast = [];
  for (let i = 0; i < IS.n; i++) {
    const th = (2 * PI * i) / IS.n, f = fTheta(th);
    coast.push([IS.cx + IS.rx * f * Math.cos(th), IS.cz + IS.rz * f * Math.sin(th)]);
  }
  const insideIsland = (x, z) => {
    const qx = (x - IS.cx) / IS.rx, qz = (z - IS.cz) / IS.rz;
    return len2(qx, qz) < fTheta(Math.atan2(qz, qx));
  };

  // ---- torn paper outline: rounded rectangle (per-corner radii) with a noisy inset
  const outline = [];
  {
    const C = PA.corners, hw = W / 2, hd = D / 2;
    // perimeter: start at the west end of the north edge, clockwise seen from above (x east, z south)
    const parts = [
      { kind: "line", a: [-hw + C.NW, -hd], b: [hw - C.NE, -hd], n: [0, -1] },
      { kind: "arc", c: [hw - C.NE, -hd + C.NE], r: C.NE, a0: -PI / 2, a1: 0 },
      { kind: "line", a: [hw, -hd + C.NE], b: [hw, hd - C.SE], n: [1, 0] },
      { kind: "arc", c: [hw - C.SE, hd - C.SE], r: C.SE, a0: 0, a1: PI / 2 },
      { kind: "line", a: [hw - C.SE, hd], b: [-hw + C.SW, hd], n: [0, 1] },
      { kind: "arc", c: [-hw + C.SW, hd - C.SW], r: C.SW, a0: PI / 2, a1: PI },
      { kind: "line", a: [-hw, hd - C.SW], b: [-hw, -hd + C.NW], n: [-1, 0] },
      { kind: "arc", c: [-hw + C.NW, -hd + C.NW], r: C.NW, a0: PI, a1: 1.5 * PI },
    ];
    let s = 0;
    const nickSeed = R.int(1, 9999);
    const nicks = [];
    for (let k = 0; k < 9; k++) nicks.push({ at: R.range(0, 2 * (W + D)), w: R.range(0.018, 0.05), dep: R.range(0.008, 0.022) });
    const inset = (s) => {
      let v = PA.tear * (0.25 + 1.1 * fbm2(s * 11, 0.5, { seed: nickSeed, octaves: 4, period: 4096 }));
      for (const nk of nicks) { const u = abs(s - nk.at) / nk.w; if (u < 1) v += nk.dep * (1 - u) * (1 - u); }
      return v;
    };
    const step = 0.003;
    for (const p of parts) {
      if (p.kind === "line") {
        const L = len2(p.b[0] - p.a[0], p.b[1] - p.a[1]), n = max(1, Math.round(L / step));
        for (let i = 0; i < n; i++) {
          const u = i / n, x = lerp(p.a[0], p.b[0], u), z = lerp(p.a[1], p.b[1], u), k = inset(s + u * L);
          outline.push([x - p.n[0] * k, z - p.n[1] * k]);
        }
        s += L;
      } else {
        const L = p.r * abs(p.a1 - p.a0), n = max(2, Math.round(L / step));
        for (let i = 0; i < n; i++) {
          const a = lerp(p.a0, p.a1, i / n), nx = Math.cos(a), nz = Math.sin(a), k = inset(s + (i / n) * L);
          outline.push([p.c[0] + nx * (p.r - k), p.c[1] + nz * (p.r - k)]);
        }
        s += L;
      }
    }
  }
  const outlineCoarse = outline.filter((_, i) => i % 6 === 0);
  const insidePaper = (x, z) => pointInPoly(outlineCoarse, x, z);

  // ---- trail
  const trailPts = splinePolyline(TR.ctrl, TR.samples, TR.step);
  const trail = arcPath(trailPts);
  const P = TR.period, Ldash = P * TR.duty;
  const c0 = TR.start + Ldash / 2; // centre of dash 0
  const dashS = (k) => [c0 - Ldash / 2 + k * P, c0 + Ldash / 2 + k * P];
  const sCW = dashS(TR.paces - 1)[1]; // the 20th dash ends at the west bank
  const sCross = sCW + CR.margin + CR.hw1 * 0.85;
  const crossAt = trail.at(sCross);

  // ---- creek: through the crossing point
  const creekCtrl = CR.rel.map(([x, z]) => [crossAt.p[0] + x, crossAt.p[1] + z]);
  const creekPts = splinePolyline(creekCtrl, CR.samples, CR.step);
  const creek = arcPath(creekPts);
  const creekCrossS = creek.closest(crossAt.p[0], crossAt.p[1]).s;
  const creekHw = (s) => lerp(CR.hw0, CR.hw1, clamp(s / creek.length) ** 0.8);
  const hwX = creekHw(creekCrossS);
  const gapHalf = hwX + CR.margin;
  // dashes: periodic by arc length; the ones touching the creek band are dropped; the last ends endGap before the X
  const sEnd = trail.length - TR.endGap;
  const kMax = floor((sEnd - c0 - Ldash / 2) / P);
  let kG0 = Infinity, kG1 = -Infinity;
  for (let k = 0; k <= kMax; k++) {
    const [a, b] = dashS(k);
    if (b > sCross - gapHalf && a < sCross + gapHalf) { kG0 = min(kG0, k); kG1 = max(kG1, k); }
  }
  if (kG0 !== TR.paces) throw new Error(`trail-plan: creek gap starts at dash ${kG0}, expected ${TR.paces} (paces)`);
  const sCE = dashS(kG1 + 1)[0]; // first dash after the creek starts here
  const sLast = dashS(kMax)[1];

  // ---- landmarks: where the pen is closest
  const lms = cfg.landmarks.map((l) => ({ ...l, ...CARD_ART[l.kind] && { w: CARD_ART[l.kind].w, h: CARD_ART[l.kind].h } }));
  for (const l of lms) {
    if (l.kind === "oak") continue;
    const lo = l.kind === "rock" ? sCE : sCE + 0.15;
    const c = trail.closest(l.x, l.z, lo, sLast);
    l.passS = c.s; l.passD = c.d;
  }
  const rock = lms.find((l) => l.kind === "rock"), palms = lms.filter((l) => l.kind === "palm");

  // ---- pen head s(t)
  const head = monotoneHermite([
    { t: TM.penIn[1], s: 0, v: 0 },
    { t: TM.creekArrive, s: sCW, v: 0 },
    { t: TM.hop[0], s: sCW, v: 0 },
    { t: TM.hop[1], s: sCE, v: 0 },
    { t: TM.rock, s: rock.passS },
    { t: TM.palm1, s: palms[0].passS },
    { t: TM.palm5, s: palms[palms.length - 1].passS },
    { t: TM.trailEnd, s: sLast, v: 0 },
  ]);
  const t0 = TM.penIn[1], t1 = TM.trailEnd;
  /** first time the head reaches s (bisection; head is monotone non-decreasing) */
  const passTime = (s) => {
    if (s <= 0) return t0;
    if (s >= sLast) return t1;
    let lo = t0, hi = t1;
    for (let i = 0; i < 48; i++) { const m = 0.5 * (lo + hi); if (head(m) >= s) hi = m; else lo = m; }
    return hi;
  };
  const dashes = [];
  for (let k = 0; k <= kMax; k++) {
    if (k >= kG0 && k <= kG1) continue;
    const [a, b] = dashS(k);
    dashes.push({ k, s0: a, s1: b, a: passTime(a), b: passTime(b) });
  }
  // landmark stand times
  for (const l of lms) {
    l.t0 = l.kind === "oak" ? TM.oakStand : passTime(l.passS) - TM.standLead;
    l.dur = TM.standDur;
    l.knock = l.t0 + l.dur / (1 + 1.70158); // outBack first reaches 1 at u = 1 / (s + 1)
  }

  // ---- the X
  const XM = cfg.xmark, [xc, zc] = XM.at, cr = Math.cos(XM.rot), sr = Math.sin(XM.rot);
  const rotp = (dx, dz) => [xc + dx * cr - dz * sr, zc + dx * sr + dz * cr];
  const strokes = [
    { a: rotp(-XM.arm, -XM.arm), b: rotp(XM.arm, XM.arm), t0: TM.stroke1[0], t1: TM.stroke1[1], w: XM.w },
    { a: rotp(XM.arm, -XM.arm * 1.05), b: rotp(-XM.arm, XM.arm), t0: TM.stroke2[0], t1: TM.stroke2[1], w: XM.w * 0.95 },
  ];
  const strokeP = (i, t) => ease.inOutQuad(clamp((t - strokes[i].t0) / (strokes[i].t1 - strokes[i].t0)));

  // ---- paper height grid (vertex grid of the parchment mesh)
  const gx = PA.segX + 1, gz = PA.segZ + 1;
  const grid = { nx: gx, nz: gz, x0: -W / 2, z0: -D / 2, dx: W / PA.segX, dz: D / PA.segZ };
  const heights = new Float32Array(gx * gz);
  {
    const coastF = bandField(coast, null, grid, IS.shoulder * 1.6, true);
    const creekF = bandField(creek.pts, creek.cum, grid, 0.03);
    const C = PA.curl, K = PA.crease;
    const bump = (u) => (u >= 1 ? 0 : (1 - u) ** 2.4);
    const cornerAt = { NW: [-W / 2, -D / 2], NE: [W / 2, -D / 2], SE: [W / 2, D / 2], SW: [-W / 2, D / 2] };
    for (let j = 0; j < gz; j++) {
      const z = grid.z0 + j * grid.dz;
      for (let i = 0; i < gx; i++) {
        const x = grid.x0 + i * grid.dx, idx = j * gx + i;
        let h = PA.base;
        h += C.W * bump((x + W / 2) / C.width) + C.E * bump((W / 2 - x) / C.width) + C.N * bump((z + D / 2) / C.width) + C.S * bump((D / 2 - z) / C.width);
        for (const k of ["NW", "NE", "SE", "SW"]) h += C[k] * bump(len2(x - cornerAt[k][0], z - cornerAt[k][1]) / C.cornerR);
        h += PA.undulate * fbm2(x * 3.2 + 7, z * 3.2 + 3, { seed: cfg.seed + 5, octaves: 3, period: 4096 });
        h += K.ridgeX * max(0, 1 - abs(x - K.x) / (W / 2)) + K.ridgeZ * max(0, 1 - abs(z - K.z) / (D / 2));
        h += K.sharp * (Math.exp(-(((x - K.x) / K.sharpW) ** 2)) + Math.exp(-(((z - K.z) / K.sharpW) ** 2)));
        // emboss: the island stands proud of the sea by a few millimetres, with a soft shoulder at the coast
        const inside = insideIsland(x, z);
        const sd = (inside ? 1 : -1) * coastF.dist[idx];
        const isl = smoothstep(-IS.shoulder * 0.35, IS.shoulder, sd);
        h += IS.emboss * isl;
        for (const H of cfg.hills) h += H.h * Math.exp(-((len2(x - H.x, z - H.z) / (H.r * 0.62)) ** 2));
        if (creekF.s[idx] >= 0) {
          const hw = creekHw(creekF.s[idx]);
          h -= CR.depth * Math.exp(-1.6 * (creekF.dist[idx] / hw) ** 2) * isl;
        }
        heights[idx] = h;
      }
    }
  }
  const heightAt = (x, z) => {
    const fx = clamp((x - grid.x0) / grid.dx, 0, gx - 1.0001), fz = clamp((z - grid.z0) / grid.dz, 0, gz - 1.0001);
    const i = floor(fx), j = floor(fz), u = fx - i, v = fz - j;
    const h00 = heights[j * gx + i], h10 = heights[j * gx + i + 1], h01 = heights[(j + 1) * gx + i], h11 = heights[(j + 1) * gx + i + 1];
    return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
  };
  // card hinge height: highest paper point under the flat footprint (cards lie on the bumps, never inside them)
  for (const l of lms) {
    let hmax = 0;
    const cy = Math.cos(l.yaw), sy = Math.sin(l.yaw);
    for (let a = -0.5; a <= 0.5001; a += 0.1) for (let b = 0; b <= 1.0001; b += 0.1) {
      const lx = a * l.w, lz = -b * l.h; // flat: card up = north (-z)
      hmax = max(hmax, heightAt(l.x + lx * cy + lz * sy, l.z - lx * sy + lz * cy));
    }
    l.y = hmax + 0.0003;
  }

  // ---- pen (tip position over the paper and its lift)
  const gapLift = (s) => {
    const u = ((s - (c0 - Ldash / 2)) % P + P) % P;
    return u <= Ldash ? 0 : 0.0028 * Math.sin((PI * (u - Ldash)) / (P - Ldash));
  };
  const hold = (t) => 0.011 * smoothstep(TM.creekArrive, TM.creekArrive + 0.3, t) * (1 - smoothstep(TM.hop[1] - 0.12, TM.hop[1] + 0.08, t));
  const startP = trail.at(0).p, endP = trail.at(sLast).p;
  /** pen(t) -> { x, z, lift, visible, drawing } (lift above the paper surface; drawing = touching while inking) */
  const pen = (t) => {
    if (t < TM.penIn[1]) {
      const u = ease.outCubic(clamp((t - TM.penIn[0]) / (TM.penIn[1] - TM.penIn[0])));
      return { x: startP[0], z: startP[1], lift: lerp(0.06, 0.0, u), visible: true, drawing: false };
    }
    if (t < TM.trailEnd) {
      const s = head(t), p = trail.at(s).p;
      const hop = TM.hop[0] <= t && t <= TM.hop[1] ? 0.012 * Math.sin(PI * (t - TM.hop[0]) / (TM.hop[1] - TM.hop[0])) : 0;
      return { x: p[0], z: p[1], lift: gapLift(s) + hold(t) + hop, visible: true, drawing: true };
    }
    const S1 = strokes[0], S2 = strokes[1];
    const go = (a, b, u, h) => ({ x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), lift: h, visible: true, drawing: false });
    if (t < S1.t0) { const u = ease.inOutCubic((t - TM.trailEnd) / (S1.t0 - TM.trailEnd)); return go(endP, S1.a, u, 0.016 * Math.sin(PI * u)); }
    if (t < S1.t1) { const u = strokeP(0, t); return { ...go(S1.a, S1.b, u, 0), drawing: true }; }
    if (t < S2.t0) { const u = ease.inOutCubic((t - S1.t1) / (S2.t0 - S1.t1)); return go(S1.b, S2.a, u, 0.018 * Math.sin(PI * u)); }
    if (t < S2.t1) { const u = strokeP(1, t); return { ...go(S2.a, S2.b, u, 0), drawing: true }; }
    // away: up and off to the east-north
    const u = ease.inCubic(clamp((t - TM.away[0]) / (TM.away[1] - TM.away[0])));
    return { x: S2.b[0] + 0.3 * u, z: S2.b[1] - 0.12 * u, lift: 0.45 * u, visible: t < TM.away[1], drawing: false };
  };

  // ---- creek flood front (creek arc length)
  const flood = (t) => creek.length * 1.02 * ease.inOutSine(clamp((t - TM.flood[0]) / (TM.flood[1] - TM.flood[0])));

  // ---- card hinge angle: pi/2 = lying flat, 0 = standing (outBack: one overshoot past upright)
  const standU = (l, t) => (t <= l.t0 ? 0 : ease.outBack(clamp((t - l.t0) / l.dur), 1.70158));
  const standAngle = (l, t) => (PI / 2) * (1 - standU(l, t));

  // ---- wax blot: { visible, drop (m above), sxz, sy }
  const blot = (t) => {
    const [b0, b1, b2] = TM.blot;
    if (t < b0) return { visible: false, drop: 0, sxz: 0, sy: 0 };
    if (t < b1) { const u = ease.inQuad((t - b0) / (b1 - b0)); return { visible: true, drop: lerp(0.05, 0, u), sxz: 0.42, sy: 1.5 }; }
    const u = clamp((t - b1) / (b2 - b1));
    return { visible: true, drop: 0, sxz: 0.42 + 0.58 * ease.outBack(u, 2.4), sy: lerp(0.45, 1, ease.outCubic(u)) + 0.25 * Math.sin(PI * u) * (1 - u) };
  };

  // ---- layout checks: trail, landmarks and the X well inside the island; the compass out at sea
  const coastDist = (x, z) => { let d = Infinity; for (const c of coast) d = min(d, len2(c[0] - x, c[1] - z)); return d; };
  const checks = { trailCoast: Infinity, cardCoast: Infinity, compassCoast: Infinity };
  for (let i = 0; i < trail.pts.length; i += 8) {
    const [x, z] = trail.pts[i];
    if (!insideIsland(x, z)) checks.trailCoast = -1; else checks.trailCoast = min(checks.trailCoast, coastDist(x, z));
  }
  for (const l of lms) {
    const cy = Math.cos(l.yaw), sy = Math.sin(l.yaw);
    for (const [a, b] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1], [0, 1]]) {
      const lx = a * l.w, lz = -b * l.h, x = l.x + lx * cy + lz * sy, z = l.z - lx * sy + lz * cy;
      checks.cardCoast = insideIsland(x, z) ? min(checks.cardCoast, coastDist(x, z)) : -1;
    }
  }
  {
    const [x, z] = cfg.compass.at;
    checks.compassCoast = insideIsland(x, z) ? -1 : coastDist(x, z) - cfg.compass.r;
  }
  if (cfg.strict !== false && (checks.trailCoast < 0.035 || checks.cardCoast < 0.02 || checks.compassCoast < 0.01)) {
    throw new Error(`trail-plan: layout too close to the coast ${JSON.stringify(checks)}`);
  }

  // ---- GPU fields
  const fieldGrid = (nx, nz) => ({ nx, nz, x0: -W / 2 + W / nx / 2, z0: -D / 2 + D / nz / 2, dx: W / nx, dz: D / nz });
  /** trail field: RGBA per texel = (s, distance, cos phase, sin phase); phase 0 at dash centres, +-pi at gap middles.
   *  Unsigned distance: out of the band it is 1, so interpolation at the band edge never crosses zero. */
  const trailField = (nx, nz) => {
    const g = fieldGrid(nx, nz), F = bandField(trail.pts, trail.cum, g, 0.018);
    const out = new Float32Array(nx * nz * 4);
    for (let i = 0; i < nx * nz; i++) {
      const s = F.s[i] < 0 ? 0 : F.s[i], th = (2 * PI * (s - c0)) / P;
      out[i * 4] = s; out[i * 4 + 1] = F.s[i] < 0 ? 1 : F.dist[i]; out[i * 4 + 2] = Math.cos(th); out[i * 4 + 3] = Math.sin(th);
    }
    return out;
  };
  /** creek field: RGBA = (s, distance, 0, 0) */
  const creekField = (nx, nz) => {
    const g = fieldGrid(nx, nz), F = bandField(creek.pts, creek.cum, g, 0.03);
    const out = new Float32Array(nx * nz * 4);
    for (let i = 0; i < nx * nz; i++) { out[i * 4] = F.s[i] < 0 ? 0 : F.s[i]; out[i * 4 + 1] = F.s[i] < 0 ? 1 : F.dist[i]; }
    return out;
  };
  const passTable = (n) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = passTime((trail.length * i) / (n - 1));
    return out;
  };

  // ---- sound events (all from the plan)
  const events = () => {
    const E = [];
    E.push({ t: 0.04, kind: "open" });
    for (const l of lms) E.push({ t: l.t0, kind: "rise", id: l.id, dur: l.dur }, { t: l.knock, kind: "knock", id: l.id, kind2: l.kind });
    E.push({ t: TM.penIn[1] - 0.04, kind: "penDown" });
    for (const d of dashes) E.push({ t: d.a, kind: "dash", k: d.k, dur: max(0.04, d.b - d.a) });
    E.push({ t: TM.flood[0], kind: "flood", dur: TM.flood[1] - TM.flood[0] });
    const rb = rng(cfg.seed + 77);
    for (let i = 0; i < 14; i++) E.push({ t: TM.flood[0] + 0.1 + (TM.flood[1] - TM.flood[0] - 0.1) * (i + rb.range(0, 0.8)) / 14, kind: "bubble", q: i });
    E.push({ t: TM.hop[0], kind: "hop", dur: TM.hop[1] - TM.hop[0] });
    strokes.forEach((s, i) => E.push({ t: s.t0, kind: "stroke", i, dur: s.t1 - s.t0 }));
    E.push({ t: TM.blot[1], kind: "blot" });
    E.push({ t: TM.away[0], kind: "away", dur: TM.away[1] - TM.away[0] });
    return E.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  };

  /** fingerprint of everything sound and picture both read (dash times, stand times): FNV-1a of fixed-point numbers */
  const fingerprint = () => {
    const parts = [kMax, kG0, kG1, ...dashes.flatMap((d) => [d.s0, d.a, d.b]), ...lms.flatMap((l) => [l.t0, l.knock])].map((v) => (+v).toFixed(5));
    let h = 0x811c9dc5;
    for (const ch of parts.join(",")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  };

  return {
    cfg, W, D, checks,
    paper: { outline, outlineCoarse, insidePaper, grid, heights, heightAt },
    island: { coast, insideIsland, fTheta },
    hills: cfg.hills,
    creek: { ...creek, hw: creekHw, crossS: creekCrossS, flood },
    trail: { ...trail, P, Ldash, c0, kMax, kG0, kG1, sCW, sCE, sCross, sLast, sEnd },
    dashes, head, passTime, pen, landmarks: lms, standU, standAngle,
    xmark: { at: XM.at, strokes, strokeP }, blot,
    trailField, creekField, passTable, events, fingerprint,
  };
}
