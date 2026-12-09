// scene.config.js — 194-batik: "Wax first, then dye" (style "batik").
// Plain data + the style's pure planner (wax-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The beats set every window of the plan (pen, baths, second wax, melt bar, ripple);
// the picture and every sound cue read the same plan.
// World: the stretched cloth is centred at the origin, flat at y = S.cloth.y; cloth x = world x + W/2, cloth y = H/2 - world z
// (cloth y runs away from the camera). Indigo comes from the trough on the left, brown from the trough on the right.
import { STYLE_SPEC as S } from "./_atlas/styles/batik/spec.js";
import { createWaxPlan } from "./_atlas/styles/batik/wax-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "194-batik";
export const STYLE = "batik";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Wax first, then dye";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "wax", t: 0, dur: 3.0, label: "Hot wax draws the pattern" },
  { id: "dye", t: 3.0, dur: 3.0, label: "Dye floods the cloth" },
  { id: "again", t: 6.0, dur: 3.0, label: "Wax again, dye again" },
  { id: "lift", t: 9.0, dur: 3.0, label: "Lift the wax away" },
  { id: "done", t: 12.0, dur: 3.0, label: "Wax first, then dye" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
// caption roll for beat k runs [t - lead, t - lead + roll]: the new line is fully in 0.1 s after the beat starts
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t - S.caption.lead : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan (every window from the beats)
const W = S.cloth.W, H = S.cloth.H;
const PENT = [0, 2, 5, 7, 9, 12, 14]; // pentatonic steps (semitones) for the bells
export const PLAN_CFG = {
  cloth: S.cloth,
  motif: S.motif,
  dyeField: S.dyeField,
  crackle: S.crackle,
  pen: {
    drawSpeed: 0.5, hopSpeed: 0.7, hopBase: 0.05, hopLift: 0.01, lapseLeafDur: 0.16,
    fillSpeed: 0.5, fillHopSpeed: 0.9, fillHopBase: 0.04, fillSpread: 0.07,
    offPos: [W + 0.4, H + 0.35, 0.45],
  },
  waxProfile: S.waxLook.profile,
  rippleAmp: 0.05, rippleLen: 0.38, rippleSig: 0.32,
  times: {
    hero: [0.05, 1.58],
    lapse: [1.58, 2.62],
    penOut: [2.62, 2.98],
    dye1: { fill: [2.1, 2.45], climb: [2.3, 2.72], front: [2.72, 2.6] }, // front: [start at the rail, duration]
    penIn2: [5.5, 5.86],
    wax2: [5.86, 7.25],
    penOut2: [7.25, 7.65],
    dye2: { fill: [6.95, 7.3], climb: [7.12, 7.48], front: [7.48, 1.12] },
    bar: { in: [8.6, 8.98], sweep: [8.98, 11.35], out: [11.35, 11.78] },
    ripple: [12.9, 14.4],
    bells: [
      { t: B.wax.t + 0.04, note: PENT[0] },
      { t: B.dye.t, note: PENT[2] },
      { t: B.again.t, note: PENT[3] },
      { t: B.lift.t, note: PENT[4] },
      { t: B.done.t + 0.05, kind: "chord", notes: [PENT[0], PENT[2], PENT[4], PENT[5]] },
    ],
  },
};
export const PLAN = createWaxPlan(PLAN_CFG);

// Picture (Chrome) and sound (Node) both use the stroke/fill table: record its fingerprint and fail loudly in either
// environment if they ever disagree (WAX_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "4107f12f";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__waxHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.WAX_RECORD) {
  throw new Error(`194-batik: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat
const fov = S.camera.fov, Y = S.cloth.y;
const orbit = (tg, az, el, d) => [tg[0] + d * Math.sin(az) * Math.cos(el), tg[1] + d * Math.sin(el), tg[2] + d * Math.cos(az) * Math.cos(el)];
const r4 = (v) => +v.toFixed(4);
const key = (t, pos, target, ease) => ({ t, pos: pos.map(r4), target: target.map(r4), fov, ...(ease ? { ease } : {}) });
const world = (cx, cy, y = Y) => [cx - W / 2, y, H / 2 - cy];
const CLOTH_BOX = { box: [[-W / 2, Y, -H / 2], [W / 2, Y, H / 2]] };
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 760, S.caption.h);
const hero = PLAN.motif.leaves[PLAN.hero].c;
const heroT = world(hero[0] + 0.0, hero[1] - 0.005);
// beat 1: close on the hero leaf, then pull back low and left for the dye run
const s1a = orbit(heroT, 0.12, 0.86, 0.6);
const s1b = orbit([heroT[0] + 0.02, Y, heroT[2] - 0.01], 0.08, 0.9, 0.54);
// beat 2: a low pass along the dye front (left -> right)
const lowT = (x) => [x, Y, -0.15];
const lowP = (x) => orbit(lowT(x), -0.3, 0.68, 0.74);
// beat 3: high three-quarter of the whole cloth; beat 4: oblique front, following the bar; beat 5: near top-down wide
const s3 = fitShot(CLOTH_BOX, { azimuth: 0.26, elevation: 0.86, fov, window: { x0: -1, x1: 1, y0: -1, y1: 1 }, fill: 0.98, align: [0, 0.05] });
const s4aT = [0.0, Y, 0.14], s4bT = [0.02, Y, -0.2];
const s4a = orbit(s4aT, -0.14, 0.66, 1.0), s4b = orbit(s4bT, -0.08, 0.78, 1.04);
const s5 = fitShot(CLOTH_BOX, { azimuth: 0.0, elevation: 1.38, fov, window: { x0: -1.05, x1: 1.05, y0: -1.6, y1: 1.6 }, fill: 1.0 });
export const CAMERA = [
  key(0, s1a, heroT),
  key(1.62, s1b, [heroT[0] + 0.02, Y, heroT[2] - 0.01], "inOutSine"),
  key(2.98, lowP(-0.5), lowT(-0.5), "inOutCubic"),
  key(5.55, lowP(0.42), lowT(0.42), "inOutSine"),
  key(6.75, s3.pos, s3.target, "inOutCubic"),
  key(8.7, s3.pos, s3.target),
  key(9.45, s4a, s4aT, "inOutCubic"),
  key(11.4, s4b, s4bT, "inOutSine"),
  key(13.0, s5.pos, s5.target, "inOutCubic"),
  key(DURATION, s5.pos, s5.target),
];

// ---------------------------------------------------------------- framing check (whole-cloth shots)
export const FRAMING = framingReport(
  (t) => (t >= 6.75 && t <= 8.7 ? [{ id: "cloth", ...CLOTH_BOX, required: true }] : []),
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 1.0 },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const semi = (n) => 2 ** (n / 12);
const VOICES = {
  heroStroke: (e) => [
    { type: "penScratch", dur: Math.max(0.12, e.dur), speed: 0.45, pitch: 1.7, gain: SND.pen.gain },
    { type: "rustle", dur: Math.max(0.12, e.dur), density: 0.9, pitch: 1.9, gain: SND.pen.gain * 0.35 },
  ],
  lapse: (e) => [
    { type: "rustle", dur: e.dur, density: 0.95, pitch: 1.8, gain: SND.hiss.gain },
    { type: "penScratch", dur: e.dur, speed: 1.6, pitch: 1.5, gain: SND.hiss.gain * 0.8 },
  ],
  penOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.1, q: 1.2, pitch: 1.1, gain: 0.16 }],
  penIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.05, q: 1.2, pitch: 1.1, gain: 0.16 }],
  fill: (e) => [
    { type: "penScratch", dur: Math.max(0.1, e.dur), speed: 0.7, pitch: 1.3, gain: SND.fill.gain },
    { type: "squish", dur: 0.22, pitch: 1.9, gain: SND.fill.gain * 0.55 },
  ],
  swell: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur + 0.5, q: 0.8, pitch: 0.42, gain: SND.swell.gain },
    { type: "rumble", dur: 1.4, pitch: 0.9, gain: SND.swell.gain * 0.45 },
    { type: "bubble", pitch: 0.8, gain: 0.14, offset: e.dur * 0.3 },
    { type: "bubble", pitch: 1.1, gain: 0.11, offset: e.dur * 0.65 },
    { type: "bubble", pitch: 0.95, gain: 0.1, offset: e.dur * 0.95 },
  ],
  wick: (e) => [{ type: "rustle", dur: e.dur, density: 0.55, pitch: 0.55, gain: SND.wick.gain }],
  barIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.2, q: 1, pitch: 0.7, gain: 0.2 }],
  melt: (e) => [
    { type: "rustle", dur: e.dur, density: 1.0, pitch: 1.15, gain: SND.sizzle.gain },
    { type: "buzz", dur: e.dur, hz: 58, flicker: 0.6, pitch: 1, gain: SND.sizzle.gain * 0.25 },
  ],
  barOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.15, q: 1, pitch: 0.75, gain: 0.2 }],
  ripple: (e) => [
    { type: "paper", dur: e.dur * 0.8, density: 0.22, pitch: 0.55, gain: 0.32 },
    { type: "whoosh", dir: "in", dur: e.dur * 0.7, q: 0.9, pitch: 0.6, gain: 0.14 },
  ],
  bell: (e) => [{ type: "chime", dur: 1.8, pitch: SND.bell.base * semi(e.note), gain: SND.bell.gain }],
  chord: (e) => e.notes.map((n, i) => ({ type: "chime", dur: 2.6, pitch: SND.bell.base * semi(n), gain: SND.chord.gain, offset: i * 0.11 })),
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 12, 14], dur: DURATION, attack: 0.5, release: 1.6, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 311, pan: (e) => e.pan ?? 0 }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  stats: PLAN.stats,
  framing: { ok: FRAMING.ok, worst: FRAMING.worst },
  mechanism: "wax-plan.js: seeded diamond-lattice motif -> wax strokes and dots with laid times (hero leaf at drawing speed, the rest in a time-lapse sweep); wax bake (height + laid time per texel, two passes); dye = Dijkstra arrival-time field from one edge, faster along weft bands, blocked by the wax laid before that bath; crackle = warped seeded Voronoi edges inside the wax; melt line, troughs and ripple closed-form in t.",
};
