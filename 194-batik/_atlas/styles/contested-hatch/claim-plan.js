// styles/contested-hatch/claim-plan.js — the Node-safe planner for "Contested Hatch". PURE: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera keys, framing check, captions, SCORE).
//
// 1. GEOGRAPHY (all invented, seeded): a relief-paper map sheet with a north coast. Two countries, VESKA to the west
//    and ORLAN to the east, with one lens-shaped valley between them. The valley outline is two seeded arcs (west and
//    east) that meet in a north tip and a south tip; the west/east border leaves each tip as a wiggly line. A river runs
//    the length of the valley and out to the north sea.
// 2. RELIEF: a height field in metres: two mountain ranges (Gaussian crests + ridged noise), rolling hills, a low flat
//    valley floor eased in by the valley's signed distance, a river channel, and a small coast step (the land sits a
//    couple of centimetres proud of the paper).
// 3. REGIONS: signed distances to the valley outline (+ inside) and to the west/east border (+ east), and the coast.
// 4. FLOODS: two multi-source Dijkstra runs on a 2 cm grid over the valley: green arrival from every VESKA cell, orange
//    arrival from every ORLAN cell, cost = step x (1 + height term + seeded noise), so each front spills along the low
//    floor first and has an irregular edge. Normalised to 0..1; the picture compares them with a front value f(t).
// 5. STRIPES: band = floor((x + z) / P) mod 2 in MAP space (stable under the camera), P chosen so the valley is about
//    nine bands across. The diagonal wipe runs along q = (x - z) / sqrt 2, perpendicular to the stripes.
// 6. TIMES, camera keys, the two angled plates, the events the SCORE is built from, and a fingerprint (Node == page).
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, smoothstep, lerp } from "../../kit/time.js";

export const SEED = 179;

// ------------------------------------------------------------------------------------------------ the sheet
export const MAP = {
  x0: -4.4, x1: 4.4, z0: -3.2, z1: 3.0, // the paper sheet (m); x = east, z = south (toward the camera)
  cell: 0.016,                         // mesh grid (m)
  landBase: 0.022,                     // the land sits this proud of the paper
  coast: { z: -1.74, amp: 0.13, freq: 0.95, phase: 0.4, wig: 0.17, scale: 0.62, seed: 1797 },
};

