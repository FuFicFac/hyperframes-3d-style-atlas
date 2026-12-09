// scene.config.js — 186-paper-tear: "What the old chart hides" (style "paper-tear"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan is the single source of truth: the invented port (coast field shared by the paper chart and the under-map),
// three seeded tear lines, the strips' fold schedules (tear front, peel, lift-off), the wake times that switch the
// under-map's lines on just behind each tear front, the drawn routes, the node light order, the cut-out squares, the
// caption typing plans, the camera, the framing gates and every sound cue.
// Everything on screen is invented (PORT ELMARA and its quays); no numbers except the FIG tags.
import { STYLE_SPEC as S } from "./_atlas/styles/paper-tear/spec.js";
import * as TP from "./_atlas/styles/paper-tear/tear-plan.js";
import { typePlan, keyTimes } from "./_atlas/kit/choreo.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { smoothstep, clamp } from "./_atlas/kit/time.js";

export const ID = "186-paper-tear";
export const STYLE = "paper-tear";
export const TITLE = "What the old chart hides";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 186, labels word for word)
export const BEATS = [
  { id: "chart", t: 0.0, dur: 3.0, label: "The old chart of a port" },
  { id: "tear", t: 3.0, dur: 3.0, label: "Tear along the harbour" },
  { id: "cables", t: 6.0, dur: 3.0, label: "Under the paper: cables" },
  { id: "quays", t: 9.0, dur: 3.0, label: "Every quay is wired" },
  { id: "hides", t: 12.0, dur: 3.0, label: "What the old chart hides" },
];

// ---------------------------------------------------------------- the sheet, the port, the tear lines
const SH = S.sheet, R = S.tear.R;
export const SHEET = TP.makeSheet({ W: SH.W, H: SH.H, h0: SH.h0 });
const W = SH.W, H = SH.H;
export const COAST = TP.makeCoast({ seed: 186 });
export const FIELD = TP.bakeCoastField(COAST, SH.field);
// line 0 runs along the harbour (below the quay heads), line 1 just inland of the harbour wall, line 2 above the town
export const LINES = [
  TP.tearLine({ y0: 20.5, slope: 0.004, seed: 11 }),
  TP.tearLine({ y0: 37.0, slope: -0.003, seed: 23 }),
  TP.tearLine({ y0: 56.5, slope: 0.002, wander: 1.3, seed: 37 }),
];
export const SAMPLES = TP.sampleLines(LINES, { x0: -6, x1: W + 6, step: 0.05, penLine: 0 });
// bands: 0 = the sea (below line 0), 1 = the harbour and quays, 2 = the town (the island that stays), 3 = the hills
export const BANDS = [
  { id: "sea", lo: -1, hi: 0, strip: 0 },
  { id: "harbour", lo: 0, hi: 1, strip: 1 },
  { id: "town", lo: 1, hi: 2, strip: null },
  { id: "hills", lo: 2, hi: 3, strip: 2 },
];
const linear = (t0, u0, t1, u1, n) => Array.from({ length: n + 1 }, (_, i) => [+(t0 + ((t1 - t0) * i) / n).toFixed(4), +(u0 + ((u1 - u0) * i) / n).toFixed(4)]);
// fold schedules (u = dir * x): strip 0's left end is already lifting at t = 0 and creeps (beat 1), then rips left to
// right at even speed (beat 2); strip 1 rips left to right in beat 3; strip 2 peels right to left in beat 4.
export const STRIPS = TP.stripPlan([
  { id: "sea", band: 0, line: 0, dir: 1, keys: [[-1, 12.4], [0, 13.0], [1.4, 13.8], [2.9, 14.8], [3.18, 17.5], ...linear(3.4, 26, 5.2, 106, 4), [5.42, 114]],
    lift: { dur: 0.8, vec: [26, 14, 46] } },
  { id: "harbour", band: 1, line: 1, dir: 1, keys: [[6.35, -3.5], [6.7, 1.0], ...linear(6.95, 8.5, 8.7, 106, 4), [8.92, 114]],
    lift: { dur: 0.75, vec: [20, 16, 52] } },
  { id: "hills", band: 3, line: 2, dir: -1, keys: [[8.85, -114], [9.2, -108], ...linear(9.45, -101, 11.1, -6, 4), [11.36, 7]],
    lift: { dur: 0.8, vec: [-14, 18, -62] } },
], { W, R });
export const BAND_STRIP = [0, 1, null, 2];
export const OUTSIDE = { t0: 11.6, speed: 40 };
export const WAKE = TP.makeWake({ sheet: SHEET, lines: LINES, strips: STRIPS, bandStrip: BAND_STRIP, outside: OUTSIDE, delay: 0.06 });
const wake = WAKE.wake;

