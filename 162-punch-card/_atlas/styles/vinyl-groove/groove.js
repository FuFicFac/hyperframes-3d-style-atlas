// styles/vinyl-groove/groove.js — the groove planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// One spiral groove, cut into a record. A short seeded waveform (three sines under an envelope) sets the groove's
// LATERAL offset along the spiral's arc length; the record turns by a closed-form angle discAngle(t) = Omega(t) + const; the needle sits where
// the arm's circle about its pivot crosses the groove, and the stylus tip is the groove's centre line at the arc length
// under the needle at time t. Exact: every quantity is a closed form of t (a 6-step fixed-point solve per t for the
// arm/groove crossing, no time stepping). The disc mesh, the needle, the scope strip, the lifted trace and the sound
// cues all read these functions.
//
// Conventions: record centre at the world origin (xz), groove local angle phi is UNWRAPPED (phi = 0 at the outer
// start, growing inward). A local point at angle a sits at (r cos a, y, -r sin a); the disc is rotated by
// rotation.y = -discAngle(t), so a groove point's world angle is phi - discAngle(t) (the record turns clockwise seen from above).
import { rng, clamp, smoothstep, TAU } from "../../kit/time.js";

export const G = {
  y0: 0.16,            // record top surface (world y)
  rRim: 1.5,           // record edge
  rOut: 1.44,          // first groove centre radius
  pitch: 0.05,         // groove spacing per turn (exaggerated ~400x: relief must read in a still)
  turns: 15,           // music turns (inner end at rOut - 15 * pitch = 0.69)
  rLabel: 0.56,        // paper label radius
  W: 0.0115,           // groove half width at the top (V groove, 90 deg-ish: depth ~ W)
  D: 0.0095,           // groove depth
  Amax: 0.0105,        // largest lateral swing (neighbours never touch: 2*Amax + 2*W < pitch)
  lambda: 0.11,        // carrier wavelength along the groove (arc-length units)
  Lp: 0.42,            // "beat" pulse length along the groove
  seed: 160,
  // loudness bands by turn number k = phi / 2pi: [k0, k1, level]; smooth 0.2-turn joins
  bands: [
    [0, 0.55, 0.12],     // lead-in: quiet
    [0.75, 1.72, 1.0],   // loud (the needle plays this)
    [1.95, 3.6, 0.12],   // quiet (the needle reaches it in the hero)
    [3.85, 6.4, 0.95],   // loud
    [6.55, 6.95, 0.04],  // gap between tracks: a mirror-bright ring
    [7.1, 9.6, 0.5],     // medium
    [9.85, 12.3, 1.0],   // loud
    [12.55, 15, 0.14],   // quiet
  ],
  // record speed (rad/s): a lively spin on the wide, slowed right down under the macro lens, back up for the hero
  omega: [
    { t: 0, w: 1.05 },
    { t: 2.45, w: 1.05 }, { t: 4.4, w: 0.12 },
    { t: 12.0, w: 0.12 }, { t: 13.2, w: 0.62 },
  ],
  // the arm: pivot (world xz), the needle's design angle at contact, and the cue
  arm: { pivot: [2.02, -0.55], aNeedle: -1.36, rest: [2.1, 1.3], hover: 0.085, tSwing: [0.15, 1.05], tLower: [1.2, 2.3] },
  contactK: 1.35,      // the needle lands on turn 1.35 (loud band; crosses into the quiet band during the hero)
};

const PI = Math.PI;
const W_TURN = TAU;

// ------------------------------------------------------------------------------------------------ the waveform
const R = rng(G.seed);
const HARM = [
  { f: 1, a: 1, ph: R.range(0, TAU) },
  { f: 2.02, a: 0.3, ph: R.range(0, TAU) },
  { f: 0.47, a: 0.24, ph: R.range(0, TAU) },
];
const HNORM = HARM.reduce((s, h) => s + h.a, 0);

/** arc-length coordinate of the (unmodulated) spiral at unwrapped angle phi: S(phi) = rOut phi - pitch phi^2 / 4pi */
export const arcS = (phi) => G.rOut * phi - (G.pitch * phi * phi) / (4 * PI);
/** inverse of arcS */
export const phiOfS = (s) => (G.rOut - Math.sqrt(Math.max(0, G.rOut * G.rOut - (G.pitch * s) / PI))) / (G.pitch / TAU);
/** mean radius of the spiral at phi */
export const rMean = (phi) => G.rOut - (G.pitch * phi) / TAU;
export const PHI_END = G.turns * TAU;

