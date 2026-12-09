// styles/nautical-chart/tack-plan.js — the planner for "Nautical Chart" (Node-safe: no THREE, no window, no DOM).
// World: the chart lies centred on the table (y = 0), x = east, z = south, y = up. The wind blows from the island (east)
// toward the harbour (west), i.e. it comes FROM +x. A model ship cannot sail closer than 45 degrees to the wind, so the
// course is a zigzag of legs at exactly +-45 degrees inside a corridor of half-width w around the straight line; the tack
// points are the exact intersections of those legs with the corridor edges (w = straight distance / (2 x tacks), so the
// last leg lands on the island end of the line). Every corner is filleted with an exact circular arc, the ship's arc
// length s(t) is a chain of cubic Hermite segments through TABLE times (bear away, tacks, arrival), and heading, heel and
// sail side are closed forms of the heading: heel = -H sin(2 yaw) and boom = -B tanh(yaw / w), so at each tack the sails
// swing across and the hull heels the other way exactly as the bow passes head-to-wind (at the table time).
// The brass dividers walk the straight line from the island back to the harbour in an integer number of spans; each swing
// is a half turn about the planted point (a closed form), on a side chosen from the table so the swing never meets the
// ship (checked: checks.dividerClearance). Sound (Node) and picture (Chrome) read the same table times; the scene records a
// fingerprint of them and fails loudly if Node and Chrome ever disagree.
import { rng, clamp, lerp, smoothstep, ease } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";

export const PLAN_DEFAULTS = {
  seed: 172,
  paper: {
    W: 1.7, D: 1.15, thick: 0.0012, dx: 0.0025,
    // curled corners [sx, sz, lift (m), reach (m)] (sx = +1 east, sz = +1 south) and rolled north / south edges
    curl: [[1, -1, 0.034, 0.25], [-1, -1, 0.016, 0.16], [1, 1, 0.012, 0.14], [-1, 1, 0.01, 0.12]],
    roll: { north: 0.011, south: 0.006, reach: 0.09 },
  },
  land: {
    coastX: -0.56, coastAmp: 0.026, bay: { z: 0.045, half: 0.14, depth: 0.1 },
    moles: [[[-0.6, -0.093], [-0.555, -0.062], [-0.51, -0.036]], [[-0.6, 0.183], [-0.555, 0.15], [-0.51, 0.126]]],
    moleR: 0.0052,
    island: { cx: 0.6, cz: 0.018, r: 0.13, terms: [[2, 0.13, 0.7], [3, 0.08, 2.3], [5, 0.04, 4.1], [7, 0.02, 1.0]], tiers: [0.68, 0.38], peak: [0.012, -0.01] },
    emboss: { land: 0.0022, tier: 0.0016, shoulder: 0.007 },
  },
  course: { z: 0.04, H: -0.6, I: 0.38, zigX: -0.44, tacks: 4, side: 1, rBear: 0.02, rTack: 0.022, rRound: 0.016, roundUp: 0.012, step: 0.0005 },
  ship: {
    start: [-0.592, 0.064], heading: 0.12, handles: [0.05, 0.05], stallGap: 0.004, drift: 0.007,
    len: 0.09, beam: 0.024, heel: 0.34, boom: 0.48, fillW: 0.17, vTack: 0.42, vRef: 0.12,
    // ship-local proxy points for the clearance check (x forward, y up, z starboard)
    masts: [[-0.008, 0.092], [0.022, 0.08]], booms: [[-0.008, 0.036], [0.022, 0.024]],
  },
  pennants: { z: -0.2, xs: [-0.34, -0.17, 0.0, 0.17, 0.34], h: 0.07, flagL: 0.046, flagH: 0.022 },
  compass: { at: [0.2, 0.33], r: 0.16 },
  dividers: {
    spans: 7, leg: 0.145, first: 9.42, period: 0.4, swing: 0.28, lift: 0.2, dropFrom: 0.15,
    sides: [1, -1, -1, 1, -1, 1], // per swing: +1 = the free leg swings south of the line, -1 = north
  },
  timing: {
    pencilDown: [0.0, 0.3], pencil: [0.3, 2.45], pencilAway: [2.45, 3.1],
    approach: [3.0, 4.25], drift: [4.25, 5.9], wedge: [3.3, 4.0], wedgeFade: [7.9, 8.6],
    sail: 6.0, tacks: [7.05, 8.65, 10.25, 11.85], arrive: 12.75,
    drop: [9.0, 9.3], bell: [12.85, 13.22], flapHz: 3.1, creak: 0.62, rise: 12.25,
  },
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(a, b) {
  const o = { ...a };
  for (const k of Object.keys(b ?? {})) o[k] = isObj(a?.[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k];
  return o;
}

// ---------------------------------------------------------------- small 2D geometry
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len2 = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const rot = (a, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c]; };

export function pointInPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(px, pz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-12;
  const u = clamp(((px - ax) * ex + (pz - az) * ez) / l2);
  return Math.hypot(px - ax - ex * u, pz - az - ez * u);
}
export function polyDist(poly, x, z, closed = true) {
  let d = Infinity;
  const n = poly.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = poly[i], b = poly[(i + 1) % n]; d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1])); }
  return d;
}
/** signed distance, positive INSIDE the polygon */
const sdIn = (poly, x, z) => (pointInPoly(poly, x, z) ? 1 : -1) * polyDist(poly, x, z);

