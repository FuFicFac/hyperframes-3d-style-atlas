// styles/wind-tunnel/flow.js — the planner for "Wind Tunnel". Pure: no THREE, no window, no DOM. Imported by style.js
// (picture) and by the demo's scene.config.js (sound + framing gates), so both read ONE plan.
//
// What is computed and what is art-directed (said plainly in STYLE.md too; this is NOT CFD):
//  - Smoke lines are streamlines of closed-form 2D potential flow in the smoke plane (z = 0 of each test section):
//      * a cylinder of radius a (uniform flow + doublet), psi = U y (1 - a^2 / r^2), solved per column by bisection;
//        the brick / ball outline is reached by a radial warp of that field (r -> r + (R(theta) - a) (a / r)^2), so the
//        lines hug a superellipse that morphs from a flat-faced block (p = 8) to a circle (p = 2: no warp);
//      * the teardrop is a real source-sink (Rankine-type) body: one source at the nose and K sinks along the tail,
//        psi = U y + sum m_i / (2 pi) atan2(y, x - x_i); its outline is the psi = 0 contour (same function, so the
//        model and the lines agree). Traced ONCE at load (fixed step bisection, plain arrays).
//    Dashes travel along each line at the local speed: every point carries its travel time T = integral ds / |u|.
//  - The wake is ART-DIRECTED: potential flow closes up behind every body, so behind the bluff shapes the inner lines are
//    held at their shoulder height (separation) and curled by alternating shed vortices at PLANNED positions
//    (birth every period / 2, convected at a fixed speed, rotation warp of the line points). The teardrop has none.
//  - Drag needle: a planned value per shape (brick high, ball middle, teardrop low) + a flutter from the shedding.
import { clamp, lerp, smoothstep, ease } from "../../kit/time.js";

// ---------------------------------------------------------------------------------------------------- constants
export const TUNNEL = {
  x0: -3.6, x1: 7.4,          // structure extent along the flow (m)
  half: 0.56,                 // interior half-height (smoke plane y = -half..half)
  back: -0.36, glass: 0.38,   // back panel / glass z
  slab: 0.16,                 // floor / ceiling slab thickness (shared between stacked sections)
  pitch: 1.28,                // stacked sections: 2 * half + slab
  rakeX: -2.25,               // smoke rake (lines start here)
  endX: 6.6,                  // lines end (fade) here
};
export const LINES = { n: 22, gap: 0.046 }; // y0 = +-(k + 0.5) * gap -> outermost 0.483 m
export const FLOW = { U: 0.95, a: 0.25, dash: 0.21, cols: 300 }; // on-screen free-stream speed m/s; dash spacing m
export const BRICK = { hx: 0.15, hy: 0.27, hz: 0.25, p: 8 };
export const BALL = { r: 0.25 };
// source-sink teardrop (unit design scaled by `scale`): source m at xs, K sinks from a..b, weights (1 - .85 u)^pw
export const TEAR = { scale: 1.42, m: 0.62, xs: -0.16, a: 0.1, b: 0.86, K: 12, pw: 1 };
export const WAKE = {
  period: 1.0,                // shedding period (s): one vortex every period / 2, alternating sides
  t0: -2.0,                   // first planned birth (vortices exist for every t; strength gates them)
  speed: 0.62,                // convection speed as a fraction of U
  brick: { xs: -0.15, rear: 0.15, hs: 0.29, spread: 0.13, yv: 0.62, sigma: [0.13, 0.26], gamma: 2.5, flare: 0.1, drag: 0.93 },
  ball:  { xs: -0.02, rear: 0.22, hs: 0.235, spread: 0.07, yv: 0.58, sigma: [0.1, 0.19], gamma: 1.9, flare: 0.05, drag: 0.52 },
  tear:  { drag: 0.1 },
  empty: { drag: 0.03 },
};

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------- grid + lines
/** column x positions: denser near the body and through the wake (curls need short segments) */
export function columnGrid(n = FLOW.cols, x0 = TUNNEL.rakeX, x1 = TUNNEL.endX) {
  const M = 4000, cum = [0];
  const rho = (x) => 1 + 3.2 * Math.exp(-(((x - 0.25) / 0.95) ** 2)) + 1.6 * (x > 0.3 ? 1 : 0) * Math.min(1, (x - 0.3) / 0.8);
  for (let i = 1; i <= M; i++) {
    const xa = x0 + ((i - 1) / M) * (x1 - x0), xb = x0 + (i / M) * (x1 - x0);
    cum.push(cum[i - 1] + 0.5 * (rho(xa) + rho(xb)) * ((x1 - x0) / M));
  }
  const tot = cum[M], xs = [];
  let k = 0;
  for (let j = 0; j < n; j++) {
    const target = (j / (n - 1)) * tot;
    while (k < M - 1 && cum[k + 1] < target) k++;
    const f = (target - cum[k]) / Math.max(1e-12, cum[k + 1] - cum[k]);
    xs.push(Math.round((x0 + ((k + f) / M) * (x1 - x0)) * 1e6) / 1e6);
  }
  xs[0] = x0; xs[n - 1] = x1;
  return xs;
}
export const XG = columnGrid();
export const Y0 = (() => {
  const out = [];
  for (let k = LINES.n / 2 - 1; k >= 0; k--) out.push(-(k + 0.5) * LINES.gap);
  for (let k = 0; k < LINES.n / 2; k++) out.push((k + 0.5) * LINES.gap);
  return out.map((v) => Math.round(v * 1e6) / 1e6);
})();

