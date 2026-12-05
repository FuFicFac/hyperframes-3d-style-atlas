// styles/coin-relief/strike.js — the strike plan for "Coin Relief" (Node-safe: no THREE, no window, no DOM).
// Imported by style.js (picture) and by the demo's scene.config.js (camera, SCORE), so sound and picture come from
// the same numbers. Units: metres, seconds. World: the lower die's face is at y = 0 on the press axis (x = z = 0);
// +x runs toward the bin, +z toward the camera.
//
// The plan drives: the blank sliding in and dropping into the collar, the upper die turning to camera and back, the
// slow die stroke, the strike (relief 0 -> 1, rim flow: the blank spreads to fill the collar and thins), the lift, the
// lower die raising the coin out of the collar, the eject (a ballistic flip into the bin), and a stream of identical
// coins pouring from a chute onto a heap. Everything is closed form in t; the only randomness is rng(seed) at build.
import { clamp, lerp, smoothstep, ease, rng, beat } from "../../kit/time.js";

// ------------------------------------------------------------------------------------------------ geometry (m)
export const COIN = { R: 0.15, T: 0.024, relief: 0.0042, blankR: 0.962, blankT: 1.08 };
export const PRESS = {
  bed: { x0: -1.05, x1: 0.6, z0: -0.55, z1: 0.55, top: COIN.T - 0.001, floor: -1.2 },
  collar: { rIn: COIN.R + 0.002, rOut: 0.255, y0: -0.2, top: COIN.T + 0.003 },
  lowerDie: { r: COIN.R, h: 0.2 },
  die: { r: 0.165, h: 0.26, restBottom: 0.44 },       // upper die; its centre is the trunnion pivot
  yoke: { gap: 0.03, arm: 0.05, top: 0.86 },
  ram: { r: 0.11, top: 3.0 },
  posts: { x: 0.62, z: -0.42, r: 0.075, top: 3.0 },
  rails: { x0: -1.05, x1: -0.2, w: 0.022, h: 0.016 },
};
PRESS.die.pivot = PRESS.die.restBottom + PRESS.die.h / 2;
export const BIN = { x0: 0.85, x1: 6.2, z0: -2.6, z1: 1.15, floor: -1.2, top: -0.5, wall: 0.07 };
export const HEAP = { cx: 3.55, cz: -0.75, sx: 1.55, sz: 1.2, base: 0.1, peak: 0.66 };
export const CHUTE = { lip: [3.55, 0.62, -1.55], back: [4.6, 2.7, -4.2], w: 0.42 };

/** heap surface height (world y) at x, z */
export function heapY(x, z) {
  const dx = (x - HEAP.cx) / HEAP.sx, dz = (z - HEAP.cz) / HEAP.sz;
  return BIN.floor + HEAP.base + HEAP.peak * Math.exp(-0.5 * (dx * dx + dz * dz));
}
function heapNormal(x, z) {
  const e = 0.01;
  const gx = (heapY(x + e, z) - heapY(x - e, z)) / (2 * e), gz = (heapY(x, z + e) - heapY(x, z - e)) / (2 * e);
  const l = Math.hypot(gx, 1, gz);
  return [-gx / l, 1 / l, -gz / l];
}

// ------------------------------------------------------------------------------------------------ timing (s)
export const TIMES = {
  slide0: 0.1, slide1: 1.45, drop1: 1.7,             // beat 1: blank slides in, drops into the collar
  tilt0: 2.75, tilt1: 3.85, untilt0: 5.15, untilt1: 5.95, // beat 2: the upper die turns to camera and back
  down0: 6.0, impact: 7.25, dwell: 7.42, up1: 8.55,   // beat 3: slow stroke, the blow, the lift
  raise0: 9.75, raise1: 10.45,                        // beat 4: lower die raises the coin out of the collar
  kick: 12.0, land: 13.4,                             // beat 5: eject flip into the bin
};

