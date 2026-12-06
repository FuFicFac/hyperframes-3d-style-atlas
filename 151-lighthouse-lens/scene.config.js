// scene.config.js — 151-lighthouse-lens: "One flame, twenty miles" (style "lighthouse-lens").
// Plain data + the style's pure planner (rings.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: the mantle's ignition stutter, the
// lens lowering and seating, one marimba note per prism ring as its ray levels in the cutaway, the dusk cut, and the
// flare when a beam's azimuth passes the boat's bearing.
// World: sea at y = 0; the lantern floor at 22 m; the lamp (focal point) at (0, 23.5, 0). Lens-local coordinates have
// the lamp at the origin; panel k's axis points along (cos A, 0, sin A), A = rot + k * 90 deg.
import { STYLE_SPEC as S } from "./_atlas/styles/lighthouse-lens/spec.js";
import { createPlan, fingerprint, maxExitError, LENS, PROFILE, beamHalfAngle } from "./_atlas/styles/lighthouse-lens/rings.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "151-lighthouse-lens";
export const STYLE = "lighthouse-lens";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 151: times + labels verbatim)
export const BEATS = [
  { id: "lamp", t: 0, dur: 3, label: "One lamp, light everywhere", lines: ["One lamp,", "light everywhere"] },
  { id: "rings", t: 3, dur: 3, label: "Rings of glass, like steps", lines: ["Rings of glass,", "like steps"] },
  { id: "level", t: 6, dur: 3, label: "Each ring levels the light", lines: ["Each ring levels", "the light"] },
  { id: "beam", t: 9, dur: 3, label: "It all leaves as one beam", lines: ["It all leaves", "as one beam"] },
  { id: "sea", t: 12, dur: 3, label: "Seen from miles out at sea", lines: ["Seen from miles", "out at sea"] },
];
for (const b of BEATS) {
  if (b.label.length > 26) throw new Error(`151: label too long: ${b.label}`);
  if (b.lines.join(" ") !== b.label) throw new Error(`151: wrapped label differs: ${b.label}`);
}
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below, STARTING at the beat (a label never runs ahead of its picture).
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].lines, b: b.lines, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.lines, b: null, u: 0 };
};

// ---------------------------------------------------------------- shots that the plan depends on
const LAMP = [0, S.tower.lampY, 0];
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const polar = (az, r, y) => [r5(r * Math.cos(az)), r5(y), r5(r * Math.sin(az))];
// beat 5: a boat out on the water, bearing AZ5 from the tower; the flare lands when a beam's azimuth crosses it
const AZ5 = 1.92;
export const T_FLASH = 13.75;

// ---------------------------------------------------------------- the plan (rings.js)
export const PLAN = createPlan({
  ignite: { t: 0.12, step: 1 / 30, table: [0.35, 0.05, 0.7, 0.2, 0.9, 0.55, 1] },
  fan: { t0: 0.2, t1: 1.6 },
  drop: { t0: 1.9, t1: 3.7, h: 1.05 },
  front3: { t0: 3.75, t1: 4.9 },
  section: { t0: 6.0, t1: 9.0 },
  sectionFront: { t0: 6.05, t1: 6.65 },
  snap: { t0: 6.8, step: 0.14, dur: 0.32 },
  dusk: 9.0,
  spin: { t0: 9.0, t1: 15.0, rate0: 0.06, rate1: 0.4, aim: { t: T_FLASH, angle: AZ5 } },
  rays: { seed: 151, perRing: 1, spill: 1 },
  fanRays: { seed: 7, count: 60 },
  extraEvents: [
    { kind: "cut", t: 12.0 },
    { kind: "sea", t: 9.0, dur: 6.0 },
    { kind: "sweep", t: 9.4, dur: 2.2 },
    { kind: "flare", t: T_FLASH },
  ],
});
export const PLAN_HASH = "27bdbb52"; // recorded from Node; the page recomputes it and throws on a mismatch
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__lensHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`151-lighthouse-lens: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the traced rays must leave level: gate on the measured exit angles
export const EXIT_ERR = maxExitError(PLAN);
if (EXIT_ERR > 0.1) throw new Error(`151-lighthouse-lens: traced exit error ${EXIT_ERR.toFixed(3)} deg`);

// ---------------------------------------------------------------- camera: one move per beat, hard cuts at 6, 9 and 12
const fovIn = 46, fovOut = 38;
// beat 4: outside the lantern, looking out along the hero beam (panel 0 as it is mid-beat)
const AH = PLAN.panelAngle(0, 10.5);
const B4a = { pos: polar(AH + 2.3, 7.5, 24.1), target: [r5(14 * Math.cos(AH - 0.1)), 22.7, r5(14 * Math.sin(AH - 0.1))], fov: fovOut };
const B4b = { pos: polar(AH + 2.28, 7.1, 24.05), target: [r5(14 * Math.cos(AH - 0.06)), 22.75, r5(14 * Math.sin(AH - 0.06))], fov: fovOut };
// beat 5: from the water
const B5a = { pos: polar(AZ5, 56, 2.6), target: [0, 13.6, 0], fov: fovOut };
const B5b = { pos: polar(AZ5 + 0.035, 51, 3.0), target: [0, 13.4, 0], fov: fovOut };
// inside the lantern: camera on bearing az at radius r, looking at the lens axis; `shift` slides the whole view to the
// left (m) so the lens sits right of centre, clear of the caption plate (bottom-left)
const inside = (az, r, y, ty, shift = 0, fov = fovIn) => {
  const sx = -Math.sin(az) * shift, sz = Math.cos(az) * shift;
  const p = polar(az, r, y);
  return { pos: [r5(p[0] + sx), p[1], r5(p[2] + sz)], target: [r5(sx), ty, r5(sz)], fov };
};
export const CAMERA = [
  // beat 1: the bare lamp low in frame, the lens hanging above
  { t: 0, ...inside(1.3, 2.38, 23.62, 24.05, 0.3, 52) },
  { t: 2.2, ...inside(1.3, 2.3, 23.62, 24.0, 0.3, 52), ease: "inOutSine" },
  // follow the lens down, then orbit round it (beat 2)
  { t: 3.7, ...inside(1.22, 2.42, 23.55, 23.52, 0.6, 56), ease: "inOutSine" },
  { t: 5.98, ...inside(0.62, 2.42, 23.55, 23.52, 0.6, 56), ease: "inOutSine", path: "arc" },
  // beat 3: the cutaway, straight side-on (hard cut)
  { t: 5.999, pos: [0.735, 23.45, 1.95], target: [0.735, 23.45, 0], fov: fovIn },
  { t: 6.0, pos: [0.735, 23.45, 1.95], target: [0.735, 23.45, 0], fov: fovIn },
  { t: 8.999, pos: [0.72, 23.46, 1.86], target: [0.72, 23.46, 0], fov: fovIn, ease: "inOutSine" },
  // beat 4: dusk, outside
  { t: 9.0, ...B4a },
  { t: 11.999, ...B4b, ease: "inOutSine" },
  // beat 5: hero wide from the water
  { t: 12.0, ...B5a },
  { t: DURATION, ...B5b, ease: "inOutSine" },
];
export const SHOTS = { B4a, B4b, B5a, B5b, AH, AZ5 };

// ---------------------------------------------------------------- framing: the lens never under the caption plate
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const H2 = LENS.panelH / 2, Wd = LENS.f + 0.05;
const lensBox = (drop) => [[-Wd, LAMP[1] - H2 + drop, -Wd], [Wd, LAMP[1] + H2 + drop, Wd]];
export const FRAMING = framingReport((t) => {
  const out = [];
  if (t < 6) out.push({ id: "lamp", box: [[-0.03, LAMP[1] - 0.03, -0.03], [0.03, LAMP[1] + 0.03, 0.03]] });
  if (t >= 3.7 && t < 6) out.push({ id: "lens", box: lensBox(PLAN.dropAt(t)) });
  if (t >= 6 && t < 9) out.push({ id: "section", box: [[0.55, LAMP[1] - 0.58, 0], [0.75, LAMP[1] + 0.58, 0]] }, { id: "lamp", box: [[-0.03, LAMP[1] - 0.03, 0], [0.03, LAMP[1] + 0.03, 0]] });
  return out.map((r) => ({ ...r, required: true }));
}, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: fovIn, window: { x0: -0.96, x1: 0.96, y0: -0.96, y1: 0.96 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.LENS_NOGATE) {
  throw new Error(`151-lighthouse-lens framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const hz = (semi) => 330 * Math.pow(2, semi / 12);
