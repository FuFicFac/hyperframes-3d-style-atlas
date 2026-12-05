// scene.config.js — 145-marquetry: "Painting with wood" (style "marquetry").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a papery slide per veneer leaf as the fan opens,
// a rasp per saw stroke, a pop as the hill lifts out, a whir as the grain turns, pencil scratches, a wooden marimba
// tap as each piece lands in the panel, cloth swishes for every pass of the oil pad and a chime when the oil is done.
// World: the panel lies on the bench at the origin (picture 1.6 x 0.76 m, y up in the picture = -z in the world);
// the three work spots sit just beyond it at z ~ -1.7 (fan far left, saw left, swatches straight beyond the panel), close enough that
// every camera move passes over work, not empty bench.
import { STYLE_SPEC as S } from "./_atlas/styles/marquetry/spec.js";
import { createPlan, fingerprint, PANEL, PIECES, bbox } from "./_atlas/styles/marquetry/veneer.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "145-marquetry";
export const STYLE = "marquetry";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 145: times + labels verbatim)
export const BEATS = [
  { id: "sheets", t: 0, dur: 3, label: "Thin sheets of many woods" },
  { id: "saw", t: 3, dur: 3, label: "Saw each shape by its line" },
  { id: "grain", t: 6, dur: 3, label: "Grain is the brushstroke" },
  { id: "lock", t: 9, dur: 3, label: "Piece by piece, they lock" },
  { id: "oil", t: 12, dur: 3, label: "One coat of oil: it glows" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`145: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), fully in by b.t + LAG.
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

// ---------------------------------------------------------------- where things are
export const SPOTS = { fan: [-3.65, 0, -1.3], saw: [-1.75, 0, -1.4], swatch: [0, 0, -1.22], panel: [0, 0, 0] };

// ---------------------------------------------------------------- the plan (veneer.js)
export const PLAN = createPlan({
  fan: { t0: -0.3, dur: 1.1, stagger: 0.14, angles: [0.98, 0.49, 0, -0.49, -0.98] },
  cut: { piece: "hillB", t0: 3.25, t1: 4.95, lift: [5.0, 5.45], strokeHz: 9 },
  grain: { t0: 6.85, t1: 7.75, to: -0.62, pencil: [[6.2, 6.85], [7.65, 8.25]] },
  drop: { t0: 8.72, step: 0.27, dur: 0.42, from: [0, 0.3, -0.72], tilt: 0.45,
    order: ["sky", "hillA", "hillB", "groundL", "groundR", "river", "sun", "trunk", "canopy"] },
  oil: { t0: 12.12, t1: 14.3, x0: -1.0, x1: 1.0, strokes: 7, padIn: 11.72, padOut: 14.34 },
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "fd906237";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__marqHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`145-marquetry: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const WIN = { x0: -0.93, x1: 0.93, y0: -0.64, y1: 0.92 }; // keep the subject above the caption plate's top edge
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const key = (k) => ({ pos: k.pos.map(r5), target: k.target.map(r5), fov });
// subjects as world points
const fanPts = (() => {
  const F = S.fan, [px, , pz] = SPOTS.fan, out = [[px, 0, pz + 0.12]];
  for (let a = -1.0; a <= 1.001; a += 0.1) out.push([px - Math.sin(a) * (F.len - F.pivot), 0, pz - Math.cos(a) * (F.len - F.pivot)]);
  for (const a of [-1.13, 1.13]) out.push([px - Math.sin(a) * (F.len - F.pivot), 0, pz - Math.cos(a) * (F.len - F.pivot)]);
  return out;
})();
const rectPts = ([cx, , cz], w, h, y = 0) => [[cx - w / 2, y, cz - h / 2], [cx + w / 2, y, cz - h / 2], [cx - w / 2, y, cz + h / 2], [cx + w / 2, y, cz + h / 2]];
const sawPts = [...rectPts(SPOTS.saw, S.cutSheet.w * 0.96, S.cutSheet.h * 0.9)];
const swPts = rectPts(SPOTS.swatch, S.swatch.size * 2 + S.swatch.gap, S.swatch.size);
const picPts = rectPts(SPOTS.panel, PANEL.W, PANEL.H, PANEL.thick);
export const SHOTS = {
  F0: key(fitShot(fanPts, { azimuth: 0, elevation: 1.02, fov, window: WIN, fill: 0.86 })),
  F1: key(fitShot(fanPts, { azimuth: 0, elevation: 1.06, fov, window: WIN, fill: 0.95 })),
  C: key(fitShot(sawPts, { azimuth: 0, elevation: 1.0, fov, window: WIN, fill: 1.0 })),
  D: key(fitShot(swPts, { azimuth: 0, elevation: 1.12, fov, window: WIN, fill: 1.0 })),
  P: key(fitShot(picPts, { azimuth: 0, elevation: 1.22, fov, window: { x0: -0.97, x1: 0.97, y0: -0.66, y1: 0.95 }, fill: 1.0 })),
};
export const CAMERA = [
  { t: 0, ...SHOTS.F0 },
  { t: 2.5, ...SHOTS.F1, ease: "inOutSine" },
  { t: 3.08, ...SHOTS.C, ease: "inOutCubic" },
  { t: 5.5, ...SHOTS.C },
  { t: 6.0, ...SHOTS.D, ease: "inOutCubic" },
  { t: 8.42, ...SHOTS.D },
  { t: 9.0, ...SHOTS.P, ease: "inOutCubic" },
  { t: DURATION, ...SHOTS.P },
];

// ---------------------------------------------------------------- framing check: subjects never under the caption plate
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 12);
export const FRAMING = framingReport([
  { id: "fan", pts: fanPts, from: 0.3, to: 2.5, required: true },
  { id: "sheet", pts: sawPts, from: 3.1, to: 5.5, required: true },
  { id: "swatches", pts: swPts, from: 6.0, to: 8.42, required: true },
  { id: "picture", pts: picPts, from: 9.0, to: DURATION, required: true },
], CAMERA, { duration: DURATION, fov, safe: 0.98, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.MARQ_NOGATE) {
  throw new Error(`145-marquetry framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const VOICES = {
  slide: (e) => [{ type: "paper", dur: 0.42, pitch: 0.75 + 0.07 * e.i, density: 0.5, gain: SND.slide.gain }],
  rivet: () => [{ type: "tick", dur: 0.03, pitch: 0.9, gain: 0.3 }],
  sawIn: () => [{ type: "whoosh", dir: "in", dur: 0.4, pitch: 1.2, gain: 0.12 }],
  stroke: (e) => [{ type: "penScratch", dur: 0.085, speed: 1.8, pitch: 0.55 + 0.04 * (e.k % 2), gain: SND.stroke.gain }],
  free: () => [{ type: "pop", dur: 0.12, pitch: 0.6, gain: 0.4 }, { type: "chime", dur: 1.0, pitch: 1.1, notes: 3, gain: 0.14, offset: 0.08 }],
  turn: (e) => [{ type: "whir", dur: e.dur, hz: 150, hz2: 260, gain: 0.1 }, { type: "sparkle", dur: 1.1, notes: 4, pitch: 1.2, gain: 0.1, offset: 0.4 }],
  pencil: (e) => [{ type: "penScratch", dur: e.dur, speed: 1.0, gain: 0.22 }],
  land: (e) => [
    { type: "marimba", dur: 0.7, hz: 262 * Math.pow(2, PENTA[e.i % PENTA.length] / 12), decay: 0.25, gain: SND.land.gain * (e.layer ? 0.85 : 1) },
    { type: "clack", dur: 0.08, pitch: 0.8, gain: 0.16 },
  ],
  padIn: () => [{ type: "whoosh", dir: "in", dur: 0.4, pitch: 0.8, gain: 0.14 }],
  wipe: (e) => [{ type: "rustle", dur: e.dur * 1.05, density: 0.55, pitch: 0.8 + 0.05 * (e.k % 2), gain: SND.wipe.gain }],
  glow: () => [{ type: "chime", dur: 1.6, pitch: 0.9, notes: 5, gain: 0.3 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: 0.12 }],
};
export const EVENTS = [
  ...PLAN.events,
  { kind: "move", t: 2.5, dur: 0.58 }, { kind: "move", t: 5.5, dur: 0.5 }, { kind: "move", t: 8.42, dur: 0.58 },
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 145, pan: (e) => (e.kind === "slide" ? (2 - e.i) * -0.15 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "veneer.js: the picture is a table of nine polygons (species, grain angle, figure, layer, cut order); createPlan gives closed-form fan angles, saw arc-length progress + stroke, lift, grain turn, per-piece drop arcs and the oil front at any t.",
  planHash: PLAN_HASH_NOW,
  pieces: PIECES.map((p) => `${p.id}:${p.species}`).join(" "),
  framing: FRAMING.ok ? "ok (subjects never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
  shots: SHOTS,
  pictureBox: bbox(PIECES.flatMap((p) => p.pts)),
};
