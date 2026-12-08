// styles/zipper/teeth.js — the zipper planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (SCORE, camera fits), so every tooth pose and every
// click come from the same numbers.
//
// Model (exact plan + closed-form shapes; tooth seating is art-directed):
//  * Two rows of identical teeth. Row A (lateral side -1) has tooth i at x = i * pitch; row B (side +1) at
//    x = (i + 0.5) * pitch: the rows sit half a step apart. Row B's tooth is row A's mirrored across the centre line,
//    so every tooth has its BUMP on the +x face and its HOLLOW on the -x face, both on the centre line: engaged, the
//    bump of each tooth seats in the hollow of the next tooth of the other row (A0 > B0 > A1 > B1 ...).
//  * The slider position s(t) comes from a key plan (monotone eased segments + holds). A tooth's pose depends only on
//    d = x - s (its distance ahead of the slider's throat): behind the throat (d <= 0) it is engaged (row line on the
//    centre line); ahead of it the row line leaves the centre as the closed form off(d) = M (1 - exp(-(d / lambda)^2))
//    — C1, flat at the throat, the channel inside the slider, then the open "Y" spreading to M. Teeth turn with the
//    row line (yaw = its slope). In the last stretch before the throat each tooth hops up and tilts its head over its
//    neighbour, then drops so its bump falls into the hollow (art-directed seat).
//  * Tooth k is engaged iff d < ENGAGE: an integer crossing. Each crossing time (s(t) = x_k - ENGAGE) is solved by
//    bisection inside its monotone segment and becomes one click in the SCORE. The picture never needs the decision.

import { ease as E } from "../../kit/time.js";

export const ZIP = {
  N: 18,              // teeth per row
  pitch: 1,           // same-row spacing (world units; the set is a giant macro)
  tooth: {
    jawU: -0.66,      // tooth outline in its local frame: u = across (+ toward the other row), v = along +x
    tipU: 0.36,
    halfW: 0.235,     // half width along x (rows interleave every 0.5: 0.03 clearance)
    bumpU: 0.0, bumpR: 0.085,
    hollowR: 0.1,
    y0: 0.06, thick: 0.24, bevel: 0.035,
  },
  tape: { edgeU: -0.5, width: 3.4, y: 0.03, bead: 0.075 },
  spread: { M: 1.8, lambda: 3.17 },
  seat: { c: 0.8, w: 0.62, lift: 0.24, tilt: 0.42 },
  ENGAGE: 0.18,
  slider: {
    back: -0.55, front: 2.75,     // along x, relative to the throat s
    wall: 0.1, clear: 0.1,        // side walls just outside the jaws
    plateY: 0.66, plateT: 0.13,
    wedge: { apex: 1.75, front: 2.8, half: 0.46 },
    lug: { d: 0.55, h: 0.2 },
    tab: { len: 2.5, w: 0.95, t: 0.1 },
  },
  bottomStop: -0.72,
  topStop: 18.02,
};

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** off(d): row-line distance from the centre line at distance d ahead of the throat (0 behind it) */
export const off = (d, Z = ZIP) => (d <= 0 ? 0 : Z.spread.M * (1 - Math.exp(-((d / Z.spread.lambda) ** 2))));
/** slope d off / d d */
export const offSlope = (d, Z = ZIP) => {
  if (d <= 0) return 0;
  const L = Z.spread.lambda;
  return Z.spread.M * ((2 * d) / (L * L)) * Math.exp(-((d / L) ** 2));
};
/** compact bump (1 - u^2)^2, zero outside |u| < 1 */
const bump = (u) => (Math.abs(u) >= 1 ? 0 : (1 - u * u) ** 2);

/** toothX(row, i): x of tooth i of row 0 (A) or 1 (B) */
export const toothX = (row, i, Z = ZIP) => (i + (row ? 0.5 : 0)) * Z.pitch;
export const sideOf = (row) => (row ? 1 : -1);

/**
 * toothPose(row, i, s) -> { x, z, y, yaw, tilt, d, engaged }
 * z = lateral position of the tooth's local origin (on the row line); yaw = rotation about +y of the local frame;
 * tilt = head-up rotation about the row line; y = lift.
 */
export function toothPose(row, i, s, Z = ZIP) {
  const x = toothX(row, i, Z), d = x - s, sd = sideOf(row);
  const o = off(d, Z), sl = offSlope(d, Z);
  const b = bump((d - Z.seat.c) / Z.seat.w);
  return {
    x, d,
    z: sd * o,
    y: Z.seat.lift * b,
    yaw: Math.atan(sl) * sd, // the row line leans away from the centre as x grows
    tilt: Z.seat.tilt * b,
    engaged: d < Z.ENGAGE,
  };
}

