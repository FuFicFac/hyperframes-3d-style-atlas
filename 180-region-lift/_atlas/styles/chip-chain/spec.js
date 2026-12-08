// styles/chip-chain/spec.js — STYLE_SPEC for "Chip Chain" (news-explainer map graphics: numbered step chips pop into
// tinted outlined boxes hovering over a charcoal slab map; a rule and an elbowed arrow hop between the regions).
// Plain data only: JSON-serializable, no THREE, no window. Importable from Node (export-spec.mjs; the demo's
// scene.config.js builds the plan + score from `plan`) and from the browser. Units: metres; x east, z south, y up.
//
// Vertical layout: sea top 0 | land top (each region an extruded slab with a lit coast wall) 0.24 |
// hovering diagram layer 1.15 (box fills, rules, arrowheads) | chips 1.19-1.27 | pictogram badges 1.31.

export const STYLE_SPEC = {
  id: "chip-chain",
  name: "Chip Chain",
  description:
    "News-explainer map graphics as a physical model: a charcoal slab map of invented coasts (graphite land a few centimetres proud of a navy-charcoal sea, faint hillshade, a lit coast wall, hairline borders). Over four coastal regions, thin-outlined rectangles hover a metre above the map, tinted about 15 % in that region's one hue, each with its name in small heavy condensed caps at the top and a soft shadow on the land below. Inside them, round cream chips pop in with a small overshoot, each with a big step numeral in the region's hue, a white line pictogram on a dark badge overlapping its rim and a small white caption beneath. A thin white rule draws through the chips at an even speed and leaves each box as a right-angle route over the sea that ends in a solid arrowhead at the next box; boxes the story has left dim to a third and stay. Finale: an amber light runs the whole chain once, the boxes re-light in order, and the chain glows as one path.",
  palette: {
    bg: "#1d222c",
    sea: "#263041",          // deep water (navy charcoal)
    shelf: "#3a4962",        // shallow water hugging every coast
    land: "#5b5a55",         // graphite land top (multiplied by the baked hillshade)
    wall: "#77746c",         // the coast wall (slab thickness)
    coastLine: "#77756e",    // hairline along every coast
    border: "#2a2a2a",       // hairline region borders (darker than the land)
    rule: "#f3f0e7",         // the chain rule and arrowheads
    chip: "#efe9d6",         // cream chip face
    chipEdge: "#bdb59d",
    badge: "#262626",
    icon: "#ffffff",
    caption: "#f6f4ee",      // chip captions (white caps)
    amber: "#e88a1c",        // the one accent: the finale path
    plate: "#efe9d6",        // beat caption plate (cream) ...
    plateText: "#262626",    // ... with charcoal heavy condensed caps
    hues: { sky: "#3d9bcb", terracotta: "#c2704c", sage: "#689868", coral: "#f0645a" },
  },
  world: {
    background: "#1d222c",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    sea: { type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0 },
    land: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
    wall: { type: "standard", baseColor: "#77746c", roughness: 0.85, metalness: 0 },
    chipSide: { type: "standard", baseColor: "#bdb59d", roughness: 0.6, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#eef2ff", groundColor: "#4a4640", intensity: 1.0 },
    {
      // key from the north-west (upper left of frame), so the hovering boxes drop their shadows down-right of themselves
      id: "key", type: "directional", color: "#fff4e4", intensity: 2.9, position: [-12, 14, -10], target: [0, 0, 0],
      shadow: { softness: 4, mapSize: 4096, extent: 19, near: 2, far: 60, bias: -0.0004, normalBias: 0.02 },
    },
    // a weak front fill (no shadow) so the camera-facing coast walls read as slab thickness
    { id: "front", type: "directional", color: "#dfe6ff", intensity: 0.55, position: [2, 6, 14], target: [0, 0, 0] },
  ],
  shadowIntensity: 0.8,      // light.shadow.intensity of the key (r181): how dark the hovering layer's shadows fall
  // ---------------------------------------------------------------- the plan (chain-plan.createChain reads exactly this)
  plan: {
    seed: 181,
    rect: { x0: -20, x1: 20, z0: -12.5, z1: 11.5 },
    heights: { land: 0.24, layer: 1.15 },
    coast: { levels: 5, amp: 0.26, decay: 0.72, maxDisp: 1.1 },
    borderFractal: { levels: 4, amp: 0.16, decay: 0.75, maxDisp: 0.45 },
    field: {
      ppm: 24,
      light: [-0.55, 0.62, -0.55],       // hillshade light: from the north-west, up
      relief: { freq: 0.34, octaves: 5, base: 0.4, ridge: 0.5, height: 0.7, coastRamp: 2.2 },
      shadeRange: [0.74, 1.26],
      shelf: 1.7,                        // m of lighter shallow water off every coast
      seaTone: 0.12,
    },
    // coarse coast outlines (x, z), refined by seeded midpoint displacement; regions split along seeded borders
    lands: [
      {
        id: "west", region: "W",
        outline: [[-34, -24], [-15, -24], [-14.2, -15], [-13.4, -11.4], [-11.6, -8.9], [-9.4, -8.1], [-7.4, -7.6], [-6.4, -6.4], [-6.1, -4.6], [-6.7, -2.8], [-8.3, -1.6], [-7.0, -0.2], [-5.2, 0.7], [-4.2, 2.3], [-4.3, 4.4], [-5.3, 6.2], [-7.6, 7.2], [-10.2, 8.4], [-11.6, 9.6], [-13.6, 13], [-15, 24], [-34, 24]],
        splits: [
          { poly: "W", from: [-13.3, -11.6], to: [-11.7, 9.7], via: [[-12.9, -5.5], [-12.5, 2.5]], parts: { W0: [-22, 0], AD: [-8.5, 0] } },
          { poly: "AD", from: [-8.3, -1.6], to: [-12.6, -0.6], via: [[-10.4, -0.9]], parts: { A: [-9, -4.5], D: [-7, 4] } },
        ],
      },
      {
        id: "north", region: "N",
        outline: [[-5.2, -24], [-4.9, -13], [-4.7, -9.6], [-4.3, -7.6], [-3.85, -6.0], [-3.7, -4.4], [-2.7, -3.2], [-1.0, -2.7], [0.9, -2.9], [2.3, -3.6], [2.9, -5.1], [2.6, -6.8], [3.1, -8.6], [3.4, -13], [4.2, -24]],
        splits: [{ poly: "N", from: [-4.6, -8.9], to: [3.0, -8.3], via: [[-0.8, -9.0]], parts: { N0: [0, -14], B: [-0.5, -5] } }],
      },
      {
        id: "east", region: "E",
        outline: [[11.0, -24], [12.4, -14], [13.0, -8.5], [12.6, -5.6], [11.4, -3.9], [9.9, -2.5], [8.2, -1.3], [7.2, 0.3], [6.9, 2.2], [7.5, 4.0], [8.8, 5.4], [9.4, 7.4], [10.8, 9.6], [12.6, 13], [13.5, 24], [34, 24], [34, -24]],
        splits: [{ poly: "E", from: [11.6, -4.1], to: [10.0, 8.4], via: [[13.6, -1.2], [13.9, 3.6], [12.0, 6.6]], parts: { C: [9, 1.5], E0: [22, 0] } }],
      },
      {
        id: "south", region: "S",
        outline: [[-2.2, 24], [-2.0, 10.4], [-0.6, 8.9], [1.4, 8.1], [3.6, 8.2], [5.4, 9.2], [6.3, 11], [6.6, 24]],
      },
    ],
    isles: [{ c: [4.0, -0.9], r: 0.8 }, { c: [4.9, 4.7], r: 0.55 }, { c: [-1.6, 5.9], r: 0.62 }, { c: [6.2, -7.8], r: 0.6 }, { c: [-0.4, 1.2], r: 0.42 }],
    // boxes: one per region, hovering at heights.layer; chips sit in a row on the box's chip line
    box: { d: 2.7, w1: 2.5, pitch: 2.0, chipZ: -0.05 },
    boxes: [
      { id: "A", region: "A", name: "ELDRIM", hue: "sky", c: [-9.0, -4.2], chips: [{ n: 1, label: "DESIGN", icon: "pencil" }] },
      { id: "B", region: "B", name: "TASKEN", hue: "terracotta", c: [-0.8, -5.2], chips: [{ n: 2, label: "PARTS", icon: "gear" }, { n: 3, label: "BUILD", icon: "box" }] },
      { id: "C", region: "C", name: "ORLUNA", hue: "sage", c: [8.8, 1.5], chips: [{ n: 4, label: "TEST", icon: "flask" }] },
      { id: "D", region: "D", name: "PELMAR", hue: "coral", c: [-6.8, 3.6], chips: [{ n: 5, label: "SHIP", icon: "tick" }] },
    ],
    // rule pieces in chain order. knots: [t, fraction of the piece | { m: metres }], linear between = even speed.
    // owner = the box whose strength (dimming) the piece follows. head = an arrowhead rides the tip and rests at the end.
    pieces: [
      { id: "A_in", owner: "A", box: "A", path: [1, "E"], knots: [[1.0, 0], [1.25, 1]] },
      { id: "R_AB", owner: "B", route: { from: ["A", "E"], to: ["B", "W"], viaX: -5.0 }, head: true, knots: [[1.25, 0], [2.92, 1]] },
      { id: "B_in", owner: "B", box: "B", path: ["W", 2, 3, "E"], knots: [[3.85, 0], [4.45, 1]] },
      { id: "R_BC", owner: "C", route: { from: ["B", "E"], to: ["C", "E"], viaX: 11.2 }, head: true, knots: [[4.45, 0], [5.1, { m: 3.2 }], [6.0, { m: 3.2 }], [7.6, 1]] },
      { id: "C_in", owner: "C", box: "C", path: ["E", 4, "W"], knots: [[8.15, 0], [8.55, 1]] },
      { id: "R_CD", owner: "D", route: { from: ["C", "W"], to: ["D", "E"], viaX: 1.5 }, head: true, knots: [[8.55, 0], [8.95, { m: 2.4 }], [9.0, { m: 2.4 }], [10.45, 1]] },
      { id: "D_in", owner: "D", box: "D", path: ["E", 5], knots: [[11.0, 0], [11.2, 1]] },
    ],
    time: {
      boxOn: { A: 0.0, B: 2.95, C: 7.62, D: 10.48 }, boxFade: 0.42,
      pops: [0.5, 3.2, 3.5, 7.85, 10.7], popDur: 0.38, overshoot: 2.2,
      dim: { A: 3.2, B: 7.75, C: 10.65 }, dimDur: 0.8, dimTo: 0.32,
      sweep: [12.1, 14.0], relightDur: 0.35,
    },
  },
  // ---------------------------------------------------------------- the hovering layer (style.js)
  layer: {
    fill: 0.17,              // box tint opacity at full strength
    outlinePx: 2.6,
    rulePx: 2.6,
    amberPx: 6,
    amberLevel: 2.6,         // HDR multiplier on the amber finale line (bloom picks it up)
    hueLine: 1.25,           // HDR multiplier on box/region outlines
    regionPx: 2.3,
    regionTint: 0.022,       // emissive hue on a lit region's land
    chip: { r: 0.56, th: 0.08, lift: 0.04, badgeR: 0.22, badgeAt: [0.43, -0.4], badgeLift: 0.06, captionZ: 0.86, captionCap: 0.2 },
    nameCap: 0.25, nameZ: 0.33, nameLighten: 0.25,
    arrow: { len: 0.5, half: 0.2 },
  },
  font: {
    heavy: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif',
    heavyWeight: 800,
    regular: '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif',
  },
  caption: { x: 560, y: 924, w: 800, h: 92, cap: 56, weight: 800, tab: 16 },
  post: {
    bloom: { strength: 0.55, radius: 0.45, threshold: 1.0 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.5, far: 200, drift: { amp: 0, speed: 0.3 } },
  text: { font: "display", weight: 800, color: "#f6f4ee", height: 0.25 },
  sound: {
    bed: { gain: 0.55, root: 98, brightness: 800 },
    pop: { gain: 0.42, scale: [0, 2, 4, 7, 9], hz: 392, marimba: 0.34 },
    draw: { gain: 0.11 },
    cross: { gain: 0.42 },
    land: { gain: 0.3 },
    chord: { gain: 0.36, hz: 196, notes: [0, 4, 7, 11, 14] },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "A box fades in over its region (outline strokes round, tint rises, name appears) and its chips pop with a small overshoot.",
    "A thin rule draws through the chips at an even speed, leaves the box and runs a right-angle route over the sea; an arrowhead rides its tip and rests at the next box.",
    "When the story moves on, the box it left (tint, outline, chips, rules) dims to a third and stays as context.",
    "Finale: an amber light runs the whole chain once at an even speed; each box re-lights as it passes; the chain glows as one path.",
  ],
};
