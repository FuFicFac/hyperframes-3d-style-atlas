// scene.config.js — 127-soap-film: "Colour from thickness" — a draining soap film (style "soap-film").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a wet lift out of the tray, drips landing,
// the inset sliding in and out, a shimmer as the bands appear, a riser as the black film spreads, the pop, the crackle
// of the rim crossing the film and droplets pattering into the tray.
// World: the tray's liquid surface is y = 0; the wand ends upright with its loop centre at y = PLAN.pose(15).cy, film
// in the plane z = 0 facing +z.
import { STYLE_SPEC as S } from "./_atlas/styles/soap-film/spec.js";
import { createPlan, fingerprint } from "./_atlas/styles/soap-film/film.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "127-soap-film";
export const STYLE = "soap-film";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 127: times + labels verbatim)
export const BEATS = [
  { id: "dip", t: 0, dur: 3, label: "Dip a wire in soapy water" },
  { id: "thin", t: 3, dur: 3, label: "The film is thinner on top" },
  { id: "colour", t: 6, dur: 3, label: "Thickness sets the colour" },
  { id: "slide", t: 9, dur: 3, label: "Bands slide as it drains" },
  { id: "pop", t: 12, dur: 3, label: "Too thin: black, then pop" },
];
// exactly one label at all times: at a beat change the old label rolls UP and out of the plate while the new one rolls
// in from below; the roll (S.caption.roll s) ends just after the beat start.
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

