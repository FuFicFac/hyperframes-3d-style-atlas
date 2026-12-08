// scene.config.js — 171-isochrone: "How far can you get?" (style "isochrone"). Plain data + the style's pure planner.
// No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (reach-plan.js) is the single source of truth: the flood on screen (via the arrival field), the bands the
// buildings take, the camera targets, the framing gates and every sound cue (junction ticks, the river note, the run).
import { STYLE_SPEC as S } from "./_atlas/styles/isochrone/spec.js";
import { createReach, tickEvents } from "./_atlas/styles/isochrone/reach-plan.js";
import { framingReport, sampleCameraKeys, cameraBasis, pxRect } from "./_atlas/kit/framing.js";
import { ease } from "./_atlas/kit/time.js";

export const ID = "171-isochrone";
export const STYLE = "isochrone";
export const TITLE = "How far can you get?";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 171, labels word for word)
export const BEATS = [
  { id: "pin", t: 0.0, dur: 3.0, label: "One town, one starting pin" },
  { id: "spread", t: 3.0, dur: 3.0, label: "Spread out along the roads" },
  { id: "fast", t: 6.0, dur: 3.0, label: "Fast roads reach farther" },
  { id: "river", t: 9.0, dur: 3.0, label: "The river blocks the east" },
  { id: "bands", t: 12.0, dur: 3.0, label: "Bands of equal travel time" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));
// label change: a 0.26 s counter-wheel roll that completes 0.04 s before each beat start (always exactly one label)
export const LABEL_ROLL = { roll: 0.26, lead: 0.04 };

