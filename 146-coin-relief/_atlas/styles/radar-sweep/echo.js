// styles/radar-sweep/echo.js — the radar plan for "Radar Sweep". Pure: no THREE, no window, no DOM.
// Imported by style.js (picture) and by the demo's scene.config.js (sound, framing gate) in plain Node.
//
// World: the antenna stands at the origin; ground = XZ, north = -Z, bearings clockwise from north (east = +X).
// - Antenna bearing φ(t) = φ0 + ω·t (closed form, constant rate).
// - Targets move on straight planned courses: p(t) = p0 + v·t (boats on the sea, one plane at altitude).
// - Pulses leave the antenna on a fixed schedule (every half turn) as an arc of half-width `sector` around φ(t_e), at
//   speed c. A pulse meets target i when |p(t)| = c·(t − t_e) (bisection, fixed 48 steps); if the target's bearing
//   is inside the arc there, an echo ring starts at the target and is home after another |p|/c: range = c·delay/2.
// - The scope paints target i whenever the beam crosses its bearing: the roots of wrapπ(φ(t) − bearing(p(t))) = 0,
//   found once at load on a fixed grid + bisection. A blip painted at t_k fades as exp(−(t − t_k)/τ).
// Everything the picture needs at time t is read from these precomputed tables; nothing steps in renderAt.
import { fbm2 } from "../../kit/noise.js";

export const TAU = Math.PI * 2;
export const wrap = (a) => ((a % TAU) + TAU) % TAU;
export const wrapPi = (a) => { const w = wrap(a + Math.PI) - Math.PI; return w; };
/** bearing of a ground point (x, z): 0 = north (−Z), π/2 = east (+X) */
export const bearingOf = (x, z) => wrap(Math.atan2(x, -z));
/** unit ground vector for a bearing */
export const dirOf = (b) => [Math.sin(b), -Math.cos(b)];
const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
const r3 = (v) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------------------------------------ the land
/**
 * landField(L) -> { inside(x, z) (metres inside the coast, negative at sea), height(x, z) }
 * L = { tip: [x, z], neck: [x, z], r0, r1, coastX, seed, wobble, plateau, cliff }
 * A peninsula (a tapered capsule from the mainland `neck` to the headland `tip`) joined to a mainland whose coast runs
 * north-south at x = coastX. The coastline wobbles with seeded fbm so it reads as a real shore on the scope.
 */
