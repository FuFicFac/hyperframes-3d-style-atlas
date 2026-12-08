// styles/newtons-cradle/swing.js — the Newton's-cradle planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (SCORE, framing gate), so the picture and every
// click come from the same numbers.
//
// Model (idealised, small-angle, closed form):
//  * Every ball is a pendulum of length L (pivot axis -> centre) hanging from pivots spaced exactly 2R apart, so the
//    row touches at rest with no gap and no overlap.
//  * A swing phase is ONE virtual pendulum phi(s) (s = phase time). The group of n balls on the left takes
//    min(phi, 0), the group of n on the right takes max(phi, 0); the middle balls stay at exactly 0. That is the
//    textbook "n in, n out" exchange: at every zero crossing (an impact) the moving group stops dead and the group on
//    the far side leaves with the same speed (less a small loss).
//  * Before the first impact phi = sgn0 * A0 * cos(w s); after impact k (k = 0, 1, ...) at s_k = T/4 + k T/2,
//    phi = sgnOut_k * A_{k+1} * sin(w (s - s_k)) with A_k = A0 * d^k (a per-impact damping table).
//  * Impact k is integer-indexed: its time is a closed form, so sound (Node) and picture (Chrome) can never disagree
//    about how many clicks there are or which side moves.
//  * Slow motion is a monotone time warp s(t) (cubic Hermite segments + holds). The pulse that crosses the still
//    balls during the slow-motion impact is art-directed (a real one takes microseconds).
//  * Balls are drawn back by a thin pull thread that winds onto a brass spool on the frame's end; release = the
//    thread lets go and whips back to the spool.

export const CRADLE = {
  N: 5,
  R: 0.06,          // ball radius (m)
  L: 0.44,          // pivot axis -> ball centre (m)
  g: 9.81,
  pivotY: 0.61,     // height of the two top rails (pivot axis)
  railZ: 0.2,       // rails at z = +-railZ: each ball hangs on a V of two threads
  baseTop: 0.06,    // walnut base top
  postX: 0.56,      // the end frames (posts) at x = +-postX
  spool: { x: 0.535, y: 0.34, r: 0.018 },   // pull-thread spools on the end frames (x mirrored for the left one)
};

export const pivotX = (i, C = CRADLE) => (i - (C.N - 1) / 2) * 2 * C.R;
/** ball centre for ball i at angle th (rad, + = swung toward +x) */
export const ballCentre = (i, th, C = CRADLE) => [pivotX(i, C) + C.L * Math.sin(th), C.pivotY - C.L * Math.cos(th), 0];
/** the eyelet on top of the ball (where the two suspension threads meet) */
export const eyelet = (i, th, C = CRADLE) => [pivotX(i, C) + (C.L - C.R) * Math.sin(th), C.pivotY - (C.L - C.R) * Math.cos(th), 0];

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const inOutSine = (u) => -(Math.cos(Math.PI * clamp01(u)) - 1) / 2;
const outCubic = (u) => 1 - (1 - clamp01(u)) ** 3;
const hermite = (u, p0, p1, m0, m1) => {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
};

/**
 * createPlan(cfg) -> plan
 * cfg = {
 *   lift:   { ball, from, to, A }            first pull-back (A in rad, negative side for the left ball)
 *   phases: [{ id, n, tRel, sgn0, A0 | "carry", damp, warp?: [[t0, t1, s0, s1, m0, m1], ...] (absolute t), end? }]
 *   hold:   { ball, liftFrom, liftTo }       the catch-and-draw between phases (second group joins the first)
 *   lines:  [{ id, side: -1|1, ball, on, hook, rel, retract }]
 *   pulse:  { t, dur, fall }                 the slow-motion pulse through the still balls
 * }
 */