// ---------------------------------------------------------------- the one plan
export const PLAN = createReach(S.plan);
// Node (sound, camera) and Chrome (picture) each build the plan; integer arrival times decide what the viewer sees and
// hears, so both must agree to the bit. RUN_HASH was recorded from this code in Node and confirmed in the page
// (window.__isoHash); any other value fails here in both environments.
export const RUN_HASH = "337dec04";
if (typeof globalThis.window !== "undefined") globalThis.window.__isoHash = PLAN.hash;
if (PLAN.hash !== RUN_HASH && !globalThis.process?.env?.ISO_RECORD) {
  throw new Error(`171-isochrone: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}
const EV = PLAN.ev;
export const T_EV = {
  fastEntry: PLAN.tOf(EV.fastEntry), fastEnd: PLAN.tOf(EV.fastEnd), bank: PLAN.tOf(EV.bank),
  bridgeW: PLAN.tOf(EV.bridgeW), bridgeE: PLAN.tOf(EV.bridgeE), all: PLAN.tOf(EV.all),
};

// finale: each band's buildings fill base -> roof, one band after another (the five-note run)
export const RISE = { start: Bt.bands.t + 0.1, step: 0.3, dur: S.liquid.rise };
export const riseAt = (t) => [0, 1, 2, 3, 4].map((k) => {
  const a = RISE.start + RISE.step * k, u = Math.min(1, Math.max(0, (t - a) / RISE.dur));
  return u * u * (3 - 2 * u);
});

// ---------------------------------------------------------------- camera
const FOV = S.camera.fov;
const B = S.plan.base;
const YL = S.heights.land;
const pinP = [PLAN.pin.x, YL, PLAN.pin.z];
const nBW = PLAN.nodes[PLAN.bridgeW], nBE = PLAN.nodes[PLAN.bridgeE];
const bridgeP = [(nBW.x + nBE.x) / 2, YL, (nBW.z + nBE.z) / 2];
/** where the frame's NDC point (nx, ny) hits the land plane */
function hitLand(cam, nx, ny) {
  const b = cam._basis ?? cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  const d = [-b.back[0] + b.right[0] * nx * th * asp + b.up[0] * ny * th, -b.back[1] + b.right[1] * nx * th * asp + b.up[1] * ny * th, -b.back[2] + b.right[2] * nx * th * asp + b.up[2] * ny * th];
  if (d[1] >= -1e-6) return null;
  const s = (YL - cam.pos[1]) / d[1];
  return [cam.pos[0] + d[0] * s, cam.pos[2] + d[2] * s];
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]];
/** how far the frame's corners/edges overshoot the base (m, 0 = the map covers the whole frame) */
export function overshoot(cam) {
  let worst = -Infinity;
  for (const [nx, ny] of CORNERS) {
    const h = hitLand(cam, nx, ny);
    if (!h) return Infinity;
    worst = Math.max(worst, B.x0 - h[0], h[0] - B.x1, B.z0 - h[1], h[1] - B.z1);
  }
  return worst;
}
const ORB = (target, az, el, dist) => ({
  pos: [target[0] + dist * Math.sin(az) * Math.cos(el), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(az) * Math.cos(el)],
  target, fov: FOV,
});
/** the orbit key at (target, az, el), as close as `want` but never so far that the frame sees past the base */
export function fitKey(target, az, el, want, margin = 0.15) {
  let lo = 1, hi = want;
  if (overshoot(ORB(target, az, el, hi)) <= -margin) return ORB(target, az, el, hi);
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (overshoot(ORB(target, az, el, m)) <= -margin) lo = m; else hi = m; }
  return ORB(target, az, el, lo);
}
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const K = (t, s, ease = "inOutSine", path) => ({ t, pos: s.pos.map(r4), target: s.target.map(r4), fov: FOV, ease, ...(path ? { path } : {}) });
// beat 1: raised orbit round the white town while the pin drops; beat 2: settle over the pin as the yellow spreads;
// beat 3: swing to look along the fast road's long arm; beat 4: push toward the bridge, hold while the colour pours
// across, ease back to see it fan out east; beat 5: rise to a top-down-ish hero of the banded town.
const SHOT = {
  open0: fitKey([pinP[0] + 0.4, 0, pinP[2] + 0.55], -0.4, 0.95, 7.5),
  open1: fitKey([pinP[0] + 0.2, 0, pinP[2] + 0.6], -0.12, 0.98, 9.5),
  spread: fitKey([pinP[0] + 0.1, 0, pinP[2] + 0.55], 0.05, 1.02, 10),
  fast: fitKey([-3.1, 0, -0.15], 0.04, 1.25, 10),
  push: fitKey([bridgeP[0] - 0.6, 0, bridgeP[2] + 1.6], -0.18, 1.0, 7.4),
  hold: fitKey([bridgeP[0] - 0.4, 0, bridgeP[2] + 1.3], -0.14, 1.02, 6.4),
  fan: fitKey([3.4, 0, -0.4], -0.05, 1.1, 9),
  hero: fitKey([0, 0, 0.35], 0, 1.25, 30, 0.05),
};
export const CAMERA = [
  K(0, SHOT.open0),
  K(Bt.spread.t, SHOT.open1, "inOutSine", "arc"),
  K(5.7, SHOT.spread, "inOutSine", "arc"),
  K(8.3, SHOT.fast, "inOutSine", "arc"),
  K(9.75, SHOT.push, "inOutSine", "arc"),
  K(10.55, SHOT.hold, "inOutSine"),
  K(11.75, SHOT.fan, "inOutSine", "arc"),
  K(13.7, SHOT.hero, "inOutSine", "arc"),
  K(DURATION, SHOT.hero, "linear"),
];
export const SHOTS = SHOT;

// ---------------------------------------------------------------- framing gates (replay the rig exactly)
// (1) the map covers the whole frame at every sample; (2) the action of each beat stays inside the window above the
// caption plate and clear of the badge corner.
const CAPR = pxRect(S.caption.x - 10, S.caption.y - 10, S.caption.w + 20, S.caption.h + 20);
const BADGE = pxRect(0, 0, 150, 120);
export const COVER = (() => {
  let worst = -Infinity, at = 0;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30, cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov: FOV });
    const o = overshoot(cam);
    if (o > worst) { worst = o; at = t; }
  }
  return { worst: +worst.toFixed(3), at: +at.toFixed(3), ok: worst <= 0.02 };
})();
if (!COVER.ok && !globalThis.process?.env?.ISO_NOGATE) throw new Error(`171-isochrone: the frame sees past the map at t=${COVER.at} (${COVER.worst} m)`);
const ring = (c, r, n = 8, y = YL) => Array.from({ length: n }, (_, k) => [c[0] + r * Math.cos((k / n) * 6.2832), y, c[2] + r * Math.sin((k / n) * 6.2832)]);
/** the pin as drawn: tip and head top at time t (it drops in from above at the start) */
const pinPts = (t) => {
  const u = Math.min(1, Math.max(0, (t - S.pin.dropAt) / (S.pin.landAt - S.pin.dropAt))), y = S.pin.dropFrom * (1 - ease.outBounce(u));
  return [[pinP[0], YL + y, pinP[2]], [pinP[0], YL + y + S.pin.height, pinP[2]]];
};
const gate = (t) => {
  const out = [];
  if (t < 8.5) out.push({ id: "pin", pts: pinPts(t) });
  if (t >= 3 && t < 6) out.push({ id: "spread", pts: ring(pinP, 1.4) });
  if (t >= 6.6 && t < 8.6) out.push({ id: "arm", pts: [pinP, [-5.6, YL, -1.25]] });
  if (t >= 9.6 && t < 10.6) out.push({ id: "bridge", pts: [[nBW.x, YL, nBW.z], [nBE.x, YL, nBE.z], [nBW.x, YL, nBW.z + 1.2]] });
  if (t >= 11.8 && t < 13.5) out.push({ id: "east", pts: [[nBE.x, YL, nBE.z], [5.8, YL, 0.6]] });
  if (t >= 13.7) out.push({ id: "hero", pts: [...pinPts(t), bridgeP] });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, drift: S.camera.drift, fov: FOV, window: { x0: -0.95, x1: 0.95, y0: CAPR.y1 + 0.02, y1: 0.95 },
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.ISO_NOGATE) {
  throw new Error(`171-isochrone framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan
const SND = S.sound, PQ = S.pin;
const bounce = [1 / 2.75, 2 / 2.75, 2.5 / 2.75].map((u) => PQ.dropAt + (PQ.landAt - PQ.dropAt) * u);
export const TICKS = tickEvents(PLAN, { merge: 0.07, until: Bt.bands.t + 0.2 });
const tauAt = (t) => PLAN.tau(t) / EV.all;
const shimmer = [];
for (let t = PLAN.knots[0][0]; t < T_EV.all; t += SND.shimmer.every) {
  const u = Math.min(1, tauAt(t));
  shimmer.push({ t: +t.toFixed(3), type: "chime", dur: 0.9, pitch: SND.shimmer.pitch0 + (SND.shimmer.pitch1 - SND.shimmer.pitch0) * u, gain: SND.shimmer.gain, pan: Math.sin(t * 2.3) * 0.35, seed: 300 + shimmer.length });
}
const run = SND.run.notes.map((n, k) => ({ t: +(RISE.start + RISE.step * k).toFixed(3), type: "marimba", hz: SND.run.hz * Math.pow(2, n / 12), dur: 0.9, decay: 0.35, gain: SND.run.gain, pan: -0.4 + 0.2 * k, seed: 700 + k }));
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 16], attack: 1.4, release: 2.0, brightness: SND.bed.brightness, seed: 3 },
  { t: 0.0, type: "whoosh", dir: "in", dur: bounce[0] + 0.05, pitch: 1.3, gain: 0.3, seed: 5 },
  { t: +bounce[0].toFixed(3), type: "thud", gain: 0.8, seed: 7 },
  { t: +bounce[1].toFixed(3), type: "tick", gain: 0.3, seed: 9 },
  { t: +bounce[2].toFixed(3), type: "tick", gain: 0.16, seed: 10 },
  ...PQ.pulses.map((s, k) => ({ t: s, type: "blip", notes: [0], dur: 0.09, pitch: 0.5, gain: 0.16 - 0.02 * k, seed: 20 + k })),
  { t: PLAN.knots[0][0], type: "bubble", gain: 0.25, pitch: 0.8, seed: 31 },
  ...shimmer,
  ...TICKS.map((e, k) => ({ t: e.t, type: "tick", gain: SND.tick.gain * Math.min(1.6, Math.sqrt(e.n)), pitch: e.side ? 0.8 : 1.1, pan: Math.max(-0.8, Math.min(0.8, e.x / 9)), seed: 100 + k })),
  // the held note at the river: from the first touch of the bank until the colour is over the bridge
  { t: +T_EV.bank.toFixed(3), type: "pad", bus: "sfx", dur: +(T_EV.bridgeE - T_EV.bank + 0.5).toFixed(3), gain: SND.river.gain, root: SND.river.root, chord: [0, 12], attack: 0.25, release: 0.45, brightness: 1600, seed: 41 },
  { t: +(T_EV.bridgeW - 0.05).toFixed(3), type: "whoosh", dir: "in", dur: +(T_EV.bridgeE - T_EV.bridgeW + 0.15).toFixed(3), pitch: 0.9, gain: 0.32, seed: 43 },
  { t: +T_EV.bridgeE.toFixed(3), type: "bubble", gain: 0.3, pitch: 1.1, seed: 45 },
  ...run,
  { t: +(RISE.start + RISE.step * 4 + RISE.dur).toFixed(3), type: "chime", dur: 1.4, pitch: 1, gain: 0.16, seed: 51 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "reach-plan.js: seeded road graph (irregular grid both banks, one diagonal fast road at 3.2x, one bridge); integer edge times; Dijkstra from the pin; the front is interpolated along every edge; lots get walking time off the road; buildings take the band of their nearest road point.",
  hash: PLAN.hash,
  bandW: PLAN.bandW,
  events: Object.fromEntries(Object.entries(T_EV).map(([k, v]) => [k, +v.toFixed(3)])),
  knots: PLAN.knots.map(([t, v]) => [t, +(v / PLAN.bandW).toFixed(3)]),
  cover: COVER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
  ticks: TICKS.length,
  buildings: PLAN.buildings.length,
};
