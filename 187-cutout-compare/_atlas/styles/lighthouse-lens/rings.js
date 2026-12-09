// styles/lighthouse-lens/rings.js — the Fresnel lens planner (pure, Node-safe: no THREE, no window, no DOM).
//
// A flash lens of four flat "bullseye" panels round one small lamp. Each panel is a Fresnel lens: a flat back facing
// the lamp at the focal distance f, and a front cut into a central bullseye plus concentric prism rings. For every
// point on the front, the facet angle is the closed form that sends a ray from the focal point out parallel to the
// panel axis (Snell at the flat back, then at the facet):
//     sin(beta) = sin(theta) / n,     tan(phi) = n sin(beta) / (n cos(beta) - 1)
// where theta is the ray's angle off the axis, beta its angle inside the glass and phi the tilt of the facet normal.
// The profile T(r) (glass thickness at radius r) is built once by marching dT/dr = -tan(phi) through each ring, with
// the entry height of the ray that reaches each front point solved by fixed-point iteration (the ray travels inside
// the glass). Rays are then traced EXACTLY through that profile (entry, inside, facet, exit) — the exit angles are
// measured, not assumed, and gated in the demo (max error printed in NOTES).
//
// The panel is rotationally symmetric about its axis, so the 2D section gives every 3D ray: rotate the section by an
// azimuth psi about the axis. The outside beam's spread comes from the same numbers: a flame of half-size s at the
// focus leaves each panel with half-angle atan(s / f).
//
// Exports: LENS, PROFILE (rings + samples), traceSection(theta), sectionRays(cfg), fanRays(cfg), ray3D(...),
// beamHalfAngle, createPlan(cfg) -> time plan (lamp, lens drop, ring snap, rotation, events), fingerprint(plan).
import { rng, clamp, ease } from "../../kit/time.js";

export const LENS = {
  n: 1.52,          // crown glass
  f: 0.6,           // focal distance: lamp to the flat back of each panel (m)
  R: 0.56,          // radius of the cut disc (bullseye + rings) inside the square panel
  bull: 0.15,       // bullseye radius
  rings: 7,         // prism rings outside the bullseye
  Tb: 0.016,        // thinnest glass at the outer edge of every ring (m)
  panelW: 1.2,      // square drum: 4 panels of width 2f meet at the corners
  panelH: 1.34,
  flame: 0.02,      // half-size of the lamp's glowing mantle (m) -> beam spread
  panels: 4,
};

// ------------------------------------------------------------------ the profile
function ringEdges(L = LENS) {
  const e = [0, L.bull];
  for (let i = 1; i <= L.rings; i++) e.push(L.bull + ((L.R - L.bull) * i) / L.rings);
  return e;
}
/** facet normal tilt for a ray entering the flat back at height h0 */
function facetFor(h0, L = LENS) {
  const th = Math.atan(h0 / L.f);
  const sb = Math.sin(th) / L.n, cb = Math.sqrt(1 - sb * sb);
  return { th, sb, cb, phi: Math.atan2(L.n * sb, L.n * cb - 1) };
}
/** entry height of the ray that reaches the front at radius r through thickness T (fixed point, converges fast) */
function entryFor(r, T, L = LENS) {
  let h = r;
  for (let k = 0; k < 8; k++) {
    const { sb, cb } = facetFor(h, L);
    h = r - T * (sb / cb);
  }
  return h;
}
function marchRing(r0, r1, Tstart, steps, L) {
  const pts = [[r0, Tstart]];
  let T = Tstart;
  const dr = (r1 - r0) / steps;
  for (let i = 0; i < steps; i++) {
    const r = r0 + dr * i;
    // midpoint rule on dT/dr = -tan(phi(entry(r, T)))
    const k1 = -Math.tan(facetFor(entryFor(r, T, L), L).phi);
    const k2 = -Math.tan(facetFor(entryFor(r + dr / 2, T + (k1 * dr) / 2, L), L).phi);
    T += k2 * dr;
    pts.push([r0 + dr * (i + 1), T]);
  }
  return pts;
}
export function buildProfile(L = LENS, steps = 160) {
  const edges = ringEdges(L);
  const rings = [];
  for (let j = 0; j + 1 < edges.length; j++) {
    const r0 = edges[j], r1 = edges[j + 1];
    // choose the start thickness so the ring ends at Tb (two corrections of the end error)
    let Ts = L.Tb + (r1 - r0) * Math.tan(facetFor((r0 + r1) / 2, L).phi);
    let pts = marchRing(r0, r1, Ts, steps, L);
    for (let k = 0; k < 3; k++) { Ts += L.Tb - pts[pts.length - 1][1]; pts = marchRing(r0, r1, Ts, steps, L); }
    rings.push({ j, r0, r1, Tstart: Ts, pts, phiMid: facetFor((r0 + r1) / 2, L).phi });
  }
  return { edges, rings, Tmax: Math.max(...rings.map((g) => g.Tstart)) };
}
export const PROFILE = buildProfile();

