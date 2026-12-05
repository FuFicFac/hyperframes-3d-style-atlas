// styles/aurora/curtain.js — the aurora planner. Pure, Node-safe (no THREE, no window, no DOM); imported by style.js
// (picture) and by the demo's scene.config.js (camera keys, sound cues). Everything is seeded and precomputed once;
// the picture reads the plan at any t.
//
//   planCurtains(list, { segU, seed })  -> curtains: ribbons along seeded sky curves (arc-length sampled), each with its
//        bottom altitude / height along the curve, four travelling folds and an ignition window. The vertex shader adds
//        the folds (sum of sines of arc length and t); the fragment shader adds the rays and the colour by height.
//   planParticles(cfg)                  -> the diagram's particle stream: every particle has a launch time and ONE
//        precomputed polyline (sun -> stream -> either deflected past Earth, or swirled round Earth onto a dipole field
//        line and down it to the pole). positionAt(plan, i, t) is a lookup: s = (t - launch) * speed.
//   fieldLines({ R, L, azimuths, n })   -> dipole field lines r = L R sin^2(theta), foot to foot, for drawing.
//   footColatitude(L)                   -> where a field line of shell L meets the surface (sin^2 theta = 1 / L).
//   fingerprint(...)                    -> short hash of the plans (integer-rounded) for NOTES.
import { hash01, clamp } from "../../kit/time.js";

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- curves
/** Catmull-Rom through control points [[x, z], ...], densely sampled, then resampled evenly by arc length. */
function sampleCurve(ctrl, n) {
  const dense = [];
  const P = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  const per = 64;
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(ctrl[ctrl.length - 1]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = cum[cum.length - 1];
  const out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * total;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j];
    const u = seg > 1e-9 ? (s - cum[j]) / seg : 0;
    out.push([dense[j][0] + (dense[j + 1][0] - dense[j][0]) * u, dense[j][1] + (dense[j + 1][1] - dense[j][1]) * u, s]);
  }
  return { pts: out, length: total };
}

/** spiral control points round (cx, cz): r = r0 + dr * turn fraction, starting at angle a0 */
export function spiralCtrl(cx, cz, r0, r1, a0, turns, n = 14) {
  const c = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + u * turns * TAU, r = r0 + (r1 - r0) * u;
    c.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
  }
  return c;
}

/**
 * planCurtains(list, { segU, seed }) -> [{ id, x, z, nx, nz, s, y0, h, length, folds: [[amp, k, w, phase] x4], ignite, pre, lean }]
 * list item: { id, ctrl: [[x, z], ...], alt, height, ignite: { t0, dur, dir }, pre (level before ignition), fold (amp scale),
 *              lambda: [min, max] fold wavelengths (m), speed (fold phase speed m/s) }
 */
export function planCurtains(list, { segU = 360, seed = 128 } = {}) {
  return list.map((c, ci) => {
    const { pts, length } = sampleCurve(c.ctrl, segU);
    const h = (k) => hash01(seed, ci + 1, k);
    const n = pts.length;
    const x = new Array(n), z = new Array(n), nx = new Array(n), nz = new Array(n), s = new Array(n), y0 = new Array(n), H = new Array(n);
    const ph1 = h(1) * TAU, ph2 = h(2) * TAU, ph3 = h(3) * TAU;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1;
      x[i] = pts[i][0]; z[i] = pts[i][1]; s[i] = pts[i][2];
      nx[i] = -dz / dl; nz[i] = dx / dl;
      const u = s[i] / length;
      // bottom altitude dips and rises gently; the height swells in two or three lobes along the curtain
      y0[i] = c.alt * (1 + 0.07 * Math.sin(u * TAU * 1.3 + ph1));
      H[i] = c.height * (0.72 + 0.2 * Math.sin(u * TAU * 2.1 + ph2) + 0.08 * Math.sin(u * TAU * 5.3 + ph3));
    }
    const [lmin, lmax] = c.lambda ?? [90, 420];
    const folds = [0, 1, 2, 3].map((k) => {
      const lam = lmin + (lmax - lmin) * h(10 + k);
      const kk = TAU / lam;
      const dir = h(20 + k) < 0.5 ? -1 : 1;
      const v = (c.speed ?? 22) * (0.55 + 0.9 * h(30 + k));
      const amp = (c.fold ?? 1) * lam * (0.05 + 0.05 * h(40 + k));
      return [amp, kk, dir * v * kk, h(50 + k) * TAU];
    });
    return { id: c.id, x, z, nx, nz, s, y0, h: H, length, folds, ignite: c.ignite, pre: c.pre ?? 0, lean: c.lean ?? 0.12, n };
  });
}

