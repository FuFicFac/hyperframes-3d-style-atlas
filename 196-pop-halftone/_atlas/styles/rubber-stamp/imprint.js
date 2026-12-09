// styles/rubber-stamp/imprint.js — the rubber-stamp planner. Pure: no THREE, no window, no DOM (Node-safe; imported by
// style.js for the picture and by the demo's scene.config.js for the sound).
//
//  - The motif: a carved leaf (asymmetric: curved stem, a small side leaf on the left, three berries on the right) as an
//    analytic signed distance in face units (x right, y "up" = away from the printer = world -z at yaw 0). The PRINT is
//    this picture; the rubber face shows it mirrored simply because the face is the same picture seen from below.
//  - The press plan: stamp pose keys (position of the face centre + YXZ euler), ink dabs and presses (position, yaw,
//    colour, ink load, contact time). A print is visible iff t >= its contact time: nothing accumulates.
//  - Coverage: motif mask x seeded value noise scaled by the ink load (a fresh inking prints dense, later presses patchy).
import { clamp, smoothstep, ease, lerp } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";

// ---------------------------------------------------------------- geometry of the stamp and the desk (metres)
export const STAMP = {
  face: 0.12,          // printing area (square)
  relief: 0.0032,      // carved depth
  rubber: 0.004,       // rubber sheet under the relief
  block: { w: 0.136, h: 0.03, radius: 0.006 },
  handle: { h: 0.105, knob: 0.032, neck: 0.016 },
};
export const DESK = {
  paper: { w: 0.64, d: 0.44, x: 0.02, z: 0.02, y: 0.0012 },
  pads: [
    { id: "green", x: -0.15, z: -0.41, w: 0.17, d: 0.16, h: 0.022 },
    { id: "rust", x: 0.15, z: -0.41, w: 0.17, d: 0.16, h: 0.022 },
  ],
};
export const padTop = (k) => DESK.pads[k].h - 0.002; // felt top

// ---------------------------------------------------------------- the motif (signed distance, + inside)
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
// distance from p to segment ab
function segD(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  const h = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy));
  const dx = wx - vx * h, dy = wy - vy * h;
  return [Math.sqrt(dx * dx + dy * dy), h];
}
// a leaf blade from base (bx,by), direction a, length L, half width W: returns { sd, s, d } (sd + inside)
function blade(x, y, bx, by, a, L, W) {
  const [u, v] = rot(x - bx, y - by, -a); // u along, v across
  const s = u / L;
  const w = s <= 0 || s >= 1 ? 0 : W * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 0.9) * (1 - 0.18 * s);
  const inside = w - Math.abs(v);
  // approximate distance: across-distance inside the span, else distance to the ends
  let sd;
  if (s > 0 && s < 1) sd = inside;
  else sd = -Math.min(Math.hypot(u, v), Math.hypot(u - L, v));
  return { sd: Math.max(sd, -1), s, v, w };
}
// midrib + side veins carved into a blade: returns sd of the carved channels (+ inside a channel)
function veins(B, L, W, nv, wid) {
  if (B.s <= 0.03 || B.s >= 0.94) return -1;
  let best = wid - Math.abs(B.v); // midrib
  for (let k = 1; k <= nv; k++) {
    const s0 = k / (nv + 1) * 0.86;
    for (const side of [-1, 1]) {
      // vein from (s0, 0) to (s0 + .17, side * .8w) in (s*L, v) space
      const ax = s0 * L, ay = 0, bx = (s0 + 0.2) * L, by = side * W * 0.62;
      const [d, h] = segD(B.s * L, B.v, ax, ay, bx, by);
      best = Math.max(best, wid * (1 - 0.45 * h) - d);
    }
  }
  // keep veins off the outline
  return Math.min(best, B.sd - wid * 1.4);
}
// quadratic bezier stroke distance (sampled; precise enough for a 4 mm stem)
const STEM = [[-0.18, -0.4], [-0.3, -0.72], [-0.62, -0.82]];
function stemD(x, y) {
  let best = 9;
  const N = 24;
  let prev = STEM[0];
  for (let i = 1; i <= N; i++) {
    const u = i / N, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    const p = [a * STEM[0][0] + b * STEM[1][0] + c * STEM[2][0], a * STEM[0][1] + b * STEM[1][1] + c * STEM[2][1]];
    best = Math.min(best, segD(x, y, prev[0], prev[1], p[0], p[1])[0]);
    prev = p;
  }
  return best;
}
const BERRIES = [[0.42, -0.5, 0.085], [0.6, -0.33, 0.07], [0.66, -0.6, 0.06]];
/** motifSD(x, y): signed distance (face units, -1..1 across the face), positive on the raised (printing) parts. */
export function motifSD(x, y) {
  x -= 0.13; // centre the motif on the face
  const a1 = 1.08, L1 = 1.42, W1 = 0.36;                          // main leaf, tilted up-right
  const B1 = blade(x, y, -0.2, -0.38, a1, L1, W1);
  let leaf = Math.min(B1.sd, -veins(B1, L1, W1, 5, 0.026));
  const a2 = 2.55, L2 = 0.5, W2 = 0.14;                           // small side leaf, up-left from the stem
  const B2 = blade(x, y, -0.36, -0.69, a2, L2, W2);
  const leaf2 = Math.min(B2.sd, -veins(B2, L2, W2, 2, 0.02));
  const stem = 0.042 - stemD(x, y);
  let berries = -1;
  for (const [bx, by, r] of BERRIES) berries = Math.max(berries, r - Math.hypot(x - bx, y - by));
  // a small round highlight carved out of each berry reads as a berry, not a dot
  for (const [bx, by, r] of BERRIES) berries = Math.min(berries, Math.hypot(x - bx + r * 0.32, y - by - r * 0.32) - r * 0.26);
  return Math.max(leaf, leaf2, stem, berries);
}
/** relief height 0..1 with a soft bevel of `bevel` face units */
export const motifHeight = (x, y, bevel = 0.018) => smoothstep(-bevel, bevel, motifSD(x, y));

