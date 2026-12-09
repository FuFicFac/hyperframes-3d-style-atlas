// scene.config.js — 191-art-nouveau: "The line that grows" (style "art-nouveau").
// Plain data + the style's pure planner (vine-plan.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The planner decides what grows and when; the camera keys are fitted to the planned
// subject (field coordinates -> world through panelToWorld); every sound cue is an event of the same plan.
import { STYLE_SPEC as S } from "./_atlas/styles/art-nouveau/spec.js";
import { createVinePlan, panelToWorld } from "./_atlas/styles/art-nouveau/vine-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { fitShot, framingReport, pxRect } from "./_atlas/kit/framing.js";

export const ID = "191-art-nouveau";
export const STYLE = "art-nouveau";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;
export const TITLE = "The line that grows";

// ---------------------------------------------------------------- beats (storyboard: times + labels word for word)
export const BEATS = [
  { id: "corner", t: 0, dur: 3, label: "One line leaves the corner" },
  { id: "whip", t: 3, dur: 3, label: "It never runs straight" },
  { id: "fill", t: 6, dur: 3, label: "Leaves fill the curves" },
  { id: "lily", t: 9, dur: 3, label: "A flower at the centre" },
  { id: "wide", t: 12, dur: 3, label: "The line that grows" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
// the caption roll for beat k runs [t - lead, t - lead + roll]: the new line is fully in 0.1 s after the beat starts
export const LABELS = BEATS.map((b, i) => ({ text: b.label, on: i ? b.t - S.caption.lead : 0, roll: S.caption.roll }));

// ---------------------------------------------------------------- the plan
export const PLAN = createVinePlan({
  seed: 191,
  timing: {
    lag: 0.22, stretch: 1.05,
    fill: { from: B.fill.t, to: B.lily.t - 0.3, minDur: 0.55, maxDur: 1.25, after: 0.12, step: 0.22 },
    lily: { bud: [7.4, 8.6], open: [B.lily.t + 0.05, 0.32, 0.95], order: [1, 5, 2, 4, 0, 3], stamens: [B.lily.t + 1.95, B.lily.t + 2.55] },
  },
});
// Picture (Chrome) and sound (Node) both read the plan: record its fingerprint and fail loudly in either environment if
// they ever disagree (NOUVEAU_RECORD=1 prints the new value instead of failing).
export const PLAN_HASH = "5b17a2e4";
export const PLAN_HASH_NOW = PLAN.fingerprint();
if (typeof globalThis.window !== "undefined") globalThis.window.__nouveauHash = PLAN_HASH_NOW;
if (PLAN_HASH_NOW !== PLAN_HASH && !globalThis.process?.env?.NOUVEAU_RECORD) {
  throw new Error(`191-art-nouveau: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: fitted shots, one move per beat
const fov = S.camera.fov;
const W = (x, y, z = 0) => panelToWorld(S.panel, x, y, z);
const F = PLAN.field, edge = S.panel.border + S.panel.frame;
const pts = (x0, x1, y0, y1, z = 0) => [W(x0, y0, z), W(x1, y0, z), W(x0, y1, z), W(x1, y1, z)];
const key = (t, s, ease) => ({ t, pos: s.pos.map((v) => +v.toFixed(4)), target: s.target.map((v) => +v.toFixed(4)), fov, ...(ease ? { ease } : {}) });
// caption plate as an NDC rect (bottom centre): the subjects that matter stay above it
export const CAPTION_RECT = pxRect(S.caption.cx - 470, S.caption.y, 940, S.caption.h);
const ABOVE = { x0: -0.97, x1: 0.97, y0: -0.7, y1: 0.95 };
// points of a planned curve between arc lengths sA and sB (world), for fitting a shot to a stretch of line
const along = (c, sA, sB, pad = 0.06) => {
  const out = [];
  for (let i = 0; i < c.n; i += 6) if (c.S[i] >= sA && c.S[i] <= sB) for (const [dx, dy] of [[-pad, -pad], [pad, -pad], [-pad, pad], [pad, pad]]) out.push(W(c.X[i] + dx, c.Y[i] + dy));
  return out;
};
// beat 1: low and close on the left corner, raking along the panel as the line leaves it; pull back to both corners
const s1a = fitShot(pts(-F.fx - 0.06, -F.fx + 0.62, -0.06, 0.42), { azimuth: -0.5, elevation: 0.06, fov, window: ABOVE, fill: 0.98, align: [0, 0] });
const s1b = fitShot(pts(-F.fx - 0.05, F.fx + 0.05, -0.04, 0.6), { azimuth: -0.04, elevation: -0.07, fov, window: ABOVE, fill: 0.98, align: [0, 0] });
// beat 2: close on the left vine as it whips back on itself (S), then up the side; camera on the lit side
const vL = PLAN.byId.vineL;
// "close on a tip": each key frames the last ~0.55 m of the vine behind its tip at that moment (the S it just drew)
const tipShot = (t, az, el) => { const sT = PLAN.sAt(vL, t); return fitShot(along(vL, sT - 0.55, sT + 0.02, 0.1), { azimuth: az, elevation: el, fov, window: ABOVE, fill: 0.9 }); };
const s2a = tipShot(3.95, -0.34, 0.08), s2m = tipShot(4.7, -0.32, 0.09), s2b = tipShot(5.45, -0.3, 0.1);
// beat 3: pull back over the whole lower panel while the cells flood
const s3a = fitShot(pts(-F.fx - 0.02, F.fx + 0.02, -0.03, 1.47), { azimuth: 0.05, elevation: 0.02, fov, window: ABOVE, fill: 0.99 });
const s3b = fitShot(pts(-F.fx - 0.02, F.fx + 0.02, 0.0, 1.49), { azimuth: -0.04, elevation: 0.05, fov, window: ABOVE, fill: 0.99 });
// beat 4: the halo and the lily, close, a slow orbit so the petals show their relief
const H = PLAN.halo, hr = H.r2 + 0.015;
const s4a = fitShot(pts(H.cx - hr, H.cx + hr, H.cy - hr, H.cy + hr, 0.03), { azimuth: 0.3, elevation: 0.12, fov, window: ABOVE, fill: 1.0 });
const s4b = fitShot(pts(H.cx - hr, H.cx + hr, H.cy - hr, H.cy + hr, 0.03), { azimuth: -0.24, elevation: 0.16, fov, window: ABOVE, fill: 1.0 });
// beat 5: the whole panel, arch to bottom rule, filling the frame height; a slow drift across
const WIDE = { x0: -0.98, x1: 0.98, y0: -0.97, y1: 0.97 };
const s5a = fitShot(pts(-F.fx - edge, F.fx + edge, -0.06, F.yc + edge), { azimuth: 0.1, elevation: 0.03, fov, window: WIDE, fill: 1.0 });
const s5b = fitShot(pts(-F.fx - edge, F.fx + edge, -0.06, F.yc + edge), { azimuth: -0.08, elevation: 0.05, fov, window: WIDE, fill: 1.0 });
export const SHOTS = { s1a, s1b, s2a, s2m, s2b, s3a, s3b, s4a, s4b, s5a, s5b };
export const CAMERA = [
  key(0, s1a),
  key(0.5, s1a),
  key(2.7, s1b, "inOutSine"),
  key(3.95, s2a, "inOutCubic"),
  key(4.7, s2m, "linear"),
  key(5.45, s2b, "linear"),
  key(6.95, s3a, "inOutCubic"),
  key(8.55, s3b, "inOutSine"),
  key(9.55, s4a, "inOutCubic"),
  key(11.85, s4b, "inOutSine"),
  key(13.25, s5a, "inOutCubic"),
  key(DURATION, s5b, "inOutSine"),
];

// ---------------------------------------------------------------- framing gate (recorded in NOTES): what must stay in frame
export const FRAMING = framingReport(
  (t) => {
    const out = [];
    if (t < 1.6) out.push({ id: "leftCorner", pts: [W(-F.fx, 0), W(-F.fx + 0.3, 0.3)], required: true });
    else if (t > 2.6 && t < 3.0) out.push({ id: "corners", pts: [W(-F.fx, 0), W(F.fx, 0)], required: true });
    if (t > 3.9 && t < 5.6) { const tp = PLAN.tipAt(PLAN.byId.vineL, t); out.push({ id: "tip", pts: [W(tp.x, tp.y)], required: true, window: { x0: -0.85, x1: 0.85, y0: -0.6, y1: 0.85 } }); }
    if (t > 9.6 && t < 11.8) out.push({ id: "halo", pts: pts(H.cx - H.r2, H.cx + H.r2, H.cy - H.r2, H.cy + H.r2), required: true });
    if (t > 13.3) out.push({ id: "panel", pts: pts(-F.fx, F.fx, 0.1, F.yc), required: true });
    return out;
  },
  CAMERA, { duration: DURATION, drift: S.camera.drift, fov, safe: 0.99 },
);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
// D major pentatonic, rising: a harp run that climbs with the vines
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
const hzOf = (semi, base = 293.66) => +(base * Math.pow(2, semi / 12)).toFixed(3);
const VOICES = {
  pluck: (e) => [{ type: "pluck", hz: hzOf(PENTA[Math.min(PENTA.length - 1, e.k)]), decay: SND.pluck.decay, bright: SND.pluck.bright, dur: 2.0, gain: SND.pluck.gain * (e.line === "vineL" ? 1 : 0.85) }],
  pluckLow: (e) => [{ type: "pluck", hz: hzOf(PENTA[Math.min(5, e.k)], 146.83), decay: 2.2, bright: 0.35, dur: 2.2, gain: SND.pluck.gain * 0.9 }],
  branch: (e) => [{ type: "pluck", hz: hzOf(7, 587.33), decay: 1.2, bright: 0.5, dur: 1.4, gain: SND.pluck.gain * 0.45 }],
  ring: (e) => [{ type: "whoosh", dir: "in", dur: Math.min(1.6, e.dur), q: 1.3, pitch: 0.7, gain: 0.12 }, { type: "pluck", hz: hzOf(12, 146.83), notes: [0, 7, 12], step: 0.11, decay: 2.4, bright: 0.4, dur: 2.6, gain: SND.pluck.gain * 0.6 }],
  leaf: () => [{ type: "rustle", dur: 0.42, density: 0.3, pitch: 1.3, gain: SND.leaf.gain }],
  bloom: () => [{ type: "chime", dur: 1.1, pitch: 1.4, notes: 3, sparkle: 0.6, gain: SND.bloom.gain }],
  fill: (e) => [{ type: "whoosh", dir: "in", dur: 0.5 + e.dur * 0.6, q: 0.9, pitch: 0.55, gain: SND.fill.gain * Math.min(1, 0.5 + e.area) }],
  bud: (e) => [{ type: "riser", dur: e.dur, pitch: 0.8, gain: 0.08 }],
  petal: (e) => [
    { type: "pluck", hz: hzOf(PENTA[2 + e.n], 293.66), decay: 2.4, bright: 0.55, dur: 2.6, gain: SND.petal.gain },
    { type: "chime", dur: 1.2, pitch: 1.1 + 0.06 * e.n, notes: 2, sparkle: 0.4, gain: 0.12 },
  ],
  bloomLily: () => [{ type: "chime", dur: 2.0, pitch: 1.0, notes: 6, sparkle: 0.8, gain: 0.3 }],
  stamens: () => [{ type: "sparkle", dur: 0.9, pitch: 1.6, notes: 4, gain: 0.14 }],
};
export const EVENTS = PLAN.events();
export const SCORE = [
  { t: 0, type: "pad", root: SND.bed.root, chord: [0, 4, 7, 11], dur: B.wide.t + 0.4, attack: 1.2, release: 1.4, brightness: SND.bed.brightness, gain: SND.bed.gain, seed: 7 },
  // the warm chord at the end: a harp strum + marimba + a brighter pad
  { t: B.wide.t + 0.05, type: "pad", root: SND.bed.root, chord: [0, 7, 12, 16, 19], dur: DURATION - B.wide.t + 0.8, attack: 0.5, release: 1.2, brightness: 1400, gain: SND.bed.gain * 1.05, seed: 9 },
  { t: B.wide.t + 0.1, type: "pluck", hz: 146.83, notes: [0, 7, 12, 16, 19, 24], step: 0.085, decay: 3.2, bright: 0.5, dur: 3.2, gain: SND.chord.gain * 2.2, seed: 13 },
  { t: B.wide.t + 0.12, type: "marimba", hz: 293.66, notes: [0, 4, 7, 12], step: 0.1, decay: 0.6, mallet: 0.3, dur: 2.2, gain: SND.chord.gain, seed: 15 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 211, pan: (e) => e.pan ?? 0 }),
];
export const DUCK = [];

export const NOTES = {
  title: TITLE,
  planHash: PLAN_HASH_NOW,
  curves: PLAN.curves.length,
  leaves: PLAN.leaves.length,
  blossoms: PLAN.blossoms.length,
  cells: PLAN.cells.cells.map((c) => ({ colour: c.colour, area: +c.area.toFixed(3), closure: +c.closure.toFixed(2), start: c.start < 1e8 ? +c.start.toFixed(2) : null })),
  growEnd: +PLAN.growEnd.toFixed(2),
  lilyOpenEnd: +PLAN.lily.openEnd.toFixed(2),
  framing: { ok: FRAMING.ok, worst: FRAMING.worst, spans: FRAMING.spans },
  mechanism: "vine-plan.js: waypoint/turtle whiplash curves (polynomial trig) mirrored left/right with a timing offset; arc-length growth keys; leaves/blossoms unfurl when the tip passes; the finished lines are rasterised with arrival times, flood-filled into cells, each cell floods from where it closed (chamfer geodesic) after it closed; the lily's petals open in a set order.",
};
