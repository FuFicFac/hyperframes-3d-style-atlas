// scene.config.js — 187-cutout-compare: "Cut it out, slide it over" (style "cutout-compare"). Plain data + the style's
// pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan is the single source of truth: the Greenland piece (taken from the outline by a lat/lon box), the cut table
// (arc length round the coast, blade closings), the slide (centre path on the sphere, lift), the 14 resting slots, the
// cut-out squares, the scribbles, the caption typing plans, the camera, the framing gates and every sound cue.
// Facts on screen (and only these): on this kind of map Greenland looks about as big as Africa; Africa has about 14 times
// the area of Greenland ("14x" and the two place names are the only things printed); the map stretches land more the
// further it is from the equator (shown, not printed).
import { STYLE_SPEC as S } from "./_atlas/styles/cutout-compare/spec.js";
import * as V from "./_atlas/styles/cutout-compare/compare-plan.js";
import { typePlan, keyTimes } from "./_atlas/kit/choreo.js";
import { framingReport, pxRect } from "./_atlas/kit/framing.js";
import { smoothstep, clamp } from "./_atlas/kit/time.js";

export const ID = "187-cutout-compare";
export const STYLE = "cutout-compare";
export const TITLE = "Cut it out, slide it over";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 187, labels word for word)
export const BEATS = [
  { id: "equal", t: 0.0, dur: 3.0, label: "On this map they look equal" },
  { id: "cut", t: 3.0, dur: 3.0, label: "Cut Greenland out" },
  { id: "slide", t: 6.0, dur: 3.0, label: "Slide it to the equator" },
  { id: "small", t: 9.0, dur: 3.0, label: "It was never that big" },
  { id: "count", t: 12.0, dur: 3.0, label: "Africa: fourteen Greenlands" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));

// ---------------------------------------------------------------- the sheet, the piece, Africa
export const PROJ = V.makeProjection(S.sheet.proj);
const W = PROJ.W;
const mx = (lon) => PROJ.x(lon);
const my = (lat) => PROJ.y(lat);
export const OUTLINE = V.smoothOutline(S.sheet.smooth);
export const PICK = V.pickPiece(OUTLINE, S.piece.box);
export const PIECE = V.makePiece(PICK.ring, PROJ);
const AF = OUTLINE.land.find((p) => p.name === "Africa");
export const AFRICA = AF.pts.map(([lon, y]) => [mx(lon), y]);
const AFRICA_KM2 = V.sphereArea(AF.pts.map(([lon, y]) => V.unitVec(lon, V.mercLat(y))));
export const AFRICA_BOX = V.polyBox(AFRICA);

