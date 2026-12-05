// styles/bioluminescence/glow.js — the planner for "Bioluminescence". Pure, Node-safe, seeded: no THREE, no window.
// Imported by style.js (picture) and by the demo's scene.config.js (camera keys, sound cues), so the picture and the
// sound read one plan.
//
// Model. Every disturber (a wave line, a skipped pebble, a fish, a boat hull) follows a precomputed path and is sampled
// at fixed times. Each sample becomes a glow STAMP: intensity(t) = strength x rise(age) x exp(-age / tau), age = t - t0,
// with a kernel that grows (r0 + grow (1 - e^(-age/0.8))) and may drift (v tauV (1 - e^(-age/tauV))). The glow at a
// point is the sum over stamps (additive blending does the sum). SPARKLES are single flashing points (fast rise,
// exp decay) seeded around the same samples. Wave swash and breaking crests use the same wave table analytically in the
// water and sand shaders (waveArrive / waveEnv below are mirrored in GLSL). Plankton specks (macro world) flash once at
// the time a swirl's core passes closest; they also turn about the swirl's tangent near that time.
import { rng, clamp } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";

const PI = Math.PI;

// ---------------------------------------------------------------- the cove
export const shoreZ = (S, x) => S.z0 - S.k * x * x;
/** sand height at (x, z): slope + rise above the waterline, `under` slope below it, plus seeded noise. */
export function sandY(S, x, z) {
  const d = z - shoreZ(S, x);
  const base = d >= 0 ? S.slope * d + S.rise * d * d : S.under * d;
  const n = (fbm2(x * 0.11 + 31, z * 0.11 + 17, { seed: S.seed, octaves: 3 }) - 0.5) * 2 * S.noise * clamp(d / 3, 0, 1);
  return base + n;
}

// ---------------------------------------------------------------- waves (mirrored in GLSL: keep in step)
/** run-up envelope: fast rise to the full reach at u = .3, slow cosine ebb to 0 at u = 1. */
export function waveEnv(u) {
  if (u <= 0 || u >= 1) return 0;
  if (u < 0.3) { const a = 1 - u / 0.3; return 1 - a * a; }
  return 0.5 + 0.5 * Math.cos((PI * (u - 0.3)) / 0.7);
}
/** time the wave reaches the waterline at x (breaks sweep along the shore from xs). */
export const waveArrive = (w, x) => w.t0 + Math.abs(x - w.xs) * w.sweep;
/** u for which the rising front first reaches fraction f of the reach. */
export const riseU = (f) => 0.3 * (1 - Math.sqrt(1 - clamp(f, 0, 0.9999)));

/** wave table -> uniform-ready rows (max 3). */
export function waveUniforms(waves) {
  const w0 = [], w1 = [], w2 = [];
  for (let i = 0; i < 3; i++) {
    const w = waves[i] ?? { t0: 1e4, dur: 1, reach: 0, sweep: 0, xs: 0, glow: 0, tau: 1, speed: 1, A: 0, breakDist: 1, width: 1, foam: 0 };
    w0.push([w.t0, w.dur, w.reach, w.sweep]);
    w1.push([w.xs, w.glow, w.tau, w.speed]);
    w2.push([w.A, w.breakDist, w.width, w.foam]);
  }
  return { w0, w1, w2 };
}

