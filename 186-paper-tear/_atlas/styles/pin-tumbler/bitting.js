// styles/pin-tumbler/bitting.js — the pin-tumbler planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound, camera shots, framing gate).
//
// The lock: a plug (radius Rp) turns inside a housing; five pin chambers cross the shear line (y = Rp) at stations
// X_i. Each chamber holds a key pin (length L0 + c_i·q, c_i = the lock code, an integer) under a driver pin (length Ld)
// under a spring. A key's cut i sits at height H(b_i) = Hmax − b_i·q (b_i = the bitting, an integer), so a key pin
// resting in cut i has its top (the gap between key pin and driver) at H(b_i) + L0 + c_i·q = Rp + (c_i − b_i)·q.
// The gap is on the shear line exactly when b_i === c_i — an INTEGER comparison, the same in Node and Chrome. The plug
// is allowed to turn only if all five compare equal (createPlan asserts it).
//
// While a key slides (tip x = k(t), a planned eased segment), each key pin rides the key's piecewise-linear top
// profile f(u), u = k − X_i (distance from the key tip). The pin tip is a cone (radius rT, height hT); its contact
// height is the exact max of f(u + d) − hT·|d|/rT over |d| ≤ rT, which for a piecewise-linear f is attained at d = 0,
// d = ±rT or a profile vertex inside the footprint (all evaluated). Pins never go below yRest (the chamber stop).
// Springs fill exactly the space between each driver top and the chamber top: they compress, never clip.
import { ease, clamp } from "../../kit/time.js";

// ---------------------------------------------------------------- geometry (metres; x along the key, y up, cut at z = 0)
export const LOCK = {
  N: 5,
  x0: 0.2,            // first station
  pitch: 0.15,
  Rp: 0.2,            // plug radius = shear line height
  Rh: 0.27,           // housing outer radius
  Wt: 0.085,          // tower half depth (z)
  yCt: 0.49,          // chamber top (spring seat)
  yTop: 0.535,        // tower top
  rc: 0.037,          // chamber half width (square chamber)
  rPin: 0.031,        // pin radius
  L: 1.04,            // housing back face (plug runs -tF .. L)
  flange: { r: 0.315, t: 0.035 },
  keyway: { kw: 0.019, yKb: -0.13, yKt: 0.05 },
  L0: 0.17,           // key pin length for code 0 (= Rp - Hmax)
  Ld: 0.13,           // driver pin length
  yRest: -0.08,       // key pin tip with no key (chamber stop)
  tip: { rT: 0.017, hT: 0.012 },
  key: { tk: 0.03, yBot: -0.12, Hmax: 0.03, q: 0.015, flat: 0.035, yTip: -0.095, tipFull: 0.97, maxCut: 6 },
  spring: { r: 0.023, wire: 0.0045, turns: 7 },
  cam: { r: 0.15, t: 0.025, lever: 0.2 },
  boltCase: { x0: 0.035, x1: 0.40, h: 0.11, d: 0.13 },        // offsets from L
  bolt: { x0: 0.06, x1: 0.38, h: 0.07, d: 0.062, throw: 0.2 },  // offsets from L; half height / half depth
};
LOCK.uShoulder = LOCK.key.tipFull + LOCK.flange.t; // key head starts at the plug face when fully in

export const stationX = (i) => LOCK.x0 + i * LOCK.pitch;
export const cutHeight = (b) => LOCK.key.Hmax - b * LOCK.key.q;
export const keyPinLength = (c) => LOCK.L0 + c * LOCK.key.q;

/** keyProfile(bitting) -> { verts: [[u, y]], f(u), peaks: [u] } — top edge of the blade, u = distance back from the tip */
export function keyProfile(bitting) {
  const K = LOCK.key, p = LOCK.pitch, w = K.flat;
  if (bitting.length !== LOCK.N) throw new Error("bitting: need 5 cuts");
  for (const b of bitting) if (!Number.isInteger(b) || b < 0 || b > K.maxCut) throw new Error(`bitting: bad cut ${b}`);
  const us = [];
  for (let i = 0; i < LOCK.N; i++) us[i] = K.tipFull - stationX(i);
  const verts = [[0, K.yTip]];
  const peaks = [];
  const peak = (u) => { verts.push([u, K.Hmax]); peaks.push(u); };
  peak(us[LOCK.N - 1] - p / 2);
  for (let i = LOCK.N - 1; i >= 0; i--) {
    const H = cutHeight(bitting[i]);
    verts.push([us[i] - w / 2, H], [us[i] + w / 2, H]);
    peak(us[i] + p / 2);
  }
  verts.push([LOCK.uShoulder, K.Hmax]);
  for (let j = 1; j < verts.length; j++) if (!(verts[j][0] > verts[j - 1][0])) throw new Error("keyProfile: u not increasing");
  const f = (u) => {
    if (u < 0) return -Infinity;
    if (u >= verts[verts.length - 1][0]) return K.Hmax;
    let j = 1;
    while (verts[j][0] < u) j++;
    const [u0, y0] = verts[j - 1], [u1, y1] = verts[j];
    return y0 + ((y1 - y0) * (u - u0)) / (u1 - u0);
  };
  return { verts, f, peaks, us };
}

