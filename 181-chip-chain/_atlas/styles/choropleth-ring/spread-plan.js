// styles/choropleth-ring/spread-plan.js — the Node-safe planner for "Choropleth Ring". PURE: no THREE, no window, no DOM.
// Imported by style.js (the picture) and by the demo's scene.config.js (camera keys, framing check, captions, SCORE).
//
// 1. LAND (invented, seeded): one continent on a charcoal slab. Its coast is a star-shaped field around a centre (an
//    ellipse whose radius is modulated by value noise of the DIRECTION vector, so no trig is used), domain-warped and
//    crinkled, then normalised by its grid gradient so it reads as a distance in metres.
// 2. REGIONS: exactly forty seeds (best-candidate sampling + Lloyd relaxation on a 1.4 cm grid) give a Voronoi
//    partition in a slightly warped space, so borders wobble like real borders. Tile i is the set where
//    min(distance to its own cell edge - gap / 2, coast distance) > 0: forty separate low tiles with hairline gaps.
//    Every tile must be ONE connected piece (specks under 40 grid points are dropped; a real exclave throws).
// 3. GRAPH: two tiles are neighbours when they share at least 5 grid edges (7 cm) of border. Integer counts only.
// 4. WAVES: wave one is a breadth-first spread from a western seed tile until exactly 12 are reached; wave two is a
//    breadth-first spread from an eastern seed, through tiles wave one did not take, until exactly 20 more are reached
//    (32 in all, 8 stay grey). Each tile's flip time (integer ms) comes from its graph distance (its BFS layer) plus
//    an even split of the layer by distance from the seed, so the fill travels as a wave and every tile has its own
//    instant. The ring's numerals and its 40 segments count the same table: the number on screen equals the coloured
//    tiles (assertCounts checks every frame).
// 5. MESHES: tileMesh(i) builds tile i as plain arrays (marching-squares fill of its field for the top, vertical walls
//    along the contour, faint fbm relief on top). TIMES, the rings' placement, camera keys, sound events, fingerprint.
//
// Floating point: only + - * / sqrt, floor and integer hashing feed the integer decisions (ownership, adjacency, BFS,
// flip table), so Node and Chrome agree bit for bit; the fingerprint is still compared (scene.config.js / scene.js).
import { fbm2 } from "../../kit/noise.js";
import { rng, clamp, ease, lerp } from "../../kit/time.js";

export const SEED = 182;
export const N_TILES = 40;

// ------------------------------------------------------------------------------------------------ the continent
// x = east, z = south (toward the camera), y = up; metres. The slab top is y = 0.
export const LAND = {
  c: [-1.02, -0.42],         // centre
  rx: 3.28, rz: 2.32,        // half-widths before the coast noise
  lobes: { amp: 0.17, k: 1.55, seed: 1821 },   // big bays and headlands (noise of the direction vector)
  lobes2: { amp: 0.055, k: 4.4, seed: 1822 },  // smaller coves
  warp: { amp: 0.2, scale: 1.25, seed: 1823 }, // domain warp of the whole land
  fine: { amp: 0.03, scale: 0.26, seed: 1824 },// crinkle (m)
};
export const GRID = { x0: -5.6, x1: 3.3, z0: -3.6, z1: 2.75, h: 0.015 };
export const VOR = {
  warp: { amp: 0.08, scale: 0.5, seed: 1825 }, margin: 0.26, cand: 48, lloyd: 2, adjMin: 5, speck: 40,
  density: { lo: 0.62, hi: 1.5, scale: 1.7, seed: 1829 },
};
export const TILE = {
  h: 0.075,         // tile thickness (m) above the slab
  gap: 0.024,       // hairline gap between tiles (m)
  relief: 0.016,    // relief amplitude on the tile tops (m)
  reliefScale: 0.55,
  ridge: { amp: 0.03, scale: 0.9, fine: 0.2, seed: 1827 },    // a few low ranges
  lift: 0.05,       // affected tiles rise this much
  base: -0.002,     // wall bottoms sit just inside the slab
};
export const SLAB = { x0: -10, x1: 9, z0: -8, z1: 7, thick: 0.16 };

const NX = Math.round((GRID.x1 - GRID.x0) / GRID.h) + 1;
const NZ = Math.round((GRID.z1 - GRID.z0) / GRID.h) + 1;
export const gridSize = () => [NX, NZ];
const gx = (i) => GRID.x0 + i * GRID.h;
const gz = (j) => GRID.z0 + j * GRID.h;

