// styles/flight-arcs/arcs-plan.js — the Node-safe planner for "flight-arcs" (no THREE, no window, no DOM).
// Everything that moves is decided here once, from plain tables and a seeded RNG, and read back as a function of t:
//   - CITIES (real lat/lon) and toVec(): the globe's coordinate frame, identical to THREE.SphereGeometry's UV layout
//     (lon -180 at -X, lon -90 at +Z, lon 0 at +X, lon 90 at -Z, north = +Y), so a canvas map drawn equirectangular
//     wraps onto the sphere with the same lat/lon as the arcs.
//   - routes: the great circle between two cities (slerp of unit vectors), lifted by h = k * theta * sin(pi u)
//     (highest at mid-route, higher for longer routes). Arc growth, plane position and landings are closed-form in t.
//   - the network: 40-60 routes among the cities picked by a seeded rule (no duplicates, every city used, degree cap);
//     each starts when its midpoint turns toward the camera during the bloom (staggered), duration from its length.
//   - the flat-map line ("rhumb line"): the constant-heading path a flat map draws straight, for the hero routes.
//   - the camera: keyed orbit shots (target on the globe, tilt, heading, distance) interpolated around the globe
//     centre; a projector for framing gates; and the sound events (whoosh per arc, chime per landing).
import { rng, clamp, ease } from "../../kit/time.js";

const D2R = Math.PI / 180;

// ---------------------------------------------------------------- cities (real positions, degrees)
export const CITIES = [
  { id: "NYC", name: "New York", lat: 40.71, lon: -74.01 },
  { id: "LON", name: "London", lat: 51.51, lon: -0.13 },
  { id: "PEK", name: "Beijing", lat: 39.9, lon: 116.4 },
  { id: "LAX", name: "Los Angeles", lat: 34.05, lon: -118.24 },
  { id: "CHI", name: "Chicago", lat: 41.88, lon: -87.63 },
  { id: "YVR", name: "Vancouver", lat: 49.28, lon: -123.12 },
  { id: "MEX", name: "Mexico City", lat: 19.43, lon: -99.13 },
  { id: "BOG", name: "Bogota", lat: 4.71, lon: -74.07 },
  { id: "LIM", name: "Lima", lat: -12.05, lon: -77.04 },
  { id: "SAO", name: "Sao Paulo", lat: -23.55, lon: -46.63 },
  { id: "BUE", name: "Buenos Aires", lat: -34.6, lon: -58.38 },
  { id: "REK", name: "Reykjavik", lat: 64.15, lon: -21.94 },
  { id: "PAR", name: "Paris", lat: 48.86, lon: 2.35 },
  { id: "MAD", name: "Madrid", lat: 40.42, lon: -3.7 },
  { id: "MOW", name: "Moscow", lat: 55.76, lon: 37.62 },
  { id: "IST", name: "Istanbul", lat: 41.01, lon: 28.98 },
  { id: "CAI", name: "Cairo", lat: 30.04, lon: 31.24 },
  { id: "LOS", name: "Lagos", lat: 6.52, lon: 3.38 },
  { id: "NBO", name: "Nairobi", lat: -1.29, lon: 36.82 },
  { id: "JNB", name: "Johannesburg", lat: -26.2, lon: 28.05 },
  { id: "DXB", name: "Dubai", lat: 25.2, lon: 55.27 },
  { id: "DEL", name: "Delhi", lat: 28.61, lon: 77.21 },
  { id: "BOM", name: "Mumbai", lat: 19.08, lon: 72.88 },
  { id: "SIN", name: "Singapore", lat: 1.35, lon: 103.82 },
  { id: "HKG", name: "Hong Kong", lat: 22.32, lon: 114.17 },
  { id: "TYO", name: "Tokyo", lat: 35.68, lon: 139.69 },
  { id: "SYD", name: "Sydney", lat: -33.87, lon: 151.21 },
];
export const CITY = Object.fromEntries(CITIES.map((c, i) => [c.id, { ...c, i }]));

// ---------------------------------------------------------------- vector maths (plain arrays)
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerpN = (a, b, u) => a + (b - a) * u;

