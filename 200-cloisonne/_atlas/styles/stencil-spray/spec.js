// styles/stencil-spray/spec.js — STYLE_SPEC for "Stencil Spray". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A sunlit, painted brick wall; slate card stencils with cut-out holes taped onto it; a plain spray can that floats,
// shakes and sprays a soft cone of mist. The design, the can paths, the deposit maths and every time live in
// spray-plan.js (planner); this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "stencil-spray",
  name: "Stencil Spray",
  description:
    "A sunlit painted brick wall: card stencils with cut-out shapes are taped on, a floating spray can mists paint across them in soft-edged passes (on the card and through the holes alike), and each card hinges away from its top tape to leave a crisp shape; three layers (white, teal, black) build one picture.",
  palette: {
    bg: "#d7e3ea",
    wall: "#dc7553", // painted brick (coral)
    wallMortar: "#c9654a",
    brickRaw: "#b65c43", // the brick where the paint has worn
    mortarRaw: "#a99a8c",
    white: "#f6f3ec",
    teal: "#139a97",
    black: "#141517",
    card: "#4d5964",
    cardBack: "#5a6670",
    cardCore: "#9a9484",
    tape: "#e8dbb3",
    pavement: "#bdb8ae",
    canMetal: "#c8ccd1",
    caption: "#121314",
    plate: "#f5f1e8",
    accent: "#139a97",
  },
  world: {
    background: "#d7e3ea",
    fog: null,
    environment: "room",
    environmentIntensity: 0.35,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    pavement: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0 },
    cardBack: { type: "standard", baseColor: "#5a6670", roughness: 0.86, metalness: 0 },
    cardCore: { type: "standard", baseColor: "#9a9484", roughness: 0.95, metalness: 0 },
    tape: { type: "standard", baseColor: "#e8dbb3", roughness: 0.62, metalness: 0 },
    canMetal: { type: "standard", baseColor: "#cfd3d8", roughness: 0.22, metalness: 0.92 },
    canDark: { type: "standard", baseColor: "#1b1c1f", roughness: 0.5, metalness: 0.2 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#e3eef7", groundColor: "#d4a68a", intensity: 1.05 },
    // the sun rakes in low from the left so brick joints, card edges and the floating can throw long shadows
    { id: "sun", type: "directional", color: "#fff0d6", intensity: 4.4, position: [-5.4, 3.35, 2.55], target: [0.1, 1.25, 0],
      shadow: { softness: 1.5, mapSize: 4096, extent: 2.7, near: 0.5, far: 14, bias: -0.00025, normalBias: 0.004 } },
    // soft bounce from the street (camera side, right) so shadowed brick faces stay readable
    { id: "bounce", type: "directional", color: "#ffe2cf", intensity: 0.55, position: [3.0, 0.6, 4.0], target: [0, 1.2, 0] },
  ],
  post: {
    vignette: { darkness: 0.2, offset: 1.18 },
  },
  camera: { fov: 30, near: 0.05, far: 30, drift: { amp: 0.0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#121314", height: 0.06 },

  // ---- the look of each part (read by style.js) -------------------------------------------------------
  wall: {
    x0: -3.2, x1: 3.2, y1: 3.3, // brick area (world)
    brick: { w: 0.215, h: 0.065, d: 0.1, joint: 0.01, radius: 0.0055, jitterZ: 0.0016, jitterRot: 0.012 },
    tone: 0.07, // per-brick paint value variation
    mortarDepth: 0.0095, // mortar plane recess behind the brick faces
    wear: { scale: 1.7, lo: 0.77, hi: 0.81, edge: 0.35 }, // worn-paint chips (brick shows through)
    rough: 0.9, mortarRough: 0.95,
    bump: 0.55, // faint surface relief from the wear noise
  },
  paint: {
    kc: 3.2, // coverage = 1 - exp(-kc * deposit), then speckle-thresholded
    speckScale: 600, // speckle cells per metre (spray droplets at the soft fringe)
    speckSoft: 0.14,
    smooth: 0.42, // share of the smooth airbrush gradient in the coverage (the rest is droplet speckle)
    rough: 0.5, // satin spray paint vs matte wall
    edgeHalo: 0.0, // underspray past the hole edge (0 = the card sits tight)
  },
  card: { rough: 0.8, mottle: 0.06, edgePaint: 0.25 },
  tapeShape: { w: 0.1, h: 0.034, th: 0.0008, inset: 0.028 },
  can: {
    colors: ["#f2efe8", "#139a97", "#1c1d20"], // body colour per layer (plain, no label)
    rough: 0.28, clearcoat: 0.7,
  },
  mist: {
    coneRadius: 2.6, // cone base radius in sigmas
    level: 1.0, density: 24, width: 0.44, // peak opacity; optical density per metre; Gaussian width as a share of the cone radius
    light: [0.3, 0.28, 0.42], // how far each layer's mist is lifted toward the sun colour (droplets scatter light)
    drops: 240, dropSize: 4.5, dropRate: 3.4, // droplets: count, px size at 1 m, cycles per second
    turbulence: 0.35,
  },
  pavementLook: { slab: 0.8, joint: 0.006, noise: 0.07, color: "#bdb8ae", jointColor: "#8f8a80" },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 80, y: 930, h: 92, cap: 46, maxW: 1060,
    font: '"DIN Condensed", "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif', weight: 700,
    upper: false, tracking: 1,
    plate: "#f5f1e8", ink: "#121314", accent: "#139a97", shadow: "rgba(30,20,10,0.35)",
    roll: 0.12, // seconds of the roll at each beat change (done before the +0.15 s check still)
  },

  sound: {
    bed: { gain: 0.25, root: 98, brightness: 650 },
    street: { gain: 0.22 },
    crowd: { gain: 0.07 },
    beat: { gain: 0.17, bpm: 96 },
    hiss: { gain: 0.42 },
    rattle: { gain: 0.34 },
    flap: { gain: 0.55 },
    tape: { gain: 0.3 },
    slap: { gain: 0.42 },
    reveal: { gain: 0.42, hz: 196 },
  },
  sfx: { enter: "paper", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "click", bed: "pad" },
  motion: [
    "Spray: a Gaussian footprint dragged along the can path; deposit is the closed-form time integral (erf), live for the layer being sprayed and baked once when it is done.",
    "Paint lands on the card everywhere (a soft fuzzy cloud) and on the wall only through the holes (a signed-distance mask, crisp edge).",
    "Cards: swing up about the bottom edge (bounce), tape on, hinge away about the top tape, then glide down to a leaning stack.",
    "Can: hangs from its nozzle on the path, leans with its velocity, shakes before the first pass (rattle per half cycle).",
  ],
};