// ------------------------------------------------------------------------------------------------ the valley
// A star-shaped outline around the centre: an ellipse (wider to the east) with a pointed tip at the north and south
// ends where the west/east border attaches, its radius perturbed by periodic seeded noise so the edge reads as a real
// border (bays and headlands), not a geometric oval. The inside test is exact per 1 mm row (crossing lists).
export const VALLEY = {
  c: [0.02, 0.04],         // centre (x, z)
  rz: 0.98,                // half-height N-S (m), before the tips
  rxW: 1.18, rxE: 1.32,    // half-widths west / east
  tip: { amp: 0.15, w: 0.2 },                                // pointed ends (north and south), fraction of radius
  wiggle: { amp: 0.085, ring: 1.6, seed: 1791, fine: 0.035, ringF: 4.2, seedF: 1792 },
  n: 400,                  // outline samples
};
const V = VALLEY;
const angGauss = (a, w) => { const d = Math.atan2(Math.sin(a), Math.cos(a)); return Math.exp(-0.5 * (d / w) * (d / w)); };
function valleyR(phi) {
  const W = V.wiggle, cx = Math.cos(phi), sz = Math.sin(phi);
  const n1 = fbm2(W.ring * cx + 11.3, W.ring * sz + 7.9, { seed: W.seed, octaves: 3, period: 4096 }) - 0.5;
  const n2 = fbm2(W.ringF * cx + 5.1, W.ringF * sz + 2.3, { seed: W.seedF, octaves: 2, period: 4096 }) - 0.5;
  // keep the tips clean so the border meets them at a point
  const tipK = angGauss(phi + Math.PI / 2, V.tip.w) + angGauss(phi - Math.PI / 2, V.tip.w);
  return 1 + V.tip.amp * tipK + (1 - 0.8 * tipK) * (2 * W.amp * n1 + 2 * W.fine * n2);
}
/** outline point at polar angle phi (phi = -pi/2 is the north tip, z = south) */
function valleyPoint(phi) {
  const r = valleyR(phi), cx = Math.cos(phi);
  return [V.c[0] + (cx >= 0 ? V.rxE : V.rxW) * cx * r, V.c[1] + V.rz * Math.sin(phi) * r];
}
/** the closed outline, clockwise seen from above (east arc first) starting at the north tip */
export function valleyOutline() {
  const pts = [];
  for (let k = 0; k < V.n; k++) pts.push(valleyPoint(-Math.PI / 2 + (2 * Math.PI * k) / V.n));
  pts.push(pts[0].slice());
  return pts;
}
const OUTLINE = valleyOutline();
export const tipN = () => OUTLINE[0].slice();
export const tipS = () => OUTLINE[V.n / 2].slice();
// exact inside test: for 1 mm rows, the sorted x where the outline crosses the row
const ROWS = (() => {
  let z0 = Infinity, z1 = -Infinity;
  for (const [, z] of OUTLINE) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const dz = 0.001, n = Math.ceil((z1 - z0) / dz) + 1, rows = [];
  for (let j = 0; j < n; j++) {
    const z = z0 + j * dz, xs = [];
    for (let i = 0; i < OUTLINE.length - 1; i++) {
      const [ax, az] = OUTLINE[i], [bx, bz] = OUTLINE[i + 1];
      if ((az <= z && bz > z) || (bz <= z && az > z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    rows.push(xs.sort((a, b) => a - b));
  }
  return { z0, z1, dz, rows };
})();
export function insideValley(x, z) {
  if (z <= ROWS.z0 || z >= ROWS.z1) return false;
  const xs = ROWS.rows[Math.round((z - ROWS.z0) / ROWS.dz)];
  let c = 0;
  for (const v of xs) if (v < x) c++;
  return (c & 1) === 1;
}
/** the valley's centre line (tip to tip, straight): which side of it an outside point lies on decides west/east */
export const valleyCX = (z) => {
  const a = tipN(), b = tipS();
  return lerp(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1])));
};

// ------------------------------------------------------------------------------------------------ the west/east border
export const BORDER = { wig: 0.26, scale: 0.36, seed: 1793, leanN: -0.18, leanS: 0.14 };
/** x of the west/east border at z (outside the valley's z-range it is the border line; inside it is the valley's centre line) */
export function borderX(z) {
  const zt = tipN()[1], zb = tipS()[1];
  if (z >= zt && z <= zb) return valleyCX(z);
  const tip = z < zt ? zt : zb, d = Math.abs(z - tip);
  const ramp = smoothstep(0, 0.4, d);
  const n = fbm2(z / BORDER.scale + 41.3, 5.5, { seed: BORDER.seed, octaves: 4, period: 4096 }) - 0.5;
  const n0 = fbm2(tip / BORDER.scale + 41.3, 5.5, { seed: BORDER.seed, octaves: 4, period: 4096 }) - 0.5;
  return valleyCX(tip) + ramp * BORDER.wig * 2 * (n - n0) + (z < zt ? BORDER.leanN : BORDER.leanS) * d;
}
export function borderLines() {
  const zt = tipN()[1], zb = tipS()[1], north = [], south = [];
  const zN = coastZ(borderX(zt - 0.6)) - 0.02;
  for (let k = 0; k <= 80; k++) { const z = lerp(zt, zN, k / 80); north.push([borderX(z), z]); }
  for (let k = 0; k <= 120; k++) { const z = lerp(zb, MAP.z1 - 0.05, k / 120); south.push([borderX(z), z]); }
  return { north, south };
}

