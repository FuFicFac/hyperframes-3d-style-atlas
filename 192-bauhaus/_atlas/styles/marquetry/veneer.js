// styles/marquetry/veneer.js — the marquetry planner. Pure and Node-safe: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera, sound), so picture and sound come from
// the same table.
//
// The picture is a TABLE OF POLYGONS in panel coordinates (metres, x right, y up, origin = picture centre). Each piece
// carries a species (one of five veneer tones), a grain angle, a figure (plain / ripple), a layer (0 = ground piece,
// 1 = laid on top: sun, tree) and its cut order. createPlan() turns the table plus a few timings into closed-form
// functions of t: the veneer fan, the fret-saw path and the lifted hill, the turning grain on the swatch, the drop of
// every piece into the panel and the oil front. Every time in the event list comes from table data (no thresholds on
// trig results), so Node (sound) and Chrome (picture) agree by construction.
import { clamp, lerp, ease, smoothstep } from "../../kit/time.js";

export const SPECIES = ["pale", "honey", "red", "brown", "black"];

// ------------------------------------------------------------------------------------------------ the picture
export const PANEL = { W: 1.6, H: 0.76, border: 0.085, thick: 0.03, veneer: 0.006 };
const HW = PANEL.W / 2, HH = PANEL.H / 2;
export const GROUND_Y = -0.06; // foot of the hills

/** hill A (left, back): a broad gaussian dome */
export const hillA = (x) => GROUND_Y + 0.04 + 0.26 * Math.exp(-(((x + 0.35) / 0.42) ** 2));
/** hill B (right, front): parabolic rise from its foot at xb0 to a crest at xpk, a gentle fall to the right edge */
export const HB = { x0: -0.12, xpk: 0.42, h: 0.19 };
export const hillB = (x) => {
  if (x <= HB.xpk) { const u = (x - HB.x0) / (HB.xpk - HB.x0); return GROUND_Y + HB.h * (1 - (1 - u) ** 2); }
  const u = (x - HB.xpk) / (HW - HB.xpk);
  return GROUND_Y + HB.h * (1 - 0.4 * u * u);
};
/** where B's slope rises above A (bisection; geometry only) */
export const X_CROSS = (() => {
  let a = HB.x0 + 1e-4, b = HB.xpk;
  for (let i = 0; i < 60; i++) { const m = 0.5 * (a + b); if (hillB(m) > hillA(m)) b = m; else a = m; }
  return 0.5 * (a + b);
})();
/** river centre line and width as functions of v = 0 (horizon) .. 1 (bottom edge) */
const riverAt = (v) => {
  const cx = HB.x0 - 0.005 + 0.2 * v + 0.11 * Math.sin(Math.PI * v * 1.15);
  const w = 0.022 + 0.34 * v ** 1.35;
  return { y: GROUND_Y - (GROUND_Y + HH) * v, l: cx - w / 2, r: cx + w / 2 };
};

const N = 48;
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const P = (x, y) => [r5(x), r5(y)];

