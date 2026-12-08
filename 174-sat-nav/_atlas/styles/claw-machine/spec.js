// styles/claw-machine/spec.js — STYLE_SPEC for "Claw Machine". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: the inside of a bright candy-coloured arcade prize cabinet, seen through its front glass. A hot-pink frame
// studded with chasing marquee bulbs, lilac-and-white striped back wall, mint side walls with polka dots, a deep pile of
// pastel two-tone capsules and soft shapes (balls, rounded cubes, puffy stars; no characters), a chrome gantry under a
// glowing ceiling, a big chrome three-prong claw on a cable, and a clear acrylic chute in the front-left corner.
// grab.js plans everything: traverse X, traverse Z, drop, close, lift, slip + swing (closed-form damped pendulum),
// carry, release, fall, pop.

export const STYLE_SPEC = {
  id: "claw-machine",
  name: "Claw Machine",
  description:
    "So close: the inside of a bright candy-coloured arcade claw cabinet seen through its front glass — hot-pink frame with chasing marquee bulbs, lilac-striped back wall, mint polka-dot side walls, a deep pile of pastel two-tone capsules, balls, rounded cubes and puffy stars, a chrome gantry under a glowing ceiling and a big chrome three-prong claw. A planned grab: the gantry lines up left to right (the claw's shadow crosses the pile), then front to back (a top-down inset shows the cross-hair), the claw drops, closes round a gold capsule and lifts; the capsule slips to one prong and swings on a closed-form damped pendulum but stays on, rides to the chute, drops and pops open in a burst of stars. Servo whirs, prong clacks, creaks at every swing, a thud, a pop and a win jingle.",
  palette: {
    bg: "#ff8fc0",
    frame: "#ff4f9a",
    frameDark: "#d92f7a",
    wallA: "#cdb4ff",
    wallB: "#f6efff",
    side: "#9ff0d0",
    sideDot: "#e9fff6",
    ceiling: "#fffaf0",
    chrome: "#dfe6ee",
    gold: "#ffbf2e",
    cream: "#fff6e6",
    bulb: "#fff2a8",
    caption: "#c41f6c",
    captionEdge: "#ffe45c",
    captionInk: "#ffffff",
    prizes: ["#ff9ec7", "#8fdcff", "#a8f0c0", "#ffe07a", "#cfb0ff", "#ffb08a", "#ff7fae", "#7fe8e0"],
  },
  world: {
    background: "#ff8fc0",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.42,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    frame: { type: "physical", baseColor: "#ff4f9a", roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 },
    frameDark: { type: "standard", baseColor: "#d92f7a", roughness: 0.45, metalness: 0 },
    chrome: { type: "standard", baseColor: "#b9c3d0", roughness: 0.24, metalness: 1.0 },
    chromeDark: { type: "standard", baseColor: "#7d8796", roughness: 0.3, metalness: 1.0 },
    hubCap: { type: "physical", baseColor: "#ff4f9a", roughness: 0.25, metalness: 0, clearcoat: 1.0, clearcoatRoughness: 0.1 },
    cable: { type: "standard", baseColor: "#5d6470", roughness: 0.4, metalness: 0.8 },
    ceiling: { type: "standard", baseColor: "#fffaf0", roughness: 0.6, metalness: 0, emission: { color: "#fff6e0", strength: 1.1 } },
    bin: { type: "standard", baseColor: "#ffe07a", roughness: 0.5, metalness: 0 },
    gold: { type: "standard", baseColor: "#ffc23a", roughness: 0.2, metalness: 0.95 },
    cream: { type: "physical", baseColor: "#fff6e6", roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15 },
    prizeStar: { type: "standard", baseColor: "#ffd23a", roughness: 0.35, metalness: 0.2, emission: { color: "#ffcf3a", strength: 0.9 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#ffb3d1", intensity: 0.8 },
    {
      id: "key", type: "directional", color: "#fffaf0", intensity: 2.0, position: [0.25, 3.2, 1.25], target: [0.05, 0.2, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 1.25, near: 0.5, far: 6, bias: -0.0004, normalBias: 0.012 },
    },
    { id: "fill", type: "directional", color: "#ffe6f2", intensity: 0.4, position: [-2, 1.2, 3], target: [0, 0.4, 0] },
  ],
  post: {
    bloom: { strength: 0.4, radius: 0.35, threshold: 2.8 },
    vignette: { darkness: 0.12, offset: 1.3 },
  },
  camera: { fov: 34, near: 0.05, far: 30, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.1 },

  // ---- the cabinet (interior x -1..1, z -0.5..0.5, y 0..1.25; front glass at z = 0.52) ----------------------------
  cabinet: {
    stripes: 14, stripeA: "#b596ff", stripeB: "#efe4ff",
    side: "#6fdcb8", sideDot: "#dafff0", dots: 7,
    deck: "#ff9cc6",
    frameW: 0.12, frameD: 0.08, headerH: 0.26, footH: 0.34,
    bulbR: 0.024, bulbStep: 0.095, bulbs: ["#fff2a8", "#ffffff", "#ffd0f0"], bulbLow: 0.4, bulbHigh: 4.0, chase: 2.2,
    glass: { alpha: 0.07, streaks: 3 },
    acrylic: { color: "#dff6ff", alpha: 0.16, edge: "#ffffff" },
  },
  // ---- the claw's planned soft shadow on the pile (in-shader disc; fades near the pile and over the chute) --- -------------
  clawShadow: { w: 0.42, color: "#6a3c8a", opacity: 0.72, offset: [0.03, -0.2], fadeY0: 0.66, fadeY1: 0.86 },
  // ---- pile instancing (sizes are in grab.js PRIZE; here only the look) -------------------------------------------
  pile: { white: "#fffaf2", roughness: 0.35, clearcoat: 0.6 },
  burst: { colors: ["#ffd23a", "#ff6fb0", "#6fe0ff", "#9cff9c", "#ffffff"], emissive: 0.9 },

  // ---- overlay caption (bottom-right plate inside the safe area; cap height 46 px = 4.3 % of 1080) ---------------
  caption: {
    x: 812, y: 896, w: 1000, h: 118, cap: 46, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#c41f6c", edge: "#ffe45c", ink: "#ffffff", bulbs: "#ffe45c", roll: 0.32,
  },
  // ---- overlay inset (beat 2): top-down map with a cross-hair, top-right ------------------------------------------
  inset: { x: 1452, y: 132, w: 380, h: 250, plate: "#ffffff", edge: "#ff4f9a", deck: "#ffe8f3", chute: "#fff3b0",
    cross: "#e0156e", gold: "#ffb400" },

  sound: {
    bed: { gain: 0.34, root: 196, chord: [0, 4, 7, 12, 16], brightness: 1600, attack: 0.6, release: 1.5 },
    servo: { gain: 0.26 },
    clack: { gain: 0.5 },
    creak: { gain: 0.3 },
    win: { gain: 0.55 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "servo", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The carriage traverses X, then the bridge traverses Z, each on a smootherstep; the claw lags on its cable by the move's acceleration and settles with a damped sway.",
    "Drop and lift are eased cable lengths; the prongs open before the drop and close round the gold capsule.",
    "During the lift the prongs relax and the capsule slips to one prong tip, then swings as a closed-form damped pendulum (no stepping).",
    "Carry to the chute, prongs open, the capsule falls on a fixed planned fall, bounces once and pops open; stars fly on closed-form ballistic arcs.",
  ],
};
