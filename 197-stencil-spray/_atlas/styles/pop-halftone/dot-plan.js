// styles/pop-halftone/dot-plan.js — the planner for "Pop Halftone" (THREE-free, DOM-free, Node-safe).
//
// 1. The ARTWORK as vector shapes in panel millimetres (X right 0..600, Y down 0..360): an original comic-style panel
//    of a ringing rotary telephone in a two-tone starburst, a hand-lettered "RING!" built from the kit stroke font with
//    fat round strokes (seeded per-letter tilt, size and bounce), vibration arcs, a coiled cord and a black frame line.
//    Each filled shape names a REGION; each region has a TONE TABLE entry: one dot-radius level per colour film
//    (yellow, red, blue), chosen from four flat levels, so dots never vary continuously (no shimmer). The black film is
//    outlines and a few solid areas. paintTones / paintInk draw the art into any canvas-like 2D context.
// 2. The SCHEDULE: every film's pose as a closed-form function of t (hover with a bob, eased slide to just above
//    register, a falling drop onto the pins, one small hop), the camera kick after the black film lands, and the
//    event list (slide, land, ring strikes, camera moves, final stab) that scene.config.js turns into SCORE.
// Every number here is table data or + - * / sqrt / sin / cos of table data; sound and picture both read the
// schedule (times are table values, never a threshold decision), and fingerprint() is compared in Node and the page.
import { rng, clamp, ease } from "../../kit/time.js";
import { STROKE_FONT } from "../../kit/strokefont.js";
import { expandStroke } from "../../kit/pathmath.js";

export const PANEL = { w: 600, h: 360 };             // art millimetres
export const TONE_MAX = 0.7;                          // a tone-texture value of 1 = this dot radius / pitch
export const LEVELS = [0, 0.22, 0.32, 0.4, 0.63];      // the only dot radii (fraction of pitch) any film uses
// region -> level index per film [yellow, red, blue]
export const REGIONS = {
  bg: [0, 0, 3],            // light-blue dot sky
  burst: [4, 2, 0],         // outer starburst: solid yellow + red dots = orange by proximity
  burstInner: [4, 0, 0],    // inner starburst: yellow only
  shadow: [0, 2, 3],        // cast shadow under the phone
  body: [2, 4, 0],          // phone red (red over yellow dots)
  bodyShade: [2, 4, 2],     // shaded side: + blue dots
  bodyLight: [1, 2, 0],     // highlight streak
  dial: [1, 0, 0],          // cream dial
  hole: [0, 0, 0],          // finger holes: clear
  cap: [3, 4, 0],
  letters: [4, 0, 0],       // RING! fill: yellow
  extrude: [4, 4, 0],       // RING! block shadow: red over yellow
};
export const FILMS = ["yellow", "red", "blue", "black"];

/** the CSS colour a region is painted with in the tone canvas: r, g, b = yellow, red, blue dot radius / TONE_MAX */
export const toneCss = (region) => {
  const L = REGIONS[region];
  if (!L) throw new Error(`dot-plan: unknown region ${region}`);
  const v = L.map((i) => Math.round((255 * LEVELS[i]) / TONE_MAX));
  return `rgb(${v[0]},${v[1]},${v[2]})`;
};
/** mean ink coverage of a dot of radius r (fraction of pitch) on a square screen, overlaps clipped (closed form) */
export function meanCoverage(r) {
  if (r <= 0) return 0;
  if (r <= 0.5) return Math.PI * r * r;
  if (r >= Math.SQRT1_2) return 1;
  return Math.PI * r * r - 4 * (r * r * Math.acos(0.5 / r) - 0.5 * Math.sqrt(r * r - 0.25));
}

