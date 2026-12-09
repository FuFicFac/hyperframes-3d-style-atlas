// styles/slide-puzzle/puzzle-plan.js — the slide-puzzle planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound), so both read ONE move table.
//
// Board: 4 x 4 cells, cell = row * 4 + col, row 0 = the TOP row of the picture, col 0 = the left. board[cell] = tile id
// (1..15) or 0 for the gap. Solved = tiles 1..15 in reading order, gap bottom-right (cell 15).
//
// 1. scrambleWalk(seed, phases): a seeded random walk of LEGAL gap moves from the solved board (no immediate undo).
//    Each phase limits how high the gap may go (minRow), so the scramble disturbs the bottom rows first and the top row
//    last; played backwards that is the order a person solves in.
// 2. solveStaged(board): a real search. Three IDA* runs with an admissible Manhattan-distance heuristic:
//    (a) bring tiles 1-4 home (gap anywhere), (b) tiles 5-8 home without the gap entering row 0, (c) the rest home with
//    the gap kept in rows 2-3. Each stage is optimal for its sub-goal, so rows lock in from the top and stay locked.
// 3. createPlan(cfg): the exact move list (every move slides a tile into the gap: asserted), grouped and timed. Single
//    moves get their own slots; in the "runs" window consecutive moves in the same direction merge into one push of two
//    or three tiles (several legal moves played overlapped: the tiles share one displacement curve, so they never touch);
//    the last move gets its own slot ending exactly at cfg.timing.last.t1. Then closed-form queries for any t:
//    tile poses, the gap's position, amber outlines, the gap trail, row-lock glints, the final light sweep and the events
//    that become the SCORE.
import { rng, clamp } from "../../kit/time.js";

export const N = 4;
export const CELLS = 16;
export const SOLVED = Object.freeze(Array.from({ length: CELLS }, (_, i) => (i + 1) % CELLS));
export const cellRow = (c) => c >> 2;
export const cellCol = (c) => c & 3;
/** neighbours(c) -> adjacent cells in a fixed order (up, down, left, right): the search order is deterministic. */
export function neighbours(c) {
  const r = c >> 2, k = c & 3, out = [];
  if (r > 0) out.push(c - 4);
  if (r < N - 1) out.push(c + 4);
  if (k > 0) out.push(c - 1);
  if (k < N - 1) out.push(c + 1);
  return out;
}
export const isSolved = (b) => b.every((v, i) => v === SOLVED[i]);
/** rowsComplete(b, r): rows 0..r all hold their own tiles. */
export function rowsComplete(b, r) {
  for (let c = 0; c < (r + 1) * N; c++) if (b[c] !== SOLVED[c]) return false;
  return true;
}
/** displaced(b) -> how many tiles are not on their home cell. */
export const displaced = (b) => b.reduce((n, v, i) => n + (v !== 0 && v !== SOLVED[i] ? 1 : 0), 0);

// ------------------------------------------------------------------------------------------------ scramble
/** scrambleWalk(seed, phases=[{ n, minRow }]) -> { board, path }: legal gap moves from SOLVED, never an immediate undo. */
export function scrambleWalk(seed, phases) {
  const R = rng(seed);
  const b = SOLVED.slice();
  let gap = CELLS - 1, prev = -1;
  const path = [gap];
  for (const ph of phases) {
    for (let i = 0; i < ph.n; i++) {
      const opts = neighbours(gap).filter((c) => c !== prev && cellRow(c) >= ph.minRow);
      const nxt = opts[Math.floor(R.next() * opts.length)];
      b[gap] = b[nxt]; b[nxt] = 0;
      prev = gap; gap = nxt;
      path.push(gap);
    }
  }
  return { board: b, path };
}

