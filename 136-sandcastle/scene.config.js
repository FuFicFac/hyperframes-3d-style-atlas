// scene.config.js — 136-sandcastle: "Just add water" (style "sandcastle").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: the dry hiss as the column collapses, the pour, the
// thuds, pats and taps, the suction pop of the lift, the stamps, the dig, the wave and a squish per slumping piece.
// World: the heap stands at (-1.05, 0.3), the castle (keep) at the origin; the sea is toward -z.
import { STYLE_SPEC as S } from "./_atlas/styles/sandcastle/spec.js";
import { createPlan, fingerprint, PILE, CASTLE, CONE, TOWER, MOAT, base } from "./_atlas/styles/sandcastle/mould.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "136-sandcastle";
export const STYLE = "sandcastle";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 136: times + labels verbatim)
export const BEATS = [
  { id: "dry", t: 0, dur: 3, label: "Dry sand just slides away" },
  { id: "water", t: 3, dur: 3, label: "Add water: grains hold on" },
  { id: "mould", t: 6, dur: 3, label: "Pack, flip, tap, lift" },
  { id: "build", t: 9, dur: 3, label: "Towers, walls and a moat" },
  { id: "tide", t: 12, dur: 3, label: "The tide takes it all back" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`136: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below (a quick expo crossing); the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (mould.js)
export const PLAN = createPlan({ seed: 136 });
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "b5100665";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__sandHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`136-sandcastle: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** shot(point, viewH, [ndcX, ndcY], { az, el }) -> key: `point` lands at (ndcX, ndcY); viewH = frame height at the target */
const shot = (pt, viewH, [nx, ny], { az = 0, el = 0.4 } = {}) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const halfH = viewH / 2, halfW = halfH * (16 / 9);
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const up = [-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)];
  const target = [0, 1, 2].map((i) => pt[i] - right[i] * nx * halfW - up[i] * ny * halfH);
  const back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const pos = target.map((v, i) => v + back[i] * dist);
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const gP = base(PILE.x, PILE.z);
const PILE_PT = [PILE.x, gP + 0.07, PILE.z];
const S1a = shot(PILE_PT, 0.58, [0, -0.1], { az: 0.1, el: 0.42 });
const S1b = shot(PILE_PT, 0.56, [0, -0.1], { az: 0.06, el: 0.4 });
const S2 = shot(PILE_PT, 0.7, [0.1, -0.32], { az: 0.04, el: 0.4 });
const KEEP_PT = [CASTLE.x, 0.11, CASTLE.z];
const S3a = shot(KEEP_PT, 0.66, [0, -0.16], { az: -0.08, el: 0.3 });
const S3b = shot(KEEP_PT, 0.52, [0, -0.2], { az: -0.05, el: 0.28 });
const CASTLE_PT = [CASTLE.x, 0.06, CASTLE.z + 0.02];
const S4 = shot(CASTLE_PT, 1.04, [0, -0.1], { az: 0, el: 0.6 });
const TIDE_PT = [CASTLE.x, 0.02, CASTLE.z + 0.14];
const S5 = shot(TIDE_PT, 1.02, [0, -0.2], { az: 0, el: 0.5 });
const S5b = shot([CASTLE.x + 0.08, 0.02, CASTLE.z + 0.3], 1.34, [0, -0.04], { az: 0.06, el: 0.56 });
export const SHOTS = { S1a, S1b, S2, S3a, S3b, S4, S5, S5b };
export const CAMERA = [
  { t: 0, ...S1a },
  { t: 2.0, ...S1b, ease: "inOutSine" },
  { t: 2.3, ...S1b },
  { t: 2.95, ...S2, ease: "inOutSine" },
  { t: 5.45, ...S2 },
  { t: 6.1, ...S3a, ease: "inOutCubic" },
  { t: 7.85, ...S3a },
  { t: 8.75, ...S3b, ease: "inOutSine" },
  { t: 9.0, ...S3b },
  { t: 9.9, ...S4, ease: "inOutCubic" },
  { t: 12.0, ...S4 },
  { t: 12.6, ...S5, ease: "inOutSine" },
  { t: 13.75, ...S5 },
  { t: 14.75, ...S5b, ease: "inOutSine" },
  { t: DURATION, ...S5b },
];

// ---------------------------------------------------------------- the inset's anchor on the heap (beat 2 hold)
const camMid = sampleCameraKeys(CAMERA, 4.2, { drift: S.camera.drift, fov });
const pa = projectPoint(camMid, [PILE.x, gP + CONE.H * 0.55, PILE.z + 0.05]);
export const INSET_ANCHOR = [r5((pa[0] + 1) * 960), r5((1 - pa[1]) * 540)];

// ---------------------------------------------------------------- framing check: subject never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const ring = (cx, y, cz, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), y, cz + r * Math.sin((i / n) * 2 * Math.PI)]);
const towerPts = (p, lo = 0, hi = TOWER.h) => [...ring(p.x, p.y + lo, p.z, TOWER.r0, 12), ...ring(p.x, p.y + hi, p.z, TOWER.r1, 12)];
const [keep, ...rest] = PLAN.pieces.filter((p) => p.kind === "tower");
const regions = [
  { id: "heap", pts: [...ring(PILE.x, gP, PILE.z, CONE.R * 0.92), [PILE.x, gP + CONE.H, PILE.z]], from: 0.9, to: 5.4, required: true },
  { id: "keep", pts: towerPts(keep), from: 6.1, to: 9.6, required: true },
  { id: "castle", pts: [...towerPts(keep), ...rest.flatMap((p) => towerPts(p))], from: 9.9, to: 13.3, required: true },
  { id: "mound", pts: ring(CASTLE.x, 0, CASTLE.z, 0.55, 16), from: 12.6, to: 15, required: true },
];
export const FRAMING = framingReport(regions, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov,
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.SAND_NOGATE) {
  throw new Error(`136-sandcastle framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}
export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  bed: (e) => [{ type: "pad", dur: e.dur, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release }],
  surf: () => [{ type: "whoosh", dir: "in", dur: 2.6, pitch: 0.35, q: 0.7, gain: SND.surf.gain }],
  lift: () => [{ type: "whoosh", dir: "out", dur: 0.5, pitch: 0.9, gain: 0.16 }],
  hiss: (e) => [{ type: "rustle", dur: e.dur, density: 0.9, pitch: 1.4, gain: SND.hiss.gain }],
  patter: () => [{ type: "tick", dur: 0.02, pitch: 1.6, gain: 0.08 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: 0.14 }],
  pourStart: () => [{ type: "bubble", dur: 0.14, pitch: 0.7, gain: 0.22 }],
  pour: () => [{ type: "bubble", dur: 0.09, pitch: 1.1, gain: SND.pour.gain * 0.6 }],
  inset: () => [{ type: "blip", dur: 0.07, notes: [0, 7], pitch: 1.0, gain: 0.16 }],
  bridge: () => [{ type: "sparkle", dur: 1.2, notes: 5, pitch: 1.1, gain: 0.14 }],
  dump: () => [{ type: "thud", dur: 0.3, pitch: 0.9, gain: SND.thud.gain * 0.7 }, { type: "squish", dur: 0.25, pitch: 1.1, gain: 0.25 }],
  pat: () => [{ type: "squish", dur: 0.16, pitch: 1.3, gain: 0.26 }],
  flip: () => [{ type: "whoosh", dir: "in", dur: 0.5, pitch: 0.9, gain: 0.18 }],
  land: () => [{ type: "thud", dur: 0.4, pitch: 0.8, gain: SND.thud.gain }],
  tap: () => [{ type: "clack", dur: 0.08, pitch: 0.8, gain: SND.tap.gain }],
  suck: () => [{ type: "squish", dur: 0.36, pitch: 0.75, gain: 0.42 }],
  reveal: () => [{ type: "chime", dur: 1.6, notes: 5, pitch: 1.0, gain: 0.3 }],
  stamp: (e) => [{ type: "thud", dur: 0.3, pitch: 0.95 + 0.05 * e.i, gain: SND.thud.gain * 0.75 }, { type: "pop", dur: 0.1, pitch: 0.8 + 0.08 * e.i, gain: 0.18, offset: 0.2 }],
  wall: () => [{ type: "rustle", dur: 0.25, density: 0.6, pitch: 1.0, gain: 0.2 }],
  dig: (e) => [{ type: "rustle", dur: e.dur, density: 0.75, pitch: 0.9, gain: 0.3 }],
  flag: () => [{ type: "pop", dur: 0.12, pitch: 1.1, gain: 0.3 }, { type: "chime", dur: 1.0, notes: 3, pitch: 1.3, gain: 0.16 }],
  wave: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.4, q: 0.6, gain: SND.wave.gain }, { type: "rumble", dur: 2.2, pitch: 0.8, gain: 0.32 }],
  slump: (e) => [{ type: "squish", dur: 0.3, pitch: 0.7 + 0.04 * e.i, gain: 0.2 }],
  recede: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.45, q: 0.7, gain: 0.3 }],
  fizz: (e) => [{ type: "rustle", dur: e.dur, density: 0.95, pitch: 1.8, gain: 0.12 }],
};
export const EVENTS = PLAN.events;
export const SCORE = scoreFromEvents(EVENTS, VOICES, { seedBase: 136 });
export const DUCK = [];
export const NOTES = {
  mechanism: "mould.js: volume-kept collapse to a 33 deg cone, keyed tool poses, a planned water level; pieces slump by a closed-form squash/bulge/sag when the water reaches their base and hand over to gaussian mounds.",
  planHash: PLAN_HASH_NOW,
  cone: `${(CONE.H * 100).toFixed(1)} cm high, ${(CONE.R * 100).toFixed(1)} cm radius (${CONE.deg} deg)`,
  framing: FRAMING.ok ? "ok (heap, keep, castle towers and mound inside the safe area and never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  insetAnchor: INSET_ANCHOR,
  captionRect: CAPTION_RECT,
};
