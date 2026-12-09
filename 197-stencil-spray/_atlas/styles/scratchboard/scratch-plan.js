// styles/scratchboard/scratch-plan.js — the scratchboard PLANNER (pure, Node-safe: no THREE, no window, no DOM).
// Imported by style.js (picture) and by the demo's scene.config.js (SCORE, camera), so every groove, the blade, every
// dust curl and every sound cue come from one stroke table.
//
// Coordinates. BOARD space (bx, by): metres on the board top, origin at the board centre, by toward the FAR edge.
// WORLD: x = bx, z = -by, the inked top at y = top (style.js). The picture is drawn as seen from the near edge.
//
// What it plans (closed forms and one-off tables, never stepped per frame):
//  * makeDesign(): an original owl on a branch, as hand-placed knot curves (Catmull-Rom, polynomial only):
//    silhouette, crown + ear tufts, facial disc, eye rings, beak, folded-wing lines, toes, tail, branch and two
//    leafy sprigs. Every knot is literal; no trig is used anywhere a decision depends on it.
//  * strokes: {kind, group, pts (board xy), cum, len, hw (half width, m), t0, t1}. Order: (1) one long contour in
//    beat 1, (2) the other contours, speed ramping up, (3) feather hatching by region (breast scallop rows,
//    boustrophedon; wing quills; cheek ruff; ear tufts; tail), speed ramping up, (4) tone: cross-hatching on the
//    lit (left) side with a set line pitch per region, facial-disc rays (dense on the lit disc, sparse on the
//    shaded one), eye stipple, (5) highlights: bark and leaf veins. Hatching keeps a clear margin from every
//    contour (a distance grid over the contour polylines).
//  * toolAt(t): blade tip pose (approach / cutting / hopping / dipping for a stipple dot / exit).
//  * flakeAt(k, t): tiny curls of black coating thrown to the groove edge as the tip passes (closed-form puff).
//  * events(): one cue per stroke / dot / touch-down / lift-off / final note, for the SCORE.
import { clamp, lerp, smoothstep, ease, hashString, rng } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

const len2 = (x, y) => Math.sqrt(x * x + y * y);

// ---------------------------------------------------------------- polyline helpers (arithmetic only)
export function arcTable(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}
/** point + unit tangent at arc length s */
export function sampleAt(pts, cum, s) {
  const L = cum[cum.length - 1];
  if (pts.length === 1) return { p: [pts[0][0], pts[0][1]], t: [1, 0] };
  s = clamp(s, 0, L);
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo] || 1, u = (s - cum[lo]) / seg;
  const a = pts[lo], b = pts[hi];
  const tx = b[0] - a[0], ty = b[1] - a[1], tl = len2(tx, ty) || 1;
  return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u)], t: [tx / tl, ty / tl] };
}
function resample(pts, ds) {
  const cum = arcTable(pts), L = cum[cum.length - 1];
  const n = Math.max(1, Math.round(L / ds));
  const out = [];
  for (let k = 0; k <= n; k++) out.push(sampleAt(pts, cum, (k / n) * L).p);
  return out;
}
/** Catmull-Rom through knots (open), `per` samples per span */
function catmull(pts, per = 10) {
  const out = [];
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
const DS = 0.0007; // resample spacing of every stroke polyline (m)
const curve = (knots) => resample(catmull(knots, 12), DS);
const mirrorX = (pts) => pts.map(([x, y]) => [-x, y]);
const rev = (pts) => pts.slice().reverse();
const shift = (pts, [ox, oy]) => pts.map(([x, y]) => [x + ox, y + oy]);
function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(px, py, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
  const h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-18), 0, 1);
  return len2(wx - ex * h, wy - ey * h);
}
/** distance grid over polylines: dist(x, y) = distance to the nearest polyline (capped at `cap`) */
function distGrid(polys, cell = 0.004, cap = 0.012) {
  const segs = [];
  for (const pl of polys) for (let i = 0; i + 1 < pl.length; i++) segs.push([pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1]]);
  if (polys.some((pl) => pl.length === 1)) for (const pl of polys) if (pl.length === 1) segs.push([pl[0][0], pl[0][1], pl[0][0], pl[0][1]]);
  const grid = new Map();
  const key = (i, j) => i * 100003 + j;
  segs.forEach((s, k) => {
    const i0 = Math.floor((Math.min(s[0], s[2]) - cap) / cell), i1 = Math.floor((Math.max(s[0], s[2]) + cap) / cell);
    const j0 = Math.floor((Math.min(s[1], s[3]) - cap) / cell), j1 = Math.floor((Math.max(s[1], s[3]) + cap) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const kk = key(i, j);
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(k);
    }
  });
  return (x, y) => {
    const list = grid.get(key(Math.floor(x / cell), Math.floor(y / cell)));
    let d = cap;
    if (list) for (const k of list) { const s = segs[k]; d = Math.min(d, segDist(x, y, s[0], s[1], s[2], s[3])); }
    return d;
  };
}
/** split a sampled polyline into runs where keep(p) holds; drop runs shorter than minLen */
function clipRuns(pts, keep, minLen) {
  const out = [];
  let run = [];
  const flush = () => { if (run.length > 1 && arcTable(run).at(-1) >= minLen) out.push(run); run = []; };
  for (const p of pts) { if (keep(p[0], p[1])) run.push(p); else flush(); }
  flush();
  return out;
}
/** chop a polyline into pieces of at most maxLen (equal parts) */
function chop(pts, maxLen) {
  const cum = arcTable(pts), L = cum.at(-1);
  const n = Math.max(1, Math.ceil(L / maxLen));
  if (n === 1) return [pts];
  const out = [];
  for (let q = 0; q < n; q++) {
    const s0 = (q / n) * L, s1 = ((q + 1) / n) * L, m = Math.max(2, Math.round((s1 - s0) / DS));
    const pl = [];
    for (let k = 0; k <= m; k++) pl.push(sampleAt(pts, cum, lerp(s0, s1, k / m)).p);
    out.push(pl);
  }
  return out;
}
/** rotate a unit vector by a literal (c, s) pair (no trig) */
const rot = ([x, y], c, s) => [x * c - y * s, x * s + y * c];

