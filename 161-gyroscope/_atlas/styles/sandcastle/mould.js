// styles/sandcastle/mould.js — the sandcastle planner. Pure, Node-safe (no THREE, no window): imported by style.js
// for the picture and by the demo's scene.config.js for the sound, so both read the SAME plan.
//
// What it plans (all closed form in t; nothing steps):
//  - the beach: base(x, z) — a gentle slope up from the sea with a steeper drop to the water line;
//  - dry sand: a moulded column released from the bucket collapses to a cone at the angle of repose. The shape is a
//    truncated cone h(r) = min(Ht, k (R - r)) whose flank slope k falls from near-vertical to tan(33 deg) while the
//    VOLUME is kept: R is solved from V = pi Ht (R^2 + R a + a^2) / 3 with a = R - Ht / k (pileProfile);
//  - damp sand: a damp front spreading down the heap after the pour (colour only + a little sag at the top);
//  - tools: bucket and spade poses from keyed tracks (bucketAt / spadeAt), plus the pour stream, splash drops and the
//    loose grains running down the dry flank;
//  - the castle: keep + 4 towers stamped by the bucket, 4 walls, a moat dug by the spade, a flag;
//  - the tide: a planned water level (swell + one run-in). Each piece starts to slump when the water reaches its base
//    (first crossing of the level, scanned on a fixed 1 ms grid) and hands over to a smooth gaussian mound;
//  - events: every sound cue, from the same numbers.
import { clamp, lerp, smoothstep, ease, rng, hashString, TAU } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ geometry
export const BEACH = {
  slope: 0.045,            // rise per metre toward the camera (+z)
  drop: { z0: -0.75, z1: -2.0, h: 0.14 }, // steeper face down to the water
  far: 0.03,               // further fall per metre beyond z1
  sea: -0.11,              // still-water level
  // height-field grid: dense (1.1 cm) over the action, growing outward
  grid: { x: [-4.6, 4.6], z: [-6.5, 2.6], denseX: [-1.42, 1.02], denseZ: [-1.05, 1.36], h: 0.0115, grow: 1.13 },
};
export const PILE = { x: -1.05, z: 0.3 };
export const CASTLE = { x: 0, z: 0 };
export const BUCKET = { depth: 0.25, rOpen: 0.135, rBase: 0.105, wall: 0.008 };
export const TOWER = { h: 0.242, body: 0.207, r0: 0.127, r1: 0.097, merlons: 6 };
export const WALL = { len: 0.5, h: 0.12, merlon: 0.03, thick: 0.07, merlons: 4 };
export const MOAT = { r: 0.67, half: 0.075, depth: 0.055, spoil: 0.012 };
const TW = 0.36;

export function base(x, z) {
  const B = BEACH;
  const u = clamp((B.drop.z0 - z) / (B.drop.z0 - B.drop.z1));
  return B.slope * z - B.drop.h * u * u * (3 - 2 * u) - B.far * Math.max(0, B.drop.z1 - z);
}

/** gridAxis(lo, hi, dLo, dHi, h, grow) -> sorted coordinates: uniform spacing h on [dLo, dHi], geometric outside */
export function gridAxis(lo, hi, dLo, dHi, h, grow) {
  const mid = [];
  const n = Math.round((dHi - dLo) / h);
  for (let i = 0; i <= n; i++) mid.push(dLo + ((dHi - dLo) * i) / n);
  const left = [], right = [];
  let s = h, x = dLo;
  while (x > lo + 1e-9) { s *= grow; x = Math.max(lo, x - s); left.unshift(x); }
  s = h; x = dHi;
  while (x < hi - 1e-9) { s *= grow; x = Math.min(hi, x + s); right.push(x); }
  return [...left, ...mid, ...right];
}

