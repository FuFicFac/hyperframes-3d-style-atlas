// scene.config.js — 142-plasma-globe: "Lightning you can touch" (style "plasma-globe").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the switch click and plasma buzz when the core
// lights, a crackle tick as each streamer is born and each fork appears, a zap at every touch (a chime on the hero
// touch), a sustained arc buzz while a probe holds the arc, a pop when the arc jumps, a whoosh as the probe leaves.
// World: the globe's base stands on the desk at the origin; the glass sphere's centre is at y = GLOBE.cy (0.352 m).
import { STYLE_SPEC as S } from "./_atlas/styles/plasma-globe/spec.js";
import { createPlan, fingerprint, GLOBE } from "./_atlas/styles/plasma-globe/arcs.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "142-plasma-globe";
export const STYLE = "plasma-globe";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 142: times + labels verbatim)
export const BEATS = [
  { id: "gas", t: 0, dur: 3, label: "A glass ball of thin gas", lines: ["A glass ball", "of thin gas"] },
  { id: "core", t: 3, dur: 3, label: "High voltage at the core", lines: ["High voltage", "at the core"] },
  { id: "wander", t: 6, dur: 3, label: "Streamers wander the glass", lines: ["Streamers wander", "the glass"] },
  { id: "touch", t: 9, dur: 3, label: "Touch: they all find you", lines: ["Touch: they all", "find you"] },
  { id: "path", t: 12, dur: 3, label: "The easiest path wins", lines: ["The easiest", "path wins"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`142: wrapped label differs: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (arcs.js)
const T_CORE = 3.0;
// beat 2: six streamers reach out one by one; beat 3: the other six join, forks appear
const BIRTH_EVEN = [3.35, 3.6, 3.85, 4.1, 4.35, 4.6];
const BIRTH_ODD = [6.05, 6.17, 6.29, 6.41, 6.53, 6.65];
const births = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? BIRTH_EVEN[i / 2] : BIRTH_ODD[(i - 1) / 2]));
const PROBE_A = { id: "A", axis: [0.95, 0.75, 0.35],
  keys: [[9.15, 1.0, 0.18], [9.9, 1.0, 0.18], [11.5, 0.85, -0.1], [13.0, 0.85, -0.1]],
  enter: [8.3, 9.15], lift: [13.05, 13.25], exit: [13.25, 14.1] };
const PROBE_B = { id: "B", axis: [-1.0, 0.25, 0.35],
  keys: [[12.4, -0.85, 0.3]],
  enter: [11.75, 12.4], lift: null, exit: [13.95, 14.7] };
const FORKS = { t0: 6.2, step: 0.08, dur: 0.3 };

const EV = [
  { kind: "core", t: T_CORE },
  { kind: "hum", t: T_CORE, dur: DURATION - T_CORE },
  ...births.map((t, i) => ({ kind: "birth", t, i })),
  ...[0, 3, 6, 9].map((k) => ({ kind: "fork", t: FORKS.t0 + k * FORKS.step, k })),
  { kind: "approach", t: PROBE_A.enter[0], dur: PROBE_A.enter[1] - PROBE_A.enter[0] },
  { kind: "touch", t: PROBE_A.enter[1], hero: true },
  { kind: "arc", t: PROBE_A.enter[1], dur: PROBE_A.lift[0] - PROBE_A.enter[1] },
  { kind: "approach", t: PROBE_B.enter[0], dur: PROBE_B.enter[1] - PROBE_B.enter[0] },
  { kind: "touch", t: PROBE_B.enter[1] },
  { kind: "jump", t: PROBE_A.lift[0] + 0.04 },
  { kind: "leave", t: PROBE_B.exit[0] },
  { kind: "spread", t: PROBE_B.exit[0] + 0.1 },
];

export const PLAN = createPlan({
  seed: 142,
  duration: DURATION,
  core: { t: T_CORE, flicker: [0.35, 0.06, 0.7, 0.18, 0.95, 0.45, 1.0, 0.75, 1.0], idle: 0.09, idlePulse: 0.35 },
  haze: { idle: 0.45, on: 1.0 },
  births, growDur: 0.4,
  forks: FORKS,
  wander: { amp: 0.55, lean: 0.08, f: [0.45, 1.0] },
  wiggle: { amp: 0.016, tight: 0.6 },
  probes: [PROBE_A, PROBE_B],
  engage: { dur: 0.3, stagger: 0.03, offDur: 0.14, offStagger: 0.012 },
  events: EV,
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "b052cbc9";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__plasmaHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`142-plasma-globe: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const C = [0, GLOBE.cy, 0];
/** shot(rpx, cx, cy, az, el): the globe's outline drawn with radius rpx px, its centre at pixel (cx, cy) */
const shot = (rpx, cx, cy, { az = 0, el = 0.12 } = {}) => {
  const tanH = Math.tan((fov * Math.PI) / 360);
  const k = (tanH * rpx) / 540;
  const dist = Math.sqrt(GLOBE.R * GLOBE.R + (GLOBE.R / k) ** 2);
  const back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const nx = cx / 960 - 1, ny = 1 - cy / 540;
  const hw = dist * tanH * (16 / 9), hh = dist * tanH;
  const target = [0, 1, 2].map((j) => C[j] - right[j] * nx * hw - up[j] * ny * hh);
  const pos = [0, 1, 2].map((j) => target[j] + back[j] * dist);
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const S0 = shot(440, 1155, 480, { az: 0.14, el: 0.2 });
const S1 = shot(455, 1160, 500, { az: 0.1, el: 0.16 });
const S2 = shot(520, 1170, 520, { az: -0.04, el: 0.12 });
const S3 = shot(590, 1180, 540, { az: 0.08, el: 0.1 });
const S4 = shot(560, 1160, 535, { az: 0.0, el: 0.1 });
export const SHOTS = { S0, S1, S2, S3, S4 };
export const CAMERA = [
  { t: 0, ...S0 },
  { t: 2.8, ...S1, ease: "inOutSine" },
  { t: 5.6, ...S1 },
  { t: 6.6, ...S2, ease: "inOutSine" },
  { t: 8.2, ...S2 },
  { t: 9.4, ...S3, ease: "inOutSine" },
  { t: 11.8, ...S3 },
  { t: 12.6, ...S4, ease: "inOutSine" },
  { t: DURATION, ...S4 },
];

// ---------------------------------------------------------------- framing check: the globe never under the caption
const CP = S.caption;
export const CAPTION_RECT = pxRect(CP.x, CP.y, CP.w + 12, CP.h + 14);
const ring = [];
for (let a = 0; a < 48; a++) for (const el of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
  const az = (a / 48) * Math.PI * 2;
  ring.push([GLOBE.R * Math.cos(el) * Math.sin(az), GLOBE.cy + GLOBE.R * Math.sin(el), GLOBE.R * Math.cos(el) * Math.cos(az)]);
}
// each globe point is its own region so the keep-out test is per point (the globe is round; its box would overlap)
export const FRAMING = framingReport(ring.map((p, i) => ({ id: `g${i}`, pts: [p], required: true })), CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, dt: 0.1, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.PLASMA_NOGATE) {
  throw new Error(`142-plasma-globe framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  core: () => [{ type: "click", dur: 0.03, pitch: 0.7, gain: 0.8 }, { type: "buzz", dur: 0.5, hz: 120, flicker: 0.8, gain: 0.35 }],
  hum: (e) => [{ type: "buzz", dur: e.dur, hz: 120, flicker: 0.25, gain: SND.buzz.gain }],
  birth: (e) => [{ type: "tick", dur: 0.025, pitch: 1.1 + 0.05 * (e.i % 4), gain: SND.tick.gain }, { type: "buzz", dur: 0.18, hz: 240, flicker: 0.9, gain: 0.12 }],
  fork: (e) => [{ type: "tick", dur: 0.02, pitch: 1.5 + 0.1 * e.k, gain: SND.tick.gain * 0.7 }],
  approach: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 1.1, gain: 0.2 }],
  touch: (e) => [
    { type: "clack", dur: 0.1, pitch: 1.4, gain: 0.45 },
    { type: "buzz", dur: 0.7, hz: 240, flicker: 0.7, gain: SND.zap.gain * (e.hero ? 0.6 : 0.45) },
    ...(e.hero ? [{ type: "chime", dur: 1.6, pitch: 1.0, notes: 4, gain: 0.28 }] : []),
  ],
  arc: (e) => [{ type: "buzz", dur: e.dur, hz: 180, flicker: 0.45, gain: 0.12 }],
  jump: () => [{ type: "pop", dur: 0.12, pitch: 1.3, gain: 0.5 }, { type: "buzz", dur: 0.4, hz: 300, flicker: 0.8, gain: 0.3 }],
  leave: () => [{ type: "whoosh", dir: "out", dur: 0.7, pitch: 0.7, gain: 0.18 }],
  spread: () => [{ type: "chime", dur: 1.4, pitch: 0.75, notes: 5, sparkle: 0.6, gain: 0.22 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 142, pan: (e) => (e.kind === "birth" ? ((e.i % 3) - 1) * 0.3 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "arcs.js: an art-directed closed-form plan — 12 seeded streamers (9-point polylines + 4-point forks) whose free ends wander by sums of sines; probe engagement (table times, staggered) eases ends onto the contact point and tightens the wiggle into a rope; drawn as analytic ray-to-segment glows in the glass shader.",
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? "ok (globe never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
