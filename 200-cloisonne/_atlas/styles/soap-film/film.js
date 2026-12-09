// styles/soap-film/film.js — the planner for "Soap Film". Pure: no THREE, no window, no DOM. Imports only kit/time.js.
// Imported by style.js (picture) AND by the demo's scene.config.js (sound), so both read one plan.
//
//   1. thinFilmTable(): reflected colour of a soap film (n = 1.33 in air, normal incidence) for thickness 0..hMax nm.
//      Two-interface Airy reflectance R(lambda, h) integrated over 380-780 nm (1 nm steps) against an analytic fit of
//      the CIE 1931 colour-matching functions (Wyman, Sloan & Shirley 2013), XYZ -> linear sRGB, white-balanced so a
//      flat reflector is (1,1,1), divided by the peak Airy reflectance. Computed once at load (~0.1 s).
//   2. createPlan(): every time-dependent quantity as a closed-form function of t — the wand's lift and tilt out of the
//      tray, the thickness field h(x, y, t) (drainage profile h ~ sqrt(depth below the top) shrinking exponentially in
//      time, plus seeded twirls and drifting waves that move analytically), the black front, the pop (a retracting rim
//      from one nucleation point), the droplets it sheds, drips into the tray, ripples, the inset — plus the event
//      list the SCORE is built from. Nothing steps.
// Loop-local frame: metres, origin at the loop centre, film in the local XY plane, +z faces the camera when upright.
import { clamp, ease, rng, beat } from "../../kit/time.js";

const PI = Math.PI;
const lerp = (a, b, u) => a + (b - a) * u;
const sstep = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

// ------------------------------------------------------------------------------------------------ the wand
/** The loop is a superellipse |x/a|^n + |y/b|^n = 1 (wide, so the film fills a 16:9 frame). */
export const LOOP = { a: 0.9, b: 0.5, n: 3.2, wire: 0.014 };

/** superellipse point at parameter u (0..1 round the loop, from +x counter-clockwise) */
export function loopPoint(u, L = LOOP) {
  const th = u * 2 * PI, c = Math.cos(th), s = Math.sin(th), e = 2 / L.n;
  return [L.a * Math.sign(c) * Math.pow(Math.abs(c), e), L.b * Math.sign(s) * Math.pow(Math.abs(s), e)];
}
/** superellipse "radius" f = |x/a|^n + |y/b|^n (1 on the wire) */
export const loopF = (x, y, L = LOOP) => Math.pow(Math.abs(x / L.a), L.n) + Math.pow(Math.abs(y / L.b), L.n);

// ------------------------------------------------------------------------------------------------ thin-film colour
const g3 = (x, mu, s1, s2) => { const s = x < mu ? s1 : s2; const d = (x - mu) / s; return Math.exp(-0.5 * d * d); };
function cmf(l) {
  return [
    1.056 * g3(l, 599.8, 37.9, 31.0) + 0.362 * g3(l, 442.0, 16.0, 26.7) - 0.065 * g3(l, 501.1, 20.4, 26.2),
    0.821 * g3(l, 568.8, 46.9, 40.5) + 0.286 * g3(l, 530.9, 16.3, 31.1),
    1.217 * g3(l, 437.0, 11.8, 36.0) + 0.681 * g3(l, 459.0, 26.0, 13.8),
  ];
}
const xyz2rgb = (X, Y, Z) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];

/**
 * thinFilmTable({ n, hMax, size }) -> { size, hMax, rgb: Float32Array(size*3) linear (1 = peak), bytes: Uint8Array(size*4)
 * gamma-2.2 encoded / enc, enc, at(h) -> [r,g,b] }. Thin films (< ~30 nm) reflect almost nothing: black.
 */
