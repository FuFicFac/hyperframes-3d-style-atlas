// styles/bauhaus/form-plan.js — the bauhaus planner. Pure, Node-safe: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound + framing gate), so both read ONE plan.
//
// World: y = 0 is the table top, z = 0 the wall (facing +z), +x to the right as seen from the front.
// Pieces (local origin of each = bottom centre unless noted):
//   cube    side s; sphere r on a flat disc (rd, hd) = one group; prism = equilateral triangle (side a, apex up) extruded L
//   along its local z; barA = the long black bar, local origin at its RIGHT END, bottom edge (it extends along -x, so a
//   rotation z = -alpha lifts its left end and the bar pivots on that edge); barB = the post, a black bar whose local
//   origin is its RIGHT end, bottom edge (it lies along -x; a rotation z = -90 degrees stands it up); ring = a white
//   quarter-annulus in the xy plane, local origin at the annulus centre, arc from -135 to -45 degrees (a bowl), so it
//   stands and rocks on its outer arc.
//
// 1. solveComposition(F): the final stack, solved: the cube; the sphere on its disc a clear gap to the cube's right; the
//    prism on the cube, shifted right a little; the post standing upright just right of the ring; the long bar at a
//    fixed lean whose underside is TANGENT to the sphere, whose top end lands exactly on the prism's right sloped face
//    and whose foot rests on the quarter-ring's inner arc (the ring is placed to suit). Asserted: the face contact lies
//    on the face, the bar clears the cube's corner, the foot's upper corner sits in the ring's hollow, nothing crowds.
// 2. createPlan(cfg): one keyframe table (positions + Euler rotations per piece, eased, closed form), a prism hop arc, the
//    bar's pivot rise, the ring's drop + damped rocking (rolling without slipping on its arc), visibility per piece, the
//    camera as a closed-form function of t (shots fitted with kit/framing.fitShot, then interpolated in azimuth,
//    elevation, target, frame height and log tan(fov/2): a dolly zoom keeps the frame height while the fov narrows),
//    the sound events, wall-shadow projections and a fingerprint.
import { clamp, lerp, ease } from "../../kit/time.js";
import { fitShot, projectPoint, cameraBasis } from "../../kit/framing.js";

const D2R = Math.PI / 180;
const easeOf = (e) => (typeof e === "function" ? e : ease[e] ?? ease.inOutCubic);
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

/** keyLightDir(spec) -> unit vector from the scene TOWARD the key light (spec.lights id "key": position - target). */
export function keyLightDir(spec) {
  const k = spec.lights.find((l) => l.id === "key");
  return norm3([k.position[0] - k.target[0], k.position[1] - k.target[1], k.position[2] - k.target[2]]);
}

/** shadowOnWall(p, L) -> where p's key shadow lands on the wall plane z = 0 (straight projection along -L). */
export function shadowOnWall(p, L) {
  const k = p[2] / L[2];
  return [p[0] - k * L[0], p[1] - k * L[1], 0];
}

/** rotateXYZ(v, [rx, ry, rz]) -> v rotated like a three.js Euler "XYZ" (matrix Rx·Ry·Rz applied to v). */
export function rotateXYZ(v, r) {
  let [x, y, z] = v;
  if (r[2]) { const c = Math.cos(r[2]), s = Math.sin(r[2]); [x, y] = [x * c - y * s, x * s + y * c]; }
  if (r[1]) { const c = Math.cos(r[1]), s = Math.sin(r[1]); [x, z] = [x * c + z * s, -x * s + z * c]; }
  if (r[0]) { const c = Math.cos(r[0]), s = Math.sin(r[0]); [y, z] = [y * c - z * s, y * s + z * c]; }
  return [x, y, z];
}

