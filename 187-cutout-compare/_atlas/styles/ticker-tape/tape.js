// styles/ticker-tape/tape.js — the ticker plan (pure, Node-safe: no THREE, no window, no DOM).
// Imported by style.js (picture) AND by the demo's scene.config.js (sound), so every click is on its stamp.
//
// The model. Paper tape runs from a reel, under a type wheel (the print head), out through a slot in the dome, along a
// reading bar, over a roller and down into a wire basket where it lies in a heap. The tape moves at a constant speed v.
// Material coordinate m (metres along the paper): the point under the head at time t is m = F(t) = F0 + v t.
// Character k is centred at m_k = (k + 1/2) pitch and is stamped when it is under the head: tau_k = (m_k - F0) / v.
// Downstream distance from the head s = F(t) - m. The drape (head -> bar -> roller -> fall) has a fixed length LD;
// tape with s > LD has landed and lies still in the heap at P(m), a closed-form curve that depends on m only, so the
// heap grows at its newest end while old tape never moves. Everything is a closed form of t or a table built once.
import { FONT_5X7 } from "../../kit/bitmapfont.js";
import { hash01 } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ fixed geometry (m)
export const GEOM = {
  YT: 0.2,              // tape height through the machine and along the reading bar
  W: 0.045,             // tape width
  pitch: 0.026,         // one character along the tape
  dot: 0.0036,          // one 5x7 cell (glyph 18 x 25 mm)
  head: [0, 0.2, 0],    // print point (type wheel touches the tape here)
  wheelR: 0.11,         // type wheel radius (axle at YT + wheelR + 0.002)
  wheelW: 0.036,
  domeR: 0.25,          // glass bell radius (slots at x = +-domeR)
  baseR: 0.29, baseH: 0.13,
  reel: { x: 0.43, r: 0.075 },       // paper reel outside the dome on the right; tape leaves its top
  roller: { x: -0.8, r: 0.018 },     // end of the reading bar; the tape turns down here
  bar: { x0: -0.27, x1: -0.8 },
  basket: { c: [-1.03, 0, 0.06], R: 0.25, H: 0.17 },
  fallLen: 0.3,         // tape length credited to the fall from roller to heap (constant)
  wire: [[1.05, 0.009, 0.62], [0.82, 0.009, 0.5], [0.55, 0.009, 0.42], [0.36, 0.009, 0.3], [0.255, 0.045, 0.2], [0.232, 0.07, 0.17]],
};
const G = GEOM;
export const LUP = G.reel.x;                                        // head -> reel tangent (upstream)
export const LBAR = -G.roller.x;                                    // head -> top of roller
export const LWRAP = (G.roller.r * Math.PI) / 2;                    // quarter turn over the roller
export const LD = LBAR + LWRAP + G.fallLen;                         // the whole drape

// ------------------------------------------------------------------------------------------------ type
export const CHARSET = " ABCDEFGHIJKLMNOPQRSTUVWXYZ·-";             // wheel order; 0 = blank
export const NG = CHARSET.length;
export const glyphIndex = (ch) => Math.max(0, CHARSET.indexOf(ch));
export const GLYPHS = [...CHARSET].map((ch) => FONT_5X7[ch]);        // 7 strings of 5 columns each

// ------------------------------------------------------------------------------------------------ heap curve tables
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(dot(a, a));
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const v3 = { add, sub, mul, dot, cross, len, nrm };

function catmull(pts, perSeg = 40) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < perSeg; j++) {
      const u = j / perSeg, u2 = u * u, u3 = u2 * u;
      out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}

/** loop part of the heap at loop-arc a (closed form given the integrated angle) */
function loopRaw(a, phi, H) {
  const c = H.c;
  const shrink = 1 - H.mound * Math.min(1, a / H.len);                // a mound: wide loops below, smaller on top
  const r = (H.r0 + H.r1 * Math.sin(0.41 * a + 1.3) + H.r2 * Math.sin(1.7 * a)) * shrink;
  const cx = c[0] + H.wander * Math.sin(0.23 * a + 0.4), cz = c[2] + H.wander * Math.cos(0.31 * a + 1.1);
  const y = H.y0 + (H.rise * phi) / (Math.PI * 2) + 0.005 * Math.sin(3 * phi + a);
  return { p: [cx + r * Math.cos(phi), y, cz + r * Math.sin(phi)], r, centre: [cx, y, cz] };
}

