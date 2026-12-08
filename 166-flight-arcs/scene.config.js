// scene.config.js — 166-flight-arcs: "The short way is curved" (style "flight-arcs"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (arcs-plan.js) is the single source of truth: the arcs, planes, studs and pulses on screen, the camera, the
// framing gate and every sound cue (a whoosh per departure, a chime per landing) all read it.
import { STYLE_SPEC as S } from "./_atlas/styles/flight-arcs/spec.js";
import { createPlan, arcPoint, growAt, project, toVec, CITY, facing } from "./_atlas/styles/flight-arcs/arcs-plan.js";

export const ID = "166-flight-arcs";
export const STYLE = "flight-arcs";
export const TITLE = "The short way is curved";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 166, labels word for word)
export const BEATS = [
  { id: "cities", t: 0.0, dur: 3.0, label: "Two cities on a globe" },
  { id: "curved", t: 3.0, dur: 3.0, label: "The short way is curved" },
  { id: "pole", t: 6.0, dur: 3.0, label: "Over the pole, not across" },
  { id: "every", t: 9.0, dur: 3.0, label: "Add every route" },
  { id: "world", t: 12.0, dur: 3.0, label: "The world, stitched by air" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));

// ---------------------------------------------------------------- camera (orbit shots around the globe; the globe is still)
// Each key is an orbit shot: the camera looks at the surface point (lat, lon) from `dist` globe radii away, tilted `tilt`
// degrees from straight down toward `heading` (degrees from north). Parameters are interpolated, so lon changes turn the
// globe about its axis (lon written unwrapped: -190 is 170 E reached by going west).
// beat 1: the North Atlantic, New York left and London right, turning slowly; beat 2: swing low to look along the route;
// beat 3: rise over the pole into the PLANE of the New York-Beijing great circle (camera straight above its northernmost
// point, 83.9 N 158.9 W): from there the route projects to a dead-straight line; beat 4: drop toward Asia and turn the
// globe a third of a turn while the network blooms; beat 5: a slow orbit down to Africa and Europe.
const K = (t, o, ease = "inOutSine") => ({ t, o: { fov: S.camera.fov, ...o }, ease });
export const VERTEX = { lat: 83.9, lon: -158.9 };
export const CAMERA_KEYS = [
  K(0.0, { lat: 51, lon: -34, tilt: 25, heading: -20, dist: 1.35 }),
  K(2.9, { lat: 51, lon: -43, tilt: 27, heading: -18, dist: 1.3 }),
  K(4.6, { lat: 50.8, lon: -49, tilt: 50, heading: 19.3, dist: 0.98 }),
  K(5.7, { lat: 51.2, lon: -47.5, tilt: 51, heading: 22, dist: 1.0 }),
  K(7.4, { ...VERTEX, tilt: 0, heading: 0, dist: 1.5, pitch: -6 }),
  K(9.0, { ...VERTEX, tilt: 0, heading: 0, dist: 1.46, pitch: -6 }),
  K(10.0, { lat: 50, lon: -190, tilt: 22, heading: 0, dist: 1.45 }, "inQuad"),
  K(15.0, { lat: 36, lon: -348, tilt: 32, heading: -8, dist: 1.5 }, "outCubic"),
];

