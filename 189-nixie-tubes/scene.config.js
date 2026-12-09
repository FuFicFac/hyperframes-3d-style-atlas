// scene.config.js — 189-nixie-tubes: "Ten digits, one glows" (style "nixie-tubes").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a soft strike per tube in beat 1, a glassy tick per
// change of the units tube, a lower tick per carry in the tubes to its left (pitch by tube), a warm chord at the stop.
import { STYLE_SPEC as S } from "./_atlas/styles/nixie-tubes/spec.js";
import { createPlan, fingerprint, TUBE as TB, tubeX } from "./_atlas/styles/nixie-tubes/tube-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "189-nixie-tubes";
export const STYLE = "nixie-tubes";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 189: times + labels word for word;
// beat 1 drops the comma of "Six glass tubes, warming up" (27 characters) to meet the 26-character limit)
export const BEATS = [
  { id: "warm", t: 0, dur: 3, label: "Six glass tubes warming up" },
  { id: "stack", t: 3, dur: 3, label: "Ten wire digits, stacked" },
  { id: "one", t: 6, dur: 3, label: "Only one glows at a time" },
  { id: "carry", t: 9, dur: 3, label: "The count carries left" },
  { id: "stop", t: 12, dur: 3, label: "One hundred and ninety" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`189: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below, over [b.t, b.t + ROLL] — never before its beat, so a label never runs ahead of its picture
// (the count reaches 190 at 11.983 s; "One hundred and ninety" starts rolling in at 12.0 s).
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) {
    const u = (t - b.t) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (tube-plan.js)
// The count is the number of styles in this atlas: it lands on 000190 at 12.0 s exactly (asserted in the planner).
export const FINAL = 190;
export const STRIKES = [0.25, 0.67, 1.09, 1.51, 1.93, 2.35];
export const PLAN = createPlan({
  fps: FPS, final: FINAL, seed: 189,
  slow: [3.55, 4.35, 5.15],                                   // beat 2: 1, 2, 3 (front, middle, back of the stack)
  medium: { frame0: 182, a: 12, r: 0.86, min: 3, until: 9.0 }, // beat 3: quick, never faster than every 3 frames
  fast: { land: 12 - 0.5 / FPS, rate0: 10, rate1: 9, landSteps: [3, 4, 5, 6] }, // beat 4: rolls, then brakes onto 190
  strikes: STRIKES, strikeDur: 0.3,
  rise: 0.006, fall: 0.022,                                   // new cathode strikes in ~15 ms, the old one dies in ~60 ms
  shutter: { from: 1 / 12, to: 1 / 20 }, sumCap: 1.25,
  breathe: { t0: 12.45, t1: 14.45, amount: 0.38 },
});
if (PLAN.count(12.0) !== FINAL || PLAN.count(12.0 - 1 / FPS) !== FINAL - 1) throw new Error("189: the count must land on 190 at 12.0 s");
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "b054af7e";
export const PLAN_HASH_NOW = fingerprint(PLAN, DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__nixieHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`189-nixie-tubes: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots
const fov = S.camera.fov, R = TB.R, TOP = TB.glassY1 + TB.domeH + TB.pip.h;
const WIN = { x0: -0.95, x1: 0.95, y0: -0.66, y1: 0.93 };
const tubes = (i0, i1, y0 = 0, y1 = TOP) => ({ box: [[tubeX(i0) - R, y0, -R], [tubeX(i1) + R, y1, R]] });
const digitBox = (i) => [[tubeX(i) - 0.07, TB.digitY0 - 0.01, -0.085], [tubeX(i) + 0.07, TB.digitY0 + TB.digitH + 0.01, 0.085]];
const B1a = fitShot(tubes(0, 1), { azimuth: 0.5, elevation: 0.07, fov, window: WIN, fill: 1.0, align: [-0.8, 0] });
const B1b = fitShot(tubes(3, 4), { azimuth: 0.58, elevation: 0.08, fov, window: WIN, fill: 1.0, align: [-0.2, 0] });
// beat 2: a close-up of the units tube from the right front, the stack fanned out by the angle (front numerals left)
const stackBox = (i, m = 0) => ({ box: [[tubeX(i) - 0.075 - m, TB.digitY0 - 0.02 - m, -0.095 - m], [tubeX(i) + 0.075 + m, TB.digitY0 + TB.digitH + 0.02 + m, 0.095 + m]] });
const S2 = fitShot(stackBox(5, 0.03), { azimuth: 0.95, elevation: 0.1, fov, window: WIN, fill: 1.0, align: [0.5, 0] });
const S2b = fitShot(stackBox(5, 0.015), { azimuth: 0.9, elevation: 0.09, fov, window: WIN, fill: 1.0, align: [0.5, 0] });
// beat 3: front on, close, the units tube on the right so the tens and hundreds tubes sit beside it
const S3 = fitShot(stackBox(5, 0.05), { azimuth: 0.2, elevation: 0.05, fov, window: WIN, fill: 1.0, align: [0.55, 0] });
const W4 = fitShot(tubes(0, 5), { azimuth: 0.2, elevation: 0.12, fov, window: WIN, fill: 1.0 });
const HERO = fitShot(tubes(0, 5), { azimuth: 0.0, elevation: 0.05, fov, window: { ...WIN, x0: -0.97, x1: 0.97 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { B1a, B1b, S2, S2b, S3, W4, HERO };
export const CAMERA = [
  { t: 0, ...key(B1a) },
  { t: 2.5, ...key(B1b), ease: "inOutSine" },
  { t: 3.1, ...key(S2), ease: "inOutSine" },
  { t: 5.55, ...key(S2b), ease: "inOutSine" },
  { t: 6.35, ...key(S3), ease: "inOutSine" },
  { t: 8.75, ...key(S3) },
  { t: 9.9, ...key(W4), ease: "inOutSine" },
  { t: 11.7, ...key(W4) },
  { t: 13.0, ...key(HERO), ease: "inOutSine" },
  { t: DURATION, ...key(HERO) },
];

// ---------------------------------------------------------------- framing gate: the lit numerals never under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
const struck = (t) => { let k = 0; for (let i = 0; i < STRIKES.length; i++) if (t >= STRIKES[i]) k = i; return k; };
export const FRAMING = framingReport(
  (t) => {
    if (t < 2.6) return [{ id: `tube${struck(t)}`, box: digitBox(struck(t)), required: true }];
    if (t < 9.0) return [{ id: "units", box: digitBox(5), required: true }];
    if (t < 9.7) return [{ id: "tens+units", box: [digitBox(4)[0], digitBox(5)[1]], required: true }];
    return [{ id: "row", box: [digitBox(0)[0], digitBox(5)[1]], required: true }];
  },
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, safe: 0.97, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.NIXIE_NOGATE) {
  throw new Error(`189-nixie-tubes framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const clamp01 = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const VOICES = {
  strike: (e) => [
    { type: "buzz", dur: 0.32, hz: 100, flicker: 0.8, pitch: 1 + 0.03 * e.tube, gain: SND.strike.gain },
    { type: "click", dur: 0.03, pitch: 0.8 + 0.05 * e.tube, gain: 0.16 },
  ],
  tick: (e) => [{ type: "tick", dur: 0.015, pitch: 1.6, gain: SND.tick.gain * clamp01(e.gap * 8, 0.22, 1) }],
  carry: (e) => [{ type: "tick", dur: 0.02, pitch: 1.6 - 0.16 * (TB.n - 1 - e.tube), gain: SND.carry.gain * (e.tube <= 3 ? 1.25 : 1) }],
  stop: () => [
    { type: "pad", dur: 3.0, root: SND.chord.root, chord: SND.chord.chord, attack: 0.05, release: 1.7, brightness: SND.chord.brightness, gain: SND.chord.gain, bus: "sfx" },
    { type: "marimba", dur: 1.4, hz: 261.63, notes: [0, 7, 12, 16], step: 0.06, decay: 0.45, gain: 0.5 },
  ],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.55, q: 0.9, gain: 0.05 }],
};
export const EVENTS = [
  ...PLAN.events,
  { kind: "move", t: 2.5, dur: 0.6 }, { kind: "move", t: 5.55, dur: 0.8 }, { kind: "move", t: 8.75, dur: 1.15 }, { kind: "move", t: 11.7, dur: 1.3 },
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "hum", dur: DURATION, gain: SND.hum.gain, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 189, pan: (e) => (e.tube != null ? (e.tube - 2.5) * 0.12 : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "tube-plan.js: a plain integer counter; countTimes[k] = when the count becomes k (slow half-frame steps, then >= 3-frame steps, then an exact polynomial rate that lands on 190 at 12.0 s); each tube shows one decimal digit; glow levels, halo, light, haze and sound come from that digit table.",
  planHash: PLAN_HASH_NOW,
  peakRate: Math.round(PLAN.peakRate),
  ticks: PLAN.events.filter((e) => e.kind === "tick").length,
  framing: FRAMING.ok ? "ok (lit numerals never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