/**
 * buildHeap({ loopLen, dm }) -> { dm, n, pos: Float64Array(3n), bin: Float64Array(3n), length, overLen }
 *   The heap from its OLDEST end (m = 0): a stretch lying flat on the desk in front of the basket, up and over the
 *   front rim, down inside, then loops piling up. Sampled every dm metres of tape (arc-length resampled).
 */
export function buildHeap({ loopLen = 24, dm = 0.01, seed = 138 } = {}) {
  const B = G.basket, c = B.c;
  const H = { c, r0: 0.15, r1: 0.03, r2: 0.012, wander: 0.04, y0: 0.02, rise: 0.0041, mound: 0.5, len: loopLen };
  // 1) loops: integrate phi with dphi/da = 1/r(a) (fixed step), then resample by true arc length
  const da = 0.002, loopPts = [], loopCen = [];
  let phi = 1.9;
  for (let a = 0; a <= loopLen + 1e-9; a += da) {
    const L = loopRaw(a, phi, H);
    loopPts.push(L.p); loopCen.push(L.centre);
    phi += da / L.r;
  }
  // 2) overflow: on the desk in front-left of the basket, over the front rim, down inside to the first loop point
  const first = loopPts[0];
  const ctrl = [
    [c[0] + 0.78, 0.0015, c[2] + 0.5], [c[0] + 0.58, 0.0015, c[2] + 0.66], [c[0] + 0.34, 0.0015, c[2] + 0.58],
    [c[0] + 0.12, 0.0015, c[2] + 0.7], [c[0] - 0.12, 0.0015, c[2] + 0.62], [c[0] - 0.2, 0.0015, c[2] + 0.46],
    [c[0] - 0.12, 0.04, c[2] + 0.3], [c[0] - 0.05, B.H + 0.012, c[2] + 0.252],
    [c[0] - 0.02, B.H - 0.02, c[2] + 0.2], [first[0] + 0.02, first[1] + 0.03, first[2] + 0.04], first,
  ];
  const over = catmull(ctrl, 50).map((p) => [p[0], Math.max(0.0015, p[1]), p[2]]);   // never under the desk
  const raw = over.concat(loopPts.slice(1));
  const cen = over.map(() => null).concat(loopCen.slice(1));
  const overCount = over.length;
  // arc length table
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + len(sub(raw[i], raw[i - 1])));
  const total = cum[cum.length - 1];
  const overLen = cum[overCount - 1];
  const n = Math.floor(total / dm) + 1;
  const pos = new Float64Array(3 * n), bin = new Float64Array(3 * n);
  let j = 0;
  const tilt = (m) => 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(0.9 * m + 2.0 * Math.sin(0.37 * m)));   // rad from flat
  for (let i = 0; i < n; i++) {
    const s = i * dm;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const u = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-12);
    const p = add(raw[j], mul(sub(raw[j + 1], raw[j]), u));
    const T = nrm(sub(raw[j + 1], raw[j]));
    let side = cross([0, 1, 0], T);
    if (len(side) < 1e-6) side = [1, 0, 0];
    side = nrm(side);
    let b = side;
    if (s > overLen && cen[j]) {
      // loops: tilt the tape's width up from flat, leaning outward from the loop centre
      const out = sub(p, cen[j]); out[1] = 0;
      const sgn = dot(nrm(out), side) >= 0 ? 1 : -1;
      const ramp = Math.min(1, (s - overLen) / 0.25);
      const a = tilt(s) * ramp;
      b = nrm(add(mul(side, sgn * Math.cos(a)), [0, Math.sin(a), 0]));
    }
    pos.set(p, 3 * i); bin.set(b, 3 * i);
  }
  return { dm, n, pos, bin, length: (n - 1) * dm, overLen, seed };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan({ speed, live, filler, heapLen, duration, wireTime }) -> plan
 *   speed: tape speed (m/s); one character per pitch/speed seconds.
 *   live: text stamped from t = 0 on (repeats); filler: text already in the heap (repeats).
 */
