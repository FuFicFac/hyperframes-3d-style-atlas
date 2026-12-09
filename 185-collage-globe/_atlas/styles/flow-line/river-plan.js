// styles/flow-line/river-plan.js — the Node-safe planner for "Flow Line". PURE: no THREE, no window, no DOM.
// Imported by the demo's scene.config.js (camera keys, framing gates, SCORE in Node) and handed to style.js props in
// the page (the picture), so sound and picture read ONE plan.
//
//   1. TERRAIN: a seeded height field on a 3 cm grid over an 18 x 16.5 m slab: a coastal plain rising gently inland
//      from a wavy coast (deep sea to the south), a ridged mountain range to the north, one broad seeded valley trough
//      from the range to the coast, a few low hills, soft low-frequency noise. Fictional land.
//   2. RIVER: a least-cost path on the 6 cm sub-grid from a source deep in the range to the first sea cell (cost =
//      length x (flat + low x height) + rise x uphill), Chaikin-smoothed, box-filtered (pure arithmetic, so Node and
//      Chrome agree to the bit), resampled at 1 cm. Water level = running minimum of the ground along the path (never
//      flows uphill), box-filtered. The channel is CARVED into the grid: a flat dry bed a little below the water,
//      banks, a fan at the mouth; the nearest station of every cell is kept (the fertile strip reads the flow there).
//   3. BUDGET: an integer table. 100 units leave the source; each dam keeps a stated share for its own country; the
//      rest reaches the sea. Ribbon width = w0 x units / 100. After a dam lands, its cut travels downstream as a front
//      at a constant speed: flowAt(s, t) is a closed form, mirrored in the GLSL of style.js.
//   4. BORDERS (two, so three countries meet along the river), country of every cell, name anchors, bank markers
//      (triangles pointing downstream), dam stations, and every cue time for the SCORE.
import { fbm2 } from "../../kit/noise.js";
import { clamp, lerp, rng } from "../../kit/time.js";

/** smoothstep that also accepts reversed edges (e0 > e1) */
export const sstep = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };
const q5 = (v) => Math.round(v * 1e5) / 1e5;

