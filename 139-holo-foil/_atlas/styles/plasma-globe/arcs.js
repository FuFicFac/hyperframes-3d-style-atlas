// styles/plasma-globe/arcs.js — the plasma-globe planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// Everything inside the globe is a closed-form function of t built from a small hand-authored plan (art-directed, not
// a discharge simulation):
//   - the CORE electrode: dark with a faint glow, then switched on (a short table-driven flicker);
//   - STREAMERS: NS seeded polylines from the core to the inside of the glass. Each one's free end direction wanders by
//     smooth sums of sines of t around a seeded base direction (with an upward lean); the path between core and glass
//     gets a lateral wiggle (sums of sines of arc length and t, perpendicular to the streamer); each streamer is born
//     by growing out from the core at a planned time; a FORK branches from its middle;
//   - PROBES: metal-tipped rods (no hand) that follow key tables: approach along their own axis, touch the glass at a
//     contact direction that can slide, lift off, leave. While a probe touches, each streamer's end eases (staggered)
//     from its free direction to the contact point and the wiggle tightens into a twisted rope: one fat arc. With two
//     probes touching, half the streamers go to each (the arc splits); when one lifts, its half jumps to the other.
// Globe-local frame: metres, y up, origin at the centre of the glass sphere.
import { rng, clamp, ease } from "../../kit/time.js";

const PI = Math.PI;

// ------------------------------------------------------------------------------------------------ geometry
export const GLOBE = {
  R: 0.2,          // outer glass radius
  wall: 0.004,     // glass thickness
  core: 0.026,     // core electrode radius
  stem: 0.0065,    // stem radius (from the bottom of the sphere up to the core)
  cy: 0.352,       // height of the sphere centre above the desk
  base: { h: 0.17, rBottom: 0.13, rTop: 0.088 },
  tip: 0.011,      // probe ball radius
};
export const NS = 12;  // streamers
export const NP = 9;   // points per streamer
export const NF = 4;   // points per fork
export const FORK_AT = 4; // fork leaves from this point of its streamer
export const Ri = GLOBE.R - GLOBE.wall;

// ------------------------------------------------------------------------------------------------ small vector maths
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a, fb = [0, 1, 0]) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : fb; };
const perpOf = (v, e) => add(v, mul(e, -dot(v, e)));
/** nlerp of unit vectors that never collapses (opposite vectors pass through a perpendicular) */
function nlerp(a, b, u) {
  const m = add(mul(a, 1 - u), mul(b, u));
  if (len(m) > 1e-3) return norm(m);
  return norm(perpOf([0.3, 1, 0.2], a));
}
export const dirFromAzEl = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
const ramp = (t, t0, d, e = ease.inOutSine) => (d <= 0 ? (t >= t0 ? 1 : 0) : e(clamp((t - t0) / d)));

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 * cfg = { seed, duration,
 *   core: { t, flicker: [levels at 1/30 s steps], idle, idlePulse },
 *   haze: { idle, on },
 *   births: [t per streamer], growDur, forks: { t0, step, dur },
 *   wander: { amp, lean, f: [lo, hi] }, wiggle: { amp, tight },
 *   probes: [{ id, axis: [x,y,z] (lean of the rod away from the glass), keys: [[t, az, el]...] (contact direction),
 *              enter: [t0, t1], lift: [t0, t1] | null, exit: [t0, t1], split: 0|1 (which half it gets when shared) }],
 *   engage: { dur, stagger, offDur, offStagger } }
 */
