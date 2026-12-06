// scene.config.js — 152-newtons-cradle: "In one side, out the other" (style "newtons-cradle").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: the spool whir while a ball is drawn back, a tick
// when the pull thread lets go, a click at every (integer-indexed) impact, a deep slowed clack + three rising notes as
// the slow-motion pulse crosses the three still balls, and a soft whoosh as the far ball leaves.
import { STYLE_SPEC as S } from "./_atlas/styles/newtons-cradle/spec.js";
import { createPlan, fingerprint, CRADLE as CR, ballCentre } from "./_atlas/styles/newtons-cradle/swing.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "152-newtons-cradle";
export const STYLE = "newtons-cradle";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 152: times + labels verbatim)
export const BEATS = [
  { id: "rest", t: 0, dur: 3, label: "Five steel balls at rest" },
  { id: "one", t: 3, dur: 3, label: "Lift one and let it go" },
  { id: "push", t: 6, dur: 3, label: "The push runs down the row" },
  { id: "two", t: 9, dur: 3, label: "Two in, so two fly out" },
  { id: "still", t: 12, dur: 3, label: "Click, click, until still" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`152: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below, fully in by b.t + LAG.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (swing.js)
const T = (2 * Math.PI) / Math.sqrt(CR.g / CR.L);
const sK = (k) => T / 4 + (k * T) / 2;
const A = 0.45;            // first pull-back (rad, ~26 deg)
const tR1 = 3.25;          // first release
const tSlow = 6.95;        // the slow-motion impact (ball 0 meets the row)
const tGo = 8.0;           // the pulse reaches ball 4; it leaves
const tCatch = 8.8;        // ball 4 at the top of its swing: the pull thread catches it
const tR2 = 9.75;          // two balls released
export const TIMES = { tR1, tSlow, tGo, tCatch, tR2, T };
export const PLAN = createPlan({
  duration: DURATION,
  lift: { ball: 0, from: -0.5, to: 2.7, A: -A },
  phases: [
    {
      id: "one", n: 1, tRel: tR1, sgn0: -1, A0: A, damp: 0.985, end: tCatch,
      // slow motion: ease from real speed into 0.12x arriving exactly at impact 4, hold while the pulse crosses,
      // then leave at 0.12x and speed back up until ball 4 tops out (and is caught)
      warp: [
        [5.9, tSlow, 5.9 - tR1, sK(4), 0.9, 0.12],
        [tSlow, tGo, sK(4), sK(4), 0, 0],
        [tGo, tCatch, sK(4), sK(4) + T / 4, 0.12, 1.0],
      ],
    },
    { id: "two", n: 2, tRel: tR2, sgn0: 1, A0: "carry", damp: 0.975 },
  ],
  hold: { ball: CR.N - 2, liftFrom: 8.85, liftTo: 9.6 },
  lines: [
    { id: "pullA", side: -1, ball: 0, on: -1, hook: -1, rel: tR1, retract: 0.16 },
    { id: "pullB", side: 1, ball: CR.N - 1, on: 8.5, hook: tCatch, rel: tR2, retract: 0.16 },
    { id: "pullC", side: 1, ball: CR.N - 2, on: 8.5, hook: 8.85, rel: tR2, retract: 0.18 },
  ],
  pulse: { t: tSlow, dur: tGo - tSlow, fall: 0.3 },
  extraEvents: [{ kind: "move", t: 12.0, dur: 1.2 }, { kind: "hero", t: 13.0 }],
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "2ff11ef7";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__cradleHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`152-newtons-cradle: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const R = CR.R;
const WIN = { x0: -0.9, x1: 0.9, y0: -0.56, y1: 0.88 };
const ballBox = (i, th) => { const c = ballCentre(i, th); return { box: [[c[0] - R, c[1] - R, -R], [c[0] + R, c[1] + R, R]] }; };
const rest = [0, 1, 2, 3, 4].map((i) => ballBox(i, 0));
const spoolL = [-CR.spool.x - 0.02, CR.spool.y + 0.03, 0], spoolR = [CR.spool.x + 0.02, CR.spool.y + 0.03, 0];
const lo = [0, -0.75]; // balls low in the window: the twin threads rise above them
const S1 = fitShot([...rest, ballBox(0, -A), spoolL], { azimuth: 0.22, elevation: 0.05, fov, window: WIN, fill: 0.96, align: lo });
const S1b = fitShot([...rest, ballBox(0, -A), spoolL], { azimuth: 0.16, elevation: 0.05, fov, window: WIN, fill: 1.0, align: lo });
const S2 = fitShot([...rest, ballBox(0, -A), ballBox(4, A), spoolL, spoolR], { azimuth: -0.12, elevation: 0.07, fov, window: WIN, fill: 0.98, align: lo });
const S3 = fitShot([...rest.slice(0, 5)], { azimuth: 0.3, elevation: 0.03, fov, window: WIN, fill: 0.92, align: [0, -0.55] });
const S4 = fitShot([...rest, ballBox(0, -0.42), ballBox(4, 0.42), spoolL, spoolR], { azimuth: 0.3, elevation: 0.1, fov, window: WIN, fill: 0.98, align: lo });
const S5 = fitShot({ box: [[-CR.postX, 0.0, -0.2], [CR.postX, CR.pivotY + 0.02, 0.2]] }, { azimuth: -0.3, elevation: 0.12, fov, window: { x0: -0.94, x1: 0.94, y0: -0.97, y1: 0.9 }, fill: 1.0 }); // the base may run under the caption; the balls may not (gate below)
const key = (s) => ({ pos: s.pos, target: s.target, fov });
export const SHOTS = { S1, S1b, S2, S3, S4, S5 };
export const CAMERA = [
  { t: 0, ...key(S1) },
  { t: 2.5, ...key(S1b), ease: "inOutSine" },
  { t: 3.45, ...key(S2), ease: "inOutSine" },
  { t: 6.0, ...key(S2) },
  { t: 6.9, ...key(S3), ease: "inOutSine" },
  { t: 8.05, ...key(S3) },
  { t: 9.0, ...key(S4), ease: "inOutSine" },
  { t: 12.0, ...key(S4) },
  { t: 13.2, ...key(S5), ease: "inOutCubic" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing gate: no ball ever under the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
export const FRAMING = framingReport(
  (t) => PLAN.ballsAt(t).map((b, i) => ({ id: `ball${i}`, box: [[b.c[0] - R, b.c[1] - R, -R], [b.c[0] + R, b.c[1] + R, R]] })),
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);
if (!FRAMING.ok && !globalThis.process?.env?.CRADLE_NOGATE) {
  throw new Error(`152-newtons-cradle framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  wind: (e) => [{ type: "whir", dur: e.dur, hz: 150, hz2: 230, gain: 0.1 }],
  cast: (e) => [{ type: "whoosh", dir: "out", dur: Math.max(0.25, e.dur), pitch: 1.6, gain: 0.08 }],
  release: () => [{ type: "tick", dur: 0.025, pitch: 1.5, gain: 0.32 }, { type: "pluck", dur: 0.4, hz: 520, decay: 0.25, bright: 0.5, gain: 0.25 }],
  impact: (e) => {
    const k = Math.min(1.1, e.speed / 2.0) * (e.n > 1 ? 1.12 : 1);
    return [
      { type: "click", dur: 0.03, pitch: e.n > 1 ? 1.5 : 1.8, gain: SND.click.gain * k },
      { type: "clack", dur: 0.07, pitch: e.n > 1 ? 1.25 : 1.5, gain: 0.32 * k },
      { type: "marimba", dur: 0.25, hz: e.n > 1 ? 2350 : 2800, decay: 0.05, mallet: 0.9, gain: 0.1 * k },
    ];
  },
  slowImpact: () => [
    { type: "riser", dur: 0.9, pitch: 0.7, gain: 0.12, t: tSlow - 0.9 },
    { type: "thud", dur: 0.7, pitch: 0.55, gain: SND.slow.gain },
    { type: "clack", dur: 0.18, pitch: 0.5, gain: 0.5 },
  ],
  pulseNote: (e) => [{ type: "marimba", dur: 0.9, hz: [659.25, 880, 1174.66][e.j - 1], decay: 0.35, gain: SND.note.gain }],
  depart: () => [{ type: "whoosh", dir: "out", dur: 0.8, pitch: 0.8, gain: 0.12 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.12 }],
  hero: () => [{ type: "chime", dur: 1.6, pitch: 1.1, notes: 4, gain: 0.16 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 152, pan: (e) => (e.side ? e.side * 0.25 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "swing.js: exact small-angle closed form, one virtual pendulum per phase (n in, n out), integer-indexed impacts at T/4 + kT/2, per-impact damping table, Hermite time warp for slow motion; the pulse is art-directed.",
  planHash: PLAN_HASH_NOW,
  impacts: PLAN.events.filter((e) => e.kind === "impact" || e.kind === "slowImpact").map((e) => +e.t.toFixed(3)),
  framing: FRAMING.ok ? "ok (no ball under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
