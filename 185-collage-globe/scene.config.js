// scene.config.js — 185-collage-globe: "Five lines round the world" (style "collage-globe"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan is the single source of truth: the globe's spin (closed form), the camera (computed from shot curves and
// replayed by the framing gates), the five bands (each head crosses the point facing the camera at mid-draw), the pin flags
// (facing the camera when they land), the cut-out squares, the felt-pen arrow, the caption typing and every sound cue.
// Facts on screen (and only these): five named circles of latitude — ARCTIC CIRCLE, TROPIC OF CANCER, EQUATOR, TROPIC OF
// CAPRICORN, ANTARCTIC CIRCLE — printed with "0°", "23.4°" and "66.6°".
import { STYLE_SPEC as S } from "./_atlas/styles/collage-globe/spec.js";
import * as G from "./_atlas/styles/collage-globe/globe-plan.js";
import { typePlan, keyTimes } from "./_atlas/kit/choreo.js";
import { sampleCameraKeys, cameraBasis, projectPoint, framingReport, pxRect } from "./_atlas/kit/framing.js";
import { smoothstep, clamp } from "./_atlas/kit/time.js";

export const ID = "185-collage-globe";
export const STYLE = "collage-globe";
export const TITLE = "Five lines round the world";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 185, labels word for word)
export const BEATS = [
  { id: "glued", t: 0.0, dur: 3.0, label: "A globe, glued from paper" },
  { id: "equator", t: 3.0, dur: 3.0, label: "Round the middle: the equator" },
  { id: "tropics", t: 6.0, dur: 3.0, label: "Two tropics, either side" },
  { id: "polar", t: 9.0, dur: 3.0, label: "Two circles near the poles" },
  { id: "five", t: 12.0, dur: 3.0, label: "Five lines round the world" },
];
const Bt = Object.fromEntries(BEATS.map((b) => [b.id, b]));
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- the globe: tilted axis, eastward spin (closed form)
export const SPIN = { theta0: -170, v0: 24, v1: 11, tau: 2.2 };   // deg, deg/s; ~194 deg over the clip, never stops
export const GLOBE = G.makeGlobe({ centre: S.globe.centre, R: 1, tilt: S.globe.tilt, tiltAz: S.globe.tiltAz, spin: SPIN });

// ---------------------------------------------------------------- camera: slow orbit against the spin, 15-25 deg up
const FOV = S.camera.fov, TH = Math.tan((FOV * Math.PI) / 360), ASP = 16 / 9;
const curve = (keys) => G.monotoneCurve(keys);
export const AZ = curve([[0, 15], [3, 11], [6, 5], [9, -2], [11.3, -17], [13.6, -19.5], [15, -20.5]]);
export const EL = curve([[0, 25], [3, 23.5], [6, 22], [8.7, 22], [9.5, 35], [9.9, 35], [10.8, 12.5], [11.75, 11.5], [12.2, 13], [13.5, 24], [15, 24.5]]);
// globe diameter as a fraction of the frame height, and where its centre sits (NDC)
export const FILL = curve([[0, 1.035], [2.8, 1.0], [5.5, 1.0], [6.3, 0.92], [8.8, 0.92], [9.7, 0.76], [10.5, 0.73], [11.2, 0.705], [12.0, 0.71], [13.5, 0.75], [15, 0.745]]);
export const SX = curve([[0, 0.34], [3, 0.36], [6.3, 0.43], [8.8, 0.42], [9.6, 0.42], [12, 0.42], [13.5, 0.43], [15, 0.43]]);
export const SY = curve([[0, -0.2], [3, -0.2], [5.5, -0.2], [6.3, -0.13], [8.8, -0.1], [9.7, -0.06], [10.2, -0.09], [10.6, -0.11], [11.1, -0.08], [11.8, -0.08], [12.2, -0.04], [13.5, 0.16], [15, 0.16]]);
const C0 = S.globe.centre;
function shotAt(t) {
  const az = AZ(t) * D2R, el = EL(t) * D2R, D = 1 / Math.sin(Math.atan(FILL(t) * TH));
  const pos = [C0[0] + D * Math.cos(el) * Math.sin(az), C0[1] + D * Math.sin(el), C0[2] + D * Math.cos(el) * Math.cos(az)];
  const B = cameraBasis({ pos, target: C0 });
  const ox = SX(t) * TH * ASP * D, oy = SY(t) * TH * D;
  const target = [0, 1, 2].map((i) => C0[i] - B.right[i] * ox - B.up[i] * oy);
  return { pos, target };
}
const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const CAMERA = [];
for (let i = 0; i <= DURATION * 10; i++) {
  const t = i / 10, c = shotAt(t);
  CAMERA.push({ t, pos: c.pos.map(r4), target: c.target.map(r4), fov: FOV, ease: "linear" });
}
export const camAt = (t) => {
  const c = sampleCameraKeys(CAMERA, t, { fov: FOV }), B = cameraBasis(c);
  return { pos: c.pos, target: c.target, right: B.right, up: B.up, cam: c };
};
/** the longitude of the ball facing the camera at t (local frame) */
export const facingAt = (t) => GLOBE.facing(camAt(t).pos, t);