const nz2 = (x, z, seed, oct) => 2 * (fbm2(x, z, { seed, octaves: oct, period: 4096 }) - 0.5);
function coastRaw(x, z) {
  const W = LAND.warp, L1 = LAND.lobes, L2 = LAND.lobes2, F = LAND.fine;
  const wx = W.amp * nz2(x / W.scale + 11.3, z / W.scale + 4.1, W.seed, 3);
  const wz = W.amp * nz2(x / W.scale + 2.7, z / W.scale + 17.9, W.seed + 1, 3);
  const px = x + wx - LAND.c[0], pz = z + wz - LAND.c[1];
  const rho = Math.sqrt(px * px + pz * pz) + 1e-9;
  const dx = px / rho, dz = pz / rho;
  const ex = dx / LAND.rx, ez = dz / LAND.rz;
  const e = 1 / Math.sqrt(ex * ex + ez * ez);
  const w = 1 + L1.amp * nz2(dx * L1.k + 5.5, dz * L1.k + 5.5, L1.seed, 2) + L2.amp * nz2(dx * L2.k + 9.5, dz * L2.k + 9.5, L2.seed, 2);
  return e * w - rho + F.amp * nz2(x / F.scale + 3.3, z / F.scale + 7.7, F.seed, 2);
}
function reliefRaw(x, z) {
  const R = TILE.ridge;
  const base = TILE.relief * nz2(x / TILE.reliefScale + 1.9, z / TILE.reliefScale + 6.4, 1826, 4);
  const mask = Math.max(0, nz2(x / R.scale + 4.2, z / R.scale + 2.2, R.seed, 2) - 0.1);
  const rd = 1 - Math.abs(nz2(x / R.fine + 8.8, z / (R.fine * 2.4) + 1.3, R.seed + 1, 3));
  return base + R.amp * mask * rd * rd;
}
function warpQ(x, z) {
  const W = VOR.warp;
  return [x + W.amp * nz2(x / W.scale + 21.1, z / W.scale + 3.7, W.seed, 2), z + W.amp * nz2(x / W.scale + 7.3, z / W.scale + 31.9, W.seed + 1, 2)];
}

