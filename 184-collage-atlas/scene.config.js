// scene.config.js — 184-collage-atlas: "Five ships, one came home" (style "collage-atlas"). Plain data + the style's
// pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan is the single source of truth: the route (hand-placed waypoints that stay in water), the lead ship's arc
// length over time, the integer ship-count table, the cut-out squares table, the scribbles, the caption typing plans,
// the camera, the framing gates and every sound cue.
// Facts on screen (and only these): left Spain in 1519 with five ships; rounded the southern tip of South America;
// crossed the Pacific; the captain was killed in the Philippines in 1521; one ship returned to Spain in 1522.
import { STYLE_SPEC as S } from "./_atlas/styles/collage-atlas/spec.js";
import * as V from "./_atlas/styles/collage-atlas/voyage-plan.js";
import { typePlan, keyTimes } from "./_atlas/kit/choreo.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { smoothstep, clamp } from "./_atlas/kit/time.js";

export const ID = "184-collage-atlas";
export const STYLE = "collage-atlas";
export const TITLE = "Five ships, one came home";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 184, labels word for word)
export const BEATS = [
  { id: "sail", t: 0.0, dur: 3.0, label: "1519: five ships sail west" },
  { id: "south", t: 3.0, dur: 3.0, label: "South, to find a way round" },
  { id: "ocean", t: 6.0, dur: 3.0, label: "Across an ocean, unmapped" },
  { id: "captain", t: 9.0, dur: 3.0, label: "The captain dies here" },
  { id: "home", t: 12.0, dur: 3.0, label: "1522: one ship comes home" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));

// ---------------------------------------------------------------- the sheet and the route
export const PROJ = V.makeProjection(S.sheet.proj);
const W = PROJ.W;
const mx = (lon) => PROJ.x(PROJ.wrapLon(lon)); // map x of a true longitude (on the sheet)
// [lat, lon, station id]: off Sanlucar, down the African coast, across to Brazil, round the southern tip, up the Chilean
// coast, across the Pacific to the Philippines, south past the Moluccas, across the Indian Ocean (off the sheet's left
// edge, back in at the right edge), round the southern tip of Africa and north to Spain. Checked against the outline.
const WP = [
  [36.3, -6.6, "spain0"], [35.2, -10.2], [31, -15], [26, -19.5, "canary"], [19, -23.5], [11, -25], [3, -27], [-5, -28.5],
  [-12, -32], [-20, -35.5], [-26, -41], [-33, -47], [-38, -52.5], [-44, -58], [-49, -61.5], [-53, -62.5], [-56.8, -65.5, "tip"],
  [-58, -69.5], [-55.5, -76, "emerge"], [-48, -79.5], [-38, -78.5], [-30, -82.5], [-20, -98], [-10, -120, "mid"], [-2, -145],
  [5, -165], [10, 175], [12.5, 155], [13.4, 144.8, "guam"], [12, 135], [10.6, 126.5], [10.3, 124, "phil"],
  [9.0, 122], [7.0, 120.8], [4.5, 122.5], [2.5, 126], [0.0, 127.2, "molucca"], [-4, 127], [-8.8, 125], [-12.5, 118.5],
  [-17, 108], [-24, 93], [-31, 75], [-34, 60, "seam"], [-36.5, 42], [-38, 28], [-36.5, 19.5, "cape"], [-31, 14.5],
  [-22, 10.5], [-12, 9.5], [-3, 6], [2, 0.5], [3, -9], [8, -17], [15, -22.5], [24, -21], [31, -14], [35.4, -8], [36.3, -6.6, "spain1"],
].map(([lat, lon, id]) => ({ lat, lon, id }));
export const ROUTE = V.buildRoute(WP, PROJ);
export const ON_LAND = V.checkRouteInWater(ROUTE, PROJ);
if (ON_LAND.length) throw new Error(`184-collage-atlas: the route crosses land at ${JSON.stringify(ON_LAND.slice(0, 5))}`);
const st = ROUTE.station;

