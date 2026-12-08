// styles/marked-record/record-plan.js — the record's planner. THREE-free, window-free, Node-safe, seeded: imported by
// style.js (picture) and by the demo's scene.config.js (SCORE, camera targets, framing gate), so every sound cue and
// every picture decision come from the same integer tables.
//
//   createPlan(L) with L = STYLE_SPEC.plan ->
//     page:    the key sheet's typewriter layout — rows of greek words as [c0, c1) column spans, the one readable
//              sentence split over two lines by word wrap (the lead words before it are searched by seed so the
//              wrap lands after `key.breakAfter` words), all positions in page metres (x right, y DOWN from the top)
//     fillers: the other sheets' layouts (greek only, no readable text)
//     wipe:    the highlighter, one rectangle per sentence line, wiping left to right at ONE even speed, line by line
//     year:    per-character type-on times for the year and the phrase (kit choreo.typePlan, seeded jitter)
//     sheets:  stack pose + fan target per sheet; choreography as pure functions of t (gap, fan, lift, dims)
//     ghost:   the invented country's outline, a lake and a river on the floor plane (x, z)
//     events:  every sound cue (slide, marker sweeps, key strikes, ...), hash: FNV-1a of the integer tables
//   plus tiny matrix helpers (three.js Euler XYZ order) so Node can replay where any page point sits in the world.
import { rng, clamp, ease } from "../../kit/time.js";
import { typePlan } from "../../kit/choreo.js";

