// styles/archimedes-screw/helix.js — the screw's plan. Pure, Node-safe (imports only kit/time.js): no THREE, no window.
// scene.config.js imports it for the SCORE (Node) and style.js / scene.js for the picture (Chrome); both read the same
// numbers. The turn plan is piecewise quadratic and event times come from bisection on it (arithmetic only); the slope
// is 30° (sin = 1/2, cos = √3/2). The one transcendental constant (the crest angle, Math.asin) feeds the trough length;
// a fingerprint of the plan is recorded and compared in Node and in the page.
//
// Geometry (metres). The axis starts at A (s = 0, under the pond) and climbs along a = (cos α, sin α, 0). A point is
//   P = A + s·a + ρ·(cos ψ·e1 + sin ψ·e2),   e1 = (−sin α, cos α, 0) (up, square to the axis), e2 = (0, 0, 1),
// so ψ = 0 is the top of the screw and ψ = π the bottom. The single-start flight (blade) is the helicoid
//   2π·s/p = θ − ψ  (mod 2π)              θ = 2π·turns(t) + θ0, the screw's angle,
// so flight n crosses the bottom at s_n = p·(θ/2π + n − 1/2): one pitch further uphill per turn (exact).
// Chamber phase of any point: q = s/p − θ/2π + ψ/2π with ψ ∈ [0, 2π): the flight sits at integer q, and floor(q) names
// the turn of the channel the point lies in (split across the channel at the top, over the shaft).
//
// Pockets. Chamber n is open to the pond until its downhill crest rises out of the pond. The crest is the highest point
// of the shaft-top path hugging the flight: g(ψ) = −aψ + b·cos ψ (a = p·sin α/2π, b = r0·cos α) peaks at
// ψ* = 2π − asin(a/b), a little before the top. From that instant the pocket holds a fixed volume. The flight, trough and
// gravity are all unchanged by the screw motion (turn by Δ, slide p·Δ/2π), so the pocket keeps its exact shape and
// simply slides up the axis: its FLAT, LEVEL surface is h_n = y_bottom(s_n) + d with one constant depth d over the
// trough bottom at the flight,   d = g(ψ*) + a·π + rt·cos α   (crest height minus bottom height, same flight).
// The trough is asymmetric (it rises higher on the −z side, where the pocket rides up the wall); `checkContainment`
// samples the pocket and proves the water never reaches an open rim.
// Discharge: a pocket starts spilling over the trough end s = Lt when s_n + d/sin α = Lt; the plan puts that onset on an
// integer turn (shared with the sound), and the basin rises one step per pocket.
import { clamp } from "../../kit/time.js";

const SIN = 0.5, COS = Math.sqrt(3) / 2; // α = 30°

export const SCREW = {
  sin: SIN, cos: COS,
  A: [0, -0.45, 0],     // axis start (under the pond)
  R: 0.45,              // flight outer radius
  r0: 0.12,             // shaft radius
  p: 0.8,               // pitch (axial advance per turn)
  rt: 0.462,            // trough inner radius
  rimPos: 1.745,        // trough edge on the +z (camera) side: ψ = 100° from the top (10° below the axis plane)
  rimNeg: 5.5,          // trough edge on the −z side: ψ = 315° (45° above the axis plane: the pocket rides up here)
  pond: 0,              // pond level
  m: 5,                 // turns until the first pocket spills (integer: spills sit on whole turns)
  c0: 0.5,              // turns until the first pocket is sealed
  shaftOver: 0.62,      // shaft beyond the trough end (bearing + crank)
};

const S = SCREW;
const CA = (S.p * S.sin) / (2 * Math.PI), CB = S.r0 * S.cos;
export const psiCrest = () => 2 * Math.PI - Math.asin(CA / CB);                      // ψ* (the crest, just before the top)
export const depth = () => (-CA * psiCrest() + CB * Math.sqrt(1 - (CA / CB) ** 2)) + CA * Math.PI + S.rt * S.cos; // d
export const sCut = () => (S.pond - depth() - S.A[1] + S.rt * S.cos) / S.sin;      // flight crossing at sealing
export const troughLen = () => sCut() + depth() / S.sin + S.p * (S.m - S.c0);     // Lt: first spill at turn m
export const tau0 = () => (troughLen() - depth() / S.sin) / S.p - S.m + 0.5;      // initial phase (turns)