// ---------------------------------------------------------------- the one plan
export const PLAN = createPlan({
  R: S.globe.radius,
  keys: CAMERA_KEYS,
  hero: [
    { id: "NYC-LON", a: "NYC", b: "LON", start: B.curved.t + 0.02, dur: 1.9, gap: 0.2 },
    { id: "NYC-PEK", a: "NYC", b: "PEK", start: B.pole.t + 0.02, dur: 2.0, gap: 0.15 },
  ],
  net: {
    seed: 166, count: 48, minDeg: 18, maxDeg: 100, maxPerCity: 6, window: [B.every.t, B.every.t + 2.9], lastStart: B.every.t + 2.5,
    jitter: 0.04, durBase: 0.75, durPerPi: 1.0, k: S.arc.k, r0: S.arc.r0, gap: 0.5,
  },
  cityAppear: { NYC: 0.12, LON: 0.12, PEK: B.pole.t },
  pulse: { NYC: [0.15, 1.0, 1.85], LON: [0.15, 1.0, 1.85] },
});
export const cameraAt = PLAN.cameraAt;
// Node (sound) and Chrome (picture) each build the plan; the network pick and its start times decide what is seen and
// heard, so both must agree. RUN_HASH was recorded from this code in Node and is checked in the page (window.__faHash).
export const RUN_HASH = "c0e1de21";
if (typeof globalThis.window !== "undefined") globalThis.window.__faHash = PLAN.hash;
if (RUN_HASH && PLAN.hash !== RUN_HASH && !globalThis.process?.env?.FA_RECORD) {
  throw new Error(`166-flight-arcs: plan hash ${PLAN.hash} != recorded ${RUN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- framing gate (replays the camera exactly, every frame)
// The story's cities and the drawn part of each story route must stay on the visible side, inside the frame and below
// the caption plate (bottom edge at NDC y 0.737), clear of the reel's badge corner.
const WIN = { x0: -0.93, x1: 0.93, y0: -0.93, y1: 0.7 };
const BADGE = { x1: -1 + (2 * 150) / 1920, y0: 1 - (2 * 120) / 1080 };
const cityPt = (id) => toVec(CITY[id].lat, CITY[id].lon, S.arc.r0);
const drawn = (rt, t, n = 12) => { const g = growAt(rt, t); return g <= 0 ? [] : Array.from({ length: n + 1 }, (_, i) => arcPoint(rt, (g * i) / n, S.globe.radius)); };
const [NL, NP] = PLAN.hero;
function required(t) {
  const out = [];
  if (t >= 0.2 && t < B.pole.t + 0.4) out.push(["cities", [cityPt("NYC"), cityPt("LON")], true]);
  if (t >= B.curved.t && t < B.pole.t + 0.4) out.push(["NYC-LON", drawn(NL, t), false]);
  if (t >= B.pole.t && t < B.pole.t + 1.6) out.push(["NYC", [cityPt("NYC")], true], ["NYC-PEK tip", drawn(NP, t).slice(-1), false]);
  if (t >= B.pole.t + 1.6 && t < B.every.t) out.push(["pole shot", [cityPt("NYC"), cityPt("PEK"), [0, 1.007, 0], ...drawn(NP, t)], false]);
  return out;
}
export const FRAMING = (() => {
  const fails = [];
  for (let f = 0; f <= DURATION * FPS; f++) {
    const t = f / FPS, cam = cameraAt(t);
    for (const [id, pts, surface] of required(t)) for (const p of pts) {
      const [x, y, z] = project(cam, p);
      const bad = z <= 0 || (surface && !facing(cam, p)) || x < WIN.x0 || x > WIN.x1 || y < WIN.y0 || y > WIN.y1 || (x < BADGE.x1 && y > BADGE.y0);
      if (bad) { fails.push({ t: +t.toFixed(3), id, x: +x.toFixed(2), y: +y.toFixed(2) }); break; }
    }
  }
  return { ok: fails.length === 0, fails };
})();
if (!FRAMING.ok && !globalThis.process?.env?.FA_NOGATE) {
  throw new Error(`166-flight-arcs framing: ${FRAMING.fails.length} fails, first ${JSON.stringify(FRAMING.fails.slice(0, 6))}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the PLAN
const SND = S.sound;
const panAt = (rt, t) => {
  const c = cameraAt(t), p = arcPoint(rt, 0.5, S.globe.radius), q = project(c, p);
  return Math.max(-0.7, Math.min(0.7, q[0] * 0.7));
};
const semis = SND.chime.scale;
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 16], attack: 1.2, release: 2.0, brightness: SND.bed.brightness, seed: 3 },
  { t: 0.12, type: "pop", gain: 0.28, pan: -0.3, seed: 4 },
  { t: 0.14, type: "pop", gain: 0.28, pan: 0.3, seed: 5 },
  ...PLAN.routes.flatMap((rt, i) => {
    const land = rt.start + rt.dur, g = rt.hero ? 1 : 0;
    const semi = rt.hero ? (i === 0 ? 7 : 12) : semis[i % semis.length];
    return [
      { t: rt.start, type: "whoosh", dir: "in", dur: rt.dur, q: 1.4, pitch: 1.3 - (0.5 * rt.theta) / Math.PI, gain: g ? SND.whoosh.gain : SND.whoosh.netGain, pan: panAt(rt, rt.start + rt.dur / 2), seed: 100 + i },
      { t: land, type: "chime", dur: 1.4, pitch: 0.5 * Math.pow(2, semi / 12), gain: g ? SND.chime.gain : SND.chime.netGain, pan: panAt(rt, land), seed: 300 + i },
    ];
  }),
  { t: B.pole.t + 0.02, type: "pop", gain: 0.25, seed: 6 },
  { t: B.every.t, type: "pad", bus: "sfx", dur: 4.6, gain: SND.wash.gain, root: SND.wash.root, chord: [0, 4, 7, 11, 14], attack: 1.3, release: 1.6, brightness: SND.wash.brightness, seed: 13 },
  { t: B.every.t, type: "whoosh", dir: "in", dur: 2.6, q: 0.8, pitch: 0.6, gain: 0.3, seed: 14 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

// ---------------------------------------------------------------- notes for STYLE.md / the report
export const NOTES_INFO = {
  hash: PLAN.hash,
  routes: PLAN.routes.length,
  net: PLAN.net.map((r) => `${r.id}@${r.start}`).join(" "),
};
