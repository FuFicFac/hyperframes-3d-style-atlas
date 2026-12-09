// styles/region-lift/lift-plan.js — the Node-safe planner for "Region Lift". PURE: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera keys, framing checks, captions, SCORE).
//
// 1. COUNTRIES (all invented, seeded): seven Voronoi cells (one chosen country in the middle, six neighbours round it),
//    clipped to the map sheet; every cell edge is subdivided at 1 cm and pushed through ONE smooth domain warp
//    F(p) = p + D(p), so neighbouring countries share exactly the same wiggly border points.
// 2. COAST: a navy sea on the north-east side; the coast is a curve r = coastR(s) across the sheet (s along the coast,
//    r toward the sea), so land/sea is an exact test and the coast is one polyline.
// 3. RELIEF + TONE: soft low-frequency hills, ridged ranges in patches, a gentle tilt down to the sea, a dusty
//    sand albedo with rock patches (a satellite-image stand-in, kept low-frequency for the encoder).
// 4. THE CHOSEN PIECE: its warped polygon, a signed-distance field (+ inside), its label point (pole of inaccessibility).
// 5. RIVERS: steepest-descent traces on the relief plus a pull toward the piece's lowest-to-the-sea border point, from
//    seeded sources; tributaries stop where they meet an earlier river; everything ends at the piece's own border.
// 6. TOWNS: greedy seeded picks near the rivers, spaced apart and clear of the name plate.
// 7. NEIGHBOUR NAMES: a box per name that fits inside its own country, on land, near the middle of the map.
// 8. TIMES, camera keys, sound events and a fingerprint (Node == page).
import { fbm2 } from "../../kit/noise.js";
import { rng, clamp, ease, lerp, smoothstep } from "../../kit/time.js";

export const SEED = 180;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------ the sheet
// x = east, z = south (toward the opening camera), y = up. The land is a slab MAP.D thick whose top sits near y = top;
// the navy base (sea, and the floor of the hole) is the plane y = -D.
export const MAP = { x0: -7.4, x1: 7.4, z0: -7.4, z1: 7.4, cell: 0.025, D: 0.3, top: 0.035 };

// ------------------------------------------------------------------------------------------------ countries
export const COUNTRIES = {
  names: ["KAVRIN", "ODELA", "TRAVEN", "PESKO", "SORNA", "IRTAL", "MELKOR"], // 0 = the chosen country
  centre: [0.0, 0.0],
  ring: { r: 2.12, jr: 0.34, ja: 0.2, a0: 0.5, seed: SEED * 31 + 7 },
};
export const WARP = { amp: 0.23, scale: 1.2, oct: 5, seed: 1801, fine: { amp: 0.011, scale: 0.12, seed: 1802 }, step: 0.01 };

export function sites() {
  const C = COUNTRIES, R = rng(C.ring.seed);
  const out = [C.centre.slice()];
  for (let k = 0; k < 6; k++) {
    const a = C.ring.a0 + (k * TAU) / 6 + R.range(-C.ring.ja, C.ring.ja);
    const r = C.ring.r + R.range(-C.ring.jr, C.ring.jr);
    out.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return out;
}
/** the border warp F(p) = p + D(p) (smooth, small): applied to every subdivided cell edge */
export function warp(x, z) {
  const W = WARP, u = x / W.scale, v = z / W.scale, f = W.fine;
  const dx = fbm2(u + 13.1, v + 2.7, { seed: W.seed, octaves: W.oct }) - 0.5;
  const dz = fbm2(u + 4.9, v + 17.3, { seed: W.seed + 7, octaves: W.oct }) - 0.5;
  const ex = fbm2(x / f.scale + 1.3, z / f.scale + 6.1, { seed: f.seed, octaves: 2 }) - 0.5;
  const ez = fbm2(x / f.scale + 8.8, z / f.scale + 2.2, { seed: f.seed + 5, octaves: 2 }) - 0.5;
  return [x + 2 * W.amp * dx + 2 * f.amp * ex, z + 2 * W.amp * dz + 2 * f.amp * ez];
}
// Sutherland-Hodgman on a tagged polygon: each vertex carries the tag of the edge that LEAVES it (-1 = sheet edge)
function clipHalf(poly, m, n, tagNew) {
  const out = [], f = (p) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
  for (let k = 0; k < poly.length; k++) {
    const A = poly[k], B = poly[(k + 1) % poly.length], fa = f(A.p), fb = f(B.p);
    if (fa <= 0) out.push({ p: A.p, tag: A.tag });
    if ((fa <= 0) !== (fb <= 0)) {
      const u = fa / (fa - fb), P = [A.p[0] + (B.p[0] - A.p[0]) * u, A.p[1] + (B.p[1] - A.p[1]) * u];
      out.push({ p: P, tag: fa <= 0 ? tagNew : A.tag });
    }
  }
  return out;
}
function voronoiCells(S) {
  const M = MAP;
  return S.map((si, i) => {
    let poly = [{ p: [M.x0, M.z0], tag: -1 }, { p: [M.x1, M.z0], tag: -1 }, { p: [M.x1, M.z1], tag: -1 }, { p: [M.x0, M.z1], tag: -1 }];
    S.forEach((sj, j) => {
      if (j === i) return;
      const m = [(si[0] + sj[0]) / 2, (si[1] + sj[1]) / 2], n = [sj[0] - si[0], sj[1] - si[1]];
      poly = clipHalf(poly, m, n, j);
    });
    return poly;
  });
}
const subdivide = (a, b, step) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)), out = [];
  for (let k = 0; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  return out;
};
function buildCountries() {
  const S = sites(), cells = voronoiCells(S), shared = new Map(), borders = [];
  const polys = cells.map((cell, i) => {
    const out = [];
    for (let k = 0; k < cell.length; k++) {
      const A = cell[k], B = cell[(k + 1) % cell.length], j = A.tag;
      let pts;
      if (j >= 0) {
        const key = Math.min(i, j) + "-" + Math.max(i, j);
        if (!shared.has(key)) {
          const w = subdivide(A.p, B.p, WARP.step).map(([x, z]) => warp(x, z));
          shared.set(key, { from: i, pts: w });
          borders.push({ a: Math.min(i, j), b: Math.max(i, j), pts: w });
        }
        const e = shared.get(key);
        pts = e.from === i ? e.pts : e.pts.slice().reverse();
      } else pts = subdivide(A.p, B.p, 0.05).map(([x, z]) => warp(x, z));
      for (let q = 0; q < pts.length - 1; q++) out.push(pts[q]);
    }
    return out;
  });
  return { sites: S, cells, polys, borders };
}

