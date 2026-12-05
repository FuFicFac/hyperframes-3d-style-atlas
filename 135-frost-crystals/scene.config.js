// scene.config.js — 135-frost-crystals: "Ice draws itself" (style "frost-crystals").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a glassy sparkle when the seed nucleates, a chime
// as the six arms set off and again when side arms sprout, a fine crackle whose density is the number of ice segments
// born in each 0.1 s, soft clicks where ferns meet, whooshes on the camera moves, a warm pad and drips as the sun melts it.
// World: the pane's centre is at (0, 1.3, 0) facing +Z; pane coordinates (dendrite.js) are metres from that centre.
import { STYLE_SPEC as S } from "./_atlas/styles/frost-crystals/spec.js";
import { createPlan, fingerprint, coverage, PANE } from "./_atlas/styles/frost-crystals/dendrite.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { hash01 } from "./_atlas/kit/time.js";

export const ID = "135-frost-crystals";
export const STYLE = "frost-crystals";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 135: times + labels verbatim)
export const BEATS = [
  { id: "bare", t: 0, dur: 3, label: "A cold night, a bare pane", lines: ["A cold night,", "a bare pane"] },
  { id: "speck", t: 3, dur: 3, label: "Ice starts at one speck", lines: ["Ice starts", "at one speck"] },
  { id: "branch", t: 6, dur: 3, label: "Arms branch at one angle", lines: ["Arms branch", "at one angle"] },
  { id: "fill", t: 9, dur: 3, label: "Frost ferns fill the pane", lines: ["Frost ferns", "fill the pane"] },
  { id: "melt", t: 12, dur: 3, label: "Morning sun melts it away", lines: ["Morning sun", "melts it away"] },
];
for (const b of BEATS) if (b.lines.join(" ") !== b.label) throw new Error(`135: wrapped label differs: ${b.label}`);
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

