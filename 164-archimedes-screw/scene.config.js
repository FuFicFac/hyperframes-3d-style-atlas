// scene.config.js — 164-archimedes-screw: "Turn it and water climbs" (style "archimedes-screw").
// Plain data + the style's pure planner (helix.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives the picture and the sound: a creak as the screw starts, a wooden
// knock every half turn, a gloop as each pocket is sealed off from the pond, a splash and a rising marimba note on every
// whole turn that spills a pocket into the cistern, a chime for the first, trickles as each furrow takes water.
// World: screw axis from A = (0, −0.45, 0) up along (cos 30°, sin 30°, 0); pond level 0; terrace 1.3 from x = 4.05.
import { STYLE_SPEC as S } from "./_atlas/styles/archimedes-screw/spec.js";
import { createPlan, fingerprint, checkContainment, worldAt, SCREW } from "./_atlas/styles/archimedes-screw/helix.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "164-archimedes-screw";
export const STYLE = "archimedes-screw";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 164: times + labels verbatim)
export const BEATS = [
  { id: "low", t: 0, dur: 3, label: "Water low, the field high" },
  { id: "spiral", t: 3, dur: 3, label: "A spiral inside a trough" },
  { id: "scoop", t: 6, dur: 3, label: "Each turn scoops a pocket" },
  { id: "ride", t: 9, dur: 3, label: "Pockets ride up the spiral" },
  { id: "spill", t: 12, dur: 3, label: "It spills out at the top" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`164: label too long: ${b.label}`);
// exactly one label at all times: the old label slides up and fades while the new one rises in (S.caption.fade s),
// finishing LAG after the beat start.
const FADE = S.caption.fade, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - FADE + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - FADE + LAG)) / FADE;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (helix.js)
export const PLAN = createPlan({
  duration: DURATION,
  firstSpill: 11.55,        // the first pocket starts to pour (turn 5, exactly)
  start: [0.05, 1.05],      // ramp up from rest
  faster: [9.2, 10.0],      // then twice as fast
  k: 2,
  field: S.field,
});
export const CONTAINMENT = checkContainment();
if (!CONTAINMENT.ok) throw new Error(`164: a pocket would overflow the trough: ${JSON.stringify(CONTAINMENT)}`);
// Node (sound) and page (picture) must agree on the plan: recorded here, checked in both.
export const PLAN_HASH = "58984109";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__screwHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`164-archimedes-screw: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: one move per beat, still holds
const fov = S.camera.fov;
const K = (t, pos, target, ease) => ({ t, pos, target, fov, ...(ease ? { ease } : {}) });
export const CAMERA = [
  // 1 establishing: pond low left, field high right, the screw between
  K(0, [3.5, 4.7, 8.3], [4.1, 0.85, -0.6]),
  K(2.75, [3.4, 4.45, 7.7], [4.0, 0.85, -0.6], "linear"),
  // 2 close on the spiral in its trough, foot in the pond
  K(3.55, [0.9, 3.3, 3.4], [1.85, 0.35, -0.15], "inOutSine"),
  K(5.75, [0.95, 3.2, 3.25], [1.85, 0.35, -0.15], "linear"),
  // 3 looking into the trough at the waterline: a turn seals a pocket and lifts it clear of the pond
  K(6.45, [0.85, 2.7, 2.4], [1.5, 0.05, -0.1], "inOutSine"),
  K(8.75, [0.9, 2.65, 2.35], [1.55, 0.07, -0.1], "linear"),
  // 4 low side view of the whole screw, near wall turned to glass: level pockets climbing a tilted trough
  K(9.5, [2.75, 2.5, 6.15], [2.75, 0.95, 0], "inOutSine"),
  K(11.75, [2.8, 2.47, 6.05], [2.8, 0.96, 0], "linear"),
  // 5 hero: the head of the screw pouring into the cistern, the channel and the furrows
  K(12.55, [3.6, 3.5, 3.9], [5.7, 1.2, -0.6], "inOutSine"),
  K(DURATION, [3.75, 3.4, 3.75], [5.75, 1.2, -0.6], "linear"),
];

// ---------------------------------------------------------------- the x-ray: the near half of the trough turns to glass for beat 4
export const XRAY = { on: [9.0, 9.55] };   // stays on to the end: the pockets arrive at the lip and spill
export const ghostAt = (t) => {
  const u = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const s = (x) => x * x * (3 - 2 * x);
  return s(u(t, XRAY.on[0], XRAY.on[1]));
};

// ---------------------------------------------------------------- framing check: pockets never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const pocketPts = (t) => PLAN.pocketsAt(t).filter((p) => p.visible).flatMap((p) => [
  worldAt(p.s, SCREW.rt, Math.PI), worldAt(p.s + 0.45, SCREW.rt * 0.7, Math.PI * 0.75), worldAt(p.s + 0.45, SCREW.rt * 0.7, Math.PI * 1.25),
]).map((q) => [q[0], q[1] + 0.3, q[2]]);
export const FRAMING = framingReport([
  { id: "pocketsSide", pts: (t) => { const p = pocketPts(t); return p.length ? p : [[2.5, 1, 0]]; }, required: true, from: 9.55, to: 11.8 },
], CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.SCREW_NOGATE) throw new Error(`164-archimedes-screw framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const SCALE = [0, 4, 7, 12, 16, 19];
const VOICES = {
  start: (e) => [{ type: "servo", dur: e.dur, hz: 70, hz2: 120, grit: 0.6, gain: SND.start.gain }],
  knock: (e) => [{ type: "clack", dur: 0.1, pitch: e.i % 2 ? 0.55 : 0.48, gain: SND.knock.gain }],
  seal: () => [{ type: "bubble", dur: 0.16, pitch: 0.5, gain: SND.seal.gain }, { type: "thud", dur: 0.25, pitch: 1.8, gain: 0.1, offset: 0.03 }],
  spill: (e) => [
    { type: "rumble", dur: 1.25, pitch: 2.6, gain: SND.spill.gain },
    { type: "bubble", dur: 0.12, pitch: 0.8, gain: 0.18, offset: 0.12 },
    { type: "bubble", dur: 0.12, pitch: 1.1, gain: 0.16, offset: 0.31 },
    { type: "bubble", dur: 0.12, pitch: 0.9, gain: 0.14, offset: 0.52 },
    { type: "marimba", dur: 0.9, hz: 392 * Math.pow(2, SCALE[e.j % SCALE.length] / 12), decay: 0.3, gain: SND.note.gain, offset: 0.05 },
  ],
  first: () => [{ type: "chime", dur: 1.6, pitch: 1.0, notes: 4, gain: SND.first.gain }],
  furrow: () => [{ type: "bubble", dur: 0.1, pitch: 1.35, gain: SND.furrow.gain }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "rumble", dur: DURATION, pitch: 2.0, gain: SND.water.gain, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 164, pan: (e) => (e.kind === "furrow" ? e.z * 0.15 : e.kind === "knock" ? (e.i % 2 ? 0.15 : -0.15) : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "helix.js: single-start helicoid in an asymmetric open trough; each pocket is sealed when the crest over the shaft leaves the pond, then keeps its exact shape with a flat level surface and slides one pitch up the axis per turn; spills start on whole turns; the basin rises one step per pocket.",
  planHash: PLAN_HASH_NOW,
  containment: CONTAINMENT,
  screw: { Lt: +PLAN.Lt.toFixed(3), depth: +PLAN.d.toFixed(3), w1: +PLAN.w1.toFixed(4), w2: +PLAN.w2.toFixed(4) },
  pockets: PLAN.pockets.map((p) => ({ j: p.j, sealed: +p.tCut.toFixed(3), spills: Number.isFinite(p.tSpill) ? +p.tSpill.toFixed(3) : null })),
  framing: FRAMING.ok ? "ok (pockets inside frame and never under the caption plate in the side view)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