/** glow stamps + sparkles for every wave: a bright stamp on the break line as it breaks, sparkles up the swash. */
export function planWaves(waves, S, { x0 = -40, x1 = 40, step = 0.45, seed = 1 } = {}) {
  const R = rng(seed);
  const stamps = [], sparkles = [];
  for (const w of waves) {
    for (let x = x0; x <= x1 + 1e-6; x += step) {
      const tA = waveArrive(w, x), zs = shoreZ(S, x);
      const jx = x + R.range(-0.2, 0.2);
      // the breaking crest: a short-lived bright stamp just off the waterline, drifting shoreward
      stamps.push({ x: jx, z: zs - w.breakDist * 0.35 + R.range(-0.3, 0.3), y: 0.06, t0: tA - 0.12, kind: 0, s: w.glow * R.range(0.18, 0.3),
        r0: 0.55 * w.stampR, grow: 0.7 * w.stampR, tau: w.tau * 0.8, vx: 0, vz: 1.4, tv: 0.6, g: 0 });
      // sparkles: on the crest, then up the swash as the front reaches them
      const nSp = Math.round(w.sparkles * step);
      for (let k = 0; k < nSp; k++) {
        const f = Math.pow(R.next(), 0.8) * 0.95;
        const d = f * w.reach;
        const zz = zs + d;
        const xx = x + R.range(-step / 2, step / 2);
        const tf = tA + riseU(f) * w.dur + R.range(0, 0.08);
        sparkles.push({ x: xx, y: sandY(S, xx, zz) + 0.03, z: zz, tf, b: w.glow * R.range(0.5, 1.2), size: R.range(0.035, 0.07),
          tau: R.range(0.25, 0.6) * (w.tau / 0.9), vx: 0, vz: 0, tv: 0, vy: 0, g: 0 });
      }
      const nCr = Math.round(w.crestSparkles * step);
      for (let k = 0; k < nCr; k++) {
        const c = R.range(0, w.breakDist);   // breaking zone: off the waterline
        const xx = x + R.range(-step / 2, step / 2);
        sparkles.push({ x: xx, y: 0.08, z: shoreZ(S, xx) - c, tf: tA - c / w.speed + R.range(0, 0.06), b: w.glow * R.range(0.6, 1.3),
          size: R.range(0.04, 0.08), tau: R.range(0.3, 0.7), vx: 0, vz: 0.8, tv: 0.5, vy: 0, g: 0 });
      }
    }
  }
  return { stamps, sparkles };
}

// ---------------------------------------------------------------- the skipped pebble
/** contacts [{ t, x, z, s }] + entry { t, from:[x,y,z] } -> pose(t) and the glow it leaves. */
export function planSkip({ entry, contacts, sink = 0.35, seed = 2 }) {
  const R = rng(seed);
  const stamps = [], sparkles = [];
  for (const [i, c] of contacts.entries()) {
    const s = c.s;
    // expanding ring + bright core
    stamps.push({ x: c.x, z: c.z, y: 0.05, t0: c.t, kind: 1, s: 1.15 * s, r0: 0.12, grow: 1.5 + 0.6 * s, tau: 1.0, vx: 0, vz: 0, tv: 0, g: 0 });
    stamps.push({ x: c.x, z: c.z, y: 0.055, t0: c.t, kind: 0, s: 1.6 * s, r0: 0.35, grow: 0.5, tau: 0.45, vx: 0, vz: 0, tv: 0, g: 0 });
    // ring sparkles ride the ring outward (same displacement law as the ring radius)
    const n = Math.round(40 * s);
    for (let k = 0; k < n; k++) {
      const a = R.range(0, 2 * PI), rr = (1.5 + 0.6 * s) * R.range(0.75, 1.05);
      sparkles.push({ x: c.x + Math.cos(a) * 0.12, y: 0.07, z: c.z + Math.sin(a) * 0.12, tf: c.t + R.range(0, 0.12), b: R.range(0.7, 1.3) * s,
        size: R.range(0.04, 0.08), tau: R.range(0.35, 0.8), vx: (Math.cos(a) * rr) / 0.8, vz: (Math.sin(a) * rr) / 0.8, tv: 0.8, vy: 0, g: 0 });
    }
    // glowing splash droplets (parabolic, they light where they fall back)
    const nd = Math.round(14 * s);
    for (let k = 0; k < nd; k++) {
      const a = R.range(0, 2 * PI), sp = R.range(0.4, 1.2);
      sparkles.push({ x: c.x, y: 0.06, z: c.z, tf: c.t, b: R.range(0.6, 1.0) * s, size: R.range(0.03, 0.05), tau: 0.5,
        vx: Math.cos(a) * sp * 0.5, vz: Math.sin(a) * sp * 0.5, tv: 0.5, vy: R.range(1.6, 2.8) * s, g: 0 });
    }
    void i;
  }
  const keys = [{ t: entry.t, p: entry.from }, ...contacts.map((c) => ({ t: c.t, p: [c.x, 0, c.z] }))];
  /** pebble pose: parabolic hops between contacts (height from hop length), sinking after the last one. */
  function pose(t) {
    if (t < keys[0].t) return { visible: false, p: keys[0].p, spin: 0 };
    for (let k = 0; k + 1 < keys.length; k++) {
      const a = keys[k], b = keys[k + 1];
      if (t <= b.t) {
        const u = (t - a.t) / (b.t - a.t);
        const L = Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]);
        const h = k === 0 ? 0 : 0.12 * L;
        const y = a.p[1] + (b.p[1] - a.p[1]) * u + 4 * h * u * (1 - u);
        return { visible: true, p: [a.p[0] + (b.p[0] - a.p[0]) * u, y, a.p[2] + (b.p[2] - a.p[2]) * u], spin: t * 40 };
      }
    }
    const last = keys[keys.length - 1];
    const age = t - last.t;
    return { visible: age < sink, p: [last.p[0], -age * 0.6, last.p[2]], spin: t * 40 };
  }
  return { stamps, sparkles, pose, contacts };
}

