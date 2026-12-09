// styles/folding-map/fold-plan.js — the planner for "Folding Map" (Node-safe: no THREE, no window, no DOM).
//
// Everything the picture and the sound need, as plain data and pure functions of t:
//  - SHEET: a 4 x 2 grid of rigid paper panels (0.24 m squares, 0.6 mm thick).
//  - MAP: an invented road map drawn in sheet coordinates (u east, v north, metres): seeded towns, a Gabriel-graph road
//    network, a sea with a wiggly coast, lakes, a river. The route panel (col 3, row 0) has hand-placed towns round a
//    lake; the ROUTE is Dijkstra's shortest path between its two towns over the whole network (checked to stay on the
//    panel). The highlighter path is that route plus a loop round the destination, resampled every millimetre.
//  - Fold kinematics: two hinge trees of rigid panels. Unfold tree (root = bottom panel of the packet, col 0 row 0):
//    the half fold opens first (all row-1 layers rotate about one world axis), then the accordion springs out (crease
//    angles A1, A2 = -A1, A3, so col 2 stays parallel to the table and nothing passes below it), the root tilts so the
//    open sheet rests on its valley creases with ~10 deg residual crease angles. Refold tree (root = the route panel):
//    the sheet lifts, flattens, the far row tucks UNDER (half fold first: a different order), then the columns roll
//    under the route panel one by one, so the route ends face up on top; the packet drops back onto the table.
//    Hinge axes are offset by paper thickness so every 180 deg fold lands exactly one layer (or a whole stack) away.
//  - creaseStrips(M): a rounded paper bend for each of the 10 crease segments (Hermite curve between the two panel
//    edges, from their world transforms), so creases close up and show nested bends at the packet edges.
//  - TM / EVENTS: the schedule and the sound events; checks (table, interpenetration) and a fingerprint.
//
// Matrices are 3 x 4 affine maps as flat arrays [a,b,c,d, e,f,g,h, i,j,k,l]: x' = a u + b v + c n + d, etc.
// Sheet coordinates: u (east), v (north), n (normal of the printed face). World: x = u - 2w, y = n + k t/2, z = h - v.
import { clamp, lerp, smoothstep, ease, hash01, rng, deg } from "../../kit/time.js";

const PI = Math.PI;
export const SHEET = { cols: 4, rows: 2, w: 0.24, h: 0.24, t: 0.0007, k: 0.9, margin: 0.0075 };
const W = SHEET.w, H = SHEET.h, T = SHEET.t, KT = SHEET.k * SHEET.t;
export const SHEET_W = 4 * W, SHEET_H = 2 * H;
export const pid = (c, r) => r * 4 + c;
export const PANELS = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) PANELS.push({ i: pid(c, r), c, r, u0: c * W, v0: r * H, u1: (c + 1) * W, v1: (r + 1) * H });
export const ROUTE_PANEL = pid(3, 0);
export const COVER_PANEL = pid(0, 1);

// ------------------------------------------------------------------------------------------------ affine helpers
export const I3 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function mul(A, B) {
  return [
    A[0] * B[0] + A[1] * B[4] + A[2] * B[8], A[0] * B[1] + A[1] * B[5] + A[2] * B[9], A[0] * B[2] + A[1] * B[6] + A[2] * B[10], A[0] * B[3] + A[1] * B[7] + A[2] * B[11] + A[3],
    A[4] * B[0] + A[5] * B[4] + A[6] * B[8], A[4] * B[1] + A[5] * B[5] + A[6] * B[9], A[4] * B[2] + A[5] * B[6] + A[6] * B[10], A[4] * B[3] + A[5] * B[7] + A[6] * B[11] + A[7],
    A[8] * B[0] + A[9] * B[4] + A[10] * B[8], A[8] * B[1] + A[9] * B[5] + A[10] * B[9], A[8] * B[2] + A[9] * B[6] + A[10] * B[10], A[8] * B[3] + A[9] * B[7] + A[10] * B[11] + A[11],
  ];
}
export const apply = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]];
export const applyDir = (M, d) => [M[0] * d[0] + M[1] * d[1] + M[2] * d[2], M[4] * d[0] + M[5] * d[1] + M[6] * d[2], M[8] * d[0] + M[9] * d[1] + M[10] * d[2]];
/** rotation in the (u, n) plane about the line {u = u0, n = n0} (parallel to v); +phi takes +u toward +n */
export function rotUN(phi, u0, n0) {
  const c = Math.cos(phi), s = Math.sin(phi);
  return [c, 0, -s, u0 - u0 * c + n0 * s, 0, 1, 0, 0, s, 0, c, n0 - u0 * s - n0 * c];
}
/** rotation in the (v, n) plane about the line {v = v0, n = n0} (parallel to u); +phi takes +v toward +n */
export function rotVN(phi, v0, n0) {
  const c = Math.cos(phi), s = Math.sin(phi);
  return [1, 0, 0, 0, 0, c, -s, v0 - v0 * c + n0 * s, 0, s, c, n0 - v0 * s - n0 * c];
}
const translate = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
/** world rotation about a line parallel to x through (y0, z0); +th takes +y toward +z */
function rotX(th, y0, z0) {
  const c = Math.cos(th), s = Math.sin(th);
  return [1, 0, 0, 0, 0, c, -s, y0 - y0 * c + z0 * s, 0, s, c, z0 - y0 * s - z0 * c];
}
/** sheet -> world for the flat sheet: x = u - 2w, y = n + kt/2 (root's underside on the table), z = h - v */
export const TO_WORLD = [1, 0, 0, -2 * W, 0, 0, 1, KT / 2, 0, -1, 0, H];

