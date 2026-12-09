// styles/map-projection/projection-plan.js — the planner for "Map Projection" (style 170): one paper skin, indexed by
// (lon, lat), whose position is an EXACT closed-form blend of shapes driven by t. Plain maths, no THREE, no window, no
// DOM: imported by style.js (picture, Chrome) and by scene.config.js (camera gates + SCORE, Node).
//
// The shapes (sheet coordinates: lambda = longitude measured from the sheet centre, phi = latitude, radius R):
//   sphere     (R cos phi sin lambda, R sin phi, R cos phi cos lambda)
//   cylinder   ring radius rho = mix(R cos phi, R, a), height Y = mix(R sin phi, R phi, a)      (a: 0 -> 1)
//              = the cylinder wrapped round the equator: every latitude ring grows to the equator's radius
//   unroll     each ring keeps its arc length s = rho * lambda while its curvature drops from 1/rho to k/rho
//              x = rho sin(k lambda) / k,  z = rho - 2 rho sin^2(k lambda / 2) / k   (k: 1 -> kEnd, the front line stays put)
//   stretch    Y = R [(1 - m) phi + m M(phi)],  M = the Mercator ordinate ln tan(pi/4 + phi/2), its slope sec(phi)
//              clamped at +-phiClamp (75 deg) and continued linearly beyond it, so the poles stay on the sheet  (m: 0 -> 1)
//   cut        a slit along the cut meridian (lambda = +-pi) opens behind the scissors: the two edges pull apart by a
//              hair (lambda' = lambda (1 - gap o)) and lift off the globe along the normal (lift o e(lambda)).
// Normals are analytic (tangent cross product), so the closed globe has no shading seam at the cut columns.
// stretchAt() gives the exact local scale of the sheet against the globe (the Jacobian ratio) for any state: it drives
// the disc highlight and the stretch tone.

