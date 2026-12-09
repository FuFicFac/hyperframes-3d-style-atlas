// styles/day-night-map/sun-plan.js — the planner for "Day-Night Map" (THREE-free, window-free, Node-safe, deterministic).
// One plan is the single source of truth for the picture (style.js / scene.js in Chrome) and the sound (scene.config.js
// SCORE in Node): where the sun is, which cities are lit, where the plane is, where the camera looks.
//
// The geometry is exact; only the SPEEDS are staged:
//   - Equirectangular map: x = lon * k, y = lat * k (k metres per degree), the print faces +Z.
//   - The sub-solar point sits at a fixed declination `decl` (degrees north) and moves WEST: its longitude is
//     lon0 - integral(rate), the rate a piecewise-linear staged profile (deg/s), integrated in closed form.
//   - A point is lit when  sin(lat) sin(decl) + cos(lat) cos(decl) cos(lon - sunLon) > 0  (= sine of the sun's elevation).
//     The dusk band is a smooth step around 0 (in the map shader, per fragment, from the same formula).
//   - City lights switch on when their sun elevation drops below `city.mid` (and off again at dawn): continuous level for
//     the picture, crossing times (bisection) for the ticks in the sound.
//   - The plane flies the great circle London -> Vancouver. Its "band-locked" position is where the sun's elevation on the
//     route equals `band.plane` (the sunset line): g(f) = lon(f) - H(lat(f)) = sunLon(t), inverted from a table. The plane
//     holds at London until the band reaches it, rolls and joins the band-locked track (cubic Hermite), rides it, and
//     leaves it to stop exactly at Vancouver (cubic Hermite) while the sun slows to a crawl. The planner checks that the
//     plane never leaves the band.
//   - The camera is a list of shots (target, azimuth, elevation, distance); a target can follow the plane.
// Nothing here steps in time at render: tables are built once at load (fixed sizes), everything else is closed form.

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

/** ~70 cities at their real latitude / longitude (degrees), rounded to 0.01. Names are for the code only (never on screen). */
export const CITIES = [
  // Europe
  ["London", 51.51, -0.13], ["Paris", 48.86, 2.35], ["Madrid", 40.42, -3.7], ["Lisbon", 38.72, -9.14], ["Rome", 41.9, 12.5],
  ["Berlin", 52.52, 13.4], ["Warsaw", 52.23, 21.01], ["Stockholm", 59.33, 18.07], ["Athens", 37.98, 23.73], ["Kyiv", 50.45, 30.52],
  ["Moscow", 55.76, 37.62], ["Istanbul", 41.01, 28.98], ["Reykjavik", 64.15, -21.94],
  // Africa
  ["Cairo", 30.04, 31.24], ["Lagos", 6.52, 3.38], ["Kinshasa", -4.44, 15.27], ["Johannesburg", -26.2, 28.05], ["Nairobi", -1.29, 36.82],
  ["Casablanca", 33.57, -7.59], ["Addis Ababa", 9.03, 38.74], ["Cape Town", -33.92, 18.42], ["Dakar", 14.72, -17.47],
  ["Khartoum", 15.5, 32.56], ["Luanda", -8.84, 13.23],
  // Asia
  ["Tehran", 35.69, 51.39], ["Riyadh", 24.71, 46.68], ["Dubai", 25.2, 55.27], ["Karachi", 24.86, 67.01], ["Delhi", 28.61, 77.21],
  ["Mumbai", 19.08, 72.88], ["Kolkata", 22.57, 88.36], ["Dhaka", 23.81, 90.41], ["Bangkok", 13.76, 100.5], ["Singapore", 1.35, 103.82],
  ["Jakarta", -6.21, 106.85], ["Beijing", 39.9, 116.41], ["Shanghai", 31.23, 121.47], ["Hong Kong", 22.32, 114.17], ["Seoul", 37.57, 126.98],
  ["Tokyo", 35.68, 139.69], ["Manila", 14.6, 120.98], ["Almaty", 43.24, 76.89], ["Novosibirsk", 55.01, 82.93], ["Tashkent", 41.3, 69.24],
  // Oceania
  ["Sydney", -33.87, 151.21], ["Melbourne", -37.81, 144.96], ["Perth", -31.95, 115.86], ["Auckland", -36.85, 174.76],
  // North America
  ["New York", 40.71, -74.01], ["Toronto", 43.65, -79.38], ["Montreal", 45.5, -73.57], ["Chicago", 41.88, -87.63],
  ["Atlanta", 33.75, -84.39], ["Miami", 25.76, -80.19], ["Houston", 29.76, -95.37], ["Dallas", 32.78, -96.8], ["Denver", 39.74, -104.99],
  ["Winnipeg", 49.9, -97.14], ["Calgary", 51.05, -114.07], ["Vancouver", 49.28, -123.12], ["Seattle", 47.61, -122.33],
  ["San Francisco", 37.77, -122.42], ["Los Angeles", 34.05, -118.24], ["Mexico City", 19.43, -99.13], ["Havana", 23.11, -82.37],
  ["Anchorage", 61.22, -149.9],
  // South America
  ["Bogota", 4.71, -74.07], ["Caracas", 10.48, -66.9], ["Lima", -12.05, -77.04], ["Sao Paulo", -23.55, -46.63], ["Rio de Janeiro", -22.91, -43.17],
  ["Buenos Aires", -34.6, -58.38], ["Santiago", -33.45, -70.67],
];