// ---------------------------------------------------------------- the design (owl space, metres; + offset = board)
export const DESIGN_DEFAULTS = {
  offset: [0, 0.004],
  // left silhouette: ear-tuft tip -> head -> body -> foot (the right side is its mirror)
  sil: [[-0.047, 0.098], [-0.052, 0.083], [-0.0585, 0.066], [-0.0605, 0.048], [-0.057, 0.031], [-0.0585, 0.012], [-0.060, -0.010], [-0.0575, -0.031], [-0.050, -0.048], [-0.037, -0.0585]],
  crown: [[-0.047, 0.098], [-0.037, 0.084], [-0.025, 0.0785], [-0.012, 0.0760], [0, 0.0755], [0.012, 0.0760], [0.025, 0.0785], [0.037, 0.084], [0.047, 0.098]],
  // left half of the facial disc: brow notch -> round the eye -> beside the beak
  disc: [[-0.001, 0.0665], [-0.010, 0.0705], [-0.022, 0.0715], [-0.034, 0.068], [-0.0425, 0.060], [-0.0455, 0.049], [-0.043, 0.037], [-0.035, 0.0285], [-0.022, 0.0255], [-0.010, 0.0275], [-0.0035, 0.0335]],
  eye: { c: [-0.022, 0.052], ring: 0.0108, dotR: 0.0068, dots: 11, catchOff: [-0.0019, 0.0019], catchR: 0.0015, dotHw: 0.0013 },
  beak: [[-0.0052, 0.043], [-0.0016, 0.0335], [0, 0.029], [0.0016, 0.0335], [0.0052, 0.043]],
  wing: [[-0.0545, 0.030], [-0.049, 0.018], [-0.044, 0.002], [-0.040, -0.016], [-0.037, -0.032], [-0.0335, -0.046], [-0.0285, -0.056], [-0.023, -0.0625]],
  tail: [[-0.0135, -0.0795], [-0.0125, -0.093], [-0.008, -0.1025], [0, -0.1065], [0.008, -0.1025], [0.0125, -0.093], [0.0135, -0.0795]],
  feet: [-0.0145, 0.0145], toes: [-0.0049, 0, 0.0049],
  branch: { x0: -0.214, x1: 0.226, y0: -0.0605, slope: -0.006, bow: 0.002, th0: 0.0185, th1: 0.0105, endRx: 0.0045 },
  sprigs: [
    { from: -0.140, tip: [-0.186, 0.006], bend: 0.006, leaves: [{ at: 1, dir: [-0.28, 0.96], len: 0.040, w: 0.016 }, { at: 0.48, dir: [-0.97, 0.24], len: 0.034, w: 0.014 }] },
    { from: 0.146, tip: [0.188, 0.0], bend: -0.006, leaves: [{ at: 1, dir: [0.33, 0.944], len: 0.040, w: 0.016 }, { at: 0.48, dir: [0.985, 0.17], len: 0.034, w: 0.014 }] },
  ],
};

/** line widths (half widths, m) and hatching layout; widths keep >= 3 px at 640 px wide in the final wide shot */
export const LINE_DEFAULTS = {
  hw: { contour: 0.0014, feather: 0.0011, cross: 0.0011, ray: 0.0011, dot: 0.0013, catch: 0.0015, bark: 0.0011, vein: 0.0010 },
  gap: 0.001, // clear black between a hatch line and any contour (>= 4 px at 1080p in the final wide)
  // scallop = a circular arc (radius r, half-angle with tan(half/2) = u literal): no tight bend for the groove ribbon
  scallop: { r: 0.003, u: 0.6009, lift: 0.0008, pitch: 0.0088, row: 0.0047, top: 0.0215, bottom: -0.051 },
  quill: { offsets: [0.0036, 0.0080, 0.0124, 0.0168, 0.0212], maxLen: 0.06 },
  ruff: { step: 0.0044, len: 0.0085, minLen: 0.003 },
  tailFeathers: [-0.0062, 0, 0.0062],
  // tone by line density (the lit side is the LEFT, toward the lamp): cross-hatch pitch per region
  cross: {
    dir: [0.6428, -0.7660], // -50 deg, literal
    maxLen: 0.03,
    regions: [
      { id: "wingL", pitch: 0.0042, note: "left wing: quills + cross lines every 4.2 mm (lightest)" },
      { id: "breastL", pitch: 0.0063, xMax: -0.013, note: "left breast: scallops + cross lines every 6.3 mm" },
      { id: "breastC", pitch: 0.0126, xMax: 0.004, note: "centre breast: scallops + cross lines every 12.6 mm" },
    ],
  },
  // facial-disc rays from r0 outward; step = literal rotation (cos, sin) — 15 deg on the lit disc, 30 deg on the shaded one
  rays: { r0: 0.0143, rMax: 0.03, inward: 0.55, lit: [0.9659258262890683, 0.25881904510252074, 24], shade: [0.8660254037844387, 0.5, 12], minLen: 0.003 },
  // eye stipple: dots on a ring; literal rotation for 360/11 deg
  dotStep: [0.8412535328311812, 0.5406408174555976],
  bark: { rows: [0.32, 0.66], pieces: 0.055, wobble: 0.0006 },
};

