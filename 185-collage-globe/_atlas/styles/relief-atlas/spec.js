// styles/relief-atlas/spec.js — STYLE_SPEC for "Relief Atlas" (style 176). Plain data only: JSON-serializable, no THREE,
// no window. Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a pale paper-grey atlas sheet with soft mottled blotches and a faint curved graticule. One invented island
// stands a few centimetres proud of the paper as crisp shaded relief (cream, lit by a low sun from the upper left,
// thin dark coast edge, hairline cast shadow). A near-black border with a pale casing draws coast to coast and ends in
// white beads; each side then takes one tint laid under the light (terracotta north, slate navy south) so the relief
// still shows; two-scale white condensed caps float above the relief with soft shadows. One amber pulse at the end.
// atlas-plan.js plans the land, the border, every time, the camera and the sound cues.

export const STYLE_SPEC = {
  id: "relief-atlas",
  name: "Relief Atlas",
  description:
    "One line, two sides: an invented island in crisp shaded relief stands proud of a pale paper-grey atlas sheet with a faint graticule. A near-black border draws coast to coast at an even speed, following the mountain crest and then a river valley, and lands on a white bead at each coast; the north cross-fades to terracotta and the south to slate navy with the relief showing through, two-scale condensed caps float up over each side, and the line pulses once in amber. Soft pad, a pencil scratch while the line draws, bead ticks, low swells per tint, one amber chime.",
  palette: {
    bg: "#d9d7d2",
    paper: "#dcdad5",
    land: "#efe9d6",
    coastEdge: "#2b2b2b",
    north: "#c2704c",
    south: "#3f5266",
    border: "#1c1c1c",
    casing: "#f6f2e6",
    bead: "#ffffff",
    beadRing: "#262626",
    amber: "#e88a1c",
    amberPale: "#f3c27a",
    river: "#5d7e98",
    labelInk: "#ffffff",
    labelShadow: "#141414",
    plate: "#2a2a2a",
    plateInk: "#efe9d6",
    chip: "#d6ccba",
    chipInk: "#262626",
  },
  world: {
    background: "#d9d7d2",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bead: { type: "standard", baseColor: "#ffffff", roughness: 0.45, metalness: 0, emission: { color: "#ffffff", strength: 0.35 } },
    beadRing: { type: "standard", baseColor: "#262626", roughness: 0.6, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f4f2ee", groundColor: "#c9c4ba", intensity: 1.05 },
    {
      id: "sun", type: "directional", color: "#fffaf3", intensity: 3.6, position: [-6.5, 7.4, -6.0], target: [0, 0, 0.1],
      shadow: { softness: 2.0, mapSize: 4096, extent: 4.3, near: 0.5, far: 30, bias: -0.0003, normalBias: 0.01 },
    },
  ],
  post: {
    vignette: { darkness: 0.14, offset: 1.3 },
  },
  camera: { fov: 30, near: 0.1, far: 80, drift: { amp: 0, speed: 0.2 } }, // the planner's camAt(t) drives the camera
  text: { font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif', weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the map surface (one shader on the relief grid and the outer sheet) -------------------------------------
  map: {
    blotch: { size: 512, cells: 5, amp: 0.045, perMetre: 0.16, seed: 1766 },  // soft drafting-paper mottling
    landBlotch: 0.55,          // share of the mottling that shows through the land
    edgeWidth: 1.3,            // coast edge line (px)
    edgeDark: 0.9,
    graticule: { pole: 17.0, rStep: 0.95, thetaStep: 0.066, width: 1.0, paper: 0.11, land: 0.06 },
    shadowK: 0.5,             // label shadow strength
    river: { w0: 1.2, w1: 2.8, level: 0.9 },  // printed river width (px) at the col and at the mouth
    // tint albedos: chosen so the LIT relief lands near the palette swatches (terracotta #c2704c reads too orange when
    // its own hex is lit by the low sun, so the albedo is a little pinker and greyer); x tintLift
    tintAlbedo: ["#c47c62", "#3f5266"],
    tintLift: [1.0, 1.28],
  },
  // ---- the border ------------------------------------------------------------------------------------------
  border: { width: 6, casing: 12, casingLevel: 0.9, bias: 0.02, pulseWidth: 9, pulseCasing: 21, nib: 0.024 },
  bead: { r: 0.046, ring: 0.066 },
  // ---- the floating labels (planner sets text, size and place) -----------------------------------------------
  labels: { pxPerMetre: 420, shadow: { offset: [0.05, 0.065], blur: 0.028, texPerMetre: 150 } },

  // ---- overlay caption (bottom-left over open sea, fixed plate; cap height 40 px = 3.7 % of 1080) -----------
  caption: {
    x: 100, y: 926, w: 860, h: 96, cap: 40, capRatio: 0.7, chip: 60,
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif', weight: 800, track: 1.5,
    plate: "#2a2a2a", ink: "#efe9d6", chipFill: "#d6ccba", chipInk: "#262626", roll: 0.26,
  },

  sound: {
    bed: { gain: 0.46, root: 98, chord: [0, 7, 12, 15, 19], brightness: 820, attack: 1.6, release: 2.4 },
    scratch: { gain: 0.6 },
    bead: { gain: 0.62 },
    swell: { gain: 0.5 },
    chime: { gain: 0.62 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "A low sun swings from the west to the north-west while the camera drifts in: the relief rakes into view.",
    "The camera drops into a low pass while a near-black border draws coast to coast at an even speed over the terrain.",
    "White beads pop where the line meets each coast.",
    "Each side cross-fades to its one tint in about a second; its label fades up with a small rise above the relief.",
    "The camera lifts to the whole island and the border pulses once in amber.",
  ],
};