function buildPieces() {
  const out = [];
  // sky: top edge, down the left side to hill A, along the skyline (A then B), up the right side
  const sky = [P(-HW, HH)];
  for (const x of range(-HW, X_CROSS, N)) sky.push(P(x, hillA(x)));
  for (const x of range(X_CROSS, HW, N).slice(1)) sky.push(P(x, hillB(x)));
  sky.push(P(HW, HH));
  // hill A: its own crest to the crossing, back down B's slope to B's foot, along the ground line
  const hA = [P(-HW, GROUND_Y)];
  for (const x of range(-HW, X_CROSS, N)) hA.push(P(x, hillA(x)));
  for (const x of range(X_CROSS, HB.x0, 24).slice(1)) hA.push(P(x, hillB(x)));
  // hill B: foot to crest to the right edge, down, back along the ground line
  const hB = [];
  for (const x of range(HB.x0, HW, N * 2)) hB.push(P(x, hillB(x)));
  hB.push(P(HW, GROUND_Y));
  // river and the two banks of ground
  const rv = range(0, 1, N).map(riverAt);
  const river = [...rv.map((s) => P(s.l, s.y)), ...rv.slice().reverse().map((s) => P(s.r, s.y))];
  const gL = [P(-HW, GROUND_Y), ...rv.map((s) => P(s.l, s.y)), P(-HW, -HH)];
  const gR = [P(rv[0].r, GROUND_Y), P(HW, GROUND_Y), P(HW, -HH), ...rv.slice().reverse().map((s) => P(s.r, s.y))];
  // sun (on the sky), tree trunk and canopy (on hill B and the sky)
  const sun = range(0, Math.PI * 2, 64).slice(1).map((a) => P(-0.6 + 0.085 * Math.cos(a), 0.255 + 0.085 * Math.sin(a)));
  const tx = 0.53, ty0 = hillB(0.53) - 0.035, ty1 = 0.2;
  const trunk = [P(tx - 0.017, ty0), P(tx + 0.017, ty0), P(tx + 0.012, ty1), P(tx - 0.012, ty1)];
  const canopy = range(0, Math.PI * 2, 96).slice(1).map((a) => {
    const r = 0.1 * (1 + 0.075 * Math.sin(5 * a + 0.6) + 0.035 * Math.sin(9 * a + 1.7));
    return P(tx + 1.12 * r * Math.cos(a), 0.262 + 0.95 * r * Math.sin(a));
  });
  // species / grain / figure / layer / order
  out.push({ id: "sky", species: "pale", grain: 0.0, figure: 0, layer: 0, pts: sky, seed: 3 });
  out.push({ id: "hillA", species: "brown", grain: 0.22, figure: 0, layer: 0, pts: hA, seed: 5 });
  out.push({ id: "hillB", species: "honey", grain: -0.16, figure: 0, layer: 0, pts: hB, seed: 7 });
  out.push({ id: "groundL", species: "honey", grain: 0.05, figure: 0, layer: 0, pts: gL, seed: 11 });
  out.push({ id: "groundR", species: "red", grain: -0.06, figure: 0, layer: 0, pts: gR, seed: 13 });
  out.push({ id: "river", species: "pale", grain: -0.62, figure: 1, layer: 0, pts: river, seed: 17 });
  out.push({ id: "sun", species: "red", grain: 0.5, figure: 0, layer: 1, pts: sun, seed: 19 });
  out.push({ id: "trunk", species: "black", grain: 1.5, figure: 0, layer: 1, pts: trunk, seed: 23 });
  out.push({ id: "canopy", species: "brown", grain: 0.9, figure: 0, layer: 2, pts: canopy, seed: 29 });
  out.forEach((p, i) => { p.order = i; });
  return out;
}
export const PIECES = buildPieces();
export const pieceById = (id) => PIECES.find((p) => p.id === id);

/** bbox of a point list */
export function bbox(pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
/** arc-length table of a closed (or open) polyline */
export function arcTable(pts, closed = true) {
  const P2 = closed ? [...pts, pts[0]] : pts.slice();
  const cum = [0];
  for (let i = 1; i < P2.length; i++) cum.push(cum[i - 1] + Math.hypot(P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]));
  const L = cum[cum.length - 1];
  return {
    pts: P2, cum, length: L,
    at(s) {
      const d = clamp(s, 0, 1) * L;
      let lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
      const seg = cum[hi] - cum[lo] || 1, u = (d - cum[lo]) / seg;
      const a = P2[lo], b = P2[hi];
      return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u)], dir: [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg], i: lo };
    },
  };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan. cfg (all times in s):
 *   fan:   { t0, dur, stagger, angles: [rad per sheet] }            veneer leaves fan out about a rivet
 *   cut:   { piece: "hillB", t0, t1, lift: [t0, t1], strokeHz }       fret saw follows the outline, piece lifts out
 *   grain: { t0, t1, to, pencil: [[t0, t1], [t0, t1]] }               swatch grain turns; pencil marks on both swatches
 *   drop:  { t0, step, dur, order: [ids] }                           pieces fly in and drop into the panel
 *   oil:   { t0, t1, x0, x1, strokes, padIn, padOut }                 the oil front and the cloth pad
 */
