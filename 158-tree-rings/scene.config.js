// scene.config.js — 158-tree-rings: "One ring for every year" (style "tree-rings").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (dendro.js) gives picture and sound: one marimba knock each time a ring completes
// (computed ring times), bubbles as the rain gauges fill with the wet years, a crackling rumble at the fire year, a
// chime when the wound closes, clacks for the decade pins.
// World: slice-local = world. The sawn face is the plane y = SLICE.H; theta from +x toward +z. Counter/decade pins run
// along +x (theta 0, screen right); the fire wound faces the camera (+z).
import { STYLE_SPEC as S } from "./_atlas/styles/tree-rings/spec.js";
import { createGrowth, fingerprint, envelope, counterPin, decadePin, ringRadii, barkAt, SLICE, N, RUN, WET, DRY, FIRE, WIDTHS } from "./_atlas/styles/tree-rings/dendro.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect, screenExtent, sampleCameraKeys } from "./_atlas/kit/framing.js";

export const ID = "158-tree-rings";
export const STYLE = "tree-rings";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 158: times + labels verbatim)
export const BEATS = [
  { id: "stem", t: 0, dur: 3, label: "It starts as a thin stem" },
  { id: "years", t: 3, dur: 3, label: "Each year adds one ring" },
  { id: "rain", t: 6, dur: 3, label: "Wet years wide, dry thin" },
  { id: "fire", t: 9, dur: 3, label: "A dark scar marks a fire" },
  { id: "age", t: 12, dur: 3, label: "Count them: that's its age" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`158: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plaque while the new one
// rolls in from below, starting AT the beat (never ahead of its picture), fully in by b.t + ROLL.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- growth plan (dendro.js)
export const PLAN = createGrowth({
  duration: DURATION,
  keys: [[0, 0.9], [3.0, 6.0], [6.0, 19.0], [8.3, 27.0], [9.0, FIRE.year], [11.9, 37.4], [13.6, N], [DURATION, N]],
});
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__dendroHash = PLAN_HASH_NOW;
export const FIRE_T = PLAN.fireT; // 9.0: the fire lands exactly on the beat
if (Math.abs(FIRE_T - 9.0) > 2e-3) throw new Error(`158: fire at ${FIRE_T}, expected 9.0`);
export const AGE_T = PLAN.ringTimes[N];
export const WOW_T = Math.round(PLAN.closeT * 100) / 100; // the callus lips meet over the scar

const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const outBack = (u) => { const s = 1.70158, v = Math.min(1, Math.max(0, u)) - 1; return 1 + (s + 1) * v * v * v + s * v * v; };
const inOut = (u) => { const v = Math.min(1, Math.max(0, u)); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

// ---------------------------------------------------------------- choreography (pure f(t))
export const COUNTER_T = 3.0;
export const DECADE_T = [12.2, 12.55, 12.9];
export const VIALS_T = 6.0, VIALS_OUT = [8.35, 9.05];
const VI = S.vials, PN = S.pins, H = SLICE.H;
/** fire: ember glow flares at FIRE_T and dies; the char stays */
export const fireAt = (t) => ({ glow: sm(FIRE_T, FIRE_T + 0.1, t) * (1 - sm(FIRE_T + 0.35, FIRE_T + 1.3, t)), char: sm(FIRE_T, FIRE_T + 0.22, t) });
/** pins: [counter, decade 10, 20, 30] -> { x, y, z, scale, count } */
export function pinsAt(t) {
  const Y = PLAN.yearsAt(t);
  const c = counterPin(Y);
  const w3 = sm(5.7, 6.3, t) * (1 - sm(VIALS_OUT[0], VIALS_OUT[1], t)); // smaller in the beat-3 macro
  const size = Math.min(1.12, Math.max(0.42, envelope(Y) / 0.27)) * (1 - w3) + 0.58 * w3;
  const out = [{ x: c.x, y: H, z: c.z, scale: outBack((t - COUNTER_T) / 0.4) * size * (t >= COUNTER_T ? 1 : 0), count: c.count }];
  PN && [10, 20, 30].forEach((k, i) => { const d = decadePin(k); out.push({ x: d.x, y: H, z: d.z, scale: t >= DECADE_T[i] ? 1.25 * outBack((t - DECADE_T[i]) / 0.38) : 0, count: null }); });
  return out;
}
/** rain gauges: rise at VIALS_T, fill with the run years' growth, slide away at VIALS_OUT */
export function vialsAt(t) {
  const Y = PLAN.yearsAt(t);
  return {
    x: VI.x0 + 0.36 * inOut((t - VIALS_OUT[0]) / (VIALS_OUT[1] - VIALS_OUT[0])), z: VI.z,
    rise: t >= VIALS_T ? sm(VIALS_T, VIALS_T + 0.3, t) : 0,
    fills: RUN.map((k) => Math.min(1, Math.max(0, Y - (k - 1)))),
  };
}

// ---------------------------------------------------------------- camera
const fov = S.camera.fov, ASP = 16 / 9, TANH = Math.tan((fov * Math.PI) / 360);
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** a key looking at `target` from bearing az / elevation el, so that the visible half-width at the target is hw */
const shot = (target, az, el, hw) => {
  const d = hw / (TANH * ASP);
  return { pos: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)].map(r5), target: target.map(r5), fov };
};
// beats 1-2: follow the growing slice outward (dense linear keys from one smooth function of t)
const GROW_END = 5.7;
const growShot = (t) => {
  const u = t / GROW_END;
  const Y = PLAN.yearsAt(Math.min(GROW_END, t + 0.45));
  const hw = envelope(Y) * (1.02 - 0.06 * u);
  return shot([0.12 * envelope(Y) * u, H * (0.9 - 0.1 * u), 0.02 * u], 0.42 - 0.4 * inOut(u), 1.16 - 0.2 * inOut(u), hw);
};
const growKeys = [];
for (let i = 0; i <= Math.round(GROW_END * 15); i++) { const t = i / 15; growKeys.push({ t: r5(t), ...growShot(t), ease: "linear" }); }
// beat 3: macro on the run of wet then dry rings along +x, the rain gauges beside it
const S3a = shot([0.248, H * 0.7, -0.03], 0.0, 0.7, 0.142);
const S3b = shot([0.252, H * 0.7, -0.03], 0.0, 0.72, 0.136);
// beat 4: macro on the fire side (facing the camera), the side wall and wound in view
const S4a = shot([0.0, H * 0.7, 0.232], 0.0, 0.8, 0.165);
const S4b = shot([0.0, H * 0.7, 0.256], 0.0, 0.82, 0.16);
// beat 5: the hero three-quarter, the whole slice filling the frame
const env40 = envelope(N);
const ring = (r, y, n = 64) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [r * Math.cos(a), y, r * Math.sin(a)]; });
const rim40 = (y) => Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2, r = ringRadii(a)[N] + barkAt(N); return [r * Math.cos(a), y, r * Math.sin(a)]; });
const HERO = [...rim40(H), ...rim40(0)];
const k5 = (o) => { const s = fitShot(HERO, o); return { pos: s.pos.map(r5), target: s.target.map(r5), fov }; };
const S5a = k5({ azimuth: 0.3, elevation: 0.66, fov, fill: 1, window: { x0: -1.02, x1: 1.02, y0: -1.08, y1: 0.98 } });
const S5b = k5({ azimuth: 0.25, elevation: 0.68, fov, fill: 1, window: { x0: -1.04, x1: 1.04, y0: -1.1, y1: 1.0 } });
export const SHOTS = { S3a, S3b, S4a, S4b, S5a, S5b };
export const CAMERA = [
  ...growKeys,
  { t: 6.3, ...S3a, ease: "inOutCubic" },
  { t: VIALS_OUT[0], ...S3b, ease: "inOutSine" },
  { t: 9.0, ...S4a, ease: "inOutCubic" },
  { t: 11.9, ...S4b, ease: "inOutSine" },
  { t: 13.1, ...S5a, ease: "inOutCubic" },
  { t: DURATION, ...S5b, ease: "inOutSine" },
];
export const MOVES = [[GROW_END, 6.3], [VIALS_OUT[0], 9.0], [11.9, 13.1]];

// ---------------------------------------------------------------- framing check: key detail inside, never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.cx - C.w / 2 - 6, C.y - 6, C.w + 12, C.h + 12);
const pinTop = (p) => [[p.x, H, p.z], [p.x, H + PN.h, p.z], [p.x - PN.flagW * p.scale, H + PN.h * 0.85, p.z]];
const r0 = ringRadii(0), rF = ringRadii(FIRE.theta);
const RUNPTS = [[r0[19], H, 0], [r0[27], H, 0], [VI.x0, 0.05, VI.z], [VI.x0 + 7 * VI.gap, 0.05, VI.z]];
const SCAR = [[-0.12, H, rF[FIRE.year]], [0.12, H, rF[FIRE.year]], [0, H, rF[FIRE.year] - 0.01], [0, H, ringRadii(FIRE.theta)[37]]];
export const FRAMING = framingReport((t) => {
  const out = [];
  if (t >= 3.4 && t <= GROW_END) out.push({ id: "counter", pts: pinTop(pinsAt(t)[0]), required: true });
  if (t >= 6.3 && t <= VIALS_OUT[0]) out.push({ id: "run", pts: RUNPTS, required: true }, { id: "counter3", pts: pinTop(pinsAt(t)[0]), required: true });
  if (t >= 9.0 && t <= 11.9) out.push({ id: "scar", pts: SCAR, required: true });
  if (t >= 13.1) pinsAt(t).forEach((p, i) => out.push({ id: `pin${i}`, pts: pinTop(p), required: true }));
  return out;
}, CAMERA, { duration: DURATION, drift: S.camera.drift, fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok && !globalThis.process?.env?.RINGS_NOGATE) throw new Error(`158-tree-rings framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's ring times + fire + pins + moves
const SND = S.sound;
const PENTA = [0, 2, 4, 7, 9];
const ringHz = (k) => 196 * Math.pow(2, (PENTA[k % 5] + 12 * Math.floor((k % 15) / 5)) / 12);
const VOICES = {
  ring: (e) => [
    e.wet
      ? { type: "marimba", hz: ringHz(e.k) / 2, decay: 0.45, gain: SND.ring.gain * 1.25 }
      : e.dry
        ? { type: "marimba", hz: ringHz(e.k) * 2, decay: 0.08, gain: SND.ring.gain * 0.7 }
        : { type: "marimba", hz: ringHz(e.k), decay: 0.16, gain: SND.ring.gain * (e.t < 6 ? 0.75 : 1) },
    ...(e.wet ? [{ type: "bubble", dur: 0.14, pitch: 0.8 + 0.1 * (e.k - 20), gain: 0.5, offset: -0.12 }] : []),
    ...(e.dry ? [{ type: "tick", dur: 0.03, gain: 0.3 }] : []),
  ],
  fire: () => [
    { type: "rumble", dur: 1.9, gain: 0.72 },
    { type: "paper", dur: 1.3, density: 0.95, gain: 0.32, offset: 0.05 },
    { type: "whoosh", dir: "in", dur: 0.35, pitch: 0.6, gain: 0.25 },
  ],
  close: () => [{ type: "chime", dur: 1.6, pitch: 0.9, notes: 4, gain: 0.3 }],
  pin: () => [{ type: "clack", dur: 0.12, gain: 0.5 }],
  counter: () => [{ type: "pop", dur: 0.12, gain: 0.42 }],
  age: () => [{ type: "chime", dur: 1.4, pitch: 1.0, notes: 5, gain: 0.36 }, { type: "marimba", hz: 196, decay: 0.7, gain: 0.38, notes: [0, 4, 7], step: 0.1 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: SND.move.gain }],
};
export const EVENTS = [
  ...PLAN.events.filter((e) => e.kind !== "close"),
  { kind: "close", t: WOW_T },
  { kind: "counter", t: COUNTER_T },
  ...DECADE_T.map((t) => ({ kind: "pin", t })),
  { kind: "age", t: AGE_T },
  ...MOVES.map(([a, b]) => ({ kind: "move", t: a, dur: b - a })),
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 158, pan: (e) => (e.kind === "ring" ? Math.max(-0.4, Math.min(0.4, (e.k - 20) * 0.02)) : 0) }),
];
export const DUCK = [];

// ---------------------------------------------------------------- notes (export-spec) + a fill report for the log
const fillAt = (t) => {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const e = screenExtent(cam, ring(envelope(PLAN.yearsAt(t)), H, 48), { aspect: ASP });
  return { t, x: e.x.map((v) => +v.toFixed(2)), y: e.y.map((v) => +v.toFixed(2)) };
};
export const NOTES = {
  mechanism: "dendro.js: a seeded table of yearly ring widths (wet run 20-23, dry run 24-27, fire year 29) summed into eccentric, wobbly ring boundaries; the sawn-face shader evaluates the same boundaries per pixel and draws ring k only when k <= years(t); the fire wound narrows each year so later rings curl round the char and close over it.",
  planHash: PLAN_HASH_NOW,
  ringTimes: PLAN.ringTimes,
  fireT: FIRE_T, closeT: PLAN.closeT, ageT: AGE_T,
  widthsMm: WIDTHS.map((w) => +(w * 1000).toFixed(2)),
  bark40: barkAt(N),
  framing: FRAMING.ok ? "ok (counter pin / run / scar / pins inside the safe area, never under the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  sliceExtent: [0.5, 2, 4, 7, 10, 14].map(fillAt),
};
