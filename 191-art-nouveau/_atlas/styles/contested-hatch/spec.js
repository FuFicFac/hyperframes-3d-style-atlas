// styles/contested-hatch/spec.js — STYLE_SPEC for "Contested Hatch". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: news-explainer map graphics on a relief-paper map. A pale paper-grey sheet with soft blotches and a faint
// graticule; the invented land sits a couple of centimetres proud of it as crisp embossed relief lit from the upper left.
// Two countries take one dusty hue each (sage west, terracotta east, laid over the relief); the valley between them stays
// cream. Tag plates in each country's colour line up on the left margin (white heavy condensed caps, black sentence-case
// descriptor). The valley floods green from the west, then terracotta from the east, and a diagonal wipe resolves it into
// two-colour 45-degree stripes in map space; two long plates at the stripe angle slide in and float above it.
// claim-plan.js plans the land, the regions, the floods, every time, the camera keys and the sound cues.

export const STYLE_SPEC = {
  id: "contested-hatch",
  name: "Contested Hatch",
  description:
    "Claimed by both: a relief-paper table map of an invented land. Two countries in sage and terracotta flank a cream valley; tag plates slide in on the left margin. The valley floods green from the west as a moving front, then terracotta floods back from the east over it, and a diagonal wipe resolves it into two-colour 45-degree stripes with the relief showing through, while two long angled plates slide in along the stripe angle and float above the map. Soft pad, plate whooshes, a pencil scratch, two rising flood notes and a zipper run for the stripes.",
  palette: {
    bg: "#d9d7d2",
    paper: "#dcdad5",        // the sheet (sea)
    paperDeep: "#cfcdc9",
    land: "#efe9d6",         // cream land (the valley stays this)
    landWarm: "#e7dfca",
    green: "#689868",        // VESKA (west)
    orange: "#c2704c",       // ORLAN (east)
    amber: "#e88a1c",        // the one accent: the stripe wipe's leading edge
    ink: "#262626",          // borders, outline, caption plate
    coast: "#4a4844",
    river: "#5f8db0",
    white: "#ffffff",
    cream: "#efe9d6",
    descrInk: "#1d1d1d",
  },
  world: {
    background: "#d9d7d2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.12,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    plateSide: { type: "basic", baseColor: "#3a3a3a" },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f4f2ee", groundColor: "#bdb8ae", intensity: 0.72 },
    {
      // raking light from the upper left of the frame (north-west of the map)
      id: "sun", type: "directional", color: "#fff6ea", intensity: 3.0, position: [-4.6, 3.6, -3.4], target: [0.0, 0.0, 0.2],
      shadow: { softness: 2.2, mapSize: 4096, extent: 4.6, near: 0.5, far: 20, bias: -0.0005, normalBias: 0.025 },
    },
    { id: "fill", type: "directional", color: "#e9eef8", intensity: 0.35, position: [3.5, 3.0, 4.0], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.14, offset: 1.3 },
  },
  camera: { fov: 30, near: 0.1, far: 40, drift: { amp: 0, speed: 0.2 } }, // claim-plan.js camera keys drive it
  text: {
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif', weight: 800, color: "#ffffff", height: 0.12,
    descr: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
  },

  // ---- the map --------------------------------------------------------------------------------------------------
  map: {
    mottle: 0.05,            // drafting-paper blotches (+- albedo)
    graticule: { every: 0.5, sea: 0.13, land: 0.045, width: 1.15 },
    countryTint: 1.0,        // multiplier on the planner's country level
    shadeTint: 0.82,         // tints are mixed into the albedo at this strength x level (relief stays visible)
    frontLight: 0.34,        // how much lighter the band right behind a flood front is
    edge: 3.2,               // amber wipe edge half-width (px, analytic AA)
  },
  lines: {
    // level 1 everywhere: with normal blending, overlapping round caps at the joints of a translucent line read as dots
    border: { width: 2.4, color: "#45433f" },
    outline: { width: 5.2, color: "#262626" },
    coast: { width: 2.2, color: "#6a665f" },
    river: { width: 3.0, color: "#6a97b8" },
    lift: 0.005,
  },

  // ---- overlay: tag plates on the left margin, the beat caption bottom-left ----------------------------------------
  legend: {
    x: 64, y: [176, 336], w: 380, nameH: 82, descrH: 46, cap: 50, descrPx: 27, shadow: 14,
    items: [
      { name: "VESKA", descr: "Holds the western hills", tone: "green" },
      { name: "ORLAN", descr: "Holds the eastern range", tone: "orange" },
    ],
  },
  caption: {
    x: 64, y: 934, w: 860, h: 100, cap: 46, capRatio: 0.7, roll: 0.12,
    plate: "#262626", ink: "#ffffff",
  },
  plate: { pxPerM: 1500, capRatio: 0.7, cap: 0.125, pad: 0.07 },

  sound: {
    bed: { gain: 0.34, root: 98, chord: [0, 7, 12, 16, 19], brightness: 820, attack: 1.2, release: 2.0 },
    whoosh: { gain: 0.5 },
    flood: { gain: 0.3 },
    tooth: { gain: 0.34 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "whir", ui: "tick", bed: "pad" },
  motion: [
    "Tag plates slide in from the left frame edge with a fast ease-out; their descriptor lines fade in just after.",
    "The camera pushes in to the valley while its outline draws on at an even speed; the countries dim to their own pale tints.",
    "Each claim floods the valley as a moving front from its own side, spilling along the low floor before the foothills.",
    "A diagonal wipe perpendicular to the stripes resolves the valley into two-colour 45-degree stripes behind a thin amber edge.",
    "Two long plates at the stripe angle slide out of a slot along their own long axis and float above the map with real shadows.",
  ],
};
