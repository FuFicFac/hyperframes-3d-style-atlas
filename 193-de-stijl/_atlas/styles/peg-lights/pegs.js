// styles/peg-lights/pegs.js — the peg-lights planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// An exact plan, not a simulation:
//   - BOARD: a hex grid of holes (offset rows; odd rows shifted half a pitch) in board-local metres, x right, y up,
//     z out of the board's front face (z = 0), origin at the centre of the hole field;
//   - PICTURE: an original pixel picture (a sailboat on the sea at sunset) as one peg colour per hole, computed from a few
//     shapes (sky bands with a hex dither, a setting sun with an orange rim, a broken sun-path on the water, a hull and
//     two sails) using only + * / sqrt and comparisons, so Node and Chrome agree bit for bit;
//   - ORDER: when each peg flies in, pushes through and lights. Slow pegs hop out of a tray one at a time, then the
//     sun's rim fills as a curve, then sea rows under it, then everything else in a wave spreading from the first peg
//     with an accelerating rate (rank r lands at t0 + T * sqrt(r));
//   - EVENTS for the sound (seat clicks, ticks, binned patter) derived from the same integer/table data.
// Every peg's pose is a closed-form function of t (`pegAt`). The picture never steps.
import { hash01, clamp, ease } from "../../kit/time.js";

export const BOARD = { cols: 48, rows: 31, pitch: 0.0125 };
export const ROW_H = (BOARD.pitch * Math.sqrt(3)) / 2;
export const FIELD = { w: (BOARD.cols - 0.5) * BOARD.pitch, h: (BOARD.rows - 1) * ROW_H };

/** colour names, in index order (the style maps them to hex in spec.pegColors) */
export const COLORS = ["white", "yellow", "orange", "red", "pink", "violet", "blue", "navy", "cyan", "green"];
const C = Object.fromEntries(COLORS.map((n, i) => [n, i]));

/** centre of hole (i, j) in board-local metres; j = 0 is the TOP row */
export function cellXY(i, j) {
  const off = (j & 1) * 0.5;
  return [(i + off - (BOARD.cols - 0.5) / 2) * BOARD.pitch, ((BOARD.rows - 1) / 2 - j) * ROW_H];
}

export const PICTURE = {
  horizon: -0.046,
  sun: { x: -0.132, dy: 0.012, r: 0.09, rim: 0.0135, core: 0.045 },
  sky: [[0.042, "pink"], [0.1, "violet"], [0.158, "blue"], [1, "navy"]], // [height above horizon, colour]: bands, dithered at edges
  dither: 0.012,
  stars: 0.07,
  clouds: [{ y: 0.066, x0: 0.03, x1: 0.2, c: "pink" }, { y: 0.122, x0: -0.25, x1: -0.1, c: "pink" }],
  path: { w0: 0.06, shrink: 0.32, fill: 0.72 },
  boat: { x: 0.15, hullTop: 0.0, hullH: 0.034, hullW: 0.074, hullWb: 0.05, mastH: 0.152, main: 0.088, jib: 0.064, jibH: 0.118 },
};

/** pictureColor(i, j, pic) -> colour index. The sailboat at sunset, original artwork, drawn from shapes. */
export function pictureColor(i, j, pic = PICTURE) {
  const [x, y] = cellXY(i, j);
  const P = BOARD.pitch, H = pic.horizon, B = pic.boat, S = pic.sun;
  const h = y - H;
  // boat (front-most)
  const y0 = H + B.hullTop;
  if (y <= y0 && y >= y0 - B.hullH) {
    const u = (y0 - y) / B.hullH;
    const half = B.hullW + (B.hullWb - B.hullW) * u;
    if (Math.abs(x - B.x) <= half) return C.red;
  }
  if (y > y0 && y <= y0 + B.mastH && Math.abs(x - B.x) <= P * 0.55) return y > y0 + B.mastH - ROW_H * 1.2 ? C.red : C.orange;
  if (y > y0 && y <= y0 + B.mastH * 0.94) {
    const u = (y - y0) / (B.mastH * 0.94);
    if (x > B.x + P * 0.55 && x <= B.x + P * 0.55 + B.main * (1 - u)) return C.white;
  }
  if (y > y0 && y <= y0 + B.jibH) {
    const u = (y - y0) / B.jibH;
    if (x < B.x - P * 0.55 && x >= B.x - P * 0.55 - B.jib * (1 - u)) return C.yellow;
  }
  if (y >= H) {
    // the setting sun
    const dx = x - S.x, dy = y - (H + S.dy), d = Math.sqrt(dx * dx + dy * dy);
    if (d <= S.r) return d > S.r - S.rim ? C.orange : d > S.core ? C.yellow : C.white;
    for (const c of pic.clouds) if (Math.abs(y - (H + c.y)) < ROW_H * 0.6 && x >= c.x0 && x <= c.x1) return C[c.c];
    // sky bands, dithered across each edge
    const r = hash01(i, j, 131);
    let band = pic.sky.length - 1;
    for (let k = 0; k < pic.sky.length; k++) {
      const lim = pic.sky[k][0];
      if (h < lim - pic.dither) { band = k; break; }
      if (h < lim + pic.dither) { band = r < (lim + pic.dither - h) / (2 * pic.dither) ? k : Math.min(k + 1, pic.sky.length - 1); break; }
    }
    const col = C[pic.sky[band][1]];
    if (col === C.navy && hash01(j, i, 7) < pic.stars) return C.white;
    return col;
  }
  // the sea: the sun's broken path, then alternating blue rows with a few glints
  const dpt = H - y;
  const w = pic.path.w0 * (1 - dpt / pic.path.shrink);
  if (w > 0 && Math.abs(x - S.x) <= w && hash01(i, j, 3) < pic.path.fill) return j & 1 ? C.orange : C.yellow;
  if (hash01(i, j, 11) < 0.06) return C.cyan;
  return j & 1 ? C.navy : C.blue;
}

