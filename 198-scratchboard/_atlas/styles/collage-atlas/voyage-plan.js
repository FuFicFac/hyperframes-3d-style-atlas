// styles/collage-atlas/voyage-plan.js — the planner for "Collage atlas" (an engraved antique paper world map with
// cut-out collage pieces). Node-safe: no THREE, no window, no DOM. Imports only kit/time.js and the style's own copy of
// world-outline.js. scene.config.js imports it for the camera, the framing gates and the SCORE; style.js imports it for
// the picture, so sound and picture read the same tables.
//
// Map space ("units"): one unit = one degree of latitude on the sheet. x = (lonU - L) * k runs 0..W from the left neatline
// to the right one (an equirectangular projection with standard parallels, k = cos(phi0)); y = latitude, bot..top.
// The sheet is cut at longitude L (the seam), so a voyage round the world leaves the left edge and comes back in at the
// right edge: route points keep an UNWRAPPED x (it may run below 0) and are wrapped only for drawing.
//
//   makeProjection(o)          -> proj (lon/lat <-> map, wrap, world mapping)
//   buildRoute(wps, proj, o)   -> route: smoothed waypoint path, arc-length table, seam-split drawing pieces, at(s)
//   monotoneCurve(keys)        -> f(t): monotone cubic through [[t, v], ...] (Fritsch-Carlson), flat outside the keys
//   fleetPlan(route, o)        -> integer ship-count table + per-ship arc-length state at any t
//   squaresPlan(groups, o)     -> the cut-out "ransom note" squares table {ch, face, paper, angle, offset, land, ...}
//   scribbleStrokes(defs, o)   -> wobbly felt-pen polylines with reveal times
//   bakeCoastField(proj, o)    -> RGBA float grid: signed distance to the coast (+ at sea), hatch angle, two region masks
//   landAt(lon, lat)           -> point-in-land test on the outline (route validation)
//   fingerprint(obj)           -> short hash for Node/Chrome agreement checks
import { rng, clamp, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";
import { LAND, WATER } from "./world-outline.js";

// ------------------------------------------------------------------------------------------------ projection
/** makeProjection({ L, k, top, bot }) -> proj */
export function makeProjection({ L = -300, k = 0.75, top = 84, bot = -72 } = {}) {
  const W = 360 * k, H = top - bot, yc = (top + bot) / 2;
  const wrapX = (x) => ((x % W) + W) % W;
  return {
    L, k, top, bot, W, H, yc,
    /** unwrapped map x of an unwrapped longitude */
    x: (lonU) => (lonU - L) * k,
    /** longitude (unwrapped, L..L+360 for 0..W) of a map x */
    lon: (x) => x / k + L,
    wrapX,
    /** wrap a true longitude into [L, L + 360) */
    wrapLon: (lon) => (((lon - L) % 360) + 360) % 360 + L,
    /** map [x, y] of a true [lon, lat] (wrapped onto the sheet) */
    toMap: (lon, lat) => [wrapX((lon - L) * k), lat],
    /** world X/Z of a map point (sheet centred on the origin, north = -Z) */
    toWorld: (x, y) => [x - W / 2, -(y - yc)],
    fromWorld: (X, Z) => [X + W / 2, -Z + yc],
  };
}

// ------------------------------------------------------------------------------------------------ geometry helpers
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
/** even-odd point in polygon ([[x, y], ...]) */
export function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/**
 * smoothOutline({ rounds = 2, maxSeg = 1, wobble = .07, seed = 7 }) -> { land: [{ name, pts }], water: [...] }
 *   What the engraving DRAWS from world-outline.js (the file itself stays unchanged): two rounds of corner cutting
 *   (Chaikin), long edges subdivided, then a little hand-engraved wobble along the normal (smooth value noise of the
 *   position). Vertices shared by two polygons (Suez, Panama), and points on lon +-180 or the pole, never move, and the
 *   points between two fixed vertices stay fixed, so neighbours still meet exactly. Cached; pure and deterministic.
 */
let SMOOTH = null;
export function smoothOutline({ rounds = 2, maxSeg = 1.0, wobble = 0.07, seed = 7 } = {}) {
  const key = JSON.stringify([rounds, maxSeg, wobble, seed]);
  if (SMOOTH && SMOOTH.key === key) return SMOOTH.out;
  const count = new Map();
  for (const p of [...LAND, ...WATER]) for (const q of p.pts) { const k = q[0] + "," + q[1]; count.set(k, (count.get(k) ?? 0) + 1); }
  const isFixed = (q) => (count.get(q[0] + "," + q[1]) ?? 0) > 1 || Math.abs(q[0]) >= 179.99 || q[1] <= -89.99;
  const ring = (pts) => {
    let Pp = pts.map((q) => ({ x: q[0], y: q[1], f: isFixed(q) }));
    for (let r = 0; r < rounds; r++) {
      const out = [], n = Pp.length;
      for (let i = 0; i < n; i++) {
        const a = Pp[(i - 1 + n) % n], p = Pp[i], b = Pp[(i + 1) % n];
        if (p.f) { out.push(p); continue; }
        out.push({ x: p.x + 0.25 * (a.x - p.x), y: p.y + 0.25 * (a.y - p.y), f: false });
        out.push({ x: p.x + 0.25 * (b.x - p.x), y: p.y + 0.25 * (b.y - p.y), f: false });
      }
      Pp = out;
    }
    const D = [];
    for (let i = 0; i < Pp.length; i++) {
      const p = Pp[i], q = Pp[(i + 1) % Pp.length];
      D.push(p);
      const m = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / maxSeg);
      for (let k = 1; k < m; k++) D.push({ x: p.x + ((q.x - p.x) * k) / m, y: p.y + ((q.y - p.y) * k) / m, f: p.f && q.f });
    }
    return D.map((p, i) => {
      if (p.f || wobble === 0) return [p.x, p.y];
      const a = D[(i - 1 + D.length) % D.length], b = D[(i + 1) % D.length];
      const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      const w = wobble * (2 * valueNoise2(p.x / 1.4 + 300, p.y / 1.4 + 300, seed, 4096) - 1);
      return [p.x - (ty / l) * w, p.y + (tx / l) * w];
    });
  };
  const out = { land: LAND.map((p) => ({ name: p.name, pts: ring(p.pts) })), water: WATER.map((p) => ({ name: p.name, pts: ring(p.pts) })) };
  SMOOTH = { key, out };
  return out;
}

