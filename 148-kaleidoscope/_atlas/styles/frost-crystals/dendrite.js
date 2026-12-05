// styles/frost-crystals/dendrite.js — the frost planner. Plain functions: no THREE, no window, no DOM (Node-safe).
// Imported by style.js (the picture: baked arrival-time fields) AND by the demo's scene.config.js (the sound), so both
// read the same growth.
//
// Model (art-directed, precomputed once at load with a fixed step and a seeded RNG):
//  - Each fern starts at a seed point (optionally a small hexagonal nucleus first) and pushes six straight main arms at
//    60° to each other (rotated per fern).
//  - Every arm drops branch points at a spacing that widens with distance; at each one, two side arms sprout at ±60°.
//    Side arms branch again the same way (up to MAX_GEN). Sprouting is gated per fern/generation by a start time and a
//    base-to-tip wave, so the storyboard can hold "six bare arms" before "side arms".
//  - A side arm's length is capped at a fraction of its branch point's distance along the parent (a fern-leaf envelope).
//  - Tips claim cells of an occupancy grid; a tip that runs into ice from another arm stops (ferns meet and fill).
//  - Output: straight segments with birth times at both ends and half-widths. Arrival time inside a segment is linear.
//    bakeField() rasterises the segments into a texture of (arrival time T, signed edge distance D in mm, ridge h, gen).
//    The pane shader draws ice where T < t and D > 0, a milky film just outside, and melts it back with meltAt().
// Everything is integer/table driven where Node and Chrome must agree; fingerprint() is printed and compared in both.
import { rng } from "../../kit/time.js";

export const PANE = { w: 1.8, h: 1.04 };
export const MAX_GEN = 3;

const pwl = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return keys[keys.length - 1][1];
};

/** meltAt(x, y, M) -> the time the ice at pane point (x, y) melts (same formula in the pane shader) */
export function meltAt(x, y, M) {
  const dx = x - M.cx, dy = (y - M.cy) * M.squash;
  return M.t0 + Math.sqrt(dx * dx + dy * dy) / M.speed;
}

/**
 * createPlan(cfg) -> { segs, n, events, ferns, stats }
 * cfg: { seed, dt, tEnd, cell, segLen, ferns: [{ id, x, y, t0, rot, hero?, speed: [[t, v]...], nucleus?: { t0, r },
 *        branch: [g1Start, g2Start, g3Start], wave, spacing: [s0, grow], width: [w0..w3], side: [f1, f2, f3],
 *        genSpeed: [1, k1, k2, k3] }] }
 */