// ------------------------------------------------------------------------------------------------ the schedule
// Beats (storyboard 169): 0 packet lands / 3 unfold / 6 pin / 9 highlighter / 12 refold. Times are table data
// shared by picture (style + scene) and sound (scene.config.js -> SCORE).
export const FOLD = { beta: deg(5), hres: deg(2.2), epsH: deg(1.1), lift: 0.27, springA1: 1.0, springA3: 0.55 };
export const TM = {
  drop: { t0: 0, tl: 0.38, h0: 0.075, rho0: deg(5), decay: 0.3, period: 0.42 },
  half: [3.02, 3.7],
  acc1: [3.66, 4.66],
  acc3: [3.96, 4.92],
  tilt: [4.66, 5.25],
  hres: [4.8, 5.3],
  pin: { t0: 6.08, tl: 6.45, wobble: 0.5 },
  ring: [6.45, 8.2],
  pen: { t0: 9.0, td: 9.3, te: 11.25, tu: 11.45, t1: 11.95 },
  flat: [12.0, 12.38],
  lift: [12.0, 12.4],
  rhalf: [12.38, 12.86],
  r1: [12.86, 13.18],
  r2: [13.18, 13.5],
  r3: [13.5, 13.82],
  land: { t0: 13.82, tl: 14.28, rho0: deg(2.5), decay: 0.2, period: 0.32 },
};
const win = (t, [a, b]) => clamp((t - a) / (b - a));
const outBackS = (u, s) => ease.outBack(u, s);

/** fold parameters at time t (all angles in radians) */
export function foldState(t) {
  const F = FOLD, b2 = 2 * F.beta;
  const s = { t, tree: "unfold", A1: PI, A2: -PI, A3: PI, Hc: PI - F.epsH, Hres: 0, psi: 0, Hr: 0, R1: 0, R2: 0, R3: 0, lift: 0, place: null };
  if (t < TM.flat[1]) {
    s.Hc = (PI - F.epsH) * (1 - ease.inOutCubic(win(t, TM.half)));
    s.A1 = lerp(PI, b2, outBackS(win(t, TM.acc1), F.springA1));
    s.A3 = lerp(PI, b2, outBackS(win(t, TM.acc3), F.springA3));
    const fl = 1 - ease.inOutSine(win(t, TM.flat)); // the refold first lays the sheet flat
    s.A1 *= t >= TM.flat[0] ? fl : 1;
    s.A3 *= t >= TM.flat[0] ? fl : 1;
    s.A2 = -s.A1;
    s.psi = -(s.A1 / 2) * ease.inOutSine(win(t, TM.tilt));
    s.Hres = F.hres * ease.inOutSine(win(t, TM.hres)) * (t >= TM.flat[0] ? fl : 1);
  } else {
    s.tree = "refold";
    s.A1 = s.A2 = s.A3 = s.Hc = 0;
    s.Hr = PI * ease.inOutCubic(win(t, TM.rhalf));
    s.R1 = PI * ease.inOutSine(win(t, TM.r1));
    s.R2 = PI * ease.inOutSine(win(t, TM.r2));
    s.R3 = PI * ease.inOutSine(win(t, TM.r3));
  }
  // lift for the air refold, then the drop back onto the table
  if (t >= TM.lift[0]) {
    const up = F.lift * ease.inOutCubic(win(t, TM.lift));
    const L = TM.land;
    const down = ease.inOutSine(clamp((t - L.t0) / (L.tl - L.t0)));
    s.lift = lerp(up, 7 * T, down);
  }
  s.place = placeAt(t, s.lift);
  return s;
}