/** loudness band at turn k (0..1) */
export function band(k) {
  const B = G.bands;
  let v = B[0][2];
  for (let i = 0; i < B.length; i++) {
    const [k0, , lv] = B[i];
    if (i === 0) continue;
    const kPrevEnd = B[i - 1][1];
    // smooth join between the previous band's end and this band's start
    const u = smoothstep(kPrevEnd, k0, k);
    v = v + (lv - v) * u;
  }
  return v;
}
/** pulse along the groove (the music's beat): 0.58..1 */
export const pulse = (s) => { const c = Math.cos((PI * s) / G.Lp); return 0.58 + 0.42 * c * c; };
/** the carrier, |c| <= 1 */
export function carrier(s) {
  let v = 0;
  for (const h of HARM) v += h.a * Math.sin((TAU * h.f * s) / G.lambda + h.ph);
  return v / HNORM;
}
/** envelope at phi */
export const envAt = (phi) => band(phi / TAU) * pulse(arcS(phi));
/** the signal w in [-1, 1] at unwrapped angle phi */
export const waveAt = (phi) => envAt(phi) * carrier(arcS(phi));
/** the signal at arc length s */
export const waveAtS = (s) => waveAt(phiOfS(s));
/** centre-line radius of the groove at phi (mean spiral + lateral swing) */
export const rCentre = (phi) => rMean(phi) + G.Amax * waveAt(phi);
/** local (disc frame) centre-line point at phi, at height y (default: groove bottom) */
export function localPoint(phi, y = G.y0 - G.D) {
  const r = rCentre(phi);
  return [r * Math.cos(phi), y, -r * Math.sin(phi)];
}

// ------------------------------------------------------------------------------------------------ record angle
/** Omega(t): total turned angle (rad), closed form (constant speeds joined by smoothstep ramps) */
export function omegaAt(t) {
  const K = G.omega;
  let a = 0;
  for (let i = 0; i < K.length; i++) {
    const k = K[i], n = K[i + 1];
    const t0 = k.t, t1 = n ? n.t : Infinity;
    if (t <= t0) break;
    const te = Math.min(t, t1);
    if (!n || n.w === k.w) { a += k.w * (te - t0); continue; }
    // ramp from k.w to n.w over [t0, t1] with smoothstep: integral of 3u^2 - 2u^3 = u^3 - u^4/2
    const T = t1 - t0, u = (te - t0) / T;
    a += k.w * (te - t0) + (n.w - k.w) * T * (u * u * u - (u * u * u * u) / 2);
  }
  return a;
}
export function omegaRate(t) {
  const K = G.omega;
  for (let i = 0; i < K.length; i++) {
    const k = K[i], n = K[i + 1];
    if (!n || t < n.t) {
      if (!n || n.w === k.w || t <= k.t) return k.w;
      const u = clamp((t - k.t) / (n.t - k.t));
      return k.w + (n.w - k.w) * (3 * u * u - 2 * u * u * u);
    }
  }
  return K[K.length - 1].w;
}

// ------------------------------------------------------------------------------------------------ the arm
const A = G.arm;
const PV = A.pivot;
const pd = Math.hypot(PV[0], PV[1]);
const aP = Math.atan2(-PV[1], PV[0]);
export const PHI_C = G.contactK * TAU;
const rC = rMean(PHI_C);
const needleDesign = [rC * Math.cos(A.aNeedle), -rC * Math.sin(A.aNeedle)];
export const ARM_L = Math.hypot(PV[0] - needleDesign[0], PV[1] - needleDesign[1]);
const SGN = (() => {
  const d = Math.acos(clamp((rC * rC + pd * pd - ARM_L * ARM_L) / (2 * rC * pd), -1, 1));
  return Math.abs(aP - d - A.aNeedle) < Math.abs(aP + d - A.aNeedle) ? -1 : 1;
})();
/** world angle where the arm's tip circle crosses radius r */
export function psiOf(r) {
  const d = Math.acos(clamp((r * r + pd * pd - ARM_L * ARM_L) / (2 * r * pd), -1, 1));
  return aP + SGN * d;
}
export const T_CONTACT = A.tLower[1];
const PSI_C = psiOf(rC);
// the disc's start angle is chosen so that turn contactK is under the needle at the drop
const C0 = PHI_C - PSI_C - omegaAt(T_CONTACT);
/** the disc's turned angle at t (rad): the disc is rotated by rotation.y = -discAngle(t) */
export const discAngle = (t) => omegaAt(t) + C0;

/** unwrapped groove angle under the needle at t (t >= contact); before contact: the contact angle */
export function phiNeedle(t) {
  if (t <= T_CONTACT) return PHI_C;
  const Om = omegaAt(t);
  let phi = PHI_C + Om - omegaAt(T_CONTACT);
  for (let i = 0; i < 6; i++) phi = psiOf(rMean(phi)) + Om + C0; // world angle phi - discAngle = psi(r)
  return phi;
}
export const sNeedle = (t) => arcS(phiNeedle(t));

