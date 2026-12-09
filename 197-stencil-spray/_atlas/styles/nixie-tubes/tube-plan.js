// styles/nixie-tubes/tube-plan.js — the pure planner for "Nixie Tubes" (no THREE, no window, no DOM; Node-safe).
//
// What it plans:
//   - TUBE: the geometry every other file reads (row pitch, glass, stack depth step, numeral size, wire radius).
//   - GLYPHS / glyphPolylines(d): the ten numerals as wire centre-lines (single strokes, filleted), in metres.
//   - STACK: the front-to-back order of the ten cathodes; depthOf(d) gives a numeral's z inside the tube.
//   - createPlan(cfg): a plain integer counter. countTimes[k] is the exact moment the count becomes k (k = 1..final);
//     count(t) = how many of those times are <= t. Each tube shows one decimal digit of count(t). From that digit
//     table the plan derives every glow level (strike flicker, ~60 ms cathode die-off, new cathode strike, the
//     camera-shutter average when a tube changes faster than the frame rate), the violet base haze, the beat-5
//     breath, and the sound events (strike, tick per digit change, carry, the stop chord).
//   - fingerprint(plan): a short hash of the plan, compared in Node (sound) and the page (picture).
//
// Every number here is either a geometric constant or comes from the cfg the demo passes in. Times of the slow and
// medium counts sit on half-frames ((n + 0.5) / fps) so a change never lands exactly on a rendered frame; the fast
// phase uses only + - * / (no sin/pow), so Node and Chrome compute bit-identical times.
import { clamp, hash01 } from "../../kit/time.js";
import { expandStroke, filletPath } from "../../kit/pathmath.js";

// ---------------------------------------------------------------- geometry (metres; tube axis = +y, front = +z)
export const TUBE = {
  n: 6,
  pitch: 0.235,            // centre-to-centre along x
  R: 0.11,                 // glass outer radius
  wall: 0.0035,
  glassY0: 0.0,            // glass cylinder from the collar seat ...
  glassY1: 0.44,           // ... to the shoulder; then a dome
  domeH: 0.06,
  pip: { r: 0.011, h: 0.02 },
  digitH: 0.22,            // numeral height
  digitY0: 0.135,          // numeral bottom
  unitW: 0.56,             // glyph box width in glyph units (height 1)
  dz: 0.017,               // depth step between stacked numerals
  wireR: 0.0026,           // cathode wire radius
  mesh: { r: 0.101, arc: 1.05, y0: 0.115, y1: 0.375, cell: 0.016 }, // front anode: cylindrical hex mesh
  backMesh: { z: -0.092, w: 0.12 },
  mica: { y: [0.112, 0.378], r: 0.096, h: 0.004 },
  collar: { r: 0.122, h: 0.052, lip: 0.006 },
  base: { margin: 0.14, depth: 0.5, h: 0.085, z: 0.0 },
  stem: { y: 0.05, r: 0.08 },
};
// front -> back. 1 sits in front, 2 in the middle, 3 at the back, so "1, 2, 3" steps front to back (chosen for this
// demo; real tube types use their own orders).
export const STACK = [1, 6, 9, 4, 2, 0, 7, 5, 8, 3];
export const SLOT = STACK.reduce((a, d, i) => ((a[d] = i), a), new Array(10));
export const depthOf = (d) => (4.5 - SLOT[d]) * TUBE.dz; // slot 0 = front (+z)
export const tubeX = (i) => (i - (TUBE.n - 1) / 2) * TUBE.pitch;

// ---------------------------------------------------------------- numerals: single-stroke wire paths (glyph units)
// x 0..0.56, y 0..1, arcs ["a", cx, cy, rx, ry, deg0, deg1] (kit pathmath.expandStroke).
export const GLYPHS = {
  0: [[["a", 0.28, 0.5, 0.27, 0.49, 90, 450]]],
  1: [[[0.12, 0.8], [0.31, 1.0], [0.31, 0.0]]],
  2: [[["a", 0.28, 0.73, 0.26, 0.26, 160, -30], [0.02, 0.0], [0.56, 0.0]]],
  3: [[[0.04, 1.0], [0.52, 1.0], [0.2, 0.61], ["a", 0.27, 0.31, 0.28, 0.31, 105, -145]]],
  4: [[[0.42, 0.0], [0.42, 1.0], [0.0, 0.3], [0.56, 0.3]]],
  5: [[[0.52, 1.0], [0.08, 1.0], [0.066, 0.53], ["a", 0.28, 0.32, 0.28, 0.32, 140, -150]]],
  6: [[[0.47, 1.0], [0.045, 0.413], ["a", 0.29, 0.29, 0.27, 0.29, 155, 515]]],
  7: [[[0.0, 1.0], [0.56, 1.0], [0.19, 0.0]]],
  8: [[["a", 0.28, 0.76, 0.22, 0.24, -90, 270], ["a", 0.28, 0.265, 0.28, 0.255, 90, 450]]],
  9: [[["a", 0.27, 0.71, 0.27, 0.29, -25, 335], [0.11, 0.0]]],
};