// ------------------------------------------------------------------------------------------------ the coast
export function coastZ(x) {
  const C = MAP.coast;
  return C.z + C.amp * Math.sin(C.freq * x + C.phase) + C.wig * 2 * (fbm2(x / C.scale + 3.3, 7.7, { seed: C.seed, octaves: 3, period: 4096 }) - 0.5);
}
/** signed distance (approx., vertical) to the coast: + on land */
export const coastSD = (x, z) => z - coastZ(x);
export function coastLine() {
  const pts = [];
  for (let k = 0; k <= 440; k++) { const x = lerp(MAP.x0 + 0.02, MAP.x1 - 0.02, k / 440); pts.push([x, coastZ(x)]); }
  return pts;
}

// ------------------------------------------------------------------------------------------------ the river
const catmull = (p0, p1, p2, p3, u) => 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
function spline(ctrl, per = 24) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const a = ctrl[Math.max(0, i - 1)], b = ctrl[i], c = ctrl[i + 1], d = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) { const u = k / per; out.push([catmull(a[0], b[0], c[0], d[0], u), catmull(a[1], b[1], c[1], d[1], u)]); }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}
export function riverLine() {
  // source in the southern hills, down the valley floor (meandering), out through the north tip to the sea
  const zt = tipN()[1], zb = tipS()[1], cl = valleyCX;
  const ctrl = [[0.62, 2.95], [0.45, 2.2], [cl(zb) + 0.06, zb + 0.12]];
  const M = [0.16, -0.18, 0.2, -0.2, 0.17, -0.12];
  for (let k = 0; k < M.length; k++) { const z = lerp(zb - 0.22, zt + 0.22, k / (M.length - 1)); ctrl.push([cl(z) + M[k], z]); }
  ctrl.push([cl(zt) - 0.03, zt - 0.03], [cl(zt) - 0.3, zt - 0.36]);
  const mx = cl(zt) - 0.44;
  ctrl.push([mx, coastZ(mx) + 0.1], [mx - 0.03, coastZ(mx - 0.03) - 0.06]);
  return spline(ctrl, 22);
}

// ------------------------------------------------------------------------------------------------ distance index
/** bucketed nearest-segment distance for a 2D polyline (exact within maxD, else maxD) */
function polyIndex(pts, cellSize = 0.12, reach = 0.5) {
  const ax = [], az = [], bx = [], bz = [];
  for (let i = 0; i < pts.length - 1; i++) { ax.push(pts[i][0]); az.push(pts[i][1]); bx.push(pts[i + 1][0]); bz.push(pts[i + 1][1]); }
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  minX -= reach; minZ -= reach; maxX += reach; maxZ += reach;
  const nx = Math.ceil((maxX - minX) / cellSize), nz = Math.ceil((maxZ - minZ) / cellSize);
  const cells = Array.from({ length: nx * nz }, () => []);
  for (let s = 0; s < ax.length; s++) {
    const i0 = Math.max(0, Math.floor((Math.min(ax[s], bx[s]) - reach - minX) / cellSize)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax[s], bx[s]) + reach - minX) / cellSize));
    const j0 = Math.max(0, Math.floor((Math.min(az[s], bz[s]) - reach - minZ) / cellSize)), j1 = Math.min(nz - 1, Math.floor((Math.max(az[s], bz[s]) + reach - minZ) / cellSize));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * nx + i].push(s);
  }
  return (x, z) => {
    const i = Math.floor((x - minX) / cellSize), j = Math.floor((z - minZ) / cellSize);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return reach;
    let best = reach * reach;
    for (const s of cells[j * nx + i]) {
      const vx = bx[s] - ax[s], vz = bz[s] - az[s], L = vx * vx + vz * vz;
      const u = L > 0 ? clamp(((x - ax[s]) * vx + (z - az[s]) * vz) / L) : 0;
      const dx = x - ax[s] - u * vx, dz = z - az[s] - u * vz, d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  };
}
const OUT_D = polyIndex(OUTLINE, 0.12, 0.5);
const RIVER = riverLine();
const RIV_D = polyIndex(RIVER, 0.12, 0.25);
/** signed distance to the valley outline (+ inside), clamped to +-0.5 m */
export const valleySD = (x, z) => (insideValley(x, z) ? 1 : -1) * OUT_D(x, z);
/** signed horizontal distance to the west/east border (+ east) */
export const borderSD = (x, z) => x - borderX(z);
export const riverDist = (x, z) => RIV_D(x, z);

