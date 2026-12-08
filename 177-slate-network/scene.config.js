// scene.config.js — 177-slate-network: "Everything routes through one" (style "slate-network"). Plain data + the
// style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (network-plan.js) is the single source of truth: the routes on screen, when each line grows and dies, the
// node lights, the camera targets, the framing gate and every sound cue (elbow ticks, arrivals, the held meet tone,
// the descending run as the web dies).
import { STYLE_SPEC as S } from "./_atlas/styles/slate-network/spec.js";
import { createPlan } from "./_atlas/styles/slate-network/network-plan.js";
import { framingReport, sampleCameraKeys, cameraBasis, pxRect } from "./_atlas/kit/framing.js";
import { ease } from "./_atlas/kit/time.js";

export const ID = "177-slate-network";
export const STYLE = "slate-network";
export const TITLE = "Everything routes through one";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 177, labels word for word)
export const BEATS = [
  { id: "rivals", t: 0.0, dur: 3.0, label: "Two rivals, outlined" },
  { id: "links", t: 3.0, dur: 3.0, label: "Each builds its own links" },
  { id: "meet", t: 6.0, dur: 3.0, label: "Both lines meet here" },
  { id: "hold", t: 9.0, dur: 3.0, label: "One small island holds it" },
  { id: "cut", t: 12.0, dur: 3.0, label: "Cut it: the web goes dark" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));
for (const b of BEATS) if (b.label.length > 26) throw new Error(`label too long: ${b.label}`);

