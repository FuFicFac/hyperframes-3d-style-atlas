// scene.config.js — 148-kaleidoscope: "Three mirrors, a few beads" (style "kaleidoscope").
// Plain data + the style's pure planner (mirror.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives picture and sound: a rattle and a tick per chip as it lands
// after each turn, the lid's click, the pull-out and push-in whooshes, one rising blip per ring of mirror copies as
// they unfold around the real wedge, a soft low note as the copies dim.
// World: table at y = 0, tube axis at y = 0.085 along x; eyepiece window at x = +0.19, chamber mid-plane at x = -0.1855.
import { STYLE_SPEC as S } from "./_atlas/styles/kaleidoscope/spec.js";
import { createPlan, fingerprint, minGapRatio, KALEIDO as K } from "./_atlas/styles/kaleidoscope/mirror.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";

export const ID = "148-kaleidoscope";
export const STYLE = "kaleidoscope";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 148: times + labels verbatim)
export const BEATS = [
  { id: "window", t: 0, dur: 3, label: "A window of pure pattern", lines: ["A window of", "pure pattern"] },
  { id: "turn", t: 3, dur: 3, label: "Turn it: all new again", lines: ["Turn it:", "all new again"] },
  { id: "mirrors", t: 6, dur: 3, label: "Inside: just three mirrors", lines: ["Inside: just", "three mirrors"] },
  { id: "chips", t: 9, dur: 3, label: "And a few bits of glass", lines: ["And a few", "bits of glass"] },
  { id: "wedge", t: 12, dur: 3, label: "One wedge is real", lines: ["One wedge", "is real"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`148: wrapped label differs: ${b.label}`);
// exactly one label at all times: the old label rolls up out of the fixed plate while the new one rolls in
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].lines, b: b.lines, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.lines, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (mirror.js)
export const PLAN = createPlan({
  seed: 148,
  turns: [{ t0: 3.05, t1: 3.8 }, { t0: 3.95, t1: 4.7 }],
  lid: { t0: 8.25, t1: 8.95 },
  breathe: [0, 3.0],
  jiggle: [13.9, 15.0],
});
export const PLAN_HASH = "e62aa8af"; // recorded from this code; Node (sound) and the page (picture) must agree
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__kaleidoHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`148-kaleidoscope: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
export const GAPS = [0, 1, 2].map((k) => minGapRatio(PLAN, k));
if (Math.min(...GAPS) < 0.5) throw new Error(`148-kaleidoscope: chips stacked (gap ratios ${GAPS.map((g) => g.toFixed(2))})`);

// the beat-5 screen pass (real wedge, unfold, dim, outline)
export const LIFT = [5.7, 6.45]; // the mirror facing the cutaway lifts out (beat 3)
export const WEDGE = { realIn: [11.72, 12.0], reveal0: 12.05, dim: [13.0, 13.8], outline: [13.0, 13.6] };
export const wedgeAt = (t) => {
  const sm = (a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const s = (x) => x * x * (3 - 2 * x);
  return { realA: s(sm(...WEDGE.realIn)), reveal: t - WEDGE.reveal0, dim: s(sm(...WEDGE.dim)), outline: s(sm(...WEDGE.outline)) };
};

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const yA = K.axisY, eyeX = K.eye.x1 + 0.0004, cX = K.chipX;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const from = (target, dir, d) => {
  const L = Math.hypot(...dir);
  return { pos: target.map((v, i) => r5(v + (dir[i] / L) * d)), target: target.map(r5), fov };
};
// head-on: the chamber triangle (side 0.045 m) spans 700 px of the 1080 px frame
const dH = ((K.side * 1080) / 700 / 2) / Math.tan((fov * Math.PI) / 360);
const E0 = from([eyeX, yA, 0], [1, 0, 0], 0.034);
const E1 = from([0.15, yA, 0], [1, 0.14, 0.2], 0.19);
const S3 = from([-0.02, yA + 0.012, 0.0], [0.42, 0.6, 0.68], 0.43);
const S3b = from([-0.04, yA + 0.012, 0.0], [0.38, 0.58, 0.72], 0.38);
const S4a = from([cX, yA, 0], [-0.7, 0.35, 0.62], 0.15);
const S4b = from([cX, yA, 0], [-0.85, 0.22, 0.48], 0.118);
const H5 = from([cX, yA, 0], [-1, 0, 0], r5(dH));
export const SHOTS = { E0, E1, S3, S3b, S4a, S4b, H5 };
export const CAMERA = [
  { t: 0, ...E0 },
  { t: 4.95, ...E0 },
  { t: 5.25, ...E1, ease: "inCubic" },
  { t: 5.7, ...S3, ease: "outCubic" },
  { t: 6.1, ...S3 },
  { t: 7.9, ...S3b, ease: "inOutSine" },
  { t: 8.85, ...S4a, ease: "inOutCubic" },
  { t: 10.9, ...S4b, ease: "inOutSine" },
  { t: 11.7, ...H5, ease: "inOutCubic" },
  { t: DURATION, ...H5 },
];

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events + the shot events
const SND = S.sound;
const PT = S.pattern;
const extra = [
  { kind: "move", t: 4.95, dur: 0.75 },
  { kind: "mirrors", t: LIFT[0] },
  { kind: "move", t: 7.95, dur: 0.9 },
  { kind: "move", t: 10.95, dur: 0.75 },
  { kind: "wedge", t: 11.75 },
  ...[1, 2, 3, 4, 5, 6].map((k) => ({ kind: "ring", t: Math.round((WEDGE.reveal0 + (k - 1) * PT.revealStep) * 1000) / 1000, k })),
  { kind: "dim", t: WEDGE.dim[0] },
  { kind: "outline", t: WEDGE.outline[0] + 0.05 },
];
export const EVENTS = [...PLAN.events, ...extra].sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
const VOICES = {
  turn: (e) => [{ type: "whir", dur: e.dur, hz: 180, hz2: 260, gain: SND.turn.gain }, { type: "paper", dur: e.dur * 0.9, density: 0.6, gain: 0.12 }],
  land: (e) => [{ type: e.bead ? "tick" : "clack", dur: e.bead ? 0.025 : 0.06, pitch: 2.4 * (0.006 / e.r), gain: SND.land.gain * (e.bead ? 0.8 : 0.6) }],
  lid: () => [{ type: "click", dur: 0.03, pitch: 0.9, gain: 0.5 }, { type: "servo", dur: 0.6, hz: 300, hz2: 420, grit: 0.2, gain: 0.08 }],
  rattle: () => [{ type: "clack", dur: 0.08, pitch: 2.2, gain: 0.25 }, { type: "tick", dur: 0.03, pitch: 2.6, gain: 0.2, offset: 0.07 }, { type: "tick", dur: 0.03, pitch: 3.0, gain: 0.16, offset: 0.15 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.8, q: 1.0, gain: 0.2 }],
  mirrors: () => [{ type: "chime", dur: 1.5, pitch: 1.2, notes: 3, gain: 0.22 }],
  wedge: () => [{ type: "sparkle", dur: 1.0, pitch: 1.1, gain: 0.2 }],
  ring: (e) => [{ type: "blip", dur: 0.08, notes: [0], pitch: Math.pow(2, (e.k * 2) / 12) * 1.2, gain: SND.ring.gain }],
  dim: () => [{ type: "pad", dur: 2.0, root: 73.5, chord: [0, 7], brightness: 500, attack: 0.3, release: 1.2, gain: 0.25 }],
  outline: () => [{ type: "chime", dur: 1.8, pitch: 1.0, notes: 5, gain: 0.26 }],
};
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0.05, type: "sparkle", dur: 2.4, pitch: 0.9, gain: 0.16, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 148, pan: (e) => (e.kind === "land" ? ((e.chip % 5) - 2) * 0.15 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "mirror.js: seeded chips + three rest layouts (rejection sampling), chip poses a closed form of the tube angle; the picture folds a head-on render of the real chips by repeated reflection (exact symmetry).",
  planHash: PLAN_HASH_NOW,
  gapRatios: GAPS.map((g) => g.toFixed(2)),
  headOnDistance: dH,
};
