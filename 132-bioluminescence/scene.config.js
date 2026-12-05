// scene.config.js — 132-bioluminescence: "Light only when touched" (style "bioluminescence"). Plain data + the style's
// pure planner (glow.js). No THREE, no window: imported by scene.js (browser) and by render-sfx / export-spec (Node).
// The SAME plan gives the picture and the sound: wave arrivals, pebble contacts, the swirl's run, the boat's run and the
// big wave's break all come from the tables below.
// World: the cove's shoreline is z = 1.5 - 0.016 x^2 (water at y = 0, sea toward -z, the moon low ahead and a little
// left). The fish school and the boat run far out in the bay round (0, 0, -45). The macro world sits at y = -400.
import { STYLE_SPEC as S } from "./_atlas/styles/bioluminescence/spec.js";
import { planWaves, planSkip, planSchool, planBoat, planPlankton, waveArrive, fingerprint } from "./_atlas/styles/bioluminescence/glow.js";

export const ID = "132-bioluminescence";
export const STYLE = "bioluminescence";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 132: times + labels verbatim)
export const BEATS = [
  { id: "calm", t: 0, dur: 3, label: "A dark, calm bay at night" },
  { id: "stir", t: 3, dur: 3, label: "Stir the water: it glows" },
  { id: "plankton", t: 6, dur: 3, label: "Tiny plankton flash blue" },
  { id: "wake", t: 9, dur: 3, label: "Every wake writes in light" },
  { id: "dark", t: 12, dur: 3, label: "Then the sea goes dark" },
];
// exactly one label at all times: at each cut the old label rolls up and out while the new one rolls in from below
// (the roll starts AT the cut, so a label never arrives before its picture).
const ROLL = S.caption.roll;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + ROLL) return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, (t - b.t) / ROLL)) };
  return { a: b.label, b: "", u: 0 };
};
export const shotAt = (t) => (t < 6 ? "shore" : t < 9 ? "micro" : t < 12 ? "school" : "shore");

// ---------------------------------------------------------------- waves (shared by the water/sand shaders and the sparkles)
export const WAVES = [
  // beat 1: a small wave runs up the sand with a first faint blue edge (arrives at the camera's part of the shore at ~0.6 s)
  { id: "small", t0: 0.5, xs: 2, sweep: 0.035, dur: 2.7, reach: 2.4, glow: 0.42, tau: 1.3, speed: 3.0, A: 0.16, breakDist: 2.6, width: 1.1, foam: 0.6,
    stampR: 1.0, sparkles: 9, crestSparkles: 4 },
  // beat 5: a long wave breaks blue along the whole shore, left to right, then the light ebbs
  { id: "long", t0: 12.5, xs: -42, sweep: 0.0115, dur: 2.9, reach: 3.6, glow: 1.0, tau: 0.85, speed: 4.6, A: 0.42, breakDist: 4.0, width: 1.6, foam: 0.9,
    stampR: 1.6, sparkles: 22, crestSparkles: 12 },
];
export const SHORE = planWaves(WAVES, S.shore, { x0: -44, x1: 44, step: 0.45, seed: 132 });

// ---------------------------------------------------------------- beat 2: a skipped pebble
export const SKIP = planSkip({
  entry: { t: 2.92, from: [6.2, 1.5, 2.6] },
  contacts: [
    { t: 3.08, x: 3.6, z: -2.4, s: 1.0 },
    { t: 3.52, x: 1.7, z: -4.6, s: 0.88 },
    { t: 3.9, x: 0.15, z: -6.2, s: 0.75 },
    { t: 4.22, x: -1.05, z: -7.4, s: 0.64 },
    { t: 4.49, x: -1.95, z: -8.3, s: 0.54 },
    { t: 4.72, x: -2.55, z: -8.9, s: 0.44 },
  ],
  seed: 21,
});