/** the packet's drop and rock (beat 1) and landing rock (beat 5): world rotation about the low bottom edge */
function placeAt(t, lift) {
  let y = 0, rho = 0, yb = 0;
  if (t < 12) {
    const D = TM.drop;
    if (t < D.tl) { const u = t / D.tl; y = D.h0 * (1 - u * u); rho = D.rho0; }
    else { const tau = t - D.tl; rho = D.rho0 * Math.exp(-tau / D.decay) * Math.cos((2 * PI * tau) / D.period); }
    yb = 0;
  } else {
    const L = TM.land;
    yb = lift - 7 * T; // underside of the refolded packet
    if (t < L.t0) rho = 0;
    else if (t < L.tl) rho = L.rho0 * ease.inOutSine((t - L.t0) / (L.tl - L.t0));
    else { const tau = t - L.tl; rho = L.rho0 * Math.exp(-tau / L.decay) * Math.cos((2 * PI * tau) / L.period); }
  }
  // rho > 0 lifts the far edge (pivot = near edge z = h); rho < 0 lifts the near edge (pivot z = 0)
  const pivotZ = rho >= 0 ? H : 0;
  return { y, rho, yb, M: mul(translate(0, y, 0), rotX(rho, yb, pivotZ)) };
}

/** per-panel 3x4 world matrices (sheet coords -> world) for a fold state */
export function panelMatrices(s) {
  const P = new Array(8);
  if (s.tree === "unfold") {
    const C = [I3()];
    C[1] = mul(C[0], rotUN(s.A1, W, T / 2));
    C[2] = mul(C[1], rotUN(s.A2, 2 * W, -T / 2));
    C[3] = mul(C[2], rotUN(s.A3, 3 * W, T / 2));
    for (let c = 0; c < 4; c++) {
      const sg = c % 2 === 0 ? 1 : -1;
      const a = sg * (3.5 * T - c * T);
      P[pid(c, 0)] = C[c];
      P[pid(c, 1)] = mul(C[c], mul(rotVN(sg * s.Hc, H, a), rotVN(s.Hres, H, -KT / 2)));
    }
    const root = rotUN(s.psi, W, -KT / 2);
    for (let i = 0; i < 8; i++) P[i] = mul(root, P[i]);
  } else {
    const D = [];
    D[3] = I3();
    D[2] = rotUN(s.R3, 3 * W, -3.5 * T);
    D[1] = mul(D[2], rotUN(s.R2, 2 * W, -2.5 * T));
    D[0] = mul(D[1], rotUN(s.R1, W, -1.5 * T));
    const Rr = rotVN(-s.Hr, H, -T / 2);
    for (let c = 0; c < 4; c++) { P[pid(c, 0)] = D[c]; P[pid(c, 1)] = mul(D[c], Rr); }
  }
  const base = mul(s.place.M, mul(translate(0, s.lift, 0), TO_WORLD));
  return P.map((m) => mul(base, m));
}
export const matricesAt = (t) => panelMatrices(foldState(t));

/** the 8 box corners of panel i in world */
export function panelCorners(M, i) {
  const p = PANELS[i], out = [];
  for (const u of [p.u0, p.u1]) for (const v of [p.v0, p.v1]) for (const n of [-KT / 2, KT / 2]) out.push(apply(M[i], [u, v, n]));
  return out;
}
export const allCorners = (M) => PANELS.flatMap((p) => panelCorners(M, p.i));

// ------------------------------------------------------------------------------------------------ crease bends
export const CREASES = [];
for (let k = 1; k <= 3; k++) for (let r = 0; r < 2; r++) CREASES.push({ id: `v${k}${r}`, a: pid(k - 1, r), b: pid(k, r), p0: [k * W, r * H], p1: [k * W, (r + 1) * H], da: [1, 0, 0], db: [-1, 0, 0] });
for (let c = 0; c < 4; c++) CREASES.push({ id: `h${c}`, a: pid(c, 0), b: pid(c, 1), p0: [c * W, H], p1: [(c + 1) * W, H], da: [0, 1, 0], db: [0, -1, 0] });
export const CREASE_SEGS = 10;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const nrm = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * creaseStrips(M) -> for each crease: { front: Float32Array, back: Float32Array, nf: Float32Array } — positions of a
 * (2 x (SEGS+1)) grid for the front (map side) and back surfaces of the bend (offset +-kt/2 along the curve normal),
 * and the front normals. The bend is a Hermite curve from panel a's edge to panel b's edge, tangents along each
 * panel, magnitude 2 x the gap, so a 180 deg fold of a stack of m layers bulges m x t / 2 (nested like real paper).
 */
