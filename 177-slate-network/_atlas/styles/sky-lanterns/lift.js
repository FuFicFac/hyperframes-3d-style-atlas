// styles/sky-lanterns/lift.js — the sky-lanterns planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// Art-directed, closed form, seeded. Everything the lanterns do is a function of t built from a small plan:
//   - the HERO lantern: the flame catches (a planned stutter table), an INFLATE parameter fills the slack paper, the
//     interior WARMS; a planned buoyancy B(t) = inflate(t) * (b0 + b1 * warm(t)) rises past the weight W, and lift-off
//     is the first time B >= W (found by bisection on polynomials only, so Node and Chrome agree to the bit). Before
//     lift it TUGS (planned little hops); after lift it rises on a closed-form ascent (constant acceleration up to a
//     terminal speed) and drifts in the analytic wind field.
//   - the WIND field: horizontal speed grows linearly with height, w(y) = w0 + w1 * y, along one direction; the drift
//     is its exact time integral along the (polynomial) ascent, plus a small seeded sway.
//   - the CROWD: a few hundred lanterns with seeded launch sites (near shore, side shores, far shore), launch times,
//     climb rates and sizes, using the same ascent law and wind field.
// The style reads this plan for the picture; the demo's scene.config.js reads it for the sound.
import { rng, clamp } from "../../kit/time.js";

const PI = Math.PI, TAU = Math.PI * 2;
/** polynomial smoothstep (no transcendentals: identical in Node and Chrome) */
export const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const sstep5 = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * u * (u * (u * 6 - 15) + 10); };

// ------------------------------------------------------------------------------------------------ the lantern
/** Lantern geometry (metres, lantern-local: y = 0 at the wire ring, axis x = z = 0). */
export const LANTERN = {
  H: 0.95,          // full height of the paper bag
  rRing: 0.2,       // the wire ring at the open bottom
  rTop: 0.29,       // widest radius under the dome
  shoulder: 0.8,    // fraction of H where the dome starts
  slackH: 0.46,      // height fraction of the slack bag
  flameY: 0.075,    // flame centre above the ring
};
/** profile(n) -> [[r, y], ...] the taut bag from the ring (bottom) over the dome to the axis (top) */
export function profile(n = 48, L = LANTERN) {
  const pts = [];
  const ys = L.H * L.shoulder, dome = L.H - ys;
  const nSide = Math.round(n * 0.65), nDome = n - nSide;
  for (let i = 0; i <= nSide; i++) {
    const u = i / nSide;
    const r = L.rRing + (L.rTop - L.rRing) * (1 - (1 - u) * (1 - u));
    pts.push([r, ys * u]);
  }
  for (let i = 1; i <= nDome; i++) {
    const a = (i / nDome) * (PI / 2);
    pts.push([Math.max(L.rTop * Math.cos(a), 0.0005), ys + dome * Math.sin(a)]);
  }
  return pts;
}

