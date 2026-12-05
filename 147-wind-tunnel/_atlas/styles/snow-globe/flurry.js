// styles/snow-globe/flurry.js — the snow-globe planner. Plain data in, plain data out: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound), so both read ONE plan.
//
// Globe-local frame: origin at the centre of the base's underside, y up, metres (toy scale is free: the dome has R = 1).
//
// The mechanic ("analytical"): every flake is planned BACKWARDS from where it will rest. The seeded RNG (integer
// mulberry32, identical in Node and Chrome) picks for each flake: its resting surface (ground / a roof / a pine), its
// resting point on that surface, its settle time T after the shake, and where it sits in the white-out cloud. Its path
// after the shake is then a closed form that is guaranteed to end exactly at that point at that time:
//   angle   θ(τ) = θL − ω·τs·(e^(−τ/τs) − e^(−T/τs))           (a swirl whose spin decays exponentially; θ(T) = θL)
//   radius  r(τ) = rL + (r0 − rL)·(1 − inOutSine(τ/T))
//   height  y(τ) = yL + (y0 − yL)·(1 − τ/T) + w·[τs(1 − e^(−τ/τs)) − (τ/T)·τs(1 − e^(−T/τs))]
//            (a steady terminal fall plus a decaying up-draft bump that is zero at both ends, so y > yL until τ = T)
//   flutter (a, φ) small sideways sway that fades out over the last 0.6 s
// Settle times / surfaces come from integers + the RNG only, so the sound (Node) and the snow caps (Chrome) agree to
// the bit; positions use exp/sin/cos (last-bit differences between engines are invisible).
import { rng, clamp, smoothstep, ease, TAU } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ geometry
export const GLOBE = {
  baseH: 0.42,          // walnut base height (the glass sits in its top)
  C: [0, 1.04, 0],      // dome centre
  R: 1.0,               // dome (glass) radius
  Rin: 0.93,            // flakes stay inside this radius
  groundY0: 0.55,       // snow ground level at the rim
  mound: 0.07,          // extra height at the centre
  groundR: 0.87,        // ground disc radius (meets the glass)
};

/** Snow ground height inside the dome (pure). */
export function groundY(x, z) {
  const q = (x * x + z * z) / 0.76;
  return GLOBE.groundY0 + GLOBE.mound * Math.max(0, 1 - q) * Math.max(0, 1 - q);
}

/** Max radial distance from the dome axis at height y that stays inside the flake shell. */
export function shellR(y) {
  const dy = y - GLOBE.C[1];
  const r2 = GLOBE.Rin * GLOBE.Rin - dy * dy;
  return r2 > 0 ? Math.sqrt(r2) : 0;
}

// the village (globe-local; ground height is added by the style). rot = yaw (rad). w along local x (ridge), d along z.
export const VILLAGE = {
  lighthouse: { x: -0.3, z: -0.2, h: 0.62, r0: 0.085, r1: 0.06, bands: 5 },
  houses: [
    { x: 0.1, z: 0.22, w: 0.22, d: 0.17, h: 0.15, rot: 0.25, wall: "#e2553f", roof: "#34466e", pitch: 0.62 },
    { x: 0.38, z: -0.06, w: 0.19, d: 0.16, h: 0.17, rot: -0.45, wall: "#f2c14e", roof: "#9e3a30", pitch: 0.6 },
    { x: -0.1, z: 0.5, w: 0.17, d: 0.14, h: 0.12, rot: 0.12, wall: "#5b8fd6", roof: "#7a3b2e", pitch: 0.62 },
    { x: 0.45, z: 0.36, w: 0.15, d: 0.13, h: 0.12, rot: -0.85, wall: "#f4ede0", roof: "#2f6f5e", pitch: 0.6 },
    { x: -0.46, z: 0.26, w: 0.16, d: 0.14, h: 0.13, rot: 0.75, wall: "#7fb069", roof: "#8c3b3b", pitch: 0.6 },
  ],
  pines: [
    { x: -0.58, z: -0.18, h: 0.4 }, { x: -0.06, z: -0.5, h: 0.44 }, { x: 0.24, z: -0.44, h: 0.36 },
    { x: 0.62, z: 0.08, h: 0.3 }, { x: -0.3, z: 0.6, h: 0.26 }, { x: 0.02, z: -0.12, h: 0.3 },
    { x: -0.62, z: 0.06, h: 0.3 },
  ],
};

