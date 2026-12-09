// styles/slide-puzzle/spec.js — STYLE_SPEC for "Slide Puzzle". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a chunky walnut tray on a pale birch desk holding a 4 x 4 grid: fifteen beech tiles with rounded edges and
// one empty cell showing the tray's dark green felt floor. One bold picture (a sunrise over two hills, four flat
// colours, drawn in code) is painted across all fifteen tiles; each tile also has its number engraved in its top-left
// corner (cut through the paint to the pale wood). Warm daylight, soft shadows in the gaps. The move table, times and
// every per-frame query live in puzzle-plan.js; colours, sizes and light live here.

export const STYLE_SPEC = {
  id: "slide-puzzle",
  name: "Slide Puzzle",
  description:
    "One gap moves everything: a chunky walnut tray on a bright birch desk holds fifteen rounded beech tiles and one empty cell of dark felt. A bold four-colour sunrise is painted across the tiles, each with its number engraved in the corner. The planner scrambles the solved board with seeded legal moves and solves it with a three-stage IDA* search (Manhattan heuristic), so the top rows lock in first; every move is a tile sliding into the gap (asserted), with a tiny lift of the leading edge and a click at the stop. Single moves carry a thin amber outline, a dotted trail follows the wandering gap, straight runs become pushes of two or three tiles, and the last tile clicks home under a soft light sweep.",
  palette: {
    bg: "#efe4d2",
    desk: "#efe2cb",
    tray: "#7a4a2b",
    felt: "#1d3c33",
    beech: "#e9cfa8",
    // the picture: four flat colours
    sky: "#a8def5",
    sun: "#ff5a12",
    hillBack: "#6dbb4a",
    hillFront: "#1e6a4c",
    engrave: "#f6e3c6",
    engraveShadow: "#3a2414",
    amber: "#ffad14",
    amberEdge: "#3a1f05",
    trail: "#ffffff",
    trailCore: "#20303f",
    glint: "#fff1cf",
    caption: "#1f2a36",
    captionEdge: "#f2a93b",
    captionInk: "#ffffff",
  },
  world: {
    background: "#efe4d2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.28,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    tile: { type: "physical", baseColor: "#ffffff", roughness: 0.5, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.35 },
    tray: { type: "physical", baseColor: "#ffffff", roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 },
    felt: { type: "standard", baseColor: "#ffffff", roughness: 1, metalness: 0 },
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.66, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff7ea", groundColor: "#c9a77d", intensity: 0.95 },
    {
      id: "sun", type: "directional", color: "#fff0d6", intensity: 2.05, position: [-0.9, 1.7, -0.55], target: [0, 0, 0],
      shadow: { softness: 2.2, mapSize: 2048, extent: 0.46, near: 0.2, far: 4, bias: -0.0003, normalBias: 0.004 },
    },
    { id: "fill", type: "directional", color: "#e6eeff", intensity: 0.42, position: [1.2, 0.9, 1.4], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.35, radius: 0.35, threshold: 2.2 },
    vignette: { darkness: 0.16, offset: 1.15 },
  },
  camera: { fov: 22, near: 0.05, far: 20, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.05 },

  // ---- the puzzle (metres) --------------------------------------------------------------------------------------
  puzzle: {
    pitch: 0.1,          // cell pitch
    tile: 0.094,         // tile width (6 mm gap between neighbours)
    thick: 0.028,        // tile thickness
    radius: 0.0045,      // rounded edge
    floorY: 0.012,       // felt top
    clearance: 0.002,    // tray pocket clearance each side
    border: 0.056,       // chunky tray rim width
    rimTop: 0.046,       // rim top (6 mm above the tile tops)
    rimBevel: 0.004,
    lift: { single: 3.2, push: 1.2 },  // leading-edge lift, degrees
  },
  picture: {
    px: 2048,            // atlas size for the 4 x 4 picture
    sun: { u: 0.565, v: 0.655, r: 0.205 },
    rays: { count: 11, from: 0.28, width: 7.5, start: 1.3 },   // wedges (degrees wide), start = x sun radius
    hillBack: [[0, 0.585], [0.14, 0.535], [0.3, 0.55], [0.48, 0.64], [0.66, 0.68], [0.84, 0.62], [1, 0.575]],
    hillFront: [[0, 0.845], [0.2, 0.79], [0.42, 0.8], [0.62, 0.74], [0.8, 0.705], [1, 0.73]],
    number: { cap: 0.0125, inset: 0.0105, weight: 800, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', shadow: 3 },
  },
  outline: { inner: 0.0028, outer: 0.0075, edge: 0.0011, level: 0.55 },
  glint: { level: 1.35 },
  sweep: { width: 0.08, level: 1.45, dir: [0.8, 0.6] },
  trail: { spacing: 0.016, r: 0.0042, rim: 0.0068, opacity: 0.9, start: 1.8 },
  room: { desk: { w: 6, d: 6, repeat: [5, 5] } },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 920, w: 920, h: 100, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1f2a36", edge: "#f2a93b", ink: "#ffffff", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.46, root: 110, chord: [0, 7, 12, 16, 19], brightness: 760, attack: 1.0, release: 2.0 },
    slide: { gain: 0.3 },
    click: { gain: 0.5 },
  },
  sfx: { enter: "paper", exit: "whoosh", move: "paper", land: "clack", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Every move is one tile sliding into the adjacent gap: eased from rest, stopping dead with a click, its leading edge lifted a few degrees mid-slide.",
    "A straight run of gap moves in the same direction is played as one push: two or three tiles share one displacement curve, so they never touch.",
    "The gap's continuous position runs opposite the tile it swaps with; a dotted trail can follow it across the tile tops.",
    "Rows 0 and 1 lock for good at known moves (the staged search keeps the gap out of them); a warm glint runs along each row as it locks.",
  ],
};