// ------------------------------------------------------------------------------------------------ the relief
const ZK = [-3.2, -1.96, -0.72, 0.52, 1.76, 3.0];
export const RELIEF = {
  ranges: [
    { xs: [-2.75, -2.3, -2.12, -2.22, -2.45, -2.2], amp: 0.3, w: 0.5 },   // VESKA's western range
    { xs: [2.5, 2.38, 2.46, 2.3, 2.55, 2.4], amp: 0.34, w: 0.55 },        // ORLAN's eastern range
  ],
  hills: { amp: 0.11, scale: 0.55, seed: 1794 },
  ridged: { amp: 0.2, scale: 0.34, stretch: [0.72, 1.7], seed: 1795, octaves: 4, base: 0.14 }, // ridges run N-S along the ranges
  fine: { amp: 0.006, scale: 0.08, seed: 1796 },
  valley: { floor: 0.05, undul: 0.045, scale: 0.3, depth: 0.8, soft: 0.34, rim: 0.05,
    // two low knolls on the valley floor, clear of the plates' footprint (the floods wrap round them, the stripes drape over them)
    knolls: [{ c: [-0.66, -0.52], r: 0.24, a: 0.15 }, { c: [0.72, 0.56], r: 0.25, a: 0.16 }] },
  river: { depth: 0.016, w: 0.028 },
};
function crestAt(R, z) {
  const f = clamp((z - ZK[0]) / (ZK[1] - ZK[0]), 0, ZK.length - 1.000001), i = Math.floor(f), u = f - i;
  const X = R.xs, g = (k) => X[Math.min(X.length - 1, Math.max(0, k))];
  return catmull(g(i - 1), g(i), g(i + 1), g(i + 2), u);
}
const gauss1 = (d, w) => Math.exp(-0.5 * (d / w) * (d / w));
/** terrain height (m above the paper) at (x, z) */
export function heightAt(x, z) {
  const sc = coastSD(x, z);
  if (sc < -0.03) return 0;
  const R = RELIEF;
  let h = MAP.landBase;
  h += R.hills.amp * fbm2(x / R.hills.scale + 5.3, z / R.hills.scale + 9.1, { seed: R.hills.seed, octaves: 3, period: 4096 });
  let rm = 0;
  for (const G of R.ranges) { const k = gauss1(x - crestAt(G, z), G.w); h += G.amp * k; rm = Math.max(rm, k); }
  const n = fbm2(x / (R.ridged.scale * R.ridged.stretch[0]) + 17.1, z / (R.ridged.scale * R.ridged.stretch[1]) + 29.3, { seed: R.ridged.seed, octaves: R.ridged.octaves, period: 4096 });
  const r = 1 - Math.abs(2 * n - 1);
  h += R.ridged.amp * (r * r - R.ridged.base) * smoothstep(0.12, 0.75, rm);
  // the valley: a low, nearly flat floor eased in across the outline, with a slight rim of foothills just outside
  const sv = valleySD(x, z), Rv = R.valley;
  const vk = smoothstep(-Rv.soft, Rv.soft * 0.3, sv);
  const floor = Rv.floor + Rv.undul * 2 * (fbm2(x / Rv.scale + 2.2, z / Rv.scale + 4.4, { seed: 1798, octaves: 3, period: 4096 }) - 0.5);
  h += Rv.rim * gauss1(sv + 0.16, 0.12);
  h = lerp(h, floor, vk * Rv.depth);
  for (const K of Rv.knolls) { const dx = x - K.c[0], dz = z - K.c[1]; h += vk * K.a * Math.exp(-0.5 * (dx * dx + dz * dz) / (K.r * K.r)); }
  // fine paper-relief texture and the river channel
  h += R.fine.amp * 2 * (fbm2(x / R.fine.scale + 1.1, z / R.fine.scale + 2.2, { seed: R.fine.seed, octaves: 2, period: 4096 }) - 0.5);
  h -= R.river.depth * gauss1(riverDist(x, z), R.river.w);
  h = Math.max(h, 0.008);
  return h * smoothstep(-0.004, 0.026, sc);
}

