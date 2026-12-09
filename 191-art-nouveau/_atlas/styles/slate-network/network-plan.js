// styles/slate-network/network-plan.js — the planner for "slate-network" (THREE-free, no window, Node-safe; imports
// only kit/noise.js). One plan is the single source of truth for the picture (page) and the SCORE (Node):
//
//   land / height / regions  seeded implicit fields: two continents with wandering coasts, islands under island nodes,
//                            small headlands under coastal nodes, two invented countries (noisy boxes cut by the coast).
//   outlines                 marching squares on (country field - inset) -> one closed loop per country, and the
//                            choke island's coast loop (picture + framing gate only; never used for sound).
//   routes                   every line is an ORTHOGONAL polyline on a 25 mm integer grid through its node list (one
//                            right-angle elbow per leg, "hv" or "vh"). Collinear overlapping legs of different lines
//                            form a corridor; each corridor gives every line its own lane (fixed 150 mm gap). The lane
//                            order of every corridor is chosen by exhaustive search (all permutations, a few sweeps)
//                            to minimise crossings, so parallel lines never overlap. All integer maths: Node and
//                            Chrome agree to the bit (FNV hash checked by the demo).
//   timing                   every line grows from its source at one constant speed; trunks are timed by their
//                            arrival at the choke node ("meet"), stubs by their start.
//   choke check              graph from consecutive nodes of every line; BFS: with the choke node every rival node
//                            reaches the other side, with it removed NONE does (throws otherwise).
//   cut                      every line through the choke dies from it outward at a constant wave speed (arc
//                            distance along the line); stubs (lines that never touch it) stay lit.
import { fbm2 } from "../../kit/noise.js";

export const UNIT = 0.025; // routing grid (m)

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ======================================================================== fields (picture; floats are fine)
/**
 * makeFields(L) -> { land(x, z), height(x, z), region(name, x, z), country(name, x, z), island(id, x, z) }
 *   land: ~signed distance in metres (> 0 on land). height: slab surface height (sea 0, plateau, faint hills).
 */
