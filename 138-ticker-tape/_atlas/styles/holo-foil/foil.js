// styles/holo-foil/foil.js — the holo-foil planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// Two jobs:
//  1. THE OPTICS (analytical, shared with the GLSL in style.js line for line): a reflection grating. Light arrives
//     from direction L, the eye is in direction V (both unit, pointing away from the surface). In the card's tangent
//     plane, with grating vector g (unit, perpendicular to the grooves) and groove direction b:
//         u = (L + V) . g = m * lambda / d      (the grating equation, order m)
//         w = (L + V) . b ~ 0                    (diffraction only spreads across the grooves; a Gaussian of width sigma
//                                                 stands in for the finite light source and imperfect grooves)
//     so the colour the eye sees at a point is spectral(d * |u| / m) * exp(-(w / sigma)^2). A card lying flat under a
//     key light at 40 degrees from vertical, seen from above, has |u| ~ 0.64: lambda ~ 330 nm, ultraviolet, so the foil
//     looks plain grey. Tilt it away from the light and |u| grows: blue, green, red, gone.
//  2. THE PLAN: every pose (hero card tilt keys, the macro cutaway, five fan cards flipping), the pattern table of
//     each card (grating direction per region: stripes, stars, shards, comet, sunburst), the events for sound, and a
//     fingerprint so Node (sound) and Chrome (picture) are proved to agree.
// Card-local frame: metres, origin at the card centre, x right, y up, z out of the face. Cards are 10x real size.
import { rng, clamp, ease } from "../../kit/time.js";

const PI = Math.PI, D2R = PI / 180;
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ------------------------------------------------------------------------------------------------ constants
export const CARD = {
  w: 0.63, h: 0.88, t: 0.008, r: 0.034,
  border: 0.016,                 // printed outer border
  frame: [0.016, 0.046],         // embossed silver frame band (inset from the edge)
  emboss: 0.6,                   // frame emboss strength (normal tilt)
};
export const OPTICS = {
  d: 500,                        // groove spacing in nm (real holo foil: ~0.5-1.5 um)
  sigma: 0.24,                   // spread across the groove direction
  orders: [1, 2], orderGain: [1, 0.55],
  // key light: 50 deg above the desk from screen-left, nudged so (L+V).b ~ 0 at the card centre for the 8-degree camera
  light: norm3([-0.643, 0.766, -0.139]),
};
export const CAM_TILT = 8 * D2R;   // camera leans this far off vertical (screen-up on the desk = -z)

// ------------------------------------------------------------------------------------------------ spectrum
const gss = (x, m, s) => Math.exp(-((x - m) / s) * ((x - m) / s));
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
/** spectral(nm) -> [r, g, b] linear, a saturated rainbow; 0 outside ~380-720 nm (same formula in GLSL) */
export function spectral(l) {
  const e = sstep(380, 415, l) * (1 - sstep(680, 720, l));
  return [
    e * (gss(l, 610, 48) + 0.55 * gss(l, 660, 38) + 0.32 * gss(l, 425, 26)),
    e * (gss(l, 540, 46) + 0.18 * gss(l, 600, 30)),
    e * (gss(l, 455, 38) + 0.12 * gss(l, 500, 30)),
  ];
}
/** diffract(su, sw) -> [r,g,b] for u = (L+V).g, w = (L+V).b (same formula in GLSL) */
export function diffract(u, w, O = OPTICS, d = O.d) {
  const gate = Math.exp(-(w / O.sigma) * (w / O.sigma));
  const out = [0, 0, 0];
  O.orders.forEach((m, k) => {
    const c = spectral((d * Math.abs(u)) / m);
    for (let j = 0; j < 3; j++) out[j] += c[j] * O.orderGain[k] * gate;
  });
  return out;
}
/** beamDir(lambda, Lc, m) -> unit card-frame direction of the order-m diffracted beam (grating equation, g = +x) */
export function beamDir(lambda, Lc, m = -1, O = OPTICS) {
  const vx = (m * lambda) / O.d - Lc[0];
  const vy = -Lc[1];
  const vz = Math.sqrt(Math.max(0, 1 - vx * vx - vy * vy));
  return [vx, vy, vz];
}

