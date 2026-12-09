// styles/chip-chain/chain-plan.js — the planner for "chip-chain" (numbered step chips in hovering tinted boxes; a rule
// and an elbowed arrow hop between four invented coastal regions). THREE-free, Node-safe: imported by style.js for
// the picture AND by the demo's scene.config.js for the camera gates and the SCORE, so both read ONE plan.
//
//   createChain(P)   -> plan: land outlines (seeded midpoint-displacement coasts), regions (each land split along
//                       seeded borders between two coast points), the four boxes and their chips, the rule pieces
//                       (orthogonal routes over the sea + the rules inside each box), and pure functions of t for
//                       every state the picture needs (box fade / strength, chip pop, how much of each piece is drawn,
//                       where the arrow head is, the finale sweep). Integer/table timing only: Node and Chrome agree.
//   bakeField(plan)  -> PICTURE only: land mask, hillshade and sea-shelf grids over the map rectangle (baked once).
//
// No Math.sin/cos/exp/pow anywhere in here (only + - * / sqrt and seeded integer hashing), so the geometry, the
// lengths and the hash are bit-identical in Node and in the page (checked by scene.config.js against RUN_HASH).
import { rng, clamp, smoothstep, ease } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";

// ---------------------------------------------------------------- small geometry helpers (x, z pairs)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dist = (a, b) => { const dx = a[0] - b[0], dz = a[1] - b[1]; return Math.sqrt(dx * dx + dz * dz); };
/** signed area in the (x, z) plane (shoelace) */
export function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
export function pointInPoly(q, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segCross(a, b, c, d) {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}
/** true if the closed polygon crosses itself (O(n^2), run once at load) */
export function selfCrosses(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(a, b, p[j], p[(j + 1) % n])) return true;
    }
  }
  return false;
}
export function pathLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; }
/** point and unit direction at arc length s along an open polyline */
export function pointAt(pts, s) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = dist(pts[i - 1], pts[i]);
    if (s <= acc + L || i === pts.length - 1) {
      const u = L > 0 ? clamp((s - acc) / L) : 0, a = pts[i - 1], b = pts[i];
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dir: L > 0 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L] : [1, 0], i };
    }
    acc += L;
  }
  return { p: pts[0].slice(), dir: [1, 0], i: 0 };
}
/** the first s points of a polyline (for gates / heads) */
export function trimPath(pts, s) {
  const out = [pts[0].slice()];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = dist(pts[i - 1], pts[i]);
    if (acc + L >= s) { const u = L > 0 ? (s - acc) / L : 0; out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]); return out; }
    out.push(pts[i].slice()); acc += L;
  }
  return out;
}

/**
 * fractal(pts, closed, { levels, amp, maxDisp }, R): seeded midpoint displacement. Each level inserts a midpoint
 * pushed sideways by (r - .5) * 2 * amp * segment length (capped at maxDisp metres), so long off-screen edges stay tame.
 */
function fractal(pts, closed, o, R) {
  let P = pts.map((p) => [p[0], p[1]]);
  let amp = o.amp;
  for (let l = 0; l < o.levels; l++, amp *= o.decay ?? 1) {
    const out = [], n = P.length, m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = P[i], b = P[(i + 1) % n];
      out.push(a);
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.sqrt(dx * dx + dz * dz) || 1;
      let k = (R.next() - 0.5) * 2 * amp;
      if (Math.abs(k * L) > o.maxDisp) k = (k < 0 ? -o.maxDisp : o.maxDisp) / L;
      out.push([(a[0] + b[0]) / 2 - dz * k, (a[1] + b[1]) / 2 + dx * k]);
    }
    if (!closed) out.push(P[n - 1]);
    P = out;
  }
  return P;
}
function nearestIndex(poly, q) {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < poly.length; i++) { const d = dist(poly[i], q); if (d < bd) { bd = d; bi = i; } }
  return bi;
}
/** split a closed polygon along a polyline from its vertex nearest `from` to its vertex nearest `to` */
function splitPoly(poly, from, to, via, o, R) {
  const ia = nearestIndex(poly, from), ib = nearestIndex(poly, to);
  if (ia === ib) throw new Error("chain-plan: split endpoints collapse");
  const border = fractal([poly[ia], ...via, poly[ib]], false, o, R);
  const inner = border.slice(1, -1);
  const n = poly.length;
  const r1 = [], r2 = [];
  for (let i = ia; ; i = (i + 1) % n) { r1.push(poly[i]); if (i === ib) break; }
  for (let k = inner.length - 1; k >= 0; k--) r1.push(inner[k]);
  for (let i = ib; ; i = (i + 1) % n) { r2.push(poly[i]); if (i === ia) break; }
  for (const q of inner) r2.push(q);
  return { r1, r2, border };
}
// a fixed unit 7-gon (hand-typed: no trig at load) for islands
const HEPT = [[1, 0], [0.6235, 0.7818], [-0.2225, 0.9749], [-0.901, 0.4339], [-0.901, -0.4339], [-0.2225, -0.9749], [0.6235, -0.7818]];

