// scene.config.js — 128-aurora: "Sky on fire, quietly" (style "aurora"). Plain data + the style's pure planner. No THREE,
// no window: imported by scene.js (browser) and by render-sfx / export-spec (Node). The SAME plan gives the picture and
// the sound: the shooting star, the cut to the diagram, the riser into the field lines, the chime as the polar rings
// light, the swell as the sky ignites and the shimmer of the corona all come from the times below.
// World: tundra camera stands on the lake shore at (2, 4, 30) looking -z; the diagram (Earth at the origin, radius 10,
// the sun far to the -x side) shares the scene and is only visible from 3 s to 9 s.
import { STYLE_SPEC as S } from "./_atlas/styles/aurora/spec.js";
import { planCurtains, planParticles, spiralCtrl, fingerprint } from "./_atlas/styles/aurora/curtain.js";
import { fitShot } from "./_atlas/kit/framing.js";

export const ID = "128-aurora";
export const STYLE = "aurora";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 128: times + labels verbatim)
export const BEATS = [
  { id: "night", t: 0, dur: 3, label: "A quiet night up north" },
  { id: "sun", t: 3, dur: 3, label: "The sun throws particles" },
  { id: "field", t: 6, dur: 3, label: "Earth's field steers them" },
  { id: "glow", t: 9, dur: 3, label: "Air glows where they land" },
  { id: "corona", t: 12, dur: 3, label: "Green low, red up high" },
];
// exactly one label at all times: the old label rolls up and out of the plate while the new one rolls in from below.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: "", u: 0 };
};

// ---------------------------------------------------------------- timing of the story (picture + sound read these)
export const CUES = {
  star: { t0: 0.12, dur: 0.85 },          // shooting star across the upper left sky
  toDiagram: 3.0,                          // hard cut to the diagram
  field: { t0: 6.0, dur: 0.9 },            // field lines draw on
  ring: { t0: 6.9, dur: 0.8 },             // polar rings light as the funnelled particles arrive
  toSky: 9.0,                              // hard cut back to the tundra
  ignite: { t0: 8.95, dur: 1.3 },          // ground glow follows the curtains
  tilt: { t0: 12.0, t1: 13.7 },            // camera tilts up into the corona
};
export const inDiagram = (t) => t >= CUES.toDiagram && t < CUES.toSky;

// ---------------------------------------------------------------- the sky plan (curtain.js)
export const CURTAINS = planCurtains([
  { id: "horizon", ctrl: [[-1150, -960], [-520, -870], [0, -940], [520, -850], [1150, -930]], alt: 80, height: 230, pre: 0.12,
    ignite: { t0: 8.9, dur: 0.8 }, lambda: [160, 620], speed: 30 },
  { id: "far", ctrl: [[-820, -640], [-380, -530], [40, -620], [410, -510], [840, -590]], alt: 95, height: 260,
    ignite: { t0: 8.95, dur: 1.0 }, lambda: [120, 480], speed: 26 },
  { id: "near", ctrl: [[-580, -300], [-260, -230], [60, -340], [330, -250], [660, -320]], alt: 105, height: 290,
    ignite: { t0: 9.1, dur: 1.0 }, lambda: [100, 380], speed: 22 },
  { id: "corona", ctrl: spiralCtrl(2, 14, 62, 150, 0.4, 1.6, 24), alt: 115, height: 320,
    ignite: { t0: 11.4, dur: 1.4 }, lambda: [70, 200], speed: 12, lean: 0.04, fold: 0.35 },
], { segU: S.curtain.segU, seed: 128 });

const D = S.diagram;
export const PARTICLES = planParticles({
  N: 1500, tA: 1.2, tB: 9.0, seed: 128, R: D.earthR, L: 3.6, sun: D.sunC, sunR: D.sunR, Qx: -46, beamSun: 16, beamQ: 11,
  speed: 62, funnelFrom: 4.5, funnelFrac: 0.85, phiSpread: 1.5, northFrac: 0.55,
});
export const RING_L = 3.6;
export const PLAN_HASH = fingerprint(CURTAINS, PARTICLES);