// ------------------------------------------------------------------------------------------------ the plan (memoised)
let PLAN = null;
export function buildPlan() {
  if (PLAN) return PLAN;
  const N = NX * NZ;
  // the coast as a distance-like field (normalised by its own grid gradient), the relief, the warped coordinates
  const raw = new Float64Array(N), coast = new Float64Array(N), rel = new Float64Array(N), qx = new Float64Array(N), qz = new Float64Array(N);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const g = j * NX + i, x = gx(i), z = gz(j);
    raw[g] = coastRaw(x, z);
    rel[g] = reliefRaw(x, z);
    const q = warpQ(x, z);
    qx[g] = q[0]; qz[g] = q[1];
  }
  const h = GRID.h;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const g = j * NX + i;
    const i0 = Math.max(0, i - 1), i1 = Math.min(NX - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(NZ - 1, j + 1);
    const ddx = (raw[j * NX + i1] - raw[j * NX + i0]) / ((i1 - i0) * h), ddz = (raw[j1 * NX + i] - raw[j0 * NX + i]) / ((j1 - j0) * h);
    coast[g] = raw[g] / Math.max(0.35, Math.sqrt(ddx * ddx + ddz * ddz));
  }
  for (let i = 0; i < NX; i++) if (coast[i] > 0 || coast[(NZ - 1) * NX + i] > 0) throw new Error("spread-plan: land touches the grid edge (z)");
  for (let j = 0; j < NZ; j++) if (coast[j * NX] > 0 || coast[j * NX + NX - 1] > 0) throw new Error("spread-plan: land touches the grid edge (x)");

  // land vertices (for sampling and Lloyd)
  const landIdx = [];
  for (let g = 0; g < N; g++) if (coast[g] > 0) landIdx.push(g);

  // forty seeds: best-candidate sampling on land points away from the coast, scored against a seeded spacing field
  // (bigger regions where it is high, smaller where it is low), then a light Lloyd relaxation in q-space
  const R = rng(SEED);
  const inner = landIdx.filter((g) => coast[g] > VOR.margin);
  const D = VOR.density;
  const spacing = (g) => { const v = D.lo + (D.hi - D.lo) * fbm2(qx[g] / D.scale + 6.1, qz[g] / D.scale + 2.9, { seed: D.seed, octaves: 2, period: 4096 }); return v * v; };
  const sx = [], sz = [];
  for (let k = 0; k < N_TILES; k++) {
    let best = -1, bd = -1;
    for (let c = 0; c < VOR.cand; c++) {
      const g = inner[R.int(0, inner.length - 1)];
      let d = Infinity;
      for (let m = 0; m < sx.length; m++) { const ex = qx[g] - sx[m], ez = qz[g] - sz[m]; const dd = ex * ex + ez * ez; if (dd < d) d = dd; }
      d /= spacing(g);
      if (d > bd) { bd = d; best = g; }
    }
    sx.push(qx[best]); sz.push(qz[best]);
  }
  const owner = new Int32Array(N).fill(-1);
  const assign = () => {
    for (const g of landIdx) {
      let bi = 0, bd = Infinity;
      for (let m = 0; m < N_TILES; m++) { const ex = qx[g] - sx[m], ez = qz[g] - sz[m]; const dd = ex * ex + ez * ez; if (dd < bd) { bd = dd; bi = m; } }
      owner[g] = bi;
    }
  };
  for (let it = 0; it < VOR.lloyd; it++) {
    assign();
    const ax = new Float64Array(N_TILES), az = new Float64Array(N_TILES), an = new Int32Array(N_TILES);
    for (const g of landIdx) { const o = owner[g]; ax[o] += qx[g]; az[o] += qz[g]; an[o]++; }
    for (let m = 0; m < N_TILES; m++) if (an[m] > 0) { sx[m] = ax[m] / an[m]; sz[m] = az[m] / an[m]; }
  }
  assign();

  // the bisector planes: cellSD_i(q) = min_j (q . A_ij + B_ij)
  const A = new Float64Array(N_TILES * N_TILES * 2), B = new Float64Array(N_TILES * N_TILES);
  for (let i = 0; i < N_TILES; i++) for (let j = 0; j < N_TILES; j++) {
    if (i === j) continue;
    const dx = sx[i] - sx[j], dz = sz[i] - sz[j], d = Math.sqrt(dx * dx + dz * dz);
    A[2 * (i * N_TILES + j)] = dx / d; A[2 * (i * N_TILES + j) + 1] = dz / d;
    B[i * N_TILES + j] = (sx[j] * sx[j] + sz[j] * sz[j] - sx[i] * sx[i] - sz[i] * sz[i]) / (2 * d);
  }
  const cellSD = (i, g) => {
    let m = Infinity;
    const x = qx[g], z = qz[g];
    for (let j = 0; j < N_TILES; j++) {
      if (j === i) continue;
      const v = x * A[2 * (i * N_TILES + j)] + z * A[2 * (i * N_TILES + j) + 1] + B[i * N_TILES + j];
      if (v < m) m = v;
    }
    return m;
  };

  // per-tile fields on their bounding boxes; one connected piece each
  const tiles = [];
  for (let i = 0; i < N_TILES; i++) {
    let ia = NX, ib = -1, ja = NZ, jb = -1;
    for (const g of landIdx) if (owner[g] === i) { const gi = g % NX, gj = (g - gi) / NX; if (gi < ia) ia = gi; if (gi > ib) ib = gi; if (gj < ja) ja = gj; if (gj > jb) jb = gj; }
    if (ib < 0) throw new Error(`spread-plan: region ${i} is empty`);
    ia = Math.max(1, ia - 3); ib = Math.min(NX - 2, ib + 3); ja = Math.max(1, ja - 3); jb = Math.min(NZ - 2, jb + 3);
    const w = ib - ia + 1, hh = jb - ja + 1;
    const F = new Float64Array(w * hh);
    for (let b = 0; b < hh; b++) for (let a = 0; a < w; a++) {
      const g = (ja + b) * NX + ia + a;
      F[b * w + a] = Math.min(cellSD(i, g) - TILE.gap / 2, coast[g]);
    }
    // components of F > 0 (4-connected); keep the largest, drop specks, refuse a real exclave
    const lab = new Int32Array(w * hh).fill(-1), sizes = [];
    for (let s = 0; s < w * hh; s++) {
      if (F[s] <= 0 || lab[s] >= 0) continue;
      const id = sizes.length; let n = 0; const st = [s]; lab[s] = id;
      while (st.length) {
        const c = st.pop(); n++;
        const a = c % w, b = (c - a) / w;
        const nb = [a > 0 ? c - 1 : -1, a < w - 1 ? c + 1 : -1, b > 0 ? c - w : -1, b < hh - 1 ? c + w : -1];
        for (const d of nb) if (d >= 0 && lab[d] < 0 && F[d] > 0) { lab[d] = id; st.push(d); }
      }
      sizes.push(n);
    }
    if (!sizes.length) throw new Error(`spread-plan: tile ${i} has no area`);
    let keep = 0;
    for (let k = 1; k < sizes.length; k++) if (sizes[k] > sizes[keep]) keep = k;
    let dropped = 0;
    for (let k = 0; k < sizes.length; k++) if (k !== keep) {
      if (sizes[k] > VOR.speck) throw new Error(`spread-plan: tile ${i} has an exclave of ${sizes[k]} points`);
      dropped += sizes[k];
    }
    if (dropped) for (let s = 0; s < w * hh; s++) if (lab[s] >= 0 && lab[s] !== keep) F[s] = -1e-4;
    // centroid and area from the kept piece (grid points)
    let cx = 0, cz = 0, n = 0;
    const bb = [Infinity, Infinity, -Infinity, -Infinity];
    for (let s = 0; s < w * hh; s++) if (lab[s] === keep) {
      const a = s % w, b = (s - a) / w, x = gx(ia + a), z = gz(ja + b);
      cx += x; cz += z; n++;
      bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z);
    }
    tiles.push({ id: i, ia, ib, ja, jb, w, hh, F, n, dropped, c: [cx / n, cz / n], bb });
  }

  // adjacency: shared border length in grid edges between land points of different owners
  const cnt = new Int32Array(N_TILES * N_TILES);
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const g = j * NX + i, o = owner[g];
    if (o < 0) continue;
    const r = owner[g + 1], d = owner[g + NX];
    if (r >= 0 && r !== o) { cnt[o * N_TILES + r]++; cnt[r * N_TILES + o]++; }
    if (d >= 0 && d !== o) { cnt[o * N_TILES + d]++; cnt[d * N_TILES + o]++; }
  }
  const adj = [];
  for (let i = 0; i < N_TILES; i++) {
    const a = [];
    for (let j = 0; j < N_TILES; j++) if (j !== i && cnt[i * N_TILES + j] >= VOR.adjMin) a.push(j);
    adj.push(a);
  }

  PLAN = { NX, NZ, coast, rel, qx, qz, owner, sx, sz, tiles, adj, cnt };
  PLAN.waves = planWaves(PLAN);
  return PLAN;
}

