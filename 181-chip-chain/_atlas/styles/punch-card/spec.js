// styles/punch-card/spec.js — STYLE_SPEC for "Punch Card". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser.
//
// The look: cream card stock laced into a chain, running over a glowing light table and a brass-and-maple reader
// with a row of spring needles; above it a rack of eight colour-coded lifting hooks on a brass griffe; in front, a
// narrow strip woven on the bench whose eight warp columns wear the same eight colours. Bright workshop daylight,
// crisp shadows, warm wood. Geometry and timing live in cards.js (CARD + the plan); colours, light and shading here.

export const STYLE_SPEC = {
  id: "punch-card",
  name: "Punch Card",
  description:
    "Holes that give orders: a chain of cream punched cards feeds over a glowing light table into a brass-and-maple reader. A row of spring needles falls on each card; where there is a hole a needle drops through, where there is card it stops. Each dropped needle sends a coloured pulse up to its own colour-coded hook, and the griffe lifts exactly those hooks. One card, one row: a narrow strip on the bench grows a line per card until a diamond motif resolves.",
  palette: {
    bg: "#efe7d8",
    wall: "#f3ecdf",
    card: "#f3e7c9",
    cardEdge: "#d9c79e",
    brass: "#d9a441",
    maple: "#e6c48f",
    steel: "#c9ced6",
    weft: "#f6eedb",
    glow: "#fff4d6",
    cols: ["#e5484d", "#f2862e", "#f2c014", "#3fb950", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"],
    caption: "#1f2a44",
    captionEdge: "#d9a441",
    captionInk: "#ffffff",
  },
  world: {
    background: "#efe7d8",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.75,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    card: { type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0 },
    brass: { type: "physical", baseColor: "#e0ad4d", roughness: 0.28, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15 },
    steel: { type: "physical", baseColor: "#d6dbe2", roughness: 0.22, metalness: 1, clearcoat: 0.2, clearcoatRoughness: 0.1 },
    maple: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
    bench: { type: "standard", baseColor: "#ffffff", roughness: 0.7, metalness: 0 },
    wall: { type: "standard", baseColor: "#f3ecdf", roughness: 0.95, metalness: 0 },
    cavity: { type: "standard", baseColor: "#3a2a1e", roughness: 0.95, metalness: 0 },
    plastic: { type: "physical", baseColor: "#ffffff", roughness: 0.32, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15 },
    cloth: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
    glow: { type: "standard", baseColor: "#fff6df", roughness: 0.6, metalness: 0, emission: { color: "#fff1cf", strength: 2.6 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fffaf0", groundColor: "#d9c4a2", intensity: 1.3 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 2.7, position: [-9, 16, 12], target: [0, 2, 0],
      shadow: { softness: 2.2, mapSize: 4096, extent: 17, near: 1, far: 60, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#e3ebff", intensity: 0.65, position: [12, 7, 6], target: [0, 3, 0] },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.35, threshold: 2.2 },
    vignette: { darkness: 0.12, offset: 1.2 },
  },
  camera: { fov: 32, near: 0.2, far: 160, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.4 },

  // ---- surfaces ----------------------------------------------------------------------------------------------------
  benchTex: { size: 1024, boards: 6, seed: 31, dark: "#c99a63", mid: "#dfba88", light: "#f1d8ad", contrast: 0.32, repeatPerUnit: 1 / 16 },
  mapleTex: { size: 512, boards: 3, seed: 12, dark: "#d4a565", mid: "#e7c48c", light: "#f6dcae", contrast: 0.3 },
  cardTex: { size: 512, base: "#f3e7c9", fiber: 0.05, grain: 0.03, seed: 5, perUnit: 0.25 },
  cardPrint: { line: "#c7b48a", tick: 0.06 },
  lightTable: { z0: -10.5, z1: -2.3, y: 1.55, level: 1.0 },
  holeGlow: { gain: 1.0 },
  link: { radius: 0.065, glow: 3.0, bead: 0.13 },
  hookGlow: 0.9,
  weave: { cellPx: 72, ribs: 4, weft: "#f6eedb", weftShade: "#e2d4b4", warpShade: 0.72, bump: 0.6 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 916, w: 920, h: 100, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1f2a44", edge: "#d9a441", ink: "#ffffff", card: "#f3e7c9", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.6, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.0, release: 2.0 },
    step: { gain: 0.56 },
    needle: { gain: 0.4 },
    note: { gain: 0.28 },
    scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
  },
  sfx: { enter: "whoosh", exit: "whoosh", move: "whir", land: "clack", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "The chain advances in eased steps of one card; every card is a rigid chord on an exact arclength path (top run, quarter turn, drop).",
    "All needles fall together (inQuad); a needle over a hole drops through, one over card stops on it.",
    "A coloured pulse climbs from each dropped needle to its own hook; the griffe rises and carries exactly those hooks.",
    "Each card beats one row into the strip; the cloth slides forward one row per card until the motif is complete.",
  ],
};