export function createPlan(o = {}) {
  const v = o.speed ?? 0.13, pitch = G.pitch, duration = o.duration ?? 15;
  const heap = buildHeap({ loopLen: o.loopLen ?? 24, dm: 0.01 });
  const heapLen0 = o.heapLen ?? heap.length - v * duration - 0.05;            // heap length at t = 0
  if (heapLen0 + v * duration > heap.length) throw new Error("tape.js: heap table too short");
  const F0 = heapLen0 + LD;
  const F = (t) => F0 + v * t;
  const Mtop = (t) => heapLen0 + v * t;                                       // newest point of the heap
  // characters along the whole tape
  const mMax = F(duration) + LUP + 0.1;
  const N = Math.ceil(mMax / pitch) + 1;
  const k0 = Math.ceil(F0 / pitch - 0.5);                                     // first character stamped at t >= 0
  const live = o.live ?? "NEWS BY THE INCH · IDEAS TRAVEL BY WIRE · THE WIRE NEVER SLEEPS · ";
  const filler = o.filler ?? "HARBOUR LIGHTS ON · MAIL SHIP SIGHTED · RAIN BY EVENING · BRIDGE OPENS AT DAWN · ";
  const text = [];
  for (let k = 0; k < N; k++) {
    if (k >= k0) text.push(live[(k - k0) % live.length]);
    else { const q = k0 - k; text.push(filler[(filler.length - (q % filler.length)) % filler.length]); }
  }
  const glyph = text.map(glyphIndex);
  const tau = (k) => ((k + 0.5) * pitch - F0) / v;
  const dt = pitch / v;                                                       // seconds per character
  // wheel: cumulative forward steps to bring each glyph to the print point (integer data: exact everywhere)
  const steps = new Int32Array(N);
  for (let k = 1; k < N; k++) steps[k] = steps[k - 1] + ((glyph[k] - glyph[k - 1] + NG) % NG);
  const kAt = (t) => Math.floor((F(t) - 0.5 * pitch) / pitch);               // last character stamped at or before t
  const WIRE_T = o.wireTime ?? 0.9;
  const spin = { start: 0.025, stop: 0.06 };                                  // spin starts after a stamp, stops before the next
  const plan = {
    G, v, pitch, dt, F0, F, Mtop, heap, heapLen0, N, k0, text, glyph, steps, tau, kAt, duration, WIRE_T,
    LD, LUP, LBAR, LWRAP,
    /** wheel position in glyph steps (fractional while spinning) */
    wheelSteps(t) {
      const k = kAt(t);
      if (k < 0) return 0;
      if (k + 1 >= N) return steps[N - 1];
      const t0 = tau(k), u = (t - t0 - spin.start) / (dt - spin.start - spin.stop);
      const e = u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      return steps[k] + (steps[k + 1] - steps[k]) * e;
    },
    /** platen lift 0..1 (it presses the tape up against the wheel at each stamp) */
    platen(t) {
      const k = kAt(t);
      if (k < 0 || glyph[k] === 0) return 0;
      const u = t - tau(k);
      return u < 0.022 ? u / 0.022 : u < 0.09 ? 1 - (u - 0.022) / 0.068 : 0;
    },
    /** armature kick 0..1 (the coil pulls it just before the stamp) */
    armature(t) {
      let a = 0;
      for (const k of [kAt(t + 0.05), kAt(t + 0.05) - 1]) {
        if (k < 0 || k >= N || glyph[k] === 0) continue;
        const u = t - (tau(k) - 0.04);
        if (u >= 0 && u < 0.14) a = Math.max(a, u < 0.03 ? u / 0.03 : Math.exp(-(u - 0.03) * 26) * (1 - (u - 0.03) / 0.11));
      }
      return a;
    },
    /** pulses on the wire at t: [{ d (m from the machine end, as a fraction 0..1 of the wire), len (fraction), k }] */
    pulses(t) {
      const out = [];
      const kLo = kAt(t - 0.02), kHi = kAt(t + WIRE_T);
      for (let k = Math.max(0, kLo); k <= kHi && k < N; k++) {
        if (glyph[k] === 0) continue;
        const u = (tau(k) - t) / WIRE_T;                                      // 1 = just entered, 0 = arrives
        if (u < -0.02 || u > 1) continue;
        out.push({ d: u, len: 0.035 + 0.05 * hash01(glyph[k], 7), k });
      }
      return out;
    },
    /** events for the score (and the camera notes) */
    events() {
      const ev = [];
      for (let k = k0; k < N; k++) {
        const t = tau(k);
        if (t >= duration - 0.05) break;
        if (glyph[k] !== 0) ev.push({ kind: "stamp", t, k, ch: text[k], g: glyph[k] });
        const st = steps[Math.min(N - 1, k + 1)] - steps[k];
        if (st > 0 && t + spin.start < duration) ev.push({ kind: "spin", t: t + spin.start, k, steps: st });
      }
      return ev.sort((a, b) => a.t - b.t);
    },
  };
  return plan;
}

