// styles/topo-stack/spec.js — STYLE_SPEC for "Topo Stack". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a laser-cut plywood terrain model on a bright white workbench under a low raking sun. Birch-ply sheets
// with charred laser edges (dark brown rims, three visible plies in every cut face), one translucent blue acrylic
// layer for a lake, pencil contour lines on the base sheet. Before the cut: a smooth frosted-resin hill and a glass
// level plane that leaves glowing laser-orange contour lines. contours.js plans every outline from one height field.

export const STYLE_SPEC = {
  id: "topo-stack",
  name: "Topo Stack",
  description:
    "A hill, sliced flat: a smooth frosted hill turns on a white workbench; a glass level plane rises through it and leaves a glowing contour line at every height; the hill flattens to a map; a laser dot burns one outline out of a birch-ply blank and the piece lifts out smoking; then the sheets drop one on another, fast, and the flat map becomes a stepped mountain with a blue acrylic lake. Raking light makes every step cast a shadow. Ticks per contour, a laser buzz and crackle, a wooden clack per sheet, a warm pad.",
  palette: {
    bg: "#eef0f2",
    bench: "#f4f3ef",
    benchEdge: "#c9c6bf",
    ply: "#f0dfbd",
    plyLight: "#f8ecd2",
    plyDark: "#cfaa74",
    char: "#2b170c",
    plies: ["#3a2314", "#6a4628", "#3a2314"],
    pencil: "#3b3029",
    laser: "#ff5a1e",
    laserHot: "#fff0c8",
    hill: "#cfe7ee",
    plane: "#7fd3ff",
    acrylic: "#2f8fe0",
    smoke: "#8f8984",
    caption: "#24160f",
    captionEdge: "#ff6a2a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#eef0f2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.32,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bench: { type: "standard", baseColor: "#f4f3ef", roughness: 0.82, metalness: 0 },
    benchEdge: { type: "standard", baseColor: "#c9c6bf", roughness: 0.7, metalness: 0 },
    hill: { type: "physical", baseColor: "#cfe7ee", roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.15, opacity: 0.8 },
    acrylic: { type: "physical", baseColor: "#2f8fe0", roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, opacity: 0.86 },
    metal: { type: "standard", baseColor: "#b9bec4", roughness: 0.35, metalness: 0.85 },
    head: { type: "standard", baseColor: "#4a5059", roughness: 0.4, metalness: 0.35 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f4f7ff", groundColor: "#d9cfbf", intensity: 0.6 },
    {
      id: "sun", type: "directional", color: "#fff1dc", intensity: 4.8, position: [3.7, 1.75, 2.3], target: [0.1, 0.2, 0.1],
      shadow: { softness: 3, mapSize: 4096, extent: 2.3, near: 0.5, far: 12, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#dfe8ff", intensity: 0.45, position: [-3.0, 3.2, 1.5], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.6, radius: 0.35, threshold: 2.6 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 32, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the model ----------------------------------------------------------------------------------------------
  sheet: {
    charRim: 0.85,             // how dark the burnt rim on each sheet's top gets (0..1)
    plyBands: [0.34, 0.33, 0.33],
    woodPx: 768,               // the ply-face texture spans the model once (mirrored per sheet offset)
    woodShift: 0.37,           // texture offset per sheet (grain differs sheet to sheet)
    grain: 0.38, figure: 0.22, // long grain streaks / soft growth bands
  },
  lines: { glow: { width: 5, color: "#ff4a12" }, map: { width: 3.0, color: "#3b3029" }, cut: { width: 5.5, color: "#1e0f07" } },
  laser: { dot: 0.11, beam: 0.009, headY: 0.42, glow: 6 },
  smoke: { size: 0.24, alpha: 0.4 },
  plane: { opacity: 0.16, edge: 2.2 },

  // ---- overlay caption (bottom-left, fixed plate; cap height 44 px = 4.1 % of 1080) ------------------------------
  caption: {
    x: 96, y: 912, w: 1000, h: 104, cap: 44, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#24160f", edge: "#ff6a2a", ink: "#ffffff", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.34, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    tick: { gain: 0.32 },
    clack: { gain: 0.62 },
    burn: { gain: 0.16 },
  },
  sfx: { enter: "clack", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "A smooth frosted hill turns slowly to rest on the bench.",
    "A glass level plane rises through it at constant speed; each contour line appears the moment the plane passes its height.",
    "The hill flattens onto the bench and the glowing lines become a pencil map.",
    "A laser dot traces one outline at constant speed, leaving a char line and smoke; the piece lifts out smoking.",
    "The sheets drop in order, one every 0.19 s, with a small rebound; the blue acrylic lake drops just after its sheet.",
  ],
};
