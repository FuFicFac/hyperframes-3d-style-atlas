// scene.config.js — 168-trail-profile: "The climb, laid bare" (style "trail-profile").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (terrain-plan.js: trail stations, TIMES, cairn and step times) gives the picture
// and the sound: a wooden knock per cairn as the ink passes it, a boot-step tick every 0.2 m of the pin's run, cloth
// swishes for the curtain drop and the peel, a paper snap when the chart is flat, one low note for the red stretch.
// World: the model sits on the table at the origin, x -2.6..2.6, z -1.4..1.4, relief 0.05..1.2 m above its plinth;
// the chart stands on the table at z = 1.62, x -2..2.
import { STYLE_SPEC as S } from "./_atlas/styles/trail-profile/spec.js";
import { buildTrail, fingerprint, planEvents, makeCamera, chartX, chartY, chartZ, TIMES, CHART, MODEL } from "./_atlas/styles/trail-profile/terrain-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "168-trail-profile";
export const STYLE = "trail-profile";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 168: times + labels verbatim)
export const BEATS = [
  { id: "trail", t: 0, dur: 3, label: "A trail over the ridge" },
  { id: "chase", t: 3, dur: 3, label: "Follow it up the valley" },
  { id: "curtain", t: 6, dur: 3, label: "Drop a curtain below it" },
  { id: "flatten", t: 9, dur: 3, label: "Flatten it: the profile" },
  { id: "steep", t: 12, dur: 3, label: "Steepest part, in red" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`168: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, fully in by b.t + LAG. Every beat's picture starts >= 0.28 s before its label arrives.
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

// ---------------------------------------------------------------- the plan: Node and the page must agree
const TR = buildTrail();
export const PLAN_HASH_NOW = fingerprint(TR);
export const PLAN_HASH = "39544537";
if (typeof globalThis.window !== "undefined") globalThis.window.__trailHashConfig = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`168-trail-profile: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: the planner's camAt(t) drives it directly.
// CAMERA = the same camera sampled every 0.25 s, for export-spec / Blender and the framing check below.
const { camAt } = makeCamera(TR);
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export const CAMERA = Array.from({ length: DURATION * 4 + 1 }, (_, k) => {
  const t = k / 4, c = camAt(t);
  return { t, pos: c.pos.map(r5), target: c.target.map(r5), fov: r5(c.fov), ease: "linear" };
});

// ---------------------------------------------------------------- framing check: the chart in the hero shot
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
// the chart outline (its profile line + base corners) and the red stretch of the trail on the model must stay in frame
// through the hero (11.8-15 s); the chart's low start must clear the caption plate.
const chartOutline = [[chartX(TR, 0), CHART.base, CHART.z], [chartX(TR, TR.L), CHART.base, CHART.z]];
for (let i = 0; i < TR.n; i += 12) chartOutline.push([chartX(TR, TR.s[i]), chartY(TR.y[i]), chartZ(TR.y[i])]);
const redPts = [];
for (let i = TR.red.i0; i <= TR.red.i1; i += 4) redPts.push([TR.x[i], TR.y[i], TR.z[i]]);
const chartStart = [[chartX(TR, 0), chartY(TR.y[0]), chartZ(TR.y[0])], [chartX(TR, TR.L * 0.2), chartY(TR.y[Math.round(TR.n * 0.2)]), chartZ(TR.y[Math.round(TR.n * 0.2)])]];
export const FRAMING = framingReport([
  { id: "chart", pts: chartOutline, from: 11.8, to: DURATION, required: true, keepOut: false },
  { id: "chartStart", pts: chartStart, from: 11.8, to: DURATION, required: true },
  { id: "redOnModel", pts: redPts, from: 11.8, to: DURATION, required: true },
], CAMERA, { duration: DURATION, fov: S.camera.fov, safe: 0.97, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  wind: () => [{ type: "whoosh", dir: "in", dur: 4.6, pitch: 0.32, q: 0.55, gain: SND.wind.gain }],
  cairn: (e) => [{ type: "clack", dur: 0.08, pitch: 0.8 + 0.03 * e.k, gain: 0.22 }],
  pinIn: () => [{ type: "pop", dur: 0.12, pitch: 0.9, gain: 0.26 }],
  step: (e) => [{ type: "tick", dur: 0.035, pitch: e.k % 2 ? 0.62 : 0.55, gain: SND.step.gain }],
  dropSwish: () => [{ type: "whoosh", dir: "out", dur: 1.3, pitch: 0.75, q: 1.1, gain: 0.3 }],
  dropCloth: (e) => [{ type: "rustle", dur: e.dur, density: 0.5, gain: SND.cloth.gain }],
  peelSwish: () => [{ type: "whoosh", dir: "in", dur: 1.7, pitch: 0.6, q: 1.0, gain: 0.3 }],
  peelCloth: (e) => [{ type: "rustle", dur: e.dur, density: 0.45, gain: SND.cloth.gain * 0.9 }],
  snap: () => [{ type: "paper", dur: 0.3, fold: true, gain: 0.8, offset: -0.22 }, { type: "click", dur: 0.03, pitch: 1.3, gain: 0.45 }],
  redNote: () => [{ type: "marimba", dur: 2.6, hz: 98, decay: 0.9, gain: 1.0 }],
  cam: () => [{ type: "whoosh", dir: "in", dur: 1.2, pitch: 0.5, q: 0.9, gain: 0.12 }],
};
export const EVENTS = [
  ...planEvents(TR),
  ...BEATS.map((b) => ({ kind: "wind", t: Math.max(0, b.t - 0.4) })),
  { kind: "cam", t: 2.55 }, { kind: "cam", t: 9.0 },
].sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 168, pan: (e) => (e.kind === "step" ? (e.k % 2 ? 0.18 : -0.18) : e.kind === "cairn" ? -0.3 + 0.07 * e.k : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "terrain-plan.js: seeded height field (ridge, saddle notch, apron, ridged noise); least-cost trail on a 4 cm grid (16 headings, grade + steepness + turn cost) -> Chaikin -> 481 stations; slope by finite differences, Gaussian-smoothed, classed green/amber/red; curtain columns placed by closed forms of t (drop, peel arc, chart station).",
  planHash: PLAN_HASH_NOW,
  trail: { length: Math.round(TR.L * 1000) / 1000, red: [Math.round(TR.red.s0 * 100) / 100, Math.round(TR.red.s1 * 100) / 100], runs: TR.runs.map((r) => r.cls).join(" ") },
  times: TIMES,
  model: MODEL,
  framing: FRAMING.ok ? "ok (chart and the red stretch on the model in frame, 11.8-15 s)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
