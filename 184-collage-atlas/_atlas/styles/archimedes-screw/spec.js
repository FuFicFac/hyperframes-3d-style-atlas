// styles/archimedes-screw/spec.js — STYLE_SPEC for "Archimedes Screw". Plain data only: JSON-serializable, no THREE,
// no window. Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a sunny tilt-shift miniature of a water-lifting screw. A honey-pine helix on an oak shaft turns in an open
// oak-stave trough bound with iron hoops, its foot in a teal pond, its head over a pale stone cistern on a terrace whose
// stone channel feeds a tilled field of brown furrows. Bright aqua pockets with white rims ride up inside the trough.
// Geometry and timing: helix.js SCREW + createPlan.

export const STYLE_SPEC = {
  id: "archimedes-screw",
  name: "Archimedes Screw",
  description:
    "Turn it and water climbs: a sunny tilt-shift miniature of a wooden Archimedes screw in an open trough, lifting water from a pond to a stone cistern that feeds a terraced field. helix.js gives the exact pocket kinematics: each pocket is sealed when the crest over the shaft leaves the pond, keeps its shape and a flat level surface, and slides one pitch up the axis per turn; spills land on whole turns, one basin step each. Wooden knocks per half turn, a gloop as each pocket seals, a splash and a rising marimba note per spill.",
  palette: {
    sky: "#a9dcf6", skyTop: "#62aee8", horizon: "#eef7f4",
    grass: "#67a843", grassLight: "#94c457", grassDark: "#3f8336",
    mud: "#8a6a45", sand: "#cdb486",
    soil: "#8c5a34", soilDark: "#5e3920", soilWet: "#4a2c18", soilLight: "#a8744a",
    stone: "#dfd3bb", stoneDark: "#b3a589", stoneEdge: "#f4ecdb",
    pine: "#f4c77c", pineDark: "#c98f45", oak: "#ad763f", oakDark: "#7a4c27", iron: "#2e2f33",
    pond: "#2b95ab", pondDeep: "#1a6a7e", pocket: "#41d3f2", pocketDeep: "#1e8fc4", foam: "#ffffff",
    tree: "#4e9b3d", treeDark: "#2f7334", trunk: "#6b4a2e", reed: "#7da34a",
    caption: "#1d3b52", captionEdge: "#ffd25a", captionInk: "#fffdf4", captionAccent: "#3cc8e6",
  },
  world: {
    background: "#a9dcf6",
    sky: { top: "#62aee8", horizon: "#e9f6f3", horizonAt: 0.55, bottom: "#cfe8d6" },
    fog: { color: "#d9eef0", near: 22, far: 60 },
    environment: null,          // style.js builds its own sky PMREM (blue sky, green ground) for water and varnish
    environmentIntensity: 0.85,
    toneMapping: "neutral",
    exposure: 1.04,
    shadowType: "auto",
  },
  materials: {
    pine: { type: "standard", baseColor: "#ffffff", roughness: 0.55, metalness: 0, vertexColors: true },
    shaft: { type: "standard", baseColor: "#8a5a30", roughness: 0.6, metalness: 0 },
    oak: { type: "standard", baseColor: "#ffffff", roughness: 0.72, metalness: 0 },
    iron: { type: "standard", baseColor: "#2e2f33", roughness: 0.42, metalness: 0.6 },
    stone: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0 },
    ground: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0, vertexColors: true },
    tree: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0, vertexColors: true, flatShading: true },
    trunk: { type: "standard", baseColor: "#6b4a2e", roughness: 0.9, metalness: 0 },
    reed: { type: "standard", baseColor: "#7da34a", roughness: 0.8, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#dff0ff", groundColor: "#7a8f4a", intensity: 1.3 },
    {
      id: "sun", type: "directional", color: "#fff1d8", intensity: 3.0, position: [-5, 12, 7], target: [3.5, 0.8, 0],
      shadow: { softness: 1.8, mapSize: 4096, extent: 9.5, near: 1, far: 40, bias: -0.0004, normalBias: 0.025 },
    },
    { id: "bounce", type: "directional", color: "#d2e4ff", intensity: 0.5, position: [9, 4, -6], target: [3.5, 0.8, 0] },
  ],
  post: {
    bloom: { strength: 0.3, radius: 0.35, threshold: 2.6 },
    tiltShift: { focus: 0.5, range: 0.32, blur: 3.0 },
    vignette: { darkness: 0.18, offset: 1.15 },
  },
  camera: { fov: 32, near: 0.05, far: 120, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#fffdf4", height: 0.3 },

  // ---- the set ---------------------------------------------------------------------------------------------------
  terrace: { y: 1.3, wallX: 4.05, wallT: 0.22 },
  basin: { x0: 4.32, x1: 5.32, z0: -0.62, z1: 0.62, floor: 0.94, wall: 0.12, coping: 1.36 },
  channel: { x0: 5.32, x1: 5.92, half: 0.14, bottom: 0.97 },
  ditch: { x0: 5.92, x1: 6.22, half: 2.35, bottom: 0.96 },
  field: {
    x0: 6.22, x1: 9.6, z0: -2.35, z1: 2.35, ridge: 1.22, furrowBottom: 1.0, waterY: 1.05,
    furrows: [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2], spacing: 0.5,
    basinFloor: 0.94, basinStep: 0.075, basinMax: 1.16,
    lagChannel: 0.55, vChannel: 1.6, channelLen: 0.6, vDitch: 2.4, ditchHalf: 2.35, lagFurrow: 0.08, vFurrow: 1.15, furrowLen: 3.38,
  },
  pond: { cx: 0.5, cz: 0.1, rx: 2.35, rz: 2.0, depth: 0.85, ground: 0.15 },
  water: { roughness: 0.12, envLevel: 0.9, ripple: 0.006, rim: 0.03 },
  stream: { radius: 0.1, segs: 28 },
  trees: { count: 34, seed: 164 },

  // ---- overlay caption (bottom right, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 944, y: 914, w: 876, h: 100, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1d3b52", edge: "#ffd25a", ink: "#fffdf4", accent: "#3cc8e6", fade: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 220, chord: [0, 4, 7, 9, 14], brightness: 1400, attack: 1.0, release: 2.0 },
    water: { gain: 0.08 },
    start: { gain: 0.16 }, knock: { gain: 0.3 }, seal: { gain: 0.32 }, spill: { gain: 0.55 }, note: { gain: 0.26 },
    first: { gain: 0.3 }, furrow: { gain: 0.12 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The screw's turn count follows a piecewise-linear speed plan (start, steady, faster); its integral is exact and the steady speed is solved so the first spill lands on a whole turn at the planned time.",
    "Each pocket is sealed when the crest over the shaft leaves the pond and then keeps its exact shape: a flat level surface sliding one pitch up the axis per turn.",
    "Pockets spill over the trough end; the basin rises one step per pocket and water runs down the channel, along the head ditch and down each furrow.",
  ],
};
