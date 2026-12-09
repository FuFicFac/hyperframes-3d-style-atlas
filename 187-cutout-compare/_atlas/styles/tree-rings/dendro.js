// styles/tree-rings/dendro.js — the tree-rings planner. Pure: no THREE, no window, no DOM (imports only kit/time.js).
// Imported by style.js (picture: the same numbers become shader uniforms) and by the demo's scene.config.js (camera,
// sound), so picture and sound read ONE plan.
//
// Frame: slice-local, metres. Origin = centre of the slice's base, y up; the sawn face is the plane y = SLICE.H.
// Angles theta are measured in the xz plane from +x toward +z (theta = atan2(z, x)).
//
// Growth model (art-directed, seeded; not a biological simulation):
//   * a table of yearly ring widths WIDTHS[1..N] (metres): wide juvenile years, a seeded middle, one wet run then a
//     dry run (the rain-gauge years), a fire year, recovery. C[k] = pith + sum of widths = mean outer radius of ring k.
//   * ring k's boundary at angle theta: R0_k(theta) = C[k] (1 + wob(theta)) + J_k sin(2 theta + phi_k)
//       wob = four low-frequency harmonics (eccentric, not a circle), J_k = a small per-ring wobble.
//   * the fire (year F, at angle FIRE.theta): the cambium dies on an arc of half-width FIRE.halfWidth. For k > F the
//     open wound narrows by FIRE.halfWidth / FIRE.closeYears per year; inside it a ring cannot grow:
//       c_k(theta) = smoothstep(delta_k, delta_k + edge, |theta - thetaF|),  delta_k = halfWidth (1 - (k - F) / closeYears)
//       R_k = R_F + (R0_k + lip_k - R_F) c_k   (lip_k = a callus roll at the wound edge while it is open)
//     so later rings dive onto the scar at the wound's edges (they curl round it) and close over it once delta_k < 0.
//   * every boundary is clamped R_k >= R_{k-1} (rings never cross). The GLSL in style.js mirrors ringRadii() 1:1.
//   * years(t): a monotone cubic through hand-set keys; ring k is drawn only when k <= years(t) (outward only).
import { clamp } from "../../kit/time.js";

export const N = 40;
export const SLICE = {
  H: 0.07,          // slice thickness (m)
  pith: 0.0028,     // pith radius
  barkMax: 0.017,   // outer bark thickness on the grown trunk
  barkFrac: 0.26,   // bark thickness as a fraction of the radius while the stem is thin
  innerBark: 0.0024,
};
export const WET = [20, 21, 22, 23];
export const DRY = [24, 25, 26, 27];
export const RUN = [...WET, ...DRY];
export const FIRE = { year: 29, theta: Math.PI / 2, halfWidth: 0.36, edge: 0.15, closeYears: 6.4, lip: 0.55 };
export const PIN = { theta: 0.0, decades: [10, 20, 30] };
/** wob harmonics: [n, amplitude, phase] (fractions of the radius) */
export const WOB = [[1, 0.045, 3.6], [2, 0.03, 0.4], [3, 0.016, 2.2], [5, 0.007, 4.1]];

// ---------------------------------------------------------------------------------------- the ring-width table
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = mulberry(158);
const MM = 0.001;
/** WIDTHS[k] (k = 1..N) in metres; WIDTHS[0] = 0 */
export const WIDTHS = [0];
for (let k = 1; k <= N; k++) {
  let w;
  if (k <= 6) w = 12.5 - k * 0.25 + (R() - 0.5) * 1.2;           // juvenile: wide
  else if (k < 20) w = 8.6 + (R() - 0.5) * 3.6;                   // seeded ordinary years
  else if (WET.includes(k)) w = [12.6, 13.4, 12.8, 11.8][k - 20]; // wet run
  else if (DRY.includes(k)) w = [4.4, 3.8, 4.1, 4.6][k - 24];     // dry run
  else if (k <= 29) w = 7.2 + (R() - 0.5) * 1.2;
  else if (k <= 37) w = 7.4 + (R() - 0.5) * 1.6;                   // recovery after the fire
  else w = 6.2 + (R() - 0.5) * 1.0;
  WIDTHS.push(Math.round(w * 100) / 100 * MM);
}
/** C[k] = mean outer radius of ring k; C[0] = pith */
export const C = [SLICE.pith];
for (let k = 1; k <= N; k++) C.push(C[k - 1] + WIDTHS[k]);
/** per-ring wobble: amplitude (m) and phase */
export const JA = [0], JP = [0];
for (let k = 1; k <= N; k++) { JA.push(WIDTHS[k] * 0.16); JP.push(R() * Math.PI * 2); }

export const wob = (th) => WOB.reduce((s, [n, a, p]) => s + a * Math.cos(n * th - p), 0);
export const WOB_MAX = WOB.reduce((s, h) => s + h[1], 0);
const TAU = Math.PI * 2;
export const angDist = (a, b) => { let d = (a - b + Math.PI) % TAU; if (d < 0) d += TAU; return Math.abs(d - Math.PI); };
const sstep = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

/** wound closure factor c_k(theta) (1 = normal growth, 0 = no growth inside the open wound) */
export function closure(k, th) {
  if (k <= FIRE.year) return 1;
  const d = FIRE.halfWidth * (1 - (k - FIRE.year) / FIRE.closeYears);
  return sstep(d, d + FIRE.edge, angDist(th, FIRE.theta));
}
/** callus lip of ring k at theta (metres), only while the wound is open */
export function lip(k, th) {
  if (k <= FIRE.year) return 0;
  const d = FIRE.halfWidth * (1 - (k - FIRE.year) / FIRE.closeYears);
  if (d <= 0) return 0;
  const x = (angDist(th, FIRE.theta) - d - FIRE.edge * 0.5) / (FIRE.edge * 0.7);
  return FIRE.lip * WIDTHS[k] * Math.exp(-x * x) * Math.min(1, d / (FIRE.halfWidth * 0.25));
}

