// scene.config.js — 125-snow-globe: "Shake, then wait" (style "snow-globe").
// Plain data + the style's pure planner (flurry.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: two thuds as the globe tips, a rustle
// and a swish into the white-out, a soft music-box pluck for every 60th flake that comes to rest (in landing order),
// a chime when the lighthouse lens turns toward the viewer, and a last pluck for the very last flake.
// Globe-local frame = world frame when the globe is upright: base underside at the origin, dome centre (0, 1.04, 0), R 1.
import { STYLE_SPEC as S } from "./_atlas/styles/snow-globe/spec.js";
import { createFlurry, fingerprint, GLOBE, VILLAGE } from "./_atlas/styles/snow-globe/flurry.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, sampleCameraKeys, framingReport, pxRect, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "125-snow-globe";
export const STYLE = "snow-globe";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 125: times + labels verbatim)
export const BEATS = [
  { id: "world", t: 0, dur: 3, label: "A tiny world under glass" },
  { id: "shake", t: 3, dur: 3, label: "One shake stirs it all" },
  { id: "drift", t: 6, dur: 3, label: "Each flake drifts alone" },
  { id: "settle", t: 9, dur: 3, label: "Slowly, the storm settles" },
  { id: "still", t: 12, dur: 3, label: "Stillness, until next time" },
];
// exactly one label at all times: the old label rolls up and out of the plate as the new one rolls in from below;
// the roll ends just after the beat start.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: "", u: 0 };
};

// ---------------------------------------------------------------- camera: one move per beat, locked in beats 3-4
const fov = S.camera.fov;
const shot = (sub, o) => { const s = fitShot(sub, { fov, ...o }); return { pos: s.pos, target: s.target, fov }; };
// points on the visible dome (above the base seat) + the base rim
const domePts = [];
for (let i = 0; i <= 24; i++) for (let j = 0; j < 24; j++) {
  const th = (i / 24) * Math.PI, ph = (j / 24) * 2 * Math.PI;
  const p = [GLOBE.C[0] + GLOBE.R * Math.sin(th) * Math.cos(ph), GLOBE.C[1] + GLOBE.R * Math.cos(th), GLOBE.C[2] + GLOBE.R * Math.sin(th) * Math.sin(ph)];
  if (p[1] >= GLOBE.baseH) domePts.push(p);
}
const basePts = [];
for (let j = 0; j < 24; j++) { const a = (j / 24) * 2 * Math.PI; basePts.push([1.06 * Math.cos(a), 0, 1.06 * Math.sin(a)], [1.06 * Math.cos(a), 0.09, 1.06 * Math.sin(a)]); }
const LEFT = { x0: -0.95, x1: 0.2, y0: -0.95, y1: 0.95 };    // the subject lives left of the caption plate
const TIP = 0.26;
// the globe at both tip extremes (rotated about the base edge it leans on) - the shake shot must hold them
const tipped = (pts, a) => { const px = a > 0 ? -1.04 : 1.04, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y, z]) => [px + c * (x - px) - s * y, s * (x - px) + c * y, z]); };
const allPts = [...domePts, ...basePts];
const seatPts = [];
for (let j = 0; j < 24; j++) { const a = (j / 24) * 2 * Math.PI; seatPts.push([0.95 * Math.cos(a), 0.3, 0.95 * Math.sin(a)]); }
const CLOSE0 = shot({ pts: domePts }, { azimuth: 0.22, elevation: 0.14, fill: 1.0, window: LEFT });
const CLOSE1 = shot({ pts: domePts }, { azimuth: 0.14, elevation: 0.13, fill: 1.08, window: LEFT });
const WIDE = shot({ pts: [...allPts, ...tipped(allPts, TIP), ...tipped(allPts, -TIP)] }, { azimuth: 0.1, elevation: 0.16, fill: 0.97, window: LEFT });
// macro: inside the swirl, in front of the lighthouse
// the white-out clears while the camera leans in on the dome
const CLEAR = shot({ pts: [...domePts, ...seatPts] }, { azimuth: 0.16, elevation: 0.13, fill: 1.0, window: LEFT });
const MACRO = shot({ box: [[-0.55, 0.7, -0.3], [0.2, 1.45, 0.3]] }, { azimuth: 0.28, elevation: 0.08, fill: 1.0, window: { x0: -0.95, x1: 0.15, y0: -0.95, y1: 0.95 } });
// the village, a little higher so the roofs read
const VILL = shot({ box: [[-0.62, 0.55, -0.55], [0.62, 1.35, 0.62]] }, { azimuth: 0.05, elevation: 0.32, fill: 1.0, window: LEFT });
const HERO0 = shot({ pts: [...domePts, ...seatPts] }, { azimuth: -0.12, elevation: 0.12, fill: 1.0, window: LEFT });
const HERO1 = shot({ pts: [...domePts, ...seatPts] }, { azimuth: 0.08, elevation: 0.1, fill: 1.03, window: LEFT });
export const SHOTS = { CLOSE0, CLOSE1, WIDE, CLEAR, MACRO, VILL, HERO0, HERO1 };
export const CAMERA = [
  { t: 0, ...CLOSE0 },
  { t: 2.75, ...CLOSE1, ease: "inOutSine" },
  { t: 3.25, ...WIDE, ease: "inOutCubic" },
  { t: 4.45, ...WIDE },
  { t: 5.7, ...CLEAR, ease: "inOutSine" },
  { t: 6.0, ...CLEAR },
  { t: 6.6, ...MACRO, ease: "inOutCubic" },
  { t: 8.95, ...MACRO },
  { t: 9.6, ...VILL, ease: "inOutCubic" },
  { t: 11.95, ...VILL },
  { t: 12.7, ...HERO0, ease: "inOutCubic" },
  { t: DURATION, ...HERO1, ease: "inOutSine", path: "arc" },
];

