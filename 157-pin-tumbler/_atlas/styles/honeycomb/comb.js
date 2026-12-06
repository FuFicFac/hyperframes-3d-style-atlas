// styles/honeycomb/comb.js — the honeycomb planner. Pure, Node-safe (no THREE, no window, no DOM): imported by
// style.js for the picture and by the demo's scene.config.js for the SCORE, so both read the same plan.
//
// A hex lattice in axial integer coordinates (pointy-top hexes in the XZ plane, apothem COMB.a, so neighbouring cell
// centres are 2a apart). A spiral build order from a seed cell (integer ring walk, no trig). Every cell gets a set of
// windows: rise (a round cup grows up from the sheet), reshape (its wall blends circle -> hexagon), draw (walls drawn
// up to full height), fill (honey level rises), cap (a wax lid grows in from the rim). All times derive from integer
// ring / position data plus hash01 jitter, so Node and Chrome get bit-identical plans.
import { clamp, ease, hash01 } from "../../kit/time.js";

export const COMB = {
  a: 1.0, // apothem (outer wall radius when round; neighbours touch)
  w: 0.075, // each cell's own wall thickness (shared wall = 2w)
  H: 1.15, // full wall height
  N: 64, // state texture size (axial q, r + OFF)
  OFF: 32,
  region: { x0: -34, x1: 34, z0: -44, z1: 26 },
  hRound: 0.42, // height fraction reached by the round cups (shallow, so the gaps read from above)
  hMorph: 0.2, // extra height while the walls pull straight
  fillTop: 0.86, // honey level as a fraction of the wall height
};

// redblob axial directions (ring walk order) and the same six by angle (0, 60, ... deg in the XZ plane)
const RB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const DIRS_BY_ANGLE = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

export const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
export const center = (q, r, a = COMB.a) => [2 * a * (q + r / 2), Math.sqrt(3) * a * r];

/** ring k as integer axial coords, rotated to start at (k, 0) */
export function ring(k) {
  if (k === 0) return [[0, 0]];
  const out = [];
  let q = RB[4][0] * k, r = RB[4][1] * k;
  for (let i = 0; i < 6; i++) for (let j = 0; j < k; j++) { out.push([q, r]); q += RB[i][0]; r += RB[i][1]; }
  const s = out.findIndex(([a, b]) => a === k && b === 0);
  return out.slice(s).concat(out.slice(0, s));
}

const seg = (t, t0, t1, e = "inOutSine") => (t1 <= t0 ? (t >= t1 ? 1 : 0) : ease[e](clamp((t - t0) / (t1 - t0))));

/**
 * createPlan(times) -> { cells, stateAt(t, out?), events, gapAt(t), glowAt(t), fingerprint }
 * times: the beat-level schedule (see DEFAULT_TIMES). Every cell: { q, r, x, z, ring, pos, len, rank, win: {...} }.
 */
export const DEFAULT_TIMES = {
  seed: [0.05, 1.45], second: [1.2, 2.55],
  ring1: { t0: 2.3, step: 0.11, dur: 1.05 },
  ring2: { t0: 3.1, step: 0.065, dur: 0.85 },
  ring34: { t0: 3.75, step: 0.032, dur: 0.75 },
  morph: { t0: 5.95, perRing: 0.45, spread: 0.16, dur: 0.5 },
  draw: { t0: 8.75, perRing: 0.07, dur: 0.8 },
  outer: { t0: 8.95, perRing: 0.115, jitter: 0.14, dur: 0.7, morphLag: 0.3, morphDur: 0.45 },
  fill: { t0: 9.35, perRing: 0.16, jitter: 0.22, dur: 1.0 },
  cap: { t0: 12.15, perRing: 0.34, spread: 0.26, dur: 0.75, maxRing: 9 },
  gap: { on: 3.0, in: 0.45, off: 7.6, out: 0.6 },
  hero: 12.1,
};