// the lead ship's arc length over time (monotone): bunched off Spain at t=0, fast down the Atlantic, slow round the tip,
// fast across the Pacific, holding just east of the X in the Philippines, then home round the world in under three seconds
export const X_SPOT = { x: mx(124.0), y: 10.3 }; // where the scribbled X goes (Mactan, in the Philippines)
export const HOLD = st.phil - 5.8;
export const LEAD_KEYS = [
  [-1.0, 5.5], [0.0, 10.5], [3.0, 22], [5.05, st.tip], [5.6, st.emerge], [9.25, HOLD], [11.3, HOLD + 0.5], [12.0, HOLD + 1.2], [12.6, st.molucca + 5],
  [13.25, st.seam], [14.3, ROUTE.length],
];
export const LEAD = V.monotoneCurve(LEAD_KEYS);
// convoy spacing (arc length) by where the lead is: bunched at the start, wider in open ocean, tight at the Philippines
export const gapAt = (s) => {
  let g = 2.6 + 1.5 * smoothstep(6, 26, s);
  g += 1.9 * smoothstep(st.emerge + 4, st.emerge + 36, s);
  g -= 2.8 * smoothstep(st.guam - 18, st.guam + 6, s);
  return g;
};
// ships are lost (the trailing ship stops) at the strait, mid-Pacific, the Philippines and by the Moluccas
export const LOSSES = [
  { id: "strait", s: st.tip - 5.5 },
  { id: "pacific", s: st.mid + 4 },
  { id: "philippines", s: HOLD - 2 * gapAt(HOLD) - 0.6 },
  { id: "moluccas", s: st.molucca - 1 },
];
export const FLEET = V.fleetPlan(ROUTE, { lead: LEAD, gap: gapAt, ships: 5, losses: LOSSES, t1: DURATION });

