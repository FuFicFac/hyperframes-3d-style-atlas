// styles/pneumatic-tubes/network.js — the planner for "Pneumatic Tubes". Pure and Node-safe (no THREE, no window):
// imported by style.js (picture) and by the demo's scene.config.js (camera keys, framing gate, SCORE).
//   buildNetwork(spec)      the tube graph: three octilinear routes in the wall plane (kit pathmath.octilinearRoute) —
//                           hero (S1 inlet -> diverter -> left branch -> S3 tray), right (diverter -> S2 tray) and the
//                           express line behind the diverter — plus coupling and slab-collar stations along them.
//   createPlan(spec, P)     the choreography: every capsule's pose as a closed-form function of t (C1 Hermite speed
//                           profile along its route, then a ballistic drop into the tray), the diverter flap angle, the
//                           note's state, and an event list (every sound cue) derived from the same functions.
// Nothing steps: crossing times are found by bisection on the monotone s(t) once, at load.
import { octilinearRoute } from "../../kit/pathmath.js";
import { clamp, ease } from "../../kit/time.js";

const G = 9.81;

/** C1 cubic Hermite through keys [[t, s, v], ...] (v = ds/dt at the key). Holds s before the first / after the last key. */
export function hermite(keys) {
  const K = keys.map((k) => ({ t: k[0], s: k[1], v: k[2] }));
  const seg = (t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++; return i; };
  const s = (t) => {
    if (t <= K[0].t) return K[0].s;
    if (t >= K[K.length - 1].t) return K[K.length - 1].s;
    const i = seg(t), a = K[i], b = K[i + 1], h = b.t - a.t, u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a.s + (u3 - 2 * u2 + u) * h * a.v + (-2 * u3 + 3 * u2) * b.s + (u3 - u2) * h * b.v;
  };
  const v = (t) => {
    if (t <= K[0].t || t >= K[K.length - 1].t) return 0;
    const i = seg(t), a = K[i], b = K[i + 1], h = b.t - a.t, u = (t - a.t) / h, u2 = u * u;
    return ((6 * u2 - 6 * u) * a.s + (3 * u2 - 4 * u + 1) * h * a.v + (-6 * u2 + 6 * u) * b.s + (3 * u2 - 2 * u) * h * b.v) / h;
  };
  /** first t in [t0, t1] with s(t) >= target (s is monotone by construction; checked in createPlan) */
  const timeAt = (target, t0 = K[0].t, t1 = K[K.length - 1].t) => {
    if (s(t0) >= target) return t0;
    if (s(t1) < target) return Infinity;
    let lo = t0, hi = t1;
    for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2; if (s(m) >= target) hi = m; else lo = m; }
    return hi;
  };
  return { keys: K, s, v, timeAt, t0: K[0].t, t1: K[K.length - 1].t };
}

/** the tube graph */
export function buildNetwork(spec) {
  const N = spec.network, g = N.grid;
  const opts = (level) => ({ grid: g, plane: "xy", level, bend: "round", radius: N.radius, step: 0.02 });
  const hero = octilinearRoute(N.hero, opts(0));
  const right = octilinearRoute(N.right, opts(0));
  const cross = octilinearRoute(N.cross, opts(N.crossZ));
  const J = [N.junction[0] * g, N.junction[1] * g, 0];
  const sJ = hero.project(J);
  const routes = { hero, right, cross };
  // brass collars where a tube passes a floor slab; couplings every `coupling` m, kept clear of collars, the diverter box
  // and the route ends
  const T = spec.tube, D = spec.diverter;
  const slabs = spec.floors.filter((f) => f.slab).map((f) => f.slab);
  const collars = [], couplings = [];
  for (const [name, r] of Object.entries(routes)) {
    for (let s = 0.02; s < r.length; s += 0.02) {
      const a = r.at(s - 0.02).p, b = r.at(s).p;
      for (const sl of slabs) for (const y of sl) if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) collars.push({ route: name, s, y });
    }
    const nearCollar = (s) => collars.some((c) => c.route === name && Math.abs(c.s - s) < 0.3);
    const inBox = (p) => Math.abs(p[0] - J[0]) < D.w / 2 + 0.12 && Math.abs(p[1] - D.cy) < D.h / 2 + 0.12;
    const s0 = name === "hero" ? 0.75 : 0.35;
    for (let s = s0; s < r.length - 0.25; s += T.coupling) {
      const at = r.at(s);
      if (nearCollar(s) || (name !== "cross" && inBox(at.p))) continue;
      couplings.push({ route: name, s, p: at.p, t: at.t });
    }
  }
  return { routes, hero, right, cross, J, sJ, collars, couplings, slabs };
}

