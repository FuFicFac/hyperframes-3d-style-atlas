// styles/sat-nav/route-plan.js — the planner for "Sat-Nav" (pure, Node-safe: no THREE, no window, no DOM).
// A seeded street grid with a river (three bridges) and a few blocked streets; Dijkstra on INTEGER weights finds
// route A from the start to the goal; the vehicle follows A, takes the first turn, then deliberately carries straight
// on at the second; from the first node after the miss (U-turn back forbidden) Dijkstra finds route B. Every time
// (ribbon draw, puck motion, chevrons, retract, snap, arrival) is a closed form of t read from this plan, so the
// picture (Chrome) and the SCORE (Node) agree by construction; the two node lists are fingerprinted.
// World: metres, y up; x = east, z = south (north = -z). Streets lie at y = 0.
import { rng, clamp, lerp, smoothstep, ease, hashString } from "../../kit/time.js";
import { filletPath, arcTable } from "../../kit/pathmath.js";

export const PLAN_DEFAULTS = {
  seed: 174,
  grid: {
    NX: 17, NZ: 14, // street columns (west -> east) and rows (south -> north)
    c0: 7, r0: 4, // story anchor: start S = (c0, r0) on the south riverside road; the river lies between rows r0 and r0+1
    street: 12, // street width (m)
    colGaps: [32, 36, 40, 44], rowGaps: [28, 30, 34], // seeded spacings outside the story (integers: exact)
    story: { colGap: 36, south: 30, jm: 44, mn: 30, north: 30 }, // story spacings (rows r0-1..r0, r0+1..r0+2, r0+2..r0+3, r0+3..r0+4)
    river: 58, prom: 7, // river band between rows r0 and r0+1 (street centre to centre), promenade width each bank
    bridges: [2, 9, 14], // bridge columns (9 = c0 + 2 is the story bridge)
    riverside: 9, normal: 10, // weight per metre x10: the riverside roads are faster (breaks grid ties toward the river)
  },
  blockedRandom: 5, parkChance: 0.07,
  lots: { minW: 9, gap: 1.2, setback: [0.4, 1.4], storey: 3.0, plinth: 0.5, storeys: [0.36, 0.4, 0.24], skip: 0.07, storyMax: 2, storySetback: 2.4 },
  trees: { park: 7.2, prom: 10.5, r: [2.2, 3.3] },
  fillet: 10, // corner radius of routes and of the drive (m)
  stopGap: 6.5, // the puck stops this far before the goal node (the flag stands on it)
  timing: {
    drawA: [0.0, 2.0], stub: 30, // ribbon A draws from a short stub at t = 0 to the goal
    flagUp: [0.1, 0.45], flagRing: 2.0,
    // puck arc-length keys: [t, station, speed m/s] (cubic Hermite between keys; stations are drive nodes)
    puck: [[0, "S", 0], [1.7, "S", 0], [4.25, "T1", 25], [6.1, "J", 27], [9.25, "M", 5], [14.1, "stop", 0], [15, "stop", 0]],
    chevrons: [
      { id: "C1", node: "T1", up: 3.0, off: 4.55 },
      { id: "C2", node: "J", up: 5.05, off: 6.95, flash: [6.0, 6.9, 3] },
    ],
    pop: 0.32, offDur: 0.28,
    chevronSide: 9.5, // the arrow hovers over the mouth of the turn: this far toward the turn side of the junction centre (m)
    miss: 6.0, grey: [6.0, 0.3],
    lift: [7.3, 9.2],
    retract: [9.0, 0.6], snap: [9.08, 0.6],
    arrive: 14.1,
  },
};

const merge = (a, b) => {
  if (!b) return a;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(a[k] ?? {}, b[k]) : b[k];
  return o;
};

/** cubic Hermite on [0,1] */
const herm = (s0, s1, m0, m1, u) => {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * s0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * s1 + (u3 - u2) * m1;
};
const hermD = (s0, s1, m0, m1, u) => {
  const u2 = u * u;
  return (6 * u2 - 6 * u) * s0 + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * s1 + (3 * u2 - 2 * u) * m1;
};