// ---------------------------------------------------------------- camera (one big sheet; 15 degree tilt; pan, push, pull)
const FOV = S.camera.fov, TILT = (S.camera.tilt * Math.PI) / 180, EL = Math.PI / 2 - TILT;
const TH = Math.tan((FOV * Math.PI) / 360), TW = TH * (16 / 9);
/** camera for a map target (tx, ty) and frame width at the target viewW */
function camAt(tx, ty, viewW) {
  const D = viewW / (2 * TW), [X, Z] = PROJ.toWorld(tx, ty);
  return { pos: [X, D * Math.sin(EL), Z + D * Math.cos(EL)], target: [X, 0, Z], fov: FOV };
}
/** where frame point (nx, ny) hits the sheet, in map units */
function hit(cam, nx, ny) {
  const f = [0, -Math.sin(EL), -Math.cos(EL)], u = [0, Math.cos(EL), -Math.sin(EL)];
  const d = [nx * TW, f[1] + u[1] * ny * TH, f[2] + u[2] * ny * TH];
  const lam = -cam.pos[1] / d[1];
  return PROJ.fromWorld(cam.pos[0] + d[0] * lam, cam.pos[2] + d[2] * lam);
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** shift a target so the whole frame stays on the map (inside the neatline, with a margin) */
function keepOnMap(tx, ty, viewW, m = 0.8) {
  for (let k = 0; k < 3; k++) {
    const cam = camAt(tx, ty, viewW), h = CORNERS.map(([a, b]) => hit(cam, a, b));
    const x0 = Math.min(...h.map((p) => p[0])), x1 = Math.max(...h.map((p) => p[0]));
    const y0 = Math.min(...h.map((p) => p[1])), y1 = Math.max(...h.map((p) => p[1]));
    tx += Math.max(0, m - x0) - Math.max(0, x1 - (W - m));
    ty += Math.max(0, PROJ.bot + m - y0) - Math.max(0, y1 - (PROJ.top - m));
  }
  return [tx, ty];
}
// frame width over time (log-interpolated keys): close on Spain, wider down the Atlantic, wider still across the Pacific,
// push in on the Philippines, pull back to the whole sheet
const VIEW_KEYS = [[0, 50], [2.6, 53], [3.9, 84], [4.7, 70], [5.3, 64], [5.9, 68], [7.1, 100], [8.4, 96], [9.0, 84], [10.15, 55], [11.75, 53], [13.55, 262], [15, 263]];
const logView = V.monotoneCurve(VIEW_KEYS.map(([t, v]) => [t, Math.log(v)]));
export const VIEW = (t) => Math.exp(logView(t));
const SPAIN_SHOT = [[mx(-18), 33.2], [mx(-19.5), 30.6]];
const PHIL_SHOT = [mx(117.0), 11.2];
const FINAL_SHOT = [W / 2 + 0.5, PROJ.yc - 1.0];
/** the camera leads the fleet: a point ahead of the lead ship (0.45 s ahead) blended with the smoothed convoy centre */
function chase(t) {
  let x = 0, y = 0, n = 0;
  for (let k = 0; k <= 8; k++) {
    const tau = t - 0.5 + (0.7 * k) / 8;
    const sl = LEAD(tau), sb = FLEET.state(FLEET.count(tau) - 1, tau).s, p = ROUTE.at((sl + sb) / 2);
    x += p.x; y += p.y; n++;
  }
  const a = ROUTE.at(LEAD(t + 0.3)), w = 0.4 + 0.15 * smoothstep(3.3, 3.9, t) * (1 - smoothstep(4.9, 5.6, t));
  return [w * a.x + (1 - w) * (x / n), w * a.y + (1 - w) * (y / n)];
}
const sm = (a, b, t) => smoothstep(a, b, t);
const mix2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
export function targetAt(t) {
  let p = mix2(SPAIN_SHOT[0], SPAIN_SHOT[1], sm(0.3, 2.8, t));
  p = mix2(p, chase(t), sm(2.55, 3.6, t));
  p = mix2(p, PHIL_SHOT, sm(8.85, 10.15, t));
  p = [p[0] + 0.5 * sm(10.2, 11.8, t), p[1] - 0.3 * sm(10.2, 11.8, t)];
  const v = VIEW(t);
  if (t < 12.6) p = keepOnMap(p[0], p[1], v);
  const u = sm(11.75, 13.55, t);
  return mix2(p, FINAL_SHOT, u * u * (3 - 2 * u));
}
const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) {
  const t = i / 10, [tx, ty] = targetAt(t), c = camAt(tx, ty, VIEW(t));
  CAMERA.push({ t, pos: c.pos.map(r4), target: c.target.map(r4), fov: FOV, ease: "linear" });
}
/** the ship cut-outs keep a readable size on screen: they grow (less than) with the frame width */
export const shipSize = (t) => 3.5 * Math.pow(VIEW(t) / 44, 0.745);

/** per-ship drawing state at t: map position, heading, lost flag */
export function shipStates(t) {
  const out = [];
  for (let i = 0; i < FLEET.ships; i++) {
    // h: local heading (pitch, where the bow sits); f: the general direction over a long stretch (which way it faces)
    const s = FLEET.state(i, t), p = ROUTE.at(s.s), h = ROUTE.heading(s.s, 6), f = ROUTE.heading(s.s, 22);
    out.push({ x: p.xw, y: p.y, hx: h[0], hy: h[1], fx: f[0], lost: s.lost, lostT: s.lostT, visible: true, lostSize: s.lost ? shipSize(s.lostT) : 0 });
  }
  return out;
}