/** contact(prof, u) -> height of a cone-tipped pin resting on the profile at u (−Infinity: not on the key) */
export function contact(prof, u) {
  const { rT, hT } = LOCK.tip;
  if (u < -rT) return -Infinity;
  const cand = [0, -rT, rT];
  for (const [vu] of prof.verts) if (Math.abs(vu - u) <= rT) cand.push(vu - u);
  let best = -Infinity;
  for (const d of cand) {
    const y = prof.f(u + d);
    if (y === -Infinity) continue;
    const v = y - (hT * Math.abs(d)) / rT;
    if (v > best) best = v;
  }
  return best;
}

/** segment track: segs [{ t0, t1, x0, x1, e }] -> value at t (holds before/after; null before the first if hideBefore) */
export function segValue(segs, t) {
  if (t <= segs[0].t0) return segs[0].x0;
  for (const s of segs) {
    if (t <= s.t1) {
      if (t < s.t0) return s.x0;
      const u = clamp((t - s.t0) / (s.t1 - s.t0));
      return s.x0 + (s.x1 - s.x0) * ease[s.e ?? "inOutCubic"](u);
    }
  }
  return segs[segs.length - 1].x1;
}

// an attempted turn: quick twist to `amp`, a hard stop, then back (u in 0..1)
function attemptShape(u) {
  if (u <= 0 || u >= 1) return 0;
  if (u < 0.35) return ease.outCubic(u / 0.35);
  if (u < 0.55) return 1;
  return 1 - ease.inOutCubic((u - 0.55) / 0.45);
}

/**
 * createPlan(cfg) -> { keyAt, pinsAt, plugAngle, boltAt, flashAt, markersAt, glowAt, events, cfg, aligned }
 * cfg = { code: [5 ints], keys: [{ id, bitting, segs, show: [t0, t1] }], attempts: [{ t, dur, amp }],
 *         turn: { t0, t1, angle, key }, bolt: { from, to } (fractions of the turn), markers: { t0, t1, fade },
 *         glow: { t, sweep, hold, fall }, slides: [{ key, t0, t1 }] (scrape sounds) }
 */
