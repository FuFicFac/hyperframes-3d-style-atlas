// styles/rubber-stamp/spec.js — STYLE_SPEC for "Rubber Stamp". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a wooden-handled stamp (turned cherry knob, maple mount block with the motif printed on top as an index)
// whose grey rubber face carries a carved leaf in relief; two tin ink pads (leaf green and rust) with ink-soaked felt;
// a sheet of heavy cream paper on a pale birch craft desk. Geometry, motif and timing live in imprint.js.

export const STYLE_SPEC = {
  id: "rubber-stamp",
  name: "Rubber Stamp",
  description:
    "Ink, press, repeat: a wooden-handled rubber stamp with a carved leaf in relief inks itself on a felt pad, presses onto heavy cream paper and lifts to reveal the print, then runs a row of presses that grow paler as the ink runs out, re-inks in a second colour and drops an offset, upside-down row in between. Every print is the analytic motif mask times seeded coverage noise scaled by the ink load, so fresh prints are dense and later ones patchy; a print exists iff t is past its contact time.",
  palette: {
    bg: "#efe6d4",
    desk: "#e8d6b8",
    paper: "#f6efdf",
    rubber: "#8a7f78",
    rubberTop: "#c2b6ab",
    maple: "#e2c497",
    cherry: "#9a4a2c",
    tin: "#c9ccd0",
    green: "#2f7a4c",
    rust: "#c8502f",
    caption: "#23392c",
    captionEdge: "#e8b25a",
    captionInk: "#ffffff",
  },
  inks: [
    { id: "green", color: "#13864a", wet: "#0f7a3f", felt: "#1d5a38" },
    { id: "rust", color: "#dc4a22", wet: "#c63d18", felt: "#8a2d16" },
  ],
  world: {
    background: "#efe6d4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    rubber: { type: "physical", baseColor: "#ffffff", roughness: 0.62, metalness: 0, clearcoat: 0, clearcoatRoughness: 0.3 },
    maple: { type: "physical", baseColor: "#ffffff", roughness: 0.48, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 },
    cherry: { type: "physical", baseColor: "#ffffff", roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.18 },
    tin: { type: "physical", baseColor: "#d4d7db", roughness: 0.28, metalness: 0.95 },
    paper: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff7ec", groundColor: "#c9a77f", intensity: 1.25 },
    {
      id: "sun", type: "directional", color: "#fff0d8", intensity: 2.5, position: [-0.9, 1.5, 0.75], target: [0, 0, -0.05],
      shadow: { softness: 2.2, mapSize: 2048, extent: 0.62, near: 0.3, far: 4, bias: -0.0003, normalBias: 0.004 },
    },
    { id: "fill", type: "directional", color: "#e3ebff", intensity: 0.55, position: [1.2, 0.8, 1.0], target: [0, 0, 0] },
    // grazing light for the macro on the rubber face (beat 1 only; the scene fades it with t)
    { id: "rake", type: "directional", color: "#fff3e0", intensity: 0, position: [-1.4, 0.35, 0.55], target: [0, 0.17, 0.02] },
  ],
  post: {
    bloom: { strength: 0.25, radius: 0.3, threshold: 2.6 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.02, far: 20, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.05 },

  // ---- set + props ----------------------------------------------------------------------------------------------
  desk: { w: 3.2, d: 2.2, repeat: [2.2, 1.6] },
  face: { grid: 300, maskPx: 1024, wetRough: 0.12, dryRough: 0.62, rake: 5.0 },
  print: { px: 512, alpha: 0.97, wetRough: 0.25, dryRough: 0.88, dryTime: 2.5 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 912, w: 920, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#23392c", edge: "#e8b25a", ink: "#ffffff", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.3, root: 146.83, chord: [0, 7, 12, 16, 21], brightness: 950, attack: 1.0, release: 2.0 },
    press: { gain: 0.7 },
    dab: { gain: 0.6 },
  },
  sfx: { enter: "whoosh", exit: "paper", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The stamp follows a key plan (face centre + YXZ euler): hover, drop, dwell (rocking on the pad), lift.",
    "A print exists iff t >= its contact time; its look is the motif mask x seeded noise scaled by the ink load of that press.",
    "Ink on the face is a function of t: a dab fills it (glossy, new colour), each press leaves the next press's load.",
  ],
};
