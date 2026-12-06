// styles/kaleidoscope/mirror.js — the Node-safe planner for "Kaleidoscope" (no THREE, no window, no DOM).
//
// What it plans:
//   * KALEIDO: the instrument's geometry (metres) — tube, cell drum, the equilateral chamber the three mirrors frame.
//   * chips: a handful of seeded glass chips and beads (shape, colour, size, depth layer) and their REST LAYOUTS inside
//     the triangular chamber, one layout per settle (rejection sampling with a seeded rng: only +, *, sqrt and
//     comparisons decide, so Node and Chrome get bit-identical layouts).
//   * the tube angle theta(t) (two 120-degree turns in beat 2) and every chip's pose as a closed form of theta
//     (progress between two rest layouts, a gravity bulge, a spin), plus small closed-form breathing / jiggle in t.
//   * the fold: foldPoint(p, tri) reflects a point into the fundamental triangle by repeated mirror reflection, the
//     same algorithm the GLSL uses (exact symmetry); used by Node tests and by the sound plan (copy counts per ring).
//   * events for the sound (turn rattles, chip settles, lid, unfold rings).
import { rng, clamp, lerp, smoothstep, ease, hashString } from "../../kit/time.js";

const S3 = Math.sqrt(3);
const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------ geometry
export const KALEIDO = (() => {
  const side = 0.045;                    // chamber / mirror triangle side
  const R = side / S3;                   // circumradius
  const K = {
    side, R,
    axisY: 0.085,                        // tube axis height above the table
    rIn: 0.0305, rOut: 0.034, rLeather: 0.0362,
    body: [-0.165, 0.165],               // brass tube between the two ends
    leather: [-0.118, 0.118],
    cut: [-0.142, 0.142], cutCentre: -0.8726646, cutWidth: 2.0943951, // cutaway window (120 deg), facing up-front
    drum: { x0: -0.193, x1: -0.165, r: 0.0415 },
    lidX: -0.1915,                        // outer face of the closed lid
    floorX: -0.1715,                     // the frosted inner window the chips lie on
    chipX: -0.1795,
    wallX: -0.1875,                      // the chamber's short opal walls end here (the chips lie between)                      // chamber mid-plane
    eye: { x0: 0.165, x1: 0.19, r: 0.0315, bezel: 0.0372 },
    cradles: [-0.105, 0.105],
  };
  // chamber vertices (u right, v up), vertex up, centroid at the origin
  K.tri = [[0, R], [-side / 2, -R / 2], [side / 2, -R / 2]];
  return K;
})();

// ------------------------------------------------------------------------------------------------ fold (exact)
/** edges of a CCW triangle as [a, n] with n the unit inward normal */
export function triEdges(tri) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const a = tri[i], b = tri[(i + 1) % 3];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    out.push([a, [-dy / L, dx / L]]);
  }
  return out;
}
/** foldPoint(p, tri) -> { p, count }: reflect p across the triangle's edges until it lies inside (count = reflections) */
export function foldPoint(p, tri, maxIter = 64) {
  const E = triEdges(tri);
  let x = p[0], y = p[1], count = 0;
  for (let i = 0; i < maxIter; i++) {
    let inside = true;
    for (const [a, n] of E) {
      const d = (x - a[0]) * n[0] + (y - a[1]) * n[1];
      if (d < 0) { x -= 2 * d * n[0]; y -= 2 * d * n[1]; count++; inside = false; }
    }
    if (inside) break;
  }
  return { p: [x, y], count };
}

// ------------------------------------------------------------------------------------------------ chips
export const JEWELS = [
  { id: "ruby", hex: "#e3123f" }, { id: "sapphire", hex: "#1f5bff" }, { id: "emerald", hex: "#0fbf6a" },
  { id: "amber", hex: "#ffae12" }, { id: "amethyst", hex: "#9b3dff" }, { id: "turquoise", hex: "#11c8d6" },
  { id: "rose", hex: "#ff4fa8" }, { id: "citrine", hex: "#f6e21e" }, { id: "tangerine", hex: "#ff6a1a" },
];

function insideTri(u, v, tri, inset) {
  for (const [a, n] of triEdges(tri)) if ((u - a[0]) * n[0] + (v - a[1]) * n[1] < inset) return false;
  return true;
}

