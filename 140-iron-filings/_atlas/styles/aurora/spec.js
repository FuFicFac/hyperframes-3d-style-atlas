// styles/aurora/spec.js — STYLE_SPEC for "Aurora". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (the sky is
// art-scaled: curtains hang 90–420 m up, a few hundred metres away, so their perspective reads like the real thing).
//
// The look: a snowy tundra at night, deep blue sky, a small red cabin with a lit window on the shore of a frozen lake
// that mirrors the sky, dark spruces and a far ridge. Curtains of green light with violet-red tops ripple across the sky
// (ribbon meshes along seeded curves, folds travelling as a sum of sines, a vertical-ray shader, colour by height),
// reflected in the black ice. A diagram half explains it: a big glowing sun throws a particle stream at a small Earth;
// dipole field lines light up and steer the stream down to a glowing ring round each pole.

export const STYLE_SPEC = {
  id: "aurora",
  name: "Aurora",
  description:
    "Sky on fire, quietly: a moonlit snowy tundra with a red cabin, spruces and a frozen lake under a deep blue sky. Curtains of green light with violet-red tops ignite and ripple overhead (ribbon meshes along seeded curves, travelling folds, a vertical-ray shader, colour by height) and the black ice mirrors them; looking straight up, the rays converge into a corona. A diagram half: a big glowing sun throws a particle stream at a small Earth; dipole field lines light up and steer the particles down to glowing rings round the poles. Soft cold pad, whooshes, a riser and shimmering chimes.",
  palette: {
    bg: "#0d1a46",
    skyZenith: "#0a1440",
    skyHorizon: "#3d62b8",
    snow: "#eef3ff",
    ice: "#0b1a3a",
    cabin: "#9c3326",
    window: "#ffb347",
    spruce: "#16302c",
    ridge: "#2a3a66",
    green: "#3dff98",
    red: "#ff3d7a",
    violet: "#9a5cff",
    sun: "#ffb02e",
    sunCore: "#fff1b8",
    particle: "#ffe08a",
    field: "#7fe6ff",
    ocean: "#1f6fd1",
    land: "#3fae5b",
    caption: "#0c1a3f",
    captionInk: "#ffffff",
    accent: "#57ffa8",
  },
  world: {
    background: "#0d1a46",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",   // keeps the aurora green green (ACES turns bright green white first)
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    snow: { type: "standard", baseColor: "#eef3ff", roughness: 0.92, metalness: 0 },
    cabin: { type: "standard", baseColor: "#9c3326", roughness: 0.8, metalness: 0 },
    cabinTrim: { type: "standard", baseColor: "#e8e2d6", roughness: 0.7, metalness: 0 },
    roofSnow: { type: "standard", baseColor: "#f4f7ff", roughness: 0.9, metalness: 0 },
    window: { type: "standard", baseColor: "#ffb347", roughness: 0.6, metalness: 0, emission: { color: "#ffa640", strength: 1.5 } },
    spruce: { type: "standard", baseColor: "#1d3a33", roughness: 0.9, metalness: 0, flatShading: true },
    ridge: { type: "standard", baseColor: "#5a6c9e", roughness: 0.95, metalness: 0, flatShading: true },
    stone: { type: "standard", baseColor: "#4b5370", roughness: 0.85, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#6d88d8", groundColor: "#1c2a55", intensity: 1.15 },
    { id: "moon", type: "directional", color: "#c4d2ff", intensity: 1.9, position: [80, 120, 140], target: [0, 0, -40] },
    { id: "glow", type: "hemisphere", color: "#3dff98", groundColor: "#0a3a2a", intensity: 0 },   // the aurora light (driven by t)
    { id: "sunlight", type: "directional", color: "#fff1d6", intensity: 0, position: [-200, 30, 40], target: [0, 0, 0] }, // diagram only
    { id: "fill", type: "hemisphere", color: "#a8c4ff", groundColor: "#3a2f66", intensity: 0 },                          // diagram only
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.5, threshold: 0.85 },
    vignette: { darkness: 0.22, offset: 1.15 },
  },
  camera: { fov: 60, near: 0.5, far: 6000, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 700, color: "#ffffff", height: 0.4 },

  // ---- the tundra -----------------------------------------------------------------------------------------------
  sky: { radius: 3000, zenith: "#0a1440", mid: "#1c3478", horizon: "#4a70c4", glow: "#2ee68a", glowAt: [0, -0.18, -1],
    stars: 1400, starSeed: 128, glowLevel: 0.16 },
  terrain: { w: 900, d: 900, segs: 300, center: [0, 0, -300], drift: 1.6, far: 9, seed: 7 },
  lake: { c: [16, 0, -10], rx: 34, rz: 28, rim: 0.08, ice: "#0b1a3a", iceAlpha: 0.42, rimColor: "#c3cbee", rimGlow: "#a6eccf", cracks: "#5a7cc0" },
  cabin: { pos: [-19, 0, 2], yaw: 0.5, w: 6.4, d: 5, h: 3.2, roof: 2.2 },
  spruces: { n: 70, seed: 21, h: [5, 13] },
  ridge: { z: -760, w: 2400, peaks: 16, h: [60, 170], seed: 5 },
  smoke: { puffs: 10, rise: 1.6, life: 6 },

  // ---- curtains: colour by height (green low, red high), rays, travelling folds -----------------------------------
  curtain: {
    green: "#3dff98", red: "#ff2050", violet: "#8a4cff",
    level: 0.85,            // HDR multiplier at full ignition
    raysFreq: [0.21, 0.53, 1.37],
    raysSpeed: [0.8, -1.3, 0.5],
    edge: 14,               // sharpness of the bright lower border
    segU: 360, segV: 28,
  },

  // ---- diagram ----------------------------------------------------------------------------------------------------
  diagram: {
    earthR: 10, sunC: [-175, 6, -20], sunR: 62, bgRadius: 1200, bgTop: "#25307a", bgBottom: "#3a2a7c",
    L: [1.9, 2.7, 3.6], fieldAzimuths: 8, fieldPhase: 0.3927, fieldColor: "#8ff0ff", fieldWidth: 3.2,
    particle: "#ffe08a", particleGreen: "#7dffb4", ringColor: "#5dffa6",
  },

  // ---- overlay caption (bottom-left chip inside the safe margin; cap height 50 px = 4.6 % of 1080) ---------------
  caption: {
    x: 108, y: 880, h: 124, cap: 50, capRatio: 0.71, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#0c1a3f", edge: "#57ffa8", ink: "#ffffff", icon: "#57ffa8", maxW: 1200, roll: 0.3,
  },

  sound: {
    bed: { gain: 0.42, root: 110, chord: [0, 7, 12, 16, 19], brightness: 650, attack: 1.4, release: 2.0 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "chime", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Curtains are ribbons along seeded sky curves; folds travel along them as a sum of sines in the vertex shader (pure f(t)).",
    "A vertical-ray pattern drifts along each curtain; colour by height: green lower border, violet-red tops.",
    "Ignition sweeps along each curtain; the snow and the ice pick up the green; the ice mirrors every curtain.",
    "Diagram: each particle follows a precomputed path (sun -> stream -> swirl round Earth -> a dipole field line -> pole).",
    "Looking straight up, vertical rays converge in perspective: the corona.",
  ],
};