function branchFns(B) {
  const ytop = (x) => B.y0 + B.slope * (x / 0.22) + B.bow * (1 - (x / 0.22) * (x / 0.22));
  const th = (x) => lerp(B.th0, B.th1, (x - B.x0) / (B.x1 - B.x0));
  return { ytop, th, ybot: (x) => ytop(x) - th(x) };
}

/**
 * makeDesign(o) -> { contours: [{ id, pts }...] in carving order (board space), regions, eyes, cfg }
 */
export function makeDesign(o = {}) {
  const D = { ...DESIGN_DEFAULTS, ...o };
  const off = D.offset;
  const B = branchFns(D.branch);
  const S = (pts) => shift(pts, off);
  const silL = curve(D.sil), silR = mirrorX(silL);
  const crown = curve(D.crown);
  const discL = curve(D.disc), discR = mirrorX(discL);
  const beak = curve(D.beak);
  const wingL = curve(D.wing), wingR = mirrorX(wingL);
  const tail = curve(D.tail);
  // eye rings: closed circles from literal 30-degree knots (Catmull-Rom through 12 points + closure)
  const C30 = [[1, 0], [0.8660254037844387, 0.5], [0.5, 0.8660254037844387], [0, 1], [-0.5, 0.8660254037844387], [-0.8660254037844387, 0.5], [-1, 0], [-0.8660254037844387, -0.5], [-0.5, -0.8660254037844387], [0, -1], [0.5, -0.8660254037844387], [0.8660254037844387, -0.5]];
  const ring = (c, r, startK) => {
    const k = [];
    for (let q = -1; q <= 13; q++) { const u = C30[(((startK - q) % 12) + 12) % 12]; k.push([c[0] + r * u[0], c[1] + r * u[1]]); }
    const pts = curve(k);
    // trim the lead-in/lead-out spans (first and last 12-sample spans of the catmull) -> exactly one turn
    const cum = arcTable(pts), L = cum.at(-1), span = L / 14;
    return resample(pts.filter((_, i) => cum[i] >= span - 1e-9 && cum[i] <= L - span + 1e-9), DS);
  };
  const E = D.eye;
  const eyeCL = E.c, eyeCR = [-E.c[0], E.c[1]];
  const eyeL = ring(eyeCL, E.ring, 3), eyeR = ring(eyeCR, E.ring, 3);
  // toes: short hooks over the branch top
  const toes = [];
  for (const fx of D.feet) for (const dx of D.toes) {
    const x = fx + dx, s = fx < 0 ? -1 : 1;
    const yt = B.ytop(x) - off[1];
    toes.push(curve([[x, yt + 0.0026], [x + s * 0.0006, yt - 0.0012], [x + s * 0.0019, yt - 0.0050]]));
  }
  // branch (board space directly: it is not shifted with the owl)
  const BR = D.branch;
  const line = (f, xa, xb) => { const n = Math.max(2, Math.round(Math.abs(xb - xa) / DS)); const p = []; for (let k = 0; k <= n; k++) { const x = lerp(xa, xb, k / n); p.push([x, f(x)]); } return p; };
  const topL = line(B.ytop, -0.044, BR.x0);
  const topR = line(B.ytop, BR.x1, 0.044);
  const botA = line(B.ybot, BR.x0, -0.06), botB = line(B.ybot, -0.06, 0.09), botC = line(B.ybot, 0.09, BR.x1);
  const yl = B.ytop(BR.x0), yb = B.ybot(BR.x0), ym = (yl + yb) / 2, ry = (yl - yb) / 2;
  const endL = curve([[BR.x0, yl], [BR.x0 - BR.endRx * 0.92, ym + ry * 0.6], [BR.x0 - BR.endRx, ym], [BR.x0 - BR.endRx * 0.92, ym - ry * 0.6], [BR.x0, yb], [BR.x0 + BR.endRx * 0.92, ym - ry * 0.6], [BR.x0 + BR.endRx, ym], [BR.x0 + BR.endRx * 0.92, ym + ry * 0.6], [BR.x0, yl]]);
  const yr = B.ytop(BR.x1), yrb = B.ybot(BR.x1), rr = (yr - yrb) / 2, yrm = (yr + yrb) / 2;
  const endR = curve([[BR.x1, yrb], [BR.x1 + rr * 0.7071, yrm - rr * 0.7071], [BR.x1 + rr * 1.05, yrm], [BR.x1 + rr * 0.7071, yrm + rr * 0.7071], [BR.x1, yr]]);
  // sprigs: a curved stem from the branch top + almond leaves (two side strokes each)
  const sprigs = D.sprigs.map((sp) => {
    const b0 = [sp.from, B.ytop(sp.from) - 0.0004];
    const mid = [(b0[0] + sp.tip[0]) / 2, (b0[1] + sp.tip[1]) / 2];
    const dx = sp.tip[0] - b0[0], dy = sp.tip[1] - b0[1], dl = len2(dx, dy);
    const stem = curve([b0, [mid[0] - (dy / dl) * sp.bend, mid[1] + (dx / dl) * sp.bend], sp.tip]);
    const sc = arcTable(stem);
    const leaves = sp.leaves.map((lf) => {
      const base = sampleAt(stem, sc, lf.at * sc.at(-1)).p;
      const dl2 = len2(lf.dir[0], lf.dir[1]), d = [lf.dir[0] / dl2, lf.dir[1] / dl2], n = [-d[1], d[0]];
      const side = (sg) => { const p = []; for (let k = 0; k <= 10; k++) { const s = k / 10, h = 2 * lf.w * s * (1 - s); p.push([base[0] + d[0] * s * lf.len + sg * n[0] * h, base[1] + d[1] * s * lf.len + sg * n[1] * h]); } return curve(p); };
      const vein = []; for (let k = 0; k <= 8; k++) { const s = k / 8; vein.push([base[0] + d[0] * s * lf.len, base[1] + d[1] * s * lf.len]); }
      return { a: side(1), b: rev(side(-1)), vein: resample(vein, DS), base, d, len: lf.len, w: lf.w };
    });
    return { stem, leaves };
  });

  // ---- contours in carving order (beat 1 = the first; the rest = beat 2)
  const C = [];
  const add = (id, pts) => C.push({ id, pts });
  add("silL", S(silL));
  toes.slice(0, 3).forEach((p, i) => add(`toeL${i}`, S(p)));
  add("tail", S(tail));
  toes.slice(3).reverse().forEach((p, i) => add(`toeR${i}`, S(p)));
  add("silR", S(rev(silR)));
  add("crown", S(rev(crown)));
  add("discL", S(discL));
  add("eyeL", S(eyeL));
  const bc = arcTable(beak), tipK = beak.reduce((m, p, i) => (p[1] < beak[m][1] ? i : m), 0);
  void bc;
  add("beakL", S(beak.slice(0, tipK + 1)));
  add("beakR", S(beak.slice(tipK)));
  add("eyeR", S(eyeR));
  add("discR", S(rev(discR)));
  add("wingR", S(wingR));
  add("wingL", S(rev(wingL)));
  add("branchTopL", topL);
  add("stemL", sprigs[0].stem);
  sprigs[0].leaves.forEach((lf, i) => { add(`leafL${i}a`, lf.a); add(`leafL${i}b`, lf.b); });
  add("branchEndL", endL);
  add("branchBotA", botA); add("branchBotB", botB); add("branchBotC", botC);
  add("branchEndR", endR);
  add("stemR", sprigs[1].stem);
  sprigs[1].leaves.forEach((lf, i) => { add(`leafR${i}a`, lf.a); add(`leafR${i}b`, lf.b); });
  add("branchTopR", topR);

  // ---- regions (board space polygons)
  // breast: down the left wing line, up the right one, then along the lower facial disc (right outer -> beak -> left outer)
  const discBotL = S(curve(D.disc.slice(6))); // left: outer -> beak
  const discBotR = mirrorX(discBotL); // right: outer -> beak
  const breast = [...S(wingL), ...S(rev(wingR)), ...discBotR, ...rev(discBotL)];
  const silLlow = S(silL).filter((p) => p[1] <= 0.031 + off[1]);
  const wingRegL = [...silLlow, ...S(rev(wingL))];
  const wingRegR = wingRegL.map(([x, y]) => [-x, y]);
  // whole owl outline: left foot -> left tuft -> crown -> right tuft -> right foot
  const head = [...S(rev(silL)), ...S(crown).slice(1), ...S(silR).slice(1)];
  const discPolyL = [...S(discL), [off[0] - 0.0015, 0.0335 + off[1]], [off[0] - 0.0015, 0.0665 + off[1]]];
  const discPolyR = discPolyL.map(([x, y]) => [-x, y]);
  const tailPoly = [...S(tail), [0.0135 + off[0], B.ybot(0.0135)], [-0.0135 + off[0], B.ybot(-0.0135)]];
  const branchPoly = [...line(B.ytop, BR.x0, BR.x1), ...line(B.ybot, BR.x1, BR.x0)];
  return {
    contours: C, cfg: D, branch: B, sprigs,
    regions: { breast, wingL: wingRegL, wingR: wingRegR, head, discL: discPolyL, discR: discPolyR, tail: tailPoly, branch: branchPoly },
    eyes: [{ c: [eyeCL[0] + off[0], eyeCL[1] + off[1]], side: -1 }, { c: [eyeCR[0] + off[0], eyeCR[1] + off[1]], side: 1 }],
    owlBox: { min: [-0.061 + off[0], -0.1065 + off[1]], max: [0.061 + off[0], 0.098 + off[1]] },
    designBox: { min: [BR.x0 - BR.endRx, -0.1065 + off[1]], max: [BR.x1 + 0.006, 0.098 + off[1]] },
  };
}

