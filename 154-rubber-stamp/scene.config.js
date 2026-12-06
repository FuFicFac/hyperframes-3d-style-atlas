// scene.config.js — 154-rubber-stamp: "Ink, press, repeat" (style "rubber-stamp").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a wet squish at every ink dab and rock, a soft thud at
// every press, a paper peel at every lift, a chime on the first reveal, whooshes on the long moves.
import { STYLE_SPEC as S } from "./_atlas/styles/rubber-stamp/spec.js";
import { createPlan, pressKeys, fingerprint, DESK, STAMP, padTop } from "./_atlas/styles/rubber-stamp/imprint.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "154-rubber-stamp";
export const STYLE = "rubber-stamp";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 154: times + labels verbatim)
export const BEATS = [
  { id: "carved", t: 0, dur: 3, label: "A picture carved in rubber" },
  { id: "ink", t: 3, dur: 3, label: "Press it into the ink" },
  { id: "stamp", t: 6, dur: 3, label: "Stamp: a perfect copy" },
  { id: "again", t: 9, dur: 3, label: "Again, again, a pattern" },
  { id: "endless", t: 12, dur: 3, label: "One block, endless prints" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`154: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the press plan (imprint.js)
const PY = DESK.paper.y;
const [PG, PR] = DESK.pads;
const GROW = -0.055, RROW = 0.065;
const A0 = [0.0, 0.17, 0.02];
const PI = Math.PI;
export const PRESSES = [
  { tc: 6.55, x: -0.21, z: GROW, yaw: 0, col: 0, load: 1.0, dwell: 0.2 },
  { tc: 9.1, x: -0.07, z: GROW, yaw: 0, col: 0, load: 0.86 },
  { tc: 9.52, x: 0.07, z: GROW, yaw: 0, col: 0, load: 0.75 },
  { tc: 9.94, x: 0.21, z: GROW, yaw: 0, col: 0, load: 0.65 },
  { tc: 11.34, x: -0.14, z: RROW, yaw: PI, col: 1, load: 1.0 },
  { tc: 11.76, x: 0.0, z: RROW, yaw: PI, col: 1, load: 0.85 },
  { tc: 12.18, x: 0.14, z: RROW, yaw: PI, col: 1, load: 0.72 },
];
const ROCK1 = [[0.075, 0], [-0.075, 0], [0, 0.075], [0, -0.075]];
const INKS = [
  { tc: 3.95, col: 0, dwell: 0.65, rocks: [4.08, 4.21, 4.34, 4.47] },
  { tc: 10.56, col: 1, dwell: 0.2, rocks: [10.63, 10.7] },
];
const P = PRESSES;
export const REST = [0.44, 0.0, 0.08];
const KEYS = [
  { t: 0, p: A0, r: [-1.45, 0.5, 0.06] },
  { t: 2.4, p: [0.0, 0.18, 0.0], r: [-1.95, -0.3, -0.06], e: "inOutSine" },
  { t: 3.3, p: [PG.x, 0.1, PG.z], r: [0, 0, 0], e: "inOutCubic" },
  ...pressKeys({ tc: INKS[0].tc, x: PG.x, z: PG.z, y: padTop(0), down: 0.45, dwell: 0.65, up: 0.4, hover: 0.08, rock: ROCK1, sink: 0.0015, eIn: "inOutSine", eDown: "inOutCubic", eUp: "outCubic" }),
  { t: 5.55, p: [PG.x, 0.13, -0.33], r: [-1.75, 0.25, 0], e: "inOutCubic" },
  { t: 5.85, p: [PG.x + 0.005, 0.135, -0.325], r: [-1.8, 0.28, 0], e: "inOutSine" },
  ...pressKeys({ tc: P[0].tc, x: P[0].x, z: P[0].z, down: 0.25, dwell: 0.2, up: 0.6, hover: 0.05, hop: 0.03, eIn: "inOutCubic", eDown: "inQuad", eUp: "inOutCubic", upTo: { p: [P[0].x, 0.17, -0.19], r: [0.28, 0, 0] } }),
  { t: 8.2, p: [-0.19, 0.18, -0.2], r: [0.2, 0, 0], e: "inOutSine" },
  ...pressKeys({ tc: P[1].tc, x: P[1].x, z: P[1].z, eIn: "inOutCubic" }),
  ...pressKeys({ tc: P[2].tc, x: P[2].x, z: P[2].z }),
  ...pressKeys({ tc: P[3].tc, x: P[3].x, z: P[3].z }),
  ...pressKeys({ tc: INKS[1].tc, x: PR.x, z: PR.z, y: padTop(1), yaw: PI / 2, down: 0.14, dwell: 0.2, up: 0.14, hover: 0.06, hop: 0.03, rock: [[0.06, 0], [-0.06, 0]], sink: 0.0012, eIn: "inOutCubic" }),
  ...pressKeys({ tc: P[4].tc, x: P[4].x, z: P[4].z, yaw: PI, hop: 0.02, eIn: "inOutCubic" }),
  ...pressKeys({ tc: P[5].tc, x: P[5].x, z: P[5].z, yaw: PI }),
  ...pressKeys({ tc: P[6].tc, x: P[6].x, z: P[6].z, yaw: PI }),
  { t: 13.1, p: REST, r: [0, PI + 0.45, 0], e: "inOutCubic", hop: 0.08 },
];
export const PLAN = createPlan({
  keys: KEYS,
  inks: INKS,
  presses: PRESSES,
  moves: [{ t: 2.45, dur: 0.85 }, { t: 5.85, dur: 0.45 }, { t: 10.16, dur: 0.26 }, { t: 12.4, dur: 0.7 }],
  extraEvents: [{ t: 13.1, kind: "rest" }, { t: 13.25, kind: "hero" }],
});
export const PLAN_HASH = "0701c468";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__stampHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`154-rubber-stamp: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH}`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const WIN = { x0: -0.9, x1: 0.9, y0: -0.56, y1: 0.88 };
const F = STAMP.face / 2;
const S1a = fitShot({ box: [[-F, 0.115, 0.0], [F, 0.235, 0.04]] }, { azimuth: 0.18, elevation: 0.12, fov, window: WIN, fill: 0.92 });
const S1b = fitShot({ box: [[-F, 0.12, -0.01], [F, 0.24, 0.02]] }, { azimuth: -0.1, elevation: 0.2, fov, window: WIN, fill: 0.95 });
const S2 = fitShot({ box: [[PG.x - 0.1, 0, PG.z - 0.09], [PG.x + 0.1, 0.2, PG.z + 0.1]] }, { azimuth: 0.3, elevation: 0.32, fov, window: WIN, fill: 0.95 });
const S3 = fitShot({ box: [[P[0].x - 0.08, 0, P[0].z - 0.08], [P[0].x + 0.08, 0.02, P[0].z + 0.08]] }, { azimuth: 0.12, elevation: 0.85, fov, window: WIN, fill: 0.9 });
const S3b = fitShot({ box: [[P[0].x - 0.075, 0, P[0].z - 0.075], [P[0].x + 0.075, 0.01, P[0].z + 0.075]] }, { azimuth: 0.08, elevation: 0.9, fov, window: WIN, fill: 0.95 });
const S4a = fitShot({ box: [[-0.29, 0, -0.13], [0.29, 0.12, 0.04]] }, { azimuth: 0.0, elevation: 0.75, fov, window: WIN, fill: 0.95 });
const S4b = fitShot({ box: [[-0.29, 0, -0.49], [0.29, 0.14, 0.04]] }, { azimuth: 0.0, elevation: 0.65, fov, window: WIN, fill: 0.98 });
const S4c = fitShot({ box: [[-0.29, 0, -0.13], [0.29, 0.12, 0.14]] }, { azimuth: 0.0, elevation: 0.75, fov, window: WIN, fill: 0.95 });
const S5 = fitShot({ box: [[-0.3, 0, -0.13], [0.5, 0.07, 0.15]] }, { azimuth: -0.12, elevation: 1.12, fov, window: { x0: -0.95, x1: 0.95, y0: -0.62, y1: 0.93 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1a, S1b, S2, S3, S3b, S4a, S4b, S4c, S5 };
export const CAMERA = [
  { t: 0, ...key(S1a) },
  { t: 2.4, ...key(S1b), ease: "inOutSine" },
  { t: 3.35, ...key(S2), ease: "inOutCubic" },
  { t: 5.85, ...key(S2) },
  { t: 6.45, ...key(S3), ease: "inOutCubic" },
  { t: 8.5, ...key(S3b), ease: "inOutSine" },
  { t: 9.05, ...key(S4a), ease: "inOutCubic" },
  { t: 9.95, ...key(S4a) },
  { t: 10.4, ...key(S4b), ease: "inOutCubic" },
  { t: 10.95, ...key(S4b) },
  { t: 11.3, ...key(S4c), ease: "inOutCubic" },
  { t: 12.1, ...key(S4c) },
  { t: 13.3, ...key(S5), ease: "inOutCubic" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing: the finished prints never under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  (t) => PLAN.prints.filter((p) => t >= p.tc + 0.4 && t >= 12.1).map((p) => ({ id: `print${p.i}`, box: [[p.x - F, 0, p.z - F], [p.x + F, 0.001, p.z + F]] })),
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  dab: () => [
    { type: "squish", dur: 0.32, pitch: 0.9, gain: SND.dab.gain },
    { type: "thud", dur: 0.3, pitch: 0.7, gain: 0.25 },
  ],
  rock: (e) => [{ type: "squish", dur: 0.18, pitch: 1.1 + 0.08 * e.j, gain: 0.22 }],
  liftPad: () => [{ type: "paper", dur: 0.25, density: 0.5, pitch: 0.8, gain: 0.12 }],
  pressFirst: () => [
    { type: "thud", dur: 0.45, pitch: 0.8, gain: SND.press.gain },
    { type: "squish", dur: 0.2, pitch: 1.3, gain: 0.2 },
  ],
  press: (e) => [
    { type: "thud", dur: 0.3, pitch: 0.85 + 0.1 * e.col, gain: SND.press.gain * (0.75 + 0.25 * e.load) },
    { type: "click", dur: 0.025, pitch: 0.7, gain: 0.12 },
  ],
  reveal: () => [
    { type: "paper", dur: 0.5, density: 0.45, gain: 0.22 },
    { type: "chime", dur: 1.6, pitch: 1.0, notes: 5, gain: 0.2, offset: 0.15 },
  ],
  peel: () => [{ type: "paper", dur: 0.18, density: 0.5, pitch: 1.2, gain: 0.12 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: Math.max(0.3, e.dur), pitch: 0.8, q: 1.0, gain: 0.12 }],
  rest: () => [{ type: "thud", dur: 0.35, pitch: 0.6, gain: 0.35 }],
  hero: () => [{ type: "chime", dur: 1.6, pitch: 1.2, notes: 4, gain: 0.14 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 154, pan: (e) => (typeof e.x === "number" ? Math.max(-0.4, Math.min(0.4, e.x)) : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "imprint.js: key-planned stamp pose (hover, drop, dwell/rock, lift); prints = analytic leaf mask x seeded fbm coverage scaled by ink load, visible iff t >= contact time.",
  planHash: PLAN_HASH_NOW,
  presses: PRESSES.map((p) => p.tc),
  framing: FRAMING.ok ? "ok (finished prints clear of the caption in the hero)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