// ---------------------------------------------------------------- ink coverage of one print
/**
 * printCoverage(press, x, y) -> 0..1 ink coverage at face point (x, y) of a print.
 * mask x noise scaled by load: blotchy fbm (big patches), fine tooth (paper grain picking up ink), a pressure
 * gradient across the face (one edge pressed harder), and ink pooling on the edges of the raised shapes.
 */
export function printCoverage(p, x, y) {
  const sd = motifSD(x, y);
  if (sd < -0.03) return 0;
  const spread = 0.004 + 0.008 * p.load;                         // a fresh inking squeezes out a hair past the edge
  const m = smoothstep(-0.008, 0.008, sd + spread);
  if (m <= 0) return 0;
  const sx = 3.2, s = p.seed;
  const blot = fbm2(x * sx + 17.3 + s * 3.1, y * sx + 5.7, { seed: 40 + s, octaves: 3, period: 4096 });
  const tooth = fbm2(x * 22 + s * 13, y * 22, { seed: 90 + s, octaves: 2, period: 4096 });
  const grad = p.grad * (Math.cos(p.gradA) * x + Math.sin(p.gradA) * y);
  const edge = 0.22 * Math.exp(-Math.max(0, sd) / 0.03);
  const dens = p.load + 0.85 * (blot - 0.5) + 0.5 * (tooth - 0.5) + grad + edge;
  const c = smoothstep(0.4, 0.8, dens);
  return m * c;
}

// ---------------------------------------------------------------- the press plan
const E = (n) => ease[n] ?? ease.inOutCubic;
/** keys: [{ t, p:[x,y,z], r:[rx,ry,rz], e }] (e applies to the segment arriving at the key) -> pose at t */
function sampleKeys(keys, t) {
  if (t <= keys[0].t) return { p: [...keys[0].p], r: [...keys[0].r] };
  for (let i = 1; i < keys.length; i++) {
    const k1 = keys[i];
    if (t <= k1.t) {
      const k0 = keys[i - 1];
      const u = E(k1.e)((t - k0.t) / (k1.t - k0.t));
      const p = [0, 1, 2].map((j) => lerp(k0.p[j], k1.p[j], u));
      const r = [0, 1, 2].map((j) => lerp(k0.r[j], k1.r[j], u));
      // optional lift arc on long travels: rise hop * 4u(1-u)
      if (k1.hop) p[1] += k1.hop * 4 * u * (1 - u);
      return { p, r };
    }
  }
  const L = keys[keys.length - 1];
  return { p: [...L.p], r: [...L.r] };
}

/**
 * pressKeys({ tc, x, z, y, yaw, down, dwell, up, hover, rock, squash }) -> keys for one press (contact at tc).
 * The face centre comes down to y (the surface), dwells (optionally rocking), and lifts back to hover height.
 */