// ---------------------------------------------------------------- the plan
export const PLAN_DEFAULTS = {
  board: { w: 0.56, h: 0.42 },
  windows: {
    approach: [0, 0.3],
    first: [0.3, 2.8], // beat 1: one long contour at hand speed
    contour: [2.96, 5.76], // beat 2: the other contours (speed ramps up)
    feather: [5.82, 8.84], // beat 3: feather hatching (speed ramps up)
    cross: [8.88, 9.92], // beat 4: cross-hatching on the lit side
    rays: [9.96, 10.8], // beat 4: facial-disc rays
    stipple: [10.86, 11.8], // beat 4: eye stipple
    highlight: [11.92, 12.62], // beat 5: bark and leaf veins
    exit: [12.62, 13.2],
  },
  ramp: { contour: { from: 1, to: 16, over: 10, hold: 7 }, feather: { from: 0.35, to: 3.2, over: 60, hold: 0 } },
  gapFrac: { first: 0, contour: 0.22, feather: 0.2, cross: 0.22, rays: 0.25, stipple: 0.55, highlight: 0.2 },
  dotDwell: 0.018, // seconds the blade rests on a stipple dot
  flake: { life: 1.7, fade: 0.35, flight: 0.2, per: 0.0045, max: 14, r: [0.00045, 0.0008], contourScale: 1.35, push: [0.0, 0.0012], hop: [0.0012, 0.003], endFade: [11.9, 12.4] },
  design: {},
  lines: {},
};