// ------------------------------------------------------------------------------------------------ the two waves
export const WAVES = [
  { n: 12, near: [-2.55, -0.55], t0: 3.0, span: 2.35, colour: "ochre" },  // west (first flip AT the beat)
  { n: 20, near: [0.55, -0.15], t0: 6.0, span: 2.5, colour: "khaki" },    // east
];
const LAYER_PAD = 1.5;
function d2(a, b) { const x = a[0] - b[0], z = a[1] - b[1]; return x * x + z * z; }
function bfs(P, seed, allowed, n) {
  const layer = new Int32Array(N_TILES).fill(-1);
  layer[seed] = 0;
  const order = [seed];
  let frontier = [seed], L = 0;
  while (order.length < n && frontier.length) {
    L++;
    const next = [];
    for (const u of frontier) for (const v of P.adj[u]) if (allowed[v] && layer[v] < 0) { layer[v] = L; next.push(v); }
    const c0 = P.tiles[seed].c;
    next.sort((a, b) => d2(P.tiles[a].c, c0) - d2(P.tiles[b].c, c0) || a - b);
    for (const v of next) if (order.length < n) order.push(v);
    frontier = next;
  }
  if (order.length < n) throw new Error(`spread-plan: only ${order.length} tiles reachable from ${seed} (need ${n})`);
  return { order, layer: order.map((v) => layer[v]) };
}
function nearestTile(P, p, allowed) {
  let best = -1, bd = Infinity;
  for (let i = 0; i < N_TILES; i++) if (allowed[i]) { const d = d2(P.tiles[i].c, p); if (d < bd) { bd = d; best = i; } }
  return best;
}
function planWaves(P) {
  const free = new Array(N_TILES).fill(true);
  const flipMs = new Int32Array(N_TILES).fill(-1), waveOf = new Int8Array(N_TILES), rank = new Int8Array(N_TILES).fill(-1);
  const out = [];
  WAVES.forEach((W, w) => {
    const seed = nearestTile(P, W.near, free);
    const { order, layer } = bfs(P, seed, free, W.n);
    const Lmax = layer[layer.length - 1];
    // each BFS layer gets a slice of the wave's span weighted by (its size + LAYER_PAD), split evenly inside the layer:
    // layer L starts after every tile of the layers before it, so the colour travels outward by graph distance
    const byL = new Map();
    order.forEach((v, k) => { const L = layer[k]; if (!byL.has(L)) byL.set(L, []); byL.get(L).push(v); });
    const wsum = [...byL.values()].reduce((s, vs) => s + vs.length + LAYER_PAD, 0);
    const times = [];
    let acc = 0;
    for (const [, vs] of byL) {
      const dur = (W.span * (vs.length + LAYER_PAD)) / wsum;
      vs.forEach((v, r) => times.push([v, Math.round(1000 * (W.t0 + acc + (dur * r) / vs.length))]));
      acc += dur;
    }
    times.forEach(([v, ms]) => { flipMs[v] = ms; waveOf[v] = w + 1; free[v] = false; });
    order.forEach((v, k) => { rank[v] = k; });
    out.push({ seed, order, layer, Lmax, ms: order.map((v) => flipMs[v]) });
  });
  const all = Array.from(flipMs).filter((m) => m >= 0).sort((a, b) => a - b);
  let minGap = Infinity;
  for (let k = 1; k < all.length; k++) minGap = Math.min(minGap, all[k] - all[k - 1]);
  if (minGap < 55) throw new Error(`spread-plan: two flips only ${minGap} ms apart`);
  if (out[0].order.length !== 12 || out[1].order.length !== 20) throw new Error("spread-plan: wave sizes are not 12 and 20");
  return { list: out, flipMs, waveOf, rank, minGap, grey: Array.from(waveOf).map((w, i) => (w ? -1 : i)).filter((i) => i >= 0) };
}

