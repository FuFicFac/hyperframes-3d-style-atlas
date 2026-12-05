// scene.config.js — 143-oscilloscope: "Two waves, one shape" (style "oscilloscope").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the X GAIN whir, the PHASE knob detent ticks,
// one click per FREQ detent, and the two channel tones in the current ratio (unison, octave, fifth, fourth).
// World: the scope stands on the bench at the origin; its front face is the plane z ≈ 0.0065, face centre y = 0.2185.
import { STYLE_SPEC as S } from "./_atlas/styles/oscilloscope/spec.js";
import { createPlan, fingerprint, openness } from "./_atlas/styles/oscilloscope/xy.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "143-oscilloscope";
export const STYLE = "oscilloscope";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 143: times + labels verbatim)
export const BEATS = [
  { id: "one", t: 0, dur: 3, label: "A dot rides one wave" },
  { id: "two", t: 3, dur: 3, label: "Add a second, sideways" },
  { id: "circle", t: 6, dur: 3, label: "Same pitch: a circle" },
  { id: "eight", t: 9, dur: 3, label: "Double one: a figure 8" },
  { id: "knots", t: 12, dur: 3, label: "Ratios draw the knots" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`143: label too long: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (xy.js)
const HALF_PI = Math.PI / 2;
export const PLAN = createPlan({
  duration: DURATION,
  f0: [[0, 0.55], [5.2, 0.55], [6.6, 1.7], [DURATION, 1.7]],
  trail: [[0, 0.3], [2.55, 0.3], [3.35, 0.55], [5.2, 0.55], [6.6, 1.12], [DURATION, 1.12]],
  floor: [[0, 0], [5.2, 0.1], [6.6, 0.5], [DURATION, 0.5]],
  depth: [[0, 0], [11.9, 0], [12.6, 0.75], [DURATION, 0.75]],
  ax: { t0: 2.55, t1: 3.35 },
  phase0: { t0: 5.3, t1: 6.6, from: 0, to: HALF_PI },
  stages: [
    { a: 1, b: 2, t0: 8.7, t1: 9.2, phi: HALF_PI },
    { a: 2, b: 3, t0: 11.55, t1: 12.0, drift: 0.32, at: 12.35 },
    { a: 3, b: 4, t0: 13.2, t1: 13.6, drift: 0.32, at: 14.2 },
  ],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "c13db0c6";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__scopeHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`143-oscilloscope: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the knots must read as knots (not edge-on arcs) whenever they are on screen
export const KNOT_OPEN = [12.0, 12.6, 13.6, 14.2, 14.5, 15.0].map((t) => {
  const st = PLAN.state(t);
  return { t, open: Math.round(openness(st.a1, st.b1, st.ph1) * 100) / 100 };
});
for (const k of KNOT_OPEN) if (k.open < 0.5) throw new Error(`143-oscilloscope: knot nearly edge-on at ${k.t}s (${k.open})`);

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const SC = S.scope;
const FACE_Y = SC.case.feet + SC.case.h / 2;
const FACE_Z = 0.0065;
// shot: the face point (px, py) lands at NDC (nx, ny), the frame is viewH metres tall at the face plane
const shot = ({ px, py, nx = 0, ny = 0, viewH, az = 0, el = 0.06 }) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const halfH = viewH / 2, halfW = halfH * (16 / 9);
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const P0 = [px, FACE_Y + py, FACE_Z];
  const target = [P0[0] - right[0] * nx * halfW, P0[1] - ny * halfH, P0[2] - right[2] * nx * halfW];
  const pos = [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)];
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const SX = SC.screen.x;
const S1 = shot({ px: SX, py: 0, nx: -0.33, viewH: 0.35, az: 0.04 });
const S2 = shot({ px: 0, py: 0, nx: 0, viewH: 0.385, az: 0.08 });
const S3 = shot({ px: 0.0, py: 0, nx: 0, viewH: 0.375, az: 0.16, el: 0.1 });
const S4 = shot({ px: SX, py: 0, nx: -0.3, viewH: 0.345, az: 0.06 });
const S5a = shot({ px: SX, py: 0, nx: -0.335, viewH: 0.325, az: 0.02 });
const S5 = shot({ px: -0.03, py: -0.005, nx: -0.24, viewH: 0.4, az: 0.32, el: 0.14 });
export const SHOTS = { S1, S2, S3, S4, S5a, S5 };
export const CAMERA = [
  { t: 0, ...S1 },
  { t: 2.6, ...S1 },
  { t: 3.9, ...S2, ease: "inOutSine" },
  { t: 5.3, ...S2 },
  { t: 6.7, ...S3, ease: "inOutSine" },
  { t: 8.5, ...S3 },
  { t: 9.5, ...S4, ease: "inOutSine" },
  { t: 11.5, ...S4 },
  { t: 12.4, ...S5a, ease: "inOutSine" },
  { t: 13.3, ...S5a },
  { t: 14.6, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

// ---------------------------------------------------------------- framing check: the screen never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const ring = [];
for (let k = 0; k < 48; k++) {
  const a = (k / 48) * Math.PI * 2, r = SC.screen.r;
  ring.push([SX + r * Math.cos(a), FACE_Y + SC.screen.y + r * Math.sin(a), FACE_Z]);
}
const knobPts = SC.knobs.xs.flatMap((x) => [[x - 0.03, FACE_Y + SC.knobs.y - 0.03, FACE_Z], [x + 0.03, FACE_Y + SC.knobs.y + 0.03, FACE_Z]]);
const stripPts = SC.strips.ys.flatMap((y) => [[SC.strips.x - SC.strips.w / 2, FACE_Y + y - SC.strips.h / 2, FACE_Z], [SC.strips.x + SC.strips.w / 2, FACE_Y + y + SC.strips.h / 2, FACE_Z]]);
const arcs = [];
for (let k = 0; k < 48; k += 3) arcs.push({ id: `screen${k}`, pts: [ring[k], ring[(k + 1) % 48], ring[(k + 2) % 48], ring[(k + 3) % 48]], required: true });
export const FRAMING = framingReport([
  ...arcs,
  { id: "knobs", pts: knobPts, required: true, from: 3.9, to: 8.5 },
  { id: "strips", pts: stripPts, required: true, from: 3.9, to: 8.5 },
], CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, safe: 0.98,
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.SCOPE_NOGATE) {
  throw new Error(`143-oscilloscope framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const tonePad = (e) => {
  const lo = Math.min(e.a || e.b, e.b), hi = Math.max(e.a, e.b);
  const k = e.a >= 2 ? 0.5 : 1;
  const root = SND.tone.base * lo * k;
  const chord = e.a === 0 || e.a === e.b ? [0] : [0, Math.round(1200 * Math.log2(hi / lo)) / 100];
  const dur = e.end - e.t + 0.35;
  return [{ type: "pad", bus: "sfx", dur, root, chord, gain: SND.tone.gain * (e.a === 0 ? 0.8 : 1), brightness: SND.tone.brightness, attack: 0.25, release: 0.35 }];
};
const VOICES = {
  power: () => [{ type: "blip", dur: 0.07, notes: [0, 7], pitch: 0.9, gain: 0.3 }, { type: "click", dur: 0.03, gain: 0.4 }],
  gain: (e) => [{ type: "whir", dur: e.dur, hz: 140, hz2: 260, gain: 0.12 }],
  phase: (e) => [{ type: "servo", dur: e.dur, hz: 90, hz2: 150, grit: 0.1, gain: 0.08 }],
  tick: () => [{ type: "tick", dur: 0.02, pitch: 1.4, gain: SND.tick.gain }],
  click: (e) => [
    { type: "clack", dur: 0.1, pitch: 0.9, gain: SND.click.gain },
    { type: "click", dur: 0.03, pitch: 1.2, gain: 0.35 },
    ...(e.i === 2 ? [{ type: "chime", dur: 1.8, notes: 4, pitch: 1.0, gain: 0.22 }] : []),
  ],
  tone: tonePad,
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 143 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "xy.js: XY-mode Lissajous plan — beam (Ax·sin(a·u+φ), Ay·sin(b·u)), u = 2π∫f0 (closed form), afterglow = the last Δ of u redrawn per pixel; ratio stages morph by mixing two closed figures; knot phases drift through the open phase (b·φ ≢ δ mod π).",
  planHash: PLAN_HASH_NOW,
  knotOpenness: KNOT_OPEN,
  framing: FRAMING.ok ? "ok (screen never under the caption plate; knobs + strips in frame 3.9–9.5 s)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
