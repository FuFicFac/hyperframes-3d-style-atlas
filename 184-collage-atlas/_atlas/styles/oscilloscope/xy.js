// styles/oscilloscope/xy.js — the XY-mode plan for "Oscilloscope". Pure: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound, framing gate) in plain Node.
//
// XY mode: the beam sits at (Ax·X(u), Ay·Y(u)) with X(u) = sin(a·u + φ), Y(u) = sin(b·u). The beam parameter u runs
// at the base frequency f0(t): u = Θ(t) = 2π ∫ f0 dt (closed form: f0 is piecewise linear, so Θ is piecewise quadratic).
// The afterglow is the curve over the last Δ(t) radians of u, drawn with a fade; the shader re-evaluates it per pixel
// from a handful of uniforms, so every frame is a pure function of t.
//
// Ratio changes (a:b knob detents) are art-directed: between two stages the curve is the eased MIX of the old and new
// figures, both closed over u ∈ [0, 2π), so the circle "folds" into the 8 instead of spinning through non-integer
// ratios. Each stage owns its phase φ; for a:b the figure is degenerate (retraces itself into an open arc) exactly when
// b·φ ≡ δ (mod π), δ = π/2 when a + b is odd else 0, and most open halfway between: openPhase(a, b) = (δ + π/2) / b.
// The beat-5 "turning" is φ drifting slowly through that open phase.

const TAU = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
const easeIO = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const sineIO = (u) => -(Math.cos(Math.PI * clamp(u)) - 1) / 2;

/** piecewise-linear key lookup: keys [[t, v], ...] sorted by t */
export function keyed(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) { const [t0, v0] = keys[i - 1]; return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0); }
  }
  return keys[keys.length - 1][1];
}
/** ∫_0^t keyed(keys) dt, closed form (trapezoids; exact for piecewise-linear keys) */
export function keyedIntegral(keys, t) {
  let acc = 0;
  if (t <= keys[0][0]) return keys[0][1] * (t - keys[0][0]) + keys[0][1] * keys[0][0];
  acc += keys[0][1] * keys[0][0];
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
    if (t <= t1) { const v = v0 + ((v1 - v0) * (t - t0)) / (t1 - t0); return acc + 0.5 * (v0 + v) * (t - t0); }
    acc += 0.5 * (v0 + v1) * (t1 - t0);
  }
  const last = keys[keys.length - 1];
  return acc + last[1] * (t - last[0]);
}

/** degenerate-phase offset for a:b (see header) */
export const degPhase = (a, b) => ((a + b) % 2 === 1 ? Math.PI / 2 : 0);
/** the phase at which x = sin(a u + φ), y = sin(b u) is most open */
export const openPhase = (a, b) => (degPhase(a, b) + Math.PI / 2) / b;
/** 0 (retraced, an open arc) .. 1 (fully open) */
export const openness = (a, b, phi) => Math.abs(Math.sin(b * phi - degPhase(a, b)));

/**
 * createPlan(cfg) -> plan
 * cfg = {
 *   f0: [[t, Hz]...]            base beam frequency (u cycles per second)
 *   trail: [[t, cycles]...]      afterglow length in cycles of u
 *   floor: [[t, 0..1]...]        how much of the old trail stays lit (0 = a comet tail, ~.5 = a steady figure)
 *   depth: [[t, 0..1]...]        depth cue: the figure is the side view of a curve on a cylinder (x = sin θ, depth = cos θ,
 *                                θ = a·u + φ); the far half is dimmed by this much (art-directed shading)
 *   ax: { t0, t1 }               X gain knob: Ax eases 0 -> 1
 *   phase0: { t0, t1, from, to } stage-0 phase knob turn (a:b = 1:1)
 *   stages: [{ a, b, t0, t1, phi?, drift?, at? }]   ratio stages after the first; morph t0 -> t1;
 *        phi = fixed phase, or (drift, at) = open phase reached at time `at`, drifting `drift` rad/s
 * }
 */
