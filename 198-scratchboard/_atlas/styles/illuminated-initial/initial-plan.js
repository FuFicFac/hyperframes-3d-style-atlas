// styles/illuminated-initial/initial-plan.js — the pure planner for "Illuminated initial" (Node-safe: no THREE, no
// window, no DOM). It decides WHAT is on the page and WHEN every mark arrives; style.js turns the plan into pictures and
// scene.config.js turns plan.events() into the SCORE, so picture and sound read one table.
//
// Frame of reference: world metres, Y up. The page lies on the desk; its top surface is the XZ plane (y = page
// thickness). +X is right, +Z runs DOWN the page (toward the camera in a front view). The origin is the centre of the
// initial's square panel. "mm" values are millimetres.
//
// Stages (each a table, each a pure function of t):
//   ruling      horizontal rules draw left to right (staggered), four vertical bounding rules top to bottom
//   outline     the panel's two square rules and the letter's contour are inked by arc length (marching squares of
//               the letter's signed distance field, chained and timed by length)
//   text        rows of pen strokes (minims, ascenders, joins: not readable words) write at one even pace, 0.5–14.5 s
//   gesso       a raised bed swells inside the letter (profile = f(signed distance))
//   leaf        seeded, slightly crooked, overlapping gold squares (greedy cover of the letter) flutter down and land;
//               their overhang crumbles away
//   burnish     a burnisher zig-zags along every stroke; each texel turns from matte to mirror when the contact disc
//               first covers it (first-passage time bake)
//   colour      blue ground and red counter + border flood in by geodesic distance (Dijkstra) from a seed
//   filigree    white offset line, white inner rule, spiral curls and dot trefoils, each with an arrival time
//   vines       green turtle curves grow by arc length into the margins; leaves and berries pop at fixed positions
import { rng, hash01, hashString, clamp, lerp, smoothstep } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

export const DEFAULTS = {
  seed: 199,
  page: { left: -0.1135, top: -0.1085, w: 0.4, h: 0.54, thick: 0.0012 },
  panel: { half: 0.0585, inner: 0.0561 },
  rule: { pitch: 0.013, lines: 37, x0: -0.0585, x1: 0.2315, bound: 0.004, over: 0.006, t0: 0.0, step: 0.032, dur: 0.34, vT0: 0.0, vDur: 1.0, halfW: 0.00018 },
  text: { rows: 20, beside: 9, besideX0: 0.0655, gap: 0.06, t0: 0.55, t1: 14.55, ragged: 0.009 },
  glyph: { cell: 0.0034, sw: 0.00115, xh: 0.0042, asc: 0.0027, desc: 0.0025, hair: 0.00028 },
  letter: { scale: 0.92, smooth: 0.0011 },
  art: { half: 0.068, n: 512, nLines: 1024 },
  bed: { edge: 0.8, dome: 0.5, ramp: 1.2, domeR: 7.0 }, // mm
  outline: { halfW: 0.00036 },
  leaf: { size: 0.026, margin: 0.0017, grid: 0.001, tilt: 0.22, fall: [0.6, 0.85], h0: [0.07, 0.1], sway: [0.007, 0.015], freq: [1.0, 1.6], spin: 1.3, crumbleDelay: 0.14, crumble: 0.55 },
  burnish: { contact: 0.0047, wave: 0.0072, hop: 0.1, lift: 0.006, ds: 0.0004, reach: 0.55 },
  filigree: { halfW: 0.00026, offset: 0.0017, inset: 0.0013, dotR: 0.00042, dotSpacing: 0.0056, curls: 5 },
  vine: { halfW: 0.00058, tipHalfW: 0.00026, leaf: [0.0072, 0.0092], leafStep: 0.0125 },
  windows: {
    outlinePanel: [0.1, 0.95], outlineLetter: [0.15, 2.45], outlineBase: [2.45, 2.62],
    swell: [3.0, 3.45], leafLand: [3.88, 5.55], leafStartMin: 3.02,
    burnEnter: [6.0, 6.3], burnRub: [6.3, 8.5], burnExit: [8.5, 8.85],
    blue: [9.0, 9.85], red: [9.5, 10.15], filiLine: [10.1, 10.95], filiDots: [10.45, 11.35], filiCurl: [10.7, 11.45],
    vines: [9.25, 11.7], tendril: 0.38, pop: 0.26,
  },
};

const merge = (a, b) => {
  const o = { ...a };
  for (const k of Object.keys(b ?? {})) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(a[k] ?? {}, b[k]) : b[k];
  return o;
};

// ------------------------------------------------------------------ small geometry helpers (pure)
export function catmull(pts, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
/** signed distance to a simple polygon (negative inside), exact (iq's sdPolygon) */
export function sdPoly(P, x, z) {
  let d = (x - P[0][0]) ** 2 + (z - P[0][1]) ** 2, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i, i++) {
    const ex = P[j][0] - P[i][0], ez = P[j][1] - P[i][1];
    const wx = x - P[i][0], wz = z - P[i][1];
    const h = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1);
    const bx = wx - ex * h, bz = wz - ez * h;
    const q = bx * bx + bz * bz;
    if (q < d) d = q;
    const c1 = z >= P[i][1], c2 = z < P[j][1], c3 = ex * wz > ez * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const bbox = (P) => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const boxDist = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
const cumLen = (pts) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; };
/** point at arc length s along pts (with cumulative table c): { p, dir, i } */
export function along(pts, c, s) {
  const L = c[c.length - 1];
  s = clamp(s, 0, L);
  let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const seg = c[hi] - c[lo] || 1, u = (s - c[lo]) / seg;
  const a = pts[lo], b = pts[hi];
  const dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1;
  return { p: [a[0] + dx * u, a[1] + dz * u], dir: [dx / dl, dz / dl], i: lo };
}
function resample(pts, ds) {
  const c = cumLen(pts), L = c[c.length - 1], n = Math.max(1, Math.round(L / ds)), out = [];
  for (let i = 0; i <= n; i++) out.push(along(pts, c, (i / n) * L).p);
  return out;
}

