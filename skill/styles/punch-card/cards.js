// styles/punch-card/cards.js — the punch-card planner (pure: no THREE, no window, no DOM; Node-safe).
//
// A chain of cards, one row of 8 hole positions per card, read one card per cycle. Everything that moves is a closed
// form of t read from a cycle plan:
//   adv(t)        cards advanced so far (eased steps)       -> every card's place on the chain path (exact arclength)
//   dropU(t)      needle carriage 0..1                       -> needle i falls; it stops on the card unless bit = 1
//   liftU(t)      griffe 0..1                                -> hook i rises with the griffe iff bit = 1
//   woven(t)      rows beaten into the strip (eased)         -> the cloth slides forward one row per cycle
// Card k carries MOTIF row (8 - k mod 9): the motif is read bottom row first, so the finished strip shows it upright to
// a camera at the cloth's front. All decisions are integer table look-ups (bits) or plan times: Node (sound) and the
// page (picture) agree; fingerprint() is recorded in the demo and checked in both.
import { ease, clamp } from "../../kit/time.js";

// ---------------------------------------------------------------- geometry (one column pitch P = 1.2 units)
export const CARD = {
  cols: 8,
  lead: 2,                // blank leader cards before the first command card (they feed through unread)
  P: 1.2,                 // column pitch (x)
  Yc: 2.2,                // underside of a card on the reader / top run
  W: 12.0,                // card width (across, x)
  L: 1.85,                // card length (along the feed)
  pitch: 2.0,             // chain pitch (card + lacing gap)
  T: 0.045,               // card thickness
  holeR: 0.27,            // command hole radius
  pegX: 5.3, pegR: 0.15,  // peg holes near the ends (centre line)
  laceX: [4.55, 3.85], laceR: 0.075, laceIn: 0.2, // lacing holes near the leading / trailing edges
  path: { z0: -44, zB: 0.95, R: 0.9, yEnd: -10 },
  kMin: -7, kMax: 24,     // cards that exist (k = 0 is the first card read)
  needle: { tip0: 2.75, len: 2.75, shallow: 0.47, deep: 1.18, bead: 0.8, barY: 3.98, barH: 0.32 },
  hook: { bottom: 5.95, body: 0.95, wire: 1.35, lift: 1.1, griffeY: 7.92, tilt: 0.15 },
  cloth: { zF: 3.05, cell: 1.2, rows: 9, y: 0.13 },
};
export const COLS = CARD.cols;
export const colX = (i, C = CARD) => (i - (C.cols - 1) / 2) * C.P;

// a 9-row diamond inside a dotted border; consecutive rows always differ (a new hook set every card)
export const MOTIF = [
  "#.#..#.#",
  "...##...",
  "..####..",
  ".##..##.",
  "##.##.##",
  ".##..##.",
  "..####..",
  "...##...",
  "#.#..#.#",
];
const NR = MOTIF.length;
/** bits of card k: cards before CARD.lead are blank leaders; card `lead` carries the motif's bottom row */
export function cardBits(k, C = CARD) {
  const j = k - C.lead;
  if (j < 0) return new Array(C.cols).fill(0);
  const r = NR - 1 - (j % NR);
  return MOTIF[r].split("").map((c) => (c === "#" ? 1 : 0));
}

// ---------------------------------------------------------------- chain path (y, z) by exact arclength
const PA = CARD.path;
export const LEN1 = PA.zB - PA.z0;            // straight top run
export const LEN2 = (PA.R * Math.PI) / 2;      // quarter turn down at the front of the reader
/** pathPoint(s) -> [y, z] on the card-underside line; s = 0 at z0 */
export function pathPoint(s, C = CARD) {
  const p = C.path;
  if (s <= LEN1) return [C.Yc, p.z0 + s];
  if (s <= LEN1 + LEN2) {
    const f = (s - LEN1) / p.R;
    return [C.Yc - p.R + p.R * Math.cos(f), p.zB + p.R * Math.sin(f)];
  }
  return [C.Yc - p.R - (s - LEN1 - LEN2), p.zB + p.R];
}
/** arclength of the leading-edge-at-rest for the card sitting on the reader (card centre at z = 0) */
export const S_STATION = -CARD.L / 2 - PA.z0;

/** card pose from its trailing-edge arclength a: chord between the path points at a and a + L */
export function cardPose(a, C = CARD) {
  const [y0, z0] = pathPoint(a, C), [y1, z1] = pathPoint(a + C.L, C);
  const dy = y1 - y0, dz = z1 - z0, n = Math.hypot(dy, dz) || 1;
  const u = [dy / n, dz / n];          // feed direction (y, z)
  const up = [u[1], -u[0]];             // card normal (y, z): (1,0) on the top run, (0,1) hanging down
  return { c: [(y0 + y1) / 2, (z0 + z1) / 2], u, up };
}

// ---------------------------------------------------------------- the cycle plan
const seg = (t, w, e = "inOutSine") => (w ? ease[e](clamp((t - w[0]) / Math.max(1e-6, w[1] - w[0]))) : 0);

/**
 * createPlan({ cycles, extraEvents }) -> plan
 * cycles[c] (reads card c): { step:[t0,t1], drop:[t0,t1], rise:[t0,t1]|null, lift:[t0,t1], lower:[t0,t1]|null,
 *                              pulse: dur|0, slow?: bool }
 */
