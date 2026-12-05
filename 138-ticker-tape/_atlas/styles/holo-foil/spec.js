// styles/holo-foil/spec.js — STYLE_SPEC for "Holo Foil". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (cards 10x real size).
//
// The look: collectible cards on a bright white desk under one narrow key light from the left. The cards are silver
// holographic foil printed with transparent inks: seen straight on they look plain grey, but a reflection-grating
// shader (foil.js optics, same formula in GLSL) turns tilt into colour, region by region — horizontal stripes on the
// field, faceted stars and crystal shards whose grooves turn, a comet, a sunburst on the rare card — inside embossed
// silver frames. Original abstract art only (a comet and a crystal emblem).

export const STYLE_SPEC = {
  id: "holo-foil",
  name: "Holo Foil",
  description:
    "Tilt for treasure: collectible holographic foil cards on a bright white desk under a narrow key light. A reflection-grating shader turns tilt into colour (grating equation, per-region groove directions: stripes, star facets, crystal shards, a comet, a sunburst), inside embossed silver frames; a macro cutaway shows the grooves splitting white light into a spectrum; a fan of cards flips over one by one to a full-art rare.",
  palette: {
    bg: "#f4f3f0",
    desk: "#f5f4f0",
    foil: "#b9bec8",
    ink: "#1a1d4a",
    accent: "#ff5fb4",
    accent2: "#38d6ff",
    caption: "#16194a",
    captionEdge: "#c9d0e6",
    captionInk: "#ffffff",
  },
  world: {
    background: "#f4f3f0",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.35,
    toneMapping: "neutral",
    exposure: 1.12,
    shadowType: "auto",
  },
  materials: {
    desk: { type: "standard", baseColor: "#f5f4f0", roughness: 0.88, metalness: 0 },
    stock: { type: "standard", baseColor: "#f4f2ec", roughness: 0.7, metalness: 0 },
    groove: { type: "physical", baseColor: "#e6e9f0", roughness: 0.28, metalness: 0.85, iridescence: 1, ior: 1.5 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#e8e4dc", intensity: 1.0 },
    {
      // the key: 50 degrees above the desk, from screen-left (direction = foil.js OPTICS.light)
      id: "key", type: "directional", color: "#fff6ea", intensity: 1.55, position: [-4.5, 5.36, -0.97], target: [1.0, 0, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 2.6, near: 0.5, far: 16, bias: -0.0004, normalBias: 0.01 },
    },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.35, threshold: 2.6 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 24, near: 0.05, far: 30, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the foil shader (the optics constants live in foil.js OPTICS so Node and GLSL agree) ------------------------
  foil: {
    silver: "#ccd1da",          // the metal's own colour
    envTop: 0.44,               // what the foil mirrors straight up (a dim ceiling: flat foil reads mid grey)
    envHorizon: 1.1,           // what it mirrors toward the horizon
    diffGain: 2.3,              // rainbow strength (linear; the key light's share)
    glint: { power: 900, level: 3.0 },   // narrow key-light glint (keep it narrow: glare washes the colour out)
    inkAmbient: 0.85, inkKey: 0.75,      // lighting of printed ink
    frameTint: 0.25,
    keyColor: "#fff6ea",
  },
  macro: {
    at: [0.085, 0.115],         // card-local position of the cutaway (the comet head)
    w: 0.05, len: 0.034, grooves: 12, ridge: 0.0024, base: 0.0016,
    beamR: 0.00055, inLen: 0.05, outLen: 0.034, specLen: 0.03,
    lambdas: [410, 450, 490, 530, 570, 610, 650, 690],
    schematicD: 900,            // illustrative groove spacing for the diagram fan (nm); the card shading uses OPTICS.d
    beamLevel: 3.2,
  },

  // ---- overlay caption (bottom-left, fixed plate; cap height 44 px = 4.1 % of 1080) -------------------------------
  caption: {
    x: 72, y: 830, w: 600, h: 184, cap: 44, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#16194a", edge: "#c9d0e6", ink: "#ffffff", stripe: ["#ff5fb4", "#ffc93c", "#5be37a", "#38d6ff", "#9b7bff"], roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 196, chord: [0, 4, 7, 11, 14], brightness: 1500, attack: 1.2, release: 2.0 },
    shimmer: { gain: 0.3 },
    flip: { gain: 0.55 },
    beam: { gain: 0.28 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Every colour comes from the grating equation: tilt changes (L+V) in the card's plane, and the wavelength the eye sees is d·|u|/m.",
    "The hero card hovers and tilts on eased keys (inOutSine): roll away from the light sweeps blue → green → red across it; pitch makes the field go dark while star facets and shards light up.",
    "A macro cutaway rises out of the foil: sawtooth grooves, a white beam in, a mirror beam out and a spectrum fan between.",
    "Cards flip about their long axis on an inOutCubic arc with a sine lift; mid-flip their foil flashes as it passes through the colour angles.",
  ],
};
