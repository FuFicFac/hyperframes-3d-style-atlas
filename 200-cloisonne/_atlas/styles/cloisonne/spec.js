// styles/cloisonne/spec.js — STYLE_SPEC for "Cloisonné". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (toy scale ~20x:
// the copper disc is 2 m across so a brass wire reads at 1080p). Geometry, the wire design, the cell raster and every
// time live in cell-plan.js; colours, light, materials and shading live here.
//
// The look: a round copper disc on a pale maple jeweller's bench. Thin brass wires stand on edge on it like tiny
// fences, bent into a medallion (a border band, a ring of petals and dots, the numerals in the middle). Enamel goes in
// as grainy matte paste in pastel jewel tones; firing turns it into deep, glossy glass; polishing levels it flush with
// the wire tops and makes the brass lines gleam.

export const STYLE_SPEC = {
  id: "cloisonne",
  name: "Cloisonné",
  description:
    "Wire, enamel, fire: a round copper disc on a pale maple jeweller's bench. Thin brass wires drop onto it and stand on edge like tiny fences, outlining a medallion of border cells, petals and dots around a numeral. Each walled cell is packed with grainy matte enamel paste in a pastel jewel colour (cobalt, turquoise, emerald, ruby, ivory); an orange heat glow sweeps across and the paste fuses into deep, glossy glass that sinks a little and curls up at the wires; a polishing stone levels it flush with the wire tops and the brass lines flash.",
  palette: {
    bg: "#d9cdbd",
    bench: "#e3cfae",
    wall: "#e9e0d2",
    copper: "#e3946c",
    copperDark: "#4a2116",
    brass: "#e2b85a",
    cobalt: "#1d43b0",
    turquoise: "#14a9b3",
    emerald: "#11885a",
    ruby: "#b3132f",
    ivory: "#f2ead3",
    stone: "#8e8f93",
    plate: "#13275e",
    plateEdge: "#d9b25a",
    ink: "#f7f0dc",
  },
  world: {
    background: "#d9cdbd",
    sky: null,
    fog: null,
    environment: null,          // style.js builds a studio environment (kit studio.studioEnvironment) for the glass
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bench: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    wall: { type: "standard", baseColor: "#e9e0d2", roughness: 0.95, metalness: 0 },
    copper: { type: "physical", baseColor: "#d58a64", roughness: 0.3, metalness: 1, clearcoat: 0.2, clearcoatRoughness: 0.2 },
    brass: { type: "physical", baseColor: "#f0c968", roughness: 0.3, metalness: 1 },
    enamel: { type: "physical", baseColor: "#ffffff", roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 },
    stone: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    porcelain: { type: "physical", baseColor: "#f4f1ea", roughness: 0.25, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1 },
    steel: { type: "standard", baseColor: "#b9bcc2", roughness: 0.32, metalness: 1 },
  },
  lights: [
    { id: "amb", type: "hemisphere", color: "#fff6ea", groundColor: "#b89a7a", intensity: 0.85 },
    {
      id: "key", type: "directional", color: "#fff1de", intensity: 2.1, position: [-2.6, 4.2, 2.4], target: [0, 0, 0],
      shadow: { softness: 2.2, mapSize: 4096, extent: 2.6, near: 0.5, far: 14, bias: -0.0003, normalBias: 0.006 },
    },
    { id: "rim", type: "directional", color: "#dfe8ff", intensity: 0.7, position: [2.8, 2.2, -3.4], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.42, radius: 0.35, threshold: 1.9 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate); moves come from keys
  text: { font: "sans", weight: 700, color: "#f7f0dc", height: 0.06 },

  // ---- studio environment for reflections (kit studio.studioEnvironment): a wide soft strip behind and above the
  // bench (the band of light the glossy enamel and the wire tops reflect), side strips and a warm fill card
  studio: {
    size: 256,
    sigma: 0.01,
    room: { w: 24, h: 12, d: 24, color: "#625a50" },
    panels: [
      { id: "back", kind: "softbox", size: [10, 1.0], pos: [0, 3.4, -8.5], intensity: 1.5, color: "#fff6ea", soft: 0.35 },
      { id: "ceiling", kind: "softbox", size: [13, 13], pos: [0.5, 5.9, 0.5], intensity: 0.9, color: "#fff4e6", soft: 0.45 },
      { id: "gleam", kind: "strip", size: [0.55, 3.4], pos: [2.4, 4.9, -8.0], intensity: 4.2, color: "#fffaf0", soft: 0.3 },
      { id: "top", kind: "softbox", size: [5, 3], pos: [-1.5, 7.5, 1.5], intensity: 1.4, color: "#fff2e2", soft: 0.35 },
      { id: "left", kind: "strip", size: [0.8, 5], pos: [-9, 3, -2], intensity: 3.2, color: "#fff0dc", soft: 0.3 },
      { id: "right", kind: "strip", size: [0.7, 5], pos: [9, 3, -3], intensity: 2.6, color: "#e4ecff", soft: 0.3 },
      { id: "front", kind: "card", size: [16, 4], pos: [0, 2, 11], intensity: 0.5, gradient: [[0, "#4a3e30"], [0.7, "#c9b9a2"], [1, "#fff4e4"]] },
      { id: "floor", kind: "card", size: [20, 20], pos: [0, -5.5, 0], intensity: 0.35, gradient: [[0, "#e0c9a4"], [1, "#3a3026"]], radial: true },
    ],
    sweep: { size: [1, 1], radius: 9, from: 0.2, to: 2.6, intensity: 0, color: "#ffffff", soft: 0.3 },
    quantum: 0.0015,
  },
  envIntensity: 1.0,

  // ---- enamel: paste (matte, pastel, grainy) -> glass (deep, glossy)
  enamel: {
    pasteMix: 0.24,           // paste = jewel colour mixed this far toward the paste white
    pasteWhite: "#f4ede2",
    pasteRough: 0.9,
    grain: { freq: 330, amp: 0.16, bump: 0.35, speck: 0.12 },  // grain cells per metre (~3 mm), colour jitter, normal tilt
    glassRough: 0.07, glassCoat: 1.0, glassCoatRough: 0.03,
    glassDeep: 0.78,          // glass colour = jewel colour darkened/saturated by this (depth)
    glassGlow: 0.05,          // a little emissive so deep colours stay jewel-like in shadow
    depth: [0.74, 1.12, 0.055], // glass colour x depth[0] at the wires -> x depth[1] this far (m) from them (lit from within)
    mottle: { freq: 22, amp: 0.07 }, // faint grain left in the fired glass (low frequency)
    meniscus: { paste: 0.06, glass: 0.2, width: 0.013 },        // rise at the wires (fraction of wire height, metres)
    copperRough: 0.36,
    copperMetal: 0.72,        // the bare copper floor: a little diffuse so it reads copper from above
  },
  heat: {                     // firing glow (blackbody ramp; emissive HDR so bloom carries it)
    ramp: ["#3a0600", "#b31d00", "#ff5a0a", "#ff8a24", "#ffb45a"],
    strength: 2.9, enamel: 1.0, wire: 0.85, copper: 0.45,
    dim: 0.72,                // room light during the firing pass (the glow carries the frame)
    oxide: "#5a2618",         // copper fire-scale after firing, polished off by the stone
    brassScale: "#3e2a14",    // brass wire tops dull and darken in the kiln; the stone brings the gold back
    brassScaleRough: 0.55,
  },
  polish: { wireRough: 0.16, flash: 5.5, flashLen: 0.34, glint: 6.0, glintLen: 0.05, brassEnv: 0.85 },

  // ---- the set
  room: {
    bench: { w: 12, d: 12, repeat: [3, 3] },
    wall: { z: -5.2, w: 14, h: 6 },
  },
  wood: { dark: "#c9a77d", mid: "#e2cba6", light: "#f1e3c8", seam: "#b8946a" },

  // ---- overlay caption (bottom centre, fixed enamel cartouche; cap height 40 px = 3.7 % of 1080)
  caption: {
    x: 470, y: 948, w: 980, h: 96, cap: 40, capRatio: 0.7,
    font: 'Optima, "Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#13275e", plate2: "#1c3a86", edge: "#d9b25a", ink: "#f7f0dc", roll: 0.12,
  },

  sound: {
    bed: { gain: 0.42, root: 98.0, chord: [0, 7, 12, 16], brightness: 700, attack: 1.2, release: 2.0 },
    room: { gain: 0.05 },
    wire: { gain: 0.34 },
    fill: { gain: 0.16 },
    kiln: { gain: 0.4 },
    ping: { gain: 0.1 },
    rub: { gain: 0.3 },
    chord: { gain: 0.9, root: 261.63, chord: [0, 4, 7, 11, 16], brightness: 2400 },
  },
  sfx: { enter: "tick", exit: "whoosh", move: "whoosh", land: "tick", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Wires drop one by one onto the copper and stand on edge (fall, a tiny bounce, settle); a metallic tick per landing.",
    "Each cell fills from a seed point outward with grainy paste that rises toward the wire tops; cells fill in a planned order, the numerals last.",
    "Firing: an orange heat band sweeps left to right; behind it the paste turns to deep glossy glass, sinks a little and curls up at the wires.",
    "Polishing: a stone bar slides front to back; behind it the enamel is flush with the wire tops and the brass flashes.",
  ],
};