// ---------------------------------------------------------------- the five circles: tape bands and pin flags
export const CIRCLES = [
  { id: "equator", name: "EQUATOR", lat: 0, deg: "0°", start: 3.05, dur: 2.2 },
  { id: "cancer", name: "TROPIC OF CANCER", lat: 23.4, deg: "23.4°", start: 6.0, dur: 2.2 },
  { id: "capricorn", name: "TROPIC OF CAPRICORN", lat: -23.4, deg: "23.4°", start: 6.15, dur: 2.2 },
  { id: "arctic", name: "ARCTIC CIRCLE", lat: 66.6, deg: "66.6°", start: 9.0, dur: 1.4 },
  { id: "antarctic", name: "ANTARCTIC CIRCLE", lat: -66.6, deg: "66.6°", start: 10.45, dur: 1.4 },
];
export const BANDS = G.bandPlan(CIRCLES, GLOBE, (t) => camAt(t).pos, { past: 35 });
export const FLAGS = G.flagPlan(BANDS, GLOBE, camAt, { land: 0, view: 52, lean: 0.3, leans: { arctic: -0.3, antarctic: -0.2 }, views: { arctic: 52, antarctic: 44 }, minDl: { antarctic: 62 }, pin: S.pin, flag: S.flag, r: S.band.r, clear: 1.003 });
/** earlier bands soften a little while the story moves on, and come back for the ending */
export const bandDim = (i, t) => {
  const b = BANDS[i], k = S.band.dim;
  const quiet = i === 0 ? smoothstep(6.0, 6.6, t) : i <= 2 ? smoothstep(9.0, 9.6, t) : i === 3 ? smoothstep(10.35, 10.9, t) : 0;
  return k * quiet * (1 - smoothstep(12.2, 12.8, t)) * (t > b.close ? 1 : 0);
};

// ---------------------------------------------------------------- the felt-pen arrow on the ball (beat 5)
const FA = facingAt(13.4).lon;
const arrowLL = [[-44, 34], [-46, 26], [-44, 17], [-38, 8.5], [-31, 3.0]].map(([dl, lat]) => [FA + dl, lat]);
const tipA = arrowLL[arrowLL.length - 1];
export const STROKES = G.sphereStrokes([
  { id: "arrow", pts: arrowLL, start: 12.95, dur: 0.55, width: 1.0, wobble: 0.35 },
  { id: "head1", pts: [tipA, [tipA[0] - 3.4, tipA[1] + 3.6]], start: 13.52, dur: 0.12, width: 1.0, wobble: 0.05, smooth: false },
  { id: "head2", pts: [tipA, [tipA[0] - 5.2, tipA[1] - 0.6]], start: 13.66, dur: 0.12, width: 1.0, wobble: 0.05, smooth: false },
], { seed: 185 });

