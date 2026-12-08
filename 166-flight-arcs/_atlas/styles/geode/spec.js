// styles/geode/spec.js — STYLE_SPEC for "Geode". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a dull, knobbly grey-brown nodule on a bright birch geology bench with a cold chisel and a folding loupe.
// It splits along a seam: the cut face shows a weathered rind, a banded agate ring (milky, blue-grey and lavender
// bands that follow the hollow) and a hollow lined with violet amethyst points whose facets throw star glints as a
// small light sweeps past. Outside: matte and plain. Inside: dark-by-design, but every crystal catches light.

export const STYLE_SPEC = {
  id: "geode",
  name: "Geode",
  description:
    "Plain outside, stars inside: a dull knobbly stone on a bright geology bench is tapped by a cold chisel, a crack races round its seam and the halves swing open to show a banded agate rim and a hollow lined with violet crystal points. Seeded crystal placement (hexagonal points pointing inward, sizes from a table), a planned crack path and opening, a radial agate-band shader, and facet glints that are a sharp power of the reflected light toward the camera, so stars flick on and off as the light moves.",
  palette: {
    bg: "#efe6d8",
    shell: "#6f6a63",
    shellDark: "#47413b",
    shellLight: "#8e887e",
    rind: "#7c7064",
    chalcedony: "#b4bccb",
    bandA: "#ece8f2",
    bandB: "#7d8bab",
    bandC: "#a68bd6",
    bandD: "#c3c9d6",
    quartz: "#f6f2ff",
    amethystDeep: "#4a1c8a",
    amethyst: "#8250cc",
    amethystPale: "#e4d8f6",
    cavity: "#2a1740",
    glow: "#9a63ff",
    star: "#fff6ff",
    crack: "#2b241f",
    dust: "#d8cfc2",
    steel: "#aeb4bb",
    grip: "#d2432c",
    caption: "#2a2136",
    captionEdge: "#c7b3ec",
    captionInk: "#fbf8ff",
  },
  world: {
    background: "#efe6d8",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.6,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bench: {
      type: "standard", baseColor: "#ffffff", roughness: 0.74, metalness: 0,
      map: { source: "wood", size: 1024, boards: 3, seed: 165, grainFreq: 14, grainWarp: 1.4, contrast: 0.28, dark: "#dcc6a4", mid: "#ecdcc2", light: "#f8efe0", seam: "#c6ab88", repeat: [1.6, 1.6], description: "pale birch geology bench, low contrast (bitrate)" },
    },
    shell: { type: "standard", baseColor: "#ffffff", roughness: 0.96, metalness: 0, vertexColors: true },
    steel: { type: "standard", baseColor: "#b9bec4", roughness: 0.32, metalness: 0.9 },
    steelDark: { type: "standard", baseColor: "#6d7279", roughness: 0.45, metalness: 0.85 },
    grip: { type: "standard", baseColor: "#d2432c", roughness: 0.55, metalness: 0 },
    loupeBody: { type: "standard", baseColor: "#24222a", roughness: 0.4, metalness: 0.2 },
    chrome: { type: "standard", baseColor: "#dfe3e8", roughness: 0.18, metalness: 1 },
    chip: { type: "standard", baseColor: "#8b8174", roughness: 0.95, metalness: 0, flatShading: true },
    drip: { type: "physical", baseColor: "#e6f2ff", roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, emission: { color: "#dcecff", strength: 1.6 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff8ee", groundColor: "#cdb595", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff2df", intensity: 2.7, position: [-0.9, 1.6, 0.9], target: [0, 0, 0],
      shadow: { softness: 2.5, mapSize: 2048, extent: 0.42, near: 0.2, far: 5, bias: -0.0003, normalBias: 0.008 },
    },
  ],
  post: {
    bloom: { strength: 0.62, radius: 0.45, threshold: 1.5 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.004, far: 20, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#fbf8ff", height: 0.03 },

  // ---- shell, face, hollow, crystals (custom shaders) -----------------------------------------------------------------
  shell: { segW: 200, segH: 120, bumpFreq: 520, bumpStrength: 0.0011, pit: 0.5 },
  face: { bands: 13, bandAA: 1.2, roughness: 0.35, quartzRim: 0.018, envAmb: 0.12 },
  crystal: { sharp: 60, glint: 7.0, sheen: 1.1, emissive: 0.22, wrap: 0.15 },
  stars: { size: 96, level: 12, sharp: 22, min: 0.05 },
  light: { glint: 5.0, spill: 0.035, spillDist: 0.5 },    // glint light level (shader units) and violet spill lights (candela)
  crackLook: { halo: 3.2, glowLevel: 1.5 },

  // ---- overlay caption (bottom centre, fixed slate plaque; cap height 40 px = 3.7 % of 1080) ------------------------
  caption: {
    cx: 960, y: 940, w: 880, h: 92, cap: 40, capRatio: 0.71,
    font: '"Helvetica Neue", Helvetica, Arial, sans-serif', weight: 800,
    plate: "#2a2136", edge: "#c7b3ec", ink: "#fbf8ff", roll: 0.22,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 15, 19], brightness: 760, attack: 1.4, release: 2.0 },
    move: { gain: 0.11 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "clack", bed: "pad" },
  motion: [
    "The stone turns its seam to the chisel and stops; the chisel arrives, taps twice, then strikes once on the beat.",
    "The crack is a line in the seam that spreads both ways from the chisel point (outQuad), with dust from the front.",
    "The halves pull apart, swing 90 degrees about their own centres to face the camera and tilt back: a book opening.",
    "Glints: per facet pow(reflect(-L, n) . V, sharp) from a light that sweeps on a closed-form path, so stars flick.",
    "Camera: one move per beat, still holds; macro into one hollow in beat 4, then a hero wide filling the width.",
  ],
};