export function makeFields(L) {
  const S = L.seed;
  const nodeById = Object.fromEntries(L.nodes.map((n) => [n.id, n]));
  const coastX = (C, sideSeed, z) => {
    const wig = (fbm2(z * C.freq + C.off, 3.7, { seed: S + sideSeed, octaves: 3 }) - 0.5) * 2 * C.amp;
    return C.x + C.dir * (C.widen * (z - C.zc) * (z - C.zc)) + wig;
  };
  const islands = [
    ...L.islands.map((s, i) => ({ at: s.at, r: s.r, k: i + 1 })),
    ...L.nodes.filter((n) => n.island).map((n, i) => ({ at: n.at, r: n.island, k: 40 + i, node: n.id })),
  ];
  const islandF = (I, x, z) => {
    const d = Math.sqrt((x - I.at[0]) * (x - I.at[0]) + (z - I.at[1]) * (z - I.at[1]));
    const w = (fbm2(x * L.isle.freq + I.k * 7.1, z * L.isle.freq + I.k * 3.3, { seed: S + 61, octaves: 2 }) - 0.5) * 2;
    return I.r * (1 + L.isle.wobble * w) - d;
  };
  const anchors = L.nodes.filter((n) => n.anchor);
  // smooth union / intersection (polynomial, k in metres): headlands and bays blend into the coast instead of
  // reading as stamped circles
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const smin = (a, b, k) => -smax(-a, -b, k);
  function continents(x, z) {
    const W = L.coast.west, E = L.coast.east;
    let f = Math.max(coastX(W, 11, z) - x, x - coastX(E, 23, z));
    f += (fbm2(x * L.wobble.freq + 5.1, z * L.wobble.freq + 9.3, { seed: S + 3, octaves: 3 }) - 0.5) * 2 * L.wobble.amp;
    for (const b of L.bays) f = smin(f, Math.sqrt((x - b[0]) * (x - b[0]) + (z - b[1]) * (z - b[1])) - b[2], L.blend);
    for (const n of anchors) f = smax(f, n.anchor - Math.sqrt((x - n.at[0]) * (x - n.at[0]) + (z - n.at[1]) * (z - n.at[1])), L.blend);
    return f;
  }
  function land(x, z) {
    let f = continents(x, z);
    for (const I of islands) f = Math.max(f, islandF(I, x, z));
    return f;
  }
  const H = L.height;
  function height(x, z) {
    const f = land(x, z);
    if (f < -0.08) return 0;
    const shore = sstep(-0.06, 0.1, f);
    const inland = sstep(0.08, H.inland, f);
    const n = fbm2(x * H.freq + 1.3, z * H.freq + 7.7, { seed: S + 41, octaves: 4 });
    const ridge = clamp01((n - H.floor) / (1 - H.floor));
    return H.plateau * shore + H.relief * inland * ridge * ridge;
  }
  // a country's region: a convex polygon (inside distance = min over edges), sampled through a smooth domain warp so
  // its borders wander, plus a fine edge wobble
  const regionEdges = Object.fromEntries(Object.entries(L.regions).map(([name, R]) => {
    const p = R.poly, A = loopArea(p) > 0 ? 1 : -1; // inward normal sign for the polygon's orientation
    return [name, p.map((a, i) => {
      const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz);
      return { a, nx: (-dz / l) * A, nz: (dx / l) * A };
    })];
  }));
  function region(name, x, z) {
    const R = L.regions[name];
    const wx = (fbm2(x * R.warpFreq + 2.2, z * R.warpFreq + R.k * 5.5, { seed: S + 71, octaves: 3 }) - 0.5) * 2 * R.warp;
    const wz = (fbm2(x * R.warpFreq + 8.4, z * R.warpFreq + R.k * 9.1, { seed: S + 73, octaves: 3 }) - 0.5) * 2 * R.warp;
    const X = x + wx, Z = z + wz;
    let d = Infinity;
    for (const e of regionEdges[name]) d = Math.min(d, (X - e.a[0]) * e.nx + (Z - e.a[1]) * e.nz);
    return d + (fbm2(x * R.edgeFreq + 3.3, z * R.edgeFreq + R.k * 2.7, { seed: S + 79, octaves: 2 }) - 0.5) * 2 * R.edge;
  }
  const country = (name, x, z) => Math.min(continents(x, z), region(name, x, z));
  const island = (id, x, z) => { const I = islands.find((q) => q.node === id); return islandF(I, x, z); };
  return { land, height, region, country, island, islands, nodeById };
}

// ======================================================================== marching squares
/**
 * contourLoops(F, [x0, z0, x1, z1], h, level = 0) -> closed loops [[x, z], ...] of F = level, largest first.
 *   The domain border is forced outside, so every loop closes. Saddles resolved by the cell-centre value.
 */
