// styles/gummy/wobble.js — the gummy planner (pure, Node-safe: no THREE, no window, no DOM).
//
// One plan drives the picture (style.js reads it in renderAt) and the sound (scene.config.js turns plan.events into
// SCORE). Everything is a closed-form function of t, built from table data (sweet positions, pour order, poke order):
//   - pour:   a syrup stream drops into each pocket in a snake order, the pocket fills (y-scale of the sweet), a tiny jiggle
//   - set:    a cold "breath" front crosses the tray in x; each sweet goes from wet shine (rough 0) to soft sheen (rough 1)
//   - demould: the mould lifts with the sweets stuck in it, the sweets drop out one by one, land and jiggle, the mould flips away
//   - backlight: a light behind the tray sweeps in x; how lit each sweet is = level x gaussian(sweet x - light x)
//   - pokes:  a wooden stick taps every sweet in a row; neighbours get a weaker delayed kick (a wave of wobbles)
// The wobble is squash-and-stretch from the kit's closed-form damped spring (kit/time.js `spring`, the same one
// kit/choreo.js uses): an impact of strength A and width w is A x (spring(tau) - spring(tau - w)), which starts at 0,
// squashes, rebounds into a stretch and rings down. Each response is faded to EXACTLY zero by tau = RING (no drift).
import { clamp, lerp, smoothstep, ease, spring, rng } from "../../kit/time.js";

export const GRID = { cols: 4, rows: 3, dx: 0.12, dz: 0.12 };
export const KINDS = ["star", "ring", "dome", "worm"];
// heights (m) of the finished sweets, x1.5 toy scale (a real gummy star is ~2.5 cm tall)
export const HEIGHT = { star: 0.036, ring: 0.032, dome: 0.042, worm: 0.03 };
// spring per kind: stiffness (N/m per kg) and damping. zeta ~ .1-.14: about 4-6 visible bounces, settled in ~1.5 s
export const SPRING = {
  star: { stiffness: 1100, damping: 8.5 },
  ring: { stiffness: 1250, damping: 9.5 },
  dome: { stiffness: 900, damping: 7.5 },
  worm: { stiffness: 700, damping: 6.5 },
};
export const RING = 2.6; // s: every response is faded to exactly 0 by then
export const MOULD = { w: 0.56, d: 0.44, h: 0.034 };

/** the 12 sweets: row 0 = back (z < 0), row 2 = front; kind and colour cycle so neighbours differ */
export function sweets() {
  const out = [];
  for (let r = 0; r < GRID.rows; r++) for (let c = 0; c < GRID.cols; c++) {
    const i = r * GRID.cols + c;
    const kind = KINDS[(c + r * 3) % 4];
    out.push({
      i, r, c, kind,
      color: (c * 2 + r * 3) % 6,
      x: (c - (GRID.cols - 1) / 2) * GRID.dx,
      z: (r - (GRID.rows - 1) / 2) * GRID.dz,
      yaw: [0.3, -0.5, 0.0, 0.62][(c + r) % 4] + (kind === "worm" ? (r - 1) * 0.35 : 0),
      h: HEIGHT[kind],
    });
  }
  return out;
}

const snake = (rowsFrontFirst) => {
  const order = [];
  rowsFrontFirst.forEach((r, k) => {
    const cols = [...Array(GRID.cols).keys()];
    if (k % 2 === 1) cols.reverse();
    for (const c of cols) order.push(r * GRID.cols + c);
  });
  return order;
};

