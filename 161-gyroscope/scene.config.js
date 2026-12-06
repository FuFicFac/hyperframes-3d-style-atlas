// scene.config.js — 161-gyroscope: "Spin keeps it standing" (style "gyroscope").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the tick of the set-down, the clatter at each
// (closed-form) contact of the fall, the cord's zip and the spin whine gliding down as spin decays, a soft note at every
// quarter turn of precession (they come faster as the circling speeds up) and a rattle at each nutation peak at the end.
import { STYLE_SPEC as S } from "./_atlas/styles/gyroscope/spec.js";
import { createPlan, fingerprint, gyroPoints, GYRO as G, PIVOT } from "./_atlas/styles/gyroscope/precess.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "161-gyroscope";
export const STYLE = "gyroscope";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 161: times + labels verbatim)
export const BEATS = [
  { id: "falls", t: 0, dur: 3, label: "Not spinning, it falls" },
  { id: "stands", t: 3, dur: 3, label: "Spun up, it stands on tip" },
  { id: "lean", t: 6, dur: 3, label: "Lean it: it does not drop" },
  { id: "circles", t: 9, dur: 3, label: "It circles slowly instead" },
  { id: "wobble", t: 12, dur: 3, label: "Slower spin, wider wobble" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`161: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (precess.js)
export const PLAN = createPlan({
  duration: DURATION,
  set: { t0: 0, t1: 0.45, drop: 0.03 },
  fall: { theta0: 0.025, t: 0.5, bounces: [[0.2, 0.14], [0.11, 0.04]] },
  right: { t0: 1.75, t1: 2.3 },
  pull: { t0: 2.35, t1: 2.85, omega0: 1729, k: 0.2, dir: -0.45 },
  prec: { Omega0: 0.28, phi1: 0 },
  tilt: { sleep: 0.035, lean: [6.0, 6.75, 1.12], droop: [12, 1.17], end: [15, 1.3] },
  nut: { c: 0.0907, small: 0.002, big: 0.075, tThr: 12.0, tEnd: 15, lean: 0.03 },
  display: { wSharp: 60, wBlur: 320, scale: 0.013 },
  arrows: { t0: 9.35, t1: 9.85 },
  trail: { t0: 9.0, window: 3.5, fade: 0.4 },
  quarter: { t0: 9.0 },
  rattle: { t0: 12.4, min: 0.03 },
  extraEvents: [{ kind: "move", t: 8.6, dur: 1.0 }, { kind: "hero", t: 12.0 }],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "20d99de5";
export const PLAN_HASH_NOW = fingerprint(PLAN, DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__gyroHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`161-gyroscope: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const WIN = { x0: -0.9, x1: 0.9, y0: -0.6, y1: 0.88 };
const span = (t0, t1, extra = 0, n = 24) => {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(...gyroPoints(PLAN.stateAt(t0 + ((t1 - t0) * i) / n), G, { extra }));
  return out;
};
const T = G.tower;
const trayPts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [T.trayR * Math.cos((i * Math.PI) / 4), T.trayY + T.trayH / 2, T.trayR * Math.sin((i * Math.PI) / 4)]);
const azPerp = (t, d) => -PLAN.stateAt(t).phi + d; // camera bearing with the axle across the view
const S1 = fitShot([...span(0, 2.9)], { azimuth: 0.28, elevation: 0.24, fov, window: WIN, fill: 1.0, align: [0, 0] });
const S2a = fitShot([...span(3.0, 6.0)], { azimuth: 0.1, elevation: 0.48, fov, window: WIN, fill: 0.94, align: [0, 0] });
const S2b = fitShot([...span(3.0, 6.0)], { azimuth: azPerp(6.35, -0.7), elevation: 0.36, fov, window: WIN, fill: 0.96, align: [0, 0] });
const S3a = fitShot([...span(6.3, 7.8)], { azimuth: azPerp(6.9, -0.25), elevation: 0.16, fov, window: WIN, fill: 0.96 });
const S3b = fitShot([...span(7.4, 9.2)], { azimuth: azPerp(8.3, 0.25), elevation: 0.2, fov, window: WIN, fill: 0.96 });
const S4 = fitShot([...span(9.0, 12.7, 0.05)], { azimuth: azPerp(10.5, 0), elevation: 0.6, fov, window: { x0: -0.97, x1: 0.97, y0: -0.62, y1: 0.95 }, fill: 0.97 });
const S5 = fitShot([...span(12.0, 15.0, 0.05)], { azimuth: azPerp(10.5, -0.35), elevation: 0.42, fov, window: { x0: -0.94, x1: 0.94, y0: -0.6, y1: 0.9 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1, S2a, S2b, S3a, S3b, S4, S5 };
export const CAMERA = [
  { t: 0, ...key(S1) },
  { t: 2.8, ...key(S1) },
  { t: 3.6, ...key(S2a), ease: "inOutSine" },
  { t: 5.9, ...key(S2b), ease: "inOutSine", path: "arc" },
  { t: 6.9, ...key(S3a), ease: "inOutSine", path: "arc" },
  { t: 8.45, ...key(S3b), ease: "inOutSine", path: "arc" },
  { t: 9.65, ...key(S4), ease: "inOutSine", path: "arc" },
  { t: 12.0, ...key(S4) },
  { t: 12.9, ...key(S5), ease: "inOutCubic", path: "arc" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing gate: the toy never under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  (t) => [{ id: "gyro", pts: gyroPoints(PLAN.stateAt(t), G, { extra: t > 9 ? 0.05 : 0 }) }],
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.GYRO_NOGATE) {
  throw new Error(`161-gyroscope framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  set: () => [{ type: "tick", dur: 0.03, pitch: 1.4, gain: SND.tick.gain }, { type: "click", dur: 0.03, pitch: 1.1, gain: 0.25 }],
  tip: (e) => [{ type: "whoosh", dir: "in", dur: Math.max(0.3, e.dur), pitch: 0.9, q: 1.2, gain: 0.07 }],
  clatter: (e) => [
    { type: "clack", dur: 0.1, pitch: 1.3 + 0.2 * e.k, gain: SND.clatter.gain * (0.35 + 0.65 * e.h) },
    { type: "click", dur: 0.03, pitch: 1.7, gain: 0.5 * (0.35 + 0.65 * e.h) },
    { type: "marimba", dur: 0.35, hz: 1850 + 220 * e.k, decay: 0.08, mallet: 0.9, gain: 0.09 * e.h },
    ...(e.k === 0 ? [{ type: "thud", dur: 0.3, pitch: 1.4, gain: 0.35 }] : []),
  ],
  right: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.1, gain: 0.05 }],
  seat: () => [{ type: "tick", dur: 0.025, pitch: 1.6, gain: 0.3 }],
  pull: (e) => [
    { type: "whir", dur: e.dur + 0.15, hz: 180, hz2: 900, gain: 0.16 },
    { type: "paper", dur: e.dur, density: 0.7, gain: 0.25 },
    { type: "whoosh", dir: "out", dur: 0.6, pitch: 1.5, gain: 0.12, offset: e.dur * 0.6 },
  ],
  spin: (e) => [{ type: "whir", dur: e.dur, hz: e.hz, hz2: e.hz2, grit: 0.05, gain: SND.spin.gain }],
  lean: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.2, pitch: 0.7, q: 0.9, gain: 0.1 }],
  settle: () => [{ type: "marimba", dur: 1.2, hz: 523.25, decay: 0.45, notes: [0, 7], step: 0.14, gain: 0.2 }],
  arrows: () => [{ type: "blip", dur: 0.07, notes: [0, 5, 9], pitch: 1.2, gain: 0.12 }],
  quarter: (e) => [{ type: "marimba", dur: 0.6, hz: [659.25, 783.99, 880, 987.77][e.q % 4], decay: 0.22, gain: 0.16 }],
  rattle: (e) => [{ type: "click", dur: 0.03, pitch: 1.3, gain: 0.25 + 2.5 * e.amp }, { type: "tick", dur: 0.02, pitch: 0.9, gain: 0.15 + 1.5 * e.amp }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.1 }],
  hero: () => [{ type: "chime", dur: 1.8, pitch: 0.9, notes: 4, gain: 0.12 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 161, pan: (e) => (e.kind === "pull" ? 0.35 : e.kind === "clatter" ? 0.2 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "precess.js: linearised inverted-pendulum fall to a geometric contact angle; exponential spin decay; precession Omega = Omega0 exp(k t) (= mgl / I omega) integrated in closed form; art-directed lean and nutation (phase = c psi).",
  planHash: PLAN_HASH_NOW,
  contacts: PLAN.events.filter((e) => e.kind === "clatter").map((e) => +e.t.toFixed(3)),
  quarters: PLAN.events.filter((e) => e.kind === "quarter").map((e) => +e.t.toFixed(3)),
  framing: FRAMING.ok ? "ok (the toy never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