export function contourLoops(F, box, h, level = 0) {
  const [x0, z0, x1, z1] = box;
  const nx = Math.ceil((x1 - x0) / h), nz = Math.ceil((z1 - z0) / h), W = nx + 1;
  const V = new Float64Array(W * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const edge = i === 0 || j === 0 || i === nx || j === nz;
    V[j * W + i] = edge ? -1 : F(x0 + i * h, z0 + j * h) - level;
  }
  const pt = new Map();
  const key = (o, i, j) => ((j * W + i) << 1) | o; // o 0 = horizontal edge (i,j)-(i+1,j), 1 = vertical (i,j)-(i,j+1)
  const edgePt = (o, i, j) => {
    const k = key(o, i, j);
    if (!pt.has(k)) {
      const va = V[j * W + i], vb = o === 0 ? V[j * W + i + 1] : V[(j + 1) * W + i];
      const t = va / (va - vb);
      pt.set(k, o === 0 ? [x0 + (i + t) * h, z0 + j * h] : [x0 + i * h, z0 + (j + t) * h]);
    }
    return k;
  };
  const segs = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const v0 = V[j * W + i], v1 = V[j * W + i + 1], v2 = V[(j + 1) * W + i + 1], v3 = V[(j + 1) * W + i];
    const c = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const e0 = () => edgePt(0, i, j), e1 = () => edgePt(1, i + 1, j), e2 = () => edgePt(0, i, j + 1), e3 = () => edgePt(1, i, j);
    const centre = (v0 + v1 + v2 + v3) / 4 > 0;
    const add = (a, b) => segs.push([a(), b()]);
    switch (c) {
      case 1: case 14: add(e3, e0); break;
      case 2: case 13: add(e0, e1); break;
      case 3: case 12: add(e3, e1); break;
      case 4: case 11: add(e1, e2); break;
      case 6: case 9: add(e0, e2); break;
      case 7: case 8: add(e3, e2); break;
      case 5: if (centre) { add(e0, e1); add(e2, e3); } else { add(e3, e0); add(e1, e2); } break;
      case 10: if (centre) { add(e3, e0); add(e1, e2); } else { add(e0, e1); add(e2, e3); } break;
    }
  }
  const byKey = new Map();
  segs.forEach((s, n) => { for (const k of s) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(n); } });
  const used = new Uint8Array(segs.length), loops = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const startK = segs[s0][0], keys = [startK];
    let cur = segs[s0][1];
    for (let guard = 0; guard < segs.length + 2 && cur !== startK; guard++) {
      keys.push(cur);
      const nxt = byKey.get(cur).find((n) => !used[n]);
      if (nxt === undefined) break;
      used[nxt] = 1;
      cur = segs[nxt][0] === cur ? segs[nxt][1] : segs[nxt][0];
    }
    loops.push(keys.map((k) => pt.get(k)));
  }
  return loops.map((p) => ({ p, a: Math.abs(loopArea(p)) })).sort((a, b) => b.a - a.a).map((q) => q.p);
}
/** shoelace in (x, z); > 0 = clockwise as seen on screen (x right, z down-screen) */
export function loopArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
  return a / 2;
}
/** Ramer-Douglas-Peucker on an open polyline */
export function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const A = pts[a], B = pts[b], dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz || 1e-12;
    let best = -1, bd = eps;
    for (let i = a + 1; i < b; i++) {
      const t = clamp01(((pts[i][0] - A[0]) * dx + (pts[i][1] - A[1]) * dz) / L2);
      const ex = A[0] + t * dx - pts[i][0], ez = A[1] + t * dz - pts[i][1], d = Math.sqrt(ex * ex + ez * ez);
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
/** a closed outline as an open polyline: clockwise on screen, starting at the point nearest `startAt`, first point repeated at the end */
export function orientLoop(loop, startAt, eps = 0.012) {
  let p = loopArea(loop) > 0 ? loop.slice() : loop.slice().reverse();
  let k = 0, bd = Infinity;
  p.forEach((q, i) => { const d = (q[0] - startAt[0]) ** 2 + (q[1] - startAt[1]) ** 2; if (d < bd) { bd = d; k = i; } });
  p = [...p.slice(k), ...p.slice(0, k)];
  p = rdp([...p, p[0]], eps);
  return p;
}
export function polyLen(p) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.sqrt((p[i][0] - p[i - 1][0]) ** 2 + (p[i][1] - p[i - 1][1]) ** 2);
  return s;
}

// ======================================================================== routing (integer grid)
const g = (v) => Math.round(v / UNIT);

