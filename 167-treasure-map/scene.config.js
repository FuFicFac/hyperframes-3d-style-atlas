// scene.config.js — 167-treasure-map: "X marks the spot" (style "treasure-map").
// Plain data + the style's pure planner (trail-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The planner decides where the island, trail, creek, landmarks and X are and WHEN
// each dash inks in, each card stands up and the creek floods; the picture and every sound cue read the same plan.
// World: the parchment is centred at the origin on the table (y = 0); x = east, z = south; the camera looks north.
import { STYLE_SPEC as S } from "./_atlas/styles/treasure-map/spec.js";
import { createTrailPlan } from "./_atlas/styles/treasure-map/trail-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys, cameraBasis } from "./_atlas/kit/framing.js";

export const ID = "167-treasure-map";
export const STYLE = "treasure-map";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "X marks the spot";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "oak", t: 0, dur: 3, label: "Start at the old oak" },
  { id: "creek", t: 3, dur: 3, label: "Twenty paces to the creek" },
  { id: "rock", t: 6, dur: 3, label: "Round the skull rock" },
  { id: "palms", t: 9, dur: 3, label: "Through the palm grove" },
  { id: "x", t: 12, dur: 3, label: "X marks the spot" },
];
// each label rolls in starting AT its beat (never ahead of its picture): fully in 0.3 s later
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan
export const PLAN = createTrailPlan();
// Picture (Chrome) and sound (Node) both read the dash and stand-up times: record their fingerprint and fail loudly in
// either environment if they ever disagree (TREASURE_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "5cc4a98d";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__treasureHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.TREASURE_RECORD) {
  throw new Error(`167-treasure-map: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: a low travelling shot after the pen, then the lift
const fov = S.camera.fov, TM = PLAN.cfg.timing;
const L = Object.fromEntries(PLAN.landmarks.map((l) => [l.id, l]));
const cross = PLAN.trail.at(PLAN.trail.sCross).p;
const Xc = PLAN.xmark.at;
const orbit = (tg, az, el, d) => [tg[0] + d * Math.sin(az) * Math.cos(el), tg[1] + d * Math.sin(el), tg[2] + d * Math.cos(az) * Math.cos(el)];
const penP = (t) => { const p = PLAN.pen(t); return [p.x, p.z]; };
// control shots: [t, target x, target z, azimuth, elevation, distance, target height]; a Catmull-Rom through them is
// sampled every 0.1 s (linear between samples): one continuous travelling move after the pen, then the rising pull-back.
const SHOTS = [
  [0.0, L.oak.x + 0.035, L.oak.z - 0.035, -0.3, 0.68, 0.5, 0.01],
  [1.2, L.oak.x + 0.07, L.oak.z + 0.04, -0.3, 0.57, 0.56, 0.05],
  [3.0, penP(3.0)[0] + 0.07, penP(3.0)[1] - 0.03, -0.22, 0.58, 0.53, 0.03],
  [4.3, cross[0] + 0.0, cross[1] - 0.08, -0.12, 0.6, 0.6, 0.012],
  [5.5, cross[0] + 0.02, cross[1] - 0.07, -0.08, 0.6, 0.58, 0.012],
  [6.6, L.rock.x + 0.03, L.rock.z + 0.02, -0.04, 0.54, 0.5, 0.03],
  [8.0, L.rock.x + 0.1, L.rock.z - 0.02, 0.02, 0.54, 0.5, 0.03],
  [9.3, (L.palm1.x + L.palm3.x) / 2, L.palm2.z + 0.075, 0.04, 0.6, 0.56, 0.04],
  [10.9, (L.palm4.x + Xc[0]) / 2, (L.palm4.z + Xc[1]) / 2 + 0.02, 0.1, 0.6, 0.55, 0.03],
  [12.05, Xc[0] - 0.04, Xc[1] - 0.075, 0.1, 0.56, 0.62, 0.02],
  [12.75, Xc[0] - 0.05, Xc[1] - 0.075, 0.07, 0.58, 0.62, 0.02],
  [14.3, -0.018, 0.075, 0.0, 0.9, 1.44, 0.008],
  [15.0, -0.018, 0.075, 0.0, 0.9, 1.44, 0.008],
];
function shotAt(t) {
  const K = SHOTS, n = K.length;
  if (t <= K[0][0]) return K[0].slice(1);
  if (t >= K[n - 1][0]) return K[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t >= K[i + 1][0]) i++;
  const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(n - 1, i + 2)];
  const u = (t - p1[0]) / (p2[0] - p1[0]), u2 = u * u, u3 = u2 * u;
  // non-uniform Catmull-Rom (tangents from the neighbouring keys' slopes, scaled to this segment's duration)
  const out = [];
  for (let c = 1; c < 7; c++) {
    const h = p2[0] - p1[0];
    const m1 = i === 0 ? 0 : ((p2[c] - p0[c]) / (p2[0] - p0[0])) * h;
    const m2 = i + 2 >= n ? 0 : ((p3[c] - p1[c]) / (p3[0] - p1[0])) * h;
    out.push((2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[c] + (u3 - u2) * m2);
  }
  return out;
}
const keyAt = (t) => {
  const [x, z, az, el, d, ty] = shotAt(t);
  const tg = [x, ty, z];
  return { t: +t.toFixed(3), pos: orbit(tg, az, el, d).map((v) => +v.toFixed(5)), target: tg.map((v) => +v.toFixed(5)), fov, ease: "linear" };
};
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) CAMERA.push(keyAt(i / 10));
export const camDistAt = (t) => shotAt(t)[4];

// ---------------------------------------------------------------- checks (Node only): framing + "the map fills the frame"
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 940, S.caption.h + 8);
const W2 = { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 };
const box = (x, z, w, h, y0 = 0, y1 = 0.02) => ({ box: [[x - w, y0, z - h], [x + w, y1, z + h]] });
const COAST_PTS = PLAN.island.coast.filter((_, i) => i % 6 === 0).map(([x, z]) => [x, 0.008, z]);
const cardBox = (l) => ({ box: [[l.x - l.w / 2, l.y, l.z - l.h], [l.x + l.w / 2, l.y + 0.02, l.z]] });
export const FRAMING = typeof globalThis.window === "undefined" ? framingReport(
  (t) => {
    const R = [];
    const pn = PLAN.pen(t);
    if (t >= 0.5 && t <= 12.7 && pn.visible) R.push({ id: "pen", pts: [[pn.x, 0.01, pn.z]], required: true });
    if (t <= 0.4) R.push({ id: "oak", ...cardBox(L.oak), required: true });
    if (t > 0.4 && t <= 1.7) R.push({ id: "oakUp", box: [[L.oak.x - L.oak.w / 2, L.oak.y, L.oak.z - 0.004], [L.oak.x + L.oak.w / 2, L.oak.y + L.oak.h, L.oak.z]], required: true });
    if (t >= 3 && t <= 3.4) R.push({ id: "creek", ...box(cross[0], cross[1] - 0.04, 0.012, 0.06), required: true });
    if (t >= 6 && t <= 6.4) R.push({ id: "rock", ...cardBox(L.rock), required: true });
    if (t >= 9 && t <= 9.4) R.push({ id: "palm1", ...cardBox(L.palm1), required: true }, { id: "palm2", ...cardBox(L.palm2), required: true });
    if (t >= 12 && t <= 13.2) R.push({ id: "x", ...box(Xc[0], Xc[1], 0.035, 0.035), required: true });
    if (t >= 14.3) R.push({ id: "island", pts: COAST_PTS, required: true, keepOut: false, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 } });
    return R;
  },
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: W2, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
) : null;
/** fraction of the frame (33 x 19 rays, edges included) that lands on the parchment */
export function paperCoverage(t) {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const B = cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  let hit = 0, n = 0;
  for (let j = 0; j <= 18; j++) for (let i = 0; i <= 32; i++) {
    const u = (i / 32) * 2 - 1, v = (j / 18) * 2 - 1;
    const d = [0, 1, 2].map((k) => -B.back[k] + B.right[k] * u * th * asp + B.up[k] * v * th);
    n++;
    if (d[1] >= 0) continue;
    const s = (0.004 - cam.pos[1]) / d[1], x = cam.pos[0] + d[0] * s, z = cam.pos[2] + d[2] * s;
    if (PLAN.paper.insidePaper(x, z)) hit++;
  }
  return hit / n;
}
export const COVERAGE = typeof globalThis.window === "undefined" ? (() => {
  let worst = { c: 1, t: 0 };
  for (let i = 0; i <= DURATION * 10; i++) { const t = i / 10, c = paperCoverage(t); if (c < worst.c) worst = { c, t }; }
  return { worst: +worst.c.toFixed(3), at: worst.t, final: +paperCoverage(DURATION).toFixed(3) };
})() : null;

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PALM_HZ = [262, 294, 330, 392, 440];
const VOICES = {
  open: () => [{ type: "paper", dur: 0.55, density: 0.28, pitch: 0.9, gain: 0.3 }],
  rise: (e) => [{ type: "paper", dur: Math.min(0.4, e.dur), density: 0.22, pitch: 1.35, gain: 0.2 }],
  knock: (e) => {
    const hz = e.kind2 === "oak" ? 196 : e.kind2 === "rock" ? 165 : PALM_HZ[+e.id.slice(4) - 1];
    return [
      { type: "marimba", hz, decay: 0.14, mallet: 0.85, dur: 0.45, gain: SND.knock.gain },
      { type: "clack", pitch: 0.55, gain: SND.knock.gain * 0.32 },
    ];
  },
  penDown: () => [{ type: "tick", pitch: 0.7, gain: 0.3 }],
  dash: (e) => [
    { type: "penScratch", dur: Math.min(0.24, e.dur + 0.02), speed: 1.25, pitch: 0.92 + 0.07 * (e.k % 3), gain: SND.scratch.gain },
    { type: "tick", pitch: 1.35 + 0.1 * (e.k % 2), gain: SND.scratch.gain * 0.4 },
  ],
  flood: (e) => [
    { type: "rustle", dur: e.dur + 0.3, density: 0.95, pitch: 1.6, gain: SND.water.gain },
    { type: "whoosh", dir: "in", dur: 0.5, pitch: 0.7, gain: 0.12 },
  ],
  bubble: (e) => [{ type: "bubble", dur: 0.09, pitch: 0.75 + 0.18 * (e.q % 4), gain: SND.water.gain * 0.85 }],
  hop: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, q: 1.4, pitch: 1.3, gain: 0.14 }],
  stroke: (e) => [
    { type: "thud", dur: 0.55, pitch: e.i ? 0.5 : 0.58, gain: SND.drum.gain },
    { type: "rustle", dur: e.dur, density: 0.75, pitch: 0.75, gain: 0.32 },
  ],
  blot: () => [
    { type: "thud", dur: 0.3, pitch: 1.2, gain: 0.35 },
    { type: "chime", dur: 1.8, notes: 5, pitch: 1.0, gain: SND.chime.gain },
    { type: "marimba", hz: 262, notes: [0, 4, 7, 12], step: 0.08, decay: 0.5, mallet: 0.4, dur: 1.6, gain: 0.3 },
  ],
  away: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, q: 1.2, pitch: 1.1, gain: 0.16 }],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 12, 16], dur: DURATION, attack: 0.8, release: 1.6, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  { t: TM.away[0] + 0.05, type: "whoosh", dir: "in", dur: 1.45, q: 1, pitch: 0.6, gain: 0.22, seed: 9 }, // the camera lift
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 211, pan: (e) => (e.kind === "dash" ? Math.max(-0.4, Math.min(0.4, PLAN.trail.at(PLAN.dashes.find((d) => d.k === e.k)?.s0 ?? 0).p[0])) : 0) }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  dashes: PLAN.dashes.length,
  pacesToCreek: PLAN.trail.kG0,
  standTimes: Object.fromEntries(PLAN.landmarks.map((l) => [l.id, +l.t0.toFixed(2)])),
  checks: PLAN.checks,
  framing: FRAMING ? { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans } : null,
  coverage: COVERAGE,
  mechanism: "trail-plan.js: seeded island (polar Fourier blob) + hand-placed trail spline; dashes by arc length (20 to the creek); pen head = monotone cubic Hermite through timed keys; GPU draws dashes/creek/X from baked nearest-point fields; cards hinge up (outBack) when the pen is closest.",
};
