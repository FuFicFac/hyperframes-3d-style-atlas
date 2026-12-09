// styles/model-railway/timetable.js — the planner for "Model Railway": track plan, exact timetable, block occupancy,
// signal aspects and every sound event. Plain data in, plain data out: no THREE, no window, no DOM (Node-safe; imported
// by style.js for the picture and by scene.config.js for SCORE, framing and the fingerprint).
//
// Model:
//   - The main line is a closed loop of two straights and two constant-radius semicircles (sectional-track plan), length
//     L = 2·straight + 2πR, parametrised by arc length s (s = 0 at the left end of the FRONT straight, increasing in the
//     direction of travel: front straight left→right, right curve, back straight right→left, left curve back to s = L).
//   - Four joints J0..J3 cut it into four blocks; block k runs from J[k] to J[k+1] (mod L). A signal stands at every
//     joint and protects the block that starts there.
//   - Each train's speed is piecewise LINEAR in t (keys [{ t, v }]), so its position is piecewise quadratic: s(t) is closed
//     form and every crossing time (a head entering a block, a tail leaving one, a wheel passing a rail joint) is the root
//     of a quadratic (only + − × ÷ and sqrt, which IEEE rounds exactly: Node and Chrome agree bit for bit).
//   - Occupancy: a block is occupied while any part of a train (tail..head) lies in it. A signal is RED while its block is
//     occupied, GREEN otherwise. The plan THROWS if the two trains ever share a block (the rule the demo is about) or if
//     a train ever passes a red signal.
//   - The second (blue) train's stop is solved, not guessed: its stopping point is the signal at J1 minus a gap, its
//     restart is the instant the red train's tail clears J2 (+ a reaction time).
const TAU = Math.PI * 2;
const r6 = (x) => Math.round(x * 1e6) / 1e6;

// ------------------------------------------------------------------------------------------------ track geometry
/** trackGeom({ R, straight }) -> { L, R, S, at(s) -> { x, z, dx, dz }, xz(s) } (s wraps mod L; y = 0 on the bed) */
export function trackGeom({ R, straight }) {
  const S = straight, H = S / 2, A = Math.PI * R;
  const L = 2 * S + 2 * A;
  const at = (s0) => {
    let s = s0 % L; if (s < 0) s += L;
    if (s < S) return { x: -H + s, z: R, dx: 1, dz: 0 };                                     // front straight → +x
    s -= S;
    if (s < A) { const u = s / R; return { x: H + R * Math.sin(u), z: R * Math.cos(u), dx: Math.cos(u), dz: -Math.sin(u) }; }
    s -= A;
    if (s < S) return { x: H - s, z: -R, dx: -1, dz: 0 };                                     // back straight → −x
    s -= S;
    const u = s / R; return { x: -H - R * Math.sin(u), z: -R * Math.cos(u), dx: -Math.cos(u), dz: Math.sin(u) };
  };
  return { L, R, S, A, at };
}

// ------------------------------------------------------------------------------------------------ motion profiles
/** motion(s0, keys) — keys [{ t, v }] (t ascending, first at t = 0); v linear between keys, held after the last.
 *  -> { s(t), v(t), cross(target) -> t | Infinity, keys } */
export function motion(s0, keys) {
  const K = keys.map((k) => ({ t: k.t, v: k.v }));
  const base = [s0];
  for (let i = 1; i < K.length; i++) base.push(base[i - 1] + ((K[i - 1].v + K[i].v) / 2) * (K[i].t - K[i - 1].t));
  const seg = (t) => { let i = 0; while (i + 1 < K.length && t >= K[i + 1].t) i++; return i; };
  const acc = (i) => (i + 1 < K.length ? (K[i + 1].v - K[i].v) / (K[i + 1].t - K[i].t) : 0);
  const s = (t) => {
    if (t <= K[0].t) return s0 + K[0].v * (t - K[0].t);
    const i = seg(t), d = t - K[i].t;
    return base[i] + K[i].v * d + 0.5 * acc(i) * d * d;
  };
  const v = (t) => { if (t <= K[0].t) return K[0].v; const i = seg(t); return K[i].v + acc(i) * (t - K[i].t); };
  const cross = (target) => {
    if (target <= s0) return target === s0 ? K[0].t : -Infinity;
    for (let i = 0; i < K.length; i++) {
      const last = i + 1 >= K.length;
      const sEnd = last ? Infinity : base[i + 1];
      if (target > sEnd) continue;
      const d = target - base[i], v0 = K[i].v, a = acc(i);
      if (Math.abs(a) < 1e-12) return v0 > 0 ? K[i].t + d / v0 : Infinity;
      const disc = v0 * v0 + 2 * a * d;
      return K[i].t + (Math.sqrt(Math.max(0, disc)) - v0) / a;
    }
    return Infinity;
  };
  return { s, v, cross, keys: K, s0 };
}

