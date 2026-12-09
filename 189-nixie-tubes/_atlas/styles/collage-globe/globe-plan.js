// styles/collage-globe/globe-plan.js — the planner for "Collage globe" (an engraved paper globe glued from twelve gores,
// turning on a wooden stand, with red tape bands, pin flags, cut-out letters and felt-pen marks). Node-safe: no THREE,
// no window, no DOM. Imports only kit/time.js, kit/noise.js and the style's own copy of world-outline.js.
// scene.config.js imports it for the camera, the bands, the flags, the framing gates and the SCORE; style.js imports it
// for the picture, so sound and picture read the same tables.
//
// Globe-local frame (the spinning paper ball, radius 1): P(lon, lat) = (cos lat sin lon, sin lat, cos lat cos lon), so
// lon 0 faces +Z, east (+lon) runs counter-clockwise seen from the north pole, north = +Y. In the world the ball sits in
// a TILT frame (rotation.z = -tilt: the north pole leans toward +X) and SPINS inside it (rotation.y = spin, eastward,
// as the Earth turns). These are the exact operations three.js applies, written out here so Node can replay them.
//
//   makeGlobe(o)               -> frame: spinAt(t), toWorld(p, t), dirToLocal(d, t), facing(camPos, t), basisToLocal
//   goreOf(lon) / seamDist     -> which gore a longitude is on, the metric distance to its seam
//   bakeSphereField(o)         -> equirectangular grid: metric distance to the coast (deg, + at sea), hatch angle
//   bandPlan(circles, globe, camAt)  -> per circle: start longitude (the head crosses the front at mid-draw), reveal, head
//   flagPlan(bands, globe, camBasisAt, o) -> per flag: pin entry, pin axis, flag axes (faces the camera when it lands)
//   squaresPlan(groups, o)     -> cut-out "ransom note" squares {ch, face, paper, angle, x, y, size, land}
//   sphereStrokes(defs, o)     -> felt-pen polylines on the ball (lon/lat in, unit vectors out) with reveal times
//   monotoneCurve(keys)        -> f(t): monotone cubic through [[t, v], ...]
//   fingerprint(obj)           -> short hash for Node/Chrome agreement
import { rng, clamp, hashString } from "../../kit/time.js";
import { valueNoise2 } from "../../kit/noise.js";
import { LAND, WATER } from "./world-outline.js";

export const D2R = Math.PI / 180;
export const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const vec = { dot, cross, norm, add };

// ------------------------------------------------------------------------------------------------ sphere coordinates
/** unit vector (times r) of a longitude / latitude in degrees, in the globe-local frame */
export function lonLatToVec(lon, lat, r = 1) {
  const a = lon * D2R, b = lat * D2R;
  return [r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a)];
}
/** [lon, lat] in degrees of a (not necessarily unit) local vector */
export function vecToLonLat(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [Math.atan2(v[0], v[2]) / D2R, Math.asin(clamp(v[1] / l, -1, 1)) / D2R];
}
/** local east / north unit tangents at (lon, lat) */
export function tangents(lon, lat) {
  const a = lon * D2R, b = lat * D2R;
  return { east: [Math.cos(a), 0, -Math.sin(a)], north: [-Math.sin(b) * Math.sin(a), Math.cos(b), -Math.sin(b) * Math.cos(a)] };
}

// ------------------------------------------------------------------------------------------------ the gores
/**
 * The ball is covered by `n` gores (lens-shaped strips, pole to pole) whose seams run along meridians at
 * seam0 + k * 360/n, plus two round polar caps beyond |lat| = capLat. goreOf(lon) -> { k, centre } (centre lon of the gore).
 */
export function goreOf(lon, { n = 12, seam0 = 15 } = {}) {
  const w = 360 / n, c0 = seam0 + w / 2;
  const k = Math.floor((wrap180(lon - seam0) + 180) / w);
  const centre = wrap180(c0 + k * w - 180);
  return { k: ((k % n) + n) % n, centre };
}
/** metric distance (degrees of great circle, approx.) from (lon, lat) to the nearest gore seam */
export function seamDist(lon, lat, o = {}) {
  const w = 360 / (o.n ?? 12), g = goreOf(lon, o);
  return (w / 2 - Math.abs(wrap180(lon - g.centre))) * Math.cos(lat * D2R);
}

