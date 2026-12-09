// styles/stencil-spray/spray-plan.js — the Node-safe planner for "Stencil Spray" (no THREE, no window, no DOM).
// Imported by style.js (picture) AND by the demo's scene.config.js (SCORE), so every hiss, rattle and flap comes from
// the same tables the picture reads.
//
// What it plans
//   * DESIGN: an original three-layer stencil (white paper plane / teal dotted loop + far wing / black keel + shadow
//     line), as plain shapes in IMAGE coordinates (metres, origin IMG on the wall face, x right, y up). The same shapes
//     give the card holes (style.js turns them into THREE paths) and a signed-distance field for the paint mask.
//   * The can path per layer: straight strokes (spray on) and moves (spray off), each split into constant-speed
//     segments { ax, ay, bx, by, t0, t1, P }.
//   * Paint deposit, CLOSED FORM: a Gaussian footprint (sigma) dragged along a segment at constant speed accumulates
//       D(p, t) = P * exp(-d^2 / 2s^2) * [Phi(s_p / s) - Phi((s_p - L(t)) / s)]
//     (d = distance from the segment line, s_p = position along it, L(t) = length sprayed so far, P = the deposit a
//     long pass leaves on its centre line), plus a wide faint halo term. The shader evaluates the same formula for the
//     layer that is being sprayed; finished layers are baked once (bakeFinal) into a texture: frame = lookup by t.
//   * Drips: fixed anchor points; each drip starts when the deposit there first exceeds a threshold (bisection on the
//     closed form) and runs down at a fixed speed up to a maximum length.
//   * Card poses (pivot = back-top edge, quaternion), tapes, can poses (nozzle-anchored), the leaning stack, events.
import { clamp, lerp, ease } from "../../kit/time.js";

// ---------------------------------------------------------------- layout constants (geometry, not look)
export const SC = 0.8; // design units -> metres
export const IMG = { x0: 0.0, y0: 1.45 }; // image origin on the wall (world x, y); the brick faces sit at z = 0
export const CARD = { th: 0.004, gap: 0.0035 }; // card thickness; air gap between brick faces and the card back
export const ZC = CARD.gap + CARD.th / 2; // card mid-plane z when flat on the wall
export const NOZZLE_H = 0.3; // nozzle distance from the card face during a pass
export const CAN = { nozzleY: 0.207, nozzleZ: -0.0115, r: 0.033, h: 0.2 }; // nozzle tip in can-local coords (can origin = bottom centre)
export const LAYER_IDS = ["white", "teal", "black"];

const sc = (p) => [p[0] * SC, p[1] * SC];
const lerp2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];