// ---------------------------------------------------------------- mustard fills (Spain; the Philippines), dim, never removed
export const REGIONS = {
  b: [[[-9.8, 44.2], [-1.8, 44.0], [-1.8, 43.4], [-0.7, 42.9], [0.7, 42.8], [1.7, 42.5], [3.2, 42.4], [3.6, 42.4], [4.6, 41.8],
    [4.6, 38.5], [2.5, 38.2], [0.0, 37.3], [-2.4, 36.55], [-4.4, 36.45], [-5.7, 35.92], [-6.4, 36.25], [-7.4, 36.9], [-7.4, 37.2],
    [-7.3, 37.9], [-7.0, 38.8], [-7.5, 39.6], [-6.9, 41.0], [-6.5, 41.9], [-8.2, 42.1], [-9.8, 42.1]]],
  a: ["Luzon", "Mindanao"],
};
export function fillAt(t) {
  const spain = sm(0.05, 0.6, t) * (1 - 0.64 * sm(3.3, 4.3, t)) + 0.64 * sm(14.0, 14.4, t);
  const phil = sm(9.1, 9.7, t) * (1 - 0.6 * sm(12.3, 13.1, t));
  return [clamp(spain, 0, 1), clamp(phil, 0, 1)];
}

// ---------------------------------------------------------------- collage pieces
export const STRIPS = [
  { text: "SPAIN", x: mx(6.2), y: 39.4, h: 1.75, rot: 4, t: 0.45, anchor: "left" },
  { text: "STRAIT", x: mx(-53.5), y: -58.2, h: 1.9, rot: -4, t: 4.85, anchor: "left" },
  { text: "PACIFIC", x: mx(-141), y: 2.5, h: 2.8, rot: 3, t: 7.0, italic: true },
  { text: "PHILIPPINES", x: mx(136.5), y: 16.6, h: 1.8, rot: -3, t: 9.35, anchor: "left" },
];
/** strips grow (less than) with the frame width after they land, so the final wide can still read them */
export const stripGrow = (i, t) => Math.pow(Math.max(1, VIEW(t) / VIEW(STRIPS[i].t)), 0.6);
export const SQUARES = V.squaresPlan([
  { id: "1519", lines: ["1519"], x: mx(-31), y: 31.5, size: 3.8, start: 0.6, step: 0.14, mustard: [2], tilt: 8 },
  { id: "1521", lines: ["1521"], x: mx(108.8), y: 5.0, size: 3.6, start: 10.35, step: 0.14, mustard: [1], tilt: 8 },
  { id: "home", lines: ["ONE CAME", "HOME"], x: 112, y: 40.5, size: 13.4, start: 13.15, step: 0.1, mustard: [2, 9], tilt: 6, lineGap: 1.16 },
], { seed: 1841, faces: S.fonts.cutout });

// felt-pen scribbles: a curved arrow round the southern tip (beat 2), an X, a circle and "here" (beat 4)
const arrowPts = [[-58, -47.5], [-59.6, -53.5], [-62.6, -58.8], [-67.5, -61.6], [-73.2, -60.0], [-77.2, -55.8], [-78.6, -50.6]]
  .map(([lon, lat]) => [mx(lon), lat]);
