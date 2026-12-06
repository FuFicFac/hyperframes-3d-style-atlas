// styles/hourglass/pour.js — the hourglass planner. Pure, Node-safe (no THREE, no window, no DOM).
//
// One run of an hourglass as closed forms of t plus small precomputed tables:
//   - GLASS: the bulb profile (cosine-ramped funnel + superellipse shoulder), outer and inner, mirrored about the neck.
//   - SIM CLOCK: tau(t) = integral of a planned rate curve (0 while flipping, 1 = real time, 0.3 = the slow-motion
//     macro, ~9 = the time-lapse). Trapezoid table at 1/1200 s, linear lookup. Drained fraction f = tau / T, where T is
//     tau at the planned end of the run: CONSTANT MASS FLOW in sim time, so top loss = bottom gain at every t.
//   - UPPER BULB: volume V0 (1 - f) -> flat level L with a pit (depth D, radius rc) over the neck, solved by bisection
//     on the exact slice integral; tabulated over f.
//   - LOWER BULB: volume V0 f -> a cone at the angle of repose with apex height a, by bisection; tabulated over f.
//   - FLIP: the glass turns end over end (the packed sand rides along as the mirror image of a finished lower cone),
//     lands, and the sand slumps to the neck end (profile morph).
//   - STREAM: grain k leaves the neck at tau_k = k / n with seeded offsets and falls ballistically (in sim time) until
//     it meets the cone; the last grains thin out before the end.
//   - AVALANCHES: seeded slide events on the lower cone (a lump running down one side, a light streak behind it).
// Local frame: metres, y up, y = 0 at the neck centre; upper bulb y > 0, lower bulb y < 0.
import { rng, clamp, ease, smoothstep, hash01 } from "../../kit/time.js";

const PI = Math.PI;

// ------------------------------------------------------------------------------------------------ the glass
export const GLASS = {
  Hb: 0.112,       // neck centre to the end of one bulb (outer)
  Rm: 0.066,       // widest outer radius
  rn: 0.0062,      // outer radius at the neck
  rni: 0.0032,     // inner radius at the neck (the stream's bore)
  wall: 0.0022,    // glass wall
  um: 0.66,        // fraction of Hb where the funnel ramp reaches full width
  p: 3.2,          // superellipse exponent of the shoulder / end
  repose: 0.62,    // tan(angle of repose) ~ 32 deg
  eps: 0.0005,     // sand sits this far inside the inner wall
  disc: { r: 0.092, h: 0.02, gap: 0.002 },
  posts: { R: 0.079, r: 0.0062, bead: 0.0094, n: 3 },
};
const G = GLASS;
export const HALF = G.Hb + G.disc.gap + G.disc.h; // neck centre to the outside of a disc (= rest height of the neck)

function shape(s, H, R, r0) {
  const u = clamp(s / H, 0, 1);
  if (u <= G.um) { const v = u / G.um; return r0 + (R - r0) * (1 - Math.cos(PI * v)) / 2; }
  const w = (u - G.um) / (1 - G.um);
  return R * Math.pow(Math.max(0, 1 - Math.pow(w, G.p)), 1 / G.p);
}
/** outer radius at distance s from the neck (either bulb) */
export const rOuter = (s) => shape(Math.abs(s), G.Hb, G.Rm, G.rn);
/** inner radius at distance s from the neck */
export const HI = G.Hb - G.wall;
export const rInner = (s) => shape(Math.abs(s), HI, G.Rm - G.wall, G.rni);
/** where sand may be: just inside the inner wall */
const wS = (s) => Math.max(0, rInner(s) - G.eps);
const SEND = HI - G.eps; // sand never reaches the very end

/** glassProfile(n) -> [[r, y], ...] outer profile from the lower end (y = -Hb) to the upper end (y = +Hb) */
export function glassProfile(n = 160) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const y = -G.Hb + (2 * G.Hb * i) / n;
    // crowd samples toward the neck and the ends (cosine spacing per half)
    pts.push([rOuter(y), y]);
  }
  return pts;
}
/** innerProfile(n) -> inner wall profile, same order (for the glass's inside surface) */
export function innerProfile(n = 160) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const y = -HI + (2 * HI * i) / n; pts.push([rInner(y), y]); }
  return pts;
}

