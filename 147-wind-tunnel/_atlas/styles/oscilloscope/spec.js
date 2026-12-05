// styles/oscilloscope/spec.js — STYLE_SPEC for "Oscilloscope". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a vintage bench instrument in XY mode. A cream enamel case with a pale warm-grey front panel stands on a
// light maple workbench against a bright sage wall. The round green phosphor screen (graticule, curved glass) takes the
// left of the face; to its right two small strip windows show the two source waves, three knurled bakelite knobs with
// aluminium skirts (X GAIN, PHASE, FREQ) turn on their own, and an amber pilot lamp glows. One beam with afterglow:
// the trace is re-evaluated per pixel from the plan (xy.js), no raster, no scan lines.

export const STYLE_SPEC = {
  id: "oscilloscope",
  name: "Oscilloscope",
  description:
    "Two waves, one shape: a vintage cream bench oscilloscope in XY mode on a maple workbench against a bright sage wall. One green phosphor beam with afterglow draws Lissajous figures on a round graticule screen while two strip windows show the source waves; knurled knobs turn on their own — the X gain opens a line into a slant, the phase knob opens it into an ellipse and a circle, the frequency knob clicks the circle into a figure of eight and on through 2:3 and 3:4 knots that turn slowly as if solid. The two channel tones sound the ratio (unison, octave, fifth, fourth).",
  palette: {
    bg: "#b9cbb8",
    wall: "#c3d3bf",
    case: "#efe4cc",
    panel: "#e6dfd0",
    ink: "#2f3a35",
    bakelite: "#2b211c",
    alu: "#c9ccce",
    phosphorBg: "#0a1c13",
    grat: "#4e8a68",
    trace: "#45ff8c",
    traceHot: "#d9ffe6",
    lamp: "#ffae3a",
    maple: "#d8b27e",
    caption: "#16362a",
    captionEdge: "#6dffa4",
    captionInk: "#ffffff",
  },
  world: {
    background: "#b9cbb8",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.6,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    case: { type: "physical", baseColor: "#efe4cc", roughness: 0.42, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.3 },
    caseDark: { type: "standard", baseColor: "#8d867a", roughness: 0.6, metalness: 0.1 },
    bezel: { type: "physical", baseColor: "#1d1d1f", roughness: 0.35, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.2 },
    bakelite: { type: "physical", baseColor: "#2b211c", roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15 },
    alu: { type: "physical", baseColor: "#c9ccce", roughness: 0.28, metalness: 0.9 },
    tick: { type: "basic", baseColor: "#f4f1e8" },
    rubber: { type: "standard", baseColor: "#222222", roughness: 0.8, metalness: 0 },
    wall: { type: "standard", baseColor: "#c3d3bf", roughness: 0.95, metalness: 0 },
    maple: { type: "physical", baseColor: "#ffffff", roughness: 0.4, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 },
    mapleEdge: { type: "standard", baseColor: "#b48a58", roughness: 0.55, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#eef4ff", groundColor: "#a88a62", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 2.4, position: [-1.4, 2.0, 1.9], target: [0, 0.2, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 0.9, near: 0.3, far: 6, bias: -0.0004, normalBias: 0.01 },
    },
    { id: "fill", type: "directional", color: "#dfe9ff", intensity: 0.7, position: [1.6, 0.8, 1.6], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.55, radius: 0.38, threshold: 3.0 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 28, near: 0.05, far: 20, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the instrument (front face in the XY plane at z = 0; face centre at y = case.faceY) -------------------------
  scope: {
    case: { w: 0.7, h: 0.405, d: 0.42, radius: 0.028, faceY: 0.222, feet: 0.016 },
    panel: { w: 0.648, h: 0.362, inset: 0.004 },
    screen: { x: -0.152, y: 0.0, r: 0.152, bezel: 0.018, glass: 0.0035 },
    strips: { x: 0.165, w: 0.238, h: 0.062, ys: [0.122, 0.044], frame: 0.008 },   // [Y strip, X strip]
    knobs: { y: -0.042, xs: [0.064, 0.165, 0.266], r: 0.029, h: 0.024, ridges: 40, knurl: 0.045, skirt: 0.035 },
    lamp: { x: 0.03, y: -0.146, r: 0.0085 },
    switch: { x: 0.295, y: -0.146 },
    labels: ["X GAIN", "PHASE", "FREQ"],
  },
  // ---- the phosphor (screen units: radius 1) -----------------------------------------------------------------------
  beam: {
    amp: 0.68,            // figure amplitude (of the screen radius; corners at 0.96)
    core: 0.0085,         // gaussian sigma of the bright core (>= 4 px wide on screen in every shot)
    halo: 0.03,           // sigma of the soft halo
    haloLevel: 0.32,
    level: 5.5,           // linear HDR level of the core (bloom threshold 3.0)
    head: 0.9,            // extra brightness at the beam head
    samples: 200,         // segments per frame along the afterglow
    gratLevel: 0.55, gratMajor: 0.2, gratMinor: 0.04,
    stripSpan: 2.2,       // cycles of u shown in a strip window
  },
  // ---- overlay caption (bottom right, fixed plate; cap height 37 px = 3.4 % of 1080) ------------------------------
  caption: {
    x: 1040, y: 902, w: 800, h: 112, cap: 37, capRatio: 0.71, roll: 0.32,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#16362a", edge: "#6dffa4", ink: "#ffffff", dot: "#6dffa4",
  },
  sound: {
    bed: { gain: 0.36, root: 110, chord: [0, 7, 12], brightness: 700, attack: 1.2, release: 1.6 },
    tone: { gain: 0.22, base: 220, brightness: 1400 },
    click: { gain: 0.7 },
    tick: { gain: 0.22 },
  },
  sfx: { enter: "blip", exit: "whooshOut", move: "whoosh", land: "clack", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "XY mode: the beam is (Ax·sin(a·u + φ), Ay·sin(b·u)); u runs at the base frequency, and the afterglow is the last Δ of u re-drawn every frame with a fade.",
    "The X GAIN knob turns the second channel up: the vertical line leans into a 45° slant.",
    "The PHASE knob turns φ from 0 to π/2: the slant opens into an ellipse, then a circle.",
    "The FREQ knob clicks through detents (sprung overshoot): each click folds the figure into the next ratio, 1:2, 2:3, 3:4.",
    "On the knots the phase drifts slowly through the open phase, so the figure turns like a solid wire knot.",
  ],
};
