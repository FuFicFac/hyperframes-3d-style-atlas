// scene.config.js — 188-ant-farm: "Dig once, follow forever" (style "ant-farm").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME dig plan gives the picture and the sound: a dry tick per dug cell (pitch by depth), a
// grain patter per grain dropped on the mound, a soft click per seed put down in the store, a rising marimba figure as
// the store road starts to glow, soft room tone under it all.
// World: the habitat stands on the desk at the origin, front pane toward +z; inner floor at y = Y0 (0.038 m).
import { STYLE_SPEC as S } from "./_atlas/styles/ant-farm/spec.js";
import { createPlan, fingerprint, verify } from "./_atlas/styles/ant-farm/dig-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "188-ant-farm";
export const STYLE = "ant-farm";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 188: times + labels verbatim)
export const BEATS = [
  { id: "panes", t: 0, dur: 3, label: "Sand between two panes" },
  { id: "shaft", t: 3, dur: 3, label: "One shaft goes straight down" },
  { id: "branch", t: 6, dur: 3, label: "Then it branches" },
  { id: "store", t: 9, dur: 3, label: "A store room fills up" },
  { id: "road", t: 12, dur: 3, label: "Every ant takes the same road" },
];
// exactly one label at all times: at a beat start the old label rolls up out of the fixed plate while the new one
// rolls in from below; the new label is fully in by b.t + ROLL (it never appears before its picture).
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: (t - b.t) / ROLL };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the dig plan (dig-plan.js)
export const PLAN = createPlan({ ...S.farm, gap: S.habitat.gap });
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "6d6c8304";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__antHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`188-ant-farm: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
// the storyboard's promises, asserted on the plan: mound area = grains carried, one grain per dug cell, no branch
// before beat 3, the store dug before its first seed, no traffic off the store road in beat 5
export const VERIFY = verify(PLAN, { quietFrom: 12 });
if (VERIFY.firstSeed < 9.0 || VERIFY.firstSeed > 9.4) throw new Error(`188-ant-farm: first seed lands at ${VERIFY.firstSeed}, not at the start of beat 4`);
{
  const opened = (b, t) => PLAN.net.branches[b].chamber.filter((id) => PLAN.cells[id].te <= t).length;
  if (opened("store", 9) < PLAN.net.branches.store.chamber.length) throw new Error("188-ant-farm: store chamber not open by 9 s");
  for (const b of ["deep", "west"]) if (opened(b, 10.5) < 3) throw new Error(`188-ant-farm: chamber ${b} barely open by 10.5 s`);
}

// ---------------------------------------------------------------- the road glow (beat 5): level from the traffic table
const sstep = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const ROAD_MAX = Math.max(1, ...Array.from({ length: 13 }, (_, i) => PLAN.trafficAt(12 + i * 0.25).on));
export const roadAt = (t) => {
  if (t < 12) return { level: 0, front: 0 };
  const tr = PLAN.trafficAt(t).on / ROAD_MAX;
  const u = Math.min(1, (t - 12) / 1.3);
  return { level: sstep(12.0, 12.6, t) * (0.75 + 0.25 * tr), front: 0.05 + 1.05 * (1 - (1 - u) ** 3) };
};

// ---------------------------------------------------------------- camera: one move per beat, still holds
const H = S.habitat, Y0 = H.baseH + H.bottomBar, fov = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** shot(target x, target y (world), distance, yaw deg (+ = camera to the right), elevation deg) */
const shot = (tx, ty, d, yaw, el) => {
  const a = (yaw * Math.PI) / 180, e = (el * Math.PI) / 180;
  return { pos: [tx + d * Math.sin(a) * Math.cos(e), ty + d * Math.sin(e), 0.005 + d * Math.cos(a) * Math.cos(e)].map(r5), target: [tx, ty, 0.005].map(r5), fov };
};
export const SHOTS = {
  A0: shot(0.017, 0.152, 0.56, 11, 4),
  A1: shot(0.012, 0.152, 0.55, 7, 4),
  B: shot(0.004, 0.172, 0.285, 8, 6),
  C: shot(0.012, 0.152, 0.205, -5, 3),
  D: shot(0.04, 0.183, 0.245, 4, 5),
  E: shot(-0.011, 0.154, 0.548, -7, 4),
};
const K = SHOTS;
export const CAMERA = [
  { t: 0, ...K.A0 },
  { t: 2.9, ...K.A1, ease: "inOutSine" },
  { t: 4.3, ...K.B, ease: "inOutCubic" },
  { t: 6.0, ...K.B },
  { t: 8.4, ...K.C, ease: "inOutCubic" },
  { t: 9.0, ...K.C },
  { t: 10.3, ...K.D, ease: "inOutCubic" },
  { t: 12.0, ...K.D },
  { t: 13.6, ...K.E, ease: "inOutCubic" },
  { t: DURATION, ...K.E },
];

// ---------------------------------------------------------------- framing gate: the beat's subject in frame, never under the plate
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x - 6, C.y - 6, C.w + 24, C.h + 24);
const w = (x, y) => [x, Y0 + y, 0.006];
const box = (x0, x1, y0, y1) => [w(x0, y0), w(x1, y0), w(x0, y1), w(x1, y1)];
const cellsOf = (b) => PLAN.net.branches[b].cells.map((id) => PLAN.cells[id]);
const bboxOf = (cs, m = 0.006) => box(Math.min(...cs.map((c) => c.x)) - m, Math.max(...cs.map((c) => c.x)) + m, Math.min(...cs.map((c) => c.y)) - m, Math.max(...cs.map((c) => c.y)) + m);
const shaft = PLAN.cells.filter((c) => c.branch === "shaft");
const ex = PLAN.net.entrance.x, sy = PLAN.net.entrance.y;
const west = cellsOf("west"), store = cellsOf("store"), road = PLAN.path.map((id) => PLAN.cells[id]);
const F1 = PLAN.cells[PLAN.net.branches.store.fork];
const chamberOf = (b) => PLAN.net.branches[b].chamber.map((id) => PLAN.cells[id]);
const REGIONS = [
  { id: "entrance", from: 0, to: 3, pts: box(ex - 0.03, ex + 0.03, sy - 0.01, sy + 0.012) },
  { id: "shaft+mound", from: 3, to: 6, pts: [...bboxOf(shaft, 0.006), ...box(ex - 0.05, ex + 0.03, sy, sy + 0.016)] },
  { id: "fork", from: 6.0, to: 9, pts: bboxOf([F1, ...west.slice(0, 2), ...store.slice(0, 2)], 0.006) },
  { id: "storeChamber", from: 7.2, to: 12, pts: bboxOf(chamberOf("store"), 0.008) },
  { id: "pile", from: 10.0, to: 12, pts: box(ex - 0.01, PLAN.pile[0].x + 0.012, sy - 0.006, sy + 0.012) },
  { id: "road", from: 12, to: 15, pts: [...bboxOf(road, 0.006), ...bboxOf(chamberOf("store"), 0.006)] },
  { id: "network", from: 13.6, to: 15, pts: [...bboxOf(PLAN.cells.filter((c) => c.te < 99), 0.008), ...box(-0.1, 0.1, sy, sy + 0.02)] },
];
export const FRAMING = framingReport(REGIONS.map((r) => ({ ...r, required: true })), CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.ANT_NOGATE) throw new Error(`188-ant-farm framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
// the wides fill the frame: the habitat's outer frame spans at least 86 % of the frame width
const outerW = H.innerW + 2 * H.bar;
export const FILL = [0, 1.5, 2.9, 13.6, 14.3, 15].map((t) => {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const L = projectPoint(cam, [-outerW / 2, 0.14, 0.02]), R = projectPoint(cam, [outerW / 2, 0.14, 0.02]);
  return Math.round(((R[0] - L[0]) / 2) * 1000) / 1000;
});
if (Math.min(...FILL) < 0.86 && !globalThis.process?.env?.ANT_NOGATE) throw new Error(`188-ant-farm: wide does not fill the frame ${FILL}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99];
const extra = [
  ...NOTES.map((hz, i) => ({ kind: "note", t: 12.05 + i * 0.26 + (i === 5 ? 0.08 : 0), hz, last: i === 5 })),
  { kind: "move", t: 3.0, dur: 1.3 }, { kind: "move", t: 6.1, dur: 2.2 }, { kind: "move", t: 9.05, dur: 1.2 }, { kind: "move", t: 12.05, dur: 1.5 },
];
const VOICES = {
  dig: (e) => [{ type: "tick", dur: 0.018, pitch: 1.55 - Math.min(0.7, e.depth * 5), gain: SND.dig.gain }],
  drop: (e) => [
    { type: "rustle", dur: 0.12, density: 0.6, pitch: 1.6, gain: SND.patter.gain },
    { type: "tick", dur: 0.01, pitch: 2.3, gain: SND.patter.gain * 0.5, offset: 0.04 },
  ],
  seed: () => [{ type: "click", dur: 0.022, pitch: 1.2, gain: SND.seed.gain }],
  note: (e) => [{ type: "marimba", hz: e.hz, dur: e.last ? 1.6 : 0.9, decay: e.last ? 0.5 : 0.3, notes: e.last ? [0, 4, 7] : [0], step: 0.05, gain: SND.marimba.gain * (e.last ? 0.75 : 1) }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.5, q: 0.8, gain: 0.06 }],
};
export const EVENTS = [...PLAN.events, ...extra].filter((e) => e.t >= 0 && e.t < DURATION).sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "rumble", dur: DURATION, gain: SND.room.gain, pitch: 0.6, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 188 }),
];
export const DUCK = [];
export const NOTES_META = {
  mechanism: "dig-plan.js: seeded tunnel tree (one cell = one grain load), discrete-event dig plan over 26 ants walking the dug graph, raised-cosine mound per delivered grain, Dijkstra store road, per-edge traffic table.",
  planHash: PLAN_HASH_NOW,
  verify: VERIFY,
  framing: FRAMING.ok ? "ok (each beat's subject in frame, never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  fill: FILL,
};