/** unit vector (times r) of a lat/lon in degrees, in THREE.SphereGeometry's frame */
export function toVec(lat, lon, r = 1) {
  const la = lat * D2R, ph = (lon + 180) * D2R, c = Math.cos(la);
  return [-Math.cos(ph) * c * r, Math.sin(la) * r, Math.sin(ph) * c * r];
}
/** inverse of toVec -> [lat, lon] degrees */
export function toLatLon(v) {
  const n = norm(v);
  const lat = Math.asin(clamp(n[1], -1, 1)) / D2R;
  let lon = Math.atan2(n[2], -n[0]) / D2R - 180;
  if (lon < -180) lon += 360;
  return [lat, lon];
}
/** angle between unit vectors (radians), robust for small and large angles */
export const angleBetween = (a, b) => Math.atan2(len(cross(a, b)), dot(a, b));
/** slerp between unit vectors a, b separated by theta */
export function slerp(a, b, theta, u) {
  if (theta < 1e-9) return a.slice();
  const s = Math.sin(theta), wa = Math.sin((1 - u) * theta) / s, wb = Math.sin(u * theta) / s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}
/** slerp of two arbitrary (non-zero) vectors: direction slerped, length lerped */
export function slerpVec(a, b, u) {
  const la = len(a), lb = len(b), na = scale(a, 1 / la), nb = scale(b, 1 / lb);
  return scale(slerp(na, nb, angleBetween(na, nb), u), lerpN(la, lb, u));
}
/** east and north unit tangents at a unit vector n (north undefined exactly at the poles: falls back to +X) */
export function tangentFrame(n) {
  let e = cross([0, 1, 0], n);
  if (len(e) < 1e-6) e = [1, 0, 0];
  e = norm(e);
  // with lon increasing toward -Z at lon 90, "east" is the direction of increasing lon: check the sign once
  const [la, lo] = toLatLon(n);
  const probe = sub(toVec(la, lo + 0.01), toVec(la, lo));
  if (dot(probe, e) < 0) e = scale(e, -1);
  const no = norm(cross(n, e));
  return { e, n: no };
}

// ---------------------------------------------------------------- routes
/**
 * route(a, b, { start, dur, k, r0, hero, id }) -> route record.  a, b: city ids.
 *   k: lift per radian of arc (peak height above the surface = k * theta, in globe radii); r0: radius at the ends.
 */
export function makeRoute(a, b, o = {}) {
  const A = CITY[a], B = CITY[b];
  const va = toVec(A.lat, A.lon), vb = toVec(B.lat, B.lon);
  const theta = angleBetween(va, vb);
  return {
    id: o.id ?? `${a}-${b}`, a, b, va, vb, theta, start: o.start ?? 0, dur: o.dur ?? 1.5, gap: o.gap ?? 0.45,
    lift: (o.k ?? 0.13) * theta, r0: o.r0 ?? 1.0, hero: !!o.hero,
  };
}
/** point on the lifted great circle at u (0 at a, 1 at b), globe radius R */
export function arcPoint(rt, u, R = 1) {
  const s = slerp(rt.va, rt.vb, rt.theta, u);
  const r = R * (rt.r0 + rt.lift * Math.sin(Math.PI * u));
  return [s[0] * r, s[1] * r, s[2] * r];
}
/** samples along the arc: n segments proportional to length (min 24) */
export function arcSamples(rt, R = 1, perRad = 90) {
  const n = Math.max(24, Math.ceil(rt.theta * perRad));
  const pts = [], us = [];
  for (let i = 0; i <= n; i++) { const u = i / n; pts.push(arcPoint(rt, u, R)); us.push(u); }
  return { pts, us, n };
}
/** growth of the drawn arc at t (0..1): the first flight draws it */
export const growAt = (rt, t) => ease.inOutSine(clamp((t - rt.start) / rt.dur, 0, 1));
/**
 * plane state at t: { u, dir (+1 a->b, -1 b->a), vis (0..1 scale), flight } | null before the first departure.
 * Flight k leaves at start + k * (dur + gap); flights alternate direction (a->b, b->a, ...); landed during the gap.
 */
