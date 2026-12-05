// scene.config.js — 146-coin-relief: "Struck in one blow" (style "coin-relief").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME strike plan gives the picture and the sound: the blank's slide and seat, the die's turn,
// the slow stroke (a riser that ends on the blow), the strike, the lift and gleam, the raise, the eject and the clinks of
// the poured coins landing on the heap.
// World: the lower die's face is at y = 0 on the press axis; the bin is to +x and below; +z faces the camera.
import { STYLE_SPEC as S } from "./_atlas/styles/coin-relief/spec.js";
import { createStrikePlan, fingerprint, COIN, PRESS, BIN, CHUTE, heapY } from "./_atlas/styles/coin-relief/strike.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";
import { hash01 } from "./_atlas/kit/time.js";

export const ID = "146-coin-relief";
export const STYLE = "coin-relief";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 146: times + labels verbatim)
export const BEATS = [
  { id: "blank", t: 0, dur: 3, label: "A plain disc of metal" },
  { id: "dies", t: 3, dur: 3, label: "Two dies, cut in reverse" },
  { id: "strike", t: 6, dur: 3, label: "One blow marks both sides" },
  { id: "flow", t: 9, dur: 3, label: "Metal flows into the die" },
  { id: "many", t: 12, dur: 3, label: "Thousands, all identical" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`146: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (strike.js)
export const PLAN = createStrikePlan({ seed: 146, pour: { rate: 22, t0: -2, t1: 15.2 }, heap: { spacing: 0.23, layers: 2 }, hero: { land: [1.75, 0.45], flips: 2, g: 2.2 } });
export const PLAN_HASH = "c5924266";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__coinHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`146-coin-relief: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: fitted shots, one move per action
const fov = S.camera.fov;
const R = COIN.R, T = COIN.T, D = PRESS.die;
const boxPts = (x0, x1, y0, y1, z0, z1) => [[x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0], [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]];
const ring = (c, r, u, v, n = 16) => Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return [0, 1, 2].map((j) => c[j] + r * (Math.cos(a) * u[j] + Math.sin(a) * v[j])); });
const CAPWIN = { x0: -0.9, x1: 0.9, y0: -0.6, y1: 0.9 }; // keep the subject above the caption plate
const shot = (pts, o) => { const s = fitShot(pts, { fov, window: CAPWIN, ...o }); return { pos: s.pos, target: s.target, fov }; };
// die face when turned to camera (tilt 1.5 rad)
const tl = 1.5, faceC = [0, D.pivot - (D.h / 2) * Math.cos(tl), (D.h / 2) * Math.sin(tl)];
const S1 = shot(boxPts(-0.95, 0.28, T, 0.47, -0.3, 0.3), { azimuth: 0.22, elevation: 0.42, fill: 0.97 });
const S1b = shot(boxPts(-0.3, 0.3, 0, 0.47, -0.27, 0.27), { azimuth: 0.15, elevation: 0.4, fill: 0.97 });
const S2 = shot(ring(faceC, D.r + 0.01, [1, 0, 0], [0, Math.sin(tl), Math.cos(tl)]), { azimuth: 0.0, elevation: 0.02, fill: 0.95 });
const S3a = shot(boxPts(-0.22, 0.22, 0, 0.62, -0.2, 0.2), { azimuth: 0.32, elevation: 0.12, fill: 0.95 });
const S3b = shot(boxPts(-0.2, 0.2, 0, 0.2, -0.2, 0.2), { azimuth: 0.3, elevation: 0.14, fill: 0.97 });
const S3c = shot(boxPts(-R, R, 0, T + 0.004, -R, R), { azimuth: 0.1, elevation: 0.78, fill: 0.95 });
const lifted = 1.25 * T;
// beat 4: a low macro travelling across the face — lighthouse, then rays and lettering, ending on the reeded edge
const S4a = shot(boxPts(-0.075, 0.005, T, T + lifted + 0.004, -0.078, 0.082), { azimuth: -0.35, elevation: 0.42, fill: 0.97 });
const S4m = shot(boxPts(-0.035, 0.11, T, T + lifted + 0.004, -0.11, 0.05), { azimuth: 0.2, elevation: 0.36, fill: 0.97 });
const S4b = shot(boxPts(-0.03, R, lifted - 0.002, lifted + T + 0.006, -0.02, R), { azimuth: 0.5, elevation: 0.45, fill: 0.97 });
const S5a = shot([...boxPts(-0.25, 0.25, 0, 0.1, -0.25, 0.25), CHUTE.lip, [CHUTE.lip[0], heapY(3.55, -0.75), -0.75], [2.2, -0.6, 0.6]], { azimuth: -0.3, elevation: 0.32, fill: 0.97 });
const S5b = shot([...boxPts(BIN.x0 - 0.05, BIN.x1 + 0.05, BIN.floor, -0.46, BIN.z0, BIN.z1 + 0.05), CHUTE.lip], { azimuth: 0.04, elevation: 0.62, fill: 1.0, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.95 } });
export const SHOTS = { S1, S1b, S2, S3a, S3b, S3c, S4a, S4m, S4b, S5a, S5b };
export const CAMERA = [
  { t: 0, ...S1 },
  { t: 2.55, ...S1b, ease: "inOutSine" },
  { t: 2.7, ...S1b },
  { t: 3.9, ...S2, ease: "inOutCubic" },
  { t: 5.05, ...S2 },
  { t: 6.0, ...S3a, ease: "inOutCubic" },
  { t: 7.15, ...S3b, ease: "inOutSine" },
  { t: 7.6, ...S3b },
  { t: 8.85, ...S3c, ease: "inOutCubic" },
  { t: 9.05, ...S3c },
  { t: 9.65, ...S4a, ease: "inOutCubic" },
  { t: 10.85, ...S4m, ease: "inOutSine" },
  { t: 11.45, ...S4b, ease: "inOutSine" },
  { t: 11.55, ...S4b },
  { t: 12.0, ...S5a, ease: "inOutCubic" },
  { t: 12.2, ...S5a },
  { t: 13.75, ...S5b, ease: "inOutCubic" },
  { t: DURATION, ...S5b },
];