// ------------------------------------------------------------------------------------------------ volumes
const NS = 220; // slices
/** upper sand volume for level L, pit depth D, pit radius rc */
export function volUpper(L, D, rc) {
  if (L <= 0) return 0;
  let v = 0;
  const ds = L / NS;
  for (let i = 0; i < NS; i++) {
    const s = (i + 0.5) * ds, w = wS(s);
    let hole = 0;
    if (D > 1e-9 && s > L - D) hole = Math.min(w, rc * (1 - Math.sqrt(Math.max(0, (L - s) / D))));
    v += PI * (w * w - hole * hole) * ds;
  }
  return v;
}
/** lower sand volume for apex at depth sa below the neck (cone at the angle of repose) */
export function volLower(sa) {
  if (sa >= SEND) return 0;
  let v = 0;
  const ds = (SEND - sa) / NS;
  for (let i = 0; i < NS; i++) {
    const s = sa + (i + 0.5) * ds, r = Math.min(wS(s), (s - sa) / G.repose);
    v += PI * r * r * ds;
  }
  return v;
}
const bisect = (f, lo, hi, it = 46) => { for (let i = 0; i < it; i++) { const m = 0.5 * (lo + hi); if (f(m)) hi = m; else lo = m; } return 0.5 * (lo + hi); };

// ------------------------------------------------------------------------------------------------ profiles
// Every sand profile runs axis-low -> outward -> up -> inward -> axis-high (so lathes wind the same way and morph).
const NP = 96;
function resample(pts, n = NP) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = cum[cum.length - 1] || 1, out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (tot * i) / (n - 1);
    while (j < pts.length - 2 && cum[j + 1] < s) j++;
    const u = clamp((s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-12));
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u]);
  }
  return out;
}
/** upper sand: neck -> wall up to L -> flat -> pit down to the axis */
function upperPoints(L, D, rc) {
  const pts = [[0, 0]];
  const M = 40;
  for (let i = 0; i <= M; i++) { const s = (L * i) / M; pts.push([wS(s), s]); }
  const K = 44, r0 = wS(L);
  for (let i = 1; i <= K; i++) {
    const r = r0 * (1 - i / K);
    const y = r < rc && D > 0 ? L - D * (1 - r / rc) ** 2 : L;
    pts.push([r, y]);
  }
  return pts;
}
/** where a cone y = base + r tan (in "distance from the neck" s) meets the wall */
function coneMeet(sa) { return bisect((s) => wS(s) - (s - sa) / G.repose < 0, sa, SEND); }
/** lower sand (in s = depth below the neck): end axis -> wall up to the meet -> cone in to the apex. Returns [r, s]. */
function conePoints(sa) {
  const sm = coneMeet(sa), pts = [[0, SEND]];
  const M = 36;
  for (let i = 0; i <= M; i++) { const s = SEND - ((SEND - sm) * i) / M; pts.push([wS(s), s]); }
  const rm = (sm - sa) / G.repose, K = 48;
  for (let i = 1; i <= K; i++) { const r = rm * (1 - i / K); pts.push([r, sa + r * G.repose]); }
  return { pts, wallCount: M + 2, rm, sm };
}

// ------------------------------------------------------------------------------------------------ the plan
/**
 * createPlan(cfg) -> plan. cfg = { duration, seed, fill, flip:{t0,t1,lift,land,settle}, slump:[t0,t1],
 *   rate:[[t, r], ...] (piecewise, smoothstep between keys), tEnd, stream:{ n, v0, dv, spread, lat, y0, g, r, thin },
 *   pit:{ depth, grow, frac, radius }, avalanches:[{ t, dur, phi, amp }], rollers:[{ t, dur, phi }], extraEvents }
 */
