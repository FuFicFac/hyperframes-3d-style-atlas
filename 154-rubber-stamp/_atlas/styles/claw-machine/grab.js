// styles/claw-machine/grab.js — the claw-machine planner. Pure, Node-safe (no THREE, no window, no DOM): imported by
// style.js for the picture and by the demo's scene.config.js for the sound, so both come from ONE plan.
//
// World: cabinet interior x -1..1, z -0.5..0.5 (front glass at z = 0.52), y 0 (deck) .. 1.25 (ceiling). The gantry's
// carriage hangs at y = CLAW.carriageY; the claw swings on its cable about that point. The chute (an acrylic-walled bin)
// fills the front-left corner.
//
// Phases (all closed form in t): traverse X, traverse Z, aim, open, drop, close, squeeze, lift, slip (prongs relax, the
// capsule slides to prong 0's tip), swing (damped pendulum about the tip), carry, release, fall, bounce, pop (lid opens,
// a prize star rises, a burst of stars on ballistic arcs). The capsule's grip state is PLANNED, never simulated.
import { rng, clamp, lerp, smoothstep, ease } from "../../kit/time.js";

export const CAB = { x0: -1.0, x1: 1.0, z0: -0.5, z1: 0.5, h: 1.25, glassZ: 0.52 };
export const CHUTE = { x0: -1.0, x1: -0.54, z0: 0.06, z1: 0.5, wallH: 0.44, binY: 0.1, c: [-0.77, 0.28] };
// claw geometry (hub-local metres; y up, prong 0 points to +x). Prong curve: pivot-local [radial out, y].
export const CLAW = {
  carriageY: 1.14,
  hubR: 0.07, hubH: 0.11, hubTop: 0.055,
  pivotR: 0.058, pivotY: -0.045,
  prong: [[0, 0], [0.05, -0.055], [0.075, -0.14], [0.068, -0.225], [0.036, -0.282], [0.002, -0.298]],
  prongR: 0.013,
  open: 0.6, closed: -0.03, weak: 0.22, release: 0.75,
};
export const CAPSULE = { r: 0.092, holdY: -0.205 };
export const PRIZE = { capsule: 0.068, sphere: 0.06, cube: 0.1, star: 0.078 };

const S5 = (u) => { u = clamp(u); return u * u * u * (u * (u * 6 - 15) + 10); };          // smootherstep
const A5 = (u) => { if (u <= 0 || u >= 1) return 0; return (60 * u - 180 * u * u + 120 * u * u * u) / 5.7735; }; // its 2nd derivative, peak ±1
const seg = (t, t0, t1) => clamp((t - t0) / (t1 - t0));

/** rotate v by Rz(ax)·Rx(az) (the claw's sway about its carriage; Three Euler order "ZXY" with y = 0) */
export function swayRotate(ax, az, v) {
  const [x, y, z] = v;
  const cy = Math.cos(az), sy = Math.sin(az);
  const y1 = y * cy - z * sy, z1 = y * sy + z * cy;            // Rx(az)
  const c = Math.cos(ax), s = Math.sin(ax);
  return [x * c - y1 * s, x * s + y1 * c, z1];                 // Rz(ax)
}

/** prong tip in hub-local coordinates (prong k at azimuth k·120°, opening angle a) */
export function prongTip(a, k = 0) {
  const [tx, ty] = CLAW.prong[CLAW.prong.length - 1];
  const rx = tx * Math.cos(a) - ty * Math.sin(a), ry = tx * Math.sin(a) + ty * Math.cos(a);
  const phi = (k * 2 * Math.PI) / 3, r = CLAW.pivotR + rx;
  return [r * Math.cos(phi), CLAW.pivotY + ry, -r * Math.sin(phi)];
}

