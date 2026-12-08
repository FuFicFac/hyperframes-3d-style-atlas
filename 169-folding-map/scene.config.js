// scene.config.js — 169-folding-map: "Unfold the road ahead" (style "folding-map").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan gives picture and sound: a thud and taps as the packet lands and rocks, a rustle
// and crisp crease snaps as it opens, a tick and a ring note for the pin, a felt-tip squeak for the highlighter, fold
// snaps and a landing thud for the refold.
import { STYLE_SPEC as S } from "./_atlas/styles/folding-map/spec.js";
import * as plan from "./_atlas/styles/folding-map/fold-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect } from "./_atlas/kit/framing.js";

export const ID = "169-folding-map";
export const STYLE = "folding-map";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 169: times + labels verbatim)
export const BEATS = [
  { id: "packet", t: 0, dur: 3, label: "A map, folded small" },
  { id: "open", t: 3, dur: 3, label: "Open it: panel by panel" },
  { id: "pin", t: 6, dur: 3, label: "Mark where you are" },
  { id: "hilite", t: 9, dur: 3, label: "Highlight the way" },
  { id: "refold", t: 12, dur: 3, label: "Fold it: route on top" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`169: label too long: ${b.label}`);
const ROLL = S.caption.roll;
/** the caption rolls to the next label starting AT the beat (never ahead of its picture) */
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan (fold-plan.js) + fingerprint
export const PLAN = plan;
export const PLAN_HASH = "a4078e4d";
export const PLAN_HASH_NOW = plan.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__foldHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) throw new Error(`169-folding-map: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH}`);

// ---------------------------------------------------------------- camera: computed shots, still holds
const fov = S.camera.fov;
const R = plan.ROUTE_PANEL;
const at = (t) => plan.matricesAt(t);
const corners = (t, ids = null) => { const M = at(t); return (ids ?? [0, 1, 2, 3, 4, 5, 6, 7]).flatMap((i) => plan.panelCorners(M, i)); };
const onR = (t, uv, n = 0) => plan.apply(at(t)[R], [uv[0], uv[1], n]);
const key = (s, extra = {}) => ({ pos: s.pos, target: s.target, fov, ...extra });
const ABOVE_CAP = { x0: -0.94, x1: 0.94, y0: -0.6, y1: 0.94 };

