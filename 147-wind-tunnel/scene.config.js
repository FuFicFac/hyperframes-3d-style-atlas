// scene.config.js — 147-wind-tunnel: "Shape decides the drag" (style "wind-tunnel").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the fan, the servo as the model rises, a clack as
// it locks, the churn while the wake is wide, a soft tick per shed vortex, whirs while the shape morphs, a chime when
// the teardrop's wake closes, a whoosh into the stacked comparison.
// World: the main test section is centred on the model at the origin (smoke plane z = 0); two more sections stack
// above it (ball at y = 1.28, brick at y = 2.56) and are shown only from 11.3 s, for the comparison wide.
import { STYLE_SPEC as S } from "./_atlas/styles/wind-tunnel/spec.js";
import { createPlan, fingerprint, TUNNEL } from "./_atlas/styles/wind-tunnel/flow.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";

export const ID = "147-wind-tunnel";
export const STYLE = "wind-tunnel";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 147: times + labels verbatim)
export const BEATS = [
  { id: "empty", t: 0, dur: 3, label: "Smoke shows how air moves" },
  { id: "brick", t: 3, dur: 3, label: "A flat face: churning wake" },
  { id: "ball", t: 6, dur: 3, label: "A ball: better, not clean" },
  { id: "tear", t: 9, dur: 3, label: "A teardrop: air closes up" },
  { id: "compare", t: 12, dur: 3, label: "Smooth flow, less drag" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`147: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (flow.js)
// main: the brick rises in before beat 2 so it is in place (and churning) when its label lands; it rounds into a
// ball just before beat 3; the tail grows from 8.3 s and the wake collapses with it (the wow, ~9.3–10.3 s).
export const PLAN = createPlan({
  duration: DURATION,
  tunnels: [
    { id: "main", y: 0, riseFrom: -1.0, rise: [2.2, 2.85], wakeOn: [2.45, 3.0], morph1: [5.3, 5.95], morph2: [8.3, 10.2], wakeOff: [8.9, 10.3] },
    { id: "ball", y: TUNNEL.pitch, fixed: { k1: 1 } },
    { id: "brick", y: 2 * TUNNEL.pitch, fixed: { k1: 0 } },
  ],
  events: [{ kind: "fan", t: 0, dur: DURATION }, { kind: "pull", t: 11.5, dur: 1.7 }, { kind: "hero", t: 13.1 }],
});
export const SHOW_STACK = 11.3; // the two upper sections exist (visible) from here on
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "1b525cd7";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__tunnelHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`147-wind-tunnel: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: side view, one move per beat change
const fov = S.camera.fov;
const shot = (tx, ty, viewH, { el = 0.03, az = 0.08 } = {}) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  const pos = [tx + dist * Math.sin(az) * Math.cos(el), ty + dist * Math.sin(el), dist * Math.cos(az) * Math.cos(el)];
  return { pos: pos.map(r5), target: [tx, ty, 0].map(r5), fov };
};
const S0 = shot(0.6, -0.12, 1.62, { az: 0.11 });
const S1 = shot(0.5, -0.18, 1.5, { az: 0.08 });
const S2 = shot(0.62, -0.18, 1.5, { az: 0.05 });
const S3 = shot(1.6, 0.92, 4.62, { az: 0.06, el: 0.04 });
export const SHOTS = { S0, S1, S2, S3 };
export const CAMERA = [
  { t: 0, ...S0 },
  { t: 2.2, ...S1, ease: "inOutSine" },
  { t: 8.6, ...S1 },
  { t: 10.0, ...S2, ease: "inOutSine" },
  { t: 11.5, ...S2 },
  { t: 13.2, ...S3, ease: "inOutCubic" },
  { t: DURATION, ...S3 },
];
export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  fan: (e) => [
    { type: "hum", dur: e.dur, gain: SND.fan.gain },
    { type: "click", dur: 0.03, pitch: 0.8, gain: 0.5 },
    { type: "whoosh", dir: "in", dur: 1.4, pitch: 0.55, q: 0.8, gain: 0.22 },
  ],
  rise: (e) => [{ type: "servo", dur: e.dur, hz: 90, hz2: 170, gain: 0.32 }],
  lock: () => [{ type: "clack", dur: 0.12, pitch: 0.8, gain: 0.85 }],
  churn: (e) => [{ type: "rumble", dur: e.dur, pitch: 0.9, gain: 0.24 * e.level }],
  flap: (e) => [{ type: "tick", dur: 0.03, pitch: e.ball ? 0.7 : 0.5, gain: SND.flap.gain * (e.ball ? 0.7 : 1) }],
  morph: (e) => [{ type: "whir", dur: e.dur, hz: e.long ? 140 : 120, hz2: e.long ? 210 : 160, gain: 0.26 }],
  settle: () => [{ type: "clack", dur: 0.1, pitch: 1.1, gain: 0.25 }],
  closed: () => [{ type: "chime", dur: 1.6, pitch: 1.0, notes: 4, gain: SND.chime.gain }],
  pull: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.2 }],
  hero: () => [{ type: "chime", dur: 1.8, pitch: 0.75, notes: 5, gain: 0.6 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 147 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "flow.js: closed-form 2D potential-flow streamlines (warped cylinder for brick/ball, source-sink body for the teardrop) traced by bisection per column, travel-time dashes; art-directed separation + planned shed vortices for the bluff wakes.",
  planHash: PLAN_HASH_NOW,
};
