// styles/sky-lanterns/spec.js — STYLE_SPEC for "Sky Lanterns". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: dusk by a still lake — a deep blue sky that falls to a pink-orange horizon behind low violet hills, a
// wooden jetty, and plain cream paper sky lanterns (a paper bag on a wire ring with a small fuel cell and flame).
// The paper glows warm from inside; the lake is a dark, slightly rippled mirror of everything above it.

export const STYLE_SPEC = {
  id: "sky-lanterns",
  name: "Sky Lanterns",
  description:
    "Warm air wants up: dusk by a still lake, a deep blue sky over a pink-orange horizon, a wooden jetty. A plain cream paper sky lantern sits slack on a little wire stand; its flame catches, a cutaway shows warm air curling up inside as the paper fills out, small arrows show warm air rising inside and cool air sinking outside, and when a planned buoyancy passes its weight the lantern lifts off, rises past the camera and drifts out over the water. Then the camera tilts up and back: several hundred instanced lanterns rise from the shores on an analytic wind field, all mirrored in the lake. Soft flame crackle, paper rustles, a riser at lift-off, a warm pad and chimes.",
  palette: {
    bg: "#1b2a66",
    skyZenith: "#13235f",
    skyMid: "#3a4c9e",
    skyLow: "#b5679a",
    skyHorizon: "#ffa45a",
    sun: "#ffc27a",
    hills: "#2b2856",
    land: "#1c1d3c",
    water: "#0d1638",
    paper: "#f6ead2",
    paperWarm: "#ffb35c",
    paperHot: "#ff7a2a",
    flame: "#ffd27a",
    flameCore: "#fff4d6",
    wire: "#2c2a2e",
    wood: "#6e4a33",
    warmAir: "#ffb347",
    coolAir: "#8fd8ff",
    caption: "#121b46",
    captionEdge: "#ffae52",
    captionInk: "#ffffff",
  },
  world: {
    background: "#1b2a66",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",   // keeps the paper cream and the glow orange (ACES greys the cream and yellows the orange)
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    wood: { type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0 },
    woodDark: { type: "standard", baseColor: "#3c281c", roughness: 0.85, metalness: 0 },
    wire: { type: "standard", baseColor: "#2c2a2e", roughness: 0.45, metalness: 0.7 },
    fuel: { type: "standard", baseColor: "#efe6d2", roughness: 0.6, metalness: 0, emission: { color: "#ffb35c", strength: 0.4 } },
    land: { type: "standard", baseColor: "#1c1d3c", roughness: 0.95, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#8ea2ff", groundColor: "#3a2a4a", intensity: 1.25 },
    { id: "sun", type: "directional", color: "#ffb27a", intensity: 1.6, position: [-30, 8, -80], target: [0, 0.5, 0] },
    { id: "fill", type: "directional", color: "#9fb0ff", intensity: 0.5, position: [6, 6, 10], target: [0, 0.5, 0] },
  ],
  post: {
    bloom: { strength: 0.62, radius: 0.55, threshold: 0.95 },
    vignette: { darkness: 0.2, offset: 1.2 },
  },
  camera: { fov: 36, near: 0.05, far: 2000, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the world --------------------------------------------------------------------------------------------------
  sky: { radius: 900, sunAz: -0.32, sunGlow: 1.25, stars: 140, starSeed: 141 },  // sunAz: radians from -Z toward -X
  lake: { c: [0, -62], rx: 84, rz: 74, ripple: 0.012, alpha: 0.38 },             // ellipse; the jetty juts in from the near shore
  hills: { r0: 300, r1: 360, h: [6, 30], seed: 1410, segs: 160 },
  jetty: { w: 1.7, z0: 16, z1: -1.4, top: 0.5, plank: 0.16, gap: 0.018, posts: 1.6 },
  stand: { h: 0.16, r: 0.12, leg: 0.006 },

  // ---- the lantern (geometry in lift.js LANTERN; shading here) --------------------------------------------------------
  lantern: {
    glow: 2.3,            // interior light level at full warmth (linear)
    glowCold: 0.55,       // interior light while the air is still cool
    falloff: 9.0,         // 1 / (1 + falloff * d^2): light spreads from the flame over the paper
    transmit: 0.85,       // how much of the inside light comes through the paper
    seam: 0.12,           // the four vertical paper joins are a little more opaque
    wrinkle: 0.028,       // slack wrinkle depth (m)
    cutDir: 0.32,         // azimuth (rad) the cutaway window faces (toward the camera's side)
    cutHalf: 1.05,        // half-angle of the open window (rad)
    rim: "#ffcf7a",       // the lit edge of the cutaway
    halo: 0.55,           // additive halo round the hero
    light: { color: "#ffa04a", intensity: 2.2, distance: 0 },
    flameSize: [0.026, 0.07],
    air: { n: 230, trail: 5, rate: 0.42, size: 0.028, level: 1.4 },
  },
  crowd: { glow: 1.75, halo: 0.42, haloSize: 3.4, mirrorLevel: 0.85, segs: 10, rings: 8 },
  arrows: { size: 0.16, warm: "#ffb347", cool: "#8fd8ff", outline: "#10183c" },

  // ---- overlay caption (bottom-left, fixed plate; cap height 42 px = 3.9 % of 1080) ---------------------------------
  caption: {
    x: 88, y: 836, w: 610, h: 168, cap: 42, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#121b46", edge: "#ffae52", ink: "#ffffff", icon: "#ffb35c", iconGlow: "#ffdf9e", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.32, root: 110, chord: [0, 7, 12, 16, 19], brightness: 760, attack: 1.6, release: 2.2 },
    burn: { gain: 0.07 },
    ignite: { gain: 0.5 },
    rustle: { gain: 0.36 },
    tug: { gain: 0.34 },
    lift: { gain: 0.42 },
    launch: { gain: 0.16 },
    chime: { gain: 0.3 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "fold", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The flame catches with a short planned stutter, then flickers (sum of sines) inside the fuel cell.",
    "An inflate parameter lifts the slack, wrinkled bag to a taut dome; the interior glow warms from cream to amber.",
    "A cutaway window opens in the front of the paper: warm-air streaks rise from the flame, curl under the dome and slide down the walls.",
    "Lift-off is planned: the first time inflate * (b0 + b1 * warmth) passes the weight; before that the lantern tugs.",
    "Ascent is constant acceleration up to a terminal climb; drift is the exact integral of a wind that grows with height.",
  ],
};