function chaikin(pts, iters) {
  let p = pts;
  for (let k = 0; k < iters; k++) {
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
/** resample a 2D polyline at a fixed step (the last point is kept exactly) */
function resample(pts, step) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.sqrt(dx * dx + dz * dz));
  }
  const L = cum[cum.length - 1], n = Math.max(2, Math.round(L / step) + 1), out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (L * i) / (n - 1);
    while (k < pts.length - 2 && cum[k + 1] < s) k++;
    const u = (s - cum[k]) / Math.max(1e-12, cum[k + 1] - cum[k]);
    out.push([pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]);
  }
  return out;
}
/** moving-average smoothing (radius r samples, `passes` times; ends pinned) — arithmetic only */
function boxSmooth(arr, r, passes, pinEnds = true) {
  let a = Float64Array.from(arr);
  const n = a.length;
  for (let p = 0; p < passes; p++) {
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let k = -r; k <= r; k++) {
        let j = i + k;
        // reflect about the end samples (odd extension keeps the end direction)
        let v;
        if (j < 0) v = 2 * a[0] - a[Math.min(n - 1, -j)];
        else if (j >= n) v = 2 * a[n - 1] - a[Math.max(0, 2 * (n - 1) - j)];
        else v = a[j];
        s += v; c++;
      }
      b[i] = s / c;
    }
    if (pinEnds) { b[0] = a[0]; b[n - 1] = a[n - 1]; }
    a = b;
  }
  return a;
}
function distToPolyline(segs, x, z) {
  let best = Infinity;
  for (let k = 0; k < segs.length; k++) {
    const S = segs[k];
    let u = ((x - S.ax) * S.vx + (z - S.az) * S.vz) * S.inv;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const dx = x - (S.ax + u * S.vx), dz = z - (S.az + u * S.vz), d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
const segsOf = (pts) => pts.slice(0, -1).map(([ax, az], k) => {
  const vx = pts[k + 1][0] - ax, vz = pts[k + 1][1] - az;
  return { ax, az, vx, vz, inv: 1 / Math.max(1e-12, vx * vx + vz * vz) };
});

/**
 * createRiver(P, T) -> plan. P = STYLE_SPEC.plan (terrain, river, budget, borders, markers, names), T = the demo's
 * timing { draw:[t0,t1], pop:[t0,t1], popDur, drop, land:[t per dam], wash:[t0,t1], dim:[t0,t1], ring:[t0,t1] }.
 */
export function createRiver(P, T) {
  const M = P.map, C = M.cell, SEA = P.sea.level;
  const nx = Math.round((M.x1 - M.x0) / C) + 1, nz = Math.round((M.z1 - M.z0) / C) + 1;
  const R = rng(P.seed);

  // ------------------------------------------------------------------ 1. terrain
  const coastW = P.sea.waves.map(([amp, freq]) => ({ amp, freq, ph: R.range(0, 6.2832) }));
  const coastZ = (x) => { let z = P.sea.coastZ; for (const w of coastW) z += w.amp * Math.sin(w.freq * x + w.ph); return z; };
  const V = P.valley;
  const guide = chaikin(V.guide.map(([x, z], k, a) => {
    const end = k === 0 || k === a.length - 1;
    return [x + (end ? 0 : R.range(-1, 1) * V.jitter), z + (end ? 0 : R.range(-1, 1) * V.jitter * 0.4)];
  }), 3);
  const gSegs = segsOf(guide);
  const MT = P.mountains, PL = P.plain;
  /** mountain weight 0..1 by z (north = more) */
  const mountainW = (z) => sstep(MT.zStart, MT.zFull, z);
  function baseHeight(x, z) {
    const inland = coastZ(x) - z;
    const hp = inland >= 0
      ? PL.base + PL.cap * (1 - Math.exp((-inland * PL.rise) / PL.cap))
      : PL.base + (P.sea.deep - PL.base) * sstep(0, P.sea.shelf, -inland);
    let h = hp;
    const m = mountainW(z);
    const d = distToPolyline(gSegs, x, z);
    const w = lerp(V.width, V.widthMtn, m);
    const g = Math.exp(-0.5 * (d / w) * (d / w));
    if (m > 0) {
      const n = fbm2(x / MT.scale + 17.3, z / MT.scale + 5.1, { seed: MT.seed, octaves: MT.octaves, period: 4096 });
      const e = 2 * n - 1, r = 1 - Math.sqrt(e * e + MT.crease); // ridged, with the crease rounded (no jaggy ridge lines)
      const lo = fbm2(x / (MT.scale * 3.1) + 3.7, z / (MT.scale * 3.1) + 9.2, { seed: MT.seed + 7, octaves: 2, period: 4096 });
      const open = 1 - MT.valleyClear * Math.exp(-0.5 * (d / (w * 1.5)) * (d / (w * 1.5)));
      h += m * (MT.base + MT.amp * r * r * (0.45 + 0.55 * lo)) * open;
    }
    // the valley trough: never deep enough to let the sea in (it keeps a sliver of the plain's height)
    // a narrow thalweg along the guide (so the least-cost path keeps the meanders) gets its share of the room first
    const room = V.keep * Math.max(0, hp - SEA - 0.012);
    const tw = V.thalweg.width, gt = Math.exp(-0.5 * (d / tw) * (d / tw));
    const td = Math.min(V.thalweg.depth, 0.5 * room);
    h -= Math.min(V.depth, room - td) * g + td * gt;
    const cz = sstep(0, 0.5, inland);
    for (const b of P.hills) {
      const dx = (x - b.c[0]) / b.s[0], dz = (z - b.c[1]) / b.s[1];
      h += b.amp * Math.exp(-0.5 * (dx * dx + dz * dz)) * cz;
    }
    const N = PL.noise;
    const nn = fbm2(x / N.scale + 31.1, z / N.scale + 12.7, { seed: N.seed, octaves: N.octaves, period: 4096 });
    h += N.amp * (2 * nn - 1) * sstep(0, 0.6, inland) * (1 - 0.6 * g);
    return h;
  }
  // the coastline is analytic: land where coastZ(x) - z > -coastOff (the plain's profile crosses the sea level there)
  let coastOff;
  {
    const k = (PL.base - SEA) / (PL.base - P.sea.deep);
    let lo = 0, hi = P.sea.shelf;
    for (let it = 0; it < 60; it++) { const m2 = 0.5 * (lo + hi); if (sstep(0, P.sea.shelf, m2) < k) lo = m2; else hi = m2; }
    coastOff = 0.5 * (lo + hi);
  }
  const H = new Float32Array(nx * nz);   // carved height (the model)
  const HB = new Float32Array(nx * nz);  // base height before carving (colour, sea depth)
  for (let j = 0; j < nz; j++) {
    const z = M.z0 + j * C;
    for (let i = 0; i < nx; i++) { const h = q5(baseHeight(M.x0 + i * C, z)); HB[j * nx + i] = h; H[j * nx + i] = h; }
  }
  /** bilinear sample of a grid */
  const sample = (G, x, z) => {
    const fx = clamp((x - M.x0) / C, 0, nx - 1.000001), fz = clamp((z - M.z0) / C, 0, nz - 1.000001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return (G[k] * (1 - u) + G[k + 1] * u) * (1 - v) + (G[k + nx] * (1 - u) + G[k + nx + 1] * u) * v;
  };

  // ------------------------------------------------------------------ 2. river: least-cost path to the sea
  const Sx = P.search, st = 2; // search on every 2nd grid node
  const sx = Math.floor((nx - 1) / st) + 1, sz = Math.floor((nz - 1) / st) + 1, SN = sx * sz;
  const hs = new Float64Array(SN);
  for (let b = 0; b < sz; b++) for (let a = 0; a < sx; a++) hs[b * sx + a] = HB[b * st * nx + a * st];
  const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([da, db]) => ({ da, db, len: Math.sqrt(da * da + db * db) * C * st }));
  const nodeOf = (x, z) => Math.round((z - M.z0) / (C * st)) * sx + Math.round((x - M.x0) / (C * st));
  const src = nodeOf(guide[0][0], guide[0][1]);
  const dist = new Float64Array(SN).fill(Infinity), prev = new Int32Array(SN).fill(-1);
  let hc = new Float64Array(1 << 15), hn = 0, hi = new Int32Array(1 << 15);
  const push = (c, s) => {
    if (hn === hc.length) { const a = new Float64Array(hn * 2); a.set(hc); hc = a; const b2 = new Int32Array(hn * 2); b2.set(hi); hi = b2; }
    let i = hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] < c || (hc[p] === c && hi[p] <= s)) break; hc[i] = hc[p]; hi[i] = hi[p]; i = p; }
    hc[i] = c; hi[i] = s;
  };
  const pop = () => {
    const c = hc[0], s = hi[0];
    hn--;
    if (hn > 0) {
      const lc = hc[hn], ls = hi[hn];
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= hn) break;
        if (k + 1 < hn && (hc[k + 1] < hc[k] || (hc[k + 1] === hc[k] && hi[k + 1] < hi[k]))) k++;
        if (hc[k] > lc || (hc[k] === lc && hi[k] >= ls)) break;
        hc[i] = hc[k]; hi[i] = hi[k]; i = k;
      }
      hc[i] = lc; hi[i] = ls;
    }
    return [c, s];
  };
  dist[src] = 0; push(0, src);
  let goal = -1;
  while (hn > 0) {
    const [c, s] = pop();
    if (c > dist[s]) continue;
    if (hs[s] < SEA - 0.01) { goal = s; break; }
    const a = s % sx, b = (s - a) / sx;
    for (const D of DIRS) {
      const na = a + D.da, nb = b + D.db;
      if (na < 1 || nb < 1 || na >= sx - 1 || nb >= sz - 1) continue;
      const m = nb * sx + na;
      const hm = 0.5 * (hs[s] + hs[m]) - SEA;
      const c2 = c + D.len * (Sx.flat + Sx.low * Math.max(0, hm)) + Sx.rise * Math.max(0, hs[m] - hs[s]);
      if (c2 < dist[m]) { dist[m] = c2; prev[m] = s; push(c2, m); }
    }
  }
  if (goal < 0) throw new Error("river-plan: no path to the sea");
  const nodes = [];
  for (let s = goal; s >= 0; s = prev[s]) { const a = s % sx, b = (s - a) / sx; nodes.push([M.x0 + a * st * C, M.z0 + b * st * C]); }
  nodes.reverse();
  // extend past the coast along the last heading (the mouth runs out into the sea)
  {
    const k = Math.max(0, nodes.length - 6), [ax, az] = nodes[k], [bx, bz] = nodes[nodes.length - 1];
    const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
    nodes.push([bx + (dx / l) * P.path.extend, bz + (dz / l) * P.path.extend]);
  }
  let pts = resample(chaikin(nodes, P.path.chaikin), P.path.step);
  const sxs = boxSmooth(pts.map((p) => p[0]), P.path.box, P.path.passes), szs = boxSmooth(pts.map((p) => p[1]), P.path.box, P.path.passes);
  pts = resample(pts.map((_, i) => [sxs[i], szs[i]]), P.path.step);
  const n = pts.length;
  const X = new Float64Array(n), Z = new Float64Array(n), S = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = pts[i][0]; Z[i] = pts[i][1]; }
  for (let i = 1; i < n; i++) { const dx = X[i] - X[i - 1], dz = Z[i] - Z[i - 1]; S[i] = S[i - 1] + Math.sqrt(dx * dx + dz * dz); }
  const L = S[n - 1];
  // coast station: first station whose ground is below the sea
  let iCoast = n - 1;
  for (let i = 0; i < n; i++) if (sample(HB, X[i], Z[i]) < SEA) { iCoast = i; break; }
  const sCoast = S[iCoast];
  // water level: running minimum along the path, a floor above the sea on land, then smoothed (stays monotone)
  const CH = P.channel;
  const lvMin = SEA + CH.under + CH.dryAboveSea;
  let lv = new Float64Array(n);
  let run = Infinity;
  for (let i = 0; i < n; i++) {
    run = Math.min(run, sample(HB, X[i], Z[i]) - CH.sink);
    const onLand = 1 - sstep(sCoast - 0.05, sCoast + 0.12, S[i]);
    lv[i] = Math.max(run, lerp(SEA + CH.seaLift, lvMin, onLand));
  }
  lv = boxSmooth(lv, P.path.levelBox, 3);
  for (let i = 1; i < n; i++) if (lv[i] > lv[i - 1]) lv[i] = lv[i - 1]; // exact monotone after rounding
  const floorW = (s) => CH.floor + CH.mouthFan * sstep(sCoast - CH.mouthLen, sCoast + 0.1, s);

  // carve: stamp every station's channel profile; keep the nearest station per cell (fertile strip)
  const NEAR_S = new Float32Array(nx * nz).fill(-1), NEAR_D = new Float32Array(nx * nz).fill(99);
  const CARVE = new Float32Array(nx * nz).fill(1e9); // the channel envelope (min over every station's profile)
  const RF = P.fertile.reach;
  for (let i = 0; i < n; i++) {
    const fw = floorW(S[i]), Rc = Math.max(RF, fw + CH.bankW + CH.outer);
    const i0 = Math.max(0, Math.floor((X[i] - Rc - M.x0) / C)), i1 = Math.min(nx - 1, Math.ceil((X[i] + Rc - M.x0) / C));
    const j0 = Math.max(0, Math.floor((Z[i] - Rc - M.z0) / C)), j1 = Math.min(nz - 1, Math.ceil((Z[i] + Rc - M.z0) / C));
    for (let j = j0; j <= j1; j++) {
      const dz = M.z0 + j * C - Z[i];
      for (let a = i0; a <= i1; a++) {
        const dx = M.x0 + a * C - X[i], d2 = dx * dx + dz * dz;
        if (d2 > Rc * Rc) continue;
        const d = Math.sqrt(d2), k = j * nx + a;
        if (d < NEAR_D[k]) { NEAR_D[k] = d; NEAR_S[k] = S[i]; }
        const xo = d - fw - CH.bankW;
        if (xo >= CH.outer) continue;
        // floor | bank | outer wall that starts flat and rises without bound toward the stamp edge (no crease at the
        // bank top, and the carve never leaves a cliff where the stamp ends)
        const prof = d <= fw ? -CH.under
          : -CH.under + (CH.bankH + CH.under) * sstep(fw, fw + CH.bankW, d) + (xo > 0 ? (CH.outerK * xo * xo) / Math.max(1e-3, 1 - xo / CH.outer) : 0);
        const cand = lv[i] + prof;
        if (cand < CARVE[k]) CARVE[k] = cand;
      }
    }
  }
  // ground = smooth minimum of the land and the channel envelope (rounds the crease where they meet: no stair-step
  // rim along the valley walls); polynomial smin, arithmetic only
  const SK = CH.smooth;
  for (let k = 0; k < H.length; k++) {
    const a = HB[k], c = CARVE[k], hh = Math.max(SK - Math.abs(a - c), 0) / SK;
    H[k] = q5(Math.min(a, c) - hh * hh * hh * SK / 6);
  }
  const heightAt = (x, z) => sample(H, x, z);

  // ------------------------------------------------------------------ station helpers
  const fAt = (s) => clamp(s / (L / (n - 1)), 0, n - 1.000001);
  /** point on the water at arc length s -> [x, y, z] */
  const pointAt = (s) => {
    const f = fAt(s), i = Math.floor(f), u = f - i;
    return [lerp(X[i], X[i + 1], u), lerp(lv[i], lv[i + 1], u), lerp(Z[i], Z[i + 1], u)];
  };
  /** unit tangent (x, z) at s (central difference over ~6 cm) */
  const tangentAt = (s) => {
    const a = pointAt(Math.max(0, s - 0.03)), b = pointAt(Math.min(L, s + 0.03));
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dz * dz) || 1;
    return [dx / l, dz / l];
  };
  /** station whose local heading is straightest near a target s (a dam wants a straight reach) */
  const straightNear = (s0, span) => {
    let best = s0, bestK = Infinity;
    for (let s = s0 - span; s <= s0 + span + 1e-9; s += 0.02) {
      const a = tangentAt(s - 0.12), b = tangentAt(s + 0.12);
      const k = 1 - (a[0] * b[0] + a[1] * b[1]) + 0.02 * Math.abs(s - s0);
      if (k < bestK) { bestK = k; best = s; }
    }
    return Math.round(best * 100) / 100;
  };

  // ------------------------------------------------------------------ 3. borders and countries
  const borders = P.borders.map((B, k) => {
    const sC = straightNear(B.at * L, 0.2), c = pointAt(sC);
    const zOf = (x) => {
      const w = 2 * fbm2(x / B.scale + 3.3 * (k + 1), 0.5 + k, { seed: B.seed, octaves: 3, period: 4096 }) - 1;
      const w0 = 2 * fbm2(c[0] / B.scale + 3.3 * (k + 1), 0.5 + k, { seed: B.seed, octaves: 3, period: 4096 }) - 1;
      return c[2] + B.tilt * (x - c[0]) + B.wiggle * (w - w0);
    };
    return { k, s: sC, cross: c, zOf };
  });
  /** country index (0 upstream .. 2 downstream) of a point */
  const countryOf = (x, z) => (z < borders[0].zOf(x) ? 0 : z < borders[1].zOf(x) ? 1 : 2);
  if (globalThis.process?.env?.RIVER_DEBUG) console.log("debug", { n, L, iCoast, sCoast, src: [X[0], Z[0]], end: [X[n-1], Z[n-1]], h0: sample(HB, X[0], Z[0]), b: borders.map(b => [b.s, b.cross]) });
  // each border must cross the river exactly once
  for (const B of borders) {
    let cross = 0, prevSide = null;
    for (let i = 0; i < iCoast; i += 2) { const side = Z[i] < B.zOf(X[i]); if (prevSide !== null && side !== prevSide) cross++; prevSide = side; }
    if (cross !== 1) throw new Error(`river-plan: border ${B.k} crosses the river ${cross} times`);
  }
  const CTY = new Uint8Array(nx * nz);
  const bz0 = new Float64Array(nx), bz1 = new Float64Array(nx);
  for (let i = 0; i < nx; i++) { const x = M.x0 + i * C; bz0[i] = borders[0].zOf(x); bz1[i] = borders[1].zOf(x); }
  for (let j = 0; j < nz; j++) { const z = M.z0 + j * C; for (let i = 0; i < nx; i++) CTY[j * nx + i] = z < bz0[i] ? 0 : z < bz1[i] ? 1 : 2; }
  /** border polylines draped on the land (split where they reach the sea), y lifted */
  const borderLines = borders.map((B) => {
    const runs = [];
    let cur = [];
    for (let x = M.x0 + 0.02; x <= M.x1 - 0.02 + 1e-9; x += P.borderStep) {
      const z = B.zOf(x), y = heightAt(x, z);
      if (y > SEA + 0.004 && z > M.z0 + 0.05 && z < M.z1 - 0.05) cur.push([x, y + P.borderLift, z]);
      else if (cur.length) { if (cur.length > 1) runs.push(cur); cur = []; }
    }
    if (cur.length > 1) runs.push(cur);
    return runs;
  });

  // ------------------------------------------------------------------ 4. budget, dams, markers, names
  const BU = P.budget;
  const kept = BU.dams.reduce((a, d) => a + d.keep, 0);
  if (!Number.isInteger(BU.start) || BU.dams.some((d) => !Number.isInteger(d.keep)) || kept >= BU.start) throw new Error("river-plan: budget must be integers and leave water for the sea");
  const sea = BU.start - kept;
  const dams = BU.dams.map((d, k) => {
    const s = straightNear(d.at * L, 0.25), p = pointAt(s), tg = tangentAt(s);
    const cty = countryOf(p[0], p[2]);
    if (cty !== d.country) throw new Error(`river-plan: dam ${k} sits in country ${cty}, planned ${d.country}`);
    const before = BU.start - BU.dams.slice(0, k).reduce((a, q) => a + q.keep, 0);
    return { k, s, p, tg, keep: d.keep, country: d.country, before, after: before - d.keep, land: T.land[k], fw: floorW(s) };
  });
  const F = P.front;
  /** distance (m) the cut of dam k has travelled below it at time t (negative before it lands) */
  const frontAt = (k, t) => F.speed * (t - dams[k].land);
  /** units of water flowing at arc length s at time t (exact integers once every front has passed) */
  function flowAt(s, t) {
    let f = BU.start;
    for (const d of dams) if (s > d.s) f -= d.keep * sstep(-F.soft, 0, frontAt(d.k, t) - (s - d.s));
    return f;
  }
  const RB = P.ribbon;
  const taperAt = (s) => lerp(RB.taper0, 1, sstep(0, RB.taperLen, s));
  /** ribbon width (m) at s, t */
  const widthAt = (s, t) => (RB.w0 * flowAt(s, t) * taperAt(s)) / BU.start;
  /** draw head (arc length) at t: an even speed from the source to the end of the mouth */
  const drawS = (t) => L * clamp((t - T.draw[0]) / (T.draw[1] - T.draw[0]));

  // bank markers: every `every` m, alternating banks, pointing downstream; pop in downstream order
  const MK = P.markers, markers = [];
  let side = 1;
  for (let s = MK.start; s < sCoast - MK.end; s += MK.every) {
    if (dams.some((d) => Math.abs(s - d.s) < MK.clearDam) || borders.some((B) => Math.abs(s - B.s) < MK.clearBorder)) continue;
    const c = pointAt(s), tg = tangentAt(s), nrm = [-tg[1], tg[0]];
    const off = floorW(s) + MK.offset;
    const x = c[0] + side * nrm[0] * off, z = c[2] + side * nrm[1] * off;
    let y = -Infinity;
    for (const [ex, ez] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, heightAt(x + ex * MK.size * 0.6, z + ez * MK.size * 0.6));
    const tPop = T.pop[0] + (T.pop[1] - T.pop[0]) * (s / sCoast);
    markers.push({ i: markers.length, s: Math.round(s * 1000) / 1000, x, y: y + MK.lift, z, yaw: Math.atan2(tg[0], tg[1]), side, t: Math.round(tPop * 1000) / 1000 });
    side = -side;
  }

  // names: anchored beside the river in their own country, floating above the highest ground under them
  const names = P.names.map((Nm, k) => {
    const x = Nm.x, z = Nm.z;
    let top = -Infinity;
    // the label lies flat, turned by P.nameYaw about +y (to read level from the camera): sample its own footprint
    const hw = Nm.halfW, hd = Nm.halfD, cy = Math.cos(P.nameYaw), sy = Math.sin(P.nameYaw);
    for (let a = -hw; a <= hw + 1e-9; a += 0.1) for (let b = -hd; b <= hd + 1e-9; b += 0.1) top = Math.max(top, heightAt(x + a * cy + b * sy, z - a * sy + b * cy));
    const cty = countryOf(x, z);
    if (cty !== k) throw new Error(`river-plan: name ${Nm.text} sits in country ${cty}`);
    // every corner of the label's footprint: on land and in its own country
    for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
      const cx = x + a * cy + b * sy, cz = z - a * sy + b * cy;
      if (countryOf(cx, cz) !== k || heightAt(cx, cz) < SEA + 0.01) throw new Error(`river-plan: name ${Nm.text} spills out of its country at (${cx.toFixed(2)}, ${cz.toFixed(2)})`);
    }
    return { k, text: Nm.text, x, z, y: Math.max(SEA, top) + Nm.float, ground: top };
  });

  // ------------------------------------------------------------------ timing helpers (pure functions of t)
  const popScale = (m, t) => {
    const u = clamp((t - m.t) / T.popDur);
    if (u <= 0) return 0;
    const c1 = 1.70158 * 0.9, c3 = c1 + 1; // outBack, softer overshoot
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  };
  /** dam drop: { y offset (m above rest), squash (y scale), on } */
  const damPose = (d, t) => {
    const t0 = d.land - T.drop;
    if (t < t0) return { on: false, y: T.dropFrom, sq: 1, flash: 0 };
    if (t < d.land) { const u = (t - t0) / T.drop; return { on: true, y: T.dropFrom * (1 - u * u), sq: 1 + 0.25 * u * u, flash: 0 }; }
    const e = t - d.land;
    return { on: true, y: 0, sq: 1 - 0.28 * Math.exp(-e * 16) * Math.cos(e * 34), flash: Math.exp(-e * 3.2) };
  };
  // reservoir behind each dam: a flat lake that rises after the dam lands (the share it keeps)
  const RS = P.reservoir;
  /** 0..1: how full the lake behind dam k is at t */
  const lakeK = (k, t) => sstep(dams[k].land, dams[k].land + RS.dur, t);
  /** water level of the lake behind dam k at t */
  const lakeY = (k, t) => dams[k].p[1] + RS.rise * lakeK(k, t);
  /** extra half-width profile of a lake, u = (dam s - s) / len in 0..1 (0 at the dam: the gorge stays narrow) */
  const lakeProfile = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.pow(u, RS.shape)));
  const wash = (t) => sstep(T.wash[0], T.wash[1], t);
  /** the markers' job is done after their beat: they step back to ~40 % strength (dim, don't remove) */
  const markerDim = (t) => sstep(T.markerDim[0], T.markerDim[1], t);
  const dim = (t) => sstep(T.dim[0], T.dim[1], t);

  // ------------------------------------------------------------------ events (SCORE reads these)
  function events() {
    const ev = [];
    ev.push({ kind: "drawStart", t: Math.max(0, T.draw[0]) });
    ev.push({ kind: "drawEnd", t: T.draw[1] });
    ev.push({ kind: "mouth", t: Math.round((T.draw[0] + (T.draw[1] - T.draw[0]) * (sCoast / L)) * 1000) / 1000 });
    for (const m of markers) ev.push({ kind: "pop", t: m.t, s: m.s, side: m.side });
    for (const d of dams) {
      ev.push({ kind: "drop", t: Math.round((d.land - T.drop) * 1000) / 1000, k: d.k });
      ev.push({ kind: "dam", t: d.land, k: d.k, keep: d.keep, after: d.after });
      ev.push({ kind: "lake", t: d.land, k: d.k, dur: RS.dur });
      ev.push({ kind: "frontSea", t: Math.round((d.land + (sCoast - d.s) / F.speed) * 1000) / 1000, k: d.k, after: d.after });
    }
    ev.push({ kind: "wash", t: T.wash[0] });
    ev.push({ kind: "dim", t: T.dim[0] });
    ev.push({ kind: "ring", t: T.ring[0] });
    return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  }

  // ------------------------------------------------------------------ fingerprint (Node and the page must agree)
  const parts = [nx, nz, n, L.toFixed(4), iCoast, sea, ...dams.map((d) => `${d.s}:${d.country}`), ...borders.map((B) => B.s.toFixed(2)), markers.length];
  for (let i = 0; i < n; i += 25) parts.push(`${X[i].toFixed(4)},${Z[i].toFixed(4)},${lv[i].toFixed(4)}`);
  for (let k = 0; k < H.length; k += 997) parts.push(H[k].toFixed(4));
  let h = 2166136261 >>> 0;
  for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const hash = h.toString(16).padStart(8, "0");

  return {
    P, T, hash,
    grid: { nx, nz, x0: M.x0, z0: M.z0, cell: C, H, HB, NEAR_S, NEAR_D, CTY },
    coast: { z: P.sea.coastZ, waves: coastW.map((w) => ({ ...w })), off: coastOff },
    coastZ, mountainW, heightAt, baseAt: (x, z) => sample(HB, x, z), countryOf,
    river: { n, X, Z, S, lv, L, iCoast, sCoast, floorW, guide },
    pointAt, tangentAt,
    borders, borderLines, dams, markers, names,
    budget: { start: BU.start, kept, sea },
    flowAt, widthAt, taperAt, frontAt, drawS, popScale, damPose, lakeK, lakeY, lakeProfile, wash, dim, markerDim, events,
  };
}
