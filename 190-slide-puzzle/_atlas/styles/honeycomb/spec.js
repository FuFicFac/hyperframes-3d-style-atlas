// styles/honeycomb/spec.js — STYLE_SPEC for "Honeycomb". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser.
//
// The look: a macro of a frame of pale new wax glowing gold with strong backlight. Thin translucent cell walls with
// rounded lips, a glowing wax foundation sheet, amber honey with bright speculars and a curved meniscus, white wax caps.
// Geometry and timing live in comb.js (COMB + the plan); colours, light and shading live here.

export const STYLE_SPEC = {
  id: "honeycomb",
  name: "Honeycomb",
  description:
    "Six sides, no gaps: a macro of new wax comb glowing gold with backlight. Round wax cups rise from a foundation sheet one by one in a spiral; packed together they leave triangular gaps (lit up); then the walls pull straight and every circle becomes a hexagon in a ripple across the patch, the gaps gone. The lattice spreads, the cells are drawn up and fill with amber honey in a wave (curved meniscus, bright speculars, depth colour), and white wax caps close over the cells one after another.",
  palette: {
    bg: "#f3dfa6",
    wax: "#ffe39a",
    waxDeep: "#c98a22",
    glow: "#ffaa1f",
    sheet: "#b5711c",
    floor: "#ffbb3d",
    gap: "#00a6c8",
    gapEdge: "#e9fdff",
    honeyDeep: "#7a2c03",
    honeyMid: "#c45f08",
    honeyRim: "#ffad26",
    cap: "#f7ebcf",
    capShade: "#cfae6c",
    caption: "#3b2306",
    captionEdge: "#ffc13d",
    captionInk: "#fff8e6",
  },
  world: {
    background: "#f3dfa6",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 0.95,
    shadowType: "auto",
  },
  materials: {
    wax: { type: "standard", baseColor: "#ffe39a", roughness: 0.42, metalness: 0 },
    sheet: { type: "standard", baseColor: "#b5711c", roughness: 0.55, metalness: 0 },
    honey: { type: "physical", baseColor: "#c45f08", roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 },
    cap: { type: "standard", baseColor: "#f7ebcf", roughness: 0.55, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6e0", groundColor: "#a8711e", intensity: 0.8 },
    { id: "key", type: "directional", color: "#fff1d6", intensity: 1.6, position: [-8, 14, 9], target: [0, 0, 0] },
    // the backlight: behind and above the comb as seen from the camera, so the honey throws its speculars at the lens
    { id: "back", type: "directional", color: "#ffe2a8", intensity: 2.6, position: [3, 12, -14], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.35, threshold: 2.2 },
    vignette: { darkness: 0.18, offset: 1.15 },
  },
  dof: { relativeAperture: 0.0045, maxblur: 0.005 },
  camera: { fov: 35, near: 0.1, far: 200, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#fff8e6", height: 0.4 },

  // ---- shading knobs ----------------------------------------------------------------------------------------------
  shade: {
    wallGlow: 0.42, // emissive backlight through the thin walls (x glowAt(t))
    wallRim: 0.55, // extra glow where the wall is seen edge-on
    floorGlow: 0.62, // the thin cell floor lit from behind
    sheetGlow: 0.07,
    gapGlow: 1.5,
    honeyGlow: 0.34, // honey lit from behind (amber transmission fake)
    meniscus: 0.085, // rise of the honey at the wall
    capDome: 0.15,
    capGlow: 0.06,
    lipRows: 7,
    angles: 48,
  },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 490, y: 918, w: 940, h: 100, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#3b2306", edge: "#ffc13d", ink: "#fff8e6", accent: "#ffc13d", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.5, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    rise: { gain: 0.6 },
    snap: { gain: 0.75 },
    fill: { gain: 0.3 },
    cap: { gain: 0.3 },
  },
  sfx: { enter: "squish", exit: "whoosh", move: "whoosh", land: "pop", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "Cells rise in a spiral build order from a seed cell (integer ring walk); every state is a closed form of t.",
    "Each wall's cross-section blends circle -> hexagon: r(theta) = mix(a, a / cos(phi), m), m snapping with outBack.",
    "Honey level rises with a curved meniscus (r^5 rim lift); caps grow inward from the rim and dome slightly.",
    "Backlight is faked: emissive gold on walls (plus an edge-on term), the floor and the honey; one real back light for speculars.",
  ],
};