// ---------------------------------------------------------------- framing check: report only (the stills decide)
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
export const FRAMING = framingReport(
  [{ id: "coinInPress", box: [[-R, 0, -R], [R, T, R]], from: 0.6, to: 2.5, required: true },
    { id: "dieFace", pts: ring(faceC, D.r, [1, 0, 0], [0, Math.sin(tl), Math.cos(tl)]), from: 3.9, to: 5.05, required: true },
    { id: "coinStruck", box: [[-R, 0, -R], [R, T, R]], from: 8.0, to: 9.2, required: true }],
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  slide: (e) => [{ type: "servo", dur: e.dur, hz: 70, hz2: 120, grit: 0.25, gain: 0.22 }, { type: "paper", dur: e.dur * 0.9, density: 0.6, pitch: 1.6, gain: 0.08 }],
  seat: () => [{ type: "clack", dur: 0.12, pitch: 0.9, gain: 0.5 }, { type: "click", dur: 0.03, pitch: 1.4, gain: 0.25, offset: 0.06 }],
  turn: (e) => [{ type: "servo", dur: e.dur, hz: 60, hz2: 95, grit: 0.2, gain: 0.3 }, { type: "clack", dur: 0.1, pitch: 0.7, gain: 0.3, offset: e.dur }],
  turnBack: (e) => [{ type: "servo", dur: e.dur, hz: 95, hz2: 60, grit: 0.2, gain: 0.26 }, { type: "clack", dur: 0.1, pitch: 0.7, gain: 0.3, offset: e.dur }],
  stroke: (e) => [{ type: "riser", dur: e.dur, pitch: 0.7, gain: 0.34 }, { type: "servo", dur: e.dur, hz: 45, hz2: 70, grit: 0.4, gain: 0.22 }],
  strike: () => [
    { type: "impact", dur: 0.6, pitch: 0.55, gain: SND.strike.gain },
    { type: "clack", dur: 0.14, pitch: 0.6, gain: 0.7 },
    { type: "rumble", dur: 1.2, pitch: 0.6, gain: 0.3 },
  ],
  lift: (e) => [{ type: "servo", dur: e.dur, hz: 70, hz2: 45, grit: 0.3, gain: 0.2 }],
  gleam: () => [{ type: "chime", dur: 1.6, notes: 5, sparkle: 1, pitch: 1.2, gain: 0.3 }],
  raise: (e) => [{ type: "servo", dur: e.dur, hz: 110, hz2: 150, grit: 0.2, gain: 0.18 }, { type: "click", dur: 0.03, gain: 0.3, offset: e.dur }],
  kick: () => [{ type: "clack", dur: 0.1, pitch: 1.2, gain: 0.45 }, { type: "whoosh", dir: "out", dur: 0.9, pitch: 0.9, gain: 0.3 }],
  heroLand: () => [{ type: "marimba", hz: 2350, decay: 0.18, mallet: 0.9, dur: 0.7, gain: 0.32 }, { type: "click", dur: 0.03, pitch: 1.6, gain: 0.25 }],
  clink: (e) => (e.t < 11.85 ? [] : [{ type: "marimba", hz: 1700 + 1400 * hash01(e.i, 146), decay: 0.07, mallet: 0.9, dur: 0.3, gain: SND.clink.gain * (e.near ? 1 : 0.6) }]),
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 146, pan: (e) => (e.kind === "clink" ? (hash01(e.i, 7) - 0.5) * 0.8 : e.kind === "slide" ? -0.25 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "strike.js: an art-directed closed-form plan — blank slide + drop, die turn (tilt + half spin), slow stroke, relief switched on at contact, rim flow, raise, ballistic eject flip, and a seeded pour of identical coins onto a heap height field.",
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? "ok" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