// ------------------------------------------------------------------------------------------------ ascent + wind
/** rise(tau, a, v) -> height gained after tau seconds: constant acceleration a up to terminal speed v (C1) */
export function rise(tau, a, v) {
  if (tau <= 0) return 0;
  const Tv = v / a;
  return tau < Tv ? 0.5 * a * tau * tau : v * (tau - 0.5 * Tv);
}
/** riseInt(tau, a, v) -> integral of rise over [0, tau] (exact) */
export function riseInt(tau, a, v) {
  if (tau <= 0) return 0;
  const Tv = v / a;
  if (tau < Tv) return (a * tau * tau * tau) / 6;
  const d = tau - Tv;
  return (a * Tv * Tv * Tv) / 6 + v * (0.5 * (tau * tau - Tv * Tv) - 0.5 * Tv * d);
}
/** drift(tau, y0, a, v, wind) -> distance carried along wind.dir: integral of w0 + w1 * y(t) dt along the ascent */
export function drift(tau, y0, a, v, W) {
  if (tau <= 0) return 0;
  return W.w0 * tau + W.w1 * (y0 * tau + riseInt(tau, a, v));
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 * cfg = { duration, seed, at: [x, y, z] (ring position on the stand),
 *         flame: { t, stutter: [levels per 1/30 s] }, inflate: { t0, t1, pre }, warm: { t0, t1 },
 *         buoy: { b0, b1, W }, ascent: { a, v }, wind: { w0, w1, dir: [x, z] },
 *         tugs: [{ t, h, dur }], cut: { open: [t0, t1], close: [t0, t1] }, arrows: [t0, t1],
 *         crowd: { n, seed, launch: [t0, t1], groups: [{ share, x: [a, b], z: [a, b], y, v: [a, b] }], lit } }
 */
export function createPlan(cfg) {
  const L = LANTERN;
  const W = { w0: cfg.wind.w0, w1: cfg.wind.w1 };
  const dl = Math.hypot(cfg.wind.dir[0], cfg.wind.dir[1]);
  const dir = [cfg.wind.dir[0] / dl, cfg.wind.dir[1] / dl];

  // ---- the flame: a planned stutter as it catches, then steady (the flicker is picture-only, in the style)
  const F = cfg.flame;
  const flameAt = (t) => {
    if (t < F.t) return 0;
    const k = Math.floor((t - F.t) * 30 + 1e-6);
    return k < F.stutter.length ? F.stutter[k] : 1;
  };
  // ---- inflate (0 slack .. 1 taut) and interior warmth (0 cool .. 1 hot)
  const I = cfg.inflate, Wm = cfg.warm;
  const inflateAt = (t) => I.pre * sstep(F.t, I.t0, t) + (1 - I.pre) * sstep5(I.t0, I.t1, t);
  const warmAt = (t) => sstep(Wm.t0, Wm.t1, t);
  // ---- buoyancy vs weight; lift-off = first t with B >= W (bisection on polynomials: bit-identical everywhere)
  const Bc = cfg.buoy;
  const buoyAt = (t) => inflateAt(t) * (Bc.b0 + Bc.b1 * warmAt(t));
  let lo = I.t0, hi = cfg.duration;
  if (buoyAt(hi) < Bc.W) throw new Error("lift.js: buoyancy never passes the weight");
  for (let k = 0; k < 60; k++) { const m = 0.5 * (lo + hi); if (buoyAt(m) >= Bc.W) hi = m; else lo = m; }
  const liftT = Math.round(hi * 1e4) / 1e4;

  // ---- tugs: little planned hops as buoyancy nears the weight
  const tugAt = (t) => {
    let y = 0, lean = 0;
    for (const g of cfg.tugs) {
      const u = (t - g.t) / g.dur;
      if (u > 0 && u < 1) { const s = Math.sin(PI * u); y += g.h * s; lean += g.h * 2.2 * Math.sin(TAU * u) * (g.side ?? 1); }
    }
    return { y, lean };
  };

  // ---- the hero pose (ring centre in world, plus tilt); before lift it stands on the stand
  const A = cfg.ascent, at = cfg.at;
  const heroAt = (t) => {
    const tau = t - liftT;
    if (tau <= 0) {
      const g = tugAt(t);
      return { p: [at[0], at[1] + g.y, at[2]], tiltX: g.lean * 0.6, tiltZ: g.lean, tau: 0, aloft: false };
    }
    const h = rise(tau, A.a, A.v);
    const d = drift(tau, 0, A.a, A.v, W) * sstep(0, 0.9, tau) ** 0.5;
    const sway = Math.min(1, tau / 1.5);
    const sx = 0.06 * sway * Math.sin(1.1 * tau + 0.4), sz = 0.05 * sway * Math.sin(0.8 * tau + 1.9);
    return {
      p: [at[0] + dir[0] * d + sx, at[1] + h, at[2] + dir[1] * d + sz],
      tiltX: 0.05 * sway * Math.sin(1.3 * tau + 1.0), tiltZ: 0.06 * sway * Math.sin(0.9 * tau + 0.2) - 0.04 * sway,
      tau, aloft: true,
    };
  };

  // ---- the cutaway window (0 closed .. 1 open) and the arrows' level
  const C = cfg.cut;
  const cutAt = (t) => sstep(C.open[0], C.open[1], t) * (1 - sstep(C.close[0], C.close[1], t));
  const Ar = cfg.arrows;
  const arrowsAt = (t) => sstep(Ar[0], Ar[0] + 0.3, t) * (1 - sstep(Ar[1] - 0.35, Ar[1], t));

  // ---- the crowd
  const Q = cfg.crowd, R = rng(Q.seed);
  const crowd = [];
  const total = Q.groups.reduce((s, g) => s + g.share, 0);
  let made = 0;
  Q.groups.forEach((g, gi) => {
    const n = gi === Q.groups.length - 1 ? Q.n - made : Math.round((Q.n * g.share) / total);
    for (let i = 0; i < n; i++) {
      let x0 = R.range(g.x[0], g.x[1]); const z0 = R.range(g.z[0], g.z[1]);
      if (g.avoid && Math.abs(x0) < g.avoid) x0 += x0 < 0 ? -g.avoid : g.avoid;   // keep clear of the hero's path
      const t0 = Q.launch[0] + (Q.launch[1] - Q.launch[0]) * Math.pow(R.next(), g.bias ?? 1);
      const v = R.range(g.v[0], g.v[1]);
      crowd.push({
        i: crowd.length, g: gi, x0, z0, y0: g.y, t0, v, a: v / R.range(0.9, 1.5),
        s: R.range(1.0, 1.35), ph: [R.range(0, TAU), R.range(0, TAU), R.range(0, TAU)], fr: [R.range(0.5, 0.9), R.range(0.4, 0.8)],
        glow: R.range(0.8, 1.15), hue: R.next(),
      });
    }
    made += n;
  });
  // the reveal: no crowd lantern is seen before reveal[0]; each swells in (scale + glow over `swell` s) at a staggered
  // time that ripples out from the near shore (60 % distance order, 40 % seeded), never before it is lit
  const RV = Q.reveal ?? [-Infinity, -Infinity], SW = Q.swell ?? 0.2, R2 = rng((Q.seed ?? 1) + 77);
  const dMax = Math.max(...crowd.map((c) => Math.hypot(c.x0, c.z0 - 20)));
  for (const c of crowd) {
    const u = 0.6 * (Math.hypot(c.x0, c.z0 - 20) / dMax) + 0.4 * R2.next();
    c.tv = Math.max(RV[0] + (RV[1] - RV[0]) * u, c.t0 - Q.lit);
  }
  /** crowdAt(c, t) -> { p, lit (0..1 launch glow), show (0..1 swell-in), tilt } ; show 0 = hidden */
  const crowdAt = (c, t) => {
    const lit = sstep(c.t0 - Q.lit, c.t0, t);
    const show = sstep(c.tv, c.tv + SW, t);
    const tau = t - c.t0;
    const h = rise(tau, c.a, c.v);
    const d = drift(tau, c.y0, c.a, c.v, W);
    const sw = Math.min(1, Math.max(0, tau) / 2);
    const sx = 0.25 * sw * Math.sin(c.fr[0] * tau + c.ph[0]), sz = 0.25 * sw * Math.sin(c.fr[1] * tau + c.ph[1]);
    return { p: [c.x0 + dir[0] * d + sx, c.y0 + h, c.z0 + dir[1] * d + sz], lit, show, tilt: 0.06 * sw * Math.sin(0.9 * tau + c.ph[2]) };
  };

  // ---- events for the sound (and checks)
  const events = [];
  events.push({ kind: "ignite", t: F.t });
  F.stutter.forEach((v, k) => { if (k > 0 && v > F.stutter[k - 1] + 0.25) events.push({ kind: "flick", t: F.t + k / 30, k }); });
  events.push({ kind: "burn", t: F.t + 0.2, dur: cfg.duration - F.t - 0.2 });
  for (const tr of cfg.rustles ?? []) events.push({ kind: "rustle", t: tr });
  events.push({ kind: "cut", t: C.open[0] });
  events.push({ kind: "arrows", t: Ar[0] });
  cfg.tugs.forEach((g, k) => events.push({ kind: "tug", t: g.t, k, h: g.h }));
  events.push({ kind: "lift", t: liftT });
  events.push({ kind: "launches", t: Number.isFinite(RV[0]) ? RV[0] : Q.launch[0] });
  // nearby launches (near-shore group, first ones in time): soft paper whooshes, integer-ordered by launch time
  const near = crowd.filter((c) => c.g === 0).slice().sort((p, q) => p.tv - q.tv || p.i - q.i);
  near.filter((_, k) => k % Math.max(1, Math.floor(near.length / 9)) === 0).slice(0, 9)
    .forEach((c, k) => events.push({ kind: "launch", t: Math.round(c.tv * 1000) / 1000, k, x: c.x0 }));
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((p, q) => p.t - q.t || (p.kind < q.kind ? -1 : 1));

  return {
    cfg, lantern: L, wind: { ...W, dir }, liftT,
    flameAt, inflateAt, warmAt, buoyAt, tugAt, heroAt, cutAt, arrowsAt, crowd, crowdAt, events,
  };
}

/** fingerprint(plan) -> short hex over lift time, event times and crowd launch parameters (Node vs page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  mix(plan.liftT);
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  for (const c of plan.crowd) { mix(c.x0); mix(c.z0); mix(c.t0); mix(c.tv); mix(c.v); mix(c.s); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
