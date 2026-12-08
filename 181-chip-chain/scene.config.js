// scene.config.js — 181-chip-chain: "One product, four places" (style "chip-chain"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (chain-plan.js) is the single source of truth: what the boxes, chips, rules and arrow do on screen, the
// camera gates, and every sound cue (box tick, chip pop, rule tone, sea whoosh, arrow landing, the finale chord).
import { STYLE_SPEC as S } from "./_atlas/styles/chip-chain/spec.js";
import { createChain } from "./_atlas/styles/chip-chain/chain-plan.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "181-chip-chain";
export const STYLE = "chip-chain";
export const TITLE = "One product, four places";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 181, labels word for word)
export const BEATS = [
  { id: "design", t: 0.0, dur: 3.0, label: "Step one: design it here" },
  { id: "there", t: 3.0, dur: 3.0, label: "Steps two, three: there" },
  { id: "sea", t: 6.0, dur: 3.0, label: "Step four: across the sea" },
  { id: "home", t: 9.0, dur: 3.0, label: "Step five: back home" },
  { id: "chain", t: 12.0, dur: 3.0, label: "One product, four places" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
const HUE = S.palette.hues;
const TABS = [HUE.sky, HUE.terracotta, HUE.sage, HUE.coral, S.palette.amber];
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: b.t, tab: TABS[i] }));
// label change: a 0.26 s counter-wheel roll that completes 0.04 s before each beat start (always exactly one label)
export const LABEL_ROLL = { roll: 0.26, lead: 0.04 };

