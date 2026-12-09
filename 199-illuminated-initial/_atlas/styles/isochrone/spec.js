// styles/isochrone/spec.js — STYLE_SPEC for "Isochrone" (travel time floods a white architectural town model along its
// roads in five coloured bands). Plain data only: JSON-serializable, no THREE, no window. Importable from Node
// (export-spec.mjs; scene.config.js builds the plan + score from `plan`) and from the browser. Units: metres.
//
// Vertical layout of the model (y up): table -0.36 | plinth top / river bed 0 | water 0.022 | land = road surface 0.06 |
// lot (kerb) tops 0.1 | buildings 0.1 + h. Roads are the land surface between raised lots, so they read as sunken
// channels; the river is a cut through the land with one bridge deck at road level.

export const STYLE_SPEC = {
  id: "isochrone",
  name: "Isochrone",
  description:
    "A clean white architectural town model on a plinth, seen from a raised angle in bright light: white ground, pale grey low blocks with real shadows, roads as sunken channels (one wide diagonal fast road), a glossy blue river with a single bridge, white sphere trees. Travel time from a dropped pin floods outward along the roads as coloured liquid light (yellow, orange, coral, magenta, violet bands of equal travel time) and spills into the lots beside them; the river holds it back until it squeezes over the bridge. At the end every building fills with its band colour. The flood is exact: Dijkstra on a seeded road graph, integer times, read back by a playback clock.",
  palette: {
    bg: "#e9e7e2",
    table: "#dcd8d0",
    plinth: "#f4f3ef",
    plinthBand: "#2b3550",
    land: "#aeb3c0",       // road / ground surface (mid cool grey so streets read before the colour arrives)
    lot: "#fbfaf6",        // kerbed lot tops (white)
    building: "#eeeef1",   // pale grey blocks
    roof: "#f5f5f6",
    water: "#1f6fd1",
    waterDeep: "#174f9e",
    bridge: "#f1f0ec",
    tree: "#fbfbf9",
    pin: "#1d2742",
    pinDot: "#ffffff",
    bands: ["#ffd21a", "#ff8f1f", "#ff5548", "#e02a92", "#7a3fe0"],
    plate: "#1d2742",
    plateEdge: "#ffd21a",
    plateText: "#ffffff",
  },
  world: {
    background: "#e9e7e2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.2,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#dcd8d0", roughness: 0.92, metalness: 0 },
    plinth: { type: "standard", baseColor: "#f4f3ef", roughness: 0.8, metalness: 0 },
    plinthBand: { type: "standard", baseColor: "#2b3550", roughness: 0.6, metalness: 0 },
    riverBed: { type: "standard", baseColor: "#174f9e", roughness: 0.7, metalness: 0 },
    water: { type: "physical", baseColor: "#1f6fd1", roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 },
    bridge: { type: "standard", baseColor: "#f1f0ec", roughness: 0.75, metalness: 0 },
    tree: { type: "standard", baseColor: "#fbfbf9", roughness: 0.85, metalness: 0 },
    pin: { type: "physical", baseColor: "#1d2742", roughness: 0.25, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 },
    pinDot: { type: "standard", baseColor: "#ffffff", roughness: 0.4, metalness: 0, emission: { color: "#ffffff", strength: 0.4 } },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#f4f7ff", groundColor: "#b9b4aa", intensity: 0.62 },
    {
      // low-ish sun from the south-west (front-left of the camera): long shadows to the north-east sell the relief
      id: "key", type: "directional", color: "#fff6e8", intensity: 2.9, position: [-9, 8.5, 6.5], target: [0, 0, 0],
      shadow: { softness: 2.5, mapSize: 4096, extent: 10.5, near: 2, far: 40, bias: -0.0003, normalBias: 0.015 },
    },
  ],
  // field shaders (style.js): how the liquid light looks on each surface
  liquid: {
    roadMix: 1.0,            // road surface -> band colour once wet
    roadEmit: 0.42,          // emissive strength of wet road (band colour)
    frontGlow: 0.9,          // extra emissive at the leading edge
    frontWidth: 0.12,        // bands behind the front over which the glow fades
    frontWhite: 0.45,        // how much the front glow leans to white
    lotMix: 0.72,            // lot tops -> band colour (spill)
    lotEmit: 0.14,
    lapHeight: 0.045,        // m: colour laps the foot of the walls behind the front
    lapMix: 0.55,
    bodyMix: 0.9,           // beat 5: buildings fill with their band colour (base to roof)
    bodyEmit: 0.05,
    rise: 0.55,              // s for a building to fill
    edgeSoft: 0.035,         // bands: soft edge of the front (anti-aliased in the shader too)
  },
  // the town model (the plan) — reach-plan.createReach reads exactly this block
  plan: {
    seed: 171,
    base: { x0: -8, x1: 8, z0: -4.5, z1: 4.5 },
    rows: [-5.05, -3.6, -2.2, -0.75, 0.7, 2.15, 3.6, 5.05],
    west: { cols: [-8.65, -7.4, -6.15, -4.9, -3.65, -2.4, -1.15, 0.1, 1.35] },
    east: { cols: [5.85, 7.1, 8.45] },
    bankOff: 0.95,
    jitter: { x: 0.16, z: 0.13, tilt: 0.025 },
    river: {
      halfWidth: 0.55,
      samples: 10,
      pts: [[3.95, -5.4], [3.6, -3.7], [3.3, -2.0], [3.5, -0.4], [3.85, 1.2], [3.72, 2.8], [3.38, 4.2], [3.3, 5.4]],
    },
    road: { street: 0.2, fast: 0.44, bridge: 0.24 },
    speed: { street: 1.0, fast: 3.2, bridge: 1.0, walk: 0.45 },
    fast: { from: [1.0, 5.25], to: [-8.9, -2.75], snap: 0.32 },
    bridgeRow: 2,
    pin: [5, 4],
    remove: { p: 0.1, seed: 7, keep: [] },
    lots: { minArea: 0.05 },
    build: { seed: 1711, maxSplit: 3, splitLen: 0.72, soloArea: 0.22, gap: 0.07, margin: 0.05, minArea: 0.03, h: [0.14, 0.36], tallP: 0.1, tallK: 1.75 },
    trees: { seed: 5, step: 0.4, jitter: 0.08, clearBridge: 0.42, inset: 0.17, r: [0.07, 0.1] },
    time: {
      // [video t, tau]: numbers are time units (1 = 1 mm of street), { band: k } = k x (one band), { ev, band } = event + offset
      knots: [[2.2, 0], [6.0, { band: 0.62 }], [8.0, { band: 1.15 }], [9.0, { ev: "bridgeW", band: -0.25 }], [10.3, { ev: "bridgeE", band: 0.2 }], [12.0, { band: 5 }], [15, { band: 5.7 }]],
    },
  },
  heights: { table: -0.36, water: 0.022, land: 0.06, lot: 0.1, deck: 0.064 },
  field: { ppm: 96, spill: 1.0 },
  pin: { height: 0.62, head: 0.15, dropFrom: 1.15, dropAt: 0.0, landAt: 0.9, pulses: [1.05, 1.75, 2.45, 3.15, 3.85], pulseDur: 1.1, ringMax: 1.3 },
  caption: {
    x: 470, y: 930, w: 980, h: 96, radius: 22, cap: 50, weight: 800,
    font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    plate: "#1d2742", edge: "#ffd21a", text: "#ffffff",
  },
  post: {
    bloom: { strength: 0.35, radius: 0.4, threshold: 1.25 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 32, near: 0.3, far: 120, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#1d2742", height: 0.4 },
  sound: {
    bed: { gain: 0.5, root: 110, brightness: 900 },
    shimmer: { every: 0.16, gain: 0.05, pitch0: 0.55, pitch1: 1.5 },
    tick: { gain: 0.22 },
    river: { gain: 0.32, root: 330 },
    run: { gain: 0.7, hz: 392, notes: [0, 2, 4, 7, 9] },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "A pin drops onto a junction and pulses; travel time floods out from it along every road as coloured liquid light.",
    "The front is exact: Dijkstra on the road graph, interpolated along each street; a playback clock tau(t) sets the pace.",
    "Behind the front the colour spills off the road into the lots (walking time) and laps the foot of the walls.",
    "The river has one bridge: the flood lines the whole bank, squeezes over the bridge and fans out late on the far side.",
    "Finale: every building fills from its base with the band of its nearest road point, band by band.",
  ],
};
