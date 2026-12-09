// scene.config.js — 197-stencil-spray: "Cut, spray, lift" (style "stencil-spray").
// Plain data + the style's pure planner (spray-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The beats set every window of the plan (card swing, tapes, can shake, the three
// spray passes, lifts, exits); the picture and every sound cue read the same plan.
// World: the brick faces are the plane z = 0, the pavement is y = 0, the image origin is IMG (x 0, y 1.45) on the wall.
import { STYLE_SPEC as S } from "./_atlas/styles/stencil-spray/spec.js";
import { createSprayPlan, IMG, DESIGN } from "./_atlas/styles/stencil-spray/spray-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "197-stencil-spray";
export const STYLE = "stencil-spray";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Cut, spray, lift";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "card", t: 0, dur: 3, label: "A card with holes cut out" },
  { id: "spray", t: 3, dur: 3, label: "Spray across the gaps" },
  { id: "lift", t: 6, dur: 3, label: "Lift: a sharp white shape" },
  { id: "second", t: 9, dur: 3, label: "Second card, second colour" },
  { id: "done", t: 12, dur: 3, label: "Cut, spray, lift" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b.t]));
// the caption roll for beat k runs [t, t + roll]: the new line starts with its picture, never ahead of it
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan (every window from the beats)
export const PLAN_CFG = {
  layers: [
    { spray: [B.spray - 0.06, B.lift - 0.45], sigma: 0.06, halo: { sigma: 0.15, w: 0.1 }, P: 1.8 },
    { spray: [B.second + 0.42, B.second + 1.2], sigma: 0.05, halo: { sigma: 0.13, w: 0.1 }, P: 2.0 },
    { spray: [B.second + 2.0, B.second + 2.45], sigma: 0.058, halo: { sigma: 0.14, w: 0.1 }, P: 2.3 },
  ],
  cards: [
    { in: { kind: "swingUp", t0: 0, t1: 0.95, angle: 1.0, from: [0, -0.22, 0.08] }, tapes: [1.0, 1.12, 1.24, 1.36],
      lift: [B.lift + 0.02, B.lift + 0.42], liftAngle: 1.5,
      present: { t: [B.lift + 0.42, B.lift + 1.3], local: [0.5, 0.17], world: [-0.7, 0.12, 0.34], yaw: 0.38, tilt: 0.1, arc: 0.1 },
      exit: [B.second - 0.55, B.second + 0.05], exitVia: "down", stack: { x: 0.72, lean: 0.3, yaw: 0.0 } },
    { in: { kind: "slideIn", t0: B.second - 0.25, t1: B.second + 0.35, angle: 1.0, from: [-2.4, 0.25, 0.45] }, tapes: [B.second + 0.32, B.second + 0.36, B.second + 0.4, B.second + 0.44],
      lift: [B.second + 1.22, B.second + 1.5], liftAngle: 1.7, exit: [B.second + 1.5, B.second + 1.95], stack: { x: -0.55, lean: 0.36, yaw: 0.0 }, exitVia: "down", exitZ: 0.32 },
    { in: { kind: "slideIn", t0: B.second + 1.6, t1: B.second + 2.0, angle: 1.0, from: [1.5, 0.55, 0.45] }, tapes: [B.second + 1.98, B.second + 2.02, B.second + 2.06, B.second + 2.1],
      lift: [B.second + 2.47, B.second + 2.75], liftAngle: 1.75, exit: [B.second + 2.75, B.done + 0.2], stack: { x: 0.15, lean: 0.42, yaw: 0.0 }, exitSide: 0.6 },
  ],
  cans: [
    { before: [{ t: 0.85, p: [1.35, 0.55, 0.62] }, { t: 1.55, p: [0.95, 1.47, 0.42], stop: true }, { t: 2.62, p: [0.95, 1.47, 0.42], stop: true }],
      shake: [1.62, 2.6, 7.5, 0.026], after: [{ t: B.lift - 0.05, p: [1.25, 1.85, 0.55] }, { t: B.lift + 1.3, p: [1.32, 0.207, 0.62], stop: true }], park: { yaw: 0.5 } },
    { before: [{ t: B.second - 0.2, p: [-2.4, 1.2, 0.7] }, { t: B.second + 0.2, p: [-1.0, 1.15, 0.4] }],
      after: [{ t: B.second + 1.5, p: [0.9, 2.0, 0.6] }, { t: B.second + 2.6, p: [1.48, 0.207, 0.5], stop: true }], park: { yaw: -0.4 } },
    { before: [{ t: B.second + 1.55, p: [2.2, 2.1, 0.7] }, { t: B.second + 1.85, p: [0.5, 1.6, 0.45] }],
      after: [{ t: B.second + 2.85, p: [1.1, 1.9, 0.6] }, { t: B.done + 0.9, p: [1.62, 0.207, 0.66], stop: true }], park: { yaw: 0.9 } },
  ],
  drips: [
    { layer: 2, on: "wall", at: [0.36, 0.08], threshold: 0.9, speed: 0.032, max: 0.1, width: 0.0065 },
    { layer: 0, on: "card", at: [0.55, -0.09], threshold: 1.1, speed: 0.045, max: 0.13, width: 0.008 },
    { layer: 0, on: "card", at: [1.0, 0.0], threshold: 1.2, speed: 0.04, max: 0.11, width: 0.007 },
  ],
};
export const PLAN = createSprayPlan(PLAN_CFG);