/** Dijkstra on integer weights; ties broken by the lower node id (deterministic). forbid = Set of "a-b" keys. */
function dijkstra(N, adj, src, dst, forbid = new Set()) {
  const dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
  dist[src] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === dst) break;
    done[u] = true;
    for (const { v, w } of adj[u]) {
      if (forbid.has(`${u}-${v}`)) continue;
      const nd = dist[u] + w;
      if (nd < dist[v] || (nd === dist[v] && u < prev[v])) { dist[v] = nd; prev[v] = u; }
    }
  }
  if (dist[dst] === Infinity) return { nodes: [], cost: Infinity };
  const nodes = [];
  for (let v = dst; v >= 0; v = prev[v]) nodes.unshift(v);
  return { nodes, cost: dist[dst] };
}

/** createRoutePlan(cfg?) -> the whole plan (see STYLE.md) */
export function createRoutePlan(cfgIn) {
  const cfg = merge(PLAN_DEFAULTS, cfgIn);
  const G = cfg.grid, { NX, NZ, c0, r0 } = G, hw = G.street / 2;
  const R = rng(cfg.seed);

  // ---------------------------------------------------------------- the grid (integer metres)
  const colGap = [], rowGap = [];
  for (let i = 0; i < NX - 1; i++) colGap.push(i === c0 || i === c0 + 1 ? G.story.colGap : R.pick(G.colGaps));
  for (let j = 0; j < NZ - 1; j++) {
    if (j === r0) rowGap.push(G.river);
    else if (j === r0 - 1) rowGap.push(G.story.south);
    else if (j === r0 + 1) rowGap.push(G.story.jm);
    else if (j === r0 + 2) rowGap.push(G.story.mn);
    else if (j === r0 + 3) rowGap.push(G.story.north);
    else rowGap.push(R.pick(G.rowGaps));
  }
  const X = [0], Zr = [0];
  for (let i = 0; i < NX - 1; i++) X.push(X[i] + colGap[i]);
  for (let j = 0; j < NZ - 1; j++) Zr.push(Zr[j] - rowGap[j]); // north = -z
  const ox = X[c0 + 1], oz = (Zr[r0] + Zr[r0 + 3]) / 2; // the story's centre at the origin
  for (let i = 0; i < NX; i++) X[i] -= ox;
  for (let j = 0; j < NZ; j++) Zr[j] -= oz;
  const id = (i, j) => j * NX + i;
  const ij = (n) => [n % NX, Math.floor(n / NX)];
  const nodeXZ = (n) => { const [i, j] = ij(n); return [X[i], Zr[j]]; };
  const N = NX * NZ;

  // ---------------------------------------------------------------- streets, bridges, blocked streets
  const edges = [];
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) {
    edges.push({ a: id(i, j), b: id(i + 1, j), len: colGap[i], kind: j === r0 || j === r0 + 1 ? "riverside" : "street", dir: "ew", i, j });
  }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX; i++) {
    if (j === r0 && !G.bridges.includes(i)) continue; // the river: only bridges cross it
    edges.push({ a: id(i, j), b: id(i, j + 1), len: rowGap[j], kind: j === r0 ? "bridge" : "street", dir: "ns", i, j });
  }
  const inStory = (i, j) => i >= c0 - 1 && i <= c0 + 3 && j >= r0 - 1 && j <= r0 + 4;
  const storyBlock = key(id(c0 + 1, r0 + 2), id(c0 + 2, r0 + 2)); // the park street that forces route B round the top
  const blocked = new Set([storyBlock]);
  const cands = edges.filter((e) => {
    if (e.kind !== "street") return false;
    const [ia, ja] = ij(e.a), [ib, jb] = ij(e.b);
    if (inStory(ia, ja) || inStory(ib, jb)) return false;
    return Math.min(ia, ib) > 0 && Math.max(ia, ib) < NX - 1 && Math.min(ja, jb) > 0 && Math.max(ja, jb) < NZ - 1;
  });
  for (let k = 0; k < cfg.blockedRandom && cands.length; k++) {
    const e = cands.splice(R.int(0, cands.length - 1), 1)[0];
    blocked.add(key(e.a, e.b));
  }
  for (const e of edges) e.blocked = blocked.has(key(e.a, e.b));
  const adj = Array.from({ length: N }, () => []);
  for (const e of edges) {
    if (e.blocked) continue;
    const w = e.len * (e.kind === "riverside" ? G.riverside : G.normal); // integer
    adj[e.a].push({ v: e.b, w });
    adj[e.b].push({ v: e.a, w });
  }
  for (const l of adj) l.sort((p, q) => p.v - q.v);

  // ---------------------------------------------------------------- routes
  const S = id(c0, r0), T1 = id(c0 + 2, r0), J = id(c0 + 2, r0 + 1), M = id(c0 + 2, r0 + 2), N5 = id(c0 + 2, r0 + 3), GOAL = id(c0, r0 + 3);
  const A = dijkstra(N, adj, S, GOAL);
  const iJ = A.nodes.indexOf(J);
  const missFrom = A.nodes[iJ]; // the second turn: the puck carries straight on here
  const forbid = new Set([`${M}-${J}`]); // no U-turn back to the missed junction
  const B = dijkstra(N, adj, M, GOAL, forbid);
  const turnOf = (nodes) => {
    const out = [];
    for (let k = 1; k < nodes.length - 1; k++) {
      const [ax, az] = nodeXZ(nodes[k - 1]), [px, pz] = nodeXZ(nodes[k]), [bx, bz] = nodeXZ(nodes[k + 1]);
      const hx = Math.sign(px - ax), hz = Math.sign(pz - az), nx = Math.sign(bx - px), nz = Math.sign(bz - pz);
      const c = hx * nz - hz * nx; // x east, z south: c < 0 = a left turn
      if (c !== 0) out.push({ node: nodes[k], turn: c < 0 ? "L" : "R" });
    }
    return out;
  };
  const turnsA = turnOf(A.nodes), turnsB = turnOf(B.nodes);
  const P3 = (n) => { const [x, z] = nodeXZ(n); return [x, 0, z]; };
  const routeTable = (nodes) => {
    const pts = filletPath(nodes.map(P3), cfg.fillet);
    return { nodes, pts, ...arcTable(pts) };
  };
  const RA = routeTable(A.nodes), RB = routeTable(B.nodes);
  // the driven path: A up to the missed junction, straight on to M, then B
  const driveNodes = [...A.nodes.slice(0, iJ + 1), ...B.nodes];
  const RD = routeTable(driveNodes);
  // where A leaves the driven path (start of the fillet at the missed junction)
  const [jx, jz] = nodeXZ(J), [mx, mz] = nodeXZ(M);
  const hJ = [Math.sign(mx - jx), Math.sign(mz - jz)];
  const sDivA = RA.project([jx - hJ[0] * cfg.fillet, 0, jz - hJ[1] * cfg.fillet]);
  const station = { S: 0, T1: RD.project(P3(T1)), J: RD.project(P3(J)), M: RD.project(P3(M)), N5: RD.project(P3(N5)), G: RD.length };
  station.stop = RD.length - cfg.stopGap;
  const sMonB = 0; // B starts at M

  // ---------------------------------------------------------------- city: blocks, lots, parks, trees, river, bridges
  const cellKind = new Map(); // "i,j" -> "park"
  const parkLinks = [];
  for (const e of edges) {
    if (!e.blocked) continue;
    const [ia, ja] = ij(e.a);
    const cells = e.dir === "ew" ? [[ia, ja - 1], [ia, ja]] : [[ia - 1, ja], [ia, ja]];
    for (const [ci, cj] of cells) if (ci >= 0 && cj >= 0 && ci < NX - 1 && cj < NZ - 1 && cj !== r0) cellKind.set(`${ci},${cj}`, "park");
    // the closed street itself is grassed over between the two parks
    if (e.dir === "ew") parkLinks.push({ x0: X[ia] + hw, x1: X[ia + 1] - hw, z0: Zr[ja] - hw, z1: Zr[ja] + hw });
    else parkLinks.push({ x0: X[ia] - hw, x1: X[ia] + hw, z0: Zr[ja + 1] + hw, z1: Zr[ja] - hw });
  }
  const blocks = [], buildings = [], trees = [];
  const L = cfg.lots;
  const pickStoreys = (r) => { const x = r.next(); return x < L.storeys[0] ? 1 : x < L.storeys[0] + L.storeys[1] ? 2 : 3; };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    if (j === r0) continue; // the river band
    const x0 = X[i] + hw, x1 = X[i + 1] - hw, z1 = Zr[j] - hw, z0 = Zr[j + 1] + hw; // z0 north edge < z1 south edge
    const r = R.fork(1000 + j * NX + i);
    let kind = cellKind.get(`${i},${j}`) ?? (r.chance(cfg.parkChance) && !inStory(i, j) ? "park" : "build");
    blocks.push({ i, j, x0, x1, z0, z1, kind });
    if (kind === "park") {
      const sp = cfg.trees.park;
      for (let z = z0 + 4; z <= z1 - 3; z += sp) for (let x = x0 + 4; x <= x1 - 3; x += sp) {
        if (r.chance(0.22)) continue;
        trees.push({ x: x + r.range(-1.6, 1.6), z: z + r.range(-1.6, 1.6), r: r.range(...cfg.trees.r), tone: r.int(0, 3), park: true });
      }
      continue;
    }
    // lots: a perimeter of buildings round the block
    const W = x1 - x0, D = z1 - z0;
    const nx = Math.max(1, Math.min(4, Math.round(W / 11))), nz = Math.max(1, Math.min(4, Math.round(D / 11)));
    const cut = (n, len) => {
      const w = Array.from({ length: n }, () => r.range(0.75, 1.25)), sum = w.reduce((a, b) => a + b, 0);
      const out = [0];
      w.forEach((v) => out.push(out[out.length - 1] + (v / sum) * len));
      return out;
    };
    const xs = cut(nx, W), zs = cut(nz, D);
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const inner = a > 0 && a < nx - 1 && b > 0 && b < nz - 1;
      if (inner || r.chance(L.skip)) {
        if (r.chance(0.6)) trees.push({ x: x0 + (xs[a] + xs[a + 1]) / 2, z: z0 + (zs[b] + zs[b + 1]) / 2, r: r.range(2.0, 2.8), tone: r.int(0, 3), park: false });
        continue;
      }
      const near = inStory(i, j) && inStory(i + 1, j + 1); // blocks beside the story streets: lower, set back
      const g = L.gap / 2, sb = near ? L.storySetback : r.range(...L.setback);
      const bx0 = x0 + xs[a] + g + (a === 0 ? sb : 0), bx1 = x0 + xs[a + 1] - g - (a === nx - 1 ? sb : 0);
      const bz0 = z0 + zs[b] + g + (b === 0 ? sb : 0), bz1 = z0 + zs[b + 1] - g - (b === nz - 1 ? sb : 0);
      if (bx1 - bx0 < 4 || bz1 - bz0 < 4) continue;
      const st = near ? Math.min(L.storyMax, pickStoreys(r)) : pickStoreys(r);
      buildings.push({
        x: (bx0 + bx1) / 2, z: (bz0 + bz1) / 2, w: bx1 - bx0, d: bz1 - bz0,
        h: st * L.storey + L.plinth, storeys: st, roof: r.int(0, 5), wall: r.int(0, 3), cell: [i, j],
      });
    }
  }
  // river band and its promenades; trees along both banks
  const riverZ = { south: Zr[r0] - hw, north: Zr[r0 + 1] + hw }; // road edges either side (south > north in z)
  const water = { z0: riverZ.north + G.prom, z1: riverZ.south - G.prom };
  const xMin = X[0] - 40, xMax = X[NX - 1] + 40, zMin = Zr[NZ - 1] - 40, zMax = Zr[0] + 40;
  const bridges = G.bridges.map((b) => ({ i: b, x: X[b], z0: riverZ.north, z1: riverZ.south, w: G.street + 2 }));
  const rt = R.fork(77);
  for (const [zb, side] of [[riverZ.south - G.prom / 2, 1], [riverZ.north + G.prom / 2, -1]]) {
    for (let x = xMin + 6; x < xMax - 6; x += cfg.trees.prom) {
      if (bridges.some((b) => Math.abs(x - b.x) < b.w / 2 + 4)) continue;
      trees.push({ x: x + rt.range(-1, 1), z: zb, r: rt.range(2.0, 2.6), tone: rt.int(0, 3), park: false, prom: side });
    }
  }

  // ---------------------------------------------------------------- timing: the puck, ribbons, chevrons, flag
  const TM = cfg.timing;
  const keys = TM.puck.map(([t, st, v]) => ({ t, s: station[st], v }));
  const sAt = (t) => {
    if (t <= keys[0].t) return { s: keys[0].s, v: 0 };
    const n = keys.length;
    if (t >= keys[n - 1].t) return { s: keys[n - 1].s, v: 0 };
    let k = 0;
    while (k < n - 2 && t >= keys[k + 1].t) k++;
    const a = keys[k], b = keys[k + 1], h = b.t - a.t, u = (t - a.t) / h;
    return { s: herm(a.s, b.s, a.v * h, b.v * h, u), v: hermD(a.s, b.s, a.v * h, b.v * h, u) / h };
  };
  const timeAtS = (s) => { // inverse of sAt on the moving span (bisection; used only for checks/notes)
    let lo = keys[1].t, hi = keys[keys.length - 2].t;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (sAt(m).s < s) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const dirAt = (s, half = 2) => {
    const p = RD.at(Math.min(RD.length, s + half)).p, q = RD.at(Math.max(0, s - half)).p;
    const dx = p[0] - q[0], dz = p[2] - q[2], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  /** puck(t) -> { s, v, x, z, hx, hz } */
  const puck = (t) => {
    const { s, v } = sAt(t);
    const p = RD.at(s).p, [hx, hz] = dirAt(s);
    return { s, v, x: p[0], z: p[2], hx, hz };
  };
  const drawA = (t) => {
    const [t0, t1] = TM.drawA;
    if (t < t0) return 0;
    return lerp(TM.stub, RA.length, ease.inOutSine(clamp((t - t0) / (t1 - t0))));
  };
  /** ribbonA(t) -> { head, greyFrom, grey, solid, ghost } (arc lengths along route A) */
  const ribbonA = (t) => {
    const [g0, gd] = TM.grey, [r0t, rd] = TM.retract;
    const solid = lerp(RA.length, sDivA, ease.inOutCubic(clamp((t - r0t) / rd)));
    return {
      head: drawA(t), greyFrom: sDivA, grey: ease.outCubic(clamp((t - g0) / gd)),
      solid: t < r0t ? RA.length + 50 : solid, ghost: smoothstep(r0t, r0t + 0.25, t),
    };
  };
  /** ribbonB(t) -> { head, pulse } (arc lengths along route B) */
  const ribbonB = (t) => {
    const [s0, sd] = TM.snap;
    if (t < s0) return { head: -1, pulse: 0 };
    const u = clamp((t - s0) / sd);
    return { head: lerp(1.5, RB.length, ease.outExpo(u)), pulse: 1 - smoothstep(s0 + sd * 0.6, s0 + sd + 0.9, t) };
  };
  /** offRoute(t): 0..1 while the puck is off the planned route (from the miss until the new route snaps out) */
  const offRoute = (t) => smoothstep(TM.miss, TM.miss + 0.3, t) * (1 - smoothstep(TM.snap[0], TM.snap[0] + 0.3, t));
  /** reroute(t): progress 0..1 of the recompute ring at the puck, -1 when none */
  const reroute = (t) => (t >= TM.snap[0] - 0.05 && t < TM.snap[0] + 0.95 ? (t - TM.snap[0] + 0.05) / 1.0 : -1);
  const nodeOf = { S, T1, J, M, N5, G: GOAL };
  const chevrons = TM.chevrons.map((c) => {
    const n = nodeOf[c.node], [x, z] = nodeXZ(n);
    const k = driveNodes.indexOf(n), [px, pz] = nodeXZ(driveNodes[k - 1]);
    const hx = Math.sign(x - px), hz = Math.sign(z - pz); // approach heading
    const tn = turnsA.find((q) => q.node === n), turn = tn ? tn.turn : "L";
    const sgn = turn === "L" ? 1 : -1, lx = hz * sgn, lz = -hx * sgn; // left of the approach heading (x east, z south)
    return { ...c, n, jx: x, jz: z, x: x + lx * TM.chevronSide, z: z + lz * TM.chevronSide, hx, hz, turn };
  });
  /** chevronState(c, t) -> { scale, amber, visible } */
  const chevronState = (c, t) => {
    const up = ease.outBack(clamp((t - c.up) / TM.pop)), off = 1 - ease.inBack(clamp((t - c.off) / TM.offDur));
    const scale = t < c.up ? 0 : Math.max(0, up * off);
    let amber = 0;
    if (c.flash) {
      const [f0, f1, n] = c.flash, per = (f1 - f0) / n;
      if (t >= f0) {
        if (t >= f1) amber = 1;
        else { const ph = ((t - f0) % per) / per; amber = smoothstep(0, 0.08, ph) * (1 - smoothstep(0.55, 0.7, ph)); }
      }
    }
    return { scale, amber, visible: scale > 1e-3 };
  };
  const [gx, gz] = nodeXZ(GOAL);
  /** flag(t) -> { scale, bounce, ring (0..1 progress of the current ring pulse, -1 none) } */
  const flag = (t) => {
    const [f0, f1] = TM.flagUp;
    const scale = t < f0 ? 0 : ease.outBack(clamp((t - f0) / (f1 - f0)));
    const ta = TM.arrive, tr = TM.flagRing;
    const bounce = t >= ta ? Math.exp(-3.2 * (t - ta)) * Math.sin(Math.min(t - ta, 2) * 11) : 0;
    const ring = t >= ta && t < ta + 1.1 ? (t - ta) / 1.1 : t >= tr && t < tr + 1.1 ? (t - tr) / 1.1 : -1;
    return { scale, bounce, ring };
  };

  // ---------------------------------------------------------------- events (SCORE reads these)
  function events() {
    const E = [];
    E.push({ t: TM.drawA[0] + 0.02, kind: "draw", dur: TM.drawA[1] - TM.drawA[0] });
    E.push({ t: TM.flagUp[0], kind: "flagUp" });
    E.push({ t: TM.flagRing, kind: "ring" });
    const K = TM.puck;
    E.push({ t: K[1][0], kind: "drive", dur: K[3][0] - K[1][0], hz: 70, hz2: 150, seg: 0 });
    E.push({ t: K[3][0], kind: "drive", dur: K[4][0] - K[3][0], hz: 150, hz2: 80, seg: 1 });
    E.push({ t: K[4][0], kind: "drive", dur: K[5][0] - K[4][0], hz: 85, hz2: 120, seg: 2 });
    for (const c of chevrons) {
      E.push({ t: c.up, kind: "cue", id: c.id });
      E.push({ t: c.off, kind: "chevOff", id: c.id });
      if (c.flash) { const [f0, f1, n] = c.flash; for (let k = 0; k < n; k++) E.push({ t: f0 + (k * (f1 - f0)) / n, kind: "flash", k }); }
    }
    E.push({ t: K[2][0], kind: "turn" });
    E.push({ t: TM.miss, kind: "miss" });
    E.push({ t: TM.lift[0], kind: "lift", dur: TM.lift[1] - TM.lift[0] });
    E.push({ t: TM.retract[0], kind: "retract", dur: TM.retract[1] });
    E.push({ t: TM.snap[0], kind: "snap", dur: TM.snap[1] });
    E.push({ t: TM.arrive, kind: "arrive" });
    return E.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  }

  // ---------------------------------------------------------------- checks + fingerprint
  const expectA = [S, id(c0 + 1, r0), T1, J, id(c0 + 1, r0 + 1), id(c0, r0 + 1), id(c0, r0 + 2), GOAL];
  const expectB = [M, N5, id(c0 + 1, r0 + 3), GOAL];
  let minV = Infinity;
  for (let k = 0; k <= 1500; k++) minV = Math.min(minV, sAt(k / 100).v);
  const checks = {
    routeA: A.nodes.join(",") === expectA.join(","),
    routeB: B.nodes.join(",") === expectB.join(","),
    turnsA: turnsA.map((q) => q.turn).join(""), // "LLR": left at the corner, left (missed) after the bridge, right to the goal
    turnsB: turnsB.map((q) => q.turn).join(""),
    costA: A.cost, costB: B.cost,
    monotone: minV > -1e-6,
    tJ: +timeAtS(station.J).toFixed(3), tDiv: +timeAtS(RD.project(RA.at(sDivA).p)).toFixed(3),
    buildings: buildings.length, trees: trees.length, blocked: [...blocked].sort(),
  };
  checks.ok = checks.routeA && checks.routeB && checks.turnsA === "LLR" && checks.monotone;
  const fingerprint = () => (hashString(JSON.stringify({ A: A.nodes, B: B.nodes, blocked: checks.blocked, k: TM.puck, cA: A.cost, cB: B.cost, nb: buildings.length })) >>> 0).toString(16);

  return {
    cfg, NX, NZ, X, Z: Zr, hw, id, ij, nodeXZ, edges, blocked: checks.blocked,
    nodes: { S, T1, J, M, N5, G: GOAL, missFrom },
    A: RA, B: RB, drive: RD, driveNodes, sDivA, sMonB, station, turnsA, turnsB,
    blocks, buildings, trees, parkLinks, water, riverZ, bridges, bounds: { xMin, xMax, zMin, zMax },
    goal: [gx, gz], timing: TM,
    sAt, puck, dirAt, ribbonA, ribbonB, offRoute, reroute, chevrons, chevronState, flag, events, checks, fingerprint,
  };
}