// the felt-pen dashed line along tear 0 (drawn in beat 1, finished ahead of the rip)
export const PEN = TP.monotoneCurve([[0.25, 3.0], [0.45, 6.0], [2.7, 66], [2.95, 69], [4.2, 106]]);

// ---------------------------------------------------------------- the under-map: routes, nodes, labels
const Q = COAST.quays;                        // [{ x, tip, w }]
const QN = Q.map((q) => ({ x: q.x, y: q.tip + 1.25 }));  // quay-head node centres
const LANES = [64.3, 63.5, 62.7, 61.9];       // substation lanes, one per quay (no crossings)
const SUB = { x: 86, y: 63.1, size: 3.4 };
const PUMP = { x: 92, y: 71.0, size: 2.2 };
const TANK = { x: 40, y: 67.6, size: 2.0 };
export const QUAY_LIGHT = Q.map((_, i) => +(9.45 + 0.42 * i).toFixed(2));
const QL_SPEED = 55;
const quayLine = (i) => [[Q[i].x, Q[i].tip + 2.35], [Q[i].x, LANES[i]], [SUB.x - SUB.size / 2, LANES[i]]];
const pathLen = (pts) => pts.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0);
export const SUB_LIGHT = +Math.min(...Q.map((_, i) => QUAY_LIGHT[i] + pathLen(quayLine(i)) / QL_SPEED)).toFixed(2);
const ROUTE_DEFS = [
  // the main cable bundle along the sea bed: wakes behind tear 0 (the light follows the rip)
  { id: "trunkA", family: "trunk", pts: [[-40, 14.6], [14, 14.6], [14, 13.0], [60, 13.0], [60, 15.2], [104, 15.2], [104, 13.6], [150, 13.6]] },
  { id: "trunkB", family: "trunk", pts: [[-40, 15.7], [15.1, 15.7], [15.1, 14.1], [58.9, 14.1], [58.9, 16.3], [105.1, 16.3], [105.1, 14.7], [150, 14.7]] },
  // beat 3: cables drawn along the sea bed, offshore and up to each quay head
  { id: "off1", family: "cable", pts: [[26, 13.0], [26, 5.5], [31, 5.5], [31, -30]], draw: { start: 6.15, speed: 22 } },
  { id: "off2", family: "cable", pts: [[80, 15.2], [80, 2.5], [76, 2.5], [76, -30]], draw: { start: 6.3, speed: 22 } },
  { id: "off3", family: "cable", pts: [[99, 15.2], [99, 7.5], [94, 7.5], [94, -30]], draw: { start: 6.45, speed: 22 } },
  ...Q.map((q, i) => ({ id: "feed" + i, family: "cable", pts: [[q.x, q.x < 58.9 ? 14.1 : 16.3], [q.x, q.tip + 0.15]], draw: { start: +(6.5 + 0.12 * i).toFixed(2), speed: 16 } })),
  // beat 4: from each quay head (as it lights) up under the town to the substation
  ...Q.map((q, i) => ({ id: "quay" + i, family: "quay", pts: quayLine(i), draw: { start: QUAY_LIGHT[i], speed: QL_SPEED } })),
  // the hills (wake behind tear 2) and the outer map (wakes in beat 5); routed so no two lines cross
  { id: "subPump", family: "land", pts: [[SUB.x, SUB.y + SUB.size / 2], [SUB.x, PUMP.y], [PUMP.x - 1.1, PUMP.y]] },
  { id: "pumpN", family: "land", pts: [[PUMP.x, PUMP.y + 1.1], [PUMP.x, 110]] },
  { id: "pumpE", family: "land", pts: [[PUMP.x + 1.1, PUMP.y], [150, PUMP.y]] },
  { id: "subE", family: "land", pts: [[SUB.x + SUB.size / 2, SUB.y], [150, SUB.y]] },
  { id: "west1", family: "land", pts: [[-40, 71], [14, 71], [14, 57.5]] },
  { id: "west2", family: "land", pts: [[-40, 65], [8, 65], [8, 57.5]] },
  { id: "tankN", family: "land", pts: [[30, 110], [30, 82], [40, 82], [40, TANK.y + 1.0]] },
  { id: "wharfE", family: "quay", pts: [[86, 30.6], [150, 30.6]] },
  { id: "off4", family: "cable", pts: [[40, 13.0], [40, 3.5], [52, 3.5], [52, -30]], draw: { start: 6.6, speed: 22 } },
  { id: "outW", family: "land", pts: [[-40, 44], [-6, 44], [-6, 28]] },
  { id: "outW2", family: "land", pts: [[-40, 52], [-12, 52], [-12, 60]] },
  { id: "outS", family: "cable", pts: [[-40, 6], [8, 6], [8, -30]] },
  { id: "outE", family: "land", pts: [[150, 42], [112, 42], [112, 32.6]] },
];
export const ROUTES = TP.routesPlan(ROUTE_DEFS, wake);
const nodeWake = (x, y) => +Math.min(1e5, wake(x, y)).toFixed(4);
export const NODES = [
  ...[[26, 13.55], [80, 15.75], [99, 15.75]].map(([x, y], i) => ({ id: "j" + i, x, y, size: 2.0, wake: nodeWake(x, y), light: nodeWake(x, y) + 0.15 })),
  ...QN.map((p, i) => ({ id: "q" + i, x: p.x, y: p.y, size: 2.2, wake: nodeWake(p.x, p.y), light: QUAY_LIGHT[i] })),
  { id: "sub", x: SUB.x, y: SUB.y, size: SUB.size, wake: nodeWake(SUB.x, SUB.y), light: SUB_LIGHT },
  { id: "pump", x: PUMP.x, y: PUMP.y, size: PUMP.size, wake: nodeWake(PUMP.x, PUMP.y), light: nodeWake(PUMP.x, PUMP.y) + 0.2 },
  { id: "tank", x: TANK.x, y: TANK.y, size: TANK.size, wake: nodeWake(TANK.x, TANK.y), light: nodeWake(TANK.x, TANK.y) + 0.2 },
];
const QUAY_NAMES = ["WEST QUAY", "FISH QUAY", "OLD QUAY", "EAST QUAY"];
export const ULABELS = [
  ...QN.map((p, i) => ({ text: QUAY_NAMES[i], x: p.x + 1.55, y: p.y, on: QUAY_LIGHT[i] + 0.05 })),
  { text: "SUBSTATION", x: SUB.x + SUB.size / 2 + 0.5, y: SUB.y + 1.9, on: SUB_LIGHT + 0.1 },
  { text: "PUMP HOUSE", x: PUMP.x + 1.6, y: PUMP.y + 0.9, on: nodeWake(PUMP.x, PUMP.y) + 0.3 },
  { text: "MAIN CABLE", x: 41.4, y: 11.2, on: nodeWake(41.4, 11.2) + 0.25 },
];