// ---------------------------------------------------------------------------------------------- the prize pile
/** makePile({ seed, gold }) -> { items:[{ type, p, rot, s, c }], gold:{ p } } — seeded layered pile, chute and gold kept clear */
export function makePile(cfg) {
  const R = rng(cfg.seed ?? 130);
  const G = cfg.gold;
  const items = [];
  const step = 0.118;
  const mound = (x, z) => 0.05 * Math.max(0, 1 - ((x - 0.15) * (x - 0.15)) / 0.9 - (z * z) / 0.6) + 0.025 * (0.5 - z);
  const types = ["capsule", "capsule", "capsule", "sphere", "cube", "star", "star", "capsule", "sphere"];
  for (let layer = 0; layer < 3; layer++) {
    const off = layer % 2 ? step / 2 : 0;
    for (let x = CAB.x0 + 0.07 + off; x < CAB.x1 - 0.05; x += step) {
      for (let z = CAB.z0 + 0.07 + off; z < CAB.z1 - 0.04; z += step) {
        const jx = x + R.range(-0.03, 0.03), jz = z + R.range(-0.03, 0.03);
        const type = R.pick(types);
        const ci = R.int(0, 7);
        const rot = [R.range(0, 6.283), R.range(0, 6.283), R.range(0, 6.283)];
        const sz = R.range(0.92, 1.1);
        const keep = layer < 2 || R.next() < 0.55;
        if (!keep) continue;
        // keep the chute (+ a margin by its acrylic walls) clear
        if (jx < CHUTE.x1 + 0.06 && jz > CHUTE.z0 - 0.06) continue;
        const y = 0.06 + layer * 0.088 + mound(jx, jz) + R.range(-0.012, 0.012);
        const dg = Math.hypot(jx - G[0], jz - G[1]);
        // the gold capsule sits proud of the pile: nothing above its lower third within the prongs' reach
        if (dg < 0.2 && y > G[2] - 0.14) continue;
        items.push({ type, p: [jx, y, jz], rot, s: sz, c: ci });
      }
    }
  }
  return { items, gold: { p: [G[0], G[2], G[1]] } };
}

// ---------------------------------------------------------------------------------------------- the plan
/**
 * createPlan(cfg) -> plan. cfg = { home:[x,z], target:[x,z], goldY, times:{...}, swing:{...}, burst:{...}, seed }.
 * All query functions are pure functions of t.
 */