// ------------------------------------------------------------------------------------------------ times
export const BEAT_T = [0, 3, 6, 9, 12];
export const TIMES = {
  ringIn: { t0: 0.2, dur: 0.95 },
  pop: 0.34,          // a tile's rise (outCubic)
  fade: 0.12,         // a tile's grey -> colour cross-fade (fast: the count already includes it)
  flash: 0.55,        // the light rim on a tile that just turned
  bump: 0.2,          // numeral pulse after each count
  dimW1: { t0: 6.05, t1: 6.85, level: 0.42 },   // wave-one tiles toward their own grey while wave two runs
  undim: { t0: 12.05, t1: 13.0 },               // ... and back to full for the hero wide
  plus: { t0: 6.0, dur: 0.34 },                  // the "+N" line pops in at the start of beat 3
  small: { t0: 9.0, dur: 0.42 },                 // the small dim ring pops in at the start of beat 4
  fly: { t0: 9.08, dur: 0.95 },                  // the 12 slides from the main ring into the small ring
  merge: { t0: 9.5, dur: 0.7, flip: { a: 0.5, b: 0.64, c: 0.82 } }, // "+20" rises into the main slot, folds shut (a..b), "32" opens (b..c)
  dimSmall: { t0: 9.9, t1: 10.6, level: 0.42 },  // the small ring settles dim
};
export const flipT = (i) => (buildPlan().waves.flipMs[i] < 0 ? Infinity : buildPlan().waves.flipMs[i] / 1000);
/** is tile i coloured at t? (the ONE test both the tiles and the counters use) */
export const isOn = (i, t) => { const ms = buildPlan().waves.flipMs[i]; return ms >= 0 && t * 1000 >= ms; };
/** counts at t: wave one, wave two, total (all from isOn) */
export function countAt(t) {
  const W = buildPlan().waves;
  let n1 = 0, n2 = 0;
  for (let i = 0; i < N_TILES; i++) if (isOn(i, t)) { if (W.waveOf[i] === 1) n1++; else n2++; }
  return { n1, n2, total: n1 + n2 };
}
/** time of the latest flip at or before t in wave w (1, 2) or any (0); -Infinity if none */
export function lastFlip(t, w = 0) {
  const W = buildPlan().waves;
  let best = -Infinity;
  for (let i = 0; i < N_TILES; i++) if (isOn(i, t) && (!w || W.waveOf[i] === w)) best = Math.max(best, W.flipMs[i] / 1000);
  return best;
}
/** tileState(i, t) -> { on 0..1 colour mix, lift 0..1, flash 0..1, wave 0|1|2, dim 0..1 } */
export function tileState(i, t) {
  const W = buildPlan().waves, w = W.waveOf[i];
  if (!w || !isOn(i, t)) return { on: 0, lift: 0, flash: 0, wave: w, dim: 0 };
  const k = W.flipMs[i] / 1000, u = t - k;
  const dim = w === 1 ? dimW1(t) : 0;
  return {
    on: ease.outCubic(clamp(u / TIMES.fade)),
    lift: ease.outCubic(clamp(u / TIMES.pop)),
    flash: u < TIMES.flash ? Math.pow(1 - u / TIMES.flash, 2) : 0,
    wave: w,
    dim,
  };
}
export function dimW1(t) {
  const D = TIMES.dimW1, U = TIMES.undim;
  const a = ease.inOutSine(clamp((t - D.t0) / (D.t1 - D.t0)));
  const b = ease.inOutSine(clamp((t - U.t0) / (U.t1 - U.t0)));
  return D.level * a * (1 - b);
}
export const ringIn = (t) => ease.outCubic(clamp((t - TIMES.ringIn.t0) / TIMES.ringIn.dur));

/**
 * ringState(t) -> what the rings show. main: the wave-one numeral (string) at its slot until it flies; plus: "+N"
 * (wave two) from beat 3; total: "32" after the merge; fly: 0..1 progress of the 12 to the small ring; small: 0..1 pop;
 * segs: [n1, n2] lit segments (= coloured tiles); bump: 0..1 pulse of the numeral that just counted.
 */
export function ringState(t) {
  const c = countAt(t), T = TIMES;
  const fly = ease.inOutCubic(clamp((t - T.fly.t0) / T.fly.dur));
  const merge = clamp((t - T.merge.t0) / T.merge.dur);
  const bumpOf = (tf) => (tf > -Infinity && t - tf < T.bump ? 1 - (t - tf) / T.bump : 0);
  return {
    main: String(c.n1),
    mainOn: c.n1 > 0 ? 1 : 0,            // 0 = the dim "0" of the empty ring
    plus: `+${c.n2}`,
    plusIn: ease.outCubic(clamp((t - T.plus.t0) / T.plus.dur)),
    total: String(c.total),
    merge,
    fly,
    small: ease.outCubic(clamp((t - T.small.t0) / T.small.dur)),
    dimSmall: T.dimSmall.level * ease.inOutSine(clamp((t - T.dimSmall.t0) / (T.dimSmall.t1 - T.dimSmall.t0))),
    segs: [c.n1, c.n2],
    bump1: bumpOf(lastFlip(t, 1)),
    bump2: bumpOf(lastFlip(t, 2)),
    dimMain: 0.3 * ease.inOutSine(clamp((t - T.dimW1.t0) / (T.dimW1.t1 - T.dimW1.t0))),
  };
}

