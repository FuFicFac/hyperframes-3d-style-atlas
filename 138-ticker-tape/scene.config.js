// scene.config.js — 138-ticker-tape: "News by the inch" (style "ticker-tape").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives the picture and the sound: a clack on every stamped letter, a tick when the
// type wheel spins, a faint blip as each signal pulse leaves the far end of the wire, a motor hum, a warm pad.
// World (metres, desk top y = 0): the machine stands at the origin, the tape runs along -x at y = 0.2, the reading bar
// ends at a roller at x = -0.8 and the basket sits at x = -1.03. The reel is on the right at x = 0.43.
import { STYLE_SPEC as S } from "./_atlas/styles/ticker-tape/spec.js";
import { createPlan, fingerprint, liveString, GEOM } from "./_atlas/styles/ticker-tape/tape.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "138-ticker-tape";
export const STYLE = "ticker-tape";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 138: times + labels verbatim)
export const BEATS = [
  { id: "wire", t: 0, dur: 3, label: "A wire brings the signal" },
  { id: "stamp", t: 3, dur: 3, label: "A wheel stamps each letter" },
  { id: "feed", t: 6, dur: 3, label: "The tape never stops" },
  { id: "read", t: 9, dur: 3, label: "Read it as it runs by" },
  { id: "heap", t: 12, dur: 3, label: "A day of news, in a heap" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`138: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label slides out left inside the fixed plate while the
// new one slides in from the right (a quick expo crossing), fully in by b.t + LAG.
const SLIDE = S.caption.slide, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - SLIDE + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - SLIDE + LAG)) / SLIDE;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (tape.js)
export const PLAN = createPlan({
  duration: DURATION,
  speed: 0.13, // one letter every 0.2 s
  live: "NEWS BY THE INCH · IDEAS TRAVEL BY WIRE · THE WIRE NEVER SLEEPS · ",
  filler: "HARBOUR LIGHTS ON · MAIL SHIP SIGHTED · RAIN BY EVENING · BRIDGE OPENS AT DAWN · ",
});
// Node (sound) and the page (picture) must agree on the plan. Recorded from this code; a mismatch throws in both.
export const PLAN_HASH = "7852890a";
export const PLAN_HASH_NOW = fingerprint(PLAN);
if (typeof globalThis.window !== "undefined") globalThis.window.__tickerHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`138-ticker-tape: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: fitted shots, one move per beat, still holds
const fov = S.camera.fov;
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const { YT, W } = GEOM;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const shot = (subject, o) => {
  const k = fitShot(subject, { fov, aspect: 16 / 9, fill: 0.92, ...o });
  return { pos: k.pos.map(r5), target: k.target.map(r5), fov };
};
const BOX = {
  machine: { box: [[-0.27, 0.0, -0.27], [0.27, 0.72, 0.27]] },
  wireNear: [[0.55, 0.009, 0.42], [0.36, 0.009, 0.3], [0.255, 0.045, 0.2]],
  head: { box: [[-0.13, 0.17, -0.04], [0.15, 0.43, 0.03]] },
  slot: { box: [[-0.6, YT - 0.03, -0.04], [-0.02, YT + 0.2, 0.04]] },
  bar: { box: [[-0.8, YT - 0.004, -W / 2], [-0.24, YT + 0.004, W / 2]] },
  hero: null,
};
const S1 = shot([BOX.machine, ...BOX.wireNear], { azimuth: -0.3, elevation: 0.24, fill: 0.97, window: { x0: -0.92, x1: 0.92, y0: -0.62, y1: 0.9 } });
const S1b = shot([{ box: [[-0.2, 0.05, -0.15], [0.27, 0.5, 0.25]] }, [0.36, 0.009, 0.3]], { azimuth: -0.12, elevation: 0.26, fill: 1.0, window: { x0: -0.9, x1: 0.9, y0: -0.62, y1: 0.9 } });
const S2 = shot(BOX.head, { azimuth: 0.45, elevation: 0.36, fill: 0.95, window: { x0: -0.9, x1: 0.9, y0: -0.55, y1: 0.85 } });
const S2b = shot(BOX.head, { azimuth: 0.36, elevation: 0.38, fill: 1.0, window: { x0: -0.9, x1: 0.9, y0: -0.55, y1: 0.85 } });
const S3 = shot(BOX.slot, { azimuth: -0.32, elevation: 0.36, window: { x0: -0.9, x1: 0.9, y0: -0.6, y1: 0.85 } });
const S3b = shot({ box: [[-0.8, YT - 0.03, -0.04], [-0.2, YT + 0.17, 0.04]] }, { azimuth: -0.2, elevation: 0.5, window: { x0: -0.9, x1: 0.9, y0: -0.6, y1: 0.85 } });
const S4 = shot({ box: [[-0.71, YT - 0.004, -W / 2], [-0.31, YT + 0.004, W / 2]] }, { azimuth: 0, elevation: 0.72, fill: 1.0, window: { x0: -0.99, x1: 0.99, y0: -0.3, y1: 0.62 } });
BOX.hero = [{ box: [[-0.27, 0.0, -0.27], [0.27, 0.72, 0.27]] }, { box: [[0.36, 0, -0.05], [0.51, 0.2, 0.05]] }];
for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, c = GEOM.basket.c; for (const y of [0, GEOM.basket.H]) BOX.hero.push([c[0] + GEOM.basket.R * Math.cos(a), y, c[2] + GEOM.basket.R * Math.sin(a)]); }
for (let m = 0; m < PLAN.heap.overLen; m += 0.1) BOX.hero.push([PLAN.heap.pos[3 * Math.round(m / PLAN.heap.dm)], 0, PLAN.heap.pos[3 * Math.round(m / PLAN.heap.dm) + 2]]);
const S5 = shot(BOX.hero, { azimuth: 0.1, elevation: 0.6, fill: 1.0, window: { x0: -0.96, x1: 0.96, y0: -0.99, y1: 0.94 } });
export const SHOTS = { S1, S1b, S2, S2b, S3, S3b, S4, S5 };
export const CAMERA = [
  { t: 0, ...S1 },
  { t: 2.5, ...S1b, ease: "inOutSine" },
  { t: 3.35, ...S2, ease: "inOutCubic", path: "arc" },
  { t: 5.7, ...S2b, ease: "inOutSine" },
  { t: 6.55, ...S3, ease: "inOutCubic" },
  { t: 8.6, ...S3b, ease: "inOutSine" },
  { t: 9.3, ...S4, ease: "inOutCubic" },
  { t: 11.2, ...S4 },
  { t: 12.9, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

// ---------------------------------------------------------------- framing gate: what each beat is about stays in frame
// and clear of the caption plate (checked from the middle of every move, at 1/30 s)
const regions = [
  { id: "wheel", box: [[-0.11, 0.2, -0.02], [0.11, 0.42, 0.02]], from: 0, to: 6.0, required: true },
  { id: "headTape", box: [[-0.2, YT - 0.005, -W / 2], [0.2, YT + 0.005, W / 2]], from: 0, to: 6.0, required: true },
  { id: "slotTape", box: [[-0.5, YT - 0.005, -W / 2], [-0.25, YT + 0.005, W / 2]], from: 6.6, to: 9.0, required: true },
  { id: "barTape", box: [[-0.69, YT - 0.004, -W / 2], [-0.33, YT + 0.004, W / 2]], from: 9.3, to: 11.2, required: true },
  { id: "basket", box: [[-1.28, 0, -0.19], [-0.78, 0.18, 0.31]], from: 12.9, to: DURATION, required: true },
  { id: "machineWide", box: [[-0.27, 0.0, -0.27], [0.27, 0.72, 0.27]], from: 12.9, to: DURATION, required: true },
];
export const FRAMING = framingReport(regions, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 },
  keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }],
});
if (!FRAMING.ok && !globalThis.process?.env?.TICKER_NOGATE) {
  throw new Error(`138-ticker-tape framing: ${JSON.stringify(FRAMING.spans.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  stamp: (e) => [{ type: "clack", dur: 0.07, pitch: 1.25 + 0.3 * ((e.g * 7) % 11) / 11, gain: SND.stamp.gain }],
  spin: (e) => [{ type: "tick", dur: 0.02, pitch: 1.6 + Math.min(e.steps, 20) * 0.02, gain: SND.spin.gain }],
  pulse: () => [{ type: "blip", dur: 0.05, notes: [0], pitch: 2.4, gain: SND.pulse.gain }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 0.9, gain: 0.14 }],
  hero: () => [{ type: "chime", dur: 1.8, pitch: 0.8, notes: 5, gain: 0.26 }, { type: "paper", dur: 0.9, gain: 0.2, density: 0.4 }],
};
const PULSES = PLAN.events().filter((e) => e.kind === "stamp").map((e) => ({ kind: "pulse", t: e.t - PLAN.WIRE_T, k: e.k })).filter((e) => e.t >= 0 && e.t < 3.0);
export const EVENTS = [
  ...PLAN.events(),
  ...PULSES,
  { kind: "move", t: 2.6, dur: 0.8 }, { kind: "move", t: 5.75, dur: 0.85 }, { kind: "move", t: 8.65, dur: 0.7 }, { kind: "move", t: 11.25, dur: 1.55 },
  { kind: "hero", t: 12.35 },
].sort((a, b) => a.t - b.t);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  { t: 0, type: "hum", dur: DURATION, gain: SND.hum.gain, seed: 9 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 138, pan: (e) => (e.kind === "pulse" ? 0.35 : e.kind === "stamp" ? 0.05 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "tape.js: exact plan — constant tape speed, one letter per pitch; letter k is stamped when its paper coordinate reaches the head; the type wheel turns by integer glyph steps; landed tape lies still on a closed-form heap curve that grows at its newest end.",
  planHash: PLAN_HASH_NOW,
  live: liveString(PLAN, 0, DURATION),
  framing: FRAMING.ok ? "ok (beat subjects in frame, never under the caption plate)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
};