// ---------------------------------------------------------------- the lighthouse lens: glints toward the camera
const LH = VILLAGE.lighthouse;
const bearingAt = (t) => { const c = sampleCameraKeys(CAMERA, t, { fov }); return Math.atan2(c.pos[2] - LH.z, c.pos[0] - LH.x); };
const LAMP_RATE = 0.75;
const LAMP_PHASE = bearingAt(1.2) - LAMP_RATE * 1.2;       // first glint at 1.2 s
const glints = [];
{
  // glint = the lens axis (either side) passes the camera bearing: scan the closed form at 1/120 s for maxima
  let prev = -2, prev2 = -2;
  for (let k = 0; k <= DURATION * 120; k++) {
    const t = k / 120;
    const c = Math.abs(Math.cos(LAMP_PHASE + LAMP_RATE * t - bearingAt(t)));
    if (k >= 2 && prev > prev2 && prev >= c && prev > 0.99) {
      const tg = Math.round(((k - 1) / 120) * 1000) / 1000;
      if (tg < 3.1 || tg > 9.2) glints.push(tg);   // not inside the white-out / the macro hold
    }
    prev2 = prev; prev = c;
  }
}

// ---------------------------------------------------------------- the plan (flurry.js)
export const PLAN = createFlurry({
  n: 2000, seed: 125,
  shake: { t0: 3.2, t1: 4.4, tips: 1, amp: TIP },
  lift: { spread: 0.3, dur: 0.5 },
  settle: { min: 0.9, span: 9.6, skew: 1.6, tMax: 14.85 },
  swirl: { omega: 2.4, tau: 1.7, spread: 0.35, up: [0.05, 0.35] },
  cloud: { yLo: 0.62, yHi: 1.9 },
  drift: { frac: 0.07, t0: 0.3, t1: 4.0 },
  milk: { in0: 3.3, in1: 3.95, out0: 4.6, out1: 5.9 },
  share: { roofs: 0.2, pines: 0.1 },
  size: [0.006, 0.013],
  hero: {
    n: 5, at: 7.5, until: 9.6, ghosts: 22, dt: 0.045, box: [[-0.7, 0.7, -0.4], [0.5, 1.5, 0.7]],
    // keep only flakes that stay in the open middle of the macro frame (left of the caption) for the whole beat
    accept: (pAt) => [6.6, 7.2, 7.8, 8.4, 9.0].every((tt) => {
      const [x, y, d] = projectPoint(MACRO, pAt(tt), { fov });
      return d > 0 && x > -0.75 && x < 0.1 && y > -0.55 && y < 0.75;
    }),
  },
  lamp: { rate: LAMP_RATE, phase: LAMP_PHASE, glints },
  sound: { every: 60 },
});
/** hero flakes + their dotted trails during the macro beat */
export const heroOn = (t) => Math.min(1, Math.max(0, (t - 6.35) / 0.5)) * Math.min(1, Math.max(0, (9.15 - t) / 0.45));
// The plan runs in Node (sound) and in the page (picture); its decisions must agree (integers + RNG only).
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__sgHash = PLAN_HASH_NOW;

