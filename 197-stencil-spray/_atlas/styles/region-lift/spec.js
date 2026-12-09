// styles/region-lift/spec.js — STYLE_SPEC for "Region Lift". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: news-explainer map graphics as a physical slab map on a table. A dusty sand-toned land slab (a satellite-image
// stand-in, kept soft and low-frequency) of seven invented countries split by hairline borders, large dim charcoal
// neighbour names set into the land, a navy sea on one side far below the slab's cut coast. The chosen country is a
// separate piece of the slab: its border thickens to terracotta, a cream name plate pops in, then it rises out of the map
// as a thick slab with a cut edge of layered strata (two sand tones) while the rest dims toward its own grey and an amber
// rim marks the dark hole it leaves. Only the lifted piece washes toward cream-white and gains detail the others never get:
// blue rivers that draw on by arc length and town dots that pop. It lowers back flush at the end, detail kept.
// lift-plan.js plans the countries, the relief, the rivers, the towns, the names, every time, the camera and the sound.

export const STYLE_SPEC = {
  id: "region-lift",
  name: "Region Lift",
  description:
    "Lift it out to look closer: a dusty sand-toned slab map of seven invented countries with hairline borders, dim charcoal names set into the land and a navy sea below the cut coast. One country's border thickens to terracotta and a cream name plate pops in; the country then rises out of the map as a thick slab with a layered strata edge while the rest dims and an amber rim marks the hole it leaves. Only the raised piece washes toward cream and gains blue rivers that draw on and town dots that pop; it sets back into its hole with the detail kept. Pad bed, a stone-slide lift, town ticks, a soft seat-in thud.",
  palette: {
    bg: "#c9bfad",
    sandLight: "#e6dfcf",     // pale dust on high ground
    sand: "#d6ccba",          // the dusty sand base
    sandDark: "#bfb196",      // warm low ground
    rock: "#a99c87",          // grey-brown ridges
    cream: "#efe9d6",
    wash: "#f6f1e3",          // the lifted piece washes toward this
    sea: "#1c2230",           // navy sea (the base plate under the land slab)
    shallow: "#2f3d56",
    holeFloor: "#2c303a",     // the floor of the hole (the same base, in shade)
    strataA: "#d8cdb8",
    strataB: "#b39f7f",
    topSoil: "#7d6d55",
    hairline: "#514a40",
    hairlineDim: "#6d6658",
    nameInk: "#2c2925",       // dim charcoal neighbour names
    terracotta: "#c2704c",    // the chosen country (its one hue)
    river: "#3d9bcb",         // rivers on the lifted piece (sky)
    amber: "#e88a1c",         // the one accent: the rim of the hole while the piece is up
    townCore: "#fbf8ef",
    townRing: "#2a2a2a",
    ink: "#262626",
    white: "#ffffff",
  },
  world: {
    background: "#c9bfad",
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
    { id: "sky", type: "hemisphere", color: "#f5f1ea", groundColor: "#b4aa98", intensity: 0.95 },
    {
      // raking sun from the north-west (upper left of the opening shot), about 42 deg up
      id: "sun", type: "directional", color: "#fff5e6", intensity: 2.5, position: [-4.6, 5.2, -3.7], target: [0, 0, 0],
      shadow: { softness: 2.6, mapSize: 4096, extent: 6.2, near: 0.5, far: 24, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#e8eef8", intensity: 0.32, position: [3.5, 3.2, 4.2], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.16, offset: 1.25 },
  },
  camera: { fov: 30, near: 0.1, far: 60, drift: { amp: 0, speed: 0.2 } }, // lift-plan.js camera keys drive it
  text: {
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif', weight: 800, color: "#ffffff", height: 0.12,
    descr: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
  },

  // ---- the map --------------------------------------------------------------------------------------------------
  map: {
    roughness: 0.94,
    shadeExag: 1.8,          // hillshade exaggeration: the lattice normals use 1.8x the true slope (heights unchanged)
    names: { pxPerM: 300, capRatio: 0.7, track: 0.2, strength: 0.46, rect: [-3.3, -2.5, 6.6, 5.0] }, // rect: x0, z0, w, d (m)
    dim: { amount: 0.78, level: 0.6, tint: [1.0, 0.985, 0.96], sea: 0.35 }, // the rest -> its own grey at `level`
    wash: { contrast: 0.55 },             // the piece: keep 55 % of its albedo variation around the wash tone
    holeLip: 0.0015,                      // the land keeps a 1.5 mm lip over the hole edge (no gaps at corners)
    sea: { grat: 1.0, gratLevel: 0.07, gratW: 1.1, shallowW: 0.55 },
  },
  strata: { bandH: 0.07, warp: [0.3, 31.0], wave: [0.012, 2.3, 0.007, 6.1], top: 0.009, aoPiece: 0.18, aoHole: 0.55, aoCoast: 0.45 },
  lines: {
    // level 1 everywhere, dimmed by colour: a translucent line shows dots at its segment joints
    border: { width: 1.7 },
    chosen: { width: [1.7, 6.0] },
    river: { width: [4.0, 3.0] },     // main, tributaries
    rim: { width: 4.2 },
    lift: 0.004,
  },
  plate: { t: 0.018, pxPerM: 1600, cap: 0.128, capRatio: 0.7, tilt: 0.26 }, // size and height: lift-plan.js PLATE
  towns: { ring: 0.036, core: 0.022, capRing: 0.05, capCore: 0.031, h: 0.012, above: 0.006 },

  // ---- overlay: the beat caption bottom-left -----------------------------------------------------------------------
  caption: {
    x: 64, y: 934, w: 820, h: 100, cap: 46, capRatio: 0.7, roll: 0.12,
    plate: "#262626", ink: "#ffffff",
  },

  sound: {
    bed: { gain: 0.36, root: 110, chord: [0, 7, 12, 15, 19], brightness: 860, attack: 1.2, release: 2.0 },
    whoosh: { gain: 0.22 },
    stone: { gain: 0.55 },
    town: { gain: 0.42 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "rumble", ui: "tick", bed: "pad" },
  motion: [
    "Neighbour names fade up one by one while the camera drifts over the crowded map.",
    "The chosen border thickens from a hairline to terracotta and a cream name plate pops in above it.",
    "The chosen country rises out of the slab (moving at once, easing to a hover) while the camera orbits about a quarter turn; the rest dims to its own grey and an amber rim marks the hole.",
    "On the raised piece only, rivers draw from their sources at one even speed and town dots pop in a sweep.",
    "The piece sets back into its hole and lands with a little speed; the region re-brightens with the detail kept.",
  ],
};