export function creaseStrips(M) {
  const N = CREASE_SEGS;
  return CREASES.map((cr) => {
    const front = new Float32Array(2 * (N + 1) * 3), back = new Float32Array(2 * (N + 1) * 3), nf = new Float32Array(2 * (N + 1) * 3);
    const Ma = M[cr.a], Mb = M[cr.b];
    const C = nrm(applyDir(Ma, [cr.p1[0] - cr.p0[0], cr.p1[1] - cr.p0[1], 0]));
    const nA = nrm(applyDir(Ma, [0, 0, 1]));
    [cr.p0, cr.p1].forEach((p, j) => {
      const A = apply(Ma, [p[0], p[1], 0]), B = apply(Mb, [p[0], p[1], 0]);
      const dA = nrm(applyDir(Ma, cr.da)), dB = nrm(applyDir(Mb, cr.db));
      const k = 2 * len(sub(A, B));
      const T0 = [dA[0] * k, dA[1] * k, dA[2] * k], T1 = [-dB[0] * k, -dB[1] * k, -dB[2] * k];
      let sign = 0;
      for (let i = 0; i <= N; i++) {
        const s = i / N, s2 = s * s, s3 = s2 * s;
        const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
        const P = [0, 1, 2].map((q) => h00 * A[q] + h10 * T0[q] + h01 * B[q] + h11 * T1[q]);
        const d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s, d11 = 3 * s2 - 2 * s;
        let Tg = [0, 1, 2].map((q) => d00 * A[q] + d10 * T0[q] + d01 * B[q] + d11 * T1[q]);
        if (len(Tg) < 1e-9) Tg = dA;
        let Nv = nrm(cross(C, Tg));
        if (sign === 0) sign = dot(Nv, nA) >= 0 ? 1 : -1;
        Nv = [Nv[0] * sign, Nv[1] * sign, Nv[2] * sign];
        if (len(Nv) < 0.5) Nv = nA;
        const o = (j * (N + 1) + i) * 3;
        for (let q = 0; q < 3; q++) {
          front[o + q] = P[q] + Nv[q] * (KT / 2);
          back[o + q] = P[q] - Nv[q] * (KT / 2);
          nf[o + q] = Nv[q];
        }
      }
    });
    return { id: cr.id, front, back, nf };
  });
}

// ------------------------------------------------------------------------------------------------ the map
// All in sheet coordinates (metres). Route panel helper: local (x, y) in 0..1 -> sheet (u, v).
const RP = PANELS[ROUTE_PANEL];
export const rp = (x, y) => [RP.u0 + W * x, RP.v0 + H * y];
const M0 = SHEET.margin;

function wigglyLoop(c, r0, seed, n = 56, amp = [0.12, 0.08, 0.05]) {
  const R = rng(seed), ph = [R.range(0, 6.28), R.range(0, 6.28), R.range(0, 6.28)];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * PI * i) / n;
    const r = r0 * (1 + amp[0] * Math.sin(2 * a + ph[0]) + amp[1] * Math.sin(3 * a + ph[1]) + amp[2] * Math.sin(5 * a + ph[2]));
    pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return pts;
}
function coastLine() {
  const R = rng(1691), a = [R.range(0, 6.28), R.range(0, 6.28), R.range(0, 6.28)];
  const P0 = [-0.01, 0.272], P1 = [0.36, 0.49], n = 60, pts = [];
  const d = sub([...P1, 0], [...P0, 0]), L = len(d), nx = -d[1] / L, ny = d[0] / L;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const w = 0.016 * Math.sin(2 * PI * 2.2 * s + a[0]) + 0.009 * Math.sin(2 * PI * 5.1 * s + a[1]) + 0.004 * Math.sin(2 * PI * 11.3 * s + a[2]);
    const bay = -0.03 * Math.exp(-(((s - 0.42) / 0.09) ** 2)); // a bay bites into the land
    pts.push([P0[0] + d[0] * s + nx * (w + bay), P0[1] + d[1] * s + ny * (w + bay)]);
  }
  return pts;
}
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function smoothPolyline(ctrl, per = 10) {
  // Catmull-Rom through the control points (arithmetic only)
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const s = k / per, s2 = s * s, s3 = s2 * s;
      out.push([0, 1].map((q) => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * s + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * s2 + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * s3)));
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}
const d2 = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const plLength = (pl) => { let L = 0; for (let i = 1; i < pl.length; i++) L += d2(pl[i - 1], pl[i]); return L; };

