// styles/marquetry/spec.js — STYLE_SPEC for "Marquetry". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a pale birch craftsman's bench in soft daylight. Veneer leaves in five tones (holly-pale, honey, padauk red,
// walnut brown, ebony) carry a procedural grain drawn in the material's own fragment shader (grain angle, ring
// frequency, warp, streaks, pores, an optional ripple figure), so a piece keeps its grain wherever it moves. Raw wood is
// shown dry: chalky, flat and matt. Oil is a sweep line in the same shader: behind it the wood darkens, deepens in
// saturation and gains a clear gloss; a narrow wet band rides just behind the front.

export const STYLE_SPEC = {
  id: "marquetry",
  name: "Marquetry",
  description:
    "Painting with wood: thin veneer leaves in five tones fan out on a pale daylight bench; a fret saw follows a pencil line and lifts a hill-shaped piece out of its leaf; grain direction is the brushstroke (the same pale wood reads as sky or as water); the pieces drop into a walnut-bordered panel one by one and the landscape appears, dry and dull, until a cloth pad wipes one coat of oil across it and the wood turns deep, rich and glossy behind the line.",
  palette: {
    bg: "#e3d6bf",
    bench: "#e2cfae",
    paper: "#efe6d2",
    pencil: "#5f5a55",
    kerf: "#2b1a10",
    steel: "#b9bec4",
    cloth: "#f3ecdd",
    clothOil: "#c98a3a",
    plate: "#24170f",
    plateEdge: "#e0a24e",
    plateInk: "#fbf1dc",
    stringing: "#f1e2c0",
  },
  world: {
    background: "#e3d6bf",
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    steel: { type: "standard", baseColor: "#b9bec4", roughness: 0.32, metalness: 0.9 },
    steelDark: { type: "standard", baseColor: "#4a4d52", roughness: 0.45, metalness: 0.7 },
    handle: { type: "standard", baseColor: "#9b5a2c", roughness: 0.45, metalness: 0 },
    brass: { type: "standard", baseColor: "#d6a94a", roughness: 0.3, metalness: 0.95 },
    paper: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
    ply: { type: "standard", baseColor: "#cdb28a", roughness: 0.85, metalness: 0 },
    cloth: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0 },
    bench: { type: "standard", baseColor: "#ffffff", roughness: 0.78, metalness: 0 },
    mat: { type: "standard", baseColor: "#33463f", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6e6", groundColor: "#b08a62", intensity: 1.55 },
    {
      id: "key", type: "directional", color: "#fff0d8", intensity: 2.5, position: [-3.8, 5.2, 1.7], target: [-1.6, 0, -0.9],
      shadow: { softness: 4, mapSize: 4096, extent: 3.9, near: 0.5, far: 14, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#e6eeff", intensity: 0.45, position: [3, 2.5, 3], target: [0, 0, -1.0] },
    // the window behind the panel: its mirror direction meets the hero camera, so oiled (glossy) wood shows a sheen
    { id: "window", type: "directional", color: "#fff4e2", intensity: 0.3, position: [0.2, 2.8, -1.05], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // locked holds (bitrate)
  text: { font: "sans", weight: 800, color: "#fbf1dc", height: 0.3 },

  // ---- veneer species: linear-ish tone ramp dark / mid / light (sRGB hex), grain look --------------------------------
  species: {
    pale: { dark: "#cbb084", mid: "#e8d5ad", light: "#f8eed6", freq: 26, warp: 0.07, contrast: 0.85 },
    honey: { dark: "#b77a36", mid: "#d9a25a", light: "#ecc27f", freq: 30, warp: 0.06, contrast: 0.85 },
    red: { dark: "#6c2414", mid: "#9e3d24", light: "#c05a38", freq: 34, warp: 0.05, contrast: 0.8 },
    brown: { dark: "#3f2716", mid: "#68432a", light: "#8c6040", freq: 30, warp: 0.07, contrast: 0.85 },
    black: { dark: "#120c09", mid: "#231812", light: "#3a2b22", freq: 40, warp: 0.04, contrast: 0.7 },
  },
  wood: {
    dry: { grey: 0.42, lift: 0.03, scale: 1.02, rough: 0.86 },   // raw veneer: chalky, flat, matt
    oil: { gamma: 1.12, sat: 1.22, tint: [1.03, 0.97, 0.88], scale: 0.92, rough: 0.3, coat: 0.9 },
    wet: { width: 0.07, rough: 0.07, front: 0.012 },              // the wet band behind the oil front
    figure: { freq: 70, amount: 0.009 },                           // rippled grain lines (water): rad/m along the grain, amplitude m
    pores: { freq: 210, amount: 0.1 },
  },

  // ---- the set -------------------------------------------------------------------------------------------------------
  bench: { w: 12, d: 9, z: -1.4, boards: 6, repeat: [2.2, 2.2], tones: ["#d2c2a6", "#e3d6bf", "#efe6d4", "#b9a88c"] },
  mat: { h: 0.006 },
  fan: { len: 1.36, width: 0.3, pivot: 0.1, lift: 0.0018 },
  cutSheet: { w: 1.2, h: 0.5 },
  swatch: { size: 0.6, gap: 0.07 },
  saw: { blade: 0.0038, bladeLen: 0.15, arm: [0.42, 0.09, -0.16], frameR: 0.009, kerf: 0.0055, pencil: 0.0032, dust: 70 },
  pad: { w: 0.14, h: 0.034, d: 0.19, r: 0.016 },

  // ---- overlay caption (bottom-right, fixed plate; cap height 34 px = 3.1 % of 1080) ------------------------------
  caption: {
    x: 1000, y: 920, w: 830, h: 98, cap: 34, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#24170f", edge: "#e0a24e", ink: "#fbf1dc", inlay: ["#f1e2c0", "#d9a25a", "#b2482b", "#68432a"], roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16, 19], brightness: 800, attack: 1.2, release: 2.0 },
    slide: { gain: 0.5 },
    stroke: { gain: 0.3 },
    land: { gain: 0.55 },
    wipe: { gain: 0.5 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "marimba", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Veneer leaves fan out about a brass rivet with a staggered outBack swing.",
    "A fret saw strokes up and down (sine) while its blade travels the pencil outline at an eased arc-length rate; the kerf darkens behind it and the piece lifts out of its leaf.",
    "Grain is a material parameter: turning it turns the figure in place, so one pale wood reads as sky (level) or water (flowing ripple).",
    "Pieces fly in from beyond the panel on an outCubic arc, fall in with inQuad, tilt flat and settle with a tiny damped tap.",
    "Oil is a sweep line in the wood shader: behind it colour deepens and gloss appears; a wet band rides just behind the cloth pad.",
  ],
};
