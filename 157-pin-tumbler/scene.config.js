// scene.config.js — 157-pin-tumbler: "The right key lines it up" (style "pin-tumbler").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a scrape while a key slides, a tick each time a pin tip
// crosses a peak between cuts, a seat click, a blocked clack at every failed twist, a low "miss" blip when the red
// markers appear, five rising marimba notes as the shear line lights ring by ring, the turn, the stop and the bolt.
import { STYLE_SPEC as S } from "./_atlas/styles/pin-tumbler/spec.js";
import { createPlan, fingerprint, LOCK as LK, stationX } from "./_atlas/styles/pin-tumbler/bitting.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "157-pin-tumbler";
export const STYLE = "pin-tumbler";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 157: times + labels verbatim)
export const BEATS = [
  { id: "rest", t: 0, dur: 3, label: "Five pins block the turn" },
  { id: "lift", t: 3, dur: 3, label: "A key lifts every pin" },
  { id: "wrong", t: 6, dur: 3, label: "Wrong key: the gaps miss" },
  { id: "right", t: 9, dur: 3, label: "Right key: one clean line" },
  { id: "turn", t: 12, dur: 3, label: "Now the plug can turn" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`157: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below, fully in by b.t + LAG.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (bitting.js)
export const CODE = [2, 5, 1, 4, 3];   // the lock: key pin lengths L0 + c*q
export const WRONG = [5, 1, 4, 0, 6];  // gaps land at Rp + (c - b)*q: below, above, below, above, below
const FULL = LK.key.tipFull;
const T = { attempt1: 0.3, attempt2: 1.5, wrongIn: [3.0, 5.4], jam1: 6.45, jam2: 7.3, wrongOut: [8.0, 8.9], rightIn: [9.0, 10.5], glow: 10.55, turn: [12.4, 13.5] };
export const TIMES = T;
export const PLAN = createPlan({
  code: CODE,
  keys: [
    {
      id: "wrong", bitting: WRONG, show: [T.wrongIn[0], 8.95],
      segs: [
        { t0: T.wrongIn[0], t1: T.wrongIn[1], x0: -0.3, x1: FULL, e: "inOutSine" },
        { t0: T.wrongOut[0], t1: T.wrongOut[1], x0: FULL, x1: -1.6, e: "inCubic" },
      ],
    },
    { id: "right", bitting: CODE, show: [T.rightIn[0], 1e9], segs: [{ t0: T.rightIn[0], t1: T.rightIn[1], x0: -0.32, x1: FULL, e: "outCubic" }] },
  ],
  attempts: [
    { t: T.attempt1, dur: 0.7, amp: -0.12 },
    { t: T.attempt2, dur: 0.7, amp: -0.12 },
    { t: T.jam1, dur: 0.7, amp: -0.14 },
    { t: T.jam2, dur: 0.7, amp: -0.14 },
  ],
  turn: { t0: T.turn[0], t1: T.turn[1], angle: -Math.PI / 2, key: "right" },
  bolt: { from: 0.45, to: 1 },
  markers: { t0: 6.0, t1: 8.05, fade: 0.2 },
  glow: { t: T.glow, sweep: 0.32, hold: 12.7, fall: 0.8 },
  extraEvents: [{ kind: "move", t: 8.05, dur: 0.9 }, { kind: "move", t: 12.0, dur: 1.3 }, { kind: "hero", t: 13.6 }],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "d3202986";
export const PLAN_HASH_NOW = fingerprint(PLAN, DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__pinHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`157-pin-tumbler: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov, L = LK.L;
const WIN = { x0: -0.93, x1: 0.93, y0: -0.6, y1: 0.9 };
const X0 = stationX(0), X4 = stationX(LK.N - 1);
const box = (x0, y0, x1, y1, z0 = -0.27, z1 = 0.06) => ({ box: [[x0, y0, z0], [x1, y1, z1]] });
const LOCKBOX = box(-LK.flange.t, -LK.Rh - 0.05, L + LK.boltCase.x1, LK.yTop);
const S1 = fitShot(LOCKBOX, { azimuth: -0.34, elevation: 0.13, fov, window: WIN, fill: 0.97 });
const S1b = fitShot(box(-0.05, -0.29, L + 0.12, LK.yTop), { azimuth: -0.3, elevation: 0.12, fov, window: WIN, fill: 1.0 });
const S2 = fitShot(box(-0.3, -0.08, L - 0.04, LK.yTop - 0.02), { azimuth: -0.62, elevation: 0.12, fov, window: WIN, fill: 1.0 });
const M3 = fitShot(box(X0 - 0.075, -0.1, X4 + 0.075, LK.yTop - 0.03, -0.05, 0.05), { azimuth: -0.2, elevation: 0.05, fov, window: WIN, fill: 1.0 });
const W4 = fitShot(box(-0.3, -0.08, L - 0.04, LK.yTop - 0.02), { azimuth: -0.58, elevation: 0.12, fov, window: WIN, fill: 1.0 });
const M4 = fitShot(box(X0 - 0.075, -0.1, X4 + 0.075, LK.yTop - 0.03, -0.05, 0.05), { azimuth: -0.1, elevation: 0.06, fov, window: WIN, fill: 1.0 });
const HERO = fitShot(box(-LK.uShoulder + LK.key.tipFull - 0.36, -LK.Rh - 0.06, L + LK.bolt.x1 + LK.bolt.throw, LK.yTop, -0.27, 0.2), { azimuth: -0.28, elevation: 0.24, fov, window: { x0: -0.96, x1: 0.96, y0: -0.92, y1: 0.9 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1, S1b, S2, M3, W4, M4, HERO };
export const CAMERA = [
  { t: 0, ...key(S1) },
  { t: 2.0, ...key(S1b), ease: "inOutSine" },
  { t: 2.95, ...key(S2), ease: "inOutSine" },
  { t: 5.5, ...key(S2) },
  { t: 6.25, ...key(M3), ease: "inOutSine" },
  { t: 8.05, ...key(M3) },
  { t: 8.95, ...key(W4), ease: "inOutSine" },
  { t: 9.55, ...key(W4) },
  { t: 10.45, ...key(M4), ease: "inOutSine" },
  { t: 12.0, ...key(M4) },
  { t: 13.3, ...key(HERO), ease: "inOutCubic" },
  { t: DURATION, ...key(HERO) },
];

// ---------------------------------------------------------------- framing gate: the pins and the line never under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  [{ id: "pins", box: [[X0 - LK.rPin, -0.06, -0.03], [X4 + LK.rPin, LK.yCt, 0.03]], required: true }],
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, safe: 0.97, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.PIN_NOGATE) {
  throw new Error(`157-pin-tumbler framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const NOTES = [523.25, 659.25, 783.99, 1046.5, 1318.51];
const VOICES = {
  slide: (e) => e.dir > 0
    ? [{ type: "penScratch", dur: e.dur * 0.9, speed: 1.4, pitch: 1.6, gain: 0.09 }]
    : [{ type: "whoosh", dir: "out", dur: 0.7, pitch: 1.3, gain: 0.14 }, { type: "penScratch", dur: 0.5, speed: 2, pitch: 1.8, gain: 0.07 }],
  tick: (e) => [{ type: "tick", dur: 0.02, pitch: 1.1 + 0.12 * e.pin, gain: SND.tick.gain * (e.key === "right" ? 1 : 0.85) }],
  seat: (e) => [{ type: "clack", dur: 0.1, pitch: 1.2, gain: 0.4 }, { type: "click", dur: 0.03, pitch: 1.6, gain: 0.3 }],
  blocked: () => [{ type: "clack", dur: 0.12, pitch: 0.75, gain: SND.block.gain }, { type: "thud", dur: 0.25, pitch: 1.6, gain: 0.3 }],
  miss: () => [{ type: "blip", dur: 0.14, notes: [0, -6], pitch: 0.5, gain: 0.22 }],
  align: () => [{ type: "click", dur: 0.03, pitch: 2.0, gain: 0.4 }, { type: "chime", dur: 2.0, pitch: 1.2, notes: 5, gain: 0.14, offset: 0.35 }],
  ring: (e) => [{ type: "marimba", dur: 0.8, hz: NOTES[e.i], decay: 0.3, gain: 0.2 }],
  turn: (e) => [{ type: "servo", dur: e.dur, hz: 80, hz2: 150, grit: 0.25, gain: 0.16 }],
  turnStop: () => [{ type: "clack", dur: 0.14, pitch: 0.8, gain: 0.45 }],
  bolt: (e) => [{ type: "whoosh", dir: "in", dur: Math.max(0.3, e.dur), pitch: 0.7, gain: 0.1 }],
  boltStop: () => [{ type: "thud", dur: 0.5, pitch: 0.8, gain: 0.55 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.08 }],
  hero: () => [{ type: "chime", dur: 1.4, pitch: 0.9, notes: 3, gain: 0.08 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 157, pan: (e) => (e.pin != null ? (e.pin - 2) * 0.12 : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "bitting.js: integer code vs integer bitting; each key pin rides the exact piecewise-linear key profile (cone-tip contact) along a planned eased key track; gap = Rp + (c - b)q; the plug turns only when all five integers match (asserted).",
  planHash: PLAN_HASH_NOW,
  ticks: PLAN.events.filter((e) => e.kind === "tick").length,
  framing: FRAMING.ok ? "ok (pins + line never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