export function landField(L) {
  const [ax, az] = L.neck, [bx, bz] = L.tip;
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  function inside(x, z) {
    const h = clamp(((x - ax) * dx + (z - az) * dz) / len2);
    const qx = ax + dx * h, qz = az + dz * h;
    const rad = L.r1 + (L.r0 - L.r1) * h; // r1 at the mainland, r0 at the tip
    const cap = rad - Math.hypot(x - qx, z - qz);
    const main = L.coastX - x + 6 * Math.sin(z * 0.045 + 1.3) + 3 * Math.sin(z * 0.11);
    const wob = (fbm2(x * 0.06 + 40, z * 0.06 + 40, { seed: L.seed, octaves: 3 }) - 0.5) * 2 * L.wobble;
    return Math.max(cap, main) + wob;
  }
  function height(x, z) {
    const d = inside(x, z);
    if (d <= -2) return -2.5;
    const cliff = clamp((d + 0.6) / L.cliff);
    const s = cliff * cliff * (3 - 2 * cliff);
    const roll = (fbm2(x * 0.04, z * 0.04, { seed: L.seed + 7, octaves: 3 }) - 0.5) * 2 * L.roll;
    return -2.5 + (L.plateau + 2.5) * s + roll * s * clamp(d / 10);
  }
  return { inside, height };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan
 * cfg = {
 *   duration, period (s per turn), facing: { t, bearing } (the antenna faces `bearing` at time t),
 *   c (pulse speed m/s), range (m), sector (half-width of a pulse arc, rad), edge (soft sector edge, rad),
 *   pulses: { t0, t1, step, skip: [t...] }, tau (blip fade s), scopeOn (s: the scope starts painting),
 *   targets: [{ id, kind: "boat"|"plane", at, bearing, range, heading, speed, alt }]
 *        (position at time `at` given as bearing/range; heading = course over ground, bearing convention; speed m/s)
 * }
 */
export function createPlan(cfg) {
  const omega = TAU / cfg.period;
  const phi0 = cfg.facing.bearing - omega * cfg.facing.t;
  const dishAngle = (t) => phi0 + omega * t; // unwrapped
  const dish = (t) => wrap(dishAngle(t));

  const targets = cfg.targets.map((T, i) => {
    const [ux, uz] = dirOf(T.bearing), [hx, hz] = dirOf(T.heading);
    const px = ux * T.range - hx * T.speed * T.at, pz = uz * T.range - hz * T.speed * T.at;
    return { ...T, i, p0: [px, pz], v: [hx * T.speed, hz * T.speed], alt: T.alt ?? 0 };
  });
  const pos = (i, t) => { const T = targets[i]; return [T.p0[0] + T.v[0] * t, T.p0[1] + T.v[1] * t]; };

  // pulses on a schedule (every half turn by default)
  const pulses = [];
  const P = cfg.pulses;
  for (let k = 0; ; k++) {
    const te = Math.round((P.t0 + k * P.step) * 1e6) / 1e6;
    if (te > P.t1 + 1e-9) break;
    if ((P.skip ?? []).some((s) => Math.abs(s - te) < 1e-6)) continue;
    pulses.push({ k: pulses.length, te, bearing: dish(te) });
  }

  // echoes: pulse meets target
  const echoes = [];
  const near = [];
  for (const pu of pulses) {
    for (const T of targets) {
      const f = (t) => cfg.c * (t - pu.te) - Math.hypot(...pos(T.i, t));
      let lo = pu.te, hi = pu.te + (2 * cfg.range) / cfg.c;
      if (f(hi) < 0) continue;
      for (let it = 0; it < 48; it++) { const m = 0.5 * (lo + hi); if (f(m) < 0) lo = m; else hi = m; }
      const th = 0.5 * (lo + hi);
      const [x, z] = pos(T.i, th);
      const dist = Math.hypot(x, z);
      if (dist > cfg.range) continue;
      const off = Math.abs(wrapPi(bearingOf(x, z) - pu.bearing));
      near.push({ pulse: pu.k, target: T.id, offDeg: Math.round((off * 180) / Math.PI * 10) / 10 });
      if (off > cfg.sector) continue;
      echoes.push({ pulse: pu.k, te: pu.te, target: T.i, id: T.id, th, x, z, dist, home: th + dist / cfg.c, off });
    }
  }

  // paints: the beam crosses each target's bearing (grid scan + bisection; at load only)
  const paints = targets.map(() => []);
  const scan0 = cfg.scopeOn - cfg.period * 0.5, scan1 = cfg.duration + 0.5, dt = cfg.period / 96;
  for (const T of targets) {
    const d = (t) => { const [x, z] = pos(T.i, t); return wrapPi(dishAngle(t) - bearingOf(x, z)); };
    let ta = scan0, da = d(ta);
    for (let n = 1; ta < scan1; n++) {
      const tb = scan0 + n * dt, db = d(tb);
      if (da < 0 && db >= 0 && db - da < Math.PI) {
        let lo = ta, hi = tb;
        for (let it = 0; it < 48; it++) { const m = 0.5 * (lo + hi); if (d(m) < 0) lo = m; else hi = m; }
        const tk = 0.5 * (lo + hi);
        if (tk >= cfg.scopeOn) { const [x, z] = pos(T.i, tk); paints[T.i].push({ t: tk, x, z }); }
      }
      ta = tb; da = db;
    }
  }

  /** pulse arcs alive at t: [{ r, bearing, level }] (level fades toward the range) */
  function pulsesAt(t) {
    const out = [];
    for (const pu of pulses) {
      const r = cfg.c * (t - pu.te);
      if (r <= 0 || r > cfg.range * 1.08) continue;
      const level = Math.pow(1 - clamp(r / (cfg.range * 1.08)), 0.7) * clamp(r / 1.5);
      out.push({ r, bearing: pu.bearing, level });
    }
    return out;
  }
  /** echo rings alive at t: [{ x, z, r, level, toHome }] (centred on where the pulse met the target) */
  function echoesAt(t) {
    const out = [];
    for (const e of echoes) {
      const r = cfg.c * (t - e.th);
      if (r <= 0 || r > e.dist + 6) continue;
      const level = clamp(r / 1.2) * (1 - clamp((r - e.dist) / 6)) * (0.75 + 0.25 * (1 - r / (e.dist + 6)));
      out.push({ x: e.x, z: e.z, r, level, dist: e.dist });
    }
    return out;
  }
  /** antenna flash at t: 0..1, the most recent echo home (and a softer flash when a pulse leaves) */
  function dishFlash(t) {
    let f = 0;
    for (const e of echoes) { const a = t - e.home; if (a >= 0 && a < 1.2) f = Math.max(f, Math.exp(-a / 0.22)); }
    let g = 0;
    for (const pu of pulses) { const a = t - pu.te; if (a >= 0 && a < 0.6) g = Math.max(g, Math.exp(-a / 0.1)); }
    return { echo: f, ping: g };
  }
  /** blips at t: per target the last `max` paints, oldest first: { x, z, age, level } */
  function blipsAt(t, max = 6) {
    const out = [];
    for (const T of targets) {
      const list = paints[T.i].filter((p) => p.t <= t);
      for (const p of list.slice(-max)) {
        const age = t - p.t;
        out.push({ target: T.i, kind: T.kind, x: p.x, z: p.z, age, level: Math.exp(-age / cfg.tau) });
      }
    }
    return out;
  }
  /** score events from the tables (times rounded to ms; integer data only) */
  const events = [];
  for (const pu of pulses) if (pu.te >= 0 && pu.te < cfg.scopeOn) events.push({ kind: "ping", t: r3(pu.te), k: pu.k });
  for (const e of echoes) if (e.home >= 0 && e.home < cfg.scopeOn + 0.4) events.push({ kind: "echo", t: r3(e.home), target: e.target, far: e.dist > cfg.range * 0.5 ? 1 : 0 });
  for (const T of targets) for (const p of paints[T.i]) if (p.t < cfg.duration - 0.05) events.push({ kind: "paint", t: r3(p.t), target: T.i, plane: T.kind === "plane" ? 1 : 0 });
  events.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));

  return { cfg, omega, phi0, dish, dishAngle, targets, pos, pulses, echoes, near, paints, pulsesAt, echoesAt, dishFlash, blipsAt, events };
}

/** fingerprint(plan): echo + paint times and positions (rounded) -> 8 hex chars; compared between Node and the page */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (n) => { h ^= n & 0xffffffff; h = Math.imul(h, 16777619) >>> 0; };
  for (const e of plan.echoes) { mix(Math.round(e.th * 1000)); mix(Math.round(e.home * 1000)); mix(e.target); mix(Math.round(e.dist * 100)); }
  for (const list of plan.paints) for (const p of list) { mix(Math.round(p.t * 1000)); mix(Math.round(p.x * 100)); mix(Math.round(p.z * 100)); }
  for (const ev of plan.events) mix(Math.round(ev.t * 1000) + ev.kind.length * 7919);
  return h.toString(16).padStart(8, "0");
}