export function createPlan(cfg) {
  const { w: PW, h: PH } = PANE;
  const dt = cfg.dt, cell = cfg.cell, segLen = cfg.segLen;
  const GX = Math.ceil(PW / cell), GY = Math.ceil(PH / cell);
  const grid = new Int32Array(GX * GY); // owner tip id + 1
  const R = rng(cfg.seed);
  const cap = cfg.maxSegs ?? 400000;
  const S = { ax: new Float32Array(cap), ay: new Float32Array(cap), bx: new Float32Array(cap), by: new Float32Array(cap),
    ta: new Float32Array(cap), tb: new Float32Array(cap), w: new Float32Array(cap), gen: new Uint8Array(cap), fern: new Uint8Array(cap) };
  let n = 0;
  const tips = [];
  const active = []; // living tips, compacted every step
  const pending = []; // branch events waiting for their time
  const events = [];
  const deaths = []; // { t, kind: "meet" | "self" | "len" | "edge", fern }

  const cellOf = (x, y) => {
    const gx = Math.floor((x + PW / 2) / cell), gy = Math.floor((y + PH / 2) / cell);
    if (gx < 0 || gy < 0 || gx >= GX || gy >= GY) return -1;
    return gy * GX + gx;
  };
  const emit = (tp, x, y, t) => {
    if (n >= cap) return;
    S.ax[n] = tp.ex; S.ay[n] = tp.ey; S.bx[n] = x; S.by[n] = y; S.ta[n] = tp.et; S.tb[n] = t;
    S.w[n] = tp.w; S.gen[n] = tp.gen; S.fern[n] = tp.fern; n++;
    tp.ex = x; tp.ey = y; tp.et = t; tp.acc = 0;
  };
  const spawn = (f, fi, gen, x, y, ang, t, parent, maxLen, sBase) => {
    const id = tips.length;
    const tp = { id, fern: fi, gen, parent, gp: parent >= 0 ? tips[parent].parent : -1, x, y, dx: Math.cos(ang), dy: Math.sin(ang), ang,
      s: 0, maxLen, mul: 1, w: f.width[gen], ex: x, ey: y, et: t, acc: 0, alive: true, nextB: f.spacing[0] * (f.genSpacing ? f.genSpacing[gen] : 1) * 0.8, sBase };
    tips.push(tp); active.push(tp);
    return tp;
  };

  // nuclei: six short wide spokes that swell from nucleus.t0 to t0 (a tiny hexagonal plate)
  cfg.ferns.forEach((f, fi) => {
    if (f.nucleus) {
      for (let k = 0; k < 6; k++) {
        const a = f.rot + (k * Math.PI) / 3;
        if (n >= cap) break;
        S.ax[n] = f.x; S.ay[n] = f.y; S.bx[n] = f.x + Math.cos(a) * f.nucleus.r; S.by[n] = f.y + Math.sin(a) * f.nucleus.r;
        S.ta[n] = f.nucleus.t0; S.tb[n] = f.t0; S.w[n] = f.nucleus.r * 0.8; S.gen[n] = 0; S.fern[n] = fi; n++;
      }
      events.push({ kind: "nucleus", t: f.nucleus.t0, fern: fi, hero: !!f.hero });
    }
  });
  const started = cfg.ferns.map(() => false);
  const firstBranch = cfg.ferns.map(() => [false, false, false, false]);

  const steps = Math.round(cfg.tEnd / dt);
  for (let st = 0; st <= steps; st++) {
    const t = st * dt;
    // start ferns
    cfg.ferns.forEach((f, fi) => {
      if (!started[fi] && t >= f.t0) {
        started[fi] = true;
        for (let k = 0; k < 6; k++) {
          const a = f.rot + (k * Math.PI) / 3;
          const tp = spawn(f, fi, 0, f.x, f.y, a, t, -1, 9, 0);
          if (f.armMul) tp.mul = f.armMul[0] + (f.armMul[1] - f.armMul[0]) * R.next();
          const c = cellOf(f.x, f.y); if (c >= 0) grid[c] = tp.id + 1;
        }
        events.push({ kind: "seed", t, fern: fi, hero: !!f.hero });
      }
    });
    // due branch events
    for (let i = pending.length - 1; i >= 0; i--) {
      const b = pending[i];
      if (b.t > t) continue;
      pending.splice(i, 1);
      const f = cfg.ferns[b.fern];
      for (const sgn of [1, -1]) {
        const ang = b.ang + (sgn * Math.PI) / 3;
        const maxLen = f.side[b.gen - 1] * b.s * (0.85 + 0.3 * R.next());
        if (maxLen < (f.minSide ?? 0.0015)) continue;
        spawn(f, b.fern, b.gen, b.x, b.y, ang, t, b.parent, maxLen, b.s);
      }
      if (!firstBranch[b.fern][b.gen]) { firstBranch[b.fern][b.gen] = true; events.push({ kind: "branch", t, fern: b.fern, gen: b.gen, hero: !!f.hero }); }
    }
    // advance tips
    let live = 0;
    for (let i = 0; i < active.length; i++) {
      const tp = active[i];
      if (!tp.alive) continue;
      active[live++] = tp;
      const f = cfg.ferns[tp.fern];
      const v = pwl(f.speed, t) * f.genSpeed[tp.gen] * tp.mul;
      let ds = v * dt;
      if (tp.s + ds > tp.maxLen) ds = Math.max(0, tp.maxLen - tp.s);
      // sub-steps no longer than half a cell
      const sub = Math.max(1, Math.ceil(ds / (cell * 0.5)));
      let died = null;
      for (let k = 0; k < sub; k++) {
        const nx = tp.x + (tp.dx * ds) / sub, ny = tp.y + (tp.dy * ds) / sub;
        if (Math.abs(nx) > PW / 2 - 0.002 || Math.abs(ny) > PH / 2 - 0.002) { died = "edge"; break; }
        const c = cellOf(nx, ny);
        const o = grid[c] - 1;
        if (o >= 0 && o !== tp.id && o !== tp.parent && o !== tp.gp && tp.s > cell * 2) {
          const other = tips[o];
          if (!(other.parent === tp.id)) { died = other.fern !== tp.fern ? "meet" : "self"; break; }
        }
        if (o < 0) grid[c] = tp.id + 1;
        tp.x = nx; tp.y = ny; tp.s += ds / sub; tp.acc += ds / sub;
        // branch points passed
        while (tp.gen < MAX_GEN && tp.s >= tp.nextB) {
          const sB = tp.nextB;
          const gStart = f.branch[tp.gen];
          const absS = tp.sBase + sB; // distance from the fern centre, roughly (for the wave)
          const tAct = Math.max(t + (f.lag ?? 0.05), gStart + absS * f.wave);
          if (gStart < 1e8) pending.push({ t: tAct, fern: tp.fern, gen: tp.gen + 1, parent: tp.id, x: tp.x - tp.dx * (tp.s - sB), y: tp.y - tp.dy * (tp.s - sB), ang: tp.ang, s: sB });
          const sp = (f.spacing[0] + f.spacing[1] * absS) * (f.genSpacing ? f.genSpacing[tp.gen] : 1);
          tp.nextB += sp;
        }
      }
      if (tp.acc >= segLen * (f.segMul ?? 1) * (1 + 1.5 * tp.gen)) emit(tp, tp.x, tp.y, t + dt);
      if (died || tp.s >= tp.maxLen - 1e-9) {
        if (tp.acc > 1e-6 || tp.ex !== tp.x || tp.ey !== tp.y) emit(tp, tp.x, tp.y, t + dt);
        tp.alive = false;
        deaths.push({ t: t + dt, kind: died ?? "len", fern: tp.fern, gen: tp.gen });
        live--;
      }
    }
    active.length = live;
  }
  // flush living tips
  for (const tp of tips) if (tp.alive && tp.acc > 0) emit(tp, tp.x, tp.y, cfg.tEnd + dt);

  // growth bins for sound: integer counts of segment births per bin
  const bin = cfg.binDur ?? 0.1;
  const nb = Math.ceil((cfg.tEnd + 0.5) / bin);
  const births = new Int32Array(nb), meets = new Int32Array(nb);
  for (let i = 0; i < n; i++) { const b = Math.floor(S.ta[i] / bin); if (b >= 0 && b < nb) births[b]++; }
  for (const d of deaths) if (d.kind === "meet") { const b = Math.floor(d.t / bin); if (b >= 0 && b < nb) meets[b]++; }
  events.sort((a, b) => a.t - b.t || a.fern - b.fern);
  return { segs: S, n, events, ferns: cfg.ferns, bins: { dur: bin, births, meets }, stats: { tips: tips.length, segs: n, deaths: deaths.length, meets: deaths.filter((d) => d.kind === "meet").length } };
}

