// styles/gyroscope/spec.js — STYLE_SPEC for "Gyroscope". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a polished brass toy gyroscope (a holed flywheel inside a two-ring cage, steel tip, red pull cord on the
// axle) balanced on the cup of a teal-enamel pedestal tower with a brass-rimmed tray, on a pale round ash tabletop in
// a soft, bright cream studio. The brass reflects a small procedural room (window, softboxes, warm walls) baked once
// into a PMREM. Thin coloured arrows (spin axis, weight, drift) and the knob's trail are overlays tied to the plan.
// Geometry and timing live in precess.js (GYRO + the plan); colours, light and shading live here.

export const STYLE_SPEC = {
  id: "gyroscope",
  name: "Gyroscope",
  description:
    "Spin keeps it standing: a polished brass toy gyroscope on the cup of a teal pedestal tower, on a pale ash tabletop in a bright cream studio. Set down still, it topples onto its tray; a red pull cord whips off the axle and the holed flywheel blurs into a translucent disc. Spinning, it stands on its tip, leans far over without falling, and circles instead, at a rate exactly 1/spin from closed-form integrals. Thin arrows show the spin axis, the weight and the sideways drift; in the hero the spin fades, the holes start to show, the circling speeds up and the knob's trail draws widening loops.",
  palette: {
    bg: "#efe7da",
    backdropTop: "#f4efe6",
    backdropLow: "#e3d6c2",
    ashLight: "#f7eedf",
    ashMid: "#ecdcc2",
    ashDark: "#d6be9c",
    brass: "#e0b04a",
    steel: "#dfe3e8",
    teal: "#1f7480",
    tealDark: "#124650",
    cord: "#d8321e",
    spin: "#6a46ff",
    weight: "#ff5a2a",
    drift: "#10b860",
    trail: "#2a8cff",
    caption: "#1b2430",
    captionEdge: "#e0b04a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#efe7da",
    sky: null,
    fog: null,
    environment: null,          // style.js bakes its own room PMREM (see `env`)
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#e6b24c", roughness: 0.2, metalness: 1, clearcoat: 0.35, clearcoatRoughness: 0.12 },
    brassSatin: { type: "physical", baseColor: "#d9a443", roughness: 0.34, metalness: 1 },
    steel: { type: "physical", baseColor: "#e8ebef", roughness: 0.12, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.1 },
    teal: { type: "physical", baseColor: "#1f7480", roughness: 0.28, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.08 },
    ash: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    cord: { type: "standard", baseColor: "#d8321e", roughness: 0.7, metalness: 0, emission: { color: "#d8321e", strength: 0.12 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff7ec", groundColor: "#c8a47c", intensity: 1.25 },
    {
      id: "sun", type: "directional", color: "#fff0d8", intensity: 2.5, position: [-1.4, 2.6, 1.2], target: [0, 0.18, 0],
      shadow: { softness: 2.5, mapSize: 2048, extent: 0.34, near: 0.5, far: 6, bias: -0.0003, normalBias: 0.006 },
    },
    { id: "fill", type: "directional", color: "#e2ebff", intensity: 0.7, position: [1.6, 1.0, 1.8], target: [0, 0.2, 0] },
    { id: "rim", type: "directional", color: "#fff6e6", intensity: 0.9, position: [0.4, 1.6, -2.2], target: [0, 0.2, 0] },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.25, threshold: 2.4 },
    vignette: { darkness: 0.14, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.02, far: 20, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.05 },

  // ---- the room baked into the environment map (what the brass reflects) ----------------------------------------
  env: {
    intensity: 1.0,
    sigma: 0.02,
    room: { w: 8, h: 4, d: 8, floorY: -0.6 },
    wall: { color: "#efe4d4", level: 1.0 },
    ceiling: { color: "#fbf7f0", level: 1.25 },
    floor: { color: "#d8bf98", level: 0.85 },
    window: { color: "#fff8ec", level: 6.5, w: 2.8, h: 2.2, y: 1.2, panes: [3, 2], mullion: 0.1, frame: "#6a5848" },
    softbox: { color: "#ffffff", level: 4.5, w: 2.4, h: 0.9, y: 2.2 },   // overhead strip (top highlights)
    back: { color: "#e6f0ff", level: 2.4, w: 5.0, h: 1.2, y: 1.0 },      // strip behind the camera
    dark: { color: "#3c3028", level: 0.5, w: 2.6, h: 2.4, y: 0.6 },      // a dark cabinet (contrast lines in the brass)
    sun: { color: "#fff2d8", level: 30, r: 0.2, pos: [-3.97, 1.8, 1.2] },
  },

  // ---- the set ---------------------------------------------------------------------------------------------------
  set: {
    table: { r: 1.4, repeat: [1.3, 1.3] },
    backdrop: { r: 2.6, h: 2.6, y0: -0.2 },
  },
  look: {
    brassEnv: 1.0,
    tealEnv: 0.6,
    web: { taps: 14 },                  // smear samples for the spinning holes
    blurSheen: 0.35,                    // extra brightness of the smeared disc
    rimMarks: { n: 3, half: 0.17, smear: 1.5, strength: 0.95, ink: "0.07, 0.04, 0.02" }, // engraved marks -> streak arcs
  },
  arrows: {
    shaft: 0.0016, head: [0.0055, 0.014],
    spin: "#6a46ff", weight: "#ff5a2a", drift: "#10b860", level: 1.15,
    trail: { color: "#2a8cff", r: 0.0011, level: 1.0, n: 180 },
  },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 470, y: 914, w: 980, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1b2430", edge: "#e0b04a", ink: "#ffffff", icon: "#e0b04a", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.5, root: 98, chord: [0, 7, 12, 16, 19], brightness: 850, attack: 1.4, release: 2.0 },
    spin: { gain: 0.1 },
    clatter: { gain: 0.8 },
    tick: { gain: 0.34 },
  },
  sfx: { enter: "whir", exit: "tick", move: "whoosh", land: "clack", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "Not spinning, the toy falls off vertical as a linearised inverted pendulum (theta0 cosh(wf t)) until its cage meets the tray at a contact angle solved from the geometry.",
    "Spin decays exponentially; precession Omega = m g l / (I omega) therefore grows exponentially; both angles are closed-form integrals.",
    "Nutation is a wobble with phase proportional to the spin angle; it stays tiny until spin falls below a threshold, then grows.",
    "The holed flywheel smears with spin (a 14-tap angular blur in the shader); the visible hole rotation is a slow stand-in so 30 fps never strobes.",
  ],
};