// ------------------------------------------------------------------------------------------------ search
const manhattan = (tiles) => (b) => {
  let h = 0;
  for (let c = 0; c < CELLS; c++) {
    const v = b[c];
    if (v === 0 || !tiles.has(v)) continue;
    const home = v - 1;
    h += Math.abs((home >> 2) - (c >> 2)) + Math.abs((home & 3) - (c & 3));
  }
  return h;
};
/**
 * idaStar(board, { tiles, minRow, maxDepth }) -> [gap cell after each move]
 * Goal: every tile in `tiles` on its home cell. The gap may never enter a row above minRow. h = Manhattan distance of
 * those tiles (admissible: each move shifts one tile by one cell), so the first solution found is a shortest one.
 */
export function idaStar(board, { tiles, minRow = 0, maxDepth = 60 }) {
  const T = new Set(tiles), h = manhattan(T);
  const b = board.slice();
  let gap = b.indexOf(0);
  if (cellRow(gap) < minRow) throw new Error(`puzzle-plan: gap starts above minRow ${minRow}`);
  const path = [];
  let bound = h(b), nodes = 0;
  const dfs = (g, prev) => {
    nodes++;
    const f = g + h(b);
    if (f > bound) return f;
    if (f === g) return -1; // h = 0: goal reached
    let min = Infinity;
    for (const c of neighbours(gap)) {
      if (c === prev || cellRow(c) < minRow) continue;
      const from = gap;
      b[from] = b[c]; b[c] = 0; gap = c; path.push(c);
      const r = dfs(g + 1, from);
      if (r === -1) return -1;
      if (r < min) min = r;
      path.pop(); b[c] = b[from]; b[from] = 0; gap = from;
    }
    return min;
  };
  for (;;) {
    const r = dfs(0, -1);
    if (r === -1) return { path: path.slice(), nodes };
    if (r === Infinity || r > maxDepth) throw new Error("puzzle-plan: no solution within maxDepth");
    bound = r;
  }
}
/** solveStaged(board) -> { path, stages: [n1, n2, n3], nodes } (path = gap cell after each move). */
export function solveStaged(board) {
  const b = board.slice();
  const path = [], stages = [];
  let nodes = 0;
  const stage = (tiles, minRow) => {
    const r = idaStar(b, { tiles, minRow });
    nodes += r.nodes;
    let gap = b.indexOf(0);
    for (const c of r.path) { b[gap] = b[c]; b[c] = 0; gap = c; }
    path.push(...r.path);
    stages.push(r.path.length);
  };
  stage([1, 2, 3, 4], 0);
  stage([5, 6, 7, 8], 1);
  stage([9, 10, 11, 12, 13, 14, 15], 2);
  if (!isSolved(b)) throw new Error("puzzle-plan: staged solve did not end solved");
  return { path, stages, nodes };
}

// ------------------------------------------------------------------------------------------------ slide easing
/**
 * slideEase(u): 0 -> 1 with zero speed at the start and a firm (non-zero) speed at the end — the tile is pushed, glides,
 * and stops dead against its neighbour or the tray wall (the click). (1 - cos(k pi u)) / (1 - cos(k pi)), k = 0.72.
 */
const SLIDE_K = 0.72;
const SLIDE_NORM = 1 - Math.cos(SLIDE_K * Math.PI);
export const slideEase = (u) => {
  const x = clamp(u);
  return (1 - Math.cos(SLIDE_K * Math.PI * x)) / SLIDE_NORM;
};
/** liftOf(u): the leading-edge lift (0..1), peaks a little after half way, exactly 0 at both ends. */
export const liftOf = (u) => {
  const x = clamp(u);
  return Math.sin(Math.PI * x) ** 1.5 * (x < 1 ? 1 : 0);
};

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 *   cfg.seed, cfg.phases            the scramble (scrambleWalk)
 *   cfg.timing.singles = [{ t0, dur, beat, outline: null|"neighbours"|"mover", lead, trail }]  one move each, in order
 *   cfg.timing.runs = { t0, t1, beat, maxRun = 3, accel = 1.25, fill = .86, maxDur = .32 }  the rest except the last
 *   cfg.timing.last = { t0, t1, beat }                                                    the final move, alone
 *   cfg.trail = { fadeIn, off, fadeOut }   the gap trail's opacity window (shown for the moves with `trail: true`)
 *   cfg.glint = { dur, stagger }          row-lock glint; cfg.sweep = { t0, t1 } final light sweep (0..1 progress)
 */