/** glyphPolylines(d) -> [[[x, y, 0], ...], ...] in metres, centred on x = 0, bottom at y = TUBE.digitY0. */
export function glyphPolylines(d) {
  const s = TUBE.digitH, off = [-TUBE.unitW * 0.5 * s, TUBE.digitY0];
  return GLYPHS[d].map((stroke) => filletPath(expandStroke(stroke, s, off, 0), 0.035 * s));
}

// ---------------------------------------------------------------- the counter
/**
 * buildCountTimes(cfg) -> { times: Float64Array(final + 1) (times[0] = -Infinity), phases }
 *   cfg.fps, cfg.final, cfg.slow: [t1, t2, ...] (k = 1.. on half-frames), cfg.medium: { frame0, a, r, min, until }
 *   (frame steps max(min, round(a * r^j)) from frame0 while the time is < until), cfg.fast: { land, rate0, rate1,
 *   landSteps } (rate(s) = rate0 + (rate1 - rate0) s + A s (1 - s) between the last medium time and the landing
 *   run, A solved so the fast phase ends exactly on final - landSteps.length; then the last counts step by landSteps
 *   frames and the final count lands exactly at `land`).
 */
export function buildCountTimes(cfg) {
  const { fps, final } = cfg;
  const half = (n) => (n + 0.5) / fps;
  const T = [-Infinity];
  for (const t of cfg.slow) T.push(t);
  const M = cfg.medium;
  let f = M.frame0, step = M.a; // step = a * r^j by repeated multiplication (bit-identical in Node and Chrome)
  while (half(f) < M.until) {
    T.push(half(f));
    f += Math.max(M.min, Math.round(step));
    step *= M.r;
  }
  const kB = T.length - 1, tB = T[kB];
  // the landing: the last counts on explicit half-frame steps (frames), ending exactly at F.land
  const F = cfg.fast, steps = F.landSteps, tL = F.land;
  const tF = tL - steps.reduce((a, b) => a + b, 0) / fps, kF = final - steps.length;
  const span = tF - tB, N = kF - kB;
  // rate(s) per second; integral over s in [0,1] of the base = (rate0 + rate1) / 2; of s (1-s) = 1/6
  const baseInt = (F.rate0 + F.rate1) / 2;
  const A = (N / span - baseInt) * 6;
  if (!(A > 0)) throw new Error(`tube-plan: fast phase cannot land (${N} counts in ${span.toFixed(3)} s)`);
  // cumulative count C(s) = span * (rate0 s + (rate1 - rate0) s^2 / 2 + A (s^2/2 - s^3/3)) — exact polynomial
  const C = (s) => span * (F.rate0 * s + ((F.rate1 - F.rate0) * s * s) / 2 + A * ((s * s) / 2 - (s * s * s) / 3));
  for (let k = 1; k < N; k++) {
    let lo = 0, hi = 1;
    for (let it = 0; it < 60; it++) { const mid = (lo + hi) / 2; if (C(mid) < k) lo = mid; else hi = mid; }
    T.push(Math.round((tB + hi * span) * 1e6) / 1e6);
  }
  T.push(tF); // the fast phase ends exactly on kF
  let tt = tF;
  for (const st of steps) { tt += st / fps; T.push(Math.round(tt * 1e6) / 1e6); }
  T[T.length - 1] = tL; // the landing is exact by construction
  const peak = (F.rate0 + F.rate1) / 2 + A / 4; // rate at s = 0.5
  return { times: Float64Array.from(T), kB, tB, kF, tF, A, peak };
}

/** digitsOf(n, places) -> [most significant .. units] */
export const digitsOf = (n, places = TUBE.n) => {
  const out = new Array(places);
  for (let i = places - 1; i >= 0; i--) { out[i] = n % 10; n = Math.floor(n / 10); }
  return out;
};