/** centreline of one line in grid units: [[gx, gz], ...] axis-aligned, no repeats, no collinear middles */
function centreline(line, nodeG) {
  const P = line.via.map((v) => (typeof v === "string" ? nodeG[v] : [g(v[0]), g(v[1])]));
  const bends = Array.isArray(line.bend) ? line.bend : line.via.slice(1).map(() => line.bend ?? "hv");
  const raw = [P[0]];
  for (let k = 0; k + 1 < P.length; k++) {
    const A = P[k], B = P[k + 1];
    if (A[0] !== B[0] && A[1] !== B[1]) raw.push(bends[k] === "vh" ? [A[0], B[1]] : [B[0], A[1]]);
    raw.push(B);
  }
  const pts = [];
  for (const q of raw) if (!pts.length || pts[pts.length - 1][0] !== q[0] || pts[pts.length - 1][1] !== q[1]) pts.push(q);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const q = pts[i];
    if (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      const col = (a[0] === b[0] && b[0] === q[0]) || (a[1] === b[1] && b[1] === q[1]);
      if (col) {
        const back = a[0] === b[0] ? Math.sign(b[1] - a[1]) !== Math.sign(q[1] - b[1]) : Math.sign(b[0] - a[0]) !== Math.sign(q[0] - b[0]);
        if (back) throw new Error(`network-plan: line ${line.id} doubles back at ${b}`);
        out[out.length - 1] = q;
        continue;
      }
    }
    out.push(q);
  }
  return out;
}
const segsOf = (pts) => pts.slice(1).map((b, k) => {
  const a = pts[k], o = a[1] === b[1] ? "h" : "v";
  return o === "h" ? { o, c: a[1], lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]) } : { o, c: a[0], lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]) };
});
/** offset polyline (grid ints) from a centreline and one perpendicular offset per segment (h: +z, v: +x) */
function offsetPts(pts, segs, off) {
  const out = [];
  const n = segs.length;
  const endPt = (q, s, o) => (s.o === "h" ? [q[0], q[1] + o] : [q[0] + o, q[1]]);
  out.push(endPt(pts[0], segs[0], off[0]));
  for (let k = 1; k < n; k++) {
    const q = pts[k], a = segs[k - 1];
    out.push(a.o === "h" ? [q[0] + off[k], q[1] + off[k - 1]] : [q[0] + off[k - 1], q[1] + off[k]]);
  }
  out.push(endPt(pts[n], segs[n - 1], off[n - 1]));
  return out;
}
const glen = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]); return s; };

/**
 * route(lines, nodes, { gap, boxHalf }) -> { lines: [{ id, cl, segs, off, pts (grid), len (grid) }], clusters, crossings }
 */
