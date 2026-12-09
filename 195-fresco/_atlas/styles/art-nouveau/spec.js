// styles/art-nouveau/spec.js — STYLE_SPEC for "Art Nouveau". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A wide arched decorative panel leaning on a papered wall: cream ground, raised gilded whiplash lines, flat enamel fills
// in sage, dusty rose, old gold and peacock teal, a lily inside a ring halo, lit by a warm raking light from the left.
// WHAT grows and WHEN lives in vine-plan.js (the planner); this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "art-nouveau",
  name: "Art Nouveau",
  description:
    "A wide arched panel leaning on a papered wall: gilded whiplash lines grow from its bottom corners as raised ridges, curl, sprout leaves and tendrils, flat enamel colour floods the cells they close, and a lily opens petal by petal inside a ring halo.",
  palette: {
    bg: "#d9cfb6",
    ground: "#f1e6cc", // the panel's cream ground
    sage: "#8fa77a",
    sagePale: "#c4d0aa",
    sageDeep: "#5f8a6a",
    rose: "#d68f84",
    rosePale: "#e6b9aa",
    roseDeep: "#c27a7c",
    teal: "#2f7a7a",
    tealDeep: "#1f4d50",
    gold: "#d6ab55", // matte old-gold enamel (the halo band)
    gilt: "#d6a64c", // the raised gilded lines (metal)
    cream: "#f8f1e4",
    rust: "#b25f3a",
    wall: "#cdd1b6",
    wallMotif: "#c3c9aa",
    dado: "#3f6158",
    floor: "#b98c5c",
    caption: "#1f4d50",
    plate: "#f7efdc",
  },
  world: {
    background: "#d9cfb6",
    fog: null,
    environment: "room",
    environmentIntensity: 0.3,
    toneMapping: "neutral",
    exposure: 1.08,
    shadowType: "auto",
  },
  materials: {
    gilt: { type: "standard", baseColor: "#d9aa50", roughness: 0.3, metalness: 1.0 },
    giltSoft: { type: "standard", baseColor: "#cf9f4a", roughness: 0.42, metalness: 1.0 },
    frame: { type: "physical", baseColor: "#1f4d50", roughness: 0.38, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 },
    border: { type: "standard", baseColor: "#7d9670", roughness: 0.7, metalness: 0 },
    panelEdge: { type: "standard", baseColor: "#24504f", roughness: 0.6, metalness: 0 },
    leaf: { type: "standard", baseColor: "#6f9468", roughness: 0.42, metalness: 0 },
    lily: { type: "physical", baseColor: "#ffffff", roughness: 0.48, metalness: 0, vertexColors: true, sheen: 0.4, side: "double" },
    anther: { type: "standard", baseColor: "#b25f3a", roughness: 0.55, metalness: 0 },
    wall: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    dado: { type: "standard", baseColor: "#3f6158", roughness: 0.55, metalness: 0 },
    rail: { type: "standard", baseColor: "#7a5434", roughness: 0.5, metalness: 0 },
    floor: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fff4e2", groundColor: "#b9a47e", intensity: 0.42 },
    // the raking key: warm, from the upper left and a little in front, ~26° above the panel face, so every raised line
    // casts a hairline shadow to its lower right
    { id: "key", type: "directional", color: "#ffe6c2", intensity: 4.3, position: [-3.3, 2.2, 1.2], target: [0.1, 0.8, -0.1],
      shadow: { softness: 0.8, mapSize: 4096, extent: 1.6, near: 0.5, far: 9, bias: -0.00012, normalBias: 0.001 } },
    // a soft, cooler front fill from the right so the shaded side of the ridges never goes black
    { id: "front", type: "directional", color: "#eef3ff", intensity: 0.34, position: [2.2, 1.4, 3.5], target: [0, 0.8, 0] },
  ],
  post: {
    bloom: { strength: 0.28, radius: 0.35, threshold: 2.4 },
    vignette: { darkness: 0.25, offset: 1.15 },
    grain: { amount: 0.008, fps: 30 },
  },
  camera: { fov: 30, near: 0.05, far: 30, drift: { amp: 0.004, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#1f4d50", height: 0.05 },

  // ---- the panel (placement in the room + its parts) ---------------------------------------------------
  panel: {
    lean: 0.1, // rad the panel leans back against the wall
    z0: 0, // world z of the panel's bottom front edge
    border: 0.075, // band between the field and the frame
    frame: 0.085, // frame moulding width
    frameH: 0.032, // moulding height above the face
    depth: 0.04, // panel thickness behind the face
    rule: 0.014, // the inner gold rule round the field (already there at t = 0)
    dots: 0.085, // spacing of the gilt studs in the border band
    dotR: 0.011,
  },
  room: { wallZ: -0.235, wallW: 8, wallH: 4, dadoY: 0.82, railH: 0.045, floorW: 8, floorD: 6 },
  wallpaper: { tile: 0.62, px: 512, motif: "#c8cdb0", ground: "#d0d4ba", line: "#c5caac" },
  wood: { size: 1024, boards: 6, seed: 17, grainFreq: 22, grainWarp: 1.2, contrast: 0.18, dark: "#8c7358", mid: "#a68a6c", light: "#bba082", seam: "#7a6249" },

  // ---- lines, enamel, leaves, flowers -------------------------------------------------------------------
  line: {
    cross: 9, // vertices across the half-elliptic ridge
    heightRatio: 0.5, // ridge height / ridge width
    base: 0.0008, // ridge base above the face (no z-fight)
    sparkR: 0.007, sparkColor: [3.4, 2.3, 1.0], // the bright bead that rides each growing tip (HDR, blooms)
    giltEnv: 2.6, // environment reflection gain on the gilt (the room env is kept low for true enamel colours)
  },
  enamel: {
    roughGround: 0.82, roughEnamel: 0.46, soft: 0.06, // flood edge softness (s)
    wet: 0.18, wetTime: 0.45, // a slightly darker "fresh enamel" band behind the flood front, drying over wetTime
    groundMottle: 0.035,
  },
  leafLook: {
    colours: { lance: "#5f8a6a", broad: "#7f9e6c" }, depth: 0.004, bevel: 0.0018, rim: 0.0085, vein: 0.0055, lift: 0.012,
    roll: 1.35, // rad the leaf starts rolled about its own axis
  },
  bloomLook: { colour: "#cf8487", centre: "#d9aa50", rim: 0.0055, depth: 0.003 },
  lilyLook: {
    len: 0.262, width: 0.078, tilt: 0.34, cup: 0.04, crease: 0.016, rise: 0.06, recurve: 0.12, base: 0.04,
    bud: { len: 0.235, radius: 0.05, tilt: 0.42, wrap: 0.62 },
    white: "#f8f2e6", flush: "#e39c98", rimR: 0.0042,
    stamenLen: 0.15, stamenR: 0.0032, antherR: 0.013,
  },

  // ---- overlay caption (bottom centre, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    cx: 960, y: 934, h: 94, cap: 44, maxW: 1180,
    font: '"Optima", "Avenir Next", "Helvetica Neue", sans-serif', weight: 700,
    plate: "#f7efdc", ink: "#1f4d50", gilt: "#c0913c", shadow: "rgba(40,30,10,0.32)",
    roll: 0.3, lead: 0.2,
  },

  // beat 5: the key light swings a little round the panel so the gilt glints travel (rad about +Y through its target)
  lightSweep: { t0: 12.1, t1: 15, swing: 0.16 },

  sound: {
    bed: { gain: 0.5, root: 146.83, brightness: 950 },
    pluck: { gain: 1.25, decay: 1.8, bright: 0.45 },
    leaf: { gain: 0.22 },
    fill: { gain: 0.3 },
    bloom: { gain: 0.3 },
    petal: { gain: 1.7 },
    chord: { gain: 0.36 },
  },
  sfx: { enter: "pluck", exit: "whooshOut", move: "whoosh", land: "pluck", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Lines: each gilded ridge is rewritten from t every frame: samples behind the tip get the full half-elliptic cross-section, the last few close into a round molten nose with a bright bead on it, samples ahead collapse onto the tip.",
    "Growth: the main vines follow keyed arc-length schedules (a monotone cubic through [t, fraction] keys); branches, tendrils, the stem and the rings ease along a curvature cost so the tip slows in tight curls. The right half runs 0.22 s late and 5 % slower.",
    "Leaves and blossoms unfurl when the tip passes: they grow, swing out from the line and unroll about their own axis.",
    "Cells: each closed cell floods with flat enamel from the point where its outline closed, after it closed; a darker wet band dries behind the front.",
    "Lily: six petals open one by one from a closed bud, each swinging out on its base while it unwraps and recurves; the stamens spring up last.",
  ],
};
