// scene.config.js — 179-contested-hatch: "Claimed by both" (style "contested-hatch").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (claim-plan.js: TIMES, camera keys, wipe travel) gives the picture and the sound:
// a whoosh per tag plate, a pencil scratch while the valley outline draws, a rising note per flood (two pitches), a
// zipper run of ticks as the stripe wipe crosses the valley (one per 5 cm of travel), a whoosh per angled plate.
// World: an invented relief map on the table at the origin; x = east, z = south (toward the camera), y = up.
import { STYLE_SPEC as S } from "./_atlas/styles/contested-hatch/spec.js";
import { buildFloods, fingerprint, planEvents, cameraKeys, valleyOutline, platePlacement, heightAt, PLATE, TIMES } from "./_atlas/styles/contested-hatch/claim-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "179-contested-hatch";
export const STYLE = "contested-hatch";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 179: times + labels verbatim)
export const BEATS = [
  { id: "lands", t: 0, dur: 3, label: "Green land, orange land" },
  { id: "valley", t: 3, dur: 3, label: "Between them: a valley" },
  { id: "green", t: 6, dur: 3, label: "Green says: ours" },
  { id: "orange", t: 9, dur: 3, label: "Orange says: ours" },
  { id: "striped", t: 12, dur: 3, label: "Striped means disputed" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`179: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, starting AT the beat (never ahead of its picture) and fully in by b.t + ROLL.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan: Node and the page must agree
const FL = buildFloods();
export const PLAN_HASH_NOW = fingerprint(FL);
export const PLAN_HASH = "225dd18c";
if (typeof globalThis.window !== "undefined") globalThis.window.__claimHashConfig = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`179-contested-hatch: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: the planner's keys (createCameraRig, no drift)
export const CAMERA = cameraKeys();

// ---------------------------------------------------------------- framing check
// The valley (outline + both angled plates) must stay inside the frame from the push on, clear of the caption plate.
const C = S.caption, LG = S.legend;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
export const LEGEND_RECT = pxRect(LG.x, LG.y[0], LG.w + 10, LG.y[1] + LG.nameH + LG.descrH - LG.y[0] + 10);
const outline3 = valleyOutline().filter((_, i) => i % 6 === 0).map(([x, z]) => [x, heightAt(x, z), z]);
const plateCorners = platePlacement().flatMap((p) => [-1, 1].flatMap((s) => [-1, 1].map((r) => [
  p.c[0] + p.axis[0] * s * PLATE.L / 2 + p.normal[0] * r * PLATE.W / 2, p.c[1], p.c[2] + p.axis[1] * s * PLATE.L / 2 + p.normal[1] * r * PLATE.W / 2,
])));
// the outline is checked in short arcs (framingReport tests each region's projected box, and the whole lens' box would
// always touch the caption corner even when the outline itself clears it)
const arcs = [];
for (let i = 0; i < outline3.length - 1; i += 3) arcs.push({ id: `valley${arcs.length}`, pts: outline3.slice(i, i + 4), from: 3.0, to: DURATION, required: true });
export const FRAMING = framingReport([
  ...arcs,
  { id: "plates", pts: plateCorners, from: TIMES.plates[0].t0, to: DURATION, required: true },
], CAMERA, { duration: DURATION, fov: S.camera.fov, safe: 0.95, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  plateIn: (e) => [{ type: "whoosh", dir: "in", dur: 0.42, pitch: 1.15 + 0.12 * e.k, q: 1.4, gain: SND.whoosh.gain }, { type: "tick", dur: 0.025, pitch: 0.9, gain: 0.5, offset: 0.38 }],
  push: () => [{ type: "whoosh", dir: "in", dur: 2.4, pitch: 0.45, q: 0.8, gain: 0.13 }],
  draw: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.8, gain: 0.8 }],
  close: () => [{ type: "tick", dur: 0.03, pitch: 0.8, gain: 0.6 }],
  floodG: (e) => [{ type: "whir", dur: e.dur, hz: 220, hz2: 330, grit: 0.08, gain: SND.flood.gain }, { type: "rustle", dur: e.dur * 0.8, density: 0.25, gain: 0.09, offset: 0.1 }],
  floodE: (e) => [{ type: "whir", dur: e.dur, hz: 147, hz2: 220, grit: 0.08, gain: SND.flood.gain * 1.1 }, { type: "rustle", dur: e.dur * 0.8, density: 0.25, gain: 0.09, offset: 0.1 }],
  pull: () => [{ type: "whoosh", dir: "out", dur: 1.8, pitch: 0.5, q: 0.8, gain: 0.12 }],
  wipe: (e) => [{ type: "rustle", dur: e.dur, density: 0.6, gain: 0.16 }],
  tooth: (e) => [{ type: "tick", dur: 0.018, pitch: e.k % 2 ? 1.3 : 1.12, gain: SND.tooth.gain }],
  angled: (e) => [{ type: "whoosh", dir: "in", dur: 0.5, pitch: 0.95 + 0.1 * e.k, q: 1.3, gain: SND.whoosh.gain }, { type: "tick", dur: 0.03, pitch: 0.7, gain: 0.55, offset: 0.42 }],
  settle: () => [{ type: "marimba", dur: 1.8, hz: 392, decay: 0.5, notes: [0, 7], step: 0.1, gain: 0.6 }],
};
export const EVENTS = planEvents();
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 179, pan: (e) => (e.kind === "tooth" ? -0.35 + 0.7 * Math.min(1, e.k / 44) : e.kind === "floodG" ? -0.25 : e.kind === "floodE" ? 0.25 : e.kind === "plateIn" ? -0.4 : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "claim-plan.js: seeded relief (two Gaussian ranges + ridged noise, rolling hills, a valley floor eased in by the valley's signed distance, a river channel, a coast step); a lens-shaped valley from two seeded arcs; two multi-source Dijkstra floods on a 2 cm grid (cost = step x (1 + height + noise)); map-space stripes floor((x + z) / P) mod 2; a diagonal wipe along (x - z)/sqrt2.",
  planHash: PLAN_HASH_NOW,
  floods: { grid: [FL.nx, FL.nz], maxG: Math.round(FL.maxG * 1000) / 1000, maxE: Math.round(FL.maxE * 1000) / 1000 },
  times: TIMES,
  framing: FRAMING.ok ? "ok (valley outline in frame from 3 s, angled plates in frame once in, caption clear)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 6))}`,
  captionRect: CAPTION_RECT,
  legendRect: LEGEND_RECT,
};