// 3D segment-segment distance (for the clearance check)
function seg3(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]];
  const r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a < 1e-12 && e < 1e-12) { s = t = 0; }
  else if (a < 1e-12) { s = 0; t = clamp(f / e); }
  else {
    const c = dot(d1, r);
    if (e < 1e-12) { t = 0; s = clamp(-c / a); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-14 ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  const c1 = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], c2 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t];
  return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]);
}

// ---------------------------------------------------------------- a polyline with exact circular fillets
/**
 * filleted(nodes, radii, step) -> { X, Z, TX, TZ, S, length, apex[] }  radii[i] for interior node i; the arc's
 * midpoint (the "apex": for a tack, the instant the bow points straight into the wind) is an exact sample.
 */
function filleted(head, nodes, radii, step) {
  const P = head.slice();
  const apex = [];
  const pushLine = (a, b) => {
    const L = len2(sub(b, a)), k = Math.max(1, Math.ceil(L / step));
    for (let j = 1; j <= k; j++) P.push(add(a, mul(sub(b, a), j / k)));
  };
  let prev = nodes[0];
  for (let i = 1; i < nodes.length - 1; i++) {
    const A = nodes[i - 1], B = nodes[i], C = nodes[i + 1];
    const d1 = unit(sub(B, A)), d2 = unit(sub(C, B));
    const turn = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
    const r = radii[i], tl = r * Math.tan(Math.abs(turn) / 2);
    const p1 = sub(B, mul(d1, tl)), p2 = add(B, mul(d2, tl));
    pushLine(prev, p1);
    const nrm = turn > 0 ? [-d1[1], d1[0]] : [d1[1], -d1[0]];
    const c = add(p1, mul(nrm, r));
    let k = Math.max(2, Math.ceil((r * Math.abs(turn)) / step));
    if (k % 2) k++;
    for (let j = 1; j <= k; j++) {
      P.push(add(c, rot(sub(p1, c), (turn * j) / k)));
      if (j === k / 2) apex.push(P.length - 1);
    }
    prev = p2;
  }
  pushLine(prev, nodes[nodes.length - 1]);
  const n = P.length, X = new Float64Array(n), Z = new Float64Array(n), S = new Float64Array(n), TX = new Float64Array(n), TZ = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = P[i][0]; Z[i] = P[i][1]; if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const t = unit([X[b] - X[a], Z[b] - Z[a]]);
    TX[i] = t[0]; TZ[i] = t[1];
  }
  return { X, Z, S, TX, TZ, length: S[n - 1], apex: apex.map((i) => S[i]), n };
}
function sampler(path) {
  const { X, Z, S, TX, TZ, n } = path;
  return (s) => {
    s = clamp(s, 0, S[n - 1]);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const u = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0;
    const tx = lerp(TX[lo], TX[hi], u), tz = lerp(TZ[lo], TZ[hi], u), l = Math.hypot(tx, tz) || 1;
    return { x: lerp(X[lo], X[hi], u), z: lerp(Z[lo], Z[hi], u), tx: tx / l, tz: tz / l };
  };
}
function hermite(t, a, b) {
  const h = b[0] - a[0], u = clamp((t - a[0]) / h), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * a[2] + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * b[2];
}