const tipA = arrowPts[arrowPts.length - 1];
const here = [
  [0, 0.15], [0.3, 1.2], [0.52, 2.05], [0.5, 2.3], [0.36, 2.1], [0.2, 1.2], [0.1, 0.0], [0.3, 0.6], [0.58, 0.92], [0.8, 0.7], [0.86, 0.05],
  [1.18, 0.35], [1.52, 0.62], [1.55, 0.88], [1.36, 0.95], [1.16, 0.6], [1.24, 0.14], [1.62, 0.02],
  [1.86, 0.55], [1.96, 0.9], [2.04, 0.62], [2.22, 0.84], [2.42, 0.8], [2.46, 0.04],
  [2.76, 0.35], [3.1, 0.62], [3.13, 0.88], [2.94, 0.95], [2.74, 0.6], [2.82, 0.14], [3.22, 0.0], [3.55, 0.2],
].map(([x, y]) => [X_SPOT.x - 9.4 + x * 1.45, X_SPOT.y - 1.05 + y * 1.45]);
export const STROKES = V.scribbleStrokes([
  { id: "arrow", pts: arrowPts, start: 4.56, dur: 0.58, width: 0.36, wobble: 0.22 },
  { id: "head1", pts: [tipA, [tipA[0] - 1.9, tipA[1] - 2.0]], start: 5.12, dur: 0.12, width: 0.36, wobble: 0.04, smooth: false },
  { id: "head2", pts: [tipA, [tipA[0] + 2.1, tipA[1] - 1.7]], start: 5.25, dur: 0.12, width: 0.36, wobble: 0.04, smooth: false },
  { id: "x1", pts: [[X_SPOT.x - 1.3, X_SPOT.y + 1.25], [X_SPOT.x + 1.25, X_SPOT.y - 1.3]], start: 9.7, dur: 0.2, width: 0.24, wobble: 0.05, smooth: false },
  { id: "x2", pts: [[X_SPOT.x + 1.3, X_SPOT.y + 1.2], [X_SPOT.x - 1.2, X_SPOT.y - 1.25]], start: 9.95, dur: 0.2, width: 0.24, wobble: 0.05, smooth: false },
  { id: "circle", pts: V.handCircle(X_SPOT.x + 0.2, X_SPOT.y + 0.1, 3.7, 3.3, { seed: 9 }), start: 10.25, dur: 0.6, width: 0.22, wobble: 0.08 },
  { id: "here", pts: here, start: 10.95, dur: 0.55, width: 0.18, wobble: 0.03 },
], { seed: 184 });

// engraved names (generic geography only) and the compass rose
export const NAMES = [
  { text: "EUROPE", x: mx(14), y: 51, cap: 1.9, track: 0.45 },
  { text: "AFRICA", x: mx(39.5), y: 5, cap: 1.6, track: 0.3 },
  { text: "ASIA", x: mx(95), y: 50, cap: 3.0, track: 0.6 },
  { text: "SOUTH AMERICA", x: mx(-60), y: -12, cap: 1.1, track: 0.22, rot: 0.06 },
  { text: "ATLANTIC OCEAN", x: mx(-23), y: -27, cap: 1.0, track: 0.3, italic: true },
];
export const ROSE = { x: mx(-16), y: -44, r: 5.2 };

// ---------------------------------------------------------------- the caption card: one line per beat, typed on
const CAP = S.caption;
export const CAPTIONS = BEATS.map((b, i) => {
  const p = typePlan(b.label, i === 0 ? -0.32 : b.t, { cps: CAP.cps, jitter: CAP.jitter, seed: 60 + i, pause: 0.04 });
  return { text: p.text, start: p.start, end: p.end, times: p.times, fig: `FIG. 0${i + 1}` };
});
// every line is complete within 0.7 s of its beat start (the first one is mostly typed at t = 0)
CAPTIONS.forEach((c, i) => {
  const done = c.times[c.times.length - 1] - BEATS[i].t;
  if (done > 0.7) throw new Error(`184-collage-atlas: caption ${i + 1} completes ${done.toFixed(2)} s after its beat`);
});

// ---------------------------------------------------------------- planner fingerprint (Node and the page must agree)
export const PLAN_HASH = V.fingerprint({
  len: +ROUTE.length.toFixed(3), table: FLEET.table, sq: SQUARES.map((r) => [r.ch, r.face, r.paper, r.land, +r.x.toFixed(3), +r.y.toFixed(3)]),
});
export const RUN_HASH = "e87945c5"; // recorded in Node; the page computes the same plan (or the scene throws)
if (typeof globalThis.window !== "undefined") globalThis.window.__collageHash = PLAN_HASH;
if (RUN_HASH !== "pending" && PLAN_HASH !== RUN_HASH && !globalThis.process?.env?.COLLAGE_RECORD) {
  throw new Error(`184-collage-atlas: plan hash ${PLAN_HASH} != recorded ${RUN_HASH}`);
}