// ---------------------------------------------------------------- the print on the chart
const RIV = COAST.riverLine;
const riverX = (y) => { let best = RIV[0]; for (const p of RIV) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p; return best[0]; };
const townRng = (() => { let s = 1861; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); })();
const TOWN = [];
for (let gy = 39.2; gy < 50.5; gy += 3.4) for (let gx = 5; gx < 104; gx += 4.7) {
  const w = 3.0 + townRng() * 0.7, h = 2.1 + townRng() * 0.5, x = gx + townRng() * 0.6, y = gy + townRng() * 0.5;
  if (townRng() < 0.22) continue;
  if (Math.abs(x - riverX(y)) < 3.6) continue;
  if (x > 22 && x < 52 && y > 50.5) continue;
  const corners = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
  if (!corners.every(([a, b]) => TP.landAt(COAST, a, b) && TP.landAt(COAST, a, b - 1.2))) continue;
  TOWN.push({ x: +x.toFixed(3), y: +y.toFixed(3), w: +w.toFixed(3), h: +h.toFixed(3) });
}
export const PRINT = {
  names: [
    { text: "PORT ELMARA", x: 37, y: 53.0, cap: 2.1, track: 0.55 },
    { text: "THE ROADS", x: 40, y: 7.6, cap: 1.45, track: 0.5, italic: true },
    { text: "HARBOUR", x: 79.5, y: 29.4, cap: 0.85, track: 0.35, italic: true },
    { text: "HIGH DOWNS", x: 24, y: 69.6, cap: 1.2, track: 0.5 },
  ],
  rose: { x: 16, y: 9.6, r: 4.6 },
  town: TOWN,
  hills: [{ x: 9, y: 63.5, r: 3 }, { x: 31, y: 65.5, r: 3.2 }, { x: 59, y: 62.6, r: 2.4 }, { x: 94, y: 71.4, r: 3 }, { x: 101, y: 62.4, r: 2.6 }],
};