// beat 1: close on the packet (width-limited: the window is taller than the frame)
const S1a = fitShot(corners(2.5), { azimuth: 0.26, elevation: 0.5, fov, window: { x0: -0.93, x1: 0.93, y0: -0.64, y1: 0.95 }, fill: 0.95 });
// t = 0: the same bearing, aimed at the packet while it is still in the air (the camera settles with the drop)
const S1air = fitShot(corners(0), { azimuth: 0.26, elevation: 0.5, fov, window: { x0: -0.93, x1: 0.93, y0: -0.64, y1: 0.95 }, fill: 0.95 });
const S1b = fitShot(corners(2.5), { azimuth: 0.04, elevation: 0.56, fov, window: { x0: -0.96, x1: 0.96, y0: -0.66, y1: 0.97 }, fill: 1.0 });
// beat 2: the opened strip, then the whole sheet
const S2a = fitShot(corners(3.72), { azimuth: 0.1, elevation: 0.72, fov, window: { x0: -0.95, x1: 0.45, y0: -0.8, y1: 0.98 }, fill: 1.0 });
const S2 = fitShot(corners(8), { azimuth: 0.0, elevation: 0.98, fov, window: { x0: -0.985, x1: 0.985, y0: -0.9, y1: 0.98 }, fill: 1.0 });
// beat 3: the route panel with the pin town
const S3 = fitShot([...corners(8, [R]), onR(8, plan.rp(0.0, 1.05)), onR(8, plan.rp(1.02, 1.05))], { azimuth: 0.08, elevation: 0.92, fov, window: ABOVE_CAP, fill: 1.0 });
// beat 4: follow the highlighter head (camera holds a fixed bearing and distance, target rides the head)
const followAt = (t) => {
  const h = plan.hilitePoint(plan.hiliteHead(t)).p;
  return fitShot([onR(10, [h[0] - 0.125, h[1] - 0.09]), onR(10, [h[0] + 0.125, h[1] + 0.09])], { azimuth: 0.1, elevation: 0.92, fov, window: { x0: -0.9, x1: 0.9, y0: -0.5, y1: 0.9 }, fill: 1.0 });
};
const S4end = fitShot([...corners(11.6, [R])], { azimuth: 0.06, elevation: 0.95, fov, window: ABOVE_CAP, fill: 1.0 });
// beat 5: the lifted sheet, the refold, the packet landing with the route on top
const S5a = fitShot(corners(12.4, [1, 2, 3, 5, 6, 7]), { azimuth: 0.22, elevation: 0.6, fov, window: { x0: -0.97, x1: 0.97, y0: -0.9, y1: 0.95 }, fill: 1.0 });
const midCol2 = (t) => { const M = at(t); return [[2.5 * plan.SHEET.w, 0], [2.5 * plan.SHEET.w, plan.SHEET.h]].map((q) => plan.apply(M[plan.pid(2, 0)], [q[0], q[1], 0])); };
const S5b = fitShot([...corners(13.2, [3]), ...midCol2(13.2)], { azimuth: 0.22, elevation: 0.62, fov, window: { x0: -0.95, x1: 0.95, y0: -0.8, y1: 0.95 }, fill: 1.0 });
const heroWin = { x0: -0.96, x1: 0.96, y0: -0.97, y1: 0.93 };
const S5c = fitShot(corners(plan.TM.land.t0), { azimuth: 0.12, elevation: 0.84, fov, window: heroWin, fill: 0.96 });
const S5 = fitShot(corners(14.9), { azimuth: 0.12, elevation: 0.84, fov, window: heroWin, fill: 0.98 });
export const SHOTS = { S1a, S1b, S2a, S2, S3, S4end, S5a, S5b, S5c, S5 };
const P = plan.TM.pen;
export const CAMERA = [
  { t: 0, ...key(S1air) },
  { t: plan.TM.drop.tl + 0.12, ...key(S1a), ease: "outQuad" },
  { t: 3.0, ...key(S1b), ease: "inOutSine" },
  { t: 3.8, ...key(S2a), ease: "inOutCubic" },
  { t: 5.45, ...key(S2), ease: "inOutCubic" },
  { t: 6.0, ...key(S2) },
  { t: 6.7, ...key(S3), ease: "inOutCubic" },
  { t: 9.0, ...key(S3) },
  { t: P.td + 0.15, ...key(followAt(P.td + 0.15)), ease: "inOutSine" },
  { t: 10.0, ...key(followAt(10.0)), ease: "linear" },
  { t: 10.6, ...key(followAt(10.6)), ease: "linear" },
  { t: 11.15, ...key(followAt(11.15)), ease: "inOutSine" },
  { t: 11.85, ...key(S4end), ease: "inOutSine" },
  { t: 12.0, ...key(S4end) },
  { t: 12.45, ...key(S5a), ease: "inOutCubic" },
  { t: 13.2, ...key(S5b), ease: "inOutSine" },
  { t: plan.TM.land.t0, ...key(S5c), ease: "inOutSine" },
  { t: plan.TM.land.tl, ...key(S5), ease: "inOutSine" },
  { t: DURATION, ...key(S5) },
];

