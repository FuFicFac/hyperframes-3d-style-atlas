// scene.config.js — 175-day-night-map: "Chasing the sun" (style "day-night-map"). Plain data + the style's pure planner.
// No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (sun-plan.js) is the single source of truth: the sun's longitude, the terminator, every city light, the
// plane's route and band lock, the camera, the framing gates and every sound cue all read it.
import { STYLE_SPEC as S } from "./_atlas/styles/day-night-map/spec.js";
import { createPlan, sinElev } from "./_atlas/styles/day-night-map/sun-plan.js";

export const ID = "175-day-night-map";
export const STYLE = "day-night-map";
export const TITLE = "Chasing the sun";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 175, labels word for word)
export const BEATS = [
  { id: "night", t: 0.0, dur: 3.0, label: "Half the map is night" },
  { id: "sweep", t: 3.0, dur: 3.0, label: "The edge sweeps westward" },
  { id: "plane", t: 6.0, dur: 3.0, label: "A plane leaves at sunset" },
  { id: "chase", t: 9.0, dur: 3.0, label: "Flying west, dusk lasts" },
  { id: "lands", t: 12.0, dur: 3.0, label: "It lands: still sunset" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));

// ---------------------------------------------------------------- the one plan
export const PLAN = createPlan({ map: { k: S.print.k }, flight: { appear: B.plane.t } });
export const MARKERS = { from: B.plane.t, to: B.lands.t }; // departure ring with beat 3, arrival ring with beat 5
// Node (sound, gates) and Chrome (picture) each build the plan; city switch times decide ticks, so both must agree.
// RUN_HASH was recorded from this code in Node and is checked in the page too.
export const RUN_HASH = "8dd46b12";
const isNode = typeof globalThis.window === "undefined";
if (!isNode) globalThis.window.__dnmHash = PLAN.fingerprint();
if (RUN_HASH && PLAN.fingerprint() !== RUN_HASH && !globalThis.process?.env?.DNM_RECORD) {
  throw new Error(`175-day-night-map: plan hash ${PLAN.fingerprint()} != recorded ${RUN_HASH} (${isNode ? "node" : "browser"})`);
}
export const cameraAt = (t) => PLAN.cameraAt(t);
export const CAMERA = []; // the camera is PLAN.cameraAt (shot keys in sun-plan.js PLAN_DEFAULTS.camera)