/** solveComposition(F = spec.form) -> the final balanced stack (see header). */
export function solveComposition(F) {
  const s = F.cube, r = F.sphere.r, hd = F.disc.h, a = F.prism.a, ht = (a * Math.sqrt(3)) / 2, b = F.bar.b;
  const z = F.row.z;
  const cubeX = F.stack.cubeX;
  const sphereX = cubeX + s / 2 + F.stack.sphereGap + r;   // held off-centre, a clear gap right of the cube
  const sphereY = hd + r;
  const prismX = cubeX + F.stack.prismShift;
  const al = F.bar.alpha * D2R, sa = Math.sin(al), ca = Math.cos(al), ta = Math.tan(al);
  // the long bar's underside line: through (x0, 0) with direction d = (-cos a, sin a); upward normal n = (sin a, cos a).
  // Tangent to the sphere from above: (C - (x0, 0))·n = -r.
  const x0 = sphereX + (sphereY * ca + r) / sa;
  // its top end meets the prism's right face: Q0 = right base corner, e = (-1/2, sqrt3/2) up the face, 0 <= v <= a
  const Q0 = [prismX + a / 2, s], k = Math.sqrt(3) / 2;
  const v = (x0 - (ca * Q0[1]) / sa - Q0[0]) / ((ca * k) / sa - 0.5);
  const uTop = (Q0[1] + k * v) / sa;                       // distance along the line from (x0, 0) to the top contact
  const P = [x0 - ca * uTop, sa * uTop];
  // its foot rests on the quarter-ring's inner arc, footDeg left of the bowl's bottom: the ring is placed to suit
  const R = F.ring, th = R.footDeg * D2R;
  const yF = R.ro - R.ri * Math.cos(th);
  const xF = x0 - yF / ta;
  const ringX = xF + R.ri * Math.sin(th);
  const Lb = uTop - yF / sa;
  // the post (the second black bar) stands just right of the ring, closing the composition on the right
  const postX = ringX + R.ro * Math.SQRT1_2 + F.post.gap;
  if (!(v > 0.08 * a && v < 0.92 * a)) throw new Error(`bauhaus: the bar meets the prism face at ${v.toFixed(3)} of ${a} (want inside)`);
  if (!(ta * (x0 - (cubeX + s / 2)) > s + 0.05)) throw new Error("bauhaus: the bar would cut the cube's top corner");
  if (sphereX - F.disc.r < cubeX + s / 2 + 0.1) throw new Error("bauhaus: the sphere is not clear of the cube");
  if (ringX - R.ro < sphereX + Math.max(F.disc.r, r) + 0.08) throw new Error("bauhaus: the ring crowds the sphere");
  if (postX < ringX + R.ro * Math.SQRT1_2 + 0.05) throw new Error("bauhaus: the post crowds the ring");
  { // the bar's upper end corner at the foot sits in the ring's hollow (inside the inner radius), not in the ring
    const c = [xF + b * sa, yF + b * ca];
    if (!(Math.hypot(c[0] - ringX, c[1] - R.ro) < R.ri)) throw new Error("bauhaus: the bar's foot corner cuts the ring");
  }
  return {
    s, r, hd, rd: F.disc.r, a, ht, L: F.prism.L, b, z, cubeX, sphereX, sphereY, prismX, prismY: s,
    alpha: al, x0, xF, yF, Lb, P, tangent: [sphereX + r * sa, sphereY + r * ca], faceV: v,
    ring: { ...R, x: ringX, z }, post: { len: F.post.len, x: postX }, laneBack: z - F.stack.laneBack, laneFront: z + F.stack.laneFront,
  };
}

/** localPoints(id, G) -> a few local points spanning each piece (corners / arc samples) for framing and shadows. */
export function localPoints(id, G) {
  const out = [];
  const box = (x0, y0, z0, x1, y1, z1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push([x, y, z]); };
  if (id === "cube") box(-G.s / 2, 0, -G.s / 2, G.s / 2, G.s, G.s / 2);
  else if (id === "sphere") {
    for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; out.push([G.r * Math.cos(t), G.sphereY + G.r * Math.sin(t), 0], [G.r * Math.cos(t), G.sphereY, G.r * Math.sin(t)]); }
    out.push([0, 0, 0]);
  } else if (id === "prism") {
    for (const z of [-G.L / 2, G.L / 2]) out.push([-G.a / 2, 0, z], [G.a / 2, 0, z], [0, G.ht, z]);
  } else if (id === "barA") box(-G.Lb, 0, -G.b / 2, 0, G.b, G.b / 2);
  else if (id === "barB") box(-G.post.len, 0, -G.b / 2, 0, G.b, G.b / 2); // origin = its right end, bottom edge
  else if (id === "ring") {
    for (let i = 0; i <= 8; i++) {
      const t = (-135 + (90 * i) / 8) * D2R;
      for (const R of [G.ring.ro, G.ring.ri]) for (const z of [-G.ring.d / 2, G.ring.d / 2]) out.push([R * Math.cos(t), R * Math.sin(t), z]);
    }
  }
  return out;
}