// ------------------------------------------------------------------------------------------------ pattern table
// Region types: background stripes (bg = angle, deg) or sunburst (bg = "sun"); polys [{ pts, phi }] drawn in order
// (later on top); frame = along the frame. phi = direction of the grating vector g in degrees (grooves run at phi+90).
const star = (cx, cy, R, r, n, rot, phi0, step) => {
  // 2n facets: centre -> outline vertex k -> vertex k+1; each facet its own grating angle (where the grooves turn)
  const out = [];
  const v = [];
  for (let k = 0; k < 2 * n; k++) { const a = rot + (k * PI) / n, rr = k % 2 ? r : R; v.push([cx + rr * Math.sin(a), cy + rr * Math.cos(a)]); }
  for (let k = 0; k < 2 * n; k++) out.push({ pts: [[cx, cy], v[k], v[(k + 1) % (2 * n)]], phi: (phi0 + k * step) % 180, kind: "star" });
  return out;
};
const crystal = (cx, cy, s, phis) => {
  // a hexagonal gem: table (top) + crown facets + pavilion facets, each a shard with its own angle
  const P = (x, y) => [cx + x * s, cy + y * s];
  const top = [P(-0.42, 0.62), P(0.42, 0.62), P(0.7, 0.3), P(0, 0.42), P(-0.7, 0.3)];
  const f = [
    [P(-0.42, 0.62), P(0.42, 0.62), P(0, 0.42)],
    [P(0.42, 0.62), P(0.7, 0.3), P(0, 0.42)],
    [P(-0.42, 0.62), P(0, 0.42), P(-0.7, 0.3)],
    [P(-0.7, 0.3), P(0, 0.42), P(-0.25, 0.18)],
    [P(0.7, 0.3), P(0.25, 0.18), P(0, 0.42)],
    [P(0, 0.42), P(0.25, 0.18), P(-0.25, 0.18)],
    [P(-0.7, 0.3), P(-0.25, 0.18), P(0, -0.85)],
    [P(-0.25, 0.18), P(0.25, 0.18), P(0, -0.85)],
    [P(0.25, 0.18), P(0.7, 0.3), P(0, -0.85)],
  ];
  void top;
  return f.map((pts, i) => ({ pts, phi: phis[i % phis.length], kind: "shard" }));
};
const comet = (hx, hy, R, tx, ty, phiTail) => {
  // head: 8 sectors with radial gratings; tail: a tapered wedge with one grating angle
  const out = [];
  const ang = Math.atan2(ty - hy, tx - hx), nx = -Math.sin(ang), ny = Math.cos(ang);
  out.push({ pts: [[hx + nx * R * 1.05, hy + ny * R * 1.05], [tx + nx * 0.012, ty + ny * 0.012], [tx - nx * 0.012, ty - ny * 0.012], [hx - nx * R * 1.05, hy - ny * R * 1.05]], phi: phiTail, kind: "tail" });
  for (let k = 0; k < 8; k++) {
    const a0 = (k * PI) / 4, a1 = ((k + 1) * PI) / 4;
    const pts = [[hx, hy]];
    for (let j = 0; j <= 3; j++) { const a = a0 + ((a1 - a0) * j) / 3; pts.push([hx + R * Math.cos(a), hy + R * Math.sin(a)]); }
    out.push({ pts, phi: (((a0 + a1) / 2) * 180) / PI % 180, kind: "head" });
  }
  return out;
};