export function createPlan(cfg) {
  const code = cfg.code;
  for (const c of code) if (!Number.isInteger(c) || c < 0 || c > LOCK.key.maxCut) throw new Error(`code: bad ${c}`);
  const keys = cfg.keys.map((k) => {
    const prof = keyProfile(k.bitting);
    const match = k.bitting.map((b, i) => b === code[i]); // integer comparison
    return { ...k, prof, match, aligned: match.every(Boolean) };
  });
  const keyById = Object.fromEntries(keys.map((k) => [k.id, k]));
  if (cfg.turn && !keyById[cfg.turn.key]?.aligned) throw new Error("plan: the plug may only turn for a key whose cuts all match");
  for (const a of cfg.attempts) {
    const k = keys.find((kk) => a.t >= kk.show[0] && a.t < kk.show[1]);
    if (k && k.aligned) throw new Error("plan: an attempt that fails must not use the right key");
  }

  const keyAt = (t) => keys.map((k) => ({ id: k.id, visible: t >= k.show[0] && t < k.show[1], x: segValue(k.segs, t) }));
  const activeKey = (t) => {
    for (const k of keys) if (t >= k.show[0] && t < k.show[1]) return k;
    return null;
  };

  /** pinsAt(t) -> [{ tip, gap, top, spring, off }] in plug-local / housing coordinates (before plug rotation) */
  const pinsAt = (t) => {
    const k = activeKey(t), kx = k ? segValue(k.segs, t) : 0;
    const out = [];
    for (let i = 0; i < LOCK.N; i++) {
      let tip = LOCK.yRest;
      if (k) tip = Math.max(LOCK.yRest, contact(k.prof, kx - stationX(i)));
      const gap = tip + keyPinLength(code[i]);
      const top = gap + LOCK.Ld;
      out.push({ tip, gap, top, spring: LOCK.yCt - top, off: gap - LOCK.Rp });
    }
    return out;
  };

  const turnAngle = (t) => (cfg.turn ? cfg.turn.angle * ease.inOutCubic(clamp((t - cfg.turn.t0) / (cfg.turn.t1 - cfg.turn.t0))) : 0);
  const plugAngle = (t) => {
    let a = turnAngle(t);
    for (const at of cfg.attempts) a += at.amp * attemptShape((t - at.t) / at.dur);
    return a;
  };
  /** bolt throw 0..1: the cam picks the bolt up between bolt.from and bolt.to of the turn */
  const boltAt = (t) => {
    if (!cfg.turn) return 0;
    const f = turnAngle(t) / cfg.turn.angle;
    return ease.inOutSine(clamp((f - cfg.bolt.from) / (cfg.bolt.to - cfg.bolt.from)));
  };
  /** driver "blocked" flash 0..1 at each failed attempt's hard stop */
  const flashAt = (t) => {
    let v = 0;
    for (const at of cfg.attempts) {
      const ts = at.t + at.dur * 0.3, d = t - ts;
      if (d > -0.06 && d < 0.7) v = Math.max(v, d < 0 ? 1 + d / 0.06 : Math.exp(-d / 0.22));
    }
    return clamp(v);
  };
  /** red miss markers: 0..1 (hidden before markers.t0: the reveal never shows early) */
  const markersAt = (t) => {
    const M = cfg.markers;
    if (!M || t < M.t0 || t >= M.t1) return 0;
    return Math.min(clamp((t - M.t0) / M.fade), clamp((M.t1 - t) / M.fade));
  };
  /** shear-line glow: line level 0..1 and per-ring level (rings light left to right) */
  const glowAt = (t) => {
    const G = cfg.glow;
    if (!G || t < G.t) return { line: 0, rings: [0, 0, 0, 0, 0] };
    const fall = (x) => (t < G.hold ? 1 : Math.max(0, 1 - (t - G.hold) / G.fall));
    const rings = [];
    for (let i = 0; i < LOCK.N; i++) {
      const ti = G.t + (i * G.sweep) / (LOCK.N - 1);
      rings.push(t < ti ? 0 : Math.min(1, (t - ti) / 0.08) * fall());
    }
    const line = Math.min(1, (t - G.t) / (G.sweep + 0.1)) * fall();
    return { line, rings };
  };

  // ---------------------------------------------------------------- events (sound), all from the same plan
  const events = [];
  const solve = (segs, s, target) => {
    // monotone segment: find t in [s.t0, s.t1] with x(t) = target (bisection, fixed 48 steps)
    let a = s.t0, b = s.t1;
    const va = segValue(segs, a) - target;
    for (let it = 0; it < 48; it++) {
      const m = (a + b) / 2, vm = segValue(segs, m) - target;
      if ((vm < 0) === (va < 0)) a = m; else b = m;
    }
    return (a + b) / 2;
  };
  for (const k of keys) {
    for (const s of k.segs) {
      if (s.x0 === s.x1) continue;
      events.push({ kind: "slide", t: Math.max(s.t0, k.show[0]), dur: s.t1 - s.t0, key: k.id, dir: Math.sign(s.x1 - s.x0) });
      const lo = Math.min(s.x0, s.x1), hi = Math.max(s.x0, s.x1);
      for (let i = 0; i < LOCK.N; i++) {
        for (const up of k.prof.peaks) {
          const target = stationX(i) + up;
          if (target <= lo || target >= hi) continue;
          const tt = solve(k.segs, s, target);
          if (tt >= k.show[0] && tt < k.show[1]) events.push({ kind: "tick", t: tt, pin: i, key: k.id });
        }
      }
      if (s.x1 >= LOCK.key.tipFull - 1e-9) events.push({ kind: "seat", t: s.t1, key: k.id, aligned: k.aligned });
    }
  }
  for (const at of cfg.attempts) events.push({ kind: "blocked", t: at.t + at.dur * 0.3, amp: at.amp });
  if (cfg.markers) events.push({ kind: "miss", t: cfg.markers.t0 });
  if (cfg.glow) {
    events.push({ kind: "align", t: cfg.glow.t });
    for (let i = 0; i < LOCK.N; i++) events.push({ kind: "ring", t: cfg.glow.t + (i * cfg.glow.sweep) / (LOCK.N - 1), i });
  }
  if (cfg.turn) {
    events.push({ kind: "turn", t: cfg.turn.t0, dur: cfg.turn.t1 - cfg.turn.t0 });
    events.push({ kind: "turnStop", t: cfg.turn.t1 });
    // the bolt's travel window, found from the same angle curve (bisection on the turn fraction)
    const fr = (f) => {
      let a = cfg.turn.t0, b = cfg.turn.t1;
      for (let it = 0; it < 48; it++) { const m = (a + b) / 2; if (turnAngle(m) / cfg.turn.angle < f) a = m; else b = m; }
      return (a + b) / 2;
    };
    const b0 = fr(cfg.bolt.from), b1 = cfg.bolt.to >= 1 ? cfg.turn.t1 : fr(cfg.bolt.to);
    events.push({ kind: "bolt", t: b0, dur: b1 - b0 }, { kind: "boltStop", t: b1 });
  }
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((a, b) => a.t - b.t || (a.pin ?? 0) - (b.pin ?? 0));

  return { cfg, code, keys, keyById, keyAt, pinsAt, plugAngle, boltAt, flashAt, markersAt, glowAt, events };
}

/** fingerprint(plan, duration) -> short hex of events + sampled pin heights / angles (compare Node and the page) */
export function fingerprint(plan, duration = 15) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e5)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const e of plan.events) { mix(e.t); mix(e.pin ?? -1); }
  for (let t = 0; t <= duration + 1e-9; t += 0.1) {
    for (const p of plan.pinsAt(t)) mix(p.gap);
    mix(plan.plugAngle(t)); mix(plan.boltAt(t));
  }
  return h.toString(16).padStart(8, "0");
}
