// styles/canal-lock/levels.js — the lock's step plan. Pure, Node-safe (imports only kit/time.js): no THREE, no window.
// scene.config.js imports it for the SCORE (Node) and style.js / scene.js for the picture (Chrome); both read the same
// numbers. Every channel is a closed form of t:
//   boat x         monotone cubic (Fritsch–Carlson) through keyed positions — never overshoots, stops dead at holds
//   gate leaves    eased 0..1 "closedness" keys per gate pair (0 = folded into the wall recess, 1 = mitred shut)
//   paddles        piecewise-linear opening a(t) 0..1
//   chamber level  Torricelli's orifice law with that opening: d√h/dt = −(k/2)·a(t), so
//                  √h(t) = √H0 − (k/2)·∫a  (exact trapezoid integral of the paddle keys); k is chosen so the level meets
//                  the upper pound exactly at `fillEnd`. Fast while the head is big, slowing to a gentle stop.
//   flow / jets    flow = a·√(h/H0); a paddle jet leaves the gate at v = √(2g·(head over the hole)) and falls freely
//                  to the chamber surface until that surface drowns the hole, then it churns as a boil.
// Units: metres, seconds. World: canal along +X (boat travels +X, uphill), chamber centred on x = 0, water y = 0 low.
import { clamp, smoothstep, ease, rng } from "../../kit/time.js";

export const G = 9.81;

/** Lock geometry (metres). Shared by the picture (walls, gates, water clips) and the planner (jets, clearances). */
export const LOCK = {
  hw: 0.8,            // half width of the channel (inner wall faces at z = ±hw)
  wallT: 0.28,        // wall thickness (coping width)
  x0: -3.4, x1: 3.4,  // lower and upper gate lines (hinge x)
  low: 0.0,           // lower pound level
  high: 1.2,          // upper pound level: the step
  lowBank: 0.35,      // bank / coping height on the low side
  highBank: 1.55,     // bank / coping height on the high side and along the chamber
  ramp: [-6.0, -3.4], // the hill: the bank climbs from lowBank to highBank over this x range
  floor: -0.7,        // chamber floor
  cill: 0.3,          // top of the upper cill (the upper gates stand on it)
  upperBed: 0.3,
  mitre: 0.27,        // how far the closed leaves point upstream at the centre line
  leafT: 0.12,        // leaf thickness
  gateTop: 1.72,
  holeY: 0.75,        // paddle (sluice) openings in the upper leaves
  holeZ: 0.4,
  course: 0.12,       // one brick course
  boatLen: 4.0, boatW: 0.9,
  span: [-22, 22],    // canal length drawn
};

/** bank / coping height along the canal: the hill (smoothstep is a polynomial — bit-identical in Node and Chrome) */
export function bankTop(x) {
  const L = LOCK;
  return L.lowBank + (L.highBank - L.lowBank) * smoothstep(L.ramp[0], L.ramp[1], x);
}

/** x of a gate line (the closed mitre) at lateral z: hinges at gx, centre point gx + mitre */
export function gateLineX(gx, z) {
  return gx + LOCK.mitre * (1 - Math.min(1, Math.abs(z) / LOCK.hw));
}

// ------------------------------------------------------------------------------------ small closed-form helpers
/** monotone cubic through [[t, v], ...] (Fritsch–Carlson). Holds the end values outside the keys. */
export function monotone(keys) {
  const n = keys.length, T = keys.map((k) => k[0]), V = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = 0; m[n - 1] = 0; // start and stop at rest
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (t) => {
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * V[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * V[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

/** eased keys [[t, v, ease?], ...]: the ease of a key applies to the segment arriving at it */
export function keyed(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1, e = "inOutSine"] = keys[i], [t0, v0] = keys[i - 1];
      if (t <= t1) return v0 + (v1 - v0) * ease[e](clamp((t - t0) / Math.max(1e-9, t1 - t0)));
    }
    return keys[keys.length - 1][1];
  };
}

/** piecewise-linear keys and their exact running integral */
function linear(keys) {
  const at = (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
      if (t <= t1) return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
    }
    return keys[keys.length - 1][1];
  };
  const integral = (t) => {
    let s = 0;
    if (t <= keys[0][0]) return keys[0][1] * (t - keys[0][0]);
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
      if (t <= t1) { const v = at(t); return s + (v0 + v) * 0.5 * (t - t0); }
      s += (v0 + v1) * 0.5 * (t1 - t0);
    }
    return s + keys[keys.length - 1][1] * (t - keys[keys.length - 1][0]);
  };
  return { at, integral };
}

