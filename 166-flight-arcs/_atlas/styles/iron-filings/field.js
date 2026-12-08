// styles/iron-filings/field.js — the planner for "Iron Filings". Pure maths: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound + checks) in plain Node.
//
// Model. Each bar magnet lies flat on the table UNDER the paper. It is modelled as two opposite magnetic "charges"
// (the classic pole model of a bar magnet: +1 near the N end, -1 near the S end, a little inside each end) sitting
// MAG.y above the table; the paper is SHEET.y above the table. The field at a point on the paper is the closed-form
// sum q (p - c) / |p - c|^3 over the charges, so it is exact for that model at any t (nothing is stepped per frame).
//
// Filings. Several thousand short rods (spec: 8 600) on a jittered grid with seeded random angles. Each rod:
//   - lands at a planned time (falling from above, spinning), part of them already down at t = 0;
//   - turns to the field: its orientation is blended in DOUBLED-ANGLE space (rods have no head or tail, so θ and θ + π
//     are the same rod) from its random angle toward the field angle at its position, with an alignment weight that
//     ripples outward from the poles after the snap tap (outBack overshoot), and that is weaker where the field is weak;
//   - follows moving magnets with a small per-rod lag (the field it sees is the field at t - lag);
//   - stands up a little where the field dips into the paper (near the poles);
//   - drifts a few millimetres toward the nearest pole (clumping), and hops on every tap (a deterministic jitter).
// Field lines for the overlay are traced ONCE at load (fixed-step RK2 in the paper plane).
import { rng, clamp, ease } from "../../kit/time.js";

export const SHEET = { w: 1.62, d: 0.96, y: 0.05 }; // paper, centred on the origin; y = height above the table
export const MAG = { len: 0.34, wid: 0.078, h: 0.032, inset: 0.034 }; // bar magnet (length along its axis)
export const ROD = { h: 0.0017, w: 0.0019 }; // filing cross-section (length per rod in the plan)
const PI = Math.PI;

const smooth = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- magnets over time
/**
 * magnet track: { appear, keys: [{ t, x, z, a, ease? }] } — a = angle of the N end in the paper plane
 * (0 = N toward +x, π/2 = N toward +z). Hidden before `appear`; holds after the last key.
 */
function sampleTrack(tr, t) {
  const K = tr.keys;
  if (t < (tr.appear ?? -Infinity)) return null;
  if (t <= K[0].t) return { x: K[0].x, z: K[0].z, a: K[0].a };
  for (let i = 1; i < K.length; i++) {
    if (t <= K[i].t) {
      const A = K[i - 1], B = K[i];
      const u = (ease[B.ease ?? "inOutCubic"] ?? ease.inOutCubic)((t - A.t) / Math.max(1e-6, B.t - A.t));
      return { x: A.x + (B.x - A.x) * u, z: A.z + (B.z - A.z) * u, a: A.a + (B.a - A.a) * u };
    }
  }
  const L = K[K.length - 1];
  return { x: L.x, z: L.z, a: L.a };
}

export function chargesOf(mags, magY) {
  const ch = [];
  const r = MAG.len / 2 - MAG.inset;
  mags.forEach((m, i) => {
    if (!m) return;
    const c = Math.cos(m.a), s = Math.sin(m.a);
    ch.push({ x: m.x + c * r, z: m.z + s * r, y: magY, q: 1, m: i });
    ch.push({ x: m.x - c * r, z: m.z - s * r, y: magY, q: -1, m: i });
  });
  return ch;
}

/** field(x, z, charges, y = SHEET.y) -> [Bx, By, Bz] at a point of the paper (pole model, closed form) */
export function field(x, z, ch, y = SHEET.y) {
  let bx = 0, by = 0, bz = 0;
  for (let k = 0; k < ch.length; k++) {
    const c = ch[k];
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const r2 = dx * dx + dy * dy + dz * dz + 1e-8;
    const f = c.q / (r2 * Math.sqrt(r2));
    bx += f * dx; by += f * dy; bz += f * dz;
  }
  return [bx, by, bz];
}