// ---------------------------------------------------------------- cut-out squares on the desk (beat 5)
// laid out round a desk point picked from the final camera: the point of the desk under frame pixel (DESK_PX)
const DESK_PX = [480, 800];
export const DESK_FRAME = (() => {
  const c = camAt(14.5), B = cameraBasis(c.cam);
  const nx = (DESK_PX[0] / 1920) * 2 - 1, ny = 1 - (DESK_PX[1] / 1080) * 2;
  const d = [0, 1, 2].map((i) => -B.back[i] + B.right[i] * nx * TH * ASP + B.up[i] * ny * TH);
  const lam = -c.pos[1] / d[1];
  const o = [c.pos[0] + d[0] * lam, 0, c.pos[2] + d[2] * lam];
  // the squares' x axis (cos yaw, 0, -sin yaw) = the camera's right, so the phrase reads straight across the frame
  return { origin: o.map(r4), yaw: r4(Math.atan2(-B.right[2], B.right[0])) };
})();
// the printed sheet of gores lying on the desk, left of the stand (the same flat print that is glued on the ball)
export const SHEET = (() => {
  const centre = [-4.3, -1.65], yaw = 0.1, W = 6.95, H = 3.05;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [centre[0] + (a * W) / 2 * c + (b * H) / 2 * s, centre[1] - (a * W) / 2 * s + (b * H) / 2 * c].map(r4));
  return { centre, yaw, corners };
})();
export const SQUARES = G.squaresPlan([
  { id: "five", lines: ["FIVE", "LINES"], x: 0, y: 0.32, size: 0.46, start: 12.7, step: 0.1, accent: [1, 6], tilt: 7, lineGap: 1.2, indent: [-0.2, 0] },
], { seed: 1851, faces: S.fonts.cutout });

// ---------------------------------------------------------------- the caption card: one line per beat, typed on
const CAP = S.caption;
export const CAPTIONS = BEATS.map((b, i) => {
  const p = typePlan(b.label, i === 0 ? -0.32 : b.t, { cps: CAP.cps, jitter: CAP.jitter, seed: 60 + i, pause: 0.04 });
  return { text: p.text, start: p.start, end: p.end, times: p.times, fig: `FIG. 0${i + 1}` };
});
CAPTIONS.forEach((c, i) => {
  const done = c.times[c.times.length - 1] - BEATS[i].t;
  if (done > 0.75) throw new Error(`185-collage-globe: caption ${i + 1} completes ${done.toFixed(2)} s after its beat`);
});

// ---------------------------------------------------------------- planner fingerprint (Node and the page must agree)
// (whole degrees and table data only, so last-bit differences between Node and Chrome maths cannot change it)
export const PLAN_HASH = G.fingerprint({
  bands: BANDS.map((b) => [b.id, Math.round(b.lonFront), b.mid, b.land]),
  flags: FLAGS.map((f) => [f.id, Math.round(f.lon), f.land, f.hang]),
  sq: SQUARES.map((r) => [r.ch, r.face, r.paper, r.land]),
});
export const RUN_HASH = "d8e0df9c"; // recorded in Node; the page computes the same plan (or the scene throws)
if (typeof globalThis.window !== "undefined") globalThis.window.__globeHash = PLAN_HASH;
if (RUN_HASH !== "pending" && PLAN_HASH !== RUN_HASH && !globalThis.process?.env?.GLOBE_RECORD) {
  throw new Error(`185-collage-globe: plan hash ${PLAN_HASH} != recorded ${RUN_HASH}`);
}

// ---------------------------------------------------------------- framing gates (replay the camera exactly)
// (1) the ball fills >= 70 % of the frame height at every frame and never runs under the caption card;
// (2) each beat's subject (the band's front, the landed flag) stays in the safe window and clear of card and badge.
const CARD = { x0: CAP.x - 6, y0: CAP.y - 16, x1: CAP.x + CAP.w + 18, y1: CAP.y + CAP.h + 20 };   // card + its soft shadow
export const BALL = (() => {
  let minFill = Infinity, atF = 0, worstGap = Infinity, atG = 0;
  for (let i = 0; i <= DURATION * 30; i++) {
    const t = i / 30, c = camAt(t).cam;
    const [x, y, dep] = projectPoint(c, C0);
    const rNdc = Math.tan(Math.asin(1 / Math.hypot(c.pos[0] - C0[0], c.pos[1] - C0[1], c.pos[2] - C0[2]))) / TH;
    const fill = rNdc;   // diameter / frame height
    if (fill < minFill) { minFill = fill; atF = t; }
    const cx = (x + 1) * 960, cy = (1 - y) * 540, rpx = rNdc * 540;
    const qx = clamp(cx, CARD.x0, CARD.x1), qy = clamp(cy, CARD.y0, CARD.y1);
    const gap = Math.hypot(cx - qx, cy - qy) - rpx;
    if (gap < worstGap) { worstGap = gap; atG = t; }
    if (!(dep > 0)) throw new Error("camera behind the globe");
  }
  return { minFill: +minFill.toFixed(3), atF: +atF.toFixed(2), cardGap: +worstGap.toFixed(1), atG: +atG.toFixed(2), ok: minFill >= 0.7 && worstGap >= 0 };
})();
const NOGATE = globalThis.process?.env?.GLOBE_NOGATE;
if (!BALL.ok && !NOGATE) throw new Error(`185-collage-globe ball framing: ${JSON.stringify(BALL)}`);

