// scene.config.js — 159-honeycomb: "Six sides, no gaps" (style "honeycomb").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a soft wax pop per cup as it rises, a bright
// teal shimmer when the gaps light up, a clack + rising marimba note per ring as the walls snap to hexagons, a hush as
// the lattice spreads, bubbling as honey fills ring by ring, a chime into the hero and soft ticks as caps close.
import { STYLE_SPEC as S } from "./_atlas/styles/honeycomb/spec.js";
import { createPlan } from "./_atlas/styles/honeycomb/comb.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";

export const ID = "159-honeycomb";
export const STYLE = "honeycomb";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 159: times + labels verbatim)
export const BEATS = [
  { id: "cup", t: 0, dur: 3, label: "Soft wax, one round cell" },
  { id: "gaps", t: 3, dur: 3, label: "Round cells leave gaps" },
  { id: "hex", t: 6, dur: 3, label: "Pressed together: hexagons" },
  { id: "room", t: 9, dur: 3, label: "Same wax, the most room" },
  { id: "sealed", t: 12, dur: 3, label: "Filled, then sealed in wax" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`159: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (comb.js)
export const PLAN = createPlan();
export const PLAN_HASH = "6cb0b5eb"; // recorded; Node and the page must agree
export const PLAN_HASH_NOW = PLAN.fingerprint;
if (typeof globalThis.window !== "undefined") globalThis.window.__combHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`159-honeycomb: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: orbit keys (az 0 = camera on +Z)
const fov = S.camera.fov;
const R5 = (v) => Math.round(v * 1e5) / 1e5;
const shot = (target, az, el, d) => ({
  pos: [R5(target[0] + d * Math.sin(az) * Math.cos(el)), R5(target[1] + d * Math.sin(el)), R5(target[2] + d * Math.cos(az) * Math.cos(el))],
  target,
  fov,
});
export const SHOTS = {
  cupA: shot([0.05, 0.15, 0.05], -0.18, 0.8, 3.7),
  cupB: shot([1.0, 0.25, -0.1], -0.1, 0.84, 6.6),
  gapsA: shot([0.6, 0, -0.3], -0.05, 1.14, 9.6),
  gapsB: shot([0.2, 0, -0.4], 0.0, 1.16, 14.2),
  hexA: shot([0.2, 0, -0.4], -0.12, 1.02, 14.4),
  hexB: shot([0.2, 0, -0.4], 0.12, 0.98, 14.6),
  room: shot([0, 0, -2.0], 0.05, 0.95, 31),
  hero: shot([0, 0.6, -1.0], 0.2, 0.78, 21),
};
const k = (t, s, e = "inOutSine", path) => ({ t, ...s, ease: e, ...(path ? { path } : {}) });
const SH = SHOTS;
export const CAMERA = [
  k(0, SH.cupA),
  k(2.6, SH.cupB),
  k(4.1, SH.gapsA),
  k(5.7, SH.gapsB),
  k(6.0, SH.gapsB),
  k(6.4, SH.hexA),
  k(8.7, SH.hexB, "inOutSine", "arc"),
  k(8.9, SH.hexB),
  k(11.4, SH.room, "inOutCubic"),
  k(11.8, SH.room),
  k(14.6, SH.hero, "inOutCubic"),
  k(DURATION, SH.hero),
];

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PENT = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const VOICES = {
  rise: (e) => [
    { type: "squish", dur: 0.3, pitch: 1.25 + 0.06 * (e.rank % 5), gain: SND.rise.gain * (e.ring === 0 ? 1.15 : e.ring === 1 ? 0.8 : 0.5) },
    ...(e.ring === 0 ? [{ type: "pop", dur: 0.12, pitch: 0.9, gain: 0.22, offset: 0.35 }] : []),
  ],
  riseSoft: () => [{ type: "pop", dur: 0.1, pitch: 1.4, gain: SND.rise.gain * 0.35 }],
  gaps: () => [{ type: "chime", dur: 1.3, pitch: 1.9, notes: 4, sparkle: true, gain: 0.12 }],
  snap: (e) => [
    { type: "clack", dur: 0.1, pitch: 1.0 + 0.08 * e.ring, gain: SND.snap.gain * (e.ring === 0 ? 1 : 0.8) },
    { type: "marimba", dur: 0.6, hz: PENT[e.ring + 1], decay: 0.22, gain: 0.2 },
  ],
  spread: (e) => (e.ring === 5 ? [{ type: "whoosh", dir: "out", dur: 1.6, pitch: 0.7, gain: 0.1 }] : [{ type: "paper", dur: 0.3, density: 0.25, gain: 0.05 }]),
  fill: (e) => [{ type: "bubble", dur: 0.12, pitch: 0.7 + 0.05 * (e.ring % 4), gain: SND.fill.gain }, { type: "bubble", dur: 0.1, pitch: 0.9, gain: SND.fill.gain * 0.6, offset: 0.17 }],
  hero: () => [{ type: "chime", dur: 2.4, pitch: 1.0, notes: 5, gain: 0.14 }],
  cap: (e) => [{ type: "click", dur: 0.03, pitch: 0.8 + 0.04 * e.ring, gain: SND.cap.gain }, { type: "squish", dur: 0.22, pitch: 1.6, gain: SND.cap.gain * 0.5 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 159, pan: (e) => (e.rank != null ? ((e.rank % 3) - 1) * 0.2 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "comb.js: axial hex lattice, spiral build order by integer ring walk; per-cell rise / reshape (circle -> hexagon, outBack snap) / draw / fill / cap windows; state texture (h, m, fill, cap) read by instanced wall, honey and cap shaders and by the sheet's gap shader.",
  planHash: PLAN_HASH_NOW,
  cells: PLAN.cells.length,
};