// ---------------------------------------------------------------- cut-out squares: "STILL THERE" on the paper island
export const SQUARES = TP.squaresPlan([
  { id: "still", lines: ["STILL THERE"], x: 58, y: 45.2, size: 5.6, start: 12.7, step: 0.11, accent: [2, 7], tilt: 7 },
], { seed: 1862, faces: S.fonts.cutout });

// ---------------------------------------------------------------- the caption card: one line per beat, typed on
const CAP = S.caption;
export const CAPTIONS = BEATS.map((b, i) => {
  const p = typePlan(b.label, i === 0 ? -0.32 : b.t, { cps: CAP.cps, jitter: CAP.jitter, seed: 60 + i, pause: 0.04 });
  return { text: p.text, start: p.start, end: p.end, times: p.times, fig: `FIG. 0${i + 1}` };
});
CAPTIONS.forEach((c, i) => {
  const done = c.times[c.times.length - 1] - BEATS[i].t;
  if (done > 0.7) throw new Error(`186-paper-tear: caption ${i + 1} completes ${done.toFixed(2)} s after its beat`);
  if (c.text.length > 26) throw new Error(`186-paper-tear: label ${i + 1} is longer than 26 characters`);
});

// ---------------------------------------------------------------- camera (25 degrees off top-down; follow the rip)
const FOV = S.camera.fov, TILT = (S.camera.tilt * Math.PI) / 180, EL = Math.PI / 2 - TILT;
const TH = Math.tan((FOV * Math.PI) / 360), TW = TH * (16 / 9);
function camAt(tx, ty, viewW) {
  const D = viewW / (2 * TW), [X, Z] = SHEET.toWorld(tx, ty);
  return { pos: [X, D * Math.sin(EL), Z + D * Math.cos(EL)], target: [X, 0, Z], fov: FOV };
}
/** where frame point (nx, ny) hits the slab, in sheet units */
function hit(cam, nx, ny) {
  const f = [0, -Math.sin(EL), -Math.cos(EL)], u = [0, Math.cos(EL), -Math.sin(EL)];
  const d = [nx * TW, f[1] + u[1] * ny * TH, f[2] + u[2] * ny * TH];
  const lam = -cam.pos[1] / d[1];
  return SHEET.fromWorld(cam.pos[0] + d[0] * lam, cam.pos[2] + d[2] * lam);
}
export const VIEW_KEYS = [[0, 70], [2.8, 72], [3.25, 66], [5.4, 90], [6.15, 92], [7.3, 70], [8.7, 70], [9.6, 96], [11.6, 98], [12.05, 100], [13.7, 130], [15, 131]];
export const TARGET_KEYS = [[0, 31, 25], [2.8, 33, 25], [3.25, 34, 26], [4.7, 59, 29.5], [5.4, 61, 31], [6.15, 55, 31], [7.3, 54, 27.2], [8.7, 56, 27.5], [9.6, 54, 44], [11.6, 52, 46], [12.05, 52, 46], [13.7, 54, 45.5], [15, 54, 45.5]];
const logView = TP.monotoneCurve(VIEW_KEYS.map(([t, v]) => [t, Math.log(v)]));
export const VIEW = (t) => Math.exp(logView(t));
const TX = TP.monotoneCurve(TARGET_KEYS.map(([t, x]) => [t, x])), TY = TP.monotoneCurve(TARGET_KEYS.map(([t, , y]) => [t, y]));
export const targetAt = (t) => [TX(t), TY(t)];
const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) {
  const t = i / 10, [tx, ty] = targetAt(t), c = camAt(tx, ty, VIEW(t));
  CAMERA.push({ t, pos: c.pos.map(r4), target: c.target.map(r4), fov: FOV, ease: "linear" });
}