/** default choreography (seconds / metres); the demo passes its own over these */
export const DEFAULT_PLAN = {
  noteDrop: [0.12, 0.8], noteFrom: 0.95,
  lid: [0.95, 1.85], lidTurns: 2.5, lidFrom: 0.42,
  slide: [1.95, 2.45],
  // hero speed keys: [t, s | "J+x" | "END", v]
  hero: [[2.45, 0, 0], [3.0, 0.42, 1.1], [6.0, 2.75, 0.75], [7.4, "J", 0.6], [9.0, "J+0.8", 1.0], [11.85, "END", 1.2]],
  flap: [6.3, 6.75],
  cross: [7.45, 8.85],
  rest: { x: -3.25, y: 7.45, settle: 0.32, bounce: 0.035 },
  lidOff: [12.45, 12.85], lidRest: [-3.78, 7.27, 0.08],
  noteOut: [12.85, 13.45], noteTop: [-3.3, 8.44, 0.15],
  unroll: [13.45, 14.4],
  bellDelay: 0.04,
};

export function createPlan(spec, P0 = {}) {
  const P = { ...DEFAULT_PLAN, ...P0 };
  const net = buildNetwork(spec);
  const { hero: R, cross: X } = net;
  const C = spec.capsule, S1 = spec.stations.s1;
  const yC = R.at(0).p[1];
  const resolveS = (v) => (typeof v === "number" ? v : v === "END" ? R.length : v === "J" ? net.sJ : net.sJ + Number(v.slice(2)));
  const H = hermite(P.hero.map(([t, s, v]) => [t, resolveS(s), v]));
  // monotone check: s never decreases (a non-monotone profile would run the capsule backwards)
  for (let t = H.t0; t < H.t1; t += 1 / 240) if (H.v(t) < -1e-9) throw new Error(`pneumatic plan: capsule runs backwards at t=${t.toFixed(3)}`);
  const tEnd = H.t1, vEnd = H.keys[H.keys.length - 1].v;
  const pEnd = R.at(R.length).p, dEnd = R.at(R.length).t;
  const drop = pEnd[1] - P.rest.y;
  const tLand = tEnd + Math.sqrt((2 * drop) / G);
  const xLand = pEnd[0] + dEnd[0] * vEnd * (tLand - tEnd);
  const tSettle = tLand + P.rest.settle;
  const cradleX = S1.cradleX;

  /** hero capsule pose: { p:[x,y,z], dir:[x,y,z] (lid end), phase, tilt } */
  function heroPose(t) {
    if (t < P.slide[0]) return { p: [cradleX, yC, 0], dir: [0, 1, 0], phase: "cradle", tilt: 0 };
    if (t < H.t0) {
      const u = ease.inOutCubic((t - P.slide[0]) / (P.slide[1] - P.slide[0]));
      return { p: [cradleX + (R.at(0).p[0] - cradleX) * u, yC, 0], dir: [0, 1, 0], phase: "slide", tilt: 0 };
    }
    if (t <= tEnd) { const a = R.at(H.s(t)); return { p: a.p, dir: a.t, phase: "route", tilt: 0, s: H.s(t) }; }
    if (t < tLand) {
      const tau = t - tEnd;
      return { p: [pEnd[0] + dEnd[0] * vEnd * tau, pEnd[1] - 0.5 * G * tau * tau, pEnd[2]], dir: dEnd, phase: "fall", tilt: 0.5 * tau / (tLand - tEnd) * 0.35 };
    }
    // landed: slide to rest with a damped hop
    const u = clamp((t - tLand) / P.rest.settle);
    const x = xLand + (P.rest.x - xLand) * ease.outCubic(u);
    const hop = P.rest.bounce * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u);
    const tilt = 0.175 * Math.cos(u * Math.PI * 2.5) * (1 - u) * (1 - u);
    return { p: [x, P.rest.y + hop, 0], dir: dEnd, phase: t < tSettle ? "land" : "rest", tilt };
  }
  /** express capsule on the line behind the diverter (hidden outside its window) */
  function crossPose(t) {
    if (t < P.cross[0] || t > P.cross[1]) return null;
    const u = (t - P.cross[0]) / (P.cross[1] - P.cross[0]);
    const a = X.at(u * X.length);
    return { p: a.p, dir: a.t };
  }
  /** diverter flap angle: +A (open right, the previous capsule's setting) swings to -A (open left) */
  const flapAngle = (t) => {
    const A = spec.diverter.angle;
    const u = clamp((t - P.flap[0]) / (P.flap[1] - P.flap[0]));
    return A - 2 * A * ease.outBack(u);
  };
  /** lid: twisting on at the cradle, riding with the capsule, then twisting off in the tray */
  function lidState(t) {
    if (t < P.lid[1]) {
      const u = clamp((t - P.lid[0]) / (P.lid[1] - P.lid[0]));
      const k = ease.outCubic(u);
      return { attached: false, lift: P.lidFrom * (1 - k), spin: -P.lidTurns * Math.PI * 2 * (1 - k), visible: t >= P.lid[0] - 0.25 };
    }
    if (t < P.lidOff[0]) return { attached: true, lift: 0, spin: 0, visible: true };
    const u = clamp((t - P.lidOff[0]) / (P.lidOff[1] - P.lidOff[0]));
    return { attached: true, off: u, lift: 0.05 * ease.inCubic(Math.min(1, u * 1.6)), spin: 1.5 * Math.PI * 2 * ease.inQuad(u), visible: true };
  }
  /** note: { phase, u, unroll } */
  function noteState(t) {
    if (t < P.noteDrop[0]) return { phase: "above", u: 0, unroll: 0 };
    if (t < P.noteDrop[1]) return { phase: "drop", u: ease.inQuad((t - P.noteDrop[0]) / (P.noteDrop[1] - P.noteDrop[0])), unroll: 0 };
    if (t < P.noteOut[0]) return { phase: "inside", u: 1, unroll: 0 };
    if (t < P.unroll[0]) return { phase: "out", u: (t - P.noteOut[0]) / (P.noteOut[1] - P.noteOut[0]), unroll: 0 };
    return { phase: "unroll", u: 1, unroll: ease.inOutSine((t - P.unroll[0]) / (P.unroll[1] - P.unroll[0])) };
  }

  // ---------------------------------------------------------------- events (every sound cue)
  const ev = [];
  const push = (kind, t, x = {}) => ev.push({ kind, t, ...x });
  push("noteDrop", P.noteDrop[1]);
  for (let i = 0; i < 8; i++) push("twist", P.lid[0] + ((i + 0.5) * (P.lid[1] - P.lid[0])) / 8, { k: i });
  push("seat", P.lid[1]);
  push("slide", P.slide[0], { dur: P.slide[1] - P.slide[0] });
  push("launch", H.t0, { dur: 6.2 });
  for (const c of net.couplings) if (c.route === "hero") { const tc = H.timeAt(c.s); if (tc < tEnd) push("coupling", tc, { v: H.v(tc), y: c.p[1] }); }
  for (const c of net.collars) if (c.route === "hero") { const tc = H.timeAt(c.s); if (tc < tEnd) push("collar", tc, { v: H.v(tc) }); }
  push("flap", P.flap[0], { dur: P.flap[1] - P.flap[0] });
  push("flapStop", P.flap[1]);
  push("junction", H.timeAt(net.sJ));
  push("cross", P.cross[0], { dur: P.cross[1] - P.cross[0] });
  // bends: where the route turns (fillet middles), found from the tangent turning
  const bends = [];
  for (let s = 0.05; s < R.length - 0.05; s += 0.01) {
    const a = R.at(s - 0.04).t, b = R.at(s + 0.04).t;
    const turn = 1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    if (turn > 0.004 && (!bends.length || s - bends[bends.length - 1] > 0.5)) bends.push(s);
  }
  for (const s of bends) { const tb = H.timeAt(s); if (tb > 8.5 && tb < tEnd) push("bend", tb, { v: H.v(tb) }); }
  push("ride", 9.0, { dur: tEnd - 9.0 });
  push("exit", tEnd);
  push("land", tLand);
  push("bell", tLand + P.bellDelay);
  for (let i = 0; i < 4; i++) push("twist", P.lidOff[0] + ((i + 0.5) * (P.lidOff[1] - P.lidOff[0])) / 5, { k: i });
  push("lidPop", P.lidOff[1]);
  push("unroll", P.unroll[0], { dur: P.unroll[1] - P.unroll[0] });
  ev.sort((a, b) => a.t - b.t);

  return {
    P, net, H, heroPose, crossPose, flapAngle, lidState, noteState, events: ev, bends,
    times: { launch: H.t0, junction: H.timeAt(net.sJ), end: tEnd, land: tLand, settle: tSettle, bell: tLand + P.bellDelay },
  };
}

/** a short fingerprint of the plan's key numbers (compare Node vs page) */
export function fingerprint(plan) {
  const nums = [plan.net.hero.length, plan.net.sJ, plan.times.junction, plan.times.land, plan.events.length, plan.net.couplings.length];
  let h = 2166136261;
  for (const n of nums) { const s = n.toFixed(6); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } }
  return h.toString(16);
}