export function planeAt(rt, t, fade = 0.07) {
  if (t < rt.start) return null;
  const P = rt.dur + rt.gap;
  const k = Math.floor((t - rt.start) / P);
  const s = t - rt.start - k * P;
  if (s > rt.dur) return { u: k % 2 === 0 ? 1 : 0, dir: k % 2 === 0 ? 1 : -1, vis: 0, flight: k };
  const p = ease.inOutSine(s / rt.dur);
  const u = k % 2 === 0 ? p : 1 - p;
  const vis = Math.min(1, Math.min(p, 1 - p) / fade);
  return { u, dir: k % 2 === 0 ? 1 : -1, vis: k === 0 ? Math.min(1, (1 - p) / fade) : vis, flight: k };
}
/** the flat-map line (rhumb line / loxodrome) from a to b, the short way in longitude: n+1 [lat, lon] */
export function rhumbLatLon(a, b, n = 96) {
  const A = CITY[a], B = CITY[b];
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * D2R) / 2));
  let dl = B.lon - A.lon;
  if (dl > 180) dl -= 360;
  if (dl < -180) dl += 360;
  const y0 = merc(A.lat), y1 = merc(B.lat), out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, y = y0 + (y1 - y0) * u;
    let lon = A.lon + dl * u;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    out.push([(2 * Math.atan(Math.exp(y)) - Math.PI / 2) / D2R, lon]);
  }
  return out;
}

// ---------------------------------------------------------------- camera (globe-local = world; the globe never moves)
/**
 * orbitKey({ lat, lon, tilt, heading, dist, alt = 1, fov }) -> { pos, target, up, fov }
 *   target = the surface point (lat, lon) * alt; the camera looks at it from `dist` away, tilted `tilt` degrees from
 *   straight down toward the heading (degrees clockwise from north). up = the heading direction at tilt 0.
 */
export function orbitKey(o) {
  const n = toVec(o.lat, o.lon), T = scale(n, o.alt ?? 1);
  const { e, n: no } = tangentFrame(n);
  const h = (o.heading ?? 0) * D2R, ti = (o.tilt ?? 0) * D2R;
  const f = add(scale(no, Math.cos(h)), scale(e, Math.sin(h)));
  const v = add(scale(n, -Math.cos(ti)), scale(f, Math.sin(ti)));
  const pos = sub(T, scale(v, o.dist));
  const up = add(scale(n, Math.sin(ti)), scale(f, Math.cos(ti)));
  // pitch: turn the view about the camera's right axis WITHOUT moving the camera (positive = look up, so the subject
  // drops in frame). A camera that sits in a great circle's plane keeps that circle a straight line whatever it looks at.
  const p = (o.pitch ?? 0) * D2R;
  if (p !== 0) {
    const v2 = add(scale(v, Math.cos(p)), scale(up, Math.sin(p)));
    const up2 = sub(scale(up, Math.cos(p)), scale(v, Math.sin(p)));
    return { pos, target: add(pos, scale(v2, o.dist)), up: up2, fov: o.fov ?? 30 };
  }
  return { pos, target: T, up, fov: o.fov ?? 30 };
}
/** interpolate two camera keys around the globe centre (positions and targets slerped, up re-orthogonalised) */
export function mixCam(a, b, u) {
  const pos = slerpVec(a.pos, b.pos, u), target = slerpVec(a.target, b.target, u);
  const v = norm(sub(target, pos));
  let up = add(scale(a.up, 1 - u), scale(b.up, u));
  up = sub(up, scale(v, dot(up, v)));
  return { pos, target, up: norm(up), fov: lerpN(a.fov, b.fov, u) };
}
const ORBIT_PARAMS = ["lat", "lon", "tilt", "heading", "dist", "alt", "fov", "pitch"];
/**
 * keys: [{ t, o: orbitKey params, ease }] -> cameraAt(t). The orbit PARAMETERS are interpolated (lat, lon, tilt, heading,
 * dist...), so a change of lon is a turn about the globe's axis. Longitudes are used as written (no wrapping): write
 * -190 to go 30 degrees west of -160. The key's ease applies to the segment arriving at it.
 */