// ---------------------------------------------------------------------------------------------------- hashing
function fnv(ints) {
  let h = 0x811c9dc5;
  for (const v of ints) {
    let x = v | 0;
    for (let k = 0; k < 4; k++) { h ^= x & 0xff; h = Math.imul(h, 0x01000193) >>> 0; x >>= 8; }
  }
  return h.toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------------------------------------------- page layout
/**
 * layoutPage(P, key, seed) -> { cell, rows: [{ r, base, bars: [[c0, c1]], text: null | { c0, s } }], keyLines }
 *   P: spec.plan.page; key: spec.plan.key or null (filler sheet). Columns are typewriter cells; a bar [c0, c1) is a
 *   greek word of c1 - c0 characters. base = baseline, metres from the page top.
 */
export function layoutPage(P, key, seed) {
  const cell = (P.w - P.left - P.right) / P.cols;
  const R = rng(seed);
  // paragraph map: row -> { para, first, last }
  const rowInfo = [];
  let r = 0;
  P.paras.forEach((n, pi) => {
    for (let k = 0; k < n && r < P.rows; k++, r++) rowInfo[r] = { para: pi, first: k === 0, last: k === n - 1 };
    if (r < P.rows) rowInfo[r++] = null; // blank row between paragraphs
  });
  const word = (RR) => RR.pick(P.words);
  /** fill [start, limit) with greek words; returns spans */
  const fill = (RR, start, limit) => {
    const out = [];
    let c = start;
    for (;;) {
      const n = word(RR);
      if (c + n > limit) break;
      out.push([c, c + n]);
      c += n + 1;
    }
    return out;
  };
  const rows = [];
  let keyLines = null;
  let keyLeadEnd = -1, keyWords = null;
  if (key) {
    // search the lead words before the sentence so the word wrap breaks after key.breakAfter words
    keyWords = key.text.split(" ");
    const startCol = rowInfo[key.row]?.first ? P.indent : 0;
    const line1 = keyWords.slice(0, key.breakAfter).join(" ");
    const withNext = keyWords.slice(0, key.breakAfter + 1).join(" ");
    for (let k = 0; k < 400 && keyLeadEnd < 0; k++) {
      const RR = rng(seed * 977 + 31 * k + 5);
      const lead = [];
      let c = startCol;
      while (c - startCol < key.lead[0]) { const n = word(RR); lead.push([c, c + n]); c += n + 1; }
      const span = c - startCol;
      if (span > key.lead[1]) continue;
      if (c + line1.length <= P.cols && c + withNext.length > P.cols) { keyLeadEnd = c; keyWords.lead = lead; }
    }
    if (keyLeadEnd < 0) throw new Error("record-plan: no lead words give the requested line break");
  }
  for (let i = 0; i < P.rows; i++) {
    const info = rowInfo[i];
    const base = P.top + i * P.pitch;
    if (!info) { rows.push({ r: i, base, bars: [], text: null }); continue; }
    const start = info.first ? P.indent : 0;
    const limit = info.last ? Math.round(P.cols * (0.38 + 0.45 * R.next())) : P.cols;
    if (key && i === key.row) {
      const line1 = keyWords.slice(0, key.breakAfter).join(" ");
      rows.push({ r: i, base, bars: keyWords.lead.slice(), text: { c0: keyLeadEnd, s: line1 } });
      R.next(); // keep the stream aligned with a plain row
    } else if (key && i === key.row + 1) {
      const line2 = keyWords.slice(key.breakAfter).join(" ");
      rows.push({ r: i, base, bars: fill(R, line2.length + 1, limit), text: { c0: 0, s: line2 } });
    } else {
      rows.push({ r: i, base, bars: fill(R, start, limit), text: null });
    }
  }
  if (key) {
    keyLines = rows.filter((w) => w.text).map((w) => ({ row: w.r, base: w.base, c0: w.text.c0, c1: w.text.c0 + w.text.s.length, text: w.text.s }));
  }
  return { cell, rows, keyLines };
}

/** page metres (x right, y down from the top-left) -> sheet-local (x right, y up, z out of the face) */
export const pageToLocal = (P, x, y, z = 0) => [x - P.w / 2, P.h / 2 - y, P.thick / 2 + z];

// ---------------------------------------------------------------------------------------------------- matrices
/** three.js Euler "XYZ" rotation as a row-major 3x3 (m[r][c]) */
export function eulerXYZ([x, y, z]) {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    [c * e, -c * f, d],
    [af + be * d, ae - bf * d, -b * c],
    [bf - ae * d, be + af * d, a * c],
  ];
}
/** affine transform { R (3x3), p } from position + Euler XYZ (+ uniform scale) */
export const compose = (pos, rot, s = 1) => ({ R: eulerXYZ(rot).map((row) => row.map((v) => v * s)), p: pos.slice() });
export const applyT = (T, v) => [0, 1, 2].map((i) => T.R[i][0] * v[0] + T.R[i][1] * v[1] + T.R[i][2] * v[2] + T.p[i]);
export const chainT = (A, B) => ({ // A ∘ B (B applied first)
  R: [0, 1, 2].map((i) => [0, 1, 2].map((j) => A.R[i][0] * B.R[0][j] + A.R[i][1] * B.R[1][j] + A.R[i][2] * B.R[2][j])),
  p: applyT(A, B.p),
});

