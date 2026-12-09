// scene.config.js — 196-pop-halftone: "Dots make the picture" (style "pop-halftone").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: an acetate slide per film, a pop + pin click + marimba note
// when it lands, a bell ring when the black film locks the picture, whooshes for the push-in and pull-back and a
// brassy final stab.
import { STYLE_SPEC as S } from "./_atlas/styles/pop-halftone/spec.js";
import { createPlan, buildArt, FILMS } from "./_atlas/styles/pop-halftone/dot-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "196-pop-halftone";
export const STYLE = "pop-halftone";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 196: times + labels, word for word)
export const BEATS = [
  { id: "yellow", t: 0, dur: 3, label: "One sheet of yellow dots" },
  { id: "redblue", t: 3, dur: 3, label: "Add red, then blue" },
  { id: "black", t: 6, dur: 3, label: "Black lines lock it in" },
  { id: "close", t: 9, dur: 3, label: "Up close: only dots" },
  { id: "whole", t: 12, dur: 3, label: "Dots make the picture" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`196: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the art and the plan (dot-plan.js)
export const ART = buildArt({ seed: 196 });
const SHT = S.sheet;
export const PLAN = createPlan({
  reg: { base: SHT.base, gap: SHT.gap },
  pre: 0.045,                 // the drop starts 4.5 cm above register
  arc: 0.018, flutter: 2.2,   // slide: lift (m) and flutter (deg)
  hop: { h: 0.0016, dur: 0.14 },
  bob: { a: 0.006, T: 2.6, rollA: 0.9, rollT: 3.1 },
  films: [
    // yellow: already sliding in at t = 0, lands at 0.78 s
    { slide: [-0.55, 0.3], land: 0.78, hover: { x: 0.12, y: 0.07, z: 0.05, yaw: -10, pitch: 4, roll: 3 } },
    // the others wait fanned behind and above the table, tilted toward the camera; black highest, mostly out of frame
    { slide: [2.75, 3.6], land: 3.95, hover: { x: -0.1, y: 0.16, z: -0.4, yaw: -9, pitch: 30, roll: 3 } },
    { slide: [4.25, 5.1], land: 5.45, hover: { x: 0.08, y: 0.22, z: -0.47, yaw: 6, pitch: 34, roll: -2 } },
    { slide: [5.6, 6.55], land: 6.92, hover: { x: 0.36, y: 0.34, z: -0.6, yaw: 22, pitch: 40, roll: -4 } },
  ],
  kick: { a: 0.0014, f: 13, tau: 0.08, dur: 0.35 },
  rings: [
    { id: 1, t0: 7.05, dur: 0.62, rate: 18 },
    { id: 2, t0: 7.95, dur: 0.62, rate: 18 },
    { id: 3, t0: 12.05, dur: 0.5, rate: 18 },
  ],
  moves: [
    { t0: 8.3, t1: 9.9, kind: "push" },
    { t0: 11.3, t1: 13.2, kind: "pull" },
  ],
  stab: 13.22,
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "a2c57552";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__dotHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`196-pop-halftone: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
// world: film (x, y) -> (x, h, -y); the panel centre sits at film (0, -0.01)
const PW = 0.3, PZ0 = -0.17, PZ1 = 0.19, top = 0.005;
const PANEL_BOX = { box: [[-PW, 0, PZ0], [PW, top, PZ1]] };
const filmBox = (i) => {
  const r = SHT.trims[i];
  return { box: [[r.dx - r.w / 2, 0, -r.dy - r.h / 2], [r.dx + r.w / 2, top, -r.dy + r.h / 2]] };
};
/** hover-film corners in world (the same pose maths as the style: YXZ Euler on a film lying in xz) */
const hoverCorners = (i) => {
  const H = PLAN.cfg.films[i].hover, r = SHT.trims[i], D = Math.PI / 180;
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(H.yaw * D), Math.sin(H.yaw * D), Math.cos(H.pitch * D), Math.sin(H.pitch * D), Math.cos(H.roll * D), Math.sin(H.roll * D)];
  const rot = ([x, y, z]) => {
    // R = Ry * Rx * Rz
    let a = [x * cz - y * sz, x * sz + y * cz, z];
    a = [a[0], a[1] * cx - a[2] * sx, a[1] * sx + a[2] * cx];
    return [a[0] * cy + a[2] * sy, a[1], -a[0] * sy + a[2] * cy];
  };
  const out = [];
  for (const sx_ of [-1, 1]) for (const sz_ of [-1, 1]) {
    const p = rot([r.dx + (sx_ * r.w) / 2, 0, -r.dy + (sz_ * r.h) / 2]);
    out.push([p[0] + H.x, p[1] + H.y, p[2] + H.z]);
  }
  return out;
};
const FAN = [filmBox(0), ...[1, 2, 3].map(hoverCorners)];
const WIN = { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 };
const S1 = fitShot(filmBox(0), { azimuth: -0.16, elevation: 0.78, fov, window: { x0: -0.99, x1: 0.99, y0: -0.99, y1: 0.36 }, fill: 1.0 });
// beat 1 pushes in on the yellow film (the dots get big enough to read), then beat 2 rises to see the films land
const S1b = fitShot({ box: [[-0.2, 0, -0.16], [0.3, top, 0.2]] }, { azimuth: -0.1, elevation: 0.86, fov, window: { x0: -0.99, x1: 0.99, y0: -0.99, y1: 0.7 }, fill: 1.0 });
const S2 = fitShot(filmBox(0), { azimuth: -0.08, elevation: 0.86, fov, window: { x0: -0.99, x1: 0.99, y0: -1.0, y1: 0.62 }, fill: 1.0 });
const S3 = fitShot(PANEL_BOX, { azimuth: 0.06, elevation: 0.98, fov, window: { x0: -0.985, x1: 0.985, y0: -0.99, y1: 0.99 }, fill: 1.0 });
// close-up on the right edge of the panel: burst + sky dots, the frame line, the registration mark, the film edges
const CLOSE = { box: [[0.215, 0, -0.065], [0.345, top, 0.02]] };
const S4 = fitShot(CLOSE, { azimuth: -0.42, elevation: 0.74, fov, window: { x0: -1, x1: 1, y0: -1, y1: 1 }, fill: 1.0 });
const S5 = fitShot(PANEL_BOX, { azimuth: -0.05, elevation: 1.2, fov, window: { x0: -0.975, x1: 0.975, y0: -1.0, y1: 1.0 }, fill: 1.0 });
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1, S1b, S2, S3, S4, S5 };
export const CAMERA = [
  { t: 0, ...key(S1) },
  { t: 2.7, ...key(S1b), ease: "inOutSine" },
  { t: 3.8, ...key(S2), ease: "inOutSine" },
  { t: 5.7, ...key(S2) },
  { t: 6.7, ...key(S3), ease: "inOutCubic" },
  { t: 8.3, ...key(S3) },
  { t: 9.9, ...key(S4), ease: "inOutCubic" },
  { t: 11.3, ...key(S4) },
  { t: 13.2, ...key(S5), ease: "inOutCubic" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing gate: key art never under the caption or badge
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 14, Cp.h + 14);
export const BADGE_RECT = pxRect(0, 0, 140, 110);
// art mm -> world on the registered stack
const art = (X, Y) => [X / 1000 - 0.3, 0.004, -(0.17 - Y / 1000)];
const artBox = (X0, Y0, X1, Y1) => {
  const a = art(X0, Y0), b = art(X1, Y1);
  return { box: [[Math.min(a[0], b[0]), 0.001, Math.min(a[2], b[2])], [Math.max(a[0], b[0]), 0.005, Math.max(a[2], b[2])]] };
};
const PHONE = artBox(262, 36, 548, 304);
const LETTERS = artBox(52, 44, 322, 162);
export const FRAMING = framingReport(
  [
    { id: "yellow-film", ...filmBox(0), from: 0, to: 0.2, required: true, keepOut: false },
    { id: "phone-b3", ...PHONE, from: 6.7, to: 8.3, required: true },
    { id: "letters-b3", ...LETTERS, from: 6.7, to: 8.3, required: true },
    { id: "phone-b5", ...PHONE, from: 13.2, to: DURATION, required: true },
    { id: "letters-b5", ...LETTERS, from: 13.2, to: DURATION, required: true },
  ],
  CAMERA,
  { duration: DURATION, fov, safe: 1.0, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }, { id: "badge", ...BADGE_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.DOT_NOGATE) {
  throw new Error(`196-pop-halftone framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const LAND_NOTE = [392.0, 493.88, 587.33, 783.99];   // G4 B4 D5 G5: one rising note per film
const STAB = [196.0, 246.94, 293.66, 392.0];          // G major, brassy (saw-like servo tones held flat)
const VOICES = {
  slide: (e) => [
    { type: "paper", dur: Math.max(0.3, e.dur), pitch: 1.35 + 0.08 * e.film, density: 0.55, gain: SND.slide.gain },
    { type: "whoosh", dir: "in", dur: Math.max(0.35, e.dur), pitch: 1.2 + 0.1 * e.film, q: 1.2, gain: SND.slide.gain * 0.45 },
  ],
  land: (e) => [
    { type: "pop", dur: 0.12, pitch: [0.85, 1.0, 1.15, 0.7][e.film], gain: SND.land.gain },
    { type: "clack", dur: 0.12, pitch: 1.6, gain: SND.land.gain * 0.35, offset: 0.012 },
    { type: "marimba", dur: 0.8, hz: LAND_NOTE[e.film], decay: 0.25, gain: SND.land.gain * 0.45 },
    ...(e.film === 3 ? [{ type: "thud", dur: 0.45, pitch: 1.1, gain: SND.land.gain * 0.9 }, { type: "sparkle", dur: 0.9, pitch: 1.0, notes: 7, gain: 0.08, offset: 0.05 }] : []),
  ],
  ring: (e) => [
    { type: "chime", dur: 0.32, pitch: e.bell ? 1.95 : 1.62, gain: SND.ring.gain * (0.75 + 0.25 * Math.sin((Math.PI * e.k) / Math.max(1, e.n - 1))) },
    ...(e.k % 2 === 0 ? [{ type: "tick", pitch: 2.2, gain: 0.025 }] : []),
  ],
  push: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.8, q: 1.0, gain: 0.14 }],
  pull: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.9, q: 1.0, gain: 0.14 }],
  stab: () => [
    ...STAB.map((hz, k) => ({ type: "servo", dur: 0.75, hz, hz2: hz, grit: 0.05, pitch: 1, gain: SND.stab.gain * (k === 3 ? 0.8 : 1), pan: (k - 1.5) * 0.2 })),
    { type: "thud", dur: 0.5, pitch: 0.9, gain: 0.26 },
    { type: "chime", dur: 1.4, pitch: 1.0, gain: 0.06, offset: 0.02 },
  ],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 196, pan: (e) => (e.film != null ? (e.film - 1.5) * 0.15 : e.kind === "ring" ? (e.bell ? 0.18 : -0.18) : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "dot-plan.js: original comic-panel art as vector shapes with a region tone table (four flat dot radii per film); films posed in closed form (hover bob, eased slide, falling drop onto the register pins, one hop); events from the same table drive SCORE.",
  planHash: PLAN_HASH_NOW,
  films: FILMS,
  lands: PLAN.films.map((f) => f.land),
  framing: FRAMING.ok ? "ok (key art never under the caption or the badge in beats 3 and 5)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  shots: SHOTS,
};
