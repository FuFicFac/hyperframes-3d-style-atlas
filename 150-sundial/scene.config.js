// scene.config.js — 150-sundial: "Time, told by a shadow" (style "sundial").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: one soft marimba note each time the gnomon's
// shadow edge reaches an engraved hour line (computed crossings), a chime when it lands on X (the wow) and at noon.
// World: the dial face is the plane y = DIAL.y; dial-local x = east, -z = north. The day: 06:27 -> 17:30 solar time
// (latitude 40 N, declination +15 deg) on a monotone cubic with near-holds at 10:00 and noon.
import { STYLE_SPEC as S } from "./_atlas/styles/sundial/spec.js";
import { createDay, fingerprint, DIAL, GNOMON_H, hourLine, sun } from "./_atlas/styles/sundial/sunpath.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect, screenExtent, sampleCameraKeys } from "./_atlas/kit/framing.js";

export const ID = "150-sundial";
export const STYLE = "sundial";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 150: times + labels verbatim)
export const BEATS = [
  { id: "morning", t: 0, dur: 3, label: "Morning: a long shadow" },
  { id: "climb", t: 3, dur: 3, label: "The sun climbs, it shrinks" },
  { id: "edge", t: 6, dur: 3, label: "The edge marks the hour" },
  { id: "noon", t: 9, dur: 3, label: "Noon: shortest of the day" },
  { id: "evening", t: 12, dur: 3, label: "A clock that never ticks" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`150: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plaque while the new one
// rolls in from below (a quick expo crossing), so the new label is fully in by b.t + LAG.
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

// ---------------------------------------------------------------- the day (sunpath.js)
export const WOW_T = 7.3; // the shadow edge lands exactly on the X (10 o'clock) line
export const NOON_T = 9.15;
export const PLAN = createDay({
  duration: DURATION,
  keys: [[0, 6.45], [3.0, 6.98], [5.3, 7.55], [6.3, 9.62], [WOW_T, 10.0], [7.9, 10.03], [NOON_T, 12.0], [11.4, 12.03], [13.1, 17.0], [15, 17.5]],
});
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__sunHash = PLAN_HASH_NOW;
// the wow must be a real crossing of the X line at WOW_T, and noon at NOON_T
const cx = PLAN.crossings.find((c) => c.hour === 10), cn = PLAN.crossings.find((c) => c.hour === 12);
if (!cx || Math.abs(cx.t - WOW_T) > 1e-3 || !cn || Math.abs(cn.t - NOON_T) > 1e-3) throw new Error(`150: crossings off ${JSON.stringify(PLAN.crossings)}`);

// ---------------------------------------------------------------- camera: one move per beat, still-ish holds
const fov = S.camera.fov;
const Y = DIAL.y;
const ring = (r, n = 36, y = Y) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [r * Math.cos(a), y, r * Math.sin(a)]; });
const APEX = [0, Y + GNOMON_H, DIAL.backZ];
const DIALPTS = [...ring(DIAL.R), APEX];
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const key = (k) => ({ pos: k.pos.map(r5), target: k.target.map(r5), fov: k.fov });
// beat 1: three-quarter from the south-south-east, the dial filling the frame, the long shadow running off to the west
const S1a = key(fitShot(DIALPTS, { azimuth: 0.5, elevation: 0.7, fov: 26, fill: 1, window: { x0: -0.97, x1: 0.97, y0: -2.0, y1: 0.6 } }));
const S1b = key(fitShot(DIALPTS, { azimuth: 0.42, elevation: 0.74, fov: 26, fill: 1, window: { x0: -1.02, x1: 1.02, y0: -2.1, y1: 0.62 } }));
// beat 2: low wide from the west-north-west looking toward the rising sun: dial + plinth against the sky, the sun and
// the day's dotted arc above, the plinth's long ground shadow running toward us and shrinking
const lookAt = (pos, dirAz, pitch, f) => ({ pos, target: [pos[0] + Math.sin(dirAz) * Math.cos(pitch), pos[1] + Math.sin(pitch), pos[2] + Math.cos(dirAz) * Math.cos(pitch)], fov: f });
const F2 = (az, back, side, h, pitch, f) => { const fx = Math.sin(az), fz = Math.cos(az), rx = -fz, rz = fx; return lookAt([-back * fx + side * rx, Y + h, -back * fz + side * rz], az, pitch, f); };
const S2a = key(F2(2.14, 0.9, 0.24, 0.22, 0.17, 62));
const S2b = key(F2(2.1, 0.84, 0.24, 0.32, 0.08, 62));
// beat 3: macro on the X line and numeral, seen from the centre side (numeral upright), the edge sliding onto the line
const L10 = hourLine(10);
const XT = [L10.end[0] * 0.96, Y, L10.end[2] * 0.96];
const macro = (az, el, d, f) => key({ pos: [XT[0] + d * Math.sin(az) * Math.cos(el), Y + d * Math.sin(el), XT[2] + d * Math.cos(az) * Math.cos(el)], target: [XT[0] - 0.012, Y, XT[2] - 0.02], fov: f });
const S3a = macro(0.2, 0.98, 0.44, 35);
const S3b = macro(0.2, 1.0, 0.4, 35);
// beat 4: near top-down, north up, the short noon shadow on the split noon line
const NORTH = [...ring(DIAL.R).filter((p) => p[2] <= 0.02), [0, Y, DIAL.rootZ + 0.04]];
const S4a = key(fitShot(NORTH, { azimuth: 0, elevation: 1.5, fov, fill: 1, window: { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.64 } }));
const S4b = key(fitShot(NORTH, { azimuth: 0, elevation: 1.52, fov, fill: 1, window: { x0: -1.0, x1: 1.0, y0: -0.93, y1: 0.66 } }));
// beat 5: the hero three-quarter from the south-west in late gold light, the shadow long to the east
const S5a = key(fitShot(DIALPTS, { azimuth: -0.74, elevation: 0.7, fov: 26, fill: 1, window: { x0: -0.97, x1: 0.97, y0: -2.0, y1: 0.6 } }));
const S5b = key(fitShot(DIALPTS, { azimuth: -0.68, elevation: 0.72, fov: 26, fill: 1, window: { x0: -1.0, x1: 1.0, y0: -2.05, y1: 0.62 } }));
export const SHOTS = { S1a, S1b, S2a, S2b, S3a, S3b, S4a, S4b, S5a, S5b };
export const CAMERA = [
  { t: 0, ...S1a },
  { t: 2.2, ...S1b, ease: "inOutSine" },
  { t: 3.2, ...S2a, ease: "inOutCubic", path: "arc" },
  { t: 5.2, ...S2b, ease: "inOutSine" },
  { t: 6.2, ...S3a, ease: "inOutCubic" },
  { t: 8.4, ...S3b, ease: "inOutSine" },
  { t: 9.25, ...S4a, ease: "inOutCubic" },
  { t: 11.4, ...S4b, ease: "inOutSine" },
  { t: 12.9, ...S5a, ease: "inOutCubic", path: "arc" },
  { t: DURATION, ...S5b, ease: "inOutSine" },
];
export const MOVES = [[2.2, 3.2], [5.2, 6.2], [8.4, 9.25], [11.4, 12.9]];
// the day's arc is drawn on the sky only while the wide sun shot is up
export const arcAt = (t) => Math.min(1, Math.max(0, (t - 2.7) / 0.5)) * Math.min(1, Math.max(0, (5.6 - t) / 0.4));

// ---------------------------------------------------------------- framing check: key detail never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.cx - C.w / 2 - 6, C.y - 6, C.w + 12, C.h + 12);
const GN = [[0, Y, DIAL.rootZ], [0, Y, DIAL.backZ], APEX];
const XLINE = [XT, [L10.end[0] * 0.8, Y, L10.end[2] * 0.8], [L10.end[0] * 1.15, Y, L10.end[2] * 1.15]];
export const FRAMING = framingReport([
  { id: "gnomon", pts: GN, required: true, from: 0, to: 2.2 },
  { id: "gnomon1", pts: GN, required: true, from: 3.2, to: 5.2 },
  { id: "gnomon2", pts: GN, required: true, from: 9.3, to: 11.4 },
  { id: "gnomon3", pts: GN, required: true, from: 12.9, to: DURATION },
  { id: "xline", pts: XLINE, required: true, from: 6.2, to: 8.4 },
], CAMERA, { duration: DURATION, drift: S.camera.drift, fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.SUN_NOGATE) throw new Error(`150-sundial framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's hour crossings + camera moves
const SND = S.sound;
const NOTE = { 7: 0, 8: 2, 9: 4, 10: 7, 11: 9, 12: 12, 13: 7, 14: 9, 15: 12, 16: 14, 17: 16 }; // pentatonic-ish climb
const VOICES = {
  hour: (e) => {
    const semis = NOTE[e.hour] ?? 0, hz = 392 * Math.pow(2, semis / 12);
    const fast = e.hour > 12 && e.hour < 17;
    return [
      { type: "marimba", hz, decay: fast ? 0.18 : 0.3, gain: SND.hour.gain * (fast ? 0.7 : 1) },
      ...(e.hour === 10 ? [{ type: "chime", dur: 1.8, pitch: 1.0, notes: 4, gain: 0.42 }, { type: "marimba", hz: hz / 2, decay: 0.5, gain: 0.3, offset: 0.02 }] : []),
      ...(e.hour === 12 ? [{ type: "chime", dur: 2.2, pitch: 0.75, notes: 5, gain: 0.28 }, { type: "marimba", hz: 196, decay: 0.6, gain: 0.32, notes: [0, 7], step: 0.08 }] : []),
      ...(e.hour === 17 ? [{ type: "marimba", hz: 196, decay: 0.7, gain: 0.3, notes: [0, 4, 7], step: 0.11 }] : []),
    ];
  },
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.move.gain }],
};
export const EVENTS = [...PLAN.events, ...MOVES.map(([a, b]) => ({ kind: "move", t: a, dur: b - a }))].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 150, pan: (e) => (e.kind === "hour" ? Math.max(-0.5, Math.min(0.5, (e.hour - 12) * 0.08)) : 0) }),
];
export const DUCK = [];

// ---------------------------------------------------------------- notes (export-spec) + a fill report for the log
const fillAt = (t) => {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const e = screenExtent(cam, ring(DIAL.R, 48), { aspect: 16 / 9 });
  return { t, x: e.x.map((v) => +v.toFixed(2)), y: e.y.map((v) => +v.toFixed(2)) };
};
export const NOTES = {
  mechanism: "sunpath.js: closed-form sun vector (lat 40 N, decl +15 deg) on a monotone-cubic solar clock; hour lines from tan(theta) = sin(lat) tan(H), proven equal to the projected style shadow; the face shader ray-tests the gnomon plate per pixel.",
  planHash: PLAN_HASH_NOW,
  crossings: PLAN.crossings,
  sunAtWow: sun(10),
  framing: FRAMING.ok ? "ok (gnomon / X line never under the caption, inside the safe area)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  dialExtent: [0.5, 2, 4, 7, 10, 14].map(fillAt),
};