/** fingerprint(plan) -> short hex of the integer/table data both Node and the page depend on */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (x) => { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; };
  mix(plan.N); mix(plan.k0);
  for (let k = 0; k < plan.N; k++) { mix(plan.glyph[k]); mix(plan.steps[k]); }
  mix(Math.round(plan.F0 * 1e6)); mix(plan.heap.n);
  return h.toString(16).padStart(8, "0");
}

/** liveString(plan, t0, t1) -> the characters stamped in [t0, t1) (handy for notes / checks) */
export function liveString(plan, t0, t1) {
  let s = "";
  for (let k = Math.max(0, plan.kAt(t0) + 1); k <= plan.kAt(t1 - 1e-9) && k < plan.N; k++) s += plan.text[k];
  return s;
}

// ------------------------------------------------------------------------------------------------ drape (head -> heap)
/**
 * drapeFrame(plan, s, t) -> { p, b } at downstream distance s (negative = upstream toward the reel).
 *   b = the tape's width direction (glyph "up" on the straight run is -z: away from a camera in front).
 */
export function drapeLanding(plan, t) {
  const H = plan.heap, m = plan.Mtop(t);
  const f = m / H.dm, i = Math.min(H.n - 2, Math.max(0, Math.floor(f))), u = f - i;
  const P = (j) => [H.pos[3 * j], H.pos[3 * j + 1], H.pos[3 * j + 2]];
  const Bv = (j) => [H.bin[3 * j], H.bin[3 * j + 1], H.bin[3 * j + 2]];
  const p = add(P(i), mul(sub(P(i + 1), P(i)), u));
  const T = nrm(sub(P(i + 1), P(i)));
  const b = nrm(add(Bv(i), mul(sub(Bv(i + 1), Bv(i)), u)));
  return { p, T, b };
}
export function drapeFrame(plan, s, t, land = drapeLanding(plan, t)) {
  const { YT, roller } = G;
  if (s <= LBAR) return { p: [-s, YT, 0], b: [0, 0, -1] };
  const rc = [roller.x, YT - roller.r, 0];
  if (s <= LBAR + LWRAP) {
    const a = (s - LBAR) / roller.r;
    return { p: [rc[0] - roller.r * Math.sin(a), rc[1] + roller.r * Math.cos(a), 0], b: [0, 0, -1] };
  }
  // the fall: a cubic Hermite from the roller's side, heading down, into the heap's newest point along its tangent
  const u = Math.min(1, (s - LBAR - LWRAP) / G.fallLen);
  const A = [rc[0] - roller.r, rc[1], 0], TA = [0, -1, 0];
  const L = land.p, TL = mul(land.T, -1);
  const d = len(sub(L, A)), k1 = d * 0.9, k2 = d * 0.7;
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  // the heap's tangent T points toward newer tape (into the drape), so the drape arrives along TL = -T
  const p = add(add(mul(A, h00), mul(TA, h10 * k1)), add(mul(L, h01), mul(TL, h11 * k2)));
  const b0 = [0, 0, -1];
  const b = nrm(add(mul(b0, 1 - u), mul(land.b, u)));
  return { p, b };
}