// ------------------------------------------------------------------------------------------------ the globe frame
/**
 * makeGlobe({ centre, R = 1, tilt = 23.4, tiltAz = 0, spin: { theta0, v0, v1, tau } }) -> globe
 *   spinAt(t): degrees, closed form theta0 + v1 t + (v0 - v1) tau (1 - e^(-t/tau)): starts at v0 deg/s, eases toward
 *   v1 deg/s, never stops. The axis leans `tilt` deg from the vertical toward the direction `tiltAz` deg round from +X
 *   toward -Z (0: straight to the right; 45: right and away from a camera on +Z). toWorld(localPoint, t) applies spin
 *   (about local +Y), the lean (about Z by -tilt), the lean's direction (about world Y by tiltAz), then R and the centre
 *   — exactly the THREE groups: lean (rotation.y = tiltAz) > tilt (rotation.z = -tilt) > spin (rotation.y = spin).
 */
export function makeGlobe({ centre = [0, 1.62, 0], R = 1, tilt = 23.4, tiltAz = 0, spin = {} } = {}) {
  const { theta0 = 0, v0 = 24, v1 = 11, tau = 2.2 } = spin;
  const ta = -tilt * D2R, ct = Math.cos(ta), st = Math.sin(ta), ga = tiltAz * D2R;
  const spinAt = (t) => theta0 + v1 * t + (v0 - v1) * tau * (1 - Math.exp(-t / tau));
  const spinRate = (t) => v1 + (v0 - v1) * Math.exp(-t / tau);
  // three: Ry(th) = [[c,0,s],[0,1,0],[-s,0,c]];  Rz(a) = [[c,-s,0],[s,c,0],[0,0,1]]
  const rotY = (p, th) => { const c = Math.cos(th), s = Math.sin(th); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const rotZ = (p, c, s) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
  const toTilt = (p, t) => rotY(rotZ(rotY(p, spinAt(t) * D2R), ct, st), ga);
  const fromTilt = (d, t) => rotY(rotZ(rotY(d, -ga), ct, -st), -spinAt(t) * D2R);
  return {
    centre, R, tilt, tiltAz, spinAt, spinRate,
    /** world point of a local point (unit-ball units) at time t */
    toWorld(p, t) { const q = toTilt(p, t); return [centre[0] + q[0] * R, centre[1] + q[1] * R, centre[2] + q[2] * R]; },
    /** world direction of a local direction */
    dirToWorld: (d, t) => toTilt(d, t),
    /** local direction of a world direction */
    dirToLocal: (d, t) => fromTilt(d, t),
    /** north pole and the axis in the world (tilt frame only; it does not depend on t) */
    axis: () => rotY(rotZ([0, 1, 0], ct, st), ga),
    /** { lon, lat, dir } of the point of the ball nearest the camera (local frame) */
    facing(camPos, t) {
      const d = norm([camPos[0] - centre[0], camPos[1] - centre[1], camPos[2] - centre[2]]);
      const l = fromTilt(d, t), [lon, lat] = vecToLonLat(l);
      return { lon, lat, dir: l };
    },
  };
}

// ------------------------------------------------------------------------------------------------ bands and flags
/**
 * bandPlan(circles, globe, camPosAt, { past = 35 }) -> bands
 *   circles: [{ id, name, lat, start, dur, deg }]. Each band is laid round its circle of latitude by longitude at an even
 *   speed (360 deg in `dur`), eastward, starting on the far side: its head comes round the left limb at a quarter of the
 *   draw, crosses the front at the half (`mid`), leaves round the right limb and closes on the far side. The start
 *   longitude is chosen so the head passes the point nearest the camera exactly at `mid`, given the spin and the camera.
 *   band = { ...circle, mid, close, land (when the head is `past` deg beyond the front: the flag goes in behind it),
 *            lonFront (head longitude at mid), lonStart, reveal(t) -> laid length (deg, 0..360), head(t) -> head lon }
 */
export function bandPlan(circles, globe, camPosAt, { past = 35 } = {}) {
  return circles.map((c) => {
    const mid = +(c.start + c.dur / 2).toFixed(3), close = +(c.start + c.dur).toFixed(3);
    const f = globe.facing(camPosAt(mid), mid);
    const lonFront = f.lon, lonStart = wrap180(lonFront - 180);
    const reveal = (t) => 360 * clamp((t - c.start) / c.dur, 0, 1);
    return {
      ...c, mid, close, land: +(c.start + c.dur * (0.5 + past / 360)).toFixed(3), lonFront, lonStart,
      reveal, head: (t) => wrap180(lonStart + reveal(t)),
    };
  });
}

/**
 * flagPlan(bands, globe, camAt, { land, view = 52, views: { id: view }, lean = .3, leans: { id: lean }, delays: { id: s },
 *                                 minDl: { id: deg }, maxTilt = .45, maxTilts: { id: tilt }, pin: { len, r }, flag: { w, h, gap }, clear = 1.025 }) -> flags
 *   camAt(t) -> { pos, right, up } (world). For each band one pin flag lands at the band's `land` time (+ delays). The pin
 *   goes into the band on the LEFT of the ball as the camera sees it at landing (where the surface normal is `view` deg
 *   from the line of sight) and lies in the picture plane (perpendicular to the line of sight), pointing out to the left
 *   (blended with the outward direction by `lean`), so the paper flag hanging from it faces the camera when it lands.
 *   The flag hangs toward the middle of the ball as the camera sees it (below the pin when the pin goes in above the
 *   middle); where that would dip the paper into the curved surface, the pin is tilted toward the camera by the smallest
 *   step (`tilt`, 0..0.8) that keeps every sampled point of the flag at least `clear` radii from the centre.
 *   Everything is returned in the LOCAL frame (the flag turns with the ball afterwards).
 *   flag = { id, name, deg, lat, lon, land, entry, axis, x, y, z (flag axes: x = text direction, y = up, z = normal),
 *            hang (-1: below the pin, +1: above it), tilt, clearance }
 */
export function flagPlan(bands, globe, camAt, o = {}) {
  const { delays = {}, leans = {}, views = {}, clear = 1.025 } = o;
  const PL = o.pin?.len ?? 0.66, FW = o.flag?.w ?? 0.52, FH = o.flag?.h ?? 0.29, FG = o.flag?.gap ?? 0.05, RB = o.r ?? 1.004;
  return bands.map((b) => {
    const lean = leans[b.id] ?? o.lean ?? 0.3, view = views[b.id] ?? o.view ?? 52;
    const land = +((b.land ?? b.close) + (delays[b.id] ?? o.land ?? 0)).toFixed(3);
    const cam = camAt(land);
    const c = globe.facing(cam.pos, land).dir;
    const right = norm(globe.dirToLocal(cam.right, land)), up = norm(globe.dirToLocal(cam.up, land));
    const [lonC, latC] = vecToLonLat(c);
    // longitude on the band where the normal makes `view` degrees with the line of sight, on the left (west) side
    const sl = Math.sin(b.lat * D2R), cl = Math.cos(b.lat * D2R), sc = Math.sin(latC * D2R), cc = Math.cos(latC * D2R);
    const k = (Math.cos(view * D2R) - sl * sc) / Math.max(cl * cc, 1e-6);
    let dl = Math.max(Math.acos(clamp(k, -1, 1)) / D2R, o.minDl?.[b.id] ?? 0);   // a circle near a pole may not reach `view`
    let lon = wrap180(lonC - dl), p = lonLatToVec(lon, b.lat);
    if (dot(p, right) > 0) { lon = wrap180(lonC + dl); p = lonLatToVec(lon, b.lat); }
    // pin axis: in the picture plane, out to the left, leaning toward the outward (screen-radial) direction
    const radial = norm(add(p, c, -dot(p, c)));
    let base = norm(right.map((r, i) => -r * (1 - lean) + radial[i] * lean));
    if (dot(base, p) < 0.25) base = norm(add(base, p, 0.4));
    const toward = dot(p, up) > 0 ? -1 : 1;   // toward the middle of the ball on screen
    const frame = (tilt, hang) => {
      const axis = norm(add(base, c, tilt));
      // flag axes: z faces the camera (as far as the pin allows), x = text direction (from the pin head toward the ball)
      const xDir = norm(axis.map((v) => -v));
      let zDir = norm(add(c, axis, -dot(c, axis)));
      let yDir = cross(zDir, xDir);
      if (dot(yDir, up) < 0) { yDir = yDir.map((v) => -v); zDir = zDir.map((v) => -v); }
      // the closest approach of the flag paper to the centre of the ball (sampled over the sheet)
      let worst = Infinity;
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
        const fx = -PL + FG + (FW * i) / 8, fy = (hang * FH * j) / 4;
        const q = [0, 1, 2].map((m) => p[m] * RB + xDir[m] * fx + yDir[m] * fy);
        worst = Math.min(worst, Math.hypot(q[0], q[1], q[2]));
      }
      return { axis, xDir, yDir, zDir, worst, tilt, hang };
    };
    const search = (hang, maxTilt) => {
      let tilt = 0, F = frame(0, hang);
      while (F.worst < clear && tilt < maxTilt) { tilt = +(tilt + 0.05).toFixed(2); F = frame(tilt, hang); }
      return F;
    };
    // hang toward the middle if a modest tilt clears the surface, otherwise hang away from it (outside the ball)
    let F = search(toward, o.maxTilts?.[b.id] ?? o.maxTilt ?? 0.45);
    if (F.worst < clear) F = search(-toward, 0.8);
    return { id: b.id, name: b.name, deg: b.deg, lat: b.lat, lon, land, entry: p, axis: F.axis, x: F.xDir, y: F.yDir, z: F.zDir, hang: F.hang, tilt: F.tilt, clearance: +F.worst.toFixed(3) };
  });
}

