// scene.config.js — 193-de-stijl: "Only lines and three colours" (style "de-stijl").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a clean sliding tone per bar (pitch by length) and a soft
// click when it stops, two ticks per measuring ruler, three clear notes as red, blue and yellow rise, a low muted note
// for the grey, a small chord when the composition is complete and a soft swell under the gallery strip's sweep.
import { STYLE_SPEC as S } from "./_atlas/styles/de-stijl/spec.js";
import { createPlan, fingerprint, slabPose } from "./_atlas/styles/de-stijl/grid-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "193-de-stijl";
export const STYLE = "de-stijl";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 193: times + labels)
// Beat 5's storyboard label "Only lines and three colours" is 28 characters, over the 26-character limit; the word
// "and" is dropped (with a comma in its place): "Only lines, three colours". The other four are word for word.
export const BEATS = [
  { id: "square", t: 0, dur: 3, label: "A white square" },
  { id: "divide", t: 3, dur: 3, label: "Black lines divide it" },
  { id: "unequal", t: 6, dur: 3, label: "Never two the same size" },
  { id: "colour", t: 9, dur: 3, label: "Red, blue, yellow: no more" },
  { id: "hero", t: 12, dur: 3, label: "Only lines, three colours" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`193: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below; the roll runs from b.t - ROLL + LAG to b.t + LAG (mostly AFTER the beat starts, so a label
// never runs ahead of its picture).
const ROLL = S.caption.roll, LAG = 0.2;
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

// ---------------------------------------------------------------- the plan (grid-plan.js)
// seed 58: a ten-cell split (nine bars) chosen from a contact sheet of seeds 1-72 for a big cell in the middle band,
// mirrored top to bottom (flipY) so the busy small cells sit at the top, clear of the caption plate. The colours are
// assigned by hand from that split (big middle-left cell red, the thin right cell blue, the small upper right cell
// yellow, a medium lower cell grey); the planner asserts that red, blue and yellow never touch.
export const PLAN = createPlan({
  seed: 58,
  flipY: true,
  S: S.slab.side,
  barW: S.bar.width,
  proud: S.bar.proud,
  lip: S.pocket.lip,
  split: { cells: [10, 11], first: "h" },
  short: { n: 2, gap: 0.022 },
  colours: { red: 5, blue: 6, yellow: 3, grey: 7 },
  ticks: [5, 4],
  timing: {
    first: { t0: 0.3, dur: 2.3, ramp: 0.3 },
    rest: { t0: 3.05, t1: 5.85, stagger: 0.28, speed: 0.8, ramp: 0.08 },
    ticks: [{ t0: 6.35, dur: 1.55 }, { t0: 7.25, dur: 1.5 }],
    fills: [{ t0: 9.0, dur: 0.75 }, { t0: 9.9, dur: 0.6 }, { t0: 10.65, dur: 0.6 }, { t0: 11.4, dur: 0.45 }],
    sweep: { t0: 12.9, t1: 14.6 },
  },
});
// the storyboard's promises, checked on the plan
{
  const P = PLAN;
  if (P.cells.length < 9 || P.cells.length > 12) throw new Error(`193: ${P.cells.length} cells`);
  const b0 = P.byId.get(P.order[0]);
  if (!(b0.t0 < 1.0 && b0.t1 < 3.0 && b0.o === "h")) throw new Error("193: the first long bar must slide across in beat 1");
  if (P.order.slice(1).some((id) => { const b = P.byId.get(id); return b.t0 < 3.0 || b.t1 > 6.0; })) throw new Error("193: beat 2 bars out of beat");
  if (P.bars.filter((b) => b.short).length < 1) throw new Error("193: some bars must stop short of the edge");
  if (P.fills.some((F) => F.t0 < 9.0 || F.t0 + F.dur > 12.0)) throw new Error("193: fills out of beat 4");
  if (P.ticks.some((K) => K.t0 < 6.0 || K.t0 + K.dur > 9.0)) throw new Error("193: ticks out of beat 3");
}
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "f485da0d";
export const PLAN_HASH_NOW = fingerprint(PLAN, DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__stijlHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`193-de-stijl: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov, pose = slabPose(S.slab), h = S.slab.side / 2, T = S.slab.thick, pr = S.bar.proud;
const U = (u) => (u - 0.5) * S.slab.side; // unit face coordinate -> metres
const rect = (x0, y0, x1, y1, z0 = 0, z1 = pr) => {
  const out = [];
  for (const z of [z0, z1]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) out.push(pose.toWorld(x, y, z));
  return out;
};
const SLAB = { pts: rect(-h, -h, h, h, -T, pr) };
const cellRect = (i) => { const c = PLAN.cells[i]; return rect(c.X0, c.Y0, c.X1, c.Y1); };
const W = (x0, x1, y0, y1) => ({ x0, x1, y0, y1 });
const A1 = fitShot(SLAB, { azimuth: 0.32, elevation: 0.4, fov, window: W(-0.98, 0.98, -1.3, 1.0), fill: 1 });
const A2 = fitShot(SLAB, { azimuth: 0.2, elevation: 0.46, fov, window: W(-0.98, 0.98, -1.62, 1.04), fill: 1 });
const B2 = fitShot(SLAB, { azimuth: 0.08, elevation: 0.46, fov, window: W(-0.97, 0.97, -1.5, 1.04), fill: 1 });
const lean = pose.lean;
const G1 = fitShot({ pts: rect(U(0.0), U(0.27), U(0.66), U(0.77)) }, { azimuth: 0, elevation: lean, fov, window: W(-1.02, 1.02, -0.62, 0.98), fill: 1 });
const G2 = fitShot({ pts: rect(U(0.36), U(0.27), U(1.02), U(0.77)) }, { azimuth: 0, elevation: lean, fov, window: W(-1.02, 1.02, -0.62, 0.98), fill: 1 });
const D4 = fitShot(SLAB, { azimuth: -0.08, elevation: 0.5, fov, window: W(-0.97, 0.97, -1.5, 1.04), fill: 1 });
const H5 = fitShot(SLAB, { azimuth: -0.3, elevation: 0.38, fov, window: W(-0.99, 0.99, -1.55, 0.95), fill: 1 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { A1, A2, B2, G1, G2, D4, H5 };
export const CAMERA = [
  { t: 0, ...key(A1) },
  { t: 2.9, ...key(A2), ease: "inOutSine" },
  { t: 3.7, ...key(B2), ease: "inOutCubic" },
  { t: 5.3, ...key(B2) },
  { t: 6.4, ...key(G1), ease: "inOutCubic" },
  { t: 8.75, ...key(G2), ease: "inOutSine" },
  { t: 9.55, ...key(D4), ease: "inOutCubic" },
  { t: 12.0, ...key(D4) },
  { t: 13.2, ...key(H5), ease: "inOutCubic" },
  { t: DURATION, ...key(H5) },
];

// the gallery strip that sweeps the gloss in beat 5 (studio sweep strip; pure function of t)
export const lightAt = (t) => {
  const u = PLAN.sweepAt(t);
  const on = u > 0 && u < 1;
  const lvl = on ? Math.sin(Math.PI * Math.min(1, Math.max(0, u))) : 0;
  return { rotation: 0, sweepU: on ? u : 0, sweepLevel: Math.round(lvl * 1000) / 1000, yaw: 0.35 };
};

// ---------------------------------------------------------------- framing gate: the action never under the caption
// Checked on a replay of the camera keys (kit/framing). Required regions, each clear of the caption plate and the
// reel badge box: the first bar's line while it slides across (beat 1); each measured cell's ruler corner and run while
// it flashes (beat 3); the middle of each coloured cell (inset by a fifth of its size) from the moment it starts to
// fill to the end. The slab itself is meant to overflow the frame (it fills it), so its outline is not a region.
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const BADGE_RECT = pxRect(0, 0, 140, 110);
const mid = (i, k = 0.2) => { const c = PLAN.cells[i], dx = (c.X1 - c.X0) * k, dy = (c.Y1 - c.Y0) * k; return rect(c.X0 + dx, c.Y0 + dy, c.X1 - dx, c.Y1 - dy); };
const rulerBox = (K) => { const r = K.rect, ins = S.ticks.inset; return rect(r.x0 + ins - 0.004, r.y1 - ins - 0.07, r.x1 - 0.006, r.y1 - ins + 0.004); };
export const FRAMING = framingReport(
  [
    { id: "bar0", pts: rect(-h, U(0.74) - 0.01, h, U(0.74) + 0.01), from: 0.3, to: 2.9, required: true },
    ...PLAN.ticks.map((K, k) => ({ id: `ruler${k}`, pts: rulerBox(K), from: K.t0, to: K.t0 + K.dur, required: true })),
    ...["red", "blue", "yellow"].map((name) => {
      const F = PLAN.fills.find((q) => q.name === name);
      return { id: name, pts: mid(PLAN.colours[name]), from: F.t0, to: DURATION, required: true };
    }),
  ],
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, safe: 1.0, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }, { id: "badge", ...BADGE_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.STIJL_NOGATE) {
  throw new Error(`193-de-stijl framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const NOTE = { red: 523.25, blue: 659.25, yellow: 783.99, grey: 261.63 };
const STOP = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];
const VOICES = {
  slide: (e) => {
    const hz = 200 * Math.sqrt(S.slab.side / Math.max(0.05, e.len));
    return [{ type: "whir", dur: Math.max(0.18, e.dur), hz: hz / 0.6, hz2: (hz * 1.05) / 0.6, pitch: 0.6, grit: 0.04, gain: SND.slide.gain * (e.n === 0 ? 1.15 : 1) }];
  },
  stop: (e) => [
    { type: "click", dur: 0.03, pitch: 0.8 + 0.06 * Math.min(6, e.n), gain: SND.stop.gain },
    { type: "marimba", dur: 0.35, hz: STOP[Math.min(STOP.length - 1, e.n)], decay: 0.06, mallet: 0.7, gain: 0.16 },
  ],
  tick: (e) => [{ type: "tick", pitch: e.soft ? 1.4 : 1.8, gain: e.soft ? 0.11 : 0.18 }],
  fill: (e) => e.colour === "grey"
    ? [{ type: "marimba", dur: 0.8, hz: NOTE.grey, decay: 0.18, mallet: 0.3, gain: 0.3 }]
    : [
        { type: "marimba", dur: 1.4, hz: NOTE[e.colour], decay: 0.55, mallet: 0.45, gain: SND.note.gain },
        { type: "pluck", dur: 1.6, hz: NOTE[e.colour] / 2, decay: 1.1, bright: 0.5, gain: 0.56 },
      ],
  sweep: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur, pitch: 1.3, q: 0.8, gain: 0.08 },
    { type: "sparkle", dur: 1.2, pitch: 0.9, notes: 5, gain: 0.09, offset: 0.5 },
  ],
};
export const EVENTS = [
  ...PLAN.events,
  { kind: "done", t: 12.05 },
];
VOICES.done = () => [
  { type: "marimba", dur: 1.8, hz: 523.25, notes: [0, 4, 7, 12], step: 0.08, decay: 0.6, gain: 0.32 },
  { type: "pluck", dur: 1.8, hz: 261.63, notes: [0, 7, 16], step: 0.06, decay: 1.3, gain: 0.45 },
];
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 193, pan: (e) => (e.kind === "fill" ? { red: -0.2, blue: 0.25, yellow: 0.3, grey: 0.1 }[e.colour] : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "grid-plan.js: seeded recursive split of the square into ten unequal rectangles (no halves, no slivers, areas pairwise 8 % apart, T joints 3.6 cm apart); bars slide in through the slab edge longest first (topological) at an even speed and stop against the bar they meet; two stop short of the edge; three non-touching cells fill red, blue, yellow and one grey.",
  planHash: PLAN_HASH_NOW,
  cells: PLAN.cells.length,
  bars: PLAN.order.map((id) => { const b = PLAN.byId.get(id); return `${id}${b.o} ${b.t0.toFixed(2)}-${b.t1.toFixed(2)}${b.short ? " short" : ""}`; }),
  framing: FRAMING.ok ? "ok" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  captionRect: CAPTION_RECT,
};