// Picture (Chrome) and sound (Node) share the path/event tables: record their fingerprint and fail loudly in either
// environment if they ever disagree (SPRAY_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "3d86bb52";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__sprayHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.SPRAY_RECORD) {
  throw new Error(`197-stencil-spray: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: three-quarter on the wall, close for the spray, wide for the hero
const fov = S.camera.fov;
const key = (t, s, ease) => ({ t, pos: s.pos, target: s.target, fov, ...(ease ? { ease } : {}) });
const X = IMG.x0, Y = IMG.y0;
const box = (x0, y0, z0, x1, y1, z1) => ({ box: [[X + x0, y0, z0], [X + x1, y1, z1]] });
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 760, S.caption.h);
const WIN = { x0: -0.96, x1: 0.96, y0: -0.72, y1: 0.94 };
const s1 = fitShot(box(-0.26, Y - 0.36, 0, 1.06, Y + 0.6, 0.06), { azimuth: 0.42, elevation: 0.06, fov, window: WIN, fill: 0.96 });
const s2 = fitShot(box(-0.12, Y - 0.24, 0, 0.98, Y + 0.56, 0.06), { azimuth: 0.36, elevation: 0.04, fov, window: WIN, fill: 0.98 });
const s3 = fitShot(box(-1.3, Y - 0.36, 0, 0.82, Y + 0.6, 0.45), { azimuth: 0.42, elevation: 0.05, fov, window: WIN, fill: 0.98 });
const s4 = fitShot(box(-1.06, Y - 0.5, 0, 1.02, Y + 0.6, 0.06), { azimuth: 0.3, elevation: 0.07, fov, window: WIN, fill: 0.98 });
const s5 = fitShot(box(-0.86, 0.74, 0, 0.8, Y + 0.45, 0.12), { azimuth: 0.18, elevation: 0.18, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.95 }, fill: 0.99 });
export const SHOTS = { s1, s2, s3, s4, s5 };
export const CAMERA = [
  key(0, s1),
  key(B.spray - 0.2, s1),
  key(B.spray + 0.9, s2, "inOutSine"),
  key(B.lift, s2),
  key(B.lift + 1.0, s3, "inOutCubic"),
  key(B.second - 0.4, s3),
  key(B.second + 0.6, s4, "inOutCubic"),
  key(B.done, s4),
  key(B.done + 1.4, s5, "inOutCubic"),
  key(DURATION, s5),
];

// ---------------------------------------------------------------- framing gate: the image inside the frame in the wide shots
export const FRAMING = framingReport(
  (t) => (t >= B.second + 0.6 ? [{ id: "image", ...box(-0.85, Y - 0.36, 0, 0.78, Y + 0.42, 0.02), required: true }] : []),
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 0.97, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events + a street bed and a low beat
const SND = S.sound;
const VOICES = {
  cardSlap: () => [
    { type: "paper", dur: 0.22, fold: true, density: 0.5, pitch: 0.8, gain: SND.slap.gain },
    { type: "thud", dur: 0.2, pitch: 2.2, gain: SND.slap.gain * 0.45 },
  ],
  cardFly: (e) => [{ type: "whoosh", dir: "in", dur: Math.max(0.25, e.dur), q: 1.1, pitch: 0.8, gain: 0.24 }],
  tape: (e) => [{ type: "paper", dur: 0.11, density: 0.85, pitch: 1.3 + 0.1 * (e.i % 2), gain: SND.tape.gain }],
  lift: (e) => [
    { type: "paper", dur: e.dur + 0.15, fold: false, density: 0.42, pitch: 0.7, gain: SND.flap.gain },
    { type: "whoosh", dir: "out", dur: e.dur + 0.2, q: 0.9, pitch: 0.7, gain: SND.flap.gain * 0.5 },
  ],
  stackLand: () => [{ type: "paper", dur: 0.16, fold: true, density: 0.6, pitch: 0.65, gain: SND.flap.gain * 0.6 }],
  canIn: (e) => [{ type: "whoosh", dir: "in", dur: Math.min(0.7, e.dur), q: 1.3, pitch: 1.1, gain: 0.16 }],
  rattle: (e) => [
    { type: "clack", dur: 0.08, pitch: 2.1 + 0.15 * (e.n % 3), gain: SND.rattle.gain },
    { type: "click", dur: 0.03, pitch: 1.5, gain: SND.rattle.gain * 0.5 },
  ],
  hiss: (e) => [
    { type: "penScratch", dur: e.dur + 0.04, speed: 6, pitch: 1.55, gain: SND.hiss.gain },
    { type: "whoosh", dir: "in", dur: Math.min(0.5, e.dur + 0.05), q: 0.7, pitch: 2.1, gain: SND.hiss.gain * 0.35 },
  ],
  canOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, q: 1.2, pitch: 1.0, gain: 0.14 }],
  canPark: () => [{ type: "clack", dur: 0.1, pitch: 0.9, gain: 0.16 }],
};
export const EVENTS = PLAN.events();
const beatTimes = [];
for (let t = 0.0; t < DURATION - 0.3; t += 60 / SND.beat.bpm) beatTimes.push(+t.toFixed(4));
// the reveal chords land when each card's hinge is two-thirds open (the crisp shape shows) and on the hero
const liftReveal = (k) => PLAN_CFG.cards[k].lift[0] + 0.66 * (PLAN_CFG.cards[k].lift[1] - PLAN_CFG.cards[k].lift[0]);
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 10, 15], dur: DURATION, attack: 0.5, release: 1.4, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  { t: 0, type: "rumble", dur: DURATION, pitch: 0.8, gain: SND.street.gain, seed: 9 },
  { t: 0.2, type: "murmur", dur: DURATION - 0.4, density: 0.35, pitch: 0.8, gain: SND.crowd.gain, seed: 13 },
  ...beatTimes.map((t, i) => ({ t, type: "thud", dur: 0.32, pitch: i % 4 === 0 ? 0.62 : 0.72, gain: SND.beat.gain * (i % 2 ? 0.6 : 1), seed: 101 + i })),
  { t: liftReveal(0), type: "marimba", hz: SND.reveal.hz, notes: [0, 7, 12], step: 0.08, decay: 0.45, mallet: 0.4, dur: 1.5, gain: SND.reveal.gain, seed: 31 },
  { t: B.done + 0.25, type: "marimba", hz: SND.reveal.hz, notes: [0, 4, 7, 12], step: 0.09, decay: 0.55, mallet: 0.35, dur: 1.9, gain: SND.reveal.gain, seed: 33 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 211, pan: (e) => (e.kind === "hiss" ? -0.1 : 0) }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  dots: DESIGN.dots.length,
  segments: PLAN.layers.map((L) => L.segs.length),
  drips: PLAN.drips.map((d) => ({ layer: d.layer, on: d.on, t0: d.t0, final: +d.final.toFixed(3) })),
  framing: { ok: FRAMING.ok, worst: FRAMING.worst },
  mechanism: "spray-plan.js: design shapes -> card holes + signed-distance mask; can path = constant-speed segments; deposit = closed-form erf integral of a Gaussian footprint (live layer in the shader, finished layers baked once); drips from a threshold crossing (bisection) at a fixed speed; card poses = hinge rotations about the bottom / top edge + a Bezier glide to a leaning stack.",
};