// ------------------------------------------------------------------ the letter "A" (original Lombardic-style design)
// Design units are metres before `letter.scale`; u right, v down the page; origin = panel centre.
const LETTER_DESIGN = {
  bar: [[-0.037, -0.047], [0.016, -0.047], [0.013, -0.036], [-0.031, -0.036]],
  hook: [[-0.037, -0.047], [-0.031, -0.036], [-0.044, -0.032]],
  legL: () => {
    const outer = catmull([[-0.028, -0.0375], [-0.036, -0.024], [-0.041, -0.008], [-0.042, 0.01], [-0.04, 0.026], [-0.035, 0.0405]], 6);
    const inner = catmull([[-0.021, 0.0405], [-0.024, 0.026], [-0.024, 0.01], [-0.021, -0.008], [-0.015, -0.024], [-0.008, -0.0375]], 6);
    return [...outer, ...inner];
  },
  legR: [[-0.007, -0.038], [0.009, -0.038], [0.04, 0.0405], [0.024, 0.0405]],
  cross: [[-0.028, 0.003], [0.013, 0.003], [0.016, 0.012], [-0.028, 0.012]],
  knob: [[-0.006, -0.0007], [0.0012, 0.0075], [-0.006, 0.0157], [-0.0132, 0.0075]],
  footL: [[-0.047, 0.039], [-0.016, 0.039], [-0.013, 0.0475], [-0.05, 0.0475]],
  footR: [[0.018, 0.039], [0.047, 0.039], [0.05, 0.0475], [0.015, 0.0475]],
  barb: [[-0.0405, -0.006], [-0.0495, 0.001], [-0.0415, 0.008]],
  red: [[-0.01, -0.042], [0.004, -0.042], [0.032, 0.0435], [-0.028, 0.0435], [-0.032, 0.026], [-0.033, 0.01], [-0.031, -0.008], [-0.0255, -0.024], [-0.018, -0.035]],
  // burnisher lanes: centre line + half width (design units), in the order the burnisher works them
  lanes: [
    { id: "legR", pts: [[0.001, -0.0365], [0.0315, 0.0395]], hw: [0.0078, 0.0082] },
    { id: "footR", pts: [[0.017, 0.0433], [0.0485, 0.0433]], hw: 0.0045 },
    { id: "bar", pts: [[0.0135, -0.0415], [-0.036, -0.0415], [-0.041, -0.0365]], hw: 0.0056 },
    { id: "legL", pts: [[-0.018, -0.0345], [-0.0255, -0.024], [-0.031, -0.008], [-0.033, 0.01], [-0.032, 0.026], [-0.0285, 0.0395]], hw: [0.0104, 0.0108, 0.0104, 0.0094, 0.0084, 0.0076] },
    { id: "footL", pts: [[-0.0485, 0.0433], [-0.0145, 0.0433]], hw: 0.0045 },
    { id: "barb", pts: [[-0.0405, 0.001], [-0.0475, 0.001]], hw: 0.0032 },
    { id: "cross", pts: [[-0.026, 0.0075], [0.0145, 0.0075]], hw: 0.0062 },
  ],
};

export function letterParts(scale) {
  const S = (P) => P.map(([u, v]) => [u * scale, v * scale]);
  const L = LETTER_DESIGN;
  const gold = [L.bar, L.hook, L.legL(), L.legR, L.cross, L.knob, L.footL, L.footR, L.barb].map(S);
  return {
    gold: gold.map((P) => ({ P, b: bbox(P) })),
    red: S(L.red),
    lanes: L.lanes.map((l) => ({ id: l.id, pts: S(l.pts), hw: (Array.isArray(l.hw) ? l.hw : l.pts.map(() => l.hw)).map((h) => h * scale) })),
  };
}

// ------------------------------------------------------------------ marching squares (contours of a grid, chained)
/**
 * contours(grid, N, H, level, keep?) -> [{ pts: [[x,z]...], closed }]   grid[j*N+i] sampled at texel centres of
 * [-H, H]^2; keep(x, z) splits chains where it is false (clip). Saddles resolved by the cell centre value.
 */
export function contours(grid, N, H, level = 0, keep = null) {
  const cs = (2 * H) / N, X = (i) => -H + (i + 0.5) * cs;
  const pts = new Map(), adj = new Map();
  const add = (a, b) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  };
  const v = (i, j) => grid[j * N + i] - level;
  const pt = (key, i0, j0, i1, j1) => {
    if (!pts.has(key)) {
      const a = v(i0, j0), b = v(i1, j1), u = a / (a - b);
      pts.set(key, [X(i0) + (X(i1) - X(i0)) * u, X(j0) + (X(j1) - X(j0)) * u]);
    }
    return key;
  };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
    const code = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const e = [
      () => pt((j * N + i) * 2, i, j, i + 1, j), // top
      () => pt((j * N + i + 1) * 2 + 1, i + 1, j, i + 1, j + 1), // right
      () => pt(((j + 1) * N + i) * 2, i, j + 1, i + 1, j + 1), // bottom
      () => pt((j * N + i) * 2 + 1, i, j, i, j + 1), // left
    ];
    if (code === 5 || code === 10) {
      const ctr = (a + b + c + d) / 4;
      if ((code === 5) === (ctr < 0)) { add(e[0](), e[1]()); add(e[2](), e[3]()); }
      else { add(e[3](), e[0]()); add(e[1](), e[2]()); }
      continue;
    }
    const crossed = [];
    if ((a < 0) !== (b < 0)) crossed.push(0);
    if ((b < 0) !== (c < 0)) crossed.push(1);
    if ((d < 0) !== (c < 0)) crossed.push(2);
    if ((a < 0) !== (d < 0)) crossed.push(3);
    add(e[crossed[0]](), e[crossed[1]]());
  }
  // chain: open chains from degree-1 ends first, then closed loops (deterministic key order)
  const used = new Set(), out = [];
  const keys = [...adj.keys()].sort((p, q) => p - q);
  const walk = (start) => {
    const chain = [start];
    used.add(start);
    let cur = start;
    for (;;) {
      const nx = adj.get(cur).find((k) => !used.has(k));
      if (nx === undefined) break;
      used.add(nx); chain.push(nx); cur = nx;
    }
    const closed = chain.length > 2 && adj.get(cur).includes(start);
    return { keys: chain, closed };
  };
  for (const k of keys) if (!used.has(k) && adj.get(k).length === 1) out.push(walk(k));
  for (const k of keys) if (!used.has(k)) out.push(walk(k));
  const res = [];
  for (const ch of out) {
    const P = ch.keys.map((k) => pts.get(k));
    if (ch.closed) P.push(P[0].slice());
    if (!keep) { if (P.length > 2) res.push({ pts: P, closed: ch.closed }); continue; }
    let run = [];
    for (const p of P) {
      if (keep(p[0], p[1])) run.push(p);
      else { if (run.length > 3) res.push({ pts: run, closed: false }); run = []; }
    }
    if (run.length > 3) res.push({ pts: run, closed: false });
  }
  return res;
}

// ------------------------------------------------------------------ turtle curves (vines, curls)
function turtle(x, z, th, segs, ds = 0.0005) {
  const pts = [[x, z]];
  for (const sg of segs) {
    const n = Math.max(1, Math.round(sg.len / ds)), dl = sg.len / n;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      let k = lerp(sg.k0 ?? 0, sg.k1 ?? sg.k0 ?? 0, u);
      if (sg.wave) k += sg.wave[0] * Math.sin(((i + 0.5) * dl * 2 * Math.PI) / sg.wave[1] + (sg.wave[2] ?? 0));
      th += k * dl;
      x += Math.cos(th) * dl; z += Math.sin(th) * dl;
      pts.push([x, z]);
    }
  }
  return { pts, th };
}