export function pressKeys(o) {
  const { tc, x, z, y = DESK.paper.y, yaw = 0, down = 0.14, dwell = 0.08, up = 0.14, hover = 0.045, rock = null, sink = 0.0004, upTo = null, eDown = "inQuad", eUp = "outQuad" } = o;
  const keys = [
    { t: tc - down, p: [x, y + hover, z], r: [0, yaw, 0], e: o.eIn ?? "inOutCubic", hop: o.hop ?? 0 },
    { t: tc, p: [x, y - sink, z], r: [0, yaw, 0], e: eDown },
  ];
  if (rock) {
    const n = rock.length, step = dwell / (n + 1);
    rock.forEach((rr, i) => keys.push({ t: tc + step * (i + 1), p: [x, y - sink, z], r: [rr[0], yaw, rr[1]], e: "inOutSine" }));
  }
  keys.push({ t: tc + dwell, p: [x, y - sink, z], r: [0, yaw, 0], e: "inOutSine" });
  const top = upTo ?? { p: [x, y + hover, z], r: [0, yaw, 0] };
  keys.push({ t: tc + dwell + up, p: top.p, r: top.r, e: eUp });
  return keys;
}

/**
 * createPlan({ keys, inks:[{ tc, col, dwell }], presses:[{ tc, x, z, yaw, col, load, dwell }], loads }) -> plan
 *   plan.poseAt(t) -> { p, r }      face centre + YXZ euler of the stamp
 *   plan.inkAt(t)  -> { col, wet, gloss } ink on the face (col 0 = green, 1 = rust)
 *   plan.prints    -> [{ i, tc, x, z, yaw, col, load, seed, grad, gradA }]  (visible iff t >= tc)
 *   plan.events    -> [{ t, kind, ... }] for the score
 */
export function createPlan(cfg) {
  const keys = [...cfg.keys].sort((a, b) => a.t - b.t);
  for (let i = 1; i < keys.length; i++) if (!(keys[i].t > keys[i - 1].t)) throw new Error(`imprint: key times not increasing at ${keys[i].t}`);
  const prints = cfg.presses.map((p, i) => ({
    i, tc: p.tc, x: p.x, z: p.z, yaw: p.yaw ?? 0, col: p.col, load: p.load, dwell: p.dwell ?? 0.08,
    seed: 3 + i * 7, grad: 0.1 + 0.05 * ((i * 5) % 3), gradA: (i * 2.39996) % (Math.PI * 2),
  }));
  const inks = cfg.inks.map((k) => ({ ...k }));
  // ink state on the face: each dab fills it (wet 1, colour switches under the pad); each press leaves the next load
  const inkAt = (t) => {
    let col = 0, wet = 0, last = -Infinity;
    for (const k of inks) if (t >= k.tc) { col = k.col; wet = 1; last = k.tc; }
    // after a press the face holds what the NEXT press of this inking will print (its load), or a thin film
    for (let i = 0; i < prints.length; i++) {
      const p = prints[i];
      if (p.tc < last || t < p.tc + p.dwell) continue;
      const nx = prints[i + 1];
      const nextDab = inks.find((k) => k.tc > p.tc);
      wet = nx && (!nextDab || nx.tc < nextDab.tc) ? nx.load : 0.32;
    }
    const since = t - last;
    const gloss = last > -Infinity ? wet * (0.5 + 0.5 * Math.exp(-Math.max(0, since) / 4)) : 0;
    return { col, wet, gloss };
  };
  const events = [];
  for (const k of inks) {
    events.push({ t: k.tc, kind: "dab", col: k.col });
    (k.rocks ?? []).forEach((rt, j) => events.push({ t: rt, kind: "rock", j }));
    events.push({ t: k.tc + (k.dwell ?? 0.3), kind: "liftPad" });
  }
  for (const p of prints) {
    events.push({ t: p.tc, kind: p.i === 0 ? "pressFirst" : "press", load: p.load, col: p.col, x: p.x });
    events.push({ t: p.tc + p.dwell, kind: p.i === 0 ? "reveal" : "peel", load: p.load, x: p.x });
  }
  for (const m of cfg.moves ?? []) events.push({ t: m.t, kind: "move", dur: m.dur });
  for (const x of cfg.extraEvents ?? []) events.push({ ...x });
  events.sort((a, b) => a.t - b.t);
  return { keys, prints, inks, events, poseAt: (t) => sampleKeys(keys, t), inkAt };
}

/** short fingerprint of the plan's key numbers (compare Node vs page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const add = (v) => { const s = (Math.round(v * 1e5) | 0) >>> 0; h ^= s; h = Math.imul(h, 16777619) >>> 0; };
  for (const k of plan.keys) { add(k.t); k.p.forEach(add); k.r.forEach(add); }
  for (const p of plan.prints) { add(p.tc); add(p.x); add(p.z); add(p.load); add(p.col); }
  return h.toString(16).padStart(8, "0");
}