/** thickness and slope at front radius r (|r| <= R) */
function frontAt(r, P = PROFILE) {
  const a = Math.abs(r);
  const g = P.rings.find((q) => a >= q.r0 && a <= q.r1) ?? P.rings[P.rings.length - 1];
  const p = g.pts, n = p.length - 1;
  const u = clamp((a - g.r0) / (g.r1 - g.r0), 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(u)), w = u - i;
  const T = p[i][1] * (1 - w) + p[i + 1][1] * w;
  const slope = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  return { T, slope, ring: g.j };
}

/**
 * traceSection(theta) -> { hit, theta, ring, entry:[a, r], exit:[a, r], inside: beta, out: gamma }
 *   2D section, a = axial distance from the lamp (back face at a = f), r = height off the axis (signed).
 *   Rays whose entry height lies beyond R hit the brass frame (hit = false).
 */
export function traceSection(theta, L = LENS, P = PROFILE) {
  const sgn = theta < 0 ? -1 : 1, th = Math.abs(theta);
  const h0 = L.f * Math.tan(th);
  if (h0 > L.R - 0.004) return { hit: false, theta, entry: [L.f, sgn * h0] };
  const sb = Math.sin(th) / L.n, cb = Math.sqrt(1 - sb * sb), tb = sb / cb;
  // find the front radius r with r = h0 + T(r) tan(beta): march and bisect (the riser jumps make g piecewise)
  const g = (r) => r - h0 - frontAt(r, P).T * tb;
  let lo = h0, hi = Math.min(L.R, h0 + P.Tmax * tb + 1e-4);
  if (g(hi) < 0) hi = L.R;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (g(m) > 0) hi = m; else lo = m; }
  const r = (lo + hi) / 2;
  const fr = frontAt(r, P);
  // facet normal (outward, toward +a, tilted toward +r): n = (1, -slope)/|.|
  const nl = Math.hypot(1, fr.slope);
  const nx = 1 / nl, ny = -fr.slope / nl;
  // refract d = (cb, sb) from glass (n) into air (1)
  const eta = L.n, cosi = cb * nx + sb * ny;
  const k = 1 - eta * eta * (1 - cosi * cosi);
  let ox, oy;
  if (k < 0) { ox = cb; oy = sb; } // total internal reflection never happens with these angles; keep straight
  else {
    const c = eta * cosi - Math.sqrt(k);
    ox = eta * cb - c * nx; oy = eta * sb - c * ny;
  }
  const gamma = Math.atan2(oy, ox);
  return {
    hit: true, theta, ring: fr.ring,
    entry: [L.f, sgn * h0], exit: [L.f + fr.T, sgn * r],
    inside: sgn * Math.asin(sb), out: sgn * gamma,
  };
}

/** angle (from the axis) of the ray that enters the back face at height h */
export const thetaForHeight = (h, L = LENS) => Math.atan(h / L.f);

/**
 * sectionRays({ seed, perRing = 1, spill = 2 }) -> [{ id, theta, ring, side, tr }]: one ray through the middle part of
 *   every ring on both sides of the axis (+ the axis ray), seeded jitter inside the ring's central 50 %. `spill` extra
 *   rays per side miss the disc (they end on the brass frame). Rays are ordered by ring (snap order).
 */
export function sectionRays({ seed = 151, perRing = 1, spill = 1 } = {}, L = LENS, P = PROFILE) {
  const R = rng(seed);
  const out = [{ id: "a0", theta: 0, ring: 0, side: 0 }];
  for (const g of P.rings) {
    for (const side of [1, -1]) {
      for (let q = 0; q < perRing; q++) {
        if (g.j === 0 && q === 0 && side === -1 && perRing === 1) { /* bullseye: one ray each side */ }
        const u = 0.25 + 0.5 * ((q + R.next()) / perRing);
        const h = g.r0 + (g.r1 - g.r0) * (g.j === 0 ? 0.35 + 0.4 * u : u);
        out.push({ id: `r${g.j}${side > 0 ? "u" : "d"}${q}`, theta: side * thetaForHeight(h, L), ring: g.j, side });
      }
    }
  }
  for (const side of [1, -1]) for (let q = 0; q < spill; q++) {
    out.push({ id: `s${side > 0 ? "u" : "d"}${q}`, theta: side * (Math.atan(L.R / L.f) + 0.12 + 0.1 * q + 0.04 * R.next()), ring: -1, side });
  }
  return out.map((o) => ({ ...o, tr: traceSection(o.theta, L, P) }));
}

