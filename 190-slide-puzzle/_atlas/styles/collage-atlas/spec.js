// styles/collage-atlas/spec.js — STYLE_SPEC for "Collage atlas": an engraved antique paper world map (black ink only:
// firm coastlines, waterline echoes, ruled seas, diagonal land hatching, a dashed graticule and a graduated border) lying
// on a dark desk, with collage pieces laid on top: a torn caption card with a FIG tag, mustard tape strips, cut-out
// "ransom note" letter squares, felt-pen scribbles and engraved ship cut-outs riding a dashed voyage line.
// Plain data only: JSON-serializable, no THREE, no window. Units: one unit = one degree of latitude on the sheet.

export const STYLE_SPEC = {
  id: "collage-atlas",
  name: "Collage atlas",
  description:
    "An engraved antique world map on warm off-white paper, seen almost from above as a real sheet on a dark desk: black ink coastlines with waterline echoes, ruled seas that thin to bare paper in the open ocean, fine diagonal hatching on land, a dashed graticule and a black-and-white graduated border. One accent only, mustard yellow, for the place that matters now and for typewriter tape strips. Collage pieces sit above the sheet with real offset shadows: a torn caption card with a FIG tag whose serif line types on, cut-out letter squares from mismatched faces that slap down one by one, loose felt-pen scribbles, and engraved ship cut-outs that ride a dashed voyage line and are left behind as faded ghosts when they are lost.",
  palette: {
    bg: "#211a15",
    desk: "#2b211b",
    paper: "#f1ede4",
    paperEdge: "#e2dbcb",
    card: "#fbf8f1",
    ink: "#12100d",
    inkSoft: "#4a443c",
    label: "#3b362f",
    mustard: "#dcaa2e",
    mustardDeep: "#c9951c",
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
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0, map: { source: "wood", size: 1024, boards: 5, seed: 184, grainFreq: 18, grainWarp: 1.6, contrast: 0.7, dark: "#1c140f", mid: "#2a1f17", light: "#3a2b20", seam: 0.5, repeat: [1, 1], description: "dark walnut desk" } },
    piece: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffdf9", groundColor: "#8f8172", intensity: 1.62 },
    // key from the upper left (north-west, high): every collage piece throws its shadow down and to the right
    { id: "key", type: "directional", color: "#fffaf2", intensity: 2.02, position: [-55, 100, -60], target: [0, 0, 0] },
  ],
  // the sheet and the engraving (style.js sheet shader); map-unit sizes unless marked px
  sheet: {
    proj: { L: -300, k: 0.75, top: 84, bot: -72 },  // seam at 60E; equirectangular, standard parallels at 41.4 deg
    margin: 10,                 // blank paper beyond the neatline
    border: 2.3,                // graduated border band just outside the neatline
    curl: { edge: 0.9, corner: 2.6, reach: 9 },      // margins lift off the desk; the map area stays flat
    field: { step: 0.125, pad: 10, band: 1.6 },
    coast: { w: 0.09, px: [2.7, 3.5] },                // a firm near-black stroke, ~3 px at 1080p             // firm coastline: map width, clamped to px range
    echo: { offsets: [0.6, 1.32, 2.2, 3.25, 4.5, 6.0], alpha: [0.97, 0.82, 0.74, 0.66, 0.58, 0.5], widthK: [1.45, 1.1, 1, 1, 1, 1], px: [1.3, 1.8], w: 0.04 },
    rules: { spacing: 1.0, alpha: 0.52, px: [1.05, 1.4], w: 0.03, bare: [-255, -232, -112, -92] },  // lonU ramps: bare Pacific
    hatch: { spacing: 0.68, alpha: 0.86, px: [1.15, 2.1], w: 0.05, lod: [16, 28] },
    grat: { every: 30, dash: 1.9, duty: 0.55, alpha: 0.6, px: [1.1, 1.5], w: 0.045 },
    inkStrength: 1.0,
    smooth: { rounds: 2, maxSeg: 1.0, wobble: 0.07, seed: 7 },   // what the engraving draws from the outline
    regionEdge: 2.6,          // px: the black edge along a filled region's inland border
    creases: { x: [0.5], y: [0.5], dark: 0.07, light: 0.035, w: 0.55 },   // fold lines of the sheet (fractions of the map)
    grain: { mottle: 0.085, fine: 0.035, mottleScale: 40, fineScale: 3.2, ink: 0.12 },
    angles: {
      "North America": 2.36, "South America": 0.79, Africa: 2.36, Eurasia: 0.79, Australia: 2.36, Antarctica: 0.79,
      Greenland: 0.79, Madagascar: 0.79, Borneo: 2.36, Sumatra: 0.79, "New Guinea": 0.79, Luzon: 2.36, Mindanao: 0.79,
      _default: [0.79, 2.36, 1.05, 2.09],
    },
  },
  route: { hw: 0.12, hwPx: 1.55, dash: 1.4, duty: 0.6, lift: 0.06 },
  pen: { hwPx: 1.6, lift: 0.1, alpha: 0.97, streak: 0.05 },
  ship: { aspect: 1.25, lift: 0.22, bob: 0.05, ghost: 0.95, ghostTint: "#8c867e", settle: 0.6, shadow: 0.55, alphaTest: 0.1, bow: 0.25, ghostGrow: 2.0 },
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
  caption: {
    x: 176, y: 20, w: 860, h: 150, pad: 34, rot: -1.1,
    cap: 58, weight: 700, color: "#1c1915",
    tagCap: 21, tagW: 112, tagH: 32,
    cps: 46, jitter: 0.25,
  },
  post: {
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 28, near: 2, far: 900, tilt: 15, drift: { amp: 0, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#1b1814", height: 2 },
  sound: {
    bed: { gain: 0.36, root: 98, brightness: 650 },
    room: { gain: 0.1 },
    key: { gain: 0.11 },
    slap: { gain: 0.42 },
    pen: { gain: 0.5 },
    fleet: { gain: 0.32, hz: 392, notes: [0, 2, 4, 7, 9], step: 0.11 },
    bell: { gain: 0.34 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "The camera looks almost straight down (15 degree tilt) at one big sheet and pans, pushes and pulls along the voyage.",
    "A dashed ink line draws along the voyage at the speed of the lead ship; ship cut-outs ride its tip in convoy.",
    "A lost ship stops where it was lost, settles flat onto the paper and fades to a ghost: dim, never removed.",
    "Cut-out letter squares appear above the sheet and slap down one at a time; their shadows tighten as they land.",
    "Felt-pen scribbles draw stroke by stroke; tape strips drop into place; the caption card types each line on.",
  ],
};