const upperBound = (arr, t) => { // number of entries <= t in a sorted array (arr[0] = -Infinity counts as 0 here)
  let lo = 1, hi = arr.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] <= t) lo = mid + 1; else hi = mid; }
  return lo - 1;
};

/**
 * createPlan(cfg) -> plan
 *   cfg: { fps, final, slow, medium, fast, strikes: [t per tube], strikeDur, rise, fall, shutter: { from, to },
 *          sumCap, breathe: { t0, t1, amount }, seed }
 *   plan.count(t), plan.digits(t), plan.tube(i, t) -> { levels[10], lit, on, haze, halo }, plan.events, plan.changes[i]
 */
export function createPlan(cfg) {
  const fps = cfg.fps;
  const CT = buildCountTimes(cfg);
  const times = CT.times;
  const count = (t) => upperBound(times, t);
  const digits = (t) => digitsOf(count(t));

  // per-tube change lists: [{ t, from, to }] — a tube changes when its digit of the count changes
  const changes = Array.from({ length: TUBE.n }, () => []);
  let prev = digitsOf(0);
  for (let k = 1; k < times.length; k++) {
    const d = digitsOf(k);
    for (let i = 0; i < TUBE.n; i++) if (d[i] !== prev[i]) changes[i].push({ t: times[k], from: prev[i], to: d[i], k });
    prev = d;
  }
  const cTimes = changes.map((L) => [-Infinity, ...L.map((c) => c.t)]);

  // strike: the tube fires its 0 cathode with a short seeded stutter (frame-quantised, so a pure table)
  const SD = cfg.strikeDur, nFlick = Math.round(SD * fps);
  const flick = cfg.strikes.map((_, i) => Array.from({ length: nFlick }, (_, f) => {
    const u = f / nFlick, h = hash01(cfg.seed, i, f);
    return clamp(0.25 + 0.75 * u + (h - 0.5) * 1.1 * (1 - u), 0.05, 1.15);
  }));
  const strikeLevel = (i, t) => {
    const s = cfg.strikes[i];
    if (t < s) return 0;
    const f = Math.floor((t - s) * fps + 1e-9);
    return f < nFlick ? flick[i][f] : 1;
  };

  // instantaneous glow of every cathode of tube i at time t (before the strike level and shutter)
  const rise = cfg.rise, fall = cfg.fall;
  const instant = (i, t, out) => {
    out.fill(0);
    const ct = cTimes[i], L = changes[i];
    const m = upperBound(ct, t); // number of changes so far
    // the current digit: since the last change (or since the strike, digit 0)
    const curDigit = m === 0 ? 0 : L[m - 1].to;
    const since = m === 0 ? cfg.strikes[i] : L[m - 1].t;
    out[curDigit] = m === 0 ? 1 : 1 - Math.exp(-(t - since) / rise);
    // the previous few cathodes, each dying away from the moment it was switched off
    for (let q = m - 1; q >= Math.max(0, m - 6); q--) {
      const c = L[q], onAt = q === 0 ? cfg.strikes[i] : L[q - 1].t;
      const lit = q === 0 ? 1 : 1 - Math.exp(-(c.t - onAt) / rise);
      const v = lit * Math.exp(-(t - c.t) / fall);
      if (v > out[c.from]) out[c.from] = v;
    }
    return out;
  };

  // camera shutter: when a tube changes faster than ~12 times a second, average the glow over the frame
  // interval (8 taps) so a rolling digit reads as a blur instead of strobing through every k-th numeral.
  const SH = cfg.shutter;
  const localInterval = (i, t) => {
    const ct = cTimes[i], m = upperBound(ct, t);
    const a = m >= 1 ? ct[m] : -Infinity, b = m + 1 < ct.length ? ct[m + 1] : Infinity;
    const c = m >= 2 ? ct[m - 1] : -Infinity;
    return Math.min(b - a, a - c);
  };
  const shutterW = (i, t) => {
    const I = localInterval(i, t);
    if (!(I < SH.from)) return 0;
    if (I <= SH.to) return 1;
    return (SH.from - I) / (SH.from - SH.to);
  };

  const tmp = new Float64Array(10), acc = new Float64Array(10);
  const breath = (t) => {
    const B = cfg.breathe;
    if (t <= B.t0 || t >= B.t1) return 0;
    const u = (t - B.t0) / (B.t1 - B.t0);
    return Math.sin(Math.PI * u) ** 2;
  };
  /** tube(i, t) -> { levels: number[10], lit, on, haze, halo, w } — the glow table the picture reads */
  const tube = (i, t) => {
    const on = strikeLevel(i, t);
    const levels = new Array(10).fill(0);
    if (on <= 0) return { levels, lit: -1, on: 0, haze: 0, halo: 0, w: 0 };
    const w = shutterW(i, t);
    acc.fill(0);
    if (w > 0) {
      const E = w / fps, TAPS = 8;
      for (let j = 0; j < TAPS; j++) {
        instant(i, t - (E * (j + 0.5)) / TAPS, tmp);
        for (let d = 0; d < 10; d++) acc[d] += tmp[d] / TAPS;
      }
    } else instant(i, t, acc);
    // a rolling tube must not glow brighter than a steady one: cap the summed cathode glow
    let raw = 0;
    for (let d = 0; d < 10; d++) raw += acc[d];
    const norm = raw > cfg.sumCap ? cfg.sumCap / raw : 1;
    let lit = 0, best = -1, sum = 0;
    for (let d = 0; d < 10; d++) {
      const v = Math.round(acc[d] * norm * on * 1e4) / 1e4;
      levels[d] = v; sum += v;
      if (v > best) { best = v; lit = d; }
    }
    const strikeFlash = t >= cfg.strikes[i] && t < cfg.strikes[i] + SD ? 1 - (t - cfg.strikes[i]) / SD : 0;
    return { levels, lit, on, haze: Math.min(1.3, sum) * (1 + 1.6 * strikeFlash), halo: 1 + cfg.breathe.amount * breath(t), w };
  };

  // ---------------------------------------------------------------- sound events (same table as the picture)
  const events = [];
  cfg.strikes.forEach((t, i) => events.push({ kind: "strike", t, tube: i }));
  for (let i = 0; i < TUBE.n; i++) {
    const L = changes[i];
    L.forEach((c, q) => {
      const gap = q === 0 ? 1 : c.t - L[q - 1].t;
      events.push({ kind: i === TUBE.n - 1 ? "tick" : "carry", t: c.t, tube: i, to: c.to, gap, k: c.k });
    });
  }
  events.push({ kind: "stop", t: cfg.fast.land });
  events.sort((a, b) => a.t - b.t || a.tube - b.tube);

  // ---------------------------------------------------------------- assertions (fail loudly in Node and Chrome)
  const final = cfg.final;
  if (count(cfg.fast.land) !== final) throw new Error(`tube-plan: count at land = ${count(cfg.fast.land)} != ${final}`);
  if (count(cfg.fast.land - 1 / fps) !== final - 1) throw new Error("tube-plan: the last count must land within one frame");
  if (count(1e9) !== final) throw new Error("tube-plan: count runs past final");
  for (let k = 2; k < times.length; k++) if (!(times[k] > times[k - 1])) throw new Error(`tube-plan: times not increasing at ${k}`);
  // medium phase never changes faster than every `min` frames (beat 3: no flicker aliasing)
  for (let k = cfg.slow.length + 2; k <= CT.kB; k++) {
    const gapF = Math.round((times[k] - times[k - 1]) * fps);
    if (gapF < cfg.medium.min) throw new Error(`tube-plan: medium step ${k} only ${gapF} frames`);
  }
  // the last three counts are slow enough to read (>= 3 frames apart)
  for (let k = final - 2; k <= final; k++) if (times[k] - times[k - 1] < 3 / fps - 1e-9) throw new Error(`tube-plan: landing count ${k} too fast`);

  return {
    cfg, times, count, digits, changes, tube, events, strikeLevel, localInterval, shutterW,
    kB: CT.kB, tB: CT.tB, kF: CT.kF, tF: CT.tF, peakRate: CT.peak, A: CT.A,
  };
}

/** fingerprint(plan, duration) -> short hex of the count times, the count per frame, every tube change and the lit
 *  cathode per frame (integer / table data only, so Node and Chrome must agree bit for bit). */
export function fingerprint(plan, duration = 15) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e5)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (let k = 1; k < plan.times.length; k++) mix(plan.times[k]);
  for (const L of plan.changes) for (const c of L) { mix(c.t); mix(c.to); }
  for (let f = 0; f <= duration * 30; f++) {
    const t = f / 30;
    mix(plan.count(t));
    for (let i = 0; i < TUBE.n; i++) mix(Math.round(plan.tube(i, t).lit));
  }
  return h.toString(16).padStart(8, "0");
}