/** Roof planes of a house in globe-local coords: [{ o, u, v, len, slope }] — point(s, k) = o + u·s·w + v·k·slopeLen. */
export function houseFrame(hs) {
  const gy = groundY(hs.x, hs.z);
  const c = Math.cos(hs.rot), s = Math.sin(hs.rot);
  const ex = [c, 0, -s], ez = [s, 0, c];              // local x, local z directions after yaw
  const top = gy + hs.h;                               // wall top (eaves)
  const ridgeH = (hs.d / 2) * hs.pitch;                // ridge rise above the eaves
  return { gy, ex, ez, top, ridgeH, ridgeY: top + ridgeH, slopeLen: Math.hypot(hs.d / 2, ridgeH) };
}
/** A point on a house roof: side ±1, a ∈ [−.5, .5] along the ridge, b ∈ [0, 1] from ridge (0) to eave (1). */
export function roofPoint(hs, side, a, b, lift = 0) {
  const F = houseFrame(hs);
  const lx = a * hs.w * 1.08, lz = side * b * (hs.d / 2) * 1.08, ly = F.ridgeY - b * F.ridgeH;
  // outward normal of that roof plane (local): (0, d/2, side·ridgeH) normalised
  const nl = Math.hypot(hs.d / 2, F.ridgeH), ny = (hs.d / 2) / nl, nz = (side * F.ridgeH) / nl;
  return [
    hs.x + F.ex[0] * lx + F.ez[0] * (lz + nz * lift),
    ly + ny * lift,
    hs.z + F.ex[2] * lx + F.ez[2] * (lz + nz * lift),
  ];
}
export const pineBase = (p) => groundY(p.x, p.z);

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createFlurry(o) -> plan. o: { n, seed, shake: { t0, t1, tips, amp }, lift: { spread, dur }, settle: { min, span, skew,
 * tMax }, swirl: { omega, tau, spread, up: [lo, hi] }, cloud: { yLo, yHi }, drift: { frac, t0, t1 }, milk: { in0, in1,
 * out0, out1 }, share: { roofs, pines }, size: [lo, hi], hero: { n, at, ghosts, span, box }, lamp: { rate, glintAt } }
 */