export const D2R = Math.PI / 180;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (e0, e1, x) => { const u = clamp01((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };
const inOutCubic = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const inOutSine = (u) => -(Math.cos(Math.PI * u) - 1) / 2;
const outCubic = (u) => 1 - Math.pow(1 - u, 3);
const outQuad = (u) => 1 - (1 - u) * (1 - u);
// eases that are already moving when their beat starts (so the picture is there when the label rolls in), and land softly
const brisk = (u) => 0.5 * inOutSine(u) + 0.5 * Math.sin((Math.PI * u) / 2);
const briskCubic = (u) => 0.6 * inOutCubic(u) + 0.4 * (1 - (1 - u) * (1 - u));
const seg = (t, t0, t1, e = inOutCubic) => e(clamp01((t - t0) / (t1 - t0)));

/** Mercator ordinate with its slope (sec phi) clamped at phiC (radians), continued linearly beyond: odd, C1. */
export function mercClamped(phi, phiC) {
  const s = phi < 0 ? -1 : 1, a = Math.abs(phi);
  const mc = Math.log(Math.tan(Math.PI / 4 + phiC / 2));
  if (a <= phiC) return s * Math.log(Math.tan(Math.PI / 4 + a / 2));
  return s * (mc + (a - phiC) / Math.cos(phiC));
}
/** d/dphi of mercClamped */
export function mercSlope(phi, phiC) { return 1 / Math.cos(Math.min(Math.abs(phi), phiC)); }

// ------------------------------------------------------------------------------------------------ the disc grid
/** equal discs about 30 deg apart ON THE GLOBE: rows at 0, +-30 (every 30 deg of lon) and +-60 (every 60 deg, which is
 *  ~29 deg of great circle there). Longitudes are offset so no disc touches the cut meridian (180). */
export function makeDiscs({ radius = 7, rows = [-60, -30, 0, 30, 60], lonStep = 30, lonOffset = 15, polarStep = 60, polarOffset = 40 } = {}) {
  const out = [];
  rows.forEach((lat, ri) => {
    const polar = Math.abs(lat) >= 55;
    const step = polar ? polarStep : lonStep, off = polar ? polarOffset : lonOffset;
    for (let lon = -180 + ((off % step) + step) % step; lon < 180; lon += step) {
      const l = lon > 180 ? lon - 360 : lon;
      out.push({ id: out.length, row: ri, lat, lon: +l.toFixed(6), r: radius });
    }
  });
  return out;
}
/** destination point at angular distance d (deg) and bearing b (deg) from (lat, lon): for drawing true circles */
export function destination(lat, lon, d, b) {
  const p1 = lat * D2R, l1 = lon * D2R, dd = d * D2R, bb = b * D2R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(dd) + Math.cos(p1) * Math.sin(dd) * Math.cos(bb));
  const l2 = l1 + Math.atan2(Math.sin(bb) * Math.sin(dd) * Math.cos(p1), Math.cos(dd) - Math.sin(p1) * Math.sin(p2));
  return [p2 / D2R, l2 / D2R];
}

// ------------------------------------------------------------------------------------------------ the plan
export const PLAN_DEFAULTS = {
  R: 1,
  cutLon: 180,          // the slit runs along this meridian (lambda = +-pi in sheet coordinates)
  phiClamp: 75,         // Mercator slope clamp (deg)
  kEnd: 0.05,          // curvature left in the flat sheet (radius R / kEnd): a hair of roll memory, edges recede
  // the globe turns about its axis: facing longitude c(t) (deg). Spin in beat 1, hold for the cut, turn the slit to the
  // back while the skin opens.
  spin: { c0: -4, c1: 122, t0: 0, t1: 3.4 },
  turnBack: { c1: 0, t0: 6.0, t1: 7.3 },
  // the cut: scissors fly in, snip from the north pole to the south pole, fly out
  cut: { flyIn: 2.95, t0: 3.45, t1: 5.55, flyOut: 5.95, snips: 10, open: 28, lag: 0.32, gap: 0.011, lift: 0.08, edgeW: 10 },
  // the unroll: sphere -> cylinder (a), cylinder -> plane (k); the cut's lift relaxes as it goes
  open: { t0: 6.0, t1: 7.15 },
  unroll: { t0: 6.25, t1: 8.65 },
  relax: { t0: 6.3, t1: 7.8 },
  // the stretch toward Mercator
  stretch: { t0: 9.0, t1: 11.45 },
  // the comparison
  ghost: { t0: 12.05, pop: 0.55 },
  outline: { t0: 12.35, dur: 0.6 },
};

/**
 * createPlan(cfg) -> plan
 *   plan.shapeAt(t)            -> S: { t, R, a, k, m, c, gap, lift, cut: {...}, phiC }
 *   plan.surface(S, lon, lat)  -> { p:[x,y,z], n:[x,y,z] } in sheet-local coordinates (before the globe's turn c)
 *   plan.writeGrid(S, nLon, nLat, pos, nor) fills Float32Arrays for a (nLon+1) x (nLat+1) grid (row-major, lat rows)
 *   plan.stretchAt(S, lat)     -> { h, v, area } exact local scale of the sheet against the globe at that latitude
 *   plan.scissorsAt(t)         -> pose of the scissors (sheet-local) or null
 *   plan.snipTimes             -> the moments the blades close (one sound each)
 *   plan.discs, plan.rowHeat(S) -> per-row highlight (vertical stretch - 1, clamped)
 *   plan.fingerprint()         -> short hash of the key numbers (Node and Chrome must agree)
 */
export function createPlan(cfg = {}) {
  const C = { ...PLAN_DEFAULTS, ...cfg };
  for (const k of ["spin", "turnBack", "cut", "open", "unroll", "relax", "stretch", "ghost", "outline"]) C[k] = { ...PLAN_DEFAULTS[k], ...(cfg[k] ?? {}) };
  const R = C.R, phiC = C.phiClamp * D2R;
  const discs = makeDiscs(cfg.discs ?? {});
  const rowsLat = [...new Set(discs.map((d) => d.lat))].sort((a, b) => a - b);

  // ------------------------------------------------------------ the globe's turn (facing longitude, deg)
  function facingLon(t) {
    const S1 = C.spin, B = C.turnBack;
    const c = S1.c0 + (S1.c1 - S1.c0) * seg(t, S1.t0, S1.t1, outCubic);
    return c + (B.c1 - S1.c1) * seg(t, B.t0, B.t1, inOutSine);
  }

  // ------------------------------------------------------------ the cut schedule
  const K = C.cut;
  const P = (K.t1 - K.t0) / K.snips; // one snip cycle
  /** blade latitude (deg) while cutting: north pole -> south pole at constant speed */
  const bladeLat = (t) => 90 - 180 * clamp01((t - K.t0) / (K.t1 - K.t0));
  /** when the blade passes latitude phi (deg) */
  const passTime = (latDeg) => K.t0 + ((90 - latDeg) / 180) * (K.t1 - K.t0);
  const snipTimes = Array.from({ length: K.snips }, (_, i) => +(K.t0 + (i + 1) * P).toFixed(6));
  /** scissors opening (deg): open while flying in, a snip cycle per P (open, hold, close), closed at the end */
  function openAngle(t) {
    if (t < K.t0) return K.open;
    if (t >= K.t1) return K.open * smooth(K.t1 + 0.05, K.t1 + 0.3, t);
    const u = (t - K.t0) / P, f = u - Math.floor(u);
    return K.open * (smooth(0, 0.42, f) - smooth(0.68, 1, f));
  }

  // ------------------------------------------------------------ state at t
  function shapeAt(t) {
    const a = seg(t, C.open.t0, C.open.t1, briskCubic);
    const k = 1 - (1 - C.kEnd) * seg(t, C.unroll.t0, C.unroll.t1, briskCubic);
    const m = seg(t, C.stretch.t0, C.stretch.t1, brisk);
    const relax = 1 - seg(t, C.relax.t0, C.relax.t1, inOutSine);
    return {
      t, R, a, k, m, c: facingLon(t), phiC,
      gap: K.gap * relax, lift: K.lift * relax,
      cut: { t, t0: K.t0, t1: K.t1, lag: K.lag, edgeW: K.edgeW * D2R, blade: bladeLat(t) },
    };
  }
  /** how far the slit has opened at latitude phi (deg), 0..1 */
  const openAt = (S, latDeg) => smooth(0, S.cut.lag, S.t - passTime(latDeg));

  // ------------------------------------------------------------ the surface
  // per-row terms (depend on phi only), shared by surface() and writeGrid()
  function rowTerms(S, latDeg) {
    const phi = latDeg * D2R, cp = Math.cos(phi), sp = Math.sin(phi), a = S.a, m = S.m;
    const rho = R * ((1 - a) * cp + a);
    const drho = -R * (1 - a) * sp;
    const Y = R * ((1 - a) * sp + a * ((1 - m) * phi + m * mercClamped(phi, phiC)));
    const dY = R * ((1 - a) * cp + a * ((1 - m) + m * mercSlope(phi, phiC)));
    const o = S.lift > 0 || S.gap > 0 ? openAt(S, latDeg) : 0;
    const taper = smooth(0.0, 0.45, cp); // no lift at the poles, where every column meets
    return { phi, rho, drho, Y, dY, o, taper };
  }
  function vertex(S, rt, lam, out, oi, nor) {
    const k = S.k, w = S.cut.edgeW;
    const sh = 1 - S.gap * rt.o;
    const th = k * lam * sh;
    const st = Math.sin(th), ct = Math.cos(th), sh2 = Math.sin(th / 2);
    const one = 2 * sh2 * sh2; // 1 - cos(th), without cancellation
    const x = (rt.rho * st) / k;
    const z = rt.rho - (rt.rho * one) / k;
    // tangents: d/dlambda (unit direction) and d/dphi
    const tlx = ct, tlz = -st;
    const tpx = (rt.drho * st) / k, tpy = rt.dY, tpz = rt.drho * (1 - one / k);
    let nx = -tlz * tpy, ny = tlz * tpx - tlx * tpz, nz = tlx * tpy; // (tl x tp), tl.y = 0
    let nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // the lifted cut edges: offset along the normal, normal tilted by the lift's slope across lambda
    let px = x, py = rt.Y, pz = z;
    const lift = S.lift * rt.o * rt.taper;
    if (lift > 0) {
      const dEdge = Math.PI - Math.abs(lam);
      const e = Math.exp(-(dEdge / w) * (dEdge / w));
      const d = lift * R * e;
      px += nx * d; py += ny * d; pz += nz * d;
      const dd = lift * R * e * ((2 * dEdge) / (w * w)) * (lam < 0 ? -1 : 1); // d(offset)/d(lambda)
      const metric = Math.max(rt.rho * sh, 0.05 * R);
      const q = dd / metric;
      nx -= q * tlx; nz -= q * tlz;
      nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    }
    out[oi] = px; out[oi + 1] = py; out[oi + 2] = pz;
    if (nor) { nor[oi] = nx; nor[oi + 1] = ny; nor[oi + 2] = nz; }
  }
  /** a point (and normal) of the sheet at (lon, lat) in degrees, sheet-local */
  function surface(S, lonDeg, latDeg) {
    const p = [0, 0, 0], n = [0, 0, 0];
    let l = lonDeg; while (l > 180) l -= 360; while (l < -180) l += 360;
    vertex(S, rowTerms(S, latDeg), l * D2R, p, 0, n);
    return { p, n };
  }
  /** fill a (nLon+1) x (nLat+1) grid: vertex (i, j) = lon -180 + 360 i / nLon, lat -90 + 180 j / nLat; index j*(nLon+1)+i */
  function writeGrid(S, nLon, nLat, pos, nor) {
    for (let j = 0; j <= nLat; j++) {
      const rt = rowTerms(S, -90 + (180 * j) / nLat);
      for (let i = 0; i <= nLon; i++) vertex(S, rt, (-Math.PI + (2 * Math.PI * i) / nLon), pos, 3 * (j * (nLon + 1) + i), nor);
    }
  }
  /** sheet-local -> world: the globe turns about +Y so that longitude c faces +Z */
  function toWorld(S, p) {
    const ang = -S.c * D2R, c = Math.cos(ang), s = Math.sin(ang);
    return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]];
  }
  /** exact local scale of the sheet against the globe at latitude lat (deg): horizontal, vertical, area */
  function stretchAt(S, latDeg) {
    const rt = rowTerms({ ...S, lift: 0, gap: 0 }, latDeg);
    const cp = Math.cos(rt.phi);
    // |d/dlambda| = rho (arc length is kept by the unroll); |d/dphi| = |(drho sin th / k, dY, drho (1 - (1-cos th)/k))| at th = 0
    const h = rt.rho / (R * cp);
    const v = Math.hypot(rt.drho, rt.dY) / R; // at lambda = 0 (the front line; the unroll bends only across lambda)
    return { h, v, area: h * v };
  }
  /** per-row highlight: how much the row has been stretched VERTICALLY beyond the globe (0 at the equator, 1 at 60 deg) */
  function rowHeat(S) {
    return rowsLat.map((lat) => clamp01(stretchAt(S, lat).v - 1));
  }

  // ------------------------------------------------------------ the scissors
  /** pose (sheet-local): pivot point, forward (tips, heading south along the cut), up (surface normal), side (pivot axis) */
  function scissorsAt(t) {
    if (t < K.flyIn || t > K.flyOut) return null;
    const lat = Math.max(-90, Math.min(90, bladeLat(t)));
    const b = lat * D2R, hover = 0.004 * R;
    const n = [0, Math.sin(b), -Math.cos(b)];
    const f = [0, -Math.cos(b), -Math.sin(b)];
    const s = [1, 0, 0]; // f x n
    let p = [n[0] * (R + hover), n[1] * (R + hover), n[2] * (R + hover)];
    // fly in from above the north pole, fly out below the south pole (along the local normal)
    const inU = 1 - seg(t, K.flyIn, K.t0, outCubic), outU = seg(t, K.t1 + 0.05, K.flyOut, (u) => u * u);
    const away = 0.75 * R * inU + 2.2 * R * outU;
    p = [p[0] + n[0] * away, p[1] + n[1] * away, p[2] + n[2] * away];
    return { p, f, n, s, lat, open: openAngle(t) * D2R, away };
  }

  // ------------------------------------------------------------ fingerprint (Node and Chrome must agree on these)
  function fingerprint() {
    const probe = [0.5, 3.0, 4.2, 6.6, 7.6, 8.4, 10.3, 13];
    const vals = [];
    for (const t of probe) {
      const S = shapeAt(t);
      for (const [lo, la] of [[30, 60], [-150, -30], [179.5, 10], [-42, 72]]) vals.push(...surface(S, lo, la).p, ...surface(S, lo, la).n);
      vals.push(...rowHeat(S), S.c);
    }
    vals.push(...snipTimes, discs.length);
    let h = 2166136261 >>> 0;
    for (const v of vals) {
      const s = v.toFixed(5);
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    }
    return h.toString(16).padStart(8, "0");
  }

  return {
    cfg: C, R, discs, rowsLat, snipTimes, snipPeriod: P,
    shapeAt, surface, writeGrid, toWorld, stretchAt, rowHeat, scissorsAt, openAt, passTime, bladeLat, facingLon,
    fingerprint,
  };
}
