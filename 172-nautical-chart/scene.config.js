// scene.config.js — 172-nautical-chart: "Sailing into the wind" (style "nautical-chart").
// Plain data + the style's pure planner (tack-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The planner decides the straight line, the corridor, the exact tack points, WHEN the
// ship tacks, when each divider step lands and when the bell rings; the picture and every sound cue read the same plan.
// World: the chart is centred at the origin on the table (y = 0); x = east, z = south; the wind blows from the island
// (east) toward the harbour (west).
import { STYLE_SPEC as S } from "./_atlas/styles/nautical-chart/spec.js";
import { createTackPlan } from "./_atlas/styles/nautical-chart/tack-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys, cameraBasis } from "./_atlas/kit/framing.js";

export const ID = "172-nautical-chart";
export const STYLE = "nautical-chart";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Sailing into the wind";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "line", t: 0, dur: 3, label: "Harbour to island: upwind" },
  { id: "nogo", t: 3, dur: 3, label: "A sail cannot point there" },
  { id: "tack", t: 6, dur: 3, label: "So zigzag: tack and tack" },
  { id: "dividers", t: 9, dur: 3, label: "Dividers step the distance" },
  { id: "arrive", t: 12, dur: 3, label: "The crooked way gets there" },
];
// each label rolls in starting AT its beat (never ahead of its picture): fully in 0.22 s later
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan
export const PLAN = createTackPlan();
// Picture (Chrome) and sound (Node) both read the tack / step / bell times: record their fingerprint and fail loudly in
// either environment if they ever disagree (NAUTICAL_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "f19689ac";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__nauticalHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.NAUTICAL_RECORD) {
  throw new Error(`172-nautical-chart: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
if (PLAN.checks.dividerClearance.min < 0.012 || PLAN.checks.shipLand.min < 0.002) {
  throw new Error(`172-nautical-chart: clearance check failed ${JSON.stringify(PLAN.checks)}`);
}

// ---------------------------------------------------------------- camera: overview, low chase after the ship, rising wide
const fov = S.camera.fov;
const orbit = (tg, az, el, d) => [tg[0] + d * Math.sin(az) * Math.cos(el), tg[1] + d * Math.sin(el), tg[2] + d * Math.cos(az) * Math.cos(el)];
/** the ship's position smoothed over +-0.45 s (the chase target must not jerk at the tacks) */
const shipSmooth = (t) => {
  let x = 0, z = 0, n = 0;
  for (let k = -6; k <= 6; k++) { const p = PLAN.shipPose(t + k * 0.075); const w = 1 - Math.abs(k) / 7; x += p.x * w; z += p.z * w; n += w; }
  return [x / n, z / n];
};
const chase = (t, az, el, d, dx = 0.03, dz = 0.0) => { const [x, z] = shipSmooth(t); return [t, x + dx, z + dz, az, el, d, 0.018]; };
// control shots: [t, target x, target z, azimuth, elevation, distance, target height]; a Catmull-Rom through them is
// sampled every 0.1 s (linear between samples): one continuous move.
const SHOTS = [
  [0.0, -0.03, 0.08, -0.12, 0.95, 1.42, 0.0],
  [1.4, -0.05, 0.08, -0.14, 0.94, 1.37, 0.0],
  [2.45, -0.1, 0.08, -0.18, 0.92, 1.3, 0.0],
  [3.6, -0.43, 0.07, -0.38, 0.72, 0.6, 0.015],
  [5.7, -0.42, 0.07, -0.41, 0.7, 0.58, 0.015],
  chase(6.4, -0.48, 0.62, 0.54),
  chase(7.1, -0.5, 0.6, 0.52),
  chase(7.8, -0.5, 0.6, 0.52),
  chase(8.45, -0.48, 0.62, 0.55),
  [9.2, 0.08, 0.06, -0.3, 0.78, 0.86, 0.02],
  [10.3, -0.03, 0.07, -0.22, 0.8, 0.88, 0.02],
  [11.5, -0.13, 0.07, -0.16, 0.84, 1.06, 0.01],
  [12.3, -0.08, 0.07, -0.1, 0.88, 1.16, 0.01],
  [14.2, 0.05, 0.075, 0.0, 0.98, 1.58, 0.0],
  [15.0, 0.05, 0.075, 0.0, 0.98, 1.58, 0.0],
];
function shotAt(t) {
  const K = SHOTS, n = K.length;
  if (t <= K[0][0]) return K[0].slice(1);
  if (t >= K[n - 1][0]) return K[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t >= K[i + 1][0]) i++;
  const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(n - 1, i + 2)];
  const u = (t - p1[0]) / (p2[0] - p1[0]), u2 = u * u, u3 = u2 * u;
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

// ---------------------------------------------------------------- checks (Node only): framing + "the chart fills the frame"
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 1000, S.caption.h + 8);
const W2 = { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 };
const shipPts = (t) => {
  const p = PLAN.shipPose(t), L = S.ship.len / 2, B = S.ship.beam / 2;
  return [[-L, 0, -B], [-L, 0, B], [L, 0, 0], [-0.008, 0.088, 0], [0.022, 0.076, 0]].map((l) => PLAN.shipToWorld(p, l));
};
export const FRAMING = typeof globalThis.window === "undefined" ? framingReport(
  (t) => {
    const R = [];
    if (t <= 2.45) { const pn = PLAN.pencil(t); R.push({ id: "pencil", pts: [[pn.x, 0.002, pn.z]], required: true }); }
    if (t >= 3 && t <= 12.9) R.push({ id: "ship", pts: shipPts(t), required: true });
    if (t >= 0.2 && t <= 2.45) R.push({ id: "harbour+island", pts: [[PLAN.H[0], 0.002, PLAN.z0], [PLAN.I[0], 0.002, PLAN.z0]], required: true, keepOut: false });
    if (t >= 3.4 && t <= 5.9) { const w = PLAN.wedge(t), r = S.wedge.r; R.push({ id: "wedge", pts: [[w.x, 0.002, w.z], [w.x + r * 0.7, 0.002, w.z - r * 0.7], [w.x + r * 0.7, 0.002, w.z + r * 0.7], [w.x + r, 0.002, w.z]], required: true, keepOut: false }); }
    if (t >= 9.32 && t <= 12) { const dv = PLAN.dividers(t), q = PLAN.dividerPoints(dv); R.push({ id: "dividers", pts: [q.pivot, q.free, q.knob], required: true }); }
    if (t >= 13.8) R.push({ id: "course", pts: [[PLAN.H[0] - 0.03, 0.002, PLAN.z0], [PLAN.I[0] + 0.3, 0.002, PLAN.z0], ...PLAN.corners.map((c) => [c[0], 0.002, c[1]])], required: true, keepOut: false });
    return R;
  },
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: W2, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
) : null;
/** fraction of the frame (33 x 19 rays, edges included) that lands on the chart */
export function paperCoverage(t) {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const B = cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  let hit = 0, n = 0;
  for (let j = 0; j <= 18; j++) for (let i = 0; i <= 32; i++) {
    const u = (i / 32) * 2 - 1, v = (j / 18) * 2 - 1;
    const d = [0, 1, 2].map((k) => -B.back[k] + B.right[k] * u * th * asp + B.up[k] * v * th);
    n++;
    if (d[1] >= 0) continue;
    const s = (0.002 - cam.pos[1]) / d[1], x = cam.pos[0] + d[0] * s, z = cam.pos[2] + d[2] * s;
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
const VOICES = {
  flutter: (e) => [{ type: "rustle", dur: e.dur, density: 0.5, pitch: 1.5, gain: 0.1 }],
  pencil: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.75, pitch: 0.85, gain: 0.34 }],
  lift: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 1.3, gain: 0.08 }],
  go: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur, q: 1.2, pitch: 0.7, gain: 0.14 },
    { type: "clack", pitch: 0.4, gain: SND.creak.gain },
  ],
  fan: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur, q: 1.6, pitch: 1.15, gain: 0.13 },
    { type: "tick", pitch: 0.9, gain: 0.22, offset: e.dur * 0.7 },
  ],
  flap: (e) => [{ type: "paper", dur: 0.13, density: 0.55, pitch: 1.15 + 0.08 * (e.n % 3), gain: 0.24 }],
  fill: () => [
    { type: "paper", dur: 0.3, fold: true, pitch: 0.9, gain: SND.snap.gain * 0.8 },
    { type: "whoosh", dir: "in", dur: 0.4, pitch: 0.9, gain: 0.12 },
  ],
  tack: (e) => [
    { type: "whoosh", dir: "in", dur: 0.38, q: 1.4, pitch: 1.0, gain: 0.12, offset: -0.3 },
    { type: "paper", dur: 0.3, fold: true, pitch: 1.0 + 0.05 * e.i, gain: SND.snap.gain },
    { type: "thud", dur: 0.22, pitch: 1.7, gain: 0.32 },
    { type: "clack", pitch: 0.45, gain: SND.creak.gain * 1.2, offset: 0.06 },
  ],
  creak: (e) => [
    { type: "clack", pitch: 0.32 + 0.05 * e.k, gain: SND.creak.gain },
    { type: "tick", pitch: 0.45, gain: SND.creak.gain * 0.6, offset: 0.05 },
  ],
  dropIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, q: 1.6, pitch: 1.6, gain: 0.1 }],
  swing: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, q: 2, pitch: 2.0, gain: 0.05 }],
  tap: () => [
    { type: "tick", pitch: 1.9, gain: SND.tap.gain },
    { type: "marimba", hz: 1760, decay: 0.05, mallet: 0.9, dur: 0.22, gain: SND.tap.gain * 0.45 },
  ],
  arrive: () => [{ type: "thud", dur: 0.4, pitch: 0.8, gain: 0.22 }],
  bell: (e) => [
    { type: "marimba", hz: 1046.5, decay: 0.9, mallet: 0.25, dur: 2.0, gain: SND.bell.gain * (e.i ? 0.85 : 1) },
    { type: "chime", dur: 1.6, notes: 3, pitch: 1.0, gain: SND.bell.gain * 0.35 },
  ],
  rise: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, q: 1, pitch: 0.6, gain: 0.18 }],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 12, 16], dur: DURATION, attack: 0.8, release: 1.6, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  { t: 0, type: "rustle", dur: DURATION, density: 0.9, pitch: 0.5, gain: SND.sea.gain, seed: 5 }, // sea wash
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 211, pan: (e) => (e.kind === "tap" ? -0.2 : 0) }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  tacks: PLAN.cfg.timing.tacks,
  dividerSteps: PLAN.divider.N,
  checks: PLAN.checks,
  framing: FRAMING ? { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans } : null,
  coverage: COVERAGE,
  mechanism: "tack-plan.js: legs at exactly +-45 degrees inside a corridor of half-width w = line / (2 x tacks); tack points are exact intersections; corners filleted; s(t) = cubic Hermite through table times; heel = -H sin(2 yaw), boom = -B tanh(yaw / w); dividers: half turns about the planted point, sides from a table, clearance checked.",
};
