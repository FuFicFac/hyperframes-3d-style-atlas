// styles/bauhaus/spec.js — STYLE_SPEC for "Bauhaus". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js, form-plan.js callers) and the browser. Units: metres.
//
// The look: a pale warm-grey studio table against a pale wall. Big solid primitives in matte primary paint: a red cube,
// a blue sphere sitting on a flat blue disc, a yellow triangular prism, two black square bars and a white quarter-ring.
// One hard, almost frontal key light (a little right of the camera and a little below the table top, like a low studio
// lamp) throws crisp shadows UP and to the RIGHT onto the wall, so the wall carries a second, flat copy of the
// composition: the same square, circle and triangle as dark shapes. A soft top light models the top faces and leaves soft
// contact shadows on the table. Captions are lower case, a geometric sans, under one thick black rule.
// Every pose, every camera sample and every sound cue comes from form-plan.js; colours, sizes and light live here.

export const STYLE_SPEC = {
  id: "bauhaus",
  name: "Bauhaus",
  description:
    "Circle, square, triangle as real solids: a red cube, a blue sphere on a flat blue disc and a yellow triangular prism in matte primary paint slide onto a pale studio table, black bars slide in, and everything stacks into one balanced, asymmetric composition (prism on cube, sphere held by a long black diagonal, a white quarter-ring rocking to rest). A hard near-frontal key throws the composition's flat twin onto the wall as crisp shadows. A dolly zoom flattens the solids into a poster (square, circle, triangle) and an orbit turns them back into solids. Lower-case geometric captions under a thick black rule.",
  palette: {
    bg: "#e4ded3",
    wall: "#ece7de",
    table: "#ddd6ca",
    tableEdge: "#cfc7b9",
    red: "#d2352b",
    blue: "#1f55b0",
    yellow: "#f2bd1f",
    black: "#191919",
    white: "#f4f1ea",
    caption: "#f6f3ec",
    captionInk: "#151515",
    captionRule: "#151515",
  },
  world: {
    background: "#e4ded3",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.22,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    red: { type: "physical", baseColor: "#d2352b", roughness: 0.62, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.45 },
    blue: { type: "physical", baseColor: "#1f55b0", roughness: 0.6, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.45 },
    yellow: { type: "physical", baseColor: "#f2bd1f", roughness: 0.62, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.45 },
    black: { type: "physical", baseColor: "#191919", roughness: 0.5, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.4 },
    white: { type: "physical", baseColor: "#f4f1ea", roughness: 0.6, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.45 },
    wall: { type: "standard", baseColor: "#ece7de", roughness: 0.95, metalness: 0 },
    table: { type: "standard", baseColor: "#ddd6ca", roughness: 0.85, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fffaf2", groundColor: "#b9b0a2", intensity: 0.85 },
    {
      // the key: nearly frontal, a little LEFT of the camera axis and a little BELOW the table top, so the solids'
      // shadows climb up and to the right on the wall (a second, flat composition) and never fall across the table.
      id: "key", type: "directional", color: "#fff6e8", intensity: 2.3,
      position: [-1.95, -1.55, 15.4], target: [0, 0.6, 1.4],
      shadow: { softness: 1.2, mapSize: 4096, extent: 3.4, near: 6, far: 26, bias: -0.0002, normalBias: 0.012 },
    },
    {
      // the top light: soft, from above-right-front; models the top and right faces, soft contact shadows on the table
      id: "top", type: "directional", color: "#f3f5ff", intensity: 1.75,
      position: [2.6, 5.6, 4.8], target: [0, 0, 2.2],
      shadow: { softness: 6, mapSize: 2048, extent: 3.2, near: 2, far: 14, bias: -0.0004, normalBias: 0.02 },
    },
  ],
  post: {
    bloom: { strength: 0.2, radius: 0.3, threshold: 3.0 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.3, far: 80, drift: { amp: 0, speed: 0.2 } },
  text: { font: "sans", weight: 700, color: "#151515", height: 0.1 },

  // ---- the forms (metres). y = 0 is the table top, z = 0 the wall, +z toward the viewer. -------------------------
  form: {
    cube: 0.78,                       // side
    sphere: { r: 0.36 },
    disc: { r: 0.34, h: 0.03 },       // the flat blue disc the sphere sits on
    prism: { a: 0.78, L: 0.7 },       // equilateral triangle side, length along its axis
    bar: { b: 0.085, alpha: 24 },     // square section; the long bar's lean in degrees
    post: { len: 1.75, gap: 0.14 },   // the second black bar: stands upright just right of the ring
    ring: { ro: 0.55, ri: 0.38, d: 0.09, footDeg: 25 },  // the long bar's foot rests on its inner arc, 25 deg left of the bottom
    bevel: 0.014,
    row: { z: 2.4, cubeX: -1.15, prismX: 1.55 },        // where the three land in beat 1 (the sphere's x is final already)
    stack: { cubeX: -0.75, sphereGap: 0.4, prismShift: -0.06, laneBack: 0.5, laneFront: 0.5 },
    table: { w: 8.4, d: 3.0, h: 1.6, edge: 0.012 },     // top at y = 0, from the wall (z = 0) to z = d
    wall: { w: 18, h: 8, y0: -2 },
  },

  // ---- overlay caption: bottom-left, fixed. Lower case, geometric sans, one thick black rule. -------------------------
  caption: {
    x: 100, y: 896, w: 860, h: 116, rule: 11, cap: 41, capRatio: 0.7,
    font: '"Futura", "Avenir Next", "Century Gothic", "Helvetica Neue", Arial, sans-serif', weight: 700,
    plate: "#f6f3ec", ink: "#151515", roll: 0.3, lower: true,
  },

  sound: {
    bed: { gain: 0.42, root: 130.81, chord: [0, 7, 12, 16], brightness: 820, attack: 1.2, release: 2.2 },
    hits: 2.0,                      // one master factor on every event (not the bed): sets the peak
    // one pitch per shape (a C major triad split across the three solids)
    pitch: { cube: 392.0, sphere: 523.25, prism: 659.25 },
    wood: { gain: 0.34 },
    bell: { gain: 0.2 },
    slide: { gain: 0.16 },
  },
  sfx: { enter: "paper", exit: "whoosh", move: "paper", land: "marimba", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Solids slide on the table and stop with a decelerating ease; nothing bounces except the quarter-ring, which rocks on its arc (rolling without slipping) and settles with a damped closed-form swing.",
    "A dolly zoom (field of view 24 -> 4 degrees while the camera backs off to keep the frame height) flattens the solids into a poster: square, circle, triangle; the reverse zoom plus an orbit turns them back into solids.",
    "The long black bar is solved, not placed by eye: its lean is fixed, its foot is where its underside is tangent to the sphere, and its length ends exactly on the prism's sloped face.",
    "Every pose is a pure function of t from one keyframe table (form-plan.js); the camera is a closed-form function of t too.",
  ],
};
