// scene.config.js — 173-strip-map: "Straighten the road" (style "strip-map").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (strip-plan.js) gives picture and sound: the car run, the far field dropping away,
// the pull (stretch tone follows the warp), the thud when the road is straight, one marimba note per landmark hop.
import { STYLE_SPEC as S } from "./_atlas/styles/strip-map/spec.js";
import {
  ROAD, D, RECT, LANDMARKS, T, STRAIGHT_T, lineAt, pointAt, outline, warpE, lift, carS, flippedCount, fingerprint,
} from "./_atlas/styles/strip-map/strip-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect, screenExtent, sampleCameraKeys, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "173-strip-map";
export const STYLE = "strip-map";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 173: times + labels verbatim)
export const BEATS = [
  { id: "map", t: 0, dur: 3, label: "A winding road on a map" },
  { id: "pull", t: 3, dur: 3, label: "Pull it straight" },
  { id: "bend", t: 6, dur: 3, label: "The land bends instead" },
  { id: "order", t: 9, dur: 3, label: "Landmarks line up in order" },
  { id: "list", t: 12, dur: 3, label: "One road, read like a list" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`173: label too long: ${b.label}`);
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

export const PLAN_HASH = fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__stripHash = PLAN_HASH;
export const WOW_T = 6.6; // mid-warp (e ≈ 0.55): the countryside swinging as the road straightens
const L = ROAD.L;

// ---------------------------------------------------------------- subject points (world, metres)
const TOP = 0.82; // tallest landmark top
const lineFor = (t) => lineAt(warpE(t));
function bandPts(t, every = 12) {
  const y = 0.1 + lift(t);
  return outline(lineFor(t), every).map(([x, z]) => [x, y, z]);
}
function roadPts(t, a = 0, b = L) {
  const line = lineFor(t), out = [];
  for (let k = 0; k <= 24; k++) { const [x, z] = pointAt(line, a + ((b - a) * k) / 24, 0); out.push([x, 0.1 + lift(t), z]); }
  return out;
}
function markPts(t, ids = null) {
  const line = lineFor(t), out = [];
  LANDMARKS.forEach((m, k) => {
    if (ids && !ids.includes(k)) return;
    const [x, z] = pointAt(line, m.s, m.d);
    out.push([x, 0.06, z], [x, TOP, z], [x - 0.14, 0.4, z], [x + 0.14, 0.4, z]);
  });
  return out;
}
const rectPts = () => [[RECT.x0, 0.08, RECT.z0], [RECT.x1, 0.08, RECT.z0], [RECT.x0, 0.08, RECT.z1], [RECT.x1, 0.08, RECT.z1]];

// ---------------------------------------------------------------- the ghost (beat 5): a small pale copy of the S map
const EL5 = 0.66;
export const GHOST = { pos: [0, 0.98, -1.95], tilt: -EL5 + 0.06, width: 2.6 };
function ghostPts() {
  const w = GHOST.width, h = (w * RECT.h) / RECT.w, c = Math.cos(GHOST.tilt), s = Math.sin(GHOST.tilt);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]].map(([x, y]) => [GHOST.pos[0] + x, GHOST.pos[1] + y * c, GHOST.pos[2] + y * s]);
}

// ---------------------------------------------------------------- camera (fitted shots; one move per beat)
const fov = S.camera.fov, ASP = 16 / 9;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const C = S.caption;
export const CAPTION_RECT = pxRect(C.cx - C.w / 2 - 6, C.y - 6, C.w + 12, C.h + 12);
const WIN = { x0: -0.97, x1: 0.97, y0: CAPTION_RECT.y1 + 0.03, y1: 0.96 };
const fit = (pts, o) => { const s = fitShot(pts, { fov, aspect: ASP, window: WIN, ...o }); return { pos: s.pos.map(r5), target: s.target.map(r5), fov }; };
const B1a = fit([...roadPts(0), ...markPts(0)], { azimuth: -0.34, elevation: 0.9, fill: 0.9, align: [0, 0.06] });
const B1b = fit([...roadPts(3), ...markPts(3)], { azimuth: -0.16, elevation: 0.95, fill: 0.92, align: [0, 0.06] });
const B2 = fit([...bandPts(5.9), ...markPts(5.9)], { azimuth: -0.08, elevation: 0.98, fill: 0.97, align: [0, 0.08] });
const B3 = fit([...roadPts(8.6, 0.12 * L, 0.88 * L), ...markPts(8.6)], { azimuth: -0.14, elevation: 0.9, fill: 1.0, align: [0, 0.0] });
// beat 4: slide along the straight ribbon with the car (target tracks the landmark being passed)
const slide = (k) => {
  const m = LANDMARKS[k], x = m.s - L / 2;
  const tg = [x + 0.2, 0.24, -0.1];
  return { pos: [tg[0] - 1.45, tg[1] + 2.0, tg[2] + 2.65].map(r5), target: tg.map(r5), fov };
};
const B4 = [0, 1, 2, 3, 4].map(slide);
const carPt = (t) => { const [x, z] = pointAt(lineFor(t), carS(t), 0.06); return [[x - 0.13, 0.1, z], [x + 0.13, 0.12, z]]; };
const B5 = fit([...roadPts(14, 0.1 * L, 0.9 * L), ...markPts(14), ...ghostPts(), ...carPt(14)], { azimuth: 0, elevation: EL5, fill: 1.0, align: [0, 0.0] });
export const SHOTS = { B1a, B1b, B2, B3, B4, B5 };
export const CAMERA = [
  { t: 0, ...B1a },
  { t: 3.0, ...B1b, ease: "inOutSine", path: "arc" },
  { t: 5.9, ...B2, ease: "inOutSine" },
  { t: 8.6, ...B3, ease: "inOutSine" },
  { t: 9.45, ...B4[0], ease: "inOutCubic" },
  { t: 9.95, ...B4[1], ease: "linear" },
  { t: 10.45, ...B4[2], ease: "linear" },
  { t: 10.95, ...B4[3], ease: "linear" },
  { t: 11.45, ...B4[4], ease: "linear" },
  { t: 12.9, ...B5, ease: "inOutSine" },
];
export const MOVES = [[0, 3.0], [3.0, 5.9], [5.9, 8.6], [8.6, 11.45], [11.45, 12.9]];