/** world point from screw coordinates (s, ρ, ψ) */
export function worldAt(s, rho, psi) {
  const c = Math.cos(psi), n = Math.sin(psi);
  return [S.A[0] + s * S.cos - rho * c * S.sin, S.A[1] + s * S.sin + rho * c * S.cos, S.A[2] + rho * n];
}
/** screw coordinates of a world point */
export function screwCoords(P) {
  const d = [P[0] - S.A[0], P[1] - S.A[1], P[2] - S.A[2]];
  const s = d[0] * S.cos + d[1] * S.sin;
  const c1 = -d[0] * S.sin + d[1] * S.cos, c2 = d[2];
  let psi = Math.atan2(c2, c1);
  if (psi < 0) psi += 2 * Math.PI;
  return { s, rho: Math.hypot(c1, c2), psi };
}
export const yBottom = (s) => S.A[1] + s * S.sin - S.rt * S.cos;   // trough bottom line height at s

// ------------------------------------------------------------------------------------ the turn plan
/** ω(t) in turns/s: piecewise linear (start, steady, faster); turns(t) is its exact integral (piecewise quadratic) */
function turnPlan(keys) {
  const turns = (t) => {
    let acc = 0;
    if (t <= keys[0][0]) return 0;
    for (let i = 1; i < keys.length; i++) {
      const [t0, w0] = keys[i - 1], [t1, w1] = keys[i];
      if (t <= t1) { const w = w0 + ((w1 - w0) * (t - t0)) / (t1 - t0); return acc + ((w0 + w) * (t - t0)) / 2; }
      acc += ((w0 + w1) * (t1 - t0)) / 2;
    }
    const [tl, wl] = keys[keys.length - 1];
    return acc + wl * (t - tl);
  };
  const rate = (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t0, w0] = keys[i - 1], [t1, w1] = keys[i];
      if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
    }
    return keys[keys.length - 1][1];
  };
  return { turns, rate };
}

/**
 * createPlan(cfg) -> plan
 * cfg: { duration, firstSpill (s), start: [t0, t1], faster: [t2, t3], k (speed-up factor), field: {...} }
 * The steady speed w1 is solved so the first pocket's spill onset (turn m) lands exactly at cfg.firstSpill.
 */
export function createPlan(cfg) {
  const d = depth(), Lt = troughLen(), t0 = tau0(), L = d / S.sin;
  const [a0, a1] = cfg.start, [b0, b1] = cfg.faster, k = cfg.k;
  // turns(T1) = w1·[(b0 − (a0+a1)/2) + (1+k)/2·(b1 − b0) + k·(T1 − b1)] = m   (T1 after b1)
  const unit = (b0 - (a0 + a1) / 2) + ((1 + k) / 2) * (b1 - b0) + k * (cfg.firstSpill - b1);
  const w1 = S.m / unit, w2 = k * w1;
  const tp = turnPlan([[a0, 0], [a1, w1], [b0, w1], [b1, w2]]);
  const turns = tp.turns;
  const theta = (t) => turns(t) + t0;                         // screw angle in turns (θ/2π), incl. the initial phase
  const timeOfTurn = (T) => {                                 // turns() is monotone: bisection (arithmetic only)
    let lo = 0, hi = cfg.duration + 30;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (turns(mid) < T) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };

  // pockets j = 0, 1, 2, ... (j = 0 is the first, highest). Chamber index n = −j.
  const cutTurn = (j) => S.c0 + j;          // sealed
  const spillTurn = (j) => S.m + j;         // starts to pour (integer)
  const nPockets = Math.max(0, Math.floor(turns(cfg.duration) - S.c0) + 1);
  const pockets = [];
  for (let j = 0; j < nPockets; j++) {
    pockets.push({ j, n: -j, tCut: timeOfTurn(cutTurn(j)), tSpill: spillTurn(j) <= turns(cfg.duration) + 2 ? timeOfTurn(spillTurn(j)) : Infinity });
  }
  const sOf = (j, t) => S.p * (theta(t) - 0.5 - j);            // flight crossing at the bottom for pocket j
  const pocketAt = (j, t) => {
    const T = turns(t), s = sOf(j, t);
    const sealed = T >= cutTurn(j);
    const level = yBottom(s) + d;                                // exact: constant shape slides along the axis
    // spill progress: 0 at onset (tip reaches the lip) .. 1 when the whole chamber has passed the end
    const u = clamp((s + L - Lt) / (L + S.p * 0.6));
    const gone = s - S.p * 0.3 > Lt;
    return { j, n: -j, s, level, sealed, visible: sealed && !gone && level > S.pond + 0.0005, spill: u, flow: u > 0 && u < 1 ? Math.pow(Math.sin(Math.PI * u), 0.8) : 0 };
  };
  const pocketsAt = (t) => pockets.map((p) => pocketAt(p.j, t));
  const flowAt = (t) => pocketsAt(t).reduce((a, p) => a + p.flow, 0);
  // the basin: each pocket adds one step (smooth over its spill), held between pockets
  const F = cfg.field;
  const spilled = (t) => pocketsAt(t).reduce((a, p) => a + (p.spill <= 0 ? 0 : p.spill >= 1 ? 1 : (1 - Math.cos(Math.PI * p.spill)) / 2), 0);
  const basinLevel = (t) => Math.min(F.basinMax, F.basinFloor + F.basinStep * spilled(t));
  const basinWet = (t) => spilled(t) > 0;
  // water leaves the basin down the stone channel, spreads both ways along the head ditch, then runs down each furrow
  const tFlow = pockets.length && Number.isFinite(pockets[0].tSpill) ? pockets[0].tSpill + F.lagChannel : Infinity;
  const channelFront = (t) => clamp((t - tFlow) * F.vChannel, 0, F.channelLen);
  const tDitch = tFlow + F.channelLen / F.vChannel;
  const ditchFront = (t) => clamp((t - tDitch) * F.vDitch, 0, F.ditchHalf);
  const furrowStart = (zi) => tDitch + Math.abs(zi) / F.vDitch + F.lagFurrow;
  const furrowFront = (zi, t) => clamp((t - furrowStart(zi)) * F.vFurrow, 0, F.furrowLen);

  // ---------------------------------------------------------------- events (sound) from the same plan
  const ev = [];
  ev.push({ kind: "start", t: a0, dur: a1 - a0 + 0.3 });
  for (let h = 1; h <= Math.floor(turns(cfg.duration) * 2); h++) ev.push({ kind: "knock", t: timeOfTurn(h / 2), i: h });
  pockets.forEach((p) => { if (p.tCut < cfg.duration) ev.push({ kind: "seal", t: p.tCut, j: p.j }); });
  pockets.forEach((p) => { if (p.tSpill < cfg.duration) ev.push({ kind: "spill", t: p.tSpill, j: p.j }); });
  if (Number.isFinite(tFlow)) {
    ev.push({ kind: "first", t: pockets[0].tSpill + 0.25 });
    F.furrows.forEach((zi, i) => { const ts = furrowStart(zi); if (ts < cfg.duration - 0.2) ev.push({ kind: "furrow", t: ts, i, z: zi }); });
  }
  ev.sort((x, y) => x.t - y.t || x.kind.localeCompare(y.kind));
  return {
    cfg, d, Lt, tau0: t0, w1, w2, turns, rate: tp.rate, theta, timeOfTurn, pockets, pocketAt, pocketsAt, flowAt,
    basinLevel, basinWet, spilled, channelFront, ditchFront, furrowFront, furrowStart, tFlow, tDitch, events: ev,
  };
}