// ------------------------------------------------------------------------------------------------ the floods
export const FLOOD = { cell: 0.02, pad: 0.06, kh: 9.0, kn: 0.55, nscale: 0.22, seedG: 1781, seedE: 1782 };
/** two multi-source Dijkstra arrival fields over the valley's box: g from VESKA (west), e from ORLAN (east), 0..1 inside */
export function buildFloods() {
  const F = FLOOD;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of OUTLINE) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  minX -= F.pad; maxX += F.pad; minZ -= F.pad; maxZ += F.pad;
  const nx = Math.ceil((maxX - minX) / F.cell) + 1, nz = Math.ceil((maxZ - minZ) / F.cell) + 1, N = nx * nz;
  const inside = new Uint8Array(N), west = new Uint8Array(N), hq = new Float64Array(N);
  let hmin = Infinity;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = minX + i * F.cell, z = minZ + j * F.cell, k = j * nx + i;
    inside[k] = insideValley(x, z) ? 1 : 0;
    west[k] = x < borderX(z) ? 1 : 0;
    hq[k] = Math.round(heightAt(x, z) * 1e5) / 1e5;
    if (inside[k]) hmin = Math.min(hmin, hq[k]);
  }
  const run = (fromWest, seed) => {
    const nz2 = new Float64Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const v = fbm2((minX + i * F.cell) / F.nscale + 7.1, (minZ + j * F.cell) / F.nscale + 3.9, { seed, octaves: 3, period: 4096 });
      nz2[j * nx + i] = Math.round(v * 1e5) / 1e5;
    }
    const dist = new Float64Array(N).fill(Infinity);
    let hc = new Float64Array(1 << 15), hs = new Int32Array(1 << 15), hn = 0;
    const push = (c, s) => {
      if (hn === hc.length) { const a = new Float64Array(hn * 2); a.set(hc); hc = a; const b = new Int32Array(hn * 2); b.set(hs); hs = b; }
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (hc[p] < c || (hc[p] === c && hs[p] <= s)) break; hc[i] = hc[p]; hs[i] = hs[p]; i = p; }
      hc[i] = c; hs[i] = s;
    };
    const pop = () => {
      const c = hc[0], s = hs[0];
      hn--;
      if (hn > 0) {
        const lc = hc[hn], ls = hs[hn];
        let i = 0;
        for (;;) {
          let k = 2 * i + 1;
          if (k >= hn) break;
          if (k + 1 < hn && (hc[k + 1] < hc[k] || (hc[k + 1] === hc[k] && hs[k + 1] < hs[k]))) k++;
          if (hc[k] > lc || (hc[k] === lc && hs[k] >= ls)) break;
          hc[i] = hc[k]; hs[i] = hs[k]; i = k;
        }
        hc[i] = lc; hs[i] = ls;
      }
      return s;
    };
    for (let k = 0; k < N; k++) if (!inside[k] && (west[k] === 1) === fromWest) { dist[k] = 0; push(0, k); }
    const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    const done = new Uint8Array(N);
    while (hn > 0) {
      const s = pop();
      if (done[s]) continue;
      done[s] = 1;
      const i = s % nx, j = (s - i) / nx;
      for (const [dx, dz, L] of D8) {
        const ni = i + dx, nj = j + dz;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const m = nj * nx + ni;
        if (!inside[m] || done[m]) continue;
        const w = 1 + F.kh * Math.max(0, hq[m] - hmin) + F.kn * 2 * (nz2[m] - 0.5);
        const c2 = dist[s] + L * F.cell * Math.max(0.25, w);
        if (c2 < dist[m]) { dist[m] = c2; push(c2, m); }
      }
    }
    let mx = 0;
    for (let k = 0; k < N; k++) if (inside[k] && Number.isFinite(dist[k])) mx = Math.max(mx, dist[k]);
    const out = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      if (inside[k]) out[k] = Number.isFinite(dist[k]) ? Math.round((dist[k] / mx) * 1e5) / 1e5 : 1;
      else out[k] = (west[k] === 1) === fromWest ? 0 : 1;
    }
    return { a: out, max: mx };
  };
  const g = run(true, F.seedG), e = run(false, F.seedE);
  const sample = (A, x, z) => {
    const fx = clamp((x - minX) / F.cell, 0, nx - 1.000001), fz = clamp((z - minZ) / F.cell, 0, nz - 1.000001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + nx], A[k + nx + 1], u), v);
  };
  const outside = (fromWest, x) => (fromWest ? 0 : 1);
  return {
    nx, nz, minX, minZ, cell: F.cell, g: g.a, e: e.a, maxG: g.max, maxE: e.max, hmin,
    /** arrival (0..1) of the green and the orange claim at (x, z) */
    arrG: (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? (x < borderX(z) ? 0 : 1) : sample(g.a, x, z)),
    arrE: (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? (x < borderX(z) ? 1 : 0) : sample(e.a, x, z)),
    outside,
  };
}