export function thinFilmTable({ n = 1.33, hMax = 9000, size = 2048, enc = 1.25 } = {}) {
  const r = (1 - n) / (1 + n), r2 = r * r, Rmax = (4 * r2) / ((1 + r2) * (1 + r2));
  const L = [], C = [];
  for (let l = 380; l <= 780; l += 1) { L.push(l); C.push(cmf(l)); }
  let W = [0, 0, 0];
  for (const c of C) { W[0] += c[0]; W[1] += c[1]; W[2] += c[2]; }
  const white = xyz2rgb(W[0], W[1], W[2]);
  const rgb = new Float32Array(size * 3), bytes = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const h = (i / (size - 1)) * hMax;
    let X = 0, Y = 0, Z = 0;
    for (let k = 0; k < L.length; k++) {
      const d = (4 * PI * n * h) / L[k], cd = Math.cos(d);
      const R = (2 * r2 * (1 - cd)) / (1 + r2 * r2 - 2 * r2 * cd);
      X += R * C[k][0]; Y += R * C[k][1]; Z += R * C[k][2];
    }
    const c = xyz2rgb(X, Y, Z);
    for (let j = 0; j < 3; j++) {
      const v = Math.max(0, c[j] / white[j] / Rmax);
      rgb[i * 3 + j] = v;
      bytes[i * 4 + j] = Math.round(255 * Math.pow(clamp(v / enc), 1 / 2.2));
    }
    bytes[i * 4 + 3] = 255;
  }
  const at = (h) => {
    const f = clamp(h / hMax) * (size - 1), i = Math.min(size - 2, Math.floor(f)), u = f - i;
    return [lerp(rgb[i * 3], rgb[i * 3 + 3], u), lerp(rgb[i * 3 + 1], rgb[i * 3 + 4], u), lerp(rgb[i * 3 + 2], rgb[i * 3 + 5], u)];
  };
  return { size, hMax, rgb, bytes, enc, at };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(o) -> plan. o (all optional; defaults are the demo's):
 *   lift: { t0, dur, y0, y1 }, tilt: { t0, dur }, drain: { H0, tau, Hinf, z0, edge, edgeW },
 *   twirl: { n, seed }, wave: {...}, black: { t0, dur, depth, hBlack }, pop: { t, x, y, v }, drops: { n, seed, g, drag },
 *   drips: [tf...], inset: { t0, t1 }, duration
 */
export function createPlan(o = {}) {
  const L = { ...LOOP, ...(o.loop ?? {}) };
  const D = o.duration ?? 15;
  const lift = { t0: 0.1, dur: 2.4, y0: -0.035, y1: 0.9, ...(o.lift ?? {}) };
  const tilt = { t0: 0.25, dur: 2.25, ...(o.tilt ?? {}) };
  const drain = { H0: 6000, tau: 5.4, Hinf: 200, z0: 0.03, edge: 1.4, edgeW: 0.045, ...(o.drain ?? {}) };
  const black = { t0: 12.0, dur: 1.45, depth: 0.33, hBlack: 8, ...(o.black ?? {}) };
  const pop = { t: 13.45, x: 0.1, y: 0.43, v: 2.4, wob: [0.035, 1.0, 0.018, 2.3], ...(o.pop ?? {}) };
  const table = thinFilmTable(o.table ?? {});

  // ---- wand pose (loop centre height, tilt about local x: -pi/2 = lying flat in the tray, 0 = upright facing +z)
  const pose = (t) => {
    const ul = ease.inOutCubic(beat(t, lift.t0, lift.dur));
    const ur = ease.inOutSine(beat(t, tilt.t0, tilt.dur));
    return { cy: lerp(lift.y0, lift.y1, ul), theta: (-PI / 2) * (1 - ur) };
  };
  /** loop-local point -> world (the wand sits at x = 0, z = 0) */
  const toWorld = (x, y, z, t) => {
    const p = pose(t), c = Math.cos(p.theta), s = Math.sin(p.theta);
    return [x, p.cy + y * c - z * s, y * s + z * c];
  };

  // ---- drainage: Hb(t) = Hinf + H0 e^(-t/tau) at the bottom; profile sqrt((z + z0)/(1 + z0)), z = depth below the top
  const Hb = (t) => drain.Hinf + drain.H0 * Math.exp(-t / drain.tau);

  // ---- seeded twirls: centre drifting down, swirl angle growing (gently early, strongly in beat 4)
  const R = rng(o.twirl?.seed ?? 127);
  const twirlDefs = [];
  for (let k = 0; k < 3; k++) {
    twirlDefs.push({
      x0: lerp(-0.55, 0.55, (k + R.range(0.15, 0.85)) / 3), y0: R.range(-0.05, 0.3),
      vx: R.range(-0.02, 0.02), vy: -R.range(0.018, 0.035),
      s: R.range(0.17, 0.27), A: R.sign() * R.range(1.5, 2.4),
    });
  }
  const swirlGrow = (t) => 0.3 * sstep(0.5, 6, t) + 0.7 * sstep(8.6, 12.2, t);
  const twirls = (t) => twirlDefs.map((d) => [d.x0 + d.vx * t, d.y0 + d.vy * t, d.s, d.A * swirlGrow(t)]);
  const wavePh = [R.range(0, 2 * PI), R.range(0, 2 * PI), R.range(0, 2 * PI), R.range(0, 2 * PI)];
  const waveAmp = (t) => 0.4 + 0.6 * sstep(8.6, 12, t);
  const blackPh = [R.range(0, 2 * PI), R.range(0, 2 * PI)];

  const blackFront = (t) => black.depth * ease.outCubic(beat(t, black.t0, black.dur));
  const popR = (t) => (t >= pop.t ? pop.v * (t - pop.t) : -1);
  const wob = (phi) => 1 + pop.wob[0] * Math.sin(5 * phi + pop.wob[1]) + pop.wob[2] * Math.sin(11 * phi + pop.wob[3]);

  /** warp(x, y, t) -> depth below the top z (0 top .. 1 bottom) after the twirls and waves (mirrored in the GLSL) */
  const depthAt = (x, y, t) => {
    let px = x, py = y;
    for (const [cx, cy, s, A] of twirls(t)) {
      const dx = px - cx, dy = py - cy, a = A * Math.exp(-(dx * dx + dy * dy) / (s * s));
      const c = Math.cos(a), sn = Math.sin(a);
      px = cx + dx * c - dy * sn; py = cy + dx * sn + dy * c;
    }
    let z = (L.b - py) / (2 * L.b);
    const w = waveAmp(t) * (0.3 + z);
    z += w * (0.03 * Math.sin(3.3 * px + 0.9 * t + wavePh[0]) + 0.017 * Math.sin(7.1 * px - 1.3 * t + wavePh[1]) + 0.012 * Math.sin(5.3 * py + 2.1 * px + 0.7 * t + wavePh[2]));
    return z;
  };
  /** thickness in nm at loop-local (x, y) and time t (mirrored in the GLSL) */
  const thickness = (x, y, t) => {
    const z = depthAt(x, y, t), zc = clamp(z, 0, 1.25);
    let h = Hb(t) * Math.sqrt((zc + drain.z0) / (1 + drain.z0));
    const e = Math.max(0, 1 - loopF(x, y, L));
    h *= 1 + drain.edge * Math.exp(-e / drain.edgeW);
    const zb = blackFront(t);
    const xi = x / L.a;
    const zbw = zb * (1 + 0.2 * Math.sin(5.3 * xi + blackPh[0]) + 0.1 * Math.sin(12.1 * xi + blackPh[1]));
    const wdt = Math.max(1e-3, Math.min(0.17, zb * 0.9));
    const S = zb > 0 ? sstep(zbw, zbw + wdt, z) : 1;
    return Math.max(black.hBlack, h * S);
  };

  // ---- droplets shed by the retracting rim
  const DR = { n: 640, seed: 1270, g: 1.5, drag: 1.1, ...(o.drops ?? {}) };
  const Rd = rng(DR.seed);
  const drops = [];
  while (drops.length < DR.n) {
    const x = Rd.range(-L.a, L.a), y = Rd.range(-L.b, L.b);
    if (loopF(x, y, L) > 0.93) continue;
    const dx = x - pop.x, dy = y - pop.y, d = Math.hypot(dx, dy) || 1e-6;
    const phi = Math.atan2(dy, dx);
    const ts = pop.t + d / (pop.v * wob(phi));
    const u = Rd.range(0.12, 0.6);
    const big = Rd.next() < 0.12;
    const r = big ? Rd.range(0.011, 0.016) : 0.0045 + 0.0075 * Rd.next() ** 2;
    const tint = table.at(thickness(x, y, pop.t - 0.02));
    drops.push({
      ox: x, oy: y, ts, r,
      vx: (dx / d) * u + Rd.range(-0.08, 0.08), vy: (dy / d) * u + Rd.range(0.02, 0.25), vz: Rd.range(0.1, 0.5),
      tint: tint.map((c) => Math.round(clamp((c / Math.max(1e-3, ...tint)) * 0.85 + 0.12, 0, 1) * 1000) / 1000),
    });
  }
  /** droplet i at t -> { x, y, z (loop-local), s (radius scale 0..1) } — drag-damped flight + gravity, closed form */
  const dropAt = (i, t) => {
    const d = drops[i], tau = t - d.ts;
    if (tau < 0) return { x: d.ox, y: d.oy, z: 0, s: 0 };
    const k = DR.drag, e = (1 - Math.exp(-k * tau)) / k;
    return {
      x: d.ox + d.vx * e, y: d.oy + d.vy * e - DR.g * (tau / k - e / k), z: d.vz * e,
      s: Math.min(1, tau / 0.05),
    };
  };

  // ---- drips: drops gathering on the wire's bottom edge in beat 1, falling into the tray
  const DP = { g: 9.8, grow: 0.45 };
  const drips = (o.drips ?? [{ x: -0.32, tf: 1.95 }, { x: 0.41, tf: 2.45 }, { x: 0.05, tf: 2.95 }, { x: -0.6, tf: 3.5 }]).map((d) => {
    const yb = toWorld(d.x, -L.b * Math.pow(1 - Math.pow(Math.abs(d.x / L.a), L.n), 1 / L.n) - L.wire * 0.9, 0, d.tf);
    const fall = Math.sqrt((2 * Math.max(0.02, yb[1])) / DP.g);
    return { x: d.x, tf: d.tf, top: yb, impact: d.tf + fall };
  });
  /** drip j at t -> { p: world [x,y,z], s } */
  const dripAt = (j, t) => {
    const d = drips[j];
    if (t < d.tf - DP.grow || t > d.impact) return { p: d.top, s: 0 };
    if (t < d.tf) { const u = (t - (d.tf - DP.grow)) / DP.grow; return { p: [d.top[0], d.top[1] - 0.004 * u, d.top[2]], s: u }; }
    const tau = t - d.tf;
    return { p: [d.top[0], d.top[1] - 0.5 * DP.g * tau * tau, d.top[2]], s: 1 };
  };

  // ---- ripples on the tray (the wand leaving the liquid, drips landing): world xz, start, amplitude
  const rings = [
    { x: 0.0, z: 0.05, t0: 0.55, amp: 1.0 },
    { x: -0.62, z: 0.2, t0: 0.85, amp: 0.8 },
    { x: 0.62, z: 0.25, t0: 0.95, amp: 0.8 },
    { x: 0.0, z: 0.45, t0: 1.25, amp: 0.9 },
    ...drips.map((d) => ({ x: d.top[0], z: d.top[2], t0: d.impact, amp: 0.6 })),
  ].slice(0, 8);

  // ---- the cutaway inset (beat 2)
  const IN = { t0: 3.3, inDur: 0.35, t1: 5.65, outDur: 0.35, ...(o.inset ?? {}) };
  const insetOn = (t) => Math.min(ease.outCubic(beat(t, IN.t0, IN.inDur)), 1 - ease.inCubic(beat(t, IN.t1 - IN.outDur, IN.outDur)));

  // ---- events (the SCORE is built from these)
  const events = [
    { kind: "lift", t: lift.t0, dur: lift.dur },
    { kind: "emerge", t: 0.75, dur: 1.2 },
    ...drips.map((d, k) => ({ kind: "drip", t: d.impact, k })),
    { kind: "insetIn", t: IN.t0, dur: IN.inDur },
    { kind: "drain", t: IN.t0 + 0.5, dur: 2.0 },
    { kind: "insetOut", t: IN.t1 - IN.outDur, dur: IN.outDur },
    { kind: "bands", t: 6.0, dur: 2.6 },
    { kind: "push", t: 9.0, dur: 3.0 },
    { kind: "blacken", t: black.t0, dur: pop.t - black.t0 },
    { kind: "pop", t: pop.t },
  ];
  // the rim crossing the film: crackle ticks while it runs (from the pop's own speed, not from droplet sampling)
  const far = Math.hypot(L.a + Math.abs(pop.x), L.b + Math.abs(pop.y));
  const cross = far / pop.v;
  for (let k = 0; k < 9; k++) events.push({ kind: "crackle", t: pop.t + 0.03 + (k / 8) * cross * 0.95, k });
  // droplets landing in the tray below (y world = 0) before the end: a light patter
  const landings = [];
  for (let i = 0; i < drops.length && landings.length < 14; i += 7) {
    const d = drops[i], k = DR.drag, y0 = lift.y1 + d.oy;
    // sample the closed form at 1/240 s for the first crossing of the liquid (Node-side only; the picture never asks)
    for (let tau = 0; tau < D - d.ts; tau += 1 / 240) {
      const e = (1 - Math.exp(-k * tau)) / k;
      if (y0 + d.vy * e - DR.g * (tau / k - e / k) <= 0) { landings.push(Math.round((d.ts + tau) * 1000) / 1000); break; }
    }
  }
  landings.sort((a, b) => a - b).forEach((t, k) => { if (t < D - 0.15) events.push({ kind: "patter", t, k }); });
  events.sort((a, b) => a.t - b.t);

  return {
    loop: L, duration: D, table, pose, toWorld, Hb, twirls, waveAmp, wavePh, blackPh, blackFront, popR, pop, wob,
    drain, black, depthAt, thickness, drops, dropAt, drips, dripAt, rings, insetOn, inset: IN, events, cross,
  };
}

/** fingerprint(plan) -> short hex of every event time (rounded to 1e-6): print it in Node and in the page */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e6) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  plan.drips.forEach((d) => mix(d.impact));
  return (h >>> 0).toString(16).padStart(8, "0") + "-" + plan.events.length;
}