export function createPlan(T = DEFAULT_TIMES) {
  const R = COMB.region;
  const cells = [];
  let rank = 0;
  for (let k = 0; k < 40; k++) {
    const rg = ring(k);
    let any = false;
    rg.forEach(([q, r], pos) => {
      const [x, z] = center(q, r);
      if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) return;
      any = true;
      cells.push({ q, r, x, z, ring: k, pos, len: rg.length, rank: rank++ });
    });
    if (!any && k > 4) break;
  }
  for (const c of cells) {
    const k = c.ring, f = c.pos / c.len, j = hash01(c.q + 101, c.r + 211, 7);
    const w = {};
    // rise (round cup)
    if (c.rank === 0) w.rise = T.seed;
    else if (c.rank === 1) w.rise = T.second;
    else if (k === 1) { const s = T.ring1.t0 + (c.pos - 1) * T.ring1.step; w.rise = [s, s + T.ring1.dur]; }
    else if (k === 2) { const s = T.ring2.t0 + c.pos * T.ring2.step; w.rise = [s, s + T.ring2.dur]; }
    else if (k <= 4) { const s = T.ring34.t0 + (c.rank - 19) * T.ring34.step; w.rise = [s, s + T.ring34.dur]; }
    else { const s = T.outer.t0 + (k - 5) * T.outer.perRing + j * T.outer.jitter; w.rise = [s, s + T.outer.dur]; }
    // reshape (circle -> hexagon)
    if (k <= 4) { const s = T.morph.t0 + k * T.morph.perRing + f * T.morph.spread; w.morph = [s, s + T.morph.dur]; }
    else { const s = w.rise[0] + T.outer.morphLag; w.morph = [s, s + T.outer.morphDur]; }
    // walls drawn up to full height (inner patch only; outer cells rise straight to full height)
    if (k <= 4) { const s = T.draw.t0 + k * T.draw.perRing; w.draw = [s, s + T.draw.dur]; }
    else w.draw = null;
    // honey
    { const s = Math.max(T.fill.t0 + k * T.fill.perRing + j * T.fill.jitter, w.rise[1] + 0.1); w.fill = [s, s + T.fill.dur]; }
    // cap
    if (k <= T.cap.maxRing) { const s = T.cap.t0 + k * T.cap.perRing + f * T.cap.spread; w.cap = [s, s + T.cap.dur]; }
    else w.cap = null;
    c.win = w;
  }

  const C = COMB;
  /** state of one cell at t: [h (height fraction), m (round 0 .. hex 1, overshoots), fill 0..1, cap 0..1] */
  function cellState(c, t) {
    const w = c.win;
    const inner = c.ring <= 4;
    const rise = seg(t, w.rise[0], w.rise[1], "outCubic");
    const mU = clamp((t - w.morph[0]) / (w.morph[1] - w.morph[0]));
    const m = t < w.morph[0] ? 0 : ease.outBack(mU) * 1.0;
    let h;
    if (inner) h = C.hRound * rise + C.hMorph * seg(t, w.morph[0], w.morph[1], "outCubic") + (1 - C.hRound - C.hMorph) * seg(t, w.draw[0], w.draw[1], "inOutSine");
    else h = rise;
    const fill = seg(t, w.fill[0], w.fill[1], "inOutSine");
    const cap = w.cap ? seg(t, w.cap[0], w.cap[1], "inOutCubic") : 0;
    return [h, m, fill, cap];
  }
  function stateAt(t, out = new Float32Array(cells.length * 4)) {
    for (let i = 0; i < cells.length; i++) {
      const s = cellState(cells[i], t);
      out[i * 4] = s[0]; out[i * 4 + 1] = s[1]; out[i * 4 + 2] = s[2]; out[i * 4 + 3] = s[3];
    }
    return out;
  }
  const G = T.gap;
  const gapAt = (t) => (t < G.on ? 0 : t < G.on + G.in ? ease.outCubic((t - G.on) / G.in) : t < G.off ? 1 : t < G.off + G.out ? 1 - ease.inOutSine((t - G.off) / G.out) : 0);
  // backlight glow: steady, a lift into the hero
  const glowAt = (t) => 1 + 0.35 * seg(t, T.hero - 0.4, T.hero + 1.2, "inOutSine");

  // ---------------------------------------------------------------- events (all integer / table derived)
  const events = [];
  for (const c of cells) {
    if (c.ring <= 2) events.push({ kind: "rise", t: c.win.rise[0], ring: c.ring, rank: c.rank });
  }
  // rings 3-4: one soft pop per 4 cells
  cells.filter((c) => c.ring >= 3 && c.ring <= 4 && (c.rank - 19) % 4 === 0).forEach((c) => events.push({ kind: "riseSoft", t: c.win.rise[0], ring: c.ring, rank: c.rank }));
  events.push({ kind: "gaps", t: G.on });
  for (let k = 0; k <= 4; k++) events.push({ kind: "snap", t: T.morph.t0 + k * T.morph.perRing + 0.12, ring: k });
  for (let k = 5; k <= 14; k++) events.push({ kind: "spread", t: T.outer.t0 + (k - 5) * T.outer.perRing, ring: k });
  for (let k = 0; k <= 10; k++) events.push({ kind: "fill", t: T.fill.t0 + k * T.fill.perRing + 0.15, ring: k });
  events.push({ kind: "hero", t: T.hero });
  for (let k = 0; k <= 7; k++) events.push({ kind: "cap", t: T.cap.t0 + k * T.cap.perRing + T.cap.dur * 0.6, ring: k });
  events.sort((a, b) => a.t - b.t || (a.ring ?? 0) - (b.ring ?? 0));

  // fingerprint: events + sampled states (compare Node and the page)
  let hsh = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { hsh ^= s.charCodeAt(i); hsh = Math.imul(hsh, 16777619) >>> 0; } };
  mix(cells.length);
  for (const e of events) { mix(e.t); mix(e.ring ?? -1); }
  for (let t = 0; t <= 15; t += 0.5) { const s = stateAt(t); for (let i = 0; i < s.length; i += 37) mix(s[i]); }
  const fingerprint = hsh.toString(16).padStart(8, "0");

  return { cells, stateAt, cellState, events, gapAt, glowAt, fingerprint, times: T };
}