export function createPlan({ cycles, extraEvents = [] }, C = CARD) {
  const N = C.needle, H = C.hook;
  const advAt = (t) => {
    let a = 0;
    for (const c of cycles) a += seg(t, c.step, "inOutCubic");
    return a;
  };
  const cycleAt = (t) => {
    // the cycle whose reading window holds t (its card sits on the reader)
    for (let i = cycles.length - 1; i >= 0; i--) if (cycles[i].drop && t >= cycles[i].drop[0] - 1e-9) return i;
    return -1;
  };
  const dropAt = (t) => {
    const i = cycleAt(t);
    if (i < 0) return { i, u: 0 };
    const c = cycles[i];
    const down = clamp((t - c.drop[0]) / (c.drop[1] - c.drop[0]));
    const up = c.rise ? seg(t, c.rise, "inOutSine") : 0;
    return { i, u: Math.max(0, down * down - up) }; // falls (inQuad), lifted back out by the carriage
  };
  const liftAt = (t) => {
    const i = cycleAt(t);
    if (i < 0) return { i, u: 0 };
    const c = cycles[i];
    return { i, u: Math.max(0, seg(t, c.lift, "inOutCubic") - (c.lower ? seg(t, c.lower, "inOutSine") : 0)) };
  };
  /** needle i drop (units down from rest) at t: all fall together, the ones over solid card stop on it */
  const needleDrop = (col, t) => {
    const { i, u } = dropAt(t);
    if (i < 0) return 0;
    const bit = cardBits(i)[col];
    const d = u * N.deep;
    return bit ? d : Math.min(d, N.shallow);
  };
  const hookLift = (col, t) => {
    const { i, u } = liftAt(t);
    if (i < 0) return 0;
    return cardBits(i)[col] ? u * H.lift : 0;
  };
  const griffeLift = (t) => liftAt(t).u * H.lift;
  /** rows beaten in: one per cycle, slid in over the second half of its lift */
  const wovenAt = (t) => {
    let w = 0;
    for (const c of cycles) if (c.lift) w += seg(t, [c.lift[0] + 0.45 * (c.lift[1] - c.lift[0]), c.lift[1] + 0.25 * (c.lift[1] - c.lift[0])], "inOutSine");
    return w;
  };
  /** signal pulse up the link of column col: { p: 0..1 travel, glow: 0..1 } */
  const pulseAt = (col, t) => {
    const i = cycleAt(t);
    if (i < 0) return { p: 0, glow: 0 };
    const c = cycles[i];
    if (!c.pulse || !cardBits(i)[col]) return { p: 0, glow: 0 };
    const t0 = c.lift[0] - c.pulse;
    if (t < t0) return { p: 0, glow: 0 };
    const p = ease.inOutSine(clamp((t - t0) / c.pulse));
    const end = c.lower ? c.lower[0] : Infinity;
    const glow = clamp((t - t0) / 0.12) * (1 - clamp((t - end) / 0.3));
    return { p, glow };
  };

  // ---- events (sound): closed forms of the plan times; integer column indices
  const events = [];
  cycles.forEach((c, i) => {
    const bits = cardBits(i);
    events.push({ kind: "step", t: c.step[0], dur: c.step[1] - c.step[0], i, slow: !!c.slow });
    events.push({ kind: "seat", t: c.step[1], i });
    if (!c.drop) return; // a leader card: fed through, not read
    const tHit = c.drop[0] + Math.sqrt(N.shallow / N.deep) * (c.drop[1] - c.drop[0]); // inQuad reaches `shallow`
    for (let col = 0; col < COLS; col++) {
      if (bits[col]) events.push({ kind: "through", t: c.drop[1], i, col, slow: !!c.slow });
      else events.push({ kind: "stop", t: tHit, i, col, slow: !!c.slow });
    }
    if (c.pulse) for (let col = 0; col < COLS; col++) if (bits[col]) events.push({ kind: "pulse", t: c.lift[0] - c.pulse, dur: c.pulse, i, col, slow: !!c.slow });
    const lifted = bits.map((b, col) => (b ? col : -1)).filter((x) => x >= 0);
    lifted.forEach((col, j) => events.push({ kind: "lift", t: c.lift[0] + (c.slow ? j * 0.07 : 0), i, col, n: lifted.length, slow: !!c.slow }));
    events.push({ kind: "beat", t: c.lift[1] + 0.25 * (c.lift[1] - c.lift[0]), i, slow: !!c.slow });
    if (c.lower) events.push({ kind: "lower", t: c.lower[0], dur: c.lower[1] - c.lower[0], i });
  });
  for (const e of extraEvents) events.push({ ...e });
  events.sort((a, b) => a.t - b.t || (a.col ?? -1) - (b.col ?? -1));

  return { cycles, advAt, cycleAt, dropAt, liftAt, needleDrop, hookLift, griffeLift, wovenAt, pulseAt, events };
}

/** bit of column col on the card currently on the reader (0 when none) */
export const cardBitAt = (plan, col, t) => { const i = plan.cycleAt(t); return i < 0 ? 0 : cardBits(i)[col]; };

/** trailing-edge arclength of card k at t */
export const cardArc = (plan, k, t, C = CARD) => S_STATION + (plan.advAt(t) - 1 - k) * C.pitch;

/** fingerprint(plan) -> short hex of the events + sampled state (compare Node and page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const e of plan.events) { mix(e.t); mix(e.i ?? -1); mix(e.col ?? -1); }
  for (let t = 0; t <= 15; t += 0.25) {
    mix(plan.advAt(t)); mix(plan.griffeLift(t)); mix(plan.wovenAt(t));
    for (let c = 0; c < COLS; c++) { mix(plan.needleDrop(c, t)); mix(plan.hookLift(c, t)); }
  }
  return h.toString(16).padStart(8, "0");
}