// ---------------------------------------------------------------- the plan (film.js)
export const PLAN = createPlan({ duration: DURATION });
// The plan runs in Node (sound) and in the page (picture); its event times must agree. Recorded from this code in
// Node and headless Chrome; any other value fails here in BOTH environments.
export const PLAN_HASH = "1d967ccd-32";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__soapHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.SOAP_RECORD) {
  throw new Error(`127-soap-film: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const shot = (sub, o) => { const s = fitShot(sub, { fov, ...o }); return { pos: s.pos, target: s.target, fov }; };
const L = PLAN.loop, cy = PLAN.pose(DURATION).cy, T = S.tray;
const FILMBOX = { box: [[-L.a - 0.03, cy - L.b - 0.03, -0.02], [L.a + 0.03, cy + L.b + 0.03, 0.02]] };
const CAPWIN = { x0: -0.92, x1: 0.92, y0: -0.6, y1: 0.9 };
// beat 1: the whole tray from above-front, then the tray + the rising wand, then the film head-on
const TRAY0 = shot({ box: [[-T.w / 2, T.floorY, -T.d / 2], [T.w / 2, 0.05, T.d / 2]] }, { azimuth: 0, elevation: 0.82, fill: 0.98, window: { x0: -0.94, x1: 0.94, y0: -0.6, y1: 0.86 } });
const RISE = shot({ box: [[-T.w / 2, T.floorY, -T.d / 2], [T.w / 2, 1.2, 0.4]] }, { azimuth: 0, elevation: 0.3, fill: 0.98, window: { x0: -0.94, x1: 0.94, y0: -0.6, y1: 0.88 } });
const FULL = shot(FILMBOX, { azimuth: 0, elevation: 0.03, fill: 0.99, window: CAPWIN });
// beat 2: the film turned a little and moved left, the cutaway inset on the right
const SIDEWIN = { x0: -0.93, x1: 0.3, y0: -0.56, y1: 0.88 };
const SIDE = shot(FILMBOX, { azimuth: 0.2, elevation: 0.04, fill: 0.99, window: SIDEWIN });
// beat 4: a slow push in on the middle of the film (bands sliding past)
const PUSH = shot({ box: [[-0.76, cy - 0.44, 0], [0.76, cy + 0.42, 0]] }, { azimuth: 0, elevation: 0.02, fill: 1.0, window: { x0: -0.95, x1: 0.95, y0: -0.62, y1: 0.95 } });
export const SHOTS = { TRAY0, RISE, FULL, SIDE, PUSH };
export const CAMERA = [
  { t: 0, ...TRAY0 },
  { t: 1.5, ...RISE, ease: "inOutSine" },
  { t: 2.85, ...FULL, ease: "inOutCubic" },
  { t: 2.95, ...FULL },
  { t: 3.55, ...SIDE, ease: "inOutCubic" },
  { t: 5.65, ...SIDE },
  { t: 6.2, ...FULL, ease: "inOutCubic" },
  { t: 9.0, ...FULL },
  { t: 12.0, ...PUSH, ease: "inOutSine" },
  { t: 12.75, ...FULL, ease: "inOutCubic" },
  { t: DURATION, ...FULL },
];

// ---------------------------------------------------------------- framing check (camera replay; kit/framing.js)
const C = S.caption;
const plateW = (label) => Math.round(C.h * 0.28 * 3 + C.h * 0.5 * 1.5 + 0.56 * (C.cap / C.capRatio) * label.length);
export const CAPTION_RECT = pxRect(C.x + 6, C.y + 6, Math.max(...BEATS.map((b) => plateW(b.label))), C.h);
const CAPTION_KEEPOUT = BEATS.map((b, i) => ({ id: `caption${i + 1}`, ...pxRect(C.x + 6, C.y + 6, plateW(b.label), C.h), from: b.t, to: b.t + b.dur }));
const I = S.inset;
const INSET_KEEPOUT = { id: "inset", ...pxRect(I.x, I.y, I.w, I.h), from: 3.55, to: 5.65 };
export const FRAMING = framingReport((t) => {
  const R = [];
  if ((t >= 2.85 && t < 2.95) || (t >= 6.2 && t < 9.0) || t >= 12.75) R.push({ id: "film", ...FILMBOX });
  if (t >= 3.55 && t < 5.65) R.push({ id: "filmSide", ...FILMBOX });
  return R;
}, CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -1.0, x1: 1.0, y0: -1.0, y1: 1.0 }, keepOut: [...CAPTION_KEEPOUT, INSET_KEEPOUT] });
if (!FRAMING.ok && !globalThis.process?.env?.SOAP_NOGATE) {
  throw new Error(`127-soap-film framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  lift: (e) => [
    { type: "squish", dur: 0.4, pitch: 0.8, gain: 0.35 },
    { type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.8, gain: 0.16 },
  ],
  emerge: (e) => [{ type: "chime", dur: e.dur + 0.6, pitch: 1.6, sparkle: 0.7, notes: 5, gain: 0.22 }],
  drip: (e) => [{ type: "bubble", dur: 0.1, pitch: 0.9 + 0.12 * e.k, gain: 0.55 }],
  insetIn: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.15, pitch: 1.1, gain: 0.22 }],
  insetOut: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.2, pitch: 1.0, gain: 0.18 }],
  bands: (e) => [{ type: "chime", dur: e.dur, pitch: 1.2, sparkle: 0.5, notes: 7, gain: 0.32 }],
  push: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.5, q: 0.7, gain: 0.12 }],
  blacken: (e) => [{ type: "riser", dur: e.dur, pitch: 0.9, gain: 0.22 }],
  pop: () => [
    { type: "pop", dur: 0.16, pitch: 0.75, gain: 0.95 },
    { type: "thud", dur: 0.3, pitch: 1.4, gain: 0.25 },
    { type: "chime", dur: 1.4, pitch: 2.0, sparkle: 0.9, notes: 8, gain: 0.3 },
  ],
  crackle: (e) => [{ type: "tick", dur: 0.03, pitch: 2.2 - 0.08 * e.k, gain: 0.16 }],
  patter: (e) => [{ type: "bubble", dur: 0.08, pitch: 1.5 + 0.05 * (e.k % 5), gain: 0.18 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 127, pan: (e) => (e.kind === "drip" ? [-0.3, 0.35, 0.05, -0.55][e.k] ?? 0 : e.kind === "patter" ? ((e.k % 5) - 2) * 0.15 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "film.js: thin-film interference table (n 1.33, Airy reflectance x CIE CMF fit, 380-780 nm) + an analytic thickness field h(x,y,t) = Hb(t) sqrt((depth+z0)/(1+z0)) with seeded twirls, waves and Plateau-border thickening, a spreading black front and a retracting pop rim; the film shader evaluates the same field per pixel.",
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? `ok (worst ${JSON.stringify(FRAMING.worst)})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
