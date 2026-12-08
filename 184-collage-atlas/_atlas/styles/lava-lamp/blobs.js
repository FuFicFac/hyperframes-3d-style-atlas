// styles/lava-lamp/blobs.js — the lava-lamp planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// Everything the wax does is a closed-form function of t built from a small hand-authored plan (art-directed, not a
// fluid simulation):
//   - the POOL: a slab of wax filling the bottom of the vessel up to a height field (base depth + gaussian domes);
//   - PINCH blobs: a dome swells on the pool, a sphere emerges from its top on a capsule NECK that thins (the neck's
//     radius falls to zero at the pinch time tp: the waist snaps), the dome recoils with a damped wobble, the freed
//     blob springs from a stretched teardrop to round and rises along monotone-cubic height keys (rise warm, hover and
//     cool at the cap, sink back down);
//   - MERGES: two blobs whose centres converge; once coincident the volume moves into one slot (r = cbrt(r1^3 + r2^3)).
// Seeded only for small lateral drift phases. The shader (style.js) does the smooth union; this module only says where
// each primitive is. Lamp-local frame: metres, y up, y = 0 at the bottom of the glass, the vessel axis is x = z = 0.
import { rng, clamp, ease } from "../../kit/time.js";

const PI = Math.PI;
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// ------------------------------------------------------------------------------------------------ the vessel
/** Glass profile: outer radius R(y) for y in [0, H]. Narrow foot, widest low, long taper to the top (rocket lamp). */
export const LAMP = {
  H: 1.0,          // glass height
  R0: 0.16,        // radius at the foot of the glass
  Rmax: 0.262,     // widest radius
  yMax: 0.27,      // height of the widest point
  Rtop: 0.128,     // radius at the top of the glass
  taper: 1.35,     // exponent of the long taper
  wall: 0.007,     // glass wall thickness
  pool: 0.105,     // depth of the wax slab at rest
  base: { h: 0.42, rBottom: 0.31, rTop: 0.175, lip: 0.012 },
  cap: { h: 0.165, rBottom: 0.136, rTop: 0.062 },
};
/** glassR(y) -> outer radius at glass height y (the SAME formula is in the style's GLSL) */
export function glassR(y, L = LAMP) {
  const yy = clamp(y, 0, L.H);
  if (yy < L.yMax) return L.R0 + (L.Rmax - L.R0) * Math.sin((PI / 2) * (yy / L.yMax));
  const u = (yy - L.yMax) / (L.H - L.yMax);
  return L.Rmax - (L.Rmax - L.Rtop) * Math.pow(u, L.taper);
}
/** latheProfile(n) -> [[r, y], ...] outer glass profile points (bottom to top) for a LatheGeometry */
export function latheProfile(n = 64, L = LAMP) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const y = (L.H * i) / n; pts.push([glassR(y, L), y]); }
  return pts;
}

// ------------------------------------------------------------------------------------------------ curves
/** monotone cubic Hermite (Fritsch-Carlson) through keys [[t, v], ...]; holds outside. Pure arithmetic. */
export function monoCurve(keys) {
  const n = keys.length;
  const T = keys.map((k) => k[0]), V = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]));
  if (n > 1) { m[0] = d[0]; m[n - 1] = d[n - 2]; }
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const tau = 3 / Math.sqrt(s); m[i] = tau * a * d[i]; m[i + 1] = tau * b * d[i]; }
  }
  return (t) => {
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let i = 0;
    while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h;
    const h00 = 2 * u * u * u - 3 * u * u + 1, h10 = u * u * u - 2 * u * u + u, h01 = -2 * u * u * u + 3 * u * u, h11 = u * u * u - u * u;
    return h00 * V[i] + h10 * h * m[i] + h01 * V[i + 1] + h11 * h * m[i + 1];
  };
}
/** damped wobble: 1 at tau = 0, decaying oscillation toward 0 (closed form) */
const wobble = (tau, decay, w) => (tau <= 0 ? 1 : Math.exp(-decay * tau) * Math.cos(w * tau));

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 * cfg = { duration, seed, click: { t, flicker: [levels per 1/30 s] }, warm: { t0, t1, from },
 *         blobs: [{ id, x, z, r, t0 (dome starts), tn (neck starts), tp (pinch), hD (dome height), yp (pinch height),
 *                   path: [[t, y], ...] after the pinch, drift, mergeInto?, merge: { t0, t1 } }] }
 * plan = { cfg, slots, necks, domes, bulbAt(t), warmAt(t), poolAt(t), blobsAt(t), necksAt(t), events, blobY(id, t) }
 */