// ------------------------------------------------------------------------------------------------ the coast
export const COAST = { n: [0.6, -0.8], off: 3.3, amp: 0.55, scale: 1.5, seed: 1805, oct: 5 };
const CT = [-COAST.n[1], COAST.n[0]]; // along the coast
export const coastR = (s) => COAST.off + 2 * COAST.amp * (fbm2(s / COAST.scale + 9.1, 3.7, { seed: COAST.seed, octaves: COAST.oct }) - 0.5);
/** + on land, - at sea (metres measured along the sea direction) */
export function landSD(x, z) {
  const s = x * CT[0] + z * CT[1], r = x * COAST.n[0] + z * COAST.n[1];
  return coastR(s) - r;
}
/** the coast as one polyline across the sheet (1 cm steps) */
export function coastLine() {
  const out = [], M = MAP;
  for (let s = -12; s <= 12; s += 0.01) {
    const r = coastR(s), x = s * CT[0] + r * COAST.n[0], z = s * CT[1] + r * COAST.n[1];
    if (x > M.x0 - 0.05 && x < M.x1 + 0.05 && z > M.z0 - 0.05 && z < M.z1 + 0.05) out.push([x, z]);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ relief and tone
export const RELIEF = {
  hills: { amp: 0.03, scale: 1.7, seed: 1811 },
  ridge: { amp: 0.06, scale: 0.7, seed: 1813, mask: { scale: 2.4, seed: 1817, lo: 0.47, hi: 0.68 } },
  detail: { amp: 0.006, scale: 0.21, seed: 1819 },
  tilt: 0.012,            // metres lower per metre toward the sea
  beach: { drop: 0.02, width: 0.45 },
};
function reliefParts(x, z) {
  const R = RELIEF;
  const b = fbm2(x / R.hills.scale + 11.3, z / R.hills.scale + 4.1, { seed: R.hills.seed, octaves: 4 }) - 0.5;
  const rr = fbm2(x / R.ridge.scale + 2.2, z / R.ridge.scale + 7.9, { seed: R.ridge.seed, octaves: 4 });
  const ridge = 1 - Math.abs(2 * rr - 1);
  const mask = smoothstep(R.ridge.mask.lo, R.ridge.mask.hi, fbm2(x / R.ridge.mask.scale + 5.3, z / R.ridge.mask.scale + 1.9, { seed: R.ridge.mask.seed, octaves: 2 }));
  const d = fbm2(x / R.detail.scale + 0.7, z / R.detail.scale + 3.3, { seed: R.detail.seed, octaves: 2 }) - 0.5;
  const r = x * COAST.n[0] + z * COAST.n[1];
  const c = landSD(x, z);
  const h = MAP.top + 2 * R.hills.amp * b + R.ridge.amp * mask * ridge * ridge * ridge + 2 * R.detail.amp * d
    - R.tilt * r - R.beach.drop * (1 - smoothstep(0, R.beach.width, c));
  return { h, ridge, mask, b, c };
}
/** height of the land's top surface (m) */
export const heightAt = (x, z) => reliefParts(x, z).h;
/** surface normal from central differences (the same everywhere it is used, so seams match) */
export function normalAt(x, z, e = 0.01) {
  const hx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), hz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  const l = Math.hypot(hx, 1, hz);
  return [-hx / l, 1 / l, -hz / l];
}
/** albedo controls: tone 0..1 (dark warm sand .. pale dust) and rock 0..1 (grey-brown ridges) */
function toneFrom(x, z, P) {
  const a = fbm2(x / 1.15 + 3.1, z / 1.15 + 8.4, { seed: 1821, octaves: 3 }) - 0.5;
  const b = fbm2(x / 0.4 + 1.7, z / 0.4 + 5.2, { seed: 1823, octaves: 2 }) - 0.5;
  const tone = clamp(0.52 + 1.5 * a + 0.6 * b + 2.2 * (P.h - MAP.top));
  const rock = clamp(P.mask * P.ridge * P.ridge * 1.3);
  return { tone, rock };
}
export const toneAt = (x, z) => toneFrom(x, z, reliefParts(x, z));
/** one call per mesh vertex: { h, tone, rock, land } (land = landSD) */
export function sampleAt(x, z) {
  const P = reliefParts(x, z), T = toneFrom(x, z, P);
  return { h: P.h, tone: T.tone, rock: T.rock, land: P.c };
}

// ------------------------------------------------------------------------------------------------ polygon fields
/** polyField(poly closed) -> { sd(x,z) (+ inside, |d| clamped to reach), inside(x,z), dist(x,z), bbox } */
export function polyField(poly, { cell = 0.1, reach = 0.45, band = 0.02 } = {}) {
  const n = poly.length, ax = new Float64Array(n), az = new Float64Array(n), bx = new Float64Array(n), bz = new Float64Array(n);
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    ax[i] = a[0]; az[i] = a[1]; bx[i] = b[0]; bz[i] = b[1];
    minX = Math.min(minX, a[0]); maxX = Math.max(maxX, a[0]); minZ = Math.min(minZ, a[1]); maxZ = Math.max(maxZ, a[1]);
  }
  const bbox = [minX, minZ, maxX, maxZ];
  // inside: bands of segments by z
  const nb = Math.ceil((maxZ - minZ) / band) + 1, bands = Array.from({ length: nb }, () => []);
  for (let s = 0; s < n; s++) {
    const b0 = Math.max(0, Math.floor((Math.min(az[s], bz[s]) - minZ) / band)), b1 = Math.min(nb - 1, Math.floor((Math.max(az[s], bz[s]) - minZ) / band));
    for (let b = b0; b <= b1; b++) bands[b].push(s);
  }
  const inside = (x, z) => {
    if (z < minZ || z > maxZ || x < minX || x > maxX) return false;
    const L = bands[Math.min(nb - 1, Math.floor((z - minZ) / band))];
    let c = 0;
    for (const s of L) {
      if ((az[s] <= z && bz[s] > z) || (bz[s] <= z && az[s] > z)) {
        if (ax[s] + ((z - az[s]) / (bz[s] - az[s])) * (bx[s] - ax[s]) < x) c++;
      }
    }
    return (c & 1) === 1;
  };
  // distance: buckets of segments within reach
  const gx0 = minX - reach, gz0 = minZ - reach, gnx = Math.ceil((maxX - minX + 2 * reach) / cell), gnz = Math.ceil((maxZ - minZ + 2 * reach) / cell);
  const cells = Array.from({ length: gnx * gnz }, () => []);
  for (let s = 0; s < n; s++) {
    const i0 = Math.max(0, Math.floor((Math.min(ax[s], bx[s]) - reach - gx0) / cell)), i1 = Math.min(gnx - 1, Math.floor((Math.max(ax[s], bx[s]) + reach - gx0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(az[s], bz[s]) - reach - gz0) / cell)), j1 = Math.min(gnz - 1, Math.floor((Math.max(az[s], bz[s]) + reach - gz0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * gnx + i].push(s);
  }
  const dist = (x, z) => {
    const i = Math.floor((x - gx0) / cell), j = Math.floor((z - gz0) / cell);
    if (i < 0 || j < 0 || i >= gnx || j >= gnz) return reach;
    let best = reach * reach;
    for (const s of cells[j * gnx + i]) {
      const vx = bx[s] - ax[s], vz = bz[s] - az[s], L = vx * vx + vz * vz;
      const u = L > 0 ? clamp(((x - ax[s]) * vx + (z - az[s]) * vz) / L) : 0;
      const dx = x - ax[s] - u * vx, dz = z - az[s] - u * vz, d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  };
  return { inside, dist, sd: (x, z) => (inside(x, z) ? 1 : -1) * dist(x, z), bbox };
}
/** nearest distance from (x, z) to a list of polylines (linear scan; planner use only) */
function nearest(lines, x, z) {
  let best = Infinity, bp = null;
  for (const L of lines) for (let i = 0; i < L.length - 1; i++) {
    const [ax, az] = L[i], [bx, bz] = L[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    const u = l2 > 0 ? clamp(((x - ax) * vx + (z - az) * vz) / l2) : 0;
    const px = ax + u * vx, pz = az + u * vz, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bp = [px, pz]; }
  }
  return { d: best, p: bp };
}
function resample(pts, step) {
  const out = [pts[0].slice()];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    let s = step - carry;
    while (s <= L) { out.push([ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L]); s += step; }
    carry = L - (s - step);
  }
  const last = pts[pts.length - 1];
  const e = out[out.length - 1];
  if (Math.hypot(last[0] - e[0], last[1] - e[1]) > step * 0.25) out.push(last.slice()); else out[out.length - 1] = last.slice();
  return out;
}
function chaikin(pts, it = 2) {
  let p = pts;
  for (let k = 0; k < it; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      q.push([0.75 * ax + 0.25 * bx, 0.75 * az + 0.25 * bz], [0.25 * ax + 0.75 * bx, 0.25 * az + 0.75 * bz]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
export const pathLength = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };

// ------------------------------------------------------------------------------------------------ rivers and towns
export const RIVERS = { n: 4, alpha: 0.06, step: 0.01, eps: 0.012, mom: 0.78, join: 0.024, srcSD: 0.2, srcGrid: 0.03, minFromExit: 0.75, minApart: 0.5, maxSteps: 900 };
export const TOWNS = { n: 6, grid: 0.02, minSD: 0.15, spacing: 0.4, plateMargin: 0.07, near: 0.085, offRiver: 0.05, seed: 1831 };
// the floating name plate: where it stands, the ground it hides from the push-in and final cameras must hold no river
// (and no town). The footprint is a band behind the plate as seen from each of those bearings.
export const PLATE = { w: 0.7, h: 0.23, above: 0.15, minSD: 0.46, grid: 0.03, lateral: 0.37, front: 0.06, back: 0.3, views: [-0.78, -0.23], pull: 0.5 };
export const NAMES = { cap: 0.25, charW: 0.64, track: 0.2, margin: 0.1, coast: 0.14, grid: 0.05, view: [3.4, 2.4], viewOff: [0.3, 0.15], pull: 0.3 };
export const nameBox = (name) => {
  const N = NAMES, n = name.length;
  return { w: 1.04 * N.cap * (N.charW * n + N.track * (n - 1)), h: N.cap * 1.3 };
};

function buildPiece(C) {
  const poly = C.polys[0];
  const F = polyField(poly, { cell: 0.08, reach: 0.5 });
  let cx = 0, cz = 0;
  for (const [x, z] of poly) { cx += x; cz += z; }
  cx /= poly.length; cz /= poly.length;
  // label point: the most interior point (2 cm search)
  const [bx0, bz0, bx1, bz1] = F.bbox;
  let label = [cx, cz], best = -1;
  for (let z = bz0; z <= bz1; z += 0.02) for (let x = bx0; x <= bx1; x += 0.02) {
    const d = F.sd(x, z) - 0.25 * Math.hypot(x - cx, z - cz);
    if (d > best) { best = d; label = [x, z]; }
  }
  return { poly, F, centroid: [cx, cz], label, bbox: F.bbox };
}

function buildRivers(P) {
  const R = RIVERS, F = P.F;
  // the exit: the border point nearest the sea
  let E = P.poly[0], eBest = Infinity;
  for (const p of P.poly) { const s = landSD(p[0], p[1]); if (s < eBest) { eBest = s; E = p; } }
  // the field a river descends: the relief plus a pull toward its goal (the exit for the main river, the nearest
  // earlier river for a tributary); gradient = relief gradient (central differences) + alpha * unit vector from the goal
  const rivers = [];
  const goal = (x, z) => (rivers.length ? nearest(rivers.map((r) => r.pts), x, z).p : E);
  const [bx0, bz0, bx1, bz1] = P.bbox;
  const cand = [];
  for (let z = bz0; z <= bz1; z += R.srcGrid) for (let x = bx0; x <= bx1; x += R.srcGrid) if (F.sd(x, z) >= R.srcSD) cand.push([x, z]);
  const trace = (src) => {
    const pts = [src];
    let x = src[0], z = src[1];
    let g0 = goal(x, z), dx = g0[0] - x, dz = g0[1] - z, l = Math.hypot(dx, dz);
    dx /= l; dz /= l;
    let end = "border", join = null;
    for (let k = 0; k < R.maxSteps; k++) {
      const q = goal(x, z), qd = Math.max(1e-6, Math.hypot(x - q[0], z - q[1]));
      const gx = (heightAt(x + R.eps, z) - heightAt(x - R.eps, z)) / (2 * R.eps) + (R.alpha * (x - q[0])) / qd;
      const gz = (heightAt(x, z + R.eps) - heightAt(x, z - R.eps)) / (2 * R.eps) + (R.alpha * (z - q[1])) / qd;
      const gl = Math.hypot(gx, gz);
      const ux = gl > 1e-9 ? -gx / gl : dx, uz = gl > 1e-9 ? -gz / gl : dz;
      dx = R.mom * dx + (1 - R.mom) * ux; dz = R.mom * dz + (1 - R.mom) * uz;
      l = Math.hypot(dx, dz); dx /= l; dz /= l;
      const nx = x + dx * R.step, nz = z + dz * R.step;
      if (F.sd(nx, nz) < 0) {
        // exact border crossing by bisection
        let lo = 0, hi = 1;
        for (let w = 0; w < 40; w++) { const m = (lo + hi) / 2; if (F.sd(x + dx * R.step * m, z + dz * R.step * m) >= 0) lo = m; else hi = m; }
        pts.push([x + dx * R.step * lo, z + dz * R.step * lo]);
        end = "border";
        break;
      }
      x = nx; z = nz;
      pts.push([x, z]);
      if (rivers.length && pts.length > 8) {
        const nr = nearest(rivers.map((r) => r.pts), x, z);
        if (nr.d < R.join) { pts.push(nr.p); end = "join"; join = nr.p; break; }
      }
      if (k === R.maxSteps - 1) throw new Error("lift-plan: a river never reached the border or another river");
    }
    const sm = resample(chaikin(resample(pts, 0.02), 3), R.step);
    if (join) sm[sm.length - 1] = join.slice();
    return { pts: sm, end, len: pathLength(sm) };
  };
  for (let k = 0; k < R.n; k++) {
    let src = null, sBest = -Infinity;
    for (const c of cand) {
      const dE = Math.hypot(c[0] - E[0], c[1] - E[1]);
      if (dE < R.minFromExit) continue;
      let score;
      if (!rivers.length) score = dE + 0.8 * heightAt(c[0], c[1]);
      else {
        const dr = nearest(rivers.map((r) => r.pts), c[0], c[1]).d;
        if (dr < R.minApart) continue;
        score = dr + 0.15 * F.sd(c[0], c[1]);
      }
      if (score > sBest) { sBest = score; src = c; }
    }
    if (!src) break;
    rivers.push(trace(src));
  }
  if (rivers.length < 3) throw new Error(`lift-plan: only ${rivers.length} rivers`);
  return { E, rivers };
}

/** is (x, z) inside the plate's hidden footprint (as seen from any of PLATE.views), grown by `m` metres? */
export function plateHides(anchor, x, z, m = 0) {
  const Q = PLATE, dx = x - anchor[0], dz = z - anchor[1];
  for (const az of Q.views) {
    const ax = -Math.sin(az), azz = -Math.cos(az);           // away from the camera
    const along = dx * ax + dz * azz, across = -dx * azz + dz * ax;
    if (Math.abs(across) <= Q.lateral + m && along >= -Q.front - m && along <= Q.back + m) return true;
  }
  return false;
}
function buildPlate(P, RV) {
  const Q = PLATE, F = P.F, lines = RV.rivers.map((r) => r.pts);
  const pts = lines.flat();
  const [bx0, bz0, bx1, bz1] = P.bbox;
  let best = null, bs = -Infinity;
  for (let z = bz0; z <= bz1; z += Q.grid) for (let x = bx0; x <= bx1; x += Q.grid) {
    const sd = F.sd(x, z);
    if (sd < Q.minSD) continue;
    let hits = 0;
    for (const p of pts) if (plateHides([x, z], p[0], p[1], 0.03)) hits++;
    const score = -hits - Q.pull * Math.hypot(x - P.centroid[0], z - P.centroid[1]) + 0.2 * Math.min(sd, 0.6);
    if (score > bs) { bs = score; best = { c: [x, z], hits, sd }; }
  }
  if (!best) throw new Error("lift-plan: no room for the name plate");
  return best;
}

function buildTowns(P, RV, plate) {
  const T = TOWNS, F = P.F, Rg = rng(T.seed), lines = RV.rivers.map((r) => r.pts);
  const [bx0, bz0, bx1, bz1] = P.bbox, cand = [];
  for (let z = bz0; z <= bz1; z += T.grid) for (let x = bx0; x <= bx1; x += T.grid) {
    if (F.sd(x, z) < T.minSD) continue;
    if (plateHides(plate.c, x, z, T.plateMargin)) continue;
    const d = nearest(lines, x, z).d;
    if (d < T.offRiver) continue;
    cand.push({ p: [x, z], score: -Math.abs(d - T.near) * 3 + 0.08 * Rg.next() });
  }
  cand.sort((a, b) => b.score - a.score || a.p[0] - b.p[0] || a.p[1] - b.p[1]);
  const towns = [];
  for (const c of cand) {
    if (towns.length >= T.n) break;
    if (towns.some((t) => Math.hypot(t.p[0] - c.p[0], t.p[1] - c.p[1]) < T.spacing)) continue;
    towns.push({ p: c.p });
  }
  if (towns.length < T.n) throw new Error(`lift-plan: only ${towns.length} towns fit`);
  // the capital: the town nearest the piece's middle; pop order sweeps round the piece from the west
  let cap = 0, cb = Infinity;
  towns.forEach((t, i) => { const d = Math.hypot(t.p[0] - P.centroid[0], t.p[1] - P.centroid[1]); if (d < cb) { cb = d; cap = i; } });
  towns.forEach((t, i) => { t.capital = i === cap; t.ang = Math.atan2(t.p[1] - P.centroid[1], t.p[0] - P.centroid[0]); });
  const a0 = Math.PI; // west
  const key = (t) => ((t.ang - a0 + 3 * TAU) % TAU);
  return towns.sort((a, b) => key(a) - key(b)).map((t, k) => ({ p: t.p, capital: t.capital, k }));
}

function buildNames(C, P) {
  const N = NAMES, out = [];
  const fields = C.polys.map((p, i) => (i === 0 ? P.F : polyField(p, { cell: 0.12, reach: 0.4 })));
  const vc = [P.centroid[0] + N.viewOff[0], P.centroid[1] + N.viewOff[1]];
  for (let k = 0; k < C.polys.length; k++) {
    const name = COUNTRIES.names[k], box = nameBox(name);
    if (k === 0) { out.push({ k, name, c: P.label.slice(), w: box.w, h: box.h, clear: P.F.sd(...P.label) }); continue; }
    const Fk = fields[k];
    let best = null, bs = -Infinity;
    for (let z = vc[1] - N.view[1]; z <= vc[1] + N.view[1]; z += N.grid) for (let x = vc[0] - N.view[0]; x <= vc[0] + N.view[0]; x += N.grid) {
      if (!Fk.inside(x, z)) continue;
      let clear = Infinity;
      for (let a = 0; a <= 6 && clear >= N.margin; a++) for (let b = 0; b <= 2; b++) {
        const px = x + (a / 6 - 0.5) * box.w, pz = z + (b / 2 - 0.5) * box.h;
        const sd = Fk.sd(px, pz), ls = landSD(px, pz);
        clear = Math.min(clear, sd, ls - N.coast + N.margin);
        if (clear < N.margin) break;
      }
      if (clear < N.margin) continue;
      const score = Math.min(clear, 0.35) - N.pull * Math.hypot(x - vc[0], z - vc[1]);
      if (score > bs) { bs = score; best = { k, name, c: [x, z], w: box.w, h: box.h, clear }; }
    }
    if (!best) throw new Error(`lift-plan: no room for the name ${name}`);
    out.push(best);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the plan (built once)
let PLAN = null;
export function plan() {
  if (PLAN) return PLAN;
  const C = buildCountries();
  const P = buildPiece(C);
  // the chosen country must be landlocked and well clear of the sea
  let minLand = Infinity;
  for (const [x, z] of P.poly) minLand = Math.min(minLand, landSD(x, z));
  if (minLand < 0.45) throw new Error(`lift-plan: the chosen country comes within ${minLand.toFixed(2)} m of the sea`);
  const RV = buildRivers(P);
  const plate = buildPlate(P, RV);
  const towns = buildTowns(P, RV, plate);
  const names = buildNames(C, P);
  // border lines to draw: every shared edge, clipped to land
  const borderLines = [];
  for (const b of C.borders) {
    let cur = [];
    for (const p of b.pts) {
      if (landSD(p[0], p[1]) > 0.004) cur.push(p);
      else { if (cur.length > 1) borderLines.push({ a: b.a, b: b.b, pts: cur }); cur = []; }
    }
    if (cur.length > 1) borderLines.push({ a: b.a, b: b.b, pts: cur });
  }
  PLAN = { countries: C, piece: P, rivers: RV.rivers, exit: RV.E, plate, towns, names, borderLines, coast: coastLine(), minLand };
  return PLAN;
}

// ------------------------------------------------------------------------------------------------ the timeline
export const BEAT_T = [0, 3, 6, 9, 12];
export const TIMES = {
  names: { t0: 0.08, step: 0.11, dur: 0.55 },   // neighbour names fade up one by one (motion in the first second)
  pick: { t0: 3.0, dur: 0.5 },                  // the chosen border thickens and turns terracotta
  ownName: { t0: 3.0, dur: 0.3 },               // its set-in name fades as the plate pops
  plate: { t0: 3.12, dur: 0.38 },               // the cream name plate pops in (outBack)
  lift: { t0: 6.0, t1: 7.75, h: 0.95 },         // the piece rises (outSine: moving at once, easing to a hover)
  dim: { t0: 6.0, t1: 7.0, k: 1 },              // the rest of the map dims toward its own grey
  wash: { t0: 6.05, t1: 7.05, top: 0.92, end: 0.78 }, // the piece washes toward cream-white (kept at `end` after it seats)
  rim: { t0: 6.12, t1: 6.55, out0: 12.55, out1: 12.95 }, // the amber rim of the hole
  rivers: { t0: 9.0, dur: 1.9 },                // all rivers draw at one even speed (the longest takes dur)
  towns: { t0: 9.06, step: 0.27, dur: 0.32 },   // town dots pop in a sweep
  lower: { t0: 12.0, t1: 13.3 },                // the piece sets back into its hole (lands with a little speed)
  bright: { t0: 12.85, t1: 13.85 },             // the region re-brightens
};
const landEase = (u) => u * (1.6 - 0.6 * u); // starts at speed 1.6, lands at 0.4 (a soft seat-in thud)
/** lift height of the piece (m) at t */
export function liftAt(t) {
  const L = TIMES.lift, W = TIMES.lower;
  if (t < L.t0) return 0;
  if (t < W.t0) return L.h * ease.outSine(clamp((t - L.t0) / (L.t1 - L.t0)));
  return L.h * (1 - landEase(clamp((t - W.t0) / (W.t1 - W.t0))));
}
/** dimming of the rest of the map 0..1 */
export function dimAt(t) {
  const D = TIMES.dim, B = TIMES.bright;
  return D.k * ease.outSine(clamp((t - D.t0) / (D.t1 - D.t0))) * (1 - ease.inOutSine(clamp((t - B.t0) / (B.t1 - B.t0))));
}
/** wash of the piece toward cream 0..1 */
export function washAt(t) {
  const W = TIMES.wash, B = TIMES.bright;
  const up = ease.inOutSine(clamp((t - W.t0) / (W.t1 - W.t0)));
  return up * lerp(W.top, W.end, ease.inOutSine(clamp((t - B.t0) / (B.t1 - B.t0))));
}
/** chosen border: 0 = hairline like the rest, 1 = thick terracotta */
export const pickAt = (t) => ease.outSine(clamp((t - TIMES.pick.t0) / TIMES.pick.dur));
/** the chosen country's own set-in name: fades up in the middle of the neighbours' sequence (one of the crowd), then
 *  fades out as the plate pops */
export const OWN_NAME_SLOT = 3.5;
export const ownNameAt = (t) => nameAt(OWN_NAME_SLOT, t) * (1 - ease.inOutSine(clamp((t - TIMES.ownName.t0) / TIMES.ownName.dur)));
/** plate scale (outBack pop) */
export const plateAt = (t) => (t < TIMES.plate.t0 ? 0 : ease.outBack(clamp((t - TIMES.plate.t0) / TIMES.plate.dur)));
/** neighbour name k (1..6) strength */
export const nameAt = (k, t) => ease.outCubic(clamp((t - TIMES.names.t0 - (k - 1) * TIMES.names.step) / TIMES.names.dur));
/** amber rim width 0..1 */
export function rimAt(t) {
  const R = TIMES.rim;
  return ease.outSine(clamp((t - R.t0) / (R.t1 - R.t0))) * (1 - ease.inOutSine(clamp((t - R.out0) / (R.out1 - R.out0))));
}
/** river k draw progress 0..1 (even speed: one metres-per-second for every river) */
export function riverAt(k, t, lens) {
  const T = TIMES.rivers, v = Math.max(...lens) / T.dur;
  return clamp((t - T.t0) / (lens[k] / v));
}
/** town k pop scale */
export const townAt = (k, t) => (t < TIMES.towns.t0 + k * TIMES.towns.step ? 0 : ease.outBack(clamp((t - TIMES.towns.t0 - k * TIMES.towns.step) / TIMES.towns.dur)));

// ------------------------------------------------------------------------------------------------ the camera
// Oblique from the south (55-57 deg above the table), a slow drift, a push to the chosen country, an orbit of about a
// quarter turn (to the west-south-west, so the sunlit west face of the rising slab and the hole face the camera) while
// it lifts, a push in on the raised slab, then a pull back to a wide that ends near the opening bearing.
export const SHOTS = [
  { t: 0.0, off: [-0.1, 0.0, 0.42], az: 0.07, el: 0.99, d: 7.6 },
  { t: 3.0, off: [-0.12, 0.0, 0.38], az: 0.02, el: 0.99, d: 7.3, ease: "linear" },
  { t: 5.85, off: [-0.2, 0.04, 0.32], az: -0.04, el: 0.98, d: 6.5, ease: "inOutSine" },
  { t: 6.0, off: [-0.2, 0.04, 0.32], az: -0.045, el: 0.98, d: 6.48, ease: "linear" },
  { t: 8.9, off: [-0.13, 0.42, -0.4], az: -1.3, el: 0.84, d: 7.1, ease: "inOutSine" },   // the orbit: ~72 deg
  { t: 9.0, off: [-0.13, 0.42, -0.4], az: -1.302, el: 0.84, d: 7.08, ease: "linear" },
  { t: 11.0, off: [-0.5, 0.8, -0.04], az: -0.8, el: 1.02, d: 5.9, ease: "inOutSine" },   // push in (swinging back)
  { t: 12.0, off: [-0.5, 0.8, -0.04], az: -0.77, el: 1.02, d: 5.82, ease: "linear" },
  { t: 14.45, off: [-0.12, 0.04, 0.34], az: -0.24, el: 0.99, d: 6.7, ease: "inOutSine" }, // pull back to the wide
  { t: 15.0, off: [-0.12, 0.04, 0.34], az: -0.23, el: 0.99, d: 6.65, ease: "linear" },
];
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export function cameraKeys(fov = 30) {
  const c = plan().piece.centroid;
  return SHOTS.map((S) => {
    const tx = c[0] + S.off[0], ty = S.off[1], tz = c[1] + S.off[2], ce = Math.cos(S.el);
    const pos = [tx + S.d * Math.sin(S.az) * ce, ty + S.d * Math.sin(S.el), tz + S.d * Math.cos(S.az) * ce].map(r5);
    return { t: S.t, pos, target: [r5(tx), r5(ty), r5(tz)], fov, ease: S.ease ?? "inOutSine", path: "arc" };
  });
}

// ------------------------------------------------------------------------------------------------ sound events
/** planEvents() -> [{ kind, t, k?, dur? }] — every cue from the same plan as the picture */
export function planEvents() {
  const T = TIMES, ev = [], p = plan();
  ev.push({ kind: "drift", t: 0.02 });
  for (let k = 1; k < 7; k++) ev.push({ kind: "name", k, t: T.names.t0 + (k - 1) * T.names.step });
  ev.push({ kind: "name", k: 0, t: T.names.t0 + (OWN_NAME_SLOT - 1) * T.names.step });
  ev.push({ kind: "pick", t: T.pick.t0, dur: T.pick.dur });
  ev.push({ kind: "plate", t: T.plate.t0 });
  ev.push({ kind: "lift", t: T.lift.t0, dur: T.lift.t1 - T.lift.t0 });
  ev.push({ kind: "orbit", t: SHOTS[3].t, dur: SHOTS[4].t - SHOTS[3].t });
  ev.push({ kind: "hover", t: T.lift.t1 - 0.25 });
  ev.push({ kind: "push", t: SHOTS[5].t, dur: SHOTS[6].t - SHOTS[5].t });
  const lens = p.rivers.map((r) => r.len), v = Math.max(...lens) / T.rivers.dur;
  p.rivers.forEach((r, k) => ev.push({ kind: "river", k, t: T.rivers.t0 + 0.01 * k, dur: r.len / v }));
  p.towns.forEach((tw) => ev.push({ kind: tw.capital ? "capital" : "town", k: tw.k, t: T.towns.t0 + tw.k * T.towns.step }));
  ev.push({ kind: "lower", t: T.lower.t0, dur: T.lower.t1 - T.lower.t0 });
  ev.push({ kind: "pull", t: SHOTS[7].t, dur: SHOTS[8].t - SHOTS[7].t });
  ev.push({ kind: "seat", t: T.lower.t1 });
  ev.push({ kind: "bright", t: T.bright.t0 + 0.1 });
  return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind) || (a.k ?? 0) - (b.k ?? 0));
}

// ------------------------------------------------------------------------------------------------ fingerprint
/** fingerprint of the plan (Node and the page must agree) */
export function fingerprint() {
  const p = plan(), parts = [p.piece.poly.length, p.rivers.length, p.towns.length, p.borderLines.length, p.coast.length];
  for (let i = 0; i < p.piece.poly.length; i += 23) parts.push(p.piece.poly[i].map((v) => v.toFixed(4)).join(","));
  for (const r of p.rivers) parts.push(r.pts.length, r.end, r.len.toFixed(4), r.pts[0].map((v) => v.toFixed(4)).join(","));
  for (const t of p.towns) parts.push(t.p.map((v) => v.toFixed(4)).join(","), t.capital ? "C" : "t");
  for (const n of p.names) parts.push(n.name, n.c.map((v) => v.toFixed(3)).join(","));
  parts.push(p.piece.label.map((v) => v.toFixed(3)).join(","), p.plate.c.map((v) => v.toFixed(3)).join(","), p.plate.hits);
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
