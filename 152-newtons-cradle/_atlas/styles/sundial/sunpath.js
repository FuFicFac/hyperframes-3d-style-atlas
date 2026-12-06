// styles/sundial/sunpath.js — the sundial's planner. Pure: no THREE, no window, no DOM (imports only kit/time.js).
// Imported by style.js (picture) and by the demo's scene.config.js (camera keys, sound), so both read ONE plan.
//
// Geometry (dial-local frame, metres): origin = centre of the dial face, y up, +x = EAST, -z = NORTH (+z = south).
// A horizontal garden dial for latitude PHI. The gnomon is a bronze plate of thickness W standing in the noon
// (north-south) plane; its sloping top edges (the "style") rise from the root at z = ROOT_Z toward the north at the
// angle PHI, so they point at the celestial pole. The west style edge starts at x = -W/2, the east one at +W/2:
// morning hour lines radiate from the west root, afternoon lines from the east root (a split noon line, as real
// thick-gnomon dials are drawn).
//
// Sun: closed form for latitude PHI, declination DECL and hour angle H = 15 deg x (solar hour - 12):
//   east  = -cos(DECL) sin(H)
//   north =  cos(PHI) sin(DECL) - sin(PHI) cos(DECL) cos(H)
//   up    =  sin(PHI) sin(DECL) + cos(PHI) cos(DECL) cos(H)
// Hour line for H (angle from the noon line, + toward east):  theta = atan2(sin(PHI) sin(H), cos(H)).
// The planner checks at load that the shadow of the style, projected with the sun vector, lies on that line
// (to 1e-9) for every engraved hour, so the edge lands on the engraving exactly when the plan says that hour.
//
// The day: solar hour as a function of demo time, a monotone cubic (Fritsch-Carlson) through hand-set keys, so the
// shadow creeps, swings and eases into near-holds without ever reversing.
import { clamp } from "../../kit/time.js";

const D2R = Math.PI / 180;

export const SITE = { lat: 40, decl: 15 }; // degrees; a garden dial at 40 N in early May / early August

/** dial and gnomon geometry (dial-local metres) */
export const DIAL = {
  y: 1.0,          // world height of the dial face (top of the plinth)
  R: 0.5,          // stone plate radius
  thick: 0.055,    // plate thickness
  ringIn: 0.385,   // inner chapter ring (hour lines end here)
  ringOut: 0.405,  // outer chapter ring
  numR: 0.445,     // numerals centred on this radius
  tickIn: 0.385, tickOut: 0.405, // half-hour ticks between the rings
  rootZ: 0.16,     // gnomon root (where the hour lines meet)
  backZ: -0.31,    // back (north) end of the gnomon
  W: 0.016,        // gnomon plate thickness
  hole: { z: -0.18, y: 0.115, r: 0.058 }, // decorative round hole in the plate (light passes through it)
  hours: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
};
const PHI = SITE.lat * D2R, DECL = SITE.decl * D2R;
export const TAN_PHI = Math.tan(PHI);
export const GNOMON_H = (DIAL.rootZ - DIAL.backZ) * TAN_PHI; // height of the style at the back edge

/** sun(hour) -> { dir: [x, y, z] unit vector toward the sun (dial frame), alt, az (from north toward east), H } */
export function sun(hour) {
  const H = (hour - 12) * 15 * D2R;
  const cd = Math.cos(DECL), sd = Math.sin(DECL), cp = Math.cos(PHI), sp = Math.sin(PHI);
  const east = -cd * Math.sin(H);
  const north = cp * sd - sp * cd * Math.cos(H);
  const up = sp * sd + cp * cd * Math.cos(H);
  return { dir: [east, up, -north], alt: Math.asin(clamp(up, -1, 1)), az: Math.atan2(east, north), H };
}

/** hourLine(hour) -> { root: [x, 0, z], dir: [x, 0, z] unit, theta, end: [x, 0, z] on the inner ring } */
export function hourLine(hour) {
  const H = (hour - 12) * 15 * D2R;
  const theta = Math.atan2(Math.sin(PHI) * Math.sin(H), Math.cos(H));
  const dir = [Math.sin(theta), 0, -Math.cos(theta)];
  const side = hour < 12 ? -1 : hour > 12 ? 1 : 0;
  const root = [(side * DIAL.W) / 2, 0, DIAL.rootZ];
  return { root, dir, theta, end: rayToCircle(root, dir, DIAL.ringIn), side };
}