// ------------------------------------------------------------------------------------------------ the timetable
/**
 * createTimetable(P) -> plan. P (all numbers, see scene.config.js):
 *   track: { R, straight }, duration,
 *   red:  { len, head0, keys }                       red train: head position at t = 0 and its speed keys
 *   blue: { len, gap, pre: [{ t, v }] (speed keys up to the braking point), brake (decel), stopAt, react, depart: [{ dt, v }] }
 *   snap: t when the red head passes J1 (fixes J1 = red head at that instant)
 *   blocks: { j0, j2, j3 } joints given as offsets: j0 = J1 − j0, j2 = J1 + j2, j3 absolute s
 *   railJoint: rail length (one clack per vehicle per rail joint), reveal: { t0, step }, mode: t (tints → occupancy)
 */
export function createTimetable(P) {
  const T = trackGeom(P.track), L = T.L, D = P.duration;
  const wrap = (s) => ((s % L) + L) % L;

  // red: given keys
  const red = motion(P.red.head0, P.red.keys);
  const J1 = wrap(red.s(P.snap));
  const J = [wrap(J1 - P.blocks.j0), J1, wrap(J1 + P.blocks.j2), wrap(P.blocks.j3)];
  // red tail clears J2 (block X = [J1, J2]) -> that signal goes green; blue restarts after a reaction time
  const unwrapAfter = (base, s) => { let u = s; while (u < base) u += L; return u; };
  const j2u = unwrapAfter(red.s(P.snap), J[2]);
  const tGreen = red.cross(j2u + P.red.len);
  // blue: cruise, accelerate, cruise fast, brake to stop at J1 − gap, hold, depart. Built backwards from the stop.
  const B = P.blue;
  const pre = B.pre;                              // speed keys up to the braking point; the last v is the approach speed
  const vFast = pre[pre.length - 1].v;
  const tBrake = vFast / B.brake;
  const tStop = B.stopAt;                         // the instant the blue train comes to rest
  const tGo = tGreen + B.react;
  if (pre[pre.length - 1].t > tStop - tBrake) throw new Error("timetable: blue pre keys run past the braking point");
  const keysB = [
    ...pre,
    { t: tStop - tBrake, v: vFast },
    { t: tStop, v: 0 },
    { t: tGo, v: 0 },
    ...B.depart.map((k) => ({ t: tGo + k.dt, v: k.v })),
  ];
  const tAcc1 = pre[pre.length - 1].t;
  // stop position (unwrapped just behind red's J1 crossing, one lap or less behind)
  const probe = motion(0, keysB);
  const stopU = red.s(P.snap) - B.gap - L * (B.lapBehind ?? 0);
  const blue = motion(stopU - probe.s(tStop), keysB);

  const trains = [
    { id: "red", len: P.red.len, m: red, vehicles: P.red.vehicles },
    { id: "blue", len: B.len, m: blue, vehicles: B.vehicles },
  ];

  // ---- occupancy intervals: per block, per train, [tin, tout] (from exact crossing times)
  const blockOf = (s) => { const u = wrap(s); let k = 3; for (let i = 0; i < 4; i++) { const a = J[i], b = J[(i + 1) % 4]; const inside = a < b ? u >= a && u < b : u >= a || u < b; if (inside) { k = i; break; } } return k; };
  const occ = [[], [], [], []];   // occ[k] = [{ train, t0, t1 }]
  const events = [];
  trains.forEach((tr, ti) => {
    const m = tr.m;
    const sH0 = m.s(0), sT0 = sH0 - tr.len, sHE = m.s(D + 1), sTE = sHE - tr.len;
    // every joint crossing in [s(0) - L, s(end)] for head and tail
    const crossings = [];
    for (let k = 0; k < 4; k++) {
      for (let n = -2; n <= 3; n++) {
        const js = J[k] + n * L;
        if (js > sH0 && js <= sHE) crossings.push({ t: m.cross(js), k, end: "head" });
        if (js > sT0 && js <= sTE) crossings.push({ t: m.cross(js + tr.len), k, end: "tail" });
      }
    }
    crossings.sort((a, b) => a.t - b.t);
    // initial occupancy at t = 0: blocks touched by [tail, head]
    const open = new Map();
    let s = sT0; const bs = new Set([blockOf(sT0)]);
    for (let k = 0; k < 4; k++) for (let n = -2; n <= 2; n++) { const js = J[k] + n * L; if (js > sT0 && js <= sH0) bs.add(k); }
    for (const k of bs) open.set(k, -Infinity);
    for (const c of crossings) {
      if (c.end === "head") { open.set(c.k, c.t); events.push({ kind: "enter", t: c.t, train: tr.id, ti, k: c.k }); }
      else { const kPrev = (c.k + 3) % 4; occ[kPrev].push({ ti, t0: open.get(kPrev) ?? -Infinity, t1: c.t }); open.delete(kPrev); events.push({ kind: "leave", t: c.t, train: tr.id, ti, k: kPrev }); }
    }
    for (const [k, t0] of open) occ[k].push({ ti, t0, t1: Infinity });
    void s;
  });
  // ---- the rule: never two trains in one block
  const violations = [];
  for (let k = 0; k < 4; k++) {
    for (const a of occ[k]) for (const b of occ[k]) {
      if (a.ti >= b.ti) continue;
      const lo = Math.max(a.t0, b.t0, 0), hi = Math.min(a.t1, b.t1, D);
      if (lo < hi) violations.push(`block ${k} holds both trains from ${lo.toFixed(3)} to ${hi.toFixed(3)} s`);
    }
  }
  // ---- signals: red while occupied. changes[k] = [{ t, red }]
  const changes = [0, 1, 2, 3].map((k) => {
    const iv = occ[k].map((o) => [o.t0, o.t1]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [a, b] of iv) { out.push({ t: a, red: true }); out.push({ t: b, red: false }); }
    return out.filter((c) => Number.isFinite(c.t)).sort((a, b) => a.t - b.t);
  });
  const owner = (k, t) => { for (const o of occ[k]) if (t >= o.t0 && t < o.t1) return o.ti; return -1; };
  // a train must never pass a red signal: at each head "enter" event the block must have been free just before
  for (const e of events) if (e.kind === "enter") {
    const o = owner(e.k, e.t - 1e-9);
    if (o !== -1 && o !== e.ti && e.t < D) violations.push(`${e.train} passes a red signal at J${e.k}, t=${e.t.toFixed(3)}`);
  }
  if (violations.length && !P.noThrow) throw new Error(`timetable: ${violations.join("; ")}`);

  // ---- rail-joint clacks (one per vehicle per rail joint, at the vehicle's leading bogie)
  const clacks = [];
  trains.forEach((tr, ti) => {
    const m = tr.m;
    for (const veh of tr.vehicles) {
      const off = veh.off + veh.len * 0.18;                    // leading bogie, behind the head
      const a = m.s(0) - off, b = m.s(D) - off;
      for (let n = Math.ceil(a / P.railJoint); n * P.railJoint <= b; n++) {
        const t = m.cross(n * P.railJoint + off);
        if (t > 0.02 && t < D - 0.05) clacks.push({ kind: "clack", t, train: tr.id, ti, v: m.v(t), s: n * P.railJoint });
      }
    }
  });

  // ---- reveal (beat 2): blocks tint one after another, each joint's signal rises with its block
  const reveal = [0, 1, 2, 3].map((i) => ({ k: i, t: P.reveal.t0 + i * P.reveal.step }));

  // ---- event list for SCORE (picture reads the same functions)
  const ev = [];
  for (const r of reveal) ev.push({ kind: "reveal", t: r.t, k: r.k });
  for (let k = 0; k < 4; k++) for (const c of changes[k]) if (c.t >= P.reveal.t0 + k * P.reveal.step && c.t < D) ev.push({ kind: c.red ? "toRed" : "toGreen", t: c.t, k });
  for (const e of events) if (e.t >= P.mode && e.t < D) ev.push({ kind: e.kind === "enter" ? "occupy" : "release", t: e.t, k: e.k, train: e.train });
  ev.push(...clacks);
  ev.push({ kind: "brake", t: tStop - tBrake, dur: tBrake });
  ev.push({ kind: "stop", t: tStop });
  for (let i = 1; i < pre.length; i++) if (pre[i].v > pre[i - 1].v + 0.3) ev.push({ kind: "spool", t: pre[i - 1].t, dur: pre[i].t - pre[i - 1].t, v: pre[i].v });
  ev.push({ kind: "depart", t: tGo, dur: B.depart[0].dt });
  ev.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : 1));

  const plan = {
    track: T, L, J, trains, violations, occ, changes, events: ev, raw: events, clacks, reveal,
    times: { snap: P.snap, green: tGreen, stop: tStop, go: tGo, brake: tStop - tBrake, accel1: tAcc1 },
    mode: P.mode, react: B.react,
    blockOf, owner,
    /** red level 0..1 of signal k at t (fast 0.07 s cross-fade at each change), green = 1 − red */
    redLevel(k, t) {
      const ch = changes[k];
      let lvl = 0, last = -Infinity;
      for (const c of ch) { if (c.t <= t) { lvl = c.red ? 1 : 0; last = c.t; } else break; }
      // the previous state before `last`
      let prev = lvl;
      for (let i = ch.length - 1; i >= 0; i--) if (ch[i].t === last) { prev = i > 0 ? (ch[i - 1].red ? 1 : 0) : (owner(k, last - 1e-6) >= 0 ? 1 : 0); break; }
      const u = Math.min(1, Math.max(0, (t - last) / 0.07));
      return Number.isFinite(last) ? prev + (lvl - prev) * u : (owner(k, t) >= 0 ? 1 : 0);
    },
    /** seconds since the last aspect change of signal k (Infinity before any) */
    sinceChange(k, t) { let last = -Infinity; for (const c of changes[k]) if (c.t <= t) last = c.t; return t - last; },
    /** occupancy level of block k for train ti at t: eases in over 0.18 s after the head enters, out after the tail leaves */
    occLevel(k, ti, t) {
      let lvl = 0;
      for (const o of occ[k]) {
        if (o.ti !== ti) continue;
        const a = Number.isFinite(o.t0) ? Math.min(1, Math.max(0, (t - o.t0) / 0.18)) : 1;
        const b = Number.isFinite(o.t1) ? 1 - Math.min(1, Math.max(0, (t - o.t1) / 0.25)) : 1;
        lvl = Math.max(lvl, Math.min(a, b));
      }
      return lvl;
    },
  };
  return plan;
}

/** short fingerprint of the decisions (joint positions, crossing times, aspect changes) — compare Node vs page */
export function fingerprint(plan) {
  let h1 = 0x811c9dc5 >>> 0, h2 = 0x1234567;
  const add = (x) => {
    const s = String(r6(x));
    for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0; h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519) >>> 0; }
  };
  plan.J.forEach(add);
  plan.events.forEach((e) => { add(e.t); add(e.k ?? -1); });
  Object.values(plan.times).forEach(add);
  return `${h1.toString(16).padStart(8, "0")}-${h2.toString(16).padStart(8, "0")}`;
}

export { TAU };
