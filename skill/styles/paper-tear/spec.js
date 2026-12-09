// styles/paper-tear/spec.js — STYLE_SPEC for "Paper tear": two maps of the same invented port, one on top of the other.
// On top, an engraved paper chart (black ink only: firm coast, waterline echoes, ruled sea, diagonal land hatching, a
// dashed graticule, a graduated border, wide-tracked serif names); beneath it, a charcoal slab map with glowing sky-blue
// right-angle cable routes, node boxes and small condensed-caps labels. The chart is TORN away in strips: a ragged white
// fibre edge, the strip curling back on itself with its underside showing, a shadow on the dark map, light following
// the rip. Collage pieces from the atlas family on top: torn caption card with a FIG tag, cut-out letter squares, felt pen.
// Plain data only: JSON-serializable, no THREE, no window. Units: sheet units (the sheet is 108 x 76).

export const STYLE_SPEC = {
  id: "paper-tear",
  name: "Paper tear",
  description:
    "An engraved antique paper chart of an invented harbour town lies over a second, darker map of the same place: a charcoal slab with glowing sky-blue right-angle cable and pipe routes, node boxes and small condensed-caps labels. The paper is torn away in strips: each tear leaves a ragged band of bright white fibre with irregular teeth, the strip curls back on itself showing its pale underside, it lifts off and slides out of frame, the torn edge throws a shadow onto the dark map below, and the blue lines wake just behind the tear front so the light follows the rip. Collage pieces from the atlas family sit on top: a torn caption card with a blue FIG tag whose serif line types on, cut-out letter squares, a felt-pen dashed line where the tear will go.",
  palette: {
    bg: "#232323",
    sea: "#262626",
    land: "#313131",
    coastLine: "#5d656c",
    paper: "#ece6d7",
    paperBack: "#ebe5d7",
    fibre: "#fdfcf8",
    edgeAged: "#c9b99a",
    card: "#fbf8f1",
    ink: "#14110e",
    label: "#3b362f",
    sky: "#3d9bcb",
    skyCore: "#a9ddf6",
    skyLabel: "#6fb8de",
    nodeDim: "#6a6f73",
    node: "#1d1f21",
    white: "#fbfaf5",
    black: "#151311",
    pen: "#141414",
  },
  world: {
    background: "#232323",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "none",
    exposure: 1.0,
  },
  materials: {
    piece: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffdf9", groundColor: "#8f8172", intensity: 1.55 },
    // key from the upper right (north-east, high): curls and torn edges throw their shadows down and to the LEFT, into the gap
    { id: "key", type: "directional", color: "#fffaf2", intensity: 2.05, position: [50, 92, -50], target: [0, 0, 0],
      shadow: { softness: 2.2, mapSize: 4096, extent: 72, near: 40, far: 240, bias: -0.0006, normalBias: 0.04 } },
  ],
  // the paper chart and its engraving (band shader); sheet units unless marked px
  sheet: {
    W: 108, H: 76, h0: 0.5,          // the paper floats h0 above the slab (its torn edges throw a visible shadow)
    margin: 2.6,                      // neatline inset from the sheet edge
    border: 1.5,                      // graduated border band outside the neatline
    field: { x0: -36, y0: -24, x1: 144, y1: 100, step: 0.1, band: 1.6 },
    coast: { w: 0.085, px: [2.6, 3.4] },
    echo: { offsets: [0.5, 1.1, 1.85, 2.75, 3.85, 5.1], alpha: [0.95, 0.8, 0.72, 0.64, 0.56, 0.48], widthK: [1.4, 1.1, 1, 1, 1, 1], px: [1.25, 1.7], w: 0.035 },
    rules: { spacing: 0.9, alpha: 0.5, px: [1.05, 1.35], w: 0.026 },
    hatch: { spacing: 0.62, alpha: 0.84, px: [1.1, 2.0], w: 0.045, lod: [16, 28] },
    grat: { every: 12, dash: 1.6, duty: 0.55, alpha: 0.55, px: [1.05, 1.4], w: 0.04 },
    grain: { mottle: 0.085, fine: 0.035, mottleScale: 34, fineScale: 2.6, ink: 0.12 },
    creases: { x: 0.5, y: 0.5, dark: 0.06, light: 0.03, w: 0.5 },
    print: { ppu: 24 },              // print canvas (names, rose, town, hills) pixels per unit
    showThrough: 0.13,               // how much ink shows through to the underside (mirrored)
  },
  // the tear: curl radius, bend angle, tail drift toward the camera, fibre band, teeth
  tear: {
    R: 2.8, theta: 2.62, drift: 0.0,
    fibre: { w: 0.16, px: 7.5 },      // white fibre band: max(w units, px at the current zoom), +-30 % along the edge
    teeth: [0.05, 0.1, 0.07, 0.07],   // base + three noise octaves (units) of the carved teeth
    aged: { w: 0.22, teeth: 0.18 },   // the sheet's own old outer edge
    soft: 0.35,                       // units over which a fresh tear front fades in along the edge
  },
  pen: { offset: 1.45, hw: 0.12, px: 1.6, dash: 1.5, duty: 0.62, wobble: 0.1, alpha: 0.94 },
  // the under-map
  slab: { coastA: 0.7, coastPx: 1.6 },
  glow: {
    line: { core: 4.6, halo: 9, coreGain: 1.35, haloGain: 0.55, ramp: 0.35, flash: 0.9, flashLen: 0.22 },
    box: { core: 3.6, halo: 6.0, coreGain: 1.3, haloGain: 0.38, ramp: 0.3, flash: 1.0, flashLen: 0.25 },
    dim: { core: 2.6, halo: 0, coreGain: 0.55, haloGain: 0, ramp: 0.3, flash: 0, flashLen: 0.2 },
    lift: 0.04,
  },
  node: { size: 2.2, height: 0.3 },
  underLabel: { cap: 0.95, font: "'Avenir Next Condensed', 'DIN Condensed', 'Arial Narrow', sans-serif", weight: 800, track: 0.08 },
  square: { fall: 0.17, h0: 0.9, scale0: 1.3, lift: 0.06, settle: 0.16 },
  fonts: {
    card: "Baskerville, 'Big Caslon', Georgia, serif",
    type: "'American Typewriter', 'Courier New', monospace",
    engraved: "Baskerville, 'Big Caslon', Georgia, serif",
    cutout: [
      { family: "'Bodoni 72'", weight: 700, style: "normal", k: 0.82 },
      { family: "Rockwell", weight: 700, style: "normal", k: 0.78 },
      { family: "Impact", weight: 400, style: "normal", k: 0.86 },
      { family: "Didot", weight: 700, style: "normal", k: 0.82 },
      { family: "'American Typewriter'", weight: 700, style: "normal", k: 0.78 },
      { family: "'DIN Condensed'", weight: 700, style: "normal", k: 0.92 },
      { family: "Georgia", weight: 700, style: "italic", k: 0.8 },
      { family: "'Futura'", weight: 800, style: "normal", k: 0.8 },
      { family: "SuperClarendon", weight: 700, style: "normal", k: 0.74 },
    ],
  },
  caption: {
    x: 176, y: 20, w: 860, h: 150, pad: 34, rot: -1.1,
    cap: 58, weight: 700, color: "#1c1915",
    tagCap: 21, tagW: 112, tagH: 32,
    cps: 46, jitter: 0.25,
  },
  post: {
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 28, near: 2, far: 900, tilt: 25, drift: { amp: 0, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#1b1814", height: 2 },
  sound: {
    room: { gain: 0.12 },
    rip: { gain: 0.25, every: 0.045, hi: 1.75, lo: 0.7 },
    hum: { gain: 0.075, root: 55, brightness: 420 },
    key: { gain: 0.11 },
    slap: { gain: 0.62 },
    pen: { gain: 0.36 },
    node: { gain: 0.2 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "blip", ui: "click", bed: "pad" },
  motion: [
    "The camera looks down at 25 degrees off top-down so the curling strips and the gap between paper and slab show parallax.",
    "Each strip tears at an even speed along a seeded jagged line; the freed paper bends round a moving fold (a closed-form cylinder bend), lies back over itself with its underside up, then lifts off and slides out of frame.",
    "The torn edge left behind is a ragged band of white fibre with irregular teeth, and it throws a shadow onto the dark map below.",
    "The glowing lines of the under-map wake just behind the tear front, so the light follows the rip; drawn routes grow at an even speed; node boxes light in order.",
    "Cut-out letter squares slap down one at a time; the felt pen draws its dashed line; the caption card types each line on.",
  ],
};