function buildMap() {
  const coast = coastLine();
  const sea = [...coast, [0.37, 0.5], [-0.01, 0.5]];
  const lakes = [
    { id: "route", c: rp(0.53, 0.6), r: 0.0205, seed: 31 },
    { id: "west", c: [0.385, 0.118], r: 0.024, seed: 32 },
    { id: "north", c: [0.6, 0.39], r: 0.017, seed: 33 },
    { id: "hill", c: [0.13, 0.11], r: 0.013, seed: 34 },
  ].map((L) => ({ ...L, poly: wigglyLoop(L.c, L.r, L.seed) }));
  const river = smoothPolyline([[0.385, 0.142], [0.35, 0.185], [0.3, 0.2], [0.262, 0.248], [0.2, 0.27], [0.15, 0.31], [0.1, 0.37]], 12);
  const inWater = (p, pad = 0) => {
    if (pointInPoly(p, sea)) return true;
    for (const L of lakes) if (d2(p, L.c) < L.r * 1.22 + pad) return true;
    return false;
  };
  const nearSea = (p, pad) => inWater(p) || inWater([p[0] - pad, p[1]]) || inWater([p[0] + pad, p[1]]) || inWater([p[0], p[1] + pad]) || inWater([p[0], p[1] - pad]) || inWater([p[0] - pad * 0.7, p[1] + pad * 0.7]) || inWater([p[0] + pad * 0.7, p[1] + pad * 0.7]);
  const inRoutePanel = (p, pad = 0) => p[0] > RP.u0 - pad && p[1] < RP.v1 + pad;

  // ---- towns: hand-placed on the route panel, seeded darts elsewhere
  const towns = [];
  const RT = [
    { key: "S", x: 0.17, y: 0.48, kind: 1 },
    { key: "A", x: 0.33, y: 0.83, kind: 0 },
    { key: "B", x: 0.62, y: 0.87, kind: 0 },
    { key: "D", x: 0.84, y: 0.71, kind: 1 },
    { key: "C", x: 0.47, y: 0.19, kind: 0 },
    { key: "E", x: 0.86, y: 0.33, kind: 0 },
  ];
  for (const q of RT) towns.push({ i: towns.length, key: q.key, p: rp(q.x, q.y), kind: q.kind, route: true });
  const R = rng(16901);
  for (let k = 0; k < 900 && towns.length < 34; k++) {
    const p = [R.range(M0 + 0.02, SHEET_W - M0 - 0.02), R.range(M0 + 0.02, SHEET_H - M0 - 0.02)];
    if (inRoutePanel(p, 0.035)) continue;
    if (nearSea(p, 0.016)) continue;
    if (towns.some((q) => d2(q.p, p) < 0.083)) continue;
    // keep towns off the creases a little (dots split by a crease look odd)
    const du = Math.abs(p[0] / W - Math.round(p[0] / W)) * W, dv = Math.abs(p[1] - H);
    if (du < 0.012 || dv < 0.012) continue;
    towns.push({ i: towns.length, key: `T${towns.length}`, p, kind: R.next() < 0.38 ? 1 : 0, route: false });
  }
  // two cities: the seeded towns nearest two anchor points
  const nearestTo = (a) => towns.filter((q) => !q.route).reduce((b, q) => (d2(q.p, a) < d2(b.p, a) ? q : b));
  const cityA = nearestTo([0.24, 0.16]), cityB = nearestTo([0.6, 0.3]);
  cityA.kind = 2; cityB.kind = 2;

  // ---- roads: Gabriel graph (no other town inside the circle on the edge as diameter), filtered
  const edges = [];
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const have = new Set();
  const addEdge = (a, b, bulge, cls = 0) => {
    if (have.has(key(a, b))) return;
    have.add(key(a, b));
    const A = towns[a].p, B = towns[b].p, L = d2(A, B);
    const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], nx = -(B[1] - A[1]) / L, ny = (B[0] - A[0]) / L;
    const c1 = [mid[0] + nx * bulge * L, mid[1] + ny * bulge * L];
    const n = Math.max(10, Math.ceil(L / 0.004)), pl = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      pl.push([(1 - s) * (1 - s) * A[0] + 2 * (1 - s) * s * c1[0] + s * s * B[0], (1 - s) * (1 - s) * A[1] + 2 * (1 - s) * s * c1[1] + s * s * B[1]]);
    }
    edges.push({ a, b, cls, pl, len: plLength(pl) });
  };
  const id = (k) => towns.find((q) => q.key === k).i;
  // the route panel's own roads (a northern road round the lake and a longer southern one)
  const RE = [["S", "A", 0.14, 0], ["A", "B", -0.1, 0], ["B", "D", 0.14, 0], ["S", "C", -0.12, 0], ["C", "E", 0.12, 0], ["E", "D", -0.1, 0]];
  for (const [a, b, bg, cls] of RE) addEdge(id(a), id(b), bg, cls);
  const N = towns.length;
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
    const A = towns[a], B = towns[b];
    if (A.route && B.route) continue;
    const L = d2(A.p, B.p);
    if (L > 0.21) continue;
    const mid = [(A.p[0] + B.p[0]) / 2, (A.p[1] + B.p[1]) / 2];
    if (towns.some((q) => q.i !== a && q.i !== b && d2(q.p, mid) < L / 2)) continue;
    let wet = false;
    for (let k = 1; k < 20 && !wet; k++) { const s = k / 20; wet = inWater([A.p[0] + (B.p[0] - A.p[0]) * s, A.p[1] + (B.p[1] - A.p[1]) * s], 0.004); }
    if (wet) continue;
    if ((A.route || B.route) && !["S", "A", "B", "C", "D"].includes((A.route ? A : B).key)) continue;
    addEdge(a, b, (hash01(a, b, 169) - 0.5) * 0.32, 0);
  }
  // connect anything left alone to its nearest dry neighbour
  for (const q of towns) {
    if (edges.some((e) => e.a === q.i || e.b === q.i)) continue;
    const o = towns.filter((r) => r.i !== q.i).reduce((b, r) => (d2(r.p, q.p) < d2(b.p, q.p) ? r : b));
    addEdge(q.i, o.i, 0.1, 0);
  }

  // ---- classes: highway = shortest path between the two cities; main = touching a city or two towns
  const graph = (list) => {
    const adj = towns.map(() => []);
    list.forEach((e, k) => { adj[e.a].push([e.b, e.len, k]); adj[e.b].push([e.a, e.len, k]); });
    return adj;
  };
  const dijkstra = (src, dst) => {
    const adj = graph(edges), dist = towns.map(() => Infinity), prev = towns.map(() => null), done = towns.map(() => false);
    dist[src] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < towns.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === dst) break;
      done[u] = true;
      for (const [v, w, k] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = [u, k]; }
    }
    const nodes = [dst], eks = [];
    for (let v = dst; prev[v]; v = prev[v][0]) { eks.unshift(prev[v][1]); nodes.unshift(prev[v][0]); }
    return { nodes, edges: eks, length: dist[dst] };
  };
  const hw = dijkstra(cityA.i, cityB.i);
  for (const k of hw.edges) edges[k].cls = 2;
  for (const e of edges) if (e.cls === 0 && !towns[e.a].route && !towns[e.b].route && (towns[e.a].kind === 2 || towns[e.b].kind === 2 || (towns[e.a].kind >= 1 && towns[e.b].kind >= 1))) e.cls = 1;

  // ---- the route: shortest path S -> D over the WHOLE network
  const S = id("S"), Dn = id("D");
  const route = dijkstra(S, Dn);
  const pl = [];
  route.edges.forEach((k, j) => {
    const e = edges[k], fwd = e.a === route.nodes[j];
    const seg = fwd ? e.pl : e.pl.slice().reverse();
    for (let i = j === 0 ? 0 : 1; i < seg.length; i++) pl.push(seg[i]);
  });
  route.pl = pl;
  // alternative (for the record): best path that avoids the route's first edge
  return { coast, sea, lakes, river, towns, edges, route, cities: [cityA.i, cityB.i], highway: hw, startTown: S, destTown: Dn, inWater };
}
export const MAP = buildMap();

