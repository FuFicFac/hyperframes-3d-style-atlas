// scene.config.js — 198-scratchboard: "Scratch light out of black" (style "scratchboard").
// Plain data + the style's pure planner (scratch-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The beats set every window of the plan; the picture, the camera's follow target and
// every sound cue read the same stroke table.
// World: the board is centred at the origin on a table at y = 0, inked top at S.board.hardboard + S.board.clay; seen
// from the near edge (+Z). Board x = world x, board y = world -z.
import { STYLE_SPEC as S } from "./_atlas/styles/scratchboard/spec.js";
import { createScratchPlan } from "./_atlas/styles/scratchboard/scratch-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";
import { ease, clamp, lerp } from "./_atlas/kit/time.js";

export const ID = "198-scratchboard";
export const STYLE = "scratchboard";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Scratch light out of black";

// ---------------------------------------------------------------- beats (storyboard times + labels)
// Beat 3's storyboard label "Short strokes make feathers" is 27 characters; the run rule (26 max) drops one word.
export const BEATS = [
  { id: "black", t: 0, dur: 3.0, label: "A board painted black" },
  { id: "white", t: 3.0, dur: 3.0, label: "Every scratch is white" },
  { id: "feathers", t: 6.0, dur: 3.0, label: "Strokes make feathers" },
  { id: "light", t: 9.0, dur: 3.0, label: "More lines, more light" },
  { id: "owl", t: 12.0, dur: 3.0, label: "Scratch light out of black" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
// the caption roll for beat k runs [t - lead, t - lead + roll]: the new line is fully in 0.15 s after the beat starts
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t - S.caption.lead : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan (every window from the beats)
export const PLAN_CFG = {
  windows: {
    approach: [0, 0.3],
    first: [0.3, B.white.t - 0.2],
    contour: [B.white.t - 0.04, B.feathers.t - 0.26],
    feather: [B.feathers.t - 0.12, B.light.t - 0.16],
    cross: [B.light.t - 0.12, B.light.t + 0.92],
    rays: [B.light.t + 0.96, B.light.t + 1.8],
    stipple: [B.light.t + 1.86, B.owl.t - 0.2],
    highlight: [B.owl.t - 0.08, B.owl.t + 0.62],
    exit: [B.owl.t + 0.62, B.owl.t + 1.2],
  },
};
export const PLAN = createScratchPlan(PLAN_CFG);

// Picture (Chrome) and sound (Node) both use the stroke table: record its fingerprint and fail loudly in either
// environment if they ever disagree (SCRATCH_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "c6bca6a5";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__scratchHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.SCRATCH_RECORD) {
  throw new Error(`198-scratchboard: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: a follow target from the plan, eased shot keys
const TOP = S.board.hardboard + S.board.clay, fov = S.camera.fov;
const W3 = (b, h = TOP) => [b[0], h, -b[1]];
const orbit = (tg, az, el, d) => [tg[0] + d * Math.sin(az) * Math.cos(el), tg[1] + d * Math.sin(el), tg[2] + d * Math.cos(az) * Math.cos(el)];
const tipSmooth = (t) => PLAN.smoothTip(Math.max(0, t - 0.22), 0.4, 12); // lags the blade: the fresh groove trails across the frame
// the final wide: the whole picture, front-on from high up, filling the frame (board fills it too)
const D = PLAN.design;
const DESIGN_PTS = [W3(D.designBox.min), W3(D.designBox.max), W3([D.designBox.min[0], D.designBox.max[1]]), W3([D.designBox.max[0], D.designBox.min[1]])];
const FIN = fitShot(DESIGN_PTS, { azimuth: 0, elevation: 1.2, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, fill: 1.0, align: [0, 0] });
const finTarget = FIN.target, finD = Math.hypot(FIN.pos[0] - FIN.target[0], FIN.pos[1] - FIN.target[1], FIN.pos[2] - FIN.target[2]);
// shot keys: { t, tgt: board xy | "tip", az, el, d, ease } — interpolated in (target, az, el, distance): moves are arcs
const SHOTS = [
  { t: 0.0, tgt: "tip", az: -1.02, el: 0.36, d: 0.22 },
  { t: 2.7, tgt: "tip", az: -0.94, el: 0.44, d: 0.17 },
  { t: 3.45, tgt: "tip", az: -0.86, el: 0.5, d: 0.125 },
  { t: 4.35, tgt: "tip", az: -0.8, el: 0.56, d: 0.15 },
  { t: 5.55, tgt: [0.0, -0.002], az: -0.46, el: 0.82, d: 0.46 },
  { t: 6.35, tgt: [0.0, -0.014], az: -0.36, el: 0.94, d: 0.27 },
  { t: 7.9, tgt: [0.0, -0.006], az: -0.28, el: 0.98, d: 0.3 },
  { t: 8.9, tgt: [-0.022, -0.012], az: -0.55, el: 0.92, d: 0.25 },
  { t: 9.9, tgt: [-0.02, -0.008], az: -0.52, el: 0.95, d: 0.24 },
  { t: 10.55, tgt: [0.0, 0.054], az: -0.3, el: 1.0, d: 0.185 },
  { t: 11.5, tgt: [0.0, 0.054], az: -0.27, el: 1.02, d: 0.172 },
  { t: 13.1, tgt: [finTarget[0], -finTarget[2]], tgtY: finTarget[1], az: 0, el: 1.2, d: finD },
  { t: DURATION, tgt: [finTarget[0], -finTarget[2]], tgtY: finTarget[1], az: 0, el: 1.2, d: finD * 0.985 },
];
function camAt(t) {
  let i = 0;
  while (i + 1 < SHOTS.length && t >= SHOTS[i + 1].t) i++;
  const a = SHOTS[i], b = SHOTS[Math.min(i + 1, SHOTS.length - 1)];
  const u = b === a ? 0 : ease.inOutSine(clamp((t - a.t) / (b.t - a.t)));
  const tg = (s) => { const p = s.tgt === "tip" ? tipSmooth(t) : s.tgt; return W3(p, s.tgtY ?? TOP); };
  const ta = tg(a), tb = tg(b);
  const target = [lerp(ta[0], tb[0], u), lerp(ta[1], tb[1], u), lerp(ta[2], tb[2], u)];
  const pos = orbit(target, lerp(a.az, b.az, u), lerp(a.el, b.el, u), lerp(a.d, b.d, u));
  return { pos, target };
}
const r5 = (v) => +v.toFixed(5);
export const CAMERA = [];
for (let f = 0; f <= DURATION * FPS; f++) {
  const t = f / FPS, c = camAt(t);
  CAMERA.push({ t: +t.toFixed(6), pos: c.pos.map(r5), target: c.target.map(r5), fov, ease: "linear" });
}

// ---------------------------------------------------------------- framing gate
// caption plate (bottom-left) as an NDC rect: the owl stays clear of it in the medium and wide shots
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 640, S.caption.h);
const OWL_BOX = { box: [W3(D.owlBox.min, 0), W3(D.owlBox.max, TOP)] };
export const FRAMING = framingReport(
  (t) => {
    const R = [];
    const tl = PLAN.toolAt(t);
    if (tl.stroke >= 0 && t < B.white.t + 1.6) R.push({ id: "tip", pts: [W3([tl.x, tl.y])], window: { x0: -0.9, x1: 0.9, y0: -0.75, y1: 0.9 } });
    if (t >= 13.1) R.push({ id: "owl", ...OWL_BOX }, { id: "design", pts: DESIGN_PTS, keepOut: false });
    return R;
  },
  CAMERA, { duration: DURATION, fov, safe: 0.99, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const k01 = (x) => Math.max(0, Math.min(1, x));
const VOICES = {
  approach: (e) => [{ type: "whoosh", dir: "in", dur: Math.max(0.2, e.dur + 0.05), q: 1.2, pitch: 1.3, gain: 0.12 }],
  touch: () => [{ type: "tick", pitch: 1.1, gain: 0.35 }, { type: "thud", pitch: 2.4, dur: 0.12, gain: 0.1 }],
  scratch: (e) => {
    const slow = e.group === "first" || (e.group === "contour" && e.speed < 0.5);
    if (slow) return [
      { type: "penScratch", dur: e.dur, speed: 0.6 + k01(e.speed / 0.4), pitch: SND.scratch.pitch, gain: SND.scratch.gain },
      { type: "penScratch", dur: e.dur, speed: 1.4, pitch: SND.scratch.pitch * 0.62, gain: SND.scratch.gain * 0.5, offset: 0.004 },
    ];
    const g = e.group === "contour" ? SND.fast.gain * 1.25 : SND.fast.gain;
    return [{ type: "penScratch", dur: Math.max(0.03, Math.min(0.25, e.dur)), speed: 1.8, pitch: SND.scratch.pitch * (e.type === "feather" ? 1.12 : e.type === "cross" ? 0.95 : 1.04), gain: g * (0.75 + 0.5 * k01(e.len / 0.03)) }];
  },
  dot: (e) => [{ type: "tick", pitch: e.big ? 1.25 : 1.7, gain: e.big ? SND.dot.gain * 1.4 : SND.dot.gain }],
  lift: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, q: 1.1, pitch: 1.1, gain: 0.14 }],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  // quiet room: a low dark pad + a faint rumble under everything
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 7, 12], dur: DURATION, attack: 0.8, release: 1.4, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  { t: 0, type: "rumble", dur: DURATION, pitch: 0.7, gain: SND.room.gain, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 311, pan: (e) => e.pan ?? 0 }),
  // the low warm final note as the finished owl opens up
  { t: B.owl.t + 0.05, type: "marimba", hz: SND.note.hz, notes: [0, 7, 12], step: 0.11, decay: 0.9, mallet: 0.25, dur: 2.8, gain: SND.note.gain, seed: 13 },
  { t: B.owl.t + 0.05, type: "pad", root: SND.note.hz, chord: [0, 7, 12, 16], dur: 2.9, attack: 0.5, release: 1.2, brightness: 700, gain: SND.note.padGain, seed: 15 },
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  strokes: PLAN.strokes.length,
  counts: PLAN.counts,
  flakes: PLAN.flakes.length,
  carveEnd: +PLAN.carveEnd.toFixed(3),
  density: PLAN.density,
  framing: { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans.slice(0, 8) },
  labelChange: "beat 3 storyboard label 'Short strokes make feathers' (27 chars) shortened to 'Strokes make feathers' (run rule: 26 max, drop one word)",
  mechanism: "scratch-plan.js: owl-on-a-branch knot curves -> contour strokes; breast scallop rows, wing quills, cheek ruff, tufts and tail feathers kept clear of every contour by a distance grid; lit-side cross-hatch at a set pitch per region; disc rays; eye stipple; bark + leaf veins. Each stroke [t0, t1] at constant speed; the groove shader shows distance < half width to the revealed centre line.",
};
