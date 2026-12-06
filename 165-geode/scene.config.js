// scene.config.js — 165-geode: "Plain outside, stars inside" (style "geode").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (facets.js) gives picture and sound: chisel taps, the strike, the crack run,
// the opening, the light passes (sparkle chimes), the drips landing.
// World: the stone's centre sits at STONE = [0, SEAT R, 0]; stone-local = world - STONE (the stone has stopped turning
// before anything here needs world positions).
import { STYLE_SPEC as S } from "./_atlas/styles/geode/spec.js";
import {
  R, SEAT, CHISEL, CRACK, OPEN, DRIPS, DRIP_FALL, SPARKS, cavR, shellR, seamPoint, chiselAt, crackAt, halfPose, poseApply,
  glowAt, lightAt, turnAt, fingerprint, EASE,
} from "./_atlas/styles/geode/facets.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect, screenExtent, sampleCameraKeys } from "./_atlas/kit/framing.js";

export const ID = "165-geode";
export const STYLE = "geode";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 165: times + labels verbatim)
export const BEATS = [
  { id: "outside", t: 0, dur: 3, label: "Outside: a dull grey stone" },
  { id: "crack", t: 3, dur: 3, label: "One tap, and a crack runs" },
  { id: "open", t: 6, dur: 3, label: "It opens: a crystal hollow" },
  { id: "drips", t: 9, dur: 3, label: "Each point grew by drips" },
  { id: "hero", t: 12, dur: 3, label: "Dull outside, stars within" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`165: label too long: ${b.label}`);
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

export const PLAN_HASH = fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__geodeHash = PLAN_HASH;
export const STONE = [0, SEAT * R, 0];
export const WOW_T = 7.0; // the halves mid-swing: the hollow turning to the camera

// ---------------------------------------------------------------- per-frame state (pure f(t))
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const CH_AXIS = nrm([0.7, 1, 0.3]);
const seam = seamPoint(CHISEL.beta);
const CH_EDGE = [0, -Math.sin(CHISEL.beta), Math.cos(CHISEL.beta)];
export function chiselState(t) {
  const c = chiselAt(t);
  const tip = add(add(STONE, seam.p), CH_AXIS.map((x) => x * c.lift));
  return { tip, axis: CH_AXIS, edge: CH_EDGE, visible: c.visible };
}
export const LIGHT_ON = [6.0, 6.7];
export function stoneState(t) {
  const l = lightAt(t);
  const u = Math.min(1, Math.max(0, (t - LIGHT_ON[0]) / (LIGHT_ON[1] - LIGHT_ON[0])));
  return {
    t, seat: STONE[1], turn: turnAt(t),
    poses: [halfPose(-1, t), halfPose(1, t)],
    crack: crackAt(t),
    glow: glowAt(t),
    light: add(STONE, l),
    lightI: S.light.glint * u * u * (3 - 2 * u),
  };
}
/** world point of a stone-local point carried by half `side` at time t */
export const halfWorld = (side, t, p) => add(STONE, poseApply(halfPose(side, t), p));

// drips: from the hollow's upper wall of the RIGHT half (held pose in beat 4), falling straight down
const dripStart = (d) => {
  const dir = nrm([0.45 + 0.3 * d.u, 0.55, d.v - 0.62]);
  const rc = cavR(Math.atan2(dir[2], dir[1])) * 0.9;
  return halfWorld(1, 9.0, dir.map((x) => x * rc));
};
export const DRIP_PTS = DRIPS.map(dripStart);
const DROP = R * 0.36;
export function dripsAt(t) {
  return DRIPS.map((d, i) => {
    const p0 = DRIP_PTS[i];
    const grow = 0.35; // a bead swells, lets go, falls
    const tau = t - d.t;
    if (tau < -grow || tau > DRIP_FALL + 0.08) return { on: false };
    if (tau < 0) { const k = 1 + tau / grow; return { on: true, p: [p0[0], p0[1] - 0.002 * k, p0[2]], sx: 0.4 + 0.6 * k, sy: 0.4 + 0.9 * k }; }
    const u = Math.min(1, tau / DRIP_FALL);
    if (tau > DRIP_FALL) { const k = 1 - (tau - DRIP_FALL) / 0.08; return { on: true, p: [p0[0], p0[1] - DROP, p0[2]], sx: 1.5 * k + 0.1, sy: 0.35 * k + 0.05 }; }
    return { on: true, p: [p0[0], p0[1] - DROP * u * u, p0[2]], sx: 0.85, sy: 1.35 };
  });
}

// ---------------------------------------------------------------- camera
const fov = S.camera.fov, ASP = 16 / 9;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const shot = (target, az, el, d) => ({ pos: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)].map(r5), target: target.map(r5), fov });
// subject points of both halves at time t: face rims + shell crowns
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2));
function halvesPts(t) {
  const out = [];
  for (const side of [-1, 1]) {
    ring(48, (b) => { const d = [0, Math.cos(b), Math.sin(b)]; const r = shellR(...d); return [0, d[1] * r, d[2] * r]; }).forEach((p) => out.push(halfWorld(side, t, p)));
    ring(24, (b) => { const d = nrm([side * 0.6, Math.cos(b) * 0.8, Math.sin(b) * 0.8]); const r = shellR(...d); return d.map((x) => x * r); }).forEach((p) => out.push(halfWorld(side, t, p)));
  }
  return out;
}
// the caption plate rect (NDC), kept clear of the key detail
const C = S.caption;
export const CAPTION_RECT = pxRect(C.cx - C.w / 2 - 6, C.y - 6, C.w + 12, C.h + 12);
const WIN = { x0: -0.97, x1: 0.97, y0: CAPTION_RECT.y1 + 0.03, y1: 0.95 };
const fitH = (t, o) => { const s = fitShot(halvesPts(t), { fov, ...o }); return { pos: s.pos.map(r5), target: s.target.map(r5), fov }; };

