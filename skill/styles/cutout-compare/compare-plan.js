// styles/cutout-compare/compare-plan.js — the planner for "Cutout compare" (an engraved MERCATOR world map on paper; one
// landmass is scissored out, lifted and slid over another to compare true size). Node-safe: no THREE, no window, no
// DOM. Imports only kit/time.js, kit/noise.js and the style's own copy of world-outline.js. scene.config.js imports it
// for the camera, the framing gates and the SCORE; style.js imports it for the picture, so sound and picture read the
// same tables.
//
// Map space ("units"): x = longitude - L in degrees (0..360 from the left neatline to the right one); y = the Mercator
// ordinate in degrees, y = (180/pi) ln tan(45 deg + lat/2) (so 1 unit = 1 degree of longitude everywhere, and a degree
// of latitude is sec(lat) units tall). The sheet is cut at longitude L (the seam, in the Pacific).
//
//   mercY(lat) / mercLat(y)          -> the Mercator ordinate and its exact inverse
//   makeProjection(o)                -> proj (lon/lat <-> map, wrap, world mapping)
//   smoothOutline(o)                 -> what the engraving draws: the outline smoothed IN MAP SPACE ([lon, y] rings)
//   pickPiece(outline, box)          -> the piece's ring: polygons whose box centre lies in a lat/lon box, largest kept
//   makePiece(ring, proj)            -> true shape on the sphere (unit vectors), its centre, area (km^2), map area
//   pieceMatrix(c0, c1, spin)        -> 3 x 3 rotation taking the piece from centre c0 to c1, north kept up, + spin
//   placePiece(piece, c1, spin)      -> the re-projected ring at a new centre (map coords) + its area on the sheet
//   cutPlan(ring, o)                 -> arc-length table round the piece, blade-closing (snip) times, progress(t)
//   slidePlan(piece, o)              -> the slide: centre, spin and lift as pure functions of t; area check start / end
//   copiesPlan(piece, slots, o)      -> the 14 resting pieces (true shape at each centre), land times, overlap stats
//   bakeField(proj, o)               -> signed coast distance (+ at sea) and the piece's own signed distance, hatch angle
//   monotoneCurve / squaresPlan / scribbleStrokes / handCircle / fingerprint (shared collage helpers)
import { rng, clamp, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";
import { LAND, WATER } from "./world-outline.js";

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const EARTH_R = 6371.0088; // km (mean radius), for the area check only
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// ------------------------------------------------------------------------------------------------ projection
/** Mercator ordinate (map units = degrees) of a latitude in degrees */
export const mercY = (lat) => R2D * Math.log(Math.tan(Math.PI / 4 + (lat * D2R) / 2));
/** exact inverse of mercY */
export const mercLat = (y) => R2D * (2 * Math.atan(Math.exp(y * D2R)) - Math.PI / 2);

/** makeProjection({ L, latTop, latBot }) -> proj   (top / bot are map y; latTop / latBot degrees) */
export function makeProjection({ L = -200, latTop = 84, latBot = -60 } = {}) {
  const W = 360, top = mercY(latTop), bot = mercY(latBot), H = top - bot, yc = (top + bot) / 2;
  const wrapX = (x) => ((x % W) + W) % W;
  return {
    L, latTop, latBot, W, H, top, bot, yc,
    /** map x of a true longitude (wrapped onto the sheet) */
    x: (lon) => wrapX(lon - L),
    /** longitude of a map x (L..L+360, not wrapped) */
    lon: (x) => x + L,
    y: mercY, lat: mercLat,
    wrapX,
    toMap: (lon, lat) => [wrapX(lon - L), mercY(lat)],
    toWorld: (x, y) => [x - W / 2, -(y - yc)],
    fromWorld: (X, Z) => [X + W / 2, -Z + yc],
  };
}

// ------------------------------------------------------------------------------------------------ geometry helpers
/** even-odd point in polygon ([[x, y], ...]) */
export function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** signed shoelace area (positive = counter-clockwise with y up) */
export function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
  return a / 2;
}
export function polyBox(pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}

/**
 * smoothOutline({ rounds = 2, maxSeg = .8, wobble = .09, seed = 7, latClamp = 85 }) -> { land: [{ name, pts }], water }
 *   What the engraving DRAWS. Every ring is first projected to [lon, mercY(lat)] (latitudes clamped to +-latClamp so
 *   Antarctica's pole edge stays finite), then smoothed IN MAP SPACE: corner cutting (Chaikin), long edges subdivided to
 *   maxSeg map units, a little engraver's wobble along the normal. Vertices shared by two polygons (Suez, Panama), points
 *   on lon +-180 and the clamped pole edge never move, so neighbours still meet. Cached; pure and deterministic.
 *   world-outline.js itself is unchanged.
 */