// ------------------------------------------------------------------------------------------------ stripes and wipe
export const STRIPES = { bands: 9, angle: Math.PI / 4 };
/** band width measured along x so that about STRIPES.bands bands cross the valley's widest point */
export function stripePeriod() {
  let w = 0;
  for (const xs of ROWS.rows) if (xs.length >= 2) w = Math.max(w, xs[xs.length - 1] - xs[0]);
  return w / STRIPES.bands;
}
/** q range of the valley along the wipe direction (x - z) / sqrt 2 */
export function wipeRange() {
  let a = Infinity, b = -Infinity;
  for (const [x, z] of OUTLINE) { const q = (x - z) * Math.SQRT1_2; a = Math.min(a, q); b = Math.max(b, q); }
  return [a, b];
}

// ------------------------------------------------------------------------------------------------ the timeline
export const BEAT_T = [0, 3, 6, 9, 12];
export const TIMES = {
  legend: [{ t0: 0.1, dur: 0.42 }, { t0: 0.36, dur: 0.42 }], // tag plates slide in from the left frame edge
  descr: { lag: 0.2, dur: 0.25 },                              // their descriptor lines fade in after
  dim: { t0: 3.15, t1: 4.2, country: [0.86, 0.34], legend: 0.6 },
  outline: { t0: 3.0, t1: 4.9 },                               // the valley outline draws on at an even speed
  floodG: { t0: 6.0, t1: 8.7 }, 
  floodE: { t0: 9.0, t1: 11.7 }, 
  lift: { g: 6.0, e: 9.0, dur: 0.45 },                         // the claimant's tag plate comes back to full strength
  wipe: { t0: 12.0, t1: 13.45 },
  plates: [{ t0: 12.95, dur: 0.5 }, { t0: 13.2, dur: 0.5 }],
  front: { soft: 0.022, band: 0.07 },
  toothEvery: 0.05,                                            // zipper tick every 5 cm of wipe travel
};
const frontOf = (T, t) => {
  // outSine: the front leaves its own border at full speed (visible within 0.15 s of the beat) and slows as it fills
  const F = TIMES.front, u = clamp((t - T.t0) / (T.t1 - T.t0));
  return lerp(-F.soft, 1 + F.band + 2 * F.soft, ease.outSine(u));
};
/** flood fronts (arrival units) at t */
export const frontG = (t) => frontOf(TIMES.floodG, t);
export const frontE = (t) => frontOf(TIMES.floodE, t);
/** stripe-wipe front in q (metres) at t, plus 0..1 "live" weight of the amber edge */
export function wipeAt(t, range = wipeRange()) {
  const W = TIMES.wipe, u = clamp((t - W.t0) / (W.t1 - W.t0));
  const q = lerp(range[0] - 0.04, range[1] + 0.04, ease.outSine(u));
  const live = smoothstep(W.t0, W.t0 + 0.08, t) * (1 - smoothstep(W.t1 - 0.12, W.t1 + 0.05, t));
  return { q, live, u };
}
/** country tint strength */
export const countryLevel = (t) => lerp(TIMES.dim.country[0], TIMES.dim.country[1], ease.inOutSine(clamp((t - TIMES.dim.t0) / (TIMES.dim.t1 - TIMES.dim.t0))));
/** valley outline progress 0..1 (even speed) */
export const outlineAt = (t) => clamp((t - TIMES.outline.t0) / (TIMES.outline.t1 - TIMES.outline.t0));
/** tag plate k: slide 0..1 (outCubic), descriptor alpha, strength (1 = full colour, lower = toward its own grey) */
export function legendAt(k, t) {
  const L = TIMES.legend[k], D = TIMES.descr, M = TIMES.dim;
  const slide = ease.outCubic(clamp((t - L.t0) / L.dur));
  const descr = ease.outCubic(clamp((t - L.t0 - D.lag) / D.dur));
  const dimmed = ease.inOutSine(clamp((t - M.t0) / (M.t1 - M.t0)));
  const liftT = k === 0 ? TIMES.lift.g : TIMES.lift.e;
  const lifted = ease.inOutSine(clamp((t - liftT) / TIMES.lift.dur));
  const strength = 1 - (1 - M.legend) * dimmed * (1 - lifted);
  return { slide, descr, strength };
}
/** angled plate k: slide 0..1 (outCubic) */
export const plateAt = (k, t) => ease.outCubic(clamp((t - TIMES.plates[k].t0) / TIMES.plates[k].dur));