// ---------------------------------------------------------------- geometry helpers (art mm, Y down)
const D2R = Math.PI / 180;
const xf = (p, { rot = 0, tx = 0, ty = 0, s = 1 } = {}) => {
  const c = Math.cos(rot * D2R), sn = Math.sin(rot * D2R);
  return [tx + s * (p[0] * c - p[1] * sn), ty + s * (p[0] * sn + p[1] * c)];
};
/** transform every coordinate pair of a path command list */
const xfCmds = (cmds, T) => cmds.map((c) => {
  if (c[0] === "Z") return c;
  const out = [c[0]];
  for (let i = 1; i < c.length; i += 2) out.push(...xf([c[i], c[i + 1]], T));
  return out;
});
const circle = (cx, cy, r) => ({ type: "circle", cx, cy, r });
const poly = (pts) => ({ type: "poly", pts });
const lines = (list) => ({ type: "lines", list });            // open polylines
const path = (cmds) => ({ type: "path", cmds });
const rrect = (cx, cy, w, h, r, rot = 0) => {
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  return path(xfCmds([["M", x0 + r, y0], ["L", x1 - r, y0], ["Q", x1, y0, x1, y0 + r], ["L", x1, y1 - r], ["Q", x1, y1, x1 - r, y1],
    ["L", x0 + r, y1], ["Q", x0, y1, x0, y1 - r], ["L", x0, y0 + r], ["Q", x0, y0, x0 + r, y0], ["Z"]], { rot, tx: cx, ty: cy }));
};
/** arc as an open polyline; a0/a1 in degrees CCW from +X with Y UP (converted to the Y-down art space) */
const arcPts = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + ((a1 - a0) * i) / n) * D2R;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
});

// ---------------------------------------------------------------- the artwork
/**
 * buildArt({ seed }) -> { items, frame, bg }
 *   item = { id, shape, fill?: region, fillW?: mm (stroke-filled shapes), ink?: { mode: "outline"|"solid"|"stroke", w } }
 *   lettering items carry { lettering: { lines, ext[], wF, o, oe } } for the composite ink pass.
 */