/**
 * bakeField(plan, region, W, H, { film }) -> Float32Array(W*H*4): per texel
 *   R = arrival time T (s; 99 = never), G = signed distance to the ice edge D (mm, + inside),
 *   B = ridge height h (1 on the spine .. 0 at the edge), A = generation of the arm.
 * region = { x0, y0, x1, y1 } in pane metres (y up; row 0 = y0).
 */
export function bakeField(plan, region, W, H, { film = 0.003 } = {}) {
  const { x0, y0, x1, y1 } = region;
  const px = (x1 - x0) / W, py = (y1 - y0) / H;
  const out = new Float32Array(W * H * 4);
  const filmMM = film * 1000;
  for (let i = 0; i < W * H; i++) { out[i * 4] = 99; out[i * 4 + 1] = -filmMM; }
  const S = plan.segs;
  for (let s = 0; s < plan.n; s++) {
    const ax = S.ax[s], ay = S.ay[s], bx = S.bx[s], by = S.by[s], w = S.w[s], ta = S.ta[s], tb = S.tb[s], g = S.gen[s];
    const m = w + film;
    let i0 = Math.floor((Math.min(ax, bx) - m - x0) / px), i1 = Math.ceil((Math.max(ax, bx) + m - x0) / px);
    let j0 = Math.floor((Math.min(ay, by) - m - y0) / py), j1 = Math.ceil((Math.max(ay, by) + m - y0) / py);
    if (i1 < 0 || j1 < 0 || i0 >= W || j0 >= H) continue;
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(W - 1, i1); j1 = Math.min(H - 1, j1);
    const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey, L = Math.sqrt(L2);
    const k = L > 1e-7 ? (tb - ta) / L : 0;
    for (let j = j0; j <= j1; j++) {
      const qy = y0 + (j + 0.5) * py;
      for (let i = i0; i <= i1; i++) {
        const qx = x0 + (i + 0.5) * px;
        let u = L2 > 1e-14 ? ((qx - ax) * ex + (qy - ay) * ey) / L2 : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const cx = qx - (ax + ex * u), cy = qy - (ay + ey * u);
        const d = Math.sqrt(cx * cx + cy * cy);
        if (d > m) continue;
        const D = (w - d) * 1000;
        const T = ta + u * (tb - ta) + d * k;
        const o = (j * W + i) * 4;
        const cur = out[o + 1];
        // union of capsules: D and the ridge take the max; T is the earliest arrival among the covering segments
        if (D > 0) {
          if (cur <= 0 || T < out[o]) { out[o] = T; out[o + 3] = g; }
          if (D > cur) out[o + 1] = D;
          const hh = 1 - d / w;
          if (hh > out[o + 2]) out[o + 2] = hh;
        } else if (cur <= 0 && D > cur) {
          out[o] = T; out[o + 1] = D; out[o + 3] = g;
        }
      }
    }
  }
  return out;
}

