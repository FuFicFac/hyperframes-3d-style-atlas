// scene.config.js — 133-orrery: "Clockwork solar system" (style "orrery").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a soft tick per crank-pinion tooth, a marimba note
// at every inner-over-outer lap (conjunction), a clack as each gear pair lights up, and a chime when the crank stops
// and the planets stand in one line.
// World: the orrery stands on the desk at the origin (drum 0–0.09 m, gear chamber 0.112–0.40 m, top plate to 0.412 m,
// planets and the sun at 0.70 m). The crank is front-right; the planets line up along +X when the year completes.
import { STYLE_SPEC as S } from "./_atlas/styles/orrery/spec.js";
import { createPlan, fingerprint, meshCheck, ORRERY } from "./_atlas/styles/orrery/gears.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "133-orrery";
export const STYLE = "orrery";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 133: times + labels verbatim)
export const BEATS = [
  { id: "crank", t: 0, dur: 3, label: "Turn one small crank", lines: ["Turn one", "small crank"] },
  { id: "under", t: 3, dur: 3, label: "Gears share out the motion", lines: ["Gears share out", "the motion"] },
  { id: "teeth", t: 6, dur: 3, label: "Tooth counts set each year", lines: ["Tooth counts set", "each year"] },
  { id: "lap", t: 9, dur: 3, label: "Inner worlds lap the outer", lines: ["Inner worlds lap", "the outer"] },
  { id: "year", t: 12, dur: 3, label: "A year passes on the desk", lines: ["A year passes", "on the desk"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`133: wrapped label differs: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (gears.js)
// The crank starts at 0.1 s, runs four turns (one Earth year), and stops at 14.0 s with every arm on bearing 0 (+X).
export const PLAN = createPlan({ t0: 0.1, t1: 14.0, ramp: [0.9, 1.7], alignDeg: 0 });
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "634bf04b";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__orreryHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`133-orrery: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// every meshing pair stays in phase (fraction of a tooth); exact by construction, checked anyway
export const MESH_ERR = meshCheck(PLAN, Array.from({ length: 61 }, (_, i) => i * 0.25));
if (MESH_ERR > 1e-6) throw new Error(`133-orrery: gears out of mesh by ${MESH_ERR} tooth`);

// ---------------------------------------------------------------- focus + inset (beat 3) and trails (beat 4)
const env = (t, a, b, fi = 0.3, fo = 0.3) => {
  if (t <= a || t >= b) return 0;
  const u = Math.min(1, (t - a) / fi, (b - t) / fo);
  return u * u * (3 - 2 * u);
};
export const PAIRS = [
  { planet: 3, gears: ["marsA", "marsB"], from: 6.0, to: 7.4 },     // 25 drives 47: small drives large, a slow year
  { planet: 0, gears: ["mercuryA", "mercuryB"], from: 7.3, to: 8.75 }, // 58 drives 14: large drives small, a fast year
];
export const focusAt = (t) => {
  for (const p of PAIRS) {
    const k = env(t, p.from, p.to, 0.3, 0.25);
    if (k > 0) return { focus: p.gears, focusLevel: k, planet: p.planet, inset: env(t, p.from + 0.05, p.to, 0.35, 0.3) };
  }
  return { focus: null, focusLevel: 0, planet: -1, inset: 0 };
};
export const trailAt = (t) => {   // in with beat 4, out as the crank stops (the line-up reads clean)
  const u = Math.min(1, Math.max(0, (t - 9.0) / 0.6)), v = Math.min(1, Math.max(0, (t - 13.6) / 1.0));
  return u * u * (3 - 2 * u) * (1 - v * v * (3 - 2 * v));
};

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const K = (t, pos, target, ease) => ({ t, pos: pos.map(r5), target: target.map(r5), fov, ...(ease ? { ease } : {}) });
export const CAMERA = [
  K(0, [0.72, 0.7, 1.12], [0.12, 0.53, 0.4]),
  K(1.9, [0.67, 0.68, 1.06], [0.12, 0.53, 0.4], "inOutSine"),
  K(3.0, [-0.3, 0.33, 1.04], [0.08, 0.24, 0.2], "inOutSine"),              // drop to the chamber's level: the train in view
  K(4.2, [-0.22, 0.29, 0.6], [0.1, 0.21, 0.18], "inOutSine"),             // in under the top plate
  K(6.0, [-0.19, 0.3, 0.54], [0.08, 0.24, 0.12], "inOutSine"),
  K(6.5, [-0.17, 0.355, 0.44], [0.07, 0.32, 0.05], "inOutSine"),          // the 25 : 47 pair (mars, top level)
  K(7.25, [-0.17, 0.355, 0.44], [0.07, 0.32, 0.05]),
  K(7.8, [-0.17, 0.235, 0.44], [0.07, 0.19, 0.05], "inOutSine"),          // the 58 : 14 pair (mercury, low level)
  K(8.45, [-0.17, 0.235, 0.44], [0.07, 0.19, 0.05]),
  K(9.05, [-0.32, 0.52, 1.1], [0.0, 0.56, 0.0], "inOutSine"),             // back out (straight line, under the plate edge) ...
  K(10.1, [0.04, 1.42, 1.08], [0.03, 0.5, 0.0], "inOutSine"),             // ... and up over the plate
  K(12.0, [0.04, 1.42, 1.08], [0.03, 0.5, 0.0]),
  K(13.4, [0.16, 0.86, 1.32], [0.1, 0.52, 0.0], "inOutCubic"),            // hero wide
  K(DURATION, [0.16, 0.86, 1.32], [0.1, 0.52, 0.0]),
];

// ---------------------------------------------------------------- framing: planets + sun in frame and clear of the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const planetPts = (t) => {
  const pts = [];
  for (let i = 0; i < 4; i++) {
    const p = PLAN.planetPos(i, t), r = ORRERY.planets[i].r;
    pts.push([p[0] - r, p[1] - r, p[2]], [p[0] + r, p[1] + r, p[2]]);
  }
  return pts;
};
export const FRAMING = framingReport(
  (t) => (t >= 10.1 ? [{ id: "planets", pts: planetPts(t), required: true }, { id: "sun", box: [[-0.1, 0.6, -0.1], [0.1, 0.8, 0.1]], required: true }] : []),
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const LAPNOTE = [[0, 7], [0, 4], [0, 9], [2, 7], [4, 11], [5, 9]]; // per inner-outer pair
const VOICES = {
  tick: (e) => [{ type: "tick", dur: 0.025, pitch: e.i % 10 === 0 ? 1.25 : 1.6, gain: SND.tick.gain * (e.i % 10 === 0 ? 1.4 : 1) }, { type: "click", dur: 0.02, pitch: 0.7, gain: 0.08 }],
  lap: (e) => [{ type: "marimba", hz: [523.25, 440, 392, 329.63][e.inner], notes: LAPNOTE[(e.inner * 3 + e.outer) % 6], step: 0.07, decay: 0.35, gain: SND.lap.gain }],
  start: () => [{ type: "clack", dur: 0.1, pitch: 0.8, gain: 0.3 }],
  stop: () => [{ type: "clack", dur: 0.12, pitch: 0.65, gain: 0.42 }, { type: "thud", dur: 0.3, pitch: 1.4, gain: 0.18 }],
  align: () => [{ type: "chime", dur: 2.4, pitch: 0.9, notes: 6, gain: SND.align.gain }, { type: "marimba", hz: 261.63, notes: [0, 4, 7, 12], step: 0.09, decay: 0.6, gain: 0.3 }],
  focus: () => [{ type: "clack", dur: 0.1, pitch: 1.2, gain: 0.32 }, { type: "blip", dur: 0.07, notes: [0, 7], pitch: 0.8, gain: 0.12 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: SND.move.gain }],
  caption: () => [{ type: "tick", dur: 0.03, pitch: 0.9, gain: 0.12 }],
};
export const EVENTS = [
  ...PLAN.events,
  ...PAIRS.map((p) => ({ kind: "focus", t: p.from + 0.05 })),
  { kind: "move", t: 1.9, dur: 2.3 }, { kind: "move", t: 8.45, dur: 1.65 }, { kind: "move", t: 12.0, dur: 1.4 },
  ...BEATS.slice(1).map((b) => ({ kind: "caption", t: b.t - ROLL + LAG })),
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 133, pan: (e) => (e.kind === "lap" ? [-0.3, -0.1, 0.1, 0.3][e.outer] : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "gears.js: exact tooth-count ratios. crank 10 -> idler 72 -> layshaft 40 (4 crank turns per layshaft turn); layshaft drivers 58/45/36/25 mesh 14/27/36/47 on the planet tubes (every pair sums to 72 = one centre distance). Arm angle = start + 2pi * A/B * year(t); gear angles from the meshing-phase formula.",
  ratios: PLAN.ratios.map((r) => r.toFixed(4)),
  laps: PLAN.laps.map((l) => `${l.t}s ${ORRERY.planets[l.inner].id}>${ORRERY.planets[l.outer].id}`),
  planHash: PLAN_HASH_NOW,
  meshError: MESH_ERR,
  framing: FRAMING.ok ? "ok (planets + sun in frame, clear of the caption, 10.1–15 s)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