export function createPlan(cfg) {
  const T = cfg.times;
  const [hx, hz] = cfg.home, [gx, gz] = cfg.target;
  const goldY = cfg.goldY;
  const pile = makePile({ seed: cfg.seed, gold: [gx, gz, goldY] });
  const SW = cfg.swing;
  const yc = CLAW.carriageY;
  const restL = cfg.restL, liftL = cfg.liftL ?? restL;
  // cable length at the grip: hub so the held capsule centre sits exactly on the gold capsule
  const gripL = yc - (goldY - CAPSULE.holdY) - CLAW.hubTop;

  // ---- gantry: carriage x, bridge z
  function gantryAt(t) {
    let x = hx, z = hz;
    if (t < T.carry0) {
      x = lerp(hx, gx, S5(seg(t, T.x0, T.x1)));
      z = lerp(hz, gz, S5(seg(t, T.z0, T.z1)));
    } else {
      const u = S5(seg(t, T.carry0, T.carry1));
      x = lerp(gx, hx, u); z = lerp(gz, hz, u);
    }
    return { x, z };
  }
  // ---- the claw's sway on its cable: lag by the move's acceleration, then a damped settle
  const settle = (t, t1, amp, w, zeta) => (t <= t1 ? 0 : amp * Math.exp(-zeta * (t - t1)) * Math.sin(w * (t - t1)));
  function swayRaw(t) {
    const k = SW.claw;
    const dx = gx - hx, dz = gz - hz;
    let ax = -k * dx * A5(seg(t, T.x0, T.x1)) + settle(t, T.x1, 0.55 * k * dx, SW.clawW, SW.clawZeta);
    let az = k * dz * A5(seg(t, T.z0, T.z1)) - settle(t, T.z1, 0.55 * k * dz, SW.clawW, SW.clawZeta);
    // carry (both axes)
    ax += -k * (hx - gx) * A5(seg(t, T.carry0, T.carry1)) + settle(t, T.carry1, 0.55 * k * (hx - gx), SW.clawW, SW.clawZeta);
    az += k * (hz - gz) * A5(seg(t, T.carry0, T.carry1)) - settle(t, T.carry1, 0.55 * k * (hz - gz), SW.clawW, SW.clawZeta);
    return { ax, az };
  }
  // ---- cable length
  function cableAt(t) {
    if (t < T.drop0) return restL;
    if (t < T.lift0) return lerp(restL, gripL, ease.inOutSine(seg(t, T.drop0, T.drop1)));
    return lerp(gripL, liftL, ease.inOutSine(seg(t, T.lift0, T.lift1)));
  }
  // ---- prong opening angle
  function prongAt(t) {
    let a = CLAW.closed;
    if (t < T.open0) a = CLAW.closed + 0.06;                       // at rest: loosely closed
    else if (t < T.close0) a = lerp(CLAW.closed + 0.06, CLAW.open, ease.outCubic(seg(t, T.open0, T.open1)));
    else if (t < T.slip0) a = lerp(CLAW.open, CLAW.closed, ease.inOutCubic(seg(t, T.close0, T.close1)));
    else if (t < T.rel0) a = lerp(CLAW.closed, CLAW.weak, ease.outCubic(seg(t, T.slip0, T.slip0 + 0.22)));
    else a = lerp(CLAW.weak, CLAW.release, ease.outCubic(seg(t, T.rel0, T.rel0 + 0.25)));
    // a little squeeze shudder after the close (motor straining)
    if (t > T.close1 && t < T.lift0) a += 0.012 * Math.sin(38 * (t - T.close1)) * Math.exp(-3 * (t - T.close1));
    return a;
  }
  // ---- the pendulum: capsule hanging from prong 0's tip, theta from the tip's downward vertical (hub plane x-y)
  const th0 = SW.theta0, w = SW.w, zeta = SW.zeta, wd = Math.sqrt(Math.max(1e-6, w * w - zeta * zeta));
  function thetaAt(t) {
    if (t < T.hang) return th0;
    const tau = t - T.hang;
    let th = th0 * Math.exp(-zeta * tau) * (Math.cos(wd * tau) + (zeta / wd) * Math.sin(wd * tau));
    // carry kick (capsule lags the claw), then a damped settle
    const dx = hx - gx;
    th += -SW.carryKick * dx * A5(seg(t, T.carry0, T.carry1)) + settle(t, T.carry1, 0.6 * SW.carryKick * dx, wd, zeta * 1.6);
    return th;
  }
  function swayAt(t) {
    const s = swayRaw(t);
    // reaction: the hanging capsule tugs the claw the other way
    if (t >= T.hang && t < T.rel0 + 0.05) s.ax += -SW.react * thetaAt(t) * smoothstep(T.hang, T.hang + 0.1, t);
    else if (t >= T.slip0 && t < T.hang) s.ax += -SW.react * th0 * smoothstep(T.slip0, T.hang, t);
    return s;
  }
  const L_HANG = CAPSULE.r;                                       // hook point on the band, centre below the tip
  function hubWorld(t) {
    const g = gantryAt(t), s = swayAt(t), L = cableAt(t);
    const v = swayRotate(s.ax, s.az, [0, -(L + CLAW.hubTop), 0]);
    return { p: [g.x + v[0], yc + v[1], g.z + v[2]], ax: s.ax, az: s.az, L, gx: g.x, gz: g.z };
  }
  /** capsule centre + tilt in HUB-local coordinates while attached */
  function capsuleLocal(t) {
    const heldP = [0, CAPSULE.holdY, 0];
    if (t < T.hang) {
      // slipping: the prongs relax, the capsule slides down and out to prong 0's tip, tipping onto its side
      const u = ease.inQuad(seg(t, T.slipMove, T.hang));
      const tip = prongTip(CLAW.weak, 0);
      const end = [tip[0] + L_HANG * Math.sin(th0), tip[1] - L_HANG * Math.cos(th0), 0];
      return { p: [lerp(heldP[0], end[0], u), lerp(heldP[1], end[1], u), 0], rz: lerp(0, th0 - Math.PI / 2, ease.inOutSine(u)) };
    }
    const tip = prongTip(prongAt(t), 0);
    const th = thetaAt(t);
    // the catch: a short springy stretch when the band snags the tip
    const tau = t - T.hang;
    const lj = tau > 0 ? 0.018 * Math.exp(-7 * tau) * Math.sin(26 * tau) : 0;
    const l = L_HANG + lj;
    return { p: [tip[0] + l * Math.sin(th), tip[1] - l * Math.cos(th), 0], rz: th - Math.PI / 2 };
  }
  const toWorld = (h, lp) => {
    const v = swayRotate(h.ax, h.az, [lp[0], lp[1] - (h.L + CLAW.hubTop), lp[2]]);
    return [h.gx + v[0], yc + v[1], h.gz + v[2]];
  };
  // release + fall: fixed planned fall (times are table data, not solved from transcendental results)
  const relP = (() => { const h = hubWorld(T.detach); const c = capsuleLocal(T.detach); return { p: toWorld(h, c.p), rz: c.rz + h.ax }; })();
  const landY = CHUTE.binY + CAPSULE.r;
  const goldRest = [gx, goldY, gz];
  /** capsule pose at t: { p:[x,y,z], rz, rx, ry, lid (0 shut .. 1 open), state } */
  function capsuleAt(t) {
    if (t < T.lift0) return { p: goldRest.slice(), rz: 0, rx: 0, ry: cfg.goldYaw ?? 0, lid: 0, state: "pile" };
    if (t < T.detach) {
      const h = hubWorld(t), c = capsuleLocal(t);
      let p = toWorld(h, c.p);
      // ease the hand-over from resting on the pile to riding the claw (no pop at lift start)
      const h0 = hubWorld(T.lift0), c0 = capsuleLocal(T.lift0), p0 = toWorld(h0, c0.p);
      const k = 1 - smoothstep(T.lift0, T.lift0 + 0.3, t);
      p = [p[0] - (p0[0] - goldRest[0]) * k, p[1] - (p0[1] - goldRest[1]) * k, p[2] - (p0[2] - goldRest[2]) * k];
      return { p, rz: c.rz + h.ax, rx: h.az, ry: cfg.goldYaw ?? 0, lid: 0, state: t < T.slip0 ? "held" : t < T.hang ? "slip" : "hang" };
    }
    if (t < T.land) {
      const u = seg(t, T.detach, T.land);
      const y = lerp(relP.p[1], landY, u * u);                    // gravity-like (inQuad)
      const x = lerp(relP.p[0], CHUTE.c[0], ease.outSine(u)), z = lerp(relP.p[2], CHUTE.c[1], ease.outSine(u));
      return { p: [x, y, z], rz: lerp(relP.rz, 0, ease.inOutSine(u)) + 0.6 * Math.sin(Math.PI * u), rx: 0, ry: 0.35, lid: 0, state: "fall" };
    }
    const tau = t - T.land;
    const hop = 0.045 * Math.abs(Math.sin((Math.PI * Math.min(tau, 0.22)) / 0.22)) * (tau < 0.22 ? 1 : 0);
    const lid = ease.outBack(seg(t, T.pop, T.pop + 0.35));
    const wob = t > T.pop ? 0.12 * Math.exp(-6 * (t - T.pop)) * Math.sin(30 * (t - T.pop)) : 0;
    return { p: [CHUTE.c[0], landY + hop, CHUTE.c[1]], rz: wob, rx: 0, ry: 0.35, lid, state: t < T.pop ? "landed" : "open" };
  }
  // the prize star that rises out of the opened capsule
  function prizeAt(t) {
    if (t < T.pop) return { on: 0, p: [CHUTE.c[0], landY, CHUTE.c[1]], spin: 0, s: 0 };
    const u = seg(t, T.pop, T.pop + 0.5);
    return { on: 1, p: [CHUTE.c[0], landY + 0.02 + 0.34 * ease.outBack(u), CHUTE.c[1] + 0.02], spin: 5.5 * (t - T.pop), s: lerp(0.3, 1, ease.outBack(u)) };
  }
  // burst stars: closed-form ballistic arcs from the capsule mouth
  const BR = rng(cfg.seed + 7);
  const BC = cfg.burst;
  const stars = [];
  for (let i = 0; i < BC.count; i++) {
    const a = (i / BC.count) * Math.PI * 2 + BR.range(-0.2, 0.2);
    const sp = BR.range(BC.speed[0], BC.speed[1]);
    stars.push({
      v: [Math.cos(a) * sp * BC.spread, BR.range(BC.up[0], BC.up[1]), Math.sin(a) * sp * BC.spread * 0.45 + 0.05],
      spin: BR.range(-9, 9), s: BR.range(0.55, 1.05), c: BR.int(0, 4), delay: BR.range(0, 0.08),
    });
  }
  function burstAt(t) {
    const o = [CHUTE.c[0], landY + 0.06, CHUTE.c[1]];
    return stars.map((st) => {
      const tau = t - T.pop - st.delay;
      if (tau <= 0) return null;
      const life = clamp(1 - tau / BC.life);
      const p = [o[0] + st.v[0] * tau, o[1] + st.v[1] * tau - 0.5 * BC.g * tau * tau, o[2] + st.v[2] * tau];
      return { p, spin: st.spin * tau, s: st.s * (0.25 + 0.75 * ease.outBack(clamp(tau / 0.18))) * (0.35 + 0.65 * life), c: st.c };
    });
  }
  /** weight of the claw's soft shadow on the pile: on while the claw travels high (traverses, carry), off for the grab */
  function shadowAt(t) {
    return clamp(1 - smoothstep(T.aim, T.open1, t) + smoothstep(T.carry0, T.carry0 + 0.35, t));
  }
  function insetAt(t) {
    const on = smoothstep(T.inset0, T.inset0 + 0.25, t) * (1 - smoothstep(T.inset1 - 0.25, T.inset1, t));
    const g = gantryAt(t);
    return { on, x: g.x, z: g.z };
  }

  // ---- events (sound cues; every time is table data from cfg.times)
  const events = [
    { kind: "start", t: T.x0 - 0.12 },
    { kind: "moveX", t: T.x0, dur: T.x1 - T.x0 },
    { kind: "stop", t: T.x1 },
    { kind: "moveZ", t: T.z0, dur: T.z1 - T.z0 },
    { kind: "stop", t: T.z1 },
    { kind: "aim", t: T.aim },
    { kind: "open", t: T.open0, dur: T.open1 - T.open0 },
    { kind: "drop", t: T.drop0, dur: T.drop1 - T.drop0 },
    { kind: "touch", t: T.drop1 },
    { kind: "close", t: T.close0, dur: T.close1 - T.close0 },
    { kind: "grip", t: T.close1 },
    { kind: "lift", t: T.lift0, dur: T.lift1 - T.lift0 },
    { kind: "slip", t: T.slip0 },
    { kind: "catch", t: T.hang },
  ];
  // creaks at the swing's turning points (theta' = 0 at tau = k·pi/wd for the free pendulum): table data
  for (let k = 1; k <= SW.creaks; k++) {
    const tc = T.hang + (k * Math.PI) / wd;
    if (tc < T.carry0) events.push({ kind: "creak", t: Math.round(tc * 1000) / 1000, k });
  }
  events.push(
    { kind: "carry", t: T.carry0, dur: T.carry1 - T.carry0 },
    { kind: "release", t: T.rel0 },
    { kind: "fall", t: T.detach, dur: T.land - T.detach },
    { kind: "land", t: T.land },
    { kind: "pop", t: T.pop },
    { kind: "win", t: T.pop + 0.12 },
  );
  events.sort((a, b) => a.t - b.t);

  return {
    T, pile, gold: { p: goldRest }, gripL, events,
    gantryAt, swayAt, cableAt, prongAt, thetaAt, hubWorld, capsuleAt, prizeAt, burstAt, insetAt, shadowAt,
  };
}

/** fingerprint(plan) -> short hex over event times, the pile and sampled poses (print it in Node and in the page) */
export function fingerprint(plan, times = [0.5, 2, 4, 6.8, 8, 9.6, 10.2, 11, 12.6, 13.7, 14.4]) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const x = Math.round(v * 1e4) | 0; h ^= x & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= x >>> 16; h = Math.imul(h, 16777619) >>> 0; };
  plan.events.forEach((e) => { mix(e.t); mix(e.dur ?? 0); });
  plan.pile.items.forEach((it) => { mix(it.p[0]); mix(it.p[1]); mix(it.p[2]); mix(it.c); });
  for (const t of times) { const c = plan.capsuleAt(t); mix(c.p[0]); mix(c.p[1]); mix(c.p[2]); mix(plan.prongAt(t)); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