/** assertCounts(fps, duration): at every frame the numerals and lit segments equal the coloured tiles */
export function assertCounts(fps = 30, duration = 15) {
  const W = buildPlan().waves;
  for (let f = 0; f <= Math.round(fps * duration); f++) {
    const t = f / fps, S = ringState(t);
    let on1 = 0, on2 = 0;
    for (let i = 0; i < N_TILES; i++) if (tileState(i, t).on > 0 || isOn(i, t)) { if (W.waveOf[i] === 1) on1++; else on2++; }
    if (Number(S.main) !== on1 || S.segs[0] !== on1) throw new Error(`spread-plan: frame ${f}: wave-one numeral ${S.main} != ${on1} coloured tiles`);
    if (Number(S.plus.slice(1)) !== on2 || S.segs[1] !== on2) throw new Error(`spread-plan: frame ${f}: wave-two numeral ${S.plus} != ${on2} coloured tiles`);
    if (S.merge > 0 && Number(S.total) !== on1 + on2) throw new Error(`spread-plan: frame ${f}: total ${S.total} != ${on1 + on2}`);
  }
  const end = countAt(duration);
  if (end.n1 !== 12 || end.n2 !== 20 || end.total !== 32) throw new Error("spread-plan: the end state is not 12 + 20 = 32");
  if (countAt(TIMES.plus.t0 - 1e-6).n2 !== 0) throw new Error("spread-plan: wave two starts before its beat");
  if (countAt(BEAT_T[1] - 1e-6).total !== 0) throw new Error("spread-plan: wave one starts before its beat");
  if (countAt(TIMES.fly.t0).total !== 32) throw new Error("spread-plan: the swap starts before wave two has landed");
  return true;
}

// ------------------------------------------------------------------------------------------------ the rings
// Both rings face the hero camera direction (azimuth / elevation of SHOTS' hero) and float above the sea.
export const RING = {
  main: { c: [3.44, 0.66, -0.98], R: 0.84, T: 0.036 },
  small: { c: [2.66, 0.44, 1.42], R: 0.5, T: 0.03 },
  sample: { w: 0.5, h: 0.13, dy: -0.99 },  // under the main ring, in its plane (local y)
  segs: { n: 40, r0: 0.86, r1: 0.93, gapDeg: 2.4 },   // fractions of R
};
export function ringBasis(az = SHOTS_HERO.az, el = SHOTS_HERO.el) {
  const n = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  let r = [n[2], 0, -n[0]];
  const rl = Math.sqrt(r[0] * r[0] + r[2] * r[2]); r = [r[0] / rl, 0, r[2] / rl];
  const u = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]];
  return { right: r, up: u, n };
}
export function ringPoints(which = "main", k = 24) {
  const S = RING[which], Bs = ringBasis(), pts = [];
  for (let m = 0; m < k; m++) {
    const a = (m / k) * 2 * Math.PI, ca = Math.cos(a) * S.R, sa = Math.sin(a) * S.R;
    pts.push([0, 1, 2].map((d) => S.c[d] + Bs.right[d] * ca + Bs.up[d] * sa));
  }
  return pts;
}

// ------------------------------------------------------------------------------------------------ camera
export const SHOTS_HERO = { az: 0.04, el: 0.97 };
// d = distance to the target; az = azimuth (0 = camera on +z looking -z); el = elevation above the slab
const EL = 0.97;
export const SHOTS = [
  { t: 0.0, target: [0.02, 0, 0.20], d: 10.15, az: -0.035, el: EL },
  { t: 3.0, target: [-0.02, 0, 0.18], d: 9.95, az: -0.025, el: EL, ease: "linear" },
  { t: 4.6, target: [-0.14, 0, 0.14], d: 9.72, az: -0.015, el: EL + 0.01, ease: "inOutSine" },
  { t: 6.0, target: [-0.14, 0, 0.14], d: 9.68, az: -0.01, el: EL + 0.01, ease: "linear" },
  { t: 7.6, target: [0.12, 0, 0.18], d: 9.62, az: 0.01, el: EL + 0.01, ease: "inOutSine" },
  { t: 9.0, target: [0.12, 0, 0.18], d: 9.58, az: 0.015, el: EL + 0.01, ease: "linear" },
  { t: 10.5, target: [0.3, 0, 0.24], d: 9.5, az: 0.025, el: EL + 0.01, ease: "inOutSine" },
  { t: 12.0, target: [0.3, 0, 0.24], d: 9.47, az: 0.03, el: EL + 0.01, ease: "linear" },
  { t: 13.8, target: [0.02, 0, 0.3], d: 10.1, az: 0.04, el: EL, ease: "inOutSine" },
  { t: 15.0, target: [0.02, 0, 0.3], d: 10.0, az: 0.045, el: EL, ease: "linear" },
];
const r5 = (v) => Math.round(v * 1e5) / 1e5;
export function cameraKeys(fov = 30) {
  return SHOTS.map((S) => {
    const [tx, ty, tz] = S.target, ce = Math.cos(S.el);
    const pos = [tx + S.d * Math.sin(S.az) * ce, ty + S.d * Math.sin(S.el), tz + S.d * Math.cos(S.az) * ce].map(r5);
    return { t: S.t, pos, target: S.target.slice(), fov, ease: S.ease ?? "inOutSine" };
  });
}