// ---------------------------------------------------------------- beat 3: plankton (macro world, local coordinates)
export const MICRO_CAM = [0, 0, 9];
export const SWIRL = { t0: 5.45, t1: 9.3, ctrl: [[-13, 2.6, -9], [-7, 1.2, -5], [-2.5, -0.4, -2.5], [2, -1.2, -0.8], [6.5, -0.5, 1.0], [12, 0.8, 2.2]] };
export const PLANKTON = planPlankton({ n: 3200, nNear: 3000, cam: MICRO_CAM, fov: 48, swirl: SWIRL, R0: 2.8, seed: 132 });

// ---------------------------------------------------------------- beat 4: the school and the boat (far out in the bay)
const PATH_A = [[-26, -40.5], [-15, -44.5], [-7, -47.6], [0, -46], [6, -49.2], [12, -51.4], [26, -50]];
const PATH_B = [[-26, -40.5], [-15, -44.5], [-7, -47.6], [0, -46], [6, -42.6], [12, -40.2], [26, -42]];
export const SCHOOL = planSchool({ paths: [PATH_A, PATH_B], n: 26, speed: 6.2, t0: 3.6, t1: 12.0, lag: [0, 5], off: 3.0, seed: 7,
  stamp: { s: 0.13, r0: 0.16, grow: 0.28, tau: 2.4 }, sparklesPer: 1 });
export const BOAT = { t0: 9.55, ...planBoat({ from: [20.5, -37.2], dir: [-0.8, -0.6], speed: 6.0, t0: 9.55, t1: 12.0, len: 4.4, beam: 1.5, seed: 8, curve: 0.05 }) };

export const PLAN_HASH = fingerprint(SHORE.stamps, SKIP.stamps, SCHOOL.stamps, PLANKTON.specks);

/** how much of the shore is glowing (drives the cyan fill light on the sand). */
export function shoreGlowAt(t) {
  let g = 0;
  for (const w of WAVES) {
    const age = t - waveArrive(w, 0);
    if (age > -0.4) g += w.glow * Math.exp(-Math.max(0, age) / w.tau) * Math.min(1, (age + 0.4) / 0.4);
  }
  for (const c of SKIP.contacts) { const a = t - c.t; if (a > 0) g += 0.5 * c.s * Math.exp(-a / 0.8); }
  return g;
}

// ---------------------------------------------------------------- camera: hard cuts between shots, still holds (bitrate)
const M0 = S.micro.origin;
const mic = (p) => [p[0] + M0[0], p[1] + M0[1], p[2] + M0[2]];
export const CAMERA = [
  // beat 1: on the beach, the moon and its glade ahead, the swash at our feet; a slow push
  { t: 0, pos: [3.3, 1.75, 7.2], target: [-1.6, -0.2, -16], fov: 50 },
  { t: 2.999, pos: [3.0, 1.62, 6.4], target: [-1.6, -0.3, -16], fov: 50, ease: "inOutSine" },
  // beat 2: standing at the water's edge, the pebble skips away across the bay
  { t: 3.0, pos: [1.9, 1.25, 2.7], target: [0.2, -0.45, -6.2], fov: 50, ease: "linear" },
  { t: 5.999, pos: [1.9, 1.25, 2.7], target: [0.2, -0.45, -6.2], fov: 50 },
  // beat 3: under the surface, macro; held still
  { t: 6.0, pos: mic(MICRO_CAM), target: mic([0, 0, -10]), fov: 48, ease: "linear" },
  { t: 8.999, pos: mic([0, 0, 8.4]), target: mic([0, 0, -10]), fov: 48, ease: "inOutSine" },
  // beat 4: from above, the school and the boat write on the dark water; held still
  { t: 9.0, pos: [0, 19.5, -37.5], target: [0, 0, -45.2], fov: 50, ease: "linear" },
  { t: 11.999, pos: [0, 19.5, -37.5], target: [0, 0, -45.2], fov: 50 },
  // beat 5: the hero wide from the dune: the whole shore; held still
  { t: 12.0, pos: [0, 4.6, 10.5], target: [0, -1.9, -9], fov: 52, ease: "linear" },
  { t: DURATION, pos: [0, 4.6, 10.5], target: [0, -1.9, -9], fov: 52 },
];

export const OBJECTS = [];

