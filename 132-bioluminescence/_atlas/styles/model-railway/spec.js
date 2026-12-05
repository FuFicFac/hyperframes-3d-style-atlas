// styles/model-railway/spec.js — STYLE_SPEC for "Model Railway": a hobby layout on a plywood baseboard under bright
// room light. Plain data only (no THREE, no window): importable from Node (export-spec, scene.config.js) and the browser.
// Units: 1 unit = 1 "layout metre" (the whole board is 11.8 x 6.6); Y-up; colours sRGB hex; angles radians.
export const STYLE_SPEC = {
  id: "model-railway",
  name: "Model Railway",
  description:
    "A model railway layout on a plywood baseboard under bright hobby-room light: green flock hills with a tunnel, toy trees and houses, " +
    "a ballasted oval with a passing loop and a painted sky backscene. Two box-and-cylinder trains in primary red and blue run an exact " +
    "timetable; the track is cut into signalled blocks whose ballast lights up with the train that holds them.",
  palette: {
    wall: "#efe4d2",
    sky: "#8fc9f2",
    skyLow: "#e3f1fb",
    flock: "#5fb83c",
    flockDark: "#3c8f2c",
    flockLight: "#93d24f",
    earth: "#9a7a4e",
    rock: "#9c968a",
    ballast: "#b3ada3",
    sleeper: "#5b4232",
    rail: "#c9ccd2",
    ply: "#d9b27c",
    red: "#e3261b",
    blue: "#1a62e6",
    cream: "#fff1c9",
    ink: "#1b2230",
    signalRed: "#ff2a1a",
    signalGreen: "#22ff5a",
    // block identity colours (beat 2): four clear hues that are neither train colour nor signal colour
    blocks: ["#ffc61a", "#19c2b4", "#a55cf0", "#ff8a1f"],
  },
  world: {
    background: "#efe4d2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.38,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    sleeper: { type: "standard", baseColor: "#5b4232", roughness: 0.85, metalness: 0 },
    rail: { type: "standard", baseColor: "#9fa4ad", roughness: 0.5, metalness: 0.6 },
    stone: { type: "standard", baseColor: "#b9ad99", roughness: 0.9, metalness: 0 },
    dark: { type: "standard", baseColor: "#121315", roughness: 0.95, metalness: 0 },
    signalPost: { type: "standard", baseColor: "#3a3f47", roughness: 0.55, metalness: 0.3 },
    signalHead: { type: "standard", baseColor: "#15171b", roughness: 0.45, metalness: 0.1 },
    chassis: { type: "standard", baseColor: "#1f2228", roughness: 0.55, metalness: 0.2 },
    roof: { type: "standard", baseColor: "#e9e6df", roughness: 0.6, metalness: 0 },
    gold: { type: "standard", baseColor: "#e8b730", roughness: 0.3, metalness: 0.75 },
    trunk: { type: "standard", baseColor: "#6b4a2f", roughness: 0.9, metalness: 0 },
    house: { type: "standard", baseColor: "#fbf3e3", roughness: 0.8, metalness: 0 },
    roofRed: { type: "standard", baseColor: "#d2452f", roughness: 0.7, metalness: 0 },
    roofSlate: { type: "standard", baseColor: "#4d5d73", roughness: 0.7, metalness: 0 },
    water: { type: "physical", baseColor: "#3aa0dc", roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 },
    platform: { type: "standard", baseColor: "#d8d2c6", roughness: 0.85, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#eaf4ff", groundColor: "#9c8a66", intensity: 1.55 },
    {
      id: "key", type: "directional", color: "#fff4e2", intensity: 2.45, position: [-5, 10, 7], target: [0, 0, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 7.6, near: 1, far: 30, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#dce9ff", intensity: 0.55, position: [7, 5, 4], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.6, radius: 0.35, threshold: 1.9 },
    vignette: { darkness: 0.22, offset: 1.15 },
  },
  camera: { fov: 35, near: 0.05, far: 80, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.4 },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "blip", bed: "pad" },
  motion: [
    "Trains run a piecewise closed-form timetable (speed linear between keys); wheels turn by s / r.",
    "Block ballast fills with its colour along the block (beat 2), then lights in the colour of the train holding it.",
    "Signals snap: a 0.07 s lamp cross-fade plus an expanding ring in the new colour.",
    "Camera: one move per beat, tracking shots keyed from the timetable, still holds otherwise.",
  ],

  // ---- layout (style-specific tuning blocks) -------------------------------------------------------------------
  board: { w: 11.8, d: 6.6, thick: 0.32, plyLayers: 7 },
  track: {
    R: 1.75, straight: 6,
    gauge: 0.26, bedTop: 0.06, bedW: 0.62, bedBase: 0.84, sleeperW: 0.5, sleeperD: 0.075, sleeperH: 0.026, sleeperStep: 0.15,
    railW: 0.034, railH: 0.044, ds: 0.04,
  },
  passingLoop: { x0: -2.9, x1: 2.9, flat: 1.55, offset: -0.62 },  // inside the front straight (towards the loop centre)
  tunnel: { portalW: 1.22, portalH: 1.12, archW: 0.66, archH: 0.78, depth: 0.14, plug: 0.28 },
  terrain: {
    res: 0.06, cut0: 0.43, cut1: 0.98, edge: 0.5, front0: 2.1, front1: 2.85,
    hills: [
      { x: -4.55, z: 0.0, sx: 1.6, sz: 2.25, h: 1.95 },     // the tunnel hill over the left curve
      { x: 3.6, z: -3.0, sx: 1.9, sz: 0.9, h: 0.95 },
      { x: -1.4, z: -3.1, sx: 1.7, sz: 0.75, h: 0.7 },
      { x: 1.3, z: 0.1, sx: 1.2, sz: 0.55, h: 0.12 },
    ],
    noise: { amp: 0.06, scale: 1.3, seed: 29 },
  },
  pond: { x: -0.95, z: -0.3, rx: 0.62, rz: 0.36 },
  trees: { count: 74, seed: 41, minTrack: 0.62, scale: [0.75, 1.25] },
  backscene: { h: 4.2, wing: 3.0, clouds: 13, seed: 5 },
  signal: { post: 1.05, headW: 0.22, headH: 0.44, headD: 0.12, lamp: 0.068, side: 0.5, halo: 0.46, emit: 2.6 },
  train: {
    gauge: 0.26, width: 0.38, wheelR: 0.085,
    red: { body: "#e3261b", trim: "#fff1c9", wheel: "#b01810" },
    blue: { body: "#1a62e6", trim: "#ffd21a", wheel: "#123f9a" },
  },
  tint: { fill: 0.5, freeMix: 0.38, freeGlow: 0.0, occGlow: 1.35, revealGlow: 0.55 },

  // ---- overlay caption: an enamel layout sign, bottom-left inside the 5 % safe margin -----------------------------
  caption: {
    x: 96, y: 912, h: 104, cap: 50, capRatio: 0.71, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#173a5e", edge: "#ffffff", ink: "#ffffff", maxW: 1100, roll: 0.3,
  },

  sound: {
    bed: { gain: 0.42, root: 146.83, chord: [0, 7, 12, 16], brightness: 820, attack: 1.2, release: 2.2 },
    clack: { gain: 0.2 },
  },
};