let SMOOTH = null;
export function smoothOutline({ rounds = 2, maxSeg = 0.8, wobble = 0.09, seed = 7, latClamp = 85 } = {}) {
  const key = JSON.stringify([rounds, maxSeg, wobble, seed, latClamp]);
  if (SMOOTH && SMOOTH.key === key) return SMOOTH.out;
  const count = new Map();
  for (const p of [...LAND, ...WATER]) for (const q of p.pts) { const k = q[0] + "," + q[1]; count.set(k, (count.get(k) ?? 0) + 1); }
  const isFixed = (q) => (count.get(q[0] + "," + q[1]) ?? 0) > 1 || Math.abs(q[0]) >= 179.99 || Math.abs(q[1]) >= latClamp;
  const ring = (pts) => {
    let P = pts.map((q) => ({ x: q[0], y: mercY(clamp(q[1], -latClamp, latClamp)), f: isFixed(q) }));
    for (let r = 0; r < rounds; r++) {
      const out = [], n = P.length;
      for (let i = 0; i < n; i++) {
        const a = P[(i - 1 + n) % n], p = P[i], b = P[(i + 1) % n];
        if (p.f) { out.push(p); continue; }
        out.push({ x: p.x + 0.25 * (a.x - p.x), y: p.y + 0.25 * (a.y - p.y), f: false });
        out.push({ x: p.x + 0.25 * (b.x - p.x), y: p.y + 0.25 * (b.y - p.y), f: false });
      }
      P = out;
    }
    const D = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length];
      D.push(p);
      const m = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / maxSeg);
      for (let k = 1; k < m; k++) D.push({ x: p.x + ((q.x - p.x) * k) / m, y: p.y + ((q.y - p.y) * k) / m, f: p.f && q.f });
    }
    return D.map((p, i) => {
      if (p.f || wobble === 0) return [p.x, p.y];
      const a = D[(i - 1 + D.length) % D.length], b = D[(i + 1) % D.length];
      const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      const w = wobble * (2 * valueNoise2(p.x / 1.6 + 300, p.y / 1.6 + 300, seed, 4096) - 1);
      return [p.x - (ty / l) * w, p.y + (tx / l) * w];
    });
  };
  const out = { land: LAND.map((p) => ({ name: p.name, pts: ring(p.pts) })), water: WATER.map((p) => ({ name: p.name, pts: ring(p.pts) })) };
  SMOOTH = { key, out };
  return out;
}

/** pickPiece(outline, [lon0, lon1, lat0, lat1]) -> { name, ring: [[lon, y]], raw }: largest polygon whose box centre is inside */
export function pickPiece(ol, [lon0, lon1, lat0, lat1]) {
  let best = null;
  ol.land.forEach((p, i) => {
    const b = polyBox(p.pts), cx = (b.x0 + b.x1) / 2, cy = mercLat((b.y0 + b.y1) / 2);
    if (cx < lon0 || cx > lon1 || cy < lat0 || cy > lat1) return;
    const a = Math.abs(polyArea(p.pts));
    if (!best || a > best.a) best = { a, i, name: p.name, ring: p.pts };
  });
  if (!best) throw new Error("compare-plan: no polygon in the piece box");
  return { name: best.name, ring: best.ring, raw: LAND[best.i].pts.length };
}

// ------------------------------------------------------------------------------------------------ the sphere
export const unitVec = (lon, lat) => {
  const a = lon * D2R, b = lat * D2R;
  return [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
};
export const lonLatOf = (v) => [R2D * Math.atan2(v[1], v[0]), R2D * Math.asin(clamp(v[2], -1, 1))];
/** local frame at (lon, lat): columns E (east), N (north), U (up) */
export function frameAt(lon, lat) {
  const a = lon * D2R, b = lat * D2R, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return { E: [-sa, ca, 0], N: [-sb * ca, -sb * sa, cb], U: [cb * ca, cb * sa, sb] };
}
/**
 * pieceMatrix([lon0, lat0], [lon1, lat1], spin) -> 9 numbers, row-major R with p' = R p.
 *   The piece's local frame at c0 (east, north, up) is carried to the frame at c1, then turned by `spin` (radians,
 *   counter-clockwise seen from above) about c1. A rotation of the sphere: lengths, angles and true areas are kept.
 */
export function pieceMatrix(c0, c1, spin = 0) {
  const F0 = frameAt(c0[0], c0[1]), F1 = frameAt(c1[0], c1[1]);
  const cs = Math.cos(spin), sn = Math.sin(spin);
  // columns of F1 * Rz(spin): E' = cs E1 + sn N1, N' = -sn E1 + cs N1, U' = U1
  const Ep = [0, 1, 2].map((i) => cs * F1.E[i] + sn * F1.N[i]);
  const Np = [0, 1, 2].map((i) => -sn * F1.E[i] + cs * F1.N[i]);
  const R = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = Ep[i] * F0.E[j] + Np[i] * F0.N[j] + F1.U[i] * F0.U[j];
  return R;
}
const mul3 = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];

