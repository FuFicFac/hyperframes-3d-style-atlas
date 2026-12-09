// scene.config.js — 195-fresco: "Paint before it dries" (style "fresco").
// Plain data + the style's pure planner (patch-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The beats set every window of the plan (sketch, plaster, paint, dry per day-patch);
// the picture and every sound cue read the same plan.
// World: the wall faces +Z; the picture (2.0 x 1.125 m) is centred at the origin; the finished surface is at z ~ 0.05.
import { STYLE_SPEC as S } from "./_atlas/styles/fresco/spec.js";
import { createPatchPlan } from "./_atlas/styles/fresco/patch-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "195-fresco";
export const STYLE = "fresco";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Paint before it dries";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "sketch", t: 0, dur: 3, label: "A rough wall, a red sketch" },
  { id: "plaster", t: 3, dur: 3, label: "Wet plaster, one patch" },
  { id: "paint", t: 6, dur: 3, label: "Paint while it is wet" },
  { id: "dry", t: 9, dur: 3, label: "It dries into the wall" },
  { id: "wide", t: 12, dur: 3, label: "Paint before it dries" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
// the caption roll for beat k runs [t - lead, t - lead + roll]: the new line is fully in 0.1 s after the beat starts
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t - S.caption.lead : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan (patch windows from the beats)
// P1 (upper left: sky, sun, far hills) is the slow, shown patch: plastered in beat 2, painted in beat 3, dries in beat 4.
// P2..P5 follow as a time-lapse, pipelined (the trowel lays the next patch while the brush paints the last one).
const LEFT = [-1.9, 0.75, 0.5]; // the first patch is worked from the left: the tools come in from that side
export const PLAN_CFG = {
  sinopia: { start: -0.35, end: B.plaster.t - 0.3 }, // already drawing at t = 0: the sketch is on screen with its label
  patches: [
    // P1 upper left (sky, sun, far hills): the shown patch
    { plaster: [B.plaster.t - 0.1, B.paint.t - 0.65], paint: [B.paint.t - 0.4, B.dry.t - 0.7], dry: [B.dry.t - 0.15, 1.1], trowelFrom: LEFT, brushFrom: LEFT },
    // P2 upper right (sky, far hills): painted beside P1 while P1 dries
    { plaster: [B.paint.t + 0.9, B.dry.t - 0.65], paint: [B.dry.t - 0.55, B.dry.t + 0.9], dry: [B.dry.t + 1.3, 0.8], startDir: -1 },
    // P3 middle left (the arcade and tower): laid last, in the wide
    { plaster: [B.dry.t + 1.95, B.wide.t - 0.1], paint: [B.wide.t + 0.05, B.wide.t + 0.95], dry: [B.wide.t + 1.1, 0.7] },
    // P4 middle right (near hills, the tree) and P5 the field: off to the side of the drying patch
    { plaster: [B.dry.t - 0.5, B.dry.t + 0.6], paint: [B.dry.t + 0.95, B.dry.t + 1.95], dry: [B.dry.t + 2.25, 0.8] },
    { plaster: [B.dry.t + 0.75, B.dry.t + 1.8], paint: [B.dry.t + 2.05, B.wide.t - 0.05], dry: [B.wide.t + 0.2, 0.75] },
  ],
};
export const PLAN = createPatchPlan(PLAN_CFG);

// Picture (Chrome) and sound (Node) both use the stroke table: record its fingerprint and fail loudly in either
// environment if they ever disagree (FRESCO_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "f12f4d96";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__frescoHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.FRESCO_RECORD) {
  throw new Error(`195-fresco: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
if (globalThis.process?.env?.FRESCO_RECORD) console.log(`FRESCO plan hash ${PLAN_HASH_NOW}`);

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov, Z = 0.05;
const key = (t, pos, target, ease) => ({ t, pos: pos.map((v) => +v.toFixed(4)), target: target.map((v) => +v.toFixed(4)), fov, ...(ease ? { ease } : {}) });
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 760, S.caption.h);
const HW = PLAN.halfW, HH = PLAN.halfH;
const PIC = { box: [[-HW, -HH, 0.03], [HW, HH, Z]] };
const P1 = PLAN.patches[0].bbox;
const WIDE = fitShot(PIC, { azimuth: 0.08, elevation: 0.04, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, fill: 1.0 });
export const SHOTS = { wide: WIDE };
export const CAMERA = [
  // beat 1: low along the wall from the left, the sketch drawing itself toward us, then a pull back
  key(0, [-1.38, 0.32, 0.92], [-0.48, 0.1, Z]),
  key(2.75, [-1.42, 0.3, 1.5], [-0.24, 0.1, Z], "inOutSine"),
  // beat 2: oblique on the first patch while the trowel lays it
  key(3.6, [-1.35, 0.52, 1.12], [-0.52, 0.27, Z], "inOutCubic"),
  key(5.5, [-1.3, 0.5, 1.08], [-0.52, 0.27, Z], "inOutSine"),
  // beat 3: round to the right of the patch, the brush working toward us; wet edges catch the light
  key(6.3, [0.16, 0.3, 1.26], [-0.58, 0.13, Z], "inOutCubic"),
  key(8.6, [0.12, 0.28, 1.28], [-0.58, 0.13, Z], "inOutSine"),
  // beat 4: square-on to the drying patch with its wet neighbour, then back out as the time-lapse finishes the wall
  key(9.2, [-0.44, 0.24, 1.24], [-0.44, 0.2, Z], "inOutCubic"),
  key(10.5, [-0.4, 0.23, 1.27], [-0.42, 0.19, Z], "inOutSine"),
  key(12.0, WIDE.pos, WIDE.target, "inOutCubic"),
  key(DURATION, [WIDE.pos[0] * 0.6, WIDE.pos[1], WIDE.pos[2] * 0.985], WIDE.target, "inOutSine"),
];

// ---------------------------------------------------------------- framing gate (the wide): the whole picture inside the frame
export const FRAMING = framingReport(
  (t) => (t >= 12.0 ? [{ id: "picture", ...PIC, required: true }] : []),
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 0.995 },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const k01 = (x) => Math.max(0, Math.min(1, x));
const VOICES = {
  sketch: (e) => [{ type: "penScratch", t: Math.max(0, e.t), dur: Math.max(0.12, e.dur + Math.min(0, e.t)), speed: 0.35, pitch: 0.55, gain: SND.sketch.gain * (0.7 + 0.3 * k01(e.len / 0.8)) }],
  toolIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.1, q: 1.3, pitch: e.tool === "trowel" ? 0.75 : 1.0, gain: 0.2 }],
  toolOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.1, q: 1.1, pitch: e.tool === "trowel" ? 0.7 : 0.95, gain: 0.16 }],
  row: (e) => [
    { type: "squish", dur: 0.28, pitch: 0.75, gain: SND.slap.gain * (e.patch ? 0.7 : 1) },
    { type: "rustle", dur: e.dur, density: 0.9, pitch: 0.3, gain: SND.trowel.gain * (e.patch ? 0.75 : 1) },
  ],
  stroke: (e) => [{ type: "rustle", dur: Math.max(0.08, e.dur), density: 0.38, pitch: 1.15, gain: SND.stroke.gain * (e.patch ? 0.7 : 1) }],
  dry: (e) => [{ type: "chime", dur: e.patch ? 1.0 : 1.8, notes: e.patch ? 3 : 5, pitch: 0.7 + 0.04 * e.patch, gain: SND.dry.gain * (e.patch ? 0.5 : 1), offset: 0.15 }],
};
export const EVENTS = PLAN.events();
const LAST_DRY = PLAN.patches.reduce((a, p) => (p.dryStart + p.drySpan > a.dryStart + a.drySpan ? p : a)); // the last patch to dry
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 12, 16], dur: DURATION, attack: 1.2, release: 1.8, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  { t: 0.5, type: "pad", root: SND.choir.root, chord: [0, 4, 7, 12], dur: DURATION - 0.5, attack: 2.4, release: 2.0, brightness: SND.choir.brightness, gain: SND.choir.gain, seed: 9 },
  { t: 0, type: "rumble", dur: DURATION, gain: SND.room.gain, seed: 13 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 311, pan: (e) => e.pan ?? 0 }),
  { t: LAST_DRY.dryStart + LAST_DRY.drySpan, type: "marimba", hz: SND.chord.hz, notes: [0, 4, 7, 12], step: 0.1, decay: 0.35, mallet: 0.45, dur: 1.6, gain: SND.chord.gain, seed: 17 },
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  patches: PLAN.patches.map((p) => ({ k: p.k, area: +p.area.toFixed(3), rows: p.sweeps.length, strokes: p.strokes.length, vTrowel: +p.vTrowel.toFixed(2), vBrush: +p.vBrush.toFixed(2) })),
  sinopiaLines: PLAN.lines.length,
  framing: { ok: FRAMING.ok, worst: FRAMING.worst },
  mechanism: "patch-plan.js: a generic landscape as region tests (picture units, polynomial sin) -> five day-patches whose seams follow the outlines with a seeded wobble; per patch a horizontal serpentine trowel path and per-region serpentine brush strokes timed by arc length inside the plaster/paint windows (asserted: every stroke ends while its patch is wet); per texel bake of trowel/paint/sketch arrival time, dry time (edges first) and seam distance; the shader reads them at t.",
};