/**
 * createScratchPlan(cfg) -> plan
 *   plan.strokes: [{ i, kind, group, id, pts, cum, len, hw, t0, t1 }]   (board space; kind: contour|feather|cross|ray|dot|catch|bark|vein)
 *   plan.toolAt(t), plan.flakes, plan.flakeAt(k, t), plan.events(), plan.density, plan.fingerprint()
 */
export function createScratchPlan(cfg = {}) {
  const C = { ...PLAN_DEFAULTS, ...cfg };
  for (const k of ["board", "windows", "ramp", "gapFrac", "flake"]) C[k] = { ...PLAN_DEFAULTS[k], ...(cfg[k] ?? {}) };
  const LN = { ...LINE_DEFAULTS, ...(cfg.lines ?? {}) };
  const design = makeDesign(cfg.design ?? {});
  const R = design.regions;
  const HW = LN.hw;
  const strokes = [];
  const mk = (kind, group, id, pts, hw) => strokes.push({ kind, group, id, pts, hw });

  // ---- 1-2: contours
  design.contours.forEach((c, i) => mk("contour", i === 0 ? "first" : "contour", c.id, c.pts, HW.contour));
  const dContour = distGrid(design.contours.map((c) => c.pts));
  const clearOf = (hw) => HW.contour + hw + LN.gap; // centre-line distance a hatch line keeps from every contour

  // ---- 3: feathers
  // (a) breast scallops: rows top -> bottom, alternating direction; each scallop a shallow U (one stroke)
  const SC = LN.scallop, mF = clearOf(HW.feather);
  const inBreast = (x, y) => pointInPoly(x, y, R.breast) && dContour(x, y) >= mF;
  const off = design.cfg.offset;
  let row = 0;
  const feathers = [];
  for (let cy = SC.top + off[1]; cy >= SC.bottom + off[1] - 1e-9; cy -= SC.row, row++) {
    const stag = row % 2 ? SC.pitch / 2 : 0;
    const list = [];
    for (let k = -8; k <= 8; k++) {
      const cx = off[0] + k * SC.pitch + stag;
      const P = [];
      // rational circle: sin = 2v/(1+v^2), cos = (1-v^2)/(1+v^2), v in [-u, u]; ends at cy + lift, bottom at cy + lift - depth
      const cm = (1 - SC.u * SC.u) / (1 + SC.u * SC.u);
      for (let q = 0; q <= 10; q++) { const v = SC.u * (2 * q / 10 - 1), den = 1 + v * v; P.push([cx + SC.r * (2 * v) / den, cy + SC.lift - SC.r * ((1 - v * v) / den - cm)]); }
      if (!P.every((p) => inBreast(p[0], p[1]))) continue;
      list.push(resample(P, DS));
    }
    if (row % 2) list.reverse().forEach((p) => feathers.push({ g: "breast", pts: rev(p) }));
    else list.forEach((p) => feathers.push({ g: "breast", pts: p }));
  }
  // (b) wing quills: the outer silhouette offset inward, clipped to the wing with a clear margin
  const silL = design.contours[0].pts; // tuft -> foot (left)
  const quills = (side) => {
    const reg = side < 0 ? R.wingL : R.wingR;
    const src = side < 0 ? silL : silL.map(([x, y]) => [-x, y]);
    const out = [];
    for (const o of LN.quill.offsets) {
      const pts = [];
      for (let i = 1; i + 1 < src.length; i++) {
        const tx = src[i + 1][0] - src[i - 1][0], ty = src[i + 1][1] - src[i - 1][1], tl = len2(tx, ty) || 1;
        // inward normal: toward the body centre line
        let nx = -ty / tl, ny = tx / tl;
        if (nx * -side < 0) { nx = -nx; ny = -ny; }
        pts.push([src[i][0] + nx * o, src[i][1] + ny * o]);
      }
      const runs = clipRuns(resample(pts, DS), (x, y) => pointInPoly(x, y, reg) && dContour(x, y) >= mF, 0.006);
      for (const r of runs) for (const c of chop(r, LN.quill.maxLen)) out.push({ g: side < 0 ? "wingL" : "wingR", pts: c });
    }
    return out;
  };
  // (c) cheek ruff: short strokes outward from the facial disc, kept clear of every contour
  const ruff = (side) => {
    const disc = side < 0 ? design.contours.find((c) => c.id === "discL").pts : rev(design.contours.find((c) => c.id === "discR").pts);
    const eye = design.eyes[side < 0 ? 0 : 1].c;
    const cum = arcTable(disc), L = cum.at(-1), out = [];
    for (let s = LN.ruff.step * 0.5; s < L; s += LN.ruff.step) {
      const p = sampleAt(disc, cum, s).p;
      let nx = p[0] - eye[0], ny = p[1] - eye[1];
      const nl = len2(nx, ny) || 1; nx /= nl; ny /= nl;
      const pts = [];
      for (let r = 0; r <= LN.ruff.len + 0.008; r += DS) pts.push([p[0] + nx * r, p[1] + ny * r]);
      const runs = clipRuns(pts, (x, y) => pointInPoly(x, y, R.head) && !pointInPoly(x, y, R.breast) && !pointInPoly(x, y, R.wingL) && !pointInPoly(x, y, R.wingR)
        && !pointInPoly(x, y, R.discL) && !pointInPoly(x, y, R.discR) && dContour(x, y) >= mF, LN.ruff.minLen);
      if (runs.length) { const r0 = runs[0]; const c = arcTable(r0); out.push({ g: side < 0 ? "ruffL" : "ruffR", pts: c.at(-1) > LN.ruff.len ? resample(r0.slice(0, Math.max(2, Math.round(LN.ruff.len / DS) + 1)), DS) : r0 }); }
    }
    return out;
  };
  // (d) ear tufts: one quill down the middle of each tuft
  const tufts = [-1, 1].map((sg) => {
    const pts = [];
    for (let k = 0; k <= 40; k++) { const u = k / 40; pts.push([sg * lerp(0.0445, 0.0465, u) + off[0], lerp(0.0790, 0.0935, u) + off[1]]); }
    const runs = clipRuns(pts, (x, y) => dContour(x, y) >= mF, 0.003);
    return runs.length ? { g: "tuft", pts: runs[0] } : null;
  }).filter(Boolean);
  // (e) tail feathers
  const tailF = [];
  for (const x of LN.tailFeathers) {
    const pts = [];
    for (let k = 0; k <= 40; k++) pts.push([x + off[0], lerp(-0.074, -0.106, k / 40) + off[1]]);
    for (const r of clipRuns(pts, (px, py) => pointInPoly(px, py, R.tail) && dContour(px, py) >= mF, 0.004)) tailF.push({ g: "tail", pts: r });
  }
  for (const f of [...feathers, ...quills(-1), ...quills(1), ...ruff(-1), ...ruff(1), ...tufts, ...tailF]) mk("feather", "feather", f.g, f.pts, HW.feather);

  // ---- 4a: cross-hatching on the lit side, a set pitch per region
  const XD = LN.cross.dir, XN = [-XD[1], XD[0]], mX = clearOf(HW.cross);
  const featherSet = strokes.filter((s) => s.kind === "feather");
  const density = [];
  for (const reg of LN.cross.regions) {
    const inReg = reg.id === "wingL"
      ? (x, y) => pointInPoly(x, y, R.wingL)
      : (x, y) => pointInPoly(x, y, R.breast) && y >= SC.bottom + off[1] - 0.002 && x <= reg.xMax + off[0] && (reg.id !== "breastC" || x > LN.cross.regions[1].xMax + off[0]);
    let n = 0, total = 0;
    for (let k = -40; k <= 40; k++) {
      const c = k * reg.pitch + (reg.id === "breastC" ? reg.pitch / 2 : 0);
      const pts = [];
      for (let s = -0.12; s <= 0.12; s += DS) pts.push([off[0] + XN[0] * c + XD[0] * s, off[1] - 0.015 + XN[1] * c + XD[1] * s]);
      for (const r of clipRuns(pts, (x, y) => inReg(x, y) && dContour(x, y) >= mX, 0.004)) for (const piece of chop(r, LN.cross.maxLen)) { mk("cross", "cross", reg.id, piece, HW.cross); n++; total += arcTable(piece).at(-1); }
    }
    density.push({ id: reg.id, pitch: reg.pitch, lines: n, length: +total.toFixed(4), coverage: +((2 * HW.cross) / reg.pitch).toFixed(3), note: reg.note });
  }
  void featherSet;
  // ---- 4b: facial-disc rays (dense on the lit LEFT disc, sparse on the right)
  const mR = clearOf(HW.ray);
  for (const side of [-1, 1]) {
    const e = design.eyes[side < 0 ? 0 : 1].c;
    const poly = side < 0 ? R.discL : R.discR;
    const [c, s, n] = side < 0 ? LN.rays.lit : LN.rays.shade;
    let v = side < 0 ? [-1, 0] : [1, 0];
    const list = [];
    for (let j = 0; j < n; j++) {
      const pts = [];
      for (let r = LN.rays.r0; r <= LN.rays.rMax; r += DS) pts.push([e[0] + v[0] * r, e[1] + v[1] * r]);
      const runs = v[0] * -side > LN.rays.inward ? [] : clipRuns(pts, (x, y) => pointInPoly(x, y, poly) && dContour(x, y) >= mR, LN.rays.minLen);
      if (runs.length) list.push(runs[0]);
      v = side < 0 ? rot(v, c, -s) : rot(v, c, s); // left disc clockwise from 9 o'clock, right disc counter-clockwise
    }
    list.forEach((p) => mk("ray", "rays", side < 0 ? "raysL" : "raysR", p, HW.ray));
  }
  // ---- 4c: eye stipple (a ring of dots, seeded jitter) + a catchlight toward the lamp
  const E = design.cfg.eye, [dc, ds] = LN.dotStep;
  design.eyes.forEach((eye, ei) => {
    const r = rng(1980 + ei * 17);
    let v = [0, 1];
    for (let j = 0; j < E.dots; j++) {
      const rr = E.dotR + r.range(-0.00022, 0.00022), tj = r.range(-0.0002, 0.0002);
      const p = [eye.c[0] + v[0] * rr - v[1] * tj, eye.c[1] + v[1] * rr + v[0] * tj];
      mk("dot", "stipple", ei ? "eyeR" : "eyeL", [p], HW.dot);
      v = rot(v, dc, ei ? ds : -ds);
    }
    mk("catch", "stipple", ei ? "eyeR" : "eyeL", [[eye.c[0] + E.catchOff[0], eye.c[1] + E.catchOff[1]]], HW.catch);
  });
  // ---- 5: highlights — bark rows along the branch (left -> right) and leaf veins
  const BF = design.branch, BR = design.cfg.branch, mB = clearOf(HW.bark);
  for (const f of LN.bark.rows) {
    const pts = [];
    for (let x = BR.x0 + 0.004; x <= BR.x1 - 0.004; x += DS) pts.push([x, BF.ytop(x) - BF.th(x) * f + LN.bark.wobble * (2 * valueNoise2(x * 90, f * 7, 77) - 1)]);
    const runs = clipRuns(pts, (x, y) => dContour(x, y) >= mB && !pointInPoly(x, y, R.tail) && Math.abs(x - off[0]) > 0.064, 0.008);
    for (const r0 of runs) for (const piece of chop(r0, LN.bark.pieces)) mk("bark", "highlight", "bark", piece, HW.bark);
  }
  for (const sp of design.sprigs) for (const lf of sp.leaves) {
    const runs = clipRuns(lf.vein, (x, y) => dContour(x, y) >= HW.contour + HW.vein + LN.gap * 0.6, 0.006);
    for (const r0 of runs) mk("vein", "highlight", "vein", r0, HW.vein);
  }

  // ---- arc tables
  strokes.forEach((s, i) => { s.i = i; s.cum = arcTable(s.pts); s.len = s.cum.at(-1); });

  // ---- timing: each group fills its window; within a group the speed may ramp; dots have a fixed dwell
  const W = C.windows;
  function schedule(list, [w0, w1], gapFrac, speed = () => 1) {
    if (!list.length) return;
    const wts = list.map((s, k) => (s.len > 0 ? s.len / speed(k) : 0));
    const dots = list.filter((s) => !(s.len > 0)).length;
    const span = w1 - w0;
    const dwell = dots ? C.dotDwell : 0;
    const gapEach = (span * gapFrac) / Math.max(1, list.length);
    const tot = wts.reduce((a, b) => a + b, 0);
    const scale = tot > 0 ? (span * (1 - gapFrac) - dots * dwell) / tot : 0;
    let t = w0;
    list.forEach((s, k) => { s.t0 = t; s.t1 = t + (s.len > 0 ? wts[k] * scale : dwell); t = s.t1 + gapEach; });
  }
  const ramp = (R0) => (k) => lerp(R0.from, R0.to, clamp((k - (R0.hold ?? 0)) / R0.over));
  const G = (g) => strokes.filter((s) => s.group === g);
  schedule(G("first"), W.first, C.gapFrac.first);
  schedule(G("contour"), W.contour, C.gapFrac.contour, ramp(C.ramp.contour));
  schedule(G("feather"), W.feather, C.gapFrac.feather, ramp(C.ramp.feather));
  schedule(G("cross"), W.cross, C.gapFrac.cross);
  schedule(G("rays"), W.rays, C.gapFrac.rays);
  schedule(G("stipple"), W.stipple, C.gapFrac.stipple);
  schedule(G("highlight"), W.highlight, C.gapFrac.highlight);
  // keep strokes in time order (groups are already in time order)
  const T_END = strokes[strokes.length - 1].t1;

  // ---- tool pose
  const EXIT = [Math.max(W.exit[0], T_END + 0.02), W.exit[1]];
  /** toolAt(t) -> { x, y (board), lift (m above the top), visible, stroke (index or -1), u, cutting } */
  function toolAt(t) {
    const s0 = strokes[0];
    if (t <= s0.t0) {
      const u = ease.outCubic(clamp((t - W.approach[0]) / (s0.t0 - W.approach[0])));
      const a = s0.pts[0];
      return { x: a[0] - 0.03 * (1 - u), y: a[1] + 0.02 * (1 - u), lift: 0.05 * (1 - u), visible: true, stroke: -1, u: 0, cutting: false };
    }
    if (t >= T_END) {
      const last = strokes[strokes.length - 1], a = last.pts[last.pts.length - 1];
      const u = ease.inOutCubic(clamp((t - EXIT[0]) / (EXIT[1] - EXIT[0])));
      return { x: a[0] + 0.12 * u, y: a[1] + 0.1 * u, lift: 0.0015 * clamp((t - T_END) / 0.05) + 0.16 * u, visible: t < EXIT[1], stroke: -1, u: 1, cutting: false };
    }
    let lo = 0, hi = strokes.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (strokes[m].t0 <= t) lo = m; else hi = m; }
    const k = strokes[hi].t0 <= t ? hi : lo;
    const s = strokes[k];
    if (t <= s.t1) {
      const u = (t - s.t0) / (s.t1 - s.t0 || 1);
      const a = sampleAt(s.pts, s.cum, u * s.len);
      return { x: a.p[0], y: a.p[1], lift: 0, visible: true, stroke: k, u, cutting: true };
    }
    const n = strokes[k + 1];
    const a = s.pts[s.pts.length - 1], b = n.pts[0];
    const u = clamp((t - s.t1) / (n.t0 - s.t1 || 1));
    const e = ease.inOutSine(u);
    const dist = len2(b[0] - a[0], b[1] - a[1]);
    return { x: lerp(a[0], b[0], e), y: lerp(a[1], b[1], e), lift: 4 * u * (1 - u) * Math.min(0.012, 0.0012 + 0.18 * dist), visible: true, stroke: -1, u, cutting: false };
  }

  /** smoothTip(t, half, n): blade tip (board xy) averaged over a triangular window of +-half s — a pure function of t */
  function smoothTip(t, half = 0.35, n = 10) {
    let sx = 0, sy = 0, sw = 0;
    const tEnd = W.exit[1];
    for (let k = -n; k <= n; k++) {
      const w = n + 1 - Math.abs(k), tl = toolAt(clamp(t + (k / n) * half, 0, tEnd));
      sx += w * tl.x; sy += w * tl.y; sw += w;
    }
    return [sx / sw, sy / sw];
  }

  // ---- flakes: tiny curls of black coating, thrown to the groove edge as the tip passes, then gone
  const FL = C.flake;
  const flakes = [];
  for (const s of strokes) {
    if (s.kind === "dot" || s.kind === "catch") continue;
    const n = Math.max(1, Math.min(FL.max, Math.round(s.len / FL.per)));
    const r = rng(5000 + s.i * 31);
    for (let q = 0; q < n; q++) {
      const f = (q + 0.5) / n;
      const a = sampleAt(s.pts, s.cum, f * s.len);
      const side = r.chance(0.5) ? 1 : -1;
      const nx = -a.t[1] * side, ny = a.t[0] * side;
      const push = s.hw * r.range(-0.65, 0.55) + r.range(FL.push[0], FL.push[1]), back = r.range(-0.0006, 0.0016);
      flakes.push({
        te: s.t0 + f * (s.t1 - s.t0), x0: a.p[0], y0: a.p[1],
        x1: a.p[0] + nx * push - a.t[0] * back, y1: a.p[1] + ny * push - a.t[1] * back,
        hop: r.range(FL.hop[0], FL.hop[1]), size: (r.range(FL.r[0], FL.r[1]) / 0.0007) * (s.kind === "contour" ? FL.contourScale : 1),
        yaw: r.range(-Math.PI, Math.PI), roll: r.range(-0.7, 0.7), spin: r.range(2, 5) * (r.chance(0.5) ? 1 : -1),
        life: FL.life * r.range(0.8, 1.2),
      });
    }
  }
  /** flakeAt(k, t) -> null | { x, y (board), h (m above the top), yaw, roll, tumble, scale } */
  function flakeAt(k, t) {
    const F = flakes[k];
    if (t < F.te) return null;
    const age = t - F.te;
    const u = clamp(age / FL.flight), e = ease.outCubic(u);
    const fade = 1 - smoothstep(F.life, F.life + FL.fade, age);
    const endFade = 1 - smoothstep(FL.endFade[0], FL.endFade[1], t);
    const scale = F.size * smoothstep(0, 0.04, age) * fade * endFade;
    if (scale <= 1e-4) return null;
    return { x: lerp(F.x0, F.x1, e), y: lerp(F.y0, F.y1, e), h: 4 * u * (1 - u) * F.hop, yaw: F.yaw + F.spin * 0.3 * e, roll: F.roll * e, tumble: F.spin * (1 - e) * 0.4 + e * 0.0, scale };
  }

  // ---- events for the SCORE (plain arithmetic on the stroke table)
  function events() {
    const ev = [{ kind: "approach", t: W.approach[0], dur: strokes[0].t0 - W.approach[0] }, { kind: "touch", t: strokes[0].t0 }];
    for (const s of strokes) {
      const pan = clamp(s.pts[0][0] / 0.12, -1, 1) * 0.45;
      if (s.kind === "dot" || s.kind === "catch") ev.push({ kind: "dot", t: s.t0, big: s.kind === "catch", pan });
      else ev.push({ kind: "scratch", t: s.t0, dur: Math.max(0.025, s.t1 - s.t0), len: s.len, type: s.kind, group: s.group, pan, speed: s.len / Math.max(0.001, s.t1 - s.t0) });
    }
    ev.push({ kind: "lift", t: EXIT[0], dur: EXIT[1] - EXIT[0] });
    return ev.sort((a, b) => a.t - b.t);
  }

  /** short hex over the stroke table (count, kinds, lengths, times, end points): compare in Node and the page */
  function fingerprint() {
    const r5 = (v) => Math.round(v * 1e5);
    const s = strokes.map((q) => `${q.kind[0]}${Math.round(q.len * 1e6)}:${Math.round(q.t0 * 1e6)}:${Math.round(q.t1 * 1e6)}:${r5(q.pts[0][0])},${r5(q.pts[0][1])}>${r5(q.pts.at(-1)[0])},${r5(q.pts.at(-1)[1])}`).join("|");
    return hashString(`${strokes.length}/${flakes.length}#${s}`).toString(16).padStart(8, "0");
  }

  const counts = {};
  for (const s of strokes) counts[s.kind] = (counts[s.kind] ?? 0) + 1;
  return { cfg: C, lines: LN, design, strokes, flakes, counts, density, carveEnd: T_END, exit: EXIT, toolAt, smoothTip, flakeAt, events, fingerprint, groups: G };
}
