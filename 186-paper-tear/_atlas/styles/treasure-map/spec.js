// styles/treasure-map/spec.js — STYLE_SPEC for "Treasure Map". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A thick, torn, curled parchment on a dark plank table under a warm lantern-side light. The island, trail, creek,
// landmarks and every time live in trail-plan.js (planner); this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "treasure-map",
  name: "Treasure Map",
  description:
    "A thick torn parchment on a dark plank table: a sepia-ink island with a hatched shore and a compass rose; a fat red-brown dashed trail inks itself behind a quill, a blue creek floods its channel, flat ink drawings hinge up into standing paper cut-outs as the trail reaches them, and an X is struck in two brush strokes under a red wax blot.",
  palette: {
    bg: "#24170f",
    parchment: "#f5ebd3",
    parchmentBack: "#e2cfa4",
    stain: "#d7b47a",
    burn: "#7a4a1f",
    land: "#c8cf92",
    sea: "#86b4ad",
    sepia: "#3a2416",
    trail: "#93301a",
    trailRim: "#5e1a0c",
    water: "#2f6ea8",
    waterEdge: "#1d4a7a",
    xInk: "#8e1610",
    wax: "#b3141b",
    compassRed: "#a8361f",
    edge: "#c49a62",
    card: "#e2dcaf", // the island paper (parchment under the land wash): flat cards read as part of the map
    cardEdge: "#eee2bd",
    caption: "#2a190d",
    captionInk: "#f7ead0",
    accent: "#b3301c",
  },
  world: {
    background: "#24170f",
    fog: null,
    environment: "room",
    environmentIntensity: 0.32,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.58, metalness: 0 },
    paper: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    paperEdge: { type: "standard", baseColor: "#c49a62", roughness: 0.95, metalness: 0 },
    cardFront: { type: "standard", baseColor: "#ffffff", roughness: 0.86, metalness: 0 },
    cardBack: { type: "standard", baseColor: "#ddd3a6", roughness: 0.9, metalness: 0 },
    cardEdge: { type: "standard", baseColor: "#f2e4c0", roughness: 0.95, metalness: 0 },
    nib: { type: "standard", baseColor: "#2c2118", roughness: 0.32, metalness: 0.7 },
    barrel: { type: "physical", baseColor: "#efe3c8", roughness: 0.38, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 },
    vane: { type: "standard", baseColor: "#ffffff", roughness: 0.78, metalness: 0, side: "double" },
    wax: { type: "physical", baseColor: "#b3141b", roughness: 0.34, metalness: 0, clearcoat: 0.75, clearcoatRoughness: 0.22 },
  },
  lights: [
    // warm fill so the parchment stays bright everywhere (daylight-bright, not a dark lamp-lit room)
    { id: "fill", type: "hemisphere", color: "#fff8ee", groundColor: "#8a6f52", intensity: 1.05 },
    // the "lantern": low and warm from the west-south-west, long shadows to the east-north-east
    { id: "key", type: "directional", color: "#ffe3bd", intensity: 2.45, position: [-1.25, 0.95, 0.62], target: [0, 0, 0],
      shadow: { softness: 2.5, mapSize: 4096, extent: 1.0, near: 0.2, far: 4, bias: -0.0003, normalBias: 0.0022 } },
    // a cool, weak rim from the north-east so card edges and the quill read against the paper
    { id: "rim", type: "directional", color: "#dfe8ff", intensity: 0.38, position: [0.9, 0.7, -1.0], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.3, offset: 1.12 },
  },
  camera: { fov: 30, near: 0.02, far: 12, drift: { amp: 0.0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#2a190d", height: 0.03 },

  // ---- the look of each part (read by style.js) -------------------------------------------------------
  table: { w: 4.6, d: 3.4, repeat: [3.2, 2.4] },
  wood: { size: 1024, boards: 5, seed: 31, grainFreq: 18, grainWarp: 1.8, contrast: 0.42, dark: "#24150c", mid: "#3d2616", light: "#573a22", seam: "#120a05" },
  paperArt: {
    ppm: 2560, // canvas px per metre (4096 x 2816 for the 1.6 x 1.1 m sheet)
    blotch: { res: 64, alpha: 0.7, light: "#fffaf0", dark: "#d2aa70" }, // tea-stain mottling (multiply), coarse
    burn: { width: 0.085, alpha: 0.075, steps: 14, rim: 0.004, rimColor: "#6a3d17" },
    seaBands: [[0.12, 0.09], [0.07, 0.11], [0.034, 0.15]], // [stroke width m, alpha] around the coast, outside only
    landAlpha: 0.58,
    echo: [[0.026, 0.55], [0.038, 0.36], [0.052, 0.22]], // coast echo lines [offset m, alpha], beyond the hatching
    hatch: { spacing: 0.0048, len: [0.005, 0.019], width: 0.001, alpha: 0.55 },
    coastWidth: 0.0027, bankWidth: 0.001, inkWidth: 0.0012,
    border: { inset: 0.038, gap: 0.0065, w1: 0.0018, w2: 0.0009 },
    trees: 18, waves: 16,
  },
  ink: {
    halfWidth: 0.0033, // dash half-width (m) at the closest camera; widened with camera distance (widen)
    widen: { near: 0.55, far: 1.4, max: 1.3 }, // dash width scale = 1 .. max between camera distance near .. far
    bloom: 0.17, // s for a dash point to swell from 55 % to full width (ink bloom, one overshoot)
    wetRough: 0.3, wetFor: 1.5, // fresh ink is glossy for ~1.5 s
    xWidth: 0.0064,
  },
  cards: { ppm: 4300, outline: 0.0011, hatch: 0.0026, hatchW: 0.00062 },
  quill: { len: 0.22, barrelR: [0.0016, 0.0026], lean: [0.6, 0.77, 0.13], face: [-0.15, 0.45, 1], vane: [0.15, 0.218], vaneW: [0.013, 0.008] },
  wax: { r: 0.0175, h: 0.0058 },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 84, y: 916, h: 94, cap: 40, maxW: 980,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#2a190d", ink: "#f7ead0", accent: "#c0391f", shadow: "rgba(10,5,2,0.35)",
    roll: 0.22, // seconds of the roll at each beat change (starts AT the beat: a label never runs ahead of its picture)
  },

  sound: {
    bed: { gain: 0.3, root: 98, brightness: 760 },
    scratch: { gain: 0.22 },
    knock: { gain: 0.5 },
    water: { gain: 0.24 },
    drum: { gain: 0.72 },
    chime: { gain: 0.34 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Pen: a quill whose tip follows the trail's arc length s(t) (monotone cubic through timed keys), lifting a few millimetres between dashes; it stops at the creek, hops it, strikes the X in two strokes and lifts away.",
    "Trail: dashes are placed by arc length and drawn by the GPU from a baked nearest-point field (s, signed distance, dash phase); a dash inks in as the tip passes it, with a short ink-bloom swell and a wet sheen that dries.",
    "Landmarks: card cut-outs that lie flat as ink drawings and hinge up about their base when the pen is closest (outBack, one overshoot past upright).",
    "Creek: blue ink fills a pressed channel from the source in the hills to the sea, with a rounded wet front.",
    "X: two tapered brush strokes, then a red wax blot drops and splats; the camera lifts from a low travelling shot to the whole island.",
  ],
};
