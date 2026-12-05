// scene.config.js — 140-iron-filings: "See the invisible field" (style "iron-filings").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). Every sound cue comes from the EVENTS table below (fixed times, no float decisions), and the
// same table times drive the picture's plan (magnet keys, taps, snap, cutaways), so picture and sound cannot disagree.
// World: table at y = 0, paper at y = SHEET.y (0.05 m), magnets lie on the table under the paper.
import { STYLE_SPEC as S } from "./_atlas/styles/iron-filings/spec.js";
import { createPlan, traceLines, chargesOf, SHEET, MAG } from "./_atlas/styles/iron-filings/field.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "140-iron-filings";
export const STYLE = "iron-filings";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 140: times + labels verbatim)
export const BEATS = [
  { id: "scatter", t: 0, dur: 3, label: "Scattered iron, no pattern", lines: ["Scattered iron,", "no pattern"] },
  { id: "slide", t: 3, dur: 3, label: "Slide a magnet underneath", lines: ["Slide a magnet", "underneath"] },
  { id: "snap", t: 6, dur: 3, label: "Every grain turns in line", lines: ["Every grain", "turns in line"] },
  { id: "bridge", t: 9, dur: 3, label: "Opposite poles: bridges", lines: ["Opposite poles:", "bridges"] },
  { id: "wall", t: 12, dur: 3, label: "Like poles: a wall between", lines: ["Like poles:", "a wall between"] },
];
for (const b of BEATS) {
  if (b.lines.join(" ") !== b.label) throw new Error(`140: wrapped label differs: ${b.label}`);
  if (b.label.length > 26) throw new Error(`140: label too long: ${b.label}`);
}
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
const T = Object.fromEntries(BEATS.map((b) => [b.id, b.t]));