const angleTo = (p) => Math.atan2(p[1] - PV[1], p[0] - PV[0]); // heading of a point from the pivot (xz, atan2(dz, dx))
const YAW_REST = angleTo(A.rest);
const YAW_C = angleTo([rC * Math.cos(PSI_C), -rC * Math.sin(PSI_C)]);
const smooth01 = (x) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const sine01 = (x) => 0.5 - 0.5 * Math.cos(PI * clamp(x));

/**
 * needleAt(t) -> { yaw (arm heading from the pivot, atan2(dz, dx)), lift (m above playing height), playing,
 *   mean [x, z] (arm tip on the unmodulated spiral), tip [x, y, z] (stylus tip, world), phi, s, w (signal), env, psi }
 */
export function needleAt(t) {
  const ySit = G.y0 - G.D * 0.55;
  if (t < T_CONTACT) {
    const u = sine01((t - A.tSwing[0]) / (A.tSwing[1] - A.tSwing[0]));
    const yaw = YAW_REST + (YAW_C - YAW_REST) * u;
    const lw = smooth01((t - A.tLower[0]) / (A.tLower[1] - A.tLower[0]));
    // ease into contact: slow last 30 % (velocity ~0 at touch)
    const lift = A.hover * (1 - (1 - Math.pow(1 - lw, 2.2)));
    const mean = [PV[0] + ARM_L * Math.cos(yaw), PV[1] + ARM_L * Math.sin(yaw)];
    return { yaw, lift: Math.max(0, lift), playing: false, mean, tip: [mean[0], ySit + Math.max(0, lift), mean[1]], phi: PHI_C, s: arcS(PHI_C), w: 0, env: 0, psi: PSI_C };
  }
  const phi = phiNeedle(t);
  const psi = phi - discAngle(t);
  const rm = rMean(phi), w = waveAt(phi), rc = rm + G.Amax * w;
  const mean = [rm * Math.cos(psi), -rm * Math.sin(psi)];
  return {
    yaw: angleTo(mean), lift: 0, playing: true, mean,
    tip: [rc * Math.cos(psi), ySit, -rc * Math.sin(psi)],
    phi, s: arcS(phi), w, env: envAt(phi), psi,
  };
}

/** world point of the groove centre line at phi, time t (the disc turned by Omega(t)) */
export function worldPoint(phi, t, y = G.y0 - G.D) {
  const a = phi - discAngle(t), r = rCentre(phi);
  return [r * Math.cos(a), y, -r * Math.sin(a)];
}

// ------------------------------------------------------------------------------------------------ events (sound)
/**
 * events(opts) -> [{ t, kind, ... }]: the arm swing, the drop, crackle, a note each time the needle passes a pulse
 * peak (gain = loudness there), plus the scene's extra cues (camera dive, lift, settle...).
 */
export function planEvents({ duration = 15, extra = [] } = {}) {
  const ev = [];
  ev.push({ t: A.tSwing[0], kind: "swing", dur: A.tSwing[1] - A.tSwing[0] });
  ev.push({ t: T_CONTACT, kind: "drop" });
  // pulse peaks under the needle: s = m * Lp; s grows monotonically after contact. 1 ms grid + linear interpolation.
  const dt = 0.001;
  let tPrev = T_CONTACT, sPrev = sNeedle(T_CONTACT);
  const n = Math.round((duration - T_CONTACT) / dt);
  for (let i = 1; i <= n; i++) {
    const t = T_CONTACT + i * dt, s = sNeedle(t);
    const m = Math.floor(s / G.Lp);
    if (m > Math.floor(sPrev / G.Lp)) {
      const sm = m * G.Lp, tt = tPrev + ((sm - sPrev) / (s - sPrev)) * dt;
      if (tt < duration - 0.25) ev.push({ t: Math.round(tt * 1e4) / 1e4, kind: "note", m, level: Math.round(band(phiOfS(sm) / TAU) * 1e4) / 1e4 });
    }
    tPrev = t; sPrev = s;
  }
  // surface crackle: seeded, sparse, from the drop on (integer-derived times: identical in Node and Chrome)
  const cr = rng(G.seed + 7);
  let tc = T_CONTACT + 0.08;
  let k = 0;
  while (tc < duration - 0.1) {
    ev.push({ t: Math.round(tc * 1000) / 1000, kind: "crackle", k: k++, g: Math.round(cr.range(0.4, 1) * 1000) / 1000, p: Math.round(cr.range(0.7, 1.6) * 1000) / 1000 });
    tc += cr.range(0.09, 0.42);
  }
  for (const e of extra) ev.push(e);
  return ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
}

/** a short hash of the plan's key numbers (compare Node and the page) */
export function fingerprint(events, times = [0.5, 1.5, 2.4, 3.5, 6.2, 8, 9.5, 11, 12.5, 14.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  events.forEach((e) => { mix(e.t); mix(e.level ?? 0); });
  for (const t of times) { const N = needleAt(t); mix(N.tip[0]); mix(N.tip[2]); mix(N.yaw); mix(N.w); mix(omegaAt(t)); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export { W_TURN };
