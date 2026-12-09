// scene.config.js — 190-slide-puzzle: "One gap moves everything" (style "slide-puzzle").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a wooden slide and a click per move (pitch by column),
// a soft tick when amber outlines appear, a rising marimba figure across the pushes of beat 4, a chime as each top row
// locks, a small major chord when the last tile clicks home and a soft swell under the light sweep.
import { STYLE_SPEC as S } from "./_atlas/styles/slide-puzzle/spec.js";
import { createPlan, fingerprint, displaced } from "./_atlas/styles/slide-puzzle/puzzle-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "190-slide-puzzle";
export const STYLE = "slide-puzzle";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 190: times + labels)
// Beat 3's storyboard label "So the gap does the walking" is 27 characters, over the 26-character limit; the leading
// "So" is dropped (the only change).
export const BEATS = [
  { id: "tiles", t: 0, dur: 3, label: "Fifteen tiles, one gap" },
  { id: "neighbour", t: 3, dur: 3, label: "Only a neighbour can move" },
  { id: "walk", t: 6, dur: 3, label: "The gap does the walking" },
  { id: "rows", t: 9, dur: 3, label: "Rows slide two at a time" },
  { id: "whole", t: 12, dur: 3, label: "One gap moves everything" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`190: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below, fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (puzzle-plan.js)
// seed 175: a 34-move staged scramble (8 moves in rows 2-3, 8 in rows 1-3, 18 anywhere) that the three-stage IDA*
// solves in 28 moves (13 + 9 + 6). Found by a seed search for: 24-32 moves, all 15 tiles displaced, row 0 locking in
// beat 4, row 1 locking before the last move, at least three straight runs of two or three in beat 4.
const singles = [
  { t0: 0.25, dur: 0.55, beat: 1 },
  { t0: 1.6, dur: 0.55, beat: 1 },
  { t0: 3.75, dur: 0.5, beat: 2, outline: "neighbours", lead: 0.7 },
  { t0: 5.05, dur: 0.5, beat: 2, outline: "neighbours", lead: 0.6 },
  ...[0, 1, 2, 3, 4].map((k) => ({ t0: 6.15 + 0.52 * k, dur: 0.4, beat: 3, outline: "mover", lead: 0.2, trail: true })),
];
export const PLAN = createPlan({
  seed: 175,
  phases: [{ n: 8, minRow: 2 }, { n: 8, minRow: 1 }, { n: 18, minRow: 0 }],
  timing: {
    singles,
    runs: { t0: 9.05, t1: 11.36, beat: 4, maxRun: 3, accel: 1.1, fill: 0.86, maxDur: 0.3 },
    last: { t0: 11.5, t1: 12.0, beat: 5 },
  },
  trail: { fadeIn: 0.15, off: 9.0, fadeOut: 0.4 },
  glint: { dur: 0.6, stagger: 0.08 },
  sweep: { t0: 12.35, t1: 13.75 },
});
// the storyboard's promises, checked on the plan
{
  const P = PLAN;
  if (P.M < 24 || P.M > 32) throw new Error(`190: ${P.M} moves (want 24-32)`);
  if (Math.abs(P.solvedAt - 12.0) > 1e-9) throw new Error(`190: solve ends at ${P.solvedAt}, not 12.0`);
  if (displaced(P.start) < 12) throw new Error("190: scramble too mild");
  const b4 = P.groups.filter((g) => g.beat === 4);
  if (b4.filter((g) => g.moves.length >= 2).length < 3) throw new Error("190: beat 4 needs pairs and triples");
  if (!(P.lockTimes[0] >= 9.0 && P.lockTimes[1] > P.lockTimes[0] && P.lockTimes[1] < 12.0)) throw new Error(`190: rows lock at ${P.lockTimes}`);
  if (P.groups.some((g) => g.t1 > 12.0 + 1e-9)) throw new Error("190: a move ends after 12 s");
}
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "8867e2df";
export const PLAN_HASH_NOW = fingerprint(PLAN, DURATION);
if (typeof globalThis.window !== "undefined") globalThis.window.__puzzleHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`190-slide-puzzle: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const Z = S.puzzle, fov = S.camera.fov, top = Z.rimTop, fl = Z.floorY;
const rimH = (Z.pitch * 4) / 2 + Z.clearance + Z.border;
const box = (x0, z0, x1, z1) => ({ box: [[x0, fl, z0], [x1, top, z1]] });
const CELLS = box(-0.2, -0.2, 0.2, 0.2);
const NEAR_GAP = box(-0.1, -0.1, 0.2, 0.2);       // rows 1-3, cols 1-3: the gap of beat 2 and all its neighbours
const TOP_ROWS = box(-rimH, -rimH, rimH, 0.02);    // near top-down: rows 0-1 (where the gap circles) across the tray
const WIN = { x0: -0.93, x1: 0.93, y0: -0.64, y1: 0.9 };
const W1a = fitShot(CELLS, { azimuth: 0.2, elevation: 0.62, fov, window: WIN, fill: 1.0 });
const W1b = fitShot(CELLS, { azimuth: 0.04, elevation: 0.64, fov, window: WIN, fill: 1.0 });
const C2 = fitShot(NEAR_GAP, { azimuth: 0.1, elevation: 0.86, fov, window: { x0: -0.9, x1: 0.9, y0: -0.6, y1: 0.88 }, fill: 1.0 });
const T3 = fitShot(TOP_ROWS, { azimuth: 0, elevation: 1.22, fov, window: { x0: -0.97, x1: 0.97, y0: -0.6, y1: 0.95 }, fill: 1.0 });
const W4 = fitShot(CELLS, { azimuth: -0.06, elevation: 0.7, fov, window: WIN, fill: 1.0 });
const H5 = fitShot(CELLS, { azimuth: -0.34, elevation: 0.6, fov, window: { x0: -0.95, x1: 0.95, y0: -0.64, y1: 0.92 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { W1a, W1b, C2, T3, W4, H5 };
export const CAMERA = [
  { t: 0, ...key(W1a) },
  { t: 2.85, ...key(W1b), ease: "inOutSine" },
  { t: 3.75, ...key(C2), ease: "inOutCubic" },
  { t: 5.75, ...key(C2) },
  { t: 6.35, ...key(T3), ease: "inOutCubic" },
  { t: 8.95, ...key(T3) },
  { t: 9.85, ...key(W4), ease: "inOutCubic" },
  { t: 12.05, ...key(W4) },
  { t: 13.4, ...key(H5), ease: "inOutCubic" },
  { t: DURATION, ...key(H5) },
];

// ---------------------------------------------------------------- framing gate: the action never under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const BADGE_RECT = pxRect(0, 0, 140, 110);
// one region per cell (a whole-board box is a loose rectangle in an oblique view): every cell top stays clear
const cellBox = (c) => box(-0.2 + 0.1 * (c & 3), -0.2 + 0.1 * (c >> 2), -0.1 + 0.1 * (c & 3), -0.1 + 0.1 * (c >> 2));
const perCell = (id, cells, from, to) => cells.map((c) => ({ id: `${id}-${c}`, ...cellBox(c), from, to, required: true }));
const ALL = Array.from({ length: 16 }, (_, c) => c);
export const FRAMING = framingReport(
  [
    ...perCell("b1", ALL, 0, 2.9),
    { id: "near-gap", ...NEAR_GAP, from: 3.75, to: 5.75, required: true },
    { id: "trail", ...box(-0.1, -0.2, 0.2, 0.0), from: 6.35, to: 8.95, required: true },
    ...perCell("b45", ALL, 9.85, DURATION),
  ],
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, safe: 0.985, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }, { id: "badge", ...BADGE_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.PUZZLE_NOGATE) {
  throw new Error(`190-slide-puzzle framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const COLP = [0.86, 0.95, 1.05, 1.16];                       // click pitch by column (left low, right high)
const WOOD = [392.0, 440.0, 493.88, 523.25];                 // a woody tock under each click, by column
const RISE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
const VOICES = {
  slide: (e) => [{ type: "paper", dur: Math.max(0.14, e.dur), pitch: 0.3 + 0.03 * e.col, density: 0.9, gain: SND.slide.gain * (e.n > 1 ? 1.3 : 1) }],
  click: (e) => [
    { type: "clack", dur: 0.11, pitch: COLP[e.col] * (e.n > 1 ? 0.9 : 1), gain: SND.click.gain * (e.n > 1 ? 1.15 : 1) },
    { type: "marimba", dur: 0.3, hz: WOOD[e.col], decay: 0.05, mallet: 0.8, gain: 0.12 },
    ...(e.beat === 4 && e.g >= 0 ? [{ type: "marimba", dur: 0.6, hz: RISE[Math.min(RISE.length - 1, e.g)], decay: 0.2, gain: 0.15 }] : []),
  ],
  outline: () => [{ type: "tick", pitch: 1.7, gain: 0.07 }],
  lock: (e) => [{ type: "chime", dur: 1.2, pitch: 1.0 + 0.19 * e.row, gain: 0.07 }],
  solved: () => [
    { type: "marimba", dur: 1.8, hz: 523.25, notes: [0, 4, 7, 12], step: 0.07, decay: 0.55, gain: 0.2 },
    { type: "pluck", dur: 1.6, hz: 261.63, notes: [0, 4, 7], step: 0.05, decay: 1.2, gain: 0.28 },
  ],
  sweep: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.4, q: 0.8, gain: 0.04 }, { type: "sparkle", dur: 0.9, pitch: 0.8, notes: 5, gain: 0.05, offset: 0.2 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 190, pan: (e) => (e.col != null ? (e.col - 1.5) * 0.14 : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "puzzle-plan.js: seeded legal scramble from the solved board, three-stage IDA* (Manhattan) solve: tiles 1-4, then 5-8 with the gap kept out of row 0, then the rest with the gap kept in rows 2-3. Every move is asserted to slide a tile into the adjacent gap; straight runs in beat 4 are played as pushes; the last move ends at 12.0 s exactly.",
  planHash: PLAN_HASH_NOW,
  moves: PLAN.M,
  stages: PLAN.stages,
  lockTimes: PLAN.lockTimes,
  groups: PLAN.groups.map((g) => `${g.t0.toFixed(2)}-${g.t1.toFixed(2)} x${g.moves.length}`),
  framing: FRAMING.ok ? "ok (action never under the caption or the badge)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
