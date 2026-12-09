// styles/ant-farm/dig-plan.js — the dig plan for "Ant Farm". Node-safe: no THREE, no window, no DOM.
//
// One precomputed table drives the picture and the sound:
//   1. buildNetwork: a seeded tunnel tree on a 2D lattice of "cells" inside the sand slab (inner coordinates: x across
//      the glass, y up from the inner floor): an entrance, one straight shaft, four galleries, three chambers. One cell =
//      one step of tunnel = one grain load.
//   2. simulate: a discrete-event dig plan. Ants (22) start on the surface; each free ant claims the best frontier cell
//      (undug, parent dug or being dug, released, reachable within a short wait), walks the already-dug graph to the
//      frontier, digs it, turns and carries that grain up to a drop spot on the mound, then is free again. Ants that
//      find nothing to dig patrol the surface. After the food is found, ants switch one by one to carrying seeds from
//      the pile on the surface down the shortest path (Dijkstra on the dug graph) to the store chamber.
//   3. tables: cell dig times, grain drops (mound = sum of one raised-cosine bump per delivered grain, area asserted
//      equal to the grains' nominal area), seed picks/drops, per-edge traffic per 0.25 s bin, sound events.
// The scene reads plan.antAt(i, t), plan.topAt(x, t), plan.seedAt(k, t) ... — closed-form lookups, nothing steps.
// Every decision uses + - * / and sqrt on seeded data (bit-identical in Node and Chrome); fingerprint() checks it.
import { rng } from "../../kit/time.js";

const sqr = (x) => x * x;
const dist = (ax, ay, bx, by) => Math.sqrt(sqr(bx - ax) + sqr(by - ay));
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0, e1, x) => { const u = clamp01((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };
const rc = (u) => (u <= -1 || u >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * u)); // raised cosine, area = 1 (in units of w)

// ------------------------------------------------------------------------------------------------ sand model
/** sandModel(sandSpec) -> { surfaceY(x), boundaryY(i, x), bandAt(x, y) }  band 0 pale gold, 1 ochre, 2 rust */
export function sandModel(S) {
  const wave = (x, ws) => { let a = 0; for (const [amp, f, ph] of ws) a += amp * Math.sin(f * x + ph); return a; };
  const surfaceY = (x) => S.surface.y + wave(x, S.surface.waves);
  const boundaryY = (i, x) => S.bands[i].y + wave(x, S.bands[i].waves);
  const bandAt = (x, y) => (y > boundaryY(0, x) ? 0 : y > boundaryY(1, x) ? 1 : 2);
  return { surfaceY, boundaryY, bandAt };
}

// ------------------------------------------------------------------------------------------------ network
/** buildNetwork(farm, sand) -> { cells, branches, entrance, store } — cells: { id, x, y, px, py, r, parent, branch, kind, ell, len, area } */
export function buildNetwork(F, sand) {
  const N = F.network, R = rng(F.seed * 7 + 1);
  const cells = [];
  const add = (c) => { c.id = cells.length; c.children = []; cells.push(c); if (c.parent >= 0) cells[c.parent].children.push(c.id); return c; };
  const ex = N.entrance, sy = sand.surfaceY(ex);
  const e0 = add({ x: ex, y: sy - N.r * 0.95, px: ex, py: sy + 0.004, r: N.r, parent: -1, branch: "shaft", kind: "entrance", ell: null });
  // the shaft: straight down, a hair of seeded wobble
  const nS = Math.round((e0.y - N.shaftBottom) / N.spacing), dy = (e0.y - N.shaftBottom) / nS, ph = R.range(0, 6.283);
  let prev = e0;
  for (let k = 1; k <= nS; k++) {
    const c = add({ x: ex + 0.0005 * Math.sin(k * 1.37 + ph), y: e0.y - k * dy, px: prev.x, py: prev.y, r: N.r, parent: prev.id, branch: "shaft", kind: "shaft", k, ell: null });
    prev = c;
  }
  const byBranch = (id) => cells.filter((c) => c.branch === id);
  const branches = {};
  for (const B of N.branches) {
    const src = byBranch(B.from[0]);
    let fork;
    if (B.from[1] === "end") fork = src[src.length - 1];
    else { fork = src[0]; for (const c of src) if (Math.abs(c.y - B.from[1]) < Math.abs(fork.y - B.from[1])) fork = c; }
    const poly = [[fork.x, fork.y], ...B.pts];
    const Ch = B.chamber;
    if (Ch) {
      // the gallery ends just inside the chamber's rim, on the side facing the last waypoint
      const [lx, ly] = poly[poly.length - 1];
      const d = dist(lx, ly, Ch.cx, Ch.cy), ux = (lx - Ch.cx) / d, uy = (ly - Ch.cy) / d;
      const k = 1 / Math.sqrt(sqr(ux / Ch.rx) + sqr(uy / Ch.ry)); // ellipse radius along u
      poly.push([Ch.cx + ux * k * 0.72, Ch.cy + uy * k * 0.72]);
    }
    // resample at the cell spacing, with a soft seeded meander (zero at both ends)
    const cum = [0];
    for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + dist(poly[i - 1][0], poly[i - 1][1], poly[i][0], poly[i][1]));
    const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / N.spacing));
    const mph = R.range(0, 6.283), mk = R.range(1.2, 2.2);
    const at = (s) => {
      let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
      const u = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
      const x = poly[i - 1][0] + (poly[i][0] - poly[i - 1][0]) * u, y = poly[i - 1][1] + (poly[i][1] - poly[i - 1][1]) * u;
      const tx = (poly[i][0] - poly[i - 1][0]) / (cum[i] - cum[i - 1]), ty = (poly[i][1] - poly[i - 1][1]) / (cum[i] - cum[i - 1]);
      const m = N.meander * Math.sin((Math.PI * s) / L) * Math.sin((mk * Math.PI * 2 * s) / L + mph);
      return [x - ty * m, y + tx * m];
    };
    prev = fork;
    const own = [];
    for (let k = 1; k <= n; k++) {
      const [x, y] = at((k * L) / n);
      const c = add({ x, y, px: prev.x, py: prev.y, r: N.r, parent: prev.id, branch: B.id, kind: "gallery", ell: null });
      own.push(c.id); prev = c;
    }
    const chamberCells = [];
    if (Ch) {
      const sx = Ch.cols > 1 ? (2 * (Ch.rx - Ch.r * 0.78)) / (Ch.cols - 1) : 0, syy = Ch.rows > 1 ? (2 * (Ch.ry - Ch.r * 0.62)) / (Ch.rows - 1) : 0;
      const pts = [];
      for (let j = 0; j < Ch.rows; j++) for (let i = 0; i < Ch.cols; i++) pts.push([Ch.cx + (i - (Ch.cols - 1) / 2) * sx, Ch.cy + (j - (Ch.rows - 1) / 2) * syy]);
      const placed = [prev];
      const left = pts.slice();
      while (left.length) {
        // next = the remaining point nearest to anything already dug; its parent = the EARLIEST placed cell within
        // 1.4x that distance (a bushy tree, so several ants can dig a chamber at once)
        let best = null;
        for (let a = 0; a < left.length; a++) for (const p of placed) {
          const d = dist(left[a][0], left[a][1], p.x, p.y);
          if (!best || d < best.d - 1e-12) best = { a, p, d };
        }
        for (const p of placed) {
          const d = dist(left[best.a][0], left[best.a][1], p.x, p.y);
          if (d <= best.d * 1.4 + 1e-12) { best = { ...best, p, d: best.d }; break; }
        }
        const [x, y] = left.splice(best.a, 1)[0];
        const c = add({ x, y, px: best.p.x, py: best.p.y, r: Ch.r, parent: best.p.id, branch: B.id, kind: "chamber", ell: { cx: Ch.cx, cy: Ch.cy, rx: Ch.rx, ry: Ch.ry } });
        placed.push(c); chamberCells.push(c.id); own.push(c.id);
      }
    }
    branches[B.id] = { id: B.id, priority: B.priority, fork: fork.id, cells: own, chamber: chamberCells, ell: Ch ? { ...Ch } : null };
  }
  for (const c of cells) {
    c.len = dist(c.px, c.py, c.x, c.y);
    c.priority = c.branch === "shaft" ? 0 : branches[c.branch].priority;
  }
  // nominal areas: a tunnel cell adds a strip len x 2r; chamber cells share the chamber ellipse; the entrance counts below the surface
  for (const c of cells) {
    if (c.kind === "chamber") { const B = branches[c.branch]; c.area = (Math.PI * B.ell.rx * B.ell.ry) / B.chamber.length; }
    else if (c.kind === "entrance") c.area = 2 * c.r * (sy - c.y) + (Math.PI * c.r * c.r) / 2;
    else c.area = 2 * c.r * c.len;
    c.band = sand.bandAt(c.x, c.y);
  }
  return { cells, branches, entrance: { x: ex, y: sy, cell: e0.id }, store: branches.store };
}