/**
 * createPlan(cfg) -> plan
 * cfg: { tray: [x,y,z] (board-local start of the slow pegs), slow: [tSeat...] (first n pegs), firstIn, slowFly, push,
 *        rim: [t0, t1], rows: { t0, t1, n, pad }, fill: { t0, t1, jitter }, midFly, fillFly, zOut, extraEvents }
 */
export function createPlan(cfg) {
  const { cols, rows, pitch: P } = BOARD;
  const pic = cfg.picture ?? PICTURE;
  const cells = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [x, y] = cellXY(i, j);
    cells.push({ k: cells.length, i, j, x, y, color: pictureColor(i, j, pic), phase: -1, tIn: 0, tHit: 0, tSeat: 0, from: null });
  }
  const S = pic.sun, H = pic.horizon, sy = H + S.dy;
  // 1. the sun's rim: orange cells in the ring, ordered over the top from the left horizon (pseudo-angle dx/d, exact)
  const rim = cells.filter((c) => {
    if (c.y < H) return false;
    const dx = c.x - S.x, dy = c.y - sy, d = Math.sqrt(dx * dx + dy * dy);
    return d <= S.r && d > S.r - S.rim;
  }).map((c) => { const dx = c.x - S.x, dy = c.y - sy; return { c, a: dx / Math.sqrt(dx * dx + dy * dy) }; })
    .sort((p, q) => p.a - q.a || p.c.k - q.c.k).map((p) => p.c);
  const slowN = cfg.slow.length;
  const zOut = cfg.zOut ?? 0.014;
  rim.forEach((c, n) => {
    if (n < slowN) {
      c.phase = n === 0 ? 0 : 1;
      c.tSeat = cfg.slow[n];
      c.tHit = c.tSeat - cfg.push.slow;
      c.tIn = n === 0 ? cfg.firstIn : c.tHit - cfg.slowFly;
      c.from = "tray";
    } else {
      const u = (n - slowN) / Math.max(1, rim.length - slowN - 1);
      c.phase = 2;
      c.tSeat = cfg.rim[0] + (cfg.rim[1] - cfg.rim[0]) * Math.sqrt(u);
      c.tHit = c.tSeat - cfg.push.mid;
      c.tIn = c.tHit - cfg.midFly;
      c.from = "front";
    }
  });
  // 2. sea rows under the sun, row by row, left to right
  const R = cfg.rows;
  const seaRows = [...new Set(cells.filter((c) => c.y < H).map((c) => c.j))].sort((a, b) => a - b).slice(0, R.n);
  const rowCells = cells.filter((c) => c.phase < 0 && seaRows.includes(c.j) && c.x >= S.x - S.r - R.pad && c.x <= S.x + S.r + R.pad)
    .sort((p, q) => p.j - q.j || p.i - q.i);
  rowCells.forEach((c, n) => {
    const u = n / Math.max(1, rowCells.length - 1);
    c.phase = 3;
    c.tSeat = R.t0 + (R.t1 - R.t0) * Math.sqrt(u);
    c.tHit = c.tSeat - cfg.push.mid;
    c.tIn = c.tHit - cfg.midFly;
    c.from = "front";
  });
  // 3. everything else: a wave out from the first peg, jittered, accelerating
  const O = rim[0];
  const F = cfg.fill;
  const rest = cells.filter((c) => c.phase < 0).map((c) => {
    const dx = c.x - O.x, dy = c.y - O.y;
    return { c, key: Math.sqrt(dx * dx + dy * dy) + F.jitter * P * hash01(c.i, c.j, 99) };
  }).sort((p, q) => p.key - q.key || p.c.k - q.c.k).map((p) => p.c);
  rest.forEach((c, n) => {
    const u = n / Math.max(1, rest.length - 1);
    c.phase = 4;
    c.tSeat = F.t0 + (F.t1 - F.t0) * Math.sqrt(u);
    c.tHit = c.tSeat - cfg.push.fast;
    c.tIn = c.tHit - cfg.fillFly;
    c.from = "front";
  });
  // flight start offsets (board-local): tray pegs start at the tray; front pegs start out in front with a small seeded slant
  for (const c of cells) {
    if (c.from === "tray") c.start = [cfg.tray[0], cfg.tray[1], cfg.tray[2]];
    else {
      const k = c.phase === 4 ? cfg.fillReach : cfg.midReach;
      c.start = [c.x + k[0] * (hash01(c.i, c.j, 21) - 0.5), c.y + k[1] * (hash01(c.i, c.j, 22) - 0.35), k[2]];
    }
  }

  // ---------------------------------------------------------------- events (sound) from the same table
  const events = [];
  const first = rim[0];
  events.push({ kind: "lift", t: first.tIn, dur: first.tHit - first.tIn });
  rim.slice(0, slowN).forEach((c, n) => {
    if (n > 0) events.push({ kind: "fly", t: c.tIn, dur: c.tHit - c.tIn, n });
    events.push({ kind: "push", t: c.tHit, n });
    events.push({ kind: "light", t: c.tSeat, n, color: c.color, hero: n === 0, x: c.x });
  });
  for (const c of cells) if (c.phase === 2 || c.phase === 3) events.push({ kind: "tick", t: c.tSeat, n: c.k, color: c.color, phase: c.phase, x: c.x });
  const BIN = cfg.bin ?? 1 / 20;
  const bins = new Map();
  for (const c of cells) if (c.phase === 4) { const b = Math.floor(c.tSeat / BIN); bins.set(b, (bins.get(b) ?? 0) + 1); }
  [...bins.keys()].sort((a, b) => a - b).forEach((b) => events.push({ kind: "patter", t: b * BIN, n: bins.get(b) }));
  for (const e of cfg.extraEvents ?? []) events.push({ ...e });
  events.sort((a, b) => a.t - b.t || (a.n ?? 0) - (b.n ?? 0));

  const counts = { rim: rim.length, slow: slowN, rows: rowCells.length, fill: rest.length, all: cells.length };
  const lastSeat = Math.max(...cells.map((c) => c.tSeat));

  /** pegAt(c, t) -> { vis, p:[x,y,z] board-local, lit (0..1), flashAge (s since seated, or -1) } */
  function pegAt(c, t) {
    if (t < c.tIn) return { vis: 0, p: [c.x, c.y, zOut], lit: 0, age: -1 };
    if (t < c.tHit) {
      const u = (t - c.tIn) / (c.tHit - c.tIn);
      const e = c.from === "tray" ? ease.inOutSine(u) : ease.outCubic(u);
      const s = c.start;
      const p = [s[0] + (c.x - s[0]) * e, s[1] + (c.y - s[1]) * e, s[2] + (zOut - s[2]) * e];
      if (c.from === "tray") p[1] += cfg.hop * 4 * u * (1 - u);
      return { vis: 1, p, lit: 0, age: -1 };
    }
    const u = clamp((t - c.tHit) / (c.tSeat - c.tHit));
    const z = zOut * (1 - ease.outCubic(u));
    const lit = clamp((t - c.tSeat + 0.03) / 0.08);
    return { vis: 1, p: [c.x, c.y, z], lit, age: t >= c.tSeat ? t - c.tSeat : -1 };
  }
  /** litAt(c, t) -> 0..1 (cheap, for the board glow texture) */
  const litAt = (c, t) => clamp((t - c.tSeat + 0.03) / 0.08);
  const seatedCount = (t) => cells.reduce((n, c) => n + (t >= c.tSeat ? 1 : 0), 0);

  return { cells, rim, rowCells, rest, events, counts, lastSeat, zOut, focus: [first.x, first.y], pegAt, litAt, seatedCount, picture: pic };
}

/** fingerprint(plan) -> short hex over every peg's colour and times and every event (print in Node and the page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  for (const c of plan.cells) { mix(c.color); mix(c.tIn); mix(c.tHit); mix(c.tSeat); mix(c.start[0]); mix(c.start[2]); }
  for (const e of plan.events) { mix(e.t); mix(e.n ?? 0); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** asciiPicture() -> the picture as letters, one row per board row (a Node-side check of the artwork) */
export function asciiPicture(pic = PICTURE) {
  const L = "WYORPVBNCG";
  const out = [];
  for (let j = 0; j < BOARD.rows; j++) {
    let s = j & 1 ? " " : "";
    for (let i = 0; i < BOARD.cols; i++) s += L[pictureColor(i, j, pic)] + " ";
    out.push(s);
  }
  return out.join("\n");
}

/** layout(box) -> { plateW, plateH, boardY }: the board plate size and the world height of its centre (Node-safe; the
 *  style and the demo's camera/framing code use the same numbers). box = spec.box */
export function layout(box) {
  const plateW = FIELD.w + 2 * box.margin + BOARD.pitch, plateH = FIELD.h + 2 * box.margin + BOARD.pitch;
  return { plateW, plateH, boardY: box.base + box.border + plateH / 2 };
}