// ---------------------------------------------------------------- SCORE (every cue from the tables above)
const SND = S.sound;
const W1 = WAVES[0], W5 = WAVES[1];
const tA1 = waveArrive(W1, 0), tA5 = waveArrive(W5, 0);
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  // beat 1: the small wave: a soft hiss up the sand, a faint glassy shimmer at the blue edge
  { t: 0.0, type: "whoosh", dir: "in", dur: tA1 + 0.2, pitch: 0.5, q: 0.8, gain: 0.35, seed: 11 },
  { t: tA1, type: "rustle", dur: W1.dur, density: 0.55, pitch: 0.75, gain: 0.42, seed: 12 },
  { t: tA1 + 0.1, type: "chime", dur: 1.6, pitch: 2.0, sparkle: 0.9, notes: 4, gain: 0.22, seed: 13 },
  // beat 2: the throw, then a plop and a sparkle per contact
  { t: SKIP.contacts[0].t - 0.2, type: "whoosh", dir: "out", dur: 0.3, pitch: 1.8, gain: 0.25, seed: 14 },
  ...SKIP.contacts.flatMap((c, i) => [
    { t: c.t, type: "bubble", dur: 0.12, pitch: 0.75 + 0.1 * i, gain: 0.9 * c.s, seed: 20 + i },
    { t: c.t + 0.02, type: "chime", dur: 1.0, pitch: 1.5 + 0.12 * i, sparkle: 1.0, notes: 3, gain: 0.3 * c.s, seed: 30 + i },
  ]),
  // beat 3: muffled under water; shimmers as the swirl passes
  { t: 6.0, type: "rumble", dur: 3.0, pitch: 0.55, gain: 0.32, seed: 40 },
  ...[0.12, 0.35, 0.58, 0.8].map((f, i) => ({ t: SWIRL.t0 + f * (SWIRL.t1 - SWIRL.t0) + 0.3, type: "chime", dur: 1.3, pitch: 1.7 + 0.15 * i, sparkle: 1.0, notes: 5, gain: 0.26, seed: 41 + i })),
  // beat 4: the hull's hiss and the school's shimmer
  { t: 9.0, type: "chime", dur: 2.0, pitch: 1.2, sparkle: 0.8, notes: 6, gain: 0.3, seed: 50 },
  { t: BOAT.t0, type: "whoosh", dir: "in", dur: 1.6, pitch: 0.7, q: 1.0, gain: 0.34, seed: 51 },
  { t: BOAT.t0 + 0.2, type: "rustle", dur: 2.2, density: 0.45, pitch: 1.1, gain: 0.26, seed: 52 },
  { t: 10.6, type: "chime", dur: 1.6, pitch: 1.6, sparkle: 1.0, notes: 5, gain: 0.28, seed: 53 },
  // beat 5: the long wave rolls in, breaks blue along the shore, then the light and the sound ebb
  { t: 12.0, type: "whoosh", dir: "in", dur: tA5 - 12.0 + 0.2, pitch: 0.45, q: 0.8, gain: 0.45, seed: 60 },
  { t: tA5 - 0.35, type: "rumble", dur: 2.4, pitch: 0.8, gain: 0.45, seed: 61 },
  { t: tA5 - 0.3, type: "rustle", dur: W5.dur, density: 0.7, pitch: 0.7, gain: 0.55, seed: 62 },
  { t: tA5 - 0.2, type: "chime", dur: 2.2, pitch: 1.4, sparkle: 1.0, notes: 7, gain: 0.32, seed: 63 },
];
export const DUCK = [];
export const NOTES = {
  mechanism: "glow.js: every disturber sample is a stamp (kernel x exp(-age/tau), growing/drifting with age) plus flashing sparkles; waves are an analytic table shared by the water and sand shaders; plankton specks flash at the swirl's closest approach.",
  planHash: PLAN_HASH,
  counts: { shoreStamps: SHORE.stamps.length + SKIP.stamps.length, shoreSparkles: SHORE.sparkles.length + SKIP.sparkles.length,
    schoolStamps: SCHOOL.stamps.length + BOAT.stamps.length, schoolSparkles: SCHOOL.sparkles.length + BOAT.sparkles.length,
    specks: PLANKTON.specks.length, flashing: PLANKTON.flashes },
};
