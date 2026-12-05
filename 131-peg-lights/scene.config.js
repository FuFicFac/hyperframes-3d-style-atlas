// scene.config.js — 131-peg-lights: "One peg at a time" (style "peg-lights").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a whoosh as each slow peg hops out of the tray,
// a click as it pushes through, a marimba note as it lights; ticks for the rim and the sea rows; a binned patter for
// the fast fill; the light switch and a chime when the room goes dark.
// World: the lightbox stands on the table at the origin, board face at z = 0, centre at y = boardY.
import { STYLE_SPEC as S } from "./_atlas/styles/peg-lights/spec.js";
import { createPlan, fingerprint, layout, FIELD, PICTURE, ROW_H } from "./_atlas/styles/peg-lights/pegs.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "131-peg-lights";
export const STYLE = "peg-lights";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 131: times + labels verbatim)
export const BEATS = [
  { id: "holes", t: 0, dur: 3, label: "A dark board full of holes" },
  { id: "one", t: 3, dur: 3, label: "One peg, one dot of light" },
  { id: "rows", t: 6, dur: 3, label: "Row by row, a shape grows" },
  { id: "back", t: 9, dur: 3, label: "Step back: it's a picture" },
  { id: "glow", t: 12, dur: 3, label: "Lights off: only the glow" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`131: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (pegs.js)
const L = layout(S.box);
export const BOARD_Y = L.boardY;
const TR = S.room.tray;
export const PLAN = createPlan({
  tray: [TR.x + 0.02, TR.h + 0.01 - L.boardY, TR.z],                 // board-local start of the slow pegs
  firstIn: 0.3,                                                       // the first peg leaves the tray at once
  slow: [2.97, 3.55, 4.1, 4.6, 5.05, 5.45, 5.8],                      // one at a time (beats 1-2)
  slowFly: 0.75, hop: 0.07,
  push: { slow: 0.13, mid: 0.07, fast: 0.05 },
  rim: [6.15, 7.3],                                                   // the orange curve
  rows: { t0: 7.4, t1: 8.85, n: 3, pad: 0.03 },                       // blue rows under it
  fill: { t0: 9.1, t1: 11.6, jitter: 2.5 },                           // everything else, accelerating
  midFly: 0.38, fillFly: 0.26, midReach: [0.03, 0.02, 0.07], fillReach: [0.016, 0.016, 0.055],
  extraEvents: [
    { kind: "move", t: 9.0, dur: 2.8 },
    { kind: "riser", t: 9.3, dur: 2.4 },
    { kind: "off", t: S.dark.t0 },
    { kind: "glow", t: S.dark.t0 + 0.35 },
  ],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "bed1704e";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__pegHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`131-peg-lights: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov, ASPECT = 16 / 9;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** shot(target (world), view width at the target, azimuth (rad, + = camera to the right), elevation (rad)) */
const shot = (target, viewW, az = 0, el = 0) => {
  const dist = viewW / ASPECT / 2 / Math.tan((fov * Math.PI) / 360);
  const pos = [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)];
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const W = (p) => [p[0], p[1] + BOARD_Y, p[2] ?? 0];
const slow = PLAN.rim.slice(0, 7);
const slowC = [slow.reduce((s, c) => s + c.x, 0) / 7, slow.reduce((s, c) => s + c.y, 0) / 7];
const sunC = [PICTURE.sun.x, PICTURE.horizon + 0.004];
const S0 = { pos: [-0.42, 0.45, 0.64], target: [-0.19, 0.13, 0.05], fov };
const S0b = { pos: [-0.37, 0.38, 0.5], target: [-0.19, 0.15, 0.04], fov };
const S2 = shot(W([slowC[0] + 0.004, slowC[1] - 0.004]), 0.19, -0.2, 0.05);
const rr = [...PLAN.rim, ...PLAN.rowCells];
const rrC = [(Math.min(...rr.map((c) => c.x)) + Math.max(...rr.map((c) => c.x))) / 2, (Math.min(...rr.map((c) => c.y)) + Math.max(...rr.map((c) => c.y))) / 2];
const S3 = shot(W([rrC[0] + 0.02, rrC[1] - 0.022]), 0.38, -0.08, 0.02);
const S5 = shot(W([0, -0.004]), 0.7, 0, 0);
export const SHOTS = { S0, S0b, S2, S3, S5 };
export const CAMERA = [
  { t: 0, ...S0 },
  { t: 2.3, ...S0b, ease: "inOutSine" },
  { t: 3.25, ...S2, ease: "inOutCubic" },
  { t: 6.0, ...S2 },
  { t: 7.1, ...S3, ease: "inOutCubic" },
  { t: 9.0, ...S3 },
  { t: 11.8, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

// ---------------------------------------------------------------- framing check
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const pts = (cells) => cells.map((c) => W([c.x, c.y, 0.004]));
const sunBox = [W([PICTURE.sun.x - PICTURE.sun.r, PICTURE.horizon, 0]), W([PICTURE.sun.x + PICTURE.sun.r, PICTURE.horizon + PICTURE.sun.dy + PICTURE.sun.r, 0])];
const B = PICTURE.boat;
const boatBox = [W([B.x - B.hullW - B.jib, PICTURE.horizon - B.hullH, 0]), W([B.x + B.main + 0.01, PICTURE.horizon + B.mastH, 0])];
export const FRAMING = framingReport([
  { id: "firstPegs", pts: pts(slow), from: 3.3, to: 6.0, required: true },
  { id: "rimAndRows", pts: pts([...PLAN.rim, ...PLAN.rowCells]), from: 7.2, to: 9.0, required: true },
  { id: "sun", box: sunBox, from: 11.8, to: DURATION, required: true },
  { id: "boat", box: boatBox, from: 11.8, to: DURATION, required: true },
], CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov,
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.PEG_NOGATE) {
  throw new Error(`131-peg-lights framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}
export const FIELD_SIZE = FIELD; export const ROW = ROW_H;

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PITCH = [523.25, 587.33, 659.26, 783.99, 880.0, 1046.5, 1174.66];
const VOICES = {
  lift: (e) => [{ type: "tick", dur: 0.03, pitch: 1.6, gain: 0.3 }, { type: "whoosh", dir: "in", dur: e.dur, pitch: 1.5, q: 1.2, gain: 0.07 }],
  fly: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.7, q: 1.4, gain: 0.06 }],
  push: () => [{ type: "click", dur: 0.03, pitch: 1.1, gain: SND.push.gain }, { type: "clack", dur: 0.08, pitch: 1.6, gain: 0.3, offset: 0.01 }],
  light: (e) => [{ type: "marimba", hz: PITCH[e.n % PITCH.length], decay: 0.35, dur: 1.0, gain: SND.light.gain * (e.hero ? 1.2 : 1) }],
  tick: (e) => [
    { type: "tick", dur: 0.025, pitch: e.phase === 2 ? 1.5 : 1.15, gain: SND.tick.gain },
    ...(e.n % 4 === 0 ? [{ type: "marimba", hz: PITCH[(e.n >> 2) % PITCH.length] * (e.phase === 2 ? 1 : 0.75), decay: 0.18, dur: 0.5, gain: 0.12 }] : []),
  ],
  patter: (e) => [{ type: "tick", dur: 0.03, pitch: 1.0 + (e.n % 5) * 0.08, gain: SND.patter.gain * Math.min(1.8, 0.6 + Math.sqrt(e.n) * 0.25) }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.16 }],
  riser: (e) => [{ type: "riser", dur: e.dur, pitch: 0.9, gain: 0.12 }],
  off: () => [{ type: "clack", dur: 0.1, pitch: 0.7, gain: 0.7 }, { type: "thud", dur: 0.5, pitch: 0.6, gain: 0.45, offset: 0.02 }],
  glow: () => [{ type: "chime", dur: 2.2, pitch: 0.8, notes: 5, gain: 0.3 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 131, pan: (e) => (e.x != null ? Math.max(-0.5, Math.min(0.5, e.x * 1.6)) : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "pegs.js: an exact plan — a 48 x 31 hex hole grid, an original sailboat-at-sunset picture as one peg colour per hole, an insertion order (rim curve, sea rows, then a jittered wave) and closed-form flight / push / light curves per peg.",
  planHash: PLAN_HASH_NOW,
  counts: PLAN.counts,
  framing: FRAMING.ok ? "ok (first pegs, rim + rows, sun and boat in frame and clear of the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
