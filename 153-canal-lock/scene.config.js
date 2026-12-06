// scene.config.js — 153-canal-lock: "A staircase for boats" (style "canal-lock").
// Plain data + the style's pure planner (levels.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: gate creaks and the thud as the
// mitres meet, the paddle ratchet, a rushing fill that fades with the head, bubbles while it churns, one rising
// marimba note for every brick course the water drowns, a chime when the levels match.
// World: canal along +X, chamber x ∈ [-3.4, 3.4], lower pound level 0, upper pound 1.2, banks 0.35 / 1.55.
import { STYLE_SPEC as S } from "./_atlas/styles/canal-lock/spec.js";
import { createPlan, fingerprint, LOCK } from "./_atlas/styles/canal-lock/levels.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "153-canal-lock";
export const STYLE = "canal-lock";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 153: times + labels verbatim)
export const BEATS = [
  { id: "hill", t: 0, dur: 3, label: "A boat meets a hill" },
  { id: "in", t: 3, dur: 3, label: "In, and the gates shut" },
  { id: "fill", t: 6, dur: 3, label: "Water in, the boat rises" },
  { id: "level", t: 9, dur: 3, label: "Level: the top gate opens" },
  { id: "away", t: 12, dur: 3, label: "One step up, no engine" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`153: label too long: ${b.label}`);
// exactly one label at all times: the old label slides up and fades while the new one rises in (S.caption.fade s),
// finishing LAG after the beat start.
const FADE = S.caption.fade, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - FADE + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - FADE + LAG)) / FADE;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the step plan (levels.js)
export const PLAN = createPlan({
  duration: DURATION,
  seed: 153,
  boat: [[0, -9.6], [3.0, -5.0], [4.4, -1.6], [5.2, -0.45], [5.9, 0], [10.2, 0], [11.2, 0.7], [12.0, 2.0], [16.0, 6.4]],
  lowerGate: [[0, 0], [5.15, 0], [5.95, 1, "inOutSine"]],
  upperGate: [[0, 1], [9.05, 1], [10.35, 0, "inOutSine"]],
  paddle: [[0, 0], [6.0, 0], [6.4, 1], [9.0, 1]],
  fillEnd: 8.95,
  glide: 2.6, depart: 10.3, hero: 12.05,
});
// Node (sound) and page (picture) must agree on the plan: recorded here, checked in both.
export const PLAN_HASH = "40431e2a";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__canalHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`153-canal-lock: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// clearances the plan must keep: the closing lower leaves sweep to x0 + 0.76 at the boat's corners
{
  const stern = PLAN.boatX(PLAN.cfg.lowerGate[1][0]) - LOCK.boatLen / 2;
  if (stern < LOCK.x0 + 0.78) throw new Error(`153: lower leaves would hit the stern (${stern.toFixed(2)})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const K = (t, pos, target, ease) => ({ t, pos, target, fov, ...(ease ? { ease } : {}) });
export const CAMERA = [
  K(0, [-15.0, 4.2, -2.8], [-3.0, 0.9, 0.5]),
  K(3.0, [-14.0, 4.2, -2.6], [-2.5, 0.9, 0.5], "inOutSine"),
  K(3.9, [-5.4, 6.2, 3.6], [-0.4, 0.0, -0.6], "inOutSine"),
  K(5.95, [-5.3, 6.2, 3.5], [-0.3, 0.0, -0.6], "linear"),
  K(6.4, [1.6, 4.0, 2.3], [1.6, 0.58, -0.8], "inOutSine"),
  K(9.0, [1.6, 4.05, 2.3], [1.6, 0.63, -0.8], "linear"),
  K(9.7, [-1.6, 3.8, 2.6], [4.0, 1.1, -0.4], "inOutSine"),
  K(12.0, [-1.5, 3.8, 2.55], [4.2, 1.1, -0.4], "linear"),
  K(13.0, [10.8, 4.6, 4.6], [-1.5, 0.6, -0.8], "inOutSine"),
  K(DURATION, [10.4, 4.5, 4.4], [-1.5, 0.6, -0.8], "linear"),
];

// ---------------------------------------------------------------- framing check: the boat never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const boatBox = (t) => {
  const b = PLAN.boat(t), h = LOCK.boatLen / 2, w = LOCK.boatW / 2;
  const pts = [];
  for (const x of [-h, h]) for (const y of [0.12, 0.62]) for (const z of [-w, w]) pts.push([b.x + x, b.y + y, z]);
  return pts;
};
// close-ups (beats 3-4) deliberately crop the 4 m boat, so the gate only checks the caption plate in the wide shots
export const FRAMING = framingReport([
  { id: "boatWide1", pts: boatBox, required: true, from: 0, to: 6.2 },
  { id: "boatHero", pts: boatBox, required: true, from: 13.0, to: DURATION },
], CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.CANAL_NOGATE) throw new Error(`153-canal-lock framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const VOICES = {
  glide: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.5, q: 0.8, gain: SND.glide.gain }],
  creak: (e) => [{ type: "servo", dur: e.dur, hz: e.hz, hz2: e.hz * 0.78, grit: 0.7, gain: SND.creak.gain }],
  shut: () => [{ type: "thud", dur: 0.5, pitch: 0.7, gain: SND.shut.gain }, { type: "clack", dur: 0.12, pitch: 0.6, gain: 0.3, offset: 0.02 }],
  ratchet: (e) => [{ type: "tick", dur: 0.025, pitch: 1.0 + 0.04 * e.i, gain: SND.ratchet.gain }],
  rush: (e) => [{ type: "rumble", dur: e.dur, pitch: 1.6, gain: SND.rush.gain * (0.25 + 0.75 * e.flow) }],
  bubble: (e) => [{ type: "bubble", dur: 0.12, pitch: e.pitch, gain: SND.bubble.gain }],
  course: (e) => [{ type: "marimba", dur: 0.7, hz: 262 * Math.pow(2, SCALE[e.k - 1] / 12), decay: 0.25, gain: SND.course.gain }],
  level: () => [{ type: "chime", dur: 1.6, pitch: 1.0, notes: 4, gain: SND.level.gain }],
  open: () => [{ type: "thud", dur: 0.4, pitch: 1.1, gain: 0.35 }],
  depart: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.55, q: 0.8, gain: SND.glide.gain }],
  hero: () => [{ type: "marimba", dur: 1.4, hz: 392, notes: [0, 4, 7, 12], step: 0.14, decay: 0.35, gain: SND.hero.gain }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "rumble", dur: DURATION, pitch: 2.2, gain: SND.water.gain, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 153, pan: (e) => (e.kind === "bubble" ? (e.t * 7.3) % 0.6 - 0.3 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "levels.js: a step plan — boat on a monotone cubic, eased gate leaves, linear paddle keys, chamber level by Torricelli's law (√h falls linearly with the integrated paddle opening), free-fall paddle jets until drowned, then a boil.",
  planHash: PLAN_HASH_NOW,
  steps: PLAN.STEPS,
  courses: PLAN.courses.map((c) => +c.t.toFixed(3)),
  framing: FRAMING.ok ? "ok (boat inside frame, never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