// ------------------------------------------------------------------------------------------------ sound events
/** planEvents() -> [{ kind, t, k?, n?, dur? }] — every cue from the same plan as the picture */
export function planEvents() {
  const P = buildPlan(), W = P.waves, T = TIMES, ev = [];
  ev.push({ kind: "ringIn", t: T.ringIn.t0 });
  let n = 0;
  const flips = [];
  for (let i = 0; i < N_TILES; i++) if (W.flipMs[i] >= 0) flips.push([W.flipMs[i], i]);
  flips.sort((a, b) => a[0] - b[0]);
  for (const [ms, i] of flips) { n++; ev.push({ kind: "tile", t: ms / 1000, n, k: i, w: W.waveOf[i] }); }
  W.list.forEach((L, w) => ev.push({ kind: "land", t: Math.max(...L.ms) / 1000 + T.pop * 0.6, w: w + 1 }));
  ev.push({ kind: "push", t: SHOTS[1].t + 0.05 });
  ev.push({ kind: "push", t: SHOTS[3].t + 0.05, k: 1 });
  ev.push({ kind: "plusIn", t: T.plus.t0 });
  ev.push({ kind: "swell", t: T.small.t0 - 0.25, dur: 1.6 });
  ev.push({ kind: "smallIn", t: T.small.t0 });
  ev.push({ kind: "fly", t: T.fly.t0, dur: T.fly.dur });
  ev.push({ kind: "dock", t: T.fly.t0 + T.fly.dur });
  ev.push({ kind: "total", t: T.merge.t0 + T.merge.dur * T.merge.flip.b });
  ev.push({ kind: "pull", t: SHOTS[7].t + 0.05 });
  ev.push({ kind: "settle", t: SHOTS[8].t - 0.2 });
  return ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind) || (a.k ?? 0) - (b.k ?? 0));
}

// ------------------------------------------------------------------------------------------------ tile meshes
/**
 * tileMesh(i) -> { position, normal, info, index } (plain typed arrays, world coordinates, lift = 0):
 * top = marching-squares fill of the tile's field (corner points + edge crossings) at y = h + relief, wall = vertical
 * quads along the contour down to the slab. info = [edge distance (top; 0 on the rim), wall coordinate (0 top face,
 * 1 wall top, 2 wall bottom)].
 */