// ---------------------------------------------------------------- the plan (dendrite.js)
// The hero seed nucleates at 2.25 s (a tiny hexagonal plate), sends six bare arms out at 3.0 s, sprouts side arms
// from 6.0 s (a base-to-tip wave) and side arms on those from 7.4 s. Thirteen more seeds start at 8.0–9.3 s, mostly
// off-camera, grow ~13× faster and race until their tips run into each other's ice.
export const HERO = [-0.1, 0.06];
const hero = {
  id: "hero", hero: true, x: HERO[0], y: HERO[1], t0: 3.0, rot: 0.26, nucleus: { t0: 2.25, r: 0.0013 },
  speed: [[3.0, 0.0095], [5.0, 0.011], [6.0, 0.012], [8.5, 0.02], [9.3, 0.09], [10.5, 0.15], [12.5, 0.15]],
  branch: [5.7, 7.2, 1e9], wave: 8, lag: 0.05,
  spacing: [0.0022, 0.03], genSpacing: [1, 1.35, 1.6], width: [0.0008, 0.0005, 0.00036, 0.00028],
  side: [0.5, 0.38, 0.35], genSpeed: [1, 0.55, 0.45, 0.4],
};
const fern = (id, x, y, t0, rot) => ({
  id, x, y, t0, rot, speed: [[0, 0.2], [12.5, 0.2]], branch: [0, 0, 1e9], wave: 0.6, lag: 0.04, armMul: [0.4, 1.35], segMul: 2,
  spacing: [0.0065, 0.018], genSpacing: [1, 2.2, 1.5], width: [0.0013, 0.0009, 0.00065, 0.00045],
  side: [0.62, 0.16, 0.4], genSpeed: [1, 0.62, 0.5, 0.42], minSide: 0.002,
});
export const FERNS = [
  hero,
  fern("F1", -0.72, 0.36, 8.3, 0.4), fern("F2", -0.62, -0.36, 8.6, 0.1), fern("F3", -0.3, -0.16, 8.0, 0.7),
  fern("F4", 0.18, -0.38, 8.5, 0.2), fern("F5", 0.13, 0.24, 8.0, 0.9), fern("F6", 0.62, 0.05, 8.4, 0.5),
  fern("F7", 0.78, -0.4, 9.0, 0.3), fern("F8", 0.8, 0.42, 8.8, 0.8), fern("F9", -0.85, -0.02, 9.1, 0.6),
  fern("F10", -0.3, 0.45, 8.9, 0.15), fern("F11", 0.45, -0.1, 9.2, 0.35), fern("F12", -0.1, -0.48, 9.0, 0.55),
  fern("F13", 0.5, 0.5, 9.3, 1.0),
];
export const PLAN = createPlan({ seed: 135, dt: 1 / 120, tEnd: 12.5, cell: 0.001, segLen: 0.0025, ferns: FERNS });
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "6901c1c2";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__frostHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`135-frost-crystals: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the race must actually fill the pane before the sun comes up
export const COVER = { t9: coverage(PLAN, 9), t11: coverage(PLAN, 11), t11_8: coverage(PLAN, 11.8) };
if (COVER.t11_8 < 0.97) throw new Error(`135-frost-crystals: frost covers only ${(COVER.t11_8 * 100).toFixed(1)} % by 11.8 s`);

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const [WX, WY] = S.window.center;
const shot = (cx, cy, viewH, ndc = [0, 0], { az = 0, el = 0 } = {}) => {
  const dist = viewH / 2 / Math.tan((fov * Math.PI) / 360);
  const halfW = (viewH / 2) * (16 / 9), halfH = viewH / 2;
  const tx = WX + cx - ndc[0] * halfW, ty = WY + cy - ndc[1] * halfH;
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return { pos: [tx + dist * Math.sin(az), ty + dist * Math.sin(el), dist * Math.cos(az) * Math.cos(el)].map(r5), target: [tx, ty, 0].map(r5), fov };
};
const W0 = shot(0, -0.04, 1.36, [0, 0], { az: 0.015, el: 0.02 });
const W0b = shot(0, -0.03, 1.24, [0, 0], { az: 0.015, el: 0.02 });
const W1 = shot(HERO[0], HERO[1], 0.46, [0.12, 0.14], { az: 0.03, el: 0.01 });
const M1 = shot(HERO[0], HERO[1], 0.048, [0.12, 0.16]);
const M2 = shot(HERO[0], HERO[1], 0.088, [0.15, 0.24]);
const MID = shot(HERO[0], HERO[1], 0.17, [0.12, 0.2]);
const MIDb = shot(HERO[0], HERO[1], 0.21, [0.12, 0.2]);
const WIDE = shot(0, 0, 1.06, [0, 0]);
export const SHOTS = { W0, W1, M1, M2, MID, WIDE };
export const CAMERA = [
  { t: 0, ...W0 },
  { t: 1.7, ...W0b, ease: "outSine" },
  { t: 2.45, ...W1, ease: "inOutSine" },
  { t: 3.1, ...M1, ease: "inOutCubic" },
  { t: 5.9, ...M2, ease: "inOutSine" },
  { t: 7.1, ...MID, ease: "inOutCubic" },
  { t: 8.5, ...MIDb, ease: "linear" },
  { t: 10.3, ...WIDE, ease: "inOutSine" },
  { t: DURATION, ...WIDE },
];
export const MOVES = [{ t: 1.7, dur: 0.75 }, { t: 2.45, dur: 0.65 }, { t: 6.0, dur: 1.1 }, { t: 8.5, dur: 1.8 }];

// ---------------------------------------------------------------- framing check: the hero fern never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const heroReach = (t) => { // furthest hero ice born by t (pane metres from the seed)
  let r = 0.0013; const Sg = PLAN.segs;
  for (let i = 0; i < PLAN.n; i++) if (Sg.fern[i] === 0 && Sg.tb[i] <= t) { const dx = Sg.bx[i] - HERO[0], dy = Sg.by[i] - HERO[1]; r = Math.max(r, Math.hypot(dx, dy)); }
  return r;
};
const REACH = [];
for (let k = 0; k <= 90; k++) REACH.push(heroReach(2.4 + k * 0.067));
export const FRAMING = framingReport((t) => {
  if (t < 2.6 || t > 8.4) return [];
  const r = REACH[Math.min(90, Math.max(0, Math.round((t - 2.4) / 0.067)))];
  const pts = [];
  for (let k = 0; k < 6; k++) { const a = FERNS[0].rot + (k * Math.PI) / 3; pts.push([WX + HERO[0] + Math.cos(a) * r, WY + HERO[1] + Math.sin(a) * r, 0]); }
  return [{ id: "heroFern", pts, required: true }];
}, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.FROST_NOGATE) {
  throw new Error(`135-frost-crystals framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const bins = PLAN.bins;