// ---------------------------------------------------------------- paths (uniform Catmull-Rom in xz, arc-length table)
export function makePath(ctrl, samples = 600) {
  const pts = [];
  const P = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const n = Math.ceil(samples / (ctrl.length - 1));
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = u * u, u3 = u2 * u;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  pts.push(ctrl[ctrl.length - 1].slice());
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = cum[cum.length - 1];
  function at(s) {
    const ss = clamp(s, 0, length);
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= ss) lo = m; else hi = m; }
    const seg = cum[hi] - cum[lo] || 1, u = (ss - cum[lo]) / seg;
    const a = pts[lo], b = pts[hi];
    const tx = (b[0] - a[0]) / seg, tz = (b[1] - a[1]) / seg, tl = Math.hypot(tx, tz) || 1;
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx: tx / tl, tz: tz / tl };
  }
  return { pts, cum, length, at };
}

// ---------------------------------------------------------------- the fish school
/** n fish split between paths; each has a lag behind the leader, a lateral offset with a slow wobble and a tail phase. */
export function planSchool({ paths, n = 36, speed = 6, t0 = 6, t1 = 12, lag = [0, 4], off = 1.6, dt = 1 / 30, seed = 3,
  stamp = { s: 0.55, r0: 0.3, grow: 0.45, tau: 2.4 }, sparklesPer = 1 }) {
  const R = rng(seed);
  const P = paths.map((c) => makePath(c));
  const fish = [];
  for (let i = 0; i < n; i++) {
    fish.push({ path: i % P.length, lag: R.range(lag[0], lag[1]), off: R.range(-off, off), wob: R.range(0.2, 0.5), ph: R.range(0, 2 * PI),
      fw: R.range(0.5, 0.9), size: R.range(0.85, 1.15), sp: speed * R.range(0.96, 1.04) });
  }
  function pose(i, t) {
    const f = fish[i], path = P[f.path];
    const s = (t - t0) * f.sp - f.lag;
    if (s < 0 || s > path.length) return null;
    const a = path.at(s);
    const o = f.off + f.wob * Math.sin(f.fw * t * 2 * PI * 0.35 + f.ph);
    const nx = -a.tz, nz = a.tx;
    return { x: a.x + nx * o, z: a.z + nz * o, hx: a.tx, hz: a.tz, tail: Math.sin(t * 14 + f.ph) * 0.35, size: f.size };
  }
  const stamps = [], sparkles = [];
  const steps = Math.round((t1 - t0) / dt);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k <= steps; k++) {
      const t = t0 + k * dt, p = pose(i, t);
      if (!p) continue;
      stamps.push({ x: p.x, z: p.z, y: 0.05, t0: t, kind: 0, s: stamp.s * R.range(0.8, 1.15), r0: stamp.r0, grow: stamp.grow, tau: stamp.tau, vx: 0, vz: 0, tv: 0, g: 1 });
      for (let q = 0; q < sparklesPer; q++) {
        sparkles.push({ x: p.x + R.range(-0.45, 0.45), y: 0.07, z: p.z + R.range(-0.45, 0.45), tf: t + R.range(0, 0.2), b: R.range(0.5, 1.2),
          size: R.range(0.05, 0.1), tau: R.range(0.4, 1.1), vx: 0, vz: 0, tv: 0, vy: 0, g: 1 });
      }
    }
  }
  return { fish, paths: P, pose, stamps, sparkles, n };
}