// ------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 * cfg: { duration, seed, boat: [[t, x]...], lowerGate: [[t, closed, ease?]...], upperGate: [...],
 *        paddle: [[t, open]...], fillEnd }
 */
export function createPlan(cfg) {
  const L = LOCK;
  const H0 = L.high - L.low, sH0 = Math.sqrt(H0);
  const boatX0 = monotone(cfg.boat);
  const lowerGate = keyed(cfg.lowerGate), upperGate = keyed(cfg.upperGate);
  const pad = linear(cfg.paddle);
  // k: the level meets the upper pound exactly at fillEnd
  const halfK = sH0 / pad.integral(cfg.fillEnd);
  const sqrtHead = (t) => Math.max(0, sH0 - halfK * pad.integral(t));
  const level = (t) => (t >= cfg.fillEnd ? L.high : L.high - sqrtHead(t) * sqrtHead(t));
  const head = (t) => L.high - level(t);
  const paddleAt = (t) => (t >= cfg.fillEnd ? 0 : clamp(pad.at(t)));
  const flow = (t) => paddleAt(t) * sqrtHead(t) / sH0;      // 0..1, relative to a fully open paddle at full head
  const fillStart = cfg.paddle.find((k) => k[1] > 0)?.[0] ?? cfg.fillEnd;
  const prevKey = cfg.paddle.filter((k) => k[1] === 0 && k[0] <= fillStart);
  const crack = prevKey.length ? prevKey[prevKey.length - 1][0] : fillStart;

  /** boat pose: x along the canal, y = the water it floats on, a small surge back while the jets push, bob/pitch/roll */
  const surgeAt = (t) => -0.14 * smoothstep(crack, crack + 1.0, t) * (1 - smoothstep(cfg.fillEnd - 0.6, cfg.fillEnd + 0.7, t));
  const boat = (t) => {
    const f = flow(t);
    const x = boatX0(t) + surgeAt(t) + 0.025 * f * Math.sin(t * 5.3);
    const y = level(t) + 0.012 * Math.sin(t * 2.1) + 0.006 * Math.sin(t * 3.7 + 1.0) + 0.02 * f * Math.sin(t * 9.1);
    const pitch = 0.006 * Math.sin(t * 1.7 + 0.4) + 0.02 * f * Math.sin(t * 6.3);
    const roll = 0.012 * Math.sin(t * 1.3) + 0.025 * f * Math.sin(t * 7.7 + 2.0);
    return { x, y, pitch, roll, speed: (boatX0(t + 0.02) - boatX0(t - 0.02)) / 0.04 };
  };

  /** the paddle jets: free-falling arcs while the chamber is below the holes, then a boil at the surface */
  const jets = (t) => {
    const a = paddleAt(t), c = level(t);
    const drive = Math.max(0, L.high - Math.max(c, L.holeY));
    const v = Math.sqrt(2 * G * drive);
    const fall = Math.max(0, L.holeY - c);
    const tau = Math.sqrt((2 * fall) / G);
    const free = a > 0 && fall > 0.004 ? a * smoothstep(0.004, 0.06, fall) : 0;
    const boil = flow(t) * smoothstep(-0.02, 0.08, c - L.holeY + 0.06);
    return { open: a, v, tau, reach: v * tau, free, boil, holeY: L.holeY, c };
  };

  /** leaks through the closed mitres: water always runs downhill (−x) where one side is higher */
  const leaks = (t) => {
    const c = level(t);
    const up = upperGate(t) > 0.985 ? Math.sqrt(Math.max(0, L.high - 0.08 - c)) / sH0 : 0;     // upper pound -> chamber
    const dn = lowerGate(t) > 0.985 ? Math.sqrt(Math.max(0, c - 0.08 - L.low)) / sH0 : 0;     // chamber -> lower pound
    return { up: clamp(up * 1.2), dn: clamp(dn * 1.2), upFrom: L.high - 0.1, upTo: c, dnFrom: c - 0.1, dnTo: L.low };
  };

  /** water level at x for the boat and the planes */
  const levels = (t) => ({ low: L.low, chamber: level(t), high: L.high });

  // times when the rising chamber surface passes each brick course (bisection on a monotone closed form)
  const crossTime = (y) => {
    let a = crack, b = cfg.fillEnd;
    for (let i = 0; i < 48; i++) { const m = (a + b) / 2; if (level(m) < y) a = m; else b = m; }
    return (a + b) / 2;
  };
  const courses = [];
  for (let k = 1; k * L.course < H0 - 1e-6; k++) courses.push({ k, t: crossTime(L.low + k * L.course), y: L.low + k * L.course });

  // ---------------------------------------------------------------- events (sound) from the same plan
  const ev = [];
  const r = rng(cfg.seed ?? 153);
  const closeL = cfg.lowerGate.filter((k) => k[1] === 1)[0][0], closeL0 = cfg.lowerGate[cfg.lowerGate.findIndex((k) => k[1] === 1) - 1][0];
  const openU = cfg.upperGate.filter((k) => k[1] === 0)[0][0], openU0 = cfg.upperGate[cfg.upperGate.findIndex((k) => k[1] === 0) - 1][0];
  ev.push({ kind: "glide", t: cfg.glide ?? 2.5, dur: 1.6 });
  ev.push({ kind: "creak", t: closeL0, dur: closeL - closeL0, hz: 82 });
  ev.push({ kind: "shut", t: closeL - 0.03 });
  for (let i = 0; i < 8; i++) ev.push({ kind: "ratchet", t: crack + i * 0.045, i });
  for (let i = 0; i < 4; i++) {
    const t0 = crack + 0.05 + i * 0.72;
    ev.push({ kind: "rush", t: t0, dur: 1.15, flow: flow(t0 + 0.35) });
  }
  for (let t = crack + 0.1; t < cfg.fillEnd - 0.15; t += 0.085) {
    if (r.next() < flow(t) * 0.85) ev.push({ kind: "bubble", t: Math.round((t + r.range(0, 0.06)) * 1000) / 1000, pitch: r.range(0.7, 1.5) });
  }
  courses.forEach((c) => ev.push({ kind: "course", t: c.t, k: c.k }));
  ev.push({ kind: "level", t: cfg.fillEnd });
  ev.push({ kind: "creak", t: openU0, dur: openU - openU0, hz: 74 });
  ev.push({ kind: "open", t: openU - 0.05 });
  ev.push({ kind: "depart", t: cfg.depart ?? 10.3, dur: 1.6 });
  if (cfg.hero != null) ev.push({ kind: "hero", t: cfg.hero });
  ev.sort((a, b) => a.t - b.t);

  // the step table (documentation + export): what each channel holds at each key moment
  const stepAt = (t, name) => ({ name, t, boatX: +boat(t).x.toFixed(3), lowerGate: +lowerGate(t).toFixed(3), upperGate: +upperGate(t).toFixed(3),
    paddle: +paddleAt(t).toFixed(3), chamber: +level(t).toFixed(3) });
  const STEPS = [
    stepAt(0, "approach on the low pound"), stepAt(closeL0, "in the chamber"), stepAt(closeL, "lower gates shut"),
    stepAt(crack + 0.35, "paddles up: filling"), stepAt(cfg.fillEnd, "level with the upper pound"),
    stepAt(openU, "upper gates open"), stepAt(cfg.duration, "away on the upper pound"),
  ];

  return { cfg, boat, boatX: boatX0, level, head, flow, paddleAt, lowerGate, upperGate, jets, leaks, levels, courses, events: ev, STEPS,
    fillStart: crack, fillEnd: cfg.fillEnd, halfK };
}

/** short fingerprint of the plan (event times + sampled levels) — compared in Node and in the page */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  plan.events.forEach((e) => { mix(e.t); mix(e.kind.length); });
  for (let t = 0; t <= plan.cfg.duration; t += 0.25) { mix(plan.level(t)); mix(plan.boatX(t)); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
