// styles/radar-sweep/spec.js — STYLE_SPEC for "Radar Sweep". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a bright sunny coast seen from the air. A grassy headland on a pale-sand shore runs out into a turquoise
// sea; on its tip a small white-and-red station carries a turning parabolic dish. Toy boats (white hulls, coloured
// cabins) cut white V wakes; a small white plane crosses. Pulses leave the dish as pale-cyan arcs across the water and
// come back from the boats as fainter amber rings. Seen straight down, the whole coast is repainted, sweep by sweep,
// into a round green radar scope with range rings in a grey console: the same layout as glowing blips.

export const STYLE_SPEC = {
  id: "radar-sweep",
  name: "Radar Sweep",
  description:
    "Echoes on a clock face: a bright toy-like coast — grassy headland, white station with a turning dish, turquoise sea, three boats and a small plane. Pulse arcs leave the dish across the water and fainter echo rings come back from the boats, the farther boat later. The camera rises to look straight down and the beam repaints the sea, sweep by sweep, into a round green radar scope with range rings in a grey console: the same layout as glowing blips that fade into trails along each course.",
  palette: {
    bg: "#bfe3f2",
    skyTop: "#7fc2ea",
    skyHorizon: "#e2f3fa",
    sea: "#1fa3c6",
    seaDeep: "#167fae",
    shallow: "#5fd6d2",
    foam: "#f4fbff",
    sand: "#ecd9a4",
    grass: "#7fc05f",
    grassDark: "#5ea54a",
    rock: "#b8a688",
    white: "#f6f4ee",
    red: "#d9473b",
    roof: "#c23b31",
    glass: "#2a3e4c",
    pulse: "#e9fdff",
    echo: "#ffc65a",
    boatA: "#ff8a2a",
    boatB: "#e8403a",
    boatC: "#ffd23c",
    plane: "#f2f2f0",
    console: "#a8adae",
    consoleDark: "#636a6d",
    bezel: "#2d3134",
    phosphorBg: "#062a17",
    phosphor: "#4dff8a",
    phosphorHot: "#d8ffe4",
    land: "#2fae5e",
    caption: "#0f3550",
    captionEdge: "#7fe7ff",
    captionInk: "#ffffff",
  },
  world: {
    background: "#bfe3f2",
    sky: { top: "#7fc2ea", horizon: "#e2f3fa", horizonAt: 0.62 },
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    white: { type: "standard", baseColor: "#f6f4ee", roughness: 0.55, metalness: 0 },
    red: { type: "standard", baseColor: "#d9473b", roughness: 0.5, metalness: 0 },
    roof: { type: "standard", baseColor: "#c23b31", roughness: 0.6, metalness: 0 },
    glass: { type: "physical", baseColor: "#2a3e4c", roughness: 0.15, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.1 },
    steel: { type: "physical", baseColor: "#d7dcde", roughness: 0.3, metalness: 0.75 },
    dish: { type: "physical", baseColor: "#f3f3ef", roughness: 0.35, metalness: 0.1, clearcoat: 0.5, clearcoatRoughness: 0.2, side: "double" },
    dark: { type: "standard", baseColor: "#33393d", roughness: 0.6, metalness: 0.1 },
    land: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0, vertexColors: true },
    hull: { type: "physical", baseColor: "#f8f7f2", roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 },
    deck: { type: "standard", baseColor: "#d8b27e", roughness: 0.7, metalness: 0 },
    plane: { type: "physical", baseColor: "#f2f2f0", roughness: 0.35, metalness: 0.05, clearcoat: 0.5, clearcoatRoughness: 0.2 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#eaf6ff", groundColor: "#8fb6a8", intensity: 1.35 },
    {
      id: "sun", type: "directional", color: "#fff3df", intensity: 2.6, position: [-30, 60, 35], target: [10, 0, -10],
      shadow: { softness: 3, mapSize: 2048, extent: 75, near: 5, far: 200, bias: -0.0006, normalBias: 0.05 },
    },
  ],
  post: {
    bloom: { strength: 0.6, radius: 0.45, threshold: 2.6 },
    vignette: { darkness: 0.12, offset: 1.25 },
  },
  camera: { fov: 35, near: 0.5, far: 900, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the coast ----------------------------------------------------------------------------------------------------
  land: { tip: [6, 1], neck: [-70, 6], r0: 10, r1: 17, coastX: -78, seed: 149, wobble: 3.2, plateau: 4.2, cliff: 3.0, roll: 0.9 },
  landGrid: { x0: -150, x1: 24, z0: -110, z1: 110, step: 1.0 },
  maskTex: { x0: -160, x1: 40, z0: -110, z1: 110, size: 512 },
  bushes: { seed: 149, count: 70, x0: -110, x1: 14, clear: 7 },
  station: { ground: 4.2, house: [4.2, 2.8, 4.2], mast: 2.2, dishR: 1.9, dishDepth: 0.55, tilt: 0.16 },
  sea: { size: 1800, waveAmp: 0.08, waveScale: 0.09 },
  ring: { width: 1.1, glow: 7.0, level: 2.6, echoLevel: 1.5, edgeIn: 4, edgeOut: 1.5 }, // edges in degrees of the sector
  wake: { width: 0.7, spread: 0.32, length: 9, level: 0.6 },
  boat: { len: 8.4, beam: 3.0, depth: 1.25, cabin: [3.0, 1.5, 2.0] },

  // ---- the scope ----------------------------------------------------------------------------------------------------
  scope: {
    y: 0.05, size: 520, bezel: 5.5, rings: 4, tick: 10,
    sweepTau: 0.28,       // s: afterglow behind the sweep line
    landTau: 1.1,         // s: land clutter fade between sweeps
    landLevel: 0.28,      // land clutter floor (of the fresh level)
    blipSigma: 0.95,      // m: blip gaussian (σ ≈ 8 px at the top-down scale of 8.3 px/m; core ≥ 16 px across)
    blipLevel: 4.2,       // HDR level of a fresh blip (bloom threshold 2.6)
    sweepLevel: 2.9,
    wipeSoft: 2.5,        // m: soft edge of the repaint wipe (constant width at every range)
  },

  // ---- overlay caption (lower right, fixed plate; two lines; cap height 36 px = 3.3 % of 1080) ------------------------
  caption: {
    x: 1330, y: 838, w: 480, h: 150, cap: 36, capRatio: 0.71, lineH: 1.16, roll: 0.32,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#0f3550", edge: "#7fe7ff", ink: "#ffffff", dot: "#7fe7ff",
  },
  sound: {
    bed: { gain: 0.34, root: 98, chord: [0, 7, 12, 16], brightness: 650, attack: 1.2, release: 1.6 },
    surf: { gain: 0.16 },
    ping: { gain: 1.1 },
    echo: { gain: 0.9 },
    paint: { gain: 0.6 },
  },
  sfx: { enter: "blip", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The antenna turns at a constant rate: bearing φ(t) = φ0 + ω·t; one turn every `period` seconds.",
    "Every half turn a pulse arc leaves the antenna along its bearing at speed c and fades toward the range limit.",
    "Where an arc meets a boat (planned straight courses), a fainter amber echo ring grows from the boat and reaches the antenna after the same delay: farther boats answer later.",
    "Seen straight down, the beam repaints the sea into the scope bearing by bearing during one turn; each target is a blip painted when the beam crosses its bearing and fading as exp(−age/τ), so trails of dots follow each course.",
  ],
};