// ---------------------------------------------------------------------------------------------------- cylinder flow
const cylPsi = (x, y, a2) => y * (1 - a2 / (x * x + y * y));
/** y > 0 of the streamline psi = y0r (> 0) at column x, cylinder radius a (bisection, 28 steps) */
function cylY(x, y0r, a) {
  if (a <= 1e-6) return y0r;
  const a2 = a * a;
  let lo = Math.sqrt(Math.max(a2 - x * x, 0)) + 1e-7, hi = y0r + a;
  for (let i = 0; i < 28; i++) {
    const m = 0.5 * (lo + hi);
    if (cylPsi(x, m, a2) < y0r) lo = m; else hi = m;
  }
  return 0.5 * (lo + hi);
}
function cylSpeed(x, y, a) {
  if (a <= 1e-6) return 1;
  const r2 = x * x + y * y, a2 = a * a, r4 = r2 * r2;
  const ux = 1 - (a2 * (x * x - y * y)) / r4, uy = (-2 * a2 * x * y) / r4;
  return Math.hypot(ux, uy);
}
/** superellipse radius in direction theta (side outline of the brick/ball) */
export function seR(theta, hx, hy, p) {
  const c = Math.abs(Math.cos(theta)) / hx, s = Math.abs(Math.sin(theta)) / hy;
  return Math.pow(Math.pow(c, p) + Math.pow(s, p), -1 / p);
}
/** brick->ball morph k1 (0 brick .. 1 ball): superellipsoid half-sizes + exponent */
export function blockShape(k1) {
  const k = clamp(k1);
  return {
    hx: lerp(BRICK.hx, BALL.r, k), hy: lerp(BRICK.hy, BALL.r, k), hz: lerp(BRICK.hz, BALL.r, k),
    p: 2 * Math.pow(BRICK.p / 2, 1 - k),
  };
}