export const PLAN_DEFAULTS = {
  map: { k: 0.02 },        // metres per degree: the print is 7.2 x 3.6 m
  decl: 12,                // sub-solar latitude (deg), fixed: a northern-summer sun, so the edge is a real S-curve
  sun: {
    lon0: -52,             // sub-solar longitude at t = 0 (deg, unwrapped; decreasing = moving west)
    // STAGED westward speed of the sub-solar point, deg/s, piecewise linear in t: crawl (beat 1), sweep (beat 2),
    // flight speed (beats 3-4: the speed the plane can hold), crawl again once it has landed (beat 5)
    rate: [[0, 3.0], [2.8, 3.4], [3.5, 12.5], [6.0, 12.5], [7.0, 21.2], [11.8, 21.2], [12.95, 1.2], [15, 0.6]],
  },
  band: { plane: -1.5 },          // the plane holds sun elevation -1.5 deg on the ground below it: the band's warm core
                                   // (from cruise height the horizon dips ~3 deg, so the sun would still be in sight)
  city: { mid: -3.6, width: 2.4 }, // a city light is half on at elevation `mid` deg, ramping over `width` deg
  route: { from: "London", to: "Vancouver", samples: 2400 },
  flight: {
    appear: 6.0, pop: 0.35,       // the plane pops in at London with its beat
    rollLead: 0.2,                // starts rolling this long before the band's sunset line reaches London
    rollDur: 1.2,                 // ... and joins the band-locked track this long after starting
    liftAfter: 0.55, climb: 0.9,  // wheels up after the roll starts; climb to cruise height
    landA: 0.05,                  // leaves the band-locked track this fraction of the route before Vancouver
    landDur: 0.6,                 // ... and stops at Vancouver this long after
    descend: 1.0, rollout: 0.3,   // descent before touchdown; touchdown this long before the stop
  },
  camera: {
    fov: 30,
    // shots: target [x, y, z] or "plane" (+ off [dx, dy] in metres), azimuth (deg, + = camera east of the target),
    // elevation (deg, + = above), distance (m). A key's ease applies to the segment arriving at it; `easeT` (optional)
    // eases the target separately (so a pull-back can centre before it widens).
    keys: [
      { t: 0.0, tgt: [0.08, 0.03, 0], az: 5.0, el: -5.0, dist: 7.05 },
      { t: 3.0, tgt: [0.1, 0.05, 0], az: 6.5, el: -5.5, dist: 6.82, ease: "inOutSine" },
      { t: 6.0, tgt: [0.12, 0.06, 0], az: 7.5, el: -6.0, dist: 6.66, ease: "inOutSine" },
      { t: 7.7, tgt: "plane", off: [0.16, -0.1], az: 21, el: -8, dist: 2.05, ease: "inOutCubic" },
      { t: 12.55, tgt: "plane", off: [0.14, -0.1], az: 22, el: -8, dist: 2.0, ease: "inOutSine" },
      { t: 13.15, tgt: "plane", off: [0.2, -0.08], az: 20, el: -7.5, dist: 2.15, ease: "inOutSine" },
      { t: 14.75, tgt: [0.09, 0.04, 0], az: 5.5, el: -5.0, dist: 6.97, ease: "inOutCubic" },
    ],
  },
};