// ---------------------------------------------------------------- the one plan
export const PLAN = createChain(S.plan);
// Node (sound, gates) and Chrome (picture) each build the plan; RUN_HASH was recorded from this code in Node and is
// checked in the page too (window.__chainHash); any other value fails here in both environments.
export const RUN_HASH = "ecec6c82";
if (typeof globalThis.window !== "undefined") globalThis.window.__chainHash = PLAN.hash;
if (PLAN.hash !== RUN_HASH && !globalThis.process?.env?.CC_RECORD) {
  throw new Error(`181-chip-chain: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
const T = S.plan.time;
const pieceById = Object.fromEntries(PLAN.pieces.map((q) => [q.id, q]));
const boxById = Object.fromEntries(PLAN.boxes.map((b) => [b.id, b]));

// ---------------------------------------------------------------- camera (oblique, ~32 deg off top-down)
const FOV = S.camera.fov, ASP = 16 / 9, TY = 0.6, EL = (58 * Math.PI) / 180;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
/** a key looking at (cx, TY, cz) from the south, framing `width` metres across at the target */
const shot = (cx, cz, width, az = 0, el = EL) => {
  const dist = width / (2 * Math.tan((FOV * Math.PI) / 360) * ASP);
  return { pos: [cx + dist * Math.sin(az) * Math.cos(el), TY + dist * Math.sin(el), cz + dist * Math.cos(az) * Math.cos(el)], target: [cx, TY, cz] };
};
const K = (t, s, ease = "inOutSine") => ({ t, pos: s.pos.map(r4), target: s.target.map(r4), fov: FOV, ease });
// 1 close on the first box, slow push | 2 pan east with the arrow to the second box | 3 follow the long crossing,
// settle on the third box | 4 pan back west with the return arrow to the fourth box, home in view | 5 pull back wide.
export const SHOTS = {
  open: shot(-8.7, -3.55, 10.6, -0.1),
  push: shot(-8.4, -3.65, 10.25, -0.08),
  there: shot(-1.0, -4.35, 11.0, 0.0),
  thereHold: shot(-0.7, -4.4, 10.6, 0.02),
  ready: shot(1.3, -4.1, 13.0, 0.04),
  cross: shot(7.6, -3.4, 15.0, 0.06),
  follow: shot(9.0, -0.6, 13.6, 0.05),
  third: shot(8.3, 1.5, 12.4, 0.04),
  thirdHold: shot(8.2, 1.55, 12.2, 0.03),
  mid: shot(0.8, 2.75, 18.0, 0.0),
  home: shot(-5.6, 2.4, 13.5, -0.05),
  homeHold: shot(-5.75, 2.35, 13.2, -0.06),
  wide: shot(0.5, -0.5, 25.6, 0.0),
  wideEnd: shot(0.5, -0.55, 24.8, 0.0),
};
const SH = SHOTS;
export const CAMERA = [
  K(0, SH.open),
  K(1.3, SH.push),
  K(3.15, SH.there),
  K(4.6, SH.thereHold),
  K(5.7, SH.ready),
  K(6.7, SH.cross),
  K(7.3, SH.follow),
  K(8.3, SH.third),
  K(8.75, SH.thirdHold),
  K(9.6, SH.mid),
  K(10.7, SH.home),
  K(11.4, SH.homeHold),
  K(12.9, SH.wide),
  K(DURATION, SH.wideEnd, "linear"),
];

// ---------------------------------------------------------------- framing gate (replays the rig exactly)
// the beat's subject (current box, the moving arrow tip) stays inside the safe frame, above the caption plate and clear
// of the badge corner; the final wide holds all four boxes.
const Y = S.plan.heights.layer;
const CAPR = pxRect(S.caption.x - 10, S.caption.y - 10, S.caption.w + 20, S.caption.h + 20);
const BADGE = pxRect(0, 0, 150, 120);
const boxPts = (id) => { const b = boxById[id]; return [[b.x0, Y, b.z0], [b.x1, Y, b.z0], [b.x1, Y, b.z1], [b.x0, Y, b.z1]]; };
const headPts = (t) => { const h = PLAN.headAt(t); return h && !h.done ? [[h.p[0], Y, h.p[1]]] : null; };
const gate = (t) => {
  const out = [];
  if (t < 1.9) out.push({ id: "boxA", pts: boxPts("A") });
  if (t >= 3.3 && t < 6.0) out.push({ id: "boxB", pts: boxPts("B") });
  if (t >= 7.65 && t < 9.0) out.push({ id: "boxC", pts: boxPts("C") });
  if (t >= 10.5 && t < 11.6) out.push({ id: "boxD", pts: boxPts("D") });
  if (t >= 12.9) for (const id of ["A", "B", "C", "D"]) out.push({ id: `wide${id}`, pts: boxPts(id) });
  const hp = headPts(t);
  if (hp && t < 11) out.push({ id: "head", pts: hp });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: FOV, safe: 0.92,
  window: { x0: -0.93, x1: 0.93, y0: -0.93, y1: 0.92 },
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.CC_NOGATE) {
  throw new Error(`181-chip-chain framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan's table
const SND = S.sound;
const ev = [];
// the bed: one warm low pad for the whole piece
ev.push({ t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 16], attack: 1.2, release: 2.2, brightness: SND.bed.brightness, seed: 3 });
// a box arrives: a soft click
PLAN.boxes.forEach((b, i) => ev.push({ t: T.boxOn[b.id], type: "click", gain: 0.22, pitch: 0.8 + 0.1 * i, pan: Math.max(-0.7, Math.min(0.7, b.c[0] / 14)), seed: 10 + i }));
// a chip pops: pop + a marimba note on a rising five-note scale
T.pops.forEach((tp, k) => {
  const semi = SND.pop.scale[k], chip = PLAN.chips[k], pan = Math.max(-0.7, Math.min(0.7, chip.x / 14));
  ev.push({ t: tp, type: "pop", gain: SND.pop.gain, pitch: 0.85 * Math.pow(2, semi / 12), pan, seed: 20 + k });
  ev.push({ t: tp + 0.02, type: "marimba", hz: SND.pop.hz * Math.pow(2, semi / 12), dur: 0.9, decay: 0.3, gain: SND.pop.marimba, pan, seed: 30 + k });
});
// rule pieces: a drawn tone for every move; a whoosh for each sea crossing (the long moves of the routes)
let seed = 100;
for (const q of PLAN.pieces) {
  for (let k = 1; k < q.knots.length; k++) {
    const [t0, s0] = q.knots[k - 1], [t1, s1] = q.knots[k];
    if (s1 - s0 < 1e-6) continue;
    const dur = +(t1 - t0).toFixed(3), long = q.route && s1 - s0 > 6;
    ev.push({ t: t0, type: "whir", dur, hz: 150 + 8 * q.j, hz2: 210 + 12 * q.j, grit: 0.1, gain: SND.draw.gain, seed: seed++ });
    if (long) ev.push({ t: t0, type: "whoosh", dir: "in", dur: dur + 0.15, pitch: 0.75, gain: SND.cross.gain, seed: seed++ });
  }
  if (q.head) ev.push({ t: q.knots[q.knots.length - 1][0], type: "tick", gain: SND.land.gain, pitch: 1.2, seed: seed++ });
}
// finale: a riser under the amber light, a blip as each box re-lights, the five-note chord when the path is whole
ev.push({ t: T.sweep[0], type: "riser", dur: +(T.sweep[1] - T.sweep[0]).toFixed(3), gain: 0.22, pitch: 0.8, seed: 200 });
PLAN.relight.forEach((tr, i) => ev.push({ t: +tr.toFixed(3), type: "blip", notes: [SND.pop.scale[Math.min(4, i + 1)]], dur: 0.1, pitch: 0.75, gain: 0.2, seed: 210 + i }));
ev.push({ t: T.sweep[1], type: "marimba", hz: SND.chord.hz, notes: SND.chord.notes, step: 0.06, dur: 1.6, decay: 0.55, gain: SND.chord.gain, seed: 220 });
ev.push({ t: T.sweep[1] + 0.05, type: "chime", dur: 1.4, pitch: 0.9, gain: 0.12, seed: 221 });
export const SCORE = ev.map((e) => ({ ...e, t: +e.t.toFixed(3) })).sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "chain-plan.js: invented coasts (seeded midpoint displacement), regions split along seeded borders, four boxes, rule pieces with time knots (even speed within each move), box strength (dim to 32 %, re-light in the finale), chip pops (outBack), the finale sweep along the whole chain.",
  hash: PLAN.hash,
  pieces: PLAN.pieces.map((q) => ({ id: q.id, L: +q.L.toFixed(3), knots: q.knots.map(([t, s]) => [t, +s.toFixed(3)]) })),
  chainL: +PLAN.chainL.toFixed(3),
  relight: PLAN.relight.map((v) => +v.toFixed(3)),
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
};
export { pieceById, boxById };