export function buildArt({ seed = 196 } = {}) {
  const R = rng(seed);
  const items = [];
  const add = (it) => { items.push(it); return it; };
  const OUT = 4.6, THIN = 2.8;

  // --- starburst (two tones), centred behind the phone
  const burst = (cx, cy, n, rOut, rIn, jo, ji, sx, rot, r) => {
    const pts = [];
    for (let k = 0; k < 2 * n; k++) {
      const a = (rot + (180 * k) / n + (k % 2 ? 0 : r.range(-4, 4))) * D2R;
      const rr = k % 2 ? rIn * (1 + r.range(-ji, ji)) : rOut * (1 + r.range(-jo, jo));
      pts.push([cx + sx * rr * Math.cos(a), cy - rr * Math.sin(a)]);
    }
    return poly(pts);
  };
  const B0 = [404, 190];
  const outer = burst(B0[0], B0[1], 15, 214, 128, 0.13, 0.06, 1.3, 6, R.fork(1));
  add({ id: "burst", shape: outer, fill: "burst", ink: { mode: "outline", w: OUT } });
  // inner burst: the same star scaled about its centre, so it always stays inside the outline (two-tone burst)
  add({ id: "burstInner", shape: poly(outer.pts.map(([x, y]) => [B0[0] + 0.62 * (x - B0[0]), B0[1] + 0.62 * (y - B0[1])])), fill: "burstInner" });

  // --- the phone (centre x 400)
  add({ id: "shadow", shape: path([["M", 262, 304], ["Q", 400, 286, 538, 304], ["Q", 400, 322, 262, 304], ["Z"]]), fill: "shadow" });
  add({ id: "prongL", shape: rrect(347, 171, 26, 32, 9, -12), fill: "body", ink: { mode: "outline", w: OUT } });
  add({ id: "prongR", shape: rrect(453, 171, 26, 32, 9, 12), fill: "body", ink: { mode: "outline", w: OUT } });
  const body = path([["M", 300, 290], ["L", 500, 290], ["Q", 512, 290, 509, 278], ["L", 487, 204], ["Q", 482, 191, 466, 188],
    ["Q", 440, 165, 400, 163], ["Q", 360, 165, 334, 188], ["Q", 318, 191, 313, 204], ["L", 291, 278], ["Q", 288, 290, 300, 290], ["Z"]]);
  add({ id: "body", shape: body, fill: "body" });
  add({ id: "bodyShade", shape: path([["M", 466, 189], ["Q", 484, 193, 488, 207], ["L", 508, 279], ["Q", 510, 289, 500, 289], ["L", 468, 289], ["Q", 482, 240, 466, 189], ["Z"]]), fill: "bodyShade" });
  add({ id: "bodyLight", shape: path([["M", 332, 196], ["Q", 319, 200, 315, 211], ["L", 298, 270], ["Q", 302, 275, 307, 270], ["L", 323, 215], ["Q", 327, 204, 336, 198], ["Z"]]), fill: "bodyLight" });
  add({ id: "bodyInk", shape: body, ink: { mode: "outline", w: OUT } });
  add({ id: "base", shape: rrect(400, 295, 238, 16, 6), ink: { mode: "solid" } });
  // dial: cream plate, ten finger holes, centre cap, finger stop
  const DC = [400, 235];
  add({ id: "dial", shape: circle(DC[0], DC[1], 47), fill: "dial", ink: { mode: "outline", w: OUT } });
  for (let k = 0; k < 10; k++) {
    const a = (62 + 27.5 * k) * D2R;
    add({ id: `hole${k}`, shape: circle(DC[0] + 31 * Math.cos(a), DC[1] - 31 * Math.sin(a), 7.6), fill: "hole", ink: { mode: "outline", w: THIN } });
  }
  add({ id: "cap", shape: circle(DC[0], DC[1], 13), fill: "cap", ink: { mode: "outline", w: 3.2 } });
  add({ id: "stop", shape: poly([[427, 255], [445, 262], [447, 273], [437, 270]]), ink: { mode: "solid" } });

  // handset: lifted and tilted (it is jumping on its cradle)
  const HS = { rot: 8, tx: 402, ty: 118 };
  const hand = path(xfCmds([["M", -122, -10], ["Q", -122, -24, -106, -24], ["L", 106, -24], ["Q", 122, -24, 122, -10], ["L", 126, 20],
    ["Q", 128, 34, 112, 34], ["L", 80, 34], ["Q", 66, 34, 68, 22], ["L", 72, 4], ["L", -72, 4], ["L", -68, 22], ["Q", -66, 34, -80, 34],
    ["L", -112, 34], ["Q", -128, 34, -126, 20], ["Z"]], HS));
  add({ id: "handset", shape: hand, fill: "body" });
  add({ id: "handShade", shape: path(xfCmds([["M", -118, -5], ["L", 118, -5], ["L", 119, 4], ["L", -119, 4], ["Z"]], HS)), fill: "bodyShade" });
  add({ id: "handLight", shape: rrect(...xf([-30, -17], HS), 150, 4.5, 2, HS.rot), fill: "bodyLight" });
  add({ id: "handInk", shape: hand, ink: { mode: "outline", w: OUT } });

  // coiled cord: a prolate cycloid along a curve from the earpiece to the body
  {
    const P0 = xf([-98, 34], HS), C = [226, 214], P1 = [302, 262];
    const pts = [];
    const N = 360, K = 11, rr = 7.5;
    for (let i = 0; i <= N; i++) {
      const s = i / N, m = 1 - s;
      const b = [m * m * P0[0] + 2 * m * s * C[0] + s * s * P1[0], m * m * P0[1] + 2 * m * s * C[1] + s * s * P1[1]];
      const d = [2 * m * (C[0] - P0[0]) + 2 * s * (P1[0] - C[0]), 2 * m * (C[1] - P0[1]) + 2 * s * (P1[1] - C[1])];
      const L = Math.hypot(d[0], d[1]) || 1, tg = [d[0] / L, d[1] / L], nm = [-tg[1], tg[0]];
      const ph = 2 * Math.PI * K * s, fade = Math.min(1, s * 14, (1 - s) * 14);
      const o = [rr * fade * Math.sin(ph), rr * 0.95 * fade * Math.cos(ph) - rr * 0.95 * fade];
      pts.push([b[0] + o[0] * nm[0] + o[1] * tg[0], b[1] + o[0] * nm[1] + o[1] * tg[1]]);
    }
    add({ id: "cord", shape: lines([pts]), ink: { mode: "stroke", w: 3.2 } });
  }
  // vibration arcs and emanata
  const vib = [];
  for (const r of [15, 26, 37]) vib.push(arcPts(262, 104, r, 148, 212, 12), arcPts(544, 136, r, -32, 32, 12));
  vib.push([[370, 66], [361, 46]], [[402, 60], [402, 38]], [[434, 66], [443, 46]]);
  add({ id: "vibration", shape: lines(vib), ink: { mode: "stroke", w: 4.2 } });

  // --- RING! hand-lettered from the stroke font: fat round strokes, seeded tilt / size / bounce per letter
  {
    const word = "RING!", cap = 64, wF = 17, o = 4.4, oe = 3.4, ext = [7.5, 8.5], steps = 7;
    const G = STROKE_FONT.glyphs, LR = R.fork(3);
    const gap = wF + 2 * o + 3.5;
    let x = 0;
    const letters = [];
    for (const ch of word) {
      const g = G[ch];
      const sc = 1 + LR.range(-0.07, 0.07), tilt = LR.range(-7, 7), bob = LR.range(-5, 5);
      const w = g.w * cap * sc;
      const cx = x + w / 2;
      const strokes = g.s.map((st) => expandStroke(st, cap * sc, [0, 0]).map(([px, py]) => [px - w / 2 / 1, py]));
      letters.push({ ch, cx, bob, tilt, sc, strokes, w });
      x += w + gap;
    }
    const total = x - gap;
    const WT = { rot: -7, tx: 186, ty: 104 };               // word centre in the panel, rising to the right
    const outLines = [];
    for (const L of letters) {
      for (const st of L.strokes) {
        outLines.push(st.map(([px, py]) => {
          const q = xf([px, -(py - cap / 2)], { rot: L.tilt });              // letter-local, Y down, centred on its middle
          return xf([q[0] + L.cx - total / 2, q[1] + L.bob], WT);
        }));
      }
    }
    const shift = (pts, k) => pts.map(([px, py]) => [px + (ext[0] * k) / steps, py + (ext[1] * k) / steps]);
    const extLines = [];
    for (let k = 1; k <= steps; k++) for (const st of outLines) extLines.push(shift(st, k));
    add({ id: "extrude", shape: lines(extLines), fill: "extrude", fillW: wF + 2 * o });
    add({ id: "letters", shape: lines(outLines), fill: "letters", fillW: wF + o });
    add({ id: "ringInk", shape: lines(outLines), lettering: { lines: outLines, ext: extLines, wF, o, oe } });
  }
  return { items, frame: { inset: 3, w: 6 }, bg: "bg" };
}