export function createFlurry(o) {
  const N = o.n, R = rng(o.seed);
  const SH = o.shake, ts0 = SH.t0, ts1 = SH.t1;
  const tauS = o.swirl.tau;
  const houses = VILLAGE.houses, pines = VILLAGE.pines;
  const LH = VILLAGE.lighthouse;
  // surface ids: 0 = ground, 1..H = roofs, H+1..H+P = pines
  const H = houses.length, P = pines.length, NS = 1 + H + P;
  const roofArea = houses.map((hs) => hs.w * hs.d);
  const roofSum = roofArea.reduce((a, b) => a + b, 0);
  const pineArea = pines.map((p) => p.h * p.h);
  const pineSum = pineArea.reduce((a, b) => a + b, 0);

  const surf = new Int16Array(N), T = new Float64Array(N);
  const L = new Float64Array(N * 3), thL = new Float64Array(N), rL = new Float64Array(N);
  const y0 = new Float64Array(N), r0 = new Float64Array(N), om = new Float64Array(N), w = new Float64Array(N);
  const fa = new Float64Array(N), fp = new Float64Array(N), fq = new Float64Array(N);
  const size = new Float32Array(N), tone = new Float32Array(N);
  const liftAt = new Float64Array(N), drift = new Uint8Array(N), tPre = new Float64Array(N);

  const insideFoot = (x, z, pad) => {
    for (const hs of houses) {
      const c = Math.cos(hs.rot), s = Math.sin(hs.rot);
      const dx = x - hs.x, dz = z - hs.z;
      const lx = c * dx - s * dz, lz = s * dx + c * dz;
      if (Math.abs(lx) < hs.w / 2 + pad && Math.abs(lz) < hs.d / 2 + pad) return true;
    }
    if (Math.hypot(x - LH.x, z - LH.z) < LH.r0 + pad) return true;
    return false;
  };

  for (let i = 0; i < N; i++) {
    const r = R.fork(i + 1);
    // ---- resting surface + point (integers and RNG only)
    const pick = r.next();
    let sid = 0;
    if (pick < o.share.roofs) {
      let u = r.next() * roofSum, k = 0;
      while (k < H - 1 && u > roofArea[k]) { u -= roofArea[k]; k++; }
      sid = 1 + k;
    } else if (pick < o.share.roofs + o.share.pines) {
      let u = r.next() * pineSum, k = 0;
      while (k < P - 1 && u > pineArea[k]) { u -= pineArea[k]; k++; }
      sid = 1 + H + k;
    }
    surf[i] = sid;
    let lx, ly, lz;
    if (sid === 0) {
      let x = 0, z = 0;
      for (let a = 0; a < 40; a++) {
        const rr = 0.8 * Math.sqrt(r.next()), aa = r.next() * TAU;
        x = rr * Math.cos(aa); z = rr * Math.sin(aa);
        if (!insideFoot(x, z, 0.012)) break;
      }
      lx = x; lz = z; ly = groundY(x, z) + 0.004;
    } else if (sid <= H) {
      const hs = houses[sid - 1];
      const side = r.next() < 0.5 ? -1 : 1;
      const p = roofPoint(hs, side, r.range(-0.48, 0.48), r.range(0.05, 0.98), 0.006);
      lx = p[0]; ly = p[1]; lz = p[2];
    } else {
      const pn = pines[sid - 1 - H];
      const k = r.next(); // height fraction on the cone (upper tiers)
      const hh = 0.35 + 0.55 * k, rad = pn.h * 0.34 * (1 - hh) + 0.01, aa = r.next() * TAU;
      lx = pn.x + rad * Math.cos(aa); lz = pn.z + rad * Math.sin(aa); ly = pineBase(pn) + pn.h * hh + 0.006;
    }
    L[i * 3] = lx; L[i * 3 + 1] = ly; L[i * 3 + 2] = lz;
    thL[i] = Math.atan2(lz, lx); rL[i] = Math.hypot(lx, lz);
    // ---- settle time after the shake (skewed early; a tail lands in the last beat)
    const u = r.next();
    T[i] = Math.min(o.settle.min + o.settle.span * Math.pow(u, o.settle.skew), o.settle.tMax - ts1);
    // ---- cloud position at the end of the shake (white-out)
    const yy = r.range(o.cloud.yLo, o.cloud.yHi);
    y0[i] = yy;
    r0[i] = shellR(yy) * 0.97 * Math.sqrt(r.next());
    om[i] = o.swirl.omega * (1 + o.swirl.spread * (r.next() * 2 - 1));
    w[i] = r.range(o.swirl.up[0], o.swirl.up[1]);
    fa[i] = r.range(0.006, 0.02); fp[i] = r.next() * TAU; fq[i] = r.range(1.6, 3.2);
    size[i] = r.range(o.size[0], o.size[1]);
    tone[i] = r.next();
    liftAt[i] = ts0 + 0.05 + o.lift.spread * r.next();
    // a few flakes are still drifting down at t = 0 (the tail of the previous shake)
    drift[i] = r.next() < o.drift.frac ? 1 : 0;
    tPre[i] = r.range(o.drift.t0, o.drift.t1);
  }

  // ---- closed-form path after the shake (τ = t − ts1 ≥ 0), with the swirl extended back linearly before it
  const out3 = [0, 0, 0];
  function path(i, tau, out = out3) {
    const Ti = T[i];
    let th, rr, yy, fl;
    if (tau >= Ti) {
      out[0] = L[i * 3]; out[1] = L[i * 3 + 1]; out[2] = L[i * 3 + 2];
      return out;
    }
    if (tau < 0) {
      th = thL[i] - om[i] * tauS * (1 - Math.exp(-Ti / tauS)) + om[i] * tau;
      rr = r0[i]; yy = y0[i]; fl = 1;
    } else {
      const eT = Math.exp(-Ti / tauS), e = Math.exp(-tau / tauS), k = tau / Ti;
      th = thL[i] - om[i] * tauS * (e - eT);
      rr = rL[i] + (r0[i] - rL[i]) * (1 - ease.inOutSine(k));
      yy = L[i * 3 + 1] + (y0[i] - L[i * 3 + 1]) * (1 - k) + w[i] * (tauS * (1 - e) - k * tauS * (1 - eT));
      fl = clamp((Ti - tau) / 0.6);
    }
    // keep inside the glass
    yy = Math.min(yy, GLOBE.C[1] + GLOBE.Rin * 0.97);
    const lim = shellR(yy) * 0.98;
    if (rr > lim) rr = lim;
    const ph = fp[i] + fq[i] * tau;
    let x = rr * Math.cos(th) + fa[i] * fl * Math.sin(ph);
    let z = rr * Math.sin(th) + fa[i] * fl * Math.cos(ph * 0.83 + 1.3);
    const g = groundY(x, z) + 0.004;
    if (yy < g && tau < Ti) yy = g;
    out[0] = x; out[1] = yy; out[2] = z;
    return out;
  }

  /** Tip angle of the globe about its base edge (rad, + = toward −x): two hard tips. */
  function tipAt(t) {
    if (t <= ts0 || t >= ts1) return 0;
    const u = (t - ts0) / (ts1 - ts0);
    const env = Math.sin(Math.PI * u);
    return SH.amp * Math.pow(env, 0.6) * Math.sin(TAU * SH.tips * u);
  }
  const milkAt = (t) => smoothstep(o.milk.in0, o.milk.in1, t) * (1 - smoothstep(o.milk.out0, o.milk.out1, t));

  /** Position of flake i at time t (globe-local). */
  const tmpA = [0, 0, 0], tmpB = [0, 0, 0];
  function flakeAt(i, t, out = out3) {
    // pre-shake position: settled, or (drifters) the last seconds of a previous identical fall
    const preAt = (tt, o3) => {
      if (drift[i]) return path(i, T[i] + Math.min(0, tt - tPre[i]), o3);
      o3[0] = L[i * 3]; o3[1] = L[i * 3 + 1]; o3[2] = L[i * 3 + 2];
      return o3;
    };
    if (t < liftAt[i]) return preAt(t, out);
    const tau = t - ts1;
    if (tau >= 0) return path(i, tau, out);
    // lift: blend from where it was when the shake reached it into the whirling cloud
    const a = preAt(liftAt[i], tmpA), b = path(i, tau, tmpB);
    const k = ease.inOutCubic(clamp((t - liftAt[i]) / o.lift.dur));
    // the water sloshes against the tipping glass: the cloud lags the tip
    const slosh = -0.32 * tipAt(t - 0.12);
    out[0] = a[0] + (b[0] + slosh * (b[1] - 0.5) - a[0]) * k;
    out[1] = a[1] + (b[1] - a[1]) * k;
    out[2] = a[2] + (b[2] - a[2]) * k;
    return out;
  }

  /** Opacity of flake i at t: settled flakes melt into the cap they build (fade 0.45 s after landing). */
  function alphaAt(i, t) {
    const preA = (tt) => {
      if (drift[i]) return tt < tPre[i] ? 1 : 1 - smoothstep(0, 0.45, tt - tPre[i]);
      return 0;
    };
    if (t < liftAt[i]) return preA(t);
    const land = ts1 + T[i];
    if (t >= land) return 1 - smoothstep(0, 0.45, t - land);
    if (t < ts1) return Math.max(preA(liftAt[i]), clamp((t - liftAt[i]) / (o.lift.dur * 0.6)));
    return 1;
  }

  // ---- settled fraction per surface (integer data: sorted landing times)
  const landTimes = Array.from({ length: NS }, () => []);
  for (let i = 0; i < N; i++) landTimes[surf[i]].push(ts1 + T[i]);
  landTimes.forEach((a) => a.sort((p, q) => p - q));
  const countLE = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; } return lo; };
  /** Snow-cap fill 0..1 of surface s at t: full before the shake, blown off by it, rebuilt by every landing. */
  function capAt(s, t) {
    const a = landTimes[s];
    const pre = 1 - smoothstep(ts0 + 0.1, ts0 + 0.75, t);
    if (!a.length) return pre;
    // linear within each landing gap so the cap grows smoothly
    const c = countLE(a, t);
    let f = c / a.length;
    if (c < a.length && c > 0) f += (1 / a.length) * clamp((t - a[c - 1]) / Math.max(1e-6, a[c] - a[c - 1]));
    return Math.max(pre, f);
  }
  const airborneAt = (t) => { let n = 0; for (let i = 0; i < N; i++) if (t >= liftAt[i] && t < ts1 + T[i]) n++; else if (t < liftAt[i] && drift[i] && t < tPre[i]) n++; return n; };

  // ---- hero flakes for the macro beat: airborne through the beat, near the macro focus box
  const hero = [];
  if (o.hero?.n) {
    const HB = o.hero.box, at = o.hero.at;
    const cand = [];
    for (let i = 0; i < N; i++) {
      if (ts1 + T[i] < o.hero.until) continue;
      const p = path(i, at - ts1, [0, 0, 0]);
      if (p[0] < HB[0][0] || p[0] > HB[1][0] || p[1] < HB[0][1] || p[1] > HB[1][1] || p[2] < HB[0][2] || p[2] > HB[1][2]) continue;
      if (o.hero.accept && !o.hero.accept((tt) => path(i, tt - ts1, [0, 0, 0]))) continue;
      cand.push(i);
    }
    // spread the picks: take every k-th candidate in index order (deterministic)
    const step = Math.max(1, Math.floor(cand.length / o.hero.n));
    for (let k = 0; k < cand.length && hero.length < o.hero.n; k += step) hero.push(cand[k]);
  }

  // ---- lighthouse lamp: a turning lens; it glints toward the viewer's bearing once per turn
  const lampAngle = (t) => o.lamp.phase + o.lamp.rate * t;

  // ---- events for sound (all from the RNG plan / fixed numbers)
  const events = [];
  const tipPeaks = [];
  for (let k = 0; k < 2 * SH.tips; k++) tipPeaks.push(ts0 + ((k + 0.5) / (2 * SH.tips)) * (ts1 - ts0));
  events.push({ kind: "lift", t: ts0, dur: ts1 - ts0 });
  tipPeaks.forEach((t, k) => events.push({ kind: "tip", t: t - 0.05, k }));
  events.push({ kind: "whiteout", t: o.milk.in0, dur: o.milk.in1 - o.milk.in0 + 0.4 });
  events.push({ kind: "clear", t: o.milk.out0, dur: o.milk.out1 - o.milk.out0 });
  // landings: a soft pluck for every k-th flake in landing order (a music-box drizzle that thins out)
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => T[a] - T[b] || a - b);
  const every = o.sound?.every ?? 60;
  for (let j = 0; j < N; j += every) {
    const i = order[j];
    events.push({ kind: "land", t: Math.round((ts1 + T[i]) * 1000) / 1000, j: j / every, roof: surf[i] >= 1 && surf[i] <= H ? 1 : 0 });
  }
  const lastI = order[N - 1];
  events.push({ kind: "last", t: Math.round((ts1 + T[lastI]) * 1000) / 1000 });
  // drifting flakes landing before the shake (beat 1)
  for (let i = 0; i < N; i++) if (drift[i] && tPre[i] < ts0 && (i % 7 === 0)) events.push({ kind: "preland", t: Math.round(tPre[i] * 1000) / 1000 });
  for (const g of o.lamp.glints) events.push({ kind: "glint", t: g });
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));

  const plan = {
    N, NS, H, P, ts0, ts1, surf, T, L, size, tone, drift, tPre, liftAt, hero,
    path, flakeAt, alphaAt, tipAt, milkAt, capAt, airborneAt, lampAngle, landTimes, events, opts: o,
  };
  return plan;
}

/** Short fingerprint of the plan's decisions (integer/RNG data only) — compared in Node and in the page. */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h = Math.imul(h ^ (v >>> 0), 16777619) >>> 0; };
  for (let i = 0; i < plan.N; i++) { mix(plan.surf[i]); mix(Math.round(plan.T[i] * 1e4)); }
  for (const e of plan.events) mix(Math.round(e.t * 1000));
  return `${plan.N}-${h.toString(16).padStart(8, "0")}`;
}