// ---------------------------------------------------------------- framing gate
export const FRAMING = framingReport((t) => {
  const out = [];
  if (t <= 6) out.push({ id: "landmarks", pts: markPts(t), required: true });
  if (t >= 3 && t <= 7.0) out.push({ id: "roadEnds", pts: roadPts(t, 0.02 * L, 0.98 * L).filter((_, k) => k === 0 || k === 24), required: true });
  T.hops.forEach((h, k) => { if (t >= h - 0.2 && t <= h + 0.3) out.push({ id: `hop${k}`, pts: markPts(t, [k]), required: true }); });
  if (t >= 12.9) out.push({ id: "list", pts: [...markPts(t), ...ghostPts()], required: true });
  return out;
}, CAMERA, { duration: DURATION, fov, safe: 0.985, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.STRIP_NOGATE) throw new Error(`173-strip-map framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan
const SND = S.sound;
const NOTES5 = [523.25, 587.33, 659.25, 783.99, 880.0]; // C D E G A: one per landmark, in road order
const VOICES = {
  drive: (e) => [{ type: "whir", dur: e.dur, hz: e.hz, hz2: e.hz2, gain: 0.07 }],
  clamp: () => [{ type: "clack", dur: 0.12, pitch: 0.8, gain: 0.4 }, { type: "clack", dur: 0.12, pitch: 0.95, gain: 0.32, offset: 0.06 }],
  drop: () => [{ type: "whoosh", dir: "out", dur: 0.8, pitch: 0.6, gain: 0.2 }, { type: "paper", dur: 0.5, density: 0.4, gain: 0.14, offset: 0.1 }],
  stretch: (e) => [{ type: "servo", dur: e.dur, hz: e.hz, hz2: e.hz2, grit: 0.25, gain: e.g }],
  rise: (e) => [{ type: "riser", dur: e.dur, pitch: 0.8, gain: 0.16 }],
  straight: () => [
    { type: "thud", dur: 0.5, pitch: 0.75, gain: 0.7 },
    { type: "pluck", hz: 98, decay: 0.9, dur: 1.0, bright: 0.35, gain: 0.5 },
  ],
  hop: (e) => [{ type: "marimba", hz: NOTES5[e.k], decay: 0.3, gain: 0.42 }, { type: "tick", dur: 0.03, gain: 0.12 }],
  ghost: () => [{ type: "chime", dur: 1.6, notes: 5, pitch: 1.1, gain: 0.22 }],
  list: () => [{ type: "marimba", hz: 261.63, decay: 0.7, notes: [0, 4, 7, 12], step: 0.11, gain: 0.3 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.move.gain }],
};
const [wa, wb] = T.warp;
const wMid = 6.0;
export const EVENTS = [
  { kind: "drive", t: 0.0, dur: T.car1[1], hz: 80, hz2: 120 },
  { kind: "drop", t: T.farFade[0] },
  { kind: "clamp", t: T.clamps[1] - 0.04 },
  { kind: "stretch", t: wa, dur: wMid - wa, hz: 55, hz2: 85, g: 0.14 },
  { kind: "stretch", t: wMid, dur: wb - wMid, hz: 85, hz2: 230, g: 0.2 },
  { kind: "rise", t: wb - 1.6, dur: 1.6 },
  { kind: "straight", t: STRAIGHT_T },
  { kind: "drive", t: 9.0, dur: T.carEnd[0] - 9.0, hz: 100, hz2: 170 },
  ...T.hops.map((t, k) => ({ kind: "hop", t, k })),
  { kind: "ghost", t: T.ghost[0] },
  { kind: "list", t: 13.15 },
  ...MOVES.filter(([a, b]) => b - a < 2.0).map(([a, b]) => ({ kind: "move", t: a, dur: b - a })),
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 173, pan: (e) => (e.kind === "hop" ? (e.k - 2) * 0.25 : 0) }),
];
export const DUCK = [];

// ---------------------------------------------------------------- notes (export-spec)
const extentAt = (t) => {
  const cam = sampleCameraKeys(CAMERA, t, { fov });
  const e = screenExtent(cam, bandPts(t), { aspect: ASP });
  return { t, x: e.x.map((v) => +v.toFixed(2)), y: e.y.map((v) => +v.toFixed(2)) };
};
const FLIPS = flippedCount();
export const NOTES = {
  mechanism: "strip-plan.js: the road is an S given by its curvature (two constant-curvature bowls with smooth ramps). The rubber band around it is an (s, d) grid (arc length, signed offset, |d| <= D = 0.86/k_max); its original position is P(s) + d·N(s). Warp e scales every heading by (1 - e) and re-integrates the centreline from the fixed midpoint, so e = 1 is exactly (s - L/2, d). Heights are kept. The far field outside the band fades and sinks before the pull.",
  planHash: PLAN_HASH,
  D, rect: RECT,
  flippedTriangles: FLIPS,
  wowT: WOW_T,
  framing: FRAMING.ok ? "ok (landmarks, road ends and the final list inside the frame, never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  extent: [1, 4, 6.15, 6.6, 8.6, 10.2, 14].map(extentAt),
};
export const _debug = { projectPoint, ghostPts, markPts, bandPts };