// ---------------------------------------------------------------- the boat hull
/** a straight-ish run from `from` heading `dir` at `speed`; V-wake stamps from both bow shoulders, a stern wash. */
export function planBoat({ from, dir, speed = 6, t0 = 9.6, t1 = 12, len = 4.4, beam = 1.5, dt = 1 / 30, seed = 4, curve = 0 }) {
  const R = rng(seed);
  const dl = Math.hypot(dir[0], dir[1]);
  const h0 = [dir[0] / dl, dir[1] / dl];
  function pose(t) {
    const tt = Math.max(0, t - t0);
    const ang = Math.atan2(h0[0], h0[1]) + curve * tt;
    const hx = Math.sin(ang), hz = Math.cos(ang);
    // heading turns slowly (curve rad/s): integrate the closed form of a circular arc
    let x, z;
    if (Math.abs(curve) < 1e-6) { x = from[0] + h0[0] * speed * tt; z = from[1] + h0[1] * speed * tt; }
    else {
      const a0 = Math.atan2(h0[0], h0[1]), r = speed / curve;
      x = from[0] + r * (Math.cos(a0) - Math.cos(ang)); z = from[1] - r * (Math.sin(a0) - Math.sin(ang));
    }
    return { x, z, hx, hz, yaw: ang, bob: 0.03 * Math.sin(t * 3.1), roll: 0.03 * Math.sin(t * 2.3 + 1) };
  }
  const stamps = [], sparkles = [];
  const steps = Math.round((t1 - t0) / dt);
  for (let k = 0; k <= steps; k++) {
    const t = t0 + k * dt, p = pose(t);
    const nx = -p.hz, nz = p.hx;   // left normal
    for (const side of [-1, 1]) {
      const bx = p.x + p.hx * len * 0.3 + nx * side * beam * 0.42, bz = p.z + p.hz * len * 0.3 + nz * side * beam * 0.42;
      // V arms: spread sideways and fall back a little
      stamps.push({ x: bx, z: bz, y: 0.05, t0: t, kind: 0, s: 0.36, r0: 0.2, grow: 0.35, tau: 1.9, vx: nx * side * 1.7 - p.hx * 0.3, vz: nz * side * 1.7 - p.hz * 0.3, tv: 1.3, g: 1 });
      for (let q = 0; q < 2; q++) {
        sparkles.push({ x: bx + R.range(-0.2, 0.2), y: 0.07, z: bz + R.range(-0.2, 0.2), tf: t + R.range(0, 0.15), b: R.range(0.7, 1.4), size: R.range(0.06, 0.11),
          tau: R.range(0.5, 1.2), vx: nx * side * R.range(1.2, 2.0), vz: nz * side * R.range(1.2, 2.0), tv: 1.3, vy: 0, g: 1 });
      }
    }
    // stern wash
    const sx = p.x - p.hx * len * 0.5, sz = p.z - p.hz * len * 0.5;
    stamps.push({ x: sx, z: sz, y: 0.05, t0: t, kind: 0, s: 0.12, r0: 0.45, grow: 0.8, tau: 1.6, vx: 0, vz: 0, tv: 0, g: 1 });
    sparkles.push({ x: sx + R.range(-0.5, 0.5), y: 0.07, z: sz + R.range(-0.5, 0.5), tf: t + R.range(0, 0.2), b: R.range(0.6, 1.2), size: R.range(0.06, 0.1),
      tau: R.range(0.5, 1.2), vx: 0, vz: 0, tv: 0, vy: 0, g: 1 });
  }
  return { pose, stamps, sparkles, len, beam };
}