// ------------------------------------------------------------------------------------------------ dry heap
const tanRepose = Math.tan((33 * Math.PI) / 180);
export const PILE_V = (Math.PI * TOWER.h * (TOWER.r0 ** 2 + TOWER.r0 * TOWER.r1 + TOWER.r1 ** 2)) / 3; // one bucket
export const CONE = (() => {
  const Hc = Math.cbrt((3 * PILE_V * tanRepose * tanRepose) / Math.PI);
  return { H: Hc, R: Hc / tanRepose, k: tanRepose, deg: 33 };
})();
/** pileShape(e) -> { Ht, k, R, a }: the collapsing column at collapse progress e (0 column .. 1 cone), volume kept */
export function pileShape(e) {
  e = clamp(e);
  const k = Math.exp(lerp(Math.log(TOWER.h / (TOWER.r0 - TOWER.r1)), Math.log(CONE.k), e)); // starts as the bucket's own taper
  const Ht = lerp(TOWER.h, CONE.H, Math.min(1, e * 1.15));
  const c = Ht / k, Q = (3 * PILE_V) / (Math.PI * Ht);
  const R = (3 * c + Math.sqrt(Math.max(0, 9 * c * c - 12 * (c * c - Q)))) / 6;
  return { Ht, k, R, a: Math.max(0, R - c) };
}
const smin = (a, b, s) => { const h = Math.max(s - Math.abs(a - b), 0) / s; return Math.min(a, b) - h * h * s * 0.25; };
export function pileHeight(r, P) {
  const v = smin(P.Ht, P.k * (P.R - r), 0.014);
  return v > 0 ? v : 0;
}

