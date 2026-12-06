// styles/canal-lock/spec.js — STYLE_SPEC for "Canal Lock". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a sunny miniature canal climbing a green hillside, tilt-shift soft at top and bottom. A brick lock chamber
// with pale stone coping, black timber mitre gates with white-tipped balance beams, a red narrowboat with a black hull
// and cream lining. Teal-green canal water with sun glints, white churn at the sluice jets. Geometry: levels.js LOCK.

export const STYLE_SPEC = {
  id: "canal-lock",
  name: "Canal Lock",
  description:
    "A staircase for boats: a sunny tilt-shift miniature canal lock in a green hillside. Brick chamber with stone coping, black-and-white timber mitre gates on balance beams, a red narrowboat. A step plan (levels.js) drives the boat, each gate pair, the paddles and the chamber level, which fills by Torricelli's law (rate ∝ √head); paddle jets arc and then boil; mitre leaks run downhill. Gate creaks, a thud as the mitres meet, paddle ratchet, a rushing fill, a rising note per brick course drowned.",
  palette: {
    sky: "#9fd3f2", skyTop: "#5fa9e6", horizon: "#e8f3f2",
    grass: "#6fb04a", grassLight: "#9ccc5a", grassDark: "#3f8a3a", towpath: "#d9c49a",
    brick: "#b5552f", brickDark: "#8e3d22", brickLight: "#cf7146", mortar: "#d8cbb4",
    coping: "#e6dfcf", copingEdge: "#ffffff",
    timber: "#1f1d1b", white: "#f6f3ea", beamTip: "#151515",
    water: "#3f9c8f", waterDeep: "#1f5f63", foam: "#f4fbfb",
    boatRed: "#c8242b", boatHull: "#1b1c1e", boatCream: "#f1dfa6", boatRoof: "#2f5f4a", brass: "#d5a43c",
    tree: "#4c9a3c", treeDark: "#2f7334", trunk: "#6b4a2e",
    cottage: "#c9b49a", roof: "#5b5f6b",
    caption: "#183a2a", captionEdge: "#f1c84b", captionInk: "#fffaf0", captionRed: "#c8242b",
  },
  world: {
    background: "#9fd3f2",
    sky: { top: "#5fa9e6", horizon: "#e6f2f0", horizonAt: 0.42, bottom: "#cfe6d8" },
    fog: { color: "#d6ebef", near: 26, far: 70 },
    environment: null,          // style.js builds its own sky PMREM (blue sky, green ground) for the water and paint
    environmentIntensity: 0.9,
    toneMapping: "neutral",
    exposure: 1.02,
    shadowType: "auto",
  },
  materials: {
    coping: { type: "standard", baseColor: "#e6dfcf", roughness: 0.8, metalness: 0 },
    timber: { type: "standard", baseColor: "#1f1d1b", roughness: 0.62, metalness: 0 },
    white: { type: "standard", baseColor: "#f6f3ea", roughness: 0.5, metalness: 0 },
    beamTip: { type: "standard", baseColor: "#151515", roughness: 0.55, metalness: 0 },
    iron: { type: "standard", baseColor: "#262626", roughness: 0.45, metalness: 0.5 },
    hull: { type: "physical", baseColor: "#1b1c1e", roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25 },
    boatRed: { type: "physical", baseColor: "#c8242b", roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 },
    boatCream: { type: "physical", baseColor: "#f1dfa6", roughness: 0.4, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25 },
    boatRoof: { type: "standard", baseColor: "#2f5f4a", roughness: 0.55, metalness: 0 },
    brass: { type: "physical", baseColor: "#d5a43c", roughness: 0.25, metalness: 0.9 },
    glass: { type: "physical", baseColor: "#1c2a33", roughness: 0.08, metalness: 0, clearcoat: 1 },
    terrain: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0, vertexColors: true },
    tree: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0, vertexColors: true, flatShading: true },
    trunk: { type: "standard", baseColor: "#6b4a2e", roughness: 0.9, metalness: 0 },
    cottage: { type: "standard", baseColor: "#e9dcc6", roughness: 0.85, metalness: 0 },
    roof: { type: "standard", baseColor: "#5b5f6b", roughness: 0.7, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#dcefff", groundColor: "#6f8f4a", intensity: 1.25 },
    {
      id: "sun", type: "directional", color: "#fff1d6", intensity: 3.1, position: [-9, 15, 11], target: [0, 0.5, 0],
      shadow: { softness: 2.2, mapSize: 4096, extent: 15, near: 1, far: 60, bias: -0.0004, normalBias: 0.03 },
    },
    { id: "bounce", type: "directional", color: "#cfe3ff", intensity: 0.45, position: [8, 4, -6], target: [0, 0.5, 0] },
  ],
  post: {
    bloom: { strength: 0.35, radius: 0.35, threshold: 2.4 },
    tiltShift: { focus: 0.5, range: 0.3, blur: 3.2 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 32, near: 0.08, far: 140, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#fffaf0", height: 0.3 },

  // ---- the set ---------------------------------------------------------------------------------------------------
  bricks: { len: 0.3, px: 64, mortar: 0.012, jitter: 0.1, bump: 0.035, seed: 153 },   // course height = LOCK.course
  water: {
    color: "#3f9c8f", deep: "#1f5f63", roughness: 0.12, envLevel: 0.8,
    ripple: { amp: 0.006, scale: 1.0, speed: 0.6 }, churn: { amp: 0.035, radius: 0.55 }, foam: "#f4fbfb",
  },
  jets: { color: "#f2fbfb", level: 1.25, width0: 0.07, width1: 0.22, leakWidth: 0.05 },
  gauge: { x: -1.2, w: 0.16, color: "#fbfbf4", tick: "#1c1c1c" },
  terrain: { size: [70, 44], seg: [210, 66], hill: 4.2, hillFrom: 3.5, hillTo: 18, bumps: 0.22, seed: 153 },
  trees: { count: 46, seed: 153 },

  // ---- overlay caption (bottom-left, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 96, y: 912, w: 880, h: 100, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#183a2a", edge: "#f1c84b", ink: "#fffaf0", red: "#c8242b", fade: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 196, chord: [0, 4, 7, 11, 14], brightness: 1300, attack: 1.2, release: 2.0 },
    water: { gain: 0.07 },
    creak: { gain: 0.16 }, shut: { gain: 0.75 }, ratchet: { gain: 0.3 }, rush: { gain: 0.6 }, bubble: { gain: 0.16 },
    course: { gain: 0.26 }, level: { gain: 0.34 }, glide: { gain: 0.14 }, hero: { gain: 0.32 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The boat glides on a monotone cubic through keyed positions and stops dead in the chamber; it floats on the chamber level.",
    "Mitre gate leaves swing on eased keys between the wall recesses and the closed V; balance beams swing over the banks.",
    "Paddles crack open; the chamber fills by Torricelli's law (rate ∝ √head) and meets the upper pound exactly at the planned time.",
    "Paddle jets arc out on true free-fall parabolas until the rising water drowns the holes, then boil at the surface.",
    "Leaks at the closed mitres always run downhill, strength ∝ √(head across the gate).",
  ],
};
