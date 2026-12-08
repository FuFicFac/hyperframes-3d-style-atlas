// scene.config.js — 170-map-projection: "Flattening the globe" (style "map-projection"). Plain data + the style's pure
// planner. No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// One plan (projection-plan.js) is the single source of truth: the paper's shape, the globe's turn, the scissors and
// their snips, the disc highlight, the camera gates and every sound cue all read it.
import { STYLE_SPEC as S } from "./_atlas/styles/map-projection/spec.js";
import { createPlan } from "./_atlas/styles/map-projection/projection-plan.js";
import { LAND } from "./_atlas/styles/map-projection/world-outline.js";
import { sampleCameraKeys, projectPoint } from "./_atlas/kit/framing.js";

export const ID = "170-map-projection";
export const STYLE = "map-projection";
export const TITLE = "Flattening the globe";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 170, labels word for word)
export const BEATS = [
  { id: "globe", t: 0.0, dur: 3.0, label: "A globe will not lie flat" },
  { id: "slit", t: 3.0, dur: 3.0, label: "Slit it along one line" },
  { id: "unroll", t: 6.0, dur: 3.0, label: "Unroll it into a sheet" },
  { id: "stretch", t: 9.0, dur: 3.0, label: "The top and bottom stretch" },
  { id: "truth", t: 12.0, dur: 3.0, label: "Every flat map bends truth" },
];
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const LABELS = BEATS.map((b) => ({ text: b.label, on: b.t }));

// ---------------------------------------------------------------- the one plan
export const PLAN = createPlan({ discs: { radius: S.discs.radius } });
// Node (sound, gates) and Chrome (picture) each build the plan; the shape and the snip times decide what is seen and
// heard, so both must agree. RUN_HASH was recorded from this code in Node and is checked in the page too.
export const RUN_HASH = "c56e701c";
const isNode = typeof globalThis.window === "undefined";
if (!isNode) globalThis.window.__mpHash = PLAN.fingerprint();
if (RUN_HASH && PLAN.fingerprint() !== RUN_HASH && !globalThis.process?.env?.MP_RECORD) {
  throw new Error(`170-map-projection: plan hash ${PLAN.fingerprint()} != recorded ${RUN_HASH} (${isNode ? "node" : "browser"})`);
}

// ---------------------------------------------------------------- camera: front three-quarter on the globe, centring as
// the sheet flattens, easing back as it stretches, then lifting toward the north for the comparison.
const D2R = Math.PI / 180;
const K = (t, az, el, dist, target, ease = "inOutSine") => ({
  t, ease, fov: S.camera.fov, target,
  pos: [target[0] + dist * Math.cos(el * D2R) * Math.sin(az * D2R), target[1] + dist * Math.sin(el * D2R), target[2] + dist * Math.cos(el * D2R) * Math.cos(az * D2R)],
});
export const CAMERA = [
  K(0.0, 24, 13, 4.6, [0.06, -0.02, 0]),
  K(3.0, 21, 12, 4.4, [0.06, -0.03, 0]),
  K(5.9, 20, 11.5, 4.32, [0.06, -0.03, 0]),
  K(7.1, 11, 7, 3.75, [-0.12, 0, 0.55]),
  K(8.7, 3, 2.5, 5.12, [0.02, 0, 1.0], "inOutCubic"),
  K(9.0, 3, 2.5, 5.12, [0.02, 0, 1.0]),
  K(11.7, 2.5, 2, 5.9, [0.06, 0.1, 1.0]),
  K(12.0, 2.5, 2, 5.9, [0.06, 0.1, 1.0]),
  K(13.2, 2.5, 3, 5.9, [0.1, 1.24, 1.0]),
  K(15.0, 2.5, 3, 5.8, [0.1, 1.24, 1.0]),
];
export const cameraAt = (t) => sampleCameraKeys(CAMERA, t, { fov: S.camera.fov });