// ---- the highlighter path: the route, stopped short of the destination, then a loop round it; resampled per mm
function buildHighlight() {
  const pl = MAP.route.pl, D = MAP.towns[MAP.destTown].p, S0 = MAP.towns[MAP.startTown].p, rc = 0.0105;
  const cut = [];
  for (const p of pl) { if (d2(p, D) < rc) break; if (d2(p, S0) < 0.0042 && cut.length === 0) continue; cut.push(p); }
  const last = cut[cut.length - 1], prev = cut[cut.length - 2];
  const a0 = Math.atan2(last[1] - D[1], last[0] - D[0]);
  const inc = [last[0] - prev[0], last[1] - prev[1]];
  // loop direction: the one that continues the incoming motion
  const tang = [-(last[1] - D[1]), last[0] - D[0]];
  const dir = inc[0] * tang[0] + inc[1] * tang[1] >= 0 ? 1 : -1;
  const loop = [];
  const sweep = 2 * PI + deg(50);
  for (let i = 1; i <= 96; i++) {
    const a = a0 + dir * sweep * (i / 96);
    const r = rc * (1 + 0.06 * (i / 96)); // a hand loop does not close exactly
    loop.push([D[0] + r * Math.cos(a), D[1] + r * Math.sin(a)]);
  }
  const raw = [...cut, ...loop];
  // resample every 1 mm
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + d2(raw[i - 1], raw[i]));
  const L = cum[cum.length - 1], step = 0.001, out = [], outCum = [];
  let j = 0;
  for (let s = 0; s <= L + 1e-9; s += step) {
    while (j < raw.length - 2 && cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-12, cum[j + 1] - cum[j]);
    out.push([lerp(raw[j][0], raw[j + 1][0], clamp(f)), lerp(raw[j][1], raw[j + 1][1], clamp(f))]);
    outCum.push(s);
  }
  return { pts: out, cum: outCum, length: L, routeLength: cum[cut.length - 1], loopStart: cum[cut.length - 1] };
}
export const HILITE = buildHighlight();