// ---------------------------------------------------------------- framing gates (replay the camera exactly)
// (1) beats 1-4: every frame corner lands on the map (inside the neatline); the final wide: the sheet covers the frame
// except small desk corners; (2) each beat's subject stays inside the frame, clear of the caption card and the badge.
const coverAt = (t) => {
  const [tx, ty] = targetAt(t), cam = camAt(tx, ty, VIEW(t));
  let worst = -Infinity;
  for (const [a, b] of [...CORNERS, [0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const p = hit(cam, a, b);
    worst = Math.max(worst, -p[0], p[0] - W, PROJ.bot - p[1], p[1] - PROJ.top);
  }
  return worst;
};
const sheetFrac = (t) => {
  const [tx, ty] = targetAt(t), cam = camAt(tx, ty, VIEW(t)), M = S.sheet.margin;
  let inside = 0, n = 0;
  for (let j = 0; j < 18; j++) for (let i = 0; i < 32; i++) {
    const p = hit(cam, -1 + (2 * i + 1) / 32, -1 + (2 * j + 1) / 18);
    n++;
    if (p[0] >= -M && p[0] <= W + M && p[1] >= PROJ.bot - M && p[1] <= PROJ.top + M) inside++;
  }
  return inside / n;
};
export const COVER = (() => {
  let worst = -Infinity, at = 0, minSheet = 1, atS = 0;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30;
    if (t < 13.0) { const o = coverAt(t); if (o > worst) { worst = o; at = t; } }
    else { const f = sheetFrac(t); if (f < minSheet) { minSheet = f; atS = t; } }
  }
  return { worstOverMap: +worst.toFixed(3), at: +at.toFixed(3), minSheetFrac: +minSheet.toFixed(3), atS: +atS.toFixed(3), ok: worst <= 0.05 && minSheet >= 0.95 };
})();
if (!COVER.ok && !globalThis.process?.env?.COLLAGE_NOGATE) throw new Error(`184-collage-atlas cover: ${JSON.stringify(COVER)}`);

const CAPR = pxRect(CAP.x - 8, CAP.y - 16, CAP.w + 24, CAP.h + 30);
const BADGE = pxRect(0, 0, 150, 120);
const toW3 = (x, y, h = 0) => { const [X, Z] = PROJ.toWorld(x, y); return [X, h, Z]; };
const box = (x, y, r) => [toW3(x - r, y - r), toW3(x + r, y + r), toW3(x - r, y + r), toW3(x + r, y - r)];
const leadPts = (t) => { const p = ROUTE.at(LEAD(t)); return box(p.xw, p.y, shipSize(t) * 0.6); };
const gate = (t) => {
  const out = [];
  if (t < 2.6) out.push({ id: "spain", pts: [toW3(mx(-9), 36.2), toW3(mx(3.2), 43.6), toW3(mx(-9), 43.6), toW3(mx(3.2), 36.2)] });
  if (t >= 0.2 && t < 12.0) out.push({ id: "lead", pts: leadPts(t) });
  if (t >= 4.56 && t < 5.75) out.push({ id: "tip", pts: box(mx(-67), -56, 2) });
  if (t >= 9.6 && t < 12.0) out.push({ id: "x", pts: box(X_SPOT.x, X_SPOT.y, 3.8) });
  if (t >= 13.8) out.push({ id: "home", pts: [...box(mx(-6), 37, 3), ...box(X_SPOT.x, X_SPOT.y, 3)] });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, fov: FOV, safe: 0.92,
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.COLLAGE_NOGATE) {
  throw new Error(`184-collage-atlas framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan tables
const SND = S.sound;
const ev = [];
ev.push({ t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 15], attack: 1.0, release: 2.0, brightness: SND.bed.brightness, seed: 3 });
// paper room tone: soft rustles as the sheet moves under the camera
[0.05, 3.0, 5.9, 9.0, 11.85].forEach((t, k) => ev.push({ t, type: "paper", dur: 1.4, density: 0.18, gain: SND.room.gain, pitch: 0.7, seed: 11 + k }));
// typewriter ticks: one per typed character (from the same typing plans as the card), a carriage clack per new FIG
CAPTIONS.forEach((c, i) => {
  keyTimes(c).filter((t) => t >= 0).forEach((t, k) => ev.push({ t: +t.toFixed(3), type: "click", gain: SND.key.gain, pitch: 0.85 + 0.3 * (((k * 7 + i * 3) % 11) / 10), seed: 1000 + i * 100 + k }));
  if (i > 0) ev.push({ t: +(c.start - 0.03).toFixed(3), type: "clack", gain: 0.16, pitch: 0.8, seed: 90 + i });
});
// a paper slap per cut-out square (land time from the squares table)
SQUARES.forEach((r, k) => {
  ev.push({ t: r.land, type: "paper", dur: 0.1, density: 0.95, gain: SND.slap.gain, pitch: 1.5, seed: 2000 + k });
  ev.push({ t: r.land, type: "thud", dur: 0.14, gain: 0.16 * (r.group === "home" ? 1.3 : 1), pitch: 2.4, seed: 2100 + k });
});
// tape strips settling
STRIPS.forEach((s, k) => ev.push({ t: +(s.t + 0.2).toFixed(3), type: "paper", dur: 0.22, density: 0.6, gain: 0.26, pitch: 1.2, seed: 2200 + k }));
// a felt-pen squeak per scribble stroke
STROKES.forEach((s, k) => ev.push({ t: s.start, type: "penScratch", dur: Math.max(0.12, s.dur), speed: 1.6, pitch: 1.45, gain: SND.pen.gain, seed: 2300 + k }));
// the low bell at beat 4
ev.push({ t: Bt.captain.t + 0.05, type: "chime", dur: 2.6, notes: 3, pitch: 0.4, gain: SND.bell.gain, seed: 77 });
// the fleet figure: a rising five-note run at the start, then one note fewer at each loss (integer table)
const fleetFigure = (t, n, seed) => SND.fleet.notes.slice(0, n).forEach((nt, j) => ev.push({
  t: +(t + j * SND.fleet.step).toFixed(3), type: "marimba", hz: SND.fleet.hz * Math.pow(2, nt / 12), dur: 0.9, decay: 0.32, gain: SND.fleet.gain, pan: -0.3 + 0.15 * j, seed: seed + j,
}));
fleetFigure(0.35, 5, 300);
FLEET.losses.forEach((l, k) => fleetFigure(l.t, 4 - k, 320 + 10 * k));
// long moves: a soft whoosh across the Pacific, one for the pull-back; home: the last note rings with a soft chime
ev.push({ t: 5.75, type: "whoosh", dir: "in", dur: 1.3, pitch: 0.7, gain: 0.16, seed: 41 });
ev.push({ t: 11.8, type: "whoosh", dir: "out", dur: 1.7, pitch: 0.6, gain: 0.2, seed: 43 });
ev.push({ t: LEAD_KEYS[LEAD_KEYS.length - 1][0], type: "chime", dur: 1.4, notes: 4, pitch: 1.0, gain: 0.14, seed: 51 });
export const SCORE = ev.sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "voyage-plan.js: hand-placed lat/lon waypoints (checked in water against the outline), centripetal Catmull-Rom, arc-length table; lead ship = monotone cubic of t; convoy = lead minus i x gap(s); each loss stops the trailing ship (integer ship-count table); coast distance field (scanline mask + EDT + exact band) baked at load for the engraving.",
  hash: PLAN_HASH,
  routeLength: +ROUTE.length.toFixed(2),
  stations: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, +v.toFixed(2)])),
  fleet: FLEET.table,
  cover: COVER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
  squares: SQUARES.length,
};
