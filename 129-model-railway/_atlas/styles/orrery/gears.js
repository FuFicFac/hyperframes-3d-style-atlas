// styles/orrery/gears.js — the orrery's planner. Pure functions and plain data: no THREE, no window, no DOM.
// Imported by style.js (the picture) AND by the demo's scene.config.js (the sound), so both read one plan.
//
// The mechanism (all ratios are exact tooth-count fractions):
//   crank pinion (10) -> idler (72) -> layshaft wheel (40)            crank : layshaft = 4 : 1
//   on the layshaft, one driver per planet A_i meshes with a wheel B_i on that planet's tube round the centre post:
//   planet arm angle = phi_i + (A_i / B_i) * (layshaft turns) * 2pi.   Earth's pair is 36 : 36, so one Earth year =
//   one layshaft turn = four crank turns. Every pair sums to 72 teeth, so every pair has the same centre distance
//   (module * 72 / 2) and all four fit between one layshaft and one centre post: the classic orrery layout.
//   The moon rides Earth's arm, geared 4 : 1 to it (a fixed 36-tooth wheel and a 12-leaf pinion on the carrier;
//   real moon: ~12.4 per year — compressed so it reads).
// Coordinates: planner plane (x, y) with world X = x, world Z = -y, so a planner angle a is three.js rotation.y = a
// (counter-clockwise seen from above). Heights are world Y in metres; the desk top is y = 0.
import { clamp } from "../../kit/time.js";

export const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------- geometry (metres)
export const ORRERY = {
  module: 0.0042,        // planet pairs
  crankModule: 0.006,    // crank train (bigger teeth, it carries the hand load)
  gearThick: 0.008,
  base: { r: 0.84, h: 0.09 },                         // walnut drum on the desk
  bottomPlate: { r: 0.78, y0: 0.09, y1: 0.112 },     // brass plate the train stands on
  topPlate: { r: 0.78, y0: 0.40, y1: 0.412 },        // brass plate the planets ride above
  pillars: { anglesDeg: [-30, 30, 90, 150, 210, 270], r: 0.74, radius: 0.016 },
  sun: { r: 0.1, y: 0.7, postR: 0.008 },
  planetY: 0.7,
  tubeR0: 0.011, tubeStep: 0.0045,                   // concentric tubes: mercury innermost
  crank: { r: 0.66, dirDeg: -118, armLen: 0.05, armY: 0.47, knobY: 0.535, knobR: 0.017, levelY: 0.145 },
  layshaftDirDeg: -150,
  idlerSide: -1,
  crankTeeth: 10, idlerTeeth: 72, layWheelTeeth: 40,
  planets: [
    { id: "mercury", A: 58, B: 14, orbit: 0.19, r: 0.026, levelY: 0.19, armY: 0.565 },
    { id: "venus", A: 45, B: 27, orbit: 0.29, r: 0.035, levelY: 0.235, armY: 0.525 },
    { id: "earth", A: 36, B: 36, orbit: 0.41, r: 0.037, levelY: 0.28, armY: 0.485, moon: { dist: 0.068, r: 0.014, fixed: 36, pinion: 12, y: 0.705 } },
    { id: "mars", A: 25, B: 47, orbit: 0.54, r: 0.031, levelY: 0.325, armY: 0.445 },
  ],
};