export function tileMesh(i) {
  const P = buildPlan(), Tl = P.tiles[i], { ia, ja, w, hh, F } = Tl, h = GRID.h;
  const pos = [], nor = [], inf = [], idx = [];
  const relAt = (a, b) => P.rel[(ja + b) * NX + ia + a];
  const relGrad = (a, b) => {
    const g = (ja + b) * NX + ia + a;
    return [(P.rel[g + 1] - P.rel[g - 1]) / (2 * h), (P.rel[g + NX] - P.rel[g - NX]) / (2 * h)];
  };
  const fAt = (a, b) => F[b * w + a];
  const fGrad = (a, b) => {
    const a0 = Math.max(0, a - 1), a1 = Math.min(w - 1, a + 1), b0 = Math.max(0, b - 1), b1 = Math.min(hh - 1, b + 1);
    return [(fAt(a1, b) - fAt(a0, b)) / ((a1 - a0) * h), (fAt(a, b1) - fAt(a, b0)) / ((b1 - b0) * h)];
  };
  const push = (x, y, z, n0, n1, n2, e, wl) => { pos.push(x, y, z); nor.push(n0, n1, n2); inf.push(e, wl); return pos.length / 3 - 1; };
  const topNormal = (gxz) => { const l = Math.sqrt(gxz[0] * gxz[0] + 1 + gxz[1] * gxz[1]); return [-gxz[0] / l, 1 / l, -gxz[1] / l]; };
  const cmap = new Int32Array(w * hh).fill(-1);
  const corner = (a, b) => {
    const s = b * w + a;
    if (cmap[s] >= 0) return cmap[s];
    const n = topNormal(relGrad(a, b));
    cmap[s] = push(gx(ia + a), TILE.h + relAt(a, b), gz(ja + b), n[0], n[1], n[2], fAt(a, b), 0);
    return cmap[s];
  };
  const emap = new Map(), wmap = new Map();
  // edge (a,b)->(a+1,b) key 2s, (a,b)->(a,b+1) key 2s+1
  const cross = (a1, b1, a2, b2) => {
    const key = a2 > a1 ? 2 * (b1 * w + a1) : 2 * (b1 * w + a1) + 1;
    if (emap.has(key)) return key;
    const f1 = fAt(a1, b1), f2 = fAt(a2, b2), s = f1 / (f1 - f2);
    const x = gx(ia + a1) + (gx(ia + a2) - gx(ia + a1)) * s, z = gz(ja + b1) + (gz(ja + b2) - gz(ja + b1)) * s;
    const y = TILE.h + relAt(a1, b1) + (relAt(a2, b2) - relAt(a1, b1)) * s;
    const r1 = relGrad(a1, b1), r2 = relGrad(a2, b2), n = topNormal([lerp(r1[0], r2[0], s), lerp(r1[1], r2[1], s)]);
    const top = push(x, y, z, n[0], n[1], n[2], 0, 0);
    const g1 = fGrad(a1, b1), g2 = fGrad(a2, b2);
    let ox = -lerp(g1[0], g2[0], s), oz = -lerp(g1[1], g2[1], s);
    const ol = Math.sqrt(ox * ox + oz * oz) || 1; ox /= ol; oz /= ol;
    const wt = push(x, y, z, ox, 0, oz, 0, 1);
    push(x, TILE.base, z, ox, 0, oz, 0, 2);
    emap.set(key, top); wmap.set(key, wt);
    return key;
  };
  for (let b = 0; b < hh - 1; b++) for (let a = 0; a < w - 1; a++) {
    const C = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]];
    const v = C.map(([p, q]) => fAt(p, q));
    if (v[0] <= 0 && v[1] <= 0 && v[2] <= 0 && v[3] <= 0) continue;
    const poly = []; // { id, key? }
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) & 3;
      if (v[k] > 0) poly.push({ id: corner(C[k][0], C[k][1]) });
      if ((v[k] > 0) !== (v[k2] > 0)) {
        // order the edge endpoints canonically (lower index first) so both cells share the crossing
        const [p1, p2] = k === 0 || k === 1 ? [C[k], C[k2]] : [C[k2], C[k]];
        const key = cross(p1[0], p1[1], p2[0], p2[1]);
        poly.push({ id: emap.get(key), key });
      }
    }
    for (let k = 1; k < poly.length - 1; k++) idx.push(poly[0].id, poly[k + 1].id, poly[k].id); // faces +y
    // walls: consecutive crossings in the polygon are a contour segment
    for (let k = 0; k < poly.length; k++) {
      const A = poly[k], Bv = poly[(k + 1) % poly.length];
      if (A.key === undefined || Bv.key === undefined) continue;
      const at = wmap.get(A.key), ab = at + 1, bt = wmap.get(Bv.key), bb = bt + 1;
      // winding: the cell polygon runs clockwise seen from above (c0 -> c1 -> c2 -> c3), so for a contour segment A -> B
      // the outside is (ez, -ex) and the quad (at, bt, bb) has exactly that normal: no test (a normal-based test picked
      // the wrong side at sharp coastal corners, culling the wall and showing the shadowed slab under the tile)
      idx.push(at, bt, bb, at, bb, ab);
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), info: new Float32Array(inf), index: new Uint32Array(idx), c: Tl.c };
}

/** the coast as polylines (marching squares on the land field, segments chained) for the shelf line — unused if empty */
export function tileCentroids() { return buildPlan().tiles.map((t) => t.c.slice()); }

// ------------------------------------------------------------------------------------------------ fingerprint
/** FNV-1a of the integer tables (and seeds to 1e-5): Node and the page must agree */
export function fingerprint() {
  const P = buildPlan(), W = P.waves;
  const parts = [
    NX, NZ,
    P.sx.map((v) => v.toFixed(5)).join(","), P.sz.map((v) => v.toFixed(5)).join(","),
    P.tiles.map((t) => `${t.n}/${t.dropped}`).join(","),
    P.adj.map((a) => a.join(".")).join("|"),
    Array.from(W.flipMs).join(","),
    W.list.map((L) => `${L.seed}:${L.order.join(".")}:${L.layer.join(".")}`).join("|"),
  ];
  const s = parts.join("#");
  let hsh = 0x811c9dc5;
  for (let k = 0; k < s.length; k++) { hsh ^= s.charCodeAt(k); hsh = Math.imul(hsh, 0x01000193) >>> 0; }
  return hsh.toString(16).padStart(8, "0");
}
