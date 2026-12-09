// scene.config.js — 200-cloisonne: "Wire, enamel, fire" (style "cloisonne"). The atlas's 200th style.
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a metallic tick per wire landing, a soft granular pour per
// cell, a rising kiln roar for the firing pass, glass pings as the new enamel cools, a gritty rub per stone stroke, a
// glint sparkle per numeral, and a bright sustained bell chord for the finished medallion.
import { STYLE_SPEC as S } from "./_atlas/styles/cloisonne/spec.js";
import { createPlan, fingerprint, DISC } from "./_atlas/styles/cloisonne/cell-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "200-cloisonne";
export const STYLE = "cloisonne";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 200: times + labels word for word;
// beat 4 drops "the" from "Polish until the wire shows" (27 characters) to meet the 26-character limit)
export const BEATS = [
  { id: "wire", t: 0, dur: 3, label: "Brass wire, bent on edge" },
  { id: "fill", t: 3, dur: 3, label: "Each cell gets one colour" },
  { id: "fire", t: 6, dur: 3, label: "Fire turns paste to glass" },
  { id: "polish", t: 9, dur: 3, label: "Polish until wire shows" },
  { id: "hero", t: 12, dur: 3, label: "Two hundred styles" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`200: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below over [b.t, b.t + ROLL] — never before its beat, so a label never runs ahead of its picture.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (cell-plan.js)
export const PLAN = createPlan({});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "6ba45392";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__cloisonneHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`200-cloisonne: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the storyboard's beats, checked against the plan: wires all down in beat 1, cells fill in beat 2, the numerals last
{
  const lastWire = Math.max(...PLAN.wires.map((w) => w.land)), firstFill = Math.min(...PLAN.cells.map((c) => c.t0));
  const lastFill = Math.max(...PLAN.cells.filter((c) => c.kind !== "rim").map((c) => c.t0 + c.dur));
  if (PLAN.wires[0].t > 0.05 || lastWire > 2.98) throw new Error(`200: wires must drop in beat 1 (${lastWire})`);
  if (firstFill < 3.0 || lastFill > 5.99) throw new Error(`200: cells must fill in beat 2 (${firstFill}..${lastFill})`);
}

// ---------------------------------------------------------------- camera: computed shots
const fov = S.camera.fov, R = DISC.R, TOP = DISC.thick + DISC.wireH;
const rim = (r = R, n = 48, y = TOP) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [r * Math.cos(a), y, r * Math.sin(a)]; });
const DISC_PTS = [...rim(R, 64, TOP), ...rim(R, 32, 0)];
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
const capTop = CAPTION_RECT.y1 ?? -0.75;
const WIN = { x0: -0.97, x1: 0.97, y0: capTop + 0.02, y1: 0.95 };
// whole-disc shots: the near copper rim may tuck a little behind the caption plate so the round fills the WIDTH too
const WIDE = { x0: -0.975, x1: 0.975, y0: capTop - 0.075, y1: 0.955 };
const key = (s, extra = {}) => ({ pos: s.pos, target: s.target, fov, ...extra });
const near = (box, o) => fitShot({ box }, { fov, window: { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 }, fill: 1.0, ...o });
// beat 1: close and low on the front-left border, panning right with the petals, then up over the whole disc
const B1a = near([[-1.0, 0, -0.3], [0.2, TOP, 1.0]], { azimuth: -0.45, elevation: 0.5 });
const B1b = near([[-0.6, 0, -0.05], [0.85, TOP, 1.0]], { azimuth: 0.08, elevation: 0.56 });
const B1c = fitShot({ pts: DISC_PTS }, { azimuth: 0.0, elevation: 0.6, fov, window: WIDE, fill: 1.0 });
// beat 2: nearly top-down, the disc across the full width (top and bottom of the round cropped)
const B2a = fitShot({ pts: rim(R, 64, TOP).filter((p) => Math.abs(p[2]) < 0.35) }, { azimuth: 0.0, elevation: 1.2, fov, window: { x0: -1, x1: 1, y0: -1, y1: 1 }, fill: 1.0 });
const B2b = fitShot({ pts: rim(R, 64, TOP).filter((p) => Math.abs(p[2]) < 0.35) }, { azimuth: 0.1, elevation: 1.14, fov, window: { x0: -1, x1: 1, y0: -1, y1: 1 }, fill: 1.0 });
// beat 3: a low sweep, left to right with the heat front
const B3a = near([[-1.0, 0, -0.45], [0.1, TOP, 0.8]], { azimuth: -0.3, elevation: 0.4 });
const B3b = near([[-0.1, 0, -0.45], [1.0, TOP, 0.8]], { azimuth: 0.3, elevation: 0.4 });
// beat 4: three-quarter from the front right while the stone runs back to front
const B4a = fitShot({ pts: DISC_PTS }, { azimuth: 0.4, elevation: 0.6, fov, window: WIDE, fill: 1.06 });
const B4b = fitShot({ pts: DISC_PTS }, { azimuth: 0.3, elevation: 0.55, fov, window: WIDE, fill: 1.02 });
// beat 5: the hero — a slow orbit of the finished medallion, filling the frame above the caption
const HERO_A = fitShot({ pts: DISC_PTS }, { azimuth: 0.3, elevation: 0.53, fov, window: WIDE, fill: 1.0 });
const HERO_B = fitShot({ pts: DISC_PTS }, { azimuth: -0.16, elevation: 0.5, fov, window: WIDE, fill: 1.0 });
export const SHOTS = { B1a, B1b, B1c, B2a, B2b, B3a, B3b, B4a, B4b, HERO_A, HERO_B };
export const CAMERA = [
  { t: 0, ...key(B1a) },
  { t: 1.75, ...key(B1b), ease: "inOutSine" },
  { t: 2.95, ...key(B1c), ease: "inOutSine" },
  { t: 3.5, ...key(B1c) },
  { t: 4.4, ...key(B2a), ease: "inOutSine" },
  { t: 5.5, ...key(B2b), ease: "inOutSine" },
  { t: 6.45, ...key(B3a), ease: "inOutSine" },
  { t: 8.3, ...key(B3b), ease: "inOutSine" },
  { t: 9.15, ...key(B4a), ease: "inOutSine" },
  { t: 11.6, ...key(B4b), ease: "inOutSine" },
  { t: 12.2, ...key(HERO_A), ease: "inOutSine" },
  { t: DURATION, ...key(HERO_B, { path: "arc" }), ease: "inOutSine" },
];