// ---------------------------------------------------------------------------------------------- involute gear outline
const inv = (a) => Math.tan(a) - a;
/** gearOutline(z, m, { pressureDeg = 20, backlash = .05 }) -> [[x, y], ...] closed CCW outline, tooth 0 centred on +X */
export function gearOutline(z, m, { pressureDeg = 20, backlash = 0.05, flankPts = 5 } = {}) {
  const rp = (m * z) / 2, ra = rp + m, rf = Math.max(rp - 1.25 * m, m * 0.6);
  const ap = (pressureDeg * Math.PI) / 180, rb = rp * Math.cos(ap);
  const p = TAU / z;
  const half = (r) => {
    // tooth half-angle at radius r (involute flank above the base circle, radial below)
    const rr = Math.max(r, rb);
    const ar = Math.acos(clamp(rb / rr, -1, 1));
    return p / 4 - (backlash * p) / 4 + inv(ap) - inv(ar);
  };
  const r0 = Math.max(rf, Math.min(rb, ra));
  const radii = [];
  for (let k = 0; k <= flankPts; k++) radii.push(r0 + ((ra - r0) * k) / flankPts);
  const pts = [];
  for (let i = 0; i < z; i++) {
    const c = i * p;
    // root (gap centre on the previous side) -> rising flank -> tip -> falling flank
    const gapHalf = p / 2 - half(r0);
    pts.push([rf * Math.cos(c - p / 2), rf * Math.sin(c - p / 2)]);
    const a0 = c - half(r0);
    if (rf < r0 - 1e-6) pts.push([rf * Math.cos(a0 - gapHalf * 0.25), rf * Math.sin(a0 - gapHalf * 0.25)]);
    for (const r of radii) { const a = c - half(r); pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    const ht = half(ra);
    if (ht > 1e-4) pts.push([ra * Math.cos(c), ra * Math.sin(c)]);
    for (let k = radii.length - 1; k >= 0; k--) { const r = radii[k], a = c + half(r); pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    if (rf < r0 - 1e-6) { const a1 = c + half(r0); pts.push([rf * Math.cos(a1 + gapHalf * 0.25), rf * Math.sin(a1 + gapHalf * 0.25)]); }
  }
  return pts;
}
export const pitchR = (z, m) => (m * z) / 2;
export const tipR = (z, m) => (m * z) / 2 + m;
export const rootR = (z, m) => Math.max((m * z) / 2 - 1.25 * m, m * 0.6);

/** spokeWindows(rIn, rOut, n, web) -> [[[x,y]...], ...] annular-sector windows between n spokes (web = spoke width, m) */
export function spokeWindows(rIn, rOut, n, web, seg = 10) {
  const out = [];
  if (rOut - rIn < 0.01) return out;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + web / 2 / rIn + Math.PI / n * 0, a1 = ((i + 1) / n) * TAU - web / 2 / rIn;
    const b0 = (i / n) * TAU + web / 2 / rOut, b1 = ((i + 1) / n) * TAU - web / 2 / rOut;
    const poly = [];
    for (let k = 0; k <= seg; k++) { const a = b0 + ((b1 - b0) * k) / seg; poly.push([rOut * Math.cos(a), rOut * Math.sin(a)]); }
    for (let k = seg; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / seg; poly.push([rIn * Math.cos(a), rIn * Math.sin(a)]); }
    out.push(poly.reverse()); // holes wind clockwise
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- layout
const dir = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/** layout(O = ORRERY) -> arbor positions and the gear list, from tooth counts only */
export function layout(O = ORRERY) {
  const m = O.module, mc = O.crankModule;
  const C0 = [0, 0];
  const dL = (m * 72) / 2;
  const L = dir(O.layshaftDirDeg).map((v) => v * dL);
  const K = dir(O.crank.dirDeg).map((v) => v * O.crank.r);
  const dKI = (mc * (O.crankTeeth + O.idlerTeeth)) / 2, dIL = (mc * (O.idlerTeeth + O.layWheelTeeth)) / 2;
  const KL = sub(L, K), d = len(KL);
  if (d > dKI + dIL || d < Math.abs(dKI - dIL)) throw new Error(`orrery: idler cannot reach (K-L ${d.toFixed(3)})`);
  const a = (dKI * dKI - dIL * dIL + d * d) / (2 * d), h = Math.sqrt(Math.max(0, dKI * dKI - a * a));
  const ex = [KL[0] / d, KL[1] / d], nx = [-ex[1], ex[0]];
  const s = O.idlerSide;
  const I = [K[0] + ex[0] * a + nx[0] * h * s, K[1] + ex[1] * a + nx[1] * h * s];
  const gears = [
    { id: "crank", arbor: "K", pos: K, z: O.crankTeeth, m: mc, y: O.crank.levelY },
    { id: "idler", arbor: "I", pos: I, z: O.idlerTeeth, m: mc, y: O.crank.levelY, from: "crank" },
    { id: "layWheel", arbor: "L", pos: L, z: O.layWheelTeeth, m: mc, y: O.crank.levelY, from: "idler" },
  ];
  O.planets.forEach((P, i) => {
    gears.push({ id: `${P.id}A`, arbor: "L", pos: L, z: P.A, m, y: P.levelY, sameArbor: "layWheel", planet: i });
    gears.push({ id: `${P.id}B`, arbor: "C", pos: C0, z: P.B, m, y: P.levelY, from: `${P.id}A`, planet: i });
  });
  const byId = Object.fromEntries(gears.map((g) => [g.id, g]));
  for (const g of gears) if (g.from) g.beta = ang(byId[g.from].pos, g.pos);
  // clearances (planner plane): the idler must clear the centre post / tubes and stay inside the pillar ring
  const idR = tipR(O.idlerTeeth, mc);
  const clear = {
    idlerToCentre: len(I) - idR - (O.tubeR0 + 4 * O.tubeStep),
    idlerToPillars: O.pillars.r - O.pillars.radius - (len(I) + idR),
    layWheelToCentre: len(L) - tipR(O.layWheelTeeth, mc) - O.sun.postR,
    crankToMars: O.crank.r - O.crank.armLen - O.crank.knobR - (O.planets[3].orbit + O.planets[3].r),
    crankToPillars: O.pillars.r - O.pillars.radius - O.crank.r - tipR(O.crankTeeth, mc),
  };
  for (const [k, v] of Object.entries(clear)) if (v < 0.004) throw new Error(`orrery: clearance ${k} = ${v.toFixed(4)} m`);
  for (const P of O.planets) if (P.A + P.B !== 72) throw new Error(`orrery: ${P.id} pair does not sum to 72`);
  return { C: C0, L, K, I, gears, byId, clear, dL };
}

// ---------------------------------------------------------------------------------------------- motion (closed form)
/** smooth trapezoid: 0 before t0, 1 after t1, sine ramps of ru / rd seconds, constant speed between */
export function progress(t, t0, t1, ru, rd) {
  const T = t1 - t0;
  const vmax = 1 / (T - ru / 2 - rd / 2);
  const ramp = (tau, r) => tau / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * tau) / r); // integral of (1 - cos(pi s / r)) / 2
  if (t <= t0) return 0;
  if (t >= t1) return 1;
  const u = t - t0;
  if (u < ru) return vmax * ramp(u, ru);
  const pUp = vmax * (ru / 2);
  if (u < T - rd) return pUp + vmax * (u - ru);
  const w = T - u; // time left
  return 1 - vmax * ramp(w, rd);
}

/** mesh(theta1, z1, z2, beta) -> angle of a gear driven by gear 1 (beta = direction 1 -> 2); tooth 0 on local +X */
export const mesh = (th1, z1, z2, beta) => beta + Math.PI - Math.PI / z2 + (z1 / z2) * (beta - th1);

/**
 * createPlan({ t0, t1, ramp: [up, down], alignDeg, crankTurnsPerYear }) -> plan
 *   plan.year(t) 0..1 · crank(t) · gearAngle(id, t) · arm(i, t) · moon(t) · planetPos(i, t) · moonPos(t)
 *   plan.events: crank ticks, inner-outer conjunctions (laps), stop + alignment — for the score.
 */
export function createPlan(o = {}) {
  const O = o.orrery ?? ORRERY;
  const t0 = o.t0 ?? 0.2, t1 = o.t1 ?? 14.0;
  const [ru, rd] = o.ramp ?? [1.0, 1.6];
  const psi = ((o.alignDeg ?? 0) * Math.PI) / 180;
  const LAY = layout(O);
  const crankPerLay = O.layWheelTeeth / O.crankTeeth; // 4 crank turns per layshaft turn
  const ratios = O.planets.map((P) => P.A / P.B);
  const phi = ratios.map((r) => psi - TAU * r); // arms all reach psi when the year completes
  const moonK = 1 + O.planets[2].moon.fixed / O.planets[2].moon.pinion; // 4
  const year = (t) => progress(t, t0, t1, ru, rd);
  const crank = (t) => -TAU * crankPerLay * year(t); // clockwise from above; the planets go counter-clockwise
  const G = LAY.byId;
  const cache = new Map();
  function gearAngle(id, t) {
    const g = G[id];
    if (id === "crank") return crank(t);
    if (g.sameArbor) return gearAngle(g.sameArbor, t);
    const f = G[g.from];
    return mesh(gearAngle(g.from, t), f.z, g.z, g.beta);
  }
  const arm = (i, t) => phi[i] + TAU * ratios[i] * year(t);
  const moon = (t) => psi + TAU * moonK * (year(t) - 1); // moon's angle round Earth (absolute)
  const planetPos = (i, t) => {
    const a = arm(i, t), r = O.planets[i].orbit;
    return [r * Math.cos(a), O.planetY, -r * Math.sin(a)]; // world xyz
  };
  const moonPos = (t) => {
    const e = planetPos(2, t), a = moon(t), M = O.planets[2].moon;
    return [e[0] + M.dist * Math.cos(a), M.y, e[2] - M.dist * Math.sin(a)];
  };
  // inverse of year(): bisection (monotone)
  const tAtYear = (y) => {
    let a = t0, b = t1;
    for (let k = 0; k < 60; k++) { const mid = (a + b) / 2; if (year(mid) < y) a = mid; else b = mid; }
    return (a + b) / 2;
  };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const events = [];
  // one soft tick per crank-pinion tooth (10 per crank turn)
  const nTicks = Math.round(crankPerLay * O.crankTeeth);
  for (let k = 1; k <= nTicks; k++) events.push({ kind: "tick", t: r3(tAtYear(k / nTicks)), i: k });
  // conjunctions: an inner planet overtakes an outer one (arm angles equal mod 2pi)
  const laps = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const dr = ratios[i] - ratios[j], d0 = (phi[i] - phi[j]) / TAU;
    // d0 + dr * y = n, y in (0, 1)
    for (let n = Math.ceil(d0 + 1e-9); n <= Math.floor(d0 + dr - 1e-9); n++) {
      const y = (n - d0) / dr;
      if (y > 0.01 && y < 0.985) laps.push({ kind: "lap", t: r3(tAtYear(y)), inner: i, outer: j });
    }
  }
  laps.sort((a, b) => a.t - b.t);
  events.push(...laps);
  events.push({ kind: "start", t: t0 }, { kind: "stop", t: t1 }, { kind: "align", t: t1 });
  events.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  return {
    O, LAY, ratios, phi, psi, moonK, crankPerLay, t0, t1,
    year, crank, gearAngle, arm, moon, planetPos, moonPos, tAtYear, events, laps,
  };
}