export function cameraTrack(keys) {
  const full = keys.map((k) => ({ ...k, o: { alt: 1, fov: 30, tilt: 0, heading: 0, pitch: 0, ...k.o } }));
  const at = (o) => orbitKey(o);
  return (t) => {
    if (t <= full[0].t) return at(full[0].o);
    for (let i = 1; i < full.length; i++) {
      const k0 = full[i - 1], k1 = full[i];
      if (t <= k1.t) {
        const u = (ease[k1.ease ?? "inOutSine"] ?? ease.inOutSine)((t - k0.t) / (k1.t - k0.t));
        const o = {};
        for (const p of ORBIT_PARAMS) o[p] = lerpN(k0.o[p], k1.o[p], u);
        return at(o);
      }
    }
    return at(full[full.length - 1].o);
  };
}
/** project a world point with a camera { pos, target, up, fov } -> [ndcX, ndcY, depth] (depth <= 0: behind) */
export function project(cam, p, aspect = 16 / 9) {
  const f = norm(sub(cam.target, cam.pos));
  const r = norm(cross(f, cam.up));
  const u = cross(r, f);
  const d = sub(p, cam.pos);
  const z = dot(d, f);
  const th = Math.tan((cam.fov * D2R) / 2);
  return [dot(d, r) / (z * th * aspect), dot(d, u) / (z * th), z];
}
/** is the surface point p (on a sphere of radius R at the origin) facing the camera (not behind the limb)? */
export const facing = (cam, p) => dot(norm(p), sub(cam.pos, p)) > 0;

// ---------------------------------------------------------------- the network (seeded rule)
/**
 * network({ seed, count, minDeg, maxDeg, maxPerCity, exclude, window: [t0, t1], cam, lead, jitter, k, durBase, durPerPi })
 *   Candidate pairs: every city pair whose great-circle angle (rounded to 0.1 deg) is in [minDeg, maxDeg], minus the
 *   excluded (hero) pairs. Pass 1: in a seeded order, every city with no route gets one to a seeded pick among its four
 *   nearest candidates. Pass 2: seeded picks from the rest until `count`, at most `maxPerCity` routes per city.
 *   Start: the time in `window` (sampled every 0.02 s) when the route's midpoint faces the camera most, minus `lead`,
 *   plus a seeded jitter, rounded to 1 ms and clamped into the window. Duration: durBase + durPerPi * theta / pi.
 */
export function network(o) {
  const r = rng(o.seed);
  const ex = new Set((o.exclude ?? []).map(([a, b]) => [a, b].sort().join("-")));
  const deg01 = (a, b) => Math.round((angleBetween(toVec(a.lat, a.lon), toVec(b.lat, b.lon)) / D2R) * 10); // integer tenths
  const cand = [];
  for (let i = 0; i < CITIES.length; i++) for (let j = i + 1; j < CITIES.length; j++) {
    const a = CITIES[i], b = CITIES[j], d = deg01(a, b);
    if (d < o.minDeg * 10 || d > o.maxDeg * 10) continue;
    if (ex.has([a.id, b.id].sort().join("-"))) continue;
    cand.push({ a: a.id, b: b.id, d });
  }
  const degree = Object.fromEntries(CITIES.map((c) => [c.id, 0]));
  for (const [a, b] of o.exclude ?? []) { degree[a]++; degree[b]++; }
  const picked = [], used = new Set();
  const take = (c) => { picked.push(c); used.add(`${c.a}-${c.b}`); degree[c.a]++; degree[c.b]++; };
  // pass 1: every city gets at least one network route
  const order = r.shuffle(CITIES.map((c) => c.id));
  for (const id of order) {
    if (picked.some((c) => c.a === id || c.b === id)) continue;
    const mine = cand.filter((c) => (c.a === id || c.b === id) && !used.has(`${c.a}-${c.b}`)).sort((p, q) => p.d - q.d || (p.a + p.b < q.a + q.b ? -1 : 1));
    if (!mine.length) continue;
    take(mine[r.int(0, Math.min(3, mine.length - 1))]);
  }
  // pass 2: fill up, degree-capped
  const rest = r.shuffle(cand.filter((c) => !used.has(`${c.a}-${c.b}`)));
  for (const c of rest) {
    if (picked.length >= o.count) break;
    if (degree[c.a] >= o.maxPerCity || degree[c.b] >= o.maxPerCity) continue;
    take(c);
  }
  // timing: rank the routes by when their midpoint faces the camera most (integer-quantised facing, ties by id), then
  // spread the starts evenly over [w0, lastStart] in that order with a small seeded jitter: staggered, and the bloom
  // follows the camera round the globe
  const [w0, w1] = o.window, last = o.lastStart ?? w1;
  const steps = Math.round((w1 - w0) / 0.02);
  const routes = picked.map((c, i) => {
    const rt = makeRoute(c.a, c.b, { k: o.k, r0: o.r0, gap: o.gap, id: `${c.a}-${c.b}` });
    const mid = norm(slerp(rt.va, rt.vb, rt.theta, 0.5));
    let best = -2e6, bs = 0;
    for (let s = 0; s <= steps; s++) {
      const f = Math.round(dot(mid, norm(o.cam(w0 + s * 0.02).pos)) * 1e4);
      if (f > best) { best = f; bs = s; }
    }
    rt.faceStep = bs; rt.faceBest = best / 1e4; rt.order = i;
    rt.dur = Math.round((o.durBase + (o.durPerPi * rt.theta) / Math.PI) * 1000) / 1000;
    return rt;
  });
  routes.sort((p, q) => p.faceStep - q.faceStep || q.faceBest - p.faceBest || (p.id < q.id ? -1 : 1));
  const n = routes.length;
  routes.forEach((rt, k) => {
    const jit = (r.next() * 2 - 1) * o.jitter;
    rt.start = Math.round(clamp(w0 + ((last - w0) * k) / Math.max(1, n - 1) + jit, w0, last) * 1000) / 1000;
  });
  routes.sort((p, q) => p.start - q.start || (p.id < q.id ? -1 : 1));
  return routes;
}

