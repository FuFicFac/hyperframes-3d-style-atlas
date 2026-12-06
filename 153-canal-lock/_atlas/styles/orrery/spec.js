// styles/orrery/spec.js — STYLE_SPEC for "Orrery". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a brass desk orrery in a daylight study. A walnut drum on a walnut desk carries two brass plates on turned
// pillars; between them the gear train (crank pinion, idler, layshaft, and one tooth-counted pair per planet) meshes in
// the open. Above the top plate, concentric tubes carry four brass arms; each arm ends in an upright rod with a painted
// planet; the Earth arm carries a moon. The sun is a warm glass lamp on the centre post. Brass reflects a procedural
// study (window softbox, warm walls, ceiling card). Geometry and tooth counts live in gears.js (ORRERY).

export const STYLE_SPEC = {
  id: "orrery",
  name: "Orrery",
  description:
    "Clockwork solar system: a brass desk orrery on a walnut desk in a daylight study. One small crank turns a gear train under the top plate — a crank pinion, an idler, a layshaft, and one tooth-counted pair per planet (58:14, 45:27, 36:36, 25:47) whose ratios set each planet's year. Brass arms on concentric tubes carry painted planets round a glowing glass sun lamp; Earth carries a geared moon. Tooth counts give exact ratios, the meshing is drawn from the same numbers, and the planets were set so they come into one line when the crank stops after one Earth year. Soft ratchet ticks per pinion tooth, a marimba note at every inner-outer lap, a chime at the alignment, a warm pad.",
  palette: {
    bg: "#b7c7d2",
    desk: "#6a3f22",
    brass: "#d9a948",
    brassDark: "#8a6326",
    steel: "#b9bcc2",
    walnut: "#5a3018",
    sun: "#ffc45a",
    mercury: "#a89b8c",
    venus: "#e8cf8e",
    earthSea: "#2f6fc0",
    earthLand: "#4f9a46",
    mars: "#c4512b",
    moon: "#d8d4cc",
    caption: "#2b170c",
    captionEdge: "#e0b259",
    captionInk: "#fff6e2",
  },
  world: {
    background: "#b7c7d2",
    sky: null,
    fog: null,
    environment: null, // style.js bakes a procedural study (spec.studio) for the brass to reflect
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#e3b34e", roughness: 0.3, metalness: 1.0, clearcoat: 0.25, clearcoatRoughness: 0.2 },
    brassGear: { type: "physical", baseColor: "#e6b955", roughness: 0.36, metalness: 1.0 },
    brassPlate: { type: "physical", baseColor: "#ffffff", roughness: 0.44, metalness: 1.0 },
    brassDark: { type: "standard", baseColor: "#9a7030", roughness: 0.45, metalness: 0.9 },
    steel: { type: "physical", baseColor: "#c7cad0", roughness: 0.22, metalness: 1.0 },
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.25 },
    walnutEdge: { type: "standard", baseColor: "#4a2814", roughness: 0.5, metalness: 0 },
    wall: { type: "standard", baseColor: "#b7c7d2", roughness: 0.95, metalness: 0 },
    leather: { type: "standard", baseColor: "#2f5a46", roughness: 0.75, metalness: 0 },
    mercury: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0.05 },
    venus: { type: "physical", baseColor: "#ecd394", roughness: 0.4, metalness: 0, clearcoat: 0.5 },
    mars: { type: "physical", baseColor: "#c9542d", roughness: 0.5, metalness: 0, clearcoat: 0.4 },
    moon: { type: "standard", baseColor: "#dcd8cf", roughness: 0.7, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff1dc", groundColor: "#7a5033", intensity: 1.25 },
    {
      id: "window", type: "directional", color: "#fff0dc", intensity: 2.4, position: [-2.4, 3.6, 1.6], target: [0, 0.3, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 1.3, near: 0.5, far: 10, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#ffe2c0", intensity: 0.6, position: [2.5, 1.6, 2.6], target: [0, 0.3, 0] },
  ],
  post: {
    bloom: { strength: 0.4, radius: 0.5, threshold: 3.0 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 34, near: 0.01, far: 30, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#fff6e2", height: 0.3 },

  // ---- the study the brass reflects (kit studio.studioEnvironment) ---------------------------------------------
  studio: {
    size: 256,
    sigma: 0.015,
    room: { w: 14, h: 8, d: 14, color: "#7c6a56" },
    panels: [
      { id: "window", kind: "softbox", size: [4.5, 3.2], pos: [-5.5, 3.2, 2.5], intensity: 3.2, color: "#fff4e4", soft: 0.22 },
      { id: "ceiling", kind: "card", size: [10, 10], pos: [0, 3.9, 0], intensity: 1.0, gradient: [[0, "#f6e8cf"], [1, "#c9ad84"]], radial: true },
      { id: "wallBack", kind: "card", size: [12, 6], pos: [0, 1.4, -6.5], intensity: 0.75, gradient: [[0, "#6b4a2e"], [0.6, "#d8c2a0"], [1, "#efe2c8"]] },
      { id: "wallRight", kind: "card", size: [12, 6], pos: [6.5, 1.4, 0], intensity: 0.6, gradient: [[0, "#5a3a22"], [1, "#e6d3b2"]] },
      { id: "desk", kind: "card", size: [12, 12], pos: [0, -3.0, 0], intensity: 0.5, gradient: [[0, "#7a4a28"], [1, "#3c2212"]], radial: true },
      { id: "lamp", kind: "softbox", size: [1.0, 1.0], pos: [3.5, 2.6, 3.5], intensity: 2.2, color: "#ffd59a", soft: 0.3 },
    ],
    sweep: { size: [4, 0.4], radius: 6, from: 0.4, to: 2.4, intensity: 0, color: "#ffffff", soft: 0.35 },
    quantum: 0.002,
  },
  envIntensity: { brass: 1.15, steel: 1.3 },

  // ---- set + finishes --------------------------------------------------------------------------------------------
  desk: { w: 4.2, d: 3.0, h: 0.05, wallZ: -1.7, mat: { w: 2.3, d: 1.9, z: 0.12, line: "#c9a24f" } },
  plate: { ringInk: "#6b4a1c", engraveWidth: 0.0025, ticks: 72 },
  dial: { paper: "#f6eedb", paperEdge: "#e9dcbf", ink: "#3a2a18", gold: "#b8862e", bandA: "#c9dbe6", bandB: "#e4eef2",
    band: [0.64, 0.73], line: 0.0022, roughness: 0.62, bottomTint: "#c39a5e" },
  sun: { core: "#fff0c0", glow: "#ffb640", emit: 5.0, shell: "#ffd27a", light: { color: "#ffd090", intensity: 0.1, distance: 2.4 } },
  chamberLight: { color: "#ffe6c0", intensity: 0.3, distance: 1.4, y: 0.26 },
  highlight: { color: "#ffb43a", emit: 0.9, dim: 0.55 },   // beat 3: the pair in focus glows; others go to their mid-tone
  trails: { width: 0.03, seconds: 2.4, level: 0.95, colors: ["#3b2c1e", "#a3500c", "#1747b8", "#b8260c"] },
  inset: { size: 380, x: 1580, y: 270, rt: 512, ring: "#e0b259", ringDark: "#5a3a18" },

  // ---- overlay caption (bottom-left, fixed plate; cap height 42 px = 3.9 % of 1080) -----------------------------
  caption: {
    x: 84, y: 812, w: 620, h: 196, cap: 42, capRatio: 0.71, lineGap: 1.22,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#2b170c", edge: "#e0b259", ink: "#fff6e2", gear: "#e0b259", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.42, root: 110, chord: [0, 7, 12, 16, 19], brightness: 700, attack: 1.2, release: 2.0 },
    tick: { gain: 0.22 },
    lap: { gain: 0.36 },
    align: { gain: 0.66 },
    move: { gain: 0.16 },
  },
  sfx: { enter: "click", exit: "whooshOut", move: "whoosh", land: "clack", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "One crank drives everything: every gear angle is the crank angle times a tooth-count ratio, meshing phase solved from the same numbers.",
    "The crank runs a smooth trapezoid (sine ramps), so the planets ease in, run, and ease to a stop together.",
    "Planet start angles are chosen so every arm reaches the same bearing when one Earth year completes.",
    "Trails on the plate show each planet's last ~2 s of travel: the inner ones are long, the outer ones short.",
  ],
};
