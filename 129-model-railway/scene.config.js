// scene.config.js — 129-model-railway: "One train per block" (style "model-railway").
// Plain data + the style's pure planner (timetable.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: a clack per vehicle per rail joint,
// a blip as each block fills with colour, a click as a signal snaps red, a chime when it clears, the blue train's spool-up,
// brake squeal and stop.
// World: board 11.8 x 6.6, top at y = 0. Main loop: straights along x at z = ±1.75 (front straight z = +1.75, travel +x),
// semicircles at x = ±3. The tunnel covers the left curve. The red train is the slow one, the blue train the fast one.
import { STYLE_SPEC as S } from "./_atlas/styles/model-railway/spec.js";
import { createTimetable, trackGeom, fingerprint } from "./_atlas/styles/model-railway/timetable.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "129-model-railway";
export const STYLE = "model-railway";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 129: times + labels verbatim)
export const BEATS = [
  { id: "world", t: 0, dur: 3, label: "A small world on a table" },
  { id: "blocks", t: 3, dur: 3, label: "The track is cut in blocks" },
  { id: "rule", t: 6, dur: 3, label: "One train per block, ever" },
  { id: "hold", t: 9, dur: 3, label: "Red holds the second train" },
  { id: "clear", t: 12, dur: 3, label: "Green: the block is clear" },
];
// exactly one label at all times: at a beat change the plate flips like a split-flap (old label folds shut, then the new one
// unfolds); only one label is ever drawn
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: "", u: 0 };
};