/** spherical polygon area (km^2) of unit vectors (sum of signed triangle excesses from the first vertex) */
export function sphereArea(V) {
  let s = 0;
  const a = V[0];
  for (let i = 1; i + 1 < V.length; i++) {
    const b = V[i], c = V[i + 1];
    const num = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const den = 1 + (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) + (b[0] * c[0] + b[1] * c[1] + b[2] * c[2]) + (c[0] * a[0] + c[1] * a[1] + c[2] * a[2]);
    s += 2 * Math.atan2(num, den);
  }
  return Math.abs(s) * EARTH_R * EARTH_R;
}

/**
 * makePiece(ring [[lon, y]], proj) -> piece
 *   piece = { ring (map coords at rest, [[x, y]]), V (unit vectors, the true shape), c0: [lon, lat] (centre), areaKm2,
 *             mapArea (units^2 at rest), box }
 *   The centre is the area-weighted centroid of the shape on the sphere (fan triangles), as a lon/lat.
 */
export function makePiece(ring, proj) {
  const V = ring.map(([lon, y]) => unitVec(lon, mercLat(y)));
  // signed fan triangles (sign = orientation seen from outside the sphere); dividing by the signed total makes the
  // result independent of the ring's winding
  let cx = 0, cy = 0, cz = 0, tot = 0;
  const a = V[0];
  for (let i = 1; i + 1 < V.length; i++) {
    const b = V[i], c = V[i + 1];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const o = cr[0] * (a[0] + b[0] + c[0]) + cr[1] * (a[1] + b[1] + c[1]) + cr[2] * (a[2] + b[2] + c[2]) >= 0 ? 1 : -1;
    const ar = (o * Math.hypot(cr[0], cr[1], cr[2])) / 2;
    tot += ar;
    cx += ar * (a[0] + b[0] + c[0]); cy += ar * (a[1] + b[1] + c[1]); cz += ar * (a[2] + b[2] + c[2]);
  }
  cx /= tot; cy /= tot; cz /= tot;
  const l = Math.hypot(cx, cy, cz) || 1;
  const c0 = lonLatOf([cx / l, cy / l, cz / l]);
  const mapRing = ring.map(([lon, y]) => [proj.x(lon), y]);
  return { ring: mapRing, V, c0, areaKm2: sphereArea(V), mapArea: Math.abs(polyArea(mapRing)), box: polyBox(mapRing) };
}

/**
 * placePiece(piece, proj, [lon1, lat1], spin) -> { ring: [[x, y]] (map, unwrapped near the centre), area, R, centre: [x, y] }
 *   The true shape carried to a new centre on the sphere and projected again: the size on the sheet is whatever the
 *   projection makes of it there (no made-up scale).
 */
export function placePiece(piece, proj, c1, spin = 0) {
  const R = pieceMatrix(piece.c0, c1, spin);
  const xc = proj.x(c1[0]);
  const ring = piece.V.map((v) => {
    const [lon, lat] = lonLatOf(mul3(R, v));
    return [xc + wrap180(lon - c1[0]), mercY(lat)];
  });
  return { ring, area: Math.abs(polyArea(ring)), R, centre: [xc, mercY(c1[1])] };
}

/** the inverse rotation as a column-major mat3 for GLSL (p0 = R^T p) */
export const glslInverse = (R) => [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8]];

