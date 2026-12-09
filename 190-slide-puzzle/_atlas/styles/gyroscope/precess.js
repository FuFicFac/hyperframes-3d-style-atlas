// styles/gyroscope/precess.js — the gyroscope planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (SCORE, camera shots, framing gate), so the picture,
// the arrows and every sound come from the same numbers.
//
// Model (every angle is a closed form of t over a piecewise plan; nothing is stepped):
//  * Pose. The toy pivots on its steel tip in the cup on top of the pedestal pin. Axle direction
//      a(theta, phi) = (sin(theta) cos(phi), cos(theta), sin(theta) sin(phi))
//    theta = tilt from vertical, phi = azimuth of the lean (precession angle), psi = wheel spin about the axle.
//  * Not spinning (beat 1). Set down a hair off vertical it falls like an inverted pendulum, linearised:
//      theta = theta0 cosh(wf (t - tFall)),  wf = sqrt(m g l / I_tip)
//    until the cage rim hits the tray at the CONTACT angle (closed form from the geometry, see contactAngle), then two
//    small decaying bounces (staged) and rest. Righting it again is staged (no hands: it rises back on its own).
//  * Spin. A pull cord unwinds off the axle: omega = omega0 u^2 over the pull (u = 0..1), then an exponential decay
//      omega(t) = omega0 exp(-k (t - t1)),   psi(t) = psi1 + (omega0 / k) (1 - exp(-k (t - t1)))
//  * Precession (fast-top approximation, independent of the lean angle):
//      Omega(t) = m g l / (I_s omega(t)) = Omega0 exp(k (t - t1)),   phi(t) = phi1 + (Omega0 / k) (exp(k (t - t1)) - 1)
//    so the circling speeds up exactly as the spin decays. Omega0 is set in the plan (art-directed scale), the 1/omega
//    law is exact.
//  * Lean. The tilt eases over to a large angle (staged: the push that leans it is not shown) and holds; it droops a
//    little as spin falls. Nutation is an art-directed wobble whose phase is c * psi (frequency proportional to spin)
//    and whose amplitude stays tiny until spin drops below a threshold, then grows. The knob traces loops.
//  * Every event time (set-down, clatter contacts, cord pull, each quarter turn of precession, each nutation peak in the
//    last beat) is a closed form, so Node (sound) and Chrome (picture) cannot disagree about counts.

export const GYRO = {
  // the toy (metres, axle frame: tip at the origin, axle along +y)
  tip: 0.012,            // tip cone length: the cage's bottom pole sits this far up the axle
  c: 0.062,              // cage + wheel centre above the tip (= centre of mass, l)
  cageR: 0.05,           // cage rings, centreline radius
  cageTube: 0.0028,
  wheelR: 0.040,         // flywheel rim outer radius
  wheelIn: 0.030,        // rim inner radius
  wheelW: 0.012,         // rim width along the axle
  webR: 0.031,           // web (holed disc) outer radius
  holes: 6, holeR: 0.0068, holeAt: 0.0195,
  hubR: 0.0085, hubW: 0.017,
  axleR: 0.0022,
  topPole: 0.112,        // cage top pole
  knobY: 0.1215, knobR: 0.0058,
  top: 0.1273,           // highest point of the toy along the axle
  cord: { y0: 0.0745, y1: 0.0985, r: 0.0046, turns: 9, tube: 0.00125, tail: 0.04 },
  // the pedestal tower (world, table top at y = 0)
  tower: { baseR: 0.072, baseH: 0.014, colR: 0.0125, colTopR: 0.009, trayY: 0.156, trayR: 0.088, trayH: 0.009, pinH: 0.045, pinR: 0.0042, cupR: 0.0068 },
  // physical constants used for the precession law and the fall (documented in STYLE.md)
  m: 0.14, g: 9.81, Is: 1.76e-4, Itip: 9.1e-4,
};
export const PIVOT = [0, GYRO.tower.trayY + GYRO.tower.trayH / 2 + GYRO.tower.pinH, 0];

/** tilt at which the cage ring (meridian ring, in the tilt plane) touches the tray: c cos(th) - R = -pinH */
export function contactAngle(G = GYRO) {
  const R = G.cageR + G.cageTube;
  return Math.acos((R - G.tower.pinH) / G.c);
}