export function createPlan(cfg) {
  const L = cfg.lamp ?? LAMP;
  const R = rng(cfg.seed ?? 126);
  const ys = L.pool;
  const blobs = cfg.blobs.map((b, i) => {
    const path = monoCurve([[b.tp, b.yp], ...b.path]);
    return {
      ...b, i, path,
      ph: [R.range(0, 2 * PI), R.range(0, 2 * PI)],
      fr: [R.range(0.55, 0.85), R.range(0.45, 0.75)],
      dr: b.drift ?? 0.012,
    };
  });
  const byId = Object.fromEntries(blobs.map((b) => [b.id, b]));

  // ---- the lamp switch: a click with a short flicker, then steady
  const C = cfg.click;
  const bulbAt = (t) => {
    if (t < C.t) return 0;
    const k = Math.floor((t - C.t) * 30 + 1e-6);
    return k < C.flicker.length ? C.flicker[k] : 1;
  };
  // ---- how warm the wax is (0 cold dull slab ... 1 working lamp)
  const W = cfg.warm;
  const warmAt = (t) => W.from + (1 - W.from) * ease.inOutSine(clamp((t - W.t0) / (W.t1 - W.t0)));

  // ---- one pinch blob before its pinch: dome + emerging sphere + neck
  function prePinch(b, t) {
    const u = clamp((t - b.tn) / (b.tp - b.tn));
    const y = ys + b.hD * 0.55 + (b.yp - ys - b.hD * 0.55) * ease.inQuad(u) * 0.86 + (b.yp - ys - b.hD * 0.55) * 0.14 * u;
    const r = b.r * (0.5 + 0.5 * ease.outCubic(u));
    return { y, r, sy: 1 + 0.32 * ease.inQuad(u), u };
  }
  /** centre + radius of blob b at t (null before it emerges / after it has been absorbed) */
  function blobState(b, t) {
    if (t < b.tn) return null;
    let x = b.x, z = b.z, y, r, sy;
    if (t < b.tp) ({ y, r, sy } = prePinch(b, t));
    else {
      const tau = t - b.tp;
      y = b.path(t);
      r = b.r;
      sy = 1 + 0.32 * wobble(tau, 4.2, 15);
    }
    // gentle lateral wander once free (seeded phases), fading in after the pinch
    const free = smooth(b.tp, b.tp + 1.2, t);
    x += free * b.dr * Math.sin(b.fr[0] * (t - b.tp) + b.ph[0]);
    z += free * b.dr * Math.sin(b.fr[1] * (t - b.tp) + b.ph[1]);
    if (b.lat) { x += b.lat.dx * ease.inOutSine(clamp((t - b.lat.t0) / (b.lat.t1 - b.lat.t0))); z += (b.lat.dz ?? 0) * ease.inOutSine(clamp((t - b.lat.t0) / (b.lat.t1 - b.lat.t0))); }
    return { x, y, z, r, sy };
  }
  /** blob with merges applied: the absorbed blob's centre converges on the host's, then its volume moves over */
  function mergedState(b, t) {
    let s = blobState(b, t);
    if (!s) return null;
    if (b.mergeInto) {
      const h = byId[b.mergeInto], M = b.merge;
      const hs = blobState(h, t);
      const u = ease.inOutSine(clamp((t - M.t0) / (M.t1 - M.t0)));
      if (u > 0 && hs) s = { x: s.x + (hs.x - s.x) * u, y: s.y + (hs.y - s.y) * u, z: s.z + (hs.z - s.z) * u, r: s.r, sy: s.sy + (hs.sy - s.sy) * u };
      const v = clamp((t - M.t1) / M.soak);
      if (v > 0) s.r = s.r * (1 - v);
      if (s.r <= 1e-4) return null;
    }
    const absorbs = blobs.filter((o) => o.mergeInto === b.id);
    for (const o of absorbs) {
      const v = clamp((t - o.merge.t1) / o.merge.soak);
      if (v > 0) s.r = Math.cbrt(s.r ** 3 + (o.r ** 3) * v);
    }
    if (b.sinkInto != null && t > b.sinkInto) {
      const v = clamp((t - b.sinkInto) / 0.8);
      s.r = s.r * (1 - v);
      if (s.r <= 1e-4) return null;
    }
    return s;
  }

  const blobsAt = (t) => blobs.map((b) => { const s = mergedState(b, t); return s ? { id: b.id, c: [s.x, s.y, s.z], r: s.r, sy: s.sy } : null; });
  /** the neck: a vertical capsule from under the pool surface up to the emerging blob; radius thins to 0 at tp */
  const necksAt = (t) => blobs.map((b) => {
    if (t < b.tn || t >= b.tp) return null;
    const { y, u } = prePinch(b, t);
    const rn = b.r * 0.62 * (1 - Math.pow(u, 1.7));
    if (rn <= 0.0015) return null;
    return { x: b.x, z: b.z, y0: ys - 0.03, y1: y, r: rn };
  });
  /** the domes on the pool: swell before the neck, sag a little while the blob draws on it, recoil after the pinch */
  const domesAt = (t) => blobs.map((b) => {
    if (t < b.t0) return null;
    const grow = ease.inOutSine(clamp((t - b.t0) / (b.tn - b.t0)));
    let h = b.hD * grow;
    if (t >= b.tn) h = b.hD * (1 - 0.3 * clamp((t - b.tn) / (b.tp - b.tn)));
    if (t >= b.tp) h = b.hD * 0.7 * wobble(t - b.tp, 3.2, 11) * (1 - smooth(b.tp, b.tp + 1.6, t));
    if (Math.abs(h) < 1e-4) return null;
    return { x: b.x, z: b.z, h, s: b.r * 0.95 };
  });
  const poolAt = (t) => ({ y: ys, domes: domesAt(t) });

  // ---- events (sound + checks): switch, flicker, each dome swell, each pinch, top arrivals, merges, sink starts
  const events = [];
  events.push({ kind: "click", t: C.t });
  events.push({ kind: "hum", t: C.t + 0.05, dur: cfg.duration - C.t - 0.05 });
  C.flicker.forEach((v, k) => { if (k > 0 && v > C.flicker[k - 1] + 0.3) events.push({ kind: "flick", t: C.t + k / 30, k }); });
  events.push({ kind: "warm", t: W.t0, dur: W.t1 - W.t0 });
  for (const b of blobs) {
    if (b.t0 < cfg.duration) events.push({ kind: "swell", t: b.t0, dur: b.tn - b.t0, id: b.id, r: b.r });
    if (b.tp < cfg.duration) events.push({ kind: "pinch", t: b.tp, id: b.id, r: b.r, hero: !!b.hero });
    if (b.top != null && b.top < cfg.duration) events.push({ kind: "top", t: b.top, id: b.id });
    if (b.mergeInto && b.merge.t1 < cfg.duration) events.push({ kind: "merge", t: b.merge.t1, id: b.id, into: b.mergeInto });
    if (b.sink != null && b.sink < cfg.duration) events.push({ kind: "sink", t: b.sink, id: b.id });
  }
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));

  return {
    cfg, lamp: L, blobs, bulbAt, warmAt, poolAt, blobsAt, necksAt, domesAt, events,
    blobY: (id, t) => { const s = mergedState(byId[id], t); return s ? s.y : null; },
    blobAt: (id, t) => mergedState(byId[id], t),
    slots: { blobs: blobs.length, necks: blobs.length, domes: blobs.length },
  };
}

/** fingerprint(plan) -> short hex over event times and sampled blob centres (print it in Node and in the page) */
export function fingerprint(plan, times = [0.5, 3.5, 6.5, 7.4, 8, 9.5, 10.5, 11.5, 13, 14.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  for (const t of times) {
    for (const b of plan.blobsAt(t)) if (b) { mix(b.c[0]); mix(b.c[1]); mix(b.c[2]); mix(b.r); }
    for (const n of plan.necksAt(t)) if (n) { mix(n.y1); mix(n.r); }
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** minGap(plan, idA, idB, t0, t1, dt) -> smallest surface gap between two blobs (check "sinks past" without fusing) */
export function minGap(plan, a, b, t0, t1, dt = 1 / 60) {
  let worst = { d: Infinity, t: t0 };
  for (let t = t0; t <= t1 + 1e-9; t += dt) {
    const A = plan.blobAt(a, t), B = plan.blobAt(b, t);
    if (!A || !B) continue;
    const d = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z) - A.r * Math.max(1, A.sy) - B.r * Math.max(1, B.sy);
    if (d < worst.d) worst = { d, t };
  }
  return worst;
}
