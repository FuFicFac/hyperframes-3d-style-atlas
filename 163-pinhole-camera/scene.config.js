// scene.config.js — 163-pinhole-camera: "A tiny hole, a whole view" (style "pinhole-camera").
// Plain data + the style's pure planner (rays.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). One plan drives the picture and the sound: the cutaway wall, each ray being drawn
// and landing, the image fading up in the dark, the hole widening and narrowing.
// World: the pinhole is at [0, 0.162, 0]; the box looks toward +Z at a toy seaside; the screen is the plane z = -0.32.
import { STYLE_SPEC as S } from "./_atlas/styles/pinhole-camera/spec.js";
import { createPlan, fingerprint, checkFrustum, BOX, HOLE } from "./_atlas/styles/pinhole-camera/rays.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "163-pinhole-camera";
export const STYLE = "pinhole-camera";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 163: times + labels verbatim)
// `lbl` = when the label has fully rolled in: a little after the beat start where the picture it names needs a moment
// (the rays start drawing at 3.55, the image starts glowing at 6.0) so a label never runs ahead of its picture.
export const BEATS = [
  { id: "box", t: 0, dur: 3, lbl: 0, label: "A dark box, one tiny hole" },
  { id: "straight", t: 3, dur: 3, lbl: 3.8, label: "Light only goes straight" },
  { id: "flipped", t: 6, dur: 3, lbl: 6.45, label: "So the image lands flipped" },
  { id: "hole", t: 9, dur: 3, lbl: 9.3, label: "Small hole: sharp but dim" },
  { id: "hero", t: 12, dur: 3, lbl: 12.3, label: "A camera with no lens" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`163: label too long: ${b.label}`);
// exactly one label at all times: at a change the old label rolls up out of the fixed plaque while the new one rolls
// in from below, finishing at b.lbl.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].lbl - ROLL) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.lbl) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - (b.lbl - ROLL)) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (rays.js)
export const WOW_T = 6.55; // the upside-down picture has fully appeared in the dark
export const PLAN = createPlan({
  duration: DURATION,
  hole: [[0, 0.002], [9.55, 0.002], [10.25, 0.006], [10.65, 0.006], [11.35, 0.0008], [12.15, 0.0008], [12.9, 0.002], [15, 0.002]],
  image: [6.0, WOW_T],
  // the cutaway wall lifts at beat 2, drops back once the camera is inside (dark box), lifts again for the way out
  wall: [[0, 0], [3.0, 0], [3.55, 1], [6.3, 1], [6.75, 0], [11.9, 0], [12.25, 1], [15, 1]],
  rays: [
    { id: "m2", from: "mastTop", on: 3.55, draw: 0.6, off: 5.6 },
    { id: "k2", from: "keel", on: 4.05, draw: 0.6, off: 5.6 },
    { id: "s5", from: "sun", on: 12.75, draw: 0.55, off: 99 },
    { id: "m5", from: "mastTop", on: 13.05, draw: 0.55, off: 99 },
    { id: "k5", from: "keel", on: 13.35, draw: 0.55, off: 99 },
  ],
  loupe: [9.05, 9.4, 12.0, 12.3],
});
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__pinHash = PLAN_HASH_NOW;
if (checkFrustum() > 1e-9) throw new Error("163: pinhole frustum disagrees with project()");

// ---------------------------------------------------------------- camera: one move per beat, still holds
const CY = HOLE[1];
const IN_Z = -0.03;                     // inside the box, just behind the front wall
const inside = (x, fov, ny) => {       // looking straight at the screen; ny = NDC height of the screen centre
  const half = Math.tan((fov * Math.PI) / 360) * (BOX.f + IN_Z);
  return { pos: [x, CY - ny * half, IN_Z], target: [x, CY - ny * half, -BOX.f], fov };
};
export const SHOTS = {
  B1a: { pos: [-0.2, 0.32, 0.66], target: [0.0, 0.15, -0.12], fov: 35 },
  B1b: { pos: [-0.74, 0.36, 0.36], target: [0.1, 0.16, 0.02], fov: 35 },
  B2: { pos: [-1.62, 0.3, 0.25], target: [0, 0.165, 0.25], fov: 27 },
  B2b: { pos: [-1.58, 0.3, 0.25], target: [0, 0.165, 0.25], fov: 27 },
  B3m: { pos: [-0.42, 0.2, -0.1], target: [0, CY, -0.3], fov: 50 },
  B3: inside(0, 68, 0.1),
  B4: inside(-0.117, 78, 0.1),
  B5m: { pos: [-0.42, 0.25, -0.2], target: [0.0, 0.2, 0.1], fov: 45 },
  B5: { pos: [-0.78, 0.38, -0.68], target: [0.5, -0.02, 0.45], fov: 49 },
  B5b: { pos: [-0.75, 0.38, -0.65], target: [0.5, -0.02, 0.45], fov: 49 },
};
const K = SHOTS;
export const CAMERA = [
  { t: 0, ...K.B1a },
  { t: 2.9, ...K.B1b, ease: "inOutSine", path: "arc" },
  { t: 3.6, ...K.B2, ease: "inOutCubic" },
  { t: 5.6, ...K.B2b, ease: "inOutSine" },
  { t: 6.05, ...K.B3m, ease: "inCubic" },
  { t: 6.6, ...K.B3, ease: "outCubic" },
  { t: 9.0, ...K.B3, ease: "linear" },
  { t: 9.5, ...K.B4, ease: "inOutCubic" },
  { t: 12.0, ...K.B4, ease: "linear" },
  { t: 12.4, ...K.B5m, ease: "inCubic" },
  { t: 13.0, ...K.B5, ease: "outCubic" },
  { t: DURATION, ...K.B5b, ease: "inOutSine" },
];
export const MOVES = [[0, 2.9], [2.9, 3.6], [5.6, 6.6], [9.0, 9.5], [12.0, 13.0]];

// ---------------------------------------------------------------- framing: the screen / box never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.cx - C.w / 2 - 6, C.y - 6, C.w + 12, C.h + 12);
const SCR = [[-BOX.W / 2, CY - BOX.H / 2, -BOX.f], [BOX.W / 2, CY + BOX.H / 2, -BOX.f]];
const HOLEPT = [HOLE];
export const FRAMING = framingReport([
  { id: "hole", pts: HOLEPT, required: true, from: 0, to: 2.9 },
  { id: "screen3", box: SCR, required: true, from: 6.6, to: 9.0 },
  { id: "screen4", box: SCR, required: true, from: 9.5, to: 12.0 },
], CAMERA, { duration: DURATION, drift: S.camera.drift, fov: S.camera.fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.PIN_NOGATE) throw new Error(`163-pinhole-camera framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan's events + camera moves
const SND = S.sound;
const RAYHZ = { mastTop: 523.25, keel: 392, sun: 659.25 };
const VOICES = {
  wallUp: (e) => [
    { type: "clack", gain: SND.wall.gain, pitch: 0.7 },
    { type: "whoosh", dir: "out", dur: e.dur + 0.3, pitch: 0.8, gain: SND.move.gain * 0.9, offset: 0.05 },
  ],
  wallDown: (e) => [{ type: "thud", dur: 0.35, gain: SND.wall.gain * 0.7, pitch: 0.8, offset: e.dur }],
  rayOn: (e) => [{ type: "pluck", hz: RAYHZ[e.id], decay: 1.4, bright: 0.55, dur: 1.3, gain: SND.ray.gain }],
  rayHit: (e) => [{ type: "click", gain: SND.hit.gain, pitch: e.id === "keel" ? 0.8 : 1.1 }],
  image: (e) => [
    { type: "riser", dur: e.dur, pitch: 0.8, gain: SND.image.gain * 0.6 },
    { type: "chime", dur: 2.2, pitch: 0.9, notes: 5, gain: SND.image.gain, offset: e.dur },
  ],
  widen: (e) => [{ type: "servo", dur: e.dur, hz: 110, hz2: 220, grit: 0.2, gain: SND.servo.gain }],
  narrow: (e) => [{ type: "servo", dur: e.dur, hz: 220, hz2: 82, grit: 0.2, gain: SND.servo.gain }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.move.gain }],
};
export const EVENTS = [
  ...PLAN.events.filter((e) => !(e.kind === "widen" || e.kind === "narrow") || e.t < 12), // the hole's quiet reset in beat 5 has no cue
  ...MOVES.map(([a, b]) => ({ kind: "move", t: a, dur: b - a })),
].sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0.25, type: "chime", dur: 1.6, pitch: 1.4, notes: 3, gain: 0.18, seed: 11 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 163, pan: (e) => (e.kind === "rayOn" || e.kind === "rayHit" ? (e.id === "sun" ? 0.25 : e.id === "keel" ? -0.2 : 0.1) : 0) }),
];
export const DUCK = [];

export const NOTES = {
  mechanism: "rays.js: S = H + (H - P) f / (P.z - H.z) through the pinhole; the image is the diorama rendered from the pinhole through the screen's exact frustum (checkFrustum < 1e-9), sampled at (u, 1 - v), blurred by a disc d (D + f) / D, gain (d / D0)^2, cos^4 fall-off.",
  planHash: PLAN_HASH_NOW,
  events: PLAN.events,
  framing: FRAMING.ok ? "ok (hole / screen inside the safe area, never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
};