// ------------------------------------------------------------------------------------------------ keyed tracks
const PI = Math.PI;
function sampleKeys(K, t) {
  if (t <= K[0].t) return { p: K[0].p.slice(), r: K[0].r.slice() };
  for (let i = 1; i < K.length; i++) {
    if (t <= K[i].t) {
      const a = K[i - 1], b = K[i];
      const u = (ease[b.e || "inOutCubic"])((t - a.t) / Math.max(1e-6, b.t - a.t));
      return { p: a.p.map((v, j) => v + (b.p[j] - v) * u), r: a.r.map((v, j) => v + (b.r[j] - v) * u) };
    }
  }
  const L = K[K.length - 1];
  return { p: L.p.slice(), r: L.r.slice() };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan. cfg: { seed, tide: { t0, t1, hold, t2, peak, after }, towers: [t...], ... } (all optional;
 * the defaults are the demo's storyboard). Everything returned is a function of t or plain data.
 */
export function createPlan(cfg = {}) {
  const seed = cfg.seed ?? 136;
  const R = rng(seed);
  const gP = base(PILE.x, PILE.z), gK = base(CASTLE.x, CASTLE.z);
  const T = {
    lift0: 0.22, lift1: 1.15, collapse0: 0.3, collapse1: 1.9,
    pour0: 2.98, pour1: 4.4, wet0: 3.08, wet1: 4.6,
    inset0: 3.45, inset1: 5.5, bridge0: 3.8, bridge1: 4.8,
    dump: [6.2, 6.6], pat: [6.75, 6.85], flip0: 6.92, flip1: 7.45, tap: [7.6, 7.75], lift: [7.95, 8.85],
    stamp: cfg.towers ?? [9.25, 9.7, 10.15, 10.6],
    wall0: 10.66, wallStep: 0.11, wallDur: 0.34,
    dig0: 10.9, dig1: 11.75, flag: 11.8,
    tide0: 12.15, tide1: 13.3, tideHold: 13.65, tide2: 17.0,
    ...(cfg.times || {}),
  };
  const TIDE = { peak: 0.142, after: 0.03, ...(cfg.tide || {}) };

  // ---- pieces: keep, 4 towers (BL, BR, FR, FL), 4 walls (back, right, front, left)
  const spots = [[-TW, -TW], [TW, -TW], [TW, TW], [-TW, TW]];
  const pieces = [{ id: "keep", kind: "tower", x: CASTLE.x, z: CASTLE.z, rot: 0, t: T.flip1, mound: 0.03, sigma: 0.17 }];
  spots.forEach(([x, z], k) => pieces.push({ id: `tower${k}`, kind: "tower", x, z, rot: 0, t: T.stamp[k], mound: 0.026, sigma: 0.16 }));
  const walls = [[0, -TW, 0], [TW, 0, PI / 2], [0, TW, 0], [-TW, 0, PI / 2]];
  walls.forEach(([x, z, rot], k) => pieces.push({ id: `wall${k}`, kind: "wall", x, z, rot, t: T.wall0 + k * T.wallStep, mound: 0.018, sigma: 0.12 }));
  for (const p of pieces) p.y = base(p.x, p.z);

  // ---- the tide: level(t) = sea + swell + one run-in
  const swell = (t) => 0.006 * Math.sin((TAU * t) / 3.3) + 0.0035 * Math.sin((TAU * t) / 1.9 + 1.3);
  const tide = (t) => {
    if (t <= T.tide0) return 0;
    if (t <= T.tide1) return TIDE.peak * ease.outQuad((t - T.tide0) / (T.tide1 - T.tide0));
    if (t <= T.tideHold) return TIDE.peak;
    return lerp(TIDE.peak, TIDE.after, ease.inOutSine((t - T.tideHold) / (T.tide2 - T.tideHold)));
  };
  const level = (t) => BEACH.sea + swell(t) + tide(t);
  const maxLevel = (t) => BEACH.sea + 0.0095 + tide(Math.min(t, T.tideHold));
  const peakLevel = level(13.4);
  // first time the water reaches height y (fixed 1 ms scan: identical in Node and the page to the millisecond)
  const arrival = (y) => {
    for (let i = 0; i <= 1400; i++) { const t = T.tide0 + i / 1000; if (level(t) >= y) return t; }
    return Infinity;
  };
  for (const p of pieces) p.arrive = arrival(p.y + 0.004);
  const pileArrive = arrival(gP + 0.004);
  const slumpAt = (i, t) => ease.inOutSine((t - (pieces[i].arrive + 0.06)) / 0.8);
  const moatFill = (t) => ease.inOutSine((t - (pieces[0].arrive + 0.1)) / 0.9);
  const pileFlat = (t) => ease.inOutSine((t - (pileArrive + 0.05)) / 0.9);

  // ---- bucket: origin at the centre of its (closed) bottom; upright = opening up. rz = -PI = upside down.
  const BK = [];
  const k = (t, p, r = [0, 0, 0], e) => BK.push({ t, p, r, e });
  k(0, [PILE.x, gP + 0.25, PILE.z], [0, 0, -PI]);
  k(T.lift0, [PILE.x, gP + 0.25, PILE.z], [0, 0, -PI]);
  k(0.85, [PILE.x, gP + 0.25 + 0.42, PILE.z], [0, 0, -PI], "inOutSine");
  k(1.75, [PILE.x + 0.62, 1.0, PILE.z - 0.2], [0, 0, -PI + 0.7], "inOutSine");
  k(2.3, [PILE.x + 0.5, 0.62, PILE.z + 0.02], [0, 0, -0.15], "inOutSine");
  k(2.62, [PILE.x + 0.26, gP + 0.41, PILE.z + 0.02], [0, 0, 0], "outCubic");
  k(T.pour0, [PILE.x + 0.25, gP + 0.42, PILE.z + 0.02], [0, 0, 1.8], "inOutSine");
  k(T.pour1, [PILE.x + 0.25, gP + 0.42, PILE.z + 0.02], [0, 0, 1.8]);
  k(4.75, [PILE.x + 0.28, gP + 0.41, PILE.z + 0.02], [0, 0, 0.15], "inOutSine");
  k(5.1, [PILE.x + 0.28, gP + 0.4, PILE.z + 0.02], [0, 0, 0], "inOutSine");
  k(5.5, [PILE.x + 0.28, gP + 0.4, PILE.z + 0.02], [0, 0, 0]);
  k(5.75, [PILE.x + 0.7, gK + 0.36, 0.08], [0, 0, 0], "inQuad");
  k(6.0, [CASTLE.x, gK, CASTLE.z], [0, 0, 0], "outCubic");
  k(T.flip0, [CASTLE.x, gK, CASTLE.z], [0, 0, 0]);
  k((T.flip0 + T.flip1) / 2, [CASTLE.x - 0.125, gK + 0.34, CASTLE.z], [0, 0, -PI / 2], "inQuad");
  k(T.flip1, [CASTLE.x, gK + 0.25, CASTLE.z], [0, 0, -PI], "outQuad");
  k(T.lift[0], [CASTLE.x, gK + 0.25, CASTLE.z], [0, 0, -PI]);
  k(T.lift[1], [CASTLE.x + 0.03, gK + 0.95, CASTLE.z - 0.02], [0, 0, -PI + 0.08], "inOutSine");
  T.stamp.forEach((ts, i) => {
    const [x, z] = spots[i], g = base(x, z);
    const prev = BK[BK.length - 1];
    if (i > 0) k((prev.t + ts) / 2, [(prev.p[0] + x) / 2, Math.max(prev.p[1], g + 0.25) + 0.26, (prev.p[2] + z) / 2], [0, 0, -PI], "outQuad");
    k(ts, [x, g + 0.25, z], [0, 0, -PI], i > 0 ? "inQuad" : "inOutCubic");
    k(ts + 0.06, [x, g + 0.25, z], [0, 0, -PI]);
  });
  const REST = { bucket: [0.84, base(0.84, 0.64), 0.64], spade: [1.2, base(1.2, 0.18) - 0.035, 0.18] };
  k(10.84, [-TW, base(-TW, TW) + 0.6, TW], [0, 0, -PI], "outQuad");
  k(11.1, [0.3, 0.78, 0.1], [0, 0, -PI / 2], "inOutSine");
  k(11.45, REST.bucket, [0, 0, 0], "inOutCubic");
  const bucketTaps = T.tap;
  const bucketAt = (t) => {
    const s = sampleKeys(BK, t);
    // a little wiggle before the lift (motion in the first second) and a jolt at each tap
    if (t > 0.02 && t < T.lift0) s.r[2] += 0.035 * Math.sin((t - 0.02) * 46) * Math.sin(((t - 0.02) / (T.lift0 - 0.02)) * PI);
    for (const tt of bucketTaps) if (t >= tt && t < tt + 0.12) s.p[1] -= 0.004 * Math.sin(((t - tt) / 0.12) * PI);
    for (const ts of T.stamp) if (t >= ts && t < ts + 0.06) s.p[1] -= 0.003 * Math.sin(((t - ts) / 0.06) * PI);
    const d0 = T.dump[0] - 0.04, d1 = T.dump[1] - 0.04;
    const fill = t < d0 ? 0 : t < d1 ? 0.55 * ease.outCubic((t - d0) / 0.14) : t < T.flip1 ? 0.55 + 0.45 * ease.outCubic((t - d1) / 0.14) : 0;
    return { ...s, fill, fillOn: t >= d0 && t < T.flip1 };
  };
  // the lip the water leaves from while pouring (bucket local (-rOpen, depth) rotated by rz)
  const pourPose = sampleKeys(BK, (T.pour0 + T.pour1) / 2);
  const lip = (() => {
    const a = pourPose.r[2], lx = -BUCKET.rOpen - 0.006, ly = BUCKET.depth;
    return [pourPose.p[0] + lx * Math.cos(a) - ly * Math.sin(a), pourPose.p[1] + lx * Math.sin(a) + ly * Math.cos(a), pourPose.p[2]];
  })();
  const impact = [PILE.x + 0.01, gP + CONE.H - 0.012, PILE.z];
  const streamCurve = (s) => [lerp(lip[0], impact[0], s), lip[1] + (impact[1] - lip[1]) * (0.2 * s + 0.8 * s * s), lerp(lip[2], impact[2], s)];
  const streamAt = (t) => {
    const head = clamp((t - T.pour0) / 0.14), tail = clamp((t - T.pour1) / 0.14);
    if (head <= tail + 1e-4) return null;
    return { s0: tail, s1: head };
  };

  // ---- spade (rotation order YXZ): origin = blade centre; carry pose = blade flat, shaft toward -x
  const CARRY = [-PI / 2, 0, PI / 2], DUMP = [-PI / 2 + 1.25, 0, PI / 2], STAND = [0.18, -2.2, 0];
  const SK = [];
  const s = (t, p, r = CARRY, e) => SK.push({ t, p, r, e });
  const D0 = T.dump[0], D1 = T.dump[1];
  s(0, [-1.7, 0.42, 0.05]);
  s(D0 - 0.6, [-0.95, 0.42, 0.05]);
  s(D0 - 0.12, [-0.03, 0.37, 0.02], CARRY, "outCubic");
  s(D0, [0.0, 0.35, 0.02], DUMP, "inOutSine");
  s(D0 + 0.2, [-0.68, 0.44, 0.06], CARRY, "inOutSine");
  s(D1 - 0.12, [-0.03, 0.37, 0.02], CARRY, "outCubic");
  s(D1, [0.0, 0.35, 0.02], DUMP, "inOutSine");
  s(T.pat[0] - 0.07, [0.0, 0.31, 0.01], CARRY, "inOutSine");
  s(T.pat[0], [0.0, 0.262, 0.01], CARRY, "inQuad");
  s(T.pat[0] + 0.05, [0.0, 0.3, 0.01], CARRY, "outQuad");
  s(T.pat[1], [0.0, 0.262, 0.01], CARRY, "inQuad");
  s(T.pat[1] + 0.06, [0.06, 0.33, 0.02], CARRY, "outQuad");
  s(T.flip0 + 0.18, [0.44, 0.44, 0.1], CARRY, "inOutSine");
  s(T.flip1, [0.44, 0.44, 0.1], CARRY);
  s(T.tap[0] - 0.06, [0.035, 0.31, 0.02], CARRY, "inOutSine");
  s(T.tap[0], [0.035, 0.258, 0.02], CARRY, "inQuad");
  s(T.tap[0] + 0.07, [0.035, 0.31, 0.02], CARRY, "outQuad");
  s(T.tap[1], [0.035, 0.258, 0.02], CARRY, "inQuad");
  s(T.tap[1] + 0.1, [0.08, 0.34, 0.02], CARRY, "outQuad");
  s(T.tap[1] + 0.3, [0.75, 0.45, 0.12], CARRY, "inOutSine");
  s(T.tap[1] + 0.6, REST.spade, STAND, "inOutCubic");
  s(10.62, REST.spade, STAND);
  // the moat loop (closed form between dig0 and dig1), then the rest pose stuck in the sand
  const phi0 = -PI / 2;
  const digPhi = (t) => phi0 + TAU * ease.inOutSine((t - T.dig0) / (T.dig1 - T.dig0));
  const digPose = (phi) => {
    const tilt = 0.55, r = MOAT.r - 0.005, x = CASTLE.x + r * Math.cos(phi), z = CASTLE.z + r * Math.sin(phi);
    return { p: [x, base(x, z) + 0.035, z], r: [tilt, PI / 2 - phi, 0] };
  };
  const d0 = digPose(phi0), d1 = digPose(phi0 + TAU);
  s(T.dig0, d0.p, d0.r, "inOutCubic");
  const SK2 = [{ t: T.dig1, p: d1.p, r: d1.r }, { t: 12.05, p: REST.spade, r: STAND, e: "inOutCubic" }];
  const spadeAt = (t) => {
    let pose;
    if (t <= T.dig0) pose = sampleKeys(SK, t);
    else if (t < T.dig1) pose = digPose(digPhi(t));
    else pose = sampleKeys(SK2, t);
    const clump = (t >= D0 - 0.6 && t < D0 + 0.03) || (t >= D0 + 0.2 && t < D1 + 0.03);
    const clumpK = t < T.dump[0] + 0.03 ? clamp((T.dump[0] + 0.03 - t) / 0.1) : clamp((T.dump[1] + 0.03 - t) / 0.1);
    return { ...pose, visible: t >= D0 - 0.6, clump: clump ? clumpK : 0 };
  };

  // ---- loose dry grains running down the flank (beat 1) and splash drops (beat 2)
  const collapseE = (t) => ease.outCubic((t - T.collapse0) / (T.collapse1 - T.collapse0));
  const grains = Array.from({ length: 110 }, (_, i) => {
    const t0 = T.collapse0 + 0.12 + R.next() * 1.45;
    return { t0, dur: 0.45 + R.next() * 0.45, th: R.next() * TAU, r0: 0.03 + R.next() * 0.08, f: 0.78 + R.next() * 0.25, sz: 0.75 + R.next() * 0.6 };
  });
  const grainAt = (i, t) => {
    const g = grains[i];
    if (t < g.t0 || t > g.t0 + g.dur + 0.25) return null;
    const P = pileShape(collapseE(t));
    const u = clamp((t - g.t0) / g.dur);
    const r = lerp(g.r0, P.R * g.f, ease.outQuad(u));
    const y = gP + pileHeight(r, P) + 0.005;
    const fade = 1 - clamp((t - g.t0 - g.dur) / 0.25);
    return { p: [PILE.x + r * Math.cos(g.th), y, PILE.z + r * Math.sin(g.th)], s: g.sz * fade };
  };
  const drops = Array.from({ length: 26 }, () => {
    const t0 = T.pour0 + 0.12 + R.next() * (T.pour1 - T.pour0 - 0.1);
    const th = R.next() * TAU, v = 0.35 + R.next() * 0.45, up = 0.55 + R.next() * 0.5;
    return { t0, th, v, up, sz: 0.6 + R.next() * 0.7 };
  });
  const dropAt = (i, t) => {
    const d = drops[i], tau = t - d.t0;
    if (tau < 0 || tau > 0.22) return null;
    const y = impact[1] + d.up * tau - 4.9 * tau * tau;
    return { p: [impact[0] + Math.cos(d.th) * d.v * tau, y, impact[2] + Math.sin(d.th) * d.v * tau], s: d.sz * (1 - tau / 0.3) };
  };

  // ---- flag: on the keep top; falls with the keep
  const flagAt = (t) => {
    const pop = t < T.flag ? 0 : ease.outBack(clamp((t - T.flag) / 0.35));
    const sk = slumpAt(0, t);
    return { scale: pop, slump: sk };
  };

  // ---- the ground state at t (scalars only); groundSample() turns it into heights per vertex
  const stateAt = (t) => {
    const e = collapseE(t);
    const P = pileShape(e);
    const wetR = t < T.wet0 ? 0 : (CONE.R + 0.08) * ease.outCubic((t - T.wet0) / (T.wet1 - T.wet0));
    const bite1 = ease.outCubic((t - (T.dump[0] - 0.5)) / 0.12), bite2 = ease.outCubic((t - (T.dump[0] + 0.25)) / 0.12);
    const dig = t < T.dig0 ? 0 : t >= T.dig1 ? TAU + 0.4 : digPhi(t) - phi0;
    const slumps = pieces.map((_, i) => slumpAt(i, t));
    const lv = level(t);
    return {
      t, P, wetR, bite1, bite2, dig, moatFill: moatFill(t), pileFlat: pileFlat(t),
      mounds: pieces.map((p, i) => p.mound * smoothstep(0.25, 1.0, slumps[i])),
      broad: 0.048 * smoothstep(0.25, 1.0, slumps.reduce((a, b) => a + b, 0) / slumps.length),
      level: lv, maxLevel: maxLevel(t), peakLevel, residue: smoothstep(13.55, 14.15, t),
      surge: smoothstep(T.tide0, T.tide0 + 0.3, t) * (1 - smoothstep(T.tideHold, T.tide2, t)),
    };
  };

  // ---- events (sound)
  const ev = [];
  const E = (kind, t, x = {}) => ev.push({ kind, t: Math.round(t * 1000) / 1000, ...x });
  E("bed", 0, { dur: 15 });
  [0.15, 3.4, 6.7, 10.0].forEach((t) => E("surf", t));
  E("lift", T.lift0 + 0.04);
  E("hiss", T.collapse0 + 0.05, { dur: 1.7 });
  for (let i = 0; i < 7; i++) E("patter", T.collapse0 + 0.25 + i * 0.21 + R.next() * 0.06);
  E("move", 1.95, { dur: 0.6 });
  E("pourStart", T.pour0);
  for (let i = 0; i < 12; i++) E("pour", T.pour0 + 0.04 + i * 0.088);
  E("inset", T.inset0);
  E("bridge", T.bridge0 + 0.1);
  E("move", 5.45, { dur: 0.6 });
  T.dump.forEach((t) => E("dump", t + 0.04));
  T.pat.forEach((t) => E("pat", t));
  E("flip", T.flip0 + 0.02);
  E("land", T.flip1);
  T.tap.forEach((t) => E("tap", t));
  E("suck", T.lift[0] + 0.08);
  E("reveal", T.lift[0] + 0.26, { hero: true });
  T.stamp.forEach((t, i) => E("stamp", t, { i }));
  pieces.filter((p) => p.kind === "wall").forEach((p) => E("wall", p.t + 0.04));
  E("dig", T.dig0, { dur: T.dig1 - T.dig0 });
  E("flag", T.flag);
  E("wave", T.tide0 - 0.25, { dur: 1.4 });
  pieces.forEach((p, i) => E("slump", p.arrive + 0.12, { i }));
  E("recede", T.tideHold + 0.05, { dur: 1.3 });
  E("fizz", 13.95, { dur: 1.0 });
  ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));

  return {
    T, TIDE, pieces, spots, gP, gK, lip, impact, REST,
    bucketAt, spadeAt, streamCurve, streamAt, grains, grainAt, drops, dropAt, flagAt,
    level, maxLevel, peakLevel, slumpAt, moatFill, pileFlat, collapseE, stateAt,
    events: ev,
    insetAt: (t) => ({
      on: t >= T.inset0 - 0.01 && t <= T.inset1 + 0.01,
      a: Math.round(clamp(Math.min((t - T.inset0) / 0.25, (T.inset1 - t) / 0.25)) * 100) / 100,
      u: Math.round(ease.inOutSine((t - T.bridge0) / (T.bridge1 - T.bridge0)) * 50) / 50,
    }),
  };
}