// ---------------------------------------------------------------- framing gate (reported; the hero must hold the disc)
export const FRAMING = framingReport(
  (t) => (t >= 12.2 ? [{ id: "disc", pts: DISC_PTS, required: true }] : []),
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, safe: 0.99 },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const k01 = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const VOICES = {
  wire: (e) => e.wkind === "ring"
    ? [{ type: "clack", dur: 0.1, pitch: 1.9 - 0.1 * e.len, gain: SND.wire.gain * 0.9 }, { type: "chime", dur: 0.5, pitch: 2.1, gain: 0.05 }]
    : [{ type: "tick", dur: 0.03, pitch: k01(2.4 - 0.9 * e.len, 1.2, 2.6), gain: SND.wire.gain * (e.wkind === "numeral" ? 1.1 : 0.75) }],
  fill: (e) => [
    { type: "paper", dur: k01(e.dur * 0.7, 0.2, 0.7), density: 0.7, pitch: e.colour === "ivory" ? 1.25 : 0.85, gain: SND.fill.gain * k01(Math.sqrt(e.size / 9000), 0.55, 1.6) },
    { type: "bubble", dur: 0.06, pitch: 0.55, gain: 0.05 },
  ],
  fire: (e) => [
    { type: "rumble", dur: e.dur, pitch: 1.1, gain: SND.kiln.gain },
    { type: "riser", dur: 1.6, pitch: 0.55, gain: SND.kiln.gain * 0.5, t: e.t - 1.5 + 1.6 },
    { type: "whoosh", dir: "in", dur: 2.2, pitch: 0.45, q: 0.8, gain: SND.kiln.gain * 0.45, offset: 0.2 },
  ],
  ping: (e) => [{ type: "chime", dur: 0.6, pitch: 2.2 + 0.03 * (e.id % 9), gain: SND.ping.gain }],
  rub: (e) => [{ type: "penScratch", dur: 0.17, speed: 1.4, pitch: e.k % 2 ? 0.75 : 0.62, gain: SND.rub.gain }],
  stoneIn: () => [{ type: "thud", dur: 0.3, pitch: 1.3, gain: 0.22 }],
  glint: (e) => [{ type: "chime", sparkle: true, notes: 4, dur: 0.6, pitch: 1.1 + 0.08 * e.k, gain: 0.12 }],
  chord: () => [
    { type: "pad", dur: 3.0, root: SND.chord.root, chord: SND.chord.chord, attack: 0.04, release: 1.6, brightness: SND.chord.brightness, gain: SND.chord.gain, bus: "sfx" },
    { type: "chime", dur: 2.8, pitch: 1.0, gain: 0.28 },
    { type: "marimba", dur: 1.6, hz: 523.25, notes: [0, 4, 7, 12], step: 0.07, decay: 0.5, gain: 0.32 },
  ],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 200, pan: (e) => (e.kind === "wire" || e.kind === "fill" ? 0 : 0) }),
];
export const DUCK = [];
export const NOTES_OUT = {
  mechanism: "cell-plan.js: the medallion as brass wire polylines (rings, 12 petals by rotation, 24 dividers, 12 dots, the numerals 2-0-0 as stroke outlines), stamped on a 1024^2 raster; one breadth-first fill per seed finds every cell (paste arrival = fill layer); adjacency read off the raster and asserted (no two touching cells share a colour); wire drops, cell fills, the firing front, the polishing stone and the glints are closed forms of t.",
  planHash: PLAN_HASH_NOW,
  cells: PLAN.cells.length - 1,
  wires: PLAN.wires.length,
  adjacency: PLAN.raster.adjacency.length,
  framing: FRAMING.ok ? "ok (hero disc inside the frame; its near rim may tuck behind the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