// ---------------------------------------------------------------------------------------------------- teardrop
function tearDesign() {
  const T = TEAR, s = T.scale, src = [];
  src.push({ x: T.xs * s, m: T.m * s });
  let w = 0;
  const ws = [];
  for (let k = 0; k < T.K; k++) { const u = k / (T.K - 1); const v = Math.pow(1 - 0.85 * u, T.pw); ws.push(v); w += v; }
  for (let k = 0; k < T.K; k++) src.push({ x: (T.a + ((T.b - T.a) * k) / (T.K - 1)) * s, m: (-T.m * s * ws[k]) / w });
  return src;
}
export const TEAR_SRC = tearDesign();
const tearPsi = (x, y) => {
  let p = y;
  for (const q of TEAR_SRC) p += (q.m / TAU) * Math.atan2(y, x - q.x);
  return p;
};
function tearSpeed(x, y) {
  let ux = 1, uy = 0;
  for (const q of TEAR_SRC) { const dx = x - q.x, r2 = Math.max(dx * dx + y * y, 1e-8); ux += (q.m / TAU) * (dx / r2); uy += (q.m / TAU) * (y / r2); }
  return Math.hypot(ux, uy);
}
function tearY(x, y0r) {
  let lo = 1e-7, hi = y0r + 0.7;
  for (let i = 0; i < 34; i++) { const m = 0.5 * (lo + hi); if (tearPsi(x, m) < y0r) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}
/** stagnation points on the axis: u_x(x, 0) = 0 ahead of the source and behind the last sink */
function axisUx(x) { let u = 1; for (const q of TEAR_SRC) u += q.m / (TAU * (x - q.x)); return u; }
function rootIn(f, a, b) { let fa = f(a); for (let i = 0; i < 60; i++) { const m = 0.5 * (a + b), fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return 0.5 * (a + b); }
export const TEAR_NOSE = rootIn(axisUx, TEAR_SRC[0].x - 1.0, TEAR_SRC[0].x - 1e-4);
export const TEAR_TAIL = rootIn(axisUx, TEAR_SRC[TEAR_SRC.length - 1].x + 1e-4, TEAR_SRC[TEAR_SRC.length - 1].x + 1.0);
/** teardrop half-thickness at x (psi = 0 contour), 0 outside nose..tail */
export function tearR(x) {
  if (x <= TEAR_NOSE || x >= TEAR_TAIL) return 0;
  let lo = 1e-7, hi = 0.8;
  for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (tearPsi(x, m) < 0) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}
// profile table for the model mesh: s in 0..1 from nose to tail (cosine spacing: fine at both ends)
export const TEAR_PROFILE = (() => {
  const n = 97, out = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1), x = TEAR_NOSE + (TEAR_TAIL - TEAR_NOSE) * (1 - Math.cos(Math.PI * s)) / 2;
    out.push([x, i === 0 || i === n - 1 ? 0 : tearR(x)]);
  }
  return out;
})();
export const TEAR_MAXR = Math.max(...TEAR_PROFILE.map((p) => p[1]));
// teardrop streamlines (body centred at y = 0), traced once: per line { y[], spd[] } on XG
export const TEAR_LINES = Y0.map((y0) => {
  const s = Math.sign(y0), y0a = Math.abs(y0), y = [], spd = [];
  for (const x of XG) { const yy = tearY(x, y0a); y.push(s * yy); spd.push(tearSpeed(x, yy)); }
  return { y, spd };
});

/** a point on the model surface: s 0..1 nose->tail, phi around the flow axis; k1 brick->ball, k2 ball->teardrop */
export function bodyPoint(s, phi, k1, k2, out = [0, 0, 0]) {
  const B = blockShape(k1);
  const th = Math.PI * s;
  const dx = -Math.cos(th), dy = Math.sin(th) * Math.cos(phi), dz = Math.sin(th) * Math.sin(phi);
  const r = Math.pow(Math.pow(Math.abs(dx) / B.hx, B.p) + Math.pow(Math.abs(dy) / B.hy, B.p) + Math.pow(Math.abs(dz) / B.hz, B.p), -1 / B.p);
  let x = r * dx, y = r * dy, z = r * dz;
  if (k2 > 0) {
    const f = s * (TEAR_PROFILE.length - 1), i = Math.min(TEAR_PROFILE.length - 2, Math.floor(f)), u = f - i;
    const tx = lerp(TEAR_PROFILE[i][0], TEAR_PROFILE[i + 1][0], u), tr = lerp(TEAR_PROFILE[i][1], TEAR_PROFILE[i + 1][1], u);
    x = lerp(x, tx, k2); y = lerp(y, tr * Math.cos(phi), k2); z = lerp(z, tr * Math.sin(phi), k2);
  }
  out[0] = x; out[1] = y; out[2] = z;
  return out;
}

// ---------------------------------------------------------------------------------------------------- the plan
const ez = (name) => ease[name] ?? ease.inOutCubic;
const ramp = (t, [t0, t1], e = "inOutCubic") => (t1 <= t0 ? (t >= t1 ? 1 : 0) : ez(e)(clamp((t - t0) / (t1 - t0))));