// ---------------------------------------------------------------- camera: hard cuts between the two worlds
const TUNDRA_FOV = 60, DIAG_FOV = 40;
const dshot = (box, o) => { const s = fitShot({ box }, { fov: DIAG_FOV, ...o }); return { pos: s.pos, target: s.target, fov: DIAG_FOV }; };
const WIDE = dshot([[-118, -22, -20], [14, 22, 20]], { azimuth: 0.0, elevation: 0.12, fill: 1.0, align: [0, 0.1] });
const WIDE2 = dshot([[-100, -20, -18], [16, 20, 18]], { azimuth: 0.04, elevation: 0.16, fill: 1.0, align: [0, 0.1] });
const FIELD = dshot([[-37, -15, -37], [37, 15, 37]], { azimuth: -0.35, elevation: 0.36, fill: 0.98, align: [0, 0.12] });
const FIELD2 = dshot([[-31, -14, -31], [31, 14, 31]], { azimuth: 0.05, elevation: 0.42, fill: 1.0, align: [0, 0.12] });
const UP = (roll) => ({ pos: [2, 3.6, 29.5], target: [2.5, 103.6, 15.5], fov: 74, roll });
export const SHOTS = { WIDE, WIDE2, FIELD, FIELD2 };
export const CAMERA = [
  { t: 0, pos: [2, 4.0, 30], target: [4, 18, -100], fov: TUNDRA_FOV },
  { t: 2.999, pos: [2, 4.3, 25], target: [4, 19.5, -100], fov: TUNDRA_FOV, ease: "inOutSine" },
  { t: 3.0, ...WIDE, ease: "linear" },
  { t: 5.9, ...WIDE2, ease: "inOutSine" },
  { t: 6.9, ...FIELD, ease: "inOutCubic" },
  { t: 8.999, ...FIELD2, ease: "inOutSine", path: "arc" },
  { t: 9.0, pos: [2, 3.6, 31], target: [4, 30, -100], fov: 64, ease: "linear" },
  { t: 12.0, pos: [2, 3.6, 29.5], target: [4, 35, -100], fov: 64, ease: "inOutSine" },
  { t: CUES.tilt.t1, ...UP(0), ease: "inOutCubic" },
  { t: DURATION, ...UP(0.45), ease: "inOutSine" },
];
export const STAR = { ...CUES.star, from: [-306, 338, -657], to: [-492, 234, -586], tail: 0.28 };

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE (every cue from CUES / BEATS)
const SND = S.sound;
const C = CUES;
const HIT = 2.4;   // the hits sit well above the bed (peak about -2 dBFS, mean about -22 dB)
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  // beat 1: a shooting star
  { t: C.star.t0, type: "whoosh", dir: "out", dur: C.star.dur, pitch: 1.7, q: 2.2, gain: HIT * 0.16, seed: 11 },
  { t: C.star.t0 + 0.05, type: "chime", dur: 1.2, pitch: 2.0, sparkle: 0.8, notes: 4, gain: HIT * 0.12, seed: 12 },
  // cut to the diagram: the sun's low roar, the stream's fizz
  { t: C.toDiagram - 0.45, type: "whoosh", dir: "in", dur: 0.6, pitch: 0.8, gain: HIT * 0.3, seed: 13 },
  { t: C.toDiagram, type: "rumble", dur: 3.2, pitch: 1.0, gain: 0.4, seed: 14 },
  { t: C.toDiagram + 0.1, type: "rustle", dur: 2.8, density: 0.5, pitch: 1.6, gain: 0.1, seed: 15 },
  // the field lights up, the rings ignite
  { t: C.field.t0 - 1.4, type: "riser", dur: 1.4, pitch: 0.9, gain: HIT * 0.22, seed: 16 },
  { t: C.field.t0, type: "chime", dur: 1.6, pitch: 1.0, notes: 5, gain: HIT * 0.32, seed: 17 },
  { t: C.ring.t0, type: "chime", dur: 2.0, pitch: 1.5, sparkle: 0.7, notes: 6, gain: HIT * 0.36, seed: 18 },
  // cut back: the sky ignites (the wow) — a swell and a shimmer
  { t: C.toSky - 1.2, type: "riser", dur: 1.2, pitch: 1.1, gain: HIT * 0.22, seed: 19 },
  { t: C.toSky - 0.4, type: "whoosh", dir: "in", dur: 0.5, pitch: 0.7, gain: HIT * 0.26, seed: 20 },
  { t: C.ignite.t0 + 0.05, type: "pad", dur: 5.8, root: 220, chord: [0, 7, 12, 16, 19, 23], brightness: 1900, attack: 0.5, release: 2.2, gain: 0.36, bus: "sfx", seed: 21 },
  { t: C.ignite.t0 + 0.15, type: "chime", dur: 2.4, pitch: 1.0, sparkle: 0.9, notes: 7, gain: HIT * 0.42, seed: 22 },
  // the tilt up and the corona
  { t: C.tilt.t0, type: "whoosh", dir: "in", dur: C.tilt.t1 - C.tilt.t0, pitch: 0.55, q: 0.9, gain: HIT * 0.22, seed: 23 },
  { t: C.tilt.t1 - 0.1, type: "chime", dur: 2.2, pitch: 1.5, sparkle: 1.0, notes: 8, gain: HIT * 0.34, seed: 24 },
];
export const DUCK = [];
export const NOTES = {
  mechanism: "curtain.js: curtains = ribbons along arc-length-resampled Catmull-Rom sky curves (alt + height per sample, four travelling folds); the shader adds the folds (sum of sines of arc length and t), vertical rays and colour by height. Particles: one precomputed polyline each (sun -> stream -> deflected, or swirled onto a dipole field line r = L R sin^2 theta and down it to the pole); position = arc-length lookup at (t - launch) * speed.",
  planHash: PLAN_HASH,
  funnelled: PARTICLES.funnel.reduce((a, b) => a + b, 0),
};