// ---------------------------------------------------------------- the one plan
export const PLAN = createPlan(S.plan);
// Node (sound, camera gate) and Chrome (picture) each build the plan from integer routes; RUN_HASH was recorded from
// this code in Node and is confirmed in the page (window.__netHash); any other value fails in both environments.
export const RUN_HASH = "a9c46e80";
if (typeof globalThis.window !== "undefined") globalThis.window.__netHash = PLAN.hash;
if (PLAN.hash !== RUN_HASH && !globalThis.process?.env?.NET_RECORD) {
  throw new Error(`177-slate-network: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- choreography (pure functions of t)
const cl = (x) => Math.min(1, Math.max(0, x));
const sm = (a, b, t) => { const u = cl((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const DRAW = {
  outline: [[0.0, 1.3], [1.3, 2.5]],          // delva, oruma: even speed along the outline
  small: [[1.0, 1.4], [2.2, 2.55]],            // label wipes (small tier, then big)
  big: [[1.2, 1.8], [2.4, 2.95]],
  boxes: { at: 3.0, step: 0.045, dur: 0.34 },
  // "dim, don't remove": when the story moves on (beat 3: to the island) the rivals' labels and outlines step back;
  // beat 4 dims everything but the island to 35 % of perceived brightness (linear 0.14 for glowing lines, whose
  // cores sit in the tone curve's shoulder; 0.3 for flat labels); beat 5 re-lights everything before the cut.
  step: [6.0, 7.0], dimOut: [9.0, 9.8], dimIn: [12.0, 12.25],
  levels: { lines: [1, 0.14], outlines: [0.6, 0.14], labels: [0.5, 0.3] },
  isle: { draw: [9.05, 9.6], tint: [9.0, 9.4] },
  plate: { at: 9.3, dur: 0.38, off: [12.3, 12.7], offTo: 0.45 },
  cut: S.plan.cut,
};
export const outlineDraw = (t) => DRAW.outline.map(([a, b]) => cl((t - a) / (b - a)));
export const labelWipe = (t) => [0, 1].map((k) => [ease.outCubic(cl((t - DRAW.small[k][0]) / (DRAW.small[k][1] - DRAW.small[k][0]))), ease.outCubic(cl((t - DRAW.big[k][0]) / (DRAW.big[k][1] - DRAW.big[k][0])))]);
/** level of a family at t: 1 -> b3 over beat 3's start -> b4 over beat 4's start -> 1 at beat 5 */
const phase = (t, [b3, b4]) => 1 + (b3 - 1) * sm(DRAW.step[0], DRAW.step[1], t) + (b4 - b3) * sm(DRAW.dimOut[0], DRAW.dimOut[1], t) + (1 - b4) * sm(DRAW.dimIn[0], DRAW.dimIn[1], t);
export const dimAt = (t) => phase(t, DRAW.levels.lines);
export const outlineDimAt = (t) => phase(t, DRAW.levels.outlines);
export const labelDimAt = (t) => phase(t, DRAW.levels.labels);
// boxes pop at beat 2: the two capitals first (their stubs start right away), then the rest west -> east (outBack)
const ORDER = PLAN.nodes.map((n) => n.i).sort((a, b) => (PLAN.nodes[b].capital ? 1 : 0) - (PLAN.nodes[a].capital ? 1 : 0) || PLAN.nodes[a].at[0] - PLAN.nodes[b].at[0] || a - b);
export const boxAt = Object.fromEntries(ORDER.map((i, k) => [PLAN.nodes[i].id, +(DRAW.boxes.at + k * DRAW.boxes.step).toFixed(3)]));
export const boxIn = (n, t) => { const u = cl((t - boxAt[n.id]) / DRAW.boxes.dur); return u <= 0 ? 0 : u >= 1 ? 1 : ease.outBack(u); };
/** the island light: on (1), a bright flick at the cut, a stutter, then out (0) — step functions of t only */
export function isleLevel(t) {
  const c = DRAW.cut.at;
  if (t < c) return 1;
  if (t < c + 0.06) return 1.7;
  if (t < c + 0.1) return 0.12;
  if (t < c + 0.14) return 0.55;
  return 0.55 * (1 - sm(c + 0.14, c + 0.22, t));
}
export const plateLevel = (t) => 1 - (1 - DRAW.plate.offTo) * sm(DRAW.plate.off[0], DRAW.plate.off[1], t);
export const platePop = (t) => { const u = cl((t - DRAW.plate.at) / DRAW.plate.dur); return u <= 0 ? 0 : u >= 1 ? 1 : ease.outBack(u); };

// ---------------------------------------------------------------- camera (oblique orbit keys)
const FOV = S.camera.fov;
const SL = S.slab;
const ORB = (target, az, el, dist) => ({
  pos: [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)],
  target, fov: FOV,
});
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const K = (t, s, e = "inOutSine") => ({ t, pos: s.pos.map(r4), target: s.target.map(r4), fov: FOV, ease: e });
const SHOT = {
  open: ORB([0, 0, 0.45], -0.07, 1.02, 23.2),
  links: ORB([0, 0, 0.35], 0.02, 1.05, 22.2),
  push: ORB([0, 0, 0.05], -0.04, 1.0, 13.0),
  hold: ORB([0.05, 0, -0.05], -0.11, 1.03, 12.2),
  wide: ORB([0, 0, 0.42], -0.02, 1.07, 22.8),
  end: ORB([0, 0, 0.42], -0.035, 1.07, 22.5),
};
export const CAMERA = [
  K(0, SHOT.open),
  K(5.9, SHOT.links),
  K(8.7, SHOT.push),
  K(11.4, SHOT.hold),
  K(13.7, SHOT.wide),
  K(DURATION, SHOT.end, "linear"),
];
export const SHOTS = SHOT;

// ---------------------------------------------------------------- framing gates (replay the rig exactly)
/** where the frame's NDC point (nx, ny) hits the sea plane */
function hitPlane(cam, nx, ny) {
  const b = cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  const d = [0, 1, 2].map((k) => -b.back[k] + b.right[k] * nx * th * asp + b.up[k] * ny * th);
  if (d[1] >= -1e-6) return null;
  const s = -cam.pos[1] / d[1];
  return [cam.pos[0] + d[0] * s, cam.pos[2] + d[2] * s];
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]];
/** (1) the slab covers the whole frame at every sample (worst overshoot past its edge, m; < 0 = inside) */
export const COVER = (() => {
  let worst = -Infinity, at = 0;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30, cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov: FOV });
    for (const [nx, ny] of CORNERS) {
      const h = hitPlane(cam, nx, ny);
      const o = h ? Math.max(SL.x0 - h[0], h[0] - SL.x1, SL.z0 - h[1], h[1] - SL.z1) : Infinity;
      if (o > worst) { worst = o; at = t; }
    }
  }
  return { worst: +worst.toFixed(3), at: +at.toFixed(3), ok: worst <= -0.5 };
})();
if (!COVER.ok && !globalThis.process?.env?.NET_NOGATE) throw new Error(`177-slate-network: the frame sees past the slab at t=${COVER.at} (${COVER.worst} m)`);
// (2) each beat's subject stays inside the frame, above the caption plate and clear of the badge corner
const CAPR = pxRect(S.caption.x - 12, S.caption.y - 12, S.caption.w + 24, S.caption.h + 24);
const BADGE = pxRect(0, 0, 150, 120);
const H = S.plan.net.hover;
const nodePts = (id) => { const n = PLAN.node[id], a = n.box / 2; return [[n.at[0] - a, H, n.at[1] - a], [n.at[0] + a, H, n.at[1] + a]]; };
const every = (p, k) => p.filter((_, i) => i % k === 0).map(([x, z]) => [x, 0.1, z]);
const LB = S.labels;
const labelPts = (nm) => { const q = LB[nm]; return [[q.at[0], 0.3, q.at[1] - q.cap - q.smallCap * 1.6], [q.at[0] + q.cap * 3.7, 0.3, q.at[1] + 0.05]]; };
const PQ = S.plate;
const platePts = [[PQ.at[0] - PQ.w / 2, PQ.y, PQ.at[1] - PQ.d / 2], [PQ.at[0] + PQ.w / 2, PQ.y, PQ.at[1] + PQ.d / 2]];
const gate = (t) => {
  const out = [];
  const wide = t < 6.3 || t >= 13.9;
  if (wide) {
    out.push({ id: "delva", pts: every(PLAN.outlines.delva, 3), keepOut: false });
    out.push({ id: "oruma", pts: every(PLAN.outlines.oruma, 3), keepOut: false });
    out.push({ id: "labelD", pts: labelPts("delva") }, { id: "labelO", pts: labelPts("oruma") });
  }
  if (t >= 3 && (t < 6.3 || t >= 13.9)) for (const n of PLAN.nodes) out.push({ id: `n:${n.id}`, pts: nodePts(n.id) });
  if (t >= 6 && t < 13.9) for (const id of ["X", "c5", "s5", "c4", "s4"]) out.push({ id: `n:${id}`, pts: nodePts(id) });
  if (t >= 9.3 && t < 13.5) out.push({ id: "plate", pts: platePts });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: FOV, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 },
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.NET_NOGATE) {
  throw new Error(`177-slate-network framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 8), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan / DRAW table
const SND = S.sound;
const pan = (x) => Math.max(-0.8, Math.min(0.8, x / 10));
const elbowTicks = PLAN.elbows.filter((e) => e.t < 9).map((e, k) => ({
  t: +e.t.toFixed(3), type: "tick", gain: SND.tick.gain * (e.end ? 1.25 : 1),
  pitch: (e.side === "coral" ? SND.tick.coral : SND.tick.sky) * (1 + SND.tick.rise * Math.min(12, k / 2)), pan: pan(e.x), seed: 100 + k,
}));
const nodeBlips = PLAN.nodes.filter((n) => n.side !== "choke" && n.lit > boxAt[n.id] + 0.2 && n.lit < 9).map((n, k) => ({
  t: +n.lit.toFixed(3), type: "blip", notes: [0, 7], dur: 0.06, pitch: n.side === "coral" ? 1.2 : 0.9, gain: SND.node.gain, pan: pan(n.at[0]), seed: 200 + k,
}));
const boxPops = ORDER.map((i, k) => ({ t: boxAt[PLAN.nodes[i].id], type: "blip", notes: [0], dur: 0.05, pitch: 0.55 + 0.04 * k, gain: 0.07, pan: pan(PLAN.nodes[i].at[0]), seed: 240 + k }));
const xPlucks = PLAN.xArrivals.map((a, k) => ({ t: +a.t.toFixed(3), type: "pluck", hz: a.side === "coral" ? 440 : 330, decay: 0.9, dur: 1.0, gain: 0.5, pan: a.side === "coral" ? -0.25 : 0.25, seed: 300 + k }));
// the descending run follows the wave: a note every RUN_STEP s from the wave start to the last death, falling in
// pitch, each note's gain = the share of trunk length still lit at that moment (from the plan)
const RUN_STEP = 0.2;
const trunks = PLAN.lines.filter((l) => l.kind === "trunk");
const litShare = (t) => { const r = PLAN.waveR(t); return trunks.reduce((s, l) => s + Math.max(0, l.len - Math.max(0, r)), 0) / trunks.reduce((s, l) => s + l.len, 0); };
const lastDeath = PLAN.deaths[PLAN.deaths.length - 1].t;
const run = [];
for (let k = 0; S.plan.cut.wave + k * RUN_STEP <= lastDeath + 1e-9; k++) {
  const t = +(S.plan.cut.wave + k * RUN_STEP).toFixed(3);
  run.push({ t, type: "marimba", hz: +(SND.run.hz * Math.pow(2, SND.run.notes[Math.min(k, SND.run.notes.length - 1)] / 12)).toFixed(3),
    dur: 0.9, decay: 0.4, gain: +(SND.run.gain * (0.35 + 0.65 * litShare(t))).toFixed(3), pan: +(0.5 * Math.sin(k * 1.7)).toFixed(3), seed: 500 + k });
}
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 15], attack: 1.2, release: 2.0, brightness: SND.bed.brightness, seed: 3 },
  // beat 1: two outlines stroke on, two labels wipe in
  { t: DRAW.outline[0][0], type: "whoosh", dir: "in", dur: 1.3, pitch: 1.15, gain: 0.22, pan: -0.35, seed: 5 },
  { t: DRAW.outline[1][0], type: "whoosh", dir: "in", dur: 1.2, pitch: 0.9, gain: 0.22, pan: 0.35, seed: 7 },
  ...[0, 1].map((k) => ({ t: DRAW.big[k][0], type: "click", gain: 0.25, pitch: k ? 0.85 : 1.1, pan: k ? 0.4 : -0.4, seed: 11 + k })),
  // beat 2-3: boxes, elbow ticks (pitch by actor, rising), node lights, arrivals at the island
  ...boxPops, ...elbowTicks, ...nodeBlips, ...xPlucks,
  // the held tone: from the moment both sides have reached the island to the end of beat 3
  { t: +PLAN.meet.toFixed(3), type: "pad", bus: "sfx", dur: +(Bt.hold.t - PLAN.meet + 0.4).toFixed(3), gain: SND.meet.gain, root: SND.meet.root, chord: [0, 7, 12], attack: 0.35, release: 0.7, brightness: 1400, seed: 41 },
  // beat 4: the island lights amber, the plate pops
  { t: DRAW.isle.tint[0], type: "chime", dur: 1.4, pitch: 0.75, gain: 0.16, seed: 51 },
  { t: DRAW.plate.at, type: "pop", gain: 0.42, pitch: 0.8, seed: 53 },
  // beat 5: the cut, then a descending run as each line through the island goes dark
  { t: DRAW.cut.at, type: "thud", gain: 0.75, pitch: 0.9, seed: 61 },
  { t: DRAW.cut.at, type: "clack", gain: 0.35, pitch: 0.7, seed: 63 },
  { t: DRAW.cut.wave, type: "whoosh", dir: "out", dur: 1.6, pitch: 0.6, gain: 0.2, seed: 65 },
  ...run,
  { t: +(PLAN.deaths[PLAN.deaths.length - 1].t + 0.25).toFixed(3), type: "chime", dur: 1.4, pitch: 0.5, gain: 0.12, seed: 71 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "network-plan.js: seeded coasts and countries (implicit fields, marching-squares outlines); 13 nodes; 14 orthogonal routes on a 25 mm grid with lane offsets chosen by exhaustive permutation search (0 crossings); constant growth speed; the cut wave runs outward from the choke along every trunk.",
  hash: PLAN.hash,
  chokeCheck: PLAN.chokeCheck,
  crossings: PLAN.crossings,
  meet: +PLAN.meet.toFixed(3),
  deaths: PLAN.deaths.map((d) => [d.line, +d.t.toFixed(3)]),
  cover: COVER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
};