// ---------------------------------------------------------------- planner fingerprint (Node and the page must agree)
export const PLAN_HASH = TP.fingerprint({
  strips: STRIPS.map((s) => [s.tDone, s.ripStart]),
  wake: ROUTES.map((r) => r.on.reduce((a, b) => a + Math.min(b, 99), 0).toFixed(2)),
  nodes: NODES.map((n) => [n.wake.toFixed(2), n.light.toFixed(2)]),
  sq: SQUARES.map((r) => [r.ch, r.face, r.paper, r.land, +r.x.toFixed(3)]),
  town: TOWN.length, segs: FIELD.segs,
});
export const RUN_HASH = "17506041"; // recorded in Node; the page computes the same plan (or the scene throws)
if (typeof globalThis.window !== "undefined") globalThis.window.__tearHash = PLAN_HASH;
if (RUN_HASH !== "pending" && PLAN_HASH !== RUN_HASH && !globalThis.process?.env?.TEAR_RECORD) {
  throw new Error(`186-paper-tear: plan hash ${PLAN_HASH} != recorded ${RUN_HASH}`);
}

// ---------------------------------------------------------------- framing gates (replay the camera exactly)
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** fraction of the frame that shows the paper sheet's rectangle (beats 1-4) */
const sheetFrac = (t) => {
  const [tx, ty] = targetAt(t), cam = camAt(tx, ty, VIEW(t));
  let inside = 0, n = 0;
  for (let j = 0; j < 18; j++) for (let i = 0; i < 32; i++) {
    const p = hit(cam, -1 + (2 * i + 1) / 32, -1 + (2 * j + 1) / 18);
    n++;
    if (p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H) inside++;
  }
  return inside / n;
};
export const COVER = (() => {
  let minS = 1, atS = 0;
  for (let i = 0; i <= 12 * 30; i++) { const t = i / 30, f = sheetFrac(t); if (f < minS) { minS = f; atS = t; } }
  const corners = CORNERS.map(([a, b]) => hit(camAt(...targetAt(15), VIEW(15)), a, b).map((v) => +v.toFixed(1)));
  return { minSheetFrac: +minS.toFixed(3), at: +atS.toFixed(2), finalCorners: corners, ok: minS >= 0.9 };
})();
if (!COVER.ok && !globalThis.process?.env?.TEAR_NOGATE) throw new Error(`186-paper-tear cover: ${JSON.stringify(COVER)}`);