// ---------------------------------------------------------------- framing gates (Node only; replays every frame)
const K = PLAN.K, MW = 360 * K, MH = 180 * K;
const OW = MW + 2 * S.margin.w, OH = MH + 2 * S.margin.h;
const CAP = S.caption, CAPW = 760; // plate width estimated for the gate (the page measures the real text)
const capBox = { x0: (2 * CAP.x) / 1920 - 1, x1: (2 * (CAP.x + CAPW)) / 1920 - 1, y0: 1 - (2 * (CAP.y + CAP.h)) / 1080, y1: 1 - (2 * CAP.y) / 1080 };
const nearCap = (x, y, r = 0) => x >= capBox.x0 - r && x <= capBox.x1 + r && y >= capBox.y0 - r * 1.78 && y <= capBox.y1 + r * 1.78;
export const FRAMING = (() => {
  if (!isNode) return { ok: true, skipped: "browser" };
  const fails = [];
  const fail = (t, id, info) => fails.push({ t: +t.toFixed(3), id, ...info });
  let printMin = 1;
  for (let f = 0; f <= DURATION * FPS; f++) {
    const t = f / FPS, cam = cameraAt(t);
    // 1. the slab fills the frame: every frame corner and edge midpoint looks at the slab's face
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
      const h = PLAN.groundHit(cam, x, y, 0.02);
      if (!h || Math.abs(h[0]) > OW / 2 || Math.abs(h[1]) > OH / 2) { fail(t, "slab does not fill", { corner: [x, y], hit: h && h.map((v) => +v.toFixed(2)) }); break; }
    }
    // share of a 24 x 14 screen grid that sees the print itself (not the margin)
    let inPrint = 0, nS = 0;
    for (let i = 0; i < 24; i++) for (let j = 0; j < 14; j++) {
      const h = PLAN.groundHit(cam, -1 + (2 * i + 1) / 24, -1 + (2 * j + 1) / 14, 0.01);
      nS++; if (h && Math.abs(h[0]) <= MW / 2 && Math.abs(h[1]) <= MH / 2) inPrint++;
    }
    printMin = Math.min(printMin, inPrint / nS);
    if (inPrint / nS < 0.8) fail(t, "print under 80% of frame", { share: +(inPrint / nS).toFixed(2) });
    // 2. the plane, from its beat on: in frame, clear of the caption
    if (t >= B.plane.t) {
      const p = PLAN.planeAt(t), z = 0.03 + 0.08 * p.air;
      const [x, y] = PLAN.project(cam, [p.x, p.y, z]);
      const [x2] = PLAN.project(cam, [p.x + 0.16, p.y, z]);
      const r = Math.abs(x2 - x);
      if (Math.abs(x) + r > 0.9 || Math.abs(y) + r * 1.78 > 0.9) fail(t, "plane near edge", { x: +x.toFixed(2), y: +y.toFixed(2) });
      if (nearCap(x, y, r)) fail(t, "plane under caption", { x: +x.toFixed(2), y: +y.toFixed(2) });
    }
    // 3. the departure / arrival cities are on screen with their beats
    for (const [c, a, b] of [[PLAN.from, B.plane.t, B.chase.t], [PLAN.to, B.lands.t, DURATION]]) {
      if (t < a || t > b) continue;
      const [x, y] = PLAN.project(cam, [c.lon * K, c.lat * K, 0.02]);
      if (Math.abs(x) > 0.92 || Math.abs(y) > 0.92 || nearCap(x, y, 0.03)) fail(t, `${c.name} hidden`, { x: +x.toFixed(2), y: +y.toFixed(2) });
    }
  }
  // 4. the plane stays in the dusk band from take-off to landing, and the landing city is still at sunset at the end
  const T = PLAN.times;
  let eMin = 99, eMax = -99;
  for (let t = T.tRoll; t <= T.tStop + 1e-9; t += 1 / 120) { const e = PLAN.planeElev(t); eMin = Math.min(eMin, e); eMax = Math.max(eMax, e); }
  if (eMin < -3 || eMax > 3) fails.push({ id: "plane left the band", eMin, eMax });
  const eEnd = PLAN.elevAt(PLAN.to.lat, PLAN.to.lon, DURATION);
  if (Math.abs(eEnd) > 3) fails.push({ id: "arrival not at sunset", eEnd });
  return { ok: fails.length === 0, fails, printMin: +printMin.toFixed(3), band: [+eMin.toFixed(2), +eMax.toFixed(2)], arrivalElev: +eEnd.toFixed(2) };
})();
if (!FRAMING.ok && !globalThis.process?.env?.DNM_NOGATE) {
  const byId = {};
  for (const f of FRAMING.fails) (byId[f.id] ??= []).push(f);
  const sum = Object.entries(byId).map(([id, l]) => `${id}: ${l.length} (${l[0].t}-${l[l.length - 1].t}) e.g. ${JSON.stringify(l[0])}`).join("; ");
  throw new Error(`175-day-night-map framing: ${sum}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the PLAN
const SND = S.sound, T = PLAN.times;
// how much of what the camera sees is in daylight (0..1) at time t: sets the bed's brightness for that beat
function dayShare(t) {
  const cam = cameraAt(t);
  let day = 0, n = 0;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) {
    const h = PLAN.groundHit(cam, -1 + (2 * i + 1) / 16, -1 + (2 * j + 1) / 9, 0.01);
    if (!h || Math.abs(h[0]) > MW / 2 || Math.abs(h[1]) > MH / 2) continue;
    n++; if (sinElev(h[1] / K, h[0] / K, PLAN.sunLon(t), PLAN.decl) > 0) day++;
  }
  return n ? day / n : 0.5;
}
const bedHz = (t) => Math.round(SND.bed.nightHz + (SND.bed.dayHz - SND.bed.nightHz) * dayShare(t));
// a tick for every city light that switches on while it is on screen (the sound follows the picture)
const onTicks = [];
PLAN.cities.forEach((c, i) => {
  for (const ton of c.on) {
    if (ton < 0.15 || ton > DURATION - 0.2) continue;
    const [x, y, d] = PLAN.project(cameraAt(ton), [c.x, c.y, 0.02]);
    if (d <= 0 || Math.abs(x) > 1 || Math.abs(y) > 1) continue;
    onTicks.push({ t: +ton.toFixed(4), type: "tick", dur: 0.03, pitch: 1.25 + 0.9 * ((i * 37) % 11) / 10, gain: SND.tick.gain, pan: +(0.6 * x).toFixed(3), seed: 100 + i });
  }
});
export const SCORE = [
  // the bed: one warm pad per beat, cross-faded; its low-pass follows how much of the frame is in daylight
  ...BEATS.map((b, i) => ({
    t: Math.max(0, b.t - 0.4), type: "pad", dur: b.dur + (i === 0 ? 0.6 : 1.0), gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord,
    attack: i === 0 ? 0.25 : 0.8, release: 1.0, brightness: bedHz(b.t + b.dur / 2), seed: 3 + i,
  })),
  // beat 2: the edge sweeps
  { t: B.sweep.t + 0.1, type: "whoosh", dir: "in", dur: 1.6, q: 0.8, pitch: 0.6, gain: 0.16, seed: 9 },
  ...onTicks,
  // beat 3: the plane appears at London, spools up, lifts off
  { t: B.plane.t, type: "pop", gain: 0.26, pitch: 1.2, seed: 10 },
  { t: T.tRoll, type: "servo", dur: T.tLift + 0.9 - T.tRoll, hz: SND.engine.hz * 0.75, hz2: SND.engine.hz * 1.3, grit: 0.08, gain: SND.engine.gain, seed: 11 },
  { t: T.tLift - 0.3, type: "whoosh", dir: "in", dur: 0.9, q: 1.2, pitch: 0.9, gain: 0.2, seed: 12 },
  // beats 3-4: a soft steady engine tone while it rides the band
  { t: T.tLift + 0.7, type: "whir", dur: T.tTouch - 1.0 - (T.tLift + 0.7), hz: SND.engine.hz * 1.3, hz2: SND.engine.hz * 1.34, gain: SND.engine.gain * 0.55, seed: 13 },
  // beat 5: arrival ring, descent, touchdown chime
  { t: B.lands.t, type: "pop", gain: 0.2, pitch: 1.4, seed: 14 },
  { t: T.tTouch - 1.0, type: "servo", dur: 1.0 + 0.3, hz: SND.engine.hz * 1.3, hz2: SND.engine.hz * 0.7, grit: 0.08, gain: SND.engine.gain * 0.8, seed: 15 },
  { t: T.tTouch, type: "thud", dur: 0.3, pitch: 1.3, gain: 0.18, seed: 16 },
  { t: T.tTouch + 0.05, type: "chime", dur: 1.8, notes: 4, gain: SND.chime.gain, seed: 17 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

// ---------------------------------------------------------------- notes for STYLE.md / the report
export const NOTES_INFO = {
  hash: PLAN.fingerprint(), times: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, +v.toFixed(3)])),
  ticks: onTicks.length, framing: { printMin: FRAMING.printMin, band: FRAMING.band, arrivalElev: FRAMING.arrivalElev },
};