/** landAt(lon, lat, outline = smoothOutline()) -> true when the point is on (drawn) land; inland seas count as water */
export function landAt(lon, lat, ol = smoothOutline()) {
  const l = wrap180(lon);
  if (ol.water.some((w) => inPoly(w.pts, l, lat))) return false;
  return ol.land.some((p) => inPoly(p.pts, l, lat));
}

/** centripetal Catmull-Rom through pts ([[x, y], ...]); returns a dense polyline and the dense index of each input point */
function catmullRom(pts, step) {
  const P = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [], idx = [];
  const tj = (ti, a, b) => ti + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) + 1e-9;
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    idx.push(out.length);
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n;
      const A1 = lerp2(p0, p1, (t1 - t) / (t1 - t0), (t - t0) / (t1 - t0));
      const A2 = lerp2(p1, p2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1));
      const A3 = lerp2(p2, p3, (t3 - t) / (t3 - t2), (t - t2) / (t3 - t2));
      const B1 = lerp2(A1, A2, (t2 - t) / (t2 - t0), (t - t0) / (t2 - t0));
      const B2 = lerp2(A2, A3, (t3 - t) / (t3 - t1), (t - t1) / (t3 - t1));
      out.push(lerp2(B1, B2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1)));
    }
  }
  idx.push(out.length);
  out.push(pts[pts.length - 1].slice());
  return { pts: out, idx };
}
const lerp2 = (a, b, wa, wb) => [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb];

// ------------------------------------------------------------------------------------------------ the route
/**
 * buildRoute(waypoints, proj, { step = .25 }) -> route
 *   waypoints: [{ lat, lon, id? }] in sailing order (true longitudes; the route is unwrapped so it can go round the world).
 *   route = { pts: [[xU, y]], cum, length, station: { id: s }, at(s) -> { x, y, xw, tx, ty }, pieces: [[{ x, y, s }]],
 *             lonU: unwrapped waypoint longitudes }
 */
