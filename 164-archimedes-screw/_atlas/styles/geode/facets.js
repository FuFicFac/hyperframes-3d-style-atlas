// styles/geode/facets.js — the geode planner. Pure: no THREE, no window, no DOM (imports only kit/time.js + kit/noise.js).
// Imported by style.js (the picture: shell shape, cavity shape, crystal table, crack, poses) and by the demo's
// scene.config.js (camera keys, framing gate, sound), so picture and sound read ONE plan.
//
// Frame: STONE-LOCAL, metres. Origin = centre of the stone, y up. The split plane is x = 0: the LEFT half (side -1)
// is the solid x < 0, the RIGHT half (side +1) the solid x > 0. Around the split plane the angle
//   beta = atan2(z, y)   (0 = top, +pi/2 = front (+z), +-pi = bottom)
// parameterises the seam (the great circle in x = 0) and the cut face.
//
// Shape (art-directed, seeded):
//   shellR(d)  = R (1 + bumps(d))        knobbly rough outside, fbm of the direction (Node-safe noise3/fbm3)
//   cavR(beta) = R CAV.r (1 + harmonics) the hollow: a deformed sphere whose radius depends on beta only, so the cavity
//                                        dome and the cut face's hollow edge are the same curve (exact fit)
//   agate bands sit in a band of width BAND.w R outside cavR; the rind is the outer RIND.w of the face.
// Crystals: seeded points on the cavity wall of each half, an inward-leaning axis, length and thickness from a table
// (big points deep in the hollow, a druzy carpet of small ones), each tip carries one seeded "star facet" whose normal
// the glint shader uses: glint = pow(max(0, reflect(-L, n) . V), sharp)  — a pure function of light, camera and t.
// Crack: a line in the seam that spreads both ways from the chisel point; every tap, the run and the opening come from
// tables below; halves(t) gives each half's pose. Nothing here steps: every function is closed-form in t.
import { clamp } from "../../kit/time.js";
import { noise3, fbm3 } from "../../kit/noise.js";

export const R = 0.1; // stone radius (m): a big fist-sized nodule
export const SHELL = { seed: 165, a1: 0.055, f1: 1.7, a2: 0.022, f2: 5.2, a3: 0.008, f3: 13 };
export const CAV = { r: 0.6, h: [[2, 0.05, 0.7], [3, 0.035, 2.1], [5, 0.014, 4.0], [7, 0.008, 1.3]] };
export const BAND = { w: 0.22 };   // agate band zone outside the cavity, fraction of R
export const RIND = { w: 0.085 };  // weathered crust: outer fraction of the face radius
export const SEAT = 0.965;          // stone centre height above the bench, fraction of R (sits slightly bedded)

// ---------------------------------------------------------------------------------------- shape functions
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
/** relative bump of the shell in direction d (unit), ~ +-0.06 */
export function shellBump(dx, dy, dz) {
  const S = SHELL;
  const a = (fbm3(dx * S.f1 + 4.1, dy * S.f1 + 1.3, dz * S.f1 + 7.7, S.seed, 3) - 0.5) * 2;
  const b = (noise3(dx * S.f2 + 11.0, dy * S.f2 + 3.0, dz * S.f2 + 5.5, S.seed + 7) - 0.5) * 2;
  const c = (noise3(dx * S.f3 + 2.0, dy * S.f3 + 9.0, dz * S.f3 + 1.0, S.seed + 13) - 0.5) * 2;
  // knobs: b is folded so the surface reads as rounded "cauliflower" lumps rather than waves
  return S.a1 * a + S.a2 * (1 - 2 * Math.abs(b)) * 0.8 + S.a3 * c;
}
export const shellR = (dx, dy, dz) => R * (1 + shellBump(dx, dy, dz));
/** cavity radius (m) as a function of beta only */
export function cavR(beta) {
  let s = 1;
  for (const [n, a, p] of CAV.h) s += a * Math.cos(n * beta + p);
  return R * CAV.r * s;
}

// ---------------------------------------------------------------------------------------- seeded RNG (mulberry32)
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ---------------------------------------------------------------------------------------- crystals
/** crystal table for one half: [{ base, axis, len, rad, twist, tone, star, big }] in stone-local metres.
 *  side -1 = left half (x < 0), +1 = right half. Big points deep in the hollow, a druzy carpet near the rim. */