/** arc length of the highlighter head at time t */
export function hiliteHead(t) {
  const P = TM.pen;
  if (t < P.td) return 0;
  const u = clamp((t - P.td) / (P.te - P.td));
  return HILITE.length * ease.inOutSine(u);
}
export function hilitePoint(s) {
  const P = HILITE.pts, i = clamp(Math.floor(s / 0.001), 0, P.length - 2), f = clamp(s / 0.001 - i);
  const a = P[i], b = P[i + 1];
  return { p: [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], d: nrm([b[0] - a[0], b[1] - a[1], 0]) };
}

// ---- pin and ring: the start town on the route panel
export const PIN = { town: MAP.startTown, height: 0.03, head: 0.0058 };
export function pinState(t) {
  const P = TM.pin;
  if (t < P.t0) return { visible: false, drop: 1, tilt: 0 };
  if (t < P.tl) { const u = (t - P.t0) / (P.tl - P.t0); return { visible: true, drop: 1 - u * u, tilt: 0 }; }
  const tau = t - P.tl;
  return { visible: true, drop: 0, tilt: deg(9) * Math.exp(-tau / 0.16) * Math.sin(tau * 2 * PI * 4.2), sink: Math.min(1, tau / 0.05) };
}
export function ringState(t) {
  const [a, b] = TM.ring, out = [];
  for (const [k, off] of [[0, 0], [1, 0.32]]) {
    const u = (t - a - off) / (b - a - off);
    if (u <= 0 || u >= 1) { out.push({ r: 0, a: 0 }); continue; }
    out.push({ r: 0.006 + 0.05 * ease.outCubic(u), a: (1 - u) * (1 - u) * (k === 0 ? 1 : 0.7) });
  }
  return out;
}

// ---- the highlighter pen: tip on the paper at the head, lifting in and out
export function penState(t) {
  const P = TM.pen;
  if (t < P.t0 || t > P.t1) return { visible: false };
  const head = hilitePoint(hiliteHead(t));
  let lift = 0, away = 0;
  if (t < P.td) { const u = (t - P.t0) / (P.td - P.t0); lift = 0.11 * (1 - ease.outCubic(u)); away = 1 - ease.outCubic(u); }
  else if (t > P.tu) { const u = (t - P.tu) / (P.t1 - P.tu); lift = 0.12 * ease.inCubic(u); away = ease.inCubic(u); }
  else if (t > P.te) lift = 0.002 * ((t - P.te) / (P.tu - P.te));
  return { visible: true, uv: head.p, lift, away };
}

