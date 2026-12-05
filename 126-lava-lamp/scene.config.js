// scene.config.js — 126-lava-lamp: "Heat makes it rise" (style "lava-lamp").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the switch click and flicker, the bulb hum, a soft
// plop as each dome swells, a wet squish at every pinch-off (the hero pinch gets a chime), a low squish at the merge.
// World: the lamp stands on the sideboard at the origin (base 0–0.42 m, glass 0.42–1.42 m, cap to 1.585 m), the wall is
// behind it at z = -0.62. Plan heights are glass-local (0 = foot of the glass).
import { STYLE_SPEC as S } from "./_atlas/styles/lava-lamp/spec.js";
import { createPlan, fingerprint, minGap, LAMP, glassR } from "./_atlas/styles/lava-lamp/blobs.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "126-lava-lamp";
export const STYLE = "lava-lamp";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 126: times + labels verbatim)
export const BEATS = [
  { id: "cold", t: 0, dur: 3, label: "Cold wax sits and waits", lines: ["Cold wax sits", "and waits"] },
  { id: "warm", t: 3, dur: 3, label: "A bulb warms it below", lines: ["A bulb warms", "it below"] },
  { id: "rise", t: 6, dur: 3, label: "Warm wax swells and rises", lines: ["Warm wax swells", "and rises"] },
  { id: "sink", t: 9, dur: 3, label: "Up top it cools and sinks", lines: ["Up top it cools", "and sinks"] },
  { id: "round", t: 12, dur: 3, label: "Round and round, for hours", lines: ["Round and round,", "for hours"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`126: wrapped label differs: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (blobs.js)
// Blob A is the hero pinch (beat 3); B rises into A at the cap and they merge (beat 4); the merged blob cools and
// sinks past C on the far side; D and E keep the circulation going in the hero wide.
export const PLAN = createPlan({
  duration: DURATION,
  seed: 126,
  click: { t: 0.55, flicker: [0.55, 0.12, 0.85, 0.3, 0.95, 0.62, 1] },
  warm: { t0: 0.6, t1: 7.0, from: 0 },
  blobs: [
    { id: "A", hero: true, x: 0.0, z: 0.0, r: 0.092, t0: 3.0, tn: 5.5, tp: 7.3, hD: 0.11, yp: 0.4, top: 9.2, sink: 10.5,
      path: [[8.2, 0.6], [9.2, 0.8], [10.0, 0.85], [10.5, 0.845], [11.4, 0.62], [12.5, 0.42], [13.8, 0.3], [15.0, 0.24]],
      lat: { t0: 10.3, t1: 11.2, dx: 0.1, dz: -0.05 }, drift: 0.008 },
    { id: "B", x: 0.06, z: -0.03, r: 0.068, t0: 6.6, tn: 7.5, tp: 8.45, hD: 0.06, yp: 0.32,
      path: [[9.1, 0.5], [9.75, 0.74]], mergeInto: "A", merge: { t0: 9.75, t1: 10.3, soak: 0.4 }, drift: 0.008 },
    { id: "C", x: -0.1, z: 0.05, r: 0.075, t0: 7.4, tn: 8.2, tp: 9.4, hD: 0.065, yp: 0.34, top: 13.0,
      path: [[10.3, 0.45], [11.4, 0.62], [12.6, 0.78], [13.6, 0.83], [15.0, 0.835]], drift: 0.008 },
    { id: "D", x: 0.02, z: 0.06, r: 0.062, t0: 9.6, tn: 10.6, tp: 11.7, hD: 0.055, yp: 0.31,
      path: [[12.8, 0.45], [14.0, 0.6], [15.0, 0.68]], drift: 0.008 },
    { id: "E", x: -0.04, z: -0.06, r: 0.05, t0: 11.8, tn: 12.6, tp: 13.6, hD: 0.045, yp: 0.27,
      path: [[14.4, 0.36], [15.0, 0.42]], drift: 0.008 },
  ],
  extraEvents: [{ kind: "move", t: 12.0, dur: 1.3 }, { kind: "hero", t: 13.15 }],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "0207f344";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__lavaHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`126-lava-lamp: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// "sinks past rising ones": the merged blob and C must pass without fusing
export const PASS_GAP = minGap(PLAN, "A", "C", 10.5, 13.0);
if (PASS_GAP.d < 0.015) throw new Error(`126-lava-lamp: A and C fuse while passing (gap ${PASS_GAP.d.toFixed(3)} m at ${PASS_GAP.t.toFixed(2)} s)`);

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const GY = LAMP.base.h; // world height of the glass foot
const shot = (y, viewH, ndcX, { el = 0.1, az = 0.18 } = {}) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const halfW = (viewH / 2) * (16 / 9);
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const target = [-right[0] * ndcX * halfW, y, -right[2] * ndcX * halfW];
  const pos = [target[0] + dist * Math.sin(az) * Math.cos(el), y + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)];
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const S1 = shot(0.6, 0.56, 0.36, { el: 0.12, az: 0.2 });
const S1b = shot(0.62, 0.5, 0.36, { el: 0.12, az: 0.17 });
const S2 = shot(0.66, 0.5, 0.36, { el: 0.1, az: 0.15 });
const S3a = shot(0.72, 0.56, 0.36, { el: 0.06, az: 0.14 });
const S3b = shot(1.05, 0.58, 0.34, { el: 0.0, az: 0.12 });
const S4 = shot(1.16, 0.68, 0.32, { el: 0.02, az: 0.1 });
const S5 = shot(0.9, 1.46, 0.12, { el: 0.1, az: 0.16 });
export const SHOTS = { S1, S1b, S2, S3a, S3b, S4, S5 };
export const CAMERA = [
  { t: 0, ...S1 },
  { t: 3.0, ...S1b, ease: "inOutSine" },
  { t: 5.2, ...S1b },
  { t: 6.4, ...S2, ease: "inOutSine" },
  { t: 6.7, ...S2 },
  { t: 7.0, ...S3a, ease: "inOutSine" },
  { t: 7.7, ...S3a },
  { t: 8.9, ...S3b, ease: "inOutSine" },
  { t: 9.6, ...S4, ease: "inOutSine" },
  { t: 12.0, ...S4 },
  { t: 13.3, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

// ---------------------------------------------------------------- framing check: the glass never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const bands = [];
for (let y = 0; y < LAMP.H - 1e-9; y += 0.05) {
  const pts = [];
  for (const yy of [y, y + 0.05]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, r = glassR(yy);
    pts.push([r * Math.cos(a), GY + yy, r * Math.sin(a)]);
  }
  bands.push({ id: `glass${Math.round(y * 100)}`, pts });
}
export const FRAMING = framingReport(bands.map((b) => ({ ...b, required: true })), CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.LAVA_NOGATE) {
  throw new Error(`126-lava-lamp framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  click: () => [{ type: "click", dur: 0.03, pitch: 0.8, gain: SND.click.gain }, { type: "clack", dur: 0.1, pitch: 0.7, gain: 0.3 }],
  hum: (e) => [{ type: "hum", dur: e.dur, gain: SND.hum.gain }],
  flick: () => [{ type: "tick", dur: 0.02, pitch: 1.3, gain: 0.14 }],
  warm: () => [{ type: "rumble", dur: 3.2, pitch: 0.8, gain: 0.16 }],
  swell: (e) => [{ type: "bubble", dur: 0.14, pitch: 0.55 + (0.09 - e.r) * 4, gain: 0.2 }],
  pinch: (e) => [
    { type: "squish", dur: 0.34, pitch: 0.85 * (0.09 / e.r), gain: SND.pinch.gain * (e.hero ? 1.15 : 0.8) },
    { type: "bubble", dur: 0.1, pitch: 1.3, gain: 0.22, offset: 0.06 },
    ...(e.hero ? [{ type: "chime", dur: 1.6, pitch: 1.0, notes: 4, gain: 0.32 }] : []),
  ],
  top: () => [{ type: "bubble", dur: 0.16, pitch: 0.6, gain: 0.14 }],
  merge: () => [{ type: "squish", dur: 0.42, pitch: 0.6, gain: SND.merge.gain }],
  sink: () => [{ type: "whoosh", dir: "out", dur: 0.9, pitch: 0.5, gain: 0.12 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.16 }],
  hero: () => [{ type: "chime", dur: 1.8, pitch: 0.75, notes: 5, gain: 0.3 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 126, pan: (e) => (e.id === "C" ? -0.25 : e.id === "B" || e.id === "D" ? 0.2 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "blobs.js: an art-directed closed-form plan — pool height field with gaussian domes, necks that thin to a pinch, blobs on monotone-cubic height keys, merges by converging centres; ray-marched in the glass shader (<= 64 steps).",
  planHash: PLAN_HASH_NOW,
  passGap: `${PASS_GAP.d.toFixed(3)} m at ${PASS_GAP.t.toFixed(2)} s`,
  framing: FRAMING.ok ? "ok (glass never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
