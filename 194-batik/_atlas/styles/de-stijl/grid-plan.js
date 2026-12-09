// styles/de-stijl/grid-plan.js — the seeded split of the square, the bar order and every time-based query.
// Node-safe: plain data in, plain data out, imports only kit/time.js (no THREE, no window). Used by style.js for the
// picture and by the demo's scene.config.js for the SCORE, so a bar's slide tone, its stop click, the tick flashes and
// the three colour notes all come from the same table as the picture.
//
// The composition is NOT a copy of any painting: it is a seeded recursive (guillotine) split of the unit square.
//  * Each split cuts one rectangle in two with a bar across it. Positions avoid the middle (no halves) and every bar
//    must touch the slab edge at one end at least (it slides in from there). Bars end on the bar they meet (T joints).
//  * Rejected: sliver cells (min side), long thin cells (aspect), two cells of nearly the same area, T joints closer
//    than `minJoint` on any bar (no false crossings), more or fewer cells than asked.
//  * Bars are placed longest first among those whose end-bars are already in place (a topological order), each sliding
//    in from its slab-edge end at an even speed and stopping dead against the bar it meets. A few chosen bars stop
//    short of the slab edge on purpose (the tail clears the edge, or the head stops before the far edge).
//  * Exactly three cells are coloured (red, blue, yellow) and one is pale grey; no two coloured cells touch, not even
//    at a corner (asserted). Fills rise from the bottom of the cell like lacquer and level out.
import { rng, clamp, ease } from "../../kit/time.js";

export const COLOURS = ["red", "blue", "yellow", "grey"];

// ---------------------------------------------------------------------------------------------- the split (unit square)
/**
 * splitSquare(seed, o) -> { seed, tries, cells, bars } in UNIT coordinates (x right, y up, 0..1).
 *   o = { cells: [min, max], minSide, maxAspect, avoidMid, areaGap, minJoint, barW (unit), first: "h"|"v"|null,
 *         maxTries }
 *   cells: [{ i, x0, y0, x1, y1, sides: { L, R, B, T } }]  side = "edge" or a bar id
 *   bars:  [{ id, o: "h"|"v", p, a0, a1, end0, end1 }]       a horizontal bar lies along x at y = p from a0 to a1
 *          (centre-line coordinates); end0/end1 = "edge" or the bar id it stops against.
 */
export function splitSquare(seed, o = {}) {
  const O = { cells: [10, 11], minSide: 0.1, maxAspect: 4.2, avoidMid: 0.08, areaGap: 0.08, minJoint: 0.06, first: null, maxTries: 4000, ...o };
  const R = rng(seed);
  for (let tries = 1; tries <= O.maxTries; tries++) {
    const res = trySplit(R, O);
    if (res && validSplit(res, O)) return { seed, tries, ...res };
  }
  throw new Error(`grid-plan: no valid split for seed ${seed} in ${O.maxTries} tries`);
}