// ------------------------------------------------------------------------------------------------ polylines
// A route is a polyline of points [x, y, onSurface]; surface points take y from topAt(x, t) at render time and their
// segments are measured by |dx| (nominal length) so walking times are static.
function makePath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    cum.push(cum[i - 1] + (a[2] && b[2] ? Math.abs(b[0] - a[0]) : dist(a[0], a[1], b[0], b[1])));
  }
  return { pts, cum, L: cum[cum.length - 1] };
}

// ------------------------------------------------------------------------------------------------ the plan
/** createPlan(farm, colony?) -> plan (see the header). Pure and seeded. */
export function createPlan(F) {
  const sand = sandModel(F.sand);
  const net = buildNetwork(F, sand);
  const { cells } = net;
  const C = F.colony, P = F.pace;
  const ex = net.entrance.x, surfY = (x) => sand.surfaceY(x);
  if (!(F.gap > 0)) throw new Error("ant-farm createPlan: pass { ...farm, gap: habitat.gap }");
  const depthRatio = F.sand.tunnelDepth / F.gap;

  // ---- static routes (cell chains)
  const chain = (id) => { const out = []; for (let c = id; c >= 0; c = cells[c].parent) out.push(c); return out.reverse(); };
  const lenTo = cells.map((c) => (c.parent < 0 ? 0 : 0)); // filled below
  for (const c of cells) lenTo[c.id] = c.parent < 0 ? dist(ex, surfY(ex), c.x, c.y) : lenTo[c.parent] + c.len;
  const side = (x) => (x < ex ? -1 : 1);
  const downRoute = (fromX, toCell, extra = null) => {
    const pts = [[fromX, surfY(fromX), 1]];
    const s = side(fromX);
    if (Math.abs(fromX - ex) > 0.007) pts.push([ex + s * 0.006, surfY(ex + s * 0.006), 1]);
    pts.push([ex, surfY(ex), 1]);
    for (const id of chain(toCell)) pts.push([cells[id].x, cells[id].y, 0]);
    if (extra) pts.push([extra[0], extra[1], 0]);
    return makePath(pts);
  };
  const upRoute = (fromCell, toX, start = null) => {
    const ids = chain(fromCell).reverse();
    const pts = [];
    if (start) pts.push([start[0], start[1], 0]);
    for (const id of ids) pts.push([cells[id].x, cells[id].y, 0]);
    pts.push([ex, surfY(ex), 1]);
    const s = side(toX);
    if (Math.abs(toX - ex) > 0.007) pts.push([ex + s * 0.006, surfY(ex + s * 0.006), 1]);
    pts.push([toX, surfY(toX), 1]);
    return makePath(pts);
  };
  const surfRoute = (x0, x1) => makePath([[x0, surfY(x0), 1], [x1, surfY(x1), 1]]);

  // ---- state
  const paths = [];
  const addPath = (p) => { paths.push(p); return paths.length - 1; };
  const R = rng(F.seed * 13 + 5);
  const ants = [];
  for (let i = 0; i < C.n; i++) ants.push({ id: i, t: 0, x: 0, legs: [], sw: Infinity, carriedSeeds: 0, trips: 0 });
  const claim = new Array(cells.length).fill(-1);
  for (const c of cells) { c.ts = Infinity; c.te = Infinity; c.ant = -1; }
  const grains = [], seeds = [], events = [];
  const pileX = ex + F.pile.dx;

  // leg helpers: every leg is { k: "walk"|"hold", t0, t1, P, s0, s1 | s, h0?, h1?, push?, carry, act }
  const walk = (a, P, s0, s1, v, carry, act = "walk") => {
    const t1 = a.t + Math.abs(s1 - s0) / v;
    a.legs.push({ k: "walk", t0: a.t, t1, P, s0, s1, carry, act, fromX: paths[P].pts[0][0] });
    a.t = t1;
  };
  const hold = (a, P, s, dur, carry, act, o = {}) => {
    if (dur <= 0) return;
    a.legs.push({ k: "hold", t0: a.t, t1: a.t + dur, P, s, carry, act, ...o });
    a.t += dur;
  };
  const dumpX = () => {
    // the first grains land close to the hole (a crater mound you can see in beat 2); later ones roll further out
    const D = C.dump, k = Math.min(1, grains.length / D.spreadAfter), reach = D.first + (1 - D.first) * k;
    if (R.next() < D.left + (1 - D.left) * (1 - k) * 0.8) return ex - (D.near + R.next() * (D.far - D.near) * reach);
    return ex + (D.near + R.next() * (D.rightFar - D.near) * reach);
  };
  const headingOf = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

  // ---- initial positions: scattered on the surface (ant 0 already at the entrance)
  const spots = [];
  for (let i = 1; i < C.n; i++) {
    let x;
    do { x = -0.2 + R.next() * 0.4; } while (Math.abs(x - pileX) < 0.016 || Math.abs(x - ex) < 0.012);
    spots.push(x);
  }
  ants.forEach((a, i) => { a.x = i === 0 ? ex : spots[i - 1]; a.t = i === 0 ? P.entrance[0] : 0.0 + (i % 5) * 0.05; });
  // the switch to seeds: foragers never dig (they roam the surface near the food until one finds it); diggers switch later
  const order = R.shuffle(ants.filter((a) => a.id > 0).map((a) => a.id));
  order.forEach((id, j) => {
    const fo = C.foragers ?? [];
    ants[id].forager = j < fo.length;
    ants[id].sw = j < fo.length ? fo[j] : C.seedStart + (C.seedSpread * (j - fo.length)) / Math.max(1, order.length - 1 - fo.length);
  });
  ants[0].sw = C.seedStart + C.seedSpread;
  // foragers start on the right-hand surface, diggers anywhere
  const fx = ants.filter((a) => a.forager).map((a) => a.x).sort((u, v) => u - v);
  ants.filter((a) => a.forager).forEach((a, j) => { a.x = pileX - 0.045 + ((j + 0.5) / fx.length) * 0.17; if (Math.abs(a.x - pileX) < 0.014) a.x += 0.03; });

  // ---- one dig trip for ant a on cell id: walk down, (wait), dig, turn, carry up, drop
  const digTrip = (a, id, plan) => {
    const c = cells[id], p = c.parent >= 0 ? cells[c.parent] : null;
    const dirH = headingOf(c.px, c.py, c.x, c.y);
    const grain = { id: grains.length, cell: id, band: c.band, area: c.area * depthRatio };
    if (!p) {
      // the entrance: the ant stands on the surface at the entrance, head down, and breaks through
      const Pd = addPath(surfRoute(ex - 0.012, ex));
      a.t = P.entrance[0] - 0.012 / C.speed;
      walk(a, Pd, 0, paths[Pd].L, C.speed, null);
      c.ts = P.entrance[0]; c.te = P.entrance[1];
      hold(a, Pd, paths[Pd].L, c.te - c.ts, null, "dig", { h0: -Math.PI / 2, h1: -Math.PI / 2, push: 0.0045, cell: id });
    } else {
      const spot = [p.x + (c.x - p.x) * SPOT, p.y + (c.y - p.y) * SPOT];
      const Pd = addPath(downRoute(a.x, p.id, spot));
      const L = paths[Pd].L;
      // where to wait: back along the way it came, then one body length further back for every ant already standing
      // there at that time (a queue, not a clump). Timing is unaffected: it walks on so as to arrive at plan.start.
      let sWait = L;
      if (plan.start - (a.t + L / C.speed) > 0.06) {
        for (let k = 0; k < 6; k++) {
          const sw = Math.max(0, L - plan.waitBack - k * 0.0105);
          const q = staticAt(paths[Pd], sw), t0 = a.t + sw / C.speed, t1 = plan.start - (L - sw) / C.speed;
          sWait = sw;
          if (!stands.some((o) => t0 < o.t1 && o.t0 < t1 && (o.x - q[0]) ** 2 + (o.y - q[1]) ** 2 < 0.0097 ** 2)) break;
        }
        const q = staticAt(paths[Pd], sWait);
        stands.push({ x: q[0], y: q[1], t0: a.t + sWait / C.speed, t1: plan.start - (L - sWait) / C.speed });
      }
      const sp = staticAt(paths[Pd], L);
      stands.push({ x: sp[0], y: sp[1], t0: plan.start, t1: plan.start + (c.kind === "shaft" ? P.shaftDig : C.dig) + C.turn });
      walk(a, Pd, 0, sWait, C.speed, null);
      const tGo = plan.start - (L - sWait) / C.speed;
      const side = Math.sign(c.x - p.x) * (Math.abs(c.x - p.x) > Math.abs(c.y - p.y) * 0.5 ? 1 : 0);
      hold(a, Pd, sWait, tGo - a.t, null, "wait", { off: [side * 0.0021, 0] });
      a.t = Math.max(a.t, tGo);
      walk(a, Pd, sWait, L, C.speed, null);
      if (a.t > plan.start + 1e-6) throw new Error(`ant-farm plan: ant ${a.id} late for cell ${id} (${a.t} > ${plan.start})`);
      a.t = plan.start;
      c.ts = plan.start; c.te = plan.start + (c.kind === "shaft" ? P.shaftDig : C.dig);
      hold(a, Pd, L, c.te - c.ts, null, "dig", { h0: dirH, h1: dirH, push: Math.min(0.0035, c.len * 0.35), cell: id });
    }
    claim[id] = a.id; c.ant = a.id;
    events.push({ kind: "dig", t: c.te, cell: id, depth: net.entrance.y - c.y, band: c.band });
    // turn and carry up
    const toX = dumpX();
    const push = p ? Math.min(0.0035, c.len * 0.35) : 0;
    const sx = p ? p.x + (c.x - p.x) * SPOT + Math.cos(dirH) * push : 0, sy2 = p ? p.y + (c.y - p.y) * SPOT + Math.sin(dirH) * push : 0;
    const Pu = addPath(upRoute(p ? p.id : id, toX, p ? [sx, sy2] : null));
    const upH = p ? headingOf(c.x, c.y, p.x, p.y) : Math.PI / 2;
    const gCarry = { type: "grain", id: grain.id };
    hold(a, Pu, 0, C.turn, gCarry, "turn", { h0: dirH, h1: upH });
    walk(a, Pu, 0, paths[Pu].L, C.speedLoaded, gCarry);
    hold(a, Pu, paths[Pu].L, C.drop, gCarry, "drop");
    grain.tPick = c.te; grain.tDrop = a.t - C.drop * 0.35; grain.x = toX;
    grains.push(grain);
    events.push({ kind: "drop", t: grain.tDrop, x: toX, band: c.band });
    a.x = toX; a.trips++;
  };

  // ---- candidate evaluation
  const notBefore = (c) => {
    if (c.kind === "entrance") return P.entrance[0];
    if (c.branch === "shaft") {
      for (const [k, tt] of P.shaft) if (k === c.k) return tt;
      const last = P.shaft[P.shaft.length - 1];
      return last[1] + (c.k - last[0]) * P.shaftStep;
    }
    return P.release;
  };
  // an ant digs standing part-way into the cell it opens (head in the sand), so two diggers at a fork stand apart
  const SPOT = 0.6;
  const stands = []; // where waiting and digging ants stand, and when
  const staticAt = (Pp, s) => {
    const { pts, cum } = Pp;
    if (s <= 0) return pts[0];
    for (let i = 1; i < pts.length; i++) if (cum[i] >= s) { const u = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]; }
    return pts[pts.length - 1];
  };
  const BR_ORDER = ["shaft", ...F.network.branches.map((b) => b.id)];
  const evalCell = (a, c) => {
    const p = cells[c.parent];
    if (claim[c.parent] < 0) return null;
    if (c.branch !== "shaft" && p.ts > a.t + C.chain) return null; // no chains of claims ahead of a gallery's digging (no clumps at the forks)
    const spot = [p.x + (c.x - p.x) * SPOT, p.y + (c.y - p.y) * SPOT];
    const route = downRoute(a.x, p.id, spot);
    const L = route.L;
    const tArr = a.t + L / C.speed;
    if (p.te + 0.04 > tArr + C.queue) return null; // no queueing behind a parent that is still far from dug
    const ready = Math.max(p.te + 0.04, notBefore(c));
    const start = Math.max(tArr, ready);
    if (start - tArr > C.maxWait) return null;
    const upL = lenTo[p.id] + 0.05; // rough upper bound of the way back to a drop spot
    const digDur = c.kind === "shaft" ? P.shaftDig : C.dig;
    const tEnd = start + digDur + C.turn + upL / C.speedLoaded + C.drop;
    if (tEnd > C.digCutoff) return null;
    // waiting ants stand back along the way they came, staggered by branch (two branches from one fork never share a spot)
    const waitBack = p.te + 0.04 > tArr ? (c.branch === "shaft" ? 0.03 : 0.024 + 0.016 * (BR_ORDER.indexOf(c.branch) % 2)) : 0;
    return { start, waitBack, tArr, score: start + c.priority * C.priorityWeight };
  };

  // ---- seeds: the pile (top first) and the store slots (bottom rows first)
  const store = net.store, SE = store.ell, SZ = F.seedSize;
  const slots = [];
  for (let j = 0; j < 12 && slots.length < F.pile.n; j++) {
    const y = SE.cy - SE.ry + SZ[1] * 1.25 + j * SZ[1] * 1.9;
    const q = (y - SE.cy) / SE.ry;
    if (q >= 0.62) break;
    const hw = SE.rx * Math.sqrt(Math.max(0, 1 - q * q)) - SZ[0] * 1.25;
    const n = Math.max(1, Math.floor((2 * hw) / (SZ[0] * 2.05)) + 1);
    const row = [];
    for (let i = 0; i < n; i++) row.push(SE.cx + (n === 1 ? 0 : -hw + (2 * hw * i) / (n - 1)));
    row.sort((u, v) => Math.abs(u - SE.cx) - Math.abs(v - SE.cx) || u - v); // centre outward
    for (const x of row) slots.push({ x: x + (j % 2 ? SZ[0] * 0.5 : 0), y, rot: (R.next() - 0.5) * 0.9 });
  }
  const pile = [];
  {
    // a low heap: rows of seeds lying on the surface, each row shorter (picked from the top)
    // rows of seeds lying on the surface, each row shorter; two layers deep in z (front and back of the slab)
    const rows = [9, 8, 8, 7, 6, 6, 5, 4, 3, 2, 2, 1];
    let k = 0;
    for (let j = 0; j < rows.length && k < F.pile.n; j++) for (let i = 0; i < rows[j] && k < F.pile.n; i++, k++) {
      const x = pileX + (i - (rows[j] - 1) / 2) * SZ[0] * 2.05 + (R.next() - 0.5) * 0.0007;
      pile.push({ x, h: SZ[1] * 1.0 + Math.floor(j / 2) * SZ[1] * 1.55, z: j % 2, rot: (R.next() - 0.5) * 1.2 });
    }
  }
  pile.reverse(); // top of the heap first
  const storeEntry = store.chamber[0];
  const storeReady = () => Math.max(...store.cells.map((id) => cells[id].te));

  const seedTrip = (a) => {
    const k = seeds.length;
    if (k >= pile.length || k >= slots.length) return false;
    const sd = pile[k];
    // too early for the store? roam near the food a little longer instead of standing about with a seed
    {
      const sr0 = storeReady() < Infinity ? storeReady() : Math.max(a.t + 1.0, ...store.cells.map((id) => (cells[id].te < Infinity ? cells[id].te : 0)));
      const need = Math.max(sr0 + 0.25, C.firstSeedAt - 0.12);
      const est = a.t + Math.abs(a.x - sd.x) / C.speed + C.pick + (lenTo[storeEntry] + Math.abs(sd.x - ex) + SE.rx * 0.5) / C.speedLoaded;
      if (est < need - 0.3) {
        // short steps toward the food until it is time (a long patrol would overshoot the moment)
        const x1 = Math.min(0.205, a.x + Math.sign(sd.x - a.x) * Math.min(0.012, Math.abs(sd.x - a.x) * 0.5));
        const Pp = addPath(surfRoute(a.x, x1));
        walk(a, Pp, 0, paths[Pp].L, C.patrol, null, "patrol");
        hold(a, Pp, paths[Pp].L, Math.min(0.25, Math.max(0.05, need - 0.3 - est - paths[Pp].L / C.patrol)), null, "pause");
        a.x = x1;
        return true;
      }
    }
    // to the pile, pick
    if (Math.abs(a.x - sd.x) > 1e-6) { const Ps = addPath(surfRoute(a.x, sd.x)); walk(a, Ps, 0, paths[Ps].L, C.speed, null); }
    // into the store: the ant puts the seed down near the middle of the floor; it settles into its slot (assigned later
    // by drop order, so the store always fills from the bottom row up)
    const se = cells[storeEntry];
    const dpx = SE.cx + (R.next() - 0.5) * SE.rx * 1.3, dpy = SE.cy - SE.ry * (0.1 + 0.25 * R.next());
    const ddx = dpx - se.x, ddy = dpy - se.y, dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
    const Pd = addPath(downRoute(sd.x, storeEntry, [dpx - (ddx / dd) * 0.0041, dpy - (ddy / dd) * 0.0041]));
    const seed = { id: k, pile: sd, put: [dpx, dpy] };
    const sCarry = { type: "seed", id: k };
    const lastLeg = a.legs[a.legs.length - 1];
    const hArr = lastLeg && lastLeg.k === "walk" ? (sd.x >= lastLeg.fromX ? 0 : Math.PI) : (sd.x > ex ? 0 : Math.PI);
    hold(a, Pd, 0, C.pick, null, "pick", { h0: hArr, h1: sd.x > ex ? Math.PI : 0 });
    seed.tPick = a.t - C.pick * 0.45;
    // the store must be dug and the first seed lands at firstSeedAt: an early ant waits at the pile with its seed
    const L = paths[Pd].L, travel = L / C.speedLoaded;
    // (a forager may set out before the last store cell is claimed: it then plans for the store's first-claimed
    // estimate; verify() asserts that no seed lands before the store is really dug)
    const sr = storeReady() < Infinity ? storeReady() : Math.max(a.t + 1.0, ...store.cells.map((id) => (cells[id].te < Infinity ? cells[id].te : 0)));
    const minArr = Math.max(sr + 0.25, C.firstSeedAt - 0.12);
    if (a.t + travel < minArr) hold(a, Pd, 0, minArr - (a.t + travel), sCarry, "wait", { h0: sd.x > ex ? Math.PI : 0, h1: sd.x > ex ? Math.PI : 0 });
    walk(a, Pd, 0, L, C.speedLoaded, sCarry);
    hold(a, Pd, L, C.drop + 0.06, sCarry, "drop");
    seed.tDrop = a.t - (C.drop + 0.06) * 0.3;
    seeds.push(seed);
    events.push({ kind: "seed", t: seed.tDrop, id: k });
    // back up to the surface at the entrance
    const last = paths[Pd].pts[paths[Pd].pts.length - 1];
    const Pu = addPath(upRoute(storeEntry, ex, [last[0], last[1]]));
    const p0 = paths[Pu].pts[0], p1 = paths[Pu].pts[1];
    const dIn = paths[Pd].pts[paths[Pd].pts.length - 2];
    hold(a, Pu, 0, C.turn, null, "turn", { h0: headingOf(dIn[0], dIn[1], last[0], last[1]), h1: headingOf(p0[0], p0[1], p1[0], p1[1]) });
    walk(a, Pu, 0, paths[Pu].L, C.speed, null);
    a.x = ex; a.trips++;
    return true;
  };

  const patrol = (a) => {
    let x1 = a.x + (R.next() - 0.5) * (a.t < 5.5 ? 0.12 : 0.06);
    if (a.forager) x1 = Math.min(0.205, Math.max(pileX - 0.05, x1)); // foragers roam the right-hand surface, near the food
    x1 = Math.max(-0.205, Math.min(0.205, x1));
    if (Math.abs(x1 - pileX) < 0.012) x1 = pileX + (x1 < pileX ? -0.014 : 0.014);
    const Pp = addPath(surfRoute(a.x, x1));
    walk(a, Pp, 0, paths[Pp].L, C.patrol, null, "patrol");
    hold(a, Pp, paths[Pp].L, 0.12 + R.next() * 0.25, null, "pause");
    a.x = x1;
  };

  // ---- the switch to seeds: seeded order, spread over [seedStart, seedStart + seedSpread]

  // ---- the event loop
  digTrip(ants[0], net.entrance.cell, {});
  let guard = 0;
  while (guard++ < 20000) {
    let a = null;
    for (const b of ants) if (!a || b.t < a.t - 1e-12 || (Math.abs(b.t - a.t) <= 1e-12 && b.id < a.id)) a = b;
    if (a.t >= C.tEnd) break;
    if (a.t >= a.sw && (storeReady() < Infinity || (a.forager && store.cells.every((id) => claim[id] >= 0 || cells[id].kind === "chamber")))) {
      if (seedTrip(a)) continue;
      patrol(a); continue;
    }
    if (a.forager) { patrol(a); continue; }
    let best = null;
    for (const c of cells) {
      if (claim[c.id] >= 0 || c.parent < 0) continue;
      const e = evalCell(a, c);
      if (e && (!best || e.score < best.e.score - 1e-12)) best = { c, e };
    }
    if (best) digTrip(a, best.c.id, best.e);
    else if (a.t >= C.seedStart && storeReady() < Infinity) { a.sw = a.t; if (!seedTrip(a)) patrol(a); } // nothing left to dig in time: carry seeds
    else patrol(a);
  }
  // every ant idles to the end: pad with a final hold
  for (const a of ants) {
    const lastLeg = a.legs[a.legs.length - 1];
    if (a.t < C.tEnd) a.legs.push({ k: "hold", t0: a.t, t1: C.tEnd + 1, P: lastLeg.P, s: lastLeg.k === "walk" ? lastLeg.s1 : lastLeg.s, carry: null, act: "pause" });
  }

  // ---- store slots by drop order (bottom row first)
  seeds.slice().sort((u, v) => u.tDrop - v.tDrop || u.id - v.id).forEach((sd, j) => { sd.slot = slots[j]; sd.order = j; });

  // ---- the food is found: the shortest path entrance -> store on the dug graph (Dijkstra), at the first pick
  const tFind = seeds.length ? Math.min(...seeds.map((sd) => sd.tPick)) : Infinity;
  // the road is computed once both ends exist: the food is found and the store is dug
  const tRoad = Math.max(tFind, storeReady());
  const path = shortestPath(cells, net.entrance.cell, storeEntry, (c) => c.te <= tRoad);
  const pathSet = new Set(path);
  const pathLen = path.reduce((s, id, i) => s + (i ? cells[id].len : 0), 0);
  const pathS = new Map();
  { let s = 0; path.forEach((id, i) => { if (i) s += cells[id].len; pathS.set(id, { s0: s - (i ? cells[id].len : 0), s1: s }); }); }
  for (const id of store.chamber) if (!pathSet.has(id)) pathS.set(id, { s0: pathLen, s1: pathLen, chamber: true });

  // ---- traffic per edge (cell = edge parent -> cell) per bin, from every walk leg
  const BIN = 0.25, nBins = Math.ceil((C.tEnd + 1) / BIN);
  const traffic = Array.from({ length: nBins }, () => new Uint16Array(cells.length));
  const cellPts = new Map(cells.map((c) => [c.x.toFixed(6) + "," + c.y.toFixed(6), c.id]));
  for (const a of ants) for (const L of a.legs) {
    if (L.k !== "walk") continue;
    const Pp = paths[L.P];
    for (let i = 0; i < Pp.pts.length; i++) {
      const id = cellPts.get(Pp.pts[i][0].toFixed(6) + "," + Pp.pts[i][1].toFixed(6));
      if (id === undefined || Pp.pts[i][2]) continue;
      const s = Pp.cum[i];
      const lo = Math.min(L.s0, L.s1), hi = Math.max(L.s0, L.s1);
      if (s < lo - 1e-9 || s > hi + 1e-9) continue;
      const tt = L.t0 + ((s - L.s0) / (L.s1 - L.s0 || 1)) * (L.t1 - L.t0);
      const b = Math.floor(tt / BIN);
      if (b >= 0 && b < nBins) traffic[b][id]++;
    }
  }
  const trafficAt = (t) => {
    const b = Math.max(0, Math.min(nBins - 1, Math.floor(t / BIN)));
    let on = 0, off = 0;
    for (let i = 0; i < cells.length; i++) { if (pathSet.has(i) || store.chamber.includes(i)) on += traffic[b][i]; else off += traffic[b][i]; }
    return { on, off };
  };

  // ---- the mound: one raised-cosine bump per delivered grain (sorted by drop time)
  const RAMP = 0.18;
  grains.sort((u, v) => u.tDrop - v.tDrop || u.id - v.id);
  // the first grains heap into a narrow cone beside the hole; later ones slump wider (same area either way)
  grains.forEach((g, k) => { g.w = F.grain.w * (F.grain.first + (1 - F.grain.first) * Math.min(1, k / F.grain.widenAfter)); g.amp = g.area / g.w; });
  const moundAt = (x, t) => {
    let h = 0;
    for (const g of grains) { if (g.tDrop >= t) break; const u = (x - g.x) / g.w; if (u > -1 && u < 1) h += g.amp * sstep(g.tDrop, g.tDrop + RAMP, t) * rc(u); }
    return h;
  };
  const e0 = cells[net.entrance.cell];
  const craterAt = (x, t) => F.crater.depth * clamp01((t - e0.ts) / (e0.te - e0.ts)) * rc((x - ex) / F.crater.w);
  const topAt = (x, t) => surfY(x) + moundAt(x, t) - craterAt(x, t);
  const deliveredArea = (t) => grains.reduce((s, g) => s + (g.tDrop < t ? g.area * sstep(g.tDrop, g.tDrop + RAMP, t) : 0), 0);

  // ---- per-ant evaluation (closed form per leg)
  const legIndex = (a, t) => {
    const Ls = a.legs;
    if (t < Ls[0].t0) return 0;
    let lo = 0, hi = Ls.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (Ls[m].t0 <= t) lo = m; else hi = m - 1; }
    return lo;
  };
  const legAt = (a, t) => a.legs[legIndex(a, t)];
  const ptY = (p, t, lift) => [p[0], p[2] ? topAt(p[0], t) + lift : p[1], p[2] ? 1 : 0];
  const pointOn = (Pp, s, t, lift) => {
    const { pts, cum } = Pp;
    if (s <= 0) return ptY(pts[0], t, lift);
    if (s >= Pp.L) return ptY(pts[pts.length - 1], t, lift);
    let lo = 1, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    const i = lo, u = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const a = pts[i - 1], b = pts[i];
    const x = a[0] + (b[0] - a[0]) * u;
    const ya = a[2] ? topAt(a[0], t) + lift : a[1], yb = b[2] ? topAt(b[0], t) + lift : b[1];
    const y = a[2] && b[2] ? topAt(x, t) + lift : ya + (yb - ya) * u;
    return [x, y, a[2] && b[2] ? 1 : a[2] || b[2] ? 0.5 : 0];
  };
  const LIFT = 0.0012, TURN = 0.1;
  const wrapPi = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  // the pose a leg gives at time t (no blending)
  const legPose = (L, t) => {
    const Pp = paths[L.P];
    if (L.k === "walk") {
      const u = clamp01((t - L.t0) / (L.t1 - L.t0 || 1));
      const s = L.s0 + (L.s1 - L.s0) * u;
      const p = pointOn(Pp, s, t, LIFT);
      const dir = Math.sign(L.s1 - L.s0) || 1, d = 0.0025;
      const q0 = pointOn(Pp, s - d * dir, t, LIFT), q1 = pointOn(Pp, s + d * dir, t, LIFT);
      const h = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]);
      const laneK = sstep(0, 0.008, Math.abs(s - L.s0)) * sstep(0, 0.008, Math.abs(L.s1 - s)) * (1 - p[2]);
      return { x: p[0], y: p[1], h, surf: p[2], moving: Math.abs(L.s1 - L.s0) > 0 ? 1 : 0, dist: Math.abs(s - L.s0) + L.t0 * 0.37, carry: L.carry, act: L.act, lane: laneK * C.lane, dig: 0 };
    }
    const p = pointOn(Pp, L.s, t, LIFT);
    let h;
    if (L.h0 !== undefined) h = L.h0 + wrapPi(L.h1 - L.h0) * sstep(L.t0, L.t1, t);
    else {
      const s0 = Math.max(0, L.s - 0.0025), s1 = Math.min(Pp.L, L.s + 0.0025);
      const q0 = pointOn(Pp, s0, t, LIFT), q1 = pointOn(Pp, s1, t, LIFT);
      h = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]);
    }
    let x = p[0], y = p[1];
    if (L.off) { const k = sstep(L.t0, L.t0 + 0.15, t) * (1 - sstep(L.t1 - 0.15, L.t1, t)); x += L.off[0] * k; y += L.off[1] * k; }
    if (L.push) { const u = L.act === "dig" ? sstep(L.t0, L.t1, t) : 1; x += Math.cos(L.h0) * L.push * u; y += Math.sin(L.h0) * L.push * u; }
    return { x, y, h, surf: p[2], moving: 0, dist: L.t0 * 0.37, carry: L.carry, act: L.act, lane: 0, dig: L.act === "dig" ? clamp01((t - L.t0) / (L.t1 - L.t0)) : 0 };
  };
  /** antAt(i, t) -> { x, y, h (heading, rad), surf (0 tunnel .. 1 surface), moving, dist (gait), carry, act, lane, dig } */
  const antAt = (i, t) => {
    const a = ants[i], k = legIndex(a, t), L = a.legs[k];
    const pose = legPose(L, t);
    // a walk that starts facing another way turns on the spot first (closed form: blend from the previous leg's end)
    if (L.k === "walk" && k > 0 && t - L.t0 < TURN) {
      const prev = legPose(a.legs[k - 1], L.t0);
      const d = wrapPi(pose.h - prev.h);
      if (Math.abs(d) > 0.35) pose.h = prev.h + d * sstep(L.t0, L.t0 + TURN, t);
    }
    return pose;
  };

  // ---- seeds and grains at t
  /** seedAt(k, t) -> { where: "pile"|"carried"|"store"|"none", ant?, x?, y?, rot? } */
  const seedAt = (k, t) => {
    const sd = seeds[k];
    if (!sd) { const p = pile[k]; return p ? { where: "pile", x: p.x, h: p.h, z: p.z, rot: p.rot } : { where: "none" }; }
    if (t < sd.tPick) return { where: "pile", x: sd.pile.x, h: sd.pile.h, z: sd.pile.z, rot: sd.pile.rot };
    if (t < sd.tDrop) return { where: "carried" };
    // put down at sd.put, then it settles into its slot (closed-form ease)
    const u = sstep(sd.tDrop, sd.tDrop + 0.32, t);
    return { where: "store", x: sd.put[0] + (sd.slot.x - sd.put[0]) * u, y: sd.put[1] + (sd.slot.y - sd.put[1]) * u, rot: sd.slot.rot * u, u };
  };

  const plan = {
    cfg: F, sand, net, cells, paths, ants, grains, seeds, pile, slots, events, path, pathSet, pathLen, pathS, tFind, tRoad,
    traffic, BIN, trafficAt, topAt, moundAt, craterAt, deliveredArea, antAt, seedAt, legAt, legIndex, depthRatio, storeReady: storeReady(),
    surfaceY: surfY,
  };
  return plan;
}