/** the two noon lines (split by the plate thickness) */
export function noonLines() {
  return [-1, 1].map((s) => { const root = [(s * DIAL.W) / 2, 0, DIAL.rootZ]; const dir = [0, 0, -1]; return { root, dir, theta: 0, end: rayToCircle(root, dir, DIAL.ringIn), side: s }; });
}

function rayToCircle(p, d, r) {
  // p + s d on |xz| = r, s > 0
  const b = p[0] * d[0] + p[2] * d[2], c = p[0] * p[0] + p[2] * p[2] - r * r;
  const s = -b + Math.sqrt(Math.max(0, b * b - c));
  return [p[0] + s * d[0], 0, p[2] + s * d[2]];
}

/** shadow of a dial-local point on the face plane y = 0 for the sun at `hour` */
export function shadowOf(p, hour) {
  const s = sun(hour).dir;
  const k = p[1] / s[1];
  return [p[0] - k * s[0], 0, p[2] - k * s[2]];
}

/** the style's shadow direction (from its root) at `hour`, by projection — must equal hourLine(hour).dir */
export function styleShadowDir(hour) {
  const side = hour < 12 ? -1 : 1;
  const root = [(side * DIAL.W) / 2, 0, DIAL.rootZ];
  const k = 0.3; // any point up the style
  const top = [root[0], k * Math.sin(PHI), root[2] - k * Math.cos(PHI)];
  const sh = shadowOf(top, hour);
  const v = [sh[0] - root[0], 0, sh[2] - root[2]];
  const n = Math.hypot(v[0], v[2]);
  return [v[0] / n, 0, v[2] / n];
}

// ---------------------------------------------------------------------------------------------- the day
// monotone cubic through (t, solar hour) keys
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
    if (x <= xs[0]) return ys[0] + tan[0] * (x - xs[0]) * 0; // hold before the first key
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = dx[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * tan[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * tan[i + 1];
  };
}

/**
 * createDay({ keys, duration }) -> plan
 *   keys: [[t, solarHour], ...] strictly increasing in both.
 *   plan.hourAt(t), plan.sunAt(t) -> sun(hourAt(t)), plan.crossings -> [{ t, hour }] for every engraved hour the
 *   shadow edge reaches (bisection on the monotone curve), plan.events -> sound/camera events.
 */
export function createDay({ keys, duration = 15 }) {
  for (let i = 1; i < keys.length; i++) if (!(keys[i][0] > keys[i - 1][0] && keys[i][1] > keys[i - 1][1])) throw new Error("sunpath: keys must increase");
  const hourAt = monotoneCubic(keys);
  // verify the mechanic: every engraved hour line equals the style's projected shadow at that hour
  let worst = 0;
  for (const h of DIAL.hours) {
    if (h === 12) continue;
    const a = hourLine(h).dir, b = styleShadowDir(h);
    worst = Math.max(worst, Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]));
  }
  if (worst > 1e-9) throw new Error(`sunpath: hour lines disagree with the projected style shadow (${worst})`);
  const crossings = [];
  for (const h of DIAL.hours) {
    if (h <= hourAt(0) || h > hourAt(duration)) continue;
    let lo = 0, hi = duration;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (hourAt(m) < h) lo = m; else hi = m; }
    crossings.push({ t: Math.round(hi * 1e4) / 1e4, hour: h });
  }
  const events = crossings.map((c) => ({ kind: "hour", t: c.t, hour: c.hour }));
  return {
    keys, duration, hourAt, crossings, events, worstLineError: worst,
    sunAt: (t) => sun(hourAt(t)),
  };
}

/** sunPathPoints(step) -> unit sun vectors from sunrise to sunset (the day's arc across the sky) */
export function sunPathPoints(step = 1 / 6) {
  const out = [];
  for (let h = 4; h <= 20 + 1e-9; h += step) { const s = sun(h); if (s.dir[1] > -0.02) out.push({ hour: h, dir: s.dir }); }
  return out;
}

/** fingerprint(plan) -> short hex over crossing times and sampled sun vectors (Node and page must agree) */
export function fingerprint(plan, times = [0, 1.5, 3, 4.5, 6, 7.3, 8, 9.5, 11, 12.5, 14, 15]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.crossings.forEach((c) => { mix(c.t); mix(c.hour); });
  for (const t of times) { const s = plan.sunAt(t); mix(s.dir[0]); mix(s.dir[1]); mix(s.dir[2]); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