const B1a = shot([0.004, 0.104, 0.0], 0.62, 0.36, 0.6);
const B1b = shot([0.0, 0.108, 0.0], 0.3, 0.34, 0.5);
const B2a = shot([0.0, 0.112, 0.012], 0.12, 0.3, 0.42);
const B2b = shot([0.0, 0.11, 0.012], -0.1, 0.3, 0.4);
const B3a = fitH(7.9, { azimuth: 0, elevation: 0.32, fill: 0.92, window: WIN });
const B3b = fitH(7.9, { azimuth: 0.03, elevation: 0.33, fill: 0.96, window: WIN });
// beat 4: macro into the right half's hollow
const cavC = halfWorld(1, 9.0, [R * 0.22, R * 0.04, 0]);
const B4a = { pos: add(cavC, [-R * 0.8, R * 0.78, R * 1.4]).map(r5), target: add(cavC, [R * 0.1, -R * 0.08, -R * 0.15]).map(r5), fov };
const B4b = { pos: add(cavC, [-R * 0.58, R * 0.62, R * 1.08]).map(r5), target: add(cavC, [R * 0.12, -R * 0.1, -R * 0.15]).map(r5), fov };
const B5a = fitH(13.0, { azimuth: -0.04, elevation: 0.5, fill: 0.97, window: WIN });
const B5b = fitH(13.0, { azimuth: 0.0, elevation: 0.47, fill: 1.0, window: WIN });
export const SHOTS = { B1a, B1b, B2a, B2b, B3a, B3b, B4a, B4b, B5a, B5b };
export const CAMERA = [
  { t: 0, ...B1a },
  { t: 2.9, ...B1b, ease: "inOutSine" },
  { t: 3.6, ...B2a, ease: "inOutCubic" },
  { t: 5.75, ...B2b, ease: "inOutSine" },
  { t: 7.6, ...B3a, ease: "inOutCubic" },
  { t: 9.0, ...B3b, ease: "inOutSine" },
  { t: 9.9, ...B4a, ease: "inOutCubic" },
  { t: 11.0, ...B4b, ease: "inOutSine" },
  { t: 12.2, ...B5a, ease: "inOutCubic" },
  { t: DURATION, ...B5b, ease: "inOutSine" },
];
export const MOVES = [[2.9, 3.6], [5.75, 7.6], [9.0, 9.9], [11.0, 12.2]];

