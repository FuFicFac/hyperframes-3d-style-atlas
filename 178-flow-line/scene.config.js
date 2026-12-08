// scene.config.js — 178-flow-line: "Whoever is upstream decides" (style "flow-line"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// ONE plan (river-plan.js) is the single source of truth: terrain, river, flow budget, dams, markers, borders, names,
// the camera targets, the framing gates and every sound cue (marker ticks, dam thuds, the water bed that thins).
import { STYLE_SPEC as S } from "./_atlas/styles/flow-line/spec.js";
import { createRiver } from "./_atlas/styles/flow-line/river-plan.js";
import { framingReport, sampleCameraKeys, cameraBasis, pxRect, fitShot, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "178-flow-line";
export const STYLE = "flow-line";
export const TITLE = "Whoever is upstream decides";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 178, labels word for word)
export const BEATS = [
  { id: "river", t: 0.0, dur: 3.0, label: "A river, source to sea" },
  { id: "arrows", t: 3.0, dur: 3.0, label: "Arrows show the way down" },
  { id: "dam", t: 6.0, dur: 3.0, label: "A dam upstream" },
  { id: "more", t: 9.0, dur: 3.0, label: "Then another, and another" },
  { id: "sea", t: 12.0, dur: 3.0, label: "Less reaches the sea" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));
// label change: the new line replaces the old one AT its beat (never ahead of its picture) and pops in over 0.25 s
export const LABEL_ROLL = { pop: 0.25 };

// ---------------------------------------------------------------- timing of the plan (all from the beats)
export const TIMING = {
  draw: [-0.2, 2.8],                                   // ribbon head: source -> mouth at an even speed
  pop: [Bt.arrows.t - 0.065, Bt.arrows.t + 1.985],     // markers pop in downstream order (the first one AT the beat)
  popDur: 0.3,
  drop: 0.22, dropFrom: 0.45,                          // a dam falls 0.45 m in 0.22 s
  land: [Bt.dam.t + 0.22, Bt.more.t + 0.22, Bt.more.t + 1.42],
  markerDim: [Bt.dam.t + 0.3, Bt.dam.t + 1.3],          // markers step back once the dams take over
  wash: [Bt.more.t + 0.5, Bt.more.t + 1.6],            // upstream country brightens (~1 s cross-fade)
  dim: [Bt.sea.t + 0.3, Bt.sea.t + 1.4],               // downstream country dims
  ring: [Bt.sea.t + 0.6, Bt.sea.t + 1.0],              // the amber ring at the delta
};