// ---------------------------------------------------------------- the plan (field.js)
const ZC = -0.03;     // magnets' line on the sheet (slightly above centre in frame: clear of the caption)
const PI = Math.PI;
export const TIMES = {
  m1In: [T.slide + 0.05, T.slide + 1.45],          // magnet 1 slides in from just off the right edge
  taps: [T.slide + 2.2, T.slide + 2.6],            // tap, tap
  snapTap: T.snap + 0.05, snap: T.snap + 0.08,     // third tap: the snap
  lines: [T.snap + 0.75, T.snap + 1.95, T.snap + 2.45, T.snap + 2.95],
  m2In: [T.bridge + 0.1, T.bridge + 0.9],          // magnet 2 in from the right, S end facing magnet 1's N
  bridgeTap: T.bridge + 1.0,
  linesB: [T.bridge + 1.15, T.bridge + 1.85, T.bridge + 2.6, T.bridge + 2.95],
  linesC: [T.wall + 0.95, T.wall + 1.7, Infinity, Infinity],
  flip: [T.wall + 0.03, T.wall + 0.65],            // magnet 2 turns end for end: N faces N
  wallTap: T.wall + 0.75,
  hero: T.wall + 0.95,
};
const TM = TIMES;
export const PLAN = createPlan({
  seed: 140,
  count: S.filings.count,
  magY: MAG.h / 2,
  magnets: [
    { appear: T.slide, keys: [
      { t: TM.m1In[0], x: 1.0, z: ZC, a: 0 },
      { t: TM.m1In[1], x: 0, z: ZC, a: 0, ease: "outCubic" },
      { t: TM.m2In[0], x: 0, z: ZC, a: 0 },
      { t: TM.m2In[1], x: -0.36, z: ZC, a: 0, ease: "inOutCubic" },
    ] },
    { appear: T.bridge + 0.02, keys: [
      { t: TM.m2In[0], x: 1.2, z: ZC, a: 0 },
      { t: TM.m2In[1], x: 0.36, z: ZC, a: 0, ease: "outCubic" },
      { t: TM.flip[0], x: 0.36, z: ZC, a: 0 },
      { t: TM.flip[1], x: 0.36, z: ZC, a: PI, ease: "inOutCubic" },
    ] },
  ],
  taps: [
    { t: TM.taps[0], amp: 0.003 }, { t: TM.taps[1], amp: 0.003 }, { t: TM.snapTap, amp: 0.0045 },
    { t: TM.bridgeTap, amp: 0.0022 }, { t: TM.wallTap, amp: 0.0022 },
  ],
  snap: { t: TM.snap, ripple: 0.62, dur: 0.42, reach: 0.62 },
  sprinkle: { pre: 0.38, t0: 0.0, t1: 2.35, fall: 0.3, drop: 0.12 },
  clear: [
    [T.slide - 0.1, T.slide + 0.2, TM.m1In[1] + 0.05, TM.m1In[1] + 0.55, 1],
    [T.bridge, T.bridge + 0.25, TM.m2In[1] + 0.05, TM.m2In[1] + 0.5, 1],
    [T.wall, T.wall + 0.2, TM.flip[1] + 0.05, TM.flip[1] + 0.45, 1],
  ],
  align: S.filings,
  events: [
    { kind: "sprinkle", t: 0.0, dur: 1.1 }, { kind: "sprinkle", t: 0.75, dur: 1.0 }, { kind: "sprinkle", t: 1.5, dur: 1.0 },
    ...[0.12, 0.33, 0.51, 0.74, 0.92, 1.16, 1.37, 1.55, 1.78, 1.96, 2.18, 2.34].map((t) => ({ kind: "grain", t })),
    { kind: "clear", t: T.slide }, { kind: "slide", t: TM.m1In[0], dur: TM.m1In[1] - TM.m1In[0] }, { kind: "stop", t: TM.m1In[1] },
    { kind: "tap", t: TM.taps[0] }, { kind: "tap", t: TM.taps[1] }, { kind: "tap", t: TM.snapTap, big: true },
    { kind: "snap", t: TM.snap }, { kind: "lines", t: TM.lines[0], dur: TM.lines[1] - TM.lines[0] },
    { kind: "clear", t: T.bridge }, { kind: "slide", t: TM.m2In[0], dur: TM.m2In[1] - TM.m2In[0] }, { kind: "stop", t: TM.m2In[1] },
    { kind: "settle", t: TM.m2In[0] + 0.5, dur: 1.0 }, { kind: "tap", t: TM.bridgeTap },
    { kind: "clear", t: T.wall }, { kind: "turn", t: TM.flip[0], dur: TM.flip[1] - TM.flip[0] }, { kind: "stop", t: TM.flip[1] },
    { kind: "settle", t: TM.flip[0] + 0.3, dur: 0.9 }, { kind: "tap", t: TM.wallTap }, { kind: "hero", t: TM.hero },
    { kind: "lines", t: TM.linesB[0], dur: TM.linesB[1] - TM.linesB[0], soft: true },
    { kind: "lines", t: TM.linesC[0], dur: TM.linesC[1] - TM.linesC[0], soft: true },
  ],
});

// traced field lines for the overlay in beat 3 (magnet 1 alone, centred) — once, at load
export const LINES = traceLines(chargesOf([{ x: 0, z: ZC, a: 0 }], MAG.h / 2), { n: 18, step: 0.004, maxSteps: 900, start: 0.028, stop: 0.03 });
// and fainter ones for beat 4 (opposite poles facing) and beat 5 (like poles facing), each traced from its settled state
const traceAt = (t) => traceLines(PLAN.chargesAt(t), { n: 12, step: 0.004, maxSteps: 900, start: 0.028, stop: 0.03 });
export const LINES_B = traceAt(TM.m2In[1] + 0.5);
export const LINES_C = traceAt(TM.flip[1] + 0.5);

