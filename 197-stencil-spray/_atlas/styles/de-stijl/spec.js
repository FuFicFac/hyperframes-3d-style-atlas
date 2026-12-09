// styles/de-stijl/spec.js — STYLE_SPEC for "De Stijl". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a thick white lacquered square slab standing on a small beech table easel in a pale gallery. Black bars
// are separate raised lacquer strips (4 mm proud) that slide in through the slab edge and stop dead against the bar
// they meet; three cells become slightly recessed lacquer pockets that fill from the bottom with pure red, blue and
// yellow, one more with pale grey; every other cell stays white. Gloss highlights slide over the lacquer as the
// camera moves. The split, the bar order and all times live in grid-plan.js; colours, sizes and light live here.

export const STYLE_SPEC = {
  id: "de-stijl",
  name: "De Stijl",
  description:
    "Only lines and three colours: a thick white lacquered square slab on a small beech table easel in a pale gallery. A seeded recursive split divides the square into ten or eleven unequal rectangles (no halves, no slivers, no two cells of the same area). Black lacquer bars, raised 4 mm, slide in through the slab edge longest first at an even speed and stop dead against the bar they meet; two stop short of the edge on purpose. Then three cells that never touch sink into shallow pockets and fill from the bottom with red, blue and yellow lacquer that levels out, and one turns pale grey. Neutral tone mapping keeps the primaries pure; a gallery strip light sweeps across the gloss at the end.",
  palette: {
    bg: "#eeedea",
    wall: "#f1f0ed",
    table: "#e6dccb",
    beech: "#d9b88c",
    white: "#f7f7f4",
    primer: "#ecece8",
    black: "#121212",
    red: "#d6231a",
    blue: "#1846b8",
    yellow: "#f5c211",
    grey: "#cfd2d4",
    tick: "#1a1a1a",
    plate: "#121212",
    plateInk: "#ffffff",
    plateRule: "#f4f2ec",
  },
  world: {
    background: "#eeedea",
    sky: null,
    fog: null,
    environment: null,          // the studio env below carries the reflections
    toneMapping: "neutral",
    exposure: 1.12,
    shadowType: "auto",
  },
  materials: {
    lacquer: { type: "physical", baseColor: "#f7f7f4", roughness: 0.26, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 },
    bar: { type: "physical", baseColor: "#121212", roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 },
    colour: { type: "physical", baseColor: "#ffffff", roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 },
    beech: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.7, metalness: 0 },
    wall: { type: "standard", baseColor: "#f1f0ed", roughness: 0.96, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#d9d4cb", intensity: 0.5 },
    {
      id: "key", type: "directional", color: "#fffcf6", intensity: 3.0, position: [-2.3, 1.7, 0.9], target: [0, 0.35, 0],
      shadow: { softness: 1.4, mapSize: 2048, extent: 0.7, near: 1.2, far: 5, bias: -0.00006, normalBias: 0.0005 },
    },
    { id: "fill", type: "directional", color: "#eef3ff", intensity: 0.26, position: [1.8, 0.9, 1.6], target: [0, 0.35, 0] },
  ],
  post: {
    bloom: { strength: 0.18, radius: 0.3, threshold: 2.6 },
    vignette: { darkness: 0.14, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.05, far: 20, drift: { amp: 0, speed: 0.2 } }, // still holds keep the MP4 small
  text: { font: "sans", weight: 700, color: "#ffffff", height: 0.05 },

  // ---- the gallery environment (reflections only): pale room, two ceiling strips, a window box, a moving strip ----
  studio: {
    size: 256,
    sigma: 0.004,
    room: { w: 10, h: 6, d: 10, color: "#7c7c7a" },
    panels: [
      { id: "frontWall", kind: "softbox", size: [5.5, 2.2], pos: [0, 0.8, 4.6], intensity: 1.1, color: "#fbfaf7", soft: 0.35 },
      { id: "window", kind: "softbox", size: [1.4, 2.0], pos: [-3.0, 1.2, 3.4], intensity: 4.5, color: "#f4f8ff", soft: 0.22 },
      { id: "stripR", kind: "strip", size: [0.25, 2.6], pos: [3.4, 1.1, 3.0], intensity: 6, color: "#ffffff", soft: 0.3 },
      { id: "ceilA", kind: "strip", size: [6, 0.24], pos: [0, 2.9, 1.0], intensity: 4, color: "#fffaf0", soft: 0.3 },
      { id: "ceilB", kind: "strip", size: [6, 0.24], pos: [0, 2.9, -1.0], intensity: 3, color: "#fffaf0", soft: 0.3 },
    ],
    sweep: { size: [9, 0.3], radius: 4.2, from: 2.92, to: 3.6, intensity: 10, color: "#ffffff", soft: 0.35 },
    sweepLight: { intensity: 0, color: "#ffffff" },
    quantum: 0.002,
  },

  // ---- the slab, bars, pockets (metres) ----------------------------------------------------------------------
  slab: {
    side: 0.6,            // square
    thick: 0.045,
    radius: 0.004,        // lacquered edge round-over
    lean: 8,              // degrees back from vertical on the easel
    ledgeY: 0.075,        // top of the easel ledge above the table
  },
  bar: { width: 0.016, proud: 0.004, embed: 0.003, radius: 0.0012, overlap: 0.0003 },
  pocket: { depth: 0.0024, lip: 0.006, edge: 0.0007, meniscus: 0.0022, wave: 0.0022, waveLength: 0.085, gloss: 0.18 },
  easel: { wood: 0.022, ledgeDepth: 0.058, lip: 0.012, mast: 0.026, clamp: 0.05 },
  ticks: { width: 4, color: "#0c0c0c", step: 0.02, minor: 0.006, major: 0.014, inset: 0.016, z: 0.0004 },
  room: { table: { w: 2.4, d: 1.6 }, wallZ: -0.62 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) -----------------------------
  caption: {
    x: 470, y: 922, w: 980, h: 100, cap: 40, capRatio: 0.72,
    font: '"Futura", "Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#121212", ink: "#ffffff", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.6, root: 130.81, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.2 },
    slide: { gain: 0.28 },
    stop: { gain: 0.84 },
    note: { gain: 0.62 },
  },
  sfx: { enter: "whir", exit: "whoosh", move: "whir", land: "click", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "A bar slides in along its own line through the slab edge at an even speed (a short smooth start) and stops dead against the bar it meets.",
    "Bars arrive longest first among those whose end-bars are already in place; a bar never starts arriving before the bar it stops against.",
    "A colour pocket sinks 2.4 mm in a tenth of a second, then lacquer rises from its bottom edge with a wavy front that levels out flat.",
    "Holds are still (no drift) so the lacquer and the MP4 stay clean; highlights move only when the camera or the gallery strip moves.",
  ],
};