// ---------------------------------------------------------------- the one plan
export const PLAN = createRiver(S.plan, TIMING);
// Node (sound, camera) and Chrome (picture) each build the plan; RUN_HASH was recorded in Node and is checked in the
// page (window.__riverHash) — any other value fails here in both environments.
export const RUN_HASH = "f7120125";
if (typeof globalThis.window !== "undefined") globalThis.window.__riverHash = PLAN.hash;
if (PLAN.hash !== RUN_HASH && !globalThis.process?.env?.RIVER_RECORD) {
  throw new Error(`178-flow-line: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera
const FOV = S.camera.fov;
const M = S.plan.map;
const RV = PLAN.river;
const at = (f) => PLAN.pointAt(f * RV.L);
const dam = PLAN.dams.map((d) => d.p);
/** where the frame's NDC point (nx, ny) hits the plane y = 0 */
function hitPlane(cam, nx, ny) {
  const b = cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  const d = [0, 1, 2].map((k) => -b.back[k] + b.right[k] * nx * th * asp + b.up[k] * ny * th);
  if (d[1] >= -1e-6) return null;
  const s = -cam.pos[1] / d[1];
  return [cam.pos[0] + d[0] * s, cam.pos[2] + d[2] * s];
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]];
/** how far the frame's corners overshoot the slab (m; negative = the map covers the whole frame) */
export function overshoot(cam) {
  let worst = -Infinity;
  for (const [nx, ny] of CORNERS) {
    const h = hitPlane(cam, nx, ny);
    if (!h) return Infinity;
    worst = Math.max(worst, M.x0 - h[0], h[0] - M.x1, M.z0 - h[1], h[1] - M.z1);
  }
  return worst;
}
const ORB = (target, az, el, dist) => ({
  pos: [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)],
  target, fov: FOV,
});
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const K = (t, s, ease = "inOutSine", path) => ({ t, pos: s.pos.map(r4), target: s.target.map(r4), fov: FOV, ease, ...(path ? { path } : {}) });
const mid = (a, b, u = 0.5) => a.map((v, k) => v + (b[k] - v) * u);
const AZ = S.plan.nameYaw; // the wide shots' bearing (the flat names are turned to face it)
const AZC = -0.24;          // the close shots turn a little so the upper river enters at the top, not the badge corner
// the window a shot must keep its subject in: clear of the caption plate (bottom-left) and the frame edges
const WIN = { x0: -0.9, x1: 0.9, y0: 1 - (2 * (S.caption.y - 16)) / 1080, y1: 0.8 };
const riverPts = (f0, f1, k = 24) => Array.from({ length: k + 1 }, (_, i) => at(f0 + ((f1 - f0) * i) / k));
// the whole river, plus the bowl above the source and the water off the mouth (what the eye reads as "the river")
const SRC = (() => { const a = at(0), b = at(0.03), l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [a[0] - ((b[0] - a[0]) / l) * 0.35, a[1], a[2] - ((b[2] - a[2]) / l) * 0.35]; })();
// the hero may use more of the frame's height: its lower end (the delta) sits on the right, clear of the caption
const HERO_WIN = { x0: -0.86, x1: 0.9, y0: -0.84, y1: 0.84 };
const WHOLE = [SRC, ...riverPts(0, Math.min(1, (RV.sCoast + 0.45) / RV.L))];
const FIT = (pts, az, el, fill, align = [0, 0], win = WIN) => {
  const k = fitShot(pts, { azimuth: az, elevation: el, fov: FOV, window: win, fill, align });
  return { pos: k.pos, target: k.target, fov: FOV };
};
// beat 1: oblique over the whole river as it draws; beat 2: a slow drift downstream with the markers, then a push to
// the first dam; beat 3: hold on it, ease downstream with its cut; beat 4: frame dams 2 and 3, follow the last cut
// toward the sea; beat 5: settle to a near top-down wide of the whole river (fills the frame, the delta clear).
export const SHOT = {
  open0: FIT(WHOLE, AZ - 0.07, 0.96, 0.9, [0, 0.1]),
  open1: FIT(WHOLE, AZ - 0.04, 0.97, 0.94, [0, 0]),
  drift: FIT(riverPts(0.08, Math.min(1, (RV.sCoast + 0.3) / RV.L)), AZ - 0.01, 0.99, 0.97, [0, -0.1]),
  dam1: ORB(mid(dam[0], at(0.27), 0.4), AZC + 0.02, 0.96, 5.3),
  dam1b: ORB(mid(dam[0], at(0.33), 0.6), AZC, 0.98, 5.8),
  dams23: ORB(mid(dam[1], dam[2], 0.42), AZC, 1.0, 6.6),
  follow: ORB(mid(dam[2], at(0.86), 0.45), AZC - 0.06, 1.02, 6.8),
  hero0: FIT(WHOLE, AZ, 1.17, 0.95, [0.1, 0], HERO_WIN),
  hero1: FIT(WHOLE, AZ, 1.18, 0.985, [0.1, 0], HERO_WIN),
};
export const CAMERA = [
  K(0, SHOT.open0),
  K(Bt.arrows.t, SHOT.open1, "linear"),
  K(4.6, SHOT.drift, "inOutSine"),
  K(5.95, SHOT.dam1, "inOutSine", "arc"),
  K(7.2, SHOT.dam1, "linear"),
  K(8.4, SHOT.dam1b, "inOutSine"),
  K(9.0, SHOT.dams23, "inOutSine"),
  K(10.6, SHOT.dams23, "linear"),
  K(11.7, SHOT.follow, "inOutSine"),
  K(13.2, SHOT.hero0, "inOutSine", "arc"),
  K(DURATION, SHOT.hero1, "inOutSine"),
];

// ---------------------------------------------------------------- framing gates (replay the rig exactly)
const CAPR = pxRect(S.caption.x - 12, S.caption.y - 12, S.caption.w + 24, S.caption.h + 24);
const BADGE = pxRect(0, 0, 150, 120);
export const COVER = (() => {
  let worst = -Infinity, wt = 0;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30, cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov: FOV });
    const o = overshoot(cam);
    if (o > worst) { worst = o; wt = t; }
  }
  return { worst: +worst.toFixed(3), at: +wt.toFixed(3), ok: worst <= -0.05 };
})();
const gate = (t) => {
  const out = [];
  if (t < 2.9) out.push({ id: "head", pts: [at(Math.max(0, PLAN.drawS(t) / RV.L))] });
  if (t >= 2.9 && t < 4.6) out.push({ id: "river", pts: riverPts(0, RV.sCoast / RV.L) });
  if (t >= 6.0 && t < 8.4) out.push({ id: "dam1", pts: [dam[0], at(PLAN.dams[0].s / RV.L + 0.12)] });
  if (t >= 9.0 && t < 10.6) out.push({ id: "dams23", pts: [dam[1], dam[2]] });
  if (t >= 13.2) out.push({ id: "hero", pts: riverPts(0, RV.sCoast / RV.L) });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: FOV, window: { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 },
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
// the badge corner (top-left 150 x 120 px) stays clear of the river, its lakes, dams and markers at every sample
export const CORNER = (() => {
  const pts = [...riverPts(0, Math.min(1, (RV.sCoast + 0.3) / RV.L), 120), ...PLAN.markers.map((m) => [m.x, m.y, m.z])];
  let hits = 0, first = null;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30, cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov: FOV });
    for (const p of pts) {
      const [x, y, d] = projectPoint(cam, p);
      if (d > 0 && x >= BADGE.x0 - 0.02 && x <= BADGE.x1 + 0.02 && y >= BADGE.y0 - 0.02 && y <= BADGE.y1 + 0.02) { hits++; if (!first) first = +t.toFixed(3); }
    }
  }
  return { ok: hits === 0, hits, first };
})();
if (globalThis.process?.env?.RIVER_GATE && (!COVER.ok || !FRAMING.ok || !CORNER.ok)) {
  throw new Error(`178-flow-line framing: cover ${JSON.stringify(COVER)} ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan
const EV = PLAN.events();
const SEA_FLOW = (t) => PLAN.flowAt(RV.sCoast - 0.05, t) / PLAN.budget.start;
const dams = PLAN.dams;
// the water bed: a pad in four segments, each darker and quieter than the last (it thins with the flow)
const segT = [0, ...dams.map((d) => d.land), DURATION];
const bed = segT.slice(0, -1).map((t0, k) => ({
  t: +Math.max(0, t0 - (k ? 0.25 : 0)).toFixed(3), type: "pad", dur: +(segT[k + 1] - t0 + (k ? 0.25 : 0) + (k < 3 ? 0.6 : 0)).toFixed(3),
  gain: [0.3, 0.26, 0.22, 0.19][k], root: 110, chord: [0, 7, 12, 19], attack: k ? 0.5 : 1.2, release: k < 3 ? 0.7 : 1.6,
  brightness: [1500, 1100, 850, 620][k], seed: 3 + k,
}));
// babble: short soft rustles every 0.42 s, louder while more water reaches the sea, pitched up as it thins
const babble = [];
for (let t = 0.2, k = 0; t < DURATION - 0.5; t += 0.42, k++) {
  const f = Math.min(1, Math.max(0, PLAN.drawS(t) / RV.sCoast)) > 0.98 ? SEA_FLOW(t) : 0.6;
  babble.push({ t: +t.toFixed(3), type: "rustle", dur: 0.9, density: 0.85, pitch: +(0.26 + 0.18 * (1 - f)).toFixed(3), gain: +(0.04 + 0.09 * f).toFixed(3), pan: Math.sin(k * 1.7) * 0.4, seed: 200 + k });
}
const ticks = EV.filter((e) => e.kind === "pop").map((e, k) => ({ t: e.t, type: "tick", gain: 0.3, pitch: 0.9 + 0.5 * (e.s / RV.L), pan: e.side * 0.35, seed: 400 + k }));
const damCues = dams.flatMap((d, k) => [
  { t: +(d.land - TIMING.drop).toFixed(3), type: "whoosh", dir: "in", dur: TIMING.drop + 0.06, pitch: 1.4, gain: 0.22, seed: 500 + k },
  { t: d.land, type: "thud", gain: 0.8, pitch: 0.75 - 0.05 * k, seed: 520 + k },
  { t: +(d.land + 0.01).toFixed(3), type: "rumble", dur: 0.9, gain: 0.26, pitch: 1, seed: 540 + k },
  // the lake fills behind the bar: a slow low pour
  { t: +(d.land + 0.08).toFixed(3), type: "whoosh", dir: "out", dur: S.plan.reservoir.dur, pitch: 0.45, gain: 0.14, seed: 560 + k },
]);
const mouth = EV.find((e) => e.kind === "mouth");
export const SCORE = [
  ...bed,
  ...babble,
  { t: 0.0, type: "whoosh", dir: "in", dur: TIMING.draw[1], pitch: 0.7, gain: 0.16, seed: 11 },
  { t: mouth.t, type: "bubble", gain: 0.3, pitch: 0.9, seed: 13 },
  ...ticks,
  ...damCues,
  { t: TIMING.wash[0], type: "riser", dur: TIMING.wash[1] - TIMING.wash[0], gain: 0.14, pitch: 1.2, seed: 61 },
  { t: TIMING.dim[0], type: "pad", bus: "sfx", dur: 1.6, gain: 0.22, root: 82.4, chord: [0, 7], attack: 0.3, release: 1.0, brightness: 500, seed: 63 },
  { t: TIMING.ring[0], type: "marimba", hz: 330, dur: 1.2, decay: 0.5, gain: 0.32, seed: 65 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "river-plan.js: seeded height field (coastal plain, ridged range, valley trough + thalweg), least-cost path from the source to the first sea cell, smoothed, water level = running minimum, channel carved; integer flow budget 100 -> 70 -> 45 -> 15; each dam's cut travels downstream at 2.6 m/s.",
  hash: PLAN.hash,
  budget: PLAN.budget,
  dams: dams.map((d) => ({ s: d.s, keep: d.keep, after: d.after, land: d.land, country: d.country })),
  markers: PLAN.markers.length,
  cover: COVER,
  corner: CORNER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
};
