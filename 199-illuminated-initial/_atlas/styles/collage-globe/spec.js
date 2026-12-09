// styles/collage-globe/spec.js — STYLE_SPEC for "Collage globe": the engraved paper world of collage-atlas wrapped round a
// real ball. Twelve printed gores (lens-shaped paper strips, pole to pole) and two round polar caps are glued on a
// plaster ball that turns on a turned wooden stand with a brass meridian arc, on a dark desk. Black ink only on warm
// off-white paper (firm coastline, waterline echoes, ruled seas, diagonal land hatching printed straight on each flat gore,
// a dashed graticule); ONE accent, vermilion: red tape bands laid round circles of latitude, pin flags with red glass heads,
// the FIG tag and a few cut-out squares. Collage pieces: the torn caption card, cut-out letter squares that slap down on
// the desk, felt-pen strokes drawn on the ball.
// Plain data only: JSON-serializable, no THREE, no window. Units: the globe radius is 1; sizes on the ball in degrees.

export const STYLE_SPEC = {
  id: "collage-globe",
  name: "Collage globe",
  description:
    "An engraved antique paper globe on a dark desk: twelve printed gores and two polar caps glued round a ball that turns on a turned wooden stand with a brass meridian arc. Black ink on warm off-white paper (firm coastlines, waterline echoes, ruled seas, diagonal land hatching printed straight on each flat gore so it breaks at the seams, a dashed graticule), faint seams and a few lifted paper edges. One accent, vermilion red: tape bands laid round circles of latitude, eastward from the far side, so the torn head comes round the limb and runs across the face, and little paper flags on red-headed pins stuck into the ball. Collage pieces from the atlas kit: a torn caption card with a FIG tag whose serif line types on, cut-out letter squares that slap down on the desk one by one, and felt-pen strokes drawn on the paper.",
  palette: {
    bg: "#16110d",
    desk: "#2b211b",
    paper: "#f3efe5",
    paperBack: "#e2dacb",
    core: "#c9bda7",
    card: "#fbf8f1",
    ink: "#13100d",
    label: "#3b362f",
    accent: "#d8492f",
    accentDeep: "#b83a24",
    accentPale: "#b9806f",
    flagBack: "#94493a",
    white: "#fbfaf5",
    black: "#151311",
    pen: "#111111",
    brass: "#c39a4a",
    steel: "#b9b6b0",
    wood: "#6e472c",
  },
  world: {
    background: "#16110d",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "none",
    exposure: 1.0,
    shadowType: "pcf",
  },
  materials: {
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.55, metalness: 0, map: { source: "wood", size: 1024, boards: 5, seed: 185, grainFreq: 16, grainWarp: 1.6, contrast: 0.6, dark: "#3a2518", mid: "#573a26", light: "#76503a", seam: "#22160e", repeat: [1, 1], description: "walnut desk" } },
    stand: { type: "standard", baseColor: "#ffffff", roughness: 0.42, metalness: 0, map: { source: "wood", size: 512, boards: 1, seed: 1851, grainFreq: 9, grainWarp: 2.2, contrast: 0.85, dark: "#4a2c1a", mid: "#7a4b2e", light: "#9b6640", seam: "#5a3820", repeat: [1, 1], description: "turned walnut stand" } },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffaf1", groundColor: "#7a6655", intensity: 1.35 },
    // key from the upper left, in front: the ball has a soft terminator on its right; the shadow falls right and back
    { id: "key", type: "directional", color: "#fff5e6", intensity: 2.55, position: [-5.2, 8.2, 5.6], target: [0, 1.62, 0],
      shadow: { softness: 2.5, mapSize: 4096, extent: 4.6, near: 2, far: 30, bias: -0.0003, normalBias: 0.012 } },
    { id: "rim", type: "directional", color: "#e9eef6", intensity: 0.45, position: [6, 3.5, -2.5], target: [0, 1.62, 0] },
  ],
  globe: {
    R: 1,
    centre: [0, 1.62, 0],
    tilt: 23.4, tiltAz: 45,         // the axis leans 23.4 deg, toward the right and away (the meridian arc holds it)
    gores: 12, seam0: 15, capLat: 77.5,
    lift: 0.0045,                   // a few gore edges lift a hair (globe radii)
    peel: { gore: 8, edge: 1, from: 0.35, height: 0.04, slide: 0.1, lat: [16, 15], flat: [0.3, 1.5] },  // the last gore's edge presses flat
    seg: { across: 14, along: 104 },
    core: "#c9bda7",
  },
  // the engraving (globe paper shader); sizes in degrees of great circle unless marked px
  print: {
    field: { step: 0.2, pad: 12, band: 1.6 },
    smooth: { rounds: 2, maxSeg: 1.0, wobble: 0.07, seed: 7 },
    coast: { w: 0.16, px: [2.3, 3.1] },
    echo: { offsets: [0.55, 1.2, 2.0, 3.0, 4.2], alpha: [0.92, 0.78, 0.68, 0.58, 0.48], widthK: [1.35, 1.1, 1, 1, 1], w: 0.06, px: [1.15, 1.6] },
    rules: { spacing: 1.3, alpha: 0.42, w: 0.05, px: [1.0, 1.3], fade: [8, 13] },   // fade: bare paper beyond (deg from the coast)
    hatch: { spacing: 0.78, alpha: 0.82, w: 0.07, px: [1.05, 1.9] },
    grat: { every: 30, dash: 1.9, duty: 0.56, alpha: 0.62, w: 0.06, px: [1.1, 1.5] },
    lod: [3.2, 5.0],                // px periods: below the first the line pattern is a flat mean tone (no moire)
    seam: { dark: 0.42, px: 1.2, valley: 0.06, valleyPx: 2.6 },
    grain: { mottle: 0.07, fine: 0.03, mottleScale: 22, fineScale: 1.8, ink: 0.12, goreTint: 0.022 },
    angles: {
      "North America": 2.36, "South America": 0.79, Africa: 2.36, Eurasia: 0.79, Australia: 2.36, Antarctica: 0.79,
      Greenland: 0.79, Madagascar: 0.79, Borneo: 2.36, Sumatra: 0.79, "New Guinea": 0.79, Luzon: 2.36, Mindanao: 0.79,
      _default: [0.79, 2.36, 1.05, 2.09],
    },
  },
  stand: { baseR: 0.64, arc: { rIn: 1.035, rOut: 1.1, thick: 0.034 } },
  sheet: { gap: 2.2, margin: 0.16, curl: { edge: 0.03, corner: 0.09, reach: 0.35 } },   // the printed gore sheet on the desk
  band: { r: 1.0042, halfWidth: 1.15, lift: 0.035, liftDeg: 10, tear: 0.9, dim: 0.3 },
  pin: { len: 0.66, r: 0.0085, head: 0.034, inside: 0.06 },
  flag: { w: 0.52, h: 0.29, gap: 0.05, curl: 0.03, fly: 0.22, flyDur: 0.16 },
  pen: { hw: 0.32, hwPx: 3.2, r: 1.0055, alpha: 0.97, streak: 0.05 },
  square: { fall: 0.17, h0: 0.55, scale0: 1.3, lift: 0.01, settle: 0.16 },
  fonts: {
    card: "Baskerville, 'Big Caslon', Georgia, serif",
    type: "'American Typewriter', 'Courier New', monospace",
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
    x: 186, y: 20, w: 800, h: 132, pad: 34, rot: -1.1,
    cap: 52, weight: 700, color: "#1c1915",
    tagCap: 21, tagW: 112, tagH: 32,
    cps: 48, jitter: 0.25,
  },
  post: {
    vignette: { darkness: 0.22, offset: 1.1 },
  },
  camera: { fov: 28, near: 0.5, far: 120, drift: { amp: 0, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#1b1814", height: 2 },
  sound: {
    bed: { gain: 0.4, root: 98, brightness: 620 },
    room: { gain: 0.1 },
    creak: { gain: 0.16 },
    key: { gain: 0.11 },
    tape: { gain: 0.2, hz: [196, 233, 262, 294, 330] },
    pin: { gain: 0.36 },
    slap: { gain: 0.47 },
    pen: { gain: 0.45 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "The paper globe turns on its tilted axis the whole time (eastward, easing from brisk to slow, never stopping); the camera orbits slowly against the spin.",
    "A red tape band is laid round a circle of latitude at an even speed, eastward from the far side: its lifted, torn head comes round the left limb, crosses the front at mid-draw and goes on round the back.",
    "A pin flag flies in along its pin and sticks into the band on the left of the ball, facing the camera; it then turns away with the ball.",
    "Cut-out letter squares appear above the desk and slap down one at a time; felt-pen strokes draw on the paper stroke by stroke.",
    "The caption card types each line on; the FIG tag counts the beats.",
  ],
};
