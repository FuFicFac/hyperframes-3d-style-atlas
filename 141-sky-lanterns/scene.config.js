// scene.config.js — 141-sky-lanterns: "Warm air wants up" (style "sky-lanterns").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the flame catching, paper rustles as the bag fills,
// a soft whoosh as the cutaway opens, tugs, a riser into lift-off, launches near the shore and a chime for the crowd.
// World: the lake is an ellipse in front (y = 0 water), the jetty runs out from the near shore to z = -1.4, the hero
// lantern stands on a little wire stand at the jetty's end (ring at y = 0.66). Sunset glow toward -Z.
import { STYLE_SPEC as S } from "./_atlas/styles/sky-lanterns/spec.js";
import { createPlan, fingerprint, LANTERN } from "./_atlas/styles/sky-lanterns/lift.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { rng } from "./_atlas/kit/time.js";

export const ID = "141-sky-lanterns";
export const STYLE = "sky-lanterns";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 141: times + labels verbatim)
export const BEATS = [
  { id: "flame", t: 0, dur: 3, label: "Paper, a frame, a flame", lines: ["Paper, a frame,", "a flame"] },
  { id: "heat", t: 3, dur: 3, label: "The flame heats the air", lines: ["The flame", "heats the air"] },
  { id: "lighter", t: 6, dur: 3, label: "Warm air is lighter air", lines: ["Warm air is", "lighter air"] },
  { id: "lift", t: 9, dur: 3, label: "So the lantern lifts off", lines: ["So the lantern", "lifts off"] },
  { id: "crowd", t: 12, dur: 3, label: "Hundreds rise on the wind", lines: ["Hundreds rise", "on the wind"] },
];
for (const b of BEATS) {
  if (b.lines.join(" ") !== b.label) throw new Error(`141: wrapped label differs: ${b.label}`);
  if (b.label.length > 26) throw new Error(`141: label too long: ${b.label}`);
}
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (lift.js)
const J = S.jetty;
export const RING = [0, J.top + S.stand.h, 0];
export const PLAN = createPlan({
  duration: DURATION,
  seed: 141,
  at: RING,
  flame: { t: 0.3, stutter: [0.25, 0.05, 0.5, 0.2, 0.7, 0.45, 0.85, 0.7, 1] },
  inflate: { t0: 2.75, t1: 5.9, pre: 0.08 },
  warm: { t0: 0.6, t1: 10.4 },
  buoy: { b0: 0.35, b1: 0.75, W: 1.052 },
  ascent: { a: 1.15, v: 1.55 },
  wind: { w0: 1.3, w1: 0.1, dir: [0.22, -1] },
  tugs: [{ t: 7.15, h: 0.012, dur: 0.3, side: 1 }, { t: 7.8, h: 0.02, dur: 0.32, side: -1 }, { t: 8.38, h: 0.032, dur: 0.34, side: 1 }],
  cut: { open: [2.7, 3.25], close: [8.25, 8.7] },
  arrows: [5.85, 8.3],
  rustles: [3.15, 4.05, 4.95],
  crowd: {
    n: 560, seed: 1413, launch: [8.5, 13.6], lit: 0.8, reveal: [12.0, 12.85], swell: 0.9,
    groups: [
      { share: 0.26, x: [-45, 45], z: [6, 21], y: 0.25, v: [1.6, 3.4], bias: 0.85 },     // near shore, either side of the jetty
      { share: 0.2, x: [-34, 34], z: [-42, -7], y: 0.3, v: [1.6, 3.2], bias: 0.5, avoid: 5 },  // floating on the lake (boats out of shot)
      { share: 0.17, x: [-112, -88], z: [-112, -12], y: 0.25, v: [2.4, 4.8], bias: 0.55 }, // left shore
      { share: 0.17, x: [88, 112], z: [-112, -12], y: 0.25, v: [2.4, 4.8], bias: 0.55 },   // right shore
      { share: 0.26, x: [-130, 130], z: [-150, -136], y: 0.25, v: [2.8, 5.4], bias: 0.5 }, // far shore
    ],
  },
  extraEvents: [{ kind: "move", t: 12.0, dur: 2.3 }, { kind: "chime", t: 12.15 }],
});
export const LIFT_T = PLAN.liftT;
if (LIFT_T < 8.75 || LIFT_T > 9.05) throw new Error(`141: lift-off at ${LIFT_T} s, outside 8.75–9.05 (beat 4 starts at 9.0)`);
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "a9214a2c";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__lanternHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`141-sky-lanterns: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera
const fov0 = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** shot(c, viewH, ndcX, ndcY, el, az, fov): camera on bearing az (from +Z toward +X), elevation el, at the distance where
 *  a frame height of viewH fits at the subject point c, aimed so c lands at (ndcX, ndcY) */
const shot = (c, viewH, ndcX, { el = 0.1, az = 0.32, ndcY = 0, fov = fov0 } = {}) => {
  const tn = Math.tan((fov * Math.PI) / 360);
  const dist = viewH / 2 / tn;
  const halfW = (viewH / 2) * (16 / 9);
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const up = [-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)];
  const target = [0, 1, 2].map((k) => c[k] - right[k] * ndcX * halfW - up[k] * ndcY * (viewH / 2));
  const pos = [0, 1, 2].map((k) => target[k] + back[k] * dist);
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const RY = RING[1];
const S1a = shot([0, RY + 0.17, 0], 0.98, 0.3, { el: 0.16, az: 0.34 });
const S1b = shot([0, RY + 0.2, 0], 0.88, 0.3, { el: 0.14, az: 0.32 });
const S2 = shot([0, RY + 0.44, 0], 1.3, 0.26, { el: 0.08, az: 0.32 });
const S3 = shot([0, RY + 0.46, 0], 1.42, 0.24, { el: 0.06, az: 0.3 });
// beat 4: the camera holds while the hero rises up past it (tilting to keep it in frame), then follows it out over the
// water at about 3.4 m, so it stays large (keys every 0.25 s on its planned path)
const heroCentre = (t) => { const h = PLAN.heroAt(t); return [h.p[0], h.p[1] + LANTERN.H * 0.5, h.p[2]]; };
const FOLLOW = [];
{
  const t0 = 9.0, t1 = 11.75, OFF = [1.3, -1.25, 2.9];
  const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let t = t0; t <= t1 + 1e-9; t += 0.25) {
    const c = heroCentre(t), w = sm(9.5, 11.0, t), e = sm(t0, t1, t);
    const pos = S3.pos.map((v, k) => v * (1 - w) + (c[k] + OFF[k]) * w);
    const aim = sm(t0, 9.6, t);   // from the beat-3 framing to tracking the lantern
    const target = S3.target.map((v, k) => v * (1 - aim) + (c[k] + (k === 0 ? -0.2 : k === 1 ? -0.2 : 0)) * aim);
    const fov = fov0 + 6 * e;
    FOLLOW.push({ t: +t.toFixed(3), pos: pos.map(r5), target: target.map(r5), fov, ease: "linear" });
  }
}
const WIDE = { pos: [0, 4.6, 27], target: [0, 15.5, -30], fov: 56 };
export const SHOTS = { S1a, S1b, S2, S3, WIDE };
export const CAMERA = [
  { t: 0, ...S1a },
  { t: 2.7, ...S1b, ease: "inOutSine" },
  { t: 3.0, ...S1b },
  { t: 4.9, ...S2, ease: "inOutSine" },
  { t: 5.8, ...S2 },
  { t: 6.5, ...S3, ease: "inOutSine" },
  { t: 9.0, ...S3 },
  ...FOLLOW.slice(1),
  { t: 14.1, ...WIDE, ease: "inOutCubic" },
  { t: DURATION, ...WIDE },
];

// ---------------------------------------------------------------- framing check: the hero bag in frame, never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const heroPts = (t) => {
  const h = PLAN.heroAt(t), f = PLAN.inflateAt(t);
  const ht = LANTERN.H * (LANTERN.slackH + (1 - LANTERN.slackH) * f);
  const pts = [];
  for (const [y, r] of [[0, LANTERN.rRing], [ht * 0.8, LANTERN.rTop * (f > 0.5 ? 1 : 1.12)], [ht, 0.05]]) {
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push([h.p[0] + r * Math.sin(a), h.p[1] + y, h.p[2] + r * Math.cos(a)]); }
  }
  return pts;
};
export const FRAMING = framingReport((t) => (t <= 11.4 ? [{ id: "hero", pts: heroPts }] : []), CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: fov0, window: { x0: -0.92, x1: 0.92, y0: -0.9, y1: 0.9 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.LANTERN_NOGATE) {
  throw new Error(`141-sky-lanterns framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