/** ignition level of a curtain at t (0..1, eased) and the sweep front along it (0..1.35) */
export function igniteAt(c, t) {
  const g = c.ignite;
  if (!g) return { level: c.pre, sweep: 2 };
  const u = clamp((t - g.t0) / g.dur);
  const e = 1 - (1 - u) * (1 - u) * (1 - u);   // fast rise (the sky catches quickly), soft landing
  return { level: c.pre + (1 - c.pre) * e, sweep: c.pre > 0 ? 2 : -0.05 + 1.45 * clamp((t - g.t0) / (g.dur * 0.8)) };
}

// ---------------------------------------------------------------- dipole field
/** colatitude (rad from the north pole) where shell L meets the surface */
export const footColatitude = (L) => Math.asin(Math.sqrt(1 / L));

/** point on the field line of shell L at azimuth phi, colatitude th (Earth centred, axis +y) */
export function dipolePoint(R, L, phi, th) {
  const r = L * R * Math.sin(th) * Math.sin(th);
  return [r * Math.sin(th) * Math.cos(phi), r * Math.cos(th), r * Math.sin(th) * Math.sin(phi)];
}

/** fieldLines({ R, L: [..], azimuths, n, phase }) -> [{ L, phi, pts: [[x,y,z], ...] }] south foot -> north foot */
export function fieldLines({ R, L, azimuths = 12, n = 56, phase = 0 }) {
  const out = [];
  for (const l of L) {
    const thf = footColatitude(l);
    for (let k = 0; k < azimuths; k++) {
      const phi = phase + (k / azimuths) * TAU;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const th = Math.PI - thf - (i / n) * (Math.PI - 2 * thf);
        pts.push(dipolePoint(R * 1.004, l, phi, th));
      }
      out.push({ L: l, phi, pts });
    }
  }
  return out;
}

// ---------------------------------------------------------------- particles
const bez2 = (a, b, c, u) => a.map((_, k) => (1 - u) * (1 - u) * a[k] + 2 * (1 - u) * u * b[k] + u * u * c[k]);

/**
 * planParticles(cfg) -> { N, t0[], len[], off[], fieldS[], funnel[], hemi[], pts (flat xyz), cum (flat), speed }
 * cfg: { N, tA, tB, seed, R, L, sun: [x, y, z], sunR, Qx, beamSun, beamQ, speed, funnelFrom, funnelFrac, phiSpread, northFrac }
 */