/**
 * createStrikePlan({ seed, pour: { rate, t0, t1 }, heap: { spacing, layers }, hero: { land: [x, z], flips } })
 *   -> { blankAt, dieAt, flashAt, lowerDieAt, heroAt, heapCoins, pourCoins, pourAt(i, t), events, TIMES }
 */
export function createStrikePlan(cfg = {}) {
  const T = { ...TIMES, ...(cfg.times ?? {}) };
  const C = COIN, P = PRESS;
  const R = rng(cfg.seed ?? 146);
  const dieTravel = P.die.restBottom - C.T; // the die face meets the struck coin's field

  // ---- upper die: { drop (m, <= 0), tilt (rad), spin (rad, about its own axis) }
  function dieAt(t) {
    const up = beat(t, T.tilt0, T.tilt1 - T.tilt0, "inOutCubic") * (1 - beat(t, T.untilt0, T.untilt1 - T.untilt0, "inOutCubic"));
    let drop = 0;
    if (t >= T.down0 && t < T.impact) {
      const u = (t - T.down0) / (T.impact - T.down0);
      // slow motion: a long creep, then the last of the travel in a rush (still slow enough to follow)
      drop = -dieTravel * (0.55 * ease.inOutSine(Math.min(1, u / 0.78)) + 0.45 * ease.inCubic(clamp((u - 0.55) / 0.45)));
    } else if (t >= T.impact && t < T.dwell) drop = -dieTravel;
    else if (t >= T.dwell && t < T.up1) drop = -dieTravel * (1 - ease.inOutCubic((t - T.dwell) / (T.up1 - T.dwell)));
    return { drop, tilt: up * 1.5, spin: up * Math.PI, up };
  }
  // ---- impact flash + shake envelope
  function flashAt(t) {
    if (t < T.impact - 0.03) return 0;
    if (t < T.impact) return (t - (T.impact - 0.03)) / 0.03;
    return Math.exp(-(t - T.impact) / 0.045);
  }
  function shakeAt(t) {
    if (t < T.impact) return [0, 0];
    const k = Math.exp(-(t - T.impact) / 0.09), w = (t - T.impact) * 70;
    return [0.006 * k * Math.sin(w), 0.004 * k * Math.cos(w * 1.3)];
  }
  // ---- lower die (raises the coin out of the collar in beat 4; drops back after the eject)
  function lowerDieAt(t) {
    return 1.25 * C.T * ease.inOutCubic(beat(t, T.raise0, T.raise1 - T.raise0)) * (1 - beat(t, T.kick + 0.3, 0.5, "inOutSine"));
  }
  // ---- the hero coin: struck?, rim flow, pose
  const HERO = cfg.hero ?? {};
  const landXZ = HERO.land ?? [1.75, 0.45];
  const landN = heapNormal(landXZ[0], landXZ[1]);
  const landY = heapY(landXZ[0], landXZ[1]) + C.T * 0.62;
  const flips = HERO.flips ?? 2;
  const gEff = HERO.g ?? 2.2; // art-directed slow-motion gravity
  function heroAt(t) {
    const struck = t >= T.impact;
    const flow = struck ? 1 : 0; // the metal spreads into the collar under the die (hidden by the die + flash)
    const rS = lerp(C.blankR, 1, flow), tS = lerp(C.blankT, 1, flow);
    let x, y, z = 0, rx = 0, ry = 0, rz = 0, phase = "press";
    const seatY = (C.T * tS) / 2;
    if (t < T.slide1) {
      const u = ease.inOutCubic(beat(t, T.slide0, T.slide1 - T.slide0));
      x = lerp(-0.95, 0, u); y = P.bed.top + 0.002 + seatY; phase = "slide";
    } else if (t < T.drop1) {
      const u = ease.outBounce((t - T.slide1) / (T.drop1 - T.slide1));
      x = 0; y = lerp(P.bed.top + 0.002 + seatY, seatY, u); phase = "drop";
    } else if (t < T.kick) {
      x = 0; y = seatY + lowerDieAt(t);
    } else {
      const D = T.land - T.kick, tau = Math.min(t - T.kick, D);
      const p0 = [0, seatY + lowerDieAt(T.kick), 0];
      const p1 = [landXZ[0], landY, landXZ[1]];
      const vy = (p1[1] - p0[1]) / D + 0.5 * gEff * D;
      x = p0[0] + ((p1[0] - p0[0]) * tau) / D;
      z = p0[2] + ((p1[2] - p0[2]) * tau) / D;
      y = p0[1] + vy * tau - 0.5 * gEff * tau * tau;
      const u = tau / D;
      rx = -flips * Math.PI * 2 * ease.outSine(u); // flips about x: both faces swing past the camera
      ry = 0.5 * Math.sin(u * Math.PI);
      phase = t < T.land ? "flight" : "rest";
      if (t >= T.land) {
        // settle onto the heap slope with a short damped rock
        const s = t - T.land, rock = 0.18 * Math.exp(-s / 0.12) * Math.cos(s * 38);
        rx = Math.atan2(landN[2], landN[1]) * -1 + rock;
        rz = Math.atan2(landN[0], landN[1]) * -1;
        ry = 0;
        y = landY + Math.abs(rock) * 0.02;
      } else {
        // blend into the landing tilt over the last fifth
        const w = smoothstep(0.8, 1, u);
        rx = lerp(rx, -Math.atan2(landN[2], landN[1]), w);
        rz = lerp(0, -Math.atan2(landN[0], landN[1]), w);
      }
    }
    return { pos: [x, y, z], rot: [rx, ry, rz], struck, rS, tS, phase };
  }

  // ---- the heap: static coins in the bin (two jittered layers on the mound)
  const HP = cfg.heap ?? {};
  const sp = HP.spacing ?? 0.23, layers = HP.layers ?? 2;
  const heapCoins = [];
  for (let L = 0; L < layers; L++) {
    const off = L * 0.5 * sp;
    for (let x = BIN.x0 + 0.14 + off; x < BIN.x1 - 0.12; x += sp) {
      for (let z = BIN.z0 + 0.14 + off; z < BIN.z1 - 0.12; z += sp * 0.92) {
        const jx = x + R.range(-0.07, 0.07), jz = z + R.range(-0.07, 0.07);
        const n = heapNormal(jx, jz);
        const y = heapY(jx, jz) - L * 0.045 + R.range(-0.01, 0.01);
        if (y < BIN.floor + C.T * 0.5) continue;
        heapCoins.push({
          pos: [jx, y, jz],
          rot: [-Math.atan2(n[2], n[1]) + R.range(-0.32, 0.32), R.range(0, Math.PI * 2), -Math.atan2(n[0], n[1]) + R.range(-0.32, 0.32)],
          flip: R.chance(0.45) ? 1 : 0,
        });
      }
    }
  }

  // ---- the pour: coins slide down the chute, leave the lip and fall onto the heap
  const PO = cfg.pour ?? {};
  const rate = PO.rate ?? 22, p0t = PO.t0 ?? -2, p1t = PO.t1 ?? 15.2;
  const lip = CHUTE.lip, back = CHUTE.back;
  const slideDur = 0.75, g = 9.8;
  const pourCoins = [];
  const n = Math.round((p1t - p0t) * rate);
  for (let i = 0; i < n; i++) {
    const tl0 = p0t + (i + R.range(-0.35, 0.35)) / rate; // leaves the lip
    const a = R.range(0, Math.PI * 2), rr = Math.sqrt(R.next());
    const lx = HEAP.cx + Math.cos(a) * rr * 0.95, lz = HEAP.cz + 0.25 + Math.sin(a) * rr * 0.8;
    const ly = heapY(lx, lz) + C.T * 0.55 + R.range(0, 0.01);
    const lateral = R.range(-0.14, 0.14);
    const start = [lip[0] + lateral, lip[1] + 0.02, lip[2]];
    const fall = Math.sqrt((2 * Math.max(0.3, start[1] - ly)) / g) * R.range(0.95, 1.08);
    const nn = heapNormal(lx, lz);
    pourCoins.push({
      i, tLip: tl0, tLand: tl0 + fall, start, end: [lx, ly, lz], lateral,
      axis: [R.range(-1, 1), R.range(-0.4, 0.4), R.range(-1, 1)], spin: R.range(9, 16) * (R.chance(0.5) ? 1 : -1),
      rest: [-Math.atan2(nn[2], nn[1]) + R.range(-0.25, 0.25), R.range(0, Math.PI * 2), -Math.atan2(nn[0], nn[1]) + R.range(-0.25, 0.25)],
      flip: R.chance(0.5) ? 1 : 0,
    });
  }
  /** pourAt(c, t) -> { vis, pos, phase: "chute"|"air"|"rest", u } */
  function pourAt(c, t) {
    if (t < c.tLip - slideDur) return { vis: false };
    if (t < c.tLip) {
      const u = (t - (c.tLip - slideDur)) / slideDur;
      const b = [back[0] + c.lateral, back[1] + 0.02, back[2]];
      return { vis: true, phase: "chute", u, pos: [lerp(b[0], c.start[0], u), lerp(b[1], c.start[1], u), lerp(b[2], c.start[2], u)] };
    }
    if (t < c.tLand) {
      const D = c.tLand - c.tLip, tau = t - c.tLip;
      const vy = (c.end[1] - c.start[1]) / D + 0.5 * g * D;
      return {
        vis: true, phase: "air", u: tau / D, tau,
        pos: [c.start[0] + ((c.end[0] - c.start[0]) * tau) / D, c.start[1] + vy * tau - 0.5 * g * tau * tau, c.start[2] + ((c.end[2] - c.start[2]) * tau) / D],
      };
    }
    return { vis: true, phase: "rest", u: 1, pos: c.end };
  }

  // ---- events (SCORE comes from these)
  const events = [
    { kind: "slide", t: T.slide0, dur: T.slide1 - T.slide0 },
    { kind: "seat", t: T.slide1 + 0.364 * (T.drop1 - T.slide1) },
    { kind: "turn", t: T.tilt0, dur: T.tilt1 - T.tilt0 },
    { kind: "turnBack", t: T.untilt0, dur: T.untilt1 - T.untilt0 },
    { kind: "stroke", t: T.down0, dur: T.impact - T.down0 },
    { kind: "strike", t: T.impact },
    { kind: "lift", t: T.dwell, dur: T.up1 - T.dwell },
    { kind: "gleam", t: T.up1 - 0.25 },
    { kind: "raise", t: T.raise0, dur: T.raise1 - T.raise0 },
    { kind: "kick", t: T.kick },
    { kind: "heroLand", t: T.land },
  ];
  for (const c of pourCoins) if (c.tLand >= 0.05 && c.tLand < 14.9) events.push({ kind: "clink", t: c.tLand, i: c.i, near: c.end[2] > -0.6 ? 1 : 0 });
  events.sort((a, b) => a.t - b.t || (a.i ?? -1) - (b.i ?? -1));

  return { T, dieAt, flashAt, shakeAt, lowerDieAt, heroAt, heapCoins, pourCoins, pourAt, events, landXZ, landY, dieTravel };
}

/** fingerprint(plan): short hash of the plan's key numbers (checked in Node and in the page) */
export function fingerprint(plan) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { const s = Math.round(v * 1e4); h = Math.imul(h ^ (s & 0xffff), 16777619) >>> 0; h = Math.imul(h ^ (s >>> 16), 16777619) >>> 0; };
  mix(plan.heapCoins.length); mix(plan.pourCoins.length); mix(plan.events.length);
  for (const e of plan.events) mix(e.t);
  for (const c of plan.heapCoins.slice(0, 50)) c.pos.forEach(mix);
  return h.toString(16).padStart(8, "0");
}