/**
 * checkContainment(): sample the sealed pocket at its sealing instant (level = pond) on a fine grid of the water plane and
 * report the highest open-rim margin. ok = every wet point lies inside the trough's arc and inside its own chamber.
 */
export function checkContainment() {
  const d = depth(), s0 = sCut();
  const th = s0 / S.p + 0.5;            // θ/2π that puts the flight crossing at s0 for chamber n = 0
  const psiC = psiCrest();
  const level = yBottom(s0) + d;
  let wet = 0, outside = 0, worst = Infinity, lo = Infinity, hi = -Infinity;
  for (let ix = -60; ix <= 60; ix++) for (let iz = -60; iz <= 60; iz++) {
    const x = worldAt(s0, 0, 0)[0] + ix * 0.012, z = iz * 0.008;
    const c = screwCoords([x, level, z]);
    if (c.rho > S.rt || c.rho < S.r0) continue;
    const q = c.s / S.p - th + c.psi / (2 * Math.PI);
    if (q < 0 || q >= 1 || c.psi > psiC) continue;   // beyond the crest belongs to the chamber below
    wet++;
    // open sector: from rimNeg (295°) round the top to rimPos (100°) — i.e. ψ < rimPos or ψ > rimNeg
    const inArc = c.psi >= S.rimPos && c.psi <= S.rimNeg;
    if (!inArc) outside++;
    worst = Math.min(worst, Math.min(c.psi - S.rimPos, S.rimNeg - c.psi));
    lo = Math.min(lo, c.psi); hi = Math.max(hi, c.psi);
  }
  return { ok: wet > 0 && outside === 0, wet, outside, marginRad: +worst.toFixed(4), psiRange: [+lo.toFixed(3), +hi.toFixed(3)], depth: +d.toFixed(4), level: +level.toFixed(4) };
}

/** short fingerprint of the plan (event times + sampled turns/levels) — compared in Node and in the page */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e4)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  plan.events.forEach((e) => { mix(e.t); mix(e.kind.length); });
  for (let t = 0; t <= plan.cfg.duration; t += 0.25) mix(plan.turns(t));
  return (h >>> 0).toString(16).padStart(8, "0");
}
