// styles/peg-lights/spec.js — STYLE_SPEC for "Peg Lights". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a black hex pegboard set into a bright teal plastic lightbox on a pale birch craft table, a peach wall
// behind and a white tray of loose translucent pegs beside it. Empty holes show a faint warm glow from the lightbox.
// Pegs hop out of the tray (later: drop straight in), push through their hole with a click and light up in their own
// colour, throwing a soft halo onto the black board. One peg at a time becomes a curve, rows, then a whole picture;
// when the room lights go down only the glowing picture is left. pegs.js plans every peg (exact, seeded, Node-safe).

export const STYLE_SPEC = {
  id: "peg-lights",
  name: "Peg Lights",
  description:
    "One peg at a time: a black hex pegboard on a teal lightbox, on a bright birch craft table. Translucent coloured pegs hop out of a tray, push through their holes with a click and light from behind, each throwing a soft halo on the board. A curve, then rows, then a fast fill while the camera pulls back: the dots were a sailboat at sunset all along. The room lights go down and only the glowing picture is left. Instanced pegs, one board shader (holes, backlight, halos), plan-driven clicks.",
  palette: {
    bg: "#f2c7a4",
    wall: "#f4c9a6",
    table: "#e9d2ad",
    case: "#16b3a6",
    caseDark: "#0e7f78",
    board: "#15161c",
    tray: "#f6f2ea",
    backlight: "#fff0d6",
    caption: "#1b1d3a",
    captionEdge: "#ffd02e",
    captionInk: "#ffffff",
  },
  // peg colours by name (pegs.js COLORS order): bright, saturated, toy-like
  pegColors: {
    white: "#fff3d6", yellow: "#ffd21f", orange: "#ff7414", red: "#ff2f3a", pink: "#ff4fa6",
    violet: "#9a52ff", blue: "#2f80ff", navy: "#2a36b4", cyan: "#2fd8ff", green: "#3ee07a",
  },
  world: {
    background: "#f2c7a4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.5,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    wall: { type: "standard", baseColor: "#f4c9a6", roughness: 0.95, metalness: 0 },
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
    tableEdge: { type: "standard", baseColor: "#c9a77c", roughness: 0.6, metalness: 0 },
    case: { type: "physical", baseColor: "#16b3a6", roughness: 0.32, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 },
    caseDark: { type: "standard", baseColor: "#0e7f78", roughness: 0.5, metalness: 0 },
    tray: { type: "physical", baseColor: "#f6f2ea", roughness: 0.35, metalness: 0, clearcoat: 0.3 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff1e0", groundColor: "#c89a72", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff0dc", intensity: 2.4, position: [-1.2, 1.6, 1.4], target: [0, 0.2, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 0.7, near: 0.2, far: 5, bias: -0.0004, normalBias: 0.01 },
    },
    { id: "fill", type: "directional", color: "#d8e6ff", intensity: 0.7, position: [1.3, 0.8, 1.2], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.36, radius: 0.45, threshold: 1.05 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.01, far: 10, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.03 },

  // ---- the set ------------------------------------------------------------------------------------------------
  room: {
    wallZ: -0.55, wallW: 4, wallH: 2.4,
    table: { w: 2.2, d: 1.1, h: 0.03, z: 0.15 },
    tray: { x: -0.1, z: 0.115, w: 0.17, d: 0.1, h: 0.022, pegs: 70, seed: 131 },
  },
  // ---- the lightbox + board (hole grid in pegs.js BOARD) -----------------------------------------------------------
  box: {
    margin: 0.011,          // black board beyond the hole field
    border: 0.026,          // teal frame width
    depth: 0.07,            // case depth behind the board
    base: 0.034,            // plinth height under the frame
    lip: 0.005,             // frame stands proud of the board
    tilt: 0,                // board is upright (head-on camera in the hero)
  },
  board: {
    hole: 0.27,             // hole radius / pitch
    rim: 0.075,             // chamfer ring width / pitch
    surface: 0.045,         // board albedo-ish level (linear) under full room light
    sheen: 0.2,             // broad satin reflection under full room light
    back: 0.6,              // backlight seen in an empty hole (linear, peak at the centre)
    backDark: 0.2,          // backlight once the room is dark
    halo: 0.4,              // halo strength of a lit peg on the board (room lit)
    haloDark: 0.6,          // ... once the room is dark
    haloR: 1.9,             // halo kernel radius / pitch (compact, must stay < 2: the shader reads a 5 x 5 neighbourhood)
  },
  peg: {
    head: 0.43,             // head radius / pitch
    headH: 0.5,             // head height / pitch (dome included)
    shaft: 0.27,            // shaft radius / pitch
    emit: 0.78,             // lit emission (cap ~1.6; bloom carries the glow)
    emitDark: 1.3,          // lit emission once the room is dark
    flash: 0.6,             // extra brightness at the moment it lights (decays over flashT)
    flashT: 0.18,
    ambient: 0.55,          // unlit plastic in room light
    key: [-0.45, 0.6, 0.66],
  },
  dark: { t0: 11.8, t1: 12.7, room: 0.03, bloom: 0.6 },

  // ---- overlay caption (bottom-left plate, one line; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 84, y: 906, w: 900, h: 96, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1b1d3a", edge: "#ffd02e", ink: "#ffffff", dots: ["#ff7414", "#2f80ff", "#ffd21f"], roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 147, chord: [0, 4, 7, 11, 14], brightness: 900, attack: 1.2, release: 2.0 },
    push: { gain: 0.85 },
    light: { gain: 0.42 },
    tick: { gain: 0.22 },
    patter: { gain: 0.16 },
  },
  sfx: { enter: "click", exit: "whooshOut", move: "whoosh", land: "click", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "A peg hops out of the tray on a sine-eased arc, stops just in front of its hole, then pushes in (outCubic) and lights with a short flash.",
    "Later pegs drop straight in from in front of the board with a small seeded slant; the rate accelerates (rank r lands at t0 + T sqrt(r)).",
    "Fill order: the sun's rim as a curve (by pseudo-angle), then sea rows under it, then a jittered wave out from the first peg.",
    "Room lights go down on one eased ramp; pegs and halos brighten as the room darkens.",
  ],
};