// ---------------------------------------------------------------- 2D geometry helpers (pure)
function polyArea(P) {
  let a = 0;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
/** inset a CONVEX polygon by d (edges moved inward, consecutive offset lines intersected) */
function insetConvex(P, d) {
  const ccw = polyArea(P) > 0 ? P : P.slice().reverse();
  const n = ccw.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = ccw[i], b = ccw[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    const nx = -dy / L, ny = dx / L; // left normal = interior for CCW
    lines.push({ p: [a[0] + nx * d, a[1] + ny * d], v: [dx, dy] });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i + n - 1) % n], B = lines[i];
    const den = A.v[0] * B.v[1] - A.v[1] * B.v[0];
    const tA = ((B.p[0] - A.p[0]) * B.v[1] - (B.p[1] - A.p[1]) * B.v[0]) / den;
    out.push([A.p[0] + A.v[0] * tA, A.p[1] + A.v[1] * tA]);
  }
  return out;
}
function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
  const u = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L2);
  return Math.hypot(px - a[0] - u * dx, py - a[1] - u * dy);
}
/** signed distance to a polygon (negative inside) */
export function sdPoly(P, px, py) {
  let d = Infinity, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    d = Math.min(d, segDist(px, py, a, b));
    if ((a[1] > py) !== (b[1] > py) && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? -d : d;
}
/** signed distance to one design shape */
export function sdShape(s, px, py) {
  if (s.kind === "poly") return sdPoly(s.pts, px, py);
  if (s.kind === "circle") return Math.hypot(px - s.c[0], py - s.c[1]) - s.r;
  return segDist(px, py, s.a, s.b) - s.r; // capsule
}

// ---------------------------------------------------------------- the design (original artwork: a paper plane + a dotted loop)
function buildDesign() {
  // paper plane, three-quarter view, nose up-right (design units)
  const N = [0.94, 0.36], W1 = [0.1, 0.5], C = [0.24, 0.255], T = [0.05, 0.16], W2 = [0.2, -0.16];
  const plane = [N, W1, C, T, W2].map(sc);
  const farWing = insetConvex([N, W1, C], 0.016).map(sc);
  const keel = [lerp2(N, T, 0.04), lerp2(N, T, 0.95), [0.36, 0.07]].map(sc);
  const shadow = { kind: "capsule", a: sc([0.314, -0.11]), b: sc([0.873, 0.282]), r: 0.0075 * SC };
  // the dotted loop: a loop-the-loop trail (prolate cycloid on a rising slant) that ends just behind the tail
  const curve = [];
  const th0 = -0.9, th1 = 2 * Math.PI + 0.7, NS = 1600;
  for (let i = 0; i <= NS; i++) {
    const th = lerp(th0, th1, i / NS);
    const x = 0.1 * th + 0.22 * Math.sin(th), y = 0.22 * (1 - Math.cos(th));
    const x0 = 0.1 * th0 + 0.22 * Math.sin(th0);
    curve.push(sc([-1.02 + (x - x0), -0.4 + y + 0.45 * (x - x0)]));
  }
  const cum = [0];
  for (let i = 1; i < curve.length; i++) cum.push(cum[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  const Ltot = cum[cum.length - 1];
  const at = (s) => {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const u = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    return lerp2(curve[lo], curve[hi], u);
  };
  const dots = [];
  const spacing = 0.068 * SC;
  for (let s = 0.03 * SC; s < Ltot; s += spacing) {
    const c = at(s), r = lerp(0.012, 0.024, s / Ltot) * SC;
    if (sdPoly(plane, c[0], c[1]) < r + 0.03 * SC) continue; // keep clear of the plane
    if (dots.some((o) => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < o.r + r + 0.014 * SC)) continue; // the loop crossing
    dots.push({ kind: "circle", c: [+c[0].toFixed(5), +c[1].toFixed(5)], r: +r.toFixed(5) });
  }
  const rect = (a) => ({ u0: a[0] * SC, u1: a[1] * SC, v0: a[2] * SC, v1: a[3] * SC });
  const layers = [
    { id: "white", card: rect([-0.3, 1.3, -0.42, 0.72]), holes: [{ kind: "poly", pts: plane }] },
    { id: "teal", card: rect([-1.3, 1.25, -0.62, 0.72]), holes: [{ kind: "poly", pts: farWing }, ...dots] },
    { id: "black", card: rect([-0.3, 1.3, -0.42, 0.72]), holes: [{ kind: "poly", pts: keel }, shadow] },
  ];
  return { plane, farWing, keel, shadow, dots, curve, curveAt: at, curveLen: Ltot, layers, anchors: { N: sc(N), W1: sc(W1), C: sc(C), T: sc(T), W2: sc(W2), K: keel[2] } };
}
export const DESIGN = buildDesign();
/** image-coordinate box that holds every card (bakes cover it) */
export const BOUNDS = (() => {
  const L = DESIGN.layers;
  return { u0: Math.min(...L.map((l) => l.card.u0)) - 0.02, u1: Math.max(...L.map((l) => l.card.u1)) + 0.02, v0: Math.min(...L.map((l) => l.card.v0)) - 0.02, v1: Math.max(...L.map((l) => l.card.v1)) + 0.02 };
})();

/** signed distance to the union of a layer's holes (negative = inside a hole = paint reaches the wall) */
export function sdLayer(k, u, v) {
  let d = Infinity;
  for (const h of DESIGN.layers[k].holes) d = Math.min(d, sdShape(h, u, v));
  return d;
}

// ---------------------------------------------------------------- erf / deposit (the shader uses the same formula)
export function erfA(x) { // Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
  const s = x < 0 ? -1 : 1, a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const Phi = (x) => 0.5 * (1 + erfA(x * Math.SQRT1_2));
function segTerm(g, px, py, t, sig) {
  const rx = px - g.ax, ry = py - g.ay;
  const s = rx * g.ux + ry * g.uy, d2 = Math.max(0, rx * rx + ry * ry - s * s);
  const L = g.len * clamp((t - g.t0) / (g.t1 - g.t0));
  return Math.exp(-d2 / (2 * sig * sig)) * (Phi(s / sig) - Phi((s - L) / sig));
}

// ---------------------------------------------------------------- strokes per layer (design units; scaled below)
const STROKES = {
  white: [
    { spray: true, pts: [[-0.07, 0.425], [1.03, 0.425]] },
    { spray: false, arc: { c: [1.03, 0.31875], r: 0.10625, a0: Math.PI / 2, a1: -Math.PI / 2 } },
    { spray: true, pts: [[1.03, 0.2125], [-0.07, 0.2125]] },
    { spray: false, arc: { c: [-0.07, 0.10625], r: 0.10625, a0: Math.PI / 2, a1: 3 * Math.PI / 2 } },
    { spray: true, pts: [[-0.07, 0.0], [1.03, 0.0]] },
    { spray: false, pts: [[1.03, 0.0], [0.7, -0.17], [0.12, -0.186]], speed: 1.6 },
    { spray: true, pts: [[0.12, -0.186], [0.975, 0.415]] },
  ],
  teal: [
    { spray: true, curve: true },
    { spray: false, pts: [[0.1, 0.17], [0.0, 0.33], [0.05, 0.47]], speed: 1.6 },
    { spray: true, pts: [[0.05, 0.47], [1.0, 0.36]] },
    { spray: false, arc: { c: [1.0, 0.34], r: 0.03, a0: Math.PI / 2, a1: -Math.PI / 2 } },
    { spray: true, pts: [[0.98, 0.32], [0.12, 0.3]] },
  ],
  black: [
    { spray: true, pts: [[0.05, 0.09], [1.0, 0.3]] },
    { spray: false, pts: [[1.0, 0.3], [1.02, 0.33], [0.955, 0.34]], speed: 1.2 },
    { spray: true, pts: [[0.955, 0.34], [0.24, -0.162]] },
  ],
};

/**
 * createSprayPlan(cfg) -> plan
 *   cfg.layers[k] = { spray: [t0, t1], sigma, halo: { sigma, w }, P }
 *   cfg.cards[k]  = { in: { t0, t1, kind: "swingUp"|"slideIn", angle, from: [dx,dy,dz] }, tapes: [t...], lift: [t0, t1],
 *                     liftAngle, exit: [t0, t1], stack: { x, lean } }
 *   cfg.cans[k]   = { before: [{ t, p:[x,y,z] world nozzle }], shake?: [t0, t1, hz, amp], after: [{ t, p }], park: { yaw } }
 *   cfg.drips     = [{ layer, on: "wall"|"card", at: [u, v] (design units), threshold, speed, max, width }]
 */
export function createSprayPlan(cfg) {
  const layers = cfg.layers.map((L, k) => buildLayerPath(k, L));

  function buildLayerPath(k, L) {
    // expand strokes to polylines (metres), then time them: spray strokes at speed 1, moves at their own speed factor
    const parts = [];
    for (const s of STROKES[LAYER_IDS[k]]) {
      let pts;
      if (s.curve) {
        const n = 34, c = DESIGN.curve, Lc = DESIGN.curveLen, end = Lc - 0.075 * SC;
        pts = []; for (let i = 0; i <= n; i++) pts.push(DESIGN.curveAt((i / n) * end));
      } else if (s.arc) {
        pts = []; const n = 6;
        for (let i = 0; i <= n; i++) { const a = lerp(s.arc.a0, s.arc.a1, i / n); pts.push(sc([s.arc.c[0] + s.arc.r * Math.cos(a), s.arc.c[1] + s.arc.r * Math.sin(a)])); }
      } else pts = s.pts.map(sc);
      parts.push({ spray: s.spray, pts, speed: s.speed ?? (s.spray ? 1 : 1.4) });
    }
    let wsum = 0;
    for (const p of parts) { p.len = 0; for (let i = 1; i < p.pts.length; i++) p.len += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]); wsum += p.len / p.speed; }
    const [T0, T1] = L.spray, kT = (T1 - T0) / wsum;
    const segs = [], all = [], strokes = [];
    let t = T0;
    for (const p of parts) {
      const tp0 = t;
      for (let i = 1; i < p.pts.length; i++) {
        const a = p.pts[i - 1], b = p.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1e-6) continue;
        const dt = (len / p.speed) * kT;
        const g = { ax: a[0], ay: a[1], bx: b[0], by: b[1], len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, t0: t, t1: t + dt, P: p.spray ? L.P : 0, spray: p.spray };
        all.push(g); if (p.spray) segs.push(g);
        t += dt;
      }
      if (p.spray) strokes.push({ t0: tp0, t1: t, len: p.len });
    }
    return { k, cfg: L, segs, all, strokes, t0: T0, t1: T1 };
  }

  /** deposit of layer k at image point (u, v) and time t (closed form) */
  function depositAt(k, u, v, t) {
    const L = layers[k], c = L.cfg;
    let a = 0, h = 0;
    for (const g of L.segs) { a += g.P * segTerm(g, u, v, t, c.sigma); h += g.P * segTerm(g, u, v, t, c.halo.sigma); }
    return a + c.halo.w * h;
  }
  /** where the can is on its path (image coords) and whether it sprays */
  function pathAt(k, t) {
    const L = layers[k];
    if (t <= L.t0) { const g = L.all[0]; return { u: g.ax, v: g.ay, on: 0, vel: [0, 0] }; }
    if (t >= L.t1) { const g = L.all[L.all.length - 1]; return { u: g.bx, v: g.by, on: 0, vel: [0, 0] }; }
    let lo = 0, hi = L.all.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (L.all[m].t1 < t) lo = m + 1; else hi = m; }
    const g = L.all[lo], u = clamp((t - g.t0) / (g.t1 - g.t0)), sp = g.len / (g.t1 - g.t0);
    // spray level with 40 ms ramps at stroke ends (picture only; the deposit uses the exact segments)
    let on = 0;
    for (const s of L.strokes) on = Math.max(on, clamp((t - s.t0) / 0.04) * clamp((s.t1 - t) / 0.04));
    return { u: lerp(g.ax, g.bx, u), v: lerp(g.ay, g.by, u), on, vel: [g.ux * sp, g.uy * sp] };
  }

  // ---------------------------------------------------------------- drips
  const drips = (cfg.drips ?? []).map((d) => {
    const at = sc(d.at), L = layers[d.layer];
    const final = depositAt(d.layer, at[0], at[1], Infinity);
    if (final < d.threshold) return { ...d, at, t0: Infinity, final };
    let lo = L.t0, hi = L.t1;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (depositAt(d.layer, at[0], at[1], m) >= d.threshold) hi = m; else lo = m; }
    return { ...d, at, t0: +hi.toFixed(4), final };
  });
  const dripLen = (d, t) => (t <= d.t0 ? 0 : Math.min(d.max, (t - d.t0) * d.speed));

  // ---------------------------------------------------------------- quaternions (x, y, z, w)
  const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
  const qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
  const qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qrot = (q, v) => { // v' = q v q*
    const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  };
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const bez3 = (a, b, c, u) => lerp3(lerp3(a, b, u), lerp3(b, c, u), u);

  // ---------------------------------------------------------------- cards: pivot = back-top edge centre; stack poses
  const cards = DESIGN.layers.map((l, k) => {
    const c = l.card, uc = (c.u0 + c.u1) / 2, H = c.v1 - c.v0, W = c.u1 - c.u0;
    return { k, uc, H, W, rect: c, flat: [IMG.x0 + uc, IMG.y0 + c.v1, ZC - CARD.th / 2], cfg: cfg.cards[k] };
  });
  // leaning stack below the image, in order of arrival (white, teal, black): each card's top edge rests on the card
  // in front of the wall so far (or on the wall when it stands taller than that card)
  {
    const placed = [];
    const frontZ = (y) => { // front surface z of the stack at height y
      let z = 0;
      for (const p of placed) if (y <= p.yt + 1e-9) z = Math.max(z, p.zt + CARD.th + (p.yt - y) * Math.tan(p.lean));
      return z;
    };
    for (const cd of cards.slice().sort((a, b) => a.cfg.exit[0] - b.cfg.exit[0])) {
      const lean = cd.cfg.stack.lean, yt = cd.H * Math.cos(lean);
      const zt = frontZ(yt) + 0.003;
      cd.stack = { pivot: [IMG.x0 + cd.cfg.stack.x, yt, zt], lean, yt, zt, yaw: cd.cfg.stack.yaw ?? 0 };
      placed.push({ yt, zt, lean });
    }
  }
  const qslerp = (a, b, u) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const bb = d < 0 ? b.map((x) => -x) : b;
    d = Math.abs(d);
    if (d > 0.9995) { const r = a.map((x, i) => lerp(x, bb[i], u)); const n = Math.hypot(...r); return r.map((x) => x / n); }
    const th = Math.acos(d), s0 = Math.sin((1 - u) * th) / Math.sin(th), s1 = Math.sin(u * th) / Math.sin(th);
    return a.map((x, i) => s0 * x + s1 * bb[i]);
  };
  /** the "present" pose of a card: its point `at.local` (image coords) placed at world `at.world`, turned by yaw/tilt */
  function presentPose(cd) {
    const pr = cd.cfg.present;
    const q = qmul(qy(pr.yaw), qx(-pr.tilt));
    const loc = [pr.local[0] * SC - cd.uc, pr.local[1] * SC - cd.rect.v1, CARD.th / 2];
    const r = qrot(q, loc);
    const w = [IMG.x0 + pr.world[0], IMG.y0 + pr.world[1], pr.world[2]];
    return { pivot: [w[0] - r[0], w[1] - r[1], w[2] - r[2]], q };
  }
  /** pose before the exit starts: entry, flat, hinge about the top tape, (optional) glide to the present pose */
  function holdPose(k, t) {
    const cd = cards[k], C = cd.cfg, flat = cd.flat;
    if (t < C.in.t1) {
      const u = clamp((t - C.in.t0) / (C.in.t1 - C.in.t0));
      if (C.in.kind === "swingUp") { // swings up about its bottom edge, which rises into place
        const th = C.in.angle * (1 - ease.outBounce(u));
        const off = C.in.from.map((d) => d * (1 - ease.outCubic(clamp(u / 0.55))));
        const pb = add3([flat[0], flat[1] - cd.H, flat[2]], off);
        return { pivot: add3(pb, [0, cd.H * Math.cos(th), cd.H * Math.sin(th)]), q: qx(th) };
      }
      // slideIn: flies in hinged open about its top edge, then the bottom swings onto the wall
      const um = ease.inOutCubic(clamp(u / 0.62));
      const start = add3(flat, C.in.from);
      const mid = add3(flat, [C.in.from[0] * 0.25, 0.12, 0.3]);
      const a = -C.in.angle * (1 - ease.outBounce(clamp((u - 0.35) / 0.65)));
      return { pivot: bez3(start, mid, flat, um), q: qmul(qy(0.25 * Math.sign(C.in.from[0]) * (1 - um)), qx(a)) };
    }
    const hinge = { pivot: flat, q: qx(-C.liftAngle * ease.inOutCubic(clamp((t - C.lift[0]) / (C.lift[1] - C.lift[0])))) };
    if (!C.present || t < C.present.t[0]) return hinge;
    // glide: off the wall, sideways and round to face the camera (fuzzy face out), next to the crisp shape
    const pp = presentPose(cd), u = ease.inOutCubic(clamp((t - C.present.t[0]) / (C.present.t[1] - C.present.t[0])));
    const ctrl = [lerp(flat[0], pp.pivot[0], 0.7), Math.max(flat[1], pp.pivot[1]) + C.present.arc, lerp(flat[2], pp.pivot[2], 0.5) + 0.25];
    return { pivot: bez3(flat, ctrl, pp.pivot, u), q: qslerp(qx(-C.liftAngle), pp.q, u) };
  }
  function cardAt(k, t) {
    const cd = cards[k], C = cd.cfg, S = cd.stack;
    if (t < C.exit[0]) return { ...holdPose(k, t), visible: true };
    const sq = qmul(qy(S.yaw), qx(-S.lean));
    if (t < C.exit[1]) { // glide down to the leaning stack
      const from = holdPose(k, C.exit[0]);
      const u = clamp((t - C.exit[0]) / (C.exit[1] - C.exit[0])), ue = ease.inOutSine(u);
      const ctrl = C.exitVia === "down"
        ? [from.pivot[0] + 0.15, S.pivot[1] + 0.12, C.exitZ ?? Math.max(0.5, from.pivot[2] + 0.15)] // drop first, then slide along the base
        : [lerp(from.pivot[0], S.pivot[0], 0.5) + (C.exitSide ?? 0.6), Math.max(from.pivot[1], S.pivot[1]) + 0.05, 0.55];
      const wob = qy(0.16 * Math.sin(Math.PI * u));
      return { pivot: bez3(from.pivot, ctrl, S.pivot, ue), q: qmul(wob, qslerp(from.q, sq, ease.inOutCubic(clamp((u - 0.1) / 0.9)))), visible: true };
    }
    return { pivot: S.pivot, q: sq, visible: true };
  }
  /** tape i of card k: 0..1 how far it is pressed down (0 = not there) */
  const tapeAt = (k, i, t) => clamp((t - cards[k].cfg.tapes[i]) / 0.09);

  // ---------------------------------------------------------------- cans: nozzle-anchored keyed paths
  function hermite(keys, t) {
    if (t <= keys[0].t) return keys[0].p.slice();
    const n = keys.length;
    if (t >= keys[n - 1].t) return keys[n - 1].p.slice();
    let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
    const k0 = keys[i], k1 = keys[i + 1], h = k1.t - k0.t, u = (t - k0.t) / h;
    const tan = (j) => {
      const K = keys[j];
      if (K.v) return K.v.map((x) => x * h);
      if (K.stop || j === 0 || j === n - 1) return [0, 0, 0];
      const a = keys[j - 1], b = keys[j + 1];
      return [0, 1, 2].map((c) => ((b.p[c] - a.p[c]) / (b.t - a.t)) * h);
    };
    const m0 = tan(i), m1 = tan(i + 1);
    const h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = -2 * u ** 3 + 3 * u * u, h11 = u ** 3 - u * u;
    return [0, 1, 2].map((c) => h00 * k0.p[c] + h10 * m0[c] + h01 * k1.p[c] + h11 * m1[c]);
  }
  const nozzleZ = ZC + CARD.th / 2 + NOZZLE_H;
  const wallPoint = (u, v, z = nozzleZ) => [IMG.x0 + u, IMG.y0 + v, z];
  const cans = cfg.cans.map((C, k) => {
    const L = layers[k], g0 = L.all[0], gN = L.all[L.all.length - 1];
    const sp0 = (g0.len / (g0.t1 - g0.t0)), spN = (gN.len / (gN.t1 - gN.t0));
    const before = [...C.before, { t: L.t0, p: wallPoint(g0.ax, g0.ay), v: [g0.ux * sp0 * 0.6, g0.uy * sp0 * 0.6, 0] }];
    const after = [{ t: L.t1, p: wallPoint(gN.bx, gN.by), v: [gN.ux * spN * 0.6, gN.uy * spN * 0.6, 0] }, ...C.after];
    return { k, C, before, after, parkT: C.after[C.after.length - 1].t };
  });
  function canAt(k, t) {
    const cn = cans[k], C = cn.C, L = layers[k];
    const show = t >= cn.before[0].t;
    let p, on = 0, vel = [0, 0, 0];
    const fd = (f) => { const a = f(t - 0.04), b = f(t + 0.04); return [(b[0] - a[0]) / 0.08, (b[1] - a[1]) / 0.08, (b[2] - a[2]) / 0.08]; };
    const posOf = (tt) => {
      if (tt < L.t0) return hermite(cn.before, tt);
      if (tt > L.t1) return hermite(cn.after, tt);
      const q = pathAt(k, tt); return wallPoint(q.u, q.v);
    };
    p = posOf(t);
    vel = fd(posOf);
    if (t >= L.t0 && t <= L.t1) on = pathAt(k, t).on;
    // shake: a vertical rattle with a little wobble (assigned from t, never accumulated)
    let shakeY = 0, wob = 0;
    if (C.shake) {
      const [s0, s1, hz, amp] = C.shake;
      if (t > s0 && t < s1) {
        const env = Math.min(1, (t - s0) / 0.12, (s1 - t) / 0.12);
        shakeY = amp * env * Math.sin(2 * Math.PI * hz * (t - s0));
        wob = 0.12 * env * Math.sin(2 * Math.PI * hz * (t - s0) + 0.9);
      }
    }
    const parked = t >= cn.parkT;
    const tilt = parked ? [0, 0] : [clamp(-vel[1] * 0.07, -0.35, 0.35) + 0.12 * on, clamp(-vel[0] * 0.09, -0.4, 0.4) + wob];
    const yaw = parked ? (C.park?.yaw ?? 0) : 0;
    const q = qmul(qy(yaw), qmul(qx(tilt[0]), qz(tilt[1])));
    // the can hangs from its nozzle: origin = nozzle - R * nozzleLocal (parked cans stand with the base on the ground)
    const nl = [0, CAN.nozzleY, CAN.nozzleZ], rn = qrot(q, nl);
    const nozzle = [p[0], p[1] + shakeY, p[2]];
    const origin = [nozzle[0] - rn[0], nozzle[1] - rn[1], nozzle[2] - rn[2]];
    const pa = pathAt(k, clamp(t, L.t0, L.t1));
    return { visible: show, origin, q, nozzle, on, spot: [pa.u, pa.v], spotW: [IMG.x0 + pa.u, IMG.y0 + pa.v, ZC + CARD.th / 2], shakeY };
  }

  /** live/done state of each layer at t: mode 0 = not started, 1 = being sprayed (closed form), 2 = done (baked) */
  function layerModes(t) { return layers.map((L) => (t < L.t0 ? 0 : t < L.t1 ? 1 : 2)); }

  // ---------------------------------------------------------------- bakes (browser at load; also callable in Node)
  function bakeFinal(nx, ny) {
    const B = BOUNDS, out = new Float32Array(nx * ny * 4);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = lerp(B.u0, B.u1, (i + 0.5) / nx), v = lerp(B.v0, B.v1, (j + 0.5) / ny), o = (j * nx + i) * 4;
      for (let k = 0; k < 3; k++) out[o + k] = depositAt(k, u, v, Infinity);
      out[o + 3] = 1;
    }
    return { data: out, nx, ny, bounds: B };
  }
  function bakeSDF(nx, ny) {
    const B = BOUNDS, out = new Float32Array(nx * ny * 4);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = lerp(B.u0, B.u1, (i + 0.5) / nx), v = lerp(B.v0, B.v1, (j + 0.5) / ny), o = (j * nx + i) * 4;
      for (let k = 0; k < 3; k++) out[o + k] = sdLayer(k, u, v);
      out[o + 3] = 1;
    }
    return { data: out, nx, ny, bounds: B };
  }

  // ---------------------------------------------------------------- events (sound) — all from the tables above
  function events() {
    const ev = [];
    cards.forEach((cd, k) => {
      const C = cd.cfg;
      if (C.in.kind === "swingUp") ev.push({ kind: "cardSlap", t: C.in.t0 + (C.in.t1 - C.in.t0) * 0.3636, k });
      else { ev.push({ kind: "cardFly", t: C.in.t0, dur: (C.in.t1 - C.in.t0) * 0.6, k }); ev.push({ kind: "cardSlap", t: C.in.t0 + (C.in.t1 - C.in.t0) * (0.35 + 0.65 * 0.3636), k }); }
      C.tapes.forEach((tt, i) => ev.push({ kind: "tape", t: tt, k, i }));
      ev.push({ kind: "lift", t: C.lift[0], dur: C.lift[1] - C.lift[0], k });
      ev.push({ kind: "cardFly", t: C.exit[0], dur: (C.exit[1] - C.exit[0]) * 0.8, k });
      ev.push({ kind: "stackLand", t: C.exit[1] - 0.03, k });
    });
    cans.forEach((cn, k) => {
      const C = cn.C, L = layers[k];
      ev.push({ kind: "canIn", t: cn.before[0].t, dur: Math.max(0.2, L.t0 - cn.before[0].t), k });
      if (C.shake) {
        const [s0, s1, hz] = C.shake;
        // one rattle per half cycle (the ball hits each end of the stroke)
        for (let n = 0; ; n++) { const tt = s0 + (n + 0.75) / (2 * hz); if (tt > s1 - 0.02) break; ev.push({ kind: "rattle", t: +tt.toFixed(4), k, n }); }
      }
      L.strokes.forEach((s, i) => ev.push({ kind: "hiss", t: s.t0, dur: s.t1 - s.t0, len: s.len, k, i }));
      ev.push({ kind: "canOut", t: L.t1, dur: 0.35, k });
      ev.push({ kind: "canPark", t: cn.parkT - 0.02, k });
    });
    return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  }

  /** short hash of every table the picture and the sound share (checked in Node and in the page) */
  function fingerprint() {
    const parts = [];
    layers.forEach((L) => L.all.forEach((g) => parts.push(g.ax.toFixed(4), g.ay.toFixed(4), g.bx.toFixed(4), g.by.toFixed(4), g.t0.toFixed(4), g.t1.toFixed(4), g.P)));
    DESIGN.dots.forEach((d) => parts.push(d.c[0], d.c[1], d.r));
    events().forEach((e) => parts.push(e.kind, e.t.toFixed(4)));
    cards.forEach((c) => parts.push(...c.stack.pivot.map((x) => x.toFixed(4))));
    let h = 2166136261 >>> 0;
    const s = parts.join("|");
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }

  return {
    cfg, layers, cards, cans, drips, DESIGN, BOUNDS,
    depositAt, pathAt, dripLen, cardAt, tapeAt, canAt, layerModes, bakeFinal, bakeSDF, events, fingerprint,
    quat: { qx, qy, qz, qmul, qrot, qslerp },
  };
}