/** createPlan(cfg) -> plan (all functions of t) */
export function createPlan(cfg = {}) {
  const S = sweets();
  const N = S.length;
  const C = {
    pour: { t0: 0.12, step: 0.17, drop: 0.16, fill: 0.62, tail: 0.2, top: 0.62, ...(cfg.pour ?? {}) },
    frost: { t0: 3.25, t1: 5.55, x0: -0.46, x1: 0.46, band: 0.07, ...(cfg.frost ?? {}) },
    demould: { lift: 6.0, liftDur: 0.36, liftH: 0.03, release: 6.42, step: 0.04, g: 3.0, flip0: 6.62, flip1: 7.9, ...(cfg.demould ?? {}) },
    back: { on: 9.12, sweep0: 9.3, sweep1: 11.55, x0: -0.44, x1: 0.44, off0: 11.7, off1: 12.25, width: 0.085, dim: 0.42, ...(cfg.back ?? {}) },
    poke: { t0: 12.32, step: 0.19, w: 0.055, A: 0.34, enter: 11.86, exitDur: 0.5, hover: 0.034, ...(cfg.poke ?? {}) },
    seed: cfg.seed ?? 144,
  };
  const pourOrder = snake([2, 1, 0]);
  const pokeOrder = snake([2, 1, 0]);
  const R = rng(C.seed);

  // ---------------------------------------------------------------- pour
  const P = C.pour;
  const pour = S.map(() => null);
  pourOrder.forEach((i, k) => {
    const t0 = P.t0 + k * P.step;
    pour[i] = { t0, hit: t0 + P.drop, full: t0 + P.drop + P.fill, end: t0 + P.drop + P.fill + P.tail };
  });
  /** fill(i, t) 0..1 (sweet y-scale while the syrup rises); 0 = not poured yet */
  const fillAt = (i, t) => (t <= pour[i].hit ? 0 : ease.outCubic((t - pour[i].hit) / P.fill));
  /** stream(i, t) -> null | { yTop, yBot } (world heights above the marble) */
  const streamAt = (i, t) => {
    const p = pour[i];
    if (t < p.t0 || t > p.end + 0.25) return null;
    const head = t < p.hit ? lerp(P.top, 0.002, ease.inQuad((t - p.t0) / P.drop)) : 0.002;
    const tail = t < p.full ? P.top + 0.05 : lerp(P.top + 0.05, 0.0, ease.inQuad((t - p.full) / P.tail));
    if (tail <= head + 0.002) return null;
    return { yTop: tail, yBot: head };
  };

  // ---------------------------------------------------------------- set (frost breath)
  const F = C.frost;
  const frontAt = (t) => lerp(F.x0, F.x1, clamp((t - F.t0) / (F.t1 - F.t0)));
  const frostOn = (t) => smoothstep(F.t0 - 0.25, F.t0 + 0.2, t) * (1 - smoothstep(F.t1 - 0.1, F.t1 + 0.45, t));
  const setAt = (i, t) => (t < F.t0 ? 0 : smoothstep(-0.02, 0.1, frontAt(t) - S[i].x));
  const hazeAt = (i, t) => frostOn(t) * Math.exp(-(((frontAt(t) - S[i].x - 0.02) / F.band) ** 2));
  // the breath: soft puffs that travel with the front (seeded table)
  const puffs = Array.from({ length: 30 }, (_, k) => ({
    dx: R.range(-0.2, 0.06), y: R.range(0.03, 0.12), z: R.range(-0.26, 0.24), s: R.range(0.08, 0.17),
    ph: R.range(0, 6.283), sw: R.range(0.01, 0.03), rise: R.range(0.01, 0.04), a: R.range(0.35, 0.7), k,
  }));
  const puffsAt = (t) => {
    const on = frostOn(t), xf = frontAt(t), u = clamp((t - F.t0 + 0.25) / (F.t1 - F.t0 + 0.7));
    return puffs.map((q) => ({
      p: [xf + q.dx + q.sw * Math.sin(q.ph + t * 2.1), q.y + q.rise * u, q.z + q.sw * Math.cos(q.ph * 1.3 + t * 1.7)],
      s: q.s * (0.75 + 0.5 * u), a: q.a * on, spin: q.ph + t * 0.4,
    }));
  };

  // ---------------------------------------------------------------- demould
  const D = C.demould;
  const release = S.map(() => 0), land = S.map(() => 0);
  const fallT = Math.sqrt((2 * D.liftH) / D.g);
  pourOrder.forEach((i, k) => { release[i] = D.release + k * D.step; land[i] = release[i] + fallT; });
  const liftAt = (t) => D.liftH * ease.outCubic((t - D.lift) / D.liftDur);
  /** mould pose: { y, rx, z, on } — rx flips it over toward the back */
  const mouldAt = (t) => {
    const u = clamp((t - D.flip0) / (D.flip1 - D.flip0));
    const e = ease.inOutCubic(u);
    return { y: liftAt(t) + 0.55 * ease.inCubic(u) + 0.12 * e, rx: -Math.PI * e, z: -0.22 * e, on: t < D.flip1 + 0.05 };
  };
  /** height offset of sweet i (stuck in the lifting mould, then falling out) */
  const dropAt = (i, t) => {
    if (t < D.lift) return 0;
    if (t < release[i]) return liftAt(t);
    const tau = t - release[i];
    return Math.max(0, liftAt(release[i]) - 0.5 * D.g * tau * tau);
  };

  // ---------------------------------------------------------------- backlight
  const B = C.back;
  const backX = (t) => lerp(B.x0, B.x1, clamp((t - B.sweep0) / (B.sweep1 - B.sweep0)));
  const backLevel = (t) => smoothstep(B.on, B.on + 0.3, t) * (1 - smoothstep(B.off0, B.off1, t));
  const keyLevel = (t) => 1 - (1 - B.dim) * smoothstep(B.on - 0.15, B.on + 0.3, t) * (1 - smoothstep(B.off0, B.off1 + 0.1, t));
  const litAt = (i, t) => backLevel(t) * Math.exp(-(((S[i].x - backX(t)) / B.width) ** 2));
  const litTime = (x) => B.sweep0 + ((x - B.x0) / (B.x1 - B.x0)) * (B.sweep1 - B.sweep0);

  // ---------------------------------------------------------------- impacts -> wobble
  // impact = { i, t, A (squash strength, + = squash), w (s), sx, sz (shear kick, tilt per unit A) }
  const impacts = S.map(() => []);
  const K = C.poke;
  pourOrder.forEach((i) => impacts[i].push({ t: pour[i].full - 0.18, A: 0.05, w: 0.05, sx: 0, sz: 0 }));
  S.forEach((s, i) => {
    const a = R.range(0, 6.283);
    impacts[i].push({ t: land[i], A: 0.36, w: 0.06, sx: 0.32 * Math.cos(a), sz: 0.32 * Math.sin(a) });
  });
  const pokes = pokeOrder.map((i, k) => ({ i, t: K.t0 + k * K.step, k }));
  pokes.forEach((p, k) => {
    const nxt = pokes[k + 1] ?? null;
    const dir = nxt ? [S[nxt.i].x - S[p.i].x, S[nxt.i].z - S[p.i].z] : [1, 0];
    const dl = Math.hypot(dir[0], dir[1]) || 1;
    impacts[p.i].push({ t: p.t, A: K.A, w: K.w, sx: 0.45 * dir[0] / dl, sz: 0.45 * dir[1] / dl });
    S.forEach((o, j) => {
      if (j === p.i) return;
      const d = Math.hypot(o.x - S[p.i].x, o.z - S[p.i].z);
      if (d > 0.13) return;
      impacts[j].push({ t: p.t + 0.05, A: K.A * 0.28, w: 0.04, sx: (0.35 * (o.x - S[p.i].x)) / d, sz: (0.35 * (o.z - S[p.i].z)) / d });
    });
  });
  const pulse = (tau, w, sp) => {
    if (tau <= 0 || tau >= RING) return 0;
    return (spring(tau, sp) - spring(tau - w, sp)) * (1 - smoothstep(RING - 0.7, RING, tau));
  };
  /** wobble(i, t) -> { sy, shx, shz }: y-scale (1 = rest) and shear (top offset per unit height) */
  const wobbleAt = (i, t) => {
    const sp = SPRING[S[i].kind];
    const sh = { stiffness: sp.stiffness * 0.7, damping: sp.damping * 0.8 };
    let s = 0, x = 0, z = 0;
    for (const m of impacts[i]) {
      const tau = t - m.t;
      if (tau <= 0 || tau >= RING) continue;
      s += m.A * pulse(tau, m.w, sp);
      const q = m.A * pulse(tau, m.w * 1.4, sh);
      x += m.sx * q; z += m.sz * q;
    }
    return { sy: 1 - s, shx: x, shz: z };
  };

  // ---------------------------------------------------------------- the stick (tip path)
  const topAt = (i, t) => S[i].h * wobbleAt(i, t).sy;
  const ENTRY = [0.62, 0.36, 0.3], EXIT = [0.5, 0.42, 0.34];
  const lastPoke = pokes[pokes.length - 1];
  const stickOut = lastPoke.t + K.w + K.exitDur;
  /** stickAt(t) -> null | { tip: [x,y,z], touching: bool, lean: 0..1 } */
  const stickAt = (t) => {
    if (t < K.enter || t > stickOut + 0.05) return null;
    // find the segment
    if (t < pokes[0].t) {
      const u = ease.inOutSine((t - K.enter) / (pokes[0].t - K.enter));
      const a = S[pokes[0].i];
      const y = a.h + (ENTRY[1] - a.h) * (1 - ease.inOutCubic(u));
      return { tip: [lerp(ENTRY[0], a.x, u), Math.max(y, topAt(a.i, t)), lerp(ENTRY[2], a.z, u)], touching: false };
    }
    for (let k = 0; k < pokes.length; k++) {
      const p = pokes[k], a = S[p.i];
      const rel = p.t + K.w;
      if (t <= rel) return { tip: [a.x, topAt(a.i, t), a.z], touching: true };
      const nxt = pokes[k + 1];
      if (nxt && t < nxt.t) {
        const b = S[nxt.i];
        const u = (t - rel) / (nxt.t - rel);
        const e = ease.inOutSine(u);
        const y = lerp(a.h, b.h, e) + K.hover * Math.sin(Math.PI * clamp(u * 1.08));
        const tip = [lerp(a.x, b.x, e), y, lerp(a.z, b.z, e)];
        tip[1] = Math.max(tip[1], u < 0.5 ? topAt(a.i, t) : topAt(b.i, t));
        return { tip, touching: false };
      }
      if (!nxt) {
        const u = ease.inOutSine((t - rel) / K.exitDur);
        const tip = [lerp(a.x, EXIT[0], u), lerp(a.h, EXIT[1], ease.outCubic(u)), lerp(a.z, EXIT[2], u)];
        tip[1] = Math.max(tip[1], topAt(a.i, t));
        return { tip, touching: false };
      }
    }
    return null;
  };

  // ---------------------------------------------------------------- events (sound)
  const events = [];
  pourOrder.forEach((i, k) => {
    events.push({ kind: "pour", t: pour[i].hit, i, k });
    events.push({ kind: "plip", t: pour[i].full - 0.12, i, k });
  });
  events.push({ kind: "breath", t: F.t0 - 0.2, dur: F.t1 - F.t0 + 0.5 });
  for (let c = 0; c < GRID.cols; c++) {
    const x = S[c].x;
    events.push({ kind: "set", t: F.t0 + ((x + 0.04 - F.x0) / (F.x1 - F.x0)) * (F.t1 - F.t0), c });
  }
  events.push({ kind: "lift", t: D.lift + 0.12 });
  pourOrder.forEach((i, k) => events.push({ kind: "land", t: land[i], i, k }));
  events.push({ kind: "flip", t: D.flip0, dur: D.flip1 - D.flip0 });
  events.push({ kind: "lighton", t: B.on });
  for (let c = 0; c < GRID.cols; c++) events.push({ kind: "lit", t: litTime(S[c].x), c });
  events.push({ kind: "stickIn", t: K.enter, dur: pokes[0].t - K.enter });
  pokes.forEach((p) => events.push({ kind: "poke", t: p.t, i: p.i, k: p.k }));
  events.sort((a, b) => a.t - b.t);

  return {
    cfg: C, sweets: S, pourOrder, pokeOrder, pokes, release, land, pour, puffs,
    fillAt, streamAt, frontAt, frostOn, setAt, hazeAt, puffsAt, mouldAt, dropAt, liftAt,
    backX, backLevel, keyLevel, litAt, litTime, wobbleAt, topAt, stickAt, stickOut, impacts, events,
  };
}

/** fingerprint(plan) — short hash of event times + a few sampled wobbles (Node vs page check) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h = Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619) >>> 0; };
  for (const e of plan.events) mix(e.t);
  for (const t of [6.9, 8.0, 12.6, 13.4, 14.2]) for (const s of plan.sweets) mix(plan.wobbleAt(s.i, t).sy);
  return h.toString(16).padStart(8, "0");
}
