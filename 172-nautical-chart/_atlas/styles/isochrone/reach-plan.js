// styles/isochrone/reach-plan.js — the isochrone planner (pure, THREE-free, Node-safe; imports only kit/time.js).
// One plan is the single source of truth for the picture (roads, lots, buildings, the arrival field the shaders read),
// the camera and every sound cue:
//   - a seeded, irregular street grid on both banks of a river (the river centreline is a hand-typed table, smoothed
//     with Catmull-Rom: + - * / only), one straight diagonal FAST road through the west part (nodes near it are snapped
//     onto it, streets it crosses are split), and ONE bridge: the only edge that crosses the water;
//   - edge time = round(length_mm-exact / speed x 1000) — integers; Dijkstra from the pin gives an INTEGER arrival time
//     at every node (ties broken by node index), so Node (sound) and Chrome (picture) agree to the bit; the demo records
//     a fingerprint of the arrival table and throws on a mismatch;
//   - along an edge the front is interpolated: arrival(u) = min(A[a] + u T, A[b] + (1 - u) T);
//   - lots = grid cells inset by half road widths and cut by the fast road; buildings split each lot; each building
//     takes the band of its NEAREST ROAD POINT; the arrival field (fieldGrid) adds a walking time off the road so the
//     colour spills into the lots behind the front;
//   - tau(t): a piecewise-linear playback clock (art-directed knots, some pinned to planned events such as "the front
//     reaches the bridge"); tOf(tau) is its exact inverse, so every junction tick lands on its frame.
// Coordinates: metres, x east, z south (three.js ground plane), the town base is centred on the origin.
import { rng } from "../../kit/time.js";

export const r3 = (v) => Math.round(v * 1000) / 1000;
const sq = (x) => x * x;

/** uniform Catmull-Rom through [[x, z], ...] (end points duplicated), n samples per segment -> dense [[x, z], ...] */
export function catmullRom(pts, n) {
  const P = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    for (let k = 0; k < n; k++) {
      const u = k / n, u2 = u * u, u3 = u2 * u;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}

/** makeRiver(R) -> { pts (dense centreline, z ascending), halfWidth, xAt(z) } (linear lookup in the dense table) */
export function makeRiver(R) {
  const pts = catmullRom(R.pts, R.samples ?? 8);
  const xAt = (z) => {
    if (z <= pts[0][1]) return pts[0][0];
    let lo = 0, hi = pts.length - 1;
    if (z >= pts[hi][1]) return pts[hi][0];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][1] <= z) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi];
    return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
  };
  return { pts, halfWidth: R.halfWidth, xAt };
}

// ---------------------------------------------------------------- small convex-polygon kit (x, z pairs)
/** signed area (positive = counter-clockwise in a right-handed x-y frame; here x-z) */
export function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
  return a / 2;
}
export function polyCentroid(p) {
  let cx = 0, cz = 0;
  for (const q of p) { cx += q[0]; cz += q[1]; }
  return [cx / p.length, cz / p.length];
}
/** keep the part of convex polygon p where a*x + b*z + c >= 0 (Sutherland-Hodgman, one plane) */
export function clipHalf(p, a, b, c) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length];
    const dp = a * P[0] + b * P[1] + c, dq = a * Q[0] + b * Q[1] + c;
    if (dp >= 0) out.push(P);
    if ((dp >= 0) !== (dq >= 0)) {
      const u = dp / (dp - dq);
      out.push([P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u]);
    }
  }
  return out;
}
/** inset a convex polygon: side k (p[k] -> p[k+1]) moves inward by d[k] (number = all sides). null if it collapses. */
export function insetPoly(p, d) {
  const n = p.length, ccw = polyArea(p) > 0;
  const L = [];
  for (let k = 0; k < n; k++) {
    const A = p[k], B = p[(k + 1) % n];
    const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.sqrt(dx * dx + dz * dz) || 1;
    // inward normal: left of the edge when counter-clockwise
    let nx = -dz / len, nz = dx / len;
    if (!ccw) { nx = -nx; nz = -nz; }
    const dk = typeof d === "number" ? d : d[k];
    L.push({ px: A[0] + nx * dk, pz: A[1] + nz * dk, dx, dz });
  }
  const out = [];
  for (let k = 0; k < n; k++) {
    const l1 = L[(k + n - 1) % n], l2 = L[k];
    const den = l1.dx * l2.dz - l1.dz * l2.dx;
    if (Math.abs(den) < 1e-9) { out.push([l2.px, l2.pz]); continue; }
    const s = ((l2.px - l1.px) * l2.dz - (l2.pz - l1.pz) * l2.dx) / den;
    out.push([l1.px + l1.dx * s, l1.pz + l1.dz * s]);
  }
  // collapsed if orientation flipped or area tiny
  const a0 = polyArea(p), a1 = polyArea(out);
  if (a1 * a0 <= 0 || Math.abs(a1) < 1e-4) return null;
  // a vertex that jumped far outside means the polygon inverted locally
  for (let k = 0; k < n; k++) {
    const l = L[k], q = out[k], q2 = out[(k + 1) % n];
    const t = (q2[0] - q[0]) * l.dx + (q2[1] - q[1]) * l.dz;
    if (t <= 0) return null;
  }
  return out;
}
export const polyRound = (p) => p.map((q) => [r3(q[0]), r3(q[1])]);

