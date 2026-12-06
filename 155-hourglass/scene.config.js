// scene.config.js — 155-hourglass: "Time you can pour" (style "hourglass").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the lift and turn, the landing thud, the slump, a
// sand hiss per stretch of stream (brighter in the time-lapse), grain ticks in the slow-motion macro, a rustle per
// avalanche, ticks for the last rolling grains and a chime when the top bulb is empty.
// World: the hourglass stands on the shelf at the origin, neck centre at y = HALF (0.134 m); the wall is at z = -0.18.
import { STYLE_SPEC as S } from "./_atlas/styles/hourglass/spec.js";
import { createPlan, fingerprint, GLASS, HALF, rOuter } from "./_atlas/styles/hourglass/pour.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { rng } from "./_atlas/kit/time.js";

export const ID = "155-hourglass";
export const STYLE = "hourglass";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 155: times + labels verbatim)
export const BEATS = [
  { id: "flip", t: 0, dur: 3, label: "Flip it: time starts now", lines: ["Flip it:", "time starts now"] },
  { id: "stream", t: 3, dur: 3, label: "A thin stream, steady pace", lines: ["A thin stream,", "steady pace"] },
  { id: "pit", t: 6, dur: 3, label: "A pit above, a hill below", lines: ["A pit above,", "a hill below"] },
  { id: "slip", t: 9, dur: 3, label: "The hill slips as it grows", lines: ["The hill slips", "as it grows"] },
  { id: "last", t: 12, dur: 3, label: "The last grain: time is up", lines: ["The last grain:", "time is up"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`155: wrapped label differs: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (pour.js)
export const T_END = 12.5; // the top bulb runs dry
export const PLAN = createPlan({
  duration: DURATION,
  seed: 155,
  fill: 0.42,
  flip: { t0: 0.08, t1: 1.0, rise: 0.3, downAt: 0.82, land: 1.12, lift: 0.045, settle: 0.004 },
  slump: [1.12, 1.42],
  // sim-clock rate keys (1 = real time): slow-motion macro in beat 2, time-lapse ramp in beat 4, real time at the end
  rate: [[1.42, 0], [1.5, 1], [3.2, 1], [3.8, 0.3], [5.0, 0.3], [6.0, 1], [9.0, 1], [10.0, 9], [11.2, 9], [11.85, 1], [15, 1]],
  tEnd: T_END,
  stream: { n: 700, v0: 0.1, dv: 0.04, spread: 0.0017, lat: 0.006, y0: -0.004, g: 9.81, maxAge: 0.2, thin: 0.55 },
  pit: { depth: 0.036, grow: 0.12, frac: 0.72, radius: 0.98 },
  avalanches: [
    { t: 7.35, dur: 0.6, fade: 0.8, amp: 0.004, phi: 0.3 },
    { t: 8.82, dur: 0.6, fade: 0.7, amp: 0.006, phi: 0.15 },
    { t: 9.75, dur: 0.55, fade: 0.7, amp: 0.006, phi: 0.7 },
    { t: 10.4, dur: 0.55, fade: 0.7, amp: 0.0065, phi: -0.25 },
    { t: 11.0, dur: 0.55, fade: 0.7, amp: 0.0065, phi: 0.4 },
    { t: 11.6, dur: 0.6, fade: 0.8, amp: 0.006, phi: -0.45 },
    { t: 13.2, dur: 0.65, fade: 0.9, amp: 0.005, phi: 0.5 },
    { t: 14.05, dur: 0.75, fade: 0.9, amp: 0.005, phi: 0.05 },
  ],
  rollers: [
    { t: 13.4, dur: 0.9, phi: 0.5, s: 2.6 },
    { t: 13.85, dur: 0.95, phi: 0.15, s: 2.8 },
    { t: 14.2, dur: 0.75, phi: -0.35, s: 2.4 },
    { t: 14.45, dur: 0.55, phi: 0.3, s: 2.2 },
  ],
  extraEvents: (() => {
    const r = rng(1553), out = [];
    for (let t = 3.55; t < 5.7; t += r.range(0.09, 0.2)) out.push({ kind: "tick", t: Math.round(t * 1000) / 1000, p: r.range(0.8, 1.4) });
    out.push({ kind: "move", t: 2.55, dur: 1.0 }, { kind: "move", t: 5.0, dur: 1.05 }, { kind: "move", t: 8.75, dur: 0.8 }, { kind: "move", t: 11.6, dur: 0.95 });
    return out;
  })(),
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "bec417ff";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__hourglassHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`155-hourglass: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// volume conservation by construction: top + bottom = V0 at every sampled t (sand in flight ignored)
export const VOLUME_CHECK = [2, 6, 9, 10.5, 12].map((t) => { const v = PLAN.volumes(t); return Math.round(((v.top + v.bottom) / v.V0) * 1000) / 1000; });
if (VOLUME_CHECK.some((x) => Math.abs(x - 1) > 0.01)) throw new Error(`155-hourglass: volume not conserved ${VOLUME_CHECK}`);

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const NY = HALF; // neck height at rest
const shot = (y, viewH, ndcX, { el = 0.1, az = 0.18 } = {}) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const halfW = (viewH / 2) * (16 / 9);
  const right = [Math.cos(az), 0, -Math.sin(az)];
  const target = [-right[0] * ndcX * halfW, y, -right[2] * ndcX * halfW];
  const pos = [target[0] + dist * Math.sin(az) * Math.cos(el), y + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)];
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return { pos: pos.map(r5), target: target.map(r5), fov };
};
const S1 = shot(NY + 0.035, 0.31, 0.27, { el: 0.1, az: 0.16 });
const S1b = shot(NY + 0.0, 0.25, 0.27, { el: 0.1, az: 0.16 });
const S2 = shot(NY - 0.003, 0.044, 0.17, { el: 0.06, az: 0.14 });
const S2b = shot(NY - 0.003, 0.04, 0.17, { el: 0.06, az: 0.14 });
const S3 = shot(NY + 0.016, 0.27, 0.28, { el: 0.42, az: 0.2 });
const S3b = shot(NY + 0.014, 0.26, 0.28, { el: 0.42, az: 0.2 });
const S4 = shot(NY - 0.062, 0.165, 0.3, { el: 0.14, az: 0.22 });
const S5 = shot(NY - 0.026, 0.215, 0.27, { el: 0.15, az: 0.22 });
const S5b = shot(NY - 0.03, 0.2, 0.27, { el: 0.15, az: 0.22 });
export const SHOTS = { S1, S1b, S2, S2b, S3, S3b, S4, S5, S5b };
export const CAMERA = [
  { t: 0, ...S1 },
  { t: 1.2, ...S1 },
  { t: 2.5, ...S1b, ease: "inOutSine" },
  { t: 3.6, ...S2, ease: "inOutCubic" },
  { t: 5.0, ...S2b, ease: "linear" },
  { t: 6.05, ...S3, ease: "inOutCubic" },
  { t: 8.75, ...S3b, ease: "linear" },
  { t: 9.55, ...S4, ease: "inOutCubic" },
  { t: 11.6, ...S4 },
  { t: 12.55, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5b, ease: "inOutSine" },
];

// ---------------------------------------------------------------- framing check: the glass never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const ringPts = (yLocal, r, flip) => {
  const pts = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const c = Math.cos(flip.angle), s = Math.sin(flip.angle);
    pts.push([x * c - yLocal * s, HALF + flip.lift + x * s + yLocal * c, z]);
  }
  return pts;
};
// the macro (beat 2): the camera sits a few cm from the neck, the bulbs are wider than the frame (their far edges run
// under the plate and past the camera): only the stream is checked there.
const MACRO = [2.9, 6.0];
const bands = [];
for (let y = -GLASS.Hb; y < GLASS.Hb - 1e-9; y += 0.014) {
  const yy = y, y2 = y + 0.014;
  const pts = (t) => { const fl = PLAN.flipAt(t); return [...ringPts(yy, rOuter(yy), fl), ...ringPts(y2, rOuter(y2), fl)]; };
  bands.push({ id: `glass${Math.round(y * 1000)}`, required: true, from: 0, to: MACRO[0], pts });
  bands.push({ id: `glass${Math.round(y * 1000)}b`, required: true, from: MACRO[1], to: DURATION, pts });
}
// the stream (neck to cone apex) must never be under the plate, at any time.
bands.push({ id: "stream", required: true, pts: (t) => { const fl = PLAN.flipAt(t); return fl.angle > 0.01 ? [] : [[0, HALF + fl.lift - 0.004, 0], [0, HALF + fl.lift - PLAN.apexS(PLAN.fAt(t)), 0]]; } });
export const FRAMING = framingReport(bands.map((b) => ({ ...b, pts: (t) => { const p = b.pts(t); return p.length ? p : [[0, HALF, 0]]; } })), CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.HOURGLASS_NOGATE) {
  throw new Error(`155-hourglass framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  lift: () => [{ type: "click", dur: 0.03, pitch: 0.7, gain: 0.25 }],
  turn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.8, q: 1.2, gain: 0.32 }],
  land: () => [{ type: "thud", dur: 0.4, pitch: 0.9, gain: SND.land.gain }, { type: "clack", dur: 0.1, pitch: 0.6, gain: 0.3 }],
  slump: (e) => [{ type: "rustle", dur: e.dur, density: 0.8, pitch: 0.7, gain: 0.38 }],
  hiss: (e) => [{ type: "rustle", dur: e.dur, density: 0.95, pitch: 1.1 + Math.min(e.rate, 9) * 0.05, gain: SND.hiss.gain * (0.55 + 0.45 * Math.min(1, e.rate / 4)) }],
  tick: (e) => [{ type: "tick", dur: 0.015, pitch: e.p * 1.6, gain: SND.tick.gain }],
  slide: (e) => [{ type: "rustle", dur: e.dur + 0.2, density: 0.7, pitch: 0.55, gain: SND.slide.gain }],
  roll: (e) => [0, 0.22, 0.4, 0.55, 0.68].map((o, i) => ({ type: "tick", dur: 0.012, pitch: 1.4 - i * 0.08, gain: 0.12, offset: o * e.dur })),
  last: () => [{ type: "tick", dur: 0.02, pitch: 1.2, gain: 0.22 }, { type: "chime", dur: 2.0, pitch: 0.9, notes: 4, gain: 0.3, offset: 0.08 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.13 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 155 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "pour.js: constant mass flow in a planned sim clock; top level + pit and bottom cone (angle of repose) solved from volume by bisection on exact slices; ballistic grains; seeded avalanches.",
  planHash: PLAN_HASH_NOW,
  volumeCheck: VOLUME_CHECK,
  framing: FRAMING.ok ? "ok (glass never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
