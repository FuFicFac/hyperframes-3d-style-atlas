// styles/batik/wax-plan.js — the batik planner. Pure, seeded, THREE-free and Node-safe (imports kit/time.js + noise.js).
// scene.config.js imports it for the SCORE (Node) and style.js reads the same plan for the picture (Chrome).
//
// Cloth coordinates: x in [0, W] left -> right, y in [0, H] near -> far (world x = x - W/2, world z = H/2 - y).
//
// The plan:
//   * motif: a diamond lattice (a x b) of dotted diagonals, a stylised leaf in every full diamond (outline open at the
//     stalk so dye can get in, midrib, side veins, stalk), a dot rosette in every half diamond on an edge;
//   * pen schedule: the hero leaf is drawn stroke by stroke at drawing speed (arc-length reveal, hops between strokes);
//     everything else is revealed in a time-lapse as the pen sweeps a smooth serpentine path past it; the second wax
//     fills every leaf as the pen glides down its midrib (wax spreads to the outline);
//   * bakes (browser, once at load): bakeWax -> per texel wax-1 height/laid time and wax-2 height/laid time;
//     bakeDye -> per cell arrival time of indigo (from the left edge) and brown (from the right edge): Dijkstra over a
//     grid whose wicking speed is faster along seeded weft bands, blocked by the wax laid before that bath;
//     bakeCrackle -> warped seeded Voronoi edges inside every waxed area (dye creeps into cracks in the wax);
//   * melt line, bar, troughs, ripple and the sound events, all closed-form in t.
import { rng, hash01, clamp, lerp, smoothstep, ease, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";

export const NEVER = 99;

// ---------------------------------------------------------------- small geometry helpers
function cumLen(pts) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return c;
}
function atLen(pts, cum, s) {
  const L = cum[cum.length - 1];
  if (s <= 0) return pts[0];
  if (s >= L) return pts[pts.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const u = (s - cum[lo]) / Math.max(1e-12, cum[hi] - cum[lo]);
  return [lerp(pts[lo][0], pts[hi][0], u), lerp(pts[lo][1], pts[hi][1], u)];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function quad(p0, p1, p2, n) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, v = 1 - u;
    out.push([v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]);
  }
  return out;
}
/** Catmull-Rom through waypoints, `per` samples per span; returns { pts, at: index of each waypoint in pts } */
function catmull(wp, per = 24) {
  const pts = [], at = [];
  const P = (i) => wp[Math.max(0, Math.min(wp.length - 1, i))];
  for (let i = 0; i < wp.length - 1; i++) {
    at.push(pts.length);
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  at.push(pts.length);
  pts.push(wp[wp.length - 1].slice());
  return { pts, at };
}

// ---------------------------------------------------------------- the motif
/** leaf half-width at u in [-1 (base), 1 (tip)] */
const leafW = (M, u) => Math.max(0, (M.leafW / 2) * (1 - u * u) * (1 - M.leafAsym * u) / (1 + M.leafAsym * 0.38));

export function buildMotif(C, M) {
  const { W, H } = C, { a, b } = M, eps = 1e-6;
  const P = Math.round((2 * W) / a), Q = Math.round((2 * H) / b);
  const leaves = [], rosettes = [], nodes = [], edges = [];
  const inside = (x, y, m = 0) => x >= m - eps && x <= W - m + eps && y >= m - eps && y <= H - m + eps;
  for (let q = 0; q <= Q; q++) for (let p = 0; p <= P; p++) {
    const x = (a * p) / 2, y = (b * q) / 2;
    if ((p + q) % 2 === 0) {
      const full = x - a / 2 > -eps && x + a / 2 < W + eps && y - b / 2 > -eps && y + b / 2 < H + eps;
      if (full) {
        const dir = q % 2 === 1 ? 1 : -1; // rows alternate: outer rows point right, the middle row points left
        const tilt = M.tilt * (p % 4 < 2 ? 1 : -1);
        leaves.push({ c: [x, y], p, q, ang: (dir > 0 ? 0 : Math.PI) + tilt });
      } else {
        const onX = x < eps || x > W - eps, onY = y < eps || y > H - eps;
        if (onX && onY) continue;
        const ix = x < eps ? 1 : x > W - eps ? -1 : 0, iy = y < eps ? 1 : y > H - eps ? -1 : 0;
        rosettes.push({ c: [x + ix * M.rosette.inset, y + iy * M.rosette.inset] });
      }
    } else {
      if (inside(x, y, M.margin + M.rNode)) nodes.push({ c: [x, y], p, q });
      for (const dp of [-1, 1]) {
        const p2 = p + dp, q2 = q + 1;
        if (p2 < 0 || p2 > P || q2 > Q) continue;
        edges.push({ A: [x, y], B: [(a * p2) / 2, (b * q2) / 2] });
      }
    }
  }
  // strokes of each leaf (cloth coords)
  leaves.forEach((lf, li) => {
    const ca = Math.cos(lf.ang), sa = Math.sin(lf.ang);
    const L = M.leafL;
    const toC = (al, bl) => [lf.c[0] + al * ca - bl * sa, lf.c[1] + al * sa + bl * ca];
    const u0 = -1 + (2 * M.gap) / L, N = 56;
    const left = [], right = [];
    for (let k = 0; k <= N; k++) {
      const u = u0 + ((1 - u0) * k) / N;
      left.push(toC((u * L) / 2, leafW(M, u)));
      right.push(toC((u * L) / 2, -leafW(M, u)));
    }
    const outline = left.concat(right.reverse().slice(1));
    const mu0 = -1 + (2 * M.midIn) / L, mu1 = 1 - (2 * M.midOut) / L;
    const midB = (u) => M.midBow * Math.sin(Math.PI * (u + 1) / 2);
    const mid = [];
    for (let k = 0; k <= 16; k++) { const u = mu0 + ((mu1 - mu0) * k) / 16; mid.push(toC((u * L) / 2, midB(u))); }
    const veins = [];
    for (let i = 0; i < M.veins; i++) {
      const ui = lerp(-0.5, 0.42, M.veins > 1 ? i / (M.veins - 1) : 0.5);
      for (const s of [1, -1]) {
        const ue = ui + 0.26;
        const p0 = [(ui * L) / 2, midB(ui)];
        const p2 = [(ue * L) / 2, s * M.veinReach * leafW(M, ue)];
        const p1 = [((ui + 0.08) * L) / 2, s * 0.42 * M.veinReach * leafW(M, ui + 0.08)];
        veins.push({ pts: quad(p0, p1, p2, 10).map(([x, y]) => toC(x, y)), u: ui, s });
      }
    }
    const sb = -L / 2 - M.stalkGap;
    const stalk = quad([sb, 0], [sb - M.stalk * 0.55, M.stalkBend * 0.2], [sb - M.stalk, M.stalkBend], 10).map(([x, y]) => toC(x, y));
    lf.local = { ca, sa };
    lf.strokes = [
      { pts: outline, r: M.rOutline, part: "outline" },
      { pts: mid, r: M.rMid, part: "midrib" },
      ...veins.map((v) => ({ pts: v.pts, r: M.rVein, part: "vein" })),
      { pts: stalk, r: M.rStalk, part: "stalk" },
    ];
    lf.mid = [toC(-L / 2 + 0.01, 0), toC(L / 2 - 0.02, 0)]; // the second-wax glide (base -> tip)
    lf.index = li;
  });
  // dots: along every lattice edge (not at the nodes), big node dots, rosettes
  const dots = [];
  const edgeRuns = [];
  for (const e of edges) {
    const len = dist(e.A, e.B), n = Math.max(2, Math.round(len / M.dotSpacing));
    const run = [];
    for (let k = 1; k < n; k++) {
      const u = k / n, c = [lerp(e.A[0], e.B[0], u), lerp(e.A[1], e.B[1], u)];
      if (!inside(c[0], c[1], M.margin + M.rDot)) continue;
      run.push({ c, r: M.rDot, kind: "dot" });
    }
    if (run.length) edgeRuns.push({ A: run[0].c, B: run[run.length - 1].c, dots: run });
  }
  const nodeDots = nodes.map((n) => ({ c: n.c, r: M.rNode, kind: "node" }));
  const rosetteDots = rosettes.map((ro) => {
    const R = M.rosette, ds = [{ c: ro.c, r: R.r, kind: "rosette" }];
    for (let k = 0; k < R.n; k++) {
      const th = (k / R.n) * Math.PI * 2 + Math.PI / 2;
      ds.push({ c: [ro.c[0] + R.ring * Math.cos(th), ro.c[1] + R.ring * Math.sin(th)], r: R.rp, kind: "rosette" });
    }
    return { c: ro.c, dots: ds };
  });
  return { leaves, edgeRuns, nodeDots, rosetteDots, dots };
}

// ---------------------------------------------------------------- the plan
/**
 * createWaxPlan(cfg) -> plan
 *   cfg = { cloth: {W, H, ...}, motif: {...}, times: {...}, pen, dyeField, crackle }
 *   times = { hero: [t0, t1], lapse: [t0, t1], penOut: [t0, t1], dye1: { fill:[t0,t1], climb:[t0,t1], front:[t0,T] },
 *             penIn2: [t0,t1], wax2: [t0,t1], penOut2: [t0,t1], dye2: {...}, bar: { in:[..], sweep:[..], out:[..] },
 *             ripple: [t0, t1], bells: [...] }
 */
export function createWaxPlan(cfg) {
  const C = cfg.cloth, M = cfg.motif, T = cfg.times;
  const { W, H } = C;
  const motif = buildMotif(C, M);
  const strokes = []; // { pts, cum, len, r, t0, t1, leaf, part, hero }
  const dots = []; // { c, r, t }
  const segs = []; // pen timeline: { t0, t1, kind, ... }
  const events = [];

  // ---- hero leaf: nearest to M.hero
  let hero = 0;
  motif.leaves.forEach((lf, i) => { if (dist(lf.c, M.hero) < dist(motif.leaves[hero].c, M.hero)) hero = i; });
  const H0 = motif.leaves[hero];
  {
    const list = H0.strokes.map((s) => ({ ...s, cum: cumLen(s.pts) }));
    // drawing order: outline, midrib, veins base -> tip alternating sides, stalk
    const vDraw = cfg.pen.drawSpeed, vHop = cfg.pen.hopSpeed, hopBase = cfg.pen.hopBase;
    const natural = [];
    let prevEnd = null;
    for (const s of list) {
      const len = s.cum[s.cum.length - 1];
      if (prevEnd) natural.push({ kind: "hop", dur: hopBase + dist(prevEnd, s.pts[0]) / vHop, a: prevEnd, b: s.pts[0] });
      natural.push({ kind: "draw", dur: len / vDraw, s, len });
      prevEnd = s.pts[s.pts.length - 1];
    }
    const tot = natural.reduce((a, n) => a + n.dur, 0);
    const k = (T.hero[1] - T.hero[0]) / tot;
    let t = T.hero[0];
    for (const n of natural) {
      const t1 = t + n.dur * k;
      if (n.kind === "hop") segs.push({ t0: t, t1, kind: "hop", a: n.a, b: n.b, h: cfg.pen.hopLift });
      else {
        const st = { pts: n.s.pts, cum: n.s.cum, len: n.len, r: n.s.r, t0: t, t1, leaf: hero, part: n.s.part, hero: true };
        strokes.push(st);
        segs.push({ t0: t, t1, kind: "draw", stroke: st });
        events.push({ t, kind: "heroStroke", dur: t1 - t, part: n.s.part, len: n.len, pan: (st.pts[0][0] / W - 0.5) * 0.8 });
      }
      t = t1;
    }
  }

  // ---- time-lapse: everything else, revealed as the pen sweeps a smooth serpentine past it
  {
    const items = [];
    motif.leaves.forEach((lf, i) => { if (i !== hero) items.push({ kind: "leaf", c: lf.c, leaf: i }); });
    for (const run of motif.edgeRuns) items.push({ kind: "run", c: [(run.A[0] + run.B[0]) / 2, (run.A[1] + run.B[1]) / 2], run });
    for (const d of motif.nodeDots) items.push({ kind: "node", c: d.c, dot: d });
    for (const ro of motif.rosetteDots) items.push({ kind: "rosette", c: ro.c, ro });
    // columns right -> left (so the sweep ends near the left edge, where the dye will enter), alternating near/far
    const colW = W / 3;
    const keyOf = (it) => {
      const col = Math.min(2, Math.max(0, Math.floor(it.c[0] / colW)));
      const k = 2 - col;
      return k * 10 + (k % 2 ? -it.c[1] : it.c[1]);
    };
    items.sort((p, q) => keyOf(p) - keyOf(q) || p.c[1] - q.c[1]);
    const start = H0.strokes[H0.strokes.length - 1].pts.slice(-1)[0];
    const wp = [start];
    const anchorIdx = []; // for each item: waypoint indices
    let pos = start;
    for (const it of items) {
      if (it.kind === "run") {
        const fwd = dist(pos, it.run.A) <= dist(pos, it.run.B);
        it.from = fwd ? it.run.A : it.run.B;
        it.to = fwd ? it.run.B : it.run.A;
        anchorIdx.push([wp.length, wp.length + 1]);
        wp.push(it.from, it.to);
        pos = it.to;
      } else {
        anchorIdx.push([wp.length]);
        wp.push(it.c);
        pos = it.c;
      }
    }
    const path = catmull(wp, 20);
    const cum = cumLen(path.pts), Ltot = cum[cum.length - 1];
    const [l0, l1] = T.lapse;
    // time at arc position s: s = Ltot * inOutSine((t - l0)/(l1 - l0)) -> u = acos(1 - 2 s/L)/pi
    const tOfS = (s) => l0 + (l1 - l0) * (Math.acos(clamp(1 - (2 * s) / Ltot, -1, 1)) / Math.PI);
    const lapse = { pts: path.pts, cum, len: Ltot, t0: l0, t1: l1 };
    segs.push({ t0: l0, t1: l1, kind: "lapse", path: lapse });
    events.push({ t: l0, kind: "lapse", dur: l1 - l0 });
    const LD = cfg.pen.lapseLeafDur;
    items.forEach((it, j) => {
      const idx = anchorIdx[j];
      const ta = tOfS(cum[path.at[idx[0]]]);
      if (it.kind === "leaf") {
        const lf = motif.leaves[it.leaf];
        for (const s of lf.strokes) {
          const cs = cumLen(s.pts);
          strokes.push({ pts: s.pts, cum: cs, len: cs[cs.length - 1], r: s.r, t0: ta - LD * 0.45, t1: ta + LD * 0.55, leaf: it.leaf, part: s.part, hero: false });
        }
      } else if (it.kind === "run") {
        const tb = tOfS(cum[path.at[idx[1]]]);
        const n = it.run.dots.length;
        const list = dist(it.from, it.run.dots[0].c) < 1e-9 ? it.run.dots : it.run.dots.slice().reverse();
        list.forEach((d, k) => dots.push({ c: d.c, r: d.r, t: n > 1 ? lerp(ta, tb, k / (n - 1)) : ta, kind: d.kind }));
      } else if (it.kind === "node") {
        dots.push({ c: it.dot.c, r: it.dot.r, t: ta, kind: "node" });
      } else {
        it.ro.dots.forEach((d, k) => dots.push({ c: d.c, r: d.r, t: ta + (k ? 0.012 * k : 0), kind: "rosette" }));
      }
    });
  }

  // ---- pen out after beat 1, in again for the second wax
  const off = cfg.pen.offPos; // [x, y, lift] parked out of frame (cloth coords, metres above the cloth)
  const lastLapse = segs[segs.length - 1].path.pts.slice(-1)[0];
  segs.push({ t0: T.penOut[0], t1: T.penOut[1], kind: "fly", a: [...lastLapse, 0.002], b: off });
  events.push({ t: T.penOut[0], kind: "penOut", dur: T.penOut[1] - T.penOut[0] });

  // ---- second wax: the pen glides down each leaf's midrib; the wax spreads sideways to the outline
  const fills = [];
  {
    const rowOf = (lf) => Math.round(lf.c[1] / (M.b / 2));
    const order = motif.leaves.map((lf, i) => i).sort((i, j) => {
      const ri = rowOf(motif.leaves[i]), rj = rowOf(motif.leaves[j]);
      if (ri !== rj) return ri - rj;
      const s = ri % 2 ? 1 : -1; // middle row (odd count from the near row) runs right -> left
      return s * (motif.leaves[j].c[0] - motif.leaves[i].c[0]);
    });
    const glide = order.map((i) => motif.leaves[i].mid);
    const nat = [];
    for (let k = 0; k < order.length; k++) {
      if (k) nat.push({ kind: "hop", dur: cfg.pen.fillHopBase + dist(glide[k - 1][1], glide[k][0]) / cfg.pen.fillHopSpeed, a: glide[k - 1][1], b: glide[k][0] });
      nat.push({ kind: "fill", dur: dist(glide[k][0], glide[k][1]) / cfg.pen.fillSpeed, leaf: order[k], a: glide[k][0], b: glide[k][1] });
    }
    const tot = nat.reduce((s, n) => s + n.dur, 0), k = (T.wax2[1] - T.wax2[0]) / tot;
    segs.push({ t0: T.penIn2[0], t1: T.penIn2[1], kind: "fly", a: off, b: [...glide[0][0], 0] });
    events.push({ t: T.penIn2[0], kind: "penIn", dur: T.penIn2[1] - T.penIn2[0] });
    let t = T.wax2[0];
    for (const n of nat) {
      const t1 = t + n.dur * k;
      if (n.kind === "hop") segs.push({ t0: t, t1, kind: "hop", a: n.a, b: n.b, h: cfg.pen.hopLift * 1.6 });
      else {
        segs.push({ t0: t, t1, kind: "glide", a: n.a, b: n.b });
        fills.push({ leaf: n.leaf, t0: t, t1, spread: cfg.pen.fillSpread });
        events.push({ t, kind: "fill", dur: t1 - t, pan: (n.a[0] / W - 0.5) * 0.8 });
      }
      t = t1;
    }
    const last = glide[glide.length - 1][1];
    segs.push({ t0: T.penOut2[0], t1: T.penOut2[1], kind: "fly", a: [...last, 0.002], b: off });
    events.push({ t: T.penOut2[0], kind: "penOut", dur: T.penOut2[1] - T.penOut2[0] });
  }
  segs.sort((p, q) => p.t0 - q.t0);
  const fillOf = new Map(fills.map((f) => [f.leaf, f]));

  // ---- baths, melt bar, ripple, bells (closed form; sound events from the same windows)
  for (const [k, d] of [["indigo", T.dye1], ["brown", T.dye2]]) {
    events.push({ t: d.fill[0], kind: "swell", dur: d.fill[1] - d.fill[0], bath: k });
    events.push({ t: d.front[0], kind: "wick", dur: d.front[1], bath: k });
  }
  events.push({ t: T.bar.in[0], kind: "barIn", dur: T.bar.in[1] - T.bar.in[0] });
  events.push({ t: T.bar.sweep[0], kind: "melt", dur: T.bar.sweep[1] - T.bar.sweep[0] });
  events.push({ t: T.bar.out[0], kind: "barOut", dur: T.bar.out[1] - T.bar.out[0] });
  events.push({ t: T.ripple[0], kind: "ripple", dur: T.ripple[1] - T.ripple[0] });
  (T.bells ?? []).forEach((b, i) => events.push({ t: b.t, kind: b.kind ?? "bell", note: b.note, notes: b.notes, i }));
  events.sort((p, q) => p.t - q.t);

  // ---------------------------------------------------------------- pen pose at t
  const segT0 = segs.map((s) => s.t0);
  function penAt(t) {
    // the segment that contains t, else the last one that ended before t (held), else the first (before it starts)
    let i = -1;
    for (let k = 0; k < segs.length; k++) if (segT0[k] <= t) i = k;
    if (i < 0) { const s = segs[0]; return poseOf(s, 0); }
    const s = segs[i];
    if (t > s.t1) {
      // between segments: hold at the end of segment i (park if it flew off)
      return poseOf(s, 1);
    }
    return poseOf(s, (t - s.t0) / Math.max(1e-9, s.t1 - s.t0));
  }
  function poseOf(s, u) {
    u = clamp(u);
    switch (s.kind) {
      case "draw": { const p = atLen(s.stroke.pts, s.stroke.cum, s.stroke.len * u); return { x: p[0], y: p[1], lift: 0, visible: true, drawing: true }; }
      case "hop": { const e = ease.inOutSine(u); return { x: lerp(s.a[0], s.b[0], e), y: lerp(s.a[1], s.b[1], e), lift: s.h * Math.sin(Math.PI * u), visible: true }; }
      case "glide": { return { x: lerp(s.a[0], s.b[0], u), y: lerp(s.a[1], s.b[1], u), lift: 0, visible: true, drawing: true }; }
      case "lapse": {
        const L = s.path;
        const sArc = L.len * ease.inOutSine(u);
        const p = atLen(L.pts, L.cum, sArc);
        return { x: p[0], y: p[1], lift: 0.0015, visible: true, drawing: true };
      }
      case "fly": {
        const e = ease.inOutCubic(u);
        const x = lerp(s.a[0], s.b[0], e), y = lerp(s.a[1], s.b[1], e);
        const lift = lerp(s.a[2], s.b[2], e) + 0.05 * Math.sin(Math.PI * u);
        const away = u >= 1 ? s.b === off : u <= 0 ? s.a === off : false;
        return { x, y, lift, visible: !away };
      }
      default: return { x: 0, y: 0, lift: 0.5, visible: false };
    }
  }

  // ---------------------------------------------------------------- closed-form windows
  const k01 = (t, a, b) => clamp((t - a) / (b - a));
  /** trough liquid level 0 (empty) .. 1 (full): side "indigo" (left) or "brown" (right) */
  function troughLevel(side, t) {
    const d = side === "indigo" ? T.dye1 : T.dye2;
    return ease.inOutSine(k01(t, d.fill[0], d.fill[1]));
  }
  /** dye climbing the hanging drape: 0 at the liquid, 1 at the rail top (= the field's start) */
  function climb(side, t) { const d = side === "indigo" ? T.dye1 : T.dye2; return k01(t, d.climb[0], d.climb[1]); }
  /** melt line (cloth y): the bar's leading edge sweeps near -> far */
  function meltY(t) {
    const [a, b] = T.bar.sweep;
    if (t <= a) return -1;
    return lerp(-0.012, H + 0.06, ease.inOutSine(k01(t, a, b)));
  }
  function barAt(t) {
    const inU = ease.outCubic(k01(t, T.bar.in[0], T.bar.in[1])), outU = ease.inCubic(k01(t, T.bar.out[0], T.bar.out[1]));
    const visible = t >= T.bar.in[0] && t <= T.bar.out[1] + 1e-6 && outU < 1;
    const y = t <= T.bar.sweep[0] ? -0.012 : meltY(t);
    return { y: y - 0.016, rise: (1 - inU) * 0.18 + outU * 0.25, glow: inU * (1 - outU), visible };
  }
  function ripple(t) {
    const [a, b] = T.ripple;
    if (t <= a || t >= b) return { on: 0, x: -1 };
    const u = k01(t, a, b);
    return { on: Math.sin(Math.PI * u), x: lerp(-0.35, W + 0.35, ease.inOutSine(u)) };
  }

  // ---------------------------------------------------------------- bakes (browser, once)
  function bakeWax(px = C.waxPx) {
    const nx = Math.round(W * px), ny = Math.round(H * px), cell = W / nx;
    const data = new Float32Array(nx * ny * 4);
    for (let i = 0; i < nx * ny; i++) { data[i * 4 + 1] = NEVER; data[i * 4 + 3] = NEVER; }
    const pad = cfg.motif.tauPad ?? 0.0025, BEAD = cfg.waxProfile ?? 0.5;
    const stamp = (x, y, r, tt, ch, prof = 1) => {
      const R = r + pad;
      const i0 = Math.max(0, Math.floor((x - R) / cell)), i1 = Math.min(nx - 1, Math.ceil((x + R) / cell));
      const j0 = Math.max(0, Math.floor((y - R) / cell)), j1 = Math.min(ny - 1, Math.ceil((y + R) / cell));
      for (let j = j0; j <= j1; j++) {
        const cy = (j + 0.5) * cell;
        for (let i = i0; i <= i1; i++) {
          const cx = (i + 0.5) * cell, d = Math.hypot(cx - x, cy - y);
          if (d > R) continue;
          const k = (j * nx + i) * 4 + ch;
          if (d < r) { const h = Math.pow(1 - (d / r) * (d / r), BEAD) * prof; if (h > data[k]) data[k] = h; }
          if (tt < data[k + 1]) data[k + 1] = tt;
        }
      }
    };
    const step = cell * 0.45;
    for (const s of strokes) {
      const n = Math.max(1, Math.ceil(s.len / step));
      for (let k = 0; k <= n; k++) {
        const sa = (s.len * k) / n, p = atLen(s.pts, s.cum, sa);
        stamp(p[0], p[1], s.r, lerp(s.t0, s.t1, sa / s.len), 0);
      }
    }
    for (const d of dots) stamp(d.c[0], d.c[1], d.r, d.t, 0, 1.12);
    // second wax: leaf interiors (closed at the base), laid as the pen glides base -> tip, spreading sideways
    const E = cfg.motif.edge2 ?? 0.0035;
    for (const lf of motif.leaves) {
      const f = fillOf.get(lf.index);
      if (!f) continue;
      const L = M.leafL, rad = L / 2 + 0.01;
      const i0 = Math.max(0, Math.floor((lf.c[0] - rad) / cell)), i1 = Math.min(nx - 1, Math.ceil((lf.c[0] + rad) / cell));
      const j0 = Math.max(0, Math.floor((lf.c[1] - rad) / cell)), j1 = Math.min(ny - 1, Math.ceil((lf.c[1] + rad) / cell));
      const { ca, sa } = lf.local;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * cell - lf.c[0], dy = (j + 0.5) * cell - lf.c[1];
        const al = dx * ca + dy * sa, bl = -dx * sa + dy * ca;
        const u = (2 * al) / L;
        if (u < -1 || u > 1) continue;
        const w = leafW(M, u), inside = w - Math.abs(bl);
        if (inside < -pad) continue;
        const k = (j * nx + i) * 4;
        const along = clamp((al - (-L / 2 + 0.01)) / (L - 0.03));
        const tt = f.t0 + (f.t1 - f.t0) * along + f.spread * clamp(Math.abs(bl) / Math.max(w, 0.004));
        if (inside > 0) { const h = smoothstep(0, E, inside) * (0.8 + 0.2 * valueNoise2((i * cell) / 0.022, (j * cell) / 0.022, 621, 4096)); if (h > data[k + 2]) data[k + 2] = h; }
        if (tt < data[k + 3]) data[k + 3] = tt;
      }
    }
    return { nx, ny, data, cell };
  }

  function bakeDye(wax, px = C.dyePx) {
    const F = cfg.dyeField;
    const nx = Math.round(W * px), ny = Math.round(H * px), cell = W / nx;
    const r = Math.round(wax.nx / nx); // wax texels per dye cell (2)
    const blocked1 = new Uint8Array(nx * ny), blocked2 = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let b1 = 0, b2 = 0;
      for (let dj = -1; dj <= r; dj++) for (let di = -1; di <= r; di++) {
        const wi = i * r + di, wj = j * r + dj;
        if (wi < 0 || wj < 0 || wi >= wax.nx || wj >= wax.ny) continue;
        const k = (wj * wax.nx + wi) * 4;
        if (wax.data[k] > 0.05) b1 = 1;
        if (wax.data[k + 2] > 0.05) b2 = 1;
      }
      blocked1[j * nx + i] = b1;
      blocked2[j * nx + i] = b1 | b2;
    }
    // wicking speed: faster along some weft bands (rows) and warp bands (columns), with soft blotches
    const vx = new Float32Array(ny), vy = new Float32Array(nx), blot = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) vx[j] = 1 + F.rowAmp * (valueNoise2(((j + 0.5) * cell) / F.rowScale, 0.5, 501, 4096) - 0.5) * 2 * 0.5;
    for (let i = 0; i < nx; i++) vy[i] = 1 + F.colAmp * (valueNoise2(((i + 0.5) * cell) / F.colScale, 0.5, 502, 4096) - 0.5) * 2 * 0.5;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      blot[j * nx + i] = 1 + F.blotchAmp * (valueNoise2(((i + 0.5) * cell) / F.blotchScale, ((j + 0.5) * cell) / F.blotchScale, 503, 4096) - 0.5);
    }
    const SQ2 = Math.SQRT2;
    function dijkstra(blocked, fromLeft) {
      const D = new Float64Array(nx * ny).fill(Infinity);
      // binary heap of (key, node)
      let hk = new Float64Array(1 << 16), hn = new Int32Array(1 << 16), hs = 0;
      const push = (k, n) => {
        if (hs >= hk.length) { const k2 = new Float64Array(hk.length * 2); k2.set(hk); hk = k2; const n2 = new Int32Array(hn.length * 2); n2.set(hn); hn = n2; }
        let i = hs++;
        while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hn[i] = hn[p]; i = p; }
        hk[i] = k; hn[i] = n;
      };
      const pop = () => {
        const n = hn[0], k = hk[0];
        hs--;
        const lk = hk[hs], ln = hn[hs];
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= hs) break;
          if (c + 1 < hs && hk[c + 1] < hk[c]) c++;
          if (hk[c] >= lk) break;
          hk[i] = hk[c]; hn[i] = hn[c]; i = c;
        }
        hk[i] = lk; hn[i] = ln;
        popK = k;
        return n;
      };
      let popK = 0;
      const i0 = fromLeft ? 0 : nx - 1;
      for (let j = 0; j < ny; j++) {
        const n = j * nx + i0;
        if (blocked[n]) continue;
        const d0 = F.entryJitter * valueNoise2(((j + 0.5) * cell) / 0.03, 3.5, fromLeft ? 511 : 512, 4096);
        D[n] = d0; push(d0, n);
      }
      const NDI = [1, -1, 0, 0, 1, -1, 1, -1], NDJ = [0, 0, 1, -1, 1, 1, -1, -1], NL = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];
      while (hs > 0) {
        const n = pop(), k = popK;
        if (k > D[n]) continue;
        const i = n % nx, j = (n - i) / nx;
        for (let q = 0; q < 8; q++) {
          const di = NDI[q], dj = NDJ[q], l = NL[q];
          const i2 = i + di, j2 = j + dj;
          if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
          const m = j2 * nx + i2;
          if (blocked[m]) continue;
          if (di && dj && (blocked[j * nx + i2] || blocked[j2 * nx + i])) continue; // no squeezing past corners
          const sp = di && dj ? 0.5 * (vx[j] + vy[i]) : di ? 0.5 * (vx[j] + vx[j2]) : 0.5 * (vy[i] + vy[i2]);
          const c = (l * cell) / (sp * 0.5 * (blot[n] + blot[m]));
          const nd = k + c;
          if (nd < D[m]) { D[m] = nd; push(nd, m); }
        }
      }
      return D;
    }
    function toTimes(D, blocked, d) {
      // reference: the distance by which 97 % of the reached open cells are wet
      let unreached = 0, nf = 0;
      for (let n = 0; n < D.length; n++) if (!blocked[n]) { if (D[n] < Infinity) nf++; else unreached++; }
      const fin = new Float64Array(nf);
      for (let n = 0, q = 0; n < D.length; n++) if (!blocked[n] && D[n] < Infinity) fin[q++] = D[n];
      fin.sort(); // typed-array sort: numeric, no comparator
      const Dref = fin[Math.floor(fin.length * 0.97)] || 1;
      const Tm = d.front[1];
      const A = new Float32Array(D.length).fill(NEVER);
      for (let n = 0; n < D.length; n++) {
        if (blocked[n] || D[n] === Infinity) continue;
        const x = D[n] / Dref;
        A[n] = d.front[0] + Tm * x * (0.8 + 0.2 * x);
      }
      // cells under wax (and any unreached pocket) take the time of the nearest wet cell, a little later: the dye that
      // creeps into the cracks follows the passing front. Chamfer sweeps (forward + backward raster, three rounds).
      const step = 0.012, sd = step * 1.41;
      const bad = new Uint8Array(D.length);
      for (let n = 0; n < D.length; n++) bad[n] = blocked[n] || D[n] === Infinity ? 1 : 0;
      for (let it = 0; it < 3; it++) {
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const n = j * nx + i;
          if (!bad[n]) continue;
          let b = A[n];
          if (i > 0 && A[n - 1] + step < b) b = A[n - 1] + step;
          if (j > 0) {
            if (A[n - nx] + step < b) b = A[n - nx] + step;
            if (i > 0 && A[n - nx - 1] + sd < b) b = A[n - nx - 1] + sd;
            if (i < nx - 1 && A[n - nx + 1] + sd < b) b = A[n - nx + 1] + sd;
          }
          A[n] = b;
        }
        for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
          const n = j * nx + i;
          if (!bad[n]) continue;
          let b = A[n];
          if (i < nx - 1 && A[n + 1] + step < b) b = A[n + 1] + step;
          if (j < ny - 1) {
            if (A[n + nx] + step < b) b = A[n + nx] + step;
            if (i < nx - 1 && A[n + nx + 1] + sd < b) b = A[n + nx + 1] + sd;
            if (i > 0 && A[n + nx - 1] + sd < b) b = A[n + nx - 1] + sd;
          }
          A[n] = b;
        }
      }
      const last = fin.length ? d.front[0] + Tm * (fin[fin.length - 1] / Dref) * (0.8 + 0.2 * (fin[fin.length - 1] / Dref)) : 0;
      return { A, unreached, Dref, last };
    }
    const D1 = dijkstra(blocked1, true), D2 = dijkstra(blocked2, false);
    const r1 = toTimes(D1, blocked1, T.dye1), r2 = toTimes(D2, blocked2, T.dye2);
    return { nx, ny, cell, arr1: r1.A, arr2: r2.A, stats: { unreached1: r1.unreached, unreached2: r2.unreached, last1: +r1.last.toFixed(3), last2: +r2.last.toFixed(3) } };
  }

  function bakeCrackle(wax) {
    const K = cfg.crackle, nx = wax.nx, ny = wax.ny, cell = wax.cell;
    const out = new Uint8Array(nx * ny);
    const cs = K.cell, gx = Math.ceil(W / cs) + 2, gy = Math.ceil(H / cs) + 2;
    const sites = new Float64Array(gx * gy * 2);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const k = (j * gx + i) * 2;
      sites[k] = (i - 1 + 0.12 + 0.76 * hash01(i, j, K.seed)) * cs;
      sites[k + 1] = (j - 1 + 0.12 + 0.76 * hash01(i, j, K.seed + 1)) * cs;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const kk = (j * nx + i) * 4;
      if (!(wax.data[kk] > 0.001 || wax.data[kk + 2] > 0.001)) continue;
      let x = (i + 0.5) * cell, y = (j + 0.5) * cell;
      x += K.warp * (valueNoise2(x / K.warpScale, y / K.warpScale, K.seed + 7, 4096) - 0.5) * 2;
      y += K.warp * (valueNoise2(x / K.warpScale, y / K.warpScale, K.seed + 8, 4096) - 0.5) * 2;
      const ci = Math.floor(x / cs) + 1, cj = Math.floor(y / cs) + 1;
      let d1 = Infinity, d2 = Infinity, s1 = -1, s2 = -1;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= gx || b >= gy) continue;
        const id = b * gx + a, sx = sites[id * 2], sy = sites[id * 2 + 1];
        const d = (sx - x) * (sx - x) + (sy - y) * (sy - y);
        if (d < d1) { d2 = d1; s2 = s1; d1 = d; s1 = id; } else if (d < d2) { d2 = d; s2 = id; }
      }
      if (s2 < 0) continue;
      const lx = sites[s2 * 2] - sites[s1 * 2], ly = sites[s2 * 2 + 1] - sites[s1 * 2 + 1];
      const e = (d2 - d1) / (2 * Math.hypot(lx, ly)); // distance to the bisector
      const keep = hash01(Math.min(s1, s2), Math.max(s1, s2), K.seed + 3) < K.keep ? 1 : 0;
      const v = keep * (1 - smoothstep(K.width, K.width + K.soft, e));
      out[j * nx + i] = Math.round(255 * v);
    }
    return { nx, ny, data: out };
  }

  // ---------------------------------------------------------------- fingerprint (Node vs Chrome) and stats
  function fingerprint() {
    const parts = [strokes.length, dots.length, fills.length, motif.leaves.length];
    for (const s of strokes) parts.push(s.t0.toFixed(3), s.t1.toFixed(3), s.len.toFixed(4));
    for (const d of dots) parts.push(d.t.toFixed(3));
    for (const f of fills) parts.push(f.leaf, f.t0.toFixed(3), f.t1.toFixed(3));
    return hashString(parts.join(",")).toString(16).padStart(8, "0");
  }

  return {
    cfg, motif, hero, strokes, dots, fills, segs, events: () => events.slice(),
    penAt, troughLevel, climb, meltY, barAt, ripple, bakeWax, bakeDye, bakeCrackle, fingerprint,
    stats: { strokes: strokes.length, dots: dots.length, leaves: motif.leaves.length, inkLength: +strokes.reduce((a, s) => a + s.len, 0).toFixed(2) },
  };
}