// ------------------------------------------------------------------------------------------------ Dijkstra
/** shortestPath(cells, from, to, usable(c)) -> [cell ids] along tunnel edges (parent-child), weight = segment length */
export function shortestPath(cells, from, to, usable) {
  const n = cells.length, d = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  d[from] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || u === to) break;
    done[u] = true;
    const nb = [...cells[u].children]; if (cells[u].parent >= 0) nb.push(cells[u].parent);
    for (const v of nb) {
      if (!usable(cells[v])) continue;
      const w = cells[v].parent === u ? cells[v].len : cells[u].len;
      if (d[u] + w < d[v]) { d[v] = d[u] + w; prev[v] = u; }
    }
  }
  if (d[to] === Infinity) return [];
  const out = []; for (let v = to; v >= 0; v = prev[v]) out.push(v);
  return out.reverse();
}

// ------------------------------------------------------------------------------------------------ bakes (browser)
/** fieldBake(plan, { w, h, x0, x1, y0, y1 }) -> Float32Array RGBA: R = time the texel opens (s, 99 = never),
 *  G = signed distance to the final tunnel wall (mm, + inside), B = position along the store road (0..1, -1 = off it). */
export function fieldBake(plan, o) {
  const { w, h, x0, x1, y0, y1 } = o;
  const cells = plan.cells, out = new Float32Array(w * h * 4);
  const dx = (x1 - x0) / w, dy = (y1 - y0) / h;
  const sdf = new Float32Array(w * h).fill(-20), Tin = new Float32Array(w * h).fill(99), Tex = new Float32Array(w * h).fill(99), road = new Float32Array(w * h).fill(-1);
  const K = 1.4; // smooth-union radius, mm
  const dug = cells.filter((c) => c.te < 99);
  // a chamber opens as ONE round blob growing from its entrance: opening time = a monotone function of the distance
  // from the entrance, through each dug chamber cell's (distance, dig end); its shape is the ellipse
  const blob = new Map();
  for (const B of Object.values(plan.net.branches)) {
    if (!B.chamber.length) continue;
    const entry = cells[cells[B.chamber[0]].parent];
    const ks = B.chamber.map((id) => cells[id]).filter((c) => c.te < 99).map((c) => ({ d: dist(c.x, c.y, entry.x, entry.y), ts: c.ts, te: c.te })).sort((u, v) => u.d - v.d);
    if (!ks.length) continue;
    let m = -Infinity; for (const k of ks) { m = Math.max(m, k.te); k.te = m; }
    const pts = [[0, ks[0].ts], ...ks.map((k) => [k.d + 0.004, k.te])];
    const T = (d) => { if (d <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (d - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]); return pts[pts.length - 1][1]; };
    blob.set(B.id, { entry, T, reach: ks[ks.length - 1].d + B.ell.r * 0.95 });
  }
  const capsule = (c, px, py) => {
    const ax = c.px, ay = c.py, bx = c.x, by = c.y, vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    const u = l2 > 0 ? clamp01(((px - ax) * vx + (py - ay) * vy) / l2) : 0;
    let s = c.r - dist(px, py, ax + vx * u, ay + vy * u);
    if (c.ell) {
      // a chamber = its ellipse, clipped to a round reach from its entrance (so a partly dug chamber is a rounded lens,
      // and a finished one has no seams between its cells); its cells only say how far and when it has been dug
      const E = c.ell, bl = blob.get(c.branch);
      const se = (1 - Math.sqrt(sqr((px - E.cx) / E.rx) + sqr((py - E.cy) / E.ry))) * Math.min(E.rx, E.ry);
      s = Math.min(se, bl.reach - dist(px, py, bl.entry.x, bl.entry.y));
    }
    // time progress: along the dig direction, the rounded tip opening last
    const along = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / Math.sqrt(l2) : 0;
    const prog = clamp01(along / (Math.sqrt(l2) + c.r * 0.6));
    return { s: s * 1000, prog };
  };
  const box = (c, m) => {
    if (c.ell) {
      const E = c.ell;
      return [Math.max(0, Math.floor((E.cx - E.rx - m - x0) / dx)), Math.min(w - 1, Math.ceil((E.cx + E.rx + m - x0) / dx)), Math.max(0, Math.floor((E.cy - E.ry - m - y0) / dy)), Math.min(h - 1, Math.ceil((E.cy + E.ry + m - y0) / dy))];
    }
    const r = c.r + m;
    const xa = Math.min(c.px, c.x) - r, xb = Math.max(c.px, c.x) + r, ya = Math.min(c.py, c.y) - r, yb = Math.max(c.py, c.y) + r;
    return [Math.max(0, Math.floor((xa - x0) / dx)), Math.min(w - 1, Math.ceil((xb - x0) / dx)), Math.max(0, Math.floor((ya - y0) / dy)), Math.min(h - 1, Math.ceil((yb - y0) / dy))];
  };
  // pass 1: the final shape (smooth union)
  for (const c of dug) {
    const [i0, i1, j0, j1] = box(c, 0.002);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * dx, py = y0 + (j + 0.5) * dy, k = j * w + i;
      const a = sdf[k], b = capsule(c, px, py).s;
      const hh = Math.max(K - Math.abs(a - b), 0) / K;
      sdf[k] = Math.max(a, b) + (hh * hh * K) / 4;
    }
  }
  // pass 2: opening times — inside a capsule, or (for the AA fringe) just outside every capsule
  for (const c of dug) {
    const [i0, i1, j0, j1] = box(c, 0.0016);
    const ps = plan.pathS.get(c.id);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * dx, py = y0 + (j + 0.5) * dy, k = j * w + i;
      const q = capsule(c, px, py);
      const bl = c.kind === "chamber" ? blob.get(c.branch) : null;
      const T = bl ? bl.T(dist(px, py, bl.entry.x, bl.entry.y)) : c.ts + (c.te - c.ts) * q.prog;
      if (q.s > 0) { if (T < Tin[k]) Tin[k] = T; if (ps) road[k] = Math.max(road[k], (ps.s0 + (ps.s1 - ps.s0) * q.prog) / plan.pathLen); }
      else if (q.s > -1.6) {
        // a texel inside NO capsule (the anti-aliasing fringe, or a smooth-union fillet) opens with its nearest capsule
        if (T < Tex[k]) Tex[k] = T;
        if (ps && road[k] < 0) road[k] = Math.min(1, (ps.s0 + (ps.s1 - ps.s0) * q.prog) / plan.pathLen) * 0.999;
      }
    }
  }
  for (let k = 0; k < w * h; k++) {
    out[k * 4] = Tin[k] < 99 ? Tin[k] : Tex[k];
    out[k * 4 + 1] = Math.max(-20, Math.min(20, sdf[k]));
    out[k * 4 + 2] = road[k];
    out[k * 4 + 3] = 1;
  }
  return out;
}