/**
 * createPlan(cfg) -> plan
 * cfg = { tunnels: [{ id, y, fixed?: { k1, k2 }, rise?: [t0, t1], morph1?: [t0, t1], morph2?: [t0, t1], wakeOn?: [t0, t1],
 *         wakeOff?: [t0, t1] }], events: [...extra], duration }
 */
export function createPlan(cfg) {
  const tunnels = cfg.tunnels;
  const byId = Object.fromEntries(tunnels.map((tu) => [tu.id, tu]));

  /** shape state of one tunnel at t (pure) */
  function stateAt(id, t) {
    const tu = byId[id];
    if (tu.fixed) {
      const k1 = tu.fixed.k1 ?? 0, k2 = tu.fixed.k2 ?? 0;
      return { id, yc: 0, a: FLOW.a, present: 1, k1, k2, wake: wakeLevel(k1, k2, 1), shown: 1 };
    }
    const r = ramp(t, tu.rise, "outCubic");
    const yc = lerp(tu.riseFrom, 0, r);
    const a = FLOW.a * smoothstep(tu.riseFrom, tu.riseFrom + 0.22, yc);
    const k1 = ramp(t, tu.morph1, "inOutCubic");
    const k2 = ramp(t, tu.morph2, "inOutSine");
    const on = ramp(t, tu.wakeOn, "inOutSine");
    // the wake dies as the tail grows: it lags the shape a little and is gone by the end of the morph
    const off = smoothstep(tu.wakeOff[0], tu.wakeOff[1], t);
    return { id, yc, a, present: r, k1, k2, wake: on * (1 - off) * wakeLevel(k1, 0, 1), shown: r > 0 ? 1 : 0, off };
  }
  function wakeLevel(k1, k2, on) { return on * lerp(1, 0.62, k1) * (1 - k2); }

  /** wake parameters (brick->ball blend) */
  function wakeParams(k1) {
    const A = WAKE.brick, B = WAKE.ball, k = clamp(k1);
    return {
      xs: lerp(A.xs, B.xs, k), rear: lerp(A.rear, B.rear, k), hs: lerp(A.hs, B.hs, k), spread: lerp(A.spread, B.spread, k),
      yv: lerp(A.yv, B.yv, k), s0: lerp(A.sigma[0], B.sigma[0], k), s1: lerp(A.sigma[1], B.sigma[1], k),
      gamma: lerp(A.gamma, B.gamma, k), flare: lerp(A.flare, B.flare, k),
    };
  }
  const halfWidth = (P, x) => (x < P.xs ? 0 : (P.hs + P.spread * Math.min(x - P.xs, 3.2)));

  /** planned shed vortices alive at t: [{ x, y, sigma, gamma }] (tunnel coords, body centre at (0, yc)) */
  function vorticesAt(id, t, st = stateAt(id, t)) {
    if (st.wake <= 1e-4) return [];
    const P = wakeParams(st.k1), half = WAKE.period / 2, c = WAKE.speed * FLOW.U, out = [];
    const kMin = Math.max(0, Math.floor((t - WAKE.t0 - (TUNNEL.endX - P.rear) / c) / half) - 1);
    const kMax = Math.floor((t - WAKE.t0) / half);
    for (let k = kMin; k <= kMax; k++) {
      const tb = WAKE.t0 + k * half, age = t - tb;
      if (age < 0) continue;
      const x = P.rear + 0.2 + c * age;
      if (x > TUNNEL.endX + 0.3) continue;
      const side = k % 2 === 0 ? 1 : -1;
      const grow = clamp((x - P.rear) / 3.2);
      const y = st.yc + side * P.yv * halfWidth(P, x) * (1 - 0.35 * grow);
      const sigma = lerp(P.s0, P.s1, grow);
      const env = smoothstep(0, 0.35, age) * (1 - smoothstep(TUNNEL.endX - 1.2, TUNNEL.endX + 0.2, x));
      out.push({ k, x, y, sigma, gamma: -side * P.gamma * env * st.wake });
    }
    return out;
  }

  /** drag needle value 0..1 */
  function dragAt(id, t, st = stateAt(id, t)) {
    const W = WAKE, base = lerp(lerp(W.brick.drag, W.ball.drag, st.k1), W.tear.drag, st.k2);
    const v = lerp(W.empty.drag, base, smoothstep(0, 1, st.present));
    const flutter = 0.035 * st.wake * Math.sin((TAU * t) / WAKE.period + 0.7) + 0.012 * st.wake * Math.sin((TAU * t) / 0.19);
    return clamp(v + flutter, 0, 1);
  }

  // potential-flow lines for a shape state (no vortices): memoised by the exact state (pure function of the inputs)
  const memo = new Map();
  function baseLines(st) {
    const key = `${st.yc}|${st.a}|${st.k1}|${st.k2}|${st.wake}|${st.off ?? 0}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const B = blockShape(st.k1), P = wakeParams(st.k1);
    const n = XG.length, lines = [];
    // separation: how much of the "held at the shoulder" shape applies (gone with the wake)
    const sep = st.id && byId[st.id].fixed ? lerp(1, 0.85, st.k1) * (1 - st.k2) : (1 - st.k2) * lerp(1, 0.85, st.k1) * clamp(st.present) * (1 - (st.off ?? 0));
    for (let i = 0; i < Y0.length; i++) {
      const y0 = Y0[i], y0r = y0 - st.yc, sg = y0r < 0 ? -1 : 1, ya = Math.abs(y0r);
      const X = new Float64Array(n), Y = new Float64Array(n), S = new Float64Array(n);
      for (let j = 0; j < n; j++) {
        const x = XG[j];
        let y = cylY(x, ya, st.a), spd = cylSpeed(x, y, st.a);
        let px = x, py = y;
        if (st.a > 1e-6) {               // radial warp: the cylinder's circle -> the block's superellipse
          const r = Math.hypot(x, y), th = Math.atan2(y, x);
          const R = seR(th, B.hx, B.hy, B.p) * (st.a / FLOW.a);
          const rr = r + (R - st.a) * (st.a / r) ** 2;
          px = (rr * x) / r; py = (rr * y) / r;
        }
        if (st.k2 > 0) {
          const T = TEAR_LINES[i];
          const ty = Math.abs(T.y[j]);
          px = lerp(px, x, st.k2); py = lerp(py, ty, st.k2); spd = lerp(spd, T.spd[j], st.k2);
        }
        X[j] = px; Y[j] = sg * py + st.yc; S[j] = spd;
      }
      // separation (art-directed): behind the shoulder the line keeps its shoulder height and flares a little
      if (sep > 1e-4) {
        let ys = null;
        for (let j = 1; j < n; j++) if (X[j] >= P.xs) { const u = (P.xs - X[j - 1]) / Math.max(1e-9, X[j] - X[j - 1]); ys = Math.abs(lerp(Y[j - 1], Y[j], u) - st.yc); break; }
        if (ys != null) {
          const inner = Math.exp(-((ya / 0.34) ** 2));
          for (let j = 0; j < n; j++) {
            const dx = X[j] - P.xs;
            if (dx <= 0) continue;
            const cur = Math.abs(Y[j] - st.yc);
            const fade = Math.exp(-Math.max(0, dx - 2.2) / 3.0);
            const hold = Math.max(0, ys - cur) * fade + P.flare * Math.min(dx, 3.0) * inner * fade;
            Y[j] += sg * sep * hold * smoothstep(0, 0.18, dx);
          }
        }
      }
      lines.push({ X, Y, S, y0, y0r });
    }
    const res = { lines, P, sep };
    if (memo.size > 64) memo.clear();
    memo.set(key, res);
    return res;
  }

  /**
   * linesAt(id, t) -> { lines: [{ X, Y, T, A, y0 }], vort, state }  (tunnel-local coords, z = 0 plane)
   * T = travel time (s) from the rake along the line, A = alpha 0..1
   */
  function linesAt(id, t) {
    const st = stateAt(id, t);
    const base = baseLines(st);
    const vort = vorticesAt(id, t, st);
    const P = base.P, out = [];
    for (const L of base.lines) {
      const n = L.X.length;
      const X = new Float64Array(n), Y = new Float64Array(n), T = new Float64Array(n), A = new Float64Array(n);
      const inner = Math.exp(-((Math.abs(L.y0r) / 0.3) ** 2));
      let acc = 0;
      for (let j = 0; j < n; j++) {
        let x = L.X[j], y = L.Y[j];
        let dx = 0, dy = 0;
        for (const v of vort) {                       // rotation warp around each planned vortex
          const qx = x - v.x, qy = y - v.y, d2 = qx * qx + qy * qy;
          const ang = v.gamma * Math.exp(-d2 / (v.sigma * v.sigma));
          if (Math.abs(ang) < 1e-4) continue;
          const c = Math.cos(ang), s = Math.sin(ang);
          dx += c * qx - s * qy - qx; dy += s * qx + c * qy - qy;
        }
        X[j] = x + dx; Y[j] = y + dy;
        if (j > 0) acc += Math.hypot(X[j] - X[j - 1], Y[j] - Y[j - 1]) / (FLOW.U * Math.max(0.06, 0.5 * (L.S[j] + L.S[j - 1])));
        T[j] = acc;
        const xr = X[j];
        let a = smoothstep(TUNNEL.rakeX, TUNNEL.rakeX + 0.25, L.X[j]) * (1 - smoothstep(TUNNEL.endX - 0.5, TUNNEL.endX, L.X[j]));
        // smoke disperses in the churning wake (inner lines thin out behind the body)
        a *= 1 - 0.5 * st.wake * inner * smoothstep(P.rear, P.rear + 0.9, xr);
        A[j] = a;
      }
      out.push({ X, Y, T, A, y0: L.y0 });
    }
    return { lines: out, vort, state: st, P, halfWidth: (x) => halfWidth(P, x) };
  }

  // ---------------------------------------------------------------- events for the score (from the cfg tables)
  const events = [];
  for (const tu of tunnels) {
    if (tu.fixed) continue;
    events.push({ kind: "rise", t: tu.rise[0], dur: tu.rise[1] - tu.rise[0] });
    events.push({ kind: "lock", t: tu.rise[1] });
    events.push({ kind: "churn", t: tu.wakeOn[0], dur: tu.morph1[0] - tu.wakeOn[0] + 0.4, level: 1 });
    events.push({ kind: "morph", t: tu.morph1[0], dur: tu.morph1[1] - tu.morph1[0] });
    events.push({ kind: "settle", t: tu.morph1[1] });
    events.push({ kind: "churn", t: tu.morph1[1] - 0.2, dur: tu.wakeOff[0] - tu.morph1[1] + 0.6, level: 0.6 });
    events.push({ kind: "morph", t: tu.morph2[0], dur: tu.morph2[1] - tu.morph2[0], long: true });
    events.push({ kind: "closed", t: tu.wakeOff[1] });
    // flapping: one soft tick per top-side vortex while the wake is strong (integer table: k, period)
    const half = WAKE.period / 2;
    for (let k = 0; k < 400; k++) {
      const tb = WAKE.t0 + k * half;
      if (k % 2 !== 0 || tb < tu.wakeOn[1] || tb > tu.wakeOff[0]) continue;
      events.push({ kind: "flap", t: Math.round(tb * 1000) / 1000, k, ball: tb > tu.morph1[1] });
    }
  }
  for (const e of cfg.events ?? []) events.push(e);
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));

  return { tunnels, stateAt, linesAt, vorticesAt, dragAt, wakeParams, events, XG, Y0 };
}

/** short fingerprint of the plan's key numbers (Node and the page must agree) */
export function fingerprint(plan) {
  const parts = [TEAR_NOSE.toFixed(5), TEAR_TAIL.toFixed(5), TEAR_MAXR.toFixed(5)];
  for (const e of plan.events) parts.push(`${e.kind}@${e.t.toFixed(3)}`);
  for (const t of [1, 4, 7, 10.2, 14]) {
    const L = plan.linesAt(plan.tunnels[0].id, t).lines;
    parts.push(L[3].Y[60].toFixed(4), L[11].Y[120].toFixed(4), L[11].T[200].toFixed(3));
  }
  let h = 2166136261;
  const s = parts.join(",");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
