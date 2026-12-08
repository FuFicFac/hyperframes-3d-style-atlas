// scene.config.js — 176-relief-atlas: "One line, two sides" (style "relief-atlas").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (atlas-plan.js: island, border, TIMES, camera) gives the picture and the sound:
// a bead tick at each coast, a pencil scratch while the line draws, a low swell per tint, a soft blip per label, one
// amber chime for the pulse, three quiet camera whooshes, over a soft pad.
// World: the island lies on the paper at the origin, x -3.3..3.3 (east), z -1.9..1.95 (south); relief up to ~0.35 m.
import { STYLE_SPEC as S } from "./_atlas/styles/relief-atlas/spec.js";
import { atlas, makeCamera, planEvents, coastSamples, labelBox, LABELS, TIMES, drawP, headIndex, borderPoint } from "./_atlas/styles/relief-atlas/atlas-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "176-relief-atlas";
export const STYLE = "relief-atlas";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 176: times + labels verbatim)
export const BEATS = [
  { id: "island", t: 0, dur: 3, label: "An island, drawn in relief" },
  { id: "border", t: 3, dur: 3, label: "A border draws across it" },
  { id: "north", t: 6, dur: 3, label: "North takes one colour" },
  { id: "south", t: 9, dur: 3, label: "South takes another" },
  { id: "sides", t: 12, dur: 3, label: "One line, two sides" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`176: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, starting AT the beat (never ahead of its picture) and fully in by b.t + ROLL.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, na: i, b: b.label, nb: i + 1, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, na: i + 1, b: null, nb: 0, u: 0 };
};

// ---------------------------------------------------------------- the plan: Node and the page must agree
const A = atlas();
const BD = A.border;
export const PLAN_HASH_NOW = A.fp;
export const PLAN_HASH = "017ac0c9";
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`176-relief-atlas: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: the planner's camAt(t) drives it directly.
// CAMERA = the same camera sampled every 0.1 s, for export-spec / Blender and the framing check below.
const { camAt } = makeCamera(BD);
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export const CAMERA = Array.from({ length: DURATION * 10 + 1 }, (_, k) => {
  const t = k / 10, c = camAt(t);
  return { t, pos: c.pos.map(r5), target: c.target.map(r5), fov: r5(c.fov), ease: "linear" };
});

// ---------------------------------------------------------------- framing check
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x - 8, C.y - 8, C.w + 16, C.h + 16);
const coast = coastSamples(A.grid, 8);
const boxPts = (key, y) => { const b = labelBox(LABELS[key]); return [[b.x0, y, b.z0], [b.x1, y, b.z0], [b.x0, y, b.z1], [b.x1, y, b.z1]]; };
const head = (t) => [borderPoint(BD, headIndex(BD, drawP(t)))];
export const FRAMING = framingReport([
  { id: "penHead", pts: head, from: TIMES.draw.t0, to: TIMES.draw.t1, required: true },
  { id: "beadWest", pts: [BD.ends[0]], from: TIMES.draw.t0, to: TIMES.draw.t0 + 0.65, required: true },
  { id: "beadEast", pts: [BD.ends[1]], from: TIMES.draw.t1, to: TIMES.draw.t1 + 0.5, required: true },
  { id: "labelNorth", pts: boxPts("north", A.labelY.north), from: TIMES.labelN.t0, to: DURATION, required: true },
  { id: "labelSouth", pts: boxPts("south", A.labelY.south), from: TIMES.labelS.t0, to: DURATION, required: true },
  { id: "bothBeads", pts: [BD.ends[0], BD.ends[1]], from: 13.3, to: DURATION, required: true },
  { id: "wholeIsland", pts: coast, from: 13.3, to: DURATION, required: true, keepOut: false },
], CAMERA, { duration: DURATION, fov: S.camera.fov, safe: 0.985, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  beadW: () => [{ type: "tick", dur: 0.03, pitch: 1.5, gain: SND.bead.gain }, { type: "pop", dur: 0.1, pitch: 1.6, gain: SND.bead.gain * 0.45 }],
  beadE: () => [{ type: "tick", dur: 0.03, pitch: 1.3, gain: SND.bead.gain }, { type: "pop", dur: 0.1, pitch: 1.4, gain: SND.bead.gain * 0.45 }],
  scratch: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.9, gain: SND.scratch.gain }],
  swellN: () => [{ type: "pad", dur: 2.8, root: 65.41, chord: [0, 7, 12], attack: 0.55, release: 1.5, brightness: 520, gain: SND.swell.gain }],
  swellS: () => [{ type: "pad", dur: 2.8, root: 55.0, chord: [0, 7, 12], attack: 0.55, release: 1.5, brightness: 480, gain: SND.swell.gain }],
  labelN: () => [{ type: "blip", dur: 0.07, notes: [0, 7], pitch: 0.85, gain: 0.16 }],
  labelS: () => [{ type: "blip", dur: 0.06, notes: [0], pitch: 1.05, gain: 0.14 }],
  chime: () => [{ type: "chime", dur: 2.4, notes: 4, pitch: 0.9, gain: SND.chime.gain }],
  camDown: () => [{ type: "whoosh", dir: "in", dur: 1.1, pitch: 0.55, q: 0.9, gain: 0.12 }],
  camUp: () => [{ type: "whoosh", dir: "out", dur: 1.2, pitch: 0.6, q: 0.9, gain: 0.1 }],
  camLift: () => [{ type: "whoosh", dir: "in", dur: 1.3, pitch: 0.5, q: 0.8, gain: 0.12 }],
};
export const EVENTS = planEvents();
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 176, pan: (e) => (e.kind === "beadW" ? -0.45 : e.kind === "beadE" ? 0.45 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "atlas-plan.js: seeded coast (jittered polygon, Chaikin, warped signed distance + coast noise + islets); relief = one spine (sharp crest, ridged spurs, peaks) + foothills + hills + a southern massif + one carved river valley; border = Dijkstra least-cost path (16 directions, 2.5 cm grid) with cheap crest line and valley floor, side slope and coast penalties -> Chaikin + Gaussian -> extended to the exact coast -> 1100 stations; side per vertex by a scanline fill, signed distance in a 6 cm band.",
  planHash: PLAN_HASH_NOW,
  border: { length: Math.round(BD.L * 1000) / 1000, length3d: Math.round(BD.L3 * 1000) / 1000, ends: BD.ends.map((e) => e.map((v) => Math.round(v * 1000) / 1000)) },
  times: TIMES,
  framing: FRAMING.ok ? "ok (pen head, beads, labels clear of the caption; whole island in the final wide)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  captionRect: CAPTION_RECT,
};
