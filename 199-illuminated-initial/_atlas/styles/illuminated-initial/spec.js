// styles/illuminated-initial/spec.js — STYLE_SPEC for "Illuminated initial". Plain data only (JSON-safe, no THREE,
// no window). Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// One page of cream vellum on a dark oak desk: a big initial letter in a square panel is inked, gilded with raised,
// burnished gold leaf, painted blue and vermilion, laced with white filigree, and sprouts green vines into the margin.
// WHAT is drawn and WHEN lives in initial-plan.js (planner); this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "illuminated-initial",
  name: "Illuminated initial",
  description:
    "A vellum manuscript page on an oak desk: ruling and pen-stroke text write themselves, a big initial is inked, raised gesso is gilded with crooked gold-leaf squares and burnished from crinkled matte to mirror, then blue and vermilion grounds flood in, white filigree and green vines curl into the margin.",
  palette: {
    bg: "#1a120c",
    desk: "#4a3322",
    vellum: "#f3e8cf",
    vellumShade: "#e4d2ae",
    rule: "#b48e72",
    ink: "#2a1b12",
    rubric: "#b5301d",
    bole: "#b8614a",
    gold: "#ffd27a",
    goldMatte: "#c9a24f",
    blue: "#2447a6",
    blueDeep: "#172f78",
    red: "#d2432a",
    redDeep: "#a52d1c",
    white: "#fbf6e8",
    green: "#3f7d39",
    greenLight: "#6fa64b",
    greenDark: "#21461f",
    berryRed: "#c8382a",
    berryBlue: "#2b4fb0",
    caption: "#f7eed6",
    plate: "#1d2c62",
    accent: "#d9ae4c",
  },
  world: {
    background: "#1a120c",
    fog: null,
    environment: null, // style.js builds a procedural scriptorium PMREM (kit studio.studioEnvironment, `studio` below)
    toneMapping: "neutral", // cream vellum and saturated paint read as designed
    exposure: 1.06,
    shadowType: "auto",
  },
  materials: {
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    pageEdge: { type: "standard", baseColor: "#e9dbbd", roughness: 0.8, metalness: 0 },
    wood: { type: "standard", baseColor: "#c08a55", roughness: 0.5, metalness: 0 },
    brass: { type: "standard", baseColor: "#c9a04e", roughness: 0.28, metalness: 1 },
    agate: { type: "physical", baseColor: "#b07434", roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 },
    shell: { type: "standard", baseColor: "#e9cdb6", roughness: 0.5, metalness: 0 },
    shellGold: { type: "standard", baseColor: "#e9bf62", roughness: 0.38, metalness: 1 },
    quillVane: { type: "standard", baseColor: "#d8cbb4", roughness: 0.75, metalness: 0, side: "double" },
    quillShaft: { type: "standard", baseColor: "#e8dcc0", roughness: 0.4, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fff5e6", groundColor: "#6a4a30", intensity: 1.15 },
    // warm window key from the upper left, a little behind the page: raised gold and paint throw shadows toward the camera
    { id: "key", type: "directional", color: "#fff2dc", intensity: 3.2, position: [-0.62, 0.62, -0.38], target: [0.02, 0, 0.02],
      shadow: { softness: 2, mapSize: 4096, extent: 0.34, near: 0.05, far: 3, bias: -0.00012, normalBias: 0.0006 } },
    { id: "front", type: "directional", color: "#ffe8cc", intensity: 0.55, position: [0.3, 0.55, 0.8], target: [0, 0, 0] },
  ],
  // procedural scriptorium for reflections (metres around the origin): a tall arched-window softbox behind and above
  // the page (what mirror gold reflects into a low camera), a warm side strip, a dim ceiling card, a dark warm room
  studio: {
    size: 256,
    sigma: 0.012,
    room: { w: 30, h: 18, d: 30, color: "#140d08" },
    panels: [
      { id: "window", kind: "softbox", size: [7, 7], pos: [-2.5, 6.2, -10.5], intensity: 1.9, color: "#ffe6c2", soft: 0.25 },
      // skylight behind and high: what mirror gold reflects into a camera looking down at ~50-60 degrees
      { id: "sky", kind: "softbox", size: [9, 4.5], pos: [1, 8.2, -6], intensity: 1.45, color: "#ffe6c0", soft: 0.35 },
      { id: "window2", kind: "softbox", size: [3.2, 6], pos: [5, 5.5, -10], intensity: 2.0, color: "#ffe7c6", soft: 0.3 },
      { id: "side", kind: "strip", size: [0.9, 9], pos: [-10, 3.5, 2], intensity: 3.2, color: "#ffd9a6", soft: 0.3 },
      { id: "ceiling", kind: "card", size: [16, 12], pos: [0, 8.6, 2], intensity: 0.9, gradient: [[0, "#4a3622"], [0.6, "#b8946a"], [1, "#f6e0bc"]] },
      { id: "front", kind: "card", size: [16, 6], pos: [0, 1.5, 12], intensity: 0.5, gradient: [[0, "#100a06"], [0.6, "#6a5038"], [1, "#d8b88c"]] },
      { id: "rim", kind: "strip", size: [0.7, 7], pos: [9.5, 2.6, -4], intensity: 2.4, color: "#eaf0ff", soft: 0.3 },
    ],
    sweep: { size: [12, 0.5], radius: 10, from: 0.4, to: 2.4, intensity: 0, color: "#ffffff", soft: 0.35 },
    quantum: 0.002,
  },
  envIntensity: { page: 0.55, gold: 1.25, paint: 0.4, props: 0.8 },
  post: {
    bloom: { strength: 0.3, radius: 0.35, threshold: 1.7 },
    vignette: { darkness: 0.28, offset: 1.1 },
  },
  camera: { fov: 32, near: 0.01, far: 6, drift: { amp: 0.0006, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#f7eed6", height: 0.03 },

  // ---- the look of each part (read by style.js) ---------------------------------------------------------------
  page: {
    gridFine: 0.0004, gridCoarse: 0.004, // vertex spacing over the art / elsewhere (m)
    fine: [-0.07, 0.07], // fine-grid window (both axes, m around the panel centre)
    vellum: "#f3e8cf", vellum2: "#e7d6b2", mottle: 0.06, follicle: 0.05, roughness: 0.6,
    ruleColor: "#a87a5c", ruleAlpha: 0.72,
    ink: "#2a1b12", rubric: "#b5301d", inkRough: 0.45,
  },
  gold: {
    color: "#ffd27a", matte: "#c4a050", bole: "#cf9c86",
    roughMatte: 0.5, roughMirror: 0.1, crinkle: 0.7, crinkleScale: 52, seam: 0.55, burnSoft: 0.1, sparkle: 0.35,
  },
  paint: {
    blue: "#2447a6", blueDeep: "#162c72", red: "#d2432a", redDeep: "#9e2a19", white: "#fbf6e8",
    rough: 0.72, wetEdge: 0.28, wetTime: 0.3, soft: 0.03, brush: 0.06,
  },
  vineLook: { green: "#3f7d39", greenLight: "#6fa64b", greenDark: "#1f4320", leafBlue: "#2b4fb0", leafRed: "#c8442c", berryRed: "#c8382a", berryBlue: "#2b4fb0", lift: 0.00022 },
  leafLook: { rough: 0.3, crinkle: 0.4, color: "#dcb562" },
  burnisher: { handleLen: 0.095, handleR: 0.0055, ferrule: 0.011, toothLen: 0.03, toothR: 0.0044, pitch: 0.95, yaw: 0.95 },
  desk: { w: 2.2, d: 1.6, woodRepeat: [2, 2] },
  wood: { size: 1024, boards: 4, seed: 23, grainFreq: 22, grainWarp: 1.5, contrast: 0.32, dark: "#3a2617", mid: "#56391f", light: "#6e4a2b", seam: "#24170d" },
  props: { shell: { pos: [-0.075, -0.168], r: 0.034, yaw: 0.5 }, quill: { from: [0.03, -0.142], to: [0.27, -0.205], vane: 0.028 } },

  // ---- overlay caption (bottom centre, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    w: 860, h: 92, y: 946, cap: 42,
    font: '"Palatino", "Palatino Linotype", "Book Antiqua", "Hoefler Text", Georgia, serif', weight: 700,
    plate: "#1d2c62", ink: "#f7eed6", rule: "#d9ae4c", mark: "#d2432a", shadow: "rgba(10,6,2,0.45)",
    roll: 0.3, lead: 0.2,
  },

  sound: {
    bed: { gain: 0.36, root: 146.83, brightness: 620 },
    room: { gain: 0.12 },
    scratch: { gain: 0.16, pitch: 1.1 },
    ink: { gain: 0.3 },
    rule: { gain: 0.12 },
    tap: { gain: 0.2 },
    flutter: { gain: 0.06 },
    rub: { gain: 0.42 },
    paint: { gain: 0.28 },
    dot: { gain: 0.08 },
    bell: { gain: 0.6, hz: 293.66 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Ruling lines draw left to right, staggered; four vertical bounding rules run top to bottom.",
    "Text rows write themselves at one even pace for the whole film (pen-stroke minims, ascenders, joins; not readable).",
    "The letter's outline is inked by arc length (marching-squares contour of its signed distance field).",
    "A gesso bed swells inside the outline; gold-leaf squares flutter down (closed-form sway, tilt, spin) and their overhang crumbles off.",
    "A burnisher zig-zags along each stroke; each texel switches from crinkled matte to mirror at its first-contact time.",
    "Blue and vermilion flood in by geodesic distance; white lines draw, dots pop; vines grow by arc length and leaves pop.",
  ],
};