function trySplit(R, O) {
  const target = R.int(O.cells[0], O.cells[1]);
  const regions = [{ x0: 0, y0: 0, x1: 1, y1: 1, sides: { L: "edge", R: "edge", B: "edge", T: "edge" } }];
  const bars = [];
  let guard = 0;
  while (regions.length < target && guard++ < 60) {
    // pick a region to split, weighted toward big ones
    const wts = regions.map((r) => ((r.x1 - r.x0) * (r.y1 - r.y0)) ** 1.6);
    let u = R.next() * wts.reduce((a, b) => a + b, 0), k = 0;
    while (k < regions.length - 1 && u > wts[k]) u -= wts[k++];
    const r = regions[k], w = r.x1 - r.x0, h = r.y1 - r.y0;
    let o;
    if (bars.length === 0 && O.first) o = O.first;
    else if (w / h > 1.3) o = "v";
    else if (h / w > 1.3) o = "h";
    else o = R.chance(0.5) ? "v" : "h";
    // a vertical bar spans the region bottom..top; a horizontal one left..right
    const ends = o === "v" ? [r.sides.B, r.sides.T] : [r.sides.L, r.sides.R];
    if (ends[0] !== "edge" && ends[1] !== "edge") continue; // must slide in from the slab edge
    const span = o === "v" ? w : h;
    const lo = O.minSide / span, hi = 1 - lo;
    if (lo >= hi) continue;
    // fraction across the region, avoiding the middle band
    let f = 0;
    for (let a = 0; a < 8; a++) {
      f = lo + R.next() * (hi - lo);
      if (Math.abs(f - 0.5) >= O.avoidMid) break;
      f = -1;
    }
    if (f < 0) continue;
    const id = bars.length;
    if (o === "v") {
      const p = r.x0 + f * w;
      bars.push({ id, o, p, a0: r.y0, a1: r.y1, end0: ends[0], end1: ends[1] });
      regions.splice(k, 1,
        { x0: r.x0, y0: r.y0, x1: p, y1: r.y1, sides: { ...r.sides, R: id } },
        { x0: p, y0: r.y0, x1: r.x1, y1: r.y1, sides: { ...r.sides, L: id } });
    } else {
      const p = r.y0 + f * h;
      bars.push({ id, o, p, a0: r.x0, a1: r.x1, end0: ends[0], end1: ends[1] });
      regions.splice(k, 1,
        { x0: r.x0, y0: r.y0, x1: r.x1, y1: p, sides: { ...r.sides, T: id } },
        { x0: r.x0, y0: p, x1: r.x1, y1: r.y1, sides: { ...r.sides, B: id } });
    }
  }
  if (regions.length !== target) return null;
  // stable cell order: top-left first (reading order of the centres)
  const cells = regions
    .map((r) => ({ ...r }))
    .sort((a, b) => (b.y0 + b.y1) / 2 - (a.y0 + a.y1) / 2 || (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2)
    .map((r, i) => ({ i, ...r }));
  return { cells, bars };
}

function validSplit({ cells, bars }, O) {
  for (const c of cells) {
    const w = c.x1 - c.x0, h = c.y1 - c.y0;
    if (Math.min(w, h) < O.minSide - 1e-9) return false;
    if (Math.max(w / h, h / w) > O.maxAspect) return false;
  }
  // never two the same size: every pair of areas differs by areaGap (relative) at least
  const areas = cells.map((c) => (c.x1 - c.x0) * (c.y1 - c.y0)).sort((a, b) => a - b);
  for (let i = 1; i < areas.length; i++) if (areas[i] / areas[i - 1] < 1 + O.areaGap) return false;
  // T joints on every bar: far enough apart (no false crossings, no crowding)
  for (const b of bars) {
    const js = bars.filter((q) => q.end0 === b.id || q.end1 === b.id).map((q) => q.p).sort((x, y) => x - y);
    for (let i = 1; i < js.length; i++) if (js[i] - js[i - 1] < O.minJoint) return false;
  }
  return true;
}

/**
 * flipSplitY(split) -> the same split mirrored top <-> bottom (y -> 1 - y). Every validity rule is mirror-invariant.
 * Cells are re-sorted into the same reading order (top-left first), so indices refer to the flipped picture.
 */
export function flipSplitY(split) {
  const bars = split.bars.map((b) => (b.o === "h"
    ? { ...b, p: 1 - b.p }
    : { ...b, a0: 1 - b.a1, a1: 1 - b.a0, end0: b.end1, end1: b.end0 }));
  const cells = split.cells
    .map((c) => ({ x0: c.x0, x1: c.x1, y0: 1 - c.y1, y1: 1 - c.y0, sides: { ...c.sides, B: c.sides.T, T: c.sides.B } }))
    .sort((a, b) => (b.y0 + b.y1) / 2 - (a.y0 + a.y1) / 2 || (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2)
    .map((r, i) => ({ i, ...r }));
  return { ...split, cells, bars, flipped: true };
}

/** cells touch if their closed rectangles meet (a shared side OR a shared corner) */
export function touches(a, b, eps = 1e-6) {
  return a.x0 <= b.x1 + eps && b.x0 <= a.x1 + eps && a.y0 <= b.y1 + eps && b.y0 <= a.y1 + eps;
}
/** cells share a side (a bar between them) of positive length */
export function sharesSide(a, b, eps = 1e-6) {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (Math.abs(ox) < eps && oy > eps) || (Math.abs(oy) < eps && ox > eps);
}

/** bars in placing order: longest first among the bars whose end-bars are already in place */
export function orderBars(bars) {
  const placed = new Set(), order = [];
  const len = (b) => b.a1 - b.a0;
  while (order.length < bars.length) {
    const ready = bars.filter((b) => !placed.has(b.id) && [b.end0, b.end1].every((e) => e === "edge" || placed.has(e)));
    ready.sort((a, b) => len(b) - len(a) || a.id - b.id);
    order.push(ready[0].id);
    placed.add(ready[0].id);
  }
  return order;
}

// ---------------------------------------------------------------------------------------------- the plan (metres, time)
/**
 * createPlan(cfg) -> plan
 *   cfg = { seed, S (slab side, m), barW (m), proud (m), split: {...splitSquare opts}, short: { n, gap (m) },
 *           colours: { red, blue, yellow, grey } (cell indices, optional: else chosen), ticks: [iA, iB] (optional),
 *           timing: { first: { t0, dur }, rest: { t0, t1, stagger, speed, ramp }, ticks: [{ t0, dur }],
 *                     fills: [{ t0, dur, sink }], sweep: { t0, t1 } } }
 *   Coordinates: slab face, metres, origin at the face centre, x right, y up.
 */
export function createPlan(cfg) {
  const S = cfg.S, half = S / 2, w = cfg.barW;
  const split = cfg.flipY ? flipSplitY(splitSquare(cfg.seed, { barW: w / S, ...cfg.split })) : splitSquare(cfg.seed, { barW: w / S, ...cfg.split });
  const M = (u) => (u - 0.5) * S; // unit -> metres
  const bars = split.bars.map((b) => ({ ...b, P: M(b.p), A0: M(b.a0), A1: M(b.a1) }));
  const byId = new Map(bars.map((b) => [b.id, b]));
  const cells = split.cells.map((c) => ({ ...c, X0: M(c.x0), X1: M(c.x1), Y0: M(c.y0), Y1: M(c.y1) }));
  const order = orderBars(split.bars);
  const joints = (b) => bars.filter((q) => q.end0 === b.id || q.end1 === b.id).map((q) => q.P);

  // visible extent of every bar along its axis: stops against the side of the bar it meets
  for (const b of bars) {
    b.e0 = b.end0 === "edge" ? -half : byId.get(b.end0).P + w / 2;
    b.e1 = b.end1 === "edge" ? half : byId.get(b.end1).P - w / 2;
    b.entry = b.end0 === "edge" ? "lo" : "hi";
    b.short = null;
  }
  // the first bar always enters from the low end (left or bottom)
  const first = bars[order[0]];
  first.entry = "lo";

  // bars that stop short of the slab edge on purpose (never the first bar)
  const SH = cfg.short ?? { n: 2, gap: 0.03 * S };
  {
    const R = rng(cfg.seed * 7 + 3);
    const cand = order.slice(1).map((id) => byId.get(id)).filter((b) => {
      const js = joints(b);
      const margin = SH.gap + 1.6 * w;
      if (b.entry === "lo" && b.end0 === "edge") return js.every((p) => p > -half + margin);
      if (b.entry === "hi" && b.end1 === "edge") return js.every((p) => p < half - margin);
      return false;
    });
    const pick = R.shuffle(cand.slice()).slice(0, SH.n);
    for (const b of pick) {
      if (b.entry === "lo") { b.e0 = -half + SH.gap; b.short = "tail-lo"; }
      else { b.e1 = half - SH.gap; b.short = "tail-hi"; }
    }
  }
  for (const b of bars) {
    b.L = b.e1 - b.e0;
    b.c = (b.e0 + b.e1) / 2;
    b.dir = b.entry === "lo" ? 1 : -1;
    b.E = b.entry === "lo" ? -half : half;                       // the slab edge it slides in through
    b.c0 = b.entry === "lo" ? -half - b.L / 2 : half + b.L / 2;  // centre when the head is at the edge
    b.D = Math.abs(b.c - b.c0);                                  // travel of the centre
  }
  // T joints must lie on the bar they meet (short bars included)
  for (const b of bars) for (const q of bars) {
    for (const e of [q.end0, q.end1]) if (e === b.id && !(q.P > b.e0 + w * 0.8 && q.P < b.e1 - w * 0.8)) {
      throw new Error(`grid-plan: bar ${q.id} meets bar ${b.id} outside its extent`);
    }
  }

  // ------------------------------------------------------------------ timing of the bars (even speed, dead stop)
  const T = cfg.timing;
  const ramp = T.rest.ramp ?? 0.1;
  {
    const b0 = bars[order[0]];
    b0.t0 = T.first.t0;
    b0.ramp = T.first.ramp ?? 0.25;
    b0.v = b0.D / (T.first.dur - b0.ramp / 2);
    b0.t1 = b0.t0 + T.first.dur;
    b0.beat = 1;
  }
  let prev = -Infinity;
  for (let k = 1; k < order.length; k++) {
    const b = bars[order[k]];
    b.ramp = ramp;
    b.v = T.rest.speed;
    const dur = b.D / b.v + b.ramp / 2;
    let t0 = Math.max(T.rest.t0, prev + T.rest.stagger);
    for (const e of [b.end0, b.end1]) if (e !== "edge") t0 = Math.max(t0, byId.get(e).t1 + (T.rest.after ?? 0.06) - dur);
    b.t0 = t0;
    b.t1 = t0 + dur;
    b.beat = 2;
    prev = t0;
  }
  const lastStop = Math.max(...bars.map((b) => b.t1));
  if (lastStop > T.rest.t1 + 1e-9) throw new Error(`grid-plan: last bar stops at ${lastStop.toFixed(3)} > ${T.rest.t1}`);

  // ------------------------------------------------------------------ colours: three that never touch, one grey
  const area = (c) => (c.x1 - c.x0) * (c.y1 - c.y0);
  let colours = cfg.colours ? { ...cfg.colours } : null;
  if (!colours) {
    const R = rng(cfg.seed * 13 + 5);
    const bySize = cells.slice().sort((a, b) => area(b) - area(a));
    for (let a = 0; a < 400 && !colours; a++) {
      const red = R.pick(bySize.slice(0, 3));
      const rest = bySize.filter((c) => c !== red && !touches(c, red));
      const small = rest.filter((c) => area(c) < area(bySize[Math.floor(bySize.length / 2)]));
      if (small.length < 2) continue;
      const blue = R.pick(small);
      const yl = small.filter((c) => c !== blue && !touches(c, blue));
      if (!yl.length) continue;
      const yellow = R.pick(yl);
      const gl = cells.filter((c) => ![red, blue, yellow].includes(c));
      const grey = R.pick(gl);
      colours = { red: red.i, blue: blue.i, yellow: yellow.i, grey: grey.i };
    }
    if (!colours) throw new Error("grid-plan: no colour choice keeps the colours apart");
  }
  {
    const cc = [colours.red, colours.blue, colours.yellow].map((i) => cells[i]);
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      if (touches(cc[a], cc[b])) throw new Error(`grid-plan: coloured cells ${cc[a].i} and ${cc[b].i} touch`);
    }
    if (new Set(Object.values(colours)).size !== 4) throw new Error("grid-plan: a cell has two colours");
  }

  // pocket (recess) rectangles: between the bar sides; a lip is left where the cell meets the slab edge
  // (`under`: the pocket reaches a hair under the bars so its walls hide inside the bars' embedded feet)
  const lip = cfg.lip ?? 0.006, under = cfg.under ?? 0.0005;
  const pocketOf = (c) => ({
    x0: c.sides.L === "edge" ? -half + lip : c.X0 + w / 2 - under,
    x1: c.sides.R === "edge" ? half - lip : c.X1 - w / 2 + under,
    y0: c.sides.B === "edge" ? -half + lip : c.Y0 + w / 2 - under,
    y1: c.sides.T === "edge" ? half - lip : c.Y1 - w / 2 + under,
  });
  const fills = COLOURS.map((name, k) => {
    const F = T.fills[k];
    const c = cells[colours[name]];
    return { name, cell: c.i, rect: pocketOf(c), t0: F.t0, dur: F.dur, sink: F.sink ?? 0.12, settle: F.settle ?? 0.5 };
  });

  // ------------------------------------------------------------------ measuring ticks (two neighbours, unequal)
  let tickCells = cfg.ticks ?? null;
  if (!tickCells) {
    let best = null;
    for (const a of cells) for (const b of cells) {
      if (a.i >= b.i || !sharesSide(a, b)) continue;
      const wa = a.x1 - a.x0, wb = b.x1 - b.x0, ha = a.y1 - a.y0, hb = b.y1 - b.y0;
      if (Math.min(wa, wb, ha, hb) < 0.16) continue;
      const diff = Math.abs(Math.log(area(a) / area(b)));
      const centre = Math.hypot((a.x0 + a.x1 + b.x0 + b.x1) / 4 - 0.5, (a.y0 + a.y1 + b.y0 + b.y1) / 4 - 0.5);
      const score = diff - 1.2 * centre;
      if (!best || score > best.score) best = { score, ids: [a.i, b.i] };
    }
    if (!best) throw new Error("grid-plan: no pair of neighbours to measure");
    tickCells = best.ids;
  }
  const ticks = tickCells.map((i, k) => ({ cell: i, rect: pocketOf(cells[i]), t0: T.ticks[k].t0, dur: T.ticks[k].dur }));

  // ------------------------------------------------------------------ per-frame queries (pure functions of t)
  /** offset of a bar's centre from its start, metres: smooth start (ramp), even speed, dead stop */
  const travel = (b, t) => {
    const tau = t - b.t0;
    if (tau <= 0) return 0;
    const s = tau < b.ramp ? (b.v * tau * tau) / (2 * b.ramp) : b.v * (tau - b.ramp / 2);
    return Math.min(b.D, s);
  };
  /** barAt(id, t) -> { on, c (centre along the axis), moving, stopped } */
  const barAt = (id, t) => {
    const b = byId.get(id);
    if (t < b.t0) return { on: false, c: b.c0, moving: false, stopped: false };
    const s = travel(b, t);
    return { on: true, c: b.c0 + b.dir * s, moving: t < b.t1, stopped: t >= b.t1 };
  };
  /** fillAt(k, t) -> { sink 0..1, front 0..1 (fraction of the pocket height), wave 0..1, gloss 0..1 } */
  const fillAt = (k, t) => {
    const F = fills[k];
    const u = (t - F.t0) / F.dur;
    if (u <= 0) return { sink: 0, front: 0, wave: 0, gloss: 0, on: false };
    const sink = ease.outCubic(clamp((t - F.t0) / F.sink));
    const front = ease.outQuad(clamp((t - F.t0 - F.sink * 0.4) / (F.dur - F.sink * 0.4)));
    const settleU = clamp((t - F.t0 - F.dur) / F.settle);
    const wave = front <= 0 ? 0 : (1 - ease.outCubic(settleU)) * Math.min(1, front * 4);
    const gloss = Math.exp(-((t - F.t0 - F.dur) ** 2) / 0.08) * (front > 0 ? 1 : 0);
    return { sink, front, wave, gloss, on: true };
  };
  /** tickAt(k, t) -> { progress 0..1, level 0..1 } — draws on, blinks once, fades */
  const tickAt = (k, t) => {
    const K = ticks[k], u = t - K.t0;
    if (u <= 0 || u >= K.dur) return { progress: 0, level: 0 };
    const progress = ease.outCubic(clamp(u / 0.4));
    const blink = u > 0.62 && u < 0.74 ? 0.25 : 1;
    const fade = 1 - ease.inQuad(clamp((u - (K.dur - 0.35)) / 0.35));
    return { progress, level: blink * fade };
  };
  const sweepAt = (t) => {
    const W = T.sweep;
    if (!W) return -1;
    return (t - W.t0) / (W.t1 - W.t0);
  };

  // ------------------------------------------------------------------ events for the SCORE
  const events = [];
  order.forEach((id, n) => {
    const b = byId.get(id);
    events.push({ kind: "slide", t: b.t0, dur: b.t1 - b.t0, len: b.L, bar: id, n, beat: b.beat });
    events.push({ kind: "stop", t: b.t1, len: b.L, bar: id, n, beat: b.beat });
  });
  ticks.forEach((K, k) => events.push({ kind: "tick", t: K.t0, k }, { kind: "tick", t: K.t0 + 0.74, k, soft: true }));
  fills.forEach((F, k) => events.push({ kind: "fill", t: F.t0, dur: F.dur, colour: F.name, k }));
  if (T.sweep) events.push({ kind: "sweep", t: T.sweep.t0, dur: T.sweep.t1 - T.sweep.t0 });
  events.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));

  return {
    S, half, w, proud: cfg.proud, seed: cfg.seed, tries: split.tries,
    cells, bars, order, byId, colours, fills, ticks, lip,
    barAt, fillAt, tickAt, sweepAt, travel, pocketOf, events,
    lastStop,
  };
}

