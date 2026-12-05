// scene.config.js — 137-pneumatic-tubes: "Messages by air" (style "pneumatic-tubes").
// Plain data + the style's pure planner (network.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture, the camera and the sound: the capsule's pose is a
// closed-form function of t (Hermite speed profile along an octilinear route), the camera is sampled from it, and every
// cue (lid ticks, couplings, the flap, the junction, bends, the landing thunk, the bell) is an event of the plan.
// World: the office wall is the XY plane at z = -0.5; tubes at z = 0; floors at y = 0 / 3.3 / 6.6.
import { STYLE_SPEC as S } from "./_atlas/styles/pneumatic-tubes/spec.js";
import { createPlan, fingerprint } from "./_atlas/styles/pneumatic-tubes/network.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";
import { clamp, smoothstep } from "./_atlas/kit/time.js";

export const ID = "137-pneumatic-tubes";
export const STYLE = "pneumatic-tubes";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 137: times + labels verbatim)
export const BEATS = [
  { id: "load", t: 0, dur: 3, label: "Pop a note in a capsule" },
  { id: "air", t: 3, dur: 3, label: "Air pressure does the rest" },
  { id: "switch", t: 6, dur: 3, label: "A switch picks the branch" },
  { id: "ride", t: 9, dur: 3, label: "Three floors in seconds" },
  { id: "deliver", t: 12, dur: 3, label: "Thunk. Message delivered" },
];
// exactly one label at all times: at a beat change the sign flips (old label folds shut, the new one unfolds)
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