export function createPlan(cfg) {
  const R = rng(cfg.seed);
  const W = cfg.wander, WG = cfg.wiggle, EN = cfg.engage;

  // seeded streamer parameters (base directions: a fibonacci spread over the sphere above the stem, jittered)
  const S = [];
  for (let i = 0; i < NS; i++) {
    const y = 0.92 - (1.42 * (i + 0.5)) / NS;               // 0.86 .. -0.44
    const a = i * 2.399963 + R.range(-0.25, 0.25);
    const r = Math.sqrt(1 - y * y);
    const f = () => R.range(W.f[0], W.f[1]) * (R.chance(0.5) ? 1 : -1);
    S.push({
      base: norm([r * Math.sin(a), y, r * Math.cos(a)]),
      fq: [f(), f(), f(), f(), f(), f()],
      ph: Array.from({ length: 12 }, () => R.range(0, 2 * PI)),
      wq: [R.range(6.5, 8.5), R.range(13, 17), R.range(26, 32)],
      wt: [R.range(1.6, 2.6), R.range(-3.8, -2.6), R.range(5, 7)],
      fork: norm([R.range(-1, 1), R.range(-0.3, 1), R.range(-1, 1)]),
      fl: R.range(1.2, 2.2), born: cfg.births[i],
      theta: (2 * PI * i) / NS,
      order: (i * 5) % NS,
    });
  }

  // ---------------------------------------------------------------- core, haze
  const coreAt = (t) => {
    const C = cfg.core;
    if (t < C.t) return C.idle * (1 + C.idlePulse * Math.sin(t * 2.3));
    const k = Math.floor((t - C.t) * 30);
    if (k < C.flicker.length) return C.flicker[k];
    return 1;
  };
  const hazeAt = (t) => {
    const H = cfg.haze;
    return t < cfg.core.t ? H.idle * (1 + 0.15 * Math.sin(t * 1.7)) : H.idle + (H.on - H.idle) * coreAt(t);
  };

  // ---------------------------------------------------------------- probes
  const P = cfg.probes.map((p) => ({ ...p, axisN: norm(p.axis) }));
  function contactDir(p, t) {
    const K = p.keys;
    if (t <= K[0][0]) return norm(dirFromAzEl(K[0][1], K[0][2]));
    for (let k = 1; k < K.length; k++) {
      if (t <= K[k][0]) {
        const u = ease.inOutSine((t - K[k - 1][0]) / (K[k][0] - K[k - 1][0]));
        return nlerp(norm(dirFromAzEl(K[k - 1][1], K[k - 1][2])), norm(dirFromAzEl(K[k][1], K[k][2])), u);
      }
    }
    const L = K[K.length - 1];
    return norm(dirFromAzEl(L[1], L[2]));
  }
  /** gap between the probe ball and the glass along the probe's rod (0 = touching) */
  function gapOf(p, t) {
    const [e0, e1] = p.enter, [x0, x1] = p.exit;
    if (t < e0) return 0.6;
    if (t < e1) return 0.6 * (1 - ease.outCubic((t - e0) / (e1 - e0)));
    let g = 0;
    if (p.lift && t >= p.lift[0]) g = 0.03 * ease.outCubic(clamp((t - p.lift[0]) / (p.lift[1] - p.lift[0])));
    if (t >= x0) g += 0.6 * ease.inCubic(clamp((t - x0) / (x1 - x0)));
    return g;
  }
  /** engagement of streamer i with probe p: 0..1, from table times only (no thresholds on computed values) */
  function engage(p, i, t) {
    const s = S[i];
    const on = p.enter[1] + s.order * EN.stagger;
    const offT = p.lift ? p.lift[0] : p.exit[0];
    const off = offT + s.order * EN.offStagger;
    const reach = 0.22 * ease.inQuad(clamp((t - (p.enter[1] - 0.35)) / 0.35)) * (t < offT ? 1 : 0); // lean in as it nears
    const g = ramp(t, on, EN.dur, ease.outCubic) * (1 - ramp(t, off, EN.offDur, ease.inOutSine));
    return Math.max(g, reach * (1 - ramp(t, off, EN.offDur)));
  }
  function probesAt(t) {
    return P.map((p) => {
      const d = contactDir(p, t);
      const gap = gapOf(p, t);
      const tip = add(mul(d, GLOBE.R + GLOBE.tip), mul(p.axisN, gap));
      const touching = t >= p.enter[1] && t < (p.lift ? p.lift[0] : p.exit[0]) ? 1 : 0;
      return { id: p.id, dir: d, tip, axis: p.axisN, gap, visible: t >= p.enter[0] - 0.05 && t <= p.exit[1] + 0.05, touching };
    });
  }

  // ---------------------------------------------------------------- streamers
  function freeDir(s, t) {
    const q = s.fq, ph = s.ph, A = W.amp;
    const v = [
      s.base[0] + A * (Math.sin(q[0] * t + ph[0]) * 0.7 + Math.sin(q[3] * t * 1.7 + ph[3]) * 0.3),
      s.base[1] + A * (Math.sin(q[1] * t + ph[1]) * 0.7 + Math.sin(q[4] * t * 1.7 + ph[4]) * 0.3) + W.lean,
      s.base[2] + A * (Math.sin(q[2] * t + ph[2]) * 0.7 + Math.sin(q[5] * t * 1.7 + ph[5]) * 0.3),
    ];
    return norm(v);
  }
  function wiggle(s, x, t, k) {
    const a = s.wq, w = s.wt, ph = s.ph;
    const o = k * 3;
    const n = (j) => Math.sin(a[0] * x + w[0] * t + ph[(o + j) % 12]) * 0.6
      + Math.sin(a[1] * x + w[1] * t + ph[(o + j + 4) % 12]) * 0.3
      + Math.sin(a[2] * x + w[2] * t + ph[(o + j + 8) % 12]) * 0.15;
    return [n(0), n(1), n(2)];
  }
  const growOf = (s, t) => (t < s.born ? 0 : ease.outCubic(clamp((t - s.born) / cfg.growDur)));
  const forkOf = (i, t) => {
    const F = cfg.forks;
    const t0 = F.t0 + S[i].order * F.step;
    const on = ramp(t, t0, F.dur, ease.outCubic);
    const blink = 0.55 + 0.45 * Math.sin(t * S[i].fl + S[i].ph[7]); // forks come and go
    return on * blink;
  };

  /** streamersAt(t) -> { pts: Float32Array(NS*NP*4) xyz+width, fork: Float32Array(NS*NF*4), info: Float32Array(NS*4)
   *  (intensity, tip glow, rope engagement, fork level), contacts: [{ dir, s }] per probe, core, haze } */
  function streamersAt(t) {
    const pts = new Float32Array(NS * NP * 4), fork = new Float32Array(NS * NF * 4), info = new Float32Array(NS * 4);
    const pr = probesAt(t);
    const cont = pr.map(() => 0);
    for (let i = 0; i < NS; i++) {
      const s = S[i];
      const g = growOf(s, t);
      // engagement with each probe and the split rule (see header)
      let wA = 0, wB = 0;
      const gA = P[0] ? engage(P[0], i, t) : 0, gB = P[1] ? engage(P[1], i, t) : 0;
      const sp = i % 2;              // which half goes to the second probe when both touch
      wA = gA * (1 - gB * sp);
      wB = gB * (1 - gA * (1 - sp));
      const Pt = Math.min(1, wA + wB);
      cont[0] += wA * g; if (P[1]) cont[1] += wB * g;
      const free = freeDir(s, t);
      let e = free;
      if (Pt > 1e-4) {
        const T = norm(add(mul(pr[0].dir, wA), P[1] ? mul(pr[1].dir, wB) : [0, 0, 0]), pr[0].dir);
        e = nlerp(free, T, ease.inOutSine(Pt));
      }
      const amp = WG.amp * (1 - WG.tight * Pt);
      const rope = 0.0055 * Pt;
      const fl = 0.8 + 0.2 * Math.sin(t * 3.1 * s.fl + s.ph[5]);
      for (let k = 0; k < NP; k++) {
        const x = (k / (NP - 1)) * g;                 // arc length fraction reached so far
        const env = Math.pow(Math.sin(PI * Math.min(x, 1)), 0.8);
        const r = GLOBE.core * 0.9 + (Ri - GLOBE.core * 0.9) * x;
        let p = mul(e, r);
        const wv = perpOf(wiggle(s, x, t, 0), e);
        p = add(p, mul(wv, amp * env));
        if (rope > 0) {
          const ang = s.theta + 8.5 * x - 5.0 * t;
          const rv = perpOf([Math.cos(ang), Math.sin(ang * 0.7 + 1.3), Math.sin(ang)], e);
          p = add(p, mul(norm(rv, [0, 0, 0]), rope * env));
        }
        // keep inside the glass
        const pl = len(p); if (pl > Ri) p = mul(p, Ri / pl);
        const o = (i * NP + k) * 4;
        pts[o] = p[0]; pts[o + 1] = p[1]; pts[o + 2] = p[2];
        pts[o + 3] = 1 - 0.55 * x;                    // relative width: thick at the core, thinner at the glass
      }
      // fork from point FORK_AT toward a direction offset from e
      const fo = (i * NP + FORK_AT) * 4;
      const start = [pts[fo], pts[fo + 1], pts[fo + 2]];
      const swing = [Math.sin(t * 0.7 + s.ph[9]) * 0.25, Math.sin(t * 0.6 + s.ph[10]) * 0.25, Math.sin(t * 0.8 + s.ph[11]) * 0.25];
      const fd = norm(add(e, mul(perpOf(add(s.fork, swing), e), 0.62)));
      const fLev = forkOf(i, t) * (1 - Pt) * (g >= 1 ? 1 : 0);
      const fEnd = mul(fd, Ri);
      for (let k = 0; k < NF; k++) {
        const x = k / (NF - 1);
        let p = add(mul(start, 1 - x), mul(fEnd, x));
        const wv = perpOf(wiggle(s, x + 0.37, t * 1.2, 1), fd);
        p = add(p, mul(wv, WG.amp * 0.7 * Math.sin(PI * x)));
        const pl = len(p); if (pl > Ri) p = mul(p, Ri / pl);
        const o = (i * NF + k) * 4;
        fork[o] = p[0]; fork[o + 1] = p[1]; fork[o + 2] = p[2]; fork[o + 3] = 0.55 - 0.25 * x;
      }
      const o = i * 4;
      info[o] = fl * Math.min(1, g * 1.5) * (1 - 0.35 * Pt);        // intensity (the bundle overlaps: dim each strand)
      info[o + 1] = clamp((g - 0.85) / 0.15) * (1 - 0.8 * Pt);         // tip glow on the glass (one big spot when bundled)
      info[o + 2] = Pt;
      info[o + 3] = fLev;
    }
    const contacts = pr.map((p, j) => ({ dir: p.dir, s: clamp(cont[j] / NS) }));
    return { pts, fork, info, contacts, core: coreAt(t), haze: hazeAt(t), probes: pr };
  }

  return { cfg, S, coreAt, hazeAt, probesAt, streamersAt, events: cfg.events ?? [] };
}

/** fingerprint(plan) -> short hex over the event table and coarsely rounded samples (print it in Node and the page) */
export function fingerprint(plan, times = [0.5, 3.5, 5, 6.5, 8, 9.5, 10.5, 12.2, 12.8, 13.3, 14.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e3) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  for (const t of times) {
    const st = plan.streamersAt(t);
    for (let i = 0; i < NS; i++) { const o = (i * NP + NP - 1) * 4; mix(st.pts[o]); mix(st.pts[o + 1]); mix(st.pts[o + 2]); }
    st.contacts.forEach((c) => mix(c.s));
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