// ------------------------------------------------------------------------------------------------ schedules
/** monotoneCurve([[t, v], ...]) -> f(t): Fritsch-Carlson monotone cubic (zero slope at the end keys), flat outside */
export function monotoneCurve(keys) {
  const n = keys.length, X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], r = a * a + b * b;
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

// ------------------------------------------------------------------------------------------------ cut-out squares
/**
 * squaresPlan(groups, { seed, faces, papers }) -> rows (laid out in a 2D frame; the scene maps it onto the desk)
 *   group = { id, lines: ["FIVE", "LINES"], x, y, size, start, step, gap = 1.06, lineGap = 1.12, align, accent: [i], tilt }
 *   row = { group, ch, i, line, face, paper ("black" | "white" | "accent"), angle (rad), x, y, size, land, rot3, spin }
 */
export function squaresPlan(groups, { seed = 185, faces, papers = ["black", "white"] } = {}) {
  const R = rng(seed), rows = [];
  for (const g of groups) {
    const lines = g.lines ?? [g.text];
    const gap = g.gap ?? 1.06, lineGap = g.lineGap ?? 1.12, tilt = ((g.tilt ?? 7) * Math.PI) / 180, jit = g.jitter ?? 0.1;
    let i = 0, lastFace = -1, lastPaper = "";
    lines.forEach((line, li) => {
      const adv = [...line].map((ch) => (ch === " " ? (g.space ?? 0.42) : 1) * g.size * gap);
      const w = adv.reduce((a, b) => a + b, 0);
      const x0 = g.align === "left" ? g.x : g.x - w / 2 + (g.indent?.[li] ?? 0) * g.size;
      let cursor = x0;
      [...line].forEach((ch, ci) => {
        const cx = cursor + adv[ci] / 2;
        cursor += adv[ci];
        if (ch === " ") return;
        let f = R.int(0, faces.length - 1);
        if (f === lastFace) f = (f + 1 + R.int(0, faces.length - 2)) % faces.length;
        lastFace = f;
        let paper = (g.accent ?? []).includes(i) ? "accent" : papers[R.int(0, papers.length - 1)];
        if (paper === lastPaper && paper !== "accent") paper = papers.find((p) => p !== lastPaper) ?? paper;
        lastPaper = paper;
        const sz = g.size * (1 + R.range(-0.07, 0.09));
        rows.push({
          group: g.id, ch, i, line: li, face: f, paper,
          angle: R.range(-tilt, tilt),
          x: cx + R.range(-jit, jit) * g.size,
          y: g.y - li * g.size * lineGap + R.range(-jit, jit) * g.size,
          size: +sz.toFixed(4),
          land: +(g.start + i * g.step).toFixed(3),
          rot3: [R.range(-0.03, 0.03), R.range(-0.03, 0.03)],
          spin: R.range(-0.5, 0.5),
        });
        i++;
      });
    });
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------ felt pen on the ball
/** centripetal Catmull-Rom through pts ([[x, y], ...]) */
function catmullRom(pts, step) {
  const P = [pts[0], ...pts, pts[pts.length - 1]], out = [];
  const tj = (ti, a, b) => ti + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) + 1e-9;
  const l2 = (a, b, wa, wb) => [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb];
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n;
      const A1 = l2(p0, p1, (t1 - t) / (t1 - t0), (t - t0) / (t1 - t0));
      const A2 = l2(p1, p2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1));
      const A3 = l2(p2, p3, (t3 - t) / (t3 - t2), (t - t2) / (t3 - t2));
      const B1 = l2(A1, A2, (t2 - t) / (t2 - t0), (t - t0) / (t2 - t0));
      const B2 = l2(A2, A3, (t3 - t) / (t3 - t1), (t - t1) / (t3 - t1));
      out.push(l2(B1, B2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
/**
 * sphereStrokes(defs, { seed }) -> strokes
 *   def = { id, pts: [[lon, lat], ...], start, dur, width (deg), wobble (deg), smooth = true }
 *   stroke = { id, pts: [[x, y, z] unit, ...], cum (deg of arc), length, start, dur, width }
 *   Smoothed in lon/lat (lon unwrapped by the caller), a little felt-pen wobble along the normal, then put on the ball.
 */
export function sphereStrokes(defs, { seed = 7 } = {}) {
  const R = rng(seed);
  return defs.map((d, k) => {
    const base = d.smooth === false ? d.pts : catmullRom(d.pts, 0.35);
    const ph = [R.range(0, 6.283), R.range(0, 6.283)], wob = d.wobble ?? 0.25;
    const cumB = [0];
    for (let i = 1; i < base.length; i++) cumB.push(cumB[i - 1] + Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]));
    const ll = base.map((p, i) => {
      const a = base[Math.max(0, i - 1)], b = base[Math.min(base.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = cumB[i];
      const w = wob * (0.6 * Math.sin(s * 0.35 + ph[0]) + 0.4 * Math.sin(s * 0.9 + ph[1]));
      return [p[0] - (dy / l) * w, p[1] + (dx / l) * w];
    });
    const pts = ll.map(([lon, lat]) => lonLatToVec(lon, lat));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.acos(clamp(dot(pts[i], pts[i - 1]), -1, 1)) / D2R);
    return { id: d.id ?? `s${k}`, pts, cum, length: cum[cum.length - 1], start: d.start, dur: d.dur, width: d.width ?? 0.7 };
  });
}

// ------------------------------------------------------------------------------------------------ the engraving field
/**
 * smoothOutline({ rounds = 2, maxSeg = 1, wobble = .07, seed = 7 }) -> { land: [{ name, pts }], water: [...] }
 *   What the engraving DRAWS from world-outline.js (the file itself stays unchanged): two rounds of corner cutting,
 *   long edges subdivided, a little hand-engraved wobble along the normal. Vertices shared by two polygons (Suez,
 *   Panama) and points on lon +-180 or the pole never move, so neighbours still meet exactly. Cached; deterministic.
 *   (Adapted from collage-atlas' voyage-plan.js.)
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

/**
 * bakeSphereField({ step = .2, pad = 12, band = 1.6, angles, smooth }) -> { w, h, step, dist: Float32Array, ang: Float32Array }
 *   An equirectangular grid (columns from lon -180, rows from lat -90, cell centres at +step/2) for the paper ball:
 *   dist = signed distance to the drawn coast in METRIC degrees (east-west steps count cos(lat) as much as north-south
 *   ones), + at sea, clamped to +-30; exact (point-segment, scaled by cos lat) within `band` of the coast, a separable
 *   Euclidean distance transform with a per-row x scale elsewhere. ang = the hatch angle of the landmass (rad), spread
 *   a few cells into the sea. The grid is padded by `pad` degrees of longitude on both sides so the wrap is seamless.
 */
export function bakeSphereField(o = {}) {
  const step = o.step ?? 0.2, pad = o.pad ?? 12, band = o.band ?? 1.6;
  const x0 = -180 - pad, y0 = -90;
  const nx = Math.round((360 + 2 * pad) / step), ny = Math.round(180 / step), N = nx * ny;
  const land = new Uint8Array(N), ang = new Float32Array(N).fill(NaN);
  const angles = o.angles ?? {};
  const ringsOf = (pts) => {
    const out = [];
    for (const off of [-360, 0, 360]) {
      const r = pts.map(([x, y]) => [x + off, y]);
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
  const OL = smoothOutline(o.smooth ?? {});
  OL.land.forEach((p, idx) => {
    const a = angleOf(p.name, idx);
    for (const r of ringsOf(p.pts)) scan(r, (c) => { land[c] = 1; ang[c] = a; });
  });
  for (const w of OL.water) for (const r of ringsOf(w.pts)) scan(r, (c) => { land[c] = 0; });

  // separable squared EDT: columns (uniform, in cells), then rows with x scaled by cos(lat) of the row
  const INF = 1e20, M = Math.max(nx, ny);
  const fL = new Float64Array(M), dL = new Float64Array(M), v = new Int32Array(M), z = new Float64Array(M + 1);
  function edt1(n, s2) {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((fL[q] + s2 * q * q) - (fL[v[k]] + s2 * v[k] * v[k])) / (2 * s2 * (q - v[k]));
      while (s <= z[k]) { k--; s = ((fL[q] + s2 * q * q) - (fL[v[k]] + s2 * v[k] * v[k])) / (2 * s2 * (q - v[k])); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; dL[q] = s2 * (q - v[k]) * (q - v[k]) + fL[v[k]]; }
  }
  const rowS2 = new Float64Array(ny);
  for (let j = 0; j < ny; j++) { const c = Math.max(0.02, Math.cos((y0 + (j + 0.5) * step) * D2R)); rowS2[j] = c * c; }
  function edt(feature) {
    const D = new Float64Array(N);
    for (let c = 0; c < N; c++) D[c] = feature(c) ? 0 : INF;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) fL[j] = D[j * nx + i];
      edt1(ny, 1);
      for (let j = 0; j < ny; j++) D[j * nx + i] = dL[j];
    }
    for (let j = 0; j < ny; j++) {
      const o2 = j * nx;
      for (let i = 0; i < nx; i++) fL[i] = D[o2 + i];
      edt1(nx, rowS2[j]);
      for (let i = 0; i < nx; i++) D[o2 + i] = dL[i];
    }
    return D;
  }
  const toLand = edt((c) => land[c] === 1), toSea = edt((c) => land[c] === 0);
  const sd = new Float32Array(N);
  for (let c = 0; c < N; c++) sd[c] = land[c] ? -(Math.sqrt(toSea[c]) - 0.5) * step : (Math.sqrt(toLand[c]) - 0.5) * step;

  // exact metric distances near the coast (segments bucketed by 2 deg; interior seams and the pole edge skipped)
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
        if (Math.abs(ya) > 89.9 && Math.abs(yb) > 89.9) continue;                                   // closing edge at the pole
        segs.push([xa, ya, xb, yb]);
      }
    }
  }
  const bs = 2, bnx = Math.ceil((nx * step) / bs), bny = Math.ceil((ny * step) / bs);
  const buckets = Array.from({ length: bnx * bny }, () => []);
  segs.forEach((sg, si) => {
    const latMax = Math.max(Math.abs(sg[1]), Math.abs(sg[3])) + band;
    const bx = band / Math.max(0.12, Math.cos(Math.min(89, latMax) * D2R));
    const xa = Math.min(sg[0], sg[2]) - bx, xb = Math.max(sg[0], sg[2]) + bx;
    const ya = Math.min(sg[1], sg[3]) - band, yb = Math.max(sg[1], sg[3]) + band;
    const i0 = Math.max(0, Math.floor((xa - x0) / bs)), i1 = Math.min(bnx - 1, Math.floor((xb - x0) / bs));
    const j0 = Math.max(0, Math.floor((ya - y0) / bs)), j1 = Math.min(bny - 1, Math.floor((yb - y0) / bs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) buckets[j * bnx + i].push(si);
  });
  for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * step, bj = Math.min(bny - 1, Math.floor((y - y0) / bs)), cl = Math.max(0.02, Math.cos(y * D2R));
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      if (Math.abs(sd[c]) > band * 1.5) continue;
      const x = x0 + (i + 0.5) * step, bi = Math.min(bnx - 1, Math.floor((x - x0) / bs));
      let best = Infinity;
      for (const si of buckets[bj * bnx + bi]) {
        const [xa, ya, xb, yb] = segs[si];
        const ax = (xa - x) * cl, ay = ya - y, dx = (xb - xa) * cl, dy = yb - ya, l2 = dx * dx + dy * dy || 1e-12;
        const u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2));
        const ex = ax + dx * u, ey = ay + dy * u, d2 = ex * ex + ey * ey;
        if (d2 < best) best = d2;
      }
      if (best < Infinity && Math.sqrt(best) < band * 1.5) sd[c] = (land[c] ? -1 : 1) * Math.sqrt(best);
    }
  }
  // spread the hatch angle a few cells into the sea (filtering never blends in a stray value at the coast)
  for (let pass = 0; pass < 4; pass++) {
    const src = ang.slice();
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i;
      if (!Number.isNaN(src[c])) continue;
      const nb = [c - 1, c + 1, c - nx, c + nx].find((q) => !Number.isNaN(src[q]));
      if (nb !== undefined) ang[c] = src[nb];
    }
  }
  // crop to lon -180..180
  const ci0 = Math.round(pad / step), w = Math.round(360 / step), h = ny;
  const dist = new Float32Array(w * h), an = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = j * nx + i + ci0, q = j * w + i;
    dist[q] = Math.max(-30, Math.min(30, sd[c]));
    an[q] = Number.isNaN(ang[c]) ? 0 : ang[c];
  }
  return { w, h, step, dist, ang: an, segs: segs.length };
}

/** landAt(lon, lat) -> true on drawn land (inland seas are water) */
export function landAt(lon, lat, ol = smoothOutline()) {
  const inPoly = (pts, x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const l = wrap180(lon);
  if (ol.water.some((w) => inPoly(w.pts, l, lat))) return false;
  return ol.land.some((p) => inPoly(p.pts, l, lat));
}

// ------------------------------------------------------------------------------------------------ misc
/** fingerprint(any JSON-able) -> 8-hex hash (Node and Chrome compute the same plan: compare these) */
export function fingerprint(obj) {
  return (hashString(JSON.stringify(obj)) >>> 0).toString(16).padStart(8, "0");
}
