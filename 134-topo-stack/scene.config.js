// scene.config.js — 134-topo-stack: "A hill, sliced flat" (style "topo-stack").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (contours.js TIMES + integer sheet indices) gives the picture and the sound:
// a tick per contour line as the level plane passes it, a laser buzz and crackle for the trace, a wooden clack per
// sheet landing, a glassy click for the acrylic lake, a chime when the stack is complete.
// World: the model sits on the bench at the origin, x -1.2..1.4, z -0.9..0.8; the finished stack is 14 x 0.062 m tall.
import { STYLE_SPEC as S } from "./_atlas/styles/topo-stack/spec.js";
import { MODEL, TIMES, planEvents, buildSheets, fingerprint } from "./_atlas/styles/topo-stack/contours.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "134-topo-stack";
export const STYLE = "topo-stack";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 134: times + labels verbatim)
export const BEATS = [
  { id: "hill", t: 0, dur: 3, label: "A real hill is all curves" },
  { id: "lines", t: 3, dur: 3, label: "Lines join equal heights" },
  { id: "cut", t: 6, dur: 3, label: "Cut one sheet per line" },
  { id: "stack", t: 9, dur: 3, label: "Stack them in order" },
  { id: "steep", t: 12, dur: 3, label: "Close lines mean steep" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`134: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the geometry plan: Node and the page must agree
const SHEETS = buildSheets();
export const PLAN_HASH_NOW = fingerprint(SHEETS);
export const PLAN_HASH = "085711db";
if (typeof globalThis.window !== "undefined") globalThis.window.__topoHashConfig = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`134-topo-stack: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** shot(target, dist, azimuth (0 = from +z, + = from +x), elevation) */
const shot = (target, d, az, el) => ({
  pos: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)].map(r5),
  target: target.map(r5), fov,
});
export const SHOTS = {
  hill: shot([0.12, 0.3, 0.02], 2.75, 0.22, 0.42),
  hill2: shot([0.12, 0.28, 0.02], 2.62, 0.18, 0.44),
  map: shot([0.08, 0.05, 0.1], 3.3, 0.1, 0.98),
  cut: shot([0.08, 0.06, 0.1], 3.25, 0.06, 1.0),
  stackA: shot([0.1, 0.25, -0.04], 2.85, -0.08, 0.78),
  stackB: shot([0.1, 0.32, -0.05], 2.75, -0.3, 0.52),
  cliff: shot([0.78, 0.42, -0.08], 2.0, 1.28, 0.16),
  gentle: shot([0.02, 0.35, -0.02], 2.66, -0.78, 0.44),
};
const K = SHOTS;
export const CAMERA = [
  { t: 0, ...K.hill },
  { t: 2.9, ...K.hill2, ease: "inOutSine" },
  { t: 4.75, ...K.hill2 },
  { t: 5.95, ...K.map, ease: "inOutCubic" },
  { t: 6.5, ...K.map },
  { t: 7.6, ...K.cut, ease: "inOutSine" },
  { t: 8.9, ...K.stackA, ease: "inOutSine" },
  { t: 11.7, ...K.stackB, ease: "inOutSine" },
  { t: 12.0, ...K.stackB },
  { t: 13.1, ...K.cliff, ease: "inOutCubic", path: "arc" },
  { t: 13.45, ...K.cliff },
  { t: 14.75, ...K.gentle, ease: "inOutCubic", path: "arc" },
  { t: DURATION, ...K.gentle },
];

// ---------------------------------------------------------------- framing check: the model stays in frame
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
export const FRAMING = framingReport([
  { id: "stackTop", box: [[0.3, 0.6, -0.4], [0.95, 0.87, 0.25]], from: 11.7, to: DURATION, required: true },
], CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 0.95, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  spin: () => [{ type: "whoosh", dir: "in", dur: 1.6, pitch: 0.55, q: 0.8, gain: 0.1 }],
  sweep: () => [{ type: "riser", dur: TIMES.sweep.t1 - TIMES.sweep.t0, pitch: 0.7, gain: 0.12 }],
  line: (e) => [{ type: "blip", dur: 0.06, notes: [0], pitch: 0.7 * Math.pow(2, e.k / 14), gain: SND.tick.gain }],
  flatten: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.2, pitch: 0.5, gain: 0.16 }],
  mapDown: () => [{ type: "paper", dur: 0.4, gain: 0.3 }],
  blank: () => [{ type: "thud", dur: 0.35, pitch: 1.2, gain: 0.32 }],
  laserIn: () => [{ type: "servo", dur: 0.45, hz: 140, hz2: 260, gain: 0.14 }],
  burn: (e) => [
    { type: "buzz", dur: e.dur, hz: 196, flicker: 0.2, gain: SND.burn.gain },
    { type: "penScratch", dur: e.dur, speed: 2.2, gain: 0.42 },
  ],
  lift: () => [{ type: "whoosh", dir: "in", dur: 0.5, pitch: 0.9, gain: 0.18 }, { type: "paper", dur: 0.35, gain: 0.2, offset: 0.2 }],
  settle: () => [{ type: "clack", dur: 0.12, pitch: 0.55, gain: SND.clack.gain * 0.8 }],
  drop: (e) => [
    { type: "clack", dur: 0.11, pitch: 0.55 + 0.035 * e.k, gain: SND.clack.gain },
    { type: "thud", dur: 0.25, pitch: 1.4 + 0.05 * e.k, gain: 0.16 },
  ],
  lake: () => [{ type: "click", dur: 0.03, pitch: 1.8, gain: 0.4 }, { type: "sparkle", dur: 0.9, notes: 4, pitch: 1.3, gain: 0.12 }],
  done: () => [{ type: "chime", dur: 1.8, pitch: 0.9, notes: 5, gain: 0.3 }],
  cam1: () => [{ type: "whoosh", dir: "in", dur: 1.1, pitch: 0.6, q: 0.9, gain: 0.16 }],
  cam2: () => [{ type: "whoosh", dir: "in", dur: 1.3, pitch: 0.5, q: 0.9, gain: 0.14 }],
};
export const EVENTS = [...planEvents(), { kind: "cam1", t: 12.05 }, { kind: "cam2", t: 13.45 }].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 134, pan: (e) => (e.kind === "drop" ? ((e.k % 3) - 1) * 0.18 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "contours.js: a kit heightField hill; marching squares at 14 contour levels (once at load) -> filled sheets with burnt rims and three-ply walls, contour loops for the lines and the laser path; a lake hole in sheet 3 filled by blue acrylic.",
  planHash: PLAN_HASH_NOW,
  sheets: MODEL.N,
  framing: FRAMING.ok ? "ok (stack top in frame, clear of the caption, 11.7-15 s)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