/** fanRays({ seed, count }) -> unit directions spread over the sphere (biased toward the horizon) for the bare lamp */
export function fanRays({ seed = 7, count = 56 } = {}) {
  const R = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const az = ((i + 0.5) / count) * Math.PI * 2 + (R.next() - 0.5) * 0.08;
    const el = (R.next() * 2 - 1) * 1.15 * Math.pow(R.next(), 0.6);
    out.push({ id: i, dir: [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], w: 0.55 + 0.45 * R.next(), ph: R.next() });
  }
  return out;
}

/**
 * ray3D(tr, panelAngle, psi, far) -> polyline in lens-local coordinates (lamp at the origin, y up):
 *   the section ray tr rotated by psi about the axis of the panel whose axis points along (cos A, 0, sin A).
 */
export function ray3D(tr, A, psi, far = 3) {
  const u = [Math.cos(A), 0, Math.sin(A)];
  const w = [-Math.sin(A), 0, Math.cos(A)];
  const e = [Math.sin(psi) * w[0], Math.cos(psi), Math.sin(psi) * w[2]];
  const P = (a, r) => [u[0] * a + e[0] * r, u[1] * a + e[1] * r, u[2] * a + e[2] * r];
  if (!tr.hit) return [[0, 0, 0], P(tr.entry[0], tr.entry[1])];
  const g = tr.out;
  return [[0, 0, 0], P(tr.entry[0], tr.entry[1]), P(tr.exit[0], tr.exit[1]), P(tr.exit[0] + far * Math.cos(g), tr.exit[1] + far * Math.sin(g))];
}

export const beamHalfAngle = (L = LENS) => Math.atan(L.flame / L.f);

// ------------------------------------------------------------------ the time plan
const smooth = (t, a, b, e = "inOutCubic") => (ease[e] ?? ease.inOutCubic)(clamp((t - a) / (b - a), 0, 1));

/**
 * createPlan(cfg) -> { lampAt, dropAt, fanAt, frontAt, snapAt, ringFlashAt, sectionAt, duskAt, rotAt, beamAt, events, rays }
 *   cfg = { ignite, fan: {t0, t1}, drop: {t0, t1, h}, section: {t0, t1}, snap: {t0, step, dur}, front3: {t0, t1},
 *           dusk, spin: {t0, rate0, rate1, t1, aim: {t, angle}}, flash: {t, width} }
 */