/** fingerprint(plan) -> short hex of the plan's key numbers (Node and the page must agree) */
export function fingerprint(plan) {
  const nums = [];
  for (const g of plan.LAY.gears) nums.push(g.pos[0], g.pos[1], g.z, g.beta ?? 0);
  for (const e of plan.events) nums.push(e.t);
  for (const t of [0, 3.3, 7.7, 11.1, 15]) for (let i = 0; i < 4; i++) nums.push(plan.arm(i, t));
  let h = 2166136261 >>> 0;
  for (const v of nums) {
    const s = (Math.round(v * 1e6) / 1e6).toFixed(6);
    for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
  }
  return h.toString(16).padStart(8, "0");
}

/** meshCheck(plan, times) -> worst |phase error| (fraction of a tooth) over every meshing pair; 0 = exact */
export function meshCheck(plan, times) {
  let worst = 0;
  for (const g of plan.LAY.gears) {
    if (!g.from) continue;
    const f = plan.LAY.byId[g.from];
    for (const t of times) {
      const th1 = plan.gearAngle(f.id, t), th2 = plan.gearAngle(g.id, t);
      const ph = (f.z * (g.beta - th1)) / TAU + (g.z * (g.beta + Math.PI - th2)) / TAU - 0.5;
      const e = Math.abs(ph - Math.round(ph));
      worst = Math.max(worst, e);
    }
  }
  return worst;
}