// ---------------------------------------------------------------- the plan
/** createChain(P = STYLE_SPEC.plan) -> plan (see header) */
export function createChain(P) {
  const R = rng(P.seed);
  const H = P.heights;

  // ---- lands and regions
  const lands = [], regions = [], borders = [];
  const outlines = [...P.lands];
  (P.isles ?? []).forEach((s, k) => {
    const Ri = R.fork(900 + k);
    outlines.push({ id: `isle${k}`, region: `isle${k}`, outline: HEPT.map(([c, d]) => { const r = s.r * (0.78 + 0.44 * Ri.next()); return [s.c[0] + c * r, s.c[1] + d * r]; }) });
  });
  for (const L of outlines) {
    const coast = fractal(L.outline, true, P.coast, R.fork(L.id.length * 131 + L.outline.length));
    if (selfCrosses(coast)) throw new Error(`chain-plan: coast of ${L.id} crosses itself`);
    lands.push({ id: L.id, coast });
    let pieces = { [L.region]: coast };
    (L.splits ?? []).forEach((S, si) => {
      const src = pieces[S.poly];
      if (!src) throw new Error(`chain-plan: no region ${S.poly} to split in ${L.id}`);
      const { r1, r2, border } = splitPoly(src, S.from, S.to, S.via ?? [], P.borderFractal, R.fork(7000 + si * 17 + L.id.length));
      const names = Object.keys(S.parts);
      const [nA, nB] = names;
      const r1isA = pointInPoly(S.parts[nA], r1);
      if (r1isA === pointInPoly(S.parts[nB], r1)) throw new Error(`chain-plan: split of ${S.poly} does not separate ${nA}/${nB}`);
      delete pieces[S.poly];
      pieces[nA] = r1isA ? r1 : r2; pieces[nB] = r1isA ? r2 : r1;
      borders.push({ land: L.id, pts: border });
    });
    for (const [id, poly] of Object.entries(pieces)) {
      if (selfCrosses(poly)) throw new Error(`chain-plan: region ${id} crosses itself`);
      regions.push({ id, land: L.id, poly, box: -1 });
    }
  }

  // ---- boxes and chips (world x, z of the hovering layer)
  const B = P.box;
  const boxes = P.boxes.map((b, i) => {
    const n = b.chips.length, w = B.w1 + (n - 1) * B.pitch, d = B.d;
    const cz = b.c[1] + B.chipZ;
    const chips = b.chips.map((c, k) => ({ ...c, x: b.c[0] + (k - (n - 1) / 2) * B.pitch, z: cz, box: i }));
    const reg = regions.find((r) => r.id === b.region);
    if (!reg) throw new Error(`chain-plan: box ${b.id} has no region ${b.region}`);
    reg.box = i;
    return {
      ...b, i, w, d, x0: b.c[0] - w / 2, x1: b.c[0] + w / 2, z0: b.c[1] - d / 2, z1: b.c[1] + d / 2, chipZ: cz, chips,
      edge: (side) => (side === "E" ? [b.c[0] + w / 2, cz] : [b.c[0] - w / 2, cz]),
    };
  });
  const byId = Object.fromEntries(boxes.map((b) => [b.id, b]));
  const chips = boxes.flatMap((b) => b.chips);
  chips.sort((a, b) => a.n - b.n);

  // ---- rule pieces: inside each box (entry edge -> chips -> exit edge) and the routes between boxes
  const pieces = P.pieces.map((q, j) => {
    let pts;
    if (q.route) {
      const [fa, fs] = q.route.from, [ta, ts] = q.route.to;
      const s0 = byId[fa].edge(fs), s1 = byId[ta].edge(ts), vx = q.route.viaX;
      pts = [s0, [vx, s0[1]], [vx, s1[1]], s1];
    } else {
      const b = byId[q.box];
      pts = q.path.map((k) => (k === "E" || k === "W" ? b.edge(k) : (() => { const c = chips.find((c2) => c2.n === k); return [c.x, c.z]; })()));
    }
    // drop zero-length steps
    pts = pts.filter((p, k) => k === 0 || dist(p, pts[k - 1]) > 1e-9);
    const L = pathLength(pts);
    const knots = q.knots.map(([t, v]) => [t, typeof v === "number" ? v * L : Math.min(L, v.m)]);
    return { ...q, j, pts, L, knots, owner: boxes.findIndex((b) => b.id === q.owner) };
  });

  // the whole chain as ONE polyline (finale): pieces in order, joints de-duplicated; piece offsets along it
  const chain = [];
  const offsets = [];
  let acc = 0;
  for (const q of pieces) {
    offsets.push(acc);
    for (const p of q.pts) if (!chain.length || dist(p, chain[chain.length - 1]) > 1e-9) chain.push(p.slice());
    acc += q.L;
  }
  const chainL = pathLength(chain);

  // ---- timing (all from the table in P.time)
  const T = P.time;
  const sweep = T.sweep; // [t0, t1]: the finale light runs the whole chain at an even speed
  const sweepS = (t) => chainL * clamp((t - sweep[0]) / (sweep[1] - sweep[0]));
  const tOfChainS = (s) => sweep[0] + (sweep[1] - sweep[0]) * (s / chainL);
  // box k re-lights when the finale light reaches the box itself (the start of the rule inside it)
  const relight = boxes.map((b) => {
    const j = pieces.findIndex((q) => q.box === b.id);
    return j < 0 ? sweep[0] : tOfChainS(offsets[j]);
  });
  const boxOn = (i, t) => ease.outCubic(clamp((t - T.boxOn[boxes[i].id]) / T.boxFade));
  const boxStrength = (i, t) => {
    const id = boxes[i].id, d0 = T.dim[id] ?? Infinity;
    let s = 1;
    if (t > d0) s = 1 - (1 - T.dimTo) * smoothstep(d0, d0 + T.dimDur, t);
    if (t > relight[i]) s += (1 - s) * smoothstep(relight[i], relight[i] + T.relightDur, t);
    return s;
  };
  const chipPop = (n, t) => {
    const t0 = T.pops[n - 1];
    if (t <= t0) return 0;
    const u = (t - t0) / T.popDur;
    return u >= 1 ? 1 : ease.outBack(u, T.overshoot);
  };
  /** arc length of piece j drawn at t (piecewise linear in t between knots = even speed within each move) */
  const pieceS = (j, t) => {
    const K = pieces[j].knots;
    if (t <= K[0][0]) return 0;
    for (let k = 1; k < K.length; k++) {
      if (t <= K[k][0]) { const [t0, s0] = K[k - 1], [t1, s1] = K[k]; return s0 + ((s1 - s0) * (t - t0)) / (t1 - t0); }
    }
    return K[K.length - 1][1];
  };
  /** the moving arrow tip: the drawing head of the last started piece (null before the first piece) */
  const headAt = (t) => {
    let j = -1;
    for (let k = 0; k < pieces.length; k++) if (t > pieces[k].knots[0][0]) j = k;
    if (j < 0) return null;
    const s = pieceS(j, t), q = pieces[j];
    return { j, s, ...pointAt(q.pts, s), done: s >= q.L - 1e-9 };
  };

  // ---- fingerprint (FNV-1a over the integer-rounded plan): Node (sound) and Chrome (picture) must agree
  let h = 0x811c9dc5;
  const mix = (v) => { h ^= v | 0; h = Math.imul(h, 0x01000193) >>> 0; };
  for (const q of pieces) { mix(Math.round(q.L * 1e5)); for (const [t, s] of q.knots) { mix(Math.round(t * 1e3)); mix(Math.round(s * 1e5)); } }
  for (const r of regions) { mix(r.poly.length); mix(Math.round(polyArea(r.poly) * 1e3)); }
  for (const t of relight) mix(Math.round(t * 1e5));
  mix(Math.round(chainL * 1e5));
  const hash = (h >>> 0).toString(16).padStart(8, "0");

  return {
    P, H, lands, regions, borders, boxes, chips, pieces, chain, chainL, offsets, relight, hash,
    boxOn, boxStrength, chipPop, pieceS, headAt, sweepS, tOfChainS,
  };
}

