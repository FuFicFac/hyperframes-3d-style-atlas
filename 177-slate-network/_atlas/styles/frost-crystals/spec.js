// styles/frost-crystals/spec.js — STYLE_SPEC for "Frost Crystals". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a single big window pane in a honey-wood frame, seen from inside at blue dawn. Through the glass, a soft
// out-of-focus winter garden (snow, a blue tree line, a pale sky). White feathered ice grows across the glass from seed
// points: six straight arms at 60°, side arms at ±60°, again and again, until the ferns meet. Spines catch the light,
// a milky film hugs every arm, and tiny facets sparkle. At the end a gold-pink sun rises behind the garden, the frost
// glows gold and melts back from the middle. The ice is one shader on the pane reading baked arrival-time fields.

export const STYLE_SPEC = {
  id: "frost-crystals",
  name: "Frost Crystals",
  description:
    "Ice draws itself: a big window pane in a honey-wood frame at blue dawn, a soft winter garden behind. White feathered frost grows across the glass from seed points — six straight arms at 60°, side arms sprouting at ±60° again and again — until several ferns race and meet and cover the pane; spines glint, a milky film hugs each arm, facets sparkle. A gold-pink sunrise lights the frost from behind and it melts back from the middle. Growth is a seeded precomputed plan baked into arrival-time textures; one pane shader draws garden, mist, ice and melt.",
  palette: {
    bg: "#7f9fd6",
    skyTop: "#5d86d0",
    skyLow: "#a9c4ec",
    horizon: "#d6e2f6",
    trees: "#3f5f9c",
    treesNear: "#2f4c86",
    snow: "#c3d4f0",
    snowShade: "#93acd9",
    ice: "#f4fbff",
    iceShade: "#a9d4f5",
    iceFilm: "#dceefe",
    sunCore: "#fff1c8",
    sunGold: "#ffc56b",
    sunPink: "#ff9aa6",
    gold: "#ffd27a",
    frame: "#c48a52",
    frameDark: "#8a5a32",
    wall: "#e9e4dc",
  },
  world: {
    background: "#7f9fd6",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.5,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    frame: { type: "physical", baseColor: "#d2a26c", roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 },
    frameDark: { type: "standard", baseColor: "#8a5a32", roughness: 0.55, metalness: 0 },
    wall: { type: "standard", baseColor: "#e9e4dc", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#dfe9ff", groundColor: "#8a7a6a", intensity: 1.6 },
    {
      id: "key", type: "directional", color: "#cfe0ff", intensity: 1.6, position: [0.6, 2.6, 4.0], target: [0, 1.3, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 1.6, near: 0.5, far: 12, bias: -0.0005, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#ffe6cc", intensity: 0.5, position: [-3, 1.5, 2.5], target: [0, 1.3, 0] },
  ],
  post: {
    bloom: { strength: 0.45, radius: 0.45, threshold: 1.25 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.01, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the window (pane centre in world space; pane size in dendrite.js PANE) --------------------------------------
  window: { center: [0, 1.3, 0], frame: 0.075, frameDepth: 0.06, sill: { d: 0.16, h: 0.035 }, wallZ: -0.035, gardenZ: -6 },

  // ---- the pane shader ----------------------------------------------------------------------------------------------
  pane: {
    heroTex: 2048,              // texels across the hero detail square
    heroSize: 0.42,             // metres covered by the hero texture (around the hero seed)
    globalTex: [2048, 1184],    // texels over the whole pane
    film: 0.0032,               // milky film reach outside each arm (m)
    filmLevel: 0.3,
    front: 0.06,                // growth front softness (s)
    iceLevel: 1.08,             // ice brightness (linear)
    spine: 0.55,                // extra light on the spine (ridge)
    sparkle: { cell: 0.0007, density: 0.03, level: 6.0, rate: 2.3 },
    mist: { level: 0.8, breathe: 0.9, reach: 0.42 },
    glint: { t0: 2.2, peak: 2.75, t1: 3.6, level: 2.2 },  // the hero seed's nucleation glint
    melt: { cx: 0.04, cy: 0.0, squash: 1.45, t0: 13.0, speed: 0.32, edge: 0.35 },
    sun: { t0: 11.25, t1: 14.6, ramp: 1.3, x: 0.25, y0: -0.2, y1: 2.6, r: 0.22, glow: 2.4 },
    goldGlow: 1.6,             // frost glows gold when the sun is up
    reflect: 0.05,              // faint room reflection on the glass
  },

  // ---- overlay caption (bottom-left, fixed plate; cap height 42 px = 3.9 % of 1080) ---------------------------------
  caption: {
    x: 86, y: 820, w: 640, h: 190, cap: 42, capRatio: 0.71, lineGap: 1.22,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#16305e", edge: "#bfe6ff", ink: "#ffffff", mark: "#bfe6ff", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.55, root: 110, chord: [0, 7, 14, 16, 21], brightness: 900, attack: 1.6, release: 2.0 },
    warm: { gain: 0.5, root: 147, chord: [0, 4, 7, 11, 14], brightness: 1100, attack: 1.2, release: 1.4 },
    crackle: { gain: 0.3 },
    sparkle: { gain: 0.7 },
    hit: 2.4,                  // multiplier on chimes / ticks / whooshes
  },
  sfx: { enter: "sparkle", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "A seed swells to a tiny hexagonal plate, then six straight arms push out at 60°.",
    "Side arms sprout at ±60° in a wave from base to tip, and again on the side arms: a fern with one angle everywhere.",
    "Several ferns start off-camera and race; a tip that runs into other ice stops, so the ferns meet and fill the pane.",
    "The sun rises behind the garden; the frost glows gold, thins at its edges and clears from the middle outward.",
  ],
};