// ---------------------------------------------------------------- framing: pin, route and packet clear of the caption
const Cp = S.caption;
export const CAPTION_RECT = pxRect(Cp.x, Cp.y, Cp.w + 12, Cp.h + 14);
const pinTop = (t) => onR(t, plan.MAP.towns[plan.PIN.town].p, 0.032);
export const FRAMING = framingReport(
  (t) => {
    const out = [];
    if (t >= 6.7 && t < 9) out.push({ id: "pin", pts: [onR(t, plan.MAP.towns[plan.PIN.town].p), pinTop(t)] });
    if (t >= 9.4 && t < 12) { const h = plan.hilitePoint(plan.hiliteHead(t)).p; out.push({ id: "head", pts: [onR(t, h)] }); }
    if (t >= 11.3 && t < 12) out.push({ id: "route", pts: plan.HILITE.pts.filter((_, i) => i % 20 === 0).map((q) => onR(t, q)) });
    if (t >= 14.4) out.push({ id: "routeTop", pts: plan.HILITE.pts.filter((_, i) => i % 20 === 0).map((q) => onR(t, q)) });
    return out;
  },
  CAMERA,
  { duration: DURATION, drift: S.camera.drift, fov, window: { x0: -0.97, x1: 0.97, y0: -0.97, y1: 0.97 }, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  fall: () => [{ type: "whoosh", dir: "in", dur: 0.36, pitch: 1.4, q: 1.2, gain: 0.1 }],
  land: () => [
    { type: "thud", dur: 0.4, pitch: 0.95, gain: SND.thud.gain },
    { type: "paper", dur: 0.22, density: 0.6, pitch: 1.1, gain: SND.paper.gain * 0.5 },
  ],
  rock: (e) => [{ type: "click", dur: 0.03, pitch: 0.55 + 0.05 * e.k, gain: 0.16 - 0.04 * e.k }],
  rustle: (e) => [{ type: "paper", dur: e.dur, density: 0.42, pitch: 0.95, gain: SND.paper.gain * 0.7 }],
  flapDown: () => [
    { type: "paper", dur: 0.3, fold: true, density: 0.5, gain: SND.paper.gain * 0.8 },
    { type: "thud", dur: 0.22, pitch: 1.3, gain: 0.22 },
  ],
  spring: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur, pitch: 0.85, q: 1.1, gain: 0.12 },
    { type: "paper", dur: e.dur, density: 0.5, pitch: 1.05, gain: SND.paper.gain * 0.55 },
  ],
  snap: (e) => [
    { type: "click", dur: 0.035, pitch: 1.3 + 0.12 * e.k, gain: SND.snap.gain },
    { type: "paper", dur: 0.16, fold: true, density: 0.6, pitch: 1.2, gain: SND.paper.gain * 0.5 },
  ],
  settle: () => [{ type: "paper", dur: 0.3, density: 0.3, pitch: 0.9, gain: SND.paper.gain * 0.3 }],
  pinFall: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 1.7, q: 1.4, gain: 0.07 }],
  pin: () => [
    { type: "click", dur: 0.025, pitch: 1.9, gain: 0.42 },
    { type: "thud", dur: 0.14, pitch: 1.7, gain: 0.16 },
  ],
  ring: () => [{ type: "chime", dur: 1.3, notes: 3, pitch: 1.0, gain: 0.13 }],
  penIn: () => [{ type: "whoosh", dir: "in", dur: 0.3, pitch: 1.2, q: 1.2, gain: 0.07 }],
  squeak: (e) => [{ type: "penScratch", dur: e.dur, speed: 1.5, pitch: 1.6, gain: 0.5 }],
  loopDone: () => [{ type: "pop", dur: 0.09, pitch: 1.2, gain: 0.12 }],
  liftOff: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur + 0.1, pitch: 0.8, q: 1.0, gain: 0.13 },
    { type: "paper", dur: e.dur, density: 0.45, pitch: 1.0, gain: SND.paper.gain * 0.55 },
  ],
  foldSwish: (e) => [{ type: "paper", dur: e.dur, density: 0.45, pitch: 1.05, gain: SND.paper.gain * 0.5 }],
  foldSnap: (e) => [
    { type: "click", dur: 0.03, pitch: e.k === "rhalf" ? 1.1 : 1.35, gain: SND.snap.gain * 0.8 },
    { type: "paper", dur: 0.18, fold: true, density: 0.55, pitch: 1.15, gain: SND.paper.gain * 0.45 },
  ],
  packetLand: () => [
    { type: "thud", dur: 0.42, pitch: 0.85, gain: SND.thud.gain },
    { type: "paper", dur: 0.2, density: 0.6, pitch: 1.1, gain: SND.paper.gain * 0.4 },
  ],
  hero: () => [{ type: "chime", dur: 1.6, notes: 4, pitch: 1.2, gain: 0.15 }],
};
export const EVENTS = plan.EVENTS;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 169 }),
];
export const DUCK = [];

// ---------------------------------------------------------------- checks run in Node (render-sfx / export-spec)
let CHECKS = null;
if (typeof globalThis.window === "undefined") {
  const table = plan.tableCheck(1 / 60);
  const pen = plan.penetrationCheck(1 / 60);
  CHECKS = { tableMinY: Math.round(table.y * 1e6) / 1e6, tableAt: table.t, penetrationHits: pen.length, firstHit: pen[0] ?? null };
  if (table.y < -0.0002) throw new Error(`169: a panel goes under the table: ${JSON.stringify(table)}`);
  if (pen.length) throw new Error(`169: panels interpenetrate: ${JSON.stringify(pen.slice(0, 5))}`);
}
export const NOTES = {
  mechanism: "fold-plan.js: rigid 4 x 2 panels on two hinge trees (unfold: half fold then accordion; refold in the air: half fold then roll-under), thickness-offset hinge axes, Hermite crease bends; seeded Gabriel road network, Dijkstra route.",
  planHash: PLAN_HASH_NOW,
  route: plan.MAP.route.nodes.map((i) => plan.MAP.towns[i].key).join(" > "),
  checks: CHECKS,
  framing: FRAMING.ok ? "ok (pin, highlighter head, route and final packet clear of the caption)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  captionRect: CAPTION_RECT,
};