// ---------------------------------------------------------------- framing gate: key detail inside, never under the caption
const crackPts = (t) => { const c = crackAt(t); return [-1, 1].map((s) => add(STONE, seamPoint(CRACK.beta0 + s * Math.min(c.spread, 1.2)).p)); };
export const FRAMING = framingReport((t) => {
  const out = [];
  if (t >= 3.0 && t <= 5.75) out.push({ id: "crack", pts: crackPts(t), required: true });
  if (t >= 7.6 && t <= 9.0) out.push({ id: "halves3", pts: halvesPts(t), required: true });
  if (t >= 12.2) out.push({ id: "hero", pts: halvesPts(t), required: true });
  return out;
}, CAMERA, { duration: DURATION, fov, safe: 0.99, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.GEODE_NOGATE) throw new Error(`165-geode framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan
const SND = S.sound;
const VOICES = {
  turn: () => [{ type: "rumble", dur: 1.4, pitch: 1.6, gain: 0.2 }],
  arrive: () => [{ type: "clack", dur: 0.1, pitch: 1.4, gain: 0.32 }],
  tap: () => [{ type: "clack", dur: 0.1, pitch: 1.2, gain: 0.42 }, { type: "tick", dur: 0.03, gain: 0.25 }],
  strike: () => [
    { type: "impact", dur: 0.5, gain: 0.8 },
    { type: "clack", dur: 0.12, pitch: 0.9, gain: 0.55 },
    { type: "rumble", dur: 1.7, gain: 0.4, offset: 0.03 },
  ],
  run: (e) => [{ type: "paper", dur: e.dur, density: 0.95, gain: 0.42 }, { type: "rustle", dur: 0.6, density: 0.5, gain: 0.18, offset: 0.05 }],
  rise: (e) => [{ type: "riser", dur: e.dur, pitch: 1.2, gain: 0.2 }],
  open: () => [
    { type: "thud", dur: 0.45, pitch: 0.8, gain: 0.42 },
    { type: "whoosh", dir: "out", dur: 0.9, pitch: 0.7, gain: 0.26 },
    { type: "chime", dur: 2.0, notes: 7, pitch: 1.0, gain: 0.38, offset: 0.3 },
  ],
  spark: (e) => [{ type: "chime", dur: 0.9, notes: 3, pitch: 1.6 + 0.1 * (e.k % 3), gain: 0.16 }],
  drip: () => [{ type: "marimba", hz: 1318.5, decay: 0.12, gain: 0.26 }, { type: "bubble", dur: 0.1, pitch: 1.3, gain: 0.3 }],
  hero: () => [{ type: "chime", dur: 1.8, notes: 6, pitch: 0.9, gain: 0.34 }, { type: "marimba", hz: 220, decay: 0.8, notes: [0, 7, 12], step: 0.1, gain: 0.3 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.move.gain }],
};
export const EVENTS = [
  { kind: "turn", t: 0.05 },
  { kind: "arrive", t: CHISEL.arrive[1] },
  ...CHISEL.taps.map((t) => ({ kind: "tap", t })),
  { kind: "strike", t: CHISEL.big },
  { kind: "run", t: CRACK.t0 + 0.02, dur: CRACK.t1 - CRACK.t0 },
  { kind: "rise", t: CRACK.glow[0] - 0.9, dur: OPEN.t0 - (CRACK.glow[0] - 0.9) },
  { kind: "open", t: OPEN.t0 },
  ...SPARKS.map((t, k) => ({ kind: "spark", t, k })),
  ...DRIPS.map((d) => ({ kind: "drip", t: d.t + DRIP_FALL })),
  { kind: "hero", t: 12.25 },
  ...MOVES.map(([a, b]) => ({ kind: "move", t: a, dur: b - a })),
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 165, pan: (e) => (e.kind === "spark" ? ((e.k % 3) - 1) * 0.3 : 0) }),
];
export const DUCK = [];

// ---------------------------------------------------------------- notes (export-spec)
const extentAt = (t) => {
  const cam = sampleCameraKeys(CAMERA, t, { fov });
  const e = screenExtent(cam, t < 6 ? ring(32, (b) => add(STONE, [Math.cos(b) * R, Math.sin(b) * R, 0])) : halvesPts(t), { aspect: ASP });
  return { t, x: e.x.map((v) => +v.toFixed(2)), y: e.y.map((v) => +v.toFixed(2)) };
};
export const NOTES = {
  mechanism: "facets.js: a seeded knobbly shell (fbm of direction), a cavity whose radius depends only on the seam angle (so hollow wall and cut-face edge fit exactly), seeded crystal points on the cavity wall (300 big + 560 druzy per half, inward-leaning, never through the cut plane), a planned crack spreading both ways from the chisel point, a planned two-stage opening, and facet glints pow(reflect(-L,n).V, sharp) from a light on a closed-form path.",
  planHash: PLAN_HASH,
  wowT: WOW_T,
  framing: FRAMING.ok ? "ok (crack / halves inside the frame, never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  extent: [1, 4, 8, 10.5, 14].map(extentAt),
  ease: Object.keys(EASE),
};