/** rowLine(row, x, s) -> { z, slope }: the row line at any x (tapes, stops) */
export const rowLine = (row, x, s, Z = ZIP) => ({ z: sideOf(row) * off(x - s, Z), slope: sideOf(row) * offSlope(x - s, Z) });

/** slider outline half width at d (relative to the throat): hugs the jaws of the converging rows */
export const sliderHalf = (d, Z = ZIP) => off(Math.max(0, d), Z) - Z.tooth.jawU + Z.slider.clear + Z.slider.wall;

/**
 * createPlan({ keys, tab, ghost }) -> plan
 *   keys:  [{ t, s, ease? }]  slider throat position; each segment arrives at its key with `ease` (default inOutSine)
 *   tab:   [{ t, a, ease? }]  pull-tab hinge angle (rad, 0 = lying forward along +x, PI = lying back along -x)
 *   ghost: { on, in, off, out } the cutaway window (top plate + tab fade to a ghost)
 *   guides: { on, in, off, out } the half-step guide dashes
 */
export function createPlan(cfg, Z = ZIP) {
  const keys = cfg.keys;
  const keyed = (K, field) => (t) => {
    if (t <= K[0].t) return K[0][field];
    for (let j = 1; j < K.length; j++) {
      if (t <= K[j].t) {
        const a = K[j - 1], b = K[j];
        const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
        const f = E[b.ease ?? "inOutSine"] ?? E.inOutSine;
        return a[field] + (b[field] - a[field]) * f(clamp01(u));
      }
    }
    return K[K.length - 1][field];
  };
  const sAt = keyed(keys, "s");
  const tabAt = keyed(cfg.tab, "a");
  const windowAt = (G) => (t) => {
    if (!G) return 0;
    const a = clamp01((t - G.on) / G.in), b = 1 - clamp01((t - G.off) / G.out);
    return E.inOutSine(Math.min(a, b));
  };
  const ghostAt = windowAt(cfg.ghost);
  const guidesAt = windowAt(cfg.guides);

  // every tooth crossing of the engage line, segment by segment (integer-indexed; times by bisection)
  const teeth = [];
  for (let row = 0; row < 2; row++) for (let i = 0; i < Z.N; i++) teeth.push({ row, i, x: toothX(row, i, Z) });
  const events = [];
  for (let j = 1; j < keys.length; j++) {
    const a = keys[j - 1], b = keys[j];
    if (a.s === b.s) continue;
    const dir = b.s > a.s ? 1 : -1;
    const lo = Math.min(a.s, b.s), hi = Math.max(a.s, b.s);
    events.push({ kind: "run", t: a.t, dur: b.t - a.t, dir, dist: hi - lo });
    for (const th of teeth) {
      const target = th.x - Z.ENGAGE; // s at which this tooth crosses
      if (!(target > lo && target <= hi)) continue;
      let t0 = a.t, t1 = b.t;
      for (let it = 0; it < 48; it++) {
        const m = (t0 + t1) / 2;
        const past = dir > 0 ? sAt(m) >= target : sAt(m) <= target;
        if (past) t1 = m; else t0 = m;
      }
      const t = Math.round(t1 * 1e4) / 1e4;
      const h = 1e-3, v = Math.abs(sAt(t + h) - sAt(t - h)) / (2 * h);
      events.push({ kind: dir > 0 ? "seat" : "peel", t, row: th.row, i: th.i, speed: v });
    }
  }
  // tab flips (integer: one per key whose angle changes side)
  for (let j = 1; j < cfg.tab.length; j++) {
    const a = cfg.tab[j - 1], b = cfg.tab[j];
    if ((a.a < Math.PI / 2) !== (b.a < Math.PI / 2)) events.push({ kind: "flip", t: a.t, dur: b.t - a.t });
  }
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((p, q) => p.t - q.t);

  const engagedCount = (s) => teeth.filter((th) => th.x - s < Z.ENGAGE).length;
  return { cfg, Z, sAt, tabAt, ghostAt, guidesAt, events, teeth, engagedCount, toothPose: (row, i, s) => toothPose(row, i, s, Z) };
}

/** fingerprint(plan) -> short hex of the event list + sampled slider (compare Node and page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const e of plan.events) { mix(e.t); mix(e.i ?? -1); mix(e.row ?? -1); }
  for (let t = 0; t <= 15; t += 0.25) { mix(plan.sAt(t)); mix(plan.tabAt(t)); mix(plan.ghostAt(t)); mix(plan.guidesAt(t)); }
  return h.toString(16).padStart(8, "0");
}