// ---------------------------------------------------------------- painters (any CanvasRenderingContext2D-like ctx)
function trace(ctx, sh, k) {
  ctx.beginPath();
  if (sh.type === "circle") { ctx.moveTo((sh.cx + sh.r) * k, sh.cy * k); ctx.arc(sh.cx * k, sh.cy * k, sh.r * k, 0, Math.PI * 2); ctx.closePath(); }
  else if (sh.type === "poly") { sh.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k))); ctx.closePath(); }
  else if (sh.type === "lines") { for (const pl of sh.list) pl.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k))); }
  else if (sh.type === "path") {
    for (const c of sh.cmds) {
      if (c[0] === "M") ctx.moveTo(c[1] * k, c[2] * k);
      else if (c[0] === "L") ctx.lineTo(c[1] * k, c[2] * k);
      else if (c[0] === "Q") ctx.quadraticCurveTo(c[1] * k, c[2] * k, c[3] * k, c[4] * k);
      else if (c[0] === "C") ctx.bezierCurveTo(c[1] * k, c[2] * k, c[3] * k, c[4] * k, c[5] * k, c[6] * k);
      else if (c[0] === "Z") ctx.closePath();
    }
  }
}
const clipInside = (ctx, art, k) => {
  const f = art.frame, a = f.inset + f.w - 0.6;        // just inside the frame line's inner edge
  ctx.beginPath(); ctx.rect(a * k, a * k, (PANEL.w - 2 * a) * k, (PANEL.h - 2 * a) * k); ctx.clip();
};
/** paintTones(ctx, art, k = px per mm): canvas (PANEL x k) whose r, g, b = yellow, red, blue dot radius / TONE_MAX */
export function paintTones(ctx, art, k) {
  ctx.save();
  ctx.fillStyle = "rgb(0,0,0)"; ctx.fillRect(0, 0, PANEL.w * k, PANEL.h * k);
  clipInside(ctx, art, k);
  ctx.fillStyle = toneCss(art.bg); ctx.fillRect(0, 0, PANEL.w * k, PANEL.h * k);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const it of art.items) {
    if (!it.fill) continue;
    trace(ctx, it.shape, k);
    if (it.fillW) { ctx.strokeStyle = toneCss(it.fill); ctx.lineWidth = it.fillW * k; ctx.stroke(); }
    else { ctx.fillStyle = toneCss(it.fill); ctx.fill(); }
  }
  ctx.restore();
}
/** paintInk(ctx, art, k): black ink (white = ink) for the outline film; composite ops build the letter outlines */
export function paintInk(ctx, art, k) {
  ctx.save();
  ctx.fillStyle = "rgb(0,0,0)"; ctx.fillRect(0, 0, PANEL.w * k, PANEL.h * k);
  const f = art.frame, c = f.inset + f.w / 2;          // frame line: outer edge at inset, centre line at c
  ctx.strokeStyle = "#fff"; ctx.lineWidth = f.w * k; ctx.lineJoin = "miter";
  ctx.strokeRect(c * k, c * k, (PANEL.w - 2 * c) * k, (PANEL.h - 2 * c) * k);
  clipInside(ctx, art, k);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fff";
  for (const it of art.items) {
    if (it.lettering) {
      const Lg = it.lettering;
      const pass = (list, w, mode) => {
        ctx.globalCompositeOperation = mode === "clear" ? "destination-out" : "source-over";
        trace(ctx, { type: "lines", list }, k); ctx.lineWidth = w * k; ctx.stroke();
      };
      pass(Lg.ext, Lg.wF + 2 * Lg.o + 2 * Lg.oe, "ink");
      pass(Lg.ext, Lg.wF + 2 * Lg.o, "clear");
      pass(Lg.lines, Lg.wF + 2 * Lg.o, "ink");
      pass(Lg.lines, Lg.wF, "clear");
      ctx.globalCompositeOperation = "source-over";
      continue;
    }
    if (!it.ink) continue;
    trace(ctx, it.shape, k);
    if (it.ink.mode === "solid") ctx.fill();
    else { ctx.lineWidth = it.ink.w * k; ctx.stroke(); }
  }
  ctx.restore();
}

