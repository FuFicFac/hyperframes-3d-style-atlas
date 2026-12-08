// styles/marked-record/spec.js — STYLE_SPEC for "Marked Record": a paper record floating in dark charcoal space,
// news-explainer document graphics. Plain data only (JSON-safe, no THREE, no window): imported by style.js (browser)
// and by scene.config.js / export-spec (Node). Units: metres, y up.
//
// Layout: the pile of sheets floats at y ~ 0, lying back at `pile.tilt` from flat so its face leans toward the camera
// (+z, above). Page coordinates: x right, y DOWN from the page's top-left corner (the typewriter grid), converted to
// the sheet's local frame (x right, y up, z out of the face) by record-plan.pageToLocal. The ghost map lies on the
// "floor" `ghost.floor` m below the pile: an invented country outline at about 10 % white.

const COND = '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif';

export const STYLE_SPEC = {
  id: "marked-record",
  name: "Marked Record",
  description:
    "Dark charcoal space with fine film grain. A loose stack of off-white paper sheets with real thickness floats at a slight tilt, throwing soft shadows on each other; far below it, a ghosted outline of an invented country at about 10 % white. The top sheet is a typed report: a small dark source-tag strip (invented archive + SAMPLE), a heavy condensed caps heading, body text as rows of grey greeked bars on a typewriter grid, and ONE readable typed sentence. The sheet lifts off the stack toward the camera, a flat coral highlighter bar wipes behind the sentence line by line, and a thin amber bar grows down beside the page while a year and a short phrase type on.",
  palette: {
    void: "#454545",       // background + floor albedo; the neutral tone curve's toe maps it to ~#2a on screen
    paper: "#f1efe9",      // sheet face (lit to ~#e4e2dc on screen)
    paperBack: "#e9e6de",
    edge: "#d9d5cb",       // sheet thickness
    ink: "#232323",        // typed sentence
    greek: "#aeaaa2",      // greeked body bars
    rule: "#8d8a84",
    heading: "#262626",
    tag: "#2c2c2c",        // source-tag strip
    tagText: "#efe9d6",
    coral: "#f0645a",      // the highlighter (the one accent on the page)
    amber: "#e88a1c",      // the year bar
    cream: "#efe9d6",      // the year and phrase
    ghost: "#ffffff",      // ghost outline colour, mixed at ghost.level over the void
    caption: "#e4e3df",
    captionText: "#262626",
  },
  world: {
    background: "#454545",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {},
  lights: [
    { id: "fill", type: "hemisphere", color: "#e6e8ec", groundColor: "#3a3836", intensity: 1.45 },
    {
      // key from the upper left, a little in front: soft shadows of the lifted page on the stack, sheet on sheet
      id: "key", type: "directional", color: "#fbf8f2", intensity: 2.9, position: [-4.5, 9, 3.5], target: [0, 0, 0],
      shadow: { softness: 9, mapSize: 2048, extent: 5.6, near: 2, far: 24, bias: -0.0008, normalBias: 0.02 },
    },
    // a cool rim from behind-right: separates the sheet edges from the dark
    { id: "rim", type: "directional", color: "#cfd8e6", intensity: 0.7, position: [5, 3, -7], target: [0, 0, 0] },
  ],
  // ---------------------------------------------------------------- record-plan.createPlan reads this block
  plan: {
    seed: 183,
    page: {
      w: 2.1, h: 2.97, thick: 0.014,
      left: 0.25, right: 0.2,          // margins (m); the typewriter grid spans the rest
      cols: 34,                        // typewriter columns (cell = (w - left - right) / cols)
      top: 0.9, pitch: 0.098, rows: 20, // first baseline from the page top, row pitch, rows
      cap: 0.05, barH: 0.029, barRise: 0.003, inset: 0.05, // typed cap height; greek bar height + lift; bar end inset (cells)
      indent: 4,                       // paragraph indent (cols)
      paras: [4, 6, 4, 3],             // rows per paragraph (one blank row between)
      words: [1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 9, 10],  // greek word lengths (picked by the seed)
    },
    key: { row: 7, text: "THE RESERVOIR WILL NOT REFILL.", breakAfter: 3, lead: [12, 17] },
    heading: { text: "WATER BOARD REVIEW", base: 0.55, cap: 0.135, maxW: 1.6 },
    tag: { text: "TESKAR DISTRICT ARCHIVE  ·  SAMPLE", y: 0.16, h: 0.1, cap: 0.045, w: 1.42 },
    sub: { base: 0.72, words: [7, 3, 5, 4] },   // a short greek line under the heading rule (a dateline stand-in)
    rule: { y: 0.635, h: 0.008 },
    fillers: [1830, 1831, 1832],     // seeds of the other sheets' greek layouts (no readable text)
    wipe: { at: 6.15, speed: 1.0, gap: 0.2, pad: 0.32, above: 0.019, below: 0.016 }, // highlighter: start, m/s, pause between lines, end pad (cells), bar extent (m)
    year: { text: "1987", phrase: "Filed, then shelved", card: [9.0, 9.32], bar: [9.12, 9.5], at: 9.58, gap: 0.24, cps: 18, jitter: 0.3 },
    sheets: {
      n: 7,
      gap0: 0.045, gap1: 0.16,         // layer gap in the stack at t=0 and fully fanned (m)
      jitter: [0.12, 0.08, 0.05],      // stack pose spread: x, y (m), spin (rad)
      fan: [[-1.25, 0.12, 0.13], [1.35, -0.18, -0.11], [-2.15, -0.3, 0.2], [2.1, 0.24, -0.17], [-0.7, 0.4, -0.07], [0.85, -0.42, 0.09]],
    },
    lift: { at: 3.0, dur: 2.5, move: [0.12, -0.42, 1.02], tilt: 0.46, spin: 0 },
    ghost: { floor: 2.6, center: [-0.5, -2.2], r: 4.3, lobes: 6, amp: 0.17, n: 300, lake: { at: [-2.2, -2.3], r: 0.6 }, draw: [0.0, 2.6] },
  },
  // ---------------------------------------------------------------- look knobs (style.js)
  pile: { y: 0.0, tilt: 0.26, spin: 0.05 },  // pile lies back from vertical by (pi/2 - tilt): its face leans toward +z
  texture: { pxPerM: 980, anisotropy: 16 },
  type: {
    font: '"American Typewriter", "Courier New", monospace', weight: 700,
    heading: COND, headingWeight: 800,
    tagFont: COND, tagWeight: 700,
  },
  yearBlock: {
    x: -0.1, z: 0.1, above: 0.2,     // card left edge vs the page's right edge (m, < 0 overlaps the margin), float, top above the sentence
    card: { color: "#4b4b4b", edge: "#3a3a3a", t: 0.016, pad: [0.1, 0.1], w: 1.2 },
    bar: { w: 0.028 },
    year: { cap: 0.22, font: COND, weight: 800 },
    phrase: { cap: 0.066, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 500, dy: 0.13 },
    gapX: 0.075,
    sampleTag: { text: "SAMPLE", cap: 0.035, padX: 0.025, padY: 0.02, plate: "#5a5853", ink: "#efe9d6" },
    caret: { w: 0.016, color: "#efe9d6" },
    glow: 1.0,
  },
  highlighter: { level: 0.94, edge: 0.004, wobble: 0.0012 },
  ghostLook: { level: 0.14, width: 3.2, lakeLevel: 0.12, riverLevel: 0.09 },
  dim: { stack: 0.42, year: 0.55 },  // "dim, don't remove": other sheets' paper toward their own grey, the year block
  caption: {
    x: 470, y: 942, w: 980, h: 84, cap: 58, weight: 800, font: COND,
    plate: "#e4e3df", text: "#262626", roll: 0.14,
  },
  post: {
    bloom: { strength: 0.18, radius: 0.2, threshold: 1.6 },
    vignette: { darkness: 0.34, offset: 1.1 },
    grain: { amount: 0.03, fps: 30 },
  },
  camera: { fov: 30, near: 0.1, far: 80, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#efe9d6", height: 0.3 },
  sound: {
    bed: { gain: 0.55, root: 55, brightness: 360 },
    slide: { gain: 0.42 },
    marker: { gain: 0.6, pitch: 0.55, speed: 0.55 },
    key: { gain: 0.24 },
    final: { gain: 0.55, hz: 98 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "clack", bed: "pad" },
  motion: [
    "The stack drifts and slowly opens in depth (the layer gaps grow); the ghost outline strokes on far below.",
    "The top sheet lifts off the stack toward the camera and tilts to face it; the camera pushes in until the heading reads.",
    "A flat coral highlighter wipes left to right behind the one readable sentence at one even speed, line by line.",
    "A thin amber bar grows down beside the page; a year, then a short phrase, type on at about 18 characters a second.",
    "A slow pull back: the highlighted page in front, the stack fanned in depth behind it, everything else dimmed to ~40 %.",
  ],
};