export function createPlan(cfg) {
  const sc = scrambleWalk(cfg.seed, cfg.phases);
  const start = sc.board;
  const solve = solveStaged(start);
  const M = solve.path.length;

  // ---- the move table (each one a legal slide into the gap: asserted)
  const moves = [];
  const states = [start.slice()];
  {
    const b = start.slice();
    let gap = b.indexOf(0);
    solve.path.forEach((c, i) => {
      if (!neighbours(gap).includes(c)) throw new Error(`puzzle-plan: move ${i} is not a slide into the gap`);
      const tile = b[c];
      if (tile === 0) throw new Error(`puzzle-plan: move ${i} moves the gap`);
      moves.push({ i, tile, from: c, to: gap, gapFrom: gap, gapTo: c, dir: c - gap });
      b[gap] = tile; b[c] = 0; gap = c;
      states.push(b.slice());
    });
    if (!isSolved(b)) throw new Error("puzzle-plan: the move list does not end solved");
  }
  // rows lock: the first state after which rows 0..r stay complete for good
  const lockState = [0, 1].map((r) => {
    let s = M;
    while (s > 0 && rowsComplete(states[s - 1], r)) s--;
    if (!rowsComplete(states[M], r)) throw new Error("puzzle-plan: final state incomplete");
    return s;
  });

  // ---- groups and times
  const T = cfg.timing;
  const nS = T.singles.length;
  if (M < nS + 2) throw new Error(`puzzle-plan: only ${M} moves for ${nS} singles`);
  const groups = [];
  T.singles.forEach((s, k) => groups.push({ moves: [k], t0: s.t0, t1: s.t0 + s.dur, beat: s.beat, outline: s.outline ?? null, lead: s.lead ?? 0, trail: !!s.trail, kind: "single" }));
  {
    const R = T.runs, maxRun = R.maxRun ?? 3;
    const runs = [];
    for (let i = nS; i < M - 1; ) {
      const run = [i];
      while (run.length < maxRun && i + run.length < M - 1 && moves[i + run.length].dir === moves[i].dir) run.push(i + run.length);
      runs.push(run);
      i += run.length;
    }
    const G = runs.length, accel = R.accel ?? 1.25;
    // eased start times: spacing shrinks across the window (the solve speeds up)
    const at = (g) => R.t0 + (R.t1 - R.t0) * (1 - (1 - g / G) ** accel);
    runs.forEach((run, g) => {
      const s0 = at(g), s1 = at(g + 1);
      const dur = Math.min(R.maxDur ?? 0.32, (s1 - s0) * (R.fill ?? 0.86));
      groups.push({ moves: run, t0: s0, t1: s0 + dur, beat: R.beat, outline: null, lead: 0, trail: false, kind: run.length > 1 ? "push" : "single", g });
    });
  }
  groups.push({ moves: [M - 1], t0: T.last.t0, t1: T.last.t1, beat: T.last.beat, outline: T.last.outline ?? null, lead: T.last.lead ?? 0, trail: false, kind: "last" });
  groups.forEach((gr, gi) => {
    gr.gi = gi;
    for (const mi of gr.moves) { moves[mi].group = gi; moves[mi].t0 = gr.t0; moves[mi].t1 = gr.t1; moves[mi].n = gr.moves.length; }
    // a push: every tile moves in the same direction into the cell its predecessor vacates (legal moves, overlapped)
    for (let k = 1; k < gr.moves.length; k++) {
      const a = moves[gr.moves[k - 1]], b = moves[gr.moves[k]];
      if (b.dir !== a.dir || b.to !== a.from) throw new Error(`puzzle-plan: group ${gi} is not one straight push`);
    }
  });
  for (let k = 1; k < groups.length; k++) {
    if (groups[k].t0 < groups[k - 1].t1 - 1e-9) throw new Error(`puzzle-plan: group ${k} starts before group ${k - 1} ends`);
  }

  // ---- per-tile move windows
  const tileMoves = Array.from({ length: CELLS }, () => []);
  for (const m of moves) tileMoves[m.tile].push(m);
  const startCell = new Array(CELLS).fill(-1);
  start.forEach((v, c) => { if (v) startCell[v] = c; });
  const finalCell = new Array(CELLS).fill(-1);
  states[M].forEach((v, c) => { if (v) finalCell[v] = c; });

  /** tileAt(tile, t) -> { r, c (fractional), lift (0..1), dr, dc (unit move direction or 0), moving } */
  function tileAt(tile, t) {
    const list = tileMoves[tile];
    let cell = startCell[tile];
    for (const m of list) {
      if (t < m.t0) break;
      if (t < m.t1) {
        const u = (t - m.t0) / (m.t1 - m.t0), e = slideEase(u);
        const r0 = m.from >> 2, c0 = m.from & 3, r1 = m.to >> 2, c1 = m.to & 3;
        return { r: r0 + (r1 - r0) * e, c: c0 + (c1 - c0) * e, lift: liftOf(u), dr: r1 - r0, dc: c1 - c0, moving: true, u, n: m.n };
      }
      cell = m.to;
    }
    return { r: cell >> 2, c: cell & 3, lift: 0, dr: 0, dc: 0, moving: false, u: 0, n: 0 };
  }
  /** gapAt(t) -> { r, c } continuous gap centre (cell units): it travels opposite the tile(s) it swaps with. */
  function gapAt(t) {
    let cell = start.indexOf(0);
    for (const gr of groups) {
      const first = moves[gr.moves[0]], last = moves[gr.moves[gr.moves.length - 1]];
      if (t < gr.t0) break;
      if (t < gr.t1) {
        const e = slideEase((t - gr.t0) / (gr.t1 - gr.t0));
        const a = first.gapFrom, b = last.gapTo;
        return { r: (a >> 2) + ((b >> 2) - (a >> 2)) * e, c: (a & 3) + ((b & 3) - (a & 3)) * e, cell: a };
      }
      cell = last.gapTo;
    }
    return { r: cell >> 2, c: cell & 3, cell };
  }
  /** stateAt(t) -> board after every group that has ENDED by t */
  function stateAt(t) {
    let s = 0;
    for (const gr of groups) { if (t >= gr.t1) s = gr.moves[gr.moves.length - 1] + 1; else break; }
    return states[s];
  }

  // ---- amber outlines (levels per tile id)
  const OUT_IN = 0.16, OUT_OUT = 0.22;
  const outlines = []; // { tile, on, off }
  for (const gr of groups) {
    if (!gr.outline) continue;
    const m = moves[gr.moves[0]];
    const before = states[m.i];
    const on = gr.t0 - gr.lead;
    if (gr.outline === "neighbours") {
      for (const c of neighbours(m.gapFrom)) {
        const tile = before[c];
        outlines.push({ tile, on, off: tile === m.tile ? gr.t1 + 0.12 : gr.t0 + 0.02 });
      }
    } else outlines.push({ tile: m.tile, on, off: gr.t1 + 0.08 });
  }
  const outlineLevel = (tile, t) => {
    let v = 0;
    for (const o of outlines) {
      if (o.tile !== tile || t < o.on || t > o.off + OUT_OUT) continue;
      const a = clamp((t - o.on) / OUT_IN) * (1 - clamp((t - o.off) / OUT_OUT));
      if (a > v) v = a;
    }
    return v;
  };

  // ---- the gap trail (moves flagged `trail`): polyline of gap cells + revealed length
  const trailGroups = groups.filter((g) => g.trail);
  const trailCells = trailGroups.length ? [moves[trailGroups[0].moves[0]].gapFrom, ...trailGroups.map((g) => moves[g.moves[g.moves.length - 1]].gapTo)] : [];
  const TR = cfg.trail ?? { fadeIn: 0.3, off: 1e9, fadeOut: 0.4 };
  const trailT0 = trailGroups.length ? trailGroups[0].t0 : Infinity;
  /** trailAt(t) -> { s (cells revealed along the polyline), alpha } */
  function trailAt(t) {
    if (!trailGroups.length || t < trailT0 - TR.fadeIn) return { s: 0, alpha: 0 };
    let s = 0;
    for (const g of trailGroups) {
      if (t < g.t0) break;
      s += t < g.t1 ? slideEase((t - g.t0) / (g.t1 - g.t0)) : 1;
    }
    const alpha = clamp((t - (trailT0 - TR.fadeIn)) / TR.fadeIn) * (1 - clamp((t - TR.off) / TR.fadeOut));
    return { s, alpha };
  }

  // ---- row-lock glints and the final sweep
  const lastEnd = groups[groups.length - 1].t1;
  const lockTimes = lockState.map((s) => (s === 0 ? 0 : moves[s - 1].t1));
  const GL = cfg.glint ?? { dur: 0.55, stagger: 0.07 };
  /** glintAt(tile, t) -> 0..1 (a warm flash running along a row the moment it locks for good) */
  const glintAt = (tile, t) => {
    const home = tile - 1, r = home >> 2, c = home & 3;
    if (r > 1) return 0;
    const t0 = lockTimes[r] + c * GL.stagger;
    if (t < t0 || t > t0 + GL.dur) return 0;
    const u = (t - t0) / GL.dur;
    return Math.sin(Math.PI * u) ** 2;
  };
  const SW = cfg.sweep ?? { t0: lastEnd + 0.3, t1: lastEnd + 1.6 };
  /** sweepAt(t) -> progress (-1 before .. 0..1 .. 2 after); the light band's position along the tray diagonal */
  const sweepAt = (t) => (t < SW.t0 ? -1 : t > SW.t1 ? 2 : (t - SW.t0) / (SW.t1 - SW.t0));

  // ---- events (-> SCORE)
  const events = [];
  for (const gr of groups) {
    const lead = moves[gr.moves[gr.moves.length - 1]]; // the tile that meets the neighbour / wall
    const col = lead.to & 3;
    events.push({ kind: "slide", t: gr.t0, dur: gr.t1 - gr.t0, n: gr.moves.length, col, beat: gr.beat, g: gr.g ?? -1, groupKind: gr.kind });
    events.push({ kind: "click", t: gr.t1, n: gr.moves.length, col, beat: gr.beat, g: gr.g ?? -1, groupKind: gr.kind });
    if (gr.outline) events.push({ kind: "outline", t: gr.t0 - gr.lead, beat: gr.beat });
  }
  lockTimes.forEach((t, r) => events.push({ kind: "lock", t, row: r }));
  events.push({ kind: "solved", t: lastEnd });
  events.push({ kind: "sweep", t: SW.t0, dur: SW.t1 - SW.t0 });
  events.sort((a, b) => a.t - b.t);

  return {
    start, states, moves, groups, M, stages: solve.stages, nodes: solve.nodes, scramblePath: sc.path,
    lockState, lockTimes, solvedAt: lastEnd, trailCells, startCell, finalCell,
    tileAt, gapAt, stateAt, outlineLevel, trailAt, glintAt, sweepAt, events,
  };
}

/** fingerprint(plan, duration) -> short hex of the move table, times and sampled tile/gap positions (Node vs page). */
export function fingerprint(plan, duration = 15) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = String(Math.round(v * 1e5)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  plan.start.forEach(mix);
  for (const m of plan.moves) { mix(m.tile); mix(m.from); mix(m.t0); mix(m.t1); }
  for (let t = 0; t <= duration + 1e-9; t += 0.1) {
    for (let k = 1; k < CELLS; k++) { const p = plan.tileAt(k, t); mix(p.r); mix(p.c); }
    const g = plan.gapAt(t); mix(g.r); mix(g.c);
  }
  return h.toString(16).padStart(8, "0");
}
