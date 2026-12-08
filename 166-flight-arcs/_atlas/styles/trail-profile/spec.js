// styles/trail-profile/spec.js — STYLE_SPEC for "Trail Profile". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a bright tabletop terrain model (pale green lowlands, sage slopes, grey rock, white summits, soft contour
// banding) on a walnut plinth, crisp low sun from the front-left. A bold orange trail with small stone cairns. Under the
// trail hangs a translucent curtain down to the plinth top, coloured by slope (green gentle, amber steady, red steep);
// it peels off the mountain and unrolls into an elevation profile standing in front of the model.
// terrain-plan.js plans the land, the trail, every time, the camera and the sound cues.

export const STYLE_SPEC = {
  id: "trail-profile",
  name: "Trail Profile",
  description:
    "The climb, laid bare: a bright tabletop terrain model with a bold orange trail that switchbacks up to a saddle. A translucent curtain drops from the trail to the model's base, coloured by slope, then peels off the mountain column by column and unrolls into a flat elevation profile standing in front of the model; the steepest stretch pulses red on the chart and on the trail behind it. Wind pad, boot-step ticks, cloth swishes, a paper snap and one low note.",
  palette: {
    bg: "#e6ecef",
    table: "#dde2e4",
    plinth: "#6e4b33",
    plinthEdge: "#4b3222",
    floor: "#e2e7e4",
    low: "#8fc46c",
    low2: "#acd585",
    mid: "#b3bd8f",
    rock: "#aaa59c",
    rockDark: "#86817a",
    snow: "#f8fafc",
    skirt: "#efe6d4",
    trail: "#ff7a1a",
    trailGuide: "#ffb27a",
    pin: "#ff6a12",
    pinStem: "#fafafa",
    cairn: "#9d978e",
    green: "#38b257",
    amber: "#f4a51c",
    red: "#e8392b",
    redHot: "#ff5a40",
    chartInk: "#3b3530",
    caption: "#1f2a30",
    captionEdge: "#ff7a1a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#e6ecef",
    sky: null,
    fog: { color: "#e6ecef", near: 12, far: 30 },
    environment: "room",
    environmentIntensity: 0.22,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#dde2e4", roughness: 0.85, metalness: 0 },
    plinth: { type: "standard", baseColor: "#6e4b33", roughness: 0.55, metalness: 0 },
    floor: { type: "basic", baseColor: "#e2e7e4" },
    cairn: { type: "standard", baseColor: "#9d978e", roughness: 0.8, metalness: 0, flatShading: true },
    pinHead: { type: "standard", baseColor: "#ff6a12", roughness: 0.35, metalness: 0, emission: { color: "#ff6a12", strength: 0.35 } },
    pinStem: { type: "standard", baseColor: "#fafafa", roughness: 0.4, metalness: 0.1 },
    rail: { type: "standard", baseColor: "#3b3530", roughness: 0.5, metalness: 0.2 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#eef4ff", groundColor: "#cfc8bb", intensity: 0.55 },
    {
      id: "sun", type: "directional", color: "#fff1dc", intensity: 3.6, position: [-6.0, 2.7, 1.4], target: [0.2, 0.2, -0.2],
      shadow: { softness: 2.5, mapSize: 4096, extent: 3.9, near: 0.5, far: 20, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#dbe6ff", intensity: 0.45, position: [4.0, 3.0, 3.0], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.35, radius: 0.35, threshold: 2.2 },
    vignette: { darkness: 0.16, offset: 1.25 },
  },
  camera: { fov: 32, near: 0.05, far: 60, drift: { amp: 0, speed: 0.2 } }, // the planner's camAt(t) drives the camera
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the model ----------------------------------------------------------------------------------------------
  terrain: {
    bands: [[0.0, "low"], [0.16, "low2"], [0.32, "mid"], [0.52, "rock"], [0.86, "snow"]], // height stops (m) -> palette
    steepRock: [0.85, 1.6],   // slope range where any height turns to rock
    contourDark: 0.2,         // how dark the soft contour lines are (0..1)
    contourWidth: 1.15,       // line width in px (analytic AA)
    bandStep: 0.07,           // how much colour steps at each contour (soft hypsometric banding)
    skirtStrata: 0.06,        // darker strata lines on the model sides
  },
  trail: { width: 7, guideWidth: 3, guideLevel: 0.55, redWidth: 11 },
  curtain: { opacity: 0.88, opacityFlat: 0.97, hem: 0.016, hemChart: 0.028, columnEvery: 0.1, columnDark: 0.16, shade: 0.28, gridEvery: 0.1, gridDark: 0.22, pulseGain: 0.75 },
  pin: { head: 0.034, stem: 0.085 },
  cairn: { size: 0.024 },

  // ---- overlay caption (bottom-left, fixed plate; cap height 44 px = 4.1 % of 1080) ------------------------------
  caption: {
    x: 96, y: 912, w: 980, h: 104, cap: 44, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1f2a30", edge: "#ff7a1a", ink: "#ffffff", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16], brightness: 750, attack: 1.4, release: 2.2 },
    wind: { gain: 0.16 },
    step: { gain: 0.34 },
    cloth: { gain: 0.3 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "The camera orbits the model while the bold orange trail inks itself from the valley floor; cairns pop up as it passes.",
    "A map pin runs the trail to the saddle; the camera chases it low on a smoothed rail so the switchbacks swing across the frame.",
    "The terrain turns see-through and a curtain falls from the trail to the base level, column by column, with a small bounce.",
    "Each column peels off on an arc and lands at its chart station: the curtain leaves the mountain and straightens into a profile.",
    "The red (steepest) stretch pulses on the chart and on the trail on the model behind it.",
  ],
};