// ------------------------------------------------------------------------------------------------ schedules
/** monotoneCurve([[t, v], ...]) -> f(t): Fritsch-Carlson monotone cubic; holds the end values outside the keys */
export function monotoneCurve(keys) {
  const n = keys.length, X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = 0; m[n - 1] = 0;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const r = a * a + b * b;
    if (r > 9) { const tau = 3 / Math.sqrt(r); m[i] = tau * a * d[i]; m[i + 1] = tau * b * d[i]; }
  }
  return (t) => {
    if (t <= X[0]) return Y[0];
    if (t >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (i < n - 2 && t > X[i + 1]) i++;
    const h = X[i + 1] - X[i], u = (t - X[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const sstep = (u) => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
const smoother = (u) => { const v = clamp(u, 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };

// ------------------------------------------------------------------------------------------------ the cut
/**
 * cutPlan(ring [[x, y]], { start: [x, y] | null, t0, t1, snips, endEase = .16 }) -> cut
 *   The scissors go once round the piece, starting at the vertex nearest `start` (default: the southernmost), in the ring's order (clockwise on a north-
 *   up map). The cut front s(t) runs at even speed with short eased ends; the blades close `snips` times at even
 *   intervals (snip k at t0 + (k + .5) P): that table drives the blade angle and the snip sounds.
 *   cut = { pts, cum, length, at(s), heading(s, r), progress(t), opening(t) (0 closed .. 1 open), snipTimes, t0, t1 }
 */
export function cutPlan(ring, { t0, t1, snips = 12, endEase = 0.16, start = null } = {}) {
  // start at the ring vertex nearest `start` (map point), else at the southernmost vertex
  let k0 = 0;
  if (start) ring.forEach((p, i) => { if (Math.hypot(p[0] - start[0], p[1] - start[1]) < Math.hypot(ring[k0][0] - start[0], ring[k0][1] - start[1])) k0 = i; });
  else ring.forEach((p, i) => { if (p[1] < ring[k0][1]) k0 = i; });
  const pts = [];
  for (let i = 0; i <= ring.length; i++) pts.push(ring[(k0 + i) % ring.length].slice());
  const cum = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const length = cum[pts.length - 1];
  const seg = (s) => {
    if (s <= 0) return 0;
    if (s >= length) return pts.length - 2;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    return lo;
  };
  const at = (s) => {
    const i = seg(s), a = pts[i], b = pts[i + 1], L = cum[i + 1] - cum[i] || 1e-9, u = clamp((s - cum[i]) / L, 0, 1);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const heading = (s, r = 6) => {
    const a = at(Math.max(0, s - r)), b = at(Math.min(length, s + r));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  // even speed with eased ends: a trapezoid speed profile (accelerate over endEase of the time, cruise, decelerate)
  const T = t1 - t0, e = endEase;
  const progress = (t) => {
    const u = clamp((t - t0) / T, 0, 1);
    const area = 1 - e; // integral of the trapezoid with unit cruise speed
    let v;
    if (u < e) v = (u * u) / (2 * e);
    else if (u > 1 - e) v = area - ((1 - u) * (1 - u)) / (2 * e);
    else v = u - e / 2;
    return (v / area) * length;
  };
  const P = T / snips;
  const snipTimes = Array.from({ length: snips }, (_, k) => +(t0 + (k + 0.5) * P).toFixed(3));
  const opening = (t) => {
    if (t < t0 || t > t1) return t < t0 ? 1 : 0.35;
    const f = (t - t0) / P;
    return 0.5 + 0.5 * Math.cos(2 * Math.PI * f);
  };
  return { pts, cum, length, at, heading, progress, opening, snipTimes, t0, t1, period: P };
}

// ------------------------------------------------------------------------------------------------ the slide
/**
 * slidePlan(piece, proj, { to: [lon, lat], spin, bulge, tLift, tSlide: [a, b], tSettle: [a, b], lift, rest })
 *   -> slide = { at(t) -> { c: [lon, lat], spin, h, u }, R(t), startArea, endArea, ratio }
 *   The centre's map position moves along a straight line on the sheet from the rest centre to `to` (plus a sideways
 *   bulge, a sine of the progress), with an eased progress u(t); at every t the piece is the TRUE shape carried to that
 *   centre on the sphere and projected again (pieceMatrix + Mercator), so it shrinks exactly as the projection says.
 */
export function slidePlan(piece, proj, o) {
  const [xa, ya] = [proj.x(piece.c0[0]), mercY(piece.c0[1])];
  const [xb, yb] = [proj.x(o.to[0]), mercY(o.to[1])];
  const uOf = (t) => smoother((t - o.tSlide[0]) / (o.tSlide[1] - o.tSlide[0]));
  const centreAt = (u) => {
    const x = xa + (xb - xa) * u + o.bulge * Math.sin(Math.PI * u), y = ya + (yb - ya) * u;
    return [proj.lon(x), mercLat(y)];
  };
  // height of the piece's underside: `base` while it still lies in its hole (top flush with the sheet), up to `lift`
  // for the slide, down to `rest` on the sheet with one small bounce
  const base = o.base ?? 0;
  const liftAt = (t) => {
    const up = sstep((t - o.tLift[0]) / (o.tLift[1] - o.tLift[0]));
    const down = sstep((t - o.tSettle[0]) / (o.tSettle[1] - o.tSettle[0]));
    const v = t - o.tSettle[1];
    const bounce = v > 0 ? (o.bounce ?? 0.5) * Math.exp(-v / 0.06) * Math.abs(Math.sin(v * 34)) : 0;
    return base + (o.lift - base) * up + (o.rest - o.lift) * down + bounce;
  };
  const at = (t) => {
    const u = uOf(t);
    return { u, c: u <= 0 ? piece.c0.slice() : centreAt(u), spin: o.spin * sstep(u), h: liftAt(t) };
  };
  const start = placePiece(piece, proj, piece.c0, 0), end = placePiece(piece, proj, o.to, o.spin);
  return { at, startArea: start.area, endArea: end.area, ratio: start.area / end.area, startRing: start.ring, endRing: end.ring, from: [xa, ya], to: [xb, yb] };
}

// ------------------------------------------------------------------------------------------------ the copies
/**
 * copiesPlan(piece, proj, slots [{ lon, lat, spin }], { land: [t...], target ring (map) }) -> copies
 *   copy = { ring (map), area, R, centre, land }. Also: inside = share of all copy area inside the target (a raster
 *   count on a 0.5-unit grid), overlap = share covered twice, sumArea / targetArea on the sheet and in km^2.
 */
export function copiesPlan(piece, proj, slots, { land = [], target = null, cell = 0.5 } = {}) {
  const items = slots.map((s, i) => ({ ...placePiece(piece, proj, [s.lon, s.lat], s.spin ?? 0), land: land[i] ?? 0, slot: i }));
  const stats = { sumArea: items.reduce((a, b) => a + b.area, 0) };
  if (target) {
    const tb = polyBox(target), all = items.map((it) => ({ ...it, box: polyBox(it.ring) }));
    let x0 = tb.x0, x1 = tb.x1, y0 = tb.y0, y1 = tb.y1;
    for (const it of all) { x0 = Math.min(x0, it.box.x0); x1 = Math.max(x1, it.box.x1); y0 = Math.min(y0, it.box.y0); y1 = Math.max(y1, it.box.y1); }
    let cov = 0, inside = 0, twice = 0, tgt = 0, tgtCovered = 0;
    for (let y = y0 + cell / 2; y < y1; y += cell) for (let x = x0 + cell / 2; x < x1; x += cell) {
      let n = 0;
      for (const it of all) if (x >= it.box.x0 && x <= it.box.x1 && y >= it.box.y0 && y <= it.box.y1 && inPoly(it.ring, x, y)) n++;
      const inT = inPoly(target, x, y);
      if (inT) tgt++;
      if (n > 0) { cov++; if (inT) { inside++; tgtCovered++; } }
      if (n > 1) twice++;
    }
    Object.assign(stats, {
      targetArea: tgt * cell * cell, insideShare: inside / Math.max(cov, 1), overlapShare: twice / Math.max(cov, 1),
      targetCovered: tgtCovered / Math.max(tgt, 1),
    });
  }
  return { items, stats };
}

// ------------------------------------------------------------------------------------------------ cut-out squares
/**
 * squaresPlan(groups, { seed, faces, papers }) -> rows   (the 184 collage table: one paper square per character)
 *   group = { id, lines, x, y, size, start, step, gap = 1.06, lineGap = 1.12, align, accent: [indices], tilt, jitter }
 */
export function squaresPlan(groups, { seed = 187, faces, papers = ["black", "white"] } = {}) {
  const R = rng(seed), rows = [];
  for (const g of groups) {
    const lines = g.lines ?? [g.text];
    const gap = g.gap ?? 1.06, lineGap = g.lineGap ?? 1.12, tilt = ((g.tilt ?? 7) * Math.PI) / 180, jit = g.jitter ?? 0.1;
    let i = 0, lastFace = -1, lastPaper = "";
    lines.forEach((line, li) => {
      const space = g.space ?? 0.42;
      const adv = [...line].map((ch) => (ch === " " ? space : 1) * g.size * gap);
      const w = adv.reduce((a2, b2) => a2 + b2, 0);
      const x0 = g.align === "left" ? g.x : g.x - w / 2;
      let cursor = x0;
      [...line].forEach((ch, ci) => {
        const cx = cursor + adv[ci] / 2;
        cursor += adv[ci];
        if (ch === " ") return;
        let f = R.int(0, faces.length - 1);
        if (f === lastFace) f = (f + 1 + R.int(0, faces.length - 2)) % faces.length;
        lastFace = f;
        let paper = (g.accent ?? []).includes(i) ? "accent" : papers[R.int(0, papers.length - 1)];
        if (paper === lastPaper && paper !== "accent") paper = papers.find((p) => p !== lastPaper) ?? paper;
        if (g.papers?.[i]) paper = g.papers[i];
        lastPaper = paper;
        const sz = g.size * (1 + R.range(-0.08, 0.1));
        rows.push({
          group: g.id, ch, i, line: li, face: (g.faces?.[i] ?? f), paper,
          angle: R.range(-tilt, tilt),
          x: cx + R.range(-jit, jit) * g.size,
          y: g.y - li * g.size * lineGap + R.range(-jit, jit) * g.size,
          size: +sz.toFixed(4),
          land: +(g.start + i * g.step).toFixed(3),
          rot3: [R.range(-0.035, 0.035), R.range(-0.035, 0.035)],
          spin: R.range(-0.5, 0.5),
        });
        i++;
      });
    });
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------ felt-pen scribbles
/** centripetal Catmull-Rom through pts; returns a dense polyline */
function catmullRom(pts, step) {
  const P = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [];
  const tj = (ti, a, b) => ti + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) + 1e-9;
  const lerp2 = (a, b, wa, wb) => [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n;
      const A1 = lerp2(p0, p1, (t1 - t) / (t1 - t0), (t - t0) / (t1 - t0));
      const A2 = lerp2(p1, p2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1));
      const A3 = lerp2(p2, p3, (t3 - t) / (t3 - t2), (t - t2) / (t3 - t2));
      const B1 = lerp2(A1, A2, (t2 - t) / (t2 - t0), (t - t0) / (t2 - t0));
      const B2 = lerp2(A2, A3, (t3 - t) / (t3 - t1), (t - t1) / (t3 - t1));
      out.push(lerp2(B1, B2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
/**
 * scribbleStrokes(defs, { seed }) -> strokes
 *   def = { id, pts: [[x, y], ...] (map units), start, dur, width, wobble = .12, smooth = true }
 *   stroke = { id, pts (dense, wobbly), cum, length, start, dur, width }
 */
export function scribbleStrokes(defs, { seed = 7, step = 0.2 } = {}) {
  const R = rng(seed);
  return defs.map((d, k) => {
    const base = d.smooth === false ? d.pts : catmullRom(d.pts, step);
    const ph = [R.range(0, 6.283), R.range(0, 6.283)], wob = d.wobble ?? 0.12;
    const cumB = [0];
    for (let i = 1; i < base.length; i++) cumB.push(cumB[i - 1] + Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]));
    const pts = base.map((p, i) => {
      const a = base[Math.max(0, i - 1)], b = base[Math.min(base.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const s = cumB[i];
      const o = wob * (0.6 * Math.sin(s * 0.5 + ph[0]) + 0.4 * Math.sin(s * 1.3 + ph[1]));
      return [p[0] - (dy / l) * o, p[1] + (dx / l) * o];
    });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { id: d.id ?? `s${k}`, pts, cum, length: cum[cum.length - 1], start: d.start, dur: d.dur, width: d.width ?? 0.5 };
  });
}
/** an open, wobbly ellipse polyline (a hand-drawn circle that does not quite close) */
export function handCircle(cx, cy, rx, ry, { a0 = 1.9, sweep = 6.75, n = 72, wob = 0.06, seed = 3, tilt = -0.15 } = {}) {
  const R = rng(seed), ph = R.range(0, 6.283), pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 - (sweep * i) / n;
    const r = 1 + wob * Math.sin(3 * a + ph) + 0.04 * (i / n);
    const x = rx * r * Math.cos(a), y = ry * r * Math.sin(a);
    pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  return pts;
}

// ------------------------------------------------------------------------------------------------ the engraving field
/**
 * bakeField(proj, { step = .15, pad = 10, band = 2, angles, outline, piece: { ring (map), band } })
 *   -> { w, h, step, dist: Float32Array(w * h * 2) (R coast distance, G piece distance), angle: Float32Array(w * h) }
 *   Rows bottom-up from y = bot, columns from x = 0 (period W).
 *   R: signed distance to the coast in map units (+ at sea), clamped to +-30; exact within `band` (segment distances),
 *      Euclidean distance transform of the land mask elsewhere.
 *   G: signed distance to the piece's ring (- inside), exact within piece.band of it, else +-piece.band.
 *   angle: hatch angle of the landmass (radians), spread a few cells into the sea.
 */
export function bakeField(proj, o = {}) {
  const step = o.step ?? 0.15, pad = o.pad ?? 10, band = o.band ?? 2;
  const { W, top, bot, L } = proj;
  const x0 = -pad, y0 = bot - pad;
  const nx = Math.round((W + 2 * pad) / step), ny = Math.round((top - bot + 2 * pad) / step);
  const N = nx * ny;
  const land = new Uint8Array(N), ang = new Float32Array(N).fill(NaN);
  const angles = o.angles ?? {};
  const ringsOf = (pts) => {
    const base = pts.map(([lon, y]) => [lon - L, y]);
    const out = [];
    for (const off of [-W, 0, W, 2 * W]) {
      const r = base.map(([x, y]) => [x + off, y]);
      let mn = Infinity, mx = -Infinity;
      for (const p of r) { mn = Math.min(mn, p[0]); mx = Math.max(mx, p[0]); }
      if (mx >= x0 && mn <= x0 + nx * step) out.push(r);
    }
    return out;
  };
  function scan(ring, set) {
    let ymin = Infinity, ymax = -Infinity;
    for (const p of ring) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const j0 = Math.max(0, Math.floor((ymin - y0) / step - 0.5)), j1 = Math.min(ny - 1, Math.ceil((ymax - y0) / step - 0.5));
    const xs = [];
    for (let j = j0; j <= j1; j++) {
      const yc = y0 + (j + 0.5) * step;
      xs.length = 0;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [xa, ya] = ring[a], [xb, yb] = ring[b];
        if (ya > yc !== yb > yc) xs.push(xa + ((yc - ya) * (xb - xa)) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const i0 = Math.max(0, Math.ceil((xs[m] - x0) / step - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[m + 1] - x0) / step - 0.5));
        for (let i = i0; i <= i1; i++) set(j * nx + i);
      }
    }
  }
  const angleOf = (name, idx) => angles[name] ?? angles._default?.[idx % angles._default.length] ?? 0.7854;
  const OL = o.outline ?? smoothOutline(o.smooth ?? {});
  OL.land.forEach((p, idx) => {
    const a = angleOf(p.name, idx);
    for (const r of ringsOf(p.pts)) scan(r, (c) => { land[c] = 1; ang[c] = a; });
  });
  for (const w of OL.water) for (const r of ringsOf(w.pts)) scan(r, (c) => { land[c] = 0; });

  // Euclidean distance transforms (squared, in cells)
  const INF = 1e20;
  const M = Math.max(nx, ny);
  const fLine = new Float64Array(M), dLine = new Float64Array(M), v = new Int32Array(M), z = new Float64Array(M + 1);
  function edt1(n) {
    let kk = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]);
      while (s <= z[kk]) { kk--; s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]); }
      kk++; v[kk] = q; z[kk] = s; z[kk + 1] = INF;
    }
    kk = 0;
    for (let q = 0; q < n; q++) { while (z[kk + 1] < q) kk++; dLine[q] = (q - v[kk]) * (q - v[kk]) + fLine[v[kk]]; }
  }
  function edt(feature) {
    const D = new Float64Array(N);
    for (let c = 0; c < N; c++) D[c] = feature(c) ? 0 : INF;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) fLine[j] = D[j * nx + i];
      edt1(ny);
      for (let j = 0; j < ny; j++) D[j * nx + i] = dLine[j];
    }
    for (let j = 0; j < ny; j++) {
      const o2 = j * nx;
      for (let i = 0; i < nx; i++) fLine[i] = D[o2 + i];
      edt1(nx);
      for (let i = 0; i < nx; i++) D[o2 + i] = dLine[i];
    }
    return D;
  }
  const toLand = edt((c) => land[c] === 1), toSea = edt((c) => land[c] === 0);
  const sd = new Float32Array(N);
  for (let c = 0; c < N; c++) sd[c] = land[c] ? -(Math.sqrt(toSea[c]) - 0.5) * step : (Math.sqrt(toLand[c]) - 0.5) * step;

  // exact distances near the coast: bucketed segments (shared polygon edges and the clamped pole edge skipped)
  const isLandAt = (x, y) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((y - y0) / step);
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    return land[j * nx + i] === 1;
  };
  const yPole = mercY(-84.9);
  const segs = [];
  for (const p of [...OL.land, ...OL.water]) {
    for (const r of ringsOf(p.pts)) {
      for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const [xa, ya] = r[b], [xb, yb] = r[a];
        const mx = (xa + xb) / 2, my = (ya + yb) / 2, dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy) || 1;
        const nxn = -dy / l, nyn = dx / l, e = 0.35;
        if (isLandAt(mx + nxn * e, my + nyn * e) && isLandAt(mx - nxn * e, my - nyn * e)) continue;
        if (ya < yPole && yb < yPole) continue;
        segs.push([xa, ya, xb, yb]);
      }
    }
  }
  const exactBand = (segList, bandW, write) => {
    const bs = 2, bnx = Math.ceil((nx * step) / bs), bny = Math.ceil((ny * step) / bs);
    const buckets = new Map();
    segList.forEach((sg, si) => {
      const xa = Math.min(sg[0], sg[2]) - bandW, xb = Math.max(sg[0], sg[2]) + bandW;
      const ya = Math.min(sg[1], sg[3]) - bandW, yb = Math.max(sg[1], sg[3]) + bandW;
      const i0 = Math.max(0, Math.floor((xa - x0) / bs)), i1 = Math.min(bnx - 1, Math.floor((xb - x0) / bs));
      const j0 = Math.max(0, Math.floor((ya - y0) / bs)), j1 = Math.min(bny - 1, Math.floor((yb - y0) / bs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * bnx + i;
        let l = buckets.get(k);
        if (!l) { l = []; buckets.set(k, l); }
        l.push(si);
      }
    });
    for (const [k, list] of buckets) {
      const bi = k % bnx, bj = (k - bi) / bnx;
      const ci0 = Math.floor((bi * bs) / step), ci1 = Math.min(nx - 1, Math.floor(((bi + 1) * bs) / step) - 1);
      const cj0 = Math.floor((bj * bs) / step), cj1 = Math.min(ny - 1, Math.floor(((bj + 1) * bs) / step) - 1);
      for (let j = cj0; j <= cj1; j++) {
        const y = y0 + (j + 0.5) * step;
        for (let i = ci0; i <= ci1; i++) {
          const x = x0 + (i + 0.5) * step;
          let best = Infinity;
          for (const si of list) {
            const [xa, ya, xb, yb] = segList[si];
            const dx = xb - xa, dy = yb - ya, l2 = dx * dx + dy * dy || 1e-12;
            const u = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / l2));
            const ex = xa + dx * u - x, ey = ya + dy * u - y, d2 = ex * ex + ey * ey;
            if (d2 < best) best = d2;
          }
          write(j * nx + i, x, y, best);
        }
      }
    }
  };
  exactBand(segs, band, (c, x, y, best) => {
    if (Math.abs(sd[c]) > band || best === Infinity) return;
    sd[c] = (land[c] ? -1 : 1) * Math.sqrt(best);
  });

  // the piece's own signed distance (- inside its ring), exact within pb of it
  const pb = o.piece?.band ?? 4;
  const psd = new Float32Array(N).fill(pb);
  if (o.piece) {
    const ring = o.piece.ring;
    const pSegs = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [p[0], p[1], q[0], q[1]]; });
    const b = polyBox(ring);
    for (let j = 0; j < ny; j++) {
      const y = y0 + (j + 0.5) * step;
      if (y < b.y0 - pb || y > b.y1 + pb) continue;
      for (let i = 0; i < nx; i++) {
        const x = x0 + (i + 0.5) * step;
        if (x < b.x0 - pb || x > b.x1 + pb) continue;
        if (inPoly(ring, x, y)) psd[j * nx + i] = -pb;
      }
    }
    exactBand(pSegs, pb, (c, x, y, best) => {
      if (best === Infinity) return;
      const dd = Math.sqrt(best);
      if (dd < pb) psd[c] = (psd[c] < 0 ? -1 : 1) * dd;
    });
  }

  // spread the hatch angle a few cells into the sea (filtering never blends in a stray value at the coast)
  for (let pass = 0; pass < 4; pass++) {
    const src = ang.slice();
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i;
      if (!Number.isNaN(src[c])) continue;
      const nb = [c - 1, c + 1, c - nx, c + nx].find((q) => !Number.isNaN(src[q]));
      if (nb !== undefined) ang[c] = src[nb];
    }
  }
  // crop to the sheet: x in [0, W), y in [bot, top)
  const ci0 = Math.round(pad / step), cj0 = Math.round(pad / step);
  const w = Math.round(W / step), h = Math.round((top - bot) / step);
  const dist = new Float32Array(w * h * 2), angle = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = (j + cj0) * nx + (i + ci0), q = j * w + i;
    dist[q * 2] = Math.max(-30, Math.min(30, sd[c]));
    dist[q * 2 + 1] = psd[c];
    angle[q] = Number.isNaN(ang[c]) ? 0 : ang[c];
  }
  return { w, h, step, dist, angle, segs: segs.length };
}

// ------------------------------------------------------------------------------------------------ misc
/** fingerprint(any JSON-able) -> 8-hex hash (Node and Chrome compute the same plan: compare these) */
export function fingerprint(obj) {
  return (hashString(JSON.stringify(obj)) >>> 0).toString(16).padStart(8, "0");
}