// ---------------------------------------------------------------- camera: locked
const fov = S.camera.fov;
const shot = (cx, cz, viewW, tiltDeg = 16) => {
  const viewH = viewW * (9 / 16);
  const dist = viewH / 2 / Math.tan((fov * PI) / 360);
  const tl = (tiltDeg * PI) / 180;
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  const target = [cx, SHEET.y, cz];
  return { pos: [cx, SHEET.y + dist * Math.cos(tl), cz + dist * Math.sin(tl)].map(r5), target: target.map(r5), fov };
};
// Locked for the whole demo: ten thousand rods under a moving camera cost ~2-3 MB per second of move (measured: a
// push-in for the snap and a pull-out for beat 4 took the MP4 from ~11 to 20.6 MB at CRF 24). The wide fills the frame.
const WIDE = shot(0, 0.0, 1.5);
export const SHOTS = { WIDE };
export const CAMERA = [
  { t: 0, ...WIDE },
  { t: DURATION, ...WIDE },
];

// ---------------------------------------------------------------- framing check: magnets never under the caption
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const magBox = (m) => {
  const c = Math.cos(m.a), s = Math.sin(m.a), hl = MAG.len / 2, hw = MAG.wid / 2;
  return [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]].flatMap(([u, v]) => [0, MAG.h].map((y) => [m.x + c * u - s * v, y, m.z + s * u + c * v]));
};
export const FRAMING = framingReport((t) => PLAN.magnetsAt(t).map((m, i) => (m && Math.abs(m.x) < 0.6 ? { id: `magnet${i + 1}`, pts: magBox(m), required: true } : null)).filter(Boolean),
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -50, x1: 50, y0: -50, y1: 50 },
    keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
if (!FRAMING.ok) throw new Error(`140-iron-filings framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the event table
const SND = S.sound;
const VOICES = {
  sprinkle: (e) => [{ type: "rustle", dur: e.dur, density: 0.75, pitch: 1.6, gain: SND.sprinkle.gain }],
  grain: () => [{ type: "tick", dur: 0.02, pitch: 1.8, gain: 0.12 }],
  clear: () => [{ type: "whoosh", dir: "in", dur: 0.45, pitch: 1.3, q: 1.2, gain: 0.16 }],
  slide: (e) => [{ type: "servo", dur: e.dur, hz: 70, hz2: 55, grit: 0.25, gain: SND.slide.gain }],
  turn: (e) => [{ type: "servo", dur: e.dur, hz: 60, hz2: 90, grit: 0.25, gain: SND.slide.gain }],
  stop: () => [{ type: "clack", dur: 0.12, pitch: 0.6, gain: 0.42 }],
  tap: (e) => [
    { type: "thud", dur: 0.3, pitch: 1.4, gain: SND.tap.gain * (e.big ? 1.1 : 0.85) },
    { type: "rustle", dur: 0.22, density: 0.9, pitch: 2.2, gain: 0.26, offset: 0.01 },
  ],
  snap: () => [
    { type: "rustle", dur: 0.7, density: 0.95, pitch: 2.4, gain: 0.32 },
    { type: "chime", dur: 1.6, notes: 6, sparkle: true, pitch: 1.0, gain: SND.snap.gain },
  ],
  lines: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.8, gain: e.soft ? 0.08 : 0.12 }],
  settle: (e) => [{ type: "rustle", dur: e.dur, density: 0.7, pitch: 2.0, gain: 0.2 }],
  hero: () => [{ type: "chime", dur: 1.8, pitch: 0.75, notes: 5, gain: 0.26 }],
};
export const EVENTS = PLAN.events;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 140 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "field.js: closed-form pole-model field of one or two bar magnets under the paper; ~10k instanced rods blend to the field angle (doubled-angle), ripple out from the poles after the snap tap, stand up near poles, drift a few mm toward them; field lines traced once at load (RK2).",
  rods: PLAN.N,
  framing: FRAMING.ok ? "ok (magnets never under the caption plate)" : "FAILS",
  captionRect: CAPTION_RECT,
};
