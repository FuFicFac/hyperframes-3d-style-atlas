// styles/nautical-chart/spec.js — STYLE_SPEC for "Nautical Chart". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A bright sea chart on a chart table under a warm brass-lamp light: a wooden model schooner, brass dividers, map-pin
// pennants. WHERE everything is and WHEN it moves lives in tack-plan.js; this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "nautical-chart",
  name: "Nautical Chart",
  description:
    "A bright sea chart lying on a chart table: off-white paper with pale blue shallows, buff land raised in relief tiers, a large compass rose with straight rhumb lines, coarse depth dots and a ladder border; a wooden model schooner with two cream sails tacks upwind in exact 45-degree legs, leaving an inked wake, while brass dividers walk the pencilled straight line and map-pin pennants stream downwind.",
  palette: {
    bg: "#2a1d14",
    paper: "#f7f2e4",
    paperBack: "#e9e0c9",
    paperEdge: "#e2d6b8",
    shallow1: "#d6e8ef",
    shallow2: "#bcdbe7",
    land: "#e5cf9b",
    tier1: "#dcc289",
    tier2: "#d1b173",
    coast: "#4b3f30",
    contour: "#8f7048",
    chartInk: "#2f4a66",
    rhumb: "#6f8396",
    magenta: "#b0407a",
    depth: "#6d8797",
    pencil: "#4a4f57",
    wake: "#c0302a",
    wedge: "#7d8791",
    wedgeEdge: "#46505b",
    hull: "#7b3f1f",
    stripe: "#efe2bf",
    bottom: "#8c2f24",
    deck: "#d6a868",
    spar: "#c79556",
    sail: "#f1e6c8",
    sailSeam: "#c9b88f",
    brass: "#d2aa52",
    steel: "#c4c8ce",
    pennant: "#e9962c",
    burgee: "#c0302a",
    pencilBody: "#2e5e4e",
    pencilWood: "#e2c290",
    caption: "#1c2f45",
    captionInk: "#f6efdc",
    accent: "#c9a24a",
  },
  world: {
    background: "#2a1d14",
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
    paper: { type: "standard", baseColor: "#ffffff", roughness: 0.88, metalness: 0 },
    paperEdge: { type: "standard", baseColor: "#e2d6b8", roughness: 0.95, metalness: 0 },
    hull: { type: "physical", baseColor: "#ffffff", roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25 },
    deck: { type: "standard", baseColor: "#ffffff", roughness: 0.7, metalness: 0 },
    spar: { type: "standard", baseColor: "#c79556", roughness: 0.55, metalness: 0 },
    sail: { type: "standard", baseColor: "#ffffff", roughness: 0.86, metalness: 0, side: "double" },
    brass: { type: "physical", baseColor: "#d2aa52", roughness: 0.3, metalness: 1, clearcoat: 0.2, clearcoatRoughness: 0.3 },
    steel: { type: "standard", baseColor: "#c4c8ce", roughness: 0.28, metalness: 1 },
    flag: { type: "standard", baseColor: "#e9962c", roughness: 0.75, metalness: 0, side: "double" },
    burgee: { type: "standard", baseColor: "#c0302a", roughness: 0.75, metalness: 0, side: "double" },
    pencilBody: { type: "physical", baseColor: "#2e5e4e", roughness: 0.4, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 },
    pencilWood: { type: "standard", baseColor: "#e2c290", roughness: 0.8, metalness: 0 },
    graphite: { type: "standard", baseColor: "#2d2f33", roughness: 0.35, metalness: 0.4 },
  },
  lights: [
    // bright warm fill: the paper stays daylight-bright everywhere
    { id: "fill", type: "hemisphere", color: "#fff8ec", groundColor: "#8f7c62", intensity: 1.15 },
    // the brass lamp: warm, from the south-west and fairly high, so shadows fall north-east (away from the camera)
    { id: "key", type: "directional", color: "#ffe2b8", intensity: 2.35, position: [-1.0, 1.35, 0.8], target: [0, 0, 0],
      shadow: { softness: 2.2, mapSize: 4096, extent: 1.0, near: 0.2, far: 5, bias: -0.0003, normalBias: 0.002 } },
    // a cool rim from the north-east so sails, spars and the brass read against the paper
    { id: "rim", type: "directional", color: "#dfe8ff", intensity: 0.45, position: [0.9, 0.8, -1.0], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.26, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.02, far: 12, drift: { amp: 0.0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#1c2f45", height: 0.03 },

  // ---- the look of each part (read by style.js) ---------------------------------------------------------------
  table: { w: 4.4, d: 3.2, repeat: [3, 2.2] },
  wood: { size: 1024, boards: 5, seed: 41, grainFreq: 16, grainWarp: 1.6, contrast: 0.4, dark: "#2a180d", mid: "#452a18", light: "#5e3d24", seam: "#150b05" },
  art: {
    ppm: 2400, // canvas px per metre (4080 x 2760 for the 1.7 x 1.15 m sheet)
    mottle: { res: 48, alpha: 0.22, dark: "#d9ccaa" },
    shallows: [[0.15, "#d6e8ef"], [0.08, "#bcdbe7"]], // [stroke width m, colour] along every coast (land fill covers the inner half)
    contourDots: { scale: 1.42, dot: 0.0028, gap: 0.0095 }, // dotted depth contour around the island (scaled ring)
    coastW: 0.0024, contourW: 0.0011, rhumbW: 0.0013, rhumbAlpha: 0.42, rhumbs: 16,
    border: { inset: 0.02, band: 0.014, block: 0.05, inner: 0.006 },
    rocks: 6,
  },
  ink: { pencilHW: 0.0019, wakeHW: 0.0024, tickHW: 0.0075, tickW: 0.0012, prick: 0.0014 },
  wedge: { r: 0.21, fill: 0.36, edge: 0.0017, dash: 0.014 },
  ship: {
    len: 0.09, beam: 0.024, free: 0.0095, draft: 0.008,
    masts: [{ x: -0.008, h: 0.08, boom: 0.036, r: 0.0013 }, { x: 0.022, h: 0.068, boom: 0.024, r: 0.0012 }],
    gooseneck: 0.005, camber: 0.16, flutter: 0.12,
  },
  pennant: { pinR: 0.0012, knobR: 0.0029, footR: 0.0055 },
  dividers: { legR: [0.0029, 0.002], point: 0.14, headR: 0.0095, headT: 0.0065, handle: 0.024 },
  pencilProp: { len: 0.15, r: 0.0042, cone: 0.018, tip: 0.004, lean: [-0.42, 0.82, -0.38] },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 84, y: 916, h: 94, cap: 40, maxW: 1000,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1c2f45", ink: "#f6efdc", accent: "#c9a24a", shadow: "rgba(10,8,5,0.3)",
    roll: 0.22, // seconds of the roll at each beat change (starts AT the beat: a label never runs ahead of its picture)
  },

  sound: {
    bed: { gain: 0.32, root: 110, brightness: 700 },
    sea: { gain: 0.16 },
    snap: { gain: 0.55 },
    creak: { gain: 0.22 },
    tap: { gain: 0.42 },
    bell: { gain: 0.5 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Ship: arc length s(t) along a filleted zigzag of exact +-45-degree legs (cubic Hermite through table times); heading = path tangent.",
    "Sails: boom angle = -B tanh(yaw / w) and a cambered sail that bellies to leeward; while head-to-wind the sails luff (a travelling flutter).",
    "Heel: -H sin(2 yaw) scaled by speed, so at every tack the hull rolls upright and over to the other side as the sails swing across.",
    "Dividers: a rigid isosceles pair walks the pencilled line in equal spans, each step a half turn about the planted point with a small lift.",
    "Ink: the pencil line and the wake are ribbons on the paper revealed by arc length; each divider landing leaves a tick and a prick.",
  ],
};