// ---------------------------------------------------------------- the plan
/**
 * createReach(P) -> plan. P = spec.plan:
 *  { seed, base: { x0, x1, z0, z1 }, rows: [z...], west: { cols: [x...] }, east: { cols: [x...] }, bankOff,
 *    jitter: { x, z, tilt }, river: { pts, samples, halfWidth }, road: { street, fast, bridge } (widths),
 *    speed: { street, fast, bridge, walk } (m per time unit; walk = off-road spill), fast: { from: [x, z], to: [x, z], snap },
 *    bridgeRow, pin: [col, row], remove: { p, seed, keep: [[a, b]...] }, lots: { minArea }, build: {...}, trees: {...},
 *    time: { start, knots } }
 */
export function createReach(P) {
  const R = rng(P.seed);
  const river = makeRiver(P.river);
  const B = P.base;
  const nodes = [];
  const addNode = (x, z, o = {}) => { nodes.push({ id: nodes.length, x: r3(x), z: r3(z), ...o }); return nodes.length - 1; };
  const rows = P.rows, nR = rows.length, J = P.jitter;

  // ---- grid nodes. West: cols (left to right) then the bank column; east: the bank column then cols.
  const west = [], east = [];
  const WC = P.west.cols, EC = P.east.cols;
  for (let i = 0; i < WC.length; i++) {
    const col = [];
    for (let j = 0; j < nR; j++) {
      const x = WC[i] + R.range(-J.x, J.x);
      const z = rows[j] + R.range(-J.z, J.z) + J.tilt * x;
      col.push(addNode(x, z, { side: 0, i, j }));
    }
    west.push(col);
  }
  {
    const col = [];
    for (let j = 0; j < nR; j++) {
      const z = rows[j] + R.range(-J.z, J.z) * 0.5;
      col.push(addNode(river.xAt(z) - P.bankOff, z, { side: 0, i: WC.length, j, bank: true }));
    }
    west.push(col);
  }
  {
    const col = [];
    for (let j = 0; j < nR; j++) {
      const z = rows[j] + R.range(-J.z, J.z) * 0.5;
      col.push(addNode(river.xAt(z) + P.bankOff, z, { side: 1, i: 0, j, bank: true }));
    }
    east.push(col);
  }
  for (let i = 0; i < EC.length; i++) {
    const col = [];
    for (let j = 0; j < nR; j++) {
      const x = EC[i] + R.range(-J.x, J.x);
      const z = rows[j] + R.range(-J.z, J.z) + J.tilt * x;
      col.push(addNode(x, z, { side: 1, i: i + 1, j }));
    }
    east.push(col);
  }

  // ---- the fast road: a straight line from F0 to F1; west nodes within `snap` move onto it
  const F0 = P.fast.from, F1 = P.fast.to;
  const fdx = F1[0] - F0[0], fdz = F1[1] - F0[1], fL = Math.sqrt(fdx * fdx + fdz * fdz);
  const fux = fdx / fL, fuz = fdz / fL, fnx = -fuz, fnz = fux; // unit direction, unit normal
  const fastSD = (x, z) => (x - F0[0]) * fnx + (z - F0[1]) * fnz; // signed distance to the fast line
  const fastU = (x, z) => ((x - F0[0]) * fux + (z - F0[1]) * fuz) / fL; // 0..1 along F0 -> F1
  const onFast = new Set();
  for (let i = 0; i < west.length - 1; i++) for (let j = 0; j < nR; j++) {
    const n = nodes[west[i][j]];
    const d = fastSD(n.x, n.z);
    if (Math.abs(d) < P.fast.snap) { n.x = r3(n.x - d * fnx); n.z = r3(n.z - d * fnz); onFast.add(n.id); }
  }

  // ---- street edges (grid), then seeded removals, then fast-road splits, then the bridge
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  let streets = [];
  const grid = (G, side) => {
    for (let i = 0; i < G.length; i++) for (let j = 0; j < nR; j++) {
      if (i + 1 < G.length) streets.push({ a: G[i][j], b: G[i + 1][j], cls: "street", side, dir: "h", i, j });
      if (j + 1 < nR) streets.push({ a: G[i][j], b: G[i][j + 1], cls: "street", side, dir: "v", i, j, bank: nodes[G[i][j]].bank });
    }
  };
  grid(west, 0); grid(east, 1);
  const pinId = west[P.pin[0]][P.pin[1]];
  const bridgeW = west[west.length - 1][P.bridgeRow], bridgeE = east[0][P.bridgeRow];
  // removals: never the bank streets, the outer ring, anything touching the pin or the bridge ends; keep connected
  const removed = new Set();
  {
    const RR = rng(P.remove.seed);
    const keep = new Set((P.remove.keep ?? []).map(([a, b]) => key(a, b)));
    const order = streets.map((e, k) => ({ k, r: RR.next() }));
    const deg = new Map();
    for (const e of streets) { deg.set(e.a, (deg.get(e.a) ?? 0) + 1); deg.set(e.b, (deg.get(e.b) ?? 0) + 1); }
    const connected = (skip) => {
      // BFS over street edges minus removed minus skip; both banks are separately connected (no bridge yet)
      const adj = new Map();
      for (const e of streets) {
        const kk = key(e.a, e.b);
        if (removed.has(kk) || kk === skip) continue;
        (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)).push(e.b);
        (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)).push(e.a);
      }
      for (const side of [0, 1]) {
        const ids = nodes.filter((n) => n.side === side).map((n) => n.id);
        const seen = new Set([ids[0]]), q = [ids[0]];
        while (q.length) { const v = q.pop(); for (const w of adj.get(v) ?? []) if (!seen.has(w)) { seen.add(w); q.push(w); } }
        if (seen.size !== ids.length) return false;
      }
      return true;
    };
    for (const { k, r } of order) {
      if (r >= P.remove.p) continue;
      const e = streets[k], kk = key(e.a, e.b);
      const na = nodes[e.a], nb = nodes[e.b];
      if (keep.has(kk) || e.bank || na.bank && e.dir === "v") continue;
      if ([e.a, e.b].some((v) => v === pinId || v === bridgeW || v === bridgeE)) continue;
      if (na.j === 0 || na.j === nR - 1 || (e.dir === "h" && (nb.j === 0 || nb.j === nR - 1))) continue;
      if (e.dir === "v" && (na.i === 0 || (e.side === 0 ? na.i === west.length - 1 : na.i === east.length - 1))) continue;
      if (onFast.has(e.a) || onFast.has(e.b)) continue;
      if (deg.get(e.a) <= 2 || deg.get(e.b) <= 2) continue;
      if (!connected(kk)) continue;
      removed.add(kk);
      deg.set(e.a, deg.get(e.a) - 1); deg.set(e.b, deg.get(e.b) - 1);
    }
    streets = streets.filter((e) => !removed.has(key(e.a, e.b)));
  }
  // split west streets the fast line crosses
  const fastPts = [...onFast].map((id) => ({ id, u: fastU(nodes[id].x, nodes[id].z) }));
  const split = [];
  for (const e of streets) {
    if (e.side !== 0) { split.push(e); continue; }
    const a = nodes[e.a], b = nodes[e.b];
    const da = fastSD(a.x, a.z), db = fastSD(b.x, b.z);
    if (onFast.has(e.a) || onFast.has(e.b) || (da > 0) === (db > 0)) { split.push(e); continue; }
    const s = da / (da - db);
    const x = a.x + (b.x - a.x) * s, z = a.z + (b.z - a.z) * s;
    const u = fastU(x, z);
    if (u <= 0 || u >= 1) { split.push(e); continue; }
    const m = addNode(x, z, { side: 0, fast: true, i: -1, j: -1 });
    fastPts.push({ id: m, u });
    split.push({ ...e, b: m, half: 1 }, { ...e, a: m, half: 2 });
  }
  streets = split;
  for (const id of onFast) nodes[id].fast = true;
  fastPts.sort((p, q) => p.u - q.u || p.id - q.id);
  const fastEnds = [addNode(F0[0], F0[1], { side: 0, fast: true, end: true, i: -1, j: -1 }), addNode(F1[0], F1[1], { side: 0, fast: true, end: true, i: -1, j: -1 })];
  const fastChain = [fastEnds[0], ...fastPts.map((p) => p.id), fastEnds[1]];
  const edges = [...streets];
  for (let k = 0; k + 1 < fastChain.length; k++) edges.push({ a: fastChain[k], b: fastChain[k + 1], cls: "fast", side: 0 });
  edges.push({ a: bridgeW, b: bridgeE, cls: "bridge", side: 2 });

  // ---- integer edge times + Dijkstra from the pin
  const width = { street: P.road.street, fast: P.road.fast, bridge: P.road.bridge };
  for (const e of edges) {
    const a = nodes[e.a], b = nodes[e.b];
    const dx = Math.round((b.x - a.x) * 1000), dz = Math.round((b.z - a.z) * 1000); // integer mm
    e.lenMM = Math.sqrt(dx * dx + dz * dz);
    e.len = e.lenMM / 1000;
    e.T = Math.max(1, Math.round(e.lenMM / P.speed[e.cls]));
    e.hw = width[e.cls] / 2;
  }
  const adj = nodes.map(() => []);
  edges.forEach((e, k) => { adj[e.a].push(k); adj[e.b].push(k); });
  const A = new Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(-1), done = new Array(nodes.length).fill(false);
  A[pinId] = 0;
  for (;;) {
    let v = -1;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && A[k] < Infinity && (v < 0 || A[k] < A[v])) v = k;
    if (v < 0) break;
    done[v] = true;
    for (const k of adj[v]) {
      const e = edges[k], w = e.a === v ? e.b : e.a;
      const nv = A[v] + e.T;
      if (nv < A[w]) { A[w] = nv; prev[w] = v; }
    }
  }
  if (A.some((x) => x === Infinity)) throw new Error("reach-plan: graph not connected: " + JSON.stringify(nodes.filter((n, k) => A[k] === Infinity).slice(0, 8)));

  // ---- where is the front along an edge / at any point
  const inBase = (x, z, m = 0) => x >= B.x0 - m && x <= B.x1 + m && z >= B.z0 - m && z <= B.z1 + m;
  const sideOf = (x, z) => (x < river.xAt(z) ? 0 : 1);
  /** nearest road point: { arr, d, e, u } over edges on the same bank (bridge counts for both) */
  function nearestRoad(x, z) {
    const s = sideOf(x, z);
    let best = null;
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k];
      if (e.side !== 2 && e.side !== s) continue;
      const a = nodes[e.a], b = nodes[e.b];
      const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez;
      let u = ((x - a.x) * ex + (z - a.z) * ez) / L2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const px = a.x + ex * u, pz = a.z + ez * u;
      const d = Math.sqrt(sq(x - px) + sq(z - pz)) - e.hw;
      if (!best || d < best.d) best = { d, k, u };
    }
    const e = edges[best.k];
    best.arr = Math.min(A[e.a] + best.u * e.T, A[e.b] + (1 - best.u) * e.T);
    return best;
  }

  // ---- lots: grid cells inset by half road widths, cut by the fast road, clipped to the base
  const hasEdge = new Set();
  for (const e of edges) if (e.cls === "street") hasEdge.add(key(e.a, e.b));
  // a split street side counts as present when both halves exist: remember originals
  const presentSide = (a, b) => {
    if (hasEdge.has(key(a, b))) return true;
    // split by the fast road: a - m - b with m a fast node
    for (const k of adj[a]) {
      const e = edges[k], m = e.a === a ? e.b : e.a;
      if (!nodes[m].fast || nodes[m].i !== -1) continue;
      if (adj[m].some((k2) => { const e2 = edges[k2]; return e2.cls === "street" && (e2.a === b || e2.b === b); })) return true;
    }
    return false;
  };
  const lots = [];
  const hwS = P.road.street / 2, hwF = P.road.fast / 2;
  const cells = (G, side) => {
    for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < nR; j++) {
      const c = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]];
      const poly = c.map((id) => [nodes[id].x, nodes[id].z]);
      const d = [0, 1, 2, 3].map((k) => (presentSide(c[k], c[(k + 1) % 4]) ? hwS : -0.002));
      const ins = insetPoly(poly, d);
      if (!ins) continue;
      const parts = side === 0
        ? [clipHalf(ins, fnx, fnz, -(F0[0] * fnx + F0[1] * fnz) - hwF), clipHalf(ins, -fnx, -fnz, (F0[0] * fnx + F0[1] * fnz) - hwF)]
        : [ins];
      for (let pp of parts) {
        if (pp.length < 3) continue;
        pp = clipHalf(pp, 1, 0, -B.x0); if (pp.length < 3) continue;
        pp = clipHalf(pp, -1, 0, B.x1); if (pp.length < 3) continue;
        pp = clipHalf(pp, 0, 1, -B.z0); if (pp.length < 3) continue;
        pp = clipHalf(pp, 0, -1, B.z1); if (pp.length < 3) continue;
        const area = Math.abs(polyArea(pp));
        if (area < P.lots.minArea) continue;
        // row axis = direction of the cell's top side; col axis = its left side
        const ra = [poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]];
        lots.push({ poly: polyRound(pp), side, i, j, area, axis: ra });
      }
    }
  };
  cells(west, 0); cells(east, 1);

  // ---- buildings: each lot split along its longer axis into 1-3 pieces, each inset by a margin
  const BU = P.build, RB = rng(BU.seed);
  const buildings = [];
  for (let li = 0; li < lots.length; li++) {
    const lot = lots[li];
    const p = lot.poly;
    // longer extent: project onto the row axis and its normal
    const al = Math.sqrt(lot.axis[0] ** 2 + lot.axis[1] ** 2);
    const ax = [lot.axis[0] / al, lot.axis[1] / al], nx = [-ax[1], ax[0]];
    const ext = (v) => { let lo = Infinity, hi = -Infinity; for (const q of p) { const s = q[0] * v[0] + q[1] * v[1]; if (s < lo) lo = s; if (s > hi) hi = s; } return [lo, hi]; };
    const ea = ext(ax), en = ext(nx);
    const long = ea[1] - ea[0] >= en[1] - en[0] ? ax : nx, [lo, hi] = long === ax ? ea : en;
    const span = hi - lo;
    let k = Math.max(1, Math.min(BU.maxSplit, Math.floor(span / BU.splitLen + RB.range(0, 0.6))));
    if (lot.area < BU.soloArea) k = 1;
    const cuts = [lo];
    for (let c = 1; c < k; c++) cuts.push(lo + (span * c) / k + RB.range(-0.12, 0.12) * span / k);
    cuts.push(hi);
    for (let c = 0; c < k; c++) {
      let piece = clipHalf(p, long[0], long[1], -(cuts[c] + (c > 0 ? BU.gap / 2 : 0)));
      if (piece.length < 3) continue;
      piece = clipHalf(piece, -long[0], -long[1], cuts[c + 1] - (c < k - 1 ? BU.gap / 2 : 0));
      if (piece.length < 3) continue;
      const fp = insetPoly(piece, BU.margin);
      if (!fp || Math.abs(polyArea(fp)) < BU.minArea) { RB.next(); continue; }
      let h = RB.range(BU.h[0], BU.h[1]);
      if (RB.chance(BU.tallP)) h *= BU.tallK;
      const fpr = polyRound(fp);
      const [cx, cz] = polyCentroid(fpr);
      buildings.push({ poly: fpr, h: r3(h), lot: li, side: lot.side, cx: r3(cx), cz: r3(cz) });
    }
  }

  // ---- promenade trees (white model spheres) along both banks, clear of the bridge
  const TR = P.trees, RT = rng(TR.seed);
  const trees = [];
  const zb = (nodes[bridgeW].z + nodes[bridgeE].z) / 2;
  for (const s of [-1, 1]) {
    for (let z = B.z0 + TR.step / 2; z < B.z1; z += TR.step) {
      const zz = z + RT.range(-TR.jitter, TR.jitter);
      if (Math.abs(zz - zb) < TR.clearBridge || zz < B.z0 + 0.12 || zz > B.z1 - 0.12) { RT.next(); continue; }
      const x = river.xAt(zz) + s * (P.river.halfWidth + TR.inset);
      trees.push({ x: r3(x), z: r3(zz), r: r3(RT.range(TR.r[0], TR.r[1])), side: s < 0 ? 0 : 1 });
    }
  }

  // ---- events (integer times)
  const vis = (id) => inBase(nodes[id].x, nodes[id].z, -0.02);
  const westBank = west[west.length - 1].filter(vis);
  const ev = {
    bank: Math.min(...westBank.map((id) => A[id])),
    bankNode: westBank.reduce((m, id) => (A[id] < A[m] ? id : m), westBank[0]),
    bridgeW: A[bridgeW], bridgeE: A[bridgeE],
    fastEntry: Math.min(...fastChain.filter(vis).map((id) => A[id])),
    fastEnd: Math.max(...fastChain.filter(vis).map((id) => A[id])),
  };
  // the latest point of the visible town (texel scan at 10 cm, land only) = the end of band 5
  let all = 0, allAt = null;
  for (let z = B.z0 + 0.05; z < B.z1; z += 0.1) {
    const xr = river.xAt(z);
    for (let x = B.x0 + 0.05; x < B.x1; x += 0.1) {
      if (Math.abs(x - xr) < P.river.halfWidth + 0.05) continue;
      const nr = nearestRoad(x, z);
      if (nr.d > 0) continue; // on a road (the lots' spill comes later by design)
      if (nr.arr > all) { all = nr.arr; allAt = [r3(x), r3(z)]; }
    }
  }
  ev.all = Math.round(all);
  ev.allAt = allAt;
  const bandW = ev.all / 5;
  const bandOf = (arr) => Math.max(0, Math.min(4, Math.floor(arr / bandW)));
  for (const b of buildings) {
    const nr = nearestRoad(b.cx, b.cz);
    b.arr = Math.round(nr.arr);
    b.band = bandOf(b.arr);
  }
  // junction crossings (for the ticks): visible nodes with degree >= 3, by arrival
  const junctions = nodes
    .filter((n) => vis(n.id) && adj[n.id].length >= 3)
    .map((n) => ({ id: n.id, tau: A[n.id], x: n.x, z: n.z, side: n.side, fast: !!n.fast }))
    .sort((p, q) => p.tau - q.tau || p.id - q.id);

  // ---- tau(t): piecewise linear through knots; values are numbers (time units), { band: k } (k x bandW) or
  //      { ev: "bridgeW", band: off } (an event plus an offset in bands)
  const knots = P.time.knots.map(([t, v]) => {
    let tau;
    if (typeof v === "number") tau = v;
    else if (v.ev) tau = ev[v.ev] + (v.band ?? 0) * bandW;
    else tau = v.band * bandW;
    return [t, tau];
  });
  for (let k = 1; k < knots.length; k++) if (!(knots[k][1] > knots[k - 1][1] && knots[k][0] > knots[k - 1][0])) {
    throw new Error(`reach-plan: tau knots not increasing at ${k}: ${JSON.stringify(knots)}`);
  }
  const tau = (t) => {
    if (t <= knots[0][0]) return knots[0][1] - (knots[0][0] - t) * 0; // holds (0) before the start
    for (let k = 1; k < knots.length; k++) if (t <= knots[k][0]) {
      const [t0, a0] = knots[k - 1], [t1, a1] = knots[k];
      return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
    }
    return knots[knots.length - 1][1];
  };
  const tOf = (x) => {
    if (x <= knots[0][1]) return knots[0][0];
    for (let k = 1; k < knots.length; k++) if (x <= knots[k][1]) {
      const [t0, a0] = knots[k - 1], [t1, a1] = knots[k];
      return t0 + ((t1 - t0) * (x - a0)) / (a1 - a0);
    }
    return Infinity;
  };

  // ---- fingerprint: arrivals, edges, building bands (FNV-1a over integers)
  let h = 0x811c9dc5;
  const mix = (v) => { v = v | 0; for (let s = 0; s < 4; s++) { h ^= (v >>> (8 * s)) & 255; h = Math.imul(h, 0x01000193) >>> 0; } };
  for (let k = 0; k < nodes.length; k++) { mix(A[k]); mix(Math.round(nodes[k].x * 1000)); mix(Math.round(nodes[k].z * 1000)); }
  for (const e of edges) { mix(e.a); mix(e.b); mix(e.T); }
  for (const b of buildings) { mix(b.band); mix(Math.round(b.h * 1000)); }
  mix(lots.length); mix(ev.all);
  const hash = (h >>> 0).toString(16).padStart(8, "0");

  return {
    P, river, nodes, edges, A, prev, pinId, bridgeW, bridgeE, fastChain, lots, buildings, trees, junctions, ev, bandW,
    bandOf, nearestRoad, sideOf, inBase, knots, tau, tOf, hash, fast: { F0, F1, fnx, fnz, fux, fuz, hw: hwF },
    pin: { x: nodes[pinId].x, z: nodes[pinId].z }, zBridge: zb,
  };
}

