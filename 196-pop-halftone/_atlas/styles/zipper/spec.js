// styles/zipper/spec.js — STYLE_SPEC for "Zipper". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser.
//
// The look: a giant macro of a metal zipper lying on a bright cutting mat. Chunky polished brass teeth (each with a
// bump on one face and a hollow on the other) clamped on the beaded edges of two indigo woven tapes; a brass slider
// with a flared Y channel, a centre wedge and a hinged pull tab. Warm key light with crisp shadows, shallow depth of
// field. Geometry and timing live in teeth.js (ZIP + the plan); colours, light and shading live here. Units: one
// tooth pitch = 1 (a giant set; the cutting-mat grid is drawn to that scale).

export const STYLE_SPEC = {
  id: "zipper",
  name: "Zipper",
  description:
    "Two rows, one slider: a giant macro of a brass zipper on indigo woven tape, lying on a bright cutting mat. The rows sit half a step apart; a brass slider with a flared Y channel and a centre wedge runs up the tapes and the teeth swing in, hop and seat one by one behind it, each bump dropping into the next tooth's hollow. A cutaway turns the slider's top to a ghost so the wedge and the converging channel are seen at work; the slider backs off and the teeth peel apart, then it closes to the top stops.",
  palette: {
    bg: "#e9efe4",
    mat: "#dce9d6",
    matLine: "#f8fbf5",
    matMajor: "#b9d0b3",
    brass: "#e0ad4a",
    brassDeep: "#b98326",
    indigo: "#27317a",
    indigoLight: "#4352ad",
    indigoDark: "#161c4a",
    ghost: "#fff1c9",
    caption: "#1b2152",
    captionEdge: "#e0ad4a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#e9efe4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.9,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#e2b052", roughness: 0.3, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15 },
    slider: { type: "physical", baseColor: "#e6b55a", roughness: 0.2, metalness: 1, clearcoat: 0.45, clearcoatRoughness: 0.1 },
    wedge: { type: "physical", baseColor: "#d9dde4", roughness: 0.22, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.1 },
    tape: { type: "standard", baseColor: "#9296bf", roughness: 0.88, metalness: 0 },
    mat: { type: "standard", baseColor: "#ffffff", roughness: 0.75, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fffaf0", groundColor: "#b9c9b0", intensity: 1.25 },
    {
      id: "key", type: "directional", color: "#fff0d8", intensity: 2.9, position: [-6, 11, 7], target: [8, 0, 0],
      shadow: { softness: 2.5, mapSize: 4096, extent: 15, near: 1, far: 40, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#dfe8ff", intensity: 0.7, position: [10, 6, -8], target: [8, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.26, radius: 0.3, threshold: 3.0 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  dof: { relativeAperture: 0.0055, maxblur: 0.006 },
  camera: { fov: 32, near: 0.1, far: 120, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.4 },

  // ---- surfaces ----------------------------------------------------------------------------------------------------
  matTex: { size: 1024, cells: 4, cellWorld: 1, line: 0.055, majorEvery: 4, majorLine: 0.09, size_world: 90 },
  weave: { size: 256, threads: 5, perUnit: 1.0, bump: 0.035, warp: "#232a66", weft: "#2a3274", hiWarp: "#3a4795", hiWeft: "#36418a", edge: "#0f1334" },
  tape: { segX: 300, xFrom: -5, xTo: 26 },
  glint: { gain: 0.9, width: 0.35 },
  guides: { x0: 5, x1: 13, color: "#1b2152", opacity: 0.9, width: 0.085, dash: 0.17, gap: 0.11, perLine: 14, inset: 0.08, y: 0.02 },
  ghost: { opacity: 0.16, edge: "#fff6d8", edgeLevel: 1.0 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 912, w: 920, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1b2152", edge: "#e0ad4a", ink: "#ffffff", tooth: "#e0ad4a", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.55, root: 98, chord: [0, 7, 12, 16, 21], brightness: 850, attack: 1.0, release: 2.0 },
    tooth: { gain: 0.36 },
    seatSlow: { gain: 0.55 },
    run: { gain: 0.1 },
  },
  sfx: { enter: "whoosh", exit: "whoosh", move: "whir", land: "click", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "The slider's throat position is a key plan; every tooth pose is a closed form of its distance ahead of the throat.",
    "Ahead of the slider the rows spread as M(1 - exp(-(d/lambda)^2)); behind it they sit on the centre line, interlocked.",
    "Each tooth hops and tilts its head over its neighbour in the last stretch of the channel, then drops into the hollow (art-directed).",
    "One click per tooth crossing, solved from the same plan; a cutaway ghosts the slider top so the wedge is seen at work.",
  ],
};
