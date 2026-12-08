// styles/pinhole-camera/rays.js — the planner for "Pinhole camera" (#163). Pure, Node-safe: no THREE, no window.
// Imported by style.js (picture) and by the demo's scene.config.js (camera, SCORE), so picture and sound share one plan.
//
// Geometry (metres, Y up). The box stands on a table (y = 0) and looks toward +Z. The pinhole is the origin of the
// optics: HOLE = [0, BOX.cy, 0], in the middle of the front wall. The back wall is a white screen in the plane
// z = -BOX.f, centred on the hole's axis. A scene point P maps to the screen by a straight line through the hole
// (similar triangles):  S = H + (H - P) * f / (P.z - H.z).  That is the whole mechanism: the image is rotated 180 deg
// in the screen plane (upside down AND left-right reversed in the screen's own frame).
//
// The picture uses the same maths through a virtual camera at the hole whose frustum is exactly the screen seen
// through the hole (vertical fov = 2 atan(H/2 / f), aspect W/H). Its render, sampled at (u, 1 - v) of the screen
// plane, IS the projection above (shown in style.js; checked here by projecting through that frustum, `checkFrustum`).
// Geometric blur: a hole of diameter d paints every point as a disc of diameter b = d (D + f) / D on the screen
// (D = the point's distance in front of the hole); the screen shader uses one reference distance DREF.
// Brightness: the light through the hole grows with its area, so image gain = (d / D0)^2.
import { clamp, ease, lerp, hashString } from "../../kit/time.js";

export const BOX = {
  W: 0.5,      // inner width  (screen width; 5:3 so the inside view fills a 16:9 frame)
  H: 0.3,      // inner height (screen height)
  f: 0.32,     // hole -> screen distance
  t: 0.012,    // wall thickness
};
BOX.cy = BOX.t + BOX.H / 2; // hole height above the table = screen centre height
export const HOLE = [0, BOX.cy, 0];
export const D0 = 0.002;     // reference hole diameter (m): gain 1
export const DREF = 0.95;    // reference scene distance for the blur kernel (the boat sits ~0.75-0.8 m out)
export const TAN_V = BOX.H / 2 / BOX.f;
export const TAN_H = BOX.W / 2 / BOX.f;
export const VFOV_DEG = (2 * Math.atan(TAN_V) * 180) / Math.PI;
export const ASPECT = BOX.W / BOX.H;

/** project(P) -> screen point [x, y, -f] (world) through the hole; null if P is not in front of the hole. */
export function project(P, hole = HOLE, f = BOX.f) {
  const dz = P[2] - hole[2];
  if (dz <= 1e-6) return null;
  const k = f / dz;
  return [hole[0] + (hole[0] - P[0]) * k, hole[1] + (hole[1] - P[1]) * k, hole[2] - f];
}
/** onScreen(S) -> true when the projected point lands inside the screen rectangle */
export const onScreen = (S) => !!S && Math.abs(S[0] - HOLE[0]) <= BOX.W / 2 && Math.abs(S[1] - HOLE[1]) <= BOX.H / 2;
/** screenUV(S) -> the uv of the screen plane (u right +x, v up +y) at world point S */
export const screenUV = (S) => [0.5 + (S[0] - HOLE[0]) / BOX.W, 0.5 + (S[1] - HOLE[1]) / BOX.H];
/** blur disc diameter on the screen (m) for hole diameter d and scene distance D */
export const blurDiameter = (d, D = DREF) => (d * (D + BOX.f)) / D;
/** image gain for hole diameter d (light through the hole ~ its area) */
export const gainFor = (d) => (d / D0) * (d / D0);

/** The virtual-camera check: a direction from the hole, read in a camera that looks +Z (right = -X, up = +Y) with the
 *  screen's frustum, lands at texture uv (0.5 + ndcX/2, 0.5 + ndcY/2); the screen samples that texture at (u, 1 - v).
 *  Returns the largest uv disagreement between that path and project() over a grid of scene points. */