export function createPlan(cfg) {
  const L = LENS;
  const rays = sectionRays(cfg.rays ?? {});
  const fan = fanRays(cfg.fanRays ?? {});
  const nR = PROFILE.rings.length;
  const S = cfg.spin;
  const accel = (S.rate1 - S.rate0) / (S.t1 - S.t0);
  const rawRot = (t) => { const d = t - S.t0; return S.rate0 * d + 0.5 * accel * d * d; };
  const rot0 = S.aim.angle - rawRot(S.aim.t);
  const plan = {
    L, P: PROFILE, rays, fan, nR,
    /** lamp brightness 0..1 (seeded ignition stutter from integer table data) */
    lampAt(t) {
      const I = cfg.ignite;
      if (t < I.t) return 0;
      const k = Math.floor((t - I.t) / I.step);
      if (k < I.table.length) return I.table[k];
      return 1;
    },
    /** lens height above its seat (m): hangs high, lowers and settles with a small bounce */
    dropAt(t) {
      const D = cfg.drop;
      if (t <= D.t0) return D.h;
      if (t >= D.t1) return 0;
      const u = (t - D.t0) / (D.t1 - D.t0);
      const e = u < 0.82 ? ease.inOutSine(u / 0.82) : 1 + 0.035 * Math.sin(((u - 0.82) / 0.18) * Math.PI) * -1;
      return D.h * (1 - e);
    },
    /** bare-lamp fan: light front radius (m) and level */
    fanAt(t) {
      const F = cfg.fan;
      const lamp = plan.lampAt(t);
      const front = 0.05 + 2.4 * ease.outCubic(clamp((t - F.t0) / (F.t1 - F.t0), 0, 1));
      const close = 1 - smooth(t, cfg.drop.t1 - 0.9, cfg.drop.t1 + 0.1, "inOutSine");
      return { front, level: lamp * close };
    },
    /** 3D parallel rays after the lens settles (beat 2) */
    front3At(t) {
      const F = cfg.front3;
      return { front: 0.05 + 3.2 * ease.outCubic(clamp((t - F.t0) / (F.t1 - F.t0), 0, 1)), level: t >= F.t0 && t < cfg.section.t0 ? 1 : 0 };
    },
    /** section view on? (beat 3, cutaway) */
    sectionAt: (t) => t >= cfg.section.t0 && t < cfg.section.t1,
    /** section ray light front (m from the lamp) */
    sectionFrontAt(t) { const F = cfg.sectionFront; return 0.05 + 2.8 * ease.outQuad(clamp((t - F.t0) / (F.t1 - F.t0), 0, 1)); },
    /** snap progress 0..1 of ring j (0 = bullseye) — the fan levels ring after ring from the centre outward */
    snapAt(j, t) {
      const Sn = cfg.snap;
      return ease.outCubic(clamp((t - (Sn.t0 + j * Sn.step)) / Sn.dur, 0, 1));
    },
    /** ring flash 0..1 as a ring snaps */
    ringFlashAt(j, t) {
      const Sn = cfg.snap;
      const d = t - (Sn.t0 + j * Sn.step);
      return d < 0 ? 0 : Math.exp(-d / 0.35) * clamp(d / 0.05, 0, 1);
    },
    /** 0 day .. 1 dusk (a hard switch at the cut to the outside) */
    duskAt: (t) => (t >= cfg.dusk ? 1 : 0),
    /** lens turntable angle (rad) — still inside (beats 1-3), turning outside with a rising rate */
    rotAt: (t) => (t < S.t0 ? 0 : rot0 + rawRot(t)),
    rot0,
    /** beam angle of panel k at t (panel axis direction in the XZ plane: (cos A, 0, sin A)) */
    panelAngle: (k, t) => plan.rotAt(t) + (k * Math.PI * 2) / L.panels,
    beamHalf: beamHalfAngle(L),
  };
  // ---------------------------------------------------------------- events (sound)
  const ev = [];
  ev.push({ kind: "ignite", t: cfg.ignite.t });
  cfg.ignite.table.forEach((v, k) => { if (k > 0 && v > cfg.ignite.table[k - 1] + 0.25) ev.push({ kind: "flick", t: cfg.ignite.t + k * cfg.ignite.step, k }); });
  ev.push({ kind: "fan", t: cfg.fan.t0, dur: cfg.fan.t1 - cfg.fan.t0 });
  ev.push({ kind: "lower", t: cfg.drop.t0, dur: (cfg.drop.t1 - cfg.drop.t0) * 0.82 });
  ev.push({ kind: "seat", t: cfg.drop.t0 + (cfg.drop.t1 - cfg.drop.t0) * 0.82 });
  ev.push({ kind: "beams", t: cfg.front3.t0 });
  ev.push({ kind: "cut", t: cfg.section.t0 });
  ev.push({ kind: "sweep", t: cfg.sectionFront.t0, dur: cfg.sectionFront.t1 - cfg.sectionFront.t0 });
  for (let j = 0; j < nR; j++) ev.push({ kind: "snap", t: cfg.snap.t0 + j * cfg.snap.step, j });
  ev.push({ kind: "level", t: cfg.snap.t0 + (nR - 1) * cfg.snap.step + cfg.snap.dur, hero: true });
  ev.push({ kind: "dusk", t: cfg.dusk });
  for (const x of cfg.extraEvents ?? []) ev.push(x);
  plan.events = ev.sort((a, b) => a.t - b.t);
  return plan;
}

/** fingerprint(plan) — short hash of the key numbers (profile, traced exits, event times) for Node-vs-page checks */
export function fingerprint(plan) {
  const nums = [];
  for (const g of plan.P.rings) nums.push(g.Tstart, g.pts[g.pts.length - 1][1]);
  for (const r of plan.rays) nums.push(r.theta, r.tr.hit ? r.tr.out : 9, r.tr.hit ? r.tr.exit[1] : 9);
  for (const e of plan.events) nums.push(e.t);
  nums.push(plan.rot0, plan.beamHalf);
  let h = 2166136261;
  for (const x of nums) {
    const s = x.toFixed(6);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  }
  return h.toString(16).padStart(8, "0");
}

/** maxExitError(plan) -> largest |exit angle| (deg) over the rays that pass through the disc */
export function maxExitError(plan) {
  let m = 0;
  for (const r of plan.rays) if (r.tr.hit) m = Math.max(m, Math.abs(r.tr.out) * 180 / Math.PI);
  return m;
}
