// scene.config.js — 162-punch-card: "Holes that give orders" (style "punch-card").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a clack per card step, one tick per needle (a
// bright tick through a hole, a dull click on card), one marimba note per lifted hook (pitch = column), a soft thud
// as each row is beaten into the strip, a chime when the motif is complete.
import { STYLE_SPEC as S } from "./_atlas/styles/punch-card/spec.js";
import { createPlan, fingerprint, CARD, colX } from "./_atlas/styles/punch-card/cards.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "162-punch-card";
export const STYLE = "punch-card";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 162: times + labels verbatim)
export const BEATS = [
  { id: "card", t: 0, dur: 3, label: "A card full of holes" },
  { id: "pin", t: 3, dur: 3, label: "A pin drops through a hole" },
  { id: "lift", t: 6, dur: 3, label: "Hole: lift. No hole: stay" },
  { id: "next", t: 9, dur: 3, label: "Next card, a new command" },
  { id: "row", t: 12, dur: 3, label: "Row by row, a pattern" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`162: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the cycle plan (cards.js): one card per cycle
const r3 = (x) => Math.round(x * 1000) / 1000;
const fast = (t0, T, o = {}) => ({
  step: [r3(t0), r3(t0 + 0.3 * T)],
  drop: [r3(t0 + 0.31 * T), r3(t0 + 0.41 * T)],
  pulse: r3(0.08 * T),
  lift: [r3(t0 + 0.49 * T), r3(t0 + 0.64 * T)],
  lower: o.hold ? null : [r3(t0 + 0.8 * T), r3(t0 + 0.89 * T)],
  rise: o.hold ? null : [r3(t0 + 0.89 * T), r3(t0 + 0.98 * T)],
});
export const CYCLES = [
  { step: [0.12, 0.85], drop: null },   // beat 1: two blank leader cards feed through (the chain moves; nothing is read)
  { step: [1.45, 2.18], drop: null },
  {                                     // beats 2-3: the first command card, slow: needles, then pulses and hooks
    step: [3.0, 3.55], drop: [3.75, 4.4], pulse: 0.45, lift: [6.2, 6.9], lower: [8.45, 8.8], rise: [8.8, 9.05], slow: true,
  },
  ...[0, 1, 2, 3, 4].map((j) => fast(9.06 + j * 0.585, 0.585)), // beat 4: cards in rhythm
  fast(12.0, 0.55), fast(12.55, 0.55), // beat 5: the last rows; the final hook set stays up
  fast(13.1, 0.55, { hold: true }),
];
export const PLAN = createPlan({ cycles: CYCLES, extraEvents: [{ kind: "done", t: 13.55 }] });
export const PLAN_HASH = "bd48148c"; // recorded; Node and the page must agree
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__cardHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`162-punch-card: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const WIN = { x0: -0.94, x1: 0.94, y0: -0.62, y1: 0.92 };
const CL = CARD.cloth, H = CARD.hook, Yc = CARD.Yc;
const B = (a, b) => ({ box: [a, b] });
const S1a = fitShot([B([-6.0, 1.6, -10.0], [6.0, 2.3, -3.2])], { azimuth: -1.15, elevation: 0.95, fov, window: WIN, fill: 1.0 });
const S1b = fitShot([B([-6.0, 1.6, -8.0], [6.0, 2.3, -1.2])], { azimuth: -1.0, elevation: 0.9, fov, window: WIN, fill: 1.0 });
const S2 = fitShot([B([-5.0, Yc + 0.1, -0.9], [5.0, 5.9, 0.9])], { azimuth: 0.22, elevation: 0.27, fov, window: WIN, fill: 1.0 });
const S3 = fitShot([B([-5.4, Yc - 0.2, -0.6], [5.4, H.griffeY + H.lift + 0.6, 0.6])], { azimuth: 0.16, elevation: 0.12, fov, window: WIN, fill: 1.0 });
const S4 = fitShot([B([-6.4, 0.6, -5.0], [6.4, 10.8, 1.5])], { azimuth: 0.6, elevation: 0.3, fov, window: { x0: -1.1, x1: 1.1, y0: -0.68, y1: 1.04 }, fill: 1.0 });
const S5 = fitShot([B([-6.5, 0.0, -6.5], [6.5, 3.0, 1.0]), B([-4.9, 0.0, CL.zF - 0.5], [4.9, 0.5, CL.zF + CL.rows * CL.cell + 0.5])], { azimuth: -Math.PI / 2, elevation: 1.05, fov, window: { x0: -1.0, x1: 1.0, y0: -0.7, y1: 1.0 }, fill: 1.0 }); // hero: the strip runs across the frame, square-on from above
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1a, S1b, S2, S3, S4, S5 };
export const CAMERA = [
  { t: 0, ...key(S1a) },
  { t: 2.15, ...key(S1b), ease: "inOutSine" },
  { t: 3.0, ...key(S2), ease: "inOutSine", path: "arc" },
  { t: 5.35, ...key(S2) },
  { t: 6.1, ...key(S3), ease: "inOutSine" },
  { t: 8.9, ...key(S3) },
  { t: 9.6, ...key(S4), ease: "inOutSine" },
  { t: 11.85, ...key(S4) },
  { t: 12.9, ...key(S5), ease: "inOutCubic" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing (report): reader + needles vs caption plate
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  (t) => [{ id: "needles", box: [[colX(0) - 0.3, Yc, -0.3], [colX(7) + 0.3, Yc + 3.0, 0.3]] }],
  CAMERA,
  { duration: DURATION, t0: 3.0, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 3.0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  step: (e) => [
    { type: "whir", dur: e.dur, hz: 140, hz2: 190, gain: 0.05 },
    { type: "clack", dur: 0.12, pitch: 0.8, gain: SND.step.gain * (e.slow ? 1.1 : 0.8) },
  ],
  seat: (e) => [{ type: "clack", dur: 0.08, pitch: 1.2, gain: SND.step.gain * 0.5 }],
  through: (e) => [{ type: "tick", dur: 0.03, pitch: 1.5 + e.col * 0.06, gain: SND.needle.gain * (e.slow ? 1.2 : 0.7) }],
  stop: (e) => [{ type: "click", dur: 0.025, pitch: 0.7, gain: SND.needle.gain * (e.slow ? 0.9 : 0.5) }],
  pulse: (e) => (e.slow ? [{ type: "blip", dur: 0.06, notes: [0, 7], pitch: 1 + e.col * 0.05, gain: 0.05 }] : []),
  lift: (e) => [{ type: "marimba", dur: 0.8, hz: SND.scale[e.col], decay: e.slow ? 0.35 : 0.18, gain: SND.note.gain * (e.slow ? 1.3 : 2.2 / Math.max(2, e.n)) }],
  beat: (e) => [{ type: "thud", dur: 0.25, pitch: 1.6, gain: e.slow ? 0.22 : 0.14 }],
  lower: () => [{ type: "tick", dur: 0.03, pitch: 0.6, gain: 0.12 }],
  done: () => [{ type: "chime", dur: 1.8, pitch: 1.0, notes: 5, gain: 0.16 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 2.3, type: "whoosh", dir: "in", dur: 0.7, gain: 0.08, seed: 21 },
  { t: 5.4, type: "whoosh", dir: "in", dur: 0.6, gain: 0.07, seed: 23 },
  { t: 12.1, type: "whoosh", dir: "in", dur: 0.8, gain: 0.08, seed: 25 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 162, pan: (e) => (e.col == null ? 0 : (e.col - 3.5) * 0.08) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "cards.js: chain advance adv(t) = sum of eased card steps; each card a rigid chord on an exact line-arc-line path; needle i falls (inQuad) and stops on card unless bit = 1; hook i rises with the griffe iff bit = 1 (otherwise its stopped needle tips it off the griffe); one row beaten into the strip per card.",
  planHash: PLAN_HASH_NOW,
  cards: CYCLES.length,
  framing: FRAMING.ok ? "ok (needles never under the caption plate from 3 s)" : `needles under caption: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