// flame crackle: a few seeded ticks while it burns on the jetty (table data; same in Node and the page)
const CR = rng(1414), CRACKLE = [];
for (let t = 0.7; t < LIFT_T; t += CR.range(0.35, 0.8)) CRACKLE.push({ kind: "crackle", t: Math.round(t * 1000) / 1000 });
const VOICES = {
  ignite: () => [
    { type: "click", dur: 0.03, pitch: 1.4, gain: 0.3 },
    { type: "whoosh", dir: "in", dur: 0.45, pitch: 1.6, q: 1.2, gain: SND.ignite.gain, offset: 0.02 },
  ],
  flick: () => [{ type: "tick", dur: 0.02, pitch: 1.6, gain: 0.12 }],
  crackle: (e, { index }) => [{ type: "tick", dur: 0.015, pitch: 1.2 + 0.5 * ((index * 7) % 5) / 5, gain: 0.07 }],
  burn: (e) => [{ type: "rumble", dur: Math.min(e.dur, 9), pitch: 1.6, gain: SND.burn.gain }],
  rustle: () => [{ type: "paper", dur: 0.55, density: 0.4, gain: SND.rustle.gain }],
  cut: () => [{ type: "whoosh", dir: "in", dur: 0.5, pitch: 1.2, q: 1.4, gain: 0.14 }],
  arrows: () => [{ type: "blip", dur: 0.07, notes: [0, 4], pitch: 1.0, gain: 0.12 }],
  tug: (e) => [{ type: "fold", dur: 0.36, fold: 0.6, gain: SND.tug.gain * (0.7 + 10 * e.h) }],
  lift: () => [
    { type: "riser", dur: 1.4, pitch: 0.8, gain: SND.lift.gain * 0.6, offset: -1.3 },
    { type: "whoosh", dir: "out", dur: 1.3, pitch: 0.7, q: 0.9, gain: SND.lift.gain },
    { type: "paper", dur: 0.45, density: 0.3, gain: 0.22, offset: 0.02 },
  ],
  launches: () => [{ type: "pluck", dur: 1.4, hz: 220, decay: 1.2, bright: 0.45, notes: [0, 7], step: 0.12, gain: 0.5 }],
  launch: (e) => [{ type: "whoosh", dir: "out", dur: 0.7, pitch: 0.9, q: 1.0, gain: SND.launch.gain }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.55, q: 0.8, gain: 0.2 }],
  chime: () => [{ type: "chime", dur: 2.4, pitch: 0.9, notes: 6, gain: SND.chime.gain }],
};
export const EVENTS = [...PLAN.events, ...CRACKLE].sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 141, pan: (e) => (e.kind === "launch" ? Math.max(-0.6, Math.min(0.6, e.x / 50)) : e.kind === "tug" ? (e.k % 2 ? -0.15 : 0.15) : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "lift.js: an art-directed closed-form plan — flame stutter table, polynomial inflate/warm curves, lift-off where inflate*(b0+b1*warm) first passes the weight (bisection), constant-acceleration ascent to a terminal climb, drift = exact integral of a wind w(y) = w0 + w1*y, 520 seeded crowd lanterns on the same laws.",
  planHash: PLAN_HASH_NOW,
  liftOff: LIFT_T,
  framing: FRAMING.ok ? "ok (hero bag in frame and never under the caption plate, 0–11.4 s)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