/** moundLayers(plan, { w, h, x0, x1, hMax }) -> Uint8Array RG: R = band of the grain at (x, height above the surface)
 *  scaled 0/127/255, G = per-grain shade. Static: layers only ever add on top, so the final map holds for any t. */
export function moundLayers(plan, o) {
  const { w, h, x0, x1, hMax } = o;
  const out = new Uint8Array(w * h * 2);
  for (let i = 0; i < w; i++) {
    const x = x0 + ((i + 0.5) / w) * (x1 - x0);
    let H = 0, j = 0, tone = -1;
    for (const g of plan.grains) {
      const u = (x - g.x) / g.w;
      if (u <= -1 || u >= 1) continue;
      H += g.amp * rc(u);
      // strata: each grain keeps the colour of its band, blended a little with the layer below (soft, not stripy)
      tone = tone < 0 ? g.band : tone * 0.55 + g.band * 0.45;
      const band = tone * 127.5, shade = 110 + ((g.id * 73) % 90);
      while (j < h && ((j + 0.5) / h) * hMax <= H) { out[(j * w + i) * 2] = band; out[(j * w + i) * 2 + 1] = shade; j++; }
    }
    for (; j < h; j++) { out[(j * w + i) * 2] = 0; out[(j * w + i) * 2 + 1] = 128; }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ checks
/** fingerprint(plan) -> short hex over the dig table, grain and seed tables and sampled ant poses */
export function fingerprint(plan) {
  let hsh = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; hsh ^= x & 0xffff; hsh = Math.imul(hsh, 16777619) >>> 0; hsh ^= x >>> 16; hsh = Math.imul(hsh, 16777619) >>> 0; };
  for (const c of plan.cells) { mix(c.ts < 99 ? c.ts : -1); mix(c.ant); }
  for (const g of plan.grains) { mix(g.tDrop); mix(g.x * 1000); }
  for (const s of plan.seeds) { mix(s.tPick); mix(s.tDrop); }
  for (const t of [0.5, 2.2, 4.4, 6.6, 8.8, 11, 13.2, 14.9]) for (let i = 0; i < plan.ants.length; i += 3) { const p = plan.antAt(i, t); mix(p.x * 1000); mix(p.y * 1000); }
  return (hsh >>> 0).toString(16).padStart(8, "0");
}

/** verify(plan, { beats }) -> report; throws on a broken promise of the storyboard */
export function verify(plan, o = {}) {
  const { cells, grains, seeds } = plan;
  const fail = (m) => { throw new Error(`ant-farm plan: ${m}`); };
  // conservation: the mound's area (integrated) equals the delivered grains' area at sampled times
  const X0 = -0.25, X1 = 0.25, n = 5000, dx = (X1 - X0) / n;
  const cons = [];
  for (const t of [1.5, 4, 6, 8, 10, 12, 15]) {
    let A = 0; for (let i = 0; i < n; i++) A += plan.moundAt(X0 + (i + 0.5) * dx, t) * dx;
    const want = plan.deliveredArea(t) * 1; // grain areas already carry the depth ratio
    if (want > 0 && Math.abs(A - want) / want > 0.005) fail(`mound area ${A} != grains ${want} at t=${t}`);
    cons.push(Math.round((A / (want || 1)) * 1000) / 1000);
  }
  // every grain picked = one dug cell; picked >= dropped at any t
  const dug = cells.filter((c) => c.te < 99).length;
  if (grains.length !== dug) fail(`grains ${grains.length} != dug cells ${dug}`);
  // shaft first, branches only from the release
  const rel = plan.cfg.pace.release;
  for (const c of cells) if (c.branch !== "shaft" && c.ts < rel - 1e-9) fail(`branch cell ${c.id} starts at ${c.ts} < ${rel}`);
  // the store is dug before the first seed arrives; seeds land in order
  if (!seeds.length) fail("no seeds carried");
  const firstDrop = Math.min(...seeds.map((sd) => sd.tDrop));
  if (firstDrop < plan.storeReady) fail("seed before the store is dug");
  // beat 5: no traffic off the road from the cutoff on
  const cut = o.quietFrom ?? 12;
  for (let t = cut; t < 15; t += plan.BIN) { const tr = plan.trafficAt(t + 1e-6); if (tr.off > 0) fail(`side traffic ${tr.off} at ${t}`); }
  return { conservation: cons, dug, grains: grains.length, seeds: seeds.length, firstSeed: firstDrop, tFind: plan.tFind, tRoad: plan.tRoad, path: plan.path.length };
}