export function buildRoute(waypoints, proj, { step = 0.25 } = {}) {
  const lonU = [proj.wrapLon(waypoints[0].lon)];
  for (let i = 1; i < waypoints.length; i++) lonU.push(lonU[i - 1] + wrap180(waypoints[i].lon - waypoints[i - 1].lon));
  const ctrl = waypoints.map((w, i) => [proj.x(lonU[i]), w.lat]);
  const { pts, idx } = catmullRom(ctrl, step);
  const cum = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const length = cum[pts.length - 1];
  const station = {};
  waypoints.forEach((w, i) => { if (w.id) station[w.id] = cum[idx[i]]; });
  function seg(s) {
    if (s <= 0) return 0;
    if (s >= length) return pts.length - 2;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    return lo;
  }
  function at(s) {
    const i = seg(s), a = pts[i], b = pts[i + 1];
    const L = cum[i + 1] - cum[i] || 1e-9, u = clamp((s - cum[i]) / L, 0, 1);
    const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
    return { x, y, xw: proj.wrapX(x), tx: (b[0] - a[0]) / L, ty: (b[1] - a[1]) / L };
  }
  /** average direction over [s - r, s + r] (smooth heading for the ships) */
  function heading(s, r = 3) {
    const a = at(Math.max(0, s - r)), b = at(Math.min(length, s + r));
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }
  // drawing pieces: split where the wrapped x jumps across the seam; insert the exact crossing on both edges
  const pieces = [];
  let cur = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], w = proj.wrapX(p[0]);
    if (i > 0) {
      const q = pts[i - 1], kq = Math.floor(q[0] / proj.W), kp = Math.floor(p[0] / proj.W);
      if (kq !== kp) {
        const edge = Math.max(kq, kp) * proj.W, u = (edge - q[0]) / (p[0] - q[0]);
        const y = q[1] + (p[1] - q[1]) * u, s = cum[i - 1] + (cum[i] - cum[i - 1]) * u;
        const goingLeft = p[0] < q[0];
        cur.push({ x: goingLeft ? 0 : proj.W, y, s });
        pieces.push(cur);
        cur = [{ x: goingLeft ? proj.W : 0, y, s }];
      }
    }
    cur.push({ x: w, y: p[1], s: cum[i] });
  }
  pieces.push(cur);
  return { pts, cum, length, station, at, heading, pieces, lonU, ctrl };
}

/** checkRouteInWater(route, proj, { every = .5 }) -> [{ s, lon, lat }] points of the smoothed route that sit on land */
export function checkRouteInWater(route, proj, { every = 0.5, skip = [] } = {}) {
  const bad = [];
  for (let s = 0; s <= route.length; s += every) {
    const p = route.at(s);
    if (skip.some(([a, b]) => s >= a && s <= b)) continue;
    const lon = proj.lon(p.x), lat = p.y;
    if (landAt(lon, lat)) bad.push({ s: +s.toFixed(2), lon: +wrap180(lon).toFixed(2), lat: +lat.toFixed(2) });
  }
  return bad;
}