export function checkFrustum() {
  let worst = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) for (const z of [0.5, 0.9, 1.6]) {
    const P = [lerp(-0.9, 0.9, i / 8), lerp(-0.3, 0.9, j / 8), z];
    const S = project(P);
    const d = [P[0] - HOLE[0], P[1] - HOLE[1], P[2] - HOLE[2]];
    const ndcX = -d[0] / (d[2] * TAN_H), ndcY = d[1] / (d[2] * TAN_V);
    const tex = [0.5 + ndcX / 2, 0.5 + ndcY / 2];
    const uv = screenUV(S);
    worst = Math.max(worst, Math.abs(tex[0] - uv[0]), Math.abs(tex[1] - (1 - uv[1])));
  }
  return worst;
}

// ------------------------------------------------------------------------------------------------ the outside scene
// A toy diorama on the same table: a sea strip, a red sailboat, two green hills, a curved sky backdrop with a sun disc.
export const SCENE = {
  sea: { x: [-1.35, 1.35], z: [0.36, 1.2], h: 0.018 },
  hills: [
    { c: [-0.42, 0, 1.3], r: [0.95, 0.46, 0.26], color: "hill" },
    { c: [0.55, 0, 1.4], r: [0.75, 0.32, 0.22], color: "hill2" },
  ],
  backdrop: { r: 1.62, half: 0.92, h: 1.12, cz: 0 }, // arc centred on the hole axis, radius r, +-half rad
  sun: { c: [0.4, 0.68, 1.5], r: 0.125 },
  clouds: [
    { c: [-0.55, 0.78, 1.47], s: 0.2 },
    { c: [0.92, 0.84, 1.27], s: 0.15 },
  ],
  boat: {
    from: [0.34, 0.93], to: [-0.18, 0.56], // [x, z] of the hull centre at t = 0 and t = duration (bow-first, diagonal:
                                            // its profile reads both from the box and from the side)
    hullL: 0.28, hullH: 0.065, mastH: 0.25, draft: 0.008,
  },
};
SCENE.boat.waterY = SCENE.sea.h;

