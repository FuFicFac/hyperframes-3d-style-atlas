// scene.config.js — 182-choropleth-ring: "Same map, bigger number" (style "choropleth-ring").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (spread-plan.js: the flip table in integer ms, TIMES, camera keys) gives the picture
// and the sound: a soft tick per tile with a note rising with the count, a chime when each count lands, a low swell
// and a slide at the swap, a pop for the new total.
// World: an invented continent of forty tiles on a charcoal slab at the origin; x = east, z = south, y = up.
import { STYLE_SPEC as S } from "./_atlas/styles/choropleth-ring/spec.js";
import { buildPlan, fingerprint, planEvents, cameraKeys, ringPoints, assertCounts, TILE, TIMES, N_TILES } from "./_atlas/styles/choropleth-ring/spread-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "182-choropleth-ring";
export const STYLE = "choropleth-ring";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 182: times + labels verbatim)
export const BEATS = [
  { id: "map", t: 0, dur: 3, label: "A map of forty regions" },
  { id: "wave1", t: 3, dur: 3, label: "First wave: twelve turn" },
  { id: "wave2", t: 6, dur: 3, label: "Second wave: twenty more" },
  { id: "swap", t: 9, dur: 3, label: "The first count shrinks" },
  { id: "hero", t: 12, dur: 3, label: "Same map, bigger number" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`182: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, starting AT the beat (never ahead of its picture) and fully in by b.t + ROLL.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan: Node and the page must agree
const PLAN = buildPlan();
export const PLAN_HASH_NOW = fingerprint();
export const PLAN_HASH = "be887dea";
if (typeof globalThis.window !== "undefined") globalThis.window.__spreadHashConfig = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`182-choropleth-ring: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the number on screen equals the coloured tiles at every frame (throws otherwise)
assertCounts(FPS, DURATION);

// ---------------------------------------------------------------- camera: the planner's keys (createCameraRig, no drift)
export const CAMERA = cameraKeys(S.camera.fov);

// ---------------------------------------------------------------- framing check
// The main ring stays in frame from its fade-in, each wave's tiles while that wave runs, the small ring from beat 4,
// the whole continent in the final wide; none of them under the caption plate.
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const tileBox = (i) => {
  const B = PLAN.tiles[i].bb;
  return [[B[0], 0, B[1]], [B[2], TILE.h + TILE.lift, B[3]]];
};
const W = PLAN.waves;
const regions = [
  { id: "mainRing", pts: ringPoints("main"), from: TIMES.ringIn.t0 + 0.4, to: DURATION, required: true },
  { id: "smallRing", pts: ringPoints("small"), from: TIMES.small.t0, to: DURATION, required: true },
  ...W.list[0].order.map((i) => ({ id: `w1tile${i}`, box: tileBox(i), from: 3.0, to: 6.0, required: true })),
  ...W.list[1].order.map((i) => ({ id: `w2tile${i}`, box: tileBox(i), from: 6.0, to: 9.0, required: true })),
  ...Array.from({ length: N_TILES }, (_, i) => ({ id: `hero${i}`, box: tileBox(i), from: 13.8, to: DURATION, required: true })),
];
export const FRAMING = framingReport(regions, CAMERA, { duration: DURATION, fov: S.camera.fov, safe: 0.97, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
// the per-tile note climbs a pentatonic scale with the count of its wave (12 degrees over each wave; wave two a third up)
const PENT = [0, 2, 4, 7, 9];
const noteHz = (e) => {
  const nw = e.w === 1 ? e.n : e.n - W.list[0].order.length, N = W.list[e.w - 1].order.length;
  const d = Math.floor(((nw - 1) * 12) / N);
  return SND.note.base * (e.w === 1 ? 1 : 1.25) * 2 ** ((12 * Math.floor(d / 5) + PENT[d % 5]) / 12);
};
const VOICES = {
  ringIn: () => [{ type: "whoosh", dir: "in", dur: 0.9, pitch: 0.7, q: 1.0, gain: SND.whoosh.gain * 0.7 }],
  tile: (e) => [
    { type: "tick", dur: 0.022, pitch: 0.75 + 0.012 * e.n, gain: SND.tick.gain },
    { type: "marimba", dur: 0.5, hz: noteHz(e), decay: 0.16, mallet: 0.3, gain: SND.note.gain },
  ],
  land: (e) => [{ type: "chime", dur: 1.6, pitch: e.w === 1 ? 0.75 : 1.0, gain: SND.chime.gain }],
  push: () => [{ type: "whoosh", dir: "in", dur: 1.6, pitch: 0.45, q: 0.8, gain: 0.1 }],
  plusIn: () => [{ type: "blip", dur: 0.06, pitch: 0.75, notes: [0, 7], gain: 0.16 }],
  swell: (e) => [{ type: "pad", dur: e.dur, root: 55, chord: [0, 7, 12], brightness: 420, attack: 0.7, release: 0.8, gain: 0.55, bus: "sfx" }, { type: "rumble", dur: e.dur, pitch: 0.8, gain: 0.22 }],
  smallIn: () => [{ type: "pop", dur: 0.1, pitch: 0.8, gain: 0.22 }],
  fly: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.9, q: 1.3, gain: SND.whoosh.gain }],
  dock: () => [{ type: "tick", dur: 0.03, pitch: 0.7, gain: 0.5 }],
  total: () => [{ type: "chime", dur: 1.8, pitch: 1.19, gain: SND.chime.gain }, { type: "marimba", dur: 1.6, hz: 392, decay: 0.5, notes: [0, 4, 7], step: 0.07, gain: 0.4 }],
  pull: () => [{ type: "whoosh", dir: "out", dur: 1.6, pitch: 0.5, q: 0.8, gain: 0.12 }],
  settle: () => [{ type: "marimba", dur: 1.8, hz: 196, decay: 0.6, notes: [0, 7, 12], step: 0.11, gain: 0.3 }],
};
export const EVENTS = planEvents();
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 182, pan: (e) => (e.kind === "tile" ? Math.max(-0.5, Math.min(0.5, (PLAN.tiles[e.k].c[0] + 1.2) / 6)) : e.kind === "fly" || e.kind === "total" ? 0.35 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "spread-plan.js: forty seeds (best-candidate + Lloyd) give a warped Voronoi partition of a seeded star-shaped continent; tiles = cell minus a hairline gap, clipped by the coast; neighbours share >= 7 cm of border; wave one = BFS from a western seed to exactly 12, wave two = BFS from an eastern seed through untouched tiles to exactly 20; flip times (integer ms) from each tile's BFS layer; counters count the same table.",
  planHash: PLAN_HASH_NOW,
  waves: W.list.map((L) => ({ seed: L.seed, order: L.order, layers: L.layer, ms: L.ms })),
  grey: W.grey,
  minFlipGapMs: W.minGap,
  framing: FRAMING.ok ? "ok (main ring from 0.6 s, each wave's tiles during its wave, small ring from 9 s, all 40 tiles in the final wide; caption clear)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  captionRect: CAPTION_RECT,
};