// ---------------------------------------------------------------- framing check (camera replay; kit/framing.js)
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w, C.h);
export const FRAMING = framingReport((t) => {
  const R = [];
  if (t < 3.0 || t >= 12.7) R.push({ id: "dome", pts: domePts });
  if (t >= 6.6 && t < 8.95) R.push({ id: "lighthouse", box: [[LH.x - 0.09, 0.62, LH.z - 0.09], [LH.x + 0.09, 1.37, LH.z + 0.09]] });
  return R;
}, CAMERA, { duration: DURATION, fov, window: { x0: -1.06, x1: 1.0, y0: -1.12, y1: 1.12 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const VOICES = {
  lift: (e) => [
    { type: "paper", dur: e.dur + 0.6, density: 0.9, pitch: 1.6, gain: SND.swish.gain * 0.9 },
    { type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.swish.gain },
  ],
  tip: (e) => [
    { type: "thud", dur: 0.4, pitch: 0.75 + 0.1 * e.k, gain: SND.tip.gain },
    { type: "whoosh", dir: "out", dur: 0.45, pitch: 1.1, gain: SND.swish.gain * 0.8 },
  ],
  whiteout: (e) => [{ type: "riser", dur: e.dur, pitch: 1.4, gain: 0.16 }, { type: "chime", dur: 1.8, sparkle: 0.9, notes: 8, pitch: 1.6, gain: 0.22, offset: e.dur * 0.8 }],
  clear: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.6, q: 0.7, gain: 0.18 }],
  land: (e) => [{ type: "pluck", dur: 1.1, hz: 392 * Math.pow(2, PENTA[(e.j * 7) % PENTA.length] / 12), decay: 0.9, bright: 0.45, gain: SND.pluck.gain * (e.roof ? 1.0 : 0.8) }],
  preland: () => [{ type: "pluck", dur: 1.0, hz: 784, decay: 0.8, bright: 0.4, gain: SND.pluck.gain * 0.6 }],
  last: () => [{ type: "pluck", dur: 1.4, hz: 523.25, decay: 1.2, bright: 0.5, gain: SND.pluck.gain * 1.1 }],
  glint: () => [{ type: "chime", dur: 1.3, sparkle: 0.6, notes: 4, pitch: 2.0, gain: SND.glint.gain }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 125, pan: (e) => (e.kind === "land" ? (((e.j * 37) % 17) / 16 - 0.5) * 0.6 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "flurry.js plans every flake backwards from its resting spot: seeded surface + point + settle time, then a closed-form decaying swirl + terminal fall that ends exactly there; caps = settled fraction per surface; glass = same-frame pre-render, refracted as a water lens.",
  planHash: PLAN_HASH_NOW,
  glints,
  framing: FRAMING.ok ? `ok (worst ${JSON.stringify(FRAMING.worst)})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