/** fingerprint(plan) -> short hex over every segment (rounded) and the event list (print it in Node and in the page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  const S = plan.segs;
  mix(plan.n);
  for (let i = 0; i < plan.n; i++) { mix(S.ax[i] * 1e5); mix(S.ay[i] * 1e5); mix(S.bx[i] * 1e5); mix(S.by[i] * 1e5); mix(S.ta[i] * 1e3); mix(S.tb[i] * 1e3); }
  for (const e of plan.events) { mix(e.t * 1e3); mix(e.fern); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** coverage(plan, t, grid) -> fraction of a coarse grid of pane points within reach of ice born by t (for checks) */
export function coverage(plan, t, nx = 90, ny = 52, reach = 0.012) {
  const { w: PW, h: PH } = PANE;
  const hit = new Uint8Array(nx * ny);
  const S = plan.segs;
  for (let s = 0; s < plan.n; s++) {
    if (S.ta[s] > t) continue;
    const gx = Math.round(((S.ax[s] + PW / 2) / PW) * (nx - 1)), gy = Math.round(((S.ay[s] + PH / 2) / PH) * (ny - 1));
    const r = Math.ceil((reach / PW) * nx);
    for (let j = gy - r; j <= gy + r; j++) for (let i = gx - r; i <= gx + r; i++) if (i >= 0 && j >= 0 && i < nx && j < ny) hit[j * nx + i] = 1;
  }
  let c = 0; for (const v of hit) c += v;
  return c / hit.length;
}