export function createPlan(cfg) {
  const S0 = { a: 1, b: 1, t0: -1, t1: -1 };
  const stages = [S0, ...cfg.stages];
  const phaseOf = (k, t) => {
    const s = stages[k];
    if (k === 0) {
      const p = cfg.phase0;
      return p.from + (p.to - p.from) * sineIO((t - p.t0) / (p.t1 - p.t0));
    }
    if (s.phi != null) return s.phi;
    return openPhase(s.a, s.b) + s.drift * (t - s.at);
  };
  const stageAt = (t) => { let k = 0; for (let i = 1; i < stages.length; i++) if (t >= stages[i].t0) k = i; return k; };

  /** state(t): everything the screen, strips and knobs need */
  function state(t) {
    const k = stageAt(t);
    const s = stages[k];
    const m = k === 0 ? 1 : easeIO((t - s.t0) / (s.t1 - s.t0));
    const prev = k === 0 ? s : stages[k - 1];
    const f0 = keyed(cfg.f0, t);
    return {
      a0: prev.a, b0: prev.b, ph0: phaseOf(k === 0 ? 0 : k - 1, t),
      a1: s.a, b1: s.b, ph1: phaseOf(k, t),
      m,
      ax: easeIO((t - cfg.ax.t0) / (cfg.ax.t1 - cfg.ax.t0)), ay: 1,
      theta: TAU * keyedIntegral(cfg.f0, t),
      delta: TAU * keyed(cfg.trail, t),
      floor: keyed(cfg.floor, t),
      depth: cfg.depth ? keyed(cfg.depth, t) : 0,
      f0, stage: k,
    };
  }
  /** the beam at parameter u for a state */
  function point(st, u) {
    const x0 = Math.sin(st.a0 * u + st.ph0), y0 = Math.sin(st.b0 * u);
    const x1 = Math.sin(st.a1 * u + st.ph1), y1 = Math.sin(st.b1 * u);
    return [st.ax * (x0 + (x1 - x0) * st.m), st.ay * (y0 + (y1 - y0) * st.m)];
  }
  /** knob angles (radians, about the knob axis; + = anticlockwise seen from the front) */
  function knobs(t) {
    const st = state(t);
    // X GAIN: from the 7 o'clock stop to the 2 o'clock mark
    const gain = 2.2 - 3.0 * st.ax;
    // PHASE: follows the stage-0 turn, then the slow beat-5 drift (one continuous knob)
    const p0 = cfg.phase0;
    const turn = (p0.to - p0.from) * sineIO((t - p0.t0) / (p0.t1 - p0.t0));
    let drift = 0;
    for (let i = 1; i < stages.length; i++) {
      const s = stages[i];
      if (s.drift && t > s.t0) drift += s.drift * (Math.min(t, stages[i + 1]?.t0 ?? Infinity) - s.t0);
    }
    const phase = 1.6 - 1.9 * (turn + drift);
    // FREQ: one detent per stage, a sprung click (closed-form damped overshoot)
    let freq = 1.2;
    for (let i = 1; i < stages.length; i++) {
      const dt = t - stages[i].t0;
      if (dt <= 0) continue;
      const w = 34, z = 0.32;
      const step = 1 - Math.exp(-z * w * dt) * (Math.cos(w * Math.sqrt(1 - z * z) * dt) + (z / Math.sqrt(1 - z * z)) * Math.sin(w * Math.sqrt(1 - z * z) * dt));
      freq -= 0.62 * step;
    }
    return { gain, phase, freq };
  }
  /** events for the score: integer/table data only (times come from cfg, not from thresholds) */
  const events = [];
  events.push({ kind: "power", t: 0.0 });
  events.push({ kind: "gain", t: cfg.ax.t0, dur: cfg.ax.t1 - cfg.ax.t0 });
  events.push({ kind: "phase", t: cfg.phase0.t0, dur: cfg.phase0.t1 - cfg.phase0.t0 });
  // phase knob detent ticks: every 15° of knob travel during the turn (from the table, not a threshold)
  const nTick = 7;
  for (let i = 1; i <= nTick; i++) {
    const u = i / (nTick + 1);
    // invert sineIO: u = (1 - cos(πv))/2 -> v = acos(1 - 2u)/π
    const v = Math.acos(1 - 2 * u) / Math.PI;
    events.push({ kind: "tick", t: Math.round((cfg.phase0.t0 + v * (cfg.phase0.t1 - cfg.phase0.t0)) * 1000) / 1000, i });
  }
  for (let i = 1; i < stages.length; i++) events.push({ kind: "click", t: stages[i].t0, a: stages[i].a, b: stages[i].b, i });
  // the tones: one per stage, the two channel pitches in the stage's ratio
  const toneT = [0, cfg.ax.t0, ...cfg.stages.map((s) => s.t0)];
  const toneR = [[0, 1], [1, 1], ...cfg.stages.map((s) => [s.a, s.b])];
  for (let i = 0; i < toneT.length; i++) {
    events.push({ kind: "tone", t: toneT[i], end: i + 1 < toneT.length ? toneT[i + 1] : cfg.duration, a: toneR[i][0], b: toneR[i][1], i });
  }
  events.sort((p, q) => p.t - q.t || (p.kind < q.kind ? -1 : 1));
  return { cfg, stages, state, point, knobs, events, stageAt };
}

/** fingerprint(plan): event times + sampled beam points (rounded) -> 8 hex chars; compared between Node and the page */
export function fingerprint(plan, times = [0.5, 2.3, 4.1, 6.6, 8.2, 9.4, 11.0, 12.3, 13.9, 14.7]) {
  let h = 2166136261 >>> 0;
  const mix = (n) => { h ^= n & 0xffffffff; h = Math.imul(h, 16777619) >>> 0; };
  for (const e of plan.events) mix(Math.round(e.t * 1000) + e.kind.length * 7919);
  for (const t of times) {
    const st = plan.state(t);
    for (let j = 0; j < 8; j++) {
      const p = plan.point(st, st.theta - (st.delta * j) / 8);
      mix(Math.round(p[0] * 1e4)); mix(Math.round(p[1] * 1e4));
    }
  }
  return h.toString(16).padStart(8, "0");
}