export function planParticles(cfg) {
  const { N, tA, tB, seed, R, L, sun, sunR, Qx, beamSun, beamQ, speed, funnelFrom, funnelFrac, phiSpread, northFrac } = cfg;
  const t0 = [], len = [], off = [], fieldS = [], funnel = [], hemi = [];
  const pts = [], cum = [];
  const thf = footColatitude(L);
  for (let i = 0; i < N; i++) {
    const h = (k) => hash01(seed, i, k);
    const ti = tA + ((tB - tA) * i) / N + (h(9) - 0.5) * ((tB - tA) / N);
    const a = h(1) * TAU, rad = Math.sqrt(h(2));
    const ly = rad * Math.sin(a), lz = rad * Math.cos(a);
    // start on the sun's limb facing Earth, end of the straight run at x = Qx
    const sy = sun[1] + ly * beamSun, sz = sun[2] + lz * beamSun;
    const sx = sun[0] + Math.sqrt(Math.max(0, sunR * sunR - (sy - sun[1]) ** 2 - (sz - sun[2]) ** 2)) - 1;
    const Q = [Qx, ly * beamQ, lz * beamQ];
    const P = [];
    for (let k = 0; k <= 10; k++) { const u = k / 10; P.push([sx + (Q[0] - sx) * u, sy + (Q[1] - sy) * u, sz + (Q[2] - sz) * u]); }
    const isF = ti >= funnelFrom && h(3) < funnelFrac;
    let fs = Infinity, hm = 0;
    if (!isF) {
      // deflected: bends round the (invisible) magnetosphere and streams away behind Earth
      const d = rad > 0.08 ? [ly / rad, lz / rad] : [Math.sin(a), Math.cos(a)];
      const C = [-6, d[0] * 30 + ly * 6, d[1] * 30 + lz * 6];
      const D = [95, d[0] * 62, d[1] * 62];
      for (let k = 1; k <= 24; k++) P.push(bez2(Q, C, D, k / 24));
    } else {
      // funnelled: swirl round Earth (cylindrical blend) to the equator of shell L at azimuth phi, then down the field line
      const phi = Math.PI + (2 * h(4) - 1) * phiSpread;
      hm = h(5) < northFrac ? 1 : -1;
      const rQ = Math.hypot(Q[0], Q[2]), aQ = Math.atan2(Q[2], Q[0]);
      let dA = phi - aQ;
      while (dA > Math.PI) dA -= TAU;
      while (dA < -Math.PI) dA += TAU;
      const rE = L * R;
      for (let k = 1; k <= 28; k++) {
        const u = k / 28, e = u * u * (3 - 2 * u);
        const r = rQ + (rE - rQ) * e + Math.sin(Math.PI * u) * 6;
        const an = aQ + dA * u;
        P.push([r * Math.cos(an), Q[1] * (1 - e), r * Math.sin(an)]);
      }
      const nf = 28;
      for (let k = 1; k <= nf; k++) {
        const u = k / nf;
        const th = hm > 0 ? Math.PI / 2 - u * (Math.PI / 2 - thf) : Math.PI / 2 + u * (Math.PI / 2 - thf);
        P.push(dipolePoint(R * 1.01, L, phi, th));
      }
      fs = -1; // marker: computed below as the arc length at the field-line start
    }
    let acc = 0;
    off.push(pts.length / 3);
    for (let k = 0; k < P.length; k++) {
      if (k > 0) acc += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
      if (isF && k === 11 + 28) fs = acc;
      pts.push(P[k][0], P[k][1], P[k][2]);
      cum.push(acc);
    }
    t0.push(ti); len.push(acc); fieldS.push(fs); funnel.push(isF ? 1 : 0); hemi.push(hm);
  }
  off.push(pts.length / 3);
  return { N, t0, len, off, fieldS, funnel, hemi, pts, cum, speed };
}

/**
 * positionAt(plan, i, t, out) -> null (not in flight) or { x, y, z, a (alpha), g (0 yellow .. 1 green) }
 * out (optional) is reused. Pure: depends only on (plan, i, t).
 */
export function positionAt(plan, i, t, out = {}) {
  const s = (t - plan.t0[i]) * plan.speed;
  const L = plan.len[i];
  if (s < 0 || s > L) return null;
  const a0 = plan.off[i], a1 = plan.off[i + 1] - 1;
  let lo = a0, hi = a1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (plan.cum[m] <= s) lo = m; else hi = m; }
  const seg = plan.cum[hi] - plan.cum[lo];
  const u = seg > 1e-9 ? (s - plan.cum[lo]) / seg : 0;
  const P = plan.pts;
  out.x = P[lo * 3] + (P[hi * 3] - P[lo * 3]) * u;
  out.y = P[lo * 3 + 1] + (P[hi * 3 + 1] - P[lo * 3 + 1]) * u;
  out.z = P[lo * 3 + 2] + (P[hi * 3 + 2] - P[lo * 3 + 2]) * u;
  const fs = plan.fieldS[i];
  out.g = plan.funnel[i] ? clamp((s - fs) / Math.max(1, 0.45 * (L - fs))) : 0;
  // fade in off the sun, fade out at the end (absorbed at the pole / gone behind Earth)
  out.a = clamp(s / 6) * clamp((L - s) / (plan.funnel[i] ? 4 : 30));
  return out;
}

/** short fingerprint of integer-rounded plan data (same in Node and Chrome unless the plan itself changed) */
export function fingerprint(curtains, particles) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v & 0xffff; h = Math.imul(h, 16777619) >>> 0; };
  for (const c of curtains) { mix(c.n); mix(Math.round(c.length)); for (let i = 0; i < c.n; i += 30) { mix(Math.round(c.x[i])); mix(Math.round(c.z[i])); } }
  if (particles) { let f = 0; for (let i = 0; i < particles.N; i++) f += particles.funnel[i]; mix(f); mix(particles.N); }
  return h.toString(16).padStart(8, "0");
}