/** traceLines(charges, { n, step, maxSteps, start, stop, bounds }) -> polylines [[x, z]...] from each N pole */
export function traceLines(ch, o = {}) {
  const n = o.n ?? 16, step = o.step ?? 0.004, maxSteps = o.maxSteps ?? 900, start = o.start ?? 0.03, stop = o.stop ?? 0.026;
  const bx0 = o.bounds?.[0] ?? SHEET.w / 2 - 0.02, bz0 = o.bounds?.[1] ?? SHEET.d / 2 - 0.02;
  const y = o.y ?? SHEET.y;
  const dir = (x, z) => { const B = field(x, z, ch, y); const m = Math.hypot(B[0], B[2]) || 1; return [B[0] / m, B[2] / m]; };
  const polys = [];
  for (const N of ch.filter((c) => c.q > 0)) {
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * PI * 2 + (o.phase ?? 0);
      let x = N.x + Math.cos(a) * start, z = N.z + Math.sin(a) * start;
      const pts = [[x, z]];
      for (let s = 0; s < maxSteps; s++) {
        const d1 = dir(x, z);
        const d2 = dir(x + d1[0] * step * 0.5, z + d1[1] * step * 0.5);
        x += d2[0] * step; z += d2[1] * step;
        if (Math.abs(x) > bx0 || Math.abs(z) > bz0) break;
        pts.push([x, z]);
        if (ch.some((c) => c.q < 0 && Math.hypot(x - c.x, z - c.z) < stop)) break;
        if (ch.some((c) => c.q > 0 && c !== N && Math.hypot(x - c.x, z - c.z) < stop)) break;
      }
      // keep every 3rd point (≈ 12 mm), plus the last
      const thin = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1);
      if (thin.length > 4) polys.push(thin);
    }
  }
  return polys;
}

// ---------------------------------------------------------------- the plan
/**
 * createPlan(cfg) -> plan
 * cfg = { seed, count, magY, magnets: [track...], taps: [{ t, amp }], snap: { t, ripple, dur, reach },
 *         sprinkle: { pre, t0, t1, fall, drop }, clear: [[t0, t1, t2, t3, level]...], align: {...}, events: [...] }
 */