export const axleDir = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const inOutSine = (u) => -(Math.cos(Math.PI * clamp01(u)) - 1) / 2;
const inOutCubic = (u) => { u = clamp01(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const outCubic = (u) => 1 - Math.pow(1 - clamp01(u), 3);
const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/**
 * createPlan(cfg) -> plan
 * cfg = {
 *   set:   { t0, t1, drop }            descend onto the pin (drop = start height above the cup)
 *   fall:  { theta0, t, bounces: [[dur, height], ...] }
 *   right: { t0, t1 }                  staged righting
 *   pull:  { t0, t1, omega0, k, dir }  cord pull (omega0 rad/s at t1, decay k 1/s), dir = cord exit azimuth (rad)
 *   prec:  { Omega0, phi1 }            precession at full spin (rad/s) and phase at t1
 *   tilt:  { sleep, lean: [t0, t1, th], droop: [t, th], end: [t, th] }
 *   nut:   { c, small, big, tThr, tEnd, lean }  nutation phase = c * psi; amplitudes (rad)
 *   arrows:{ t0, t1 }  trail: { t0, window }   quarter: { t0 }  rattle: { t0, min }
 * }
 */
export function createPlan(cfg, G = GYRO) {
  const { set, fall, right, pull, prec, tilt, nut } = cfg;
  const thC = contactAngle(G);
  const wf = Math.sqrt((G.m * G.g * G.c) / G.Itip);
  const tContact = fall.t + Math.acosh(thC / fall.theta0) / wf;
  // bounce contacts
  const bounceStarts = [];
  { let s = tContact; for (const [d] of fall.bounces) { bounceStarts.push(s); s += d; } }
  const tRest = bounceStarts.length ? bounceStarts[bounceStarts.length - 1] + fall.bounces[fall.bounces.length - 1][0] : tContact;

  const { t0: tp0, t1: tp1, omega0: W0, k } = pull;
  const dp = tp1 - tp0;
  const psi1 = (W0 * dp) / 3;
  const omegaAt = (t) => (t <= tp0 ? 0 : t < tp1 ? W0 * ((t - tp0) / dp) ** 2 : W0 * Math.exp(-k * (t - tp1)));
  const psiAt = (t) => {
    if (t <= tp0) return 0;
    if (t < tp1) { const u = (t - tp0) / dp; return (W0 * dp * u * u * u) / 3; }
    return psi1 + (W0 / k) * (1 - Math.exp(-k * (t - tp1)));
  };
  const OmegaAt = (t) => (t < tp1 ? 0 : prec.Omega0 * Math.exp(k * (t - tp1)));
  const phiPrec = (t) => (t < tp1 ? prec.phi1 : prec.phi1 + (prec.Omega0 / k) * (Math.exp(k * (t - tp1)) - 1));
  /** inverse of phiPrec (closed form): time when phi reaches value */
  const tOfPhi = (phi) => tp1 + Math.log(1 + ((phi - prec.phi1) * k) / prec.Omega0) / k;
  /** inverse of psi after tp1 */
  const tOfPsi = (psi) => { const r = 1 - ((psi - psi1) * k) / W0; return r > 0 ? tp1 - Math.log(r) / k : Infinity; };

  // base tilt after spin-up
  const [l0, l1, thL] = tilt.lean, [dT, thD] = tilt.droop, [eT, thE] = tilt.end;
  const thetaBase = (t) => {
    if (t < l0) return tilt.sleep * outCubic((t - tp1) / 0.7);
    if (t < l1) return tilt.sleep + (thL - tilt.sleep) * inOutSine((t - l0) / (l1 - l0));
    if (t < dT) return thL + (thD - thL) * ((t - l1) / (dT - l1));
    return thD + (thE - thD) * ((t - dT) / (eT - dT)) ** 2;
  };
  const nutAmp = (t) => {
    if (t < tp1) return 0;
    let a = nut.small * smooth(tp1, tp1 + 0.8, t);
    if (t > l1) a += nut.lean * Math.exp(-(t - l1) / 0.45);
    if (t > nut.tThr) a += (nut.big - nut.small) * Math.pow(clamp01((t - nut.tThr) / (nut.tEnd - nut.tThr)), 1.4);
    return a;
  };
  const nutPhase = (t) => nut.c * psiAt(t);

  /** state at t: { pivot, theta, phi, psi, omega, Omega, drop, cord, arrows, trail } */
  function stateAt(t) {
    let theta, phi, drop = 0;
    if (t < right.t1) {
      phi = 0;
      if (t < set.t1) drop = set.drop * (1 - outCubic((t - set.t0) / (set.t1 - set.t0)));
      if (t < fall.t) theta = fall.theta0;
      else if (t < tContact) theta = Math.min(thC, fall.theta0 * Math.cosh(wf * (t - fall.t)));
      else if (t < tRest) {
        let i = 0; while (i + 1 < bounceStarts.length && t >= bounceStarts[i + 1]) i++;
        const [d, h] = fall.bounces[i], u = clamp01((t - bounceStarts[i]) / d);
        theta = thC - h * 4 * u * (1 - u);
      } else if (t < right.t0) theta = thC;
      else {
        const u = (t - right.t0) / (right.t1 - right.t0);
        theta = thC * (1 - inOutCubic(u));
        drop = 0.006 * Math.sin(Math.PI * clamp01(u)); // lifted a hair off the cup while it is righted
      }
    } else if (t < tp1) { theta = 0; phi = prec.phi1; }
    else {
      const A = nutAmp(t), ph = nutPhase(t), tb = thetaBase(t);
      theta = tb + A * Math.sin(ph);
      phi = phiPrec(t) - ((A * 0.95) / Math.max(0.2, Math.sin(tb))) * Math.cos(ph) * smooth(l0, l1, t);
    }
    const omega = omegaAt(t);
    return { pivot: [PIVOT[0], PIVOT[1] + drop, PIVOT[2]], theta, phi, psi: psiAt(t), omega, Omega: OmegaAt(t), drop, nutAmp: nutAmp(t) };
  }

  /** world point on the axle at distance s from the tip */
  const axlePoint = (st, s) => add(st.pivot, axleDir(st.theta, st.phi), s);

  /** cord: wound fraction left on the axle (1 = full), pull progress u (-1 before), visible */
  const cordAt = (t) => {
    if (t < tp0) return { wound: 1, u: -1, on: true };
    if (t < tp1 + 0.12) { const u = clamp01((t - tp0) / dp); return { wound: 1 - u, u, on: true }; }
    return { wound: 0, u: 1, on: false };
  };

  // display spin: the holes' visible rotation is a slow stand-in (no 30 fps strobing); the smear follows real spin
  const disp = cfg.display;
  const displayAt = (t) => {
    const w = omegaAt(t);
    const blur = clamp01((w - disp.wSharp) / (disp.wBlur - disp.wSharp));
    return { angle: disp.scale * psiAt(t), blur };
  };

  /** arrows: visibility and the numbers they show */
  const arrowsAt = (t) => {
    const on = smooth(cfg.arrows.t0, cfg.arrows.t1, t);
    const w = omegaAt(t), W = OmegaAt(t);
    return { on, spinLen: 0.028 + 0.05 * clamp01(w / omegaAt(cfg.arrows.t0)), driftSpan: 0.32 + 0.2 * W, gravLen: 0.055 };
  };

  /** knob trail: past positions of the top of the toy since trail.t0 over the last `window` seconds */
  const trailAt = (t, n = 72) => {
    const a = Math.max(cfg.trail.t0, t - cfg.trail.window);
    if (t <= cfg.trail.t0 + 1e-3) return null;
    const pts = [];
    for (let i = 0; i < n; i++) { const s = a + ((t - a) * i) / (n - 1); pts.push(axlePoint(stateAt(s), G.top + 0.002)); }
    return pts;
  };

  const trailOn = (t) => smooth(cfg.trail.t0, cfg.trail.t0 + (cfg.trail.fade ?? 0.4), t);

  // ---------------------------------------------------------------- events (sound), all closed forms
  const events = [];
  events.push({ kind: "set", t: set.t1 });
  events.push({ kind: "tip", t: fall.t + 0.12, dur: tContact - fall.t - 0.12 });
  bounceStarts.forEach((s, i) => events.push({ kind: "clatter", t: s, k: i, h: i === 0 ? 1 : fall.bounces[i - 1][1] / fall.bounces[0][1] }));
  if (fall.bounces.length) events.push({ kind: "clatter", t: tRest, k: fall.bounces.length, h: fall.bounces[fall.bounces.length - 1][1] / fall.bounces[0][1] });
  events.push({ kind: "right", t: right.t0, dur: right.t1 - right.t0 });
  events.push({ kind: "seat", t: right.t1 });
  events.push({ kind: "pull", t: tp0, dur: dp });
  events.push({ kind: "spin", t: tp1 - 0.1, dur: cfg.duration - tp1 + 0.1, hz: 0.33 * omegaAt(tp1) / (2 * Math.PI), hz2: 0.33 * omegaAt(cfg.duration) / (2 * Math.PI) });
  events.push({ kind: "lean", t: l0, dur: l1 - l0 });
  events.push({ kind: "settle", t: l1 });
  events.push({ kind: "arrows", t: cfg.arrows.t0 });
  {
    const base = phiPrec(cfg.quarter.t0);
    for (let q = 1; q < 64; q++) {
      const tq = tOfPhi(base + (q * Math.PI) / 2);
      if (!(tq < cfg.duration - 0.15)) break;
      events.push({ kind: "quarter", t: tq, q });
    }
  }
  {
    // nutation peaks (phase = pi/2 + 2 pi n) once the wobble is big enough to rattle
    const p0 = nutPhase(cfg.rattle.t0);
    const n0 = Math.ceil((p0 - Math.PI / 2) / (2 * Math.PI));
    for (let n = n0; n < n0 + 200; n++) {
      const tn = tOfPsi((Math.PI / 2 + 2 * Math.PI * n) / nut.c);
      if (!(tn < cfg.duration - 0.1)) break;
      const A = nutAmp(tn);
      if (A >= cfg.rattle.min) events.push({ kind: "rattle", t: tn, amp: A });
    }
  }
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((a, b) => a.t - b.t);

  return {
    cfg, stateAt, axlePoint, cordAt, displayAt, arrowsAt, trailAt, trailOn, events,
    omegaAt, psiAt, OmegaAt, phiPrec, tOfPhi, thetaBase, nutAmp,
    times: { tContact, tRest, thC, wf, tp0, tp1, l0, l1 },
  };
}

/** key world points of the toy at a state (tip, knob, both cage rings, wheel rim) — for shots and the framing gate */
export function gyroPoints(st, G = GYRO, { extra = 0 } = {}) {
  const a = axleDir(st.theta, st.phi);
  // two unit vectors perpendicular to a: b in the tilt plane, n horizontal
  const n = [-Math.sin(st.phi), 0, Math.cos(st.phi)];
  const b = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const ctr = add(st.pivot, a, G.c), R = G.cageR + G.cageTube;
  const pts = [st.pivot, add(st.pivot, a, G.top + extra)];
  for (let i = 0; i < 12; i++) {
    const q = (i / 12) * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q);
    pts.push([ctr[0] + R * (cs * b[0] + sn * n[0]), ctr[1] + R * (cs * b[1] + sn * n[1]), ctr[2] + R * (cs * b[2] + sn * n[2])]); // equator ring
    pts.push([ctr[0] + R * (cs * a[0] + sn * b[0]), ctr[1] + R * (cs * a[1] + sn * b[1]), ctr[2] + R * (cs * a[2] + sn * b[2])]); // meridian ring
  }
  return pts;
}

/** fingerprint(plan) -> short hex of the event list + sampled angles (compare Node and page) */
export function fingerprint(plan, duration = 15) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const e of plan.events) { mix(e.t); mix(e.q ?? e.k ?? -1); }
  for (let t = 0; t <= duration; t += 0.25) { const s = plan.stateAt(t); mix(s.theta); mix(s.phi); }
  return h.toString(16).padStart(8, "0");
}