// ---------------------------------------------------------------- plankton (macro world, local coordinates)
/** specks in the camera's view volume (half extra near the swirl's path); each gets its closest approach to the swirl. */
export function planPlankton({ n = 3200, nNear = 3000, cam = [0, 0, 9], fov = 48, aspect = 16 / 9, depth = [2.5, 30], swirl, R0 = 2.8, seed = 5 }) {
  const R = rng(seed);
  const path = swirl.ctrl;   // 3D control points, uniform CR, timed linearly between t0 and t1
  const N = 400, pts = [];
  const P = (i) => path[Math.max(0, Math.min(path.length - 1, i))];
  for (let j = 0; j <= N; j++) {
    const g = (j / N) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(g)), u = g - i;
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), u2 = u * u, u3 = u2 * u;
    const f = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
    pts.push([f(0), f(1), f(2)]);
  }
  const cum = [0];
  for (let j = 1; j <= N; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]));
  const L = cum[N];
  const timeAt = (j) => swirl.t0 + (cum[j] / L) * (swirl.t1 - swirl.t0);
  const th = Math.tan((fov * PI) / 360);
  const specks = [];
  const add = (p) => {
    // closest approach to the swirl path
    let best = 1e9, bj = 0;
    for (let j = 0; j <= N; j += 2) {
      const q = pts[j], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (d < best) { best = d; bj = j; }
    }
    for (let j = Math.max(0, bj - 2); j <= Math.min(N, bj + 2); j++) {
      const q = pts[j], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (d < best) { best = d; bj = j; }
    }
    const d = Math.sqrt(best), jn = Math.min(N, bj + 1), jp = Math.max(0, bj - 1);
    const T = [pts[jn][0] - pts[jp][0], pts[jn][1] - pts[jp][1], pts[jn][2] - pts[jp][2]], tl = Math.hypot(...T) || 1;
    const near = d < R0;
    specks.push({ p, tc: timeAt(bj), c: pts[bj], T: [T[0] / tl, T[1] / tl, T[2] / tl], fall: Math.exp(-((d / R0) ** 2)),
      flash: near ? (1 - d / R0) * 0.7 + 0.3 * R.next() : 0, size: R.range(0.035, 0.075), tone: R.range(0.6, 1.1) });
  };
  for (let i = 0; i < n; i++) {
    const dd = depth[0] + (depth[1] - depth[0]) * Math.sqrt(R.next());
    const hy = dd * th * 1.12, hx = hy * aspect;
    add([cam[0] + R.range(-hx, hx), cam[1] + R.range(-hy, hy), cam[2] - dd]);
  }
  for (let i = 0; i < nNear; i++) {
    const j = R.int(0, N), q = pts[j];
    const r = R0 * 1.15 * Math.sqrt(R.next()), a = R.range(0, 2 * PI), b = R.range(-1, 1);
    const sb = Math.sqrt(1 - b * b);
    add([q[0] + r * sb * Math.cos(a), q[1] + r * sb * Math.sin(a), q[2] + r * b]);
  }
  return { specks, path: pts, length: L, flashes: specks.filter((s) => s.flash > 0).length };
}

/** short text fingerprint of the plan's key numbers (compare Node vs page when debugging). */
export function fingerprint(...lists) {
  let h = 2166136261 >>> 0;
  for (const list of lists) for (const o of list) {
    const v = Math.round((o.t0 ?? o.tf ?? o.tc ?? 0) * 1000) ^ Math.round((o.x ?? o.p?.[0] ?? 0) * 1000);
    h = Math.imul(h ^ v, 16777619) >>> 0;
  }
  return h.toString(16);
}