/** makeDesigns(seed) -> { hero, rare, commons: [4], back } — plain data shared by the painter and the analysis */
export function makeDesigns(seed = 139) {
  const R = rng(seed);
  const W = CARD.w, H = CARD.h;
  // hero "comet" card: full foil, horizontal stripes, a comet, scattered stars, a crystal emblem
  const heroStars = [];
  const spots = [[-0.17, 0.3, 0.06], [0.18, 0.27, 0.048], [-0.19, 0.05, 0.044], [0.2, 0.02, 0.054], [0.04, 0.33, 0.034], [-0.07, 0.17, 0.03], [0.17, -0.2, 0.036], [-0.18, -0.2, 0.034]];
  spots.forEach(([x, y, s], i) => heroStars.push(...star(x, y, s, s * 0.42, 5, R.range(0, 1), 20 + i * 37, 36)));
  const hero = {
    id: "hero", name: "comet", foil: "full", bg: 0,
    tint: { top: "#2a2f7a", bottom: "#5a2a8a", alpha: 0.5 }, border: "#1a1d4a", frameTint: "#e9ecf5",
    polys: [
      ...comet(0.085, 0.115, 0.05, -0.2, 0.36, 128),
      ...heroStars,
      ...crystal(0, -0.13, 0.13, [62, 98, 132, 30, 150, 80, 46, 112, 168]),
    ],
    ink: { comet: [0.085, 0.115, 0.05, -0.2, 0.36], crystal: [0, -0.13, 0.13], bar: [-0.2, -0.33, 0.4, 0.05] },
  };
  // rare "crystal" card: full-art, sunburst gratings (a rotating wave of colour), a big crystal, many stars
  const rareStars = [];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * PI * 2 + 0.3, rr = 0.2 + 0.08 * (k % 3);
    rareStars.push(...star(Math.cos(a) * rr * 0.85, 0.02 + Math.sin(a) * rr * 1.15, 0.02 + 0.012 * (k % 2), 0.009, 4, a, (k * 23) % 180, 45));
  }
  const rare = {
    // stripes with a CHIRP: the groove spacing grows along a diagonal (d * (1 + 0.3 q), q = -1..1), so at one tilt
    // the whole card holds a full rainbow, and rocking it slides the bands across: a wave of colour
    id: "rare", name: "crystal", foil: "full", bg: 0, chirp: [0.3, 0.6, 0.8],
    tint: { top: "#ff5fb4", bottom: "#38d6ff", alpha: 0.14 }, border: "#f2c94c", frameTint: "#fff4d6",
    polys: [...rareStars, ...crystal(0, 0.03, 0.2, [10, 40, 70, 100, 130, 160, 25, 85, 145])],
    ink: { crystal: [0, 0.03, 0.2], bar: [-0.2, -0.36, 0.4, 0.045] },
  };
  // commons: printed (no foil) except a holo window holding stripes at a seeded angle + an emblem
  const palettes = [
    { base: "#ff8a5c", deep: "#c8452a", border: "#7a2a1a" },
    { base: "#3cc6b5", deep: "#167a70", border: "#0f4a44" },
    { base: "#ffc93c", deep: "#c88a10", border: "#6a4a08" },
    { base: "#9b7bff", deep: "#5a3cc8", border: "#2e1f70" },
  ];
  const commons = palettes.map((p, i) => {
    const bg = Math.round(R.range(0, 180));
    const win = [-0.25, -0.04, 0.25, 0.37];
    const em = [0, 0.165];
    const polys = i % 2 === 0
      ? star(em[0], em[1], 0.12, 0.05, 5, 0, bg + 30, 36)
      : crystal(em[0], em[1] - 0.02, 0.15, [bg + 20, bg + 60, bg + 100, bg + 140, bg + 10, bg + 80, bg + 50, bg + 120, bg + 170].map((x) => x % 180));
    return { id: `common${i}`, foil: "window", bg, window: win, palette: p, polys, emblem: i % 2 === 0 ? "star" : "crystal", ink: { bar: [-0.2, -0.3, 0.4, 0.05] } };
  });
  return { hero, rare, commons, back: { base: "#16194a", line: "#9aa6d8", ring: "#d8deef" }, W, H };
}

// point-in-polygon + frame helpers (Node analysis mirrors the painter)
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** sdRound(x, y) -> signed distance to the card outline (negative inside); same in GLSL */
export function sdRound(x, y, C = CARD) {
  const qx = Math.abs(x) - (C.w / 2 - C.r), qy = Math.abs(y) - (C.h / 2 - C.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - C.r;
}
/** gratingAt(design, x, y) -> { phi (deg) | null, foil 0..1 } */
export function gratingAt(D, x, y) {
  const inset = -sdRound(x, y);
  if (inset < 0) return { phi: null, foil: 0 };
  if (inset < CARD.frame[0]) return { phi: null, foil: 0 };
  if (inset < CARD.frame[1]) {
    // along the frame: grating vector = the outline's normal direction
    const e = 1e-4, gx = sdRound(x + e, y) - sdRound(x - e, y), gy = sdRound(x, y + e) - sdRound(x, y - e);
    return { phi: ((Math.atan2(gy, gx) * 180) / PI + 360) % 180, foil: 1 };
  }
  for (let i = D.polys.length - 1; i >= 0; i--) if (inPoly(x, y, D.polys[i].pts)) return { phi: D.polys[i].phi, foil: 1 };
  if (D.foil === "window") {
    const [x0, y0, x1, y1] = D.window;
    if (x < x0 || x > x1 || y < y0 || y > y1) return { phi: null, foil: 0 };
  }
  if (D.bg === "sun") return { phi: ((Math.atan2(y - D.sun[1], x - D.sun[0]) * 180) / PI + 360) % 180, foil: 1 };
  return { phi: D.bg, foil: 1 };
}

// ------------------------------------------------------------------------------------------------ poses
// A card pose: { p: [x, y, z] world centre, yaw (rad, about world y), a (rad, about the card's long axis: + tips the
// face AWAY from the key light = more colour), b (rad, about the card's short axis), flip (0 face down .. 1 face up) }
const segEase = (u) => ease.inOutSine(u);
/** keyed(keys, t) -> interpolated object; keys [[t, {k: v}]], inOutSine per segment, held outside */
export function keyed(keys, t) {
  if (t <= keys[0][0]) return { ...keys[0][1] };
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t < t1) {
      const u = segEase((t - t0) / (t1 - t0));
      const o = {};
      for (const k of Object.keys(a)) o[k] = a[k] + (b[k] - a[k]) * u;
      return o;
    }
  }
  return { ...keys[keys.length - 1][1] };
}

