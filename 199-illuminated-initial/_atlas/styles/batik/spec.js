// styles/batik/spec.js — STYLE_SPEC for "Batik". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A length of cream cotton stretched on a low wooden frame; a copper wax pen draws glossy raised wax; dye wicks in from
// a trough at one edge and stops at every wax line; a second wax and a brown bath; a hot bar melts the wax away.
// WHAT is drawn and WHEN lives in wax-plan.js (planner); this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "batik",
  name: "Batik",
  description:
    "Wax-resist dyeing on a stretched cotton cloth: a copper wax pen lays glossy raised wax lines and dots, indigo wicks in from one edge and stops dead at the wax, a second wax and a brown bath turn the open blue nearly black, and a hot bar melts the wax away to leave cream, blue and dark with fine crackle.",
  palette: {
    bg: "#efe6d6",
    wall: "#f1e9da",
    table: "#d9c09a",
    cloth: "#f2e8d2",
    wax: "#c9882c",
    waxHot: "#ffd98a",
    indigo: "#2d4a86",
    brown: "#7a4518",
    copper: "#c47a45",
    bamboo: "#d9bb7f",
    frame: "#b98a58",
    plate: "#203765",
    caption: "#f7eedb",
    accent: "#e0a23a",
  },
  world: {
    background: "#efe6d6",
    fog: null,
    environment: "room",
    environmentIntensity: 0.5,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.7, metalness: 0 },
    wall: { type: "standard", baseColor: "#efe5d3", roughness: 0.95, metalness: 0 },
    frame: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    copper: { type: "standard", baseColor: "#c97c47", roughness: 0.28, metalness: 0.95 },
    brass: { type: "standard", baseColor: "#d4a650", roughness: 0.3, metalness: 0.9 },
    bamboo: { type: "standard", baseColor: "#d9bb7f", roughness: 0.55, metalness: 0 },
    iron: { type: "standard", baseColor: "#b9bdc2", roughness: 0.3, metalness: 0.92 },
    enamel: { type: "standard", baseColor: "#f4efe6", roughness: 0.3, metalness: 0 },
    enamelRim: { type: "standard", baseColor: "#203765", roughness: 0.3, metalness: 0 },
    waxPool: { type: "physical", baseColor: "#e3a43e", roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, emission: { color: "#c9782a", strength: 0.35 } },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fff6e8", groundColor: "#d8c29e", intensity: 0.95 },
    // warm daylight key from the upper left-front: raking enough that the raised wax casts its own shade line
    { id: "key", type: "directional", color: "#fff0d8", intensity: 2.7, position: [-1.4, 1.75, 1.1], target: [0, 0, 0],
      shadow: { softness: 2, mapSize: 2048, extent: 1.05, near: 0.2, far: 6, bias: -0.0002, normalBias: 0.002 } },
    // a cool back light the glossy wax and the wet dye reflect toward a camera in front
    { id: "sheen", type: "directional", color: "#f4f6ff", intensity: 0.75, position: [0.6, 1.2, -1.6], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.35, radius: 0.35, threshold: 2.6 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 34, near: 0.03, far: 12, drift: { amp: 0.0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#f7eedb", height: 0.03 },

  // ---- the cloth, the motif and the wax (geometry read by wax-plan.js through the scene's PLAN_CFG) ------------------
  cloth: {
    W: 1.44, H: 0.84, // flat stretched area (m): x left->right, y near->far (cloth coords; world z = H/2 - y)
    y: 0.085, // height of the stretched cloth above the table
    drape: 0.095, // cloth length past each round rail, hanging into a trough
    railR: 0.022,
    segPerM: 620, // mesh density (vertex displacement: wax beads, ripple, drapes)
    waxPx: 1000, // wax / crackle bake: texels per metre
    dyePx: 500, // dye arrival field: cells per metre
    color: "#f3e9d3",
    weave: { pitch: 0.0036, depth: 0.035, normal: 0.09, fadePx: 0.24 }, // thread spacing (m) >= 4 px in the final wide
    mottle: 0.06,
  },
  motif: {
    a: 0.48, b: 0.42, // diamond lattice: diamond width and height
    leafL: 0.34, leafW: 0.185, leafAsym: 0.22, gap: 0.013, // leaf length, width, base-heavy shape, open stalk gap
    midIn: 0.04, midOut: 0.045, midBow: 0.006,
    veins: 3, veinReach: 0.6,
    stalk: 0.042, stalkGap: 0.004, stalkBend: 0.012,
    rOutline: 0.0037, rMid: 0.0031, rVein: 0.0025, rStalk: 0.0031,
    dotSpacing: 0.034, rDot: 0.0052, rNode: 0.0078, margin: 0.014,
    rosette: { inset: 0.085, r: 0.0085, ring: 0.024, n: 6, rp: 0.005 },
    tilt: 0.0, // per-leaf alternating tilt (rad)
    hero: [1.2, 0.21], // the leaf drawn slowly in close-up (cloth coords)
    seed: 1947,
  },
  waxLook: {
    // translucent layer: colour under the wax x tint (linear filter) + scatter (linear, the wax's own amber)
    tint: [0.8, 0.56, 0.24], scatter: [0.075, 0.042, 0.008], tint2: 0.75, // wax-2 is thinner: tint^0.75
    hot: "#ffcf73", height1: 0.0021, height2: 0.0013, profile: 0.38, cover: 1.0, cover2: 0.9,
    rough: 0.12, grow: 0.07, grow2: 0.12, edge2: 0.0035, normalGain: 1.6,
    shadeLen: 0.0014, shade: 0.2, // fake contact shade of the bead on the cloth (on the side away from the light)
  },
  dyeLook: {
    // subtractive per channel: colour = cloth * exp(-(absIndigo * c1 + absBrown * c2))
    absIndigo: [2.9, 2.05, 0.84], absBrown: [0.28, 1.0, 2.3],
    ramp: 0.45, fringe: 0.5, // seconds to full strength; share that arrives with the front (pale leading fringe)
    tide: 0.32, // darker tide line right at the front
    wetRough: 0.4, dryRough: 0.66, wetDark: 0.12,
    crack: 0.62, // crackle vein strength after / before the wax is lifted
    mottle: 0.07,
  },
  dyeField: {
    rowAmp: 0.55, rowScale: 0.011, // wicking speed per weft band (fingers along the weave)
    colAmp: 0.35, colScale: 0.016,
    blotchAmp: 0.4, blotchScale: 0.05,
    entryJitter: 0.035,
  },
  crackle: { cell: 0.015, warp: 0.004, warpScale: 0.045, width: 0.0005, soft: 0.0005, keep: 0.62, seed: 77 },
  pen: { cupR: 0.019, cupH: 0.026, spout: 0.03, spoutR: 0.0027, handleLen: 0.2, handleR: 0.0058, yaw: -0.75, tilt: 0.62 },
  bar: { len: 1.62, w: 0.022, h: 0.024, lift: 0.012, glow: "#ff8a3a", glowStrength: 2.2, heat: "#ff9a4a" },
  frame: { board: 0.045, boardH: 0.07, overhang: 0.17, tackEvery: 0.06, tackR: 0.0055 },
  trough: { w: 0.1, h: 0.055, wall: 0.006, level: 0.04, empty: 0.012, indigo: "#1d2e5e", brown: "#5e3412" },
  table: { w: 4.2, d: 3.2, wallZ: -1.5 },
  wood: { size: 1024, boards: 6, seed: 23, grainFreq: 22, grainWarp: 1.3, contrast: 0.2, dark: "#cdb28a", mid: "#ddc6a2", light: "#ecdcc0", seam: "#bfa27a" },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 84, y: 922, h: 92, cap: 42, maxW: 980,
    font: 'Optima, "Gill Sans", "Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#203765", ink: "#f7eedb", accent: "#e0a23a", dots: "#f7eedb", shadow: "rgba(20,24,40,0.35)",
    roll: 0.3, lead: 0.2,
  },

  sound: {
    bed: { gain: 0.42, root: 98, brightness: 650 },
    pen: { gain: 0.3 },
    hiss: { gain: 0.22 },
    swell: { gain: 0.55 },
    wick: { gain: 0.2 },
    fill: { gain: 0.26 },
    sizzle: { gain: 0.42 },
    bell: { gain: 0.4, base: 0.5 },
    chord: { gain: 0.5 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Wax pen: the spout tip follows each planned stroke on the cloth (arc-length reveal), hopping between strokes; the first leaf is drawn at drawing speed, the rest in a time-lapse sweep.",
    "Dye: a precomputed arrival-time field (shortest wicking time from the trough edge, faster along weft bands, blocked by wax) — the shader shows dye where t > arrival; nothing accumulates.",
    "Second wax fills the leaves; a brown bath wicks in from the other edge; blue + brown reads nearly black.",
    "A hot bar sweeps the cloth and the wax melts flat behind it, uncovering cream lines and blue leaves with fine crackle veins.",
  ],
};