const EV = [...PLAN.events];
for (let b = 0; b < bins.births.length; b++) {
  const t = b * bins.dur;
  if (t < 2.2 || t > 12.4) continue;
  if (bins.births[b] > 0) EV.push({ kind: "crackle", t: t + 0.02, n: bins.births[b], i: b });
  if (bins.meets[b] > 0) EV.push({ kind: "meet", t: t + 0.05, n: bins.meets[b], i: b });
}
for (const m of MOVES) EV.push({ kind: "move", t: m.t, dur: m.dur });
EV.push({ kind: "riser", t: 8.6, dur: 1.6 });
EV.push({ kind: "sunrise", t: S.pane.sun.t0 + 0.25 });
for (const [i, t] of [13.15, 13.6, 13.95, 14.3, 14.65].entries()) EV.push({ kind: "drip", t, i });
EV.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
export const EVENTS = EV;
const HG = SND.hit;
const VOICES = {
  nucleus: () => [{ type: "sparkle", dur: 1.6, notes: 5, pitch: 1.5, gain: SND.sparkle.gain }],
  seed: (e) => (e.hero
    ? [{ type: "chime", dur: 1.5, notes: 3, pitch: 1.2, gain: 0.26 * HG }]
    : [{ type: "tick", dur: 0.03, pitch: 1.6 + hash01(e.fern, 3) * 0.8, gain: 0.16 * HG }]),
  branch: (e) => (e.hero ? [{ type: "chime", dur: 1.7, notes: 6, pitch: e.gen === 1 ? 1.05 : 1.3, gain: 0.26 * HG }] : []),
  crackle: (e) => [{ type: "tick", dur: 0.02, pitch: 1.2 + hash01(e.i, 11) * 1.4, gain: SND.crackle.gain * Math.min(1, 0.25 + Math.log2(1 + e.n) / 9) }],
  meet: (e) => [{ type: "click", dur: 0.03, pitch: 0.9 + hash01(e.i, 17) * 0.6, gain: HG * Math.min(0.24, 0.06 + 0.02 * e.n) }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: 0.14 * HG }],
  riser: (e) => [{ type: "riser", dur: e.dur, pitch: 1.2, gain: 0.12 * HG }],
  sunrise: () => [{ type: "chime", dur: 2.2, notes: 4, pitch: 0.8, gain: 0.24 * HG }],
  drip: (e) => [{ type: "bubble", dur: 0.12, pitch: 0.9 + 0.15 * e.i, gain: 0.2 * HG }],
};
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: S.pane.sun.t0, type: "pad", dur: DURATION - S.pane.sun.t0, gain: SND.warm.gain, root: SND.warm.root, chord: SND.warm.chord, brightness: SND.warm.brightness, attack: SND.warm.attack, release: SND.warm.release, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 135, pan: (e) => (e.kind === "crackle" ? (hash01(e.i, 5) - 0.5) * 0.6 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "dendrite.js: seeded fixed-step growth of straight arms with ±60° side arms (gen ≤ 2), stopped by an occupancy grid where ferns meet; baked into arrival-time / edge-distance textures drawn by one pane shader.",
  planHash: PLAN_HASH_NOW,
  stats: PLAN.stats,
  coverage: COVER,
  framing: FRAMING.ok ? "ok (hero fern never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
  pane: PANE,
};