// ---------------------------------------------------------------- the cut (beat 2)
export const CUT = V.cutPlan(PIECE.ring, { t0: 3.34, t1: 5.5, snips: 11, start: [186, 108] });
const SC = S.scissors;
// the scissors drop onto the sheet beside Greenland in beat 1 (open, waiting), move to the coast at the start of beat 2,
// cut round it, then fly off
export const SC_REST = { x: 211, y: 100, dir: Math.PI + 0.3, open: 0.85, h: 0.3, k: 1.35 };
export const SC_DROP = [1.2, 1.42];
const SC_MOVE = [3.0, 3.34], SC_OUT = [5.5, 5.92];
const lerp = (a, b, u) => a + (b - a) * u;
const lerpAngle = (a, b, u) => a + (((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * u;
const smoother5 = (u) => { const v = clamp(u, 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
/** scissors state at t: pivot (map), direction, opening (0 closed .. 1 open), height, scale */
export function scissorsAt(t) {
  if (t < SC_DROP[0] || t > SC_OUT[1]) return { visible: false };
  const back = SC.pivot * SC.length;
  if (t < SC_MOVE[0]) {
    const u = clamp((t - SC_DROP[0]) / (SC_DROP[1] - SC_DROP[0]), 0, 1), v = t - SC_DROP[1];
    const bounce = v > 0 ? 1.2 * Math.exp(-v / 0.06) * Math.abs(Math.sin(v * 30)) : 0;
    return { visible: true, x: SC_REST.x, y: SC_REST.y, dir: SC_REST.dir + 0.3 * (1 - u), open: SC_REST.open, h: SC_REST.h + 16 * (1 - u * u) + bounce, k: SC_REST.k * (1 + 0.25 * (1 - u)) };
  }
  const s = CUT.progress(Math.max(t, CUT.t0)), p = CUT.at(s), hd = CUT.heading(s, 9);
  let x = p[0] - hd[0] * back, y = p[1] - hd[1] * back, dir = Math.atan2(hd[1], hd[0]), h = SC.lift, k = 1, open = CUT.opening(t);
  if (t < SC_MOVE[1]) {
    const u = smoother5((t - SC_MOVE[0]) / (SC_MOVE[1] - SC_MOVE[0]));
    x = lerp(SC_REST.x, x, u); y = lerp(SC_REST.y, y, u); dir = lerpAngle(SC_REST.dir, dir, u);
    h = lerp(SC_REST.h, SC.lift, u) + 3 * Math.sin(Math.PI * u); open = lerp(SC_REST.open, 1, u); k = lerp(SC_REST.k, 1, u);
  }
  const b = smoothstep(SC_OUT[0], SC_OUT[1], t);
  x += hd[0] * 70 * b * b; y += hd[1] * 70 * b * b; h += 16 * b * b; k *= 1 + 0.15 * b;
  return { visible: true, x, y, dir, open, h, k };
}
export const tealAt = (t) => smoothstep(5.35, 5.95, t);

// ---------------------------------------------------------------- the 14 resting slots (offline packing, fixed data)
// Found once by a seeded annealing search (true shape at each centre; minimise spill past Africa's coast and copy-on-copy
// overlap with a one-cell gap; centres kept inside Africa). Slot 1 is where the slid piece comes to rest.
export const SLOTS = [
  { lon: 24.04, lat: 7.67, spin: -0.21 }, { lon: 35.16, lat: 14.33, spin: 0.019 }, { lon: 34.15, lat: -1.91, spin: -1.24 },
  { lon: 49.0, lat: 9.5, spin: 2.067 }, { lon: 9.12, lat: 26.17, spin: -0.989 }, { lon: 12.15, lat: 6.26, spin: -0.443 },
  { lon: 23.87, lat: -15.64, spin: -0.481 }, { lon: 22.94, lat: 23.59, spin: -0.786 }, { lon: 37.83, lat: -14.29, spin: 2.654 },
  { lon: 14.15, lat: -10.5, spin: 0.06 }, { lon: -2.89, lat: 30.09, spin: 2.285 }, { lon: -10.63, lat: 14.88, spin: -2.524 },
  { lon: 2.04, lat: 10.43, spin: -0.362 }, { lon: 27.02, lat: -28.32, spin: 1.882 },
];

// ---------------------------------------------------------------- the slide (beats 3-4)
export const SLIDE = V.slidePlan(PIECE, PROJ, {
  to: [SLOTS[0].lon, SLOTS[0].lat], spin: SLOTS[0].spin, bulge: -8,
  base: 0.02 - S.piece.thick, lift: S.piece.lift, rest: S.piece.rest, bounce: 0.5,
  tLift: [6.0, 6.45], tSlide: [6.22, 8.95], tSettle: [8.9, 9.22],
});
/** the piece at t: rotation, re-projected ring, underside height, teal */
export function pieceAt(t) {
  const st = SLIDE.at(t);
  const pl = V.placePiece(PIECE, PROJ, st.c, st.spin);
  return { visible: t >= Bt.cut.t, R: pl.R, ring: pl.ring, h: st.h, teal: tealAt(t), u: st.u, centre: pl.centre, area: pl.area };
}
export const SETTLE_T = 9.22;

// ---------------------------------------------------------------- the copies (beat 5): 13 more land, reading order
const order = SLOTS.slice(1).map((s, i) => ({ s, i, y: my(s.lat), x: mx(s.lon) }))
  .sort((a, b) => (Math.abs(a.y - b.y) > 9 ? b.y - a.y : a.x - b.x));
export const COPY_SLOTS = order.map((o) => o.s);
export const COPY_LAND = order.map((_, k) => +(12.2 + k * 0.135).toFixed(3));
export const COPIES = V.copiesPlan(PIECE, PROJ, COPY_SLOTS, { land: COPY_LAND });
export const ALL14 = V.copiesPlan(PIECE, PROJ, SLOTS, { target: AFRICA });

// ---------------------------------------------------------------- camera (one big sheet; 17 degree tilt)
const FOV = S.camera.fov, TILT = (S.camera.tilt * Math.PI) / 180, EL = Math.PI / 2 - TILT;
const TH = Math.tan((FOV * Math.PI) / 360), TW = TH * (16 / 9);
function camAt(tx, ty, viewW) {
  const Dd = viewW / (2 * TW), [X, Z] = PROJ.toWorld(tx, ty);
  return { pos: [X, Dd * Math.sin(EL), Z + Dd * Math.cos(EL)], target: [X, 0, Z], fov: FOV };
}
/** where frame point (nx, ny) hits the sheet, in map units */
function hit(cam, nx, ny) {
  const f = [0, -Math.sin(EL), -Math.cos(EL)], u = [0, Math.cos(EL), -Math.sin(EL)];
  const d = [nx * TW, f[1] + u[1] * ny * TH, f[2] + u[2] * ny * TH];
  const lam = -cam.pos[1] / d[1];
  return PROJ.fromWorld(cam.pos[0] + d[0] * lam, cam.pos[2] + d[2] * lam);
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// the camera holds still during the wide and the cut (bytes), pans at a constant width during the slide (no zoom)
const VIEW_KEYS = [[0, 380], [2.6, 380], [3.7, 205], [6.2, 205], [9.25, 205], [10.3, 152], [10.6, 150], [13.2, 382], [15, 382]];
const logView = V.monotoneCurve(VIEW_KEYS.map(([t, v]) => [t, Math.log(v)]));
export const VIEW = (t) => Math.exp(logView(t));
const WIDE = [W / 2, 58];
const GREEN_SHOT = [132, 116];
const SLIDE_SHOT = [205, 16];
const PUSH_SHOT = [207, 12];
const sm = (a, b, t) => smoothstep(a, b, t);
const smoother = (u) => { const v = clamp(u, 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
const mix2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
export function targetAt(t) {
  let p = WIDE;
  p = mix2(p, GREEN_SHOT, sm(2.6, 3.7, t));
  p = mix2(p, SLIDE_SHOT, smoother((t - 6.22) / 3.05));
  p = mix2(p, PUSH_SHOT, sm(9.25, 10.3, t));
  p = mix2(p, WIDE, smoother((t - 10.6) / 2.6));
  return p;
}
const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) {
  const t = i / 10, [tx, ty] = targetAt(t), c = camAt(tx, ty, VIEW(t));
  CAMERA.push({ t, pos: c.pos.map(r4), target: c.target.map(r4), fov: FOV, ease: "linear" });
}

// ---------------------------------------------------------------- collage pieces
export const STRIPS = [
  { text: "GREENLAND", x: mx(10), y: my(81.6), h: 8.2, rot: -3, t: 0.62, anchor: "left" },
  { text: "AFRICA", x: mx(61), y: my(-4), h: 8.2, rot: -3, t: 1.62, anchor: "left" },
];
/** strips are sized for the wide and scale (less than) with the frame, so close-ups do not blow them up */
export const stripGrow = (i, t) => Math.pow(VIEW(t) / 382, 0.62);
export const SQUARES = V.squaresPlan([
  { id: "14x", lines: ["14×"], x: mx(80), y: my(-24), size: 15.5, start: 14.0, step: 0.14, accent: [1], tilt: 8, faces: [0, 2, 7], papers: [null, null, "black"] },
], { seed: 1871, faces: S.fonts.cutout });

// felt pen: circles round Greenland and Africa (beat 1), an arrow and a "?" beside the hole (beat 4)
const gc = [(PIECE.box.x0 + PIECE.box.x1) / 2, (PIECE.box.y0 + PIECE.box.y1) / 2];
const ac = [(AFRICA_BOX.x0 + AFRICA_BOX.x1) / 2, (AFRICA_BOX.y0 + AFRICA_BOX.y1) / 2];
const arrowPts = [[206, 31], [195, 40], [182, 49], [169, 57], [160.5, 65.5]];
const tipA = arrowPts[arrowPts.length - 1];
const QM = [176.5, 62.5], qs = 8.2;
const qHook = [[-0.45, 0.55], [-0.38, 0.86], [-0.08, 1.02], [0.3, 0.96], [0.5, 0.72], [0.42, 0.46], [0.14, 0.3], [0.02, 0.1], [0.0, -0.18]]
  .map(([x, y]) => [QM[0] + x * qs, QM[1] + y * qs]);
export const STROKES = V.scribbleStrokes([
  { id: "circleG", pts: V.handCircle(gc[0] + 0.5, gc[1], 38, 51, { seed: 5, tilt: -0.1 }), start: 0.22, dur: 0.66, width: 0.72, wobble: 0.35 },
  { id: "circleA", pts: V.handCircle(ac[0] + 0.5, ac[1] + 0.5, 43, 46, { seed: 8, tilt: 0.12 }), start: 1.0, dur: 0.66, width: 0.72, wobble: 0.35 },
  { id: "arrow", pts: arrowPts, start: 10.95, dur: 0.5, width: 0.62, wobble: 0.3 },
  { id: "head1", pts: [tipA, [tipA[0] + 5.0, tipA[1] - 1.2]], start: 11.43, dur: 0.1, width: 0.62, wobble: 0.05, smooth: false },
  { id: "head2", pts: [tipA, [tipA[0] + 0.6, tipA[1] - 5.0]], start: 11.52, dur: 0.1, width: 0.62, wobble: 0.05, smooth: false },
  { id: "qhook", pts: qHook, start: 11.6, dur: 0.34, width: 0.66, wobble: 0.08 },
  { id: "qdot", pts: [[QM[0], QM[1] - 0.48 * qs], [QM[0] + 0.12, QM[1] - 0.6 * qs]], start: 11.97, dur: 0.06, width: 1.0, wobble: 0.0, smooth: false },
], { seed: 187 });

// the compass rose (no names are engraved: the strips carry the only two place names)
export const NAMES = [];
export const ROSE = { x: mx(-150), y: my(33), r: 9 };

// ---------------------------------------------------------------- the caption card: one line per beat, typed on
const CAP = S.caption;
export const CAPTIONS = BEATS.map((b, i) => {
  const p = typePlan(b.label, i === 0 ? -0.36 : b.t, { cps: CAP.cps, jitter: CAP.jitter, seed: 70 + i, pause: 0.04 });
  return { text: p.text, start: p.start, end: p.end, times: p.times, fig: `FIG. 0${i + 1}` };
});
CAPTIONS.forEach((c, i) => {
  const done = c.times[c.times.length - 1] - BEATS[i].t;
  if (done > 0.7) throw new Error(`187-cutout-compare: caption ${i + 1} completes ${done.toFixed(2)} s after its beat`);
  if (BEATS[i].label.length > 27) throw new Error(`187-cutout-compare: label ${i + 1} is ${BEATS[i].label.length} characters`);
});

// ---------------------------------------------------------------- checks the storyboard asks for
const startArea = SLIDE.startArea, endArea = SLIDE.endArea;
export const CHECKS = {
  pieceName: PICK.name, rawVertices: PICK.raw, drawnVertices: PICK.ring.length,
  centre: PIECE.c0.map((v) => +v.toFixed(2)),
  areaKm2: { greenland: Math.round(PIECE.areaKm2 / 1e3) * 1e3, africa: Math.round(AFRICA_KM2 / 1e3) * 1e3, ratio: +(AFRICA_KM2 / PIECE.areaKm2).toFixed(2) },
  sheetArea: { start: +startArea.toFixed(1), end: +endArea.toFixed(1), ratio: +(startArea / endArea).toFixed(2), africa: +Math.abs(V.polyArea(AFRICA)).toFixed(1), africaOverEnd: +(Math.abs(V.polyArea(AFRICA)) / endArea).toFixed(2) },
  copies: { n: SLOTS.length, sumOverAfrica: +(ALL14.stats.sumArea / ALL14.stats.targetArea).toFixed(3), insideShare: +ALL14.stats.insideShare.toFixed(3), overlapShare: +ALL14.stats.overlapShare.toFixed(3), africaCovered: +ALL14.stats.targetCovered.toFixed(3) },
};
if (CHECKS.sheetArea.ratio < 10) throw new Error(`187-cutout-compare: start/end area ratio ${CHECKS.sheetArea.ratio} < 10`);
if (CHECKS.sheetArea.africaOverEnd < 10) throw new Error(`187-cutout-compare: resting piece not far smaller than Africa`);

// ---------------------------------------------------------------- planner fingerprint (Node and the page must agree)
export const PLAN_HASH = V.fingerprint({
  cut: +CUT.length.toFixed(3), snips: CUT.snipTimes, ratio: CHECKS.sheetArea.ratio, land: COPY_LAND,
  areas: COPIES.items.map((c) => +c.area.toFixed(2)), sq: SQUARES.map((r) => [r.ch, r.face, r.paper, r.land, +r.x.toFixed(3), +r.y.toFixed(3)]),
});
export const RUN_HASH = "631f9ee4"; // recorded in Node; the page computes the same plan (or the scene throws)
if (typeof globalThis.window !== "undefined") globalThis.window.__cutoutHash = PLAN_HASH;
if (RUN_HASH !== "pending" && PLAN_HASH !== RUN_HASH && !globalThis.process?.env?.CUTOUT_RECORD) {
  throw new Error(`187-cutout-compare: plan hash ${PLAN_HASH} != recorded ${RUN_HASH}`);
}

// ---------------------------------------------------------------- framing gates (replay the camera exactly)
// (1) every frame corner lands on the paper (the neatline plus a few units of the blank margin); in the two wides the
// sheet covers at least 95 % of the frame; (2) each beat's subject stays inside the frame, clear of the card and badge.
const M = S.sheet.margin;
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
  const [tx, ty] = targetAt(t), cam = camAt(tx, ty, VIEW(t));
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
    const t = i / 30, wide = t < 2.9 || t > 12.4;
    if (!wide) { const o = coverAt(t); if (o > worst) { worst = o; at = t; } }
    const f = sheetFrac(t); if (f < minSheet) { minSheet = f; atS = t; }
  }
  return { worstOverMap: +worst.toFixed(3), at: +at.toFixed(3), minSheetFrac: +minSheet.toFixed(3), atS: +atS.toFixed(3), ok: worst <= M - 3 && minSheet >= 0.96 };
})();
if (!COVER.ok && !globalThis.process?.env?.CUTOUT_NOGATE) throw new Error(`187-cutout-compare cover: ${JSON.stringify(COVER)}`);

const CAPR = pxRect(CAP.x - 8, CAP.y - 18, CAP.w + 26, CAP.h + 30);
const BADGE = pxRect(0, 0, 150, 120);
const toW3 = (x, y, h = 0) => { const [X, Z] = PROJ.toWorld(x, y); return [X, h, Z]; };
const boxPts = (b, pad = 0, h = 0) => [toW3(b.x0 - pad, b.y0 - pad, h), toW3(b.x1 + pad, b.y1 + pad, h), toW3(b.x0 - pad, b.y1 + pad, h), toW3(b.x1 + pad, b.y0 - pad, h)];
const W3 = (pts, h = 0) => pts.map(([x, y]) => toW3(x, y, h));
const sub = (ring, k = 4) => ring.filter((_, i) => i % k === 0);
/** a ring as two regions (north and south of its middle): their screen boxes are much tighter than the whole ring's */
const halves = (id, ring, h = 0, win = null) => {
  const b = V.polyBox(ring), ym = (b.y0 + b.y1) / 2, r = sub(ring);
  const mk = (sfx, pts) => ({ id: id + sfx, pts: W3(pts, h), ...(win ? { window: win } : {}) });
  return [mk("N", r.filter((p) => p[1] >= ym)), mk("S", r.filter((p) => p[1] < ym))];
};
const WIDEWIN = { x0: -0.975, x1: 0.975, y0: -0.975, y1: 0.975 };
const gate = (t) => {
  const out = [];
  if (t < 2.6) out.push(...halves("greenland", PIECE.ring, 0, WIDEWIN), ...halves("africa", AFRICA, 0, WIDEWIN));
  if (t >= 1.45 && t < 3.0) out.push({ id: "scissorsRest", pts: boxPts({ x0: SC_REST.x - 30, x1: SC_REST.x + 30, y0: SC_REST.y - 14, y1: SC_REST.y + 16 }), window: WIDEWIN });
  if (t >= 3.7 && t < 5.5) {
    const s = scissorsAt(t);
    if (s.visible) out.push({ id: "scissors", pts: boxPts({ x0: s.x - 4, x1: s.x + 4, y0: s.y - 4, y1: s.y + 4 }, 0, s.h) });
    out.push(...halves("greenland", PIECE.ring));
  }
  if (t >= 6.0 && t < 12.0) { const p = pieceAt(t); out.push(...halves("piece", p.ring, p.h + S.piece.thick)); }
  if (t >= 11.75 && t < 12.3) out.push({ id: "qmark", pts: boxPts({ x0: QM[0] - 4, x1: QM[0] + 5, y0: QM[1] - 6, y1: QM[1] + 9 }) });
  if (t >= 13.3) out.push(...halves("africa", AFRICA, 0, WIDEWIN), ...halves("hole", PIECE.ring, 0, WIDEWIN));
  if (t >= 14.1) out.push({ id: "squares", pts: boxPts({ x0: SQUARES[0].x - 9, x1: SQUARES[SQUARES.length - 1].x + 9, y0: SQUARES[0].y - 9, y1: SQUARES[0].y + 9 }), window: WIDEWIN });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, fov: FOV, safe: 0.93,
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !globalThis.process?.env?.CUTOUT_NOGATE) {
  throw new Error(`187-cutout-compare framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan tables
const SND = S.sound;
const ev = [];
ev.push({ t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 15], attack: 1.0, release: 2.0, brightness: SND.bed.brightness, seed: 3 });
// paper room tone: soft rustles as the sheet moves under the camera
[0.05, 2.6, 6.2, 9.25, 10.8].forEach((t, k) => ev.push({ t, type: "paper", dur: 1.4, density: 0.18, gain: SND.room.gain, pitch: 0.7, seed: 11 + k }));
// typewriter ticks: one per typed character (from the same typing plans as the card), a carriage clack per new FIG
CAPTIONS.forEach((c, i) => {
  keyTimes(c).filter((t) => t >= 0).forEach((t, k) => ev.push({ t: +t.toFixed(3), type: "click", gain: SND.key.gain, pitch: 0.85 + 0.3 * (((k * 7 + i * 3) % 11) / 10), seed: 1000 + i * 100 + k }));
  if (i > 0) ev.push({ t: +(c.start - 0.03).toFixed(3), type: "clack", gain: 0.16, pitch: 0.8, seed: 90 + i });
});
// a felt-pen squeak per scribble stroke; tape strips settling
STROKES.forEach((s, k) => ev.push({ t: s.start, type: "penScratch", dur: Math.max(0.12, s.dur), speed: 1.6, pitch: 1.45, gain: SND.pen.gain, seed: 2300 + k }));
STRIPS.forEach((s, k) => ev.push({ t: +(s.t + 0.2).toFixed(3), type: "paper", dur: 0.22, density: 0.6, gain: 0.26, pitch: 1.2, seed: 2200 + k }));
// the scissors: a paper drop as they land, one snip per blade closing (from the cut table), a whoosh as they leave
ev.push({ t: SC_DROP[1], type: "paper", dur: 0.12, density: 0.85, gain: 0.46, pitch: 1.3, seed: 2400 });
ev.push({ t: SC_DROP[1], type: "clack", gain: 0.2, pitch: 1.2, seed: 2401 });
ev.push({ t: 3.02, type: "paper", dur: 0.3, density: 0.4, gain: 0.18, pitch: 1.1, seed: 2402 });
CUT.snipTimes.forEach((t, k) => {
  ev.push({ t, type: "clack", gain: SND.snip.gain, pitch: 1.9 + 0.05 * (k % 3), seed: 2500 + k });
  ev.push({ t: +(t + 0.004).toFixed(3), type: "paper", dur: 0.06, density: 0.95, gain: SND.snip.gain * 0.8, pitch: 2.2, seed: 2600 + k });
});
ev.push({ t: SC_OUT[0], type: "whoosh", dir: "out", dur: 0.5, pitch: 1.2, gain: 0.12, seed: 2700 });
// the piece turns teal (a soft two-note marimba), lifts (paper), slides with a falling pitch as it shrinks, lands (tap 1)
ev.push({ t: 5.55, type: "marimba", hz: SND.tap.hz * 0.5, notes: [0, 7], step: 0.09, dur: 0.8, decay: 0.3, gain: 0.16, seed: 2800 });
ev.push({ t: 6.02, type: "paper", dur: 0.4, density: 0.5, gain: 0.26, pitch: 1.1, fold: true, seed: 2810 });
ev.push({ t: 6.2, type: "whoosh", dir: "in", dur: 2.7, pitch: 0.75, gain: 0.1, seed: 2820 });
for (let k = 0; k < 7; k++) ev.push({ t: +(6.3 + k * 0.4).toFixed(3), type: "paper", dur: 0.55, density: 0.42, gain: SND.slide.gain, pitch: 1.5 - k * 0.14, seed: 2830 + k });
const TAPS = [SETTLE_T, ...COPY_LAND];
const tapHz = (k) => SND.tap.hz * Math.pow(2, (SND.tap.scale[k % 5] + 12 * Math.floor(k / 5)) / 12) * 0.5;
TAPS.forEach((t, k) => {
  ev.push({ t: +t.toFixed(3), type: "marimba", hz: tapHz(k), dur: 0.7, decay: 0.22, gain: SND.tap.gain, pan: -0.3 + 0.6 * (k / 13), seed: 2900 + k });
  ev.push({ t: +t.toFixed(3), type: "paper", dur: 0.08, density: 0.9, gain: 0.22, pitch: 1.6, seed: 3000 + k });
});
ev.push({ t: SETTLE_T, type: "thud", dur: 0.2, gain: 0.2, pitch: 1.6, seed: 3100 });
// the pull-back, the cut-out squares, a closing chime
ev.push({ t: 10.8, type: "whoosh", dir: "out", dur: 2.2, pitch: 0.6, gain: 0.16, seed: 3200 });
SQUARES.forEach((r, k) => {
  ev.push({ t: r.land, type: "paper", dur: 0.1, density: 0.95, gain: SND.slap.gain * 1.25, pitch: 1.5, seed: 3300 + k });
  ev.push({ t: r.land, type: "thud", dur: 0.16, gain: 0.3, pitch: 2.2, seed: 3400 + k });
});
ev.push({ t: 14.45, type: "chime", dur: 1.4, notes: 3, pitch: 0.8, gain: 0.13, seed: 3500 });
export const SCORE = ev.sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "compare-plan.js: Mercator forward/inverse; the outline smoothed in map space; Greenland picked by a lat/lon box (largest ring); the slide carries the TRUE shape (unit vectors) to each new centre with a sphere rotation (frame at the old centre -> frame at the new one, north kept up, plus a spin) and projects it again; the piece's top face maps every fragment back through the inverse rotation, so its engraving and outline are exact; 14 slots from an offline seeded packing search, fixed as data.",
  hash: PLAN_HASH,
  checks: CHECKS,
  cut: { length: +CUT.length.toFixed(1), snips: CUT.snipTimes },
  cover: COVER,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
};
