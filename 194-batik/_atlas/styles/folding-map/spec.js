// styles/folding-map/spec.js — STYLE_SPEC for "Folding Map". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a printed paper road map (cream paper, pastel land, blue sea and lakes, white / yellow / orange roads,
// small invented towns, no names) on a light birch table in daylight. The sheet is eight rigid 0.24 m panels with
// visible thickness, rounded crease bends and residual crease angles that catch the sun. A fat translucent
// yellow-green highlighter stroke marks the route, a red map pin marks "you are here". Geometry, art data and timing
// live in fold-plan.js.

export const STYLE_SPEC = {
  id: "folding-map",
  name: "Folding Map",
  description:
    "Unfold the road ahead: a printed paper road map, folded into a small packet, lands on a birch table, opens its half fold and springs its accordion out panel by panel (rigid creases, paper thickness, rounded bends), gets a red pin and a fat highlighter route, then lifts and refolds in a different order so the highlighted panel ends face up on top. The map is an invented country drawn in code: seeded towns, a Gabriel-graph road network, a sea, lakes and a river; the route is Dijkstra's shortest path.",
  palette: {
    bg: "#efe3cc",
    paper: "#f8f3e6",
    land: "#eef2dc",
    forest: "#cfe5b6",
    field: "#f6ebc6",
    hill: "#ecdfc3",
    water: "#a9d6f0",
    waterEdge: "#5fa7d4",
    river: "#86c2ea",
    urban: "#f7cdb6",
    townFill: "#ffffff",
    townInk: "#4b4440",
    city: "#cf513b",
    minor: "#ffffff",
    minorCase: "#9c9488",
    main: "#f7d548",
    mainCase: "#c2862a",
    highway: "#ee7744",
    highwayCase: "#a2432a",
    border: "#2f4f74",
    margin: "#fcf9f0",
    back: "#efe5d1",
    backGrid: "#a9c3d8",
    coverRed: "#e0533e",
    coverNavy: "#22406b",
    coverTeal: "#2f8f83",
    coverSun: "#ffd45e",
    coverRoad: "#f7cb47",
    hilite: "#d6f235",
    pin: "#e0302a",
    penBody: "#d4ee3f",
    penCap: "#2c7a4c",
    penFelt: "#e6fb52",
    ring: "#e0302a",
  },
  world: {
    background: "#efe3cc",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    paperFront: { type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0 },
    paperBack: { type: "standard", baseColor: "#ffffff", roughness: 0.88, metalness: 0 },
    paperEdge: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    bendFront: { type: "standard", baseColor: "#f1ecd9", roughness: 0.82, metalness: 0, side: "double" },
    bendBack: { type: "standard", baseColor: "#ece3cf", roughness: 0.88, metalness: 0, side: "double" },
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
    pinHead: { type: "physical", baseColor: "#e0302a", roughness: 0.22, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.1 },
    steel: { type: "physical", baseColor: "#d8dadf", roughness: 0.25, metalness: 0.95 },
    penBody: { type: "physical", baseColor: "#d4ee3f", roughness: 0.38, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25 },
    penCap: { type: "physical", baseColor: "#2c7a4c", roughness: 0.4, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 },
    penFelt: { type: "standard", baseColor: "#e6fb52", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fffaf0", groundColor: "#d6c4a6", intensity: 1.1 },
    {
      // daylight from the back-left, so the residual creases alternate light and shade and the lifted sheet's
      // shadow falls toward the camera
      id: "sun", type: "directional", color: "#fff4e2", intensity: 3.1, position: [-1.15, 0.88, -0.38], target: [0, 0, 0.05],
      shadow: { softness: 2.4, mapSize: 2048, extent: 0.7, near: 0.2, far: 4, bias: -0.00025, normalBias: 0.0015 },
    },
    { id: "fill", type: "directional", color: "#e6edff", intensity: 0.5, position: [1.1, 0.9, 1.2], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.12, radius: 0.3, threshold: 2.8 },
    vignette: { darkness: 0.12, offset: 1.25 },
  },
  camera: { fov: 32, near: 0.02, far: 12, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.04 },

  // ---- art resolution and look knobs ----------------------------------------------------------------------------
  art: {
    basePx: [768, 384], // low-res land-cover canvas for the whole sheet (soft pastel patches)
    panelPx: 1024, // front canvas per panel
    routePanelPx: 2048, // the route panel is seen close up
    backPx: 512,
    roadWidth: { 0: 0.0019, 1: 0.0029, 2: 0.0038 }, // fill widths (m); casings add 0.0012
    creaseWear: 0.0022,
  },
  hilite: { width: 0.0092, color: "#d2f22c", strength: 0.9 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 914, w: 920, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1f3b5c", edge: "#f2c230", ink: "#ffffff", roll: 0.13,
  },

  sound: {
    bed: { gain: 0.3, root: 174.61, chord: [0, 4, 7, 11, 14], brightness: 1100, attack: 1.2, release: 2.0 },
    paper: { gain: 0.55 },
    snap: { gain: 0.42 },
    thud: { gain: 0.78 },
  },
  sfx: { enter: "paper", exit: "paper", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Panels are rigid; every crease angle is a pure function of t, composed along a hinge chain with paper-thickness offsets.",
    "Unfold: half fold first, then the accordion springs out (outBack overshoot) and settles to ~10 degree residual creases.",
    "Refold in the air: the far row tucks under, then the columns roll under the route panel, which ends face up on top.",
    "Highlighter: a multiply-blended ribbon on the route panel revealed by arc length, a pen tip riding its head.",
  ],
};