// ---------------------------------------------------------------- the baked field (picture only)
/**
 * bakeField(plan, { ppm }) -> { nx, nz, x0, z0, cell, land (Uint8 mask), shade (Float32 hillshade, 1 = flat),
 *   shelf (Float32 0..1, 1 at the coast fading out to sea), tone (Float32 ~1 large-scale sea variation) }
 *   Scanline-rasterised coasts, a two-pass chamfer distance transform each way, fbm relief faded in from the coast,
 *   and a Lambert hillshade lit from the north-west (upper left of frame).
 */
export function bakeField(plan, o = {}) {
  const P = plan.P, Rc = P.rect, F = P.field;
  const ppm = o.ppm ?? F.ppm;
  const nx = Math.round((Rc.x1 - Rc.x0) * ppm), nz = Math.round((Rc.z1 - Rc.z0) * ppm);
  const cell = (Rc.x1 - Rc.x0) / nx;
  const N = nx * nz;
  const land = new Uint8Array(N);
  // scanline fill (even-odd over every coast)
  const edges = [];
  for (const L of plan.lands) { const c = L.coast; for (let i = 0; i < c.length; i++) edges.push([c[i], c[(i + 1) % c.length]]); }
  const xs = [];
  for (let j = 0; j < nz; j++) {
    const z = Rc.z0 + (j + 0.5) * cell;
    xs.length = 0;
    for (const [a, b] of edges) {
      if ((a[1] <= z && b[1] > z) || (b[1] <= z && a[1] > z)) xs.push(a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - Rc.x0) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - Rc.x0) / cell - 0.5));
      for (let i = i0; i <= i1; i++) land[j * nx + i] = 1;
    }
  }
  // chamfer distance (cells) to the other class
  const dtrans = (want) => {
    const D = new Float32Array(N);
    const BIG = 1e9, S2 = 1.41421356;
    for (let k = 0; k < N; k++) D[k] = land[k] === want ? BIG : 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; let v = D[k];
      if (v === 0) continue;
      if (i > 0) v = Math.min(v, D[k - 1] + 1);
      if (j > 0) { v = Math.min(v, D[k - nx] + 1); if (i > 0) v = Math.min(v, D[k - nx - 1] + S2); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + S2); }
      D[k] = v;
    }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i; let v = D[k];
      if (v === 0) continue;
      if (i < nx - 1) v = Math.min(v, D[k + 1] + 1);
      if (j < nz - 1) { v = Math.min(v, D[k + nx] + 1); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + S2); if (i > 0) v = Math.min(v, D[k + nx - 1] + S2); }
      D[k] = v;
    }
    return D;
  };
  const dIn = dtrans(1), dOut = dtrans(0);
  // relief height (metres of "virtual" relief, only for the hillshade)
  const Hm = new Float32Array(N);
  const rf = F.relief;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!land[k]) continue;
    const x = Rc.x0 + (i + 0.5) * cell, z = Rc.z0 + (j + 0.5) * cell;
    const n = fbm2(x * rf.freq, z * rf.freq, { seed: P.seed + 11, octaves: rf.octaves });
    const rd = fbm2(x * rf.freq * 0.55 + 7.3, z * rf.freq * 0.55 - 3.1, { seed: P.seed + 29, octaves: 3 }) * 2 - 1;
    const ridge = 1 - rd * rd; // smooth crest (no crease: a crease reads as a flat dark plateau)
    Hm[k] = (Math.max(0, n - rf.base) + ridge * ridge * rf.ridge) * rf.height;
  }
  const shade = new Float32Array(N), shelf = new Float32Array(N), tone = new Float32Array(N);
  const Lx = F.light[0], Ly = F.light[1], Lz = F.light[2];
  const Ll = Math.sqrt(Lx * Lx + Ly * Ly + Lz * Lz), lx = Lx / Ll, ly = Ly / Ll, lz = Lz / Ll;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const x = Rc.x0 + (i + 0.5) * cell, z = Rc.z0 + (j + 0.5) * cell;
    if (land[k]) {
      const hl = i > 0 ? Hm[k - 1] : Hm[k], hr = i < nx - 1 ? Hm[k + 1] : Hm[k];
      const hu = j > 0 ? Hm[k - nx] : Hm[k], hd = j < nz - 1 ? Hm[k + nx] : Hm[k];
      const gx = (hr - hl) / (2 * cell), gz = (hd - hu) / (2 * cell);
      const nl = Math.sqrt(gx * gx + 1 + gz * gz);
      const dot = (-gx * lx + ly - gz * lz) / nl;
      // the relief fades out toward the coast (the shading deviation, not the height: no false cliff at the shore)
      const up = smoothstep(0, rf.coastRamp, dIn[k] * cell);
      shade[k] = clamp(1 + (dot / ly - 1) * up, F.shadeRange[0], F.shadeRange[1]);
    } else shade[k] = 1;
    const dd = (land[k] ? 0 : dOut[k]) * cell;
    shelf[k] = land[k] ? 1 : 1 - smoothstep(0, F.shelf, dd);
    tone[k] = 1 + (fbm2(x * 0.07, z * 0.07, { seed: P.seed + 53, octaves: 3 }) - 0.5) * F.seaTone;
  }
  return { nx, nz, x0: Rc.x0, z0: Rc.z0, x1: Rc.x1, z1: Rc.z1, cell, land, shade, shelf, tone };
}

/** sub/dist re-exported for the demo's gates */
export const geom = { sub, dist };