/**
 * fieldGrid(plan, { ppm, spill }) -> { w, h, data: Float32Array (row-major, row 0 = z0), x0, z0, ppm }
 *   arrival time in BANDS at each texel centre: on a road the interpolated front; off it, the nearest road point on the
 *   same bank (bridge = both) plus walking time (distance past the kerb / speed.walk); 99 = never (farther than
 *   `spill` from any road). PICTURE (and debug) only: nothing the sound uses depends on it.
 */
export function fieldGrid(plan, { ppm = 96, spill = 1.0 } = {}) {
  const { P, nodes, edges, A, river, bandW } = plan, B = P.base;
  const w = Math.round((B.x1 - B.x0) * ppm), h = Math.round((B.z1 - B.z0) * ppm);
  const data = new Float32Array(w * h).fill(99 * bandW);
  const sideRow = new Float64Array(h);
  for (let r = 0; r < h; r++) sideRow[r] = river.xAt(B.z0 + (r + 0.5) / ppm);
  const walk = 1000 / P.speed.walk; // time units per metre off the road
  for (const e of edges) {
    const a = nodes[e.a], b = nodes[e.b], R = e.hw + spill;
    const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez;
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - R - B.x0) * ppm)), c1 = Math.min(w - 1, Math.ceil((Math.max(a.x, b.x) + R - B.x0) * ppm));
    const r0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - R - B.z0) * ppm)), r1 = Math.min(h - 1, Math.ceil((Math.max(a.z, b.z) + R - B.z0) * ppm));
    const Aa = A[e.a], Ab = A[e.b], T = e.T;
    for (let r = r0; r <= r1; r++) {
      const z = B.z0 + (r + 0.5) / ppm, xr = sideRow[r];
      for (let c = c0; c <= c1; c++) {
        const x = B.x0 + (c + 0.5) / ppm;
        if (e.side !== 2 && (x < xr ? 0 : 1) !== e.side) continue;
        let u = ((x - a.x) * ex + (z - a.z) * ez) / L2;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - (a.x + ex * u), dz = z - (a.z + ez * u);
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > R) continue;
        const arr = Math.min(Aa + u * T, Ab + (1 - u) * T) + (d > e.hw ? (d - e.hw) * walk : 0);
        const k = r * w + c;
        if (arr < data[k]) data[k] = arr;
      }
    }
  }
  for (let k = 0; k < data.length; k++) data[k] /= bandW;
  return { w, h, data, x0: B.x0, z0: B.z0, ppm };
}

/** soundEvents(plan, { until, merge }) -> junction ticks in video time [{ t, x, z, n }] (ticks closer than `merge` s merge) */
export function tickEvents(plan, { merge = 0.07, until = 12.2 } = {}) {
  const out = [];
  for (const j of plan.junctions) {
    const t = plan.tOf(j.tau);
    if (!(t < until)) continue;
    const last = out[out.length - 1];
    if (last && t - last.t < merge) { last.n++; continue; }
    out.push({ t: Math.round(t * 1000) / 1000, x: j.x, z: j.z, n: 1, side: j.side });
  }
  return out;
}
