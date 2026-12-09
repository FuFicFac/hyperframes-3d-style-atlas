// styles/pop-halftone/spec.js — STYLE_SPEC for "Pop Halftone". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres unless noted.
//
// The look: a bright print-shop light table (white opal glass glowing in a white frame, a steel register-pin bar
// along the back). Four clear acetate films, each printed with ONE ink: yellow dots, red dots, blue dots (each on its
// own tilted screen) and a black sheet of bold outlines. Stacked on the pins, the films multiply the light coming up
// through them, so the inks overprint like real transparent inks and the dots add up to an original comic-style panel
// (a ringing rotary telephone in a starburst, a hand-lettered "RING!", a light-blue dot sky, a black frame line with a
// clear margin round it). Everything the planner decides (art shapes, tone table, sheet poses and timing) lives in
// dot-plan.js; colours, sizes and light live here.

export const STYLE_SPEC = {
  id: "pop-halftone",
  name: "Pop Halftone",
  description:
    "Dots make the picture: four clear acetate films on a glowing print-shop light table, each printed with one ink — big round yellow, red and blue dots on their own tilted screens, and a black sheet of bold outlines. The films slide in and drop onto steel register pins one by one; light from the table passes through every film, so overlapping dots multiply like transparent inks (red on yellow reads orange, blue on yellow green) and hovering films throw tinted dot shadows on the glass. When the black sheet lands, an original comic-style panel snaps into focus: a ringing rotary telephone in a starburst with a hand-lettered RING!. Up close it is only dots, sheet edges and the shadows between layers.",
  palette: {
    bg: "#e6e1d8",
    bench: "#dcd6cc",
    frame: "#f1f0ec",
    frameDark: "#b9b6ae",
    glass: "#ffffff",
    steel: "#a7adb3",
    // ink transmittance as DISPLAY colours (what 100 % ink over white light looks like); converted to linear in style.js
    inkYellow: "#ffe21a",
    inkRed: "#ee2b4c",
    inkBlue: "#2c9ce9",
    inkBlack: "#141414",
    acetate: "#fbfdfc",
    acetateEdge: "#cfdcd6",
    // caption (comic narration box)
    capPlate: "#fff3a6",
    capEdge: "#111111",
    capInk: "#111111",
  },
  world: {
    background: "#e6e1d8",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "none", // every lit value is kept at or under 1: the inks read exactly as designed
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bench: { type: "standard", baseColor: "#dcd6cc", roughness: 0.85, metalness: 0 },
    frame: { type: "standard", baseColor: "#f1f0ec", roughness: 0.42, metalness: 0 },
    frameDark: { type: "standard", baseColor: "#b9b6ae", roughness: 0.6, metalness: 0 },
    steel: { type: "standard", baseColor: "#b4b9be", roughness: 0.32, metalness: 0.0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#cfc8bc", intensity: 1.15 },
    {
      id: "key", type: "directional", color: "#fff6ea", intensity: 1.35, position: [-0.55, 1.6, 0.45], target: [0, 0, 0],
      shadow: { softness: 2.0, mapSize: 2048, extent: 0.75, near: 0.3, far: 4, bias: -0.0004, normalBias: 0.003 },
    },
  ],
  post: {},
  camera: { fov: 30, near: 0.02, far: 12, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#111111", height: 0.05 },

  // ---- the light table (metres; glass top at y = 0) ------------------------------------------------------------
  table: {
    glassW: 0.84, glassD: 0.6,     // glowing area
    border: 0.045,                 // white frame round the glass
    lip: 0.0035,                   // frame top above the glass
    height: 0.075,                 // box height (bench at y = -height)
    radius: 0.012,
    glow: 0.8,                     // linear emission of the glass (the light under the films)
    glowTint: "#fbfcff",
    room: 0.24,                    // how much of the glass brightness is reflected room light (shadows act on this part)
    pins: { x: [-0.21, 0.21], z: -0.205, r: 0.0028, h: 0.0075 },
    pinBar: { w: 0.56, d: 0.018, h: 0.0006 },
  },
  bench: { w: 6, d: 6 },

  // ---- the films ------------------------------------------------------------------------------------------------
  sheet: {
    w: 0.68, h: 0.46,              // nominal film size; each film is trimmed a little differently (dot-plan SHEETS.trim)
    panelOffset: [0, -0.01],       // panel centre in film coordinates (x right, y toward the pins)
    holeR: 0.0033,
    holes: [[-0.21, 0.205], [0.21, 0.205]],
    gap: 0.0013,                   // height between registered films (they never quite lie in contact: slight curl)
    base: 0.0007,                  // lowest film above the glass
    edgeBand: 0.0009,              // darker cut-edge band (refraction at the trimmed edge)
    edgeDark: 0.78,
    regMark: { r: 0.0062, line: 0.00055, arm: 0.0105 },
  },
  dots: {
    pitch: 0.003,                  // 3 mm screen pitch: ~9 px in the final wide, ~60 px in the close-up
    angles: [0, 15, 75],           // yellow, red, blue screen angles (degrees)
    rmax: 0.7,                     // tone texture value 1 = this radius / pitch
    fadePx: [3.2, 5.5],            // cells smaller than this on screen fade to their mean tone (no aliasing)
  },
  art: { tonePxPerMm: 2.5, inkPxPerMm: 3, sdfRange: 8 },
  shadow: { lightSize: 0.035 },    // angular size of the room light (rad): penumbra = distance x this

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 470, y: 934, w: 980, h: 98, cap: 40, capRatio: 0.72,
    font: '"Chalkboard SE", "Marker Felt", "Avenir Next", sans-serif', weight: 700,
    plate: "#fff3a6", edge: "#111111", ink: "#111111", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.34, root: 196, chord: [0, 4, 7, 12, 16], brightness: 1500, attack: 0.6, release: 1.6 },
    slide: { gain: 0.32 },
    land: { gain: 0.55 },
    ring: { gain: 0.05 },
    stab: { gain: 0.16 },
  },
  sfx: { enter: "paper", exit: "whoosh", move: "whoosh", land: "pop", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Each film slides in from its hover pose to just above register (eased, a slight flutter), then drops onto the register pins and settles with a tiny bounce.",
    "Dots never move on their film; overprint colours come only from films multiplying the light that passes through them.",
    "Hovering films throw tinted dot shadows on the glass whose blur grows with height; registered films cast tight dot shadows one gap apart.",
    "The black outline film lands last: lines that were doubled by parallax close onto the colour shapes and the picture snaps into focus.",
  ],
};