function route(lineSpecs, nodes, o) {
  const nodeG = Object.fromEntries(nodes.map((n) => [n.id, [g(n.at[0]), g(n.at[1])]]));
  const halfG = Object.fromEntries(nodes.map((n) => [n.id, g(n.box / 2)]));
  const R = lineSpecs.map((ls, li) => { const cl = centreline(ls, nodeG); return { id: ls.id, li, cl, segs: segsOf(cl) }; });
  // ---- corridors: collinear overlapping segments of different lines (union-find)
  const all = [];
  R.forEach((r) => r.segs.forEach((s, k) => all.push({ li: r.li, k, ...s })));
  const par = all.map((_, i) => i);
  const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const A = all[a], B = all[b];
    if (A.o !== B.o || A.c !== B.c || A.li === B.li) continue;
    if (A.lo < B.hi && B.lo < A.hi) par[find(a)] = find(b);
  }
  const groups = new Map();
  all.forEach((s, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
  const clusters = [...groups.values()].map((segs) => ({ segs, lines: [...new Set(segs.map((s) => s.li))].sort((a, b) => a - b) })).filter((c) => c.lines.length > 1);
  clusters.forEach((c) => {
    for (const li of c.lines) {
      const mine = c.segs.filter((s) => s.li === li);
      for (let a = 0; a < mine.length; a++) for (let b = a + 1; b < mine.length; b++) if (mine[a].lo < mine[b].hi && mine[b].lo < mine[a].hi) throw new Error(`network-plan: line ${R[li].id} overlaps itself`);
    }
  });
  // initial lane order: by the perpendicular side the line arrives from / leaves to
  const sideKey = (c, li) => {
    const s = c.segs.find((q) => q.li === li), r = R[li], k = s.k;
    const pre = k > 0 ? r.cl[k - 1] : null, post = k + 2 < r.cl.length ? r.cl[k + 2] : null;
    const pick = pre ?? post;
    if (!pick) return s.c;
    return s.o === "h" ? pick[1] : pick[0];
  };
  const order = clusters.map((c) => c.lines.slice().sort((a, b) => sideKey(c, a) - sideKey(c, b) || a - b));
  const offsetsFor = (ord) => {
    const off = R.map((r) => r.segs.map(() => 0));
    clusters.forEach((c, ci) => {
      const n = ord[ci].length;
      ord[ci].forEach((li, rank) => {
        const lane = (2 * rank - (n - 1)) * (o.gap / 2);
        for (const s of c.segs) if (s.li === li) off[li][s.k] = lane;
      });
    });
    return off;
  };
  const inBox = (x, z) => nodes.some((n) => Math.abs(x - nodeG[n.id][0]) < halfG[n.id] && Math.abs(z - nodeG[n.id][1]) < halfG[n.id]);
  const cost = (off) => {
    const P = R.map((r) => offsetPts(r.cl, r.segs, off[r.li]));
    let cross = 0, bad = 0;
    const S = [];
    P.forEach((p, li) => {
      for (let k = 1; k < p.length; k++) {
        const a = p[k - 1], b = p[k], c0 = R[li].cl[k - 1], c1 = R[li].cl[k];
        // an offset segment must keep its direction (no reversal from big offsets)
        if (Math.sign(b[0] - a[0]) !== Math.sign(c1[0] - c0[0]) || Math.sign(b[1] - a[1]) !== Math.sign(c1[1] - c0[1])) bad++;
        S.push(a[1] === b[1] ? { li, o: "h", c: a[1], lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]) } : { li, o: "v", c: a[0], lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]) });
      }
    });
    for (let a = 0; a < S.length; a++) for (let b = a + 1; b < S.length; b++) {
      const A = S[a], B = S[b];
      if (A.li === B.li) continue;
      if (A.o === B.o) {
        if (Math.abs(A.c - B.c) < o.gap - 1 && A.lo < B.hi && B.lo < A.hi) {
          // too close / overlapping: allowed only where both run inside the same node box
          const lo = Math.max(A.lo, B.lo), hi = Math.min(A.hi, B.hi), mid = (lo + hi) / 2;
          const ok = A.o === "h" ? inBox(lo + 1, A.c) && inBox(hi - 1, A.c) : inBox(A.c, lo + 1) && inBox(A.c, hi - 1);
          if (!ok || !Number.isFinite(mid)) bad++;
        }
        continue;
      }
      const H = A.o === "h" ? A : B, Vv = A.o === "h" ? B : A;
      if (H.lo < Vv.c && Vv.c < H.hi && Vv.lo < H.c && H.c < Vv.hi && !inBox(Vv.c, H.c)) cross++;
    }
    return { cross, bad, score: cross + 1000 * bad };
  };
  const perms = (arr) => {
    if (arr.length <= 1) return [arr.slice()];
    const out = [];
    arr.forEach((x, i) => { for (const p of perms([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...p]); });
    return out;
  };
  let best = cost(offsetsFor(order));
  for (let sweep = 0; sweep < (o.sweeps ?? 3); sweep++) {
    let improved = false;
    for (let ci = 0; ci < clusters.length; ci++) {
      for (const p of perms(clusters[ci].lines)) {
        const trial = order.slice(); trial[ci] = p;
        const c = cost(offsetsFor(trial));
        if (c.score < best.score) { best = c; order[ci] = p; improved = true; }
      }
    }
    if (!improved) break;
  }
  const off = offsetsFor(order);
  R.forEach((r) => { r.off = off[r.li]; r.pts = offsetPts(r.cl, r.segs, r.off); r.len = glen(r.pts); });
  // lines must not run under node boxes they do not visit
  R.forEach((r) => {
    const visits = new Set(lineSpecs[r.li].via.filter((v) => typeof v === "string"));
    for (const n of nodes) {
      if (visits.has(n.id)) continue;
      const [cx, cz] = nodeG[n.id], hb = halfG[n.id] + o.clear;
      for (let k = 1; k < r.pts.length; k++) {
        const a = r.pts[k - 1], b = r.pts[k];
        const qx = Math.min(Math.max(cx, Math.min(a[0], b[0])), Math.max(a[0], b[0])), qz = Math.min(Math.max(cz, Math.min(a[1], b[1])), Math.max(a[1], b[1]));
        if (Math.abs(qx - cx) < hb && Math.abs(qz - cz) < hb) throw new Error(`network-plan: line ${r.id} runs under node ${n.id}`);
      }
    }
  });
  if (best.bad) throw new Error(`network-plan: ${best.bad} overlapping/reversed lane segment(s) remain`);
  return { R, clusters: clusters.map((c, ci) => ({ o: c.segs[0].o, c: c.segs[0].c * UNIT, lines: order[ci].map((li) => R[li].id) })), crossings: best.cross, nodeG, halfG };
}