export function createPlan(cfg) {
  const F = cfg.fan, C = cfg.cut, G = cfg.grain, D = cfg.drop, O = cfg.oil;
  const cutPiece = pieceById(C.piece);
  // the saw path: start at the hill's foot (first point), round the crest, down the right edge and back along the base
  const cutPath = arcTable(cutPiece.pts, true);
  const dropOrder = D.order.map((id, i) => ({ id, t0: r5(D.t0 + i * D.step), land: r5(D.t0 + i * D.step + D.dur) }));
  const dropOf = Object.fromEntries(dropOrder.map((d) => [d.id, d]));

  const plan = {
    cfg, pieces: PIECES, cutPiece, cutPath, dropOrder,
    /** fan angle of sheet i (0 = stacked, pointing straight away from the rivet) */
    fanAt(t, i) {
      const u = clamp((t - (F.t0 + i * F.stagger)) / F.dur);
      return F.angles[i] * ease.outBack(u) * 0.985 + F.angles[i] * 0.015 * u;
    },
    /** saw progress 0..1 along the outline, blade point (panel coords) and stroke offset (m) */
    sawAt(t) {
      const s = ease.inOutSine(clamp((t - C.t0) / (C.t1 - C.t0)));
      const on = t >= C.t0 - 0.35 && t <= C.t1 + 0.25;
      const a = cutPath.at(s);
      const stroke = on ? 0.012 * Math.sin(Math.PI * 2 * C.strokeHz * t) : 0;
      // the saw comes in from above before it starts and backs out after
      const lift = (1 - smoothstep(C.t0 - 0.45, C.t0 - 0.05, t)) * 0.16 + smoothstep(C.t1 + 0.05, C.t1 + 0.45, t) * 0.16;
      return { s, p: a.p, dir: a.dir, stroke, lift, on };
    },
    /** the cut piece lifting out of its sheet: 0..1, plus height and tilt */
    liftAt(t) {
      const u = ease.inOutCubic(clamp((t - C.lift[0]) / (C.lift[1] - C.lift[0])));
      return { u, h: 0.17 * u, tilt: 0.16 * u, slide: 0.27 * u, cut: t >= C.t1 };
    },
    /** grain angle of the turning swatch and the two pencil progresses */
    grainAt(t) {
      const u = ease.inOutCubic(clamp((t - G.t0) / (G.t1 - G.t0)));
      return {
        angle: lerp(0, G.to, u), ripple: u,
        pencil: G.pencil.map(([a, b]) => ease.inOutSine(clamp((t - a) / (b - a)))),
      };
    },
    /** drop state of a piece: u 0..1 (1 = home), position offset [dx, dy, dz] world, tilt (rad) */
    dropAt(t, id) {
      const d = dropOf[id];
      if (!d) return { u: 1, off: [0, 0, 0], tilt: 0, visible: true };
      const u = clamp((t - d.t0) / (d.land - d.t0));
      const horiz = ease.outCubic(u), fall = ease.inQuad(u);
      const settle = t > d.land ? Math.exp(-(t - d.land) * 30) * Math.sin((t - d.land) * 60) * 0.0025 : 0;
      return {
        u, visible: t >= d.t0,
        off: [D.from[0] * (1 - horiz), D.from[1] * (1 - fall) + settle, D.from[2] * (1 - horiz)],
        tilt: D.tilt * (1 - ease.outCubic(u)),
      };
    },
    /** oil front x (panel coords, oiled where x < front), pad position (panel coords) and pad height */
    oilAt(t) {
      const u = clamp((t - O.t0) / (O.t1 - O.t0));
      const front = lerp(O.x0, O.x1, ease.inOutSine(u));
      const ph = O.strokes * u; // vertical strokes of the pad
      const py = (HH + 0.02) * Math.cos(Math.PI * ph);
      const inU = ease.outCubic(clamp((t - O.padIn) / 0.35)), outU = ease.inCubic(clamp((t - O.padOut) / 0.45));
      return {
        u, front, wet: u > 0 && u < 1 ? 1 : 0,
        pad: { x: front + 0.02, y: py, h: 0.12 * (1 - inU) + 0.16 * outU, dx: 0.35 * outU, visible: t >= O.padIn - 0.01 && t < O.padOut + 0.46 },
      };
    },
  };

  // ---- the event list (sound) — every time from cfg tables
  const ev = [];
  F.angles.forEach((a, i) => ev.push({ kind: "slide", t: r5(Math.max(0.02, F.t0 + i * F.stagger)), i }));
  ev.push({ kind: "rivet", t: r5(F.t0 + 4 * F.stagger + F.dur * 0.5) });
  ev.push({ kind: "sawIn", t: r5(C.t0 - 0.4) });
  const nStroke = Math.floor((C.t1 - C.t0) * C.strokeHz);
  for (let k = 0; k < nStroke; k++) ev.push({ kind: "stroke", t: r5(C.t0 + (k + 0.25) / C.strokeHz), k });
  ev.push({ kind: "free", t: r5(C.lift[0]) });
  ev.push({ kind: "turn", t: r5(G.t0), dur: r5(G.t1 - G.t0) });
  G.pencil.forEach(([a, b], i) => ev.push({ kind: "pencil", t: r5(a), dur: r5(b - a), i }));
  dropOrder.forEach((d, i) => ev.push({ kind: "land", t: d.land, i, id: d.id, layer: pieceById(d.id).layer }));
  ev.push({ kind: "padIn", t: r5(O.padIn) });
  for (let k = 0; k < O.strokes; k++) ev.push({ kind: "wipe", t: r5(O.t0 + ((O.t1 - O.t0) * k) / O.strokes), dur: r5((O.t1 - O.t0) / O.strokes), k });
  ev.push({ kind: "glow", t: r5(O.t1) });
  plan.events = ev.sort((a, b) => a.t - b.t);
  return plan;
}

/** a short fingerprint of the plan (event times + piece vertex sums) — recorded in the demo, checked in Node and page */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  plan.events.forEach((e) => mix(e.t));
  plan.pieces.forEach((p) => p.pts.forEach(([x, y]) => { mix(x); mix(y); }));
  return h.toString(16).padStart(8, "0");
}