/** a seeded layout: positions for every chip inside the triangle with limited overlap */
function layout(chips, tri, seed, overlap) {
  const R = rng(seed);
  const pos = [];
  const order = chips.map((c, i) => i).sort((i, j) => chips[j].r - chips[i].r || i - j);
  for (const i of order) {
    const c = chips[i];
    let best = null;
    for (let k = 0; k < 6000 && !best; k++) {
      const ov = overlap * (1 - 0.25 * Math.floor(k / 1500) / 3);
      const u = R.range(-KALEIDO.side / 2, KALEIDO.side / 2), v = R.range(-KALEIDO.R / 2, KALEIDO.R);
      if (!insideTri(u, v, tri, c.r * 0.72)) continue;
      let ok = true;
      for (const j of order) {
        const q = pos[j];
        if (!q) continue;
        const du = u - q.u, dv = v - q.v, m = (c.r + chips[j].r) * ov;
        if (du * du + dv * dv < m * m) { ok = false; break; }
      }
      if (ok) best = { u, v };
    }
    if (!best) best = { u: 0, v: 0 };
    pos[i] = { u: best.u, v: best.v, a: R.range(0, TAU) };
  }
  return pos;
}

/** createChips(seed) -> chip list (shape + colour + size + depth) */
export function createChips(seed = 148) {
  const R = rng(seed);
  const kinds = ["chip", "chip", "chip", "chip", "chip", "chip", "chip", "bead", "chip", "bead", "rod", "bead", "chip"];
  const colours = [0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 0, 3, 2];
  return kinds.map((kind, i) => {
    const r = kind === "chip" ? R.range(0.0042, 0.0062) : kind === "bead" ? R.range(0.0028, 0.0036) : 0.0045;
    const nv = R.int(5, 7);
    const verts = [];
    for (let k = 0; k < nv; k++) {
      const a = (k / nv) * TAU + R.range(-0.28, 0.28);
      verts.push([Math.round(Math.cos(a) * R.range(0.72, 1.0) * 1e4) / 1e4, Math.round(Math.sin(a) * R.range(0.72, 1.0) * 1e4) / 1e4]);
    }
    return {
      id: `c${i}`, kind, colour: colours[i] % JEWELS.length, r,
      verts, thick: kind === "chip" ? R.range(0.0018, 0.0028) : 0,
      depth: Math.round(R.range(-0.003, 0.003) * 1e5) / 1e5,
      lag: R.range(0, 0.28), bulge: R.range(0.5, 1.0), spin: R.range(-2.6, 2.6),
      ph: R.range(0, TAU), ph2: R.range(0, TAU),
    };
  });
}

// ------------------------------------------------------------------------------------------------ plan
/**
 * createPlan({ seed, turns: [{ t0, t1 }], lid: { t0, t1 }, breathe: [t0, t1], jiggle: [t0, t1], unfold }) -> plan
 *   plan.thetaAt(t), plan.chipsAt(t) -> [{ u, v, a, z }], plan.breath(t) (pattern scale factor), plan.lidAt(t) (0..1),
 *   plan.events (sound), plan.layouts, plan.chips.
 */