const VOICES = {
  ignite: () => [
    { type: "click", dur: 0.03, pitch: 0.9, gain: SND.ignite.gain },
    { type: "whoosh", dir: "in", dur: 0.4, pitch: 1.5, q: 1.2, gain: 0.32 },
    { type: "hum", dur: 8.6, gain: 0.05, offset: 0.2 },
  ],
  flick: () => [{ type: "tick", dur: 0.02, pitch: 1.4, gain: 0.16 }],
  fan: (e) => [{ type: "sparkle", dur: 1.6, notes: 6, pitch: 1.2, gain: 0.16 }, { type: "whoosh", dir: "out", dur: e.dur, pitch: 0.9, gain: 0.14 }],
  lower: (e) => [{ type: "servo", dur: e.dur, hz: 85, hz2: 62, grit: 0.2, gain: 0.2 }],
  seat: () => [{ type: "thud", dur: 0.45, pitch: 0.8, gain: SND.seat.gain }, { type: "clack", dur: 0.12, pitch: 0.7, gain: 0.32, offset: 0.02 }],
  beams: () => [{ type: "chime", dur: 1.4, notes: 4, pitch: 0.9, gain: 0.18 }],
  cut: () => [{ type: "whoosh", dir: "in", dur: 0.45, pitch: 0.8, gain: 0.22, offset: -0.38 }],
  sweep: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.16 }],
  snap: (e) => [{ type: "marimba", dur: 0.9, hz: hz(SND.snap.notes[e.j]), decay: 0.25, gain: SND.snap.gain }],
  level: () => [{ type: "chime", dur: 1.8, notes: 5, pitch: 1.0, gain: 0.36 }],
  dusk: () => [{ type: "whoosh", dir: "out", dur: 0.9, pitch: 0.5, gain: 0.2 }],
  sea: (e) => [{ type: "rumble", dur: e.dur, pitch: 0.6, gain: SND.sea.gain }],
  flare: () => [
    { type: "riser", dur: 1.3, pitch: 0.9, gain: 0.16, offset: -1.3 },
    { type: "chime", dur: 1.6, notes: 6, pitch: 1.25, gain: 0.34 },
  ],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 151, pan: (e) => (e.kind === "snap" ? (e.j % 2 ? 0.2 : -0.2) : 0) }),
].map((v) => ({ ...v, gain: Math.round((v.gain ?? 1) * SND.master * 1e4) / 1e4 }));
export const DUCK = [];
export const NOTES = {
  mechanism: "rings.js: closed-form facet angles tan(phi) = n sin(beta) / (n cos(beta) - 1) marched into a Fresnel profile; rays traced exactly through it (entry, inside, facet, exit).",
  exitErrorDeg: Number(EXIT_ERR.toFixed(4)),
  beamHalfAngleDeg: Number((beamHalfAngle() * 180 / Math.PI).toFixed(3)),
  rings: PROFILE.rings.length,
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? "ok (lamp / lens / section never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
