// styles/choropleth-ring/spec.js — STYLE_SPEC for "Choropleth Ring". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: news-explainer map graphics built as a physical table model. A charcoal slab is the sea; one invented
// continent sits on it as exactly forty separate low tiles in mid-grey, hairline gaps between them, faint relief on top
// and a light rim on every edge. Affected tiles rise a little and take a flat fill: ochre for the first wave,
// khaki-yellow for the second. In the open sea a thin white ring floats above the slab: a small all-caps label, a large
// heavy numeral and forty segments around the rim, one per region, lit as the tiles turn. A smaller dim ring beside it
// keeps the previous figure; a small SAMPLE tag sits under the main ring. spread-plan.js plans the land, the forty
// regions, their adjacency graph, both breadth-first waves (12 then 20), every time, the camera keys and the sound cues.

export const STYLE_SPEC = {
  id: "choropleth-ring",
  name: "Choropleth Ring",
  description:
    "Same map, bigger number: an invented continent of exactly forty grey region tiles on a charcoal slab fills in two coloured waves (ochre, then khaki-yellow) that travel tile to tile along the region graph, while a white counter ring floating over the sea counts up in step, one segment per region; then the first figure slides into a smaller dim ring and the main ring shows the new total. Pad bed, a soft rising tick per tile, a chime when each count lands, a low swell at the swap.",
  palette: {
    bg: "#2a2a2a",
    slab: "#454545",         // the sea (charcoal; renders about #2e2e2e under the lights and vignette)
    slabEdge: "#232323",
    tile: "#949492",         // unaffected regions (mid-grey)
    tileSide: "#6c6c6a",
    ochre: "#c68e58",        // wave one
    khaki: "#cac46c",        // wave two (lighter, more yellow: never confused with the ochre)
    accent: "#ece898",       // pale yellow: the one accent, kept for the new total
    ringWhite: "#f2f0ea",
    ringFace: "#353535",
    segOff: "#4c4c4c",
    paper: "#e4e3df",        // caption plate
    ink: "#262626",
    sampleTag: "#cfcdc9",
    white: "#ffffff",
  },
  world: {
    background: "#2a2a2a",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.1,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {},
  lights: [
    { id: "sky", type: "hemisphere", color: "#f1f1ef", groundColor: "#555555", intensity: 0.78 },
    {
      // key light from the upper left of the frame (north-west of the map): tile walls and rings cast to the south-east
      id: "sun", type: "directional", color: "#fffaf3", intensity: 2.35, position: [-5.5, 5.6, -4.8], target: [-0.3, 0, 0.1],
      shadow: { softness: 1.6, mapSize: 4096, extent: 5.8, near: 0.5, far: 26, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#eef1f6", intensity: 1.05, position: [1.2, 2.4, 6.5], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.2, offset: 1.25 },
  },
  camera: { fov: 30, near: 0.2, far: 60, drift: { amp: 0, speed: 0.2 } }, // spread-plan.js camera keys drive it
  text: {
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif', weight: 800, color: "#ffffff", height: 0.12,
    descr: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
  },

  // ---- the slab and the tiles -------------------------------------------------------------------------------------
  slab: { mottle: 0.05, mottleScale: 1.6, grat: { every: 1.0, level: 0.06, width: 1.1 }, roughness: 0.92 },
  tiles: {
    roughness: 0.86,
    rim: { width: 0.016, level: 0.32 },    // light rim along every top edge (m, + brightness)
    flashRim: { width: 0.03, level: 0.55 },// the rim of a tile that just turned
    wallDark: 0.95,                        // wall albedo factor (top of the wall) ...
    wallFoot: 0.72,
    wallGlow: 0.2,                         // walls never go black (gap interiors at the coast)                        // ... and at its foot
    dimTo: 0.92,                           // dimmed fills move toward their own grey (times this) ...
    dimMix: 0.34,                          // ... this far at the deepest dim
  },

  // ---- the rings ---------------------------------------------------------------------------------------------------
  ring: {
    facePx: 1024,
    label: "REGIONS", labelCap: 0.085, labelY: 0.4,      // fractions of R for Y; metres for cap
    numCap: 0.33, numY: -0.02,
    plusCap: 0.13, plusY: -0.48,
    smallLabel: "BEFORE", smallLabelCap: 0.075, smallLabelY: 0.42, smallNumCap: 0.2, smallNumY: -0.04,
    stroke: 0.012,          // white outer ring line (fraction of R)
    sampleCap: 0.06,
    shadow: { opacity: 0.55, soft: 0.22 },
  },

  // ---- overlay: the beat caption bottom-left -----------------------------------------------------------------------
  caption: {
    x: 96, y: 918, w: 820, h: 96, cap: 44, capRatio: 0.7, roll: 0.12,
    plate: "#e4e3df", ink: "#262626",
  },

  sound: {
    bed: { gain: 0.36, root: 110, chord: [0, 7, 12, 15, 19], brightness: 760, attack: 1.4, release: 2.2 },
    tick: { gain: 0.5 },
    note: { gain: 0.16, base: 262 },
    chime: { gain: 0.46 },
    whoosh: { gain: 0.32 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "chime", emphasis: "riser", ui: "tick", bed: "pad" },
  motion: [
    "The camera drifts and pushes slowly (a few per cent), toward each wave's seed region, then pulls back to the wide.",
    "A wave travels along the region graph: each tile rises 5 cm with a short ease-out and cross-fades from grey to its wave's flat colour, a light rim flaring on its edge.",
    "The ring counts in step with the tiles: its numeral steps and pulses and one of its forty rim segments lights per region.",
    "At the swap the old figure slides out of the main ring on an arc into a smaller ring beside it and dims; \"+20\" rises into the main slot and folds shut, and the new total opens out of the fold in the accent colour.",
    "Earlier colour is dimmed toward its own grey while the next wave runs, never removed, and comes back for the final wide.",
  ],
};