/**
 * sdfFromMask(alpha: Uint8 (0..255, row 0 = top), w, h, range) -> Uint8Array (row 0 = BOTTOM, for a DataTexture):
 *   128 + 16 * signed distance in texels (negative inside the ink), clamped to +-range. Exact squared EDT
 *   (two-pass lower envelope of parabolas) on the 50 % threshold, refined by the anti-aliased coverage at the edge.
 */
export function sdfFromMask(alpha, w, h, range = 8) {
  const INF = 1e20, N = w * h;
  const edt = (inside) => {
    const g = new Float64Array(N);
    for (let i = 0; i < N; i++) g[i] = (alpha[i] >= 128) === inside ? 0 : INF;
    const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = (len) => {
      let kk = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s = (f[q] + q * q - (f[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]);
        while (s <= z[kk]) { kk--; s = (f[q] + q * q - (f[v[kk]] + v[kk] * v[kk])) / (2 * q - 2 * v[kk]); }
        kk++; v[kk] = q; z[kk] = s; z[kk + 1] = INF;
      }
      kk = 0;
      for (let q = 0; q < len; q++) { while (z[kk + 1] < q) kk++; d[q] = (q - v[kk]) * (q - v[kk]) + f[v[kk]]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; pass(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; pass(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
    return g;
  };
  const toIn = edt(true), toOut = edt(false);
  const out = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = alpha[i] / 255;
    let sd = a >= 0.5 ? -(Math.sqrt(toOut[i]) - 0.5) : Math.sqrt(toIn[i]) - 0.5;
    if (a > 0.02 && a < 0.98) sd = 0.5 - a;
    const v = Math.round(128 + 16 * clamp(sd, -range, range));
    out[(h - 1 - y) * w + x] = Math.max(0, Math.min(255, v));
  }
  return out;
}

// ---------------------------------------------------------------- the schedule
const lerp = (a, b, u) => a + (b - a) * u;
/**
 * createPlan(cfg) -> { films, poseAt(i, t), shakeAt(t), events, fingerprint(), cfg }
 *   cfg.films[i] = { slide: [s0, s1], land, hover: { x, y, z, yaw, pitch, roll } (deg), bob }   (i: yellow, red, blue, black)
 *   cfg.reg = { base, gap }, cfg.pre (m above register where the drop starts), cfg.hop { h, dur }, cfg.bob { a, T, rollA, rollT }
 *   cfg.rings = [{ t0, dur, rate }], cfg.moves = [{ t0, t1, kind }], cfg.stab, cfg.kick = { a, f, tau, dur }
 */
export function createPlan(cfg) {
  const films = cfg.films.map((f, i) => ({ ...f, i, id: FILMS[i], h: cfg.reg.base + i * cfg.reg.gap }));
  for (const f of films) {
    if (!(f.slide[0] < f.slide[1] && f.slide[1] < f.land)) throw new Error(`dot-plan: film ${f.id} timing out of order`);
  }
  for (let i = 1; i < films.length; i++) if (!(films[i].land > films[i - 1].land)) throw new Error("dot-plan: films must land in order");
  const B = cfg.bob;
  const hoverAt = (f, t) => {
    const H = f.hover, ph = f.i * 1.9;
    return {
      x: H.x, y: H.y + B.a * Math.sin((2 * Math.PI * t) / B.T + ph), z: H.z,
      yaw: H.yaw, pitch: H.pitch, roll: H.roll + B.rollA * Math.sin((2 * Math.PI * t) / B.rollT + ph * 1.3),
    };
  };
  const pose = (i, t) => {
    const f = films[i], pre = f.h + cfg.pre;
    if (t < f.slide[0]) return { ...hoverAt(f, t), phase: "hover" };
    if (t < f.slide[1]) {
      const h0 = hoverAt(f, f.slide[0]), u = ease.inOutCubic((t - f.slide[0]) / (f.slide[1] - f.slide[0]));
      const s = Math.sin(Math.PI * u);
      return {
        x: lerp(h0.x, 0, u), y: lerp(h0.y, pre, u) + cfg.arc * s, z: lerp(h0.z, 0, u),
        yaw: lerp(h0.yaw, 0, u), pitch: lerp(h0.pitch, 0, u) + cfg.flutter * s, roll: lerp(h0.roll, 0, u) - 0.6 * cfg.flutter * Math.sin(2 * Math.PI * u) * (1 - u),
        phase: "slide",
      };
    }
    if (t < f.land) {
      const u = (t - f.slide[1]) / (f.land - f.slide[1]);
      return { x: 0, y: lerp(pre, f.h, u * u), z: 0, yaw: 0, pitch: 0.5 * cfg.flutter * Math.sin(Math.PI * u) * (1 - u), roll: 0, phase: "drop" };
    }
    const tau = t - f.land;
    const hop = tau < cfg.hop.dur ? cfg.hop.h * (i === 3 ? 1.4 : 1) * Math.sin((Math.PI * tau) / cfg.hop.dur) : 0;
    return { x: 0, y: f.h + hop, z: 0, yaw: 0, pitch: 0, roll: 0, phase: "landed" };
  };
  /** vertical camera kick after the black film lands (m), a decaying shake; 0 outside its window */
  const shakeAt = (t) => {
    const K = cfg.kick, tau = t - films[3].land;
    if (!(tau >= 0 && tau < K.dur)) return 0;
    return K.a * Math.exp(-tau / K.tau) * Math.sin(2 * Math.PI * K.f * tau);
  };
  // events: everything sound needs, all from the same table values
  const ev = [];
  for (const f of films) {
    const t0 = Math.max(0, f.slide[0]);
    ev.push({ t: t0, kind: "slide", film: f.i, dur: f.land - t0 });
    ev.push({ t: f.land, kind: "land", film: f.i });
  }
  for (const r of cfg.rings) {
    const n = Math.round(r.dur * r.rate);
    for (let k = 0; k < n; k++) ev.push({ t: r.t0 + k / r.rate, kind: "ring", bell: k % 2, k, n, burst: r.id });
  }
  for (const m of cfg.moves) ev.push({ t: m.t0, kind: m.kind, dur: m.t1 - m.t0 });
  ev.push({ t: cfg.stab, kind: "stab" });
  ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  const fingerprint = () => {
    let h = 2166136261 >>> 0;
    const feed = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
    for (const e of ev) feed(`${e.kind}:${Math.round(e.t * 1e6)}:${e.film ?? ""}:${e.bell ?? ""};`);
    for (const f of films) feed(`${f.id}:${Math.round(f.h * 1e7)}:${Math.round(f.land * 1e6)};`);
    return h.toString(16).padStart(8, "0");
  };
  return { films, poseAt: pose, shakeAt, events: ev, fingerprint, cfg };
}