// ------------------------------------------------------------------------------------------------ events (sound)
export function planEvents() {
  const ev = [];
  const D = TM.drop;
  ev.push({ t: 0.02, kind: "fall" });
  ev.push({ t: D.tl, kind: "land" });
  for (let k = 0; k < 3; k++) ev.push({ t: D.tl + D.period * (0.25 + 0.5 * k), kind: "rock", k });
  ev.push({ t: TM.half[0], kind: "rustle", dur: TM.half[1] - TM.half[0] });
  ev.push({ t: TM.half[1] - 0.04, kind: "flapDown" });
  ev.push({ t: TM.acc1[0], kind: "spring", dur: TM.acc3[1] - TM.acc1[0] });
  // crease snaps: each accordion crease snaps when its outBack passes the rest angle (u ~ 0.62 / 0.70)
  ev.push({ t: lerp(TM.acc1[0], TM.acc1[1], 0.6), kind: "snap", k: 1 });
  ev.push({ t: lerp(TM.acc1[0], TM.acc1[1], 0.68), kind: "snap", k: 2 });
  ev.push({ t: lerp(TM.acc3[0], TM.acc3[1], 0.72), kind: "snap", k: 3 });
  ev.push({ t: TM.tilt[1] - 0.1, kind: "settle" });
  ev.push({ t: TM.pin.t0, kind: "pinFall", dur: TM.pin.tl - TM.pin.t0 });
  ev.push({ t: TM.pin.tl, kind: "pin" });
  ev.push({ t: TM.ring[0] + 0.02, kind: "ring" });
  ev.push({ t: TM.pen.t0, kind: "penIn" });
  ev.push({ t: TM.pen.td, kind: "squeak", dur: TM.pen.te - TM.pen.td });
  ev.push({ t: TM.pen.te + 0.02, kind: "loopDone" });
  ev.push({ t: TM.lift[0], kind: "liftOff", dur: TM.lift[1] - TM.lift[0] });
  ev.push({ t: TM.rhalf[0], kind: "foldSwish", dur: TM.rhalf[1] - TM.rhalf[0] });
  for (const [k, w] of [["rhalf", TM.rhalf], ["r1", TM.r1], ["r2", TM.r2], ["r3", TM.r3]]) ev.push({ t: w[1] - 0.02, kind: "foldSnap", k });
  ev.push({ t: TM.land.tl, kind: "packetLand" });
  ev.push({ t: TM.land.tl + 0.12, kind: "hero" });
  return ev.sort((a, b) => a.t - b.t);
}
export const EVENTS = planEvents();

// ------------------------------------------------------------------------------------------------ checks (Node)
/** min world height of every panel corner and bend vertex over [0, 15] (must be >= ~0: nothing under the table) */
export function tableCheck(dt = 1 / 60, t1 = 15) {
  let worst = { y: Infinity, t: 0, i: -1 };
  for (let t = 0; t <= t1 + 1e-9; t += dt) {
    const M = matricesAt(t);
    for (const p of PANELS) for (const q of panelCorners(M, p.i)) if (q[1] < worst.y) worst = { y: q[1], t, i: p.i };
  }
  return worst;
}
/** pairwise panel interpenetration: shrunken mid-plane rectangles, edge-vs-rectangle crossings + same-layer overlap */
export function penetrationCheck(dt = 1 / 60, t1 = 15, shrink = 0.004) {
  const hits = [];
  for (let t = 0; t <= t1 + 1e-9; t += dt) {
    const M = matricesAt(t);
    const rect = PANELS.map((p) => {
      const c = [[p.u0 + shrink, p.v0 + shrink], [p.u1 - shrink, p.v0 + shrink], [p.u1 - shrink, p.v1 - shrink], [p.u0 + shrink, p.v1 - shrink]].map((q) => apply(M[p.i], [q[0], q[1], 0]));
      const o = c[0], eu = sub(c[1], c[0]), ev = sub(c[3], c[0]);
      return { c, o, eu, ev, n: nrm(cross(eu, ev)), lu: dot(eu, eu), lv: dot(ev, ev), mid: apply(M[p.i], [(p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2, 0]) };
    });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      if (i === j) continue;
      const A = rect[i], B = rect[j];
      const inside = (q) => { const r = sub(q, B.o), a = dot(r, B.eu) / B.lu, b = dot(r, B.ev) / B.lv; return a > 0 && a < 1 && b > 0 && b < 1; };
      let hit = false;
      for (let e = 0; e < 4 && !hit; e++) {
        const p = A.c[e], q = A.c[(e + 1) % 4];
        const dp = dot(sub(p, B.o), B.n), dq = dot(sub(q, B.o), B.n);
        if ((dp > 1e-7 && dq < -1e-7) || (dp < -1e-7 && dq > 1e-7)) {
          const f = dp / (dp - dq), x = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
          if (inside(x)) hit = true;
        }
      }
      if (!hit) for (const q of [...A.c, A.mid]) { const d = Math.abs(dot(sub(q, B.o), B.n)); if (d < 0.45 * T && inside(q)) { hit = true; break; } }
      if (hit) hits.push({ t: Math.round(t * 1000) / 1000, i, j });
    }
  }
  return hits;
}

/** short fingerprint of the planner's key discrete results (towns, edges, route) — compared in Node and the page */
export function fingerprint() {
  let h = 2166136261 >>> 0;
  const add = (v) => { const s = (Math.round(v * 1e5) | 0) >>> 0; h ^= s; h = Math.imul(h, 16777619) >>> 0; };
  for (const q of MAP.towns) { add(q.p[0]); add(q.p[1]); add(q.kind); }
  for (const e of MAP.edges) { add(e.a); add(e.b); add(e.cls); add(e.len); }
  for (const n of MAP.route.nodes) add(n);
  add(MAP.route.length); add(HILITE.length);
  return h.toString(16).padStart(8, "0");
}