/**
 * carryPath(u, A, B, yTop) -> [x, y, z] for a lift-carry-place move (u = 0..1 over the segment): rise to yTop over
 * u 0..0.38, travel across over u 0.22..0.82, lower onto the target over u 0.7..1 (overlapped, so the corners round).
 */
export function carryPath(u, A, B, yTop) {
  const w = (a, b) => ease.inOutSine(clamp((u - a) / (b - a)));
  const c = w(0.22, 0.82);
  const y = u < 0.7 ? lerp(A[1], yTop, w(0, 0.38)) : lerp(yTop, B[1], w(0.7, 1));
  return [lerp(A[0], B[0], c), y, lerp(A[2], B[2], c)];
}

/** a keyed track: keys [{ t, p?, r?, e?, carry?, wobble? }]; p / r hold until a key changes them; e = arriving ease. */
function makeTrack(keys) {
  const K = [];
  let p = keys[0].p, r = keys[0].r ?? [0, 0, 0];
  for (const k of keys) { p = k.p ?? p; r = k.r ?? r; K.push({ ...k, p, r }); }
  return (t) => {
    if (t <= K[0].t) return { p: K[0].p, r: K[0].r };
    for (let i = 1; i < K.length; i++) {
      const A = K[i - 1], B = K[i];
      if (t < B.t) {
        const u = (t - A.t) / (B.t - A.t), e = easeOf(B.e)(u);
        const P = B.carry != null ? carryPath(u, A.p, B.p, B.carry) : [lerp(A.p[0], B.p[0], e), lerp(A.p[1], B.p[1], e), lerp(A.p[2], B.p[2], e)];
        const R = [lerp(A.r[0], B.r[0], e), lerp(A.r[1], B.r[1], e), lerp(A.r[2], B.r[2], e)];
        if (B.wobble) R[2] += B.wobble * Math.sin(Math.PI * clamp((u - 0.22) / 0.6));
        return { p: P, r: R };
      }
    }
    const Z = K[K.length - 1];
    return { p: Z.p, r: Z.r };
  };
}

/**
 * createPlan({ spec, T, shots }) -> plan
 *   T: the timing table (seconds), see the demo's scene.config.js.
 *   shots: [{ t, az (deg), el (deg), fov, subject: "row"|"flat"|"bars"|"stack"|"hero", fill, window, align, e, push }]
 * plan = { G, L, T, poseAt(id, t), visibleAt(id, t), camAt(t), events, worldPoints(id, t), shadowPoints(id, t), shots, fingerprint }
 */