export const HERO_AT = [0, 0.15, 0];         // hero card hovers 0.15 m above the desk
export const FAN = { centre: [1.92, 0, 0.0], step: 0.5, yaw: -3.5 * D2R, arc: 0.02, layer: 0.011, base: 0.004 };
export const FAN_ORDER = [0, 4, 1, 3, 2];    // outer cards first, the rare one (centre, on top) last
export const RARE = 2;

/** createPlan(cfg) -> the whole demo's motion + events */
export function createPlan(cfg) {
  const HK = cfg.hero.map(([t, a, b, lift]) => [t, { a: a * D2R, b: b * D2R, lift }]);
  const M = cfg.macro;
  const F = cfg.fan;
  const flipStart = (i) => F.flips[FAN_ORDER.indexOf(i)];
  const RK = cfg.rare.map(([t, a, b, lift]) => [t, { a: a * D2R, b: b * D2R, lift }]);

  function heroPose(t) {
    const k = keyed(HK, t);
    return { p: [HERO_AT[0], HERO_AT[1] - 0.15 + k.lift, HERO_AT[2]], yaw: 0, a: k.a, b: k.b, flip: 1 };
  }
  function fanBase(i) {
    const j = i - 2;
    const stack = 2 - Math.abs(j);         // centre on top
    return {
      p: [FAN.centre[0] + j * FAN.step, FAN.base + stack * FAN.layer, FAN.centre[2] + FAN.arc * j * j],
      yaw: FAN.yaw * j,
    };
  }
  function fanPose(i, t) {
    const B = fanBase(i);
    const t0 = flipStart(i), u = clamp((t - t0) / F.dur);
    const fu = ease.inOutCubic(u);
    const lift = F.lift * Math.sin(PI * u);
    let a = 0, b = 0, extra = 0;
    if (i === RARE) { const k = keyed(RK, t); a = k.a; b = k.b; extra = k.lift; }
    return { p: [B.p[0], B.p[1] + lift + extra, B.p[2]], yaw: B.yaw, a, b, flip: fu, u };
  }
  /** macro(t): the cutaway grooves (grow 0..1), incoming beam (0..1), the spectrum fan (0..1), overall fade */
  function macro(t) {
    const grow = ease.outCubic(clamp((t - M.grow[0]) / (M.grow[1] - M.grow[0])));
    const beam = ease.inOutSine(clamp((t - M.beam[0]) / (M.beam[1] - M.beam[0])));
    const fan = ease.outCubic(clamp((t - M.fan[0]) / (M.fan[1] - M.fan[0])));
    const fade = 1 - ease.inOutSine(clamp((t - M.out[0]) / (M.out[1] - M.out[0])));
    return { grow: grow * fade, beam: beam * fade, fan: fan * fade, on: t > M.grow[0] - 0.01 && t < M.out[1] + 0.01 };
  }

  // ---- events (sound and checks), all from the key tables
  const events = [];
  cfg.cues.forEach((c) => events.push({ ...c }));
  events.push({ kind: "grow", t: M.grow[0], dur: M.grow[1] - M.grow[0] });
  events.push({ kind: "beam", t: M.beam[0], dur: M.beam[1] - M.beam[0] });
  events.push({ kind: "fan", t: M.fan[0], dur: M.fan[1] - M.fan[0] });
  FAN_ORDER.forEach((i, k) => {
    events.push({ kind: "flip", t: F.flips[k], i, rare: i === RARE, k });
    events.push({ kind: "land", t: F.flips[k] + F.dur, i, rare: i === RARE, k });
  });
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));
  return { heroPose, fanPose, fanBase, macro, events, cfg };
}