// ---------------------------------------------------------------------------------------------- where the slab stands
/**
 * slabPose(slab) -> { centre, lean, n, up, toWorld(x, y, z) }: the slab face's frame in the world. The slab leans back
 * `slab.lean` degrees on the easel; the bottom-front edge of its face rests on the ledge at (y = ledgeY, z = 0).
 * Face coordinates: x right, y up the face, z out of the face (0 = the white face). Same maths as a THREE group at
 * `centre` with rotation.x = -lean.
 */
export function slabPose(slab) {
  const th = (slab.lean * Math.PI) / 180, S = slab.side, c = Math.cos(th), s = Math.sin(th);
  const centre = [0, slab.ledgeY + (S / 2) * c, -(S / 2) * s];
  const toWorld = (x, y, z = 0) => [x + centre[0], centre[1] + y * c + z * s, centre[2] - y * s + z * c];
  return { centre, lean: th, n: [0, s, c], up: [0, c, -s], toWorld };
}

/** fingerprint(plan, duration) -> short hex of the split, the times and sampled bar / fill states (Node vs page) */
export function fingerprint(plan, duration = 15) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e5)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const c of plan.cells) { mix(c.X0); mix(c.Y0); mix(c.X1); mix(c.Y1); }
  for (const id of plan.order) { const b = plan.byId.get(id); mix(id); mix(b.P); mix(b.e0); mix(b.e1); mix(b.t0); mix(b.t1); }
  for (const k of Object.keys(plan.colours)) mix(plan.colours[k]);
  for (let t = 0; t <= duration + 1e-9; t += 0.1) {
    for (const id of plan.order) mix(plan.barAt(id, t).c);
    for (let k = 0; k < plan.fills.length; k++) mix(plan.fillAt(k, t).front);
  }
  return h.toString(16).padStart(8, "0");
}