export function createPlan(cfg) {
  const R = rng(cfg.seed ?? 155);
  const fill = cfg.fill ?? 0.8;
  const VB = volUpper(SEND, 0, 0);          // one bulb's sand-able volume
  const V0 = VB * fill;

  // ---- sim clock: rate keys with smoothstep blends, integrated once
  const keys = cfg.rate;
  const rateAt = (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [ta, ra] = keys[i], [tb, rb] = keys[i + 1];
      if (t <= tb) return ra + (rb - ra) * smoothstep(ta, tb, t);
    }
    return keys[keys.length - 1][1];
  };
  const DT = 1 / 1200, NT = Math.ceil(cfg.duration / DT) + 2;
  const tauTab = new Float64Array(NT);
  for (let i = 1; i < NT; i++) tauTab[i] = tauTab[i - 1] + 0.5 * (rateAt((i - 1) * DT) + rateAt(i * DT)) * DT;
  const tau = (t) => {
    const x = clamp(t, 0, (NT - 1) * DT) / DT, i = Math.min(NT - 2, Math.floor(x)), u = x - i;
    return tauTab[i] + (tauTab[i + 1] - tauTab[i]) * u;
  };
  const T = tau(cfg.tEnd);                   // sim seconds in one run
  const fAt = (t) => clamp(tau(t) / T);

  // ---- upper table over f: level, pit depth, pit radius
  const P = cfg.pit;
  const pitFor = (f, L) => {
    const D = Math.min(P.depth * smoothstep(0, P.grow, f), P.frac * L);
    return { D, rc: P.radius * wS(L) };
  };
  const NF = 400, upTab = [], loTab = [];
  for (let i = 0; i <= NF; i++) {
    const f = i / NF, V = V0 * (1 - f);
    const L = V <= 0 ? 0 : bisect((L) => { const { D, rc } = pitFor(f, L); return volUpper(L, D, rc) >= V; }, 0, SEND);
    const { D, rc } = pitFor(f, L);
    upTab.push([L, D, rc]);
    const Vl = V0 * f;
    const sa = Vl <= 0 ? SEND : bisect((sa) => volLower(sa) <= Vl, 0, SEND); // smaller sa = more sand
    loTab.push(sa);
  }
  const tab = (arr, f) => { const x = clamp(f) * NF, i = Math.min(NF - 1, Math.floor(x)), u = x - i; return [arr[i], arr[i + 1], u]; };
  const upperAt = (f) => { const [a, b, u] = tab(upTab, f); return { L: a[0] + (b[0] - a[0]) * u, D: a[1] + (b[1] - a[1]) * u, rc: a[2] + (b[2] - a[2]) * u }; };
  const apexS = (f) => { const [a, b, u] = tab(loTab, f); return a + (b - a) * u; };

  // ---- flip + slump
  const F = cfg.flip, S = cfg.slump;
  const flipAt = (t) => {
    const turn = ease.inOutCubic((t - F.t0) / (F.t1 - F.t0));
    const up = ease.outCubic(t / F.rise);
    const down = ease.inCubic((t - F.downAt) / (F.land - F.downAt));
    let lift = F.lift * (t < F.downAt ? up : 1 - down);
    if (t > F.land) { const k = t - F.land; lift += F.settle * Math.exp(-k * 14) * Math.abs(Math.sin(k * 26)); }
    return { angle: PI * (1 - turn), lift: Math.max(0, lift) };
  };
  const SA1 = apexS(1); // a finished run: the packed sand before the flip is its mirror image
  const prePts = (() => { const c = conePoints(SA1); return resample(c.pts.slice().reverse().map(([r, s]) => [r, s])); })();
  // mirror of the lower cone in the upper bulb: lower uses s = depth below the neck, the upper bulb has y = s.
  // conePoints runs end -> wall -> apex; reversed it runs apex -> wall -> end (axis-low -> out -> up -> in -> axis-high).
  const u0 = upperAt(0);
  const post0 = resample(upperPoints(u0.L, u0.D, u0.rc));
  const slumpAt = (t) => ease.inQuad((t - S[0]) / (S[1] - S[0]));

  /** upperProfile(t) -> [[r, y], ...] (NP points) for the upper sand */
  const upperProfile = (t) => {
    if (t < S[0]) return prePts;
    const k = slumpAt(t);
    if (k < 1) return prePts.map((p, i) => [p[0] + (post0[i][0] - p[0]) * k, p[1] + (post0[i][1] - p[1]) * k]);
    const f = fAt(t);
    if (f >= 1) return null;
    const u = upperAt(f);
    return resample(upperPoints(u.L, u.D, u.rc));
  };
  /** lowerProfile(t) -> { pts: [[r, y]...], surf0 (first index on the cone surface), rm, apexY } or null */
  const lowerProfile = (t) => {
    const f = fAt(t);
    if (f <= 1e-4) return null;
    const sa = apexS(f), c = conePoints(sa);
    return { pts: c.pts.map(([r, s]) => [r, -s]), surf0: c.wallCount - 1, rm: c.rm, apexY: -sa, sm: c.sm };
  };

  // ---- stream: grains in sim time
  const SG = cfg.stream;
  const tauEnd = T;
  const thinFrom = tauEnd - SG.thin;
  const grain = (k) => {
    const h = (j) => hash01(k, j, 155);
    const a = 2 * PI * h(1), rr = SG.spread * Math.sqrt(h(2));
    const la = 2 * PI * h(3), lv = SG.lat * h(4);
    return { x: rr * Math.cos(a), z: rr * Math.sin(a), vx: lv * Math.cos(la), vz: lv * Math.sin(la), v0: SG.v0 + SG.dv * h(5), s: 0.78 + 0.5 * h(6), c: h(7), keep: h(8) };
  };
  const alive = (k) => { const tk = k / SG.n; if (tk < 0 || tk > tauEnd) return false; if (tk > thinFrom) return grain(k).keep < 1 - 0.94 * (tk - thinFrom) / SG.thin; return true; };
  /** grainsAt(t) -> [{ p:[x,y,z], s, c }] airborne grains (local frame) */
  const grainsAt = (t) => {
    const out = [];
    if (t < S[1]) return out;
    const tt = tau(t), f = fAt(t), apex = -apexS(f), maxAge = SG.maxAge;
    const k1 = Math.floor(tt * SG.n), k0 = Math.max(0, Math.floor((tt - maxAge) * SG.n));
    for (let k = k0; k <= k1; k++) {
      if (!alive(k)) continue;
      const age = tt - k / SG.n;
      if (age < 0) continue;
      const g = grain(k);
      const x = g.x + g.vx * age, z = g.z + g.vz * age;
      const y = SG.y0 - g.v0 * age - 0.5 * SG.g * age * age;
      const land = Math.min(apex, -0.004) - Math.hypot(x, z) * G.repose + 0.0006;
      if (y < land) continue;
      out.push({ p: [x, y, z], s: g.s, c: g.c, k });
    }
    return out;
  };
  /** streamAt(t) -> { on (0..1 thread), y0, y1, rate } the solid thread's span and opacity */
  const streamAt = (t) => {
    const tt = tau(t), r = rateAt(t);
    const on = t < S[1] ? 0 : clamp((tt - 0.06) / 0.1) * (1 - clamp((tt - (tauEnd - SG.thin * 0.7)) / (SG.thin * 0.5)));
    return { on, y0: SG.y0, y1: Math.min(-apexS(fAt(t)), -0.004), rate: r };
  };

  // ---- avalanches + rollers (real time, planned)
  const av = cfg.avalanches.map((a, i) => ({ ...a, i, w: a.w ?? 0.55, phi: a.phi ?? R.range(0, 2 * PI) }));
  /** slidesAt(t) -> [{ q (front, 0 apex .. 1 base), amp, phi, w, streak }] */
  const slidesAt = (t) => {
    const out = [];
    for (const a of av) {
      if (t < a.t || t > a.t + a.dur + a.fade) continue;
      const u = (t - a.t) / a.dur;
      const q = 0.08 + 0.95 * ease.outQuad(u);
      const amp = a.amp * (u < 1 ? smoothstep(0, 0.12, u) * (1 - 0.6 * u) : 0);
      const streak = u < 1 ? smoothstep(0, 0.2, u) : 1 - clamp((t - a.t - a.dur) / a.fade);
      out.push({ q, amp, phi: a.phi, w: a.w, streak, reach: Math.min(1, q + 0.05) });
    }
    return out;
  };
  const rl = (cfg.rollers ?? []).map((r, i) => ({ ...r, i }));
  /** rollersAt(t) -> [{ q, phi, spin }] grains rolling down the cone surface */
  const rollersAt = (t) => rl.filter((r) => t >= r.t && t <= r.t + r.dur).map((r) => {
    const u = (t - r.t) / r.dur;
    return { q: 0.03 + 0.97 * ease.inQuad(u), phi: r.phi, spin: u * 14, s: r.s ?? 1.6 };
  });

  // ---- events (sound reads these; all times are planned constants or table lookups on the clock)
  const events = [];
  events.push({ kind: "lift", t: 0.02 });
  events.push({ kind: "turn", t: F.t0, dur: F.t1 - F.t0 });
  events.push({ kind: "land", t: F.land });
  events.push({ kind: "slump", t: S[0], dur: S[1] - S[0] + 0.25 });
  // stream bed: one hiss per segment, its level and pitch follow the rate at the segment's start
  const tStream = S[1] + 0.05;
  for (let t = tStream; t < cfg.tEnd - 0.2; t += 0.75) events.push({ kind: "hiss", t: Math.round(t * 1000) / 1000, dur: 0.9, rate: Math.round(rateAt(t) * 100) / 100 });
  for (const a of av) events.push({ kind: "slide", t: a.t, dur: a.dur, amp: a.amp });
  for (const r of rl) events.push({ kind: "roll", t: r.t, dur: r.dur });
  events.push({ kind: "last", t: cfg.tEnd + 0.12 });
  for (const e of cfg.extraEvents ?? []) events.push(e);
  events.sort((a, b) => a.t - b.t);

  return {
    V0, VB, T, tau, rateAt, fAt, upperAt, apexS, flipAt, slumpAt, upperProfile, lowerProfile, grainsAt, streamAt,
    slidesAt, rollersAt, events, avalanches: av, NP, cfg,
    /** volume check: top + bottom (sand in flight ignored) */
    volumes(t) { const f = fAt(t); const u = upperAt(f); return { top: volUpper(u.L, u.D, u.rc), bottom: volLower(apexS(f)), V0 }; },
  };
}

/** fingerprint(plan) -> short hex over event times, the clock and sampled sand states (print in Node and the page) */
export function fingerprint(plan, times = [0.5, 1.3, 2, 4, 6.5, 8, 9.5, 10.5, 11.5, 12.4, 13, 14.5]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e5) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  for (const t of times) {
    mix(plan.tau(t)); mix(plan.fAt(t) * 1000);
    const u = plan.upperAt(plan.fAt(t)); mix(u.L * 1000); mix(u.D * 1000);
    mix(plan.apexS(plan.fAt(t)) * 1000);
    mix(plan.grainsAt(t).length);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
