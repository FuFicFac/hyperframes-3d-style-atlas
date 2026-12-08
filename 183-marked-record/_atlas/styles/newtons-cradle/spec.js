// styles/newtons-cradle/spec.js — STYLE_SPEC for "Newton's Cradle". Plain data only: JSON-serializable, no THREE, no
// window. Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: five mirror-steel balls on fine dark twin threads (a V from two brass rails) in a walnut-and-brass frame,
// standing on a pale oak desk by a sunny window. The steel carries the look: it reflects a bright procedural room
// (window panes with mullions, warm walls, a dark bookcase for contrast, the desk below) baked once into a PMREM.
// Geometry and timing live in swing.js (CRADLE + the plan); colours, light and shading live here.

export const STYLE_SPEC = {
  id: "newtons-cradle",
  name: "Newton's Cradle",
  description:
    "In one side, out the other: five mirror-steel balls hang on fine twin threads from a walnut-and-brass frame on a pale oak desk by a sunny window. A thin red pull thread winds one ball back onto a brass spool and lets it go; it clicks into the row and the far ball flies out, exchange after exchange, from an exact small-angle closed form with a per-impact damping table. A slow-motion macro shows the push as a cyan pulse running through three balls that do not move at all; two balls in send two out; the hero wide settles into a steady click-click with shrinking swings and sun glints in the steel.",
  palette: {
    bg: "#efe4d2",
    wall: "#efe4d2",
    sun: "#fff4dc",
    oakLight: "#f1dfc4",
    oakMid: "#dbbd98",
    oakDark: "#c29f78",
    walnut: "#74452b",
    walnutDark: "#42251a",
    brass: "#d9a845",
    steel: "#e9ecf0",
    thread: "#231d1a",
    pull: "#d2301f",
    pulse: "#5fe3ff",
    caption: "#2c1a12",
    captionEdge: "#e0b04f",
    captionInk: "#ffffff",
  },
  world: {
    background: "#efe4d2",
    sky: null,
    fog: null,
    environment: null,        // style.js bakes its own room PMREM (see `env`)
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    steel: { type: "physical", baseColor: "#eef0f3", roughness: 0.055, metalness: 1, clearcoat: 0.4, clearcoatRoughness: 0.08 },
    brass: { type: "physical", baseColor: "#dcae52", roughness: 0.26, metalness: 1, clearcoat: 0.25, clearcoatRoughness: 0.2 },
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.3 },
    oak: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
    thread: { type: "standard", baseColor: "#231d1a", roughness: 0.7, metalness: 0 },
    pull: { type: "standard", baseColor: "#d2301f", roughness: 0.55, metalness: 0, emission: { color: "#d2301f", strength: 0.25 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6ea", groundColor: "#b08560", intensity: 1.15 },
    {
      id: "sun", type: "directional", color: "#ffe9c8", intensity: 2.6, position: [-2.4, 3.0, 2.0], target: [0, 0.25, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 1.0, near: 0.5, far: 9, bias: -0.0004, normalBias: 0.012 },
    },
    { id: "fill", type: "directional", color: "#dfe8ff", intensity: 0.6, position: [2.5, 1.4, 2.6], target: [0, 0.3, 0] },
  ],
  post: {
    bloom: { strength: 0.42, radius: 0.28, threshold: 2.2 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.03, far: 30, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.05 },

  // ---- the room baked into the environment map (what the steel reflects) ---------------------------------------
  env: {
    intensity: 1.0,
    sigma: 0.015,
    room: { w: 10, h: 5, d: 10, floorY: -0.9 },
    wall: { color: "#e9dfcf", level: 0.95 },
    ceiling: { color: "#f6f1e8", level: 1.15 },
    floor: { color: "#c99a66", level: 0.75 },
    window: { color: "#fff7ea", level: 7.5, w: 3.2, h: 2.6, y: 1.0, panes: [2, 2], mullion: 0.12, frame: "#5a4636" },
    back: { color: "#e3efff", level: 2.6, w: 6.0, h: 1.4, y: 1.2 },   // strip window behind the camera
    shelf: { color: "#3a281d", level: 0.45, w: 3.4, h: 2.4, y: 0.6 },  // dark bookcase on the right wall (contrast)
    books: ["#7a2f24", "#2e4a63", "#c79a3a", "#40613c", "#8a5a3c"],
    cabinet: { color: "#4b3222", level: 0.5, w: 6, h: 0.9, y: -0.45 }, // dark low cabinet on the far wall
    sun: { color: "#fff1d6", level: 40, r: 0.22, pos: [-4.97, 1.9, 1.4] },   // the sun itself, through the window: glints
    plant: { color: "#5f8f4c", level: 0.7, r: 0.7, pos: [2.6, 0.5, -4.9] },
  },

  // ---- the set ---------------------------------------------------------------------------------------------------
  room: {
    desk: { w: 7, d: 4.4, repeat: [2.2, 1.6] },
    wallZ: -1.5, wallW: 9, wallH: 4,
    sun: { panes: [[-1.75, 0.55, 0.95, 1.25], [-0.62, 0.55, 0.95, 1.25]], soft: 0.06, level: 1.0, mullion: 0.07, skew: 0.18 },
  },
  frame: {
    walnutEnv: 0.35,
    base: { w: 1.36, d: 0.62, h: 0.06, radius: 0.018 },
    post: { r: 0.011 }, rail: { r: 0.0085 }, finial: 0.019,
    thread: { r: 0.0013 }, pull: { r: 0.0012 },
  },
  ball: { segments: 64 },
  pulse: { color: "#5fe3ff", level: 9.0, width: 0.016, halo: 0.22, haloSize: 0.075 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 912, w: 920, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#2c1a12", edge: "#e0b04f", ink: "#ffffff", dot: "#e9ecf0", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    click: { gain: 0.75 },
    slow: { gain: 0.8 },
    note: { gain: 0.34 },
  },
  sfx: { enter: "whir", exit: "tick", move: "whoosh", land: "clack", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "Each ball is a small-angle pendulum in closed form; one virtual pendulum per phase drives the n balls on each side.",
    "At every impact (an integer-indexed closed-form time) the moving group stops dead and the far group leaves; a damping table trims each half swing.",
    "Slow motion is a monotone time warp; during the slow impact a cyan pulse crosses the three still balls before the far ball leaves.",
    "A red pull thread winds a ball back onto a brass spool and whips back when it lets go.",
  ],
};
