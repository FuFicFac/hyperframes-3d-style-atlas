// styles/ticker-tape/spec.js — STYLE_SPEC for "Ticker Tape". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (toy scale ~1.5x).
//
// The look: a brass stock-ticker under a glass bell on a mahogany plinth, standing on a dark green leather desk in
// daylight. A cream paper tape runs from a reel, under a brass type wheel that stamps violet 5x7 letters, out through a
// slot in the glass, along a brass reading bar, over a roller and down into a wire basket heaped with yesterday's tape.
// Signal pulses run along a cloth-covered wire into the plinth; the coils twitch on every letter.

export const STYLE_SPEC = {
  id: "ticker-tape",
  name: "Ticker Tape",
  description:
    "News by the inch: a brass ticker machine under a glass bell on a green leather desk in daylight. Glowing pulses run down a cloth wire into the plinth, the coils twitch, a brass type wheel spins, stops and stamps one violet letter at a time onto a cream paper tape that never stops; the printed words stream along a brass reading bar, over a roller and into a wire basket heaped with metres of earlier tape. Glyph-atlas lettering (5x7 cells), one draw for the whole tape, a closed-form heap that grows at its newest end. Stamp clacks, wheel ticks, a motor hum, a warm pad.",
  palette: {
    bg: "#e9dcc0",
    desk: "#2e6a4c",
    deskEdge: "#1d4733",
    tooling: "#c9a457",
    wall: "#efe3c6",
    brass: "#d6ab52",
    brassDark: "#8a6526",
    mahogany: "#6e2f1c",
    paper: "#f6ecd2",
    paperEdge: "#d9c79d",
    ink: "#24145e",
    copper: "#c06a32",
    steel: "#3b4048",
    wire: "#4a2c1c",
    pulse: "#ffb347",
    pulseCore: "#fff1c4",
    caption: "#f6ecd2",
    captionEdge: "#8a6526",
    captionInk: "#2a1a63",
  },
  world: {
    background: "#e9dcc0",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.7,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#d6ab52", roughness: 0.3, metalness: 1, clearcoat: 0.25, clearcoatRoughness: 0.2 },
    brassDark: { type: "physical", baseColor: "#a57a32", roughness: 0.42, metalness: 1 },
    mahogany: { type: "physical", baseColor: "#ffffff", roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18 },
    steel: { type: "standard", baseColor: "#4a515c", roughness: 0.35, metalness: 0.85 },
    copper: { type: "standard", baseColor: "#c06a32", roughness: 0.38, metalness: 0.9 },
    wall: { type: "standard", baseColor: "#efe3c6", roughness: 0.95, metalness: 0 },
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    deskEdge: { type: "standard", baseColor: "#5a2a18", roughness: 0.45, metalness: 0 },
    basket: { type: "standard", baseColor: "#2c2c30", roughness: 0.4, metalness: 0.8 },
    paperRoll: { type: "standard", baseColor: "#f3e7c9", roughness: 0.85, metalness: 0 },
    felt: { type: "standard", baseColor: "#1f3d2c", roughness: 0.95, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#eef3ff", groundColor: "#5d6a48", intensity: 1.0 },
    {
      id: "sun", type: "directional", color: "#fff0d8", intensity: 2.0, position: [-1.6, 2.6, 1.9], target: [-0.3, 0.1, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 1.5, near: 0.5, far: 8, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#dfe8ff", intensity: 0.7, position: [2.2, 1.4, 2.2], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.3, threshold: 3.5 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.03, far: 20, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#2a1a63", height: 0.05 },

  // ---- the set -------------------------------------------------------------------------------------------------
  room: { deskW: 4.2, deskD: 2.6, deskT: 0.04, wallZ: -0.95, wallW: 6, wallH: 3,
    border: { inset: 0.12, width: 0.012 } },

  // ---- the tape ---------------------------------------------------------------------------------------------------
  tape: {
    glyphV: 0.0322,        // atlas cell height across the tape (m); cell width = pitch
    cellPx: [72, 88],      // atlas cell (10 px per 5x7 dot)
    inkSpread: 0.62,       // dot size vs cell (>= .5 joins neighbours into strokes)
    inkMottle: 0.16,       // ink density variation
    fibre: 0.05,           // paper fibre contrast
    edgeShade: 0.18,       // darker tape edges (reads as paper thickness)
    fresh: 0.25,           // fresh-ink darkness right after the stamp (s)
    env: 0.3,              // environment reflection on the matte paper (more washes the ink out)
  },
  // ---- the wire ---------------------------------------------------------------------------------------------------
  wire: { radius: 0.0085, pulseLevel: 9, pulseSoft: 0.4 },

  // ---- overlay caption (bottom-left, fixed tape-strip plate; cap height 40 px = 3.7 % of 1080) ----------------------
  caption: {
    x: 84, y: 922, w: 900, h: 96, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#f6ecd2", edge: "#8a6526", ink: "#2a1a63", hole: "#d9c79d", slide: 0.34,
  },

  sound: {
    bed: { gain: 0.56, root: 110, chord: [0, 7, 12, 16, 19], brightness: 850, attack: 1.2, release: 2.0 },
    hum: { gain: 0.1 },
    stamp: { gain: 0.36 },
    spin: { gain: 0.07 },
    pulse: { gain: 0.05 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "paper", emphasis: "chime", ui: "clack", bed: "pad" },
  motion: [
    "Signal pulses (one per letter, length from the letter) run down the wire and arrive just before each stamp.",
    "The armature twitches toward the coils; the type wheel spins forward to the next letter, stops, and the platen presses the tape up against it.",
    "The tape moves at one constant speed; each letter appears under the wheel and rides away downstream.",
    "Landed tape never moves: the heap is a closed-form curve of the paper coordinate, growing at its newest end.",
  ],
};
