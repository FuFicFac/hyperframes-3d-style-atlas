// styles/cutout-compare/spec.js — STYLE_SPEC for "Cutout compare": the collage-atlas kit of parts (warm grained paper on
// a dark desk, black-ink engraving, a torn caption card with a FIG tag, cut-out letter squares, felt-pen scribbles) on a
// MERCATOR world sheet, with one twist: a landmass is scissored out of the sheet, lifted as a thick paper piece and slid
// over another one, re-projected at every step so it shrinks to its true size. One accent: teal.
// Plain data only: JSON-serializable, no THREE, no window. Units: one unit = one degree of longitude on the sheet.

export const STYLE_SPEC = {
  id: "cutout-compare",
  name: "Cutout compare",
  description:
    "An engraved Mercator world map on warm off-white paper, seen almost from above as a real sheet on a dark desk: black ink coastlines with waterline echoes, ruled seas, diagonal land hatching, a dashed graticule whose parallels spread apart toward the pole and a graduated border whose latitude bars grow with the stretch. Engraved scissors snip one landmass out along its coast; the piece turns teal, lifts off with a real shadow over the dark hole it leaves, and slides across the sheet, redrawn at every instant as its true shape at its new latitude, so it shrinks as it goes south. Teal copies then land one by one to make a count concrete. Collage pieces from the same family: a torn caption card with a FIG tag whose serif line types on, cut-out letter squares that slap down, teal tape strips and felt-pen scribbles.",
  palette: {
    bg: "#211a15",
    desk: "#2b211b",
    paper: "#f1ede4",
    paperEdge: "#d9d1bf",
    card: "#fbf8f1",
    ink: "#12100d",
    inkSoft: "#4a443c",
    label: "#3b362f",
    teal: "#2f8f7f",
    tealLight: "#3c9c8a",
    tealDeep: "#24705f",
    white: "#fbfaf5",
    black: "#151311",
    pen: "#111111",
    shadow: "#1a120b",
  },
  world: {
    background: "#211a15",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "none",
    exposure: 1.0,
  },
  materials: {
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0, map: { source: "wood", size: 1024, boards: 5, seed: 187, grainFreq: 18, grainWarp: 1.6, contrast: 0.7, dark: "#1c140f", mid: "#2a1f17", light: "#3a2b20", seam: 0.5, repeat: [1, 1], description: "dark walnut desk" } },
    piece: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffdf9", groundColor: "#8f8172", intensity: 1.62 },
    // key from the upper left (north-west, high): every lifted piece throws its shadow down and to the right
    { id: "key", type: "directional", color: "#fffaf2", intensity: 2.02, position: [-55, 100, -60], target: [0, 0, 0] },
  ],
  // the sheet and the engraving (style.js sheet shader); map-unit sizes unless marked px
  sheet: {
    proj: { L: -200, latTop: 84, latBot: -60 },   // seam at 160 E; Mercator; the top is 84 N so Greenland is whole
    margin: 22,                 // blank paper beyond the neatline
    border: 3.0,                // graduated border band just outside the neatline
    curl: { edge: 1.2, corner: 3.4, reach: 12 },  // margins lift off the desk; the map area stays flat
    field: { step: 0.15, pad: 10, band: 2.0, pieceBand: 4.0 },
    coast: { w: 0.12, px: [2.6, 3.4] },
    echo: { offsets: [0.8, 1.8, 3.0, 4.4, 6.1, 8.1], alpha: [0.97, 0.82, 0.74, 0.66, 0.58, 0.5], widthK: [1.45, 1.1, 1, 1, 1, 1], px: [1.3, 1.8], w: 0.05 },
    rules: { spacing: 1.3, alpha: 0.5, px: [1.05, 1.4], w: 0.04, bare: [-190, -172, -140, -122] },  // lonU ramps: a bare Pacific
    hatch: { spacing: 0.95, alpha: 0.84, px: [1.15, 2.1], w: 0.065, lod: [16, 28], flat: [2.2, 4.2] },
    grat: { lonEvery: 30, latEvery: 15, dash: 2.6, duty: 0.55, alpha: 0.6, px: [1.1, 1.5], w: 0.06 },
    equator: { alpha: 0.9, px: [1.7, 2.3], w: 0.11 },
    inkStrength: 1.0,
    smooth: { rounds: 2, maxSeg: 0.8, wobble: 0.09, seed: 7 },
    creases: { x: [0.5], y: [0.5], dark: 0.07, light: 0.035, w: 0.75 },
    grain: { mottle: 0.085, fine: 0.035, mottleScale: 54, fineScale: 4.3, ink: 0.12 },
    angles: {
      "North America": 2.36, "South America": 0.79, Africa: 2.36, Eurasia: 0.79, Australia: 2.36, Antarctica: 0.79,
      Greenland: 0.79, Madagascar: 0.79, Borneo: 2.36, Sumatra: 0.79, "New Guinea": 0.79, Luzon: 2.36, Mindanao: 0.79,
      _default: [0.79, 2.36, 1.05, 2.09],
    },
  },
  // the cut-out piece and its copies
  piece: {
    box: [-75, -10, 59, 84],    // lon0, lon1, lat0, lat1: the polygon whose box centre is in here (largest kept)
    thick: 0.4,                 // paper thickness (map units): the sheet lies this high above the desk
    rest: 0.04,                 // underside above the sheet when resting on it
    lift: 9.0,                  // height while it slides
    teal: 0.88,                 // how much teal washes the paper (hatching stays dark on top)
    shadow: 0.62,               // shadow strength at rest height
    edgeShade: 0.82,            // side walls: paper edge, a little darker
    hole: { offset: 2.6, dark: 0.62, soft: 1.1, woodA: "#2a1c13", woodB: "#5a412e" },   // walnut grain through the hole + a stylised inner shadow along its north-west rim
    rim: { px: 1.6, k: 0.92 },  // a firm ink rim just inside the cut edge of every piece (screen px)
    copy: { fall: 0.22, h0: 7.0, scale0: 1.12, settle: 0.16 },
  },
  scissors: { length: 44, pivot: 0.18, lift: 1.6, open: 0.5, shadow: 0.6, alphaTest: 0.12 },
  cut: { basePx: 3.2, hwPx: 2.4, dash: 2.6, duty: 0.56, lift: 0.07 },   // paper band blanking the coast + ink dashes
  pen: { hwPx: 1.8, lift: 0.1, alpha: 0.97, streak: 0.05 },
  square: { fall: 0.17, h0: 0.9, scale0: 1.3, lift: 0.08, settle: 0.16, shadow: 0.55 },
  strip: { drop: 0.32, h0: 0.5, lift: 0.09, shadow: 0.48 },
  shadow: { dir: [0.5, 0.58], soft: 0.32, blurK: 0.45 },  // shadow offset per unit of height (x east, y south); blur grows with height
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
  // the caption card sits bottom-left (x >= 170 px): Greenland is at the top of every wide, so the card keeps clear of it
  caption: {
    x: 176, y: 906, w: 820, h: 132, pad: 34, rot: -0.9,
    cap: 56, weight: 700, color: "#1c1915",
    tagCap: 21, tagW: 112, tagH: 32,
    cps: 46, jitter: 0.25,
  },
  post: {
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 28, near: 2, far: 1200, tilt: 15, drift: { amp: 0, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#1b1814", height: 2 },
  sound: {
    bed: { gain: 0.36, root: 98, brightness: 650 },
    room: { gain: 0.1 },
    key: { gain: 0.11 },
    slap: { gain: 0.42 },
    pen: { gain: 0.5 },
    snip: { gain: 0.3 },
    slide: { gain: 0.22 },
    tap: { gain: 0.26, hz: 392, scale: [0, 2, 4, 7, 9] },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "The camera looks almost straight down (15 degree tilt) at one big Mercator sheet: a wide, a push to the piece, a constant-width pan that follows it south (so the shrink never reads as a zoom), a push-in and a pull-back.",
    "Engraved scissors travel round the coast with their blades opening and closing; the coast turns into a dashed cut line behind them.",
    "The cut piece washes teal, lifts with a shadow over the dark hole it leaves, and slides: at every instant it is its true shape carried to the new centre on the sphere and projected again.",
    "Copies of the piece land one at a time (true size at their own latitude) and slap down with a short bounce.",
    "Cut-out letter squares slap down one at a time; felt-pen scribbles draw stroke by stroke; the caption card types each line on.",
  ],
};