// ---------------------------------------------------------------- the plan
export function createTackPlan(cfgIn = {}) {
  const cfg = merge(PLAN_DEFAULTS, cfgIn);
  const T = cfg.timing, C = cfg.course, SH = cfg.ship, LD = cfg.land;
  const W = cfg.paper.W, D = cfg.paper.D;
  const z0 = C.z;

  // ---- land: mainland coast (a function of z, with a bay), moles, island + relief tiers
  const bayK = (z) => { const q = (z - LD.bay.z) / LD.bay.half; return Math.abs(q) < 1 ? Math.cos((Math.PI / 2) * q) ** 2 : 0; };
  const coastXAt = (z) => LD.coastX + LD.coastAmp * (fbm2(z * 7 + 3.1, 0.37, { seed: cfg.seed + 5, octaves: 3, period: 4096 }) - 0.5) * 2 - LD.bay.depth * bayK(z);
  const mainCoast = [];
  for (let z = -0.7; z <= 0.7001; z += 0.004) mainCoast.push([coastXAt(z), z]);
  const mainPoly = [...mainCoast, [-1.2, 0.7], [-1.2, -0.7]];
  const I0 = LD.island;
  const isleR = (a) => I0.r * (1 + I0.terms.reduce((s, [k, amp, ph]) => s + amp * Math.cos(k * a + ph), 0));
  const ring = (scale, shift) => {
    const out = [];
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * Math.PI * 2, r = isleR(a) * scale;
      out.push([I0.cx + shift[0] * (1 - scale) + r * Math.cos(a), I0.cz + shift[1] * (1 - scale) + r * Math.sin(a)]);
    }
    return out;
  };
  const isle = ring(1, [0, 0]);
  const tiers = I0.tiers.map((k) => ring(k, [I0.peak[0] / 0.5, I0.peak[1] / 0.5]));
  const moles = LD.moles;
  const insideLand = (x, z) => x < coastXAt(z) || pointInPoly(isle, x, z) || moles.some((m) => polyDist(m, x, z, false) < LD.moleR);
  /** distance from (x, z) to the nearest land (0 inside) */
  const landDist = (x, z) => {
    if (insideLand(x, z)) return 0;
    let d = Math.min(polyDist(isle, x, z), ...moles.map((m) => polyDist(m, x, z, false) - LD.moleR));
    if (Math.abs(x - LD.coastX) < 0.25) d = Math.min(d, polyDist(mainCoast, x, z, false));
    return Math.max(0, d);
  };

  // ---- course: the straight line H -> I, the corridor, the exact tack points
  const H = [C.H, z0], I = [C.I, z0];
  const lineLen = C.I - C.H;
  const Zs = [C.zigX, z0];
  const w = (C.I - C.zigX) / (2 * C.tacks); // corridor half-width: the last 45-degree leg lands exactly on I
  const corners = [];
  {
    let p = Zs, side = C.side;
    corners.push(add(p, [w, side * w]));
    for (let k = 1; k < C.tacks; k++) { side = -side; corners.push(add(corners[k - 1], [2 * w, 2 * side * w])); }
  }
  const lastC = corners[corners.length - 1];
  const Iend = add(lastC, [w, -Math.sign(lastC[1] - z0) * w]); // == I (exact intersection with the line)
  const E = [Iend[0] + C.roundUp, z0];
  // approach: from the mooring, a cubic Bezier that noses onto the line heading straight upwind (east)
  const A = [Zs[0] - (C.rBear * Math.tan(Math.PI / 8) + SH.stallGap), z0];
  const P0 = SH.start, h0 = [Math.cos(SH.heading), -Math.sin(SH.heading)];
  const bz = [P0, add(P0, mul(h0, SH.handles[0])), sub(A, [SH.handles[1], 0]), A];
  const head = [];
  for (let i = 0; i <= 240; i++) {
    const u = i / 240, v = 1 - u;
    head.push([0, 1].map((k) => v * v * v * bz[0][k] + 3 * v * v * u * bz[1][k] + 3 * v * u * u * bz[2][k] + u * u * u * bz[3][k]));
  }
  const nodes = [A, Zs, ...corners, Iend, E];
  const radii = [0, C.rBear, ...corners.map(() => C.rTack), C.rRound, 0];
  const path = filleted(head.slice(0, -1), nodes, radii, C.step);
  const at = sampler(path);
  // arc lengths: the stall point (end of the approach curve), the bear-away corner, tack apices, the end
  let sStall = 0;
  for (let i = 1; i < head.length; i++) sStall += len2(sub(head[i], head[i - 1]));
  const sTack = path.apex.slice(1, 1 + C.tacks);
  const sEnd = path.length;

  // ---- ship timing: s(t)
  const sAway = sStall - SH.drift;
  const keys = [[T.sail, sAway, 0]];
  T.tacks.forEach((tt, i) => keys.push([tt, sTack[i], 0]));
  keys.push([T.arrive, sEnd, 0]);
  const avg = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
  for (let i = 1; i < keys.length - 1; i++) keys[i][2] = SH.vTack * Math.min(avg[i - 1], avg[i]);
  const sOf = (t) => {
    if (t <= T.approach[0]) return 0;
    if (t < T.approach[1]) {
      const u = (t - T.approach[0]) / (T.approach[1] - T.approach[0]), q = 1 - (1 - u) ** 1.7;
      return sStall * q * q * (3 - 2 * q);
    }
    if (t < T.sail) return sStall - SH.drift * smoothstep(T.drift[0], T.drift[1], t);
    if (t >= T.arrive) return sEnd;
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    return hermite(t, keys[i], keys[i + 1]);
  };
  const vOf = (t) => (sOf(t + 0.01) - sOf(t - 0.01)) / 0.02;

  /** shipPose(t) -> { x, z, yaw, heel, pitch, heave, boom, fill, luff, calm, s, v } (yaw 0 = bow to windward/east) */
  const shipPose = (t) => {
    const s = sOf(t), p = at(s), v = Math.abs(vOf(t));
    const yaw = Math.atan2(-p.tz, p.tx);
    const fill = Math.tanh(yaw / SH.fillW), luff = 1 - Math.abs(fill);
    const pw = 0.35 + 0.65 * smoothstep(0, SH.vRef, v);
    const calm = 0.22 + 0.78 * smoothstep(T.approach[0], T.approach[0] + 0.5, t); // moored: quieter sails
    const y2 = clamp(yaw, -Math.PI / 4, Math.PI / 4);
    return {
      x: p.x, z: p.z, s, v, yaw, fill, luff, calm,
      heel: -SH.heel * Math.sin(2 * y2) * pw,
      boom: -SH.boom * fill + 0.12 * luff * calm * Math.sin(2 * Math.PI * 2.3 * t + 0.4),
      pitch: (0.016 + 0.02 * pw) * Math.sin(2 * Math.PI * 0.85 * t + 0.6),
      heave: 0.0005 * Math.sin(2 * Math.PI * 0.85 * t + 2.2),
    };
  };
  /** ship-local -> world (after yaw, heel about the bow axis; pitch ignored: proxy only) */
  const shipToWorld = (pose, l) => {
    const ch = Math.cos(pose.heel), sh = Math.sin(pose.heel);
    const lx = l[0], ly = l[1] * ch - l[2] * sh, lz = l[1] * sh + l[2] * ch;
    const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
    return [pose.x + lx * cy + lz * sy, ly + cfg.paper.thick, pose.z - lx * sy + lz * cy];
  };

  // ---- wake: ink behind the ship, from the bear-away on
  const wakeFrom = sStall;
  const wakeHead = (t) => (t < T.sail ? -1 : Math.max(-1, sOf(t) - 0.028));

  // ---- no-go wedge: a 90-degree fan pointing upwind from the bow
  const wedge = (t) => {
    const p = shipPose(t), L = SH.len * 0.5;
    const open = ease.outBack(clamp((t - T.wedge[0]) / (T.wedge[1] - T.wedge[0])), 1.2);
    const alpha = t < T.wedge[0] ? 0 : 1 - smoothstep(T.wedgeFade[0], T.wedgeFade[1], t);
    return { x: p.x + L * Math.cos(p.yaw), z: p.z - L * Math.sin(p.yaw), open: clamp(open, 0, 1.08), alpha, visible: alpha > 0.001 && open > 0.001 };
  };

  // ---- pencil: draws the straight line H -> I, then lifts away
  const pencilHead = (t) => lineLen * ease.inOutSine((t - T.pencil[0]) / (T.pencil[1] - T.pencil[0]));
  const pencil = (t) => {
    const hd = pencilHead(t);
    const down = 1 - smoothstep(T.pencilDown[0], T.pencilDown[1], t);
    const up = ease.inCubic((t - T.pencilAway[0]) / (T.pencilAway[1] - T.pencilAway[0]));
    return { visible: t < T.pencilAway[1], x: H[0] + hd + 0.05 * up, z: z0 - 0.24 * up, lift: 0.022 * down + 0.36 * up, head: t < T.pencil[0] ? -1 : hd };
  };

  // ---- dividers: walk the line from the island back to the harbour, N spans, one half turn per span
  const DV = cfg.dividers, N = DV.spans, span = lineLen / N;
  const half = Math.asin(clamp(span / 2 / DV.leg, 0, 0.99));
  const apexH = DV.leg * Math.cos(half);
  const foot = (j) => [C.I - j * span, z0];
  const swings = [];
  for (let j = 1; j < N; j++) {
    const a = +(DV.first + (j - 1) * DV.period).toFixed(4);
    swings.push({ j, a, b: +(a + DV.swing).toFixed(4), side: DV.sides[(j - 1) % DV.sides.length], pivot: foot(j) });
  }
  const landings = [{ t: T.drop[1], j: 1, kind: "drop" }, ...swings.map((s) => ({ t: s.b, j: s.j + 1, kind: "step" }))];
  /** dividers(t) -> { visible, ox, oz (planted foot), ex, ez (unit, planted -> free foot), lam (lift angle), yOff } */
  const dividers = (t) => {
    if (t < T.drop[0]) return { visible: false };
    if (t < T.drop[1]) {
      const u = (t - T.drop[0]) / (T.drop[1] - T.drop[0]);
      return { visible: true, ox: foot(1)[0], oz: z0, ex: 1, ez: 0, lam: 0.12 * (1 - u), yOff: DV.dropFrom * (1 - ease.outCubic(u)) };
    }
    let k = -1;
    for (let i = 0; i < swings.length; i++) if (t >= swings[i].a) k = i;
    if (k < 0) return { visible: true, ox: foot(1)[0], oz: z0, ex: 1, ez: 0, lam: 0, yOff: 0 };
    const S = swings[k];
    if (t >= S.b) return { visible: true, ox: foot(S.j + 1)[0], oz: z0, ex: 1, ez: 0, lam: 0, yOff: 0 };
    const u = (t - S.a) / (S.b - S.a), psi = Math.PI * ease.inOutSine(u);
    return { visible: true, ox: S.pivot[0], oz: z0, ex: Math.cos(psi), ez: S.side * Math.sin(psi), lam: DV.lift * Math.sin(Math.PI * u), yOff: 0 };
  };
  /** divider points in world space for a pose: { pivot, free, apex } (feet on the paper) */
  const dividerPoints = (dv) => {
    const y0 = cfg.paper.thick + dv.yOff, cl = Math.cos(dv.lam), sl = Math.sin(dv.lam);
    const ex = [dv.ex * cl, sl, dv.ez * cl], ey = [-dv.ex * sl, cl, -dv.ez * sl];
    const o = [dv.ox, y0, dv.oz];
    const P = (a, b) => [o[0] + ex[0] * a + ey[0] * b, o[1] + ex[1] * a + ey[1] * b, o[2] + ex[2] * a + ey[2] * b];
    return { pivot: o, free: P(span, 0), apex: P(span / 2, apexH), knob: P(span / 2, apexH + 0.028) };
  };
  const tickTimes = Array.from({ length: N + 1 }, (_, j) => (j <= 1 ? T.drop[1] : swings[j - 2].b));

  // ---- pennants (positions only; the flutter is the style's) and the chart art data
  const PN = cfg.pennants;
  const pennants = PN.xs.map((x, i) => ({ i, x, z: PN.z + (i % 2 ? 0.012 : -0.008), phase: i * 1.37 }));
  const R = rng(cfg.seed + 77);
  const dots = [];
  {
    const cp = cfg.compass;
    for (let tries = 0; tries < 9000 && dots.length < 190; tries++) {
      const x = R.range(-W / 2 + 0.07, W / 2 - 0.07), z = R.range(-D / 2 + 0.07, D / 2 - 0.07);
      const ld = landDist(x, z);
      if (ld < 0.016) continue;
      if (Math.hypot(x - cp.at[0], z - cp.at[1]) < cp.r + 0.02) continue;
      if (Math.abs(z - z0) < 0.016 && x > C.H - 0.02 && x < C.I + 0.02) continue;
      if (Math.abs(z - PN.z) < 0.03 && x > PN.xs[0] - 0.03 && x < PN.xs[PN.xs.length - 1] + 0.03) continue;
      // denser near the shallows, sparse in deep water
      if (R.next() > (ld < 0.1 ? 0.9 : 0.28)) continue;
      if (dots.some((d) => Math.hypot(d[0] - x, d[1] - z) < 0.03)) continue;
      dots.push([x, z, R.range(0.0016, 0.0024)]);
    }
  }

  // ---- paper height grid (lazy: built on first use; Node checks never need it)
  const P = cfg.paper, nx = Math.round(W / P.dx) + 1, nz = Math.round(D / P.dx) + 1;
  let grid = null;
  const heightRaw = (x, z) => {
    let h = P.thick;
    for (const [sx, sz, lift, reach] of P.curl) {
      const ex = W / 2 - sx * x, ez = D / 2 - sz * z, d = (ex + ez) / reach;
      if (d < 1) h += lift * (1 - d) ** 2.2;
    }
    const en = D / 2 + z, es = D / 2 - z;
    if (en < P.roll.reach) h += P.roll.north * (1 - en / P.roll.reach) ** 2.4;
    if (es < P.roll.reach) h += P.roll.south * (1 - es / P.roll.reach) ** 2.4;
    const E = LD.emboss, sh = E.shoulder;
    const S = (d) => smoothstep(-sh / 2, sh / 2, d);
    const cx = coastXAt(z);
    if (x < cx + sh) h += E.land * (x < cx - 0.03 ? 1 : S((x < cx ? 1 : -1) * polyDist(mainCoast, x, z, false)));
    for (const m of moles) { const d = polyDist(m, x, z, false); if (d < LD.moleR + sh) h += E.land * S(LD.moleR - d); }
    if (Math.abs(x - I0.cx) < I0.r * 1.6 && Math.abs(z - I0.cz) < I0.r * 1.6) {
      h += E.land * S(sdIn(isle, x, z));
      for (const tr of tiers) h += E.tier * S(sdIn(tr, x, z));
    }
    return h;
  };
  const buildGrid = () => {
    const hs = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) hs[j * nx + i] = heightRaw(-W / 2 + i * P.dx, -D / 2 + j * P.dx);
    return hs;
  };
  const paper = {
    W, D, nx, nz, dx: P.dx, x0: -W / 2, z0: -D / 2,
    get heights() { if (!grid) grid = buildGrid(); return grid; },
    heightAt(x, z) {
      const hs = paper.heights;
      const fi = clamp((x + W / 2) / P.dx, 0, nx - 1.0001), fj = clamp((z + D / 2) / P.dx, 0, nz - 1.0001);
      const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, k = j * nx + i;
      return lerp(lerp(hs[k], hs[k + 1], u), lerp(hs[k + nx], hs[k + nx + 1], u), v);
    },
    insidePaper: (x, z) => Math.abs(x) <= W / 2 && Math.abs(z) <= D / 2,
  };

  // ---- events (picture and sound read the same table times)
  const events = () => {
    const ev = [];
    ev.push({ t: 0.02, kind: "flutter", dur: 2.6 });
    ev.push({ t: T.pencil[0], kind: "pencil", dur: T.pencil[1] - T.pencil[0] });
    ev.push({ t: T.pencilAway[0], kind: "lift", dur: T.pencilAway[1] - T.pencilAway[0] });
    ev.push({ t: T.approach[0], kind: "go", dur: T.approach[1] - T.approach[0] });
    ev.push({ t: T.wedge[0], kind: "fan", dur: T.wedge[1] - T.wedge[0] });
    // sail flaps: one per flutter period while the sails luff (beat 2), on the flutter's crest
    const f = T.flapHz;
    for (let n = 0; n < 40; n++) {
      const t = (n + 0.25 - 0.4 / (2 * Math.PI)) / f;
      if (t < T.approach[0] + 0.3 || t > T.sail + 0.05) continue;
      ev.push({ t: +t.toFixed(4), kind: "flap", n });
    }
    ev.push({ t: T.sail + 0.12, kind: "fill" });
    T.tacks.forEach((t, i) => ev.push({ t, kind: "tack", i }));
    // rope creaks along the legs (seeded, but only integer-derived offsets): never within 0.3 s of a tack
    const Rc = rng(cfg.seed + 9);
    for (let t = T.sail + 0.5; t < T.arrive - 0.2; t += T.creak) {
      const tt = +(t + Rc.int(0, 12) / 100).toFixed(2);
      if (T.tacks.some((k) => Math.abs(k - tt) < 0.3)) continue;
      ev.push({ t: tt, kind: "creak", k: Rc.int(0, 2) });
    }
    ev.push({ t: T.drop[0] + 0.02, kind: "dropIn", dur: T.drop[1] - T.drop[0] });
    landings.forEach((l, i) => ev.push({ t: l.t, kind: "tap", i, j: l.j }));
    swings.forEach((s) => ev.push({ t: s.a, kind: "swing", dur: s.b - s.a, j: s.j }));
    ev.push({ t: T.arrive, kind: "arrive" });
    T.bell.forEach((t, i) => ev.push({ t, kind: "bell", i }));
    ev.push({ t: T.rise, kind: "rise", dur: 1.9 });
    return ev.sort((a, b) => a.t - b.t);
  };
  /** FNV-1a of fixed-point event times + key arc lengths: must be equal in Node and Chrome */
  const fingerprint = () => {
    let h = 0x811c9dc5;
    const feed = (v) => { const q = Math.round(v * 1e4) | 0; for (let k = 0; k < 4; k++) { h ^= (q >>> (8 * k)) & 255; h = Math.imul(h, 0x01000193) >>> 0; } };
    events().forEach((e) => feed(e.t));
    sTack.forEach((s) => feed(s * 10));
    feed(sEnd * 10); feed(w * 100); feed(span * 100);
    return (h >>> 0).toString(16).padStart(8, "0");
  };

  // ---- checks (pure; the scene prints them and fails on a clearance problem)
  const checks = (() => {
    const out = {};
    // ship footprint never touches land
    let minLand = Infinity, tLand = 0;
    for (let t = 0; t <= 15; t += 0.05) {
      const p = shipPose(t);
      for (const lx of [-SH.len / 2, 0, SH.len / 2]) for (const lz of [-SH.beam / 2, SH.beam / 2]) {
        const q = shipToWorld(p, [lx, 0, lz]);
        const d = landDist(q[0], q[2]);
        if (d < minLand) { minLand = d; tLand = t; }
      }
    }
    out.shipLand = { min: +minLand.toFixed(4), t: +tLand.toFixed(2) };
    // dividers vs ship (legs as segments, ship as hull axis + masts + booms)
    let minDv = Infinity, tDv = 0;
    for (let t = T.drop[0]; t <= 15; t += 1 / 60) {
      const dv = dividers(t);
      if (!dv.visible) continue;
      const pts = dividerPoints(dv), p = shipPose(t);
      const legs = [[pts.pivot, pts.apex], [pts.free, pts.apex], [pts.apex, pts.knob]];
      const segs = [[shipToWorld(p, [-SH.len / 2, 0.004, 0]), shipToWorld(p, [SH.len / 2, 0.004, 0]), SH.beam / 2 + 0.002]];
      SH.masts.forEach(([mx, mh]) => segs.push([shipToWorld(p, [mx, 0, 0]), shipToWorld(p, [mx, mh, 0]), 0.004]));
      SH.booms.forEach(([mx, bl]) => {
        const b = -SH.boom * p.fill;
        segs.push([shipToWorld(p, [mx, 0.016, 0]), shipToWorld(p, [mx - bl * Math.cos(b), 0.016, bl * Math.sin(b)]), 0.003]);
      });
      for (const [a, b] of legs) for (const [c, d, r] of segs) {
        const dd = seg3(a, b, c, d) - r - 0.004;
        if (dd < minDv) { minDv = dd; tDv = t; }
      }
    }
    out.dividerClearance = { min: +minDv.toFixed(4), t: +tDv.toFixed(3) };
    out.corridor = { w: +w.toFixed(4), corners: corners.map((c) => c.map((v) => +v.toFixed(4))), endsOnLine: +Math.abs(Iend[1] - z0).toExponential(2), endX: +Iend[0].toFixed(5) };
    out.speeds = avg.map((v) => +v.toFixed(3));
    out.span = +span.toFixed(4);
    return out;
  })();

  return {
    cfg, W, D, z0, H, I, lineLen, w, Zs, corners, E, wakeFrom, sStall, sTack, sEnd, path, at,
    coastXAt, mainCoast, mainPoly, isle, tiers, moles, insideLand, landDist, dots, pennants,
    sOf, vOf, shipPose, shipToWorld, wakeHead, wedge, pencil, pencilHead, dividers, dividerPoints, swings, landings, tickTimes,
    divider: { span, half, apexH, leg: DV.leg, N, foot },
    paper, events, fingerprint, checks,
  };
}