export function createPlan(cfg) {
  const R = rng(cfg.seed ?? 140);
  const W = SHEET.w - 0.03, D = SHEET.d - 0.03;
  // jittered grid with the requested count and the sheet's aspect
  const cols = Math.round(Math.sqrt((cfg.count * W) / D)), rows = Math.ceil(cfg.count / cols);
  const N = cols * rows;
  const x0 = new Float32Array(N), z0 = new Float32Array(N), ang0 = new Float32Array(N), len = new Float32Array(N);
  const tl = new Float32Array(N), spin = new Float32Array(N), lag = new Float32Array(N), ph = new Float32Array(N), hopK = new Float32Array(N);
  const delay = new Float32Array(N);
  const S = cfg.sprinkle, SN = cfg.snap, AL = cfg.align;
  const magY = cfg.magY;
  const snapCh = chargesOf(cfg.magnets.map((m) => sampleTrack(m, SN.t)), magY);
  let i = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const x = -W / 2 + ((c + 0.5 + (R.next() - 0.5) * 0.92) / cols) * W;
    const z = -D / 2 + ((r + 0.5 + (R.next() - 0.5) * 0.92) / rows) * D;
    x0[i] = x; z0[i] = z;
    ang0[i] = R.next() * PI;
    const lr = R.next();
    len[i] = AL.len[0] + (AL.len[1] - AL.len[0]) * lr * lr;
    // landing: a share is already down at t = 0, the rest rain in as a sweep from left to right
    const pre = R.next() < S.pre;
    const sweep = clamp((x + W / 2) / W);
    tl[i] = pre ? -5 : S.t0 + (S.t1 - S.t0) * clamp(0.72 * sweep + 0.28 * R.next());
    spin[i] = (R.next() - 0.5) * 9;
    lag[i] = AL.lag[0] + (AL.lag[1] - AL.lag[0]) * R.next();
    ph[i] = R.next();
    { const hr = R.next(); hopK[i] = hr < 0.35 ? 0.7 + 3 * hr : 0; }   // a third of the rods visibly bounce on a tap
    // snap ripple: rods near a pole turn first
    let dmin = 9;
    for (const q of snapCh) dmin = Math.min(dmin, Math.hypot(x - q.x, z - q.z));
    delay[i] = SN.ripple * smooth(0.02, SN.reach, dmin) + 0.06 * R.next();
  }

  const magnetsAt = (t) => cfg.magnets.map((m) => sampleTrack(m, t));
  const chargesAt = (t) => chargesOf(magnetsAt(t), magY);
  const clearAt = (t) => {
    let v = 0;
    for (const [a, b, c, d, lv] of cfg.clear) v = Math.max(v, lv * smooth(a, b, t) * (1 - smooth(c, d, t)));
    return v;
  };
  const tapHop = (t, p) => {
    let h = 0;
    for (const tp of cfg.taps) {
      const u = (t - tp.t - p * 0.05) / 0.17;
      if (u > 0 && u < 1) h += tp.amp * 4 * u * (1 - u);
    }
    return h;
  };
  const alignAt = (k, t) => {
    const u = (t - SN.t - delay[k]) / SN.dur;
    if (u <= 0) return 0;
    return u >= 1 ? 1 : ease.outBack(u);
  };

  /**
   * rodsAt(t, out) — fills out.{x, y, z, yaw, el, s} (Float32Array(N) each; s = rod length, 0 = hidden).
   * Cost: N × (charges) closed-form field evaluations. Pure function of t.
   */
  function rodsAt(t, out) {
    const lnB0 = Math.log(AL.b0), lnB1 = Math.log(AL.b1);
    let lastT = NaN, ch = null;
    const chCache = new Map();
    for (let k = 0; k < N; k++) {
      const f = (t - tl[k]) / S.fall;
      if (f < 0) { out.s[k] = 0; out.x[k] = x0[k]; out.y[k] = -1; out.z[k] = z0[k]; out.yaw[k] = 0; out.el[k] = 0; continue; }
      const L = len[k];
      let yaw = ang0[k], el = 0, dx = 0, dz = 0, y = SHEET.y + ROD.h / 2 + 0.0004;
      if (f < 1) {
        // falling: from `drop` above the paper, gravity-like, spinning down to its resting angle
        y += S.drop * (1 - f * f);
        yaw += spin[k] * (1 - f);
        el = 0.6 * (1 - f) * Math.sin(spin[k] * 3);
      } else {
        const a = alignAt(k, t);
        if (a > 0) {
          // the field this rod sees (with its lag), memoised per distinct time inside this call only
          const tt = Math.round((t - lag[k]) * 600) / 600;
          if (tt !== lastT) { ch = chCache.get(tt); if (!ch) { ch = chargesAt(tt); chCache.set(tt, ch); } lastT = tt; }
          const B = field(x0[k], z0[k], ch);
          const bh = Math.hypot(B[0], B[2]), bm = Math.hypot(bh, B[1]);
          const w = AL.wMin + (1 - AL.wMin) * smooth(lnB0, lnB1, Math.log(bm + 1e-9));
          const kk = a * w;
          // doubled-angle blend: rods are axial (θ ≡ θ + π)
          const tT = Math.atan2(B[2], B[0]);
          const vx = (1 - kk) * Math.cos(2 * ang0[k]) + kk * Math.cos(2 * tT);
          const vy = (1 - kk) * Math.sin(2 * ang0[k]) + kk * Math.sin(2 * tT);
          yaw = 0.5 * Math.atan2(vy, vx);
          const ac = Math.min(1, a) * w;
          el = Math.min(AL.elMax, Math.atan2(Math.abs(B[1]), bh) * AL.elK) * ac;
          // clumping: a few mm toward the nearest pole
          let best = 9, px = 0, pz = 0;
          for (const q of ch) { const d = Math.hypot(x0[k] - q.x, z0[k] - q.z); if (d < best) { best = d; px = q.x; pz = q.z; } }
          if (best < 1) {
            const m = AL.drift * ac * Math.exp(-best / AL.driftReach) * Math.min(1, best / 0.03);
            dx = ((px - x0[k]) / (best + 1e-9)) * m; dz = ((pz - z0[k]) / (best + 1e-9)) * m;
          }
          // facing poles of two different magnets (art-directed emphasis, not part of the field model):
          //   like poles   -> rods are pushed out of a band on the bisector between them (the "wall");
          //   unlike poles -> rods in the gap are drawn a little toward the axis (a denser "bridge").
          if (AL.wall) {
            for (let p = 0; p < ch.length; p++) for (let q2 = p + 1; q2 < ch.length; q2++) {
              const A = ch[p], Bq = ch[q2];
              if (A.m === Bq.m) continue;
              const ex = Bq.x - A.x, ez = Bq.z - A.z, dd = Math.hypot(ex, ez);
              const pair = 1 - smooth(AL.wall.pair[0], AL.wall.pair[1], dd);
              if (pair <= 0) continue;
              const ux = ex / dd, uz = ez / dd, mx = (A.x + Bq.x) / 2, mz = (A.z + Bq.z) / 2;
              const sx = (x0[k] - mx) * ux + (z0[k] - mz) * uz;           // along the pole-to-pole axis
              const v = -(x0[k] - mx) * uz + (z0[k] - mz) * ux;           // across it
              if (A.q === Bq.q) {
                const hw = AL.wall.half * (0.8 + 0.4 * ph[k]);            // ragged edges
                if (Math.abs(sx) < hw / 0.55) {
                  const push = (Math.sign(sx) || 1) * Math.max(0, hw - Math.abs(sx) * 0.55) * pair * Math.exp(-((v / AL.wall.reach) ** 2)) * ac;
                  dx += ux * push; dz += uz * push;
                }
              } else if (AL.bridge) {
                const G = AL.bridge;
                const along = 1 - smooth(dd * 0.5 - 0.03, dd * 0.5 + 0.03, Math.abs(sx));
                const pull = -v * G.pull * (1 - smooth(G.band[0], G.band[1], Math.abs(v))) * along * pair * ac;
                dx += -uz * pull; dz += ux * pull;
              }
            }
          }
          y += (L / 2) * Math.sin(el);
        }
        // taps: a hop and a little twist
        const hop = tapHop(t, ph[k]) * hopK[k];
        if (hop > 0) y += hop;   // (every rod hopping cost ~0.55 MB per tap in the MP4: only a third hop, no twist)
      }
      out.x[k] = x0[k] + dx; out.y[k] = y; out.z[k] = z0[k] + dz; out.yaw[k] = yaw; out.el[k] = el; out.s[k] = L;
    }
    return out;
  }
  const newBuffers = () => ({ x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), yaw: new Float32Array(N), el: new Float32Array(N), s: new Float32Array(N) });

  return {
    N, cols, rows, magY, cfg,
    magnetsAt, chargesAt, clearAt, alignAt, rodsAt, newBuffers,
    home: { x0, z0, ang0, len, tl },
    events: (cfg.events ?? []).slice().sort((a, b) => a.t - b.t),
  };
}

/** fingerprint(plan) -> short hex over event times and rod state at a few times (compare Node and the page) */
export function fingerprint(plan, times = [0.5, 4, 6.4, 8, 10.5, 13.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  const o = plan.newBuffers();
  for (const t of times) {
    plan.rodsAt(t, o);
    for (let k = 0; k < plan.N; k += 97) { mix(o.x[k]); mix(o.z[k]); mix(Math.cos(2 * o.yaw[k])); }
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