export const CRYSTALS = { big: 300, small: 560, minTipGap: 0.014 };
export function crystalsFor(side) {
  const rnd = mulberry(side < 0 ? 9165 : 6519);
  const out = [];
  const place = (n, big) => {
    let tries = 0, made = 0;
    while (made < n && tries < n * 30) {
      tries++;
      // uniform direction on the half-sphere x*side > 0
      const u = rnd() * 2 - 1, ph = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      let d = [Math.abs(u) * side, s * Math.cos(ph), s * Math.sin(ph)];
      const depth = Math.abs(d[0]);                     // 0 at the rim, 1 at the back of the hollow
      if (big && depth < 0.12) continue;                // big points stay off the rim
      const beta = Math.atan2(d[2], d[1]);
      const rc = cavR(beta);
      const base = [d[0] * rc * 0.985, d[1] * rc * 0.985, d[2] * rc * 0.985];
      // axis: inward, leaning toward the opening, plus seeded scatter
      const j = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      const lean = big ? 0.15 : 0.2;
      let axis = norm([-d[0] - side * lean + j[0] * 0.45, -d[1] + j[1] * 0.45, -d[2] + j[2] * 0.45]);
      let len = big ? R * (0.1 + 0.2 * Math.pow(rnd(), 1.3) * (0.55 + 0.45 * depth)) : R * (0.03 + 0.035 * rnd());
      // never poke through the cut plane (the tip stays inside the half)
      const lim = -side * CRYSTALS.minTipGap * R;   // tip.x*side must be <= -minTipGap R
      const tipX = base[0] + axis[0] * len;
      if (side * tipX > -CRYSTALS.minTipGap * R) {
        const room = side * axis[0] > 1e-4 ? (side * (lim - base[0])) / (side * axis[0]) : len;
        if (room < len) len = room;
        if (len < (big ? R * 0.06 : R * 0.018)) continue;
      }
      const rad = len * (big ? 0.15 + 0.07 * rnd() : 0.22 + 0.1 * rnd());
      out.push({
        base, axis, len, rad,
        twist: rnd() * Math.PI * 2,
        tone: rnd(),                 // colour zoning variation 0..1
        star: Math.floor(rnd() * 6), // which pyramid facet carries the star glint
        big,
      });
      made++;
    }
  };
  place(CRYSTALS.big, true);
  place(CRYSTALS.small, false);
  return out;
}

// ---------------------------------------------------------------------------------------- choreography tables
export const BEAT_T = [0, 3, 6, 9, 12];
export const TURN = { from: -0.95, t1: 1.45 };            // the stone turns its seam to the chisel, stops at 1.45 s
export const CHISEL = { beta: 0.5, lean: 0.32, arrive: [0.55, 1.5], taps: [1.95, 2.45], tapLift: 0.007, big: 3.0, bigLift: 0.024, leave: [3.35, 4.3] };
export const CRACK = { beta0: CHISEL.beta, t0: 3.0, t1: 4.65, amp: 0.03, w: 0.0011, glow: [5.7, 6.0] };
export const OPEN = { t0: 6.0, pull: [6.0, 6.5], swing: [6.2, 7.75], tilt: [6.55, 7.85], sep: 1.14, tiltMax: 0.24 };
export const GLOW = { on: [6.0, 6.8] };
export const DRIPS = [{ t: 9.35, u: 0.36, v: 0.72 }, { t: 10.05, u: 0.58, v: 0.62 }, { t: 10.8, u: 0.44, v: 0.8 }, { t: 11.45, u: 0.66, v: 0.7 }];
export const DRIP_FALL = 0.42;  // s from release to impact
export const SPARKS = [7.05, 7.95, 8.7, 9.55, 10.3, 11.05, 12.55, 13.35, 14.15]; // light passes: chimes in the score

const ease = {
  outCubic: (u) => 1 - Math.pow(1 - clamp(u), 3),
  inCubic: (u) => Math.pow(clamp(u), 3),
  inOutCubic: (u) => { const v = clamp(u); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; },
  outQuad: (u) => 1 - (1 - clamp(u)) * (1 - clamp(u)),
  inOutSine: (u) => -(Math.cos(Math.PI * clamp(u)) - 1) / 2,
};
export { ease as EASE };

/** stone turn about y (radians) */
export const turnAt = (t) => TURN.from * (1 - ease.outCubic(t / TURN.t1));

/** the seam point at beta (stone-local, on the shell) and the outward direction there */
export function seamPoint(beta) {
  const d = [0, Math.cos(beta), Math.sin(beta)];
  const r = shellR(d[0], d[1], d[2]);
  return { p: [0, d[1] * r, d[2] * r], n: d };
}

/** chisel: lift of the tip off the seam along its axis (m), and visibility */
export function chiselAt(t) {
  const C = CHISEL;
  let lift;
  if (t < C.arrive[1]) lift = 0.16 * (1 - ease.outCubic((t - C.arrive[0]) / (C.arrive[1] - C.arrive[0])));
  else lift = 0;
  // small taps: draw back then strike (strike lands exactly on the tap time)
  for (const tt of C.taps) lift += tapShape(t, tt, 0.2, C.tapLift);
  lift += tapShape(t, C.big, 0.36, C.bigLift);
  if (t > C.leave[0]) lift += 0.22 * ease.inCubic((t - C.leave[0]) / (C.leave[1] - C.leave[0]));
  const visible = t < C.leave[1] + 0.02;
  return { lift, visible };
}
function tapShape(t, at, back, h) {
  if (t < at - back || t > at + 0.12) return 0;
  if (t <= at) { const u = (t - (at - back)) / back; return h * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2) ; }
  const u = (t - at) / 0.12; return h * 0.18 * Math.sin(Math.PI * u); // small recoil
}

