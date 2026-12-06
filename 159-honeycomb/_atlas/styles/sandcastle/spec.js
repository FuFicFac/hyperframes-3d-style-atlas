// styles/sandcastle/spec.js — STYLE_SPEC for "Sandcastle". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a bright beach at noon. Pale dry sand, darker damp sand, glossy wet sand, turquoise water with a white foam
// line, a red bucket and a blue-and-yellow spade that move on their own. The beach is one height field rewritten from
// the plan (mould.js) every frame: the dry heap, the moat, the tide's smooth mound. Moulded pieces (towers, walls) are
// real meshes so their edges stay crisp; the tide slumps them by a closed-form deformation.

export const STYLE_SPEC = {
  id: "sandcastle",
  name: "Sandcastle",
  description:
    "Just add water: a bright noon beach with pale dry sand, darker damp sand and turquoise water. A red bucket tipped out of dry sand leaves only a low cone at the angle of repose; water poured on darkens it and a macro inset shows grains bridged by water; the bucket packs, flips, taps and lifts a crisp tower; four towers, walls, a moat and a flag follow; then a wave runs in, the castle slumps into a smooth wet mound and a foam line is left behind. Sand hiss, pours, thuds, taps, a suction pop, surf.",
  palette: {
    bg: "#bfe6f3",
    sky: "#bfe6f3",
    sandFresh: "#f8ebcd",
    sandDry: "#ead3a3",
    sandDamp: "#c19b6b",
    sandWet: "#b08d63",
    foam: "#ffffff",
    waterShallow: "#86e6da",
    waterDeep: "#17a3b6",
    bucket: "#e8312a",
    bucketDark: "#b51d19",
    spadeBlade: "#ffc22b",
    spadeShaft: "#2b74d8",
    flag: "#ff4a3d",
    flagStick: "#8b6a44",
    caption: "#0f4f63",
    captionEdge: "#ffd34d",
    captionInk: "#ffffff",
  },
  world: {
    background: "#bfe6f3",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 0.8,
    shadowType: "auto",
  },
  materials: {
    castle: { type: "standard", baseColor: "#c19b6b", roughness: 0.9, metalness: 0 },
    bucket: { type: "physical", baseColor: "#e8312a", roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, side: "double" },
    bucketDark: { type: "physical", baseColor: "#b51d19", roughness: 0.4, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 },
    blade: { type: "physical", baseColor: "#ffc22b", roughness: 0.32, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2, side: "double" },
    shaft: { type: "physical", baseColor: "#2b74d8", roughness: 0.3, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2 },
    flag: { type: "standard", baseColor: "#ff4a3d", roughness: 0.7, metalness: 0, side: "double" },
    stick: { type: "standard", baseColor: "#8b6a44", roughness: 0.8, metalness: 0 },
    grain: { type: "standard", baseColor: "#efd9a8", roughness: 0.95, metalness: 0 },
    drop: { type: "physical", baseColor: "#8fe9df", roughness: 0.08, metalness: 0, clearcoat: 1, opacity: 0.85 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#d6efff", groundColor: "#b39566", intensity: 0.62 },
    {
      id: "sun", type: "directional", color: "#fff3df", intensity: 3.2, position: [-3.3, 2.1, -0.15], target: [-0.45, 0, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 1.9, near: 0.5, far: 14, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#cfe9ff", intensity: 0.3, position: [2.5, 1.6, 3.0], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.18, radius: 0.3, threshold: 2.4 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 32, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the beach (height field; geometry numbers live in mould.js BEACH) ----------------------------------------
  beach: {
    roughDry: 0.96, roughWet: 0.24,  // wet sand turns glossy
    mottle: 0.05,                   // static low-frequency colour variation (no fine sparkle: file size)
    foamWidth: 0.006,               // m of height around the water line
  },
  water: { alpha: 0.86, roughness: 0.14, shallowDepth: 0.045, deepDepth: 0.26, foamDepth: 0.011 },

  // ---- overlay caption (top centre, fixed plate; cap height 40 px = 3.7 % of 1080) -------------------------------
  caption: {
    x: 470, y: 54, w: 980, h: 112, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#0f4f63", edge: "#ffd34d", ink: "#ffffff", roll: 0.32,
  },
  // ---- macro inset (beat 2): grains bridged by water --------------------------------------------------------------
  inset: { cx: 300, cy: 560, r: 200, grain: ["#f3dfb0", "#d9b77d", "#b58b55"], water: "#33c7c9", ring: "#ffffff", edge: "#0f4f63" },

  sound: {
    bed: { gain: 0.26, root: 147, chord: [0, 4, 7, 11, 14], brightness: 1100, attack: 1.2, release: 2.0 },
    surf: { gain: 0.16 },
    hiss: { gain: 0.5 },
    pour: { gain: 0.34 },
    thud: { gain: 0.62 },
    tap: { gain: 0.5 },
    wave: { gain: 0.5 },
  },
  sfx: { enter: "thud", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Dry sand: the bucket lifts and the column collapses into a cone at the angle of repose (volume kept, closed form); loose grains run down the flank.",
    "Water pours from the tilted bucket; a damp front spreads down the cone and the sand darkens.",
    "Pack, flip, tap, lift: the spade fills and pats, the bucket flips, two taps, and the lift reveals a crisp moulded tower.",
    "Quick build: the bucket stamps four towers, walls rise, the spade runs round the moat, a flag pops up.",
    "The tide is a planned water level; pieces slump (squash, bulge, sag) as the water reaches their base and hand over to a smooth mound.",
  ],
};