// ------------------------------------------------------------------------------------------------ schedules
/** monotoneCurve([[t, v], ...]) -> f(t): Fritsch-Carlson monotone cubic; holds the end values outside the keys */
export function monotoneCurve(keys) {
  const n = keys.length, X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = 0; m[n - 1] = 0; // ease in at the first key and out at the last
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const r = a * a + b * b;
    if (r > 9) { const tau = 3 / Math.sqrt(r); m[i] = tau * a * d[i]; m[i + 1] = tau * b * d[i]; }
  }
  return (t) => {
    if (t <= X[0]) return Y[0];
    if (t >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (i < n - 2 && t > X[i + 1]) i++;
    const h = X[i + 1] - X[i], u = (t - X[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

/** time when a monotone non-decreasing f(t) first reaches v on [t0, t1] (bisection, 50 steps) */
export function solveTime(f, v, t0, t1) {
  if (f(t0) >= v) return t0;
  if (f(t1) < v) return Infinity;
  let a = t0, b = t1;
  for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (f(m) >= v) b = m; else a = m; }
  return b;
}

/**
 * fleetPlan(route, { lead: f(t) -> s, gap: f(s) -> arc-length spacing, ships = 5, losses: [{ s, id }], t1 = 15, round = .01 })
 *   Ship 0 leads; ship i trails at s_i = lead - i * gap(lead). Each loss stops the CURRENT last ship where it reaches the
 *   loss's s (the trailing ship drops out; the order of losses is the order along the route).
 *   -> { ships, losses: [{ id, ship, s, t }], table: [{ t, n }], count(t), state(i, t) -> { s, lost, lostT } }
 *   Loss times are rounded to `round` s, so Node (sound) and Chrome (picture) read the same integer table.
 */
export function fleetPlan(route, { lead, gap, ships = 5, losses = [], t1 = 15, round = 0.01 } = {}) {
  const nominal = (i, t) => { const s = lead(t); return Math.max(0, s - i * gap(s)); };
  const L = losses.map((l, k) => {
    const ship = ships - 1 - k;
    const t = solveTime((tt) => nominal(ship, tt), l.s, 0, t1);
    return { id: l.id, ship, s: l.s, t: +(Math.round(t / round) * round).toFixed(3) };
  });
  const lostOf = new Array(ships).fill(null);
  for (const l of L) lostOf[l.ship] = l;
  const table = [{ t: 0, n: ships }];
  L.forEach((l, k) => table.push({ t: l.t, n: ships - 1 - k }));
  return {
    ships, losses: L, table,
    count: (t) => { let n = ships; for (const l of L) if (t >= l.t) n--; return n; },
    state(i, t) {
      const l = lostOf[i];
      if (l && t >= l.t) return { s: l.s, lost: true, lostT: l.t };
      const s = nominal(i, t);
      return { s: l ? Math.min(s, l.s) : s, lost: false, lostT: l ? l.t : Infinity };
    },
    nominal,
  };
}

// ------------------------------------------------------------------------------------------------ cut-out squares
/**
 * squaresPlan(groups, { seed, faces, papers }) -> rows
 *   group = { id, lines: ["ONE CAME", "HOME"], x, y, size, start, step, gap = 1.06, lineGap = 1.12, align = "center",
 *             mustard: [indices], tilt = 7 (deg), jitter = .1 }
 *   row = { group, ch, i, line, face, paper, angle (rad), x, y, size, land }
 *   Faces cycle so neighbours never share a face; papers never repeat twice in a row; a few mustard squares (by index).
 */
export function squaresPlan(groups, { seed = 184, faces, papers = ["black", "white"] } = {}) {
  const R = rng(seed), rows = [];
  for (const g of groups) {
    const lines = g.lines ?? [g.text];
    const gap = g.gap ?? 1.06, lineGap = g.lineGap ?? 1.12, tilt = ((g.tilt ?? 7) * Math.PI) / 180, jit = g.jitter ?? 0.1;
    let i = 0, lastFace = -1, lastPaper = "";
    lines.forEach((line, li) => {
      const space = g.space ?? 0.42;
      const adv = [...line].map((ch) => (ch === " " ? space : 1) * g.size * gap);
      const w = adv.reduce((a2, b2) => a2 + b2, 0);
      const x0 = g.align === "left" ? g.x : g.x - w / 2;
      let cursor = x0;
      [...line].forEach((ch, ci) => {
        const cx = cursor + adv[ci] / 2;
        cursor += adv[ci];
        if (ch === " ") return;
        let f = R.int(0, faces.length - 1);
        if (f === lastFace) f = (f + 1 + R.int(0, faces.length - 2)) % faces.length;
        lastFace = f;
        let paper = (g.mustard ?? []).includes(i) ? "mustard" : papers[R.int(0, papers.length - 1)];
        if (paper === lastPaper && paper !== "mustard") paper = papers.find((p) => p !== lastPaper) ?? paper;
        lastPaper = paper;
        const sz = g.size * (1 + R.range(-0.08, 0.1));
        rows.push({
          group: g.id, ch, i, line: li, face: f, paper,
          angle: R.range(-tilt, tilt),
          x: cx + R.range(-jit, jit) * g.size,
          y: g.y - li * g.size * lineGap + R.range(-jit, jit) * g.size,
          size: +sz.toFixed(4),
          land: +(g.start + i * g.step).toFixed(3),
          rot3: [R.range(-0.035, 0.035), R.range(-0.035, 0.035)],
          spin: R.range(-0.5, 0.5),
        });
        i++;
      });
    });
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------ felt-pen scribbles
/**
 * scribbleStrokes(defs, { seed }) -> strokes
 *   def = { id, pts: [[x, y], ...] (map units), start, dur, width, wobble = .12, smooth = true }
 *   stroke = { id, pts (dense, wobbly), cum, length, start, dur, width }
 */
export function scribbleStrokes(defs, { seed = 7 } = {}) {
  const R = rng(seed);
  return defs.map((d, k) => {
    const base = d.smooth === false ? d.pts : catmullRom(d.pts, 0.12).pts;
    const ph = [R.range(0, 6.283), R.range(0, 6.283)], wob = d.wobble ?? 0.12;
    const cumB = [0];
    for (let i = 1; i < base.length; i++) cumB.push(cumB[i - 1] + Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]));
    const pts = base.map((p, i) => {
      const a = base[Math.max(0, i - 1)], b = base[Math.min(base.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const s = cumB[i];
      const o = wob * (0.6 * Math.sin(s * 0.9 + ph[0]) + 0.4 * Math.sin(s * 2.3 + ph[1]));
      return [p[0] - (dy / l) * o, p[1] + (dx / l) * o];
    });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { id: d.id ?? `s${k}`, pts, cum, length: cum[cum.length - 1], start: d.start, dur: d.dur, width: d.width ?? 0.3 };
  });
}

/** an open, wobbly ellipse polyline (a hand-drawn circle that does not quite close) */
export function handCircle(cx, cy, rx, ry, { a0 = 1.9, sweep = 6.75, n = 64, wob = 0.06, seed = 3, tilt = -0.15 } = {}) {
  const R = rng(seed), ph = R.range(0, 6.283), pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 - (sweep * i) / n; // clockwise, like a right hand
    const r = 1 + wob * Math.sin(3 * a + ph) + 0.04 * (i / n);
    const x = rx * r * Math.cos(a), y = ry * r * Math.sin(a);
    pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  return pts;
}

// ------------------------------------------------------------------------------------------------ the engraving field
/**
 * bakeCoastField(proj, { step = .125, pad = 10, band = 1.6, angles: { name: rad }, regions: { b: [polys], a: [names] } })
 *   -> { w, h, step, data: Float32Array(w * h * 4) }   rows bottom-up from y = bot, columns from x = 0 (period W)
 *   R: signed distance to the coast in map units (+ at sea), clamped to +-30; exact within `band` of the coast
 *      (segment distances), Euclidean distance transform of the land mask elsewhere.
 *   G: hatch angle of the landmass (radians), spread a few cells into the sea so filtering never mixes in a stray angle.
 *   B: mask of region polygon(s) `regions.b` (lon/lat rings) clipped to land;  A: mask of named landmasses `regions.a`.
 *   Pure JS (scanline fill + Felzenszwalb EDT + bucketed exact band): ~0.5-1 s for the default grid.
 */
export function bakeCoastField(proj, o = {}) {
  const step = o.step ?? 0.125, pad = o.pad ?? 10, band = o.band ?? 1.6;
  const { W, top, bot, L, k } = proj;
  const x0 = -pad, y0 = bot - pad;
  const nx = Math.round((W + 2 * pad) / step), ny = Math.round((top - bot + 2 * pad) / step);
  const N = nx * ny;
  const land = new Uint8Array(N), ang = new Float32Array(N).fill(NaN), mB = new Uint8Array(N), mA = new Uint8Array(N);
  const angles = o.angles ?? {};
  // map-space rings with the copies needed to cover the padded grid
  const ringsOf = (pts) => {
    const base = pts.map(([lon, lat]) => [(lon - L) * k, lat]);
    const out = [];
    for (const off of [-W, 0, W]) {
      const r = base.map(([x, y]) => [x + off, y]);
      let mn = Infinity, mx = -Infinity;
      for (const p of r) { mn = Math.min(mn, p[0]); mx = Math.max(mx, p[0]); }
      if (mx >= x0 && mn <= x0 + nx * step) out.push(r);
    }
    return out;
  };
  function scan(ring, set) {
    let ymin = Infinity, ymax = -Infinity;
    for (const p of ring) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const j0 = Math.max(0, Math.floor((ymin - y0) / step - 0.5)), j1 = Math.min(ny - 1, Math.ceil((ymax - y0) / step - 0.5));
    const xs = [];
    for (let j = j0; j <= j1; j++) {
      const yc = y0 + (j + 0.5) * step;
      xs.length = 0;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [xa, ya] = ring[a], [xb, yb] = ring[b];
        if (ya > yc !== yb > yc) xs.push(xa + ((yc - ya) * (xb - xa)) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const i0 = Math.max(0, Math.ceil((xs[m] - x0) / step - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[m + 1] - x0) / step - 0.5));
        for (let i = i0; i <= i1; i++) set(j * nx + i);
      }
    }
  }
  const angleOf = (name, idx) => angles[name] ?? angles._default?.[idx % angles._default.length] ?? 0.7854;
  const OL = o.outline ?? smoothOutline(o.smooth ?? {});
  OL.land.forEach((p, idx) => {
    const a = angleOf(p.name, idx);
    const isA = (o.regions?.a ?? []).includes(p.name);
    for (const r of ringsOf(p.pts)) scan(r, (c) => { land[c] = 1; ang[c] = a; if (isA) mA[c] = 1; });
  });
  for (const w of OL.water) for (const r of ringsOf(w.pts)) scan(r, (c) => { land[c] = 0; mA[c] = 0; });
  for (const poly of o.regions?.b ?? []) for (const r of ringsOf(poly)) scan(r, (c) => { if (land[c]) mB[c] = 1; });

  // Euclidean distance transforms (squared, in cells)
  const INF = 1e20;
  const fLine = new Float64Array(Math.max(nx, ny)), dLine = new Float64Array(Math.max(nx, ny));
  const v = new Int32Array(Math.max(nx, ny)), z = new Float64Array(Math.max(nx, ny) + 1);
  function edt1(n) {
    let kk = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]);
      while (s <= z[kk]) { kk--; s = (fLine[q] + q * q - (fLine[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]); }
      kk++; v[kk] = q; z[kk] = s; z[kk + 1] = INF;
    }
    kk = 0;
    for (let q = 0; q < n; q++) { while (z[kk + 1] < q) kk++; dLine[q] = (q - v[kk]) * (q - v[kk]) + fLine[v[kk]]; }
  }
  function edt(feature) {
    const D = new Float64Array(N);
    for (let c = 0; c < N; c++) D[c] = feature(c) ? 0 : INF;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) fLine[j] = D[j * nx + i];
      edt1(ny);
      for (let j = 0; j < ny; j++) D[j * nx + i] = dLine[j];
    }
    for (let j = 0; j < ny; j++) {
      const o2 = j * nx;
      for (let i = 0; i < nx; i++) fLine[i] = D[o2 + i];
      edt1(nx);
      for (let i = 0; i < nx; i++) D[o2 + i] = dLine[i];
    }
    return D;
  }
  const toLand = edt((c) => land[c] === 1), toSea = edt((c) => land[c] === 0);
  const sd = new Float32Array(N);
  for (let c = 0; c < N; c++) {
    sd[c] = land[c] ? -(Math.sqrt(toSea[c]) - 0.5) * step : (Math.sqrt(toLand[c]) - 0.5) * step;
  }

  // exact distances near the coast: bucketed segments (interior seams, where two polygons share an edge, are skipped)
  const isLandAt = (x, y) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((y - y0) / step);
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    return land[j * nx + i] === 1;
  };
  const segs = [];
  for (const p of [...OL.land, ...OL.water]) {
    for (const r of ringsOf(p.pts)) {
      for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const [xa, ya] = r[b], [xb, yb] = r[a];
        const mx = (xa + xb) / 2, my = (ya + yb) / 2, dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy) || 1;
        const nxn = -dy / l, nyn = dx / l, e = 0.35;
        if (isLandAt(mx + nxn * e, my + nyn * e) && isLandAt(mx - nxn * e, my - nyn * e)) continue; // shared edge
        if (Math.abs(ya) > 89.9 && Math.abs(yb) > 89.9) continue; // Antarctica's closing edge along the pole
        segs.push([xa, ya, xb, yb]);
      }
    }
  }
  const bs = 2, bnx = Math.ceil((nx * step) / bs), bny = Math.ceil((ny * step) / bs);
  const buckets = Array.from({ length: bnx * bny }, () => []);
  segs.forEach((sg, si) => {
    const xa = Math.min(sg[0], sg[2]) - band, xb = Math.max(sg[0], sg[2]) + band;
    const ya = Math.min(sg[1], sg[3]) - band, yb = Math.max(sg[1], sg[3]) + band;
    const i0 = Math.max(0, Math.floor((xa - x0) / bs)), i1 = Math.min(bnx - 1, Math.floor((xb - x0) / bs));
    const j0 = Math.max(0, Math.floor((ya - y0) / bs)), j1 = Math.min(bny - 1, Math.floor((yb - y0) / bs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) buckets[j * bnx + i].push(si);
  });
  for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * step, bj = Math.floor((y - y0) / bs);
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      if (Math.abs(sd[c]) > band) continue;
      const x = x0 + (i + 0.5) * step, bi = Math.floor((x - x0) / bs);
      const list = buckets[bj * bnx + bi];
      let best = Infinity;
      for (const si of list) {
        const [xa, ya, xb, yb] = segs[si];
        const dx = xb - xa, dy = yb - ya, l2 = dx * dx + dy * dy || 1e-12;
        const u = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / l2));
        const ex = xa + dx * u - x, ey = ya + dy * u - y, d2 = ex * ex + ey * ey;
        if (d2 < best) best = d2;
      }
      if (best < Infinity) sd[c] = (land[c] ? -1 : 1) * Math.sqrt(best);
    }
  }

  // spread the hatch angle a few cells into the sea (filtering then never blends in a stray value at the coast)
  for (let pass = 0; pass < 4; pass++) {
    const src = ang.slice();
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i;
      if (!Number.isNaN(src[c])) continue;
      const nb = [c - 1, c + 1, c - nx, c + nx].find((q) => !Number.isNaN(src[q]));
      if (nb !== undefined) ang[c] = src[nb];
    }
  }

  // soften the region masks (two 3 x 3 box passes): their 0.5 contour then runs smoothly between cells
  for (const mk of [mB, mA]) {
    let f = Float32Array.from(mk), g = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const c = j * nx + i;
        g[c] = (f[c - nx - 1] + f[c - nx] + f[c - nx + 1] + f[c - 1] + f[c] + f[c + 1] + f[c + nx - 1] + f[c + nx] + f[c + nx + 1]) / 9;
      }
      [f, g] = [g, f];
    }
    for (let c = 0; c < N; c++) mk[c] = Math.round(f[c] * 255);
  }
  // crop to the sheet: x in [0, W), y in [bot, top)
  const ci0 = Math.round(pad / step), cj0 = Math.round(pad / step);
  const w = Math.round(W / step), h = Math.round((top - bot) / step);
  const data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = (j + cj0) * nx + (i + ci0), q = (j * w + i) * 4;
    data[q] = Math.max(-30, Math.min(30, sd[c]));
    data[q + 1] = Number.isNaN(ang[c]) ? 0 : ang[c];
    data[q + 2] = mB[c] / 255;
    data[q + 3] = mA[c] / 255;
  }
  return { w, h, step, data, segs: segs.length };
}

// ------------------------------------------------------------------------------------------------ misc
/** fingerprint(any JSON-able) -> 8-hex hash (Node and Chrome compute the same plan: compare these) */
export function fingerprint(obj) {
  return (hashString(JSON.stringify(obj)) >>> 0).toString(16).padStart(8, "0");
}