export function createPlan(o = {}) {
  const seed = o.seed ?? 148;
  const tri = KALEIDO.tri;
  const chips = createChips(seed);
  const turns = o.turns ?? [{ t0: 3.05, t1: 3.85 }, { t0: 4.05, t1: 4.85 }];
  const step = TAU / 3;
  const layouts = [layout(chips, tri, seed * 7 + 1, 0.78), ...turns.map((_, k) => layout(chips, tri, seed * 7 + 11 + k * 13, 0.78))];
  const lid = o.lid ?? { t0: 8.3, t1: 9.0 };
  const breathe = o.breathe ?? [0, 3.0];
  const jiggle = o.jiggle ?? [13.9, 15.0];

  const thetaAt = (t) => {
    let th = 0;
    for (let k = 0; k < turns.length; k++) {
      const T = turns[k];
      th += step * ease.inOutCubic(clamp((t - T.t0) / (T.t1 - T.t0)));
    }
    return th;
  };
  // envelope that is 1 inside [a, b] with 0.35 s ramps, 0 outside
  const env = (t, a, b) => smoothstep(a - 0.01, a + 0.35, t) * (1 - smoothstep(b - 0.35, b, t));
  const breath = (t) => 1 + 0.05 * Math.sin(((t - breathe[0]) / 3.0) * TAU - Math.PI / 2) * env(t, breathe[0] - 0.4, breathe[1]);

  const chipsAt = (t) => {
    const th = thetaAt(t);
    const gx = -Math.sin(th), gy = -Math.cos(th);                          // gravity in chamber coords
    let k = 0;
    while (k < turns.length && th >= step * (k + 1) - 1e-9) k++;
    const u = k < turns.length ? (th - step * k) / step : 0;               // progress through the current turn (0..1)
    const A = layouts[Math.min(k, layouts.length - 1)], B = layouts[Math.min(k + 1, layouts.length - 1)];
    const eb = env(t, breathe[0] - 0.4, breathe[1]), ej = env(t, jiggle[0], jiggle[1] + 0.4);
    const lidK = t - lid.t1;
    const pop = lidK > -0.2 ? Math.exp(-Math.max(0, lidK + 0.2) * 3.5) * smoothstep(-0.2, 0, lidK) : 0;
    return chips.map((c, i) => {
      const p = k < turns.length ? ease.inOutSine(clamp((u - c.lag) / 0.62)) : 1;
      const a0 = A[i], b0 = k < turns.length ? B[i] : A[i];
      const hump = Math.sin(Math.PI * p) * c.bulge * KALEIDO.R * 0.38;
      let x = lerp(a0.u, b0.u, p) + gx * hump, y = lerp(a0.v, b0.v, p) + gy * hump;
      let a = lerp(a0.a, b0.a, p) + c.spin * Math.sin(Math.PI * p);
      // breathing (beat 1), the wobble when the lid pops (beat 4) and the final jiggle (beat 5)
      const w = 0.0011 * eb + 0.0009 * ej + 0.0012 * pop;
      x += w * Math.sin(t * 2.1 + c.ph); y += w * Math.cos(t * 1.7 + c.ph2);
      a += (0.22 * eb + 0.2 * ej + 0.25 * pop) * Math.sin(t * 1.3 + c.ph2);
      // keep the chip inside the chamber (pull toward the centroid if the bulge pushed it out)
      const inset = c.r * 0.62;
      for (let it = 0; it < 3; it++) {
        let worst = 0;
        for (const [pa, n] of triEdges(tri)) worst = Math.min(worst, (x - pa[0]) * n[0] + (y - pa[1]) * n[1] - inset);
        if (worst >= 0) break;
        const L = Math.hypot(x, y) || 1;
        x -= (x / L) * -worst * 1.2; y -= (y / L) * -worst * 1.2;
      }
      return { u: x, v: y, a, z: c.depth };
    });
  };
  const lidAt = (t) => ease.inOutCubic(clamp((t - lid.t0) / (lid.t1 - lid.t0)));

  // ---- sound events (Node only; the picture never reads them)
  const events = [];
  turns.forEach((T, k) => {
    events.push({ kind: "turn", t: T.t0, dur: T.t1 - T.t0, k });
    // every chip lands when its progress reaches ~0.95 (sampled on a fixed grid)
    chips.forEach((c, i) => {
      for (let t = T.t0; t <= T.t1 + 0.6; t += 1 / 240) {
        const th = thetaAt(t), u = (th - step * k) / step;
        if (u >= c.lag + 0.62 * 0.93) { events.push({ kind: "land", t: Math.round(t * 1000) / 1000, chip: i, r: c.r, bead: c.kind !== "chip" }); break; }
      }
    });
  });
  events.push({ kind: "lid", t: lid.t0, dur: lid.t1 - lid.t0 });
  events.push({ kind: "rattle", t: lid.t1 - 0.12 });
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  return { seed, chips, layouts, turns, lid, thetaAt, chipsAt, breath, lidAt, events, tri };
}

/** fingerprint of the decisions Node (sound) and Chrome (picture) must agree on */
export function fingerprint(plan) {
  const parts = [];
  for (const L of plan.layouts) for (const p of L) parts.push(Math.round(p.u * 1e6), Math.round(p.v * 1e6), Math.round(p.a * 1e4));
  for (const c of plan.chips) parts.push(c.kind, c.colour, Math.round(c.r * 1e6), c.verts.length);
  return (hashString(parts.join(",")) >>> 0).toString(16).padStart(8, "0");
}

/** minOverlap(plan, k): smallest centre gap / (r1 + r2) in layout k (sanity check: chips spread, not stacked) */
export function minGapRatio(plan, k) {
  const L = plan.layouts[k], C = plan.chips;
  let m = Infinity;
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    m = Math.min(m, Math.hypot(L[i].u - L[j].u, L[i].v - L[j].v) / (C[i].r + C[j].r));
  }
  return m;
}
