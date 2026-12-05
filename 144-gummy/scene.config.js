// scene.config.js — 144-gummy: "Squish and spring back" (style "gummy").
// Plain data + the style's pure planner (wobble.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: a gloopy plop as each stream hits its
// pocket, a cold breath while the tray sets, a suction squish as the mould lifts, a squish + marimba "boing" as each
// sweet lands, a riser and rising chimes as the backlight passes each column, and a wooden tap + squish per poke.
// World: the tray is centred on the origin on the marble (y = 0); 12 sweets in 3 rows x 4 columns, 0.12 m apart.
import { STYLE_SPEC as S } from "./_atlas/styles/gummy/spec.js";
import { createPlan, fingerprint } from "./_atlas/styles/gummy/wobble.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "144-gummy";
export const STYLE = "gummy";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 144: times + labels verbatim)
export const BEATS = [
  { id: "pour", t: 0, dur: 3, label: "Warm syrup fills the mould" },
  { id: "set", t: 3, dur: 3, label: "Cool it and it sets" },
  { id: "pop", t: 6, dur: 3, label: "Pop them out: they wobble" },
  { id: "light", t: 9, dur: 3, label: "Light shines right through" },
  { id: "poke", t: 12, dur: 3, label: "Stretch, squash, spring" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`144: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (wobble.js)
export const PLAN = createPlan({ seed: 144 });
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "e8de39d3";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__gummyHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`144-gummy: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x - 6, C.y - 6, C.w + 24, C.h + 24);
const ABOVE = { x0: -0.95, x1: 0.95, y0: CAPTION_RECT.y1 + 0.04, y1: 0.93 }; // the window above the caption plate
const sweetPts = (cols = [0, 1, 2, 3], rows = [0, 1, 2], top = 0.044, pad = 0.05) => {
  const pts = [];
  for (const s of PLAN.sweets) {
    if (!cols.includes(s.c) || !rows.includes(s.r)) continue;
    for (const dx of [-pad, pad]) for (const dz of [-pad, pad]) for (const y of [0, top]) pts.push([s.x + dx, y, s.z + dz]);
  }
  return pts;
};
const shot = (pts, o) => {
  const k = fitShot(pts, { fov, window: ABOVE, ...o });
  return { pos: k.pos, target: k.target, fov };
};
const S1a = shot(sweetPts(), { azimuth: 0.26, elevation: 0.82, fill: 0.98 });
const S1b = shot(sweetPts(), { azimuth: 0.16, elevation: 0.74, fill: 1.0 });
const S2 = shot(sweetPts([0, 1, 2, 3], [0, 1, 2], 0.044, 0.035), { azimuth: -0.2, elevation: 0.56, fill: 1.0 });
const S3 = shot(sweetPts(), { azimuth: 0.12, elevation: 0.5, fill: 0.96 });
const S4 = shot(sweetPts([1, 2], [1, 2], 0.044, 0.04), { azimuth: 0.0, elevation: 0.36, fill: 1.0, window: { ...ABOVE, x0: -0.7, x1: 0.7, y1: 0.3 } });
const S5 = shot(sweetPts([0, 1, 2, 3], [0, 1, 2], 0.044, 0.03), { azimuth: 0.28, elevation: 0.55, fill: 1.0, window: { ...ABOVE, x0: -1.0, x1: 1.0, y1: 0.95 } });
export const SHOTS = { S1a, S1b, S2, S3, S4, S5 };
export const CAMERA = [
  { t: 0, ...S1a },
  { t: 2.9, ...S1b, ease: "inOutSine" },
  { t: 3.9, ...S2, ease: "inOutCubic" },
  { t: 6.0, ...S2 },
  { t: 6.75, ...S3, ease: "inOutCubic" },
  { t: 8.8, ...S3 },
  { t: 9.35, ...S4, ease: "inOutCubic" },
  { t: 12.0, ...S4 },
  { t: 13.0, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

// ---------------------------------------------------------------- framing check: no sweet under the caption plate
const regions = PLAN.sweets.map((s) => ({
  id: `sweet${s.i}`, required: true,
  pts: [[s.x - 0.03, 0.0, s.z - 0.03], [s.x + 0.03, 0.0, s.z + 0.03], [s.x, s.h, s.z]],
}));
export const FRAMING = framingReport(regions, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.GUMMY_NOGATE) {
  throw new Error(`144-gummy framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
const KPITCH = { star: 1.0, ring: 1.12, dome: 0.86, worm: 0.74 };
const kindOf = (i) => PLAN.sweets[i].kind;
const VOICES = {
  pour: (e) => [
    { type: "squish", dur: 0.26, pitch: 1.25 + 0.04 * (e.k % 4), gain: SND.pour.gain },
    { type: "bubble", dur: 0.12, pitch: 0.6 + 0.05 * (e.k % 5), gain: 0.16, offset: 0.08 },
  ],
  plip: (e) => [{ type: "bubble", dur: 0.09, pitch: 1.2 + 0.06 * (e.k % 6), gain: 0.12 }],
  breath: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur * 0.6, pitch: 0.42, q: 0.7, gain: 0.32 },
    { type: "whoosh", dir: "out", dur: e.dur * 0.55, pitch: 0.36, q: 0.6, gain: 0.26, offset: e.dur * 0.45 },
  ],
  set: (e) => [{ type: "sparkle", dur: 0.9, pitch: 1.6 + 0.12 * e.c, notes: 3, gain: 0.1 }],
  lift: () => [{ type: "squish", dur: 0.4, pitch: 0.62, gain: 0.5 }],
  land: (e) => [
    { type: "squish", dur: 0.24, pitch: KPITCH[kindOf(e.i)] * 1.1, gain: SND.land.gain * 0.75 },
    { type: "marimba", hz: 330 * Math.pow(2, PENTA[e.k % 12] / 12), decay: 0.25, dur: 0.6, gain: 0.16 },
  ],
  flip: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.7, gain: 0.22 }],
  lighton: () => [{ type: "click", dur: 0.03, pitch: 0.9, gain: 0.4 }, { type: "riser", dur: 2.4, pitch: 0.8, gain: 0.14 }],
  lit: (e) => [{ type: "chime", dur: 1.3, pitch: 1.0 + 0.19 * e.c, notes: 3, gain: SND.chime.gain }],
  stickIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.9, gain: 0.18 }],
  poke: (e) => [
    { type: "click", dur: 0.025, pitch: 0.55, gain: 0.32 },
    { type: "squish", dur: 0.22, pitch: KPITCH[kindOf(e.i)] * 1.25, gain: SND.poke.gain },
    { type: "marimba", hz: 392 * Math.pow(2, PENTA[e.k % 12] / 12), decay: 0.22, dur: 0.55, gain: 0.15, offset: 0.03 },
  ],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 144, pan: (e) => (e.i != null ? PLAN.sweets[e.i].x * 1.4 : e.c != null ? (e.c - 1.5) * 0.25 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "wobble.js: art-directed closed-form plan — pour order, a breath front, demould drops, a backlight sweep and a poke order; squash/stretch/shear = sums of kit damped-spring pulses, each faded to exactly zero after 2.6 s.",
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? "ok (no sweet under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