/** boatPose(t, duration) -> { x, z, y, yaw, roll } (a slow straight drift + a small bob/roll, closed form) */
export function boatPose(t, duration = 15) {
  const B = SCENE.boat, u = clamp(t / duration);
  return {
    x: lerp(B.from[0], B.to[0], u),
    z: lerp(B.from[1], B.to[1], u),
    y: B.waterY - B.draft + 0.004 * Math.sin(t * 2.1),
    yaw: Math.atan2(-(B.to[1] - B.from[1]), B.to[0] - B.from[0]), // hull +x along the drift
    roll: 0.035 * Math.sin(t * 1.7 + 0.6),
  };
}
/** named points on the boat in world space (mast top, keel bottom) for a pose */
export function boatPoints(p) {
  const B = SCENE.boat;
  const loc = {
    mastTop: [0.02, B.hullH + B.mastH, 0],
    keel: [0.0, B.draft, 0], // the hull bottom at the waterline
    bow: [B.hullL / 2 + 0.03, B.hullH, 0],
  };
  const out = {};
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  for (const [k, v] of Object.entries(loc)) {
    // roll about the hull's long (x) axis, then yaw about +Y, then translate (three's Euler XYZ order on a Y-only yaw
    // child of a roll is reproduced in style.js by nesting: yaw group > roll group)
    const ry = v[1] * cr - v[2] * sr, rz = v[1] * sr + v[2] * cr;
    const x = v[0] * c + rz * s, z = -v[0] * s + rz * c;
    out[k] = [p.x + x, p.y + ry, p.z + z];
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the plan
// keys: arrays of [t, value]; values between keys follow inOutCubic. Plain data so the scene can retime it.
const keyed = (keys, t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
    if (t <= t1) return lerp(v0, v1, ease.inOutCubic((t - t0) / Math.max(1e-6, t1 - t0)));
  }
  return keys[keys.length - 1][1];
};

/**
 * createPlan({ duration, hole, image, wall, rays, loupe }) -> plan with stateAt(t), events, fingerprint
 *   hole:  [[t, diameter m], ...]          the pinhole's diameter over time
 *   image: [t0, t1]                         the projected image fades up (0 before t0: never shown before its beat)
 *   wall:  [[t, 0..1], ...]                 the cutaway side wall: 0 = in place, 1 = lifted away
 *   rays:  [{ id, from: "mastTop"|"keel"|"sun", on, draw, off }]  coloured rays drawn from named scene points
 *   loupe: [t0, t1, t2, t3]                 the hole-size loupe fades in t0..t1, out t2..t3
 */
export function createPlan(o) {
  const duration = o.duration ?? 15;
  const plan = {
    duration, holeKeys: o.hole, image: o.image, wallKeys: o.wall, rays: o.rays, loupe: o.loupe,
    holeAt: (t) => keyed(o.hole, t),
    imageAt: (t) => ease.inOutSine(clamp((t - o.image[0]) / (o.image[1] - o.image[0]))),
    wallAt: (t) => keyed(o.wall, t),
    loupeAt: (t) => clamp((t - o.loupe[0]) / (o.loupe[1] - o.loupe[0])) * (1 - clamp((t - o.loupe[2]) / (o.loupe[3] - o.loupe[2]))),
  };
  plan.rayPoint = (id, t) => (id === "sun" ? SCENE.sun.c.slice() : boatPoints(boatPose(t, duration))[id]);
  /** ray(r, t) -> { pts: [P, HOLE, S], progress, level } exact straight line through the hole */
  plan.ray = (r, t) => {
    const P = plan.rayPoint(r.from, t);
    const S = project(P);
    const progress = clamp((t - r.on) / r.draw);
    const level = 1 - clamp((t - r.off) / 0.35);
    return { P, S, pts: [P, HOLE.slice(), S], progress, level: t < r.on ? 0 : level, hit: progress >= 0.999 };
  };
  plan.stateAt = (t) => {
    const d = plan.holeAt(t);
    return {
      t, d, gain: gainFor(d), blur: blurDiameter(d), image: plan.imageAt(t), wall: plan.wallAt(t), loupe: plan.loupeAt(t),
      boat: boatPose(t, duration), rays: o.rays.map((r) => plan.ray(r, t)),
    };
  };
  // events for the score: every one comes from the same tables
  const ev = [];
  for (let i = 1; i < o.wall.length; i++) {
    const [t0, a] = o.wall[i - 1], [t1, b] = o.wall[i];
    if (a !== b) ev.push({ kind: b > a ? "wallUp" : "wallDown", t: t0, dur: t1 - t0 });
  }
  for (const r of o.rays) {
    ev.push({ kind: "rayOn", t: r.on, id: r.from, dur: r.draw });
    ev.push({ kind: "rayHit", t: r.on + r.draw, id: r.from });
  }
  ev.push({ kind: "image", t: o.image[0], dur: o.image[1] - o.image[0] });
  for (let i = 1; i < o.hole.length; i++) {
    const [t0, d0] = o.hole[i - 1], [t1, d1] = o.hole[i];
    if (Math.abs(d1 - d0) > 1e-5) ev.push({ kind: d1 > d0 ? "widen" : "narrow", t: t0, dur: t1 - t0, d0, d1 });
  }
  plan.events = ev.sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  return plan;
}

/** short fingerprint of the plan's key numbers (compare Node vs page) */
export function fingerprint(plan) {
  const s = [];
  for (const t of [0, 3.7, 4.6, 6.5, 9.9, 11.5, 13.4, 14.9]) {
    const st = plan.stateAt(t);
    s.push(st.d.toFixed(6), st.image.toFixed(5), ...st.rays.map((r) => (r.S ? r.S.map((v) => v.toFixed(5)).join(",") : "x")));
  }
  return hashString(s.join("|")).toString(16);
}