/** arc position (grid) of the point of polyline p nearest q (Manhattan, first in ties) */
function sAtPoint(p, q) {
  let best = Infinity, sBest = 0, acc = 0;
  for (let k = 1; k < p.length; k++) {
    const a = p[k - 1], b = p[k];
    const x = Math.min(Math.max(q[0], Math.min(a[0], b[0])), Math.max(a[0], b[0]));
    const z = Math.min(Math.max(q[1], Math.min(a[1], b[1])), Math.max(a[1], b[1]));
    const d = Math.abs(x - q[0]) + Math.abs(z - q[1]);
    if (d < best) { best = d; sBest = acc + Math.abs(x - a[0]) + Math.abs(z - a[1]); }
    acc += Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
  }
  return sBest;
}

function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

// ======================================================================== the plan
/**
 * createPlan(L) -> plan (plain data + pure functions of t)
 *   L = STYLE_SPEC.plan: { seed, coast, wobble, bays, islands, isle, height, regions, countries, nodes, lines, net, cut }
 */
export function createPlan(L) {
  const F = makeFields(L);
  const nodes = L.nodes.map((n, i) => ({ ...n, i }));
  const N = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const choke = nodes.find((n) => n.side === "choke");
  const v = L.net.speed;           // m/s, every line
  const hNet = L.net.hover;        // m above sea level: lines + box centres
  // ---- routes
  const RT = route(L.lines, nodes, { gap: g(L.net.gap), clear: g(L.net.clear), sweeps: 4 });
  const lines = RT.R.map((r) => {
    const ls = L.lines[r.li];
    const len = r.len * UNIT;
    const passX = ls.via.includes(choke.id);
    const sGrid = r.pts.reduce((acc, q, k) => { acc.push(k ? acc[k - 1] + Math.abs(q[0] - r.pts[k - 1][0]) + Math.abs(q[1] - r.pts[k - 1][1]) : 0); return acc; }, []);
    let t0 = ls.start;
    if (ls.meet !== undefined) t0 = ls.meet - len / v;
    t0 = Math.round(t0 * 1000) / 1000;
    const sNode = Object.fromEntries(ls.via.filter((q) => typeof q === "string").map((id) => [id, sAtPoint(r.pts, RT.nodeG[id]) * UNIT]));
    const sX = passX ? sNode[choke.id] : null;
    return {
      id: r.id, i: r.li, side: ls.side, kind: passX ? "trunk" : "stub", via: ls.via.slice(),
      pts: r.pts.map(([x, z]) => [x * UNIT, z * UNIT]), grid: r.pts, s: sGrid.map((s) => s * UNIT), len, t0, t1: t0 + len / v,
      sNode, sX, dMax: passX ? Math.max(sX, len - sX) : 0,
    };
  });
  // ---- node timing: lit when the first line starts at / reaches it (colour of that line); the choke when both sides have arrived
  const headAt = (ln, t) => Math.min(ln.len, Math.max(0, (t - ln.t0) * v));
  const tReach = (ln, s) => ln.t0 + s / v;
  const xArrivals = lines.filter((l) => l.kind === "trunk").map((l) => ({ id: l.id, side: l.side, t: tReach(l, l.sX) })).sort((a, b) => a.t - b.t);
  const firstX = (side) => Math.min(...xArrivals.filter((a) => a.side === side).map((a) => a.t));
  const meet = Math.max(firstX("coral"), firstX("sky"));
  nodes.forEach((n) => {
    if (n === choke) { n.lit = meet; n.litSide = "choke"; return; }
    let best = Infinity, side = n.side;
    for (const l of lines) if (l.sNode[n.id] !== undefined) { const t = tReach(l, l.sNode[n.id]); if (t < best) { best = t; side = l.side; } }
    n.lit = best; n.litSide = side;
  });
  // ---- choke check (graph from consecutive nodes of every line)
  const adj = Object.fromEntries(nodes.map((n) => [n.id, new Set()]));
  for (const ls of L.lines) {
    const ids = ls.via.filter((q) => typeof q === "string");
    for (let k = 1; k < ids.length; k++) { adj[ids[k - 1]].add(ids[k]); adj[ids[k]].add(ids[k - 1]); }
  }
  const reach = (from, removed) => {
    const seen = new Set([from]), q = [from];
    while (q.length) { const a = q.shift(); for (const b of [...adj[a]].sort()) if (b !== removed && !seen.has(b)) { seen.add(b); q.push(b); } }
    return seen;
  };
  const coralN = nodes.filter((n) => n.side === "coral").map((n) => n.id), skyN = nodes.filter((n) => n.side === "sky").map((n) => n.id);
  const pairs = (removed) => { let c = 0; for (const a of coralN) { const R0 = reach(a, removed); for (const b of skyN) if (R0.has(b)) c++; } return c; };
  const chokeCheck = { pairsTotal: coralN.length * skyN.length, connectedWith: pairs(null), connectedWithout: pairs(choke.id) };
  chokeCheck.ok = chokeCheck.connectedWith === chokeCheck.pairsTotal && chokeCheck.connectedWithout === 0;
  if (!chokeCheck.ok) throw new Error(`network-plan: choke check failed ${JSON.stringify(chokeCheck)}`);
  // ---- the cut: dies outward from the choke along every trunk
  const C = L.cut;
  const waveR = (t) => (t < C.wave ? -1 : (t - C.wave) * C.speed);
  lines.forEach((l) => { l.dead = l.kind === "trunk" ? C.wave + l.dMax / C.speed : Infinity; });
  nodes.forEach((n) => {
    if (n === choke) { n.dies = C.at; return; }
    const touching = lines.filter((l) => l.sNode[n.id] !== undefined);
    n.dies = touching.length && touching.every((l) => l.kind === "trunk") ? Math.max(...touching.map((l) => C.wave + Math.abs(l.sNode[n.id] - l.sX) / C.speed)) : Infinity;
  });
  // ---- sound events (all from the integer routes)
  const elbows = [];
  for (const l of lines) for (let k = 1; k < l.pts.length; k++) elbows.push({ t: tReach(l, l.s[k]), line: l.id, side: l.side, end: k === l.pts.length - 1, x: l.pts[k][0] });
  elbows.sort((a, b) => a.t - b.t || (a.line < b.line ? -1 : 1));
  const deaths = lines.filter((l) => l.kind === "trunk").map((l) => ({ t: l.dead, line: l.id, side: l.side, x: l.pts[0][0] })).sort((a, b) => a.t - b.t);
  // ---- outlines (picture + framing only)
  const outlines = {};
  for (const [name, Cn] of Object.entries(L.countries)) {
    const R = L.regions[name];
    const xs = R.poly.map((q) => q[0]), zs = R.poly.map((q) => q[1]), m = R.warp + R.edge + 0.6;
    const box = [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m];
    const loop = contourLoops((x, z) => F.country(name, x, z), box, L.outline.step, L.outline.inset)[0];
    outlines[name] = orientLoop(loop, Cn.startAt, L.outline.eps);
  }
  {
    const r = choke.island + 0.6, c = choke.at;
    const loop = contourLoops((x, z) => F.island(choke.id, x, z), [c[0] - r, c[1] - r, c[0] + r, c[1] + r], L.outline.step * 0.5, L.outline.isleInset)[0];
    outlines.choke = orientLoop(loop, [c[0] - 1, c[1] - 1], L.outline.eps * 0.5);
  }
  // ---- fingerprint: routes (grid ints) + start times (ms) + choke check
  const hash = fnv(lines.map((l) => `${l.id}:${Math.round(l.t0 * 1000)}:${l.grid.map((q) => q.join(",")).join(";")}`).join("|") + `|${chokeCheck.connectedWith}/${chokeCheck.connectedWithout}`);
  return {
    L, fields: F, nodes, node: N, choke, lines, line: Object.fromEntries(lines.map((l) => [l.id, l])), clusters: RT.clusters, crossings: RT.crossings,
    speed: v, hover: hNet, meet, xArrivals, chokeCheck, elbows, deaths, outlines, hash,
    headAt, tReach, waveR,
    /** wave radius per line at t (m along the line from the choke; -1 = not dying) */
    waveOf: (l, t) => (l.kind === "trunk" ? waveR(t) : -1),
  };
}
