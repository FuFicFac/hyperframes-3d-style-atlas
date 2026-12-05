// scene.config.js — 149-radar-sweep: "Echoes on a clock face" (style "radar-sweep").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: one ping per pulse, one fainter ping per echo
// home (farther boat later), and one soft note per blip the scope paints.
// World: the antenna stands at the origin on the headland; north = −Z; bearings clockwise from north.
import { STYLE_SPEC as S } from "./_atlas/styles/radar-sweep/spec.js";
import { createPlan, fingerprint, dirOf } from "./_atlas/styles/radar-sweep/echo.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "149-radar-sweep";
export const STYLE = "radar-sweep";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 149: times + labels verbatim)
export const BEATS = [
  { id: "ping", t: 0, dur: 3, label: "A dish spins, pinging" },
  { id: "late", t: 3, dur: 3, label: "Echoes come back late" },
  { id: "far", t: 6, dur: 3, label: "Later means farther away" },
  { id: "repaint", t: 9, dur: 3, label: "Each sweep repaints them" },
  { id: "trails", t: 12, dur: 3, label: "Fading dots show the path" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`149: label too long: ${b.label}`);
// exactly one label at all times: the old label rolls up out of the fixed plate while the new one rolls in from
// below, fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the plan (echo.js)
const D = Math.PI / 180;
const BRG = 30 * D; // the bearing the two echoing boats share
export const PLAN = createPlan({
  duration: DURATION,
  period: 1.5,                              // one turn of the antenna every 1.5 s
  facing: { t: 1.95, bearing: BRG },        // it faces the boats at 0.45, 1.95, 3.45, 4.95, (6.45), 7.95 s
  c: 30,                                    // pulse speed (art-directed, m/s)
  range: 60,
  sector: 22 * D,                           // half-width of a pulse arc (also what counts as a hit)
  pulses: { t0: -1.05, t1: 8.0, step: 0.75, skip: [6.45] },   // every half turn (one skipped: keeps beat 3 to one pulse's echoes)
  tau: 3.2,
  scopeOn: 9.05,
  targets: [
    { id: "A", kind: "boat", at: 5.7, bearing: BRG - 4 * D, range: 22, heading: BRG + 86 * D, speed: 1.92 },
    { id: "B", kind: "boat", at: 6.4, bearing: BRG - 17 * D, range: 44, heading: BRG + 73 * D, speed: 3.84 },
    { id: "C", kind: "boat", at: 7, bearing: 120 * D, range: 34, heading: 330 * D, speed: 2.4 },
    { id: "P", kind: "plane", at: 7, bearing: 335 * D, range: 50, heading: 80 * D, speed: 6.5, alt: 10 },
  ],
});
// the storyboard's echoes, checked against the plan: A answers first (beat 2), A and B answer the same pulse in beat 3
const ECH = PLAN.echoes.map((e) => `${e.id}@${e.home.toFixed(2)}`);
const need = (id, lo, hi) => PLAN.echoes.some((e) => e.id === id && e.home >= lo && e.home <= hi);
if (!need("A", 3.1, 3.7) || !need("A", 6.1, 6.7) || !need("B", 7.5, 8.4) || PLAN.echoes.some((e) => e.th < 2.6)) {
  throw new Error(`149: echo table does not match the storyboard: ${ECH.join(" ")}`);
}
for (const n of PLAN.near) if (Math.abs(n.offDeg - 22) < 1.5) throw new Error(`149: echo decision too close to the sector edge: ${JSON.stringify(n)}`);
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "fd5ca713";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__radarHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`149-radar-sweep: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the coast is hidden once the scope covers the whole frame (one turn after the repaint starts)
export const HIDE_AT = PLAN.cfg.scopeOn + PLAN.cfg.period + 0.3;
// the faint beam wedge on the sea while the camera turns to look down
export const beamLevel = (t) => Math.min(1, Math.max(0, (t - 7.0) / 1.6));

// ---------------------------------------------------------------- camera: one move per beat, still holds
// top-down: the range circle (R = 60 m) fills the frame height; the antenna sits at screen x ≈ 700 so the caption
// plate lives on the console to the right.
const fov = S.camera.fov;
const VIEW_H = 129.6;                                       // metres of sea from the top to the bottom of the frame
const TD_H = Math.round((VIEW_H / 2 / Math.tan((fov * Math.PI) / 360)) * 100) / 100;
const TD_X = Math.round((((960 - 700) / 1080) * VIEW_H) * 100) / 100;
export const TOPDOWN = { pos: [TD_X, TD_H, 0.05], target: [TD_X, 0, 0], fov };
export const SCOPE_CENTER = [TD_X, 0];
export const PANEL = [TD_X + 72, 0];
const S1a = { pos: [10, 11, 15.5], target: [0, 6, -14], fov };
const S1b = { pos: [12, 13.5, 17.5], target: [2, 4, -15], fov };
const S2 = { pos: [6, 36, 26], target: [10, 0, -18], fov };
const RISE = { pos: [18, 100, 12], target: [18, 0, -17], fov }; // mid-rise: keeps the far boat in frame while the camera tilts down
export const CAMERA = [
  { t: 0, ...S1a },
  { t: 2.4, ...S1b, ease: "inOutSine" },
  { t: 3.5, ...S2, ease: "inOutCubic" },
  { t: 6.1, ...S2 },
  { t: 7.45, ...RISE, ease: "inQuad" },
  { t: 8.8, ...TOPDOWN, ease: "outQuad" },
  { t: DURATION, ...TOPDOWN },
];

// ---------------------------------------------------------------- framing check
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const boatBox = (id) => (t) => {
  const T = PLAN.targets.find((q) => q.id === id);
  const [x, z] = PLAN.pos(T.i, t);
  const [hx, hz] = dirOf(T.heading);
  return [[x + hx * 5, 0, z + hz * 5], [x - hx * 5, 0, z - hz * 5], [x, 3.2, z], [x + hz * 2, 0, z - hx * 2], [x - hz * 2, 0, z + hx * 2]];
};
const ring = [];
for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2; ring.push([60 * Math.sin(a), 0, -60 * Math.cos(a)]); }
export const FRAMING = framingReport([
  { id: "station", box: [[-2.5, 4.5, -2.5], [2.5, 12.5, 2.5]], required: true, from: 0, to: 8.8 },
  { id: "boatA", pts: boatBox("A"), required: true, from: 2.6, to: 15 },
  { id: "boatB", pts: boatBox("B"), required: true, from: 3.6, to: 15 },
  ...Array.from({ length: 16 }, (_, j) => ({ id: `range${j}`, pts: ring.slice(j * 4, j * 4 + 5).concat(j === 15 ? [ring[0]] : []), required: true, from: 8.8, to: 15 })),
], CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, safe: 0.985,
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.RADAR_NOGATE) {
  throw new Error(`149-radar-sweep framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  ping: () => [{ type: "blip", dur: 0.06, notes: [24], pitch: 1.0, gain: SND.ping.gain }, { type: "tick", dur: 0.02, pitch: 1.6, gain: 0.12 }],
  echo: (e) => [{ type: "blip", dur: 0.08, notes: [12], pitch: 0.84, gain: SND.echo.gain * (e.far ? 0.8 : 1) }],
  paint: (e) => [{ type: "marimba", dur: 0.6, hz: e.plane ? 1175 : 880, decay: 0.18, gain: SND.paint.gain }],
};
export const EVENTS = PLAN.events;
const ON = PLAN.cfg.scopeOn;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "rumble", dur: ON + 0.6, gain: SND.surf.gain, seed: 9 },
  { t: 0, type: "servo", dur: ON, hz: 62, hz2: 64, grit: 0.05, gain: 0.04, seed: 11 },
  { t: ON - 0.55, type: "whoosh", dur: 1.4, dir: "in", gain: 0.32, seed: 13 },
  { t: ON + 0.1, type: "chime", dur: 1.6, notes: 5, pitch: 1.0, gain: 0.18, seed: 15 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 149 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "echo.js: antenna bearing φ = φ0 + ω t; pulse arcs every half turn at speed c; echo rings where an arc meets a boat (bisection on |p(t)| = c (t − te)), home after the same delay; scope blips painted when the beam crosses each target's bearing (grid scan + bisection at load), fading exp(−age/τ).",
  planHash: PLAN_HASH_NOW,
  echoes: ECH,
  framing: FRAMING.ok ? "ok (station, boats A/B and the range circle in frame and never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