// ------------------------------------------------------------------------------------------------ frames + analysis
// rotation helpers (match three.js: world = Ry(yaw) * Rx(-pi/2) * Rx(b) * Ry(a) * Ry(pi*(1-flip)))
const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const Rx = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const Ry = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const apply = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
/** cardFrame(pose) -> { R (3x3), T, B, N, at(x, y) -> world point } */
export function cardFrame(P) {
  const R = mul(mul(mul(Ry(P.yaw), Rx(-PI / 2)), Rx(P.b)), Ry(P.a + PI * (1 - (P.flip ?? 1))));
  const T = apply(R, [1, 0, 0]), B = apply(R, [0, 1, 0]), N = apply(R, [0, 0, 1]);
  return { R, T, B, N, at: (x, y) => { const v = apply(R, [x, y, CARD.t / 2]); return [P.p[0] + v[0], P.p[1] + v[1], P.p[2] + v[2]]; } };
}
/** shade(design, pose, camPos, x, y) -> { rgb, foil } diffraction colour at a card point (no ink, no env) */
export function shadeAt(D, P, cam, x, y, F = cardFrame(P)) {
  const g = gratingAt(D, x, y);
  if (g.phi == null) return { rgb: [0, 0, 0], foil: 0 };
  const w = F.at(x, y);
  const V = norm3([cam[0] - w[0], cam[1] - w[1], cam[2] - w[2]]);
  const L = OPTICS.light;
  const S = [L[0] + V[0], L[1] + V[1], L[2] + V[2]];
  const sT = S[0] * F.T[0] + S[1] * F.T[1] + S[2] * F.T[2];
  const sB = S[0] * F.B[0] + S[1] * F.B[1] + S[2] * F.B[2];
  const ph = g.phi * D2R, gx = Math.cos(ph), gy = Math.sin(ph);
  const ch = D.chirp ?? [0, 1, 0];
  const dEff = OPTICS.d * (1 + (ch[0] * (x * ch[1] + y * ch[2])) / (0.5 * Math.hypot(CARD.w, CARD.h)));
  return { rgb: diffract(sT * gx + sB * gy, -sT * gy + sB * gx, OPTICS, dEff), foil: g.foil };
}
/** cardReport(design, pose, camPos, { n }) -> coverage of visible colour + mean colour over the card (an n x n grid) */
export function cardReport(D, P, cam, { n = 24, kind } = {}) {
  const F = cardFrame(P);
  let lit = 0, all = 0; const sum = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = ((i + 0.5) / n - 0.5) * CARD.w, y = ((j + 0.5) / n - 0.5) * CARD.h;
    if (kind) { const g = gratingAt(D, x, y); const pk = D.polys.find((p) => inPoly(x, y, p.pts)); if ((pk?.kind ?? (g.phi == null ? null : "bg")) !== kind) continue; }
    const s = shadeAt(D, P, cam, x, y, F);
    if (!s.foil) continue;
    all++;
    const m = Math.max(...s.rgb);
    if (m > 0.25) lit++;
    for (let k = 0; k < 3; k++) sum[k] += s.rgb[k];
  }
  return { coverage: all ? lit / all : 0, mean: sum.map((v) => (all ? v / all : 0)), n: all };
}

/** fingerprint(plan, designs) -> short hex over events, poses and the pattern table (compare Node and page) */
export function fingerprint(plan, designs, times = [0.5, 1.5, 3.5, 6.5, 7.5, 9.5, 11, 12.5, 13.5, 14.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  for (const t of times) {
    const p = plan.heroPose(t); mix(p.a); mix(p.b); mix(p.p[1]);
    for (let i = 0; i < 5; i++) { const f = plan.fanPose(i, t); mix(f.flip); mix(f.p[1]); mix(f.a); }
    const m = plan.macro(t); mix(m.grow); mix(m.beam); mix(m.fan);
  }
  for (const D of [designs.hero, designs.rare, ...designs.commons]) D.polys.forEach((q) => { mix(q.phi); q.pts.forEach(([x, y]) => { mix(x); mix(y); }); });
  return (h >>> 0).toString(16).padStart(8, "0");
}