// ------------------------------------------------------------------------------------------------ the angled plates
// long plates lying over the valley at the stripe angle (map direction (1, 0, -1)/sqrt2 reads up-right on screen),
// one per claimant, offset either side of the valley's centre across the stripes.
export const PLATES = [
  { text: "CLAIMED BY VESKA", tone: "green", off: -0.3, along: -0.04 },
  { text: "CLAIMED BY ORLAN", tone: "orange", off: 0.31, along: 0.02 },
];
export const PLATE = { L: 1.5, W: 0.25, T: 0.016, lift: 0.045, slide: 0.55 };
export function platePlacement() {
  const a = [Math.SQRT1_2, -Math.SQRT1_2], n = [Math.SQRT1_2, Math.SQRT1_2];
  const c0 = [V.c[0], V.c[1]];
  return PLATES.map((P, k) => {
    const cx = c0[0] + n[0] * P.off + a[0] * P.along, cz = c0[1] + n[1] * P.off + a[1] * P.along;
    // the corners must sit well inside the valley; the plate floats PLATE.lift above the highest ground under it
    let top = 0, minSD = Infinity;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 2; j++) {
      const s = (i / 12 - 0.5) * PLATE.L, r = (j / 2 - 0.5) * PLATE.W;
      const x = cx + a[0] * s + n[0] * r, z = cz + a[1] * s + n[1] * r;
      top = Math.max(top, heightAt(x, z));
      minSD = Math.min(minSD, valleySD(x, z));
    }
    if (minSD < 0.04) throw new Error(`claim-plan: plate ${k} leaves the valley (min signed distance ${minSD.toFixed(3)})`);
    return { ...P, k, c: [cx, top + PLATE.lift, cz], axis: a, normal: n, rotY: Math.PI / 4, minSD };
  });
}

