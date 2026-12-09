// scene.config.js — 199-illuminated-initial: "Gold on the first letter" (style "illuminated-initial").
// Plain data + the style's pure planner (initial-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The beats set every window of the plan; the picture and every sound cue read it.
// World: metres, Y up, the page's top surface at y = page thickness, +Z runs down the page (toward the camera),
// origin = centre of the initial's square panel.
import { STYLE_SPEC as S } from "./_atlas/styles/illuminated-initial/spec.js";
import { createInitialPlan } from "./_atlas/styles/illuminated-initial/initial-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "199-illuminated-initial";
export const STYLE = "illuminated-initial";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Gold on the first letter";

// ---------------------------------------------------------------- beats (storyboard times; labels word for word,
// except beat 1 "A ruled page, one big letter" (28 chars) -> "Ruled page, one big letter" and beat 4
// "Blue, red, then white lines" (27) -> "Blue, red, white lines": one word dropped from each to stay within 26)
export const BEATS = [
  { id: "rule", t: 0.0, dur: 3.0, label: "Ruled page, one big letter" },
  { id: "leaf", t: 3.0, dur: 3.0, label: "Gold leaf goes on first" },
  { id: "rub", t: 6.0, dur: 3.0, label: "Rub it until it shines" },
  { id: "paint", t: 9.0, dur: 3.0, label: "Blue, red, white lines" },
  { id: "gold", t: 12.0, dur: 3.0, label: "Gold on the first letter" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
// caption roll for beat k runs [t - lead, t - lead + roll]: the new line is fully in 0.1 s after its beat starts
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t - S.caption.lead : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan (every window from the beats)
export const PLAN_CFG = {
  windows: {
    outlinePanel: [B.rule.t + 0.04, B.rule.t + 0.85], outlineLetter: [B.rule.t + 0.06, B.rule.t + 2.4], outlineBase: [B.rule.t + 2.45, B.rule.t + 2.62],
    swell: [B.leaf.t, B.leaf.t + 0.45], leafLand: [B.leaf.t + 0.82, B.leaf.t + 2.55], leafStartMin: B.leaf.t + 0.02,
    burnEnter: [B.rub.t, B.rub.t + 0.3], burnRub: [B.rub.t + 0.3, B.rub.t + 2.5], burnExit: [B.rub.t + 2.5, B.rub.t + 2.85],
    blue: [B.paint.t, B.paint.t + 0.85], red: [B.paint.t + 0.5, B.paint.t + 1.15],
    filiLine: [B.paint.t + 1.1, B.paint.t + 1.95], filiDots: [B.paint.t + 1.45, B.paint.t + 2.35], filiCurl: [B.paint.t + 1.7, B.paint.t + 2.45],
    vines: [B.paint.t + 0.25, B.paint.t + 2.7], tendril: 0.38, pop: 0.26,
  },
  leaf: { h0: [0.05, 0.085] },
};
export const PLAN = createInitialPlan(PLAN_CFG);

// Picture (Chrome) and sound (Node) both use the plan: record its fingerprint and fail loudly in either environment if
// they ever disagree (ILLUM_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "d96d4575";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__illumHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.ILLUM_RECORD) {
  throw new Error(`199-illuminated-initial: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, holds between
const fov = S.camera.fov;
const shot = (t, target, az, el, d, ease, path) => ({
  t, fov,
  pos: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)].map((v) => +v.toFixed(5)),
  target: target.map((v) => +v.toFixed(5)),
  ...(ease ? { ease } : {}), ...(path ? { path } : {}),
});
const ORBIT_T = [0.087, 0.0, 0.05];
export const CAMERA = [
  shot(0, [0.05, 0.0, 0.012], 0.05, 0.98, 0.345),
  shot(B.leaf.t - 0.15, [0.012, 0.0, 0.0], 0.0, 0.9, 0.29, "inOutSine"),
  shot(B.leaf.t + 0.9, [0.0, 0.012, 0.018], -0.14, 0.72, 0.24, "inOutCubic"),
  shot(B.rub.t, [0.0, 0.012, 0.018], -0.14, 0.72, 0.24),
  shot(B.rub.t + 0.9, [0.0, 0.004, 0.018], 0.16, 0.5, 0.19, "inOutCubic"),
  shot(B.paint.t - 0.1, [0.0, 0.004, 0.018], 0.16, 0.5, 0.18, "inOutSine"),
  shot(B.paint.t + 0.9, [0.028, 0.0, -0.004], -0.06, 0.98, 0.3, "inOutCubic"),
  shot(B.gold.t, [0.028, 0.0, -0.004], -0.06, 0.98, 0.3),
  shot(B.gold.t + 0.8, ORBIT_T, -0.3, 0.9, 0.37, "inOutCubic"),
  shot(DURATION, ORBIT_T, 0.26, 0.92, 0.37, "inOutSine", "arc"),
];

// ---------------------------------------------------------------- framing gate: the panel stays inside the frame and
// clear of the caption plate in the close shots (beats 2-3)
export const CAPTION_RECT = pxRect(Math.round((1920 - S.caption.w - 12) / 2), S.caption.y, S.caption.w + 12, S.caption.h + 16);
const PH = PLAN.cfg.panel.half;
const PANEL_BOX = { box: [[-PH, 0, -PH], [PH, 0.0016, PH]] };
export const FRAMING = framingReport(
  (t) => (t >= B.leaf.t + 0.9 && t <= B.paint.t ? [{ id: "panel", ...PANEL_BOX, required: true }] : []),
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 0.98, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  rule: (e) => [{ type: "penScratch", dur: e.dur, speed: 1.7, pitch: 1.5, gain: SND.rule.gain }],
  ruleTick: () => [{ type: "tick", pitch: 1.7, gain: 0.05 }],
  ink: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.75, pitch: 0.95, gain: SND.ink.gain * (e.part === "letter" ? 1 : 0.6) }],
  write: (e) => [{ type: "penScratch", dur: e.dur, speed: 1.25, pitch: SND.scratch.pitch + 0.05 * (e.row % 3), gain: SND.scratch.gain }],
  swell: (e) => [
    { type: "squish", dur: 0.36, pitch: 0.7, gain: 0.16 },
    { type: "whoosh", dir: "in", dur: e.dur + 0.1, q: 1.2, pitch: 0.6, gain: 0.1 },
  ],
  flutter: (e) => [{ type: "paper", dur: Math.min(0.5, e.dur), density: 0.14, pitch: 1.7, gain: SND.flutter.gain }],
  land: () => [
    { type: "tick", pitch: 0.55, gain: SND.tap.gain },
    { type: "paper", dur: 0.08, density: 0.4, pitch: 1.25, gain: 0.05 },
  ],
  toolIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.12, q: 1.3, pitch: 0.8, gain: 0.16 }],
  rub: (e) => [
    { type: "rustle", dur: e.dur, density: 0.95, pitch: 0.55, gain: SND.rub.gain },
    { type: "servo", dur: e.dur, hz: 680, hz2: 790, grit: 0.08, gain: 0.025 },
  ],
  hop: () => [{ type: "tick", pitch: 0.9, gain: 0.07 }],
  shine: () => [{ type: "chime", dur: 1.6, sparkle: true, notes: 5, pitch: 1.0, gain: 0.14 }],
  toolOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.12, q: 1.2, pitch: 0.75, gain: 0.14 }],
  flood: (e) => [{ type: "rustle", dur: e.dur, density: 0.45, pitch: e.color === "blue" ? 0.42 : 0.58, gain: SND.paint.gain }],
  fili: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.9, pitch: 1.55, gain: 0.08 }],
  dot: (e) => [{ type: "tick", pitch: 1.3 + 0.12 * (e.n % 4), gain: SND.dot.gain }],
  vine: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.5, pitch: 0.8, gain: 0.06 }],
  pop: () => [{ type: "pop", pitch: 1.9, gain: 0.035 }],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 10, 14], dur: DURATION, attack: 1.2, release: 2.0, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 199, pan: (e) => e.pan ?? 0 }),
  // a gentle modal bell figure (D dorian) as the finished letter turns in the light
  { t: B.gold.t + 0.15, type: "marimba", hz: SND.bell.hz, notes: [0, 3, 7, 10, 12, 14], step: 0.26, decay: 0.9, mallet: 0.3, dur: 2.8, gain: SND.bell.gain, seed: 31 },
  { t: B.gold.t + 0.2, type: "chime", dur: 2.4, notes: 4, pitch: 0.9, gain: 0.1, seed: 33 },
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  leaves: PLAN.leaves.length,
  lanes: PLAN.lanes.map((l) => [l.id, +l.t0.toFixed(3), +l.t1.toFixed(3)]),
  burnEnd: +PLAN.burnEnd.toFixed(3),
  rowsPace: +PLAN.rows.v.toFixed(4),
  framing: { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans },
  mechanism: "initial-plan.js: letter = smooth union of polygons (signed distance field); outline = marching-squares contour timed by arc length; gesso bed = profile of the SDF x swell; leaf squares = greedy seeded cover, closed-form flutter; burnish = first-passage time of the contact disc along zig-zag lanes; grounds = Dijkstra geodesic flood per field piece; filigree = offset contour, inner rule, spiral curls and dot trefoils; vines = turtle curves by arc length.",
};
