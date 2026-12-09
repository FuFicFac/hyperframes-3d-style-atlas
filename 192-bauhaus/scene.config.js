// scene.config.js — 192-bauhaus: "Circle, square, triangle" (style "bauhaus").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a woodblock tock and a bell in each shape's own pitch when
// it lands, soft ticks as the solids turn front-on, a bell triad when the picture goes flat, low slides and clacks for
// the black bars, a tock per stacking step, knocks as the ring rocks, the three-note chord when the stack is complete.
import { STYLE_SPEC as S } from "./_atlas/styles/bauhaus/spec.js";
import { createPlan, frameCheck } from "./_atlas/styles/bauhaus/form-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { pxRect } from "./_atlas/kit/framing.js";

export const ID = "192-bauhaus";
export const STYLE = "bauhaus";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 192: times + labels)
// Beat 1's storyboard label "Three shapes, three colours" is 27 characters, over the 26-character limit; the
// orchestrator's review chose "Three shapes, three hues" (24) instead. The caption shows every label in lower case,
// as the storyboard's look asks.
export const BEATS = [
  { id: "shapes", t: 0, dur: 3, label: "Three shapes, three hues" },
  { id: "flat", t: 3, dur: 3, label: "Flat on: square, circle" },
  { id: "solid", t: 6, dur: 3, label: "Turn them: they are solid" },
  { id: "balance", t: 9, dur: 3, label: "Balance without symmetry" },
  { id: "hero", t: 12, dur: 3, label: "Circle, square, triangle" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`192: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the keyframe table (form-plan.js reads it)
export const TIMES = {
  enter: 0.8,                     // each solid starts 1 m out (cube from the left, sphere from the back, prism from the right)
  cubeIn: [0.0, 1.1],
  sphereIn: [0.12, 1.35],
  prismIn: [0.25, 1.6],
  turnCube: [2.2, 2.95],
  turnPrism: [2.3, 3.1],
  flat: 4.3,                      // the dolly zoom lands: the picture is flat
  barAIn: [6.5, 7.45],
  barBIn: [6.95, 7.9],
  cubeStack: [8.6, 9.2],
  prismHop: [9.1, 9.9],
  carryLift: 0.12,               // the prism is lifted, carried and set down 12 cm above the cube top
  postUp: [9.25, 9.75],          // the post stands up in the front lane ...
  postIn: [9.95, 10.35],         // ... and slides back against the cube's left face
  ring: { drop: [9.55, 9.9], height: 1.3, phi0: 0.34, decay: 0.24, period: 0.5, settle: 10.6, fade: 0.3 },
  barRise: [9.95, 10.5],
  barSlide: [10.5, 11.0],        // the long bar's foot lands in the (now still) ring, its underside on the sphere
  chord: 11.1,
  hero: 12.1,
};
// camera shots, fitted by kit/framing.fitShot from the plan's own geometry (az/el in degrees; az 0 = front-on)
const WIN = { x0: -0.92, x1: 0.92, y0: -0.6, y1: 0.9 };
const WIN3 = { x0: -0.82, x1: 0.94, y0: -0.6, y1: 0.82 }; // beat 3 close-up: the far cube stays clear of the badge
const WINH = { x0: -0.95, x1: 0.95, y0: -0.6, y1: 0.93 }; // the hero: solids + shadow composition fill the frame
const WINF = { x0: -0.93, x1: 0.93, y0: -0.5, y1: 0.9 };  // the flat shot: the caption sits on the table's front face
const WIN1 = { x0: -0.82, x1: 0.94, y0: -0.6, y1: 0.86 }; // beat 1: the far (left) cube stays clear of the badge corner
export const SHOTS = [
  { t: 0, subject: "row", az: 37, el: 22, fov: 30, fill: 0.88, window: WIN1 },
  { t: 2.15, subject: "row", az: 30, el: 18, fov: 30, fill: 1, window: WIN1, e: "inOutSine" },
  { t: 3.05, pivotZ: 2.4, subject: "flat", az: 4, el: 3, fov: 22, fill: 0.93, window: WINF, e: "inOutCubic" },
  { t: 4.3, pivotZ: 2.4, subject: "flat", az: 0, el: 0, fov: 4, fill: 0.95, window: WINF, e: "inOutSine" },
  { t: 5.25, pivotZ: 2.4, subject: "flat", az: 0, el: 0, fov: 4, fill: 0.95, window: WINF },
  { t: 7.9, subject: "bars", az: 40, el: 15, fov: 30, fill: 1, window: WIN3, e: "inOutSine" },
  { t: 8.85, subject: "bars", az: 38, el: 14, fov: 30, fill: 1, window: WIN3, e: "inOutSine" },
  { t: 9.6, subject: "bars+carry", az: 31, el: 10, fov: 30, fill: 1, window: WINH, e: "inOutSine" },
  { t: 11.3, subject: "hero", az: 24, el: 7, fov: 30, fill: 1, window: WINH, e: "inOutSine" },
  { t: 15, subject: "hero", az: 28, el: 6, fov: 30, fill: 1, window: WINH, push: 0.97, e: "inOutSine" },
];
export const PLAN = createPlan({ spec: S, T: TIMES, shots: SHOTS });

// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "0f8730bc";
export const PLAN_HASH_NOW = PLAN.fingerprint(DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__formHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`192-bauhaus: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- framing gate: subject in frame, never under the caption
const Cp = S.caption;
export const CAPTION_RECT = { id: "caption", ...pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14) };
export const BADGE_RECT = { id: "badge", ...pxRect(0, 0, 140, 110) };
// one region per piece (a loose rectangle around several pieces would hit the badge corner with empty space)
const T = TIMES;
const each = (tag, ids, from, to, { shadow = false, after = {} } = {}) => ids.map((id) => ({
  id: `${tag}-${id}${shadow ? "-shadow" : ""}`,
  pts: (t) => (t < (after[id] ?? -Infinity) || !PLAN.visibleAt(id, t) ? [] : shadow ? PLAN.shadowPoints(id, t) : PLAN.worldPoints(id, t)),
  from, to,
}));
const SOLIDS = ["cube", "sphere", "prism"], ALL = ["cube", "sphere", "prism", "barA", "barB", "ring"];
const landed = { cube: T.cubeIn[1], sphere: T.sphereIn[1], prism: T.prismIn[1], barA: T.barAIn[1], barB: T.barBIn[1], ring: T.ring.drop[1] };
export const FRAMING = frameCheck(
  PLAN,
  [
    ...each("b1", SOLIDS, 0, 3.0, { after: landed }),
    ...each("b2", SOLIDS, 3.0, 6.0),
    ...each("b2", SOLIDS, 3.6, 5.8, { shadow: true }),
    ...each("b3", ALL.slice(0, 5), 6.0, 9.0, { after: landed }),
    ...each("b4", ALL, 9.0, 12.0, { after: landed }),
    ...each("b5", ALL, 12.0, DURATION),
    ...each("b5", ALL, 12.0, DURATION, { shadow: true }),
  ],
  { duration: DURATION, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [CAPTION_RECT, BADGE_RECT] },
);
if (!FRAMING.ok && !globalThis.process?.env?.FORM_NOGATE) {
  throw new Error(`192-bauhaus framing: ${JSON.stringify(FRAMING.spans.slice(0, 8))}`);
}

// the camera is closed form (PLAN.camAt); these keys are its samples at the shot times, for export-spec / Blender
export const CAMERA = PLAN.shots.map((s) => { const c = PLAN.camAt(s.t); return { t: s.t, pos: c.pos, target: c.target, fov: c.fov, ease: s.e }; });
export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound, PITCH = SND.pitch;
const bellPitch = (hz) => hz / 880; // the kit chime's fundamental is 880 Hz x pitch
const VOICES = {
  slide: (e) => [{ type: "paper", dur: Math.max(0.3, e.dur * 0.85), pitch: 0.28, density: 0.7, gain: SND.slide.gain }],
  arrive: (e) => [
    { type: "marimba", hz: PITCH[e.shape] * 2, decay: 0.045, mallet: 0.95, dur: 0.25, gain: SND.wood.gain },
    { type: "chime", dur: 1.6, pitch: bellPitch(PITCH[e.shape]), gain: SND.bell.gain },
  ],
  turn: (e) => [{ type: "marimba", hz: PITCH[e.shape] * 3, decay: 0.03, mallet: 1, dur: 0.15, gain: 0.12 }, { type: "tick", pitch: 1.3, gain: 0.06 }],
  flat: () => [
    { type: "chime", dur: 2.2, pitch: bellPitch(PITCH.cube), gain: 0.12 },
    { type: "chime", dur: 2.2, pitch: bellPitch(PITCH.sphere), gain: 0.11, seed: 31 },
    { type: "chime", dur: 2.2, pitch: bellPitch(PITCH.prism), gain: 0.1, seed: 37 },
  ],
  barSlide: (e) => [{ type: "paper", dur: Math.max(0.3, e.dur * 0.9), pitch: 0.2, density: 0.85, gain: 0.18 }],
  barStop: (e) => [{ type: "clack", dur: 0.12, pitch: 0.75 + 0.1 * e.n, gain: 0.32 }, { type: "marimba", hz: 196 + 24 * e.n, decay: 0.06, mallet: 0.9, dur: 0.3, gain: 0.16 }],
  lift: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.2, q: 1.1, gain: 0.07 }],
  stack: (e) => [
    { type: "marimba", hz: PITCH[e.shape] * 2, decay: 0.05, mallet: 0.95, dur: 0.25, gain: SND.wood.gain * 0.9 },
    { type: "chime", dur: 1.2, pitch: bellPitch(PITCH[e.shape]), gain: SND.bell.gain * 0.7 },
  ],
  barLean: () => [{ type: "clack", dur: 0.1, pitch: 0.65, gain: 0.2 }],
  postUp: () => [{ type: "clack", dur: 0.12, pitch: 0.7, gain: 0.3 }, { type: "marimba", hz: 174.61, decay: 0.07, mallet: 0.9, dur: 0.3, gain: 0.16 }],
  postIn: () => [{ type: "marimba", hz: 392.0 * 2, decay: 0.04, mallet: 0.95, dur: 0.2, gain: 0.18 }],
  ringLand: () => [{ type: "marimba", hz: 330, decay: 0.08, mallet: 0.85, dur: 0.35, gain: 0.22 }],
  ringRock: (e) => [{ type: "marimba", hz: 330, decay: 0.05, mallet: 0.8, dur: 0.25, gain: 0.13 / e.k }],
  chord: () => [
    { type: "chime", dur: 2.6, pitch: bellPitch(PITCH.cube), gain: 0.16 },
    { type: "chime", dur: 2.6, pitch: bellPitch(PITCH.sphere), gain: 0.15, seed: 41 },
    { type: "chime", dur: 2.6, pitch: bellPitch(PITCH.prism), gain: 0.14, seed: 43 },
    { type: "marimba", hz: 261.63, notes: [0, 4, 7], step: 0.0, decay: 0.5, dur: 1.6, gain: 0.12 },
  ],
  hero: () => [{ type: "pluck", dur: 2.4, hz: 130.81, notes: [0, 7, 12, 16], step: 0.07, decay: 1.8, bright: 0.45, gain: 0.3 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 192, pan: (e) => (e.shape === "cube" ? -0.25 : e.shape === "prism" ? 0.25 : 0) })
    .map((ev) => ({ ...ev, gain: (ev.gain ?? 1) * SND.hits })),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "form-plan.js: one keyframe table of positions and Euler rotations per piece (eased, closed form), a prism hop arc, the long bar's pivot rise, the ring's drop and damped rocking (rolling without slipping). The final stack is solved: the bar's foot is placed so its underside is tangent to the sphere, its length ends on the prism's sloped face. The camera is a closed-form function of t (fitted shots, dolly zoom by log tan(fov/2)).",
  planHash: PLAN_HASH_NOW,
  composition: { barFoot: [+PLAN.G.xF.toFixed(4), +PLAN.G.yF.toFixed(4)], ringX: +PLAN.G.ring.x.toFixed(4), barLength: +PLAN.G.Lb.toFixed(4), barLeanDeg: S.form.bar.alpha, faceContact: +PLAN.G.faceV.toFixed(4) },
  framing: FRAMING.ok ? "ok (subject inside the frame, never under the caption or the badge)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  captionRect: CAPTION_RECT,
};