export function createPlan(cfg, C = CRADLE) {
  const w = Math.sqrt(C.g / C.L);
  const T = (2 * Math.PI) / w;
  const sK = (k) => T / 4 + (k * T) / 2;

  // ---- phases ---------------------------------------------------------------------------------------------------
  const phases = [];
  let carry = null;
  for (const p of cfg.phases) {
    const A0 = p.A0 === "carry" ? carry : p.A0;
    const ph = { ...p, A0 };
    // the warp must be monotone (time never runs backwards): Fritsch–Carlson test on every moving segment
    for (const [t0, t1, s0, s1, m0, m1] of p.warp ?? []) {
      if (s1 === s0) { if (m0 || m1) throw new Error(`swing: hold segment at ${t0} needs zero slopes`); continue; }
      const dl = (s1 - s0) / (t1 - t0), a = m0 / dl, b = m1 / dl;
      if (dl < 0 || a < 0 || b < 0 || a * a + b * b > 9) throw new Error(`swing: warp segment ${t0}-${t1} is not monotone`);
    }
    // warp: s(t) for t inside the phase (absolute t); before the first segment s = t - tRel; after the last: hold
    ph.sAt = (t) => {
      const W = p.warp;
      if (!W || !W.length || t <= W[0][0]) return t - p.tRel;
      for (const [t0, t1, s0, s1, m0, m1] of W) {
        if (t <= t1) {
          const d = t1 - t0, u = (t - t0) / d;
          return hermite(u, s0, s1, m0 * d, m1 * d);
        }
      }
      return W[W.length - 1][3];
    };
    ph.amp = (k) => A0 * p.damp ** k; // amplitude of the half swing after impact k-1 (k = 0: the release swing)
    ph.phi = (s) => {
      if (s <= 0) return p.sgn0 * A0;
      if (s < sK(0)) return p.sgn0 * A0 * Math.cos(w * s);
      const k = Math.floor((s - sK(0)) / (T / 2));
      const sgnOut = -p.sgn0 * (k % 2 === 0 ? 1 : -1);
      return sgnOut * ph.amp(k + 1) * Math.sin(w * (s - sK(k)));
    };
    // the impacts that happen inside this phase (integer-indexed), with their real times
    ph.impacts = [];
    const sEnd = p.end != null ? ph.sAt(p.end) : Infinity;
    for (let k = 0; k < 64; k++) {
      const s = sK(k);
      if (s > sEnd + 1e-9) break;
      let t;
      if (p.warp && p.warp.length && s > p.warp[0][2] - 1e-9) {
        // inside the warp: impacts are placed exactly on a segment end (the plan asserts this below)
        const seg = p.warp.find((g) => Math.abs(g[3] - s) < 1e-9 && g[2] !== g[3]);
        if (!seg) throw new Error(`swing: impact ${k} of phase ${p.id} falls inside a warp segment — put it on a key`);
        t = seg[1];
      } else t = p.tRel + s;
      if (t > (cfg.duration ?? Infinity)) break;
      ph.impacts.push({ k, s, t, n: p.n, speed: ph.amp(k) * w, side: -p.sgn0 * (k % 2 === 0 ? 1 : -1) });
    }
    if (p.end != null) carry = Math.abs(ph.phi(ph.sAt(p.end)));
    phases.push(ph);
  }

  const lift = cfg.lift, hold = cfg.hold;
  const P1 = phases[0], P2 = phases[1];
  const N = C.N;

  /** anglesAt(t) -> [N] angles (rad). Every ball's state is a closed form of t. */
  function anglesAt(t) {
    const a = new Array(N).fill(0);
    if (t < P1.tRel) {
      a[lift.ball] = lift.A * inOutSine((t - lift.from) / (lift.to - lift.from));
      return a;
    }
    const groupSet = (ph, phi) => {
      for (let j = 0; j < ph.n; j++) { a[j] = Math.min(phi, 0); a[N - 1 - j] = Math.max(phi, 0); }
    };
    if (!P2 || t < P2.tRel) {
      const phi = P1.phi(P1.sAt(t));
      groupSet(P1, phi);
      if (P2 && hold && t > hold.liftFrom) {
        // the caught ball waits at the top; its neighbour is drawn up to join it
        a[hold.ball] = phi * inOutSine((t - hold.liftFrom) / (hold.liftTo - hold.liftFrom));
      }
      return a;
    }
    groupSet(P2, P2.phi(t - P2.tRel));
    return a;
  }

  /** ballsAt(t) -> [{ c:[x,y,z], th, eye:[x,y,z] }] */
  const ballsAt = (t) => anglesAt(t).map((th, i) => ({ th, c: ballCentre(i, th, C), eye: eyelet(i, th, C) }));

  /** pull-thread attach point on a ball: top-outer at 45 deg, rotated with the ball */
  const attach = (i, th, side) => {
    const c = ballCentre(i, th, C), k = Math.SQRT1_2 * C.R;
    const lx = side * k, ly = k; // local (x, y) before rotation
    return [c[0] + lx * Math.cos(th) - ly * Math.sin(th), c[1] + lx * Math.sin(th) + ly * Math.cos(th), 0];
  };
  const spoolAt = (side) => [side * C.spool.x, C.spool.y, 0];

  /** linesAt(t) -> [{ id, side, from:[x,y,z] (spool), to:[x,y,z], visible, len }] */
  function linesAt(t) {
    const ang = anglesAt(t);
    return cfg.lines.map((L) => {
      const sp = spoolAt(L.side);
      let to = sp, visible = false;
      if (t >= L.on && t < L.rel + L.retract) {
        visible = true;
        if (t < L.hook) {
          const u = outCubic((t - L.on) / (L.hook - L.on));
          const target = attach(L.ball, anglesAt(L.hook)[L.ball], L.side);
          to = [sp[0] + (target[0] - sp[0]) * u, sp[1] + (target[1] - sp[1]) * u, 0];
        } else if (t < L.rel) {
          to = attach(L.ball, ang[L.ball], L.side);
        } else {
          const u = clamp01((t - L.rel) / L.retract) ** 0.6;
          const from = attach(L.ball, anglesAt(L.rel)[L.ball], L.side);
          to = [from[0] + (sp[0] - from[0]) * u, from[1] + (sp[1] - from[1]) * u, 0];
        }
      }
      const len = Math.hypot(to[0] - sp[0], to[1] - sp[1]);
      return { id: L.id, side: L.side, ball: L.ball, from: sp, to, visible: visible && len > 1e-4, len };
    });
  }

  /** pulseAt(t) -> { x, amp } — the highlight crossing the still balls during the slow-motion impact (art-directed) */
  function pulseAt(t) {
    const Pz = cfg.pulse;
    if (!Pz || t < Pz.t - 0.02 || t > Pz.t + Pz.dur + Pz.fall) return { x: 0, amp: 0 };
    const u = clamp01((t - Pz.t) / Pz.dur);
    const x0 = pivotX(0, C) + C.R, x1 = pivotX(N - 1, C) - C.R; // contact 0|1 -> contact 3|4
    const rise = clamp01((t - Pz.t + 0.02) / 0.1);
    const fall = 1 - clamp01((t - Pz.t - Pz.dur) / Pz.fall);
    return { x: x0 + (x1 - x0) * u, amp: rise * fall, u };
  }

  // ---- events (for SCORE): every time comes from the integer-indexed plan --------------------------------------
  const events = [];
  events.push({ kind: "wind", t: Math.max(0, lift.from), dur: lift.to - Math.max(0, lift.from), side: -1 });
  for (const L of cfg.lines) {
    if (L.on > 0 && L.hook > L.on) events.push({ kind: "cast", t: L.on, dur: L.hook - L.on, side: L.side });
    events.push({ kind: "release", t: L.rel, side: L.side });
  }
  if (hold) events.push({ kind: "wind", t: hold.liftFrom, dur: hold.liftTo - hold.liftFrom, side: 1 });
  phases.forEach((ph) => ph.impacts.forEach((im) => {
    const slow = cfg.pulse && Math.abs(im.t - cfg.pulse.t) < 1e-6;
    events.push({ kind: slow ? "slowImpact" : "impact", t: im.t, n: im.n, k: im.k, phase: ph.id, speed: im.speed, side: im.side });
  }));
  if (cfg.pulse) {
    const Pz = cfg.pulse;
    for (let j = 1; j <= N - 2; j++) {
      // the pulse crosses ball j's centre at u = (pivotX(j) - x0) / (x1 - x0)
      const x0 = pivotX(0, C) + C.R, x1 = pivotX(N - 1, C) - C.R;
      events.push({ kind: "pulseNote", t: Pz.t + ((pivotX(j, C) - x0) / (x1 - x0)) * Pz.dur, j });
    }
    events.push({ kind: "depart", t: Pz.t + Pz.dur });
  }
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((a, b) => a.t - b.t);

  return { cfg, C, w, T, sK, phases, anglesAt, ballsAt, linesAt, pulseAt, attach, spoolAt, events };
}

/** fingerprint(plan) -> short hex of the impact list + sampled angles (compare Node and page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  for (const e of plan.events) { mix(e.t); mix(e.k ?? -1); }
  for (let t = 0; t <= 15; t += 0.25) for (const a of plan.anglesAt(t)) mix(a);
  return h.toString(16).padStart(8, "0");
}
