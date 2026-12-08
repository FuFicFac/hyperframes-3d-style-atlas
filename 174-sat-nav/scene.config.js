// scene.config.js — 174-sat-nav: "Missed the turn" (style "sat-nav").
// Plain data + the style's pure planner (route-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The planner builds the seeded city graph, runs Dijkstra for route A, plays the
// deliberate miss at the second turn, runs Dijkstra again from the first node after the miss for route B, and
// decides WHEN everything happens; the picture and every sound cue read that same plan.
// World: metres, y up, x = east, z = south (north = -z). Streets at y = 0.
import { STYLE_SPEC as S } from "./_atlas/styles/sat-nav/spec.js";
import { createRoutePlan } from "./_atlas/styles/sat-nav/route-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, fitShot, pxRect, sampleCameraKeys, cameraBasis } from "./_atlas/kit/framing.js";
import { smoothstep, clamp, ease } from "./_atlas/kit/time.js";

export const ID = "174-sat-nav";
export const STYLE = "sat-nav";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "Missed the turn";

// ---------------------------------------------------------------- beats (storyboard: times + labels as written)
export const BEATS = [
  { id: "route", t: 0, dur: 3, label: "The route: a blue line" },
  { id: "turn", t: 3, dur: 3, label: "Turn left at the corner" },
  { id: "miss", t: 6, dur: 3, label: "Missed it" },
  { id: "reroute", t: 9, dur: 3, label: "A new route, at once" },
  { id: "arrive", t: 12, dur: 3, label: "Still gets you there" },
];
// each label rolls in starting AT its beat (never ahead of its picture): fully in 0.22 s later
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan
export const PLAN = createRoutePlan();
if (!PLAN.checks.ok) throw new Error(`174-sat-nav: plan checks failed ${JSON.stringify(PLAN.checks)}`);
// Picture (Chrome) and sound (Node) both read the routes and timings: record their fingerprint and fail loudly in
// either environment if they ever disagree (SATNAV_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "74f9380b";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__satnavHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.SATNAV_RECORD) {
  throw new Error(`174-sat-nav: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera
const fov = S.camera.fov, TM = PLAN.timing;
const P3 = (n, y = 0) => { const [x, z] = PLAN.nodeXZ(n); return [x, y, z]; };
const Nd = PLAN.nodes;
const ghostCorners = PLAN.A.nodes.slice(PLAN.A.nodes.indexOf(Nd.J)).map((n) => P3(n));
const routeAll = [...PLAN.A.nodes, ...PLAN.B.nodes].map((n) => P3(n));
const flagTop = [PLAN.goal[0], S.flag.pole + 1, PLAN.goal[1]];
const W_CAP = { x0: -0.9, x1: 0.9, y0: -0.62, y1: 0.86 }; // keep the subject above the caption band
// high shots (fitShot: a camera key that fits the points into the window from a bearing)
export const SHOTS = {
  H1: fitShot([...routeAll, flagTop], { azimuth: -0.8, elevation: 1.0, fov, window: W_CAP, fill: 0.95 }),
  H1b: fitShot([...routeAll, flagTop], { azimuth: -0.86, elevation: 0.98, fov, window: W_CAP, fill: 0.9 }),
  H2: fitShot([P3(Nd.J), ...ghostCorners, P3(Nd.M), P3(Nd.N5), flagTop], { azimuth: -0.55, elevation: 1.05, fov, window: W_CAP, fill: 0.92 }),
  H3: fitShot([...routeAll, flagTop], { azimuth: -0.85, elevation: 0.98, fov, window: W_CAP, fill: 0.97 }),
};
const CH = { back: 40, height: 24, ahead: 16, lead: 16, lag: 30, rise: 1.1 }; // rise: extra height per metre the camera lags
/** the chase camera: behind and above the puck, looking ahead along a chord of the driven path (smooth yaw) */
// after the miss the camera eases off (its anchor time runs at 40 % speed, C1-smooth), so the puck pulls away past the
// flashing arrow instead of the arrow sliding out of the bottom of frame
const EASE_OFF = { at: TM.miss - 0.25, k: 0.45, ramp: 0.5 };
const anchorT = (t) => {
  const x = t - EASE_OFF.at, r = EASE_OFF.ramp;
  if (x <= 0) return t;
  return t - EASE_OFF.k * (x < r ? (x * x) / (2 * r) : x - r / 2);
};
function chase(t) {
  const D = PLAN.drive, p = PLAN.puck(t), q = PLAN.puck(anchorT(t));
  const dirAt = (s) => {
    const a = D.at(Math.min(D.length, s + CH.lead)).p, b = D.at(Math.max(0, s - CH.lag)).p;
    const dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  const [qx, qz] = dirAt(q.s), [px, pz] = dirAt(p.s);
  const gap = Math.max(0, p.s - q.s);
  return { pos: [q.x - qx * CH.back, CH.height + CH.rise * gap, q.z - qz * CH.back], target: [p.x + px * CH.ahead, 0, p.z + pz * CH.ahead] };
}
const mix3 = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
const mixKey = (A, B, w) => ({ pos: mix3(A.pos, B.pos, w), target: mix3(A.target, B.target, w) });
const CAM_T = { h1: [0, 3.0], drop: [3.0, 4.15], lift: TM.lift, wide: [9.6, 14.2] };
function shotAt(t) {
  if (t < CAM_T.drop[0]) return mixKey(SHOTS.H1, SHOTS.H1b, ease.inOutSine(clamp(t / 3)));
  if (t < CAM_T.lift[0]) {
    const w = ease.inOutCubic(clamp((t - CAM_T.drop[0]) / (CAM_T.drop[1] - CAM_T.drop[0])));
    return mixKey(SHOTS.H1b, chase(t), w);
  }
  if (t < CAM_T.wide[0]) {
    const w = ease.inOutSine(clamp((t - CAM_T.lift[0]) / (CAM_T.lift[1] - CAM_T.lift[0])));
    return mixKey(chase(t), SHOTS.H2, w);
  }
  const w = ease.inOutSine(clamp((t - CAM_T.wide[0]) / (CAM_T.wide[1] - CAM_T.wide[0])));
  return mixKey(SHOTS.H2, SHOTS.H3, w);
}
const keyAt = (t) => {
  const k = shotAt(t);
  return { t: +t.toFixed(3), pos: k.pos.map((v) => +v.toFixed(4)), target: k.target.map((v) => +v.toFixed(4)), fov, ease: "linear" };
};
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) CAMERA.push(keyAt(i / 10));

// ---------------------------------------------------------------- checks (Node only): framing + "the city fills the frame"
export const CAPTION_RECT = pxRect(S.caption.x, S.caption.y, 760, S.caption.h + 8);
const W2 = { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95 };
const near = (x, z, r, y1 = 2) => ({ box: [[x - r, 0, z - r], [x + r, y1, z + r]] });
export const FRAMING = typeof globalThis.window === "undefined" ? framingReport(
  (t) => {
    const R = [];
    const p = PLAN.puck(t);
    R.push({ id: "puck", ...near(p.x, p.z, 4), required: true });
    for (const c of PLAN.chevrons) {
      const st = PLAN.chevronState(c, t);
      if (st.scale > 0.9) R.push({ id: c.id, box: [[c.x - 4, S.chevron.y - 4, c.z - 4], [c.x + 4, S.chevron.y + 4, c.z + 4]], required: true });
    }
    if (t >= 0.5) R.push({ id: "flag", pts: [[PLAN.goal[0], 0, PLAN.goal[1]], flagTop], required: t >= 9.3 || t < 3 });
    if (t >= 12) R.push({ id: "routes", pts: routeAll, required: true });
    return R;
  },
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, window: W2, keepOut: [{ id: "caption", ...CAPTION_RECT }] },
) : null;
/** fraction of the frame (33 x 19 rays, edges included) that lands inside the built grid */
export function cityCoverage(t) {
  const cam = sampleCameraKeys(CAMERA, t, { drift: S.camera.drift, fov });
  const B = cameraBasis(cam), th = Math.tan((cam.fov * Math.PI) / 360), asp = 16 / 9;
  const X = PLAN.X, Z = PLAN.Z;
  let hit = 0, n = 0;
  for (let j = 0; j <= 18; j++) for (let i = 0; i <= 32; i++) {
    const u = (i / 32) * 2 - 1, v = (j / 18) * 2 - 1;
    const d = [0, 1, 2].map((k) => -B.back[k] + B.right[k] * u * th * asp + B.up[k] * v * th);
    n++;
    if (d[1] >= 0) continue;
    const s = -cam.pos[1] / d[1], x = cam.pos[0] + d[0] * s, z = cam.pos[2] + d[2] * s;
    if (x >= X[0] && x <= X[X.length - 1] && z <= Z[0] && z >= Z[Z.length - 1]) hit++;
  }
  return hit / n;
}
export const COVERAGE = typeof globalThis.window === "undefined" ? (() => {
  let worst = { c: 1, t: 0 };
  for (let i = 0; i <= DURATION * 10; i++) { const t = i / 10, c = cityCoverage(t); if (c < worst.c) worst = { c, t }; }
  return { worst: +worst.c.toFixed(3), at: worst.t, final: +cityCoverage(DURATION).toFixed(3) };
})() : null;

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  draw: (e) => [
    { type: "whoosh", dir: "in", dur: e.dur, q: 1.1, pitch: 1.5, gain: 0.12 },
    { type: "marimba", hz: 523, notes: [0, 4, 7], step: 0.5, decay: 0.35, mallet: 0.35, dur: 1.6, gain: 0.16 },
  ],
  flagUp: () => [{ type: "pop", pitch: 0.9, gain: 0.3 }],
  ring: () => [{ type: "marimba", hz: 784, notes: [0, 7], step: 0.11, decay: 0.3, mallet: 0.4, dur: 0.8, gain: 0.24 }],
  drive: (e) => [{ type: "whir", dur: e.dur, hz: e.hz, hz2: e.hz2, gain: SND.drive.gain }],
  cue: () => [{ type: "marimba", hz: 659, notes: [0, 5], step: 0.16, decay: 0.28, mallet: 0.55, dur: 0.75, gain: SND.cue.gain }],
  turn: () => [{ type: "tick", pitch: 0.8, gain: 0.22 }],
  chevOff: () => [{ type: "whoosh", dir: "out", dur: 0.3, pitch: 1.8, gain: 0.07 }],
  miss: () => [
    { type: "marimba", hz: 98, notes: [0, -1], step: 0.2, decay: 0.55, mallet: 0.7, dur: 1.1, gain: SND.wrong.gain },
    { type: "buzz", hz: 98, flicker: 0, dur: 0.42, gain: 0.2 },
    { type: "thud", dur: 0.35, pitch: 0.7, gain: 0.3 },
  ],
  flash: (e) => [{ type: "blip", notes: [0], dur: 0.06, pitch: 0.7 + 0.03 * e.k, gain: 0.12 }],
  lift: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, q: 1, pitch: 0.7, gain: 0.18 }],
  retract: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, q: 1.4, pitch: 0.85, gain: 0.14 }],
  snap: () => [
    { type: "marimba", hz: 392, notes: [0, 4, 7, 12, 16, 19], step: 0.065, decay: 0.3, mallet: 0.5, dur: 1.2, gain: SND.run.gain },
    { type: "whoosh", dir: "in", dur: 0.45, q: 1.6, pitch: 1.7, gain: 0.14 },
  ],
  arrive: () => [
    { type: "chime", dur: 1.8, notes: 5, gain: SND.chime.gain },
    { type: "marimba", hz: 523, notes: [0, 4, 7, 12], step: 0.07, decay: 0.5, mallet: 0.4, dur: 1.5, gain: 0.24 },
    { type: "pop", pitch: 0.8, gain: 0.22 },
  ],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 4, 7, 11, 14], dur: DURATION, attack: 0.6, release: 1.4, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 311 }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  routeA: PLAN.A.nodes.map((n) => PLAN.ij(n).join(":")).join(" "),
  routeB: PLAN.B.nodes.map((n) => PLAN.ij(n).join(":")).join(" "),
  checks: PLAN.checks,
  framing: FRAMING ? { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans } : null,
  coverage: COVERAGE,
  mechanism: "route-plan.js: seeded street grid (integer spacings, a river crossed only by three bridges, five random blocked streets + one park street in the story) -> Dijkstra on integer weights (riverside roads x0.9) for A; the puck follows A, takes the first left, carries straight on at the second; Dijkstra again from the first node after the miss with the U-turn edge forbidden gives B. Puck arc length = cubic Hermite through timed station keys; ribbons drawn by a shader from arc length.",
};