// ---------------------------------------------------------------- the plan (network.js)
export const PLAN = createPlan(S, {});
export const PLAN_HASH = "1bd90fd3"; // recorded in Node; the page throws if its plan differs
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__ptHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "record" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`137-pneumatic-tubes: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: shots, tracking and the ride, sampled per frame
const fov = S.camera.fov;
const WIN = { x0: -0.95, x1: 0.95, y0: -0.58, y1: 0.95 };
const shot = (box, o) => { const s = fitShot({ box }, { fov, window: WIN, ...o }); return { pos: s.pos, target: s.target }; };
// beat 1: the loading cradle, the note falling in, the lid twisting on, the inlet flare to the right
const LOAD = shot([[-0.84, 0.84, -0.12], [-0.18, 1.62, 0.18]], { azimuth: 0.2, elevation: 0.1, fill: 0.98 });
// beat 2: tracking beside the capsule up the riser (side view, the blower and the air below it)
const track = (t) => {
  const c = PLAN.heroPose(t).p;
  const target = [c[0] + 0.05, c[1] - 0.14, 0];
  return { pos: [target[0] + 0.62, target[1] + 0.22, target[2] + 1.78], target };
};
// beat 3: the diverter, both branches and the express line behind
const SWITCH = shot([[-1.0, 3.86, -0.3], [1.0, 5.25, 0.2]], { azimuth: 0.14, elevation: 0.05, fill: 0.97 });
// ...then a slow push in on the box as the capsule rises into it
const SWITCH_IN = shot([[-0.66, 4.02, -0.3], [0.66, 5.22, 0.2]], { azimuth: 0.14, elevation: 0.05, fill: 0.98 });
// beat 4: the ride — the camera rides beside the capsule through the bends and the floor
const chase = (t) => {
  const h = PLAN.heroPose(Math.min(t, PLAN.times.end)), c = h.p, d = h.dir;
  const target = [c[0] + d[0] * 0.1, c[1] + d[1] * 0.1 - 0.14, 0];
  return { pos: [target[0] + 0.36, target[1] + 0.18, 1.45], target, roll: 0.09 * d[0] };
};
// beat 5: the catch tray, the bell, the unrolled note — fills the frame
const HERO = shot([[-3.95, 7.15, 0], [-2.1, 8.28, 0.12]], { azimuth: 0.1, elevation: 0.05, fill: 0.99, window: { x0: -0.82, x1: 0.97, y0: -0.97, y1: 0.97 } });
const mix = (a, b, w) => ({ pos: a.pos.map((v, i) => v + (b.pos[i] - v) * w), target: a.target.map((v, i) => v + (b.target[i] - v) * w), roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * w });
const sm = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export function camAt(t) {
  if (t < 1.9) return LOAD;
  if (t < 2.9) return mix(LOAD, track(t), sm(1.9, 2.9, t));
  if (t < 5.75) return track(t);
  if (t < 6.55) return mix(track(t), SWITCH, sm(5.75, 6.55, t));
  if (t < 7.4) return mix(SWITCH, SWITCH_IN, sm(6.55, 7.4, t));
  if (t < 8.7) return SWITCH_IN;
  if (t < 9.3) return mix(SWITCH_IN, chase(t), sm(8.7, 9.3, t));
  if (t < 11.75) return chase(t);
  if (t < 12.6) return mix(chase(t), HERO, sm(11.75, 12.6, t));
  return HERO;
}
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export const CAMERA = [];
for (let i = 0; i <= DURATION * FPS; i++) {
  const t = i / FPS, c = camAt(t);
  CAMERA.push({ t, pos: c.pos.map(r5), target: c.target.map(r5), fov, roll: r5(c.roll ?? 0), ease: "linear" });
}

// ---------------------------------------------------------------- framing check (camera replay; kit/framing.js)
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, 1040, C.h + 12);
const capsulePts = (t) => {
  const h = PLAN.heroPose(t), c = h.p, d = h.dir, n = [-d[1], d[0], 0], L = 0.25, r = 0.1, out = [];
  for (const a of [-L, L]) for (const b of [-r, r]) out.push([c[0] + d[0] * a + n[0] * b, c[1] + d[1] * a + n[1] * b, c[2]]);
  return out;
};
const NT = PLAN.P.noteTop, NW = S.note.w / 2;
export const FRAMING = framingReport((t) => {
  const R = [{ id: "capsule", pts: capsulePts(t) }];
  if (t >= 6.4 && t < 8.7) R.push({ id: "diverter", box: [[-0.4, 4.05, 0], [0.4, 4.8, 0.16]] });
  if (t >= 12.6) R.push({ id: "tray", box: [[-3.62, 7.34, -0.1], [-2.86, 7.56, 0.1]] }, { id: "lid", box: [[-2.7, 7.22, 0.05], [-2.5, 7.36, 0.15]] }, { id: "bell", box: [[-2.62, 8.05, 0], [-2.3, 8.22, 0.05]] });
  if (t >= 13.5) R.push({ id: "note", box: [[NT[0] - NW, NT[1] - S.note.h, NT[2]], [NT[0] + NW, NT[1], NT[2]]] });
  return R;
}, CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [{ id: "caption", ...CAPTION_RECT }] });
if (!FRAMING.ok && !globalThis.process?.env?.PT_NOGATE) {
  throw new Error(`137-pneumatic-tubes framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  noteDrop: () => [{ type: "paper", dur: 0.3, density: 0.5, gain: 0.55 }, { type: "tick", dur: 0.03, pitch: 0.9, gain: 0.3 }],
  twist: (e) => [{ type: "tick", dur: 0.025, pitch: 1.5 + 0.06 * (e.k % 3), gain: 0.28 }],
  seat: () => [{ type: "clack", dur: 0.1, pitch: 1.1, gain: 0.7 }],
  slide: (e) => [{ type: "servo", dur: e.dur + 0.1, hz: 140, hz2: 210, grit: 0.25, gain: 0.22 }],
  launch: (e) => [
    { type: "whoosh", dir: "in", dur: 0.55, pitch: 1.2, gain: 0.55, offset: -0.35 },
    { type: "rumble", dur: e.dur, pitch: 1.4, gain: 0.22 },
    { type: "whir", dur: e.dur, hz: 95, hz2: 150, gain: 0.1 },
  ],
  coupling: (e) => [{ type: "tick", dur: 0.03, pitch: 0.8 + 0.25 * Math.min(e.v, 2), gain: 0.22 }],
  collar: () => [{ type: "thud", dur: 0.18, pitch: 1.7, gain: 0.25 }],
  flap: (e) => [{ type: "whoosh", dir: "out", dur: e.dur + 0.1, pitch: 1.6, gain: 0.18 }],
  flapStop: () => [{ type: "clack", dur: 0.12, pitch: 0.75, gain: 0.85 }],
  junction: () => [{ type: "clack", dur: 0.1, pitch: 1.05, gain: 0.45 }],
  cross: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.1, gain: 0.5, pan: 0.2 }],
  ride: (e) => [{ type: "whoosh", dir: "in", dur: e.dur + 0.2, pitch: 0.85, gain: 0.5 }, { type: "riser", dur: e.dur, pitch: 1.0, gain: 0.16 }],
  bend: () => [{ type: "whoosh", dir: "out", dur: 0.35, pitch: 1.4, gain: 0.25 }],
  exit: () => [{ type: "pop", dur: 0.12, pitch: 0.7, gain: 0.45 }],
  land: () => [{ type: "thud", dur: 0.45, pitch: 0.9, gain: 0.8 }, { type: "clack", dur: 0.12, pitch: 0.7, gain: 0.55 }],
  bell: () => [{ type: "chime", dur: 2.4, pitch: 1.6, sparkle: 0.15, notes: 3, gain: 0.7 }],
  lidPop: () => [{ type: "pop", dur: 0.12, pitch: 1.2, gain: 0.5 }],
  unroll: (e) => [{ type: "paper", dur: e.dur, density: 0.45, gain: 0.55 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 137, pan: (e) => (e.kind === "cross" ? 0.2 : 0) }).map((e) => ({ ...e, t: Math.max(0, e.t) })),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "network.js: three octilinear tube routes (kit pathmath.octilinearRoute, 0.05 m grid, rounded bends) in the wall plane; the hero capsule follows a C1 Hermite speed profile s(t) along its route, then falls ballistically into the catch tray. Flap, lid, note and every sound cue come from the same plan.",
  times: Object.fromEntries(Object.entries(PLAN.times).map(([k, v]) => [k, +v.toFixed(3)])),
  planHash: PLAN_HASH_NOW,
  framing: FRAMING.ok ? `ok (worst ${JSON.stringify(FRAMING.worst)})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
};
void smoothstep;
