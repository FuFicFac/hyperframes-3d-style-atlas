// scene.config.js — 180-region-lift: "Lift it out to look closer" (style "region-lift").
// Plain data + the style's pure planner. No THREE, no window: imported by scene.js (browser) and by render-sfx /
// export-spec (Node). The SAME plan (lift-plan.js: TIMES, camera keys, rivers, towns) gives the picture and the sound:
// a pen scratch as the chosen border thickens, a pop for the name plate, a stone slide while the piece rises, a whir
// per river as it draws, a tick per town dot, a slide down and a soft seat-in thud when it sets back, a chord at the end.
// World: an invented slab map on the table at the origin; x = east, z = south (toward the opening camera), y = up.
import { STYLE_SPEC as S } from "./_atlas/styles/region-lift/spec.js";
import { plan, fingerprint, planEvents, cameraKeys, liftAt, heightAt, MAP, TIMES, PLATE } from "./_atlas/styles/region-lift/lift-plan.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";
import { framingReport, pxRect, sampleCameraKeys, cameraBasis } from "./_atlas/kit/framing.js";

export const ID = "180-region-lift";
export const STYLE = "region-lift";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 180: times + labels verbatim)
export const BEATS = [
  { id: "crowded", t: 0, dur: 3, label: "A crowded region" },
  { id: "pick", t: 3, dur: 3, label: "Pick one country" },
  { id: "lift", t: 6, dur: 3, label: "Lift it; dim the rest" },
  { id: "detail", t: 9, dur: 3, label: "Now its rivers and towns" },
  { id: "back", t: 12, dur: 3, label: "Set it back in place" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`180: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls UP out of the fixed plate while the new one
// rolls in from below, starting AT the beat (never ahead of its picture) and fully in by b.t + ROLL.
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the plan: Node and the page must agree
const PL = plan();
export const PLAN_HASH_NOW = fingerprint();
export const PLAN_HASH = "f2e9427a";
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`180-region-lift: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

// ---------------------------------------------------------------- camera: the planner's keys (createCameraRig, no drift)
export const CAMERA = cameraKeys(S.camera.fov);

// ---------------------------------------------------------------- framing checks
// 1. The piece (its top outline and its bottom outline, at the lift of the moment) and the plate stay inside the frame
//    from the pick on, clear of the caption plate. The outline is checked in short arcs (framingReport tests each
//    region's projected box). 2. The map fills the frame: every frame edge ray lands on the land/sea sheet.
const C = S.caption;
export const CAPTION_RECT = pxRect(C.x, C.y, C.w + 12, C.h + 14);
const outline = PL.piece.poly.filter((_, i) => i % 8 === 0).map(([x, z]) => [x, heightAt(x, z), z]);
const arcs = [];
for (let i = 0; i < outline.length - 1; i += 4) arcs.push(outline.slice(i, i + 5));
const la = PL.plate.c, ly = heightAt(la[0], la[1]) + PLATE.above;
const plateBox = (t) => {
  const y = ly + liftAt(t), r = PLATE.w / 2;
  return [[la[0] - r, y - PLATE.h / 2, la[1] - r], [la[0] + r, y + PLATE.h / 2, la[1] + r], [la[0] - r, y + PLATE.h / 2, la[1] + r], [la[0] + r, y - PLATE.h / 2, la[1] - r]];
};
// the slab's bottom outline only counts while it is out of the hole (lift >= D)
export const FRAMING = framingReport((t) => {
  if (t < 3.0) return [];
  const L = liftAt(t), out = arcs.map((seg, k) => ({ id: `top${k}`, pts: seg.map(([x, y, z]) => [x, y + L, z]) }));
  if (L >= MAP.D) arcs.forEach((seg, k) => out.push({ id: `bot${k}`, pts: seg.map(([x, , z]) => [x, -MAP.D + L, z]) }));
  if (t >= TIMES.plate.t0 + TIMES.plate.dur) out.push({ id: "plate", pts: plateBox(t) });
  return out;
}, CAMERA, { duration: DURATION, fov: S.camera.fov, safe: 0.95, keepOut: [{ id: "caption", ...CAPTION_RECT, from: 0, to: DURATION }] });
// map fill: cast rays through the frame's corners and edge midpoints onto the land top plane (y = 0) and the base
// plate; each must land on the sheet with 0.4 m to spare.
export const MAPFILL = (() => {
  let worst = Infinity, at = null;
  const th = Math.tan((S.camera.fov * Math.PI) / 360), asp = 16 / 9;
  for (let i = 0; i <= DURATION * FPS; i++) {
    const t = i / FPS, cam = sampleCameraKeys(CAMERA, t, { fov: S.camera.fov }), B = cameraBasis(cam);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
      const d = [0, 1, 2].map((k) => -B.back[k] + sx * th * asp * B.right[k] + sy * th * B.up[k]);
      for (const y0 of [0, -MAP.D]) {
        if (d[1] >= -1e-6) { worst = -Infinity; at = { t, sx, sy, why: "ray above horizon" }; continue; }
        const s = (y0 - cam.pos[1]) / d[1], x = cam.pos[0] + s * d[0], z = cam.pos[2] + s * d[2];
        const spare = Math.min(x - MAP.x0, MAP.x1 - x, z - MAP.z0, MAP.z1 - z);
        if (spare < worst) { worst = spare; at = { t, sx, sy, x: +x.toFixed(2), z: +z.toFixed(2) }; }
      }
    }
  }
  return { ok: worst > 0.4, spare: +worst.toFixed(3), at };
})();

// gate: a camera or plan change that breaks either check fails the build (render-sfx / export-spec import this file)
if (!FRAMING.ok) throw new Error(`180-region-lift: framing fails ${JSON.stringify(FRAMING.spans.slice(0, 4))}`);
if (!MAPFILL.ok) throw new Error(`180-region-lift: the map does not fill the frame ${JSON.stringify(MAPFILL)}`);

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE: the plan's events
const SND = S.sound;
const VOICES = {
  drift: () => [{ type: "whoosh", dir: "in", dur: 2.4, pitch: 0.45, q: 0.8, gain: 0.09 }],
  name: (e) => [{ type: "tick", dur: 0.02, pitch: 0.75 + 0.07 * e.k, gain: 0.14 }],
  pick: (e) => [{ type: "penScratch", dur: e.dur, speed: 0.7, gain: 0.5 }],
  plate: () => [{ type: "pop", dur: 0.14, pitch: 0.85, gain: 0.42 }, { type: "tick", dur: 0.03, pitch: 0.7, gain: 0.35, offset: 0.12 }],
  lift: (e) => [
    { type: "rumble", dur: e.dur, gain: SND.stone.gain },
    { type: "servo", dur: e.dur, hz: 50, hz2: 84, grit: 0.65, gain: 0.26 },
    { type: "rustle", dur: e.dur * 0.75, density: 0.55, gain: 0.12 },
  ],
  orbit: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.4, q: 0.7, gain: SND.whoosh.gain }],
  hover: () => [{ type: "marimba", dur: 1.4, hz: 330, decay: 0.45, notes: [0, 7], step: 0.09, gain: 0.3 }],
  push: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.5, q: 0.8, gain: 0.12 }],
  river: (e) => [{ type: "whir", dur: e.dur, hz: 300 + 40 * e.k, hz2: 220 + 30 * e.k, grit: 0.04, gain: 0.05 }],
  town: (e) => [{ type: "tick", dur: 0.03, pitch: 1.0 + 0.09 * e.k, gain: SND.town.gain }, { type: "blip", dur: 0.06, notes: [0], pitch: 1.2 + 0.1 * e.k, gain: 0.1 }],
  capital: (e) => [{ type: "tick", dur: 0.035, pitch: 0.85 + 0.09 * e.k, gain: SND.town.gain * 1.2 }, { type: "blip", dur: 0.07, notes: [0, 7], pitch: 1.0 + 0.1 * e.k, gain: 0.12 }],
  lower: (e) => [{ type: "servo", dur: e.dur, hz: 84, hz2: 50, grit: 0.65, gain: 0.24 }, { type: "rumble", dur: e.dur, gain: SND.stone.gain * 0.8 }],
  pull: (e) => [{ type: "whoosh", dir: "out", dur: e.dur, pitch: 0.42, q: 0.8, gain: 0.12 }],
  seat: () => [{ type: "thud", dur: 0.5, pitch: 0.8, gain: 0.72 }, { type: "clack", dur: 0.1, pitch: 0.55, gain: 0.25 }],
  bright: () => [{ type: "marimba", dur: 1.8, hz: 262, decay: 0.55, notes: [0, 4, 7], step: 0.11, gain: 0.3 }],
};
export const EVENTS = planEvents();
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 180, pan: (e) => (e.kind === "town" || e.kind === "capital" ? -0.4 + 0.16 * e.k : e.kind === "name" ? -0.5 + 0.18 * e.k : 0) }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "lift-plan.js: seven seeded Voronoi countries whose edges go through one smooth domain warp (shared border points), a coast curve r = coastR(s), soft fbm relief with ridged patches and a tilt to the sea; the chosen country is its own piece on the same 2.5 cm lattice; rivers = steepest-descent traces with a pull to the exit (main) or the nearest earlier river (tributaries); towns = greedy seeded picks near the rivers.",
  planHash: PLAN_HASH_NOW,
  rivers: PL.rivers.map((r) => ({ pts: r.pts.length, end: r.end, len: Math.round(r.len * 1000) / 1000 })),
  towns: PL.towns.length,
  times: TIMES,
  framing: FRAMING.ok ? "ok (piece outline + plate in frame from 3 s, caption clear)" : `FAILS ${JSON.stringify(FRAMING.spans.slice(0, 8))}`,
  mapFill: MAPFILL,
  captionRect: CAPTION_RECT,
};