/** ringRadii(theta) -> Float64Array(N + 1): boundary radii R_0 (pith) .. R_N at theta (the shader's loop) */
export function ringRadii(th) {
  const out = new Float64Array(N + 1);
  const W = 1 + wob(th);
  out[0] = C[0] * W;
  let RF = 0;
  for (let k = 1; k <= N; k++) {
    const R0 = C[k] * W + JA[k] * Math.sin(2 * th + JP[k]);
    let r = k <= FIRE.year ? R0 : RF + (R0 + lip(k, th) - RF) * closure(k, th);
    r = Math.max(r, out[k - 1]);
    out[k] = r;
    if (k === FIRE.year) RF = r;
  }
  return out;
}

/** barkAt(Y) -> outer bark thickness when `Y` years have grown (thin stems have thin bark) */
export const barkAt = (Y) => Math.min(SLICE.barkMax, SLICE.barkFrac * (C[0] + meanOuter(Y)) * 0.5 + 0.0015);
/** mean outer wood radius at Y years (no wobble) */
export function meanOuter(Y) {
  const y = clamp(Y, 0, N), n = Math.min(N - 1, Math.floor(y)), f = y - n;
  return C[n] + (C[n + 1] - C[n]) * f;
}
/** outerAt(Y, theta) -> wood radius at theta when Y years have grown (the growing ring cut at its fraction) */
export function outerAt(Y, th, radii = ringRadii(th)) {
  const y = clamp(Y, 0, N), n = Math.min(N - 1, Math.floor(y)), f = y - n;
  return radii[n] + (radii[n + 1] - radii[n]) * f;
}
/** envelope(Y) -> a radius that contains the whole slice incl. bark at Y (for framing) */
export const envelope = (Y) => meanOuter(Y) * (1 + WOB_MAX) + barkAt(Y) + 0.002;

// ---------------------------------------------------------------------------------------- years(t)
function monotoneCubic(keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx.push(xs[i + 1] - xs[i]); m.push((ys[i + 1] - ys[i]) / dx[i]); }
  const tan = new Array(n);
  tan[0] = m[0]; tan[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) tan[i] = 0;
    else { const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]; tan[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]); }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = dx[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * tan[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * tan[i + 1];
  };
}

/**
 * createGrowth({ keys, duration }) -> plan
 *   keys: [[t, years], ...], t strictly increasing, years non-decreasing, ending at N.
 *   plan.yearsAt(t), plan.ringTimes[k] (time ring k completes), plan.fireT, plan.closeT (wound closed),
 *   plan.events: [{ kind: "ring", t, k, width, wet, dry } | { kind: "fire", t } | { kind: "close", t } | { kind: "age", t }]
 */
export function createGrowth({ keys, duration = 15 }) {
  for (let i = 1; i < keys.length; i++) if (!(keys[i][0] > keys[i - 1][0] && keys[i][1] >= keys[i - 1][1])) throw new Error("dendro: keys must increase");
  const yearsAt = monotoneCubic(keys);
  const timeOf = (Y) => {
    if (yearsAt(duration) < Y - 1e-9) return Infinity;
    let lo = 0, hi = duration;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (yearsAt(m) < Y) lo = m; else hi = m; }
    return Math.round(hi * 1e4) / 1e4;
  };
  const ringTimes = [0];
  for (let k = 1; k <= N; k++) ringTimes.push(k <= yearsAt(0) ? 0 : timeOf(k));
  const fireT = ringTimes[FIRE.year];
  const closeT = timeOf(FIRE.year + FIRE.closeYears);
  const events = [];
  for (let k = 1; k <= N; k++) if (ringTimes[k] > 0 && ringTimes[k] <= duration) events.push({ kind: "ring", t: ringTimes[k], k, width: WIDTHS[k], wet: WET.includes(k), dry: DRY.includes(k) });
  events.push({ kind: "fire", t: fireT }, { kind: "close", t: closeT });
  events.sort((a, b) => a.t - b.t);
  return { keys, duration, yearsAt, timeOf, ringTimes, fireT, closeT, events };
}

/** pinAt(plan, t) -> counter pin: { x, z, count } sitting in the middle of the newest ring on PIN.theta */
export function counterPin(Y) {
  const th = PIN.theta, radii = ringRadii(th);
  const r = outerAt(Math.max(0.5, Y - 0.5), th, radii);
  return { x: r * Math.cos(th), z: r * Math.sin(th), count: Math.floor(Y + 1e-6) };
}
/** decade pin k: middle of ring k on PIN.theta */
export function decadePin(k) {
  const th = PIN.theta, radii = ringRadii(th);
  const r = 0.5 * (radii[k - 1] + radii[k]);
  return { x: r * Math.cos(th), z: r * Math.sin(th) };
}

/** fingerprint(plan) -> short hex over the width table and ring times (Node and page must agree) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  for (let k = 0; k <= N; k++) { mix(C[k] * 100); mix(JP[k]); mix(plan.ringTimes[k]); }
  for (const th of [0, 1, 1.5708, 2, 3, 4, 5]) ringRadii(th).forEach((r) => mix(r * 100));
  return (h >>> 0).toString(16).padStart(8, "0");
}
