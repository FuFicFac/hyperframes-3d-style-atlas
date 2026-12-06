// scene.config.js — 156-zipper: "Two rows, one slider" (style "zipper").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a whir while the slider runs, one click per tooth
// as it crosses the engage line (solved from the plan, integer-indexed), heavier clacks + rising notes while the
// cutaway slider seats teeth slowly, ticks as teeth peel apart on the way back, a chime on the hero.
import { STYLE_SPEC as S } from "./_atlas/styles/zipper/spec.js";
import { createPlan, fingerprint, ZIP, sliderHalf, off } from "./_atlas/styles/zipper/teeth.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "156-zipper";
export const STYLE = "zipper";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 156: times + labels verbatim)
export const BEATS = [
  { id: "rows", t: 0, dur: 3, label: "Two rows of tiny teeth" },
  { id: "half", t: 3, dur: 3, label: "Each side sits a half step" },
  { id: "wedge", t: 6, dur: 3, label: "A slider wedges them shut" },
  { id: "hook", t: 9, dur: 3, label: "Hook over hook, they lock" },
  { id: "back", t: 12, dur: 3, label: "Pull back and it lets go" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`156: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (teeth.js)
const S_TOP = ZIP.topStop - 0.21 - ZIP.slider.wedge.front - 0.02; // slider mouth against the top stops
const PI = Math.PI;
export const TIMES = { closeA: 6.15, closeB: 8.75, ghostOn: 9.0, slowA: 9.25, slowB: 11.75, backA: 12.05, backB: 12.85, topA: 13.1, topB: 14.35 };
const TM = TIMES;
export const PLAN = createPlan({
  keys: [
    { t: 0, s: 0.3 },
    { t: 0.4, s: 0.3 },
    { t: 2.7, s: 1.0, ease: "inOutSine" },     // beat 1: the slider starts up from the bottom stop
    { t: TM.closeA, s: 1.0 },                     // beat 2: paused (the open rows, staggered)
    { t: TM.closeB, s: 8.0, ease: "inOutSine" },  // beat 3: runs up, teeth seat one by one
    { t: TM.slowA, s: 8.0 },
    { t: TM.slowB, s: 10.0, ease: "inOutSine" },  // beat 4: slow, under the cutaway
    { t: TM.backA, s: 10.0 },
    { t: TM.backB, s: 7.5, ease: "inOutSine" },   // beat 5: back a little, teeth peel apart
    { t: TM.topA, s: 7.5 },
    { t: TM.topB, s: S_TOP, ease: "inOutCubic" }, //          then all the way to the top stops
  ],
  tab: [
    { t: 0, a: PI + 0.14 },
    { t: 0.12, a: PI + 0.14 },
    { t: 1.15, a: 0.62, ease: "inOutCubic" },     // the pull tab flips up and forward in the first second
    { t: 11.95, a: 0.62 },
    { t: 12.3, a: PI - 0.62, ease: "inOutSine" }, // pulled back
    { t: 12.9, a: PI - 0.62 },
    { t: 13.2, a: 0.62, ease: "inOutSine" },
    { t: 14.45, a: 0.62 },
    { t: 14.95, a: 0.3, ease: "outCubic" },
  ],
  ghost: { on: TM.ghostOn, in: 0.45, off: 11.85, out: 0.3 },
  guides: { on: 3.3, in: 0.4, off: 5.7, out: 0.3 },             // beat 2: dashed half-step guides
  extraEvents: [{ kind: "ghost", t: TM.ghostOn }, { kind: "hero", t: TM.topB }],
});
export const PLAN_HASH = "61912715"; // recorded; Node and the page must agree
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__zipHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`156-zipper: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const J = -ZIP.tooth.jawU; // jaw reach from a row line
const rowsBox = (x0, x1, s, y1 = 0.45) => {
  // the teeth of both rows between x0 and x1 with the slider throat at s
  const o = Math.max(off(x0 - s), off(x1 - s));
  return { box: [[x0, 0, -(o + J)], [x1, y1, o + J]] };
};
const sliderBox = (s, y1 = 1.3) => ({ box: [[s + ZIP.slider.back - 0.1, 0, -sliderHalf(ZIP.slider.front)], [s + ZIP.slider.front + 0.1, y1, sliderHalf(ZIP.slider.front)]] });
const tapeBox = (x0, x1, w = ZIP.tape.width + 0.5) => ({ box: [[x0, 0, -w], [x1, 0.1, w]] });
const WIN = { x0: -0.92, x1: 0.92, y0: -0.6, y1: 0.9 };
const S1 = fitShot([rowsBox(-0.8, 9.5, 0.3), sliderBox(0.3)], { azimuth: -0.55, elevation: 0.72, fov, window: WIN, fill: 1.0 });
const S1b = fitShot([rowsBox(-0.8, 8.5, 1.0), sliderBox(1.0)], { azimuth: -0.42, elevation: 0.74, fov, window: WIN, fill: 1.0 });
const S2 = fitShot([rowsBox(6.6, 11.6, 1.0)], { azimuth: 0.0, elevation: 1.3, fov, window: WIN, fill: 1.0 }); // parallel rows, top-down
const S3a = fitShot([rowsBox(-1.2, 6.5, 1.0), sliderBox(1.0)], { azimuth: -0.25, elevation: 0.8, fov, window: WIN, fill: 1.0 });
const S3b = fitShot([rowsBox(4.0, 12.0, 8.0), sliderBox(8.0)], { azimuth: -0.25, elevation: 0.8, fov, window: WIN, fill: 1.0 });
const S4a = fitShot([sliderBox(8.0, 0.9), rowsBox(6.8, 11.2, 8.0)], { azimuth: 0.15, elevation: 1.15, fov, window: WIN, fill: 1.0 });
const S4b = fitShot([sliderBox(10.0, 0.9), rowsBox(8.8, 13.2, 10.0)], { azimuth: 0.15, elevation: 1.15, fov, window: WIN, fill: 1.0 });
const S5a = fitShot([rowsBox(5.0, 14.0, 7.5), sliderBox(7.5), sliderBox(10.0)], { azimuth: -0.2, elevation: 0.85, fov, window: WIN, fill: 1.0 });
const S5 = fitShot([rowsBox(3.5, 18.4, S_TOP), sliderBox(S_TOP)], { azimuth: -0.3, elevation: 0.7, fov, window: { x0: -0.97, x1: 0.97, y0: -0.62, y1: 0.95 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1, S1b, S2, S3a, S3b, S4a, S4b, S5a, S5 };
export const CAMERA = [
  { t: 0, ...key(S1) },
  { t: 2.8, ...key(S1b), ease: "inOutSine" },
  { t: 3.6, ...key(S2), ease: "inOutSine" },
  { t: 5.7, ...key(S2) },
  { t: 6.25, ...key(S3a), ease: "inOutSine" },
  { t: 8.8, ...key(S3b), ease: "inOutSine" },
  { t: 9.4, ...key(S4a), ease: "inOutSine" },
  { t: 11.75, ...key(S4b), ease: "inOutSine" },
  { t: 12.3, ...key(S5a), ease: "inOutSine" },
  { t: 13.0, ...key(S5a) },
  { t: 14.4, ...key(S5), ease: "inOutCubic" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing (report): slider vs caption plate
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  (t) => [{ id: "slider", ...sliderBox(PLAN.sAt(t), 0.9) }],
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const slow = (e) => e.t > TM.slowA - 0.01 && e.t < TM.slowB + 0.01;
const VOICES = {
  run: (e) => [{ type: "whir", dur: e.dur, hz: e.dir > 0 ? 170 : 210, hz2: e.dir > 0 ? 250 : 150, gain: SND.run.gain * Math.min(1.2, 0.5 + e.dist / 6) }],
  seat: (e) => slow(e)
    ? [
      { type: "clack", dur: 0.1, pitch: 1.1, gain: SND.seatSlow.gain },
      { type: "marimba", dur: 0.5, hz: [523.25, 587.33, 659.25, 783.99, 880][(e.i * 2 + e.row) % 5], decay: 0.18, gain: 0.16 },
    ]
    : [{ type: "click", dur: 0.025, pitch: e.row ? 1.35 : 1.15, gain: SND.tooth.gain * Math.min(1, 0.55 + e.speed / 8) }],
  peel: (e) => [{ type: "tick", dur: 0.03, pitch: e.row ? 0.85 : 0.75, gain: SND.tooth.gain * 0.85 }],
  flip: (e) => [{ type: "whoosh", dir: "out", dur: Math.max(0.25, e.dur), pitch: 1.5, gain: 0.07 }, { type: "tick", dur: 0.02, pitch: 1.6, gain: 0.18, offset: e.dur }],
  ghost: () => [{ type: "whoosh", dir: "in", dur: 0.6, pitch: 0.8, gain: 0.1 }, { type: "chime", dur: 1.0, pitch: 1.6, notes: 3, gain: 0.07, offset: 0.35 }],
  hero: () => [{ type: "thud", dur: 0.35, pitch: 1.4, gain: 0.3 }, { type: "chime", dur: 1.6, pitch: 1.1, notes: 4, gain: 0.14 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 156, pan: (e) => (e.row == null ? 0 : e.row ? 0.18 : -0.18) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "teeth.js: slider throat s(t) from eased keys; every tooth pose = closed form of d = x - s (row line off(d) = M(1 - exp(-(d/lambda)^2)), yaw from its slope, an art-directed hop + tilt before the throat); engaged iff d < ENGAGE; one click per integer crossing, solved by bisection in Node.",
  planHash: PLAN_HASH_NOW,
  seats: PLAN.events.filter((e) => e.kind === "seat").length,
  peels: PLAN.events.filter((e) => e.kind === "peel").length,
  framing: FRAMING.ok ? "ok (slider never under the caption plate)" : `slider under caption: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