export function createPlan({ spec, T, shots }) {
  const F = spec.form;
  const G = solveComposition(F);
  const L = keyLightDir(spec);
  const z = G.z, s = G.s;
  const row = { cube: [F.row.cubeX, 0, z], sphere: [G.sphereX, 0, z], prism: [F.row.prismX, 0, z] };
  const zBack = G.laneBack, zFront = G.laneFront;

  const tracks = {
    cube: makeTrack([
      { t: T.cubeIn[0], p: [F.row.cubeX - T.enter, 0, z], r: [0, 0.95, 0] },
      { t: T.cubeIn[1], p: row.cube, r: [0, 0.5, 0], e: "outCubic" },
      { t: T.turnCube[0] },
      { t: T.turnCube[1], r: [0, 0, 0], e: "inOutCubic" },
      { t: T.cubeStack[0] },
      { t: T.cubeStack[1], p: [G.cubeX, 0, z], e: "inOutCubic" },
    ]),
    sphere: makeTrack([
      { t: T.sphereIn[0], p: [G.sphereX, 0, z - 1.3 * T.enter] },  // from the back, toward the viewer
      { t: T.sphereIn[1], p: row.sphere, e: "outCubic" },
    ]),
    prism: makeTrack([
      { t: T.prismIn[0], p: [F.row.prismX + T.enter, 0, z], r: [0, Math.PI / 2, 0] },
      { t: T.prismIn[1], p: row.prism, e: "outCubic" },
      { t: T.turnPrism[0] },
      { t: T.turnPrism[1], r: [0, 0, 0], e: "inOutCubic" },
      { t: T.prismHop[0] },
      { t: T.prismHop[1], p: [G.prismX, G.prismY, z], carry: G.prismY + T.carryLift, wobble: 0.07 },
    ]),
    // the long bar: slides in flat in the back lane, lifts its foot to the ring's height while it leans up, slides forward
    barA: makeTrack([
      { t: T.barAIn[0], p: [G.xF + 3.8, 0, zBack], r: [0, 0, 0] },
      { t: T.barAIn[1], p: [G.xF, 0, zBack], e: "outCubic" },
      { t: T.barRise[0] },
      { t: T.barRise[1], p: [G.xF, G.yF, zBack], r: [0, 0, -G.alpha], e: "inOutCubic" },
      { t: T.barSlide[0] },
      { t: T.barSlide[1], p: [G.xF, G.yF, z], e: "inOutCubic" },
    ]),
    // the post: slides in flat in the front lane from the left, stands up about its right end, slides back beside the ring
    barB: makeTrack([
      { t: T.barBIn[0], p: [G.post.x - 4.4, 0, zFront], r: [0, 0, 0] },
      { t: T.barBIn[1], p: [G.post.x, 0, zFront], e: "outCubic" },
      { t: T.postUp[0] },
      { t: T.postUp[1], r: [0, 0, -Math.PI / 2], e: "inOutCubic" },
      { t: T.postIn[0] },
      { t: T.postIn[1], p: [G.post.x, 0, z], e: "inOutCubic" },
    ]),
  };
  // the ring: a drop (accelerating) landing tilted by phi0, then rocking on its outer arc, rolling without slipping:
  // phi(tau) = phi0 e^(-tau/decay) cos(2 pi tau / period) x a fade that makes it exactly 0 at T.ring.settle (the long
  // bar's foot lands in it after that); centre x = x0 - ro * phi, centre height = ro.
  const RG = G.ring, RK = T.ring;
  const ringPose = (t) => {
    const land = RK.drop[1];
    if (t < land) {
      const u = clamp((t - RK.drop[0]) / (land - RK.drop[0]));
      const y = RG.ro + RK.height * (1 - ease.inQuad(u));
      return { p: [RG.x - RG.ro * RK.phi0, y, RG.z], r: [0, 0, RK.phi0] };
    }
    const tau = t - land;
    const fade = 1 - ease.inOutSine(clamp((t - (RK.settle - RK.fade)) / RK.fade));
    const phi = RK.phi0 * Math.exp(-tau / RK.decay) * Math.cos((2 * Math.PI * tau) / RK.period) * fade;
    return { p: [RG.x - RG.ro * phi, RG.ro, RG.z], r: [0, 0, phi] };
  };
  const shows = { cube: -Infinity, sphere: -Infinity, prism: -Infinity, barA: T.barAIn[0], barB: T.barBIn[0], ring: RK.drop[0] };
  const visibleAt = (id, t) => t >= shows[id];
  const poseAt = (id, t) => (id === "ring" ? ringPose(t) : tracks[id](t));
  const IDS = ["cube", "sphere", "prism", "barA", "barB", "ring"];
  const LOCAL = Object.fromEntries(IDS.map((id) => [id, localPoints(id, G)]));
  const worldPoints = (id, t) => {
    const P = poseAt(id, t);
    return LOCAL[id].map((q) => { const w = rotateXYZ(q, P.r); return [w[0] + P.p[0], w[1] + P.p[1], w[2] + P.p[2]]; });
  };
  const shadowPoints = (id, t) => worldPoints(id, t).map((p) => shadowOnWall(p, L));
  const live = (t, ids = IDS) => ids.filter((id) => visibleAt(id, t));

  // ---------------------------------------------------------------- the stack never interpenetrates (sampled asserts)
  {
    // the prism's hop clears the sphere's top
    for (let t = T.prismHop[0]; t <= T.prismHop[1]; t += 0.01) {
      const p = poseAt("prism", t).p;
      const over = Math.abs(p[0] - G.sphereX) < G.a / 2 + G.r;
      if (over && p[1] < G.sphereY + G.r + 0.04) throw new Error(`bauhaus: prism hop grazes the sphere at t=${t.toFixed(2)}`);
    }
    // the long bar rises behind the solids (its z stays behind them until it has reached its lean)
    if (!(T.barRise[1] <= T.barSlide[0] + 0.06)) throw new Error("bauhaus: the bar must reach its lean before it slides forward");
    const halfDepth = Math.max(G.s, G.L, 2 * G.r, 2 * G.rd) / 2;
    if (zBack + G.b / 2 > z - halfDepth - 0.02) throw new Error("bauhaus: the back lane is not behind the solids");
    if (zFront - G.b / 2 < z + halfDepth + 0.02) throw new Error("bauhaus: the front lane is not in front of the solids");
    if (zFront + G.b / 2 > F.table.d - 0.02) throw new Error("bauhaus: the front lane is off the table");
    if (!(T.cubeStack[1] <= T.barSlide[0] && T.prismHop[1] <= T.barSlide[0])) throw new Error("bauhaus: the bar arrives before the stack is in place");
    // the post slides back into the composition lane only once the ring has landed beside it
    if (!(RK.drop[1] <= T.postIn[0])) throw new Error("bauhaus: the post slides back before the ring has landed");
    // the ring is still (phi exactly 0) before the bar's foot reaches its lane
    if (!(RK.settle <= T.barSlide[0] + 0.25 * (T.barSlide[1] - T.barSlide[0]))) throw new Error("bauhaus: the ring is still rocking when the bar arrives");
    // the rocking ring never reaches the post (sampled from the moment the post is back in the ring's lane)
    for (let t = T.postIn[0]; t <= RK.settle + 0.05; t += 0.01) {
      const mx = Math.max(...worldPoints("ring", t).map((q) => q[0]));
      if (mx > G.post.x - 0.01) throw new Error(`bauhaus: the rocking ring touches the post at t=${t.toFixed(2)}`);
    }
    const ringX0 = RG.x - RG.ro * (1 + Math.abs(RK.phi0)), discX1 = G.sphereX + Math.max(G.rd, G.r);
    if (!(ringX0 > discX1)) throw new Error("bauhaus: the rocking ring would touch the disc");
  }

  // ---------------------------------------------------------------- camera
  const subjectAt = (name) => {
    const pts = [];
    const add = (id, t, withShadow) => { pts.push(...worldPoints(id, t)); if (withShadow) pts.push(...shadowPoints(id, t)); };
    if (name === "row") { const t = T.cubeIn[1] + 0.01; for (const id of ["cube", "sphere", "prism"]) add(id, t, false); }
    else if (name === "flat") { const t = T.turnPrism[1] + 0.01; for (const id of ["cube", "sphere", "prism"]) add(id, t, true); }
    else if (name === "bars" || name === "bars+carry") {
      const t = T.barBIn[1] + 0.01;
      for (const id of ["cube", "sphere", "prism", "barA", "barB"]) add(id, t, false);
      if (name === "bars+carry") { add("prism", (T.prismHop[0] + T.prismHop[1]) / 2, false); add("barB", T.postUp[1] + 0.01, false); }
    }
    else if (name === "stack") { const t = 14.9; for (const id of IDS) add(id, t, false); }
    else if (name === "hero") { const t = 14.9; for (const id of IDS) add(id, t, true); }
    return pts;
  };
  const SH = shots.map((o) => {
    const k = fitShot(subjectAt(o.subject), { azimuth: o.az * D2R, elevation: o.el * D2R, fov: o.fov, window: o.window, fill: o.fill ?? 1, align: o.align ?? [0, 0] });
    let target = k.target, dist = k.dist;
    if (o.pivotZ != null) {
      // slide the target along the view axis to depth pivotZ: the same picture, but later orbits turn about that depth
      const dir = [Math.sin(o.az * D2R) * Math.cos(o.el * D2R), Math.sin(o.el * D2R), Math.cos(o.az * D2R) * Math.cos(o.el * D2R)];
      const m = (o.pivotZ - target[2]) / dir[2];
      target = [target[0] + dir[0] * m, target[1] + dir[1] * m, target[2] + dir[2] * m];
      dist -= m;
    }
    const H = 2 * dist * Math.tan((o.fov * Math.PI) / 360) * (o.push ?? 1);
    return { t: o.t, e: o.e ?? "inOutCubic", az: o.az * D2R, el: o.el * D2R, fov: o.fov, target, H, subject: o.subject };
  });
  const camFrom = (az, el, fov, target, H) => {
    const d = H / 2 / Math.tan((fov * Math.PI) / 360);
    const dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    return { pos: [target[0] + dir[0] * d, target[1] + dir[1] * d, target[2] + dir[2] * d], target: [...target], fov, dist: d };
  };
  const lt = (fov) => Math.log(Math.tan((fov * Math.PI) / 360));
  const camAt = (t) => {
    if (t <= SH[0].t) { const A = SH[0]; return camFrom(A.az, A.el, A.fov, A.target, A.H); }
    for (let i = 1; i < SH.length; i++) {
      const A = SH[i - 1], B = SH[i];
      if (t < B.t) {
        const e = easeOf(B.e)((t - A.t) / (B.t - A.t));
        const fov = (Math.atan(Math.exp(lerp(lt(A.fov), lt(B.fov), e))) * 360) / Math.PI;
        const tg = [lerp(A.target[0], B.target[0], e), lerp(A.target[1], B.target[1], e), lerp(A.target[2], B.target[2], e)];
        return camFrom(lerp(A.az, B.az, e), lerp(A.el, B.el, e), fov, tg, lerp(A.H, B.H, e));
      }
    }
    const Z = SH[SH.length - 1];
    return camFrom(Z.az, Z.el, Z.fov, Z.target, Z.H);
  };

  // ---------------------------------------------------------------- events (sound)
  const events = [
    { t: T.cubeIn[0], kind: "slide", shape: "cube", dur: T.cubeIn[1] - T.cubeIn[0] },
    { t: T.cubeIn[1], kind: "arrive", shape: "cube" },
    { t: T.sphereIn[0], kind: "slide", shape: "sphere", dur: T.sphereIn[1] - T.sphereIn[0] },
    { t: T.sphereIn[1], kind: "arrive", shape: "sphere" },
    { t: T.prismIn[0], kind: "slide", shape: "prism", dur: T.prismIn[1] - T.prismIn[0] },
    { t: T.prismIn[1], kind: "arrive", shape: "prism" },
    { t: T.turnCube[1], kind: "turn", shape: "cube" },
    { t: T.turnPrism[1], kind: "turn", shape: "prism" },
    { t: T.flat, kind: "flat" },
    { t: T.barAIn[0], kind: "barSlide", dur: T.barAIn[1] - T.barAIn[0], n: 0 },
    { t: T.barAIn[1], kind: "barStop", n: 0 },
    { t: T.barBIn[0], kind: "barSlide", dur: T.barBIn[1] - T.barBIn[0], n: 1 },
    { t: T.barBIn[1], kind: "barStop", n: 1 },
    { t: T.cubeStack[1], kind: "stack", shape: "cube" },
    { t: T.prismHop[0], kind: "lift", shape: "prism", dur: T.prismHop[1] - T.prismHop[0] },
    { t: T.prismHop[1], kind: "stack", shape: "prism" },
    { t: T.postUp[1], kind: "postUp" },
    { t: T.postIn[1], kind: "postIn" },
    { t: T.barRise[1], kind: "barLean" },
    { t: T.barSlide[1], kind: "stack", shape: "sphere" },
    { t: RK.drop[1], kind: "ringLand" },
    // the rocking ring: a soft knock at each of its first swings (every half period), quieter each time
    ...[1, 2, 3].map((k) => ({ t: RK.drop[1] + (k * RK.period) / 2, kind: "ringRock", k })),
    { t: T.chord, kind: "chord" },
    { t: T.hero, kind: "hero" },
  ].sort((a, b) => a.t - b.t);

  const plan = { G, L, T, IDS, poseAt, visibleAt, camAt, worldPoints, shadowPoints, live, events, shots: SH, subjectAt };
  plan.fingerprint = (duration = 15) => {
    let h = 2166136261 >>> 0;
    const mix = (v) => { const str = String(Math.round(v * 1e4)); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
    for (const e of events) mix(e.t);
    mix(G.x0); mix(G.xF); mix(G.yF); mix(G.Lb); mix(G.faceV); mix(G.ring.x);
    for (let t = 0; t <= duration + 1e-9; t += 0.25) {
      for (const id of IDS) { const P = poseAt(id, t); P.p.forEach(mix); P.r.forEach(mix); mix(visibleAt(id, t) ? 1 : 0); }
      const c = camAt(t); c.pos.forEach(mix); mix(c.fov);
    }
    return h.toString(16).padStart(8, "0");
  };
  return plan;
}

/**
 * frameCheck(plan, regions, { duration, dt, aspect, window, keepOut }) -> { ok, fails, spans }
 *   The kit's framingReport replays rig KEYS; this camera is a closed-form function, so the same test is replayed here
 *   with kit/framing.projectPoint: every required region (points at t) must stay inside `window` (NDC, y up) and its
 *   projected box must not overlap any keepOut rectangle.
 */
export function frameCheck(plan, regions, o = {}) {
  const { duration = 15, dt = 1 / 30, aspect = 16 / 9 } = o;
  const win = { x0: -0.95, x1: 0.95, y0: -0.95, y1: 0.95, ...(o.window ?? {}) };
  const fails = [];
  const n = Math.round(duration / dt);
  for (let i = 0; i <= n; i++) {
    const t = +(i * dt).toFixed(6);
    const cam = plan.camAt(t);
    cam._basis = cameraBasis(cam);
    for (const r of regions) {
      if (t < (r.from ?? -Infinity) || t > (r.to ?? Infinity)) continue;
      const pts = r.pts(t);
      if (!pts.length) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { const [x, y] = projectPoint(cam, p, { aspect }); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = { ...win, ...(r.window ?? {}) };
      const over = Math.max(w.x0 - x0, x1 - w.x1, w.y0 - y0, y1 - w.y1);
      if (over > 0) fails.push({ t, id: r.id, reason: "window", over: +over.toFixed(3) });
      for (const k of o.keepOut ?? []) {
        if (r.keepOut === false) continue;
        if (x1 > k.x0 && x0 < k.x1 && y1 > k.y0 && y0 < k.y1) fails.push({ t, id: r.id, reason: `keepOut:${k.id}`, over: +Math.min(x1 - k.x0, k.x1 - x0, y1 - k.y0, k.y1 - y0).toFixed(3) });
      }
    }
  }
  const spans = [];
  for (const f of fails) {
    const sp = spans.find((s) => s.id === f.id && s.reason === f.reason && f.t - s.to <= dt * 1.5 + 1e-9);
    if (sp) { sp.to = f.t; sp.worst = Math.max(sp.worst, f.over); } else spans.push({ id: f.id, reason: f.reason, from: f.t, to: f.t, worst: f.over });
  }
  return { ok: fails.length === 0, fails, spans };
}
