// styles/pin-tumbler/spec.js — STYLE_SPEC for "Pin Tumbler". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a polished brass pin-tumbler lock cut in half lengthwise (cut faces machined to a pale satin brass, the
// plug's cut face a deeper gold so the shear line between them reads), steel driver pins, colour-anodised key pins,
// steel coil springs and a nickel key, on a walnut display plinth on a pale maple workshop bench. Geometry and timing
// live in bitting.js (LOCK + the plan); colours, light and shading live here.

export const STYLE_SPEC = {
  id: "pin-tumbler",
  name: "Pin Tumbler",
  description:
    "The right key lines it up: a polished brass pin-tumbler lock cut in half lengthwise on a walnut plinth on a pale maple bench, with steel driver pins, colour-coded key pins and steel springs in five chambers across a thin bright shear line. Keys slide in and every pin rides the exact piecewise-linear profile of the cuts; a wrong key leaves the gaps above and below the line (marked red) and the plug jams; the right key lands all five gaps on the line, which glows, and only then (an integer check per pin) does the plug turn, carrying the key pins away from the drivers, while a cam throws a steel bolt.",
  palette: {
    bg: "#efe6d8",
    wall: "#efe6d8",
    maple: "#ead6b4",
    walnut: "#6e4128",
    brass: "#d7a84a",
    brassCut: "#f2dba0",
    plugCut: "#d99a3c",
    steel: "#dfe3e8",
    keyPins: ["#2f7fe0", "#22a861", "#f0a020", "#8a5be0", "#16b2c4"],
    line: "#fff6d8",
    glow: "#3dffb0",
    miss: "#e0141c",
    flash: "#ffb02e",
    wrongBow: "#d8452e",
    rightBow: "#0fb5a0",
    caption: "#1d2733",
    captionEdge: "#e0b04f",
    captionInk: "#ffffff",
  },
  world: {
    background: "#efe6d8",
    sky: null,
    fog: null,
    environment: null,         // style.js bakes its own workshop PMREM (see `env`)
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#e0b055", roughness: 0.2, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15 },
    plug: { type: "physical", baseColor: "#dfa648", roughness: 0.22, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15 },
    steel: { type: "physical", baseColor: "#e4e8ec", roughness: 0.16, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.1 },
    spring: { type: "physical", baseColor: "#cfd5db", roughness: 0.25, metalness: 1 },
    keyPin: { type: "physical", baseColor: "#ffffff", roughness: 0.28, metalness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.12 },
    nickel: { type: "physical", baseColor: "#f2f4f7", roughness: 0.32, metalness: 1, clearcoat: 0.2, clearcoatRoughness: 0.1 },
    gunmetal: { type: "physical", baseColor: "#6a6f78", roughness: 0.34, metalness: 1 },
    bow: { type: "physical", baseColor: "#ffffff", roughness: 0.35, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 },
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.45, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3 },
    maple: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff8ee", groundColor: "#b88f62", intensity: 1.1 },
    {
      id: "sun", type: "directional", color: "#fff0d8", intensity: 2.4, position: [-1.6, 3.4, 2.8], target: [0.5, 0.1, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 1.5, near: 0.5, far: 10, bias: -0.0004, normalBias: 0.012 },
    },
    { id: "fill", type: "directional", color: "#e3ecff", intensity: 0.8, position: [3.0, 1.2, 3.0], target: [0.5, 0.1, 0] },
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.3, threshold: 2.4 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.05 },

  // ---- the workshop baked into the environment map (what the brass reflects) ------------------------------------
  env: {
    intensity: 1.0,
    sigma: 0.02,
    room: { w: 10, h: 5, d: 10, floorY: -1.2 },
    wall: { color: "#eadfce", level: 0.95 },
    ceiling: { color: "#f7f2ea", level: 1.2 },
    floor: { color: "#c9a072", level: 0.7 },
    window: { color: "#fff7ea", level: 6.5, w: 3.4, h: 2.4, y: 1.0, panes: [3, 2], mullion: 0.12, frame: "#4d3d30" },
    back: { color: "#e6f0ff", level: 2.4, w: 6.0, h: 1.2, y: 1.4 },
    shelf: { color: "#2f241d", level: 0.4, w: 4.0, h: 1.8, y: 0.3 },
    tools: ["#7a2f24", "#2e4a63", "#c79a3a", "#40613c", "#555555"],
    bench: { color: "#3b2a1f", level: 0.45, w: 8, h: 1.0, y: -0.7 },
    sun: { color: "#fff1d6", level: 30, r: 0.25, pos: [-4.97, 2.0, 1.6] },
  },

  // ---- the set ---------------------------------------------------------------------------------------------------
  room: {
    benchY: -0.36,
    bench: { w: 9, d: 5, repeat: [2.6, 1.4] },
    wallZ: -1.6, wallW: 12, wallH: 5,
    plinth: { x0: 0.02, x1: 1.46, y1: -0.255, z0: -0.27, z1: 0.045 },
  },
  cut: {                               // machined cut faces (object-space normal +z)
    housing: "#f3dca2", housingRough: 0.4,
    plug: "#d38f34", plugRough: 0.36,
    boltCase: "#f3dca2", recess: 0.55,
  },
  line: { h: 0.006, ring: 0.0032, level: 1.6, glowLevel: 9.0 },
  marker: { h: 0.009, w: 0.03, level: 1.0 },
  flash: { level: 4.0 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 912, w: 920, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1d2733", edge: "#e0b04f", ink: "#ffffff", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.32, root: 98, chord: [0, 7, 12, 15, 19], brightness: 850, attack: 1.2, release: 2.0 },
    tick: { gain: 0.34 },
    block: { gain: 0.55 },
  },
  sfx: { enter: "whoosh", exit: "whoosh", move: "whoosh", land: "clack", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Each key pin rides the key's exact piecewise-linear cut profile (cone-tip contact) as the key slides on a planned eased track.",
    "The gap between key pin and driver sits at Rp + (code - cut) * q: on the shear line only when the integers match.",
    "Springs fill exactly the space above each driver; a failed attempt twists the plug a few degrees and the drivers flash where they block.",
    "With all five cuts matching, the shear line glows ring by ring and the plug turns 90 degrees, leaving the drivers behind; a cam throws the bolt.",
  ],
};