const CAPR = pxRect(CAP.x - 8, CAP.y - 16, CAP.w + 24, CAP.h + 30);
const BADGE = pxRect(0, 0, 150, 120);
const toW3 = (x, y, h = 0) => { const [X, Z] = SHEET.toWorld(x, y); return [X, h, Z]; };
const box = (x0, y0, x1, y1, h = 0) => [toW3(x0, y0, h), toW3(x1, y1, h), toW3(x0, y1, h), toW3(x1, y0, h)];
const S0 = STRIPS[0], S1 = STRIPS[1];
const gate = (t) => {
  const out = [];
  if (t >= 0.2 && t < 2.4) out.push({ id: "dogear", pts: box(3, 12, 9, 18, R) });
  if (t >= 0.4 && t < 2.6) { const px = PEN(t); out.push({ id: "pen", pts: box(px - 1, LINES[0].smooth(px) + 0.4, px + 0.5, LINES[0].smooth(px) + 1.6) }); }
  if (t >= 3.3 && t < 4.7) { const fx = S0.frontX(t); out.push({ id: "tear0", pts: box(fx - 3, 12, fx + 1, LINES[0].f(fx) + 0.5, 2 * R) }); }
  if (t >= 6.4 && t < 8.5) out.push({ id: "gap", pts: box(40, 9.5, 68, 16) });
  if (t >= 7.27 && t < 8.3) { const fx = S1.frontX(t); out.push({ id: "tear1", pts: box(fx - 3, 24, fx + 1, LINES[1].f(fx) + 0.5, 2 * R) }); }
  if (t >= 9.4 && t < 11.6) QN.forEach((p, i) => { if (t >= QUAY_LIGHT[i]) out.push({ id: "q" + i, pts: box(p.x - 1.2, p.y - 1.2, p.x + 7, p.y + 1.2) }); });
  if (t >= 11.0 && t < 12.0) out.push({ id: "sub", pts: box(SUB.x - 1.8, SUB.y - 1.8, SUB.x + 1.8, SUB.y + 1.8) });
  if (t >= 13.3) out.push({ id: "island", pts: box(12, 38, 96, 55, SH.h0) });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, fov: FOV, safe: 0.94,
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.TEAR_NOGATE) {
  throw new Error(`186-paper-tear framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan tables
const SND = S.sound;
const ev = [];
// paper room tone: a warm low bed and soft rustles
ev.push({ t: 0, type: "pad", dur: DURATION, gain: 0.11, root: 98, chord: [0, 7, 12], attack: 0.8, release: 1.6, brightness: 520, seed: 3 });
[0.05, 2.0, 6.0, 9.2, 12.1].forEach((t, k) => ev.push({ t, type: "paper", dur: 1.2, density: 0.16, gain: SND.room.gain, pitch: 0.7, seed: 11 + k }));
// the electrical hum grows each time more of the under-map opens (one layer per strip, from its rip start)
STRIPS.forEach((s, k) => ev.push({ t: s.ripStart, type: "pad", dur: +(DURATION - s.ripStart).toFixed(3), gain: SND.hum.gain, root: SND.hum.root * (1 + 0.5 * k), chord: [0, 12, 19], attack: 1.4, release: 1.2, brightness: SND.hum.brightness, seed: 20 + k }));
ev.push({ t: STRIPS[0].ripStart + 0.1, type: "buzz", dur: +(DURATION - STRIPS[0].ripStart - 0.1).toFixed(3), hz: 120, flicker: 0, gain: 0.022, seed: 24 });
// beat 1: the lifting corner crackles as it creeps
[0.15, 0.95, 1.75, 2.55].forEach((t, k) => ev.push({ t, type: "paper", dur: 0.16, density: 0.7, gain: 0.12, pitch: 1.3, seed: 30 + k }));
// the rips: a train of dense paper bursts whose pitch falls along the tear (from the strip's fold schedule) + a falling sweep
STRIPS.forEach((s, k) => {
  const t0 = s.ripStart, t1 = s.tDone, n = Math.max(2, Math.round((t1 - t0) / SND.rip.every));
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n, u = i / n;
    ev.push({ t: +t.toFixed(3), type: "paper", dur: 0.11, density: 0.92, gain: SND.rip.gain * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, u * 1.3))), pitch: +(SND.rip.hi + (SND.rip.lo - SND.rip.hi) * u).toFixed(3), seed: 100 + k * 100 + i });
  }
  ev.push({ t: t0, type: "whoosh", dir: "out", dur: +(t1 - t0 + 0.2).toFixed(3), pitch: 0.55, gain: 0.22, seed: 50 + k });
  ev.push({ t: t0, type: "thud", dur: 0.2, gain: 0.18, pitch: 1.6, seed: 55 + k });
  ev.push({ t: t1, type: "whoosh", dir: "out", dur: 0.8, pitch: 0.9, gain: 0.16, seed: 60 + k });
});
// the felt pen: two strokes (the dashed line in beat 1, its tail ahead of the rip)
ev.push({ t: 0.3, type: "penScratch", dur: 2.6, speed: 2.4, pitch: 1.4, gain: SND.pen.gain, seed: 70 });
ev.push({ t: 2.95, type: "penScratch", dur: 1.3, speed: 2.4, pitch: 1.4, gain: SND.pen.gain * 0.6, seed: 71 });
// drawn routes: a soft tick as each starts; node boxes: a blip as each lights (quays rise in order)
ROUTE_DEFS.filter((d) => d.draw && d.draw.start < 9).forEach((d, k) => ev.push({ t: d.draw.start, type: "tick", gain: 0.12, pitch: 0.9 + 0.08 * k, seed: 400 + k }));
NODES.forEach((n, k) => {
  if (n.light > DURATION || n.light < 0) return;
  const q = n.id.startsWith("q") ? +n.id.slice(1) : -1;
  ev.push({ t: +n.light.toFixed(3), type: "blip", notes: [0, 7], dur: 0.07, gain: SND.node.gain * (q >= 0 ? 1.2 : 0.7), pitch: q >= 0 ? 1 + 0.12 * q : n.id === "sub" ? 1.6 : 0.8, seed: 500 + k });
});
// beat 5: the pull-back, then a paper slap + light thud per cut-out square, a soft chime when the phrase is down
ev.push({ t: 11.95, type: "whoosh", dir: "out", dur: 1.7, pitch: 0.6, gain: 0.18, seed: 43 });
SQUARES.forEach((r, k) => {
  ev.push({ t: r.land, type: "paper", dur: 0.1, density: 0.95, gain: SND.slap.gain, pitch: 1.5, seed: 2000 + k });
  ev.push({ t: r.land, type: "thud", dur: 0.14, gain: 0.3, pitch: 2.4, seed: 2100 + k });
});
ev.push({ t: +(SQUARES[SQUARES.length - 1].land + 0.25).toFixed(3), type: "chime", dur: 1.6, notes: 4, pitch: 0.8, gain: 0.12, seed: 51 });
// typewriter ticks: one per typed character, a carriage clack per new FIG
CAPTIONS.forEach((c, i) => {
  keyTimes(c).filter((t) => t >= 0).forEach((t, k) => ev.push({ t: +t.toFixed(3), type: "click", gain: SND.key.gain, pitch: 0.85 + 0.3 * (((k * 7 + i * 3) % 11) / 10), seed: 1000 + i * 100 + k }));
  if (i > 0) ev.push({ t: +(c.start - 0.03).toFixed(3), type: "clack", gain: 0.16, pitch: 0.8, seed: 90 + i });
});
export const SCORE = ev.sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "tear-plan.js: invented port (seeded coast) -> one coast distance field for chart and under-map; three seeded tear lines; per strip a monotone-cubic fold schedule (even speed while ripping), closed-form cylinder peel in the vertex shader, lift-off after tDone; under-map lines switch on at max(wake, draw) per vertex, wake = when the fold has passed + 0.06 s.",
  hash: PLAN_HASH,
  strips: STRIPS.map((s) => ({ id: s.id, ripStart: s.ripStart, tDone: s.tDone })),
  quayLight: QUAY_LIGHT, subLight: SUB_LIGHT,
  cover: COVER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
  town: TOWN.length, routes: ROUTES.length, squares: SQUARES.length, fieldSegs: FIELD.segs,
};