const CAPR = pxRect(CARD.x0, CARD.y0, CARD.x1 - CARD.x0, CARD.y1 - CARD.y0);
const BADGE = pxRect(0, 0, 150, 120);
const flagPts = (f, t) => {
  const P = S.pin, F = S.flag, h = F.h, out = [];
  const u = clamp((t - (f.land - F.flyDur)) / F.flyDur, 0, 1), fly = F.fly * (1 - u * u);   // as style.flags: ease.inQuad
  const hh = f.hang * h, top = -f.hang * 0.02;
  for (const [a, b] of [[-P.len - P.head, top], [-P.len + F.gap + F.w, top], [-P.len - P.head, hh], [-P.len + F.gap + F.w, hh]]) {
    const p = [0, 1, 2].map((i) => f.entry[i] * S.band.r + (f.z[i] * 0.95 + f.axis[i] * 0.1) * fly + f.x[i] * a + f.y[i] * b);
    out.push(GLOBE.toWorld(p, t));
  }
  return out;
};
const bandHead = (b, t) => {
  const p = G.lonLatToVec(b.head(t), b.lat, S.band.r);
  return [GLOBE.toWorld(p, t)];
};
const gate = (t) => {
  const out = [];
  // the band's head crossing the front (subject, not a label: it may come within 2 % of the frame edge)
  BANDS.forEach((b) => { if (t >= b.mid - 0.2 && t < b.mid + 0.2) out.push({ id: "band-" + b.id, pts: bandHead(b, t), window: { x0: -0.96, x1: 0.96, y0: -0.96, y1: 0.96 } }); });
  FLAGS.forEach((f) => { if (t >= f.land - S.flag.flyDur && t < Math.min(f.land + 1.6, 12.0)) out.push({ id: "flag-" + f.id, pts: flagPts(f, t) }); });
  return out;
};
export const FRAMING = framingReport(gate, CAMERA, {
  duration: DURATION, fov: FOV, safe: 0.92,
  keepOut: [{ id: "badge", ...BADGE }, { id: "caption", ...CAPR }],
});
if (!FRAMING.ok && !NOGATE) {
  throw new Error(`185-collage-globe framing: ${JSON.stringify({ spans: FRAMING.spans.slice(0, 6), worst: FRAMING.worst })}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the plan tables
const SND = S.sound;
const ev = [];
ev.push({ t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 16], attack: 1.0, release: 2.0, brightness: SND.bed.brightness, seed: 3 });
// paper room tone at each beat
BEATS.forEach((b, k) => ev.push({ t: +(b.t + 0.05).toFixed(3), type: "paper", dur: 1.4, density: 0.16, gain: SND.room.gain, pitch: 0.7, seed: 11 + k }));
// a soft wooden creak with the spin: strongest while the ball turns briskly at the start, then with each camera move
ev.push({ t: 0.02, type: "servo", dur: 2.6, hz: 62, hz2: 78, grit: 0.7, gain: SND.creak.gain, seed: 21 });
[6.0, 9.6, 12.0].forEach((t, k) => ev.push({ t, type: "servo", dur: 1.6, hz: 58, hz2: 66, grit: 0.7, gain: SND.creak.gain * 0.55, seed: 22 + k }));
// the last gore's edge pressed flat
ev.push({ t: +(S.globe.peel.flat[1] - 0.12).toFixed(3), type: "paper", dur: 0.3, density: 0.7, fold: true, gain: 0.3, pitch: 0.9, seed: 31 });
// typewriter ticks: one per typed character (same typing plans as the card), a carriage clack per new FIG
CAPTIONS.forEach((c, i) => {
  keyTimes(c).filter((t) => t >= 0).forEach((t, k) => ev.push({ t: +t.toFixed(3), type: "click", gain: SND.key.gain, pitch: 0.85 + 0.3 * (((k * 7 + i * 3) % 11) / 10), seed: 1000 + i * 100 + k }));
  if (i > 0) ev.push({ t: +(c.start - 0.03).toFixed(3), type: "clack", gain: 0.16, pitch: 0.8, seed: 90 + i });
});
// tape pull per band (a rising glide over the draw, five rising pitches), a soft note as it closes
BANDS.forEach((b, k) => {
  const hz = SND.tape.hz[k];
  ev.push({ t: b.start, type: "whir", dur: b.dur, hz: hz * 0.75, hz2: hz * 1.12, grit: 0.35, gain: SND.tape.gain, seed: 400 + k });
  ev.push({ t: b.start, type: "paper", dur: b.dur, density: 0.45, gain: 0.07, pitch: 1.6, seed: 420 + k });
  ev.push({ t: b.mid, type: "marimba", hz: hz * 2, dur: 0.9, decay: 0.3, gain: 0.22, pan: -0.2 + 0.1 * k, seed: 440 + k });
});
// a pin tick per flag
FLAGS.forEach((f, k) => {
  ev.push({ t: f.land, type: "tick", gain: SND.pin.gain, pitch: 1.4, seed: 500 + k });
  ev.push({ t: f.land, type: "thud", dur: 0.12, gain: 0.12, pitch: 2.2, seed: 520 + k });
  ev.push({ t: +(f.land - S.flag.flyDur).toFixed(3), type: "whoosh", dir: "in", dur: S.flag.flyDur, pitch: 1.8, gain: 0.05, seed: 540 + k });
});
// cut-out squares: a paper slap + light thud each
SQUARES.forEach((r, k) => {
  ev.push({ t: r.land, type: "paper", dur: 0.1, density: 0.95, gain: SND.slap.gain, pitch: 1.5, seed: 2000 + k });
  ev.push({ t: r.land, type: "thud", dur: 0.14, gain: 0.2, pitch: 2.4, seed: 2100 + k });
});
// felt pen
STROKES.forEach((s, k) => ev.push({ t: s.start, type: "penScratch", dur: Math.max(0.12, s.dur), speed: 1.6, pitch: 1.45, gain: SND.pen.gain, seed: 2300 + k }));
// the pull-back, and a soft chime under the closing phrase
ev.push({ t: 12.0, type: "whoosh", dir: "out", dur: 1.6, pitch: 0.6, gain: 0.16, seed: 43 });
ev.push({ t: 13.75, type: "chime", dur: 1.6, notes: 5, pitch: 1.0, gain: 0.12, seed: 51 });
export const SCORE = ev.sort((a, b) => a.t - b.t);
export const DUCK = [];

export const NOTES_INFO = {
  mechanism: "globe-plan.js: closed-form eased spin on an axis leaning 23.4 deg (right and away); camera from shot curves (azimuth against the spin, elevation, fill, screen position) sampled every 0.1 s; each band laid by longitude at an even speed, eastward from the far side, its head crossing the point that faces the camera at mid-draw; each pin flag placed on the left of the ball in the picture plane at landing, hanging toward the middle unless that would dip into the paper; engraving from a metric coast distance field baked at load.",
  hash: PLAN_HASH,
  spin15: +GLOBE.spinAt(15).toFixed(1),
  bands: BANDS.map((b) => ({ id: b.id, mid: b.mid, close: b.close, lonFront: +b.lonFront.toFixed(1) })),
  flags: FLAGS.map((f) => ({ id: f.id, land: f.land, lon: +f.lon.toFixed(1) })),
  ball: BALL,
  framing: FRAMING.ok ? `ok (worst ${FRAMING.worst?.ndc} at ${FRAMING.worst?.t}s, ${FRAMING.worst?.id})` : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 4))}`,
  squares: SQUARES.length,
};