// ------------------------------------------------------------------ the plan
export function createInitialPlan(userCfg = {}) {
  const cfg = merge(DEFAULTS, userCfg);
  const W = cfg.windows, R = rng(cfg.seed);
  const sc = cfg.letter.scale;
  const parts = letterParts(sc);
  const kS = cfg.letter.smooth;

  // ---------------- signed distance fields (metres; negative inside)
  function goldSDF(x, z) {
    let d = 1;
    for (const g of parts.gold) {
      if (boxDist(g.b, x, z) > d + kS) continue;
      d = smin(d, sdPoly(g.P, x, z), kS);
    }
    return d;
  }
  const redSDF = (x, z) => sdPoly(parts.red, x, z);
  const H = cfg.art.half, N = cfg.art.n, cs = (2 * H) / N;
  const X = (i) => -H + (i + 0.5) * cs;
  let _gold = null;
  function goldGrid() {
    if (_gold) return _gold;
    const g = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g[j * N + i] = goldSDF(X(i), X(j));
    return (_gold = g);
  }
  let _red = null;
  function redGrid() {
    if (_red) return _red;
    const g = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g[j * N + i] = redSDF(X(i), X(j));
    return (_red = g);
  }
  const gAt = (x, z) => { // bilinear sample of the gold grid (matches the GPU texture lookup)
    const g = goldGrid();
    const fx = clamp((x + H) / cs - 0.5, 0, N - 1.001), fz = clamp((z + H) / cs - 0.5, 0, N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
    const k = j * N + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - w) + (g[k + N] * (1 - u) + g[k + N + 1] * u) * w;
  };
  const B = cfg.bed;
  /** gesso bed height (m) above the page for a signed distance (m) and swell 0..1 (style.js GLSL mirrors this) */
  const bedHeight = (sdf, swell = 1) => {
    const d = -sdf * 1000, e = clamp(d / B.ramp, 0, 1);
    return swell * 0.001 * (B.edge * (1 - (1 - e) ** 3) + B.dome * smoothstep(0, B.domeR, d));
  };

  // ---------------- ruling and text rows
  const RU = cfg.rule, TX = cfg.text, PH = cfg.panel.half;
  const ruleLines = [];
  for (let k = 0; k < RU.lines; k++) ruleLines.push({ z: -PH + k * RU.pitch, t0: RU.t0 + k * RU.step, dur: RU.dur });
  const vLines = [RU.x0 - RU.bound, RU.x0, RU.x1, RU.x1 + RU.bound];
  const rows = [];
  {
    const lens = [];
    for (let k = 0; k < TX.rows; k++) {
      const x0 = k < TX.beside ? TX.besideX0 : RU.x0;
      const x1 = RU.x1 - TX.ragged * hash01(cfg.seed, k, 31);
      lens.push([x0, x1]);
    }
    const total = lens.reduce((s, [a, b]) => s + (b - a), 0);
    const v = total / (TX.t1 - TX.t0 - TX.gap * (TX.rows - 1));
    let t = TX.t0;
    lens.forEach(([x0, x1], k) => {
      const dur = (x1 - x0) / v;
      rows.push({ k, zb: -PH + (k + 1) * RU.pitch, x0, x1, t0: t, t1: t + dur, rubric: k === 0 });
      t += dur + TX.gap;
    });
    rows.v = v;
  }

  // ---------------- outline: panel rules + letter contour + red/blue base line, timed by arc length
  const square = (h) => [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]];
  let _outline = null;
  function outline() {
    if (_outline) return _outline;
    const out = [];
    const timed = (pts, t0, t1) => { const c = cumLen(pts), L = c[c.length - 1] || 1; return { pts, times: c.map((s) => t0 + ((t1 - t0) * s) / L), len: L, t0, t1 }; };
    out.push({ kind: "panel", ...timed(square(cfg.panel.half), ...W.outlinePanel) });
    out.push({ kind: "panel", ...timed(square(cfg.panel.inner), W.outlinePanel[0] + 0.05, W.outlinePanel[1] + 0.05) });
    // letter: chains sorted by length (outer contour first), each closed chain rotated to start at its topmost point
    const ch = contours(goldGrid(), N, H, 0).map((c) => {
      let P = c.pts;
      if (c.closed) {
        P = P.slice(0, -1);
        let top = 0;
        P.forEach((p, i) => { if (p[1] < P[top][1] - 1e-9) top = i; });
        P = [...P.slice(top), ...P.slice(0, top)];
        let A = 0;
        for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; }
        if (A < 0) P = [P[0], ...P.slice(1).reverse()];
        P.push(P[0].slice());
      }
      return P;
    }).sort((a, b) => plen(b) - plen(a));
    const lens = ch.map(plen), lift = 0.05;
    const tot = lens.reduce((a, b) => a + b, 0), span = W.outlineLetter[1] - W.outlineLetter[0] - lift * (ch.length - 1);
    let t = W.outlineLetter[0];
    ch.forEach((P, i) => { const d = (span * lens[i]) / tot; out.push({ kind: "letter", ...timed(P, t, t + d) }); t += d + lift; });
    // base line between the feet: the red region's edge where it is not under gold
    const rg = redGrid();
    const base = contours(rg, N, H, 0, (x, z) => gAt(x, z) > 0.00025 && Math.max(Math.abs(x), Math.abs(z)) < cfg.panel.inner - 0.0004);
    base.forEach((c) => out.push({ kind: "base", ...timed(c.pts, ...W.outlineBase) }));
    return (_outline = out);
  }

  // ---------------- gold leaf squares: greedy seeded cover of the letter
  const LF = cfg.leaf;
  const leaves = [];
  {
    const RL = R.fork("leaf");
    const pts = [];
    const lb = parts.gold.reduce((b, g) => [Math.min(b[0], g.b[0]), Math.min(b[1], g.b[1]), Math.max(b[2], g.b[2]), Math.max(b[3], g.b[3])], [1, 1, -1, -1]);
    for (let z = lb[1]; z <= lb[3]; z += LF.grid) for (let x = lb[0]; x <= lb[2]; x += LF.grid) {
      if (goldSDF(x, z) < -0.0003) pts.push([x, z, z + 0.25 * x + RL.range(-0.004, 0.004)]);
    }
    pts.sort((a, b) => a[2] - b[2]);
    const covered = new Uint8Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      if (covered[i]) continue;
      const k = RL.range(-LF.tilt, LF.tilt), c = 1 / Math.sqrt(1 + k * k), s = k * c;
      const size = LF.size * (0.9 + 0.2 * RL.next());
      const ox = RL.range(-0.22, 0.22) * size, oz = 0.3 * size;
      const cx = pts[i][0] + c * ox - s * oz, cz = pts[i][1] + s * ox + c * oz;
      const sq = { x: cx, z: cz, c, s, size, i: leaves.length };
      const hm = size / 2 - LF.margin;
      for (let j = 0; j < pts.length; j++) {
        if (covered[j]) continue;
        const dx = pts[j][0] - cx, dz = pts[j][1] - cz;
        const lx = c * dx + s * dz, lz = -s * dx + c * dz;
        if (Math.abs(lx) < hm && Math.abs(lz) < hm) covered[j] = 1;
      }
      leaves.push(sq);
    }
    const n = leaves.length;
    leaves.forEach((q, i) => {
      q.land = W.leafLand[0] + (n > 1 ? (i * (W.leafLand[1] - W.leafLand[0])) / (n - 1) : 0);
      q.dur = RL.range(...LF.fall);
      q.start = Math.max(W.leafStartMin + 0.02 * i, q.land - q.dur);
      q.dur = q.land - q.start;
      q.h0 = RL.range(...LF.h0);
      q.sway = RL.range(...LF.sway);
      q.swayDir = RL.range(0, Math.PI * 2);
      q.freq = RL.range(...LF.freq);
      q.phase = RL.range(0, Math.PI * 2);
      q.spin = RL.range(-LF.spin, LF.spin);
      q.bend = RL.range(0.5, 1) * RL.sign();
      q.crumble0 = q.land + LF.crumbleDelay;
      q.crumble1 = q.crumble0 + LF.crumble;
    });
  }
  /** pose of leaf i at t: { visible, x, y (above page top), z, yaw, tiltX, tiltZ, bend, landed, crumble } */
  function leafAt(i, t) {
    const q = leaves[i];
    if (t < q.start || t >= q.crumble1) return { visible: false };
    const u = clamp((t - q.start) / q.dur), tau = t - q.start, r = 1 - u;
    const sw = q.sway * Math.pow(r, 1.15) * Math.sin(2 * Math.PI * q.freq * tau + q.phase);
    const dsw = Math.pow(r, 1.15) * Math.cos(2 * Math.PI * q.freq * tau + q.phase);
    const dx = Math.cos(q.swayDir), dz = Math.sin(q.swayDir);
    const tilt = 0.55 * dsw;
    return {
      visible: true,
      x: q.x + dx * sw, z: q.z + dz * sw,
      y: q.h0 * Math.pow(r, 1.35) + 0.00012,
      yaw: Math.atan2(q.s, q.c) + q.spin * r * r,
      tiltX: tilt * dz, tiltZ: -tilt * dx,
      bend: 0.35 * q.bend * r * Math.sin(2 * Math.PI * 1.7 * tau + q.phase * 0.7),
      landed: u >= 1 ? 1 : 0,
      crumble: clamp((t - q.crumble0) / (q.crumble1 - q.crumble0)),
      size: q.size,
    };
  }

  // ---------------- burnisher: zig-zag along each lane, hops between lanes
  const BU = cfg.burnish;
  const lanes = [];
  {
    let L = 0;
    for (const ln of parts.lanes) {
      const ctr = resample(ln.pts, BU.ds);
      const c = cumLen(ctr), Lc = c[c.length - 1];
      const kc = cumLen(ln.pts), kL = kc[kc.length - 1];
      const hwAt = (s) => { const f = (s / Lc) * kL; let q = 0; while (q < kc.length - 2 && kc[q + 1] < f) q++; return lerp(ln.hw[q], ln.hw[q + 1], clamp((f - kc[q]) / (kc[q + 1] - kc[q] || 1))); };
      const zig = [];
      const n = Math.max(2, Math.round(Lc / (BU.ds * 0.35)));
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * Lc;
        const { p, dir } = along(ctr, c, s);
        const a = Math.max(0, hwAt(s) - BU.reach * BU.contact);
        const off = a * Math.sin((2 * Math.PI * s) / BU.wave);
        zig.push([p[0] - dir[1] * off, p[1] + dir[0] * off]);
      }
      const zc = cumLen(zig);
      lanes.push({ id: ln.id, pts: zig, c: zc, len: zc[zc.length - 1], dir: (() => { const a0 = ln.pts[0], a1 = ln.pts[ln.pts.length - 1]; const l = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]); return [(a1[0] - a0[0]) / l, (a1[1] - a0[1]) / l]; })() });
      L += zc[zc.length - 1];
    }
    const nH = lanes.length - 1;
    const v = L / (W.burnRub[1] - W.burnRub[0] - nH * BU.hop);
    let t = W.burnRub[0];
    lanes.forEach((ln) => { ln.t0 = t; ln.t1 = t + ln.len / v; t = ln.t1 + BU.hop; });
    lanes.v = v;
  }
  const P0 = lanes[0].pts[0], PE = lanes[lanes.length - 1].pts[lanes[lanes.length - 1].pts.length - 1];
  const IN = [P0[0] + 0.035, 0.07, P0[1] - 0.03], OUT = [PE[0] + 0.05, 0.08, PE[1] - 0.04];
  const ease3 = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  /** burnisher tip at t: { visible, x, z, lift (m above the bed), contact (0/1), rock (rad), lane } */
  function burnisherAt(t) {
    if (t < W.burnEnter[0] || t > W.burnExit[1]) return { visible: false };
    if (t < W.burnRub[0]) {
      const u = ease3(clamp((t - W.burnEnter[0]) / (W.burnEnter[1] - W.burnEnter[0])));
      return { visible: true, x: lerp(IN[0], P0[0], u), z: lerp(IN[2], P0[1], u), lift: lerp(IN[1], 0, u), contact: 0, rock: 0, lane: 0 };
    }
    for (let i = 0; i < lanes.length; i++) {
      const ln = lanes[i];
      if (t <= ln.t1) {
        if (t >= ln.t0) {
          const s = ((t - ln.t0) / (ln.t1 - ln.t0)) * ln.len;
          const { p, dir } = along(ln.pts, ln.c, s);
          const side = dir[0] * -ln.dir[1] + dir[1] * ln.dir[0];
          return { visible: true, x: p[0], z: p[1], lift: 0, contact: 1, rock: 0.22 * side, lane: i };
        }
        const pv = lanes[i - 1], a = pv.pts[pv.pts.length - 1], b = ln.pts[0];
        const u = clamp((t - pv.t1) / (ln.t0 - pv.t1));
        return { visible: true, x: lerp(a[0], b[0], ease3(u)), z: lerp(a[1], b[1], ease3(u)), lift: BU.lift * Math.sin(Math.PI * u), contact: 0, rock: 0, lane: i };
      }
    }
    const u = ease3(clamp((t - W.burnExit[0]) / (W.burnExit[1] - W.burnExit[0])));
    return { visible: true, x: lerp(PE[0], OUT[0], u), z: lerp(PE[1], OUT[2], u), lift: lerp(0, OUT[1], u), contact: 0, rock: 0, lane: lanes.length - 1 };
  }

  // ---------------- filigree (white) — offset line, inner rule, curls, dots
  const FI = cfg.filigree, PI_ = cfg.panel.inner;
  let _fili = null;
  function filigree() {
    if (_fili) return _fili;
    const RF = R.fork("fili");
    const out = { lines: [], dots: [], curls: [] };
    const inField = (x, z, m) => Math.max(Math.abs(x), Math.abs(z)) < PI_ - m;
    // 1. white line around the letter at a small gap (in blue and in the red counter)
    const off = contours(goldGrid(), N, H, FI.offset, (x, z) => inField(x, z, FI.inset + 0.0009) && Math.abs(redSDF(x, z)) > 0.0011);
    const offL = off.map((c) => plen(c.pts)), maxL = Math.max(...offL);
    const vL = maxL / (W.filiLine[1] - W.filiLine[0] - 0.05 * off.length);
    off.forEach((c, i) => { const t0 = W.filiLine[0] + 0.05 * i, cc = cumLen(c.pts); out.lines.push({ pts: c.pts, times: cc.map((s) => t0 + s / vL) }); });
    // 2. white inner rule, inset from the panel's inner rule, broken where the letter comes close
    {
      const h = PI_ - FI.inset, sq = resample(square(h), 0.0003);
      let run = [];
      const flush = () => { if (run.length > 4) out.lines.push({ pts: run, times: null }); run = []; };
      for (const p of sq) { if (goldSDF(p[0], p[1]) > FI.offset && Math.abs(redSDF(p[0], p[1])) > 0.0012) run.push(p); else flush(); }
      flush();
      const tot = out.lines.filter((l) => !l.times).reduce((s, l) => s + plen(l.pts), 0);
      let t = W.filiLine[0];
      const span = 0.55;
      for (const l of out.lines) if (!l.times) { const cc = cumLen(l.pts), Ld = cc[cc.length - 1]; l.times = cc.map((s) => t + (span * s) / tot); t += (span * Ld) / tot; }
    }
    // clearance in the fields (m): distance to gold, to the inner rule, to the red/blue edge
    const clear = (x, z) => Math.min(goldSDF(x, z) - FI.offset - 0.0006, PI_ - FI.inset - 0.0008 - Math.max(Math.abs(x), Math.abs(z)), Math.abs(redSDF(x, z)) - 0.0006);
    // 3. spiral curls in the largest open spaces
    const cand = [];
    for (let z = -PI_; z <= PI_; z += 0.002) for (let x = -PI_; x <= PI_; x += 0.002) { const c = clear(x, z); if (c > 0.0055) cand.push([x, z, c]); }
    cand.sort((a, b) => b[2] - a[2] || a[1] - b[1] || a[0] - b[0]);
    for (const [x, z, c] of cand) {
      if (out.curls.length >= FI.curls) break;
      if (out.curls.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + c + 0.002)) continue;
      const r = Math.min(0.0105, c * 0.92), turns = 2.15, dir = RF.sign(), a0 = RF.range(0, Math.PI * 2);
      const pts = [];
      const n = 150;
      for (let i = 0; i <= n; i++) {
        const u = i / n, th = a0 + dir * u * turns * 2 * Math.PI, rr = r * (1 - 0.86 * u);
        pts.push([x + rr * Math.cos(th), z + rr * Math.sin(th)]);
      }
      out.curls.push({ x, z, r, pts });
    }
    out.curls.forEach((q, i) => {
      const t0 = lerp(W.filiCurl[0], W.filiCurl[1] - 0.45, out.curls.length > 1 ? i / (out.curls.length - 1) : 0), cc = cumLen(q.pts);
      out.lines.push({ pts: q.pts, times: cc.map((s) => t0 + (0.45 * s) / cc[cc.length - 1]) });
      // a dot trefoil at the outer end
      const p = q.pts[0];
      out.dots.push({ x: p[0], z: p[1], r: FI.dotR * 1.25, t: t0 });
    });
    // 4. dot trefoils on a jittered grid in the remaining ground
    const D = FI.dotSpacing;
    for (let z = -PI_ + D / 2; z < PI_; z += D) for (let x = -PI_ + D / 2; x < PI_; x += D) {
      const jx = x + RF.range(-0.18, 0.18) * D, jz = z + RF.range(-0.18, 0.18) * D;
      if (clear(jx, jz) < 0.0016) continue;
      if (out.curls.some((q) => Math.hypot(q.x - jx, q.z - jz) < q.r + 0.0018)) continue;
      const tt = lerp(W.filiDots[0], W.filiDots[1], clamp(((jx - jz) / (2 * PI_)) * 0.5 + 0.5)) + RF.range(-0.04, 0.04);
      if (hash01(cfg.seed, Math.round(jx * 1e4), Math.round(jz * 1e4)) < 0.68) {
        const a = RF.range(0, Math.PI * 2);
        for (let k = 0; k < 3; k++) {
          const th = a + (k * 2 * Math.PI) / 3;
          out.dots.push({ x: jx + 0.0008 * Math.cos(th), z: jz + 0.0008 * Math.sin(th), r: FI.dotR, t: tt + 0.03 * k });
        }
      } else out.dots.push({ x: jx, z: jz, r: FI.dotR * 1.4, t: tt });
    }
    // 5. a row of white dots along the red border band
    {
      const h = (cfg.panel.half + PI_) / 2, sq = resample(square(h), 0.0032);
      sq.pop();
      sq.forEach((p, i) => out.dots.push({ x: p[0], z: p[1], r: 0.00036, t: lerp(W.filiDots[0], W.filiDots[1], i / sq.length) }));
    }
    return (_fili = out);
  }

  // ---------------- vines in the margins (turtle curves; leaves and berries at fixed arc positions)
  const VN = cfg.vine;
  const vines = [];
  {
    const RV = R.fork("vine");
    const main = [
      { id: "corner", x: -PH, z: -PH, th: (-3 * Math.PI) / 4, segs: [{ len: 0.011, k0: 0, k1: 0 }, { len: 0.062, k0: 12, k1: 165 }], t: [W.vines[0], W.vines[0] + 1.35], tendrils: [] },
      { id: "top", x: 0.006, z: -PH, th: -Math.PI / 2, segs: [{ len: 0.024, k0: 8, k1: 125 }, { len: 0.17, k0: 0, k1: 0, wave: [26, 0.06, Math.PI / 2] }, { len: 0.055, k0: -15, k1: -175 }], t: [W.vines[0] + 0.15, W.vines[1]], tendrils: [0.05, 0.085, 0.12, 0.155, 0.19] },
      { id: "left", x: -PH, z: 0.012, th: Math.PI, segs: [{ len: 0.03, k0: -8, k1: -93 }, { len: 0.17, k0: 0, k1: 0, wave: [24, 0.065, -Math.PI / 2] }, { len: 0.045, k0: 70, k1: 240 }], t: [W.vines[0] + 0.1, W.vines[1] - 0.1], tendrils: [0.055, 0.09, 0.125, 0.16, 0.195] },
    ];
    for (const m of main) {
      const tr = turtle(m.x, m.z, m.th, m.segs);
      const pts = tr.pts, c = cumLen(pts), L = c[c.length - 1];
      const vine = { id: m.id, pts, c, len: L, t0: m.t[0], t1: m.t[1], halfW: VN.halfW, tipHalfW: VN.tipHalfW, leaves: [], berries: [], tendrils: [] };
      const sAtT = (s) => m.t[0] + (s / L) * (m.t[1] - m.t[0]);
      // tendrils: short curls off the main stem, alternating sides
      m.tendrils.forEach((s0, i) => {
        if (s0 > L - 0.03) return;
        const { p, dir } = along(pts, c, s0);
        const side = i % 2 ? 1 : -1, th0 = Math.atan2(dir[1], dir[0]) + side * 0.85;
        const t2 = turtle(p[0], p[1], th0, [{ len: 0.005, k0: 0, k1: 0 }, { len: 0.017, k0: side * 40, k1: side * 280 }]);
        const tc = cumLen(t2.pts), tL = tc[tc.length - 1], ts = sAtT(s0);
        vine.tendrils.push({ pts: t2.pts, c: tc, len: tL, t0: ts, t1: ts + W.tendril, halfW: VN.halfW * 0.62, tipHalfW: VN.tipHalfW * 0.8 });
        // a berry trio near the tendril's base, outside the curl
        const bp = along(t2.pts, tc, 0.006).p;
        const bth = th0 - side * 1.2;
        for (let k = 0; k < 3; k++) {
          const a = bth + (k - 1) * 0.7;
          vine.berries.push({ x: bp[0] + 0.0028 * Math.cos(a) - side * 0.0016 * dir[1], z: bp[1] + 0.0028 * Math.sin(a) + side * 0.0016 * dir[0], r: 0.0011, color: hash01(cfg.seed, i, k, 7) < 0.5 ? 0 : 1, t: ts + W.tendril * 0.6 + 0.05 * k });
        }
      });
      // leaves along the stem (skip near tendril bases), alternating sides
      let side = 1;
      for (let s = 0.008; s < L - 0.012; s += VN.leafStep * RV.range(0.85, 1.15)) {
        if (m.tendrils.some((q) => Math.abs(q - s) < 0.006)) continue;
        const { p, dir } = along(pts, c, s);
        const th = Math.atan2(dir[1], dir[0]) + side * RV.range(0.75, 1.1);
        const size = RV.range(...VN.leaf);
        vine.leaves.push({ x: p[0], z: p[1], th, size, color: hash01(cfg.seed, Math.round(s * 1e4), m.id.length) < 0.72 ? 0 : (hash01(cfg.seed, Math.round(s * 1e4), 3) < 0.5 ? 1 : 2), t: sAtT(s + 0.002) });
        side = -side;
      }
      vines.push(vine);
    }
  }
  /** grown arc length of a curve at t */
  const grown = (v, t) => (t <= v.t0 ? 0 : t >= v.t1 ? v.len : ((t - v.t0) / (v.t1 - v.t0)) * v.len);

  // ---------------- bakes (pure arrays; style.js uploads them)
  /** splat timed polylines into an RGBA float buffer channel pair (edge distance mm, time) */
  function splat(buf, NN, ch, pts, times, halfW, reach) {
    const c2 = (2 * H) / NN;
    const put = (i, j, x, z, d, tt) => {
      const k = (j * NN + i) * 4 + ch, e = (d - halfW) * 1000;
      if (e < buf[k]) { buf[k] = e; buf[k + 1] = tt; }
    };
    const box = (x0, z0, x1, z1, f) => {
      const i0 = Math.max(0, Math.floor((x0 - reach + H) / c2)), i1 = Math.min(NN - 1, Math.ceil((x1 + reach + H) / c2));
      const j0 = Math.max(0, Math.floor((z0 - reach + H) / c2)), j1 = Math.min(NN - 1, Math.ceil((z1 + reach + H) / c2));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(i, j, -H + (i + 0.5) * c2, -H + (j + 0.5) * c2);
    };
    if (pts.length === 1) {
      const [px, pz] = pts[0];
      box(px, pz, px, pz, (i, j, x, z) => put(i, j, x, z, Math.hypot(x - px, z - pz), times[0]));
      return;
    }
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s], b = pts[s + 1], ex = b[0] - a[0], ez = b[1] - a[1], ll = ex * ex + ez * ez || 1e-12;
      box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), (i, j, x, z) => {
        const h = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / ll, 0, 1);
        put(i, j, x, z, Math.hypot(x - a[0] - ex * h, z - a[1] - ez * h), lerp(times[s], times[s + 1], h));
      });
    }
  }
  /** lines bake: RGBA [outline edge mm, outline time, filigree edge mm, filigree time] at nLines^2 */
  function bakeLines() {
    const NN = cfg.art.nLines, buf = new Float32Array(NN * NN * 4);
    for (let k = 0; k < NN * NN; k++) { buf[k * 4] = 3; buf[k * 4 + 1] = 99; buf[k * 4 + 2] = 3; buf[k * 4 + 3] = 99; }
    const reach = 0.0016;
    for (const o of outline()) splat(buf, NN, 0, o.pts, o.times, cfg.outline.halfW, reach);
    const F = filigree();
    for (const l of F.lines) splat(buf, NN, 2, l.pts, l.times, FI.halfW, reach);
    for (const d of F.dots) splat(buf, NN, 2, [[d.x, d.z]], [d.t], d.r, reach);
    return { data: buf, n: NN };
  }
  /** grow a mask outward by `iters` texels, copying the min neighbour value into newly reached texels */
  function dilate(val, mask, iters) {
    const m = mask.slice();
    for (let it = 0; it < iters; it++) {
      const add = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i;
        if (m[k]) continue;
        let best = Infinity;
        if (i > 0 && m[k - 1]) best = Math.min(best, val[k - 1]);
        if (i < N - 1 && m[k + 1]) best = Math.min(best, val[k + 1]);
        if (j > 0 && m[k - N]) best = Math.min(best, val[k - N]);
        if (j < N - 1 && m[k + N]) best = Math.min(best, val[k + N]);
        if (best < Infinity) add.push(k, best);
      }
      for (let q = 0; q < add.length; q += 2) { val[add[q]] = add[q + 1]; m[add[q]] = 1; }
    }
  }
  /** Dijkstra (8-neighbour) geodesic distance within region id from seed texels; returns Float32Array (m) */
  function geodesic(region, id, seeds) {
    const dist = new Float64Array(N * N).fill(Infinity); // float64: a float32 store would round below the heap key and the stale-entry check would skip it
    const heap = [];
    const push = (d, k) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (const k of seeds) { dist[k] = 0; push(0, k); }
    const D1 = cs, D2 = cs * Math.SQRT2;
    const nb = [[1, 0, D1], [-1, 0, D1], [0, 1, D1], [0, -1, D1], [1, 1, D2], [1, -1, D2], [-1, 1, D2], [-1, -1, D2]];
    while (heap.length) {
      const [d, k] = pop();
      if (d > dist[k]) continue;
      const i = k % N, j = (k - i) / N;
      for (const [di, dj, w] of nb) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const q = b * N + a;
        if (region[q] !== id) continue;
        const nd = d + w;
        if (nd < dist[q]) { dist[q] = nd; push(nd, q); }
      }
    }
    return dist;
  }
  /**
   * fills bake (N^2): fills RGBA [gold SDF mm, earliest leaf landing, burnish time, colour flood time];
   * fx RGBA [red SDF mm, seam distance mm (topmost leaf), topmost leaf landing, field id (0 none, 1 blue, 2 red)]
   */
  function bakeFills() {
    const gg = goldGrid(), rg = redGrid();
    const fills = new Float32Array(N * N * 4), fx = new Float32Array(N * N * 4);
    const leafT = new Float32Array(N * N).fill(99), topT = new Float32Array(N * N).fill(99), seam = new Float32Array(N * N).fill(3);
    const burnT = new Float32Array(N * N).fill(99), flood = new Float32Array(N * N).fill(99);
    const goldMask = new Uint8Array(N * N);
    let leafMiss = 0, burnMiss = 0, floodMiss = 0;
    // leaves
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (gg[k] > 0.0004) continue;
      goldMask[k] = gg[k] < 0 ? 1 : 0;
      const x = X(i), z = X(j);
      let e = 99, top = -1, tb = -1;
      for (const q of leaves) {
        const dx = x - q.x, dz = z - q.z, lx = q.c * dx + q.s * dz, lz = -q.s * dx + q.c * dz, h = q.size / 2;
        const m = Math.min(h - Math.abs(lx), h - Math.abs(lz));
        if (m < 0) continue;
        if (q.land < e) e = q.land;
        if (q.land > tb) { tb = q.land; top = m; }
      }
      if (e > 90) { if (gg[k] < -0.0002) leafMiss++; e = W.leafLand[1]; tb = e; top = 0.003; }
      leafT[k] = e; topT[k] = tb; seam[k] = top * 1000;
    }
    // burnish: first passage of the contact disc
    const rc = BU.contact, c2 = rc * rc, rr = Math.ceil(rc / cs) + 1;
    for (const ln of lanes) {
      const n = Math.max(2, Math.ceil(ln.len / (BU.ds * 0.5)));
      for (let q = 0; q <= n; q++) {
        const s = (q / n) * ln.len, { p } = along(ln.pts, ln.c, s), tt = ln.t0 + (s / ln.len) * (ln.t1 - ln.t0);
        const ci = Math.round((p[0] + H) / cs - 0.5), cj = Math.round((p[1] + H) / cs - 0.5);
        for (let j = Math.max(0, cj - rr); j <= Math.min(N - 1, cj + rr); j++) for (let i = Math.max(0, ci - rr); i <= Math.min(N - 1, ci + rr); i++) {
          const k = j * N + i;
          if (gg[k] > 0.0004) continue;
          const dx = X(i) - p[0], dz = X(j) - p[1];
          if (dx * dx + dz * dz <= c2 && tt < burnT[k]) burnT[k] = tt;
        }
      }
    }
    // texels the disc never touched (fillets, sharp corners) take the time of the nearest burnished texel: the polish
    // spreads a little beyond the contact patch (counted in burnMiss)
    for (let k = 0; k < N * N; k++) if (gg[k] < -0.0002 && burnT[k] > 90) burnMiss++;
    {
      const bm0 = new Uint8Array(N * N);
      for (let k = 0; k < N * N; k++) bm0[k] = burnT[k] < 90 ? 1 : 0;
      for (let it = 0; it < 40; it++) {
        let left = 0;
        for (let k = 0; k < N * N; k++) if (gg[k] <= 0.0004 && !bm0[k]) left++;
        if (!left) break;
        const tmp = burnT.slice();
        const m2 = bm0.slice();
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const k = j * N + i;
          if (bm0[k] || gg[k] > 0.0004) continue;
          let best = Infinity;
          if (i > 0 && bm0[k - 1]) best = Math.min(best, tmp[k - 1]);
          if (i < N - 1 && bm0[k + 1]) best = Math.min(best, tmp[k + 1]);
          if (j > 0 && bm0[k - N]) best = Math.min(best, tmp[k - N]);
          if (j < N - 1 && bm0[k + N]) best = Math.min(best, tmp[k + N]);
          if (best < Infinity) { burnT[k] = best + 0.02; m2[k] = 1; }
        }
        bm0.set(m2);
      }
      for (let k = 0; k < N * N; k++) if (gg[k] <= 0.0004 && burnT[k] > 90) burnT[k] = W.burnRub[1];
    }
    // colour fields: 1 blue ground, 2 red counter, 3 red border band
    const region = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = X(i), z = X(j), m = Math.max(Math.abs(x), Math.abs(z));
      if (m >= PI_ && m <= cfg.panel.half + cs) region[k] = 3;
      else if (m < PI_ && gg[k] > -0.0002) region[k] = rg[k] < 0 ? 2 : 1;
    }
    const nearest = (x, z, id) => { let best = -1, bd = Infinity; for (let k = 0; k < N * N; k++) if (region[k] === id) { const i = k % N, j = (k - i) / N, d = (X(i) - x) ** 2 + (X(j) - z) ** 2; if (d < bd) { bd = d; best = k; } } return best; };
    const RFl = R.fork("flood");
    const fields = [
      { id: 1, seeds: [nearest(-PI_ + 0.003, -PI_ + 0.003, 1), nearest(PI_ - 0.004, PI_ - 0.01, 1)], w: W.blue },
      { id: 2, seeds: [nearest(-0.006 * sc, -0.03 * sc, 2)], w: W.red },
      { id: 3, seeds: [nearest(-cfg.panel.half + 0.0012, -cfg.panel.half + 0.0012, 3)], w: [W.red[0] + 0.05, W.red[1]] },
    ];
    // each connected piece of a field floods from its own seed (the first seed list, then the topmost texel of any
    // piece the seeds cannot reach — e.g. the red below the crossbar), normalised by that piece's own extent
    for (const f of fields) {
      const done = new Uint8Array(N * N);
      let seeds = f.seeds.filter((q) => q >= 0), pass = 0;
      while (seeds.length && pass < 12) {
        const d = geodesic(region, f.id, seeds);
        let dmax = 0;
        for (let k = 0; k < N * N; k++) if (!done[k] && region[k] === f.id && d[k] < Infinity && d[k] > dmax) dmax = d[k];
        const so = RFl.range(0, 50), t0 = f.w[0] + (pass ? 0.12 : 0);
        for (let k = 0; k < N * N; k++) {
          if (done[k] || region[k] !== f.id || d[k] === Infinity) continue;
          const i = k % N, j = (k - i) / N;
          const wob = 0.1 * (valueNoise2(X(i) * 160 + so, X(j) * 160, 61) - 0.5);
          flood[k] = t0 + (f.w[1] - t0 - 0.08) * clamp(d[k] / (dmax || 1) + wob, 0, 1.05);
          done[k] = 1;
        }
        seeds = [];
        for (let k = 0; k < N * N; k++) if (region[k] === f.id && !done[k]) { seeds = [k]; break; }
        pass++;
      }
      for (let k = 0; k < N * N; k++) if (region[k] === f.id && !done[k]) { floodMiss++; flood[k] = f.w[1]; }
    }
    const fieldMask = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) fieldMask[k] = region[k] ? 1 : 0;
    dilate(flood, fieldMask, 5);
    const lm = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) lm[k] = leafT[k] < 90 ? 1 : 0;
    dilate(leafT, lm, 4); dilate(topT, lm.slice(), 4);
    const bm = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) bm[k] = burnT[k] < 90 ? 1 : 0;
    dilate(burnT, bm, 4);
    for (let k = 0; k < N * N; k++) {
      fills[k * 4] = gg[k] * 1000; fills[k * 4 + 1] = leafT[k]; fills[k * 4 + 2] = burnT[k]; fills[k * 4 + 3] = flood[k];
      fx[k * 4] = rg[k] * 1000; fx[k * 4 + 1] = seam[k]; fx[k * 4 + 2] = topT[k]; fx[k * 4 + 3] = region[k] === 1 ? 1 : region[k] ? 2 : 0;
    }
    return { fills, fx, n: N, leafMiss, burnMiss, floodMiss };
  }

  // ---------------- sound events (every cue from the same tables)
  function events() {
    const ev = [];
    ev.push({ kind: "rule", t: RU.vT0, dur: RU.vDur, n: 4 });
    ruleLines.forEach((l, k) => { if (k % 3 === 0 && l.t0 < 1.4) ev.push({ kind: "ruleTick", t: l.t0, k }); });
    for (const o of outline()) ev.push({ kind: "ink", t: o.t0, dur: o.t1 - o.t0, part: o.kind, pan: clamp(o.pts[0][0] * 8, -0.6, 0.6) });
    for (const r of rows) ev.push({ kind: "write", t: r.t0, dur: r.t1 - r.t0, row: r.k, pan: clamp(((r.x0 + r.x1) / 2) * 3, -0.5, 0.5) });
    ev.push({ kind: "swell", t: W.swell[0], dur: W.swell[1] - W.swell[0] });
    leaves.forEach((q, i) => { ev.push({ kind: "flutter", t: q.start, dur: q.dur, i, pan: clamp(q.x * 10, -0.6, 0.6) }); ev.push({ kind: "land", t: q.land, i, pan: clamp(q.x * 10, -0.6, 0.6) }); });
    ev.push({ kind: "toolIn", t: W.burnEnter[0], dur: W.burnEnter[1] - W.burnEnter[0] });
    lanes.forEach((ln, i) => {
      ev.push({ kind: "rub", t: ln.t0, dur: ln.t1 - ln.t0, i, pan: clamp(ln.pts[0][0] * 10, -0.6, 0.6) });
      if (i) ev.push({ kind: "hop", t: lanes[i - 1].t1, dur: ln.t0 - lanes[i - 1].t1 });
    });
    ev.push({ kind: "shine", t: lanes[0].t0 + 0.25 });
    ev.push({ kind: "toolOut", t: W.burnExit[0], dur: W.burnExit[1] - W.burnExit[0] });
    ev.push({ kind: "flood", t: W.blue[0], dur: W.blue[1] - W.blue[0], color: "blue" });
    ev.push({ kind: "flood", t: W.red[0], dur: W.red[1] - W.red[0], color: "red" });
    ev.push({ kind: "fili", t: W.filiLine[0], dur: W.filiLine[1] - W.filiLine[0] });
    for (let t = W.filiDots[0]; t < W.filiDots[1]; t += 0.13) ev.push({ kind: "dot", t, n: Math.round((t - W.filiDots[0]) / 0.13) });
    for (const v of vines) {
      ev.push({ kind: "vine", t: v.t0, dur: v.t1 - v.t0, id: v.id, pan: clamp(v.pts[v.pts.length - 1][0] * 4, -0.6, 0.6) });
      v.leaves.forEach((l, i) => { if (i % 2 === 0) ev.push({ kind: "pop", t: l.t, i }); });
    }
    return ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  }

  /** short fingerprint of every decision that both picture (Chrome) and sound (Node) depend on */
  function fingerprint() {
    const r6 = (v) => Math.round(v * 1e6);
    const parts_ = [
      leaves.length, ...leaves.flatMap((q) => [r6(q.x), r6(q.z), r6(q.land), r6(q.start)]),
      ...lanes.flatMap((l) => [r6(l.len), r6(l.t0), r6(l.t1)]),
      ...outline().flatMap((o) => [o.pts.length, r6(o.len), r6(o.t0), r6(o.t1)]),
      ...rows.flatMap((r) => [r6(r.t0), r6(r.t1)]),
    ];
    return hashString(parts_.join(",")).toString(16).padStart(8, "0");
  }

  return {
    cfg, parts, goldSDF, redSDF, goldGrid, redGrid, gAt, bedHeight,
    ruleLines, vLines, rows, outline, leaves, leafAt, lanes, burnisherAt, filigree, vines, grown,
    bakeLines, bakeFills, events, fingerprint,
    burnEnd: lanes[lanes.length - 1].t1,
  };
}

/** page cockle (m above the page's nominal top): flat over the art, gentle waves elsewhere, lifted corners */
export function cockle(x, z, page) {
  const m = smoothstep(0.074, 0.118, Math.max(Math.abs(x), Math.abs(z)));
  const w = 0.5 + 0.3 * Math.sin(x * 23 + 1.3) * Math.sin(z * 17 + 0.4) + 0.2 * Math.sin(x * 41 - z * 29 + 2.1);
  const de = Math.min(x - page.left, page.left + page.w - x, z - page.top, page.top + page.h - z);
  const lift = 0.0015 * (1 - smoothstep(0, 0.035, de)) ** 2;
  return m * 0.0014 * w + lift;
}