/** crack spread (radians each way from beta0) and opening width (m) */
export function crackAt(t) {
  const C = CRACK;
  const spread = t < C.t0 ? 0 : Math.PI * ease.outQuad((t - C.t0) / (C.t1 - C.t0));
  const width = t < C.t0 ? 0 : C.w * (0.55 + 0.45 * sm(C.t0, C.t1 + 0.5, t));
  const glow = sm(C.glow[0], C.glow[1], t);
  return { spread, width, glow, beta0: C.beta0 };
}
/** the crack line's x offset at beta (m): a planned zig-zag, same in GLSL */
export const CRACK_H = [[5, 0.5, 0.7], [13, 0.32, 2.3], [31, 0.16, 4.4]];
export const crackX = (beta) => R * CRACK.amp * CRACK_H.reduce((s, [n, a, p]) => s + a * Math.sin(n * beta + p), 0);

/** half poses: { x, y, z, ry, rx } for side -1 / +1 (stone-local origin moved to world by the scene) */
export function halfPose(side, t) {
  const O = OPEN;
  const pull = ease.outCubic((t - O.pull[0]) / (O.pull[1] - O.pull[0]));
  const swing = ease.inOutCubic((t - O.swing[0]) / (O.swing[1] - O.swing[0]));
  const sep = t < O.t0 ? 0 : R * (0.09 * pull + (O.sep - 0.09) * swing);
  const ry = t < O.t0 ? 0 : side * (Math.PI / 2) * swing;
  const rx = t < O.t0 ? 0 : -O.tiltMax * ease.inOutCubic((t - O.tilt[0]) / (O.tilt[1] - O.tilt[0]));
  return { x: side * sep, y: 0, z: 0, ry, rx };
}
/** apply a pose to a stone-local point: p' = T + Rx(rx) Ry(ry) p  (three's Euler order XYZ) */
export function poseApply(pose, p) {
  const cy = Math.cos(pose.ry), sy = Math.sin(pose.ry), cx = Math.cos(pose.rx), sx = Math.sin(pose.rx);
  const x1 = p[0] * cy + p[2] * sy, y1 = p[1], z1 = -p[0] * sy + p[2] * cy;
  const y2 = y1 * cx - z1 * sx, z2 = y1 * sx + z1 * cx;
  return [pose.x + x1, pose.y + y2, pose.z + z2];
}
/** interior glow 0..1 (violet light spilling out) */
export const glowAt = (t) => (t < OPEN.t0 ? 0 : sm(GLOW.on[0], GLOW.on[1], t));

/** the moving glint light (world, relative to the stone centre on the bench): sweeps across the open halves */
export function lightAt(t) {
  const a = 0.85 * t + 0.4;
  return [R * (1.9 * Math.sin(a) + 0.35 * Math.sin(2.3 * t)), R * (1.45 + 0.55 * Math.cos(0.63 * t + 1.1)), R * (2.4 + 0.35 * Math.cos(1.7 * t))];
}

/** dust puffs: [{ t0, p, v, life, size, tone }] (stone-local; the stone has stopped turning before the first tap) */
export function dustPlan() {
  const rnd = mulberry(4165);
  const out = [];
  const puff = (t0, beta, n, speed, spread) => {
    const { p, n: nd } = seamPoint(beta);
    for (let i = 0; i < n; i++) {
      const j = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      const v = norm([nd[0] + j[0] * spread + (rnd() - 0.5) * 1.4, nd[1] + j[1] * spread + 0.25, nd[2] + j[2] * spread]);
      const s = speed * (0.4 + 0.8 * rnd());
      out.push({ t0: t0 + rnd() * 0.05, p: [p[0] + crackX(beta), p[1], p[2]], v: [v[0] * s, v[1] * s, v[2] * s], life: 0.9 + 0.8 * rnd(), size: 0.6 + 0.8 * rnd(), tone: rnd() });
    }
  };
  for (const tt of CHISEL.taps) puff(tt, CHISEL.beta, 9, 0.05, 1.2);
  puff(CHISEL.big, CHISEL.beta, 36, 0.11, 1.4);
  // along the running crack, both ways
  for (let t = CRACK.t0 + 0.04; t < CRACK.t1; t += 0.06) {
    const { spread } = crackAt(t);
    for (const s of [1, -1]) puff(t, CRACK.beta0 + s * spread, 3, 0.05, 1.0);
  }
  return out;
}

/** fingerprint over the plan (Node and page must agree) */
export function fingerprint() {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  for (const side of [-1, 1]) { const c = crystalsFor(side); mix(c.length); for (let i = 0; i < c.length; i += 7) { mix(c[i].len * 100); mix(c[i].base[0] * 100); mix(c[i].star); } }
  for (let b = -3; b <= 3; b += 0.5) { mix(cavR(b) * 100); mix(shellR(0, Math.cos(b), Math.sin(b)) * 100); }
  dustPlan().forEach((d, i) => { if (i % 5 === 0) { mix(d.t0); mix(d.v[1] * 100); } });
  return (h >>> 0).toString(16).padStart(8, "0");
}