// ------------------------------------------------------------------------------------------------ the camera
// Oblique (55-60 deg above the table, i.e. 30-35 deg off top-down), from the south. Hold-and-drift wide, push to the
// valley in beat 2, a slow drift through the floods, a slight pull back for the stripes.
export const SHOTS = [
  { t: 0.0, target: [-0.16, 0.04, 0.16], az: -0.07, el: 0.995, d: 6.1, fov: 30 },
  { t: 3.0, target: [-0.15, 0.04, 0.15], az: -0.05, el: 0.995, d: 5.92, fov: 30, ease: "linear" },
  { t: 5.7, target: [-0.25, 0.04, 0.22], az: 0.0, el: 1.04, d: 4.9, fov: 30, ease: "inOutSine" },
  { t: 12.0, target: [-0.25, 0.04, 0.22], az: 0.07, el: 1.04, d: 4.82, fov: 30, ease: "inOutSine" },
  { t: 14.1, target: [-0.2, 0.04, 0.2], az: 0.03, el: 1.0, d: 5.24, fov: 30, ease: "inOutSine" },
  { t: 15.0, target: [-0.2, 0.04, 0.2], az: 0.025, el: 1.0, d: 5.28, fov: 30, ease: "linear" },
];
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export function cameraKeys() {
  return SHOTS.map((S) => {
    const [tx, ty, tz] = S.target, ce = Math.cos(S.el);
    const pos = [tx + S.d * Math.sin(S.az) * ce, ty + S.d * Math.sin(S.el), tz + S.d * Math.cos(S.az) * ce].map(r5);
    return { t: S.t, pos, target: S.target.slice(), fov: S.fov, ease: S.ease ?? "inOutSine" };
  });
}

// ------------------------------------------------------------------------------------------------ sound events
function timeOf(f, target, a, b) {
  let lo = a, hi = b;
  for (let k = 0; k < 50; k++) { const m = 0.5 * (lo + hi); if (f(m) < target) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}
/** planEvents() -> [{ kind, t, k?, dur? }] — every cue from the same plan as the picture */
export function planEvents() {
  const T = TIMES, ev = [];
  T.legend.forEach((L, k) => ev.push({ kind: "plateIn", k, t: L.t0 }));
  ev.push({ kind: "push", t: SHOTS[1].t });
  ev.push({ kind: "draw", t: T.outline.t0, dur: T.outline.t1 - T.outline.t0 });
  ev.push({ kind: "close", t: T.outline.t1 });
  ev.push({ kind: "floodG", t: T.floodG.t0, dur: T.floodG.t1 - T.floodG.t0 });
  ev.push({ kind: "floodE", t: T.floodE.t0, dur: T.floodE.t1 - T.floodE.t0 });
  ev.push({ kind: "pull", t: SHOTS[3].t });
  ev.push({ kind: "wipe", t: T.wipe.t0, dur: T.wipe.t1 - T.wipe.t0 });
  const R = wipeRange();
  const qa = wipeAt(T.wipe.t0, R).q, qb = wipeAt(T.wipe.t1, R).q;
  for (let k = 1; qa + k * T.toothEvery < qb; k++) {
    const target = qa + k * T.toothEvery;
    if (target < R[0] || target > R[1]) continue;
    ev.push({ kind: "tooth", k, t: timeOf((t) => wipeAt(t, R).q, target, T.wipe.t0, T.wipe.t1) });
  }
  T.plates.forEach((P, k) => ev.push({ kind: "angled", k, t: P.t0 }));
  ev.push({ kind: "settle", t: T.plates[1].t0 + T.plates[1].dur });
  return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind) || (a.k ?? 0) - (b.k ?? 0));
}

// ------------------------------------------------------------------------------------------------ fingerprint
/** fingerprint of the plan (Node and the page must agree) */
export function fingerprint(FL = buildFloods()) {
  const parts = [OUTLINE.length, RIVER.length, FL.nx, FL.nz, FL.maxG.toFixed(4), FL.maxE.toFixed(4), stripePeriod().toFixed(5)];
  for (let i = 0; i < OUTLINE.length; i += 9) parts.push(`${OUTLINE[i][0].toFixed(4)},${OUTLINE[i][1].toFixed(4)}`);
  for (let k = 0; k < FL.g.length; k += 37) parts.push(`${FL.g[k].toFixed(3)}/${FL.e[k].toFixed(3)}`);
  for (const p of platePlacement()) parts.push(p.c.map((v) => v.toFixed(4)).join(","));
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
