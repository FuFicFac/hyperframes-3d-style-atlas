// scene.config.js — 139-holo-foil: "Tilt for treasure" (style "holo-foil").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound (tilt sweeps, the macro dive, beam and fan, each
// card flip and landing, the rare reveal).
// World: a white desk (y = 0). The hero card hovers 0.24 m up at the origin; a row of five face-down cards lies to its
// right (centre x = 1.8). Screen-up on the desk is -z (the camera leans 8 degrees off vertical).
import { STYLE_SPEC as S } from "./_atlas/styles/holo-foil/spec.js";
import { createPlan, makeDesigns, fingerprint, cardReport, CARD, CAM_TILT, HERO_AT, FAN, RARE } from "./_atlas/styles/holo-foil/foil.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys } from "./_atlas/kit/framing.js";

export const ID = "139-holo-foil";
export const STYLE = "holo-foil";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 139: times + labels verbatim)
export const BEATS = [
  { id: "plain", t: 0, dur: 3, label: "A plain card? Tilt it", lines: ["A plain card?", "Tilt it"] },
  { id: "grooves", t: 3, dur: 3, label: "Tiny grooves split light", lines: ["Tiny grooves", "split light"] },
  { id: "angle", t: 6, dur: 3, label: "Each angle, a new colour", lines: ["Each angle,", "a new colour"] },
  { id: "patterns", t: 9, dur: 3, label: "Patterns hide in the foil", lines: ["Patterns hide", "in the foil"] },
  { id: "rare", t: 12, dur: 3, label: "The rare one: full rainbow", lines: ["The rare one:", "full rainbow"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`139: wrapped label differs: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, so the new label is fully in by b.t + LAG.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].lines, b: b.lines, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.lines, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (foil.js)
export const DESIGNS = makeDesigns(139);
export const DECK_AT = [-0.98, 0, 0.12]; // a face-down deck at the left edge of the hero shot
export const PLAN = createPlan({
  // hero card: [t, roll a (deg, + = away from the key light: more colour), pitch b (deg), height above the desk]
  hero: [
    [0, 0, 0, 0.24], [0.3, 0, 0, 0.24], [2.1, 22, 0, 0.24], [2.8, 1, 0, 0.24],
    [5.3, 1, 0, 0.24], [5.75, 3, 0, 0.24], [7.3, 23, 0, 0.24], [8.3, 3, 0, 0.24],
    [9.1, 8, -15, 0.24], [10.0, 4, -18, 0.24], [10.9, 9, -14, 0.24], [11.6, 6, -16, 0.24],
  ],
  macro: { grow: [2.55, 3.0], beam: [3.2, 3.8], fan: [3.8, 4.6], out: [5.15, 5.45] },
  fan: { flips: [11.75, 11.9, 12.05, 12.2, 12.35], dur: 0.42, lift: 0.34 },
  // the rare card after it lands: [t, a, b, extra lift]
  rare: [[12.77, 0, 0, 0], [12.97, 4, 0, 0.05], [13.9, 22, 4, 0.16], [14.55, 9, -4, 0.15], [15.0, 15, 2, 0.15]],
  cues: [
    { kind: "tilt", t: 0.3, dur: 1.8 }, { kind: "band", t: 1.15 },
    { kind: "dive", t: 2.3, dur: 0.85 }, { kind: "out", t: 5.3, dur: 0.8 },
    { kind: "tilt", t: 5.75, dur: 1.55 }, { kind: "band", t: 6.6 }, { kind: "tilt", t: 7.3, dur: 1.0 },
    { kind: "twinkle", t: 9.1 }, { kind: "twinkle", t: 10.0 }, { kind: "twinkle", t: 10.9 },
    { kind: "pan", t: 11.35, dur: 0.55 }, { kind: "riser", t: 11.25, dur: 1.1 },
    { kind: "reveal", t: 12.77 }, { kind: "wave", t: 13.5 }, { kind: "wave", t: 14.55 },
  ],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "38aa609a";
export const PLAN_HASH_NOW = fingerprint(PLAN, DESIGNS);
if (typeof globalThis.window !== "undefined") globalThis.window.__foilHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`139-holo-foil: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov, TAN = Math.tan((fov * Math.PI) / 360);
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const top = (target, viewH) => {
  const d = viewH / 2 / TAN;
  return { pos: [target[0], target[1] + d * Math.cos(CAM_TILT), target[2] + d * Math.sin(CAM_TILT)].map(r5), target: target.map(r5), fov };
};
const M = S.macro;
const BLOCK = [HERO_AT[0] + M.at[0], HERO_AT[1] + CARD.t / 2, HERO_AT[2] - M.at[1]];
const macroShot = (dist, el, az, lift) => {
  const tg = [BLOCK[0], BLOCK[1] + lift, BLOCK[2]];
  const dir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  return { pos: tg.map((v, i) => r5(v + dist * dir[i])), target: tg.map(r5), fov };
};
const HERO = top([-0.0898, HERO_AT[1], 0], 0.97);
const MID = { ...top([BLOCK[0], BLOCK[1], BLOCK[2]], 0.2) };
const MAC = macroShot(0.13, 0.62, 0.32, 0.011);
const FANW = top([FAN.centre[0], 0.02, 0.084], 1.3);
const FANP = top([FAN.centre[0], 0.08, 0.078], 1.2);
export const SHOTS = { HERO, MID, MAC, FANW, FANP };
export const CAMERA = [
  { t: 0, ...HERO },
  { t: 2.3, ...HERO },
  { t: 2.78, ...MID, ease: "inCubic" },
  { t: 3.15, ...MAC, ease: "outCubic" },
  { t: 5.3, ...MAC },
  { t: 5.62, ...MID, ease: "inCubic" },
  { t: 6.05, ...HERO, ease: "outCubic" },
  { t: 11.35, ...HERO },
  { t: 11.9, ...FANW, ease: "inOutCubic" },
  { t: 12.9, ...FANW },
  { t: DURATION, ...FANP, ease: "inOutSine" },
];

// ---------------------------------------------------------------- checks: framing + the optics per beat
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const heroCorners = (t) => {
  const p = PLAN.heroPose(t);
  const hw = CARD.w / 2, hh = CARD.h / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [p.p[0] + x, p.p[1], p.p[2] - y]);
};
export const FRAMING = framingReport([
  { id: "hero1", pts: heroCorners, from: 0, to: 2.3, required: true },
  { id: "hero3", pts: heroCorners, from: 6.05, to: 11.35, required: true },
], CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -1.02, x1: 1.02, y0: -1.02, y1: 1.02 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.FOIL_NOGATE) throw new Error(`139-holo-foil framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
const camAt = (t) => sampleCameraKeys(CAMERA, t, { fov }).pos;
const rep = (D, P, t, kind) => cardReport(D, P, camAt(t), { kind, n: 32 });
export const OPTICS_REPORT = {
  plainAt0: rep(DESIGNS.hero, PLAN.heroPose(0), 0, "bg").coverage,          // ~0: the card looks plain grey
  bandAt1_2: rep(DESIGNS.hero, PLAN.heroPose(1.2), 1.2, "bg").coverage,    // the band crossing
  rockAt7_3: rep(DESIGNS.hero, PLAN.heroPose(7.3), 7.3, "bg").coverage,
  patternsAt10_bg: rep(DESIGNS.hero, PLAN.heroPose(10), 10, "bg").coverage, // field dark ...
  patternsAt10_star: rep(DESIGNS.hero, PLAN.heroPose(10), 10, "star").coverage, // ... while facets light
  rareAt14_3: rep(DESIGNS.rare, PLAN.fanPose(RARE, 14.3), 14.3, "bg").coverage,
};
// the storyboard, checked against the optics: plain at 0 s, a band by 1.2 s, field dark while facets light in beat 4,
// the rare card mostly in colour at the wow
{
  const R = OPTICS_REPORT;
  if (!(R.plainAt0 < 0.1 && R.bandAt1_2 > 0.5 && R.rockAt7_3 > 0.5 && R.patternsAt10_bg < 0.1 && R.patternsAt10_star > 0.05 && R.rareAt14_3 > 0.5)) {
    throw new Error(`139-holo-foil optics gate: ${JSON.stringify(R)}`);
  }
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  tilt: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.4, q: 0.8, gain: 0.08 }],
  band: () => [{ type: "sparkle", dur: 1.4, notes: 6, pitch: 1.2, gain: SND.shimmer.gain }],
  dive: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.8, gain: 0.26 }],
  out: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.8, gain: 0.2 }],
  grow: (e) => Array.from({ length: 6 }, (_, k) => ({ type: "tick", dur: 0.02, pitch: 1.4 + k * 0.12, gain: 0.12, offset: (k * e.dur) / 6 })),
  beam: (e) => [{ type: "riser", dur: e.dur, pitch: 1.2, gain: SND.beam.gain * 0.7 }],
  fan: () => [{ type: "blip", dur: 0.09, notes: [0, 2, 4, 5, 7, 9, 11, 12], pitch: 1.0, gain: SND.beam.gain }],
  twinkle: () => [{ type: "sparkle", dur: 1.0, notes: 4, pitch: 1.6, gain: SND.shimmer.gain * 0.75 }],
  pan: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.9, gain: 0.2 }],
  riser: (e) => [{ type: "riser", dur: e.dur, pitch: 1.0, gain: 0.14 }],
  flip: (e) => [{ type: "paper", dur: 0.36, fold: false, pitch: 1.1, gain: SND.flip.gain * (e.rare ? 1.1 : 0.85) }],
  land: (e) => [{ type: "tick", dur: 0.03, pitch: 0.9, gain: 0.28 }, ...(e.rare ? [] : [])],
  reveal: () => [{ type: "chime", dur: 1.8, notes: 6, pitch: 1.0, gain: 0.34 }],
  wave: () => [{ type: "sparkle", dur: 1.1, notes: 6, pitch: 1.4, gain: SND.shimmer.gain }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 139, pan: (e) => (e.kind === "flip" || e.kind === "land" ? [-0.5, -0.25, 0, 0.25, 0.5][e.i] : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "foil.js: the reflection-grating equation (u = (L+V).g = m*lambda/d, Gaussian gate on (L+V).b) evaluated per pixel in the foil shader against a baked groove-direction map; poses from eased key tables.",
  planHash: PLAN_HASH_NOW,
  optics: OPTICS_REPORT,
  framing: FRAMING.ok ? "ok (hero card in frame, never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