// ---------------------------------------------------------------- small maths
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
const EASE = {
  linear: (u) => u,
  inOutSine: (u) => -(Math.cos(Math.PI * u) - 1) / 2,
  inOutCubic: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  outCubic: (u) => 1 - Math.pow(1 - u, 3),
  inCubic: (u) => u * u * u,
  outSine: (u) => Math.sin((u * Math.PI) / 2),
};
const easeOf = (n) => EASE[n] ?? EASE.inOutSine;
/** cubic Hermite on [0,1]: p0, p1 values, m0, m1 slopes per unit u */
const hermite = (p0, m0, p1, m1, u) => {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
};
const outBack = (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
function bisect(fn, a, b, target, iters = 60) {
  // fn monotone on [a, b]; returns x with fn(x) = target
  let fa = fn(a) - target;
  for (let i = 0; i < iters; i++) {
    const m = (a + b) / 2, fm = fn(m) - target;
    if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}
const vec = (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** sine of the sun's elevation at (lat, lon) for a sub-solar point (decl, sunLon) — all degrees */
export function sinElev(lat, lon, sunLon, decl) {
  return Math.sin(lat * D2R) * Math.sin(decl * D2R) + Math.cos(lat * D2R) * Math.cos(decl * D2R) * Math.cos((lon - sunLon) * D2R);
}
/** the hour angle (deg, east of the sub-solar meridian) where the sun stands at elevation e (deg) on latitude lat */
export function hourAngle(lat, decl, e = 0) {
  const c = (Math.sin(e * D2R) - Math.sin(lat * D2R) * Math.sin(decl * D2R)) / (Math.cos(lat * D2R) * Math.cos(decl * D2R));
  return Math.acos(clamp(c, -1, 1)) * R2D;
}

/** FNV-1a over a string -> 8 hex chars */
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/**
 * createPlan(over?) -> plan. `over` shallow-merges into PLAN_DEFAULTS per block.
 */
export function createPlan(over = {}) {
  const cfg = {};
  for (const k of Object.keys(PLAN_DEFAULTS)) {
    const d = PLAN_DEFAULTS[k];
    cfg[k] = d && typeof d === "object" && !Array.isArray(d) ? { ...d, ...(over[k] ?? {}) } : over[k] ?? d;
  }
  const K = cfg.map.k, DEC = cfg.decl;

  // ---------------------------------------------------------------- the sun: closed-form integral of a piecewise-linear rate
  const RK = cfg.sun.rate;
  const segs = []; // per segment: t0, t1, r0, r1, cum (integral up to t0)
  {
    let cum = 0;
    for (let i = 0; i < RK.length - 1; i++) {
      const [t0, r0] = RK[i], [t1, r1] = RK[i + 1];
      segs.push({ t0, t1, r0, r1, cum });
      cum += 0.5 * (r0 + r1) * (t1 - t0);
    }
  }
  function travelled(t) {
    if (t <= RK[0][0]) return RK[0][1] * (t - RK[0][0]);
    for (const s of segs) {
      if (t <= s.t1) { const d = t - s.t0, a = (s.r1 - s.r0) / (s.t1 - s.t0); return s.cum + s.r0 * d + 0.5 * a * d * d; }
    }
    const L = segs[segs.length - 1];
    return L.cum + 0.5 * (L.r0 + L.r1) * (L.t1 - L.t0) + L.r1 * (t - L.t1);
  }
  const sunLon = (t) => cfg.sun.lon0 - travelled(t);
  const sunRate = (t) => {
    if (t <= RK[0][0]) return RK[0][1];
    for (const s of segs) if (t <= s.t1) return lerp(s.r0, s.r1, (t - s.t0) / (s.t1 - s.t0));
    return RK[RK.length - 1][1];
  };
  const elevAt = (lat, lon, t) => Math.asin(clamp(sinElev(lat, lon, sunLon(t), DEC), -1, 1)) * R2D;

  // ---------------------------------------------------------------- the route (great circle) and its band-lock table
  const city = (n) => { const c = CITIES.find((q) => q[0] === n); if (!c) throw new Error(`sun-plan: no city ${n}`); return { name: c[0], lat: c[1], lon: c[2] }; };
  const A = city(cfg.route.from), B = city(cfg.route.to);
  const va = vec(A.lat, A.lon), vb = vec(B.lat, B.lon);
  const omega = Math.acos(clamp(dot(va, vb), -1, 1));
  const N = cfg.route.samples;
  const RLON = new Float64Array(N + 1), RLAT = new Float64Array(N + 1), RG = new Float64Array(N + 1);
  const slerp = (f) => {
    const s = Math.sin(omega);
    const p = add(mul(va, Math.sin((1 - f) * omega) / s), mul(vb, Math.sin(f * omega) / s));
    return [Math.asin(clamp(p[2], -1, 1)) * R2D, Math.atan2(p[1], p[0]) * R2D];
  };
  for (let i = 0; i <= N; i++) {
    const [la, lo] = slerp(i / N);
    RLAT[i] = la; RLON[i] = lo;
    RG[i] = lo - hourAngle(la, DEC, cfg.band.plane);
  }
  for (let i = 1; i <= N; i++) if (!(RG[i] < RG[i - 1])) throw new Error(`sun-plan: band-lock table not monotone at ${i}`);
  /** route point at fraction f (linear in the table; f outside [0,1] clamps) */
  function routeAt(f) {
    const x = clamp(f) * N, i = Math.min(N - 1, Math.floor(x)), u = x - i;
    return { lat: lerp(RLAT[i], RLAT[i + 1], u), lon: lerp(RLON[i], RLON[i + 1], u) };
  }
  /** unit heading on the map (east, north) at f: the route's direction of travel */
  function headingAt(f) {
    const i = Math.min(N - 1, Math.max(0, Math.floor(clamp(f) * N)));
    const dx = RLON[i + 1] - RLON[i], dy = RLAT[i + 1] - RLAT[i], l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }
  /** the band-locked fraction for a sub-solar longitude s: g(f) = s (extrapolated linearly outside the route) */
  function lockF(s) {
    if (s >= RG[0]) return ((s - RG[0]) / (RG[1] - RG[0])) / N;
    if (s <= RG[N]) return 1 + ((s - RG[N]) / (RG[N] - RG[N - 1])) / N;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RG[m] > s) lo = m; else hi = m; }
    return (lo + (s - RG[lo]) / (RG[hi] - RG[lo])) / N;
  }
  const fStar = (t) => lockF(sunLon(t));
  const dfStar = (t, h = 1e-4) => (fStar(t + h) - fStar(t - h)) / (2 * h);

  // ---------------------------------------------------------------- flight timeline (derived from the sun)
  const F = cfg.flight;
  const tL = bisect(sunLon, 0, 15, RG[0]);                 // the sunset line reaches London
  const tRoll = tL - F.rollLead;
  const tC = tRoll + F.rollDur;
  const tLift = tRoll + F.liftAfter;
  const tD = bisect(fStar, tC, 15, 1 - F.landA);           // leaves the band-locked track
  const tStop = tD + F.landDur;
  const tTouch = tStop - F.rollout;
  const fC = fStar(tC), mC = dfStar(tC) * (tC - tRoll);
  const fD = fStar(tD), mD = dfStar(tD) * (tStop - tD);
  if (mC > 3 * fC || mD > 3 * (1 - fD)) throw new Error(`sun-plan: take-off / landing blend not monotone (${mC.toFixed(3)} / ${fC.toFixed(3)}, ${mD.toFixed(3)} / ${(1 - fD).toFixed(3)})`);
  /** fraction of the route flown at t */
  function planeF(t) {
    if (t <= tRoll) return 0;
    if (t < tC) return hermite(0, 0, fC, mC, (t - tRoll) / (tC - tRoll));
    if (t < tD) return fStar(t);
    if (t < tStop) return hermite(fD, mD, 1, 0, (t - tD) / (tStop - tD));
    return 1;
  }
  /** 0 on the ground, 1 at cruise height */
  const airK = (t) => sstep(tLift, tLift + F.climb, t) * (1 - sstep(tTouch - F.descend, tTouch, t));
  /** d airK / dt (central difference of the closed form) — for the pitch */
  const climbRate = (t, h = 1e-3) => (airK(t + h) - airK(t - h)) / (2 * h);
  const popK = (t) => (t < F.appear ? 0 : outBack(clamp((t - F.appear) / F.pop)));
  function planeAt(t) {
    const f = planeF(t), p = routeAt(f), hd = headingAt(f);
    return { f, lat: p.lat, lon: p.lon, x: p.lon * K, y: p.lat * K, heading: hd, air: airK(t), climb: climbRate(t), pop: popK(t), visible: t >= F.appear };
  }

  // ---------------------------------------------------------------- cities: continuous level + crossing times
  const CM = cfg.city.mid, CW = cfg.city.width;
  const cities = CITIES.map(([name, lat, lon], i) => ({ i, name, lat, lon, x: lon * K, y: lat * K }));
  const cityLevel = (c, t) => sstep(CM + CW / 2, CM - CW / 2, elevAt(c.lat, c.lon, t));
  // crossings of elevation == mid on [0, 15]: scan at 1/120 s, refine by bisection (fixed counts: deterministic)
  const DT = 1 / 120, T1 = 15;
  for (const c of cities) {
    c.on = []; c.off = [];
    const e = (t) => elevAt(c.lat, c.lon, t) - CM;
    let prev = e(0);
    c.litAt0 = prev < 0;
    for (let k = 1; k <= T1 * 120; k++) {
      const t = k * DT, cur = e(t);
      if ((prev >= 0) !== (cur >= 0)) {
        let a = t - DT, b = t, fa = prev;
        for (let it = 0; it < 40; it++) { const m = (a + b) / 2, fm = e(m); if ((fm >= 0) === (fa >= 0)) { a = m; fa = fm; } else b = m; }
        (cur < 0 ? c.on : c.off).push(+((a + b) / 2).toFixed(4));
      }
      prev = cur;
    }
  }

  // ---------------------------------------------------------------- camera
  const CAM = cfg.camera, CK = CAM.keys;
  function keyTarget(k, t) {
    if (k.tgt === "plane") {
      const p = planeAt(t), o = k.off ?? [0, 0];
      return [p.x + o[0], p.y + o[1], 0.03];
    }
    return k.tgt;
  }
  function keyPose(k, t) { return { tgt: keyTarget(k, t), az: k.az, el: k.el, dist: k.dist, fov: k.fov ?? CAM.fov }; }
  function poseToCam(P) {
    const az = P.az * D2R, el = P.el * D2R;
    const off = [Math.sin(az) * Math.cos(el) * P.dist, Math.sin(el) * P.dist, Math.cos(az) * Math.cos(el) * P.dist];
    return { pos: add(P.tgt, off), target: P.tgt.slice(), fov: P.fov, up: [0, 1, 0] };
  }
  function cameraAt(t) {
    if (t <= CK[0].t) return poseToCam(keyPose(CK[0], t));
    if (t >= CK[CK.length - 1].t) return poseToCam(keyPose(CK[CK.length - 1], t));
    let i = 0;
    while (i < CK.length - 2 && t >= CK[i + 1].t) i++;
    const a = CK[i], b = CK[i + 1];
    const raw = (t - a.t) / (b.t - a.t);
    const u = easeOf(b.ease)(raw), uT = easeOf(b.easeT ?? b.ease)(raw);
    const A0 = keyPose(a, t), B0 = keyPose(b, t);
    return poseToCam({
      tgt: [lerp(A0.tgt[0], B0.tgt[0], uT), lerp(A0.tgt[1], B0.tgt[1], uT), lerp(A0.tgt[2], B0.tgt[2], uT)],
      az: lerp(A0.az, B0.az, u), el: lerp(A0.el, B0.el, u), dist: lerp(A0.dist, B0.dist, u), fov: lerp(A0.fov, B0.fov, u),
    });
  }
  /** world ray through NDC (x, y) of camera c, hit with the plane z = z0 -> [x, y] or null */
  function groundHit(c, nx, ny, z0 = 0, aspect = 16 / 9) {
    const fwd = norm(sub(c.target, c.pos));
    const right = norm(cross(fwd, c.up));
    const up = cross(right, fwd);
    const th = Math.tan((c.fov * D2R) / 2);
    const d = add(fwd, add(mul(right, nx * th * aspect), mul(up, ny * th)));
    if (Math.abs(d[2]) < 1e-9) return null;
    const s = (z0 - c.pos[2]) / d[2];
    if (s <= 0) return null;
    return [c.pos[0] + d[0] * s, c.pos[1] + d[1] * s];
  }
  /** project a world point through camera c -> [ndcX, ndcY, depth] */
  function project(c, p, aspect = 16 / 9) {
    const fwd = norm(sub(c.target, c.pos));
    const right = norm(cross(fwd, c.up));
    const up = cross(right, fwd);
    const v = sub(p, c.pos), depth = dot(v, fwd);
    const th = Math.tan((c.fov * D2R) / 2);
    return [dot(v, right) / depth / (th * aspect), dot(v, up) / depth / th, depth];
  }

  const times = { tL, tRoll, tLift, tC, tD, tTouch, tStop };
  const plan = {
    cfg, K, decl: DEC, cities, from: A, to: B, times,
    sunLon, sunRate, elevAt, sinElevAt: (lat, lon, t) => sinElev(lat, lon, sunLon(t), DEC),
    routeAt, headingAt, lockF, fStar, planeF, planeAt, airK,
    route: { lat: RLAT, lon: RLON, n: N, omega },
    cityLevel, cameraAt, groundHit, project,
    mapXY: (lat, lon) => [lon * K, lat * K],
    /** elevation of the sun (deg) under the plane at t */
    planeElev: (t) => { const p = planeAt(t); return elevAt(p.lat, p.lon, t); },
    fingerprint() {
      const r = (v, d = 5) => (+v).toFixed(d);
      const s = [r(tL), r(tRoll), r(tC), r(tD), r(tStop), r(sunLon(7.5)), r(planeF(10), 6)]
        .concat(cities.map((c) => `${c.on.map((v) => r(v, 3)).join(",")}/${c.off.map((v) => r(v, 3)).join(",")}`)).join("|");
      return fnv(s);
    },
  };
  return plan;
}