// ---------------------------------------------------------------------------------------------------- the plan
export function createPlan(L) {
  const P = L.page;
  const page = layoutPage(P, L.key, L.seed);
  const fillers = L.fillers.map((s) => layoutPage(P, null, s));
  const cell = page.cell;
  const colX = (c) => P.left + c * cell;

  // ------------------------------------------------ highlighter: one rectangle per sentence line, one even speed
  const W = L.wipe;
  let tw = W.at;
  const wipe = page.keyLines.map((ln, i) => {
    const x0 = colX(ln.c0 - W.pad), x1 = colX(ln.c1 + W.pad);
    const y0 = ln.base - P.cap - W.above, y1 = ln.base + W.below;
    const dur = (x1 - x0) / W.speed;
    const w = { i, row: ln.row, text: ln.text, x0, x1, y0, y1, t0: tw, t1: tw + dur, dur };
    tw = w.t1 + W.gap;
    return w;
  });
  const wipeAt = (t) => wipe.map((w) => clamp((t - w.t0) / (w.t1 - w.t0)));

  // ------------------------------------------------ the year stamp: the amber bar grows, then type-on at ~18 cps
  const Y = L.year;
  const yearType = typePlan(Y.text, Y.at, { cps: Y.cps, jitter: Y.jitter, seed: L.seed + 1, pauseAfter: "", pause: 0 });
  const phraseType = typePlan(Y.phrase, yearType.end + Y.gap, { cps: Y.cps, jitter: Y.jitter, seed: L.seed + 2, pauseAfter: ",", pause: 0.1 });
  const countAt = (tp, t) => { let n = 0; while (n < tp.times.length && tp.times[n] <= t) n++; return n; };
  const typedAt = (t) => ({ year: countAt(yearType, t), phrase: countAt(phraseType, t) });
  const barAt = (t) => ease.outCubic(clamp((t - Y.bar[0]) / (Y.bar[1] - Y.bar[0])));
  const cardAt = (t) => { const u = clamp((t - Y.card[0]) / (Y.card[1] - Y.card[0])); return u <= 0 ? 0 : u >= 1 ? 1 : ease.outBack(u); };
  const typingEnd = phraseType.times[phraseType.times.length - 1];

  // ------------------------------------------------ sheets: stack pose + fan target (sheet 0 = the key page, on top)
  const S = L.sheets;
  const RS = rng(L.seed * 7 + 3);
  const sheets = [];
  for (let k = 0; k < S.n; k++) {
    const st = k === 0 ? [0, 0, 0] : [RS.range(-1, 1) * S.jitter[0], RS.range(-1, 1) * S.jitter[1], RS.range(-1, 1) * S.jitter[2]];
    const fan = k === 0 ? [0, 0, 0] : S.fan[(k - 1) % S.fan.length];
    sheets.push({ k, layout: k === 0 ? -1 : (k - 1) % fillers.length, stack: st, fan, flip: k > 0 && k % 2 === 0 });
  }
  // choreography (closed forms of t)
  const LF = L.lift;
  const fanAt = (t) => 0.5 + 0.5 * ease.outSine(clamp(t / 13.6));          // the stack opens across the whole demo (moving from t = 0)
  const gapAt = (t) => S.gap0 + (S.gap1 - S.gap0) * ease.outSine(clamp(t / 13.5));
  const liftAt = (t) => ease.inOutCubic(clamp((t - LF.at) / LF.dur));
  /** sheet-local pose in the pile frame: { pos, rot } (rot = Euler XYZ) */
  function sheetPose(k, t) {
    const s = sheets[k], f = fanAt(t), z = -k * gapAt(t);
    const x = s.stack[0] + (s.fan[0] - s.stack[0]) * f;
    const y = s.stack[1] + (s.fan[1] - s.stack[1]) * f;
    const sp = s.stack[2] + (s.fan[2] - s.stack[2]) * f;
    if (k !== 0) return { pos: [x, y, z], rot: [0, 0, sp] };
    const u = liftAt(t);
    return { pos: [x + LF.move[0] * u, y + LF.move[1] * u, z + LF.move[2] * u], rot: [LF.tilt * u, 0, LF.spin * u] };
  }

  // ------------------------------------------------ the ghost country (floor plane, x right, z toward the camera)
  const G = L.ghost, RG = rng(L.seed * 13 + 1);
  const harm = [];
  for (let j = 2; j <= G.lobes + 1; j++) harm.push([j, (G.amp * RG.range(0.45, 1)) / Math.pow(j - 1, 0.75), RG.range(0, Math.PI * 2)]);
  const fine = [];
  for (let j = 0; j < 5; j++) fine.push([9 + j * 4 + RG.int(0, 3), 0.012 * RG.range(0.5, 1), RG.range(0, Math.PI * 2)]);
  const radius = (th) => G.r * (1 + harm.reduce((s, [j, a, ph]) => s + a * Math.cos(j * th + ph), 0) + fine.reduce((s, [j, a, ph]) => s + a * Math.cos(j * th + ph), 0));
  const outline = [];
  for (let i = 0; i <= G.n; i++) {
    const th = (i / G.n) * Math.PI * 2 - Math.PI / 2;
    const r = radius(th);
    outline.push([G.center[0] + r * Math.cos(th), G.center[1] + r * Math.sin(th)]);
  }
  const lakeH = [[2, 0.18, RG.range(0, 6.28)], [3, 0.1, RG.range(0, 6.28)], [5, 0.05, RG.range(0, 6.28)]];
  const lake = [];
  for (let i = 0; i <= 72; i++) {
    const th = (i / 72) * Math.PI * 2;
    const r = G.lake.r * (1 + lakeH.reduce((s, [j, a, ph]) => s + a * Math.cos(j * th + ph), 0));
    lake.push([G.center[0] + G.lake.at[0] + r * Math.cos(th) * 1.35, G.center[1] + G.lake.at[1] + r * Math.sin(th)]);
  }
  // river: from the lake's east shore, wandering to the coast (stops at the outline)
  const inside = (x, z) => Math.hypot(x - G.center[0], z - G.center[1]) < radius(Math.atan2(z - G.center[1], x - G.center[0]));
  const river = [];
  {
    let x = G.center[0] + G.lake.at[0] + G.lake.r * 1.3, z = G.center[1] + G.lake.at[1], h = -0.15;
    for (let i = 0; i < 400 && inside(x, z); i++) {
      river.push([x, z]);
      h += RG.range(-0.22, 0.22) - h * 0.12;
      x += 0.08 * Math.cos(h + 0.25); z += 0.08 * Math.sin(h + 0.25);
    }
    river.push([x, z]);
  }

  // ------------------------------------------------ sound events (all from the tables above)
  const events = [];
  events.push({ t: 0.05, kind: "rustle" });
  events.push({ t: LF.at, kind: "slide", dur: LF.dur * 0.6 });
  wipe.forEach((w) => events.push({ t: w.t0, kind: "marker", dur: w.dur, line: w.i }));
  events.push({ t: Y.card[0], kind: "card" });
  events.push({ t: Y.bar[0], kind: "bar", dur: Y.bar[1] - Y.bar[0] });
  yearType.times.forEach((t, i) => events.push({ t, kind: "key", ch: Y.text[i], i, part: "year" }));
  phraseType.times.forEach((t, i) => { if (Y.phrase[i] !== " ") events.push({ t, kind: "key", ch: Y.phrase[i], i, part: "phrase" }); });
  events.sort((a, b) => a.t - b.t);

  const ms = (t) => Math.round(t * 1000);
  const hash = fnv([
    ...page.rows.flatMap((w) => [w.r, ...w.bars.flat(), w.text ? w.text.c0 : -1, w.text ? w.text.s.length : -1]),
    ...fillers.flatMap((f) => f.rows.flatMap((w) => [w.r, ...w.bars.flat()])),
    ...wipe.flatMap((w) => [ms(w.t0), ms(w.t1), Math.round(w.x0 * 1e4), Math.round(w.x1 * 1e4)]),
    ...yearType.times.map(ms), ...phraseType.times.map(ms), ms(Y.card[0]), ms(Y.bar[0]),
    ...sheets.flatMap((s) => s.stack.map((v) => Math.round(v * 1e4))),
    // (the ghost outline uses Math.cos / atan2, whose last bits may differ between Node and Chrome: picture only, not hashed)
  ]);

  return {
    L, P, cell, colX, page, fillers, wipe, wipeAt, yearType, phraseType, typedAt, barAt, cardAt, typingEnd,
    sheets, sheetPose, fanAt, gapAt, liftAt,
    ghost: { outline, lake, river, floor: G.floor, draw: G.draw },
    events, hash,
  };
}