// ---------------------------------------------------------------- the whole plan
/**
 * createPlan({ R, hero: [{ a, b, start, dur }], net: {...network opts}, keys: [{ t, cam, ease }], cityAppear, pulse })
 *   -> { R, routes (hero first), hero, net, cameraAt, cityAt(t), studs, landings, events, hash }
 */
export function createPlan(o) {
  const R = o.R ?? 1;
  const cameraAt = cameraTrack(o.keys);
  const hero = o.hero.map((h) => makeRoute(h.a, h.b, { start: h.start, dur: h.dur, k: h.k ?? o.net.k, r0: o.net.r0, gap: h.gap ?? o.net.gap, hero: true, id: h.id }));
  const net = network({ ...o.net, cam: cameraAt, exclude: o.hero.map((h) => [h.a, h.b]) });
  const routes = [...hero, ...net];
  // each city's stud appears with its first route (or at a fixed time for the opening pair)
  const appear = Object.fromEntries(CITIES.map((c) => [c.id, Infinity]));
  for (const rt of routes) { appear[rt.a] = Math.min(appear[rt.a], rt.start); appear[rt.b] = Math.min(appear[rt.b], rt.start); }
  for (const [id, t] of Object.entries(o.cityAppear ?? {})) appear[id] = Math.min(appear[id], t);
  // pulse events per city: the opening "call" pulses, a departure pulse and a landing pulse for the first flight
  const events = [];
  for (const [id, times] of Object.entries(o.pulse ?? {})) for (const t of times) events.push({ t, city: id, kind: "call" });
  for (const rt of routes) {
    events.push({ t: rt.start, city: rt.a, kind: "depart", route: rt.id });
    events.push({ t: Math.round((rt.start + rt.dur) * 1000) / 1000, city: rt.b, kind: "land", route: rt.id, theta: rt.theta });
  }
  events.sort((p, q) => p.t - q.t || (p.city < q.city ? -1 : 1));
  const byCity = Object.fromEntries(CITIES.map((c) => [c.id, events.filter((e) => e.city === c.id).map((e) => e.t)]));
  /** most recent pulse at a city before t: age in seconds (Infinity if none) */
  const pulseAge = (id, t) => { let a = Infinity; for (const e of byCity[id]) if (e <= t) a = t - e; return a; };
  const hash = fnv(routes.map((r) => `${r.id}@${Math.round(r.start * 1000)}+${Math.round(r.dur * 1000)}`).join("|"));
  return { R, routes, hero, net, cameraAt, appear, events, pulseAge, hash };
}

/** FNV-1a 32-bit of a string -> 8 hex chars */
export function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
