// styles/ant-farm/spec.js — STYLE_SPEC for "Ant Farm". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a thin upright habitat — two glass panes in a pale maple frame on a bright birch desk — filled with sand
// in three soft bands (pale gold, ochre, rust). Tunnels are hollows carved into the sand face behind the front pane,
// dark-edged with lit back walls; dug grains pile into a layered mound on top. Tiny simple ants (three dark
// ellipsoids, six thin legs) walk the dug graph. Everything is read from the dig plan (dig-plan.js) at time t.
//
// Inner coordinates (the `farm` block): x across the glass (0 = centre), y up from the inner floor of the habitat.

export const STYLE_SPEC = {
  id: "ant-farm",
  name: "Ant Farm",
  description:
    "Dig once, follow forever: a thin glass-and-maple ant habitat on a bright desk, sand in pale gold, ochre and rust bands. A seeded dig plan carves tunnels grain by grain — one shaft, branching galleries, three chambers — while tiny ants walk the dug graph to the frontier and carry every grain up to a layered mound (mound area = grains carried, asserted). A food store fills with pale seeds, then the shortest road from entrance to store glows faintly with traffic while the side tunnels empty. Dry dig ticks, grain patter, a rising marimba.",
  palette: {
    bg: "#dfe4d6",
    wall: "#dfe4d6",
    wallWarm: "#f4f1e2",
    desk: "#e2c79c",
    maple: "#ecd3a8",
    mapleEdge: "#d7b685",
    sandPale: "#edcf8a",
    sandOchre: "#cf9142",
    sandRust: "#a4512c",
    ant: "#2a160e",
    seed: "#f6ecd0",
    glow: "#ff9a3a",
    glowTint: "#ffd8a0",
    glass: "#e9f4ef",
    caption: "#2e1d12",
    captionEdge: "#f0b54a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#dfe4d6",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    wall: { type: "standard", baseColor: "#dfe4d6", roughness: 0.95, metalness: 0 },
    desk: { type: "physical", baseColor: "#ffffff", roughness: 0.48, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35 },
    maple: { type: "physical", baseColor: "#ffffff", roughness: 0.45, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 },
    mapleEdge: { type: "standard", baseColor: "#d7b685", roughness: 0.55, metalness: 0 },
    sand: { type: "standard", baseColor: "#ffffff", roughness: 0.94, metalness: 0 },
    ant: { type: "physical", baseColor: "#2a160e", roughness: 0.32, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25 },
    antLeg: { type: "standard", baseColor: "#3a2015", roughness: 0.5, metalness: 0 },
    seed: { type: "standard", baseColor: "#f6ecd0", roughness: 0.55, metalness: 0 },
    grain: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff7ea", groundColor: "#c9a77c", intensity: 0.9 },
    {
      id: "sun", type: "directional", color: "#fff0d6", intensity: 2.6, position: [-0.55, 0.85, 1.0], target: [0, 0.13, 0],
      shadow: { softness: 2.2, mapSize: 2048, extent: 0.36, near: 0.05, far: 3, bias: -0.0003, normalBias: 0.002 },
    },
    { id: "fill", type: "directional", color: "#e2ecff", intensity: 0.55, position: [0.8, 0.3, 1.0], target: [0, 0.13, 0] },
  ],
  post: {
    bloom: { strength: 0.18, radius: 0.3, threshold: 2.4 },
    vignette: { darkness: 0.14, offset: 1.25 },
  },
  camera: { fov: 30, near: 0.01, far: 6, drift: { amp: 0, speed: 0.2 } }, // keyed moves only; holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.02 },

  // ---- the habitat (world: centred on x = 0, standing on the desk at y = 0, front pane facing +z) -------------------
  habitat: {
    innerW: 0.44,        // glass opening
    innerH: 0.222,
    gap: 0.022,          // between the inner faces of the two panes (the sand slab thickness)
    glassT: 0.003,
    bar: 0.016,          // top and side frame bars
    bottomBar: 0.02,
    depth: 0.04,         // frame depth (z)
    baseH: 0.018, baseW: 0.5, baseD: 0.1, // plinth on the desk
    radius: 0.003,
  },
  room: { wallZ: -0.42, wallW: 2.2, wallH: 1.3, deskW: 2.0, deskD: 1.2, deskH: 0.03 },

  // ---- the farm (inner coordinates) -----------------------------------------------------------------------------------
  farm: {
    seed: 188,
    sand: {
      surface: { y: 0.165, waves: [[0.0014, 23, 0.4], [0.0007, 61, 1.9]] },
      // boundaries top -> bottom: pale gold / ochre, ochre / rust
      bands: [
        { y: 0.113, waves: [[0.0032, 14, 0.7], [0.0013, 37, 2.1]] },
        { y: 0.064, waves: [[0.0036, 11, 2.4], [0.0012, 41, 0.3]] },
      ],
      soft: 0.0007,          // band blend width
      tunnelDepth: 0.0045,   // hollows go this deep behind the front sand face
    },
    network: {
      entrance: 0.0,
      spacing: 0.0094,       // one cell = one step of tunnel = one grain load
      r: 0.0049,             // tunnel radius
      meander: 0.0014,
      shaftBottom: 0.077,
      branches: [
        { id: "store", from: ["shaft", 0.124], pts: [[0.018, 0.119]],
          chamber: { cx: 0.06, cy: 0.111, rx: 0.026, ry: 0.0125, r: 0.0088, cols: 2, rows: 2 }, priority: -1.5 },
        { id: "deep", from: ["shaft", "end"], pts: [[-0.017, 0.066], [-0.03, 0.057]],
          chamber: { cx: -0.058, cy: 0.043, rx: 0.026, ry: 0.0118, r: 0.0085, cols: 2, rows: 2 }, priority: 0.8 },
        { id: "west", from: ["shaft", 0.124], pts: [[-0.03, 0.12], [-0.058, 0.114]],
          chamber: { cx: -0.092, cy: 0.108, rx: 0.025, ry: 0.0115, r: 0.0085, cols: 2, rows: 2 }, priority: 1.0 },
        { id: "east", from: ["shaft", "end"], pts: [[0.026, 0.068], [0.07, 0.056], [0.115, 0.05], [0.16, 0.055], [0.19, 0.066]],
          priority: 1.6 },
      ],
    },
    // pacing: the entrance is broken at t = 0; the shaft goes down one cell at a time; branches wait for beat 3
    pace: { entrance: [-0.45, 0.75], shaft: [[1, 1.6], [2, 3.0], [3, 3.36]], shaftStep: 0.34, shaftDig: 0.26, release: 6.0 },
    colony: {
      n: 26,
      speed: 0.17, speedLoaded: 0.15, patrol: 0.08,
      dig: 0.17, turn: 0.1, drop: 0.12, pick: 0.16,
      maxWait: 0.9, lane: 0.0016,
      dump: { left: 0.74, near: 0.016, far: 0.1, rightFar: 0.056, first: 0.2, spreadAfter: 16 }, // grain drop spots round the entrance
      queue: 0.9,             // an ant may set out for a cell whose parent will be dug at most this long after it arrives
      chain: 0.9,             // .. and (galleries) whose parent's digging starts at most this long after the ant decides
      priorityWeight: 1.3,    // seconds of extra start time a branch's priority is worth
      digCutoff: 11.6,        // no dig trip may end after this (beat 5: side tunnels empty)
      foragers: [6.5, 6.7, 6.95, 7.2, 7.45, 7.7, 7.95, 8.2], // never dig: roam the surface near the food, carry seeds from these times
      firstSeedAt: 9.06,      // the first seed reaches the store just after beat 4 starts (it waits at the pile if early)
      seedGap: 0.12,          // seeds land in slot order, at least this far apart
      seedStart: 9.5,         // the diggers switch between seedStart ..
      seedSpread: 1.9,        // .. and seedStart + seedSpread
      tEnd: 15.6,
    },
    pile: { dx: 0.105, n: 60 },   // food: a heap of seeds on the surface right of the entrance
    seedSize: [0.0016, 0.00105, 0.001],
    grain: { w: 0.015, first: 0.5, widenAfter: 20 }, // mound bump half-width (raised cosine): first grains narrow          // mound bump half-width (raised cosine)
    crater: { depth: 0.0028, w: 0.008 },
    field: { w: 1100, h: 520, y1: 0.2 }, // tunnel field texture over the sand face (y 0 .. y1)
  },

  // ---- look ----------------------------------------------------------------------------------------------------------
  sandLook: {
    mottle: 0.07, mottleCell: 0.0032,
    speckle: 0.55, speckleCell: 0.00072, speckleFade: [0.22, 0.5], // packed-grain texture (Worley beads), faded below ~2.5 px
    backWall: 0.84,      // back wall of a hollow vs the face
    ao: 0.3, rim: 0.5, shadow: 0.5,
    wall: 0.5,           // a tunnel's side wall, seen only by parallax at the edge of an opening
    mound: 0.9,          // loose mound sand: a touch darker and grainier than the packed bed, rimmed at its edge
    glow: 0.3,           // trail glow emission (beat 5), on top of the warm tint
  },
  glassLook: { alphaFace: 0.03, alphaRim: 0.2, fresnelPower: 3.2, rimStrength: 0.18, envIntensity: 0.3, color: "#eef7f2",
    edge: "#cfe9dc", edgeLevel: 1.4, streak: 0.1 },
  ant: {
    len: 0.0088, legR: 0.00032, gaitStride: 0.016,
    head: [0.0029, 0, 0.00125, 0.0011, 0.0008],
    thorax: [0.0004, 0, 0.0016, 0.0007, 0.0007],
    gaster: [-0.0027, 0, 0.0021, 0.00145, 0.0012],
  },

  // ---- overlay caption (top centre, fixed plate; cap height 40 px = 3.7 % of 1080; clear of the top-left badge) ------
  caption: {
    x: 430, y: 52, w: 1060, h: 84, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#2e1d12", edge: "#f0b54a", ink: "#ffffff", bands: ["#edcf8a", "#cf9142", "#a4512c"], roll: 0.14,
  },

  sound: {
    bed: { gain: 0.34, root: 98, chord: [0, 7, 12, 16], brightness: 560, attack: 1.4, release: 2.2 },
    room: { gain: 0.2 },
    dig: { gain: 0.26 },
    patter: { gain: 0.2 },
    seed: { gain: 0.3 },
    marimba: { gain: 0.74 },
  },
  sfx: { enter: "tick", exit: "whooshOut", move: "whoosh", land: "click", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "Every tunnel cell has a dig time from the plan; the hollow opens forward from its parent cell over the dig, so tunnels grow cell by cell.",
    "Ants walk only the dug graph at constant speed, keep to the right when passing, dig one cell, turn and carry that grain up to the mound.",
    "The mound is the sum of one raised-cosine bump per delivered grain (area = the grain's share of the dug cell); its strata keep the colour of the band each grain came from.",
    "After the food is found, ants switch one by one from digging to carrying seeds along the shortest entrance-to-store path; traffic on that path is tabled and drives a faint warm glow.",
  ],
};