/**
 * groundSample(x, z, b, n1, n2, st, out) -> out = [height, wet (0 dry .. .55 damp .. 1 wet), foam (0..1), fresh heap (0..1)]
 * b = base(x, z) (precomputed), n1/n2 = static per-vertex noise in [0, 1], st = plan.stateAt(t).
 */
export function groundSample(x, z, b, n1, n2, st, pieces, out) {
  let h = b, wet = 0, fresh = 0;
  // the heap
  const dxP = x - PILE.x, dzP = z - PILE.z, rP = Math.sqrt(dxP * dxP + dzP * dzP);
  if (rP < 0.5) {
    let hp = pileHeight(rP, st.P);
    if (st.wetR > 0) {
      const d = smoothstep(st.wetR + 0.02, st.wetR - 0.06, rP + 0.012 * (n2 - 0.5));
      wet = Math.max(wet, 0.58 * d);
      if (hp > 0) hp -= 0.01 * d * Math.exp(-(rP * rP) / 0.004);
    }
    if (hp > 0) {
      hp += 0.004 * (n1 - 0.5) * Math.min(1, hp / 0.02);
      // two scoops taken by the spade (right flank)
      const bx = x - (PILE.x + 0.12), bz = z - (PILE.z + 0.06), b2x = x - (PILE.x + 0.1), b2z = z - (PILE.z - 0.07);
      const s1 = st.bite1 * 0.045 * Math.exp(-(bx * bx + bz * bz) / 0.0036), s2 = st.bite2 * 0.04 * Math.exp(-(b2x * b2x + b2z * b2z) / 0.0032);
      if (s1 + s2 > 0.002) wet = Math.max(wet, 0.55 * smoothstep(0.002, 0.015, s1 + s2));
      hp = Math.max(0, hp - s1 - s2);
      fresh = smoothstep(0.002, 0.02, hp);
      h += hp * (1 - 0.62 * st.pileFlat);
    }
  }
  // the moat (dug where the spade has passed) + a little spoil bank outside it
  const dxC = x - CASTLE.x, dzC = z - CASTLE.z, rC = Math.sqrt(dxC * dxC + dzC * dzC);
  if (st.dig > 0 && Math.abs(rC - MOAT.r) < 0.16) {
    let ang = Math.atan2(dzC, dxC) - -Math.PI / 2;
    ang = ((ang % TAU) + TAU) % TAU;
    const dug = smoothstep(ang - 0.02, ang + 0.3, st.dig);
    const q = (rC - MOAT.r) / MOAT.half;
    const keep = 1 - st.moatFill;
    if (Math.abs(q) < 1) {
      const prof = (1 - q * q) * (1 - q * q);
      h -= MOAT.depth * prof * dug * keep;
      wet = Math.max(wet, 0.58 * dug * smoothstep(0.0, 0.5, prof));
    }
    const qs = (rC - (MOAT.r + MOAT.half + 0.03)) / 0.04;
    h += MOAT.spoil * Math.exp(-qs * qs) * dug * keep * (0.7 + 0.6 * n1);
  }
  // the smooth mound the tide leaves where the pieces were
  const h0 = h;
  if (st.broad > 0) h += st.broad * Math.exp(-(rC * rC) / 0.26);
  for (let i = 0; i < pieces.length; i++) {
    const m = st.mounds[i];
    if (m <= 0) continue;
    const p = pieces[i];
    let d2;
    if (p.kind === "wall") {
      const ax = Math.cos(p.rot), az = -Math.sin(p.rot);
      const px = x - p.x, pz = z - p.z;
      const along = clamp(px * ax + pz * az, -0.27, 0.27);
      const qx = px - ax * along, qz = pz - az * along;
      d2 = qx * qx + qz * qz;
    } else {
      const px = x - p.x, pz = z - p.z;
      d2 = px * px + pz * pz;
    }
    const s2 = p.sigma * p.sigma;
    if (d2 < 9 * s2) h += m * Math.exp(-d2 / s2);
  }
  // water: the sea band, everything the tide reached, the foam line and the swash mark it leaves
  const seaWet = smoothstep(BEACH.sea + 0.035, BEACH.sea - 0.005, b);
  const waveWet = smoothstep(st.maxLevel + 0.004, st.maxLevel - 0.004, h0);
  wet = Math.max(wet, seaWet, waveWet);
  const fw = 0.0045 + 0.004 * st.surge;
  const dl = (h - st.level) / fw;
  let foam = Math.exp(-dl * dl) * (0.45 + 0.55 * n2) * (h > st.level - 0.01 ? 1 : 0.4);
  const dr = (h0 - st.peakLevel + 0.002) / 0.0035;
  foam = Math.max(foam, st.residue * Math.exp(-dr * dr) * smoothstep(0.25, 0.75, n2) * smoothstep(st.level - 0.002, st.level + 0.004, h) * (1 - smoothstep(0.002, 0.006, h - h0)));
  out[0] = h; out[1] = wet; out[2] = foam; out[3] = fresh * (1 - Math.min(1, wet * 2));
  return out;
}

/** fingerprint(plan) -> short hex of the event list and key arrival times (recorded in the demo, checked in Node + page) */
export function fingerprint(plan) {
  const s = plan.events.map((e) => `${e.kind}@${e.t}`).join(",") + "|" + plan.pieces.map((p) => p.arrive.toFixed(3)).join(",");
  return hashString(s).toString(16).padStart(8, "0");
}
