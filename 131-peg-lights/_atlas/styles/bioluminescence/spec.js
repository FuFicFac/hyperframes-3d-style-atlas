// styles/bioluminescence/spec.js — STYLE_SPEC for "Bioluminescence". Plain data only: JSON-serializable, no THREE,
// no window. Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a calm cove at night under a low moon. Deep-blue sky with stars, a moon glade on dark water, pale moonlit
// sand curving round the bay, dark rock headlands. Wherever the water is stirred (a wave's swash, a skipped pebble,
// a fish school, a boat hull) it lights up electric blue-green and fades: glow = sum over disturbance samples of a
// kernel x exp(-age / tau), drawn as age-faded instanced glow stamps and flashing sparkle points. A macro world under
// the surface shows the plankton themselves: thousands of drifting specks that flash once as a swirl passes.

export const STYLE_SPEC = {
  id: "bioluminescence",
  name: "Bioluminescence",
  description:
    "Light only when touched: a moonlit cove at night (deep-blue starry sky, low moon and its glade on dark water, pale sand curving round the bay, dark rock headlands) where any disturbance of the water glows electric blue-green and then fades. Glow is a sum of seeded disturbance samples, each a kernel x exp(-age/tau), drawn as instanced glow stamps (blobs, expanding rings, drifting V-wake stamps) plus flashing sparkle points; wave swash and breaking crests glow analytically in the water and sand shaders from the same wave table. A macro world under the surface: thousands of plankton specks flash once as a swirl passes. Calm pad, surf hiss, plops and glassy sparkle chimes.",
  palette: {
    bg: "#0a1638",
    skyTop: "#081233",
    skyHorizon: "#2b4a8c",
    moon: "#f4f1e0",
    water: "#06152e",
    sand: "#d8cfb6",
    wetSand: "#8f8a7c",
    rock: "#3b4258",
    glow: "#2ee8ff",
    glowCore: "#c8fdff",
    plankton: "#6f8fae",
    caption: "#061a33",
    captionInk: "#ffffff",
    accent: "#3ff0ff",
  },
  world: {
    background: "#0a1638",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",   // keeps the cyan cyan (ACES pushes bright cyan to white first)
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    sand: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0, vertexColors: true },
    rock: { type: "standard", baseColor: "#4a5268", roughness: 0.85, metalness: 0, flatShading: true },
    hull: { type: "standard", baseColor: "#7a4f30", roughness: 0.7, metalness: 0 },
    hullInside: { type: "standard", baseColor: "#a77a52", roughness: 0.8, metalness: 0 },
    gunwale: { type: "standard", baseColor: "#e2d6bc", roughness: 0.6, metalness: 0 },
    fish: { type: "standard", baseColor: "#1b3550", roughness: 0.45, metalness: 0.1 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#7d92d0", groundColor: "#2a3048", intensity: 1.1 },
    { id: "moon", type: "directional", color: "#d3ddff", intensity: 1.55, position: [25, 60, 45], target: [0, 0, 0] }, // art-directed key: high, behind the camera, so the sand reads
    { id: "glowLight", type: "hemisphere", color: "#2ee8ff", groundColor: "#0a3040", intensity: 0 },  // the bay's glow on sand (driven by t)
  ],
  post: {
    bloom: { strength: 0.85, radius: 0.55, threshold: 0.72 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 50, near: 0.1, far: 3000, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 700, color: "#ffffff", height: 0.4 },

  // ---- the cove -----------------------------------------------------------------------------------------------------
  // shoreline z = z0 - k x^2 (a cove: the land arms reach out to sea on both sides); sand height from the distance up
  // the beach d = z - shoreZ(x): y = slope d + rise d^2 (+ a little noise), continuing down under the water.
  shore: { z0: 1.5, k: 0.016, slope: 0.07, rise: 0.004, under: 0.09, noise: 0.05, seed: 132 },
  sand: { x: [-60, 60], z: [-14, 40], segX: 360, segZ: 170, dry: "#f0e2c0", wet: "#8a8270", wetBand: 2.6, damp: "#cbbd98", ripple: 0.09, seed: 13 },
  water: { size: [260, 220], center: [0, 0, -95], segs: [360, 260], deep: "#05122a", shallow: "#123c55", sky: "#2a4a8a",
    glade: "#fff6dc", gladeSharp: 260, gladeBroad: 30, ripple: 0.1 },
  sky: { radius: 1500, top: "#081233", mid: "#14275e", horizon: "#3a5aa0", stars: 1300, starSeed: 132 },
  moon: { dir: [-0.2, 0.17, -0.965], dist: 1300, radius: 34, halo: 6.0, color: "#f6f2e2" },
  rocks: { seed: 9, clusters: [[-25, -11, 9, 4.2], [26, -12, 9, 4.4], [-31, -20, 6, 5.5], [33, -21, 6, 5.8], [-12.5, 3.2, 4, 1.1], [15, 3.6, 3, 0.9]] },
  headland: { far: -260, peaks: 14, h: [18, 55], seed: 4, color: "#1a2648" },

  // ---- the glow (one colour; level multiplies HDR so bloom carries it) -----------------------------------------------
  glow: { color: "#2ee8ff", core: "#c8fdff", level: 1.6, sparkle: 2.2, swash: 1.0 },
  sparkle: { px: 1.0 },
  micro: { origin: [0, -400, 0], top: "#1d6a8a", mid: "#0a2c4c", bottom: "#020a18", speck: "#8fb0d0", speckLevel: 0.7,
    flash: 3.2, theta: 2.4, shafts: 7 },

  // ---- overlay caption (bottom-left chip inside the safe margin; cap height 50 px = 4.6 % of 1080) ---------------
  caption: {
    x: 108, y: 880, h: 124, cap: 50, capRatio: 0.71, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#061a33", edge: "#3ff0ff", ink: "#ffffff", icon: "#3ff0ff", maxW: 1200, roll: 0.3,
  },

  sound: {
    bed: { gain: 0.4, root: 98, chord: [0, 7, 12, 15, 19], brightness: 700, attack: 1.2, release: 2.0 },
  },
  sfx: { enter: "bubble", exit: "whooshOut", move: "whoosh", land: "chime", emphasis: "sparkle", ui: "click", bed: "pad" },
  motion: [
    "Disturbers follow precomputed paths (wave lines, a skipped pebble, a fish school, a boat hull) sampled 30 times a second.",
    "Each sample is a glow stamp: kernel x exp(-age/tau), growing and drifting with age (rings for splashes, V stamps for a bow).",
    "Sparkle points flash once (fast rise, exp decay) where a disturbance passes; plankton specks flash at closest approach of a swirl.",
    "Wave crests roll in, break and glow along the shore; the swash runs up the sand with a glowing front, then ebbs.",
    "Everything is a pure function of t: ages are t - t0, no trail buffers.",
  ],
};