// ---------------------------------------------------------------- the timetable (timetable.js)
const TRACK = { R: S.track.R, straight: S.track.straight };
const LOOP = trackGeom(TRACK);
const VEH = [{ off: 0, len: 1.0 }, { off: 1.04, len: 0.78 }];
const TRAIN_LEN = 1.82;
export const PORTALS = { front: LOOP.L - 0.35 };
export const PLAN = createTimetable({
  track: TRACK, duration: DURATION,
  // red: the slow train, out of the front tunnel mouth at t = 0, steady 1.6 /s
  red: { len: TRAIN_LEN, head0: PORTALS.front + 0.3, keys: [{ t: 0, v: 1.6 }], vehicles: VEH },
  // blue: the fast train. Its speed keys up to the braking point; its stop is solved (J1 − gap at stopAt) and its
  // restart is the instant the red tail clears J2 (+ react)
  blue: {
    len: TRAIN_LEN, gap: 0.4, vehicles: VEH,
    pre: [{ t: 0, v: 1.15 }, { t: 4.95, v: 1.15 }, { t: 6.15, v: 3.5 }, { t: 9.0, v: 3.5 }, { t: 9.9, v: 4.7 }],
    brake: 6.5, stopAt: 11.4, react: 0.65, depart: [{ dt: 1.2, v: 1.25 }],
  },
  snap: 9.25,                                // the red head passes J1: that signal snaps red in front of the blue train
  blocks: { j0: 2.05, j2: 2.66, j3: 7.0 },   // W = [J1 − 2.05, J1], X = [J1, J1 + 2.66], J3 on the right curve
  railJoint: 1.15,
  reveal: { t0: 3.55, step: 0.42 },
  mode: 6.0,
});
PORTALS.back = PLAN.J[2] + 0.35;
// The plan runs in Node (sound) and in the page (picture); its decisions must agree. Recorded from this code in Node and
// headless Chrome; any other value fails here in BOTH environments.
export const PLAN_HASH = "72a56c54-b93fbad2";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__mrHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "record" && PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.MR_RECORD) {
  throw new Error(`129-model-railway: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const shot = (sub, o) => { const s = fitShot(sub, { fov, ...o }); return { pos: s.pos, target: s.target, fov }; };
const B = S.board;
const red = PLAN.trains[0].m, L = PLAN.L;
const xAt = (s) => LOOP.at(s).x;
// beat 1: low tracking shot beside the red train leaving the tunnel along the front straight
const track1 = (t, tx) => ({ pos: [tx - 0.5, 1.0, S.track.R + 2.75], target: [tx + 0.2, 0.34, S.track.R - 0.1], fov });
// opens right of the front tunnel mouth looking back at its arch, then pans into a tracking shot beside the train
const T1a = { pos: [-1.05, 0.95, S.track.R + 2.35], target: [-3.25, 0.42, S.track.R - 0.05], fov };
const T1b = track1(3, xAt(red.s(2.6)) - 0.7);
// beat 2: from above, the whole board
const TOP = shot({ box: [[-B.w / 2 + 0.3, 0, -B.d / 2 + 0.2], [B.w / 2 - 0.3, 0.5, B.d / 2 - 0.1]] }, { azimuth: 0, elevation: 1.3, fill: 1.0, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 } });
// beat 3: three-quarter view from the front right, the whole loop
const RULE = shot({ box: [[-5.0, 0, -2.5], [5.0, 0.7, 2.3]] }, { azimuth: 0.16, elevation: 0.72, fill: 1.0, window: { x0: -0.97, x1: 0.97, y0: -0.75, y1: 0.97 } });
// beat 4: front right, the back straight + right curve (blue closing), then in on the signal for the stop
const J1p = LOOP.at(PLAN.J[1]);
const CLOSE0 = shot({ box: [[-3.3, 0, -2.3], [4.4, 1.5, -0.8]] }, { azimuth: 0.14, elevation: 0.36, fill: 0.98, window: { x0: -0.95, x1: 0.95, y0: -0.6, y1: 0.95 } });
const CLOSE1 = shot({ box: [[J1p.x - 2.3, 0, -2.25], [J1p.x + 2.2, 1.55, -1.3]] }, { azimuth: 0.3, elevation: 0.3, fill: 0.98, window: { x0: -0.95, x1: 0.95, y0: -0.6, y1: 0.95 } });
// beat 5: the wide hero, board + backscene filling the frame
const HERO = shot({ box: [[-B.w / 2 + 0.9, 0, -B.d / 2], [B.w / 2 - 0.9, 2.2, B.d / 2 - 0.7]] }, { azimuth: 0, elevation: 0.6, fill: 1.0, window: { x0: -1.0, x1: 1.0, y0: -1.0, y1: 1.0 } });
export const SHOTS = { T1a, T1b, TOP, RULE, CLOSE0, CLOSE1, HERO };
export const CAMERA = [
  { t: 0, ...T1a },
  { t: 2.6, ...T1b, ease: "linear" },
  { t: 3.95, ...TOP, ease: "inOutCubic" },
  { t: 6.0, ...TOP },
  { t: 6.9, ...RULE, ease: "inOutCubic" },
  { t: 8.4, ...RULE },
  { t: 9.1, ...CLOSE0, ease: "inOutCubic" },
  { t: 10.0, ...CLOSE0 },
  { t: 11.2, ...CLOSE1, ease: "inOutCubic" },
  { t: 12.9, ...CLOSE1 },
  { t: 14.35, ...HERO, ease: "inOutCubic" },
  { t: DURATION, ...HERO },
];

// ---------------------------------------------------------------- framing check (camera replay; kit/framing.js)
// The caption plate (widest label ≈ 1075 px) is a keep-out for the subjects; the subjects must stay inside the frame.
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, 1085, C.h + 12);
const trainPts = (ti, t) => {
  const tr = PLAN.trains[ti], sH = tr.m.s(t), out = [];
  for (const u of [0.05, 0.5, 0.95]) { const p = LOOP.at(sH - u * tr.len); out.push([p.x, 0.12, p.z], [p.x, 0.72, p.z]); }
  return out;
};
const sigHead = (k) => { const p = LOOP.at(PLAN.J[k]); const x = p.x - p.dz * S.signal.side, z = p.z + p.dx * S.signal.side; return [[x, S.signal.post + 0.05, z], [x, S.signal.post + S.signal.headH, z]]; };
export const FRAMING = framingReport((t) => {
  const R = [];
  if (t >= 0.45 && t < 2.6) R.push({ id: "red-emerging", pts: trainPts(0, t).slice(0, 4) });
  if (t >= 9.2 && t < 12.9) R.push({ id: "signal-J1", pts: sigHead(1) });
  if (t >= 11.2 && t < 12.9) R.push({ id: "blue-held", pts: trainPts(1, t) });
  if (t >= 14.35) R.push({ id: "blue-hero", pts: trainPts(1, t) }, { id: "signal-J1-hero", pts: sigHead(1) });
  return R;
}, CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [{ id: "caption", ...CAPTION_RECT }] });
if (!FRAMING.ok && !globalThis.process?.env?.MR_NOGATE) {
  throw new Error(`129-model-railway framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  clack: (e) => [{ type: "clack", dur: 0.09, pitch: (e.ti === 0 ? 0.78 : 1.05) * (0.85 + 0.1 * Math.min(e.v, 4.7) / 4.7), gain: SND.clack.gain * (e.ti === 0 ? 1 : 0.85) }],
  reveal: (e) => [
    { type: "blip", dur: 0.09, notes: [0, 4, 7], pitch: [1.0, 1.122, 1.26, 1.335][e.k], gain: 0.26 },
    { type: "tick", dur: 0.03, pitch: 1.3, gain: 0.3, offset: 0.14 },
  ],
  toRed: (e) => (e.k === 1 && Math.abs(e.t - PLAN.times.snap) < 0.01
    ? [{ type: "clack", dur: 0.12, pitch: 0.62, gain: 1.0 }, { type: "blip", dur: 0.1, notes: [7, 0], pitch: 0.8, gain: 0.45 }]
    : [{ type: "click", dur: 0.03, pitch: 0.9, gain: 0.22 }]),
  toGreen: (e) => (e.k === 1 && Math.abs(e.t - PLAN.times.green) < 0.01
    ? [{ type: "click", dur: 0.03, pitch: 1.2, gain: 0.3 }, { type: "chime", dur: 1.8, pitch: 1.2, sparkle: 0.4, gain: 0.8 }]
    : [{ type: "click", dur: 0.03, pitch: 1.3, gain: 0.18 }]),
  occupy: () => [{ type: "tick", dur: 0.03, pitch: 1.5, gain: 0.12 }],
  spool: (e) => [{ type: "whir", dur: e.dur + 0.3, hz: 70 + 15 * e.v, hz2: 110 + 30 * e.v, gain: 0.2 }],
  brake: (e) => [
    { type: "servo", dur: e.dur + 0.1, hz: 1500, hz2: 820, grit: 0.55, gain: 0.1 },
    { type: "whoosh", dir: "out", dur: e.dur + 0.2, pitch: 0.8, gain: 0.18 },
  ],
  stop: () => [{ type: "thud", dur: 0.3, pitch: 1.1, gain: 0.9 }],
  depart: (e) => [{ type: "whir", dur: e.dur + 0.4, hz: 60, hz2: 120, gain: 0.18 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "whoosh", dir: "out", dur: 1.2, pitch: 0.6, gain: 0.2, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, {
    seedBase: 129,
    pan: (e) => (e.kind === "clack" ? Math.max(-0.7, Math.min(0.7, LOOP.at(e.s).x / 6)) : 0),
  }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "timetable.js: a closed loop of straights and semicircles (arc length s), four joints, two trains with piecewise-linear speed keys (closed-form quadratic positions, exact crossing times by sqrt). Occupancy, signal aspects, the blue train's solved stop/restart and every sound cue come from those crossing times; the plan throws if two trains ever share a block or a train passes a red signal.",
  joints: PLAN.J.map((j) => +j.toFixed(3)),
  times: Object.fromEntries(Object.entries(PLAN.times).map(([k, v]) => [k, +v.toFixed(3)])),
  planHash: PLAN_HASH_NOW,
  portals: PORTALS,
  framing: FRAMING.ok ? `ok (worst ${JSON.stringify(FRAMING.worst)})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
};
void L;