// ---------------------------------------------------------------- framing gates (Node only; replays the camera every frame)
const CAP = S.caption, CAPW = 830; // plate width estimated for the gate (the page measures the real text)
const capBox = { x0: (2 * CAP.x) / 1920 - 1, x1: (2 * (CAP.x + CAPW)) / 1920 - 1, y0: 1 - (2 * (CAP.y + CAP.h)) / 1080, y1: 1 - (2 * CAP.y) / 1080 };
const inCap = (x, y) => x >= capBox.x0 && x <= capBox.x1 && y >= capBox.y0 && y <= capBox.y1;
const world = (Sh, lon, lat) => PLAN.toWorld(Sh, PLAN.surface(Sh, lon, lat).p);
function insidePoly(px, py, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const GREEN = LAND.find((l) => l.name === "Greenland").pts;
export const FRAMING = (() => {
  if (!isNode) return { ok: true, skipped: "browser" };
  const fails = [];
  const fail = (t, id, info) => fails.push({ t: +t.toFixed(3), id, ...info });
  for (let f = 0; f <= DURATION * FPS; f++) {
    const t = f / FPS, cam = cameraAt(t), Sh = PLAN.shapeAt(t);
    const pr = (p) => projectPoint(cam, p);
    // 1. globe shots: the globe is big (angular radius >= 80 % of the half frame height)
    if (t < B.unroll.t) {
      const d = Math.hypot(cam.pos[0], cam.pos[1], cam.pos[2]);
      const k = Math.tan(Math.asin(1 / d)) / Math.tan((cam.fov * D2R) / 2);
      if (k < 0.8) fail(t, "globe small", { k: +k.toFixed(3) });
    }
    // 2. the cut: the scissors' pivot and the cut point stay in frame, on the visible side, clear of the caption
    if (t >= PLAN.cfg.cut.t0 && t <= PLAN.cfg.cut.t1) {
      const lat = PLAN.bladeLat(t);
      if (lat > -50 && lat < 85) {
        const p = world(Sh, 180, lat), [x, y] = pr(p);
        const toCam = [cam.pos[0] - p[0], cam.pos[1] - p[1], cam.pos[2] - p[2]];
        const facing = toCam[0] * p[0] + toCam[1] * p[1] + toCam[2] * p[2] > 0;
        if (!facing || Math.abs(x) > 0.92 || Math.abs(y) > 0.92 || inCap(x, y)) fail(t, "cut point", { lat: +lat.toFixed(1), x: +x.toFixed(2), y: +y.toFixed(2), facing });
      }
    }
    // 3. flat shots: the sheet covers the whole frame (corners and edge midpoints inside its projected outline)
    if (t >= 8.9) {
      const edge = [];
      for (let lo = -180; lo <= 180; lo += 6) edge.push(pr(world(Sh, lo, -90)));
      for (let la = -90; la <= 90; la += 3) edge.push(pr(world(Sh, 180, la)));
      for (let lo = 180; lo >= -180; lo -= 6) edge.push(pr(world(Sh, lo, 90)));
      for (let la = 90; la >= -90; la -= 3) edge.push(pr(world(Sh, -180, la)));
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
        if (!insidePoly(x, y, edge)) { fail(t, "sheet does not fill", { corner: [x, y] }); break; }
      }
    }
    // 4. the wow: the northern balloons fit under the top edge; the southern row's centres stay in frame
    if (t >= B.stretch.t + 0.4 && t < B.truth.t + 0.2) {
      for (const d of PLAN.discs.filter((q) => Math.abs(q.lat) === 60)) {
        const top = pr(world(Sh, d.lon, d.lat + Math.sign(d.lat) * d.r));
        const mid = pr(world(Sh, d.lon, d.lat));
        if (Math.abs(mid[0]) > 1) continue; // off the side of the frame
        if (d.lat > 0 && top[1] > 0.97) fail(t, "north balloon clipped", { lon: d.lon, y: +top[1].toFixed(3) });
        if (d.lat < 0 && mid[1] < -0.97) fail(t, "south balloon off frame", { lon: d.lon, y: +mid[1].toFixed(3) });
      }
    }
    // 5. the comparison: all of Greenland in frame, clear of the caption and of the ghost globe
    if (t >= 13.1) {
      const G = S.ghost, gc = pr(G.pos);
      const ge = pr([G.pos[0] + G.radius * 1.05, G.pos[1], G.pos[2]]);
      const gr = Math.hypot((ge[0] - gc[0]) * 16 / 9, ge[1] - gc[1]);
      for (const [lo, la] of GREEN) {
        const [x, y] = pr(world(Sh, lo, la));
        if (Math.abs(x) > 0.94 || Math.abs(y) > 0.94 || inCap(x, y) || Math.hypot((x - gc[0]) * 16 / 9, y - gc[1]) < gr) {
          fail(t, "Greenland hidden", { lo, la, x: +x.toFixed(2), y: +y.toFixed(2) }); break;
        }
      }
      if (inCap(gc[0], gc[1]) || Math.abs(gc[0]) + gr * 9 / 16 > 0.98 || gc[1] - gr < -0.98) fail(t, "ghost globe off frame", { gc, gr });
    }
  }
  return { ok: fails.length === 0, fails };
})();
if (!FRAMING.ok && !globalThis.process?.env?.MP_NOGATE) {
  const byId = {};
  for (const f of FRAMING.fails) (byId[f.id] ??= []).push(f);
  const sum = Object.entries(byId).map(([id, l]) => `${id}: ${l.length} (${l[0].t}-${l[l.length - 1].t}) e.g. ${JSON.stringify(l[0])}`).join("; ");
  throw new Error(`170-map-projection framing: ${sum}`);
}

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: every cue from the PLAN
const SND = S.sound, C = PLAN.cfg;
const v60 = (t) => PLAN.stretchAt(PLAN.shapeAt(t), 60).v; // exact vertical stretch of the 60-degree row
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: [0, 7, 12, 16], attack: 1.0, release: 2.0, brightness: SND.bed.brightness, seed: 3 },
  // beat 1: the spin
  { t: 0.0, type: "whoosh", dir: "out", dur: 1.6, q: 0.9, pitch: 0.75, gain: SND.spin.gain, seed: 4 },
  // beat 2: scissors fly in, one snip per closing of the blades, fly out
  { t: C.cut.flyIn, type: "whoosh", dir: "in", dur: C.cut.t0 - C.cut.flyIn + 0.05, q: 1.6, pitch: 1.5, gain: 0.28, seed: 5 },
  ...PLAN.snipTimes.flatMap((ts, i) => [
    { t: ts, type: "clack", dur: 0.07, pitch: 1.55 + 0.04 * (i % 3), gain: SND.snip.gain, pan: 0.25, seed: 20 + i },
    { t: ts - 0.015, type: "paper", dur: 0.13, density: 0.6, gain: SND.snip.paper, pan: 0.25, seed: 40 + i },
  ]),
  { t: C.cut.t1 + 0.05, type: "whooshOut", dur: 0.45, q: 1.5, pitch: 1.3, gain: 0.22, seed: 6 },
  // beat 3: the skin opens and the long paper unroll
  { t: C.open.t0, type: "paper", dur: C.unroll.t1 - C.open.t0, density: 0.5, gain: SND.unroll.gain, seed: 7 },
  { t: C.open.t0 + 0.3, type: "rustle", dur: 2.0, density: 0.35, gain: SND.unroll.gain * 0.5, seed: 8 },
  { t: C.unroll.t0 - 0.4, type: "whoosh", dir: "in", dur: C.unroll.t1 - C.unroll.t0 + 0.4, q: 0.7, pitch: 0.55, gain: 0.3, seed: 9 },
  { t: C.unroll.t1 - 0.05, type: "paper", dur: 0.3, fold: true, density: 0.4, gain: 0.35, seed: 10 },
  // beat 4: the stretch tone glides with the exact vertical stretch of the polar row (1x -> 2x = one octave)
  { t: C.stretch.t0, type: "servo", dur: C.stretch.t1 - C.stretch.t0, hz: SND.stretch.hz * v60(C.stretch.t0), hz2: SND.stretch.hz * v60(C.stretch.t1), grit: 0.12, gain: SND.stretch.gain, seed: 11 },
  { t: C.stretch.t0 + 0.2, type: "riser", dur: C.stretch.t1 - C.stretch.t0 - 0.2, gain: 0.16, seed: 12 },
  { t: C.stretch.t1, type: "pluck", hz: SND.stretch.hz * 2 * v60(C.stretch.t1), notes: [0, 7], step: 0.08, decay: 1.2, gain: 0.32, seed: 13 },
  // beat 5: the ghost globe pops in, a soft chord
  { t: C.ghost.t0, type: "pop", gain: 0.3, seed: 14 },
  { t: C.outline.t0, type: "marimba", hz: SND.chord.hz, notes: [0, 4, 7, 12], step: 0.11, decay: 0.5, gain: SND.chord.gain, seed: 15 },
  { t: C.outline.t0 + 0.1, type: "pad", bus: "sfx", dur: DURATION - C.outline.t0 - 0.1, gain: 0.3, root: SND.chord.hz, chord: [0, 4, 7, 11], attack: 0.6, release: 1.4, brightness: 1600, seed: 16 },
].sort((a, b) => a.t - b.t);
export const DUCK = [];

// ---------------------------------------------------------------- notes for STYLE.md / the report
export const NOTES_INFO = { hash: PLAN.fingerprint(), discs: PLAN.discs.length, snips: PLAN.snipTimes.join(" ") };
