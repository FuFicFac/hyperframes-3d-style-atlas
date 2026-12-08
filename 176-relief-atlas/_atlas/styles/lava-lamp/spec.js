// styles/lava-lamp/spec.js — STYLE_SPEC for "Lava Lamp". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a tall tapered rocket-shaped glass vessel on a brushed champagne-metal cone, standing on a walnut sideboard
// against a dusky periwinkle wall at dusk. Inside, glowing magenta liquid and amber wax: a slab at the bottom that domes,
// necks, pinches off and rises as round blobs, cools and dims at the cap, and sinks again. The wax is a ray-marched
// smooth union of signed-distance primitives clipped to the vessel (blobs.js plans where they are); the lamp throws a
// warm magenta-amber glow on the wall behind it.

export const STYLE_SPEC = {
  id: "lava-lamp",
  name: "Lava Lamp",
  description:
    "Heat makes it rise: a tall tapered glass lava lamp on a brushed champagne-metal base, standing on a walnut sideboard against a dusky periwinkle wall. Inside, glowing magenta liquid and amber wax — a ray-marched smooth union of SDF blobs clipped to the vessel. The bulb clicks on, the cold slab warms from beneath, domes, stretches a neck that pinches off, and the freed blob wobbles round and rises; at the cap blobs cool, dim and sink past rising ones, two merge, and the whole lamp settles into steady circulation with its glow on the wall. Switch click, bulb hum, wet plops at each pinch, a warm pad.",
  palette: {
    bg: "#7d8fc0",
    wall: "#8797c8",
    wallDeep: "#5d6aa0",
    wood: "#6b3d24",
    metal: "#d9cdb8",
    liquid: "#ff2f8e",
    liquidDeep: "#8e0f5c",
    waxHot: "#ffd447",
    waxWarm: "#ff8a1f",
    waxCool: "#e5481f",
    waxCold: "#9a5a3c",
    glow: "#ff5aa0",
    glowWarm: "#ffae4a",
    caption: "#3b0f3a",
    captionEdge: "#ffb341",
    captionInk: "#ffffff",
  },
  world: {
    background: "#7d8fc0",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    metal: { type: "physical", baseColor: "#d8ccb6", roughness: 0.32, metalness: 0.92, clearcoat: 0.3, clearcoatRoughness: 0.25 },
    metalDark: { type: "standard", baseColor: "#3a3330", roughness: 0.5, metalness: 0.6 },
    wall: { type: "standard", baseColor: "#8797c8", roughness: 0.92, metalness: 0 },
    wood: { type: "physical", baseColor: "#ffffff", roughness: 0.38, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 },
    woodEdge: { type: "standard", baseColor: "#4f2a17", roughness: 0.55, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#c9d2ff", groundColor: "#7a4a35", intensity: 1.35 },
    {
      id: "key", type: "directional", color: "#ffc69a", intensity: 2.2, position: [-2.6, 3.2, 3.0], target: [0, 0.7, 0],
      shadow: { softness: 7, mapSize: 2048, extent: 1.6, near: 0.5, far: 10, bias: -0.0005, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#a9b6ff", intensity: 0.55, position: [3, 1.5, 2.5], target: [0, 0.7, 0] },
  ],
  post: {
    bloom: { strength: 0.55, radius: 0.5, threshold: 1.0 },
    vignette: { darkness: 0.22, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.05, far: 30, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the set --------------------------------------------------------------------------------------------------
  room: { wallZ: -0.62, wallW: 9, wallH: 5, board: { w: 4.6, d: 1.15, h: 0.06, z: -0.1, front: 0.07 },
    stripes: { count: 26, contrast: 0.07 }, glow: { size: 2.8, level: 1.0, y: 0.9 } },

  // ---- the lamp (geometry in blobs.js LAMP; colours and shading here) -------------------------------------------
  lamp: {
    ior: 1.36,                   // liquid + glass, one refraction at the outer surface
    steps: 64,                   // ray-march budget inside the vessel
    k: 0.05,                     // smooth-union reach (fillets between neck, dome, blobs)
    liquidSigma: 5.5,            // liquid glow builds up with path length (per metre)
    waxSigma: 1.4,               // liquid tint over wax seen deep in the glass
    liquidLevel: [0.16, 1.15],   // liquid glow off / on (linear multiplier)
    liquidFall: 1.5,             // glow falls off with height (per metre): hotter near the bulb
    waxEmit: 1.15,               // wax emission at full heat (cap ~1.5; bloom carries the rest)
    waxAmbient: 0.42,            // room light on the wax (what you see before the bulb is on)
    coolTop: 0.62,               // how much the wax cools toward the cap
    glassF0: 0.045, glassRim: 0.9,
    window: { az: 2.35, el: 0.25, w: 0.32, h: 0.55, level: 3.2, color: "#ffe2c4" },  // softbox reflected in the glass
    bulb: { color: "#ffcf8a", ring: 1.6 },
    point: { color: "#ff6f9a", intensity: 2.6, y: 0.55 },
  },

  // ---- overlay caption (left column, fixed plate; cap height 42 px = 3.9 % of 1080) ------------------------------
  caption: {
    x: 92, y: 646, w: 640, h: 214, cap: 42, capRatio: 0.71, lineGap: 1.22,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#3b0f3a", edge: "#ffb341", ink: "#ffffff", blob: "#ff8a1f", blob2: "#ff2f8e", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.34, root: 98, chord: [0, 7, 12, 15, 19], brightness: 650, attack: 1.4, release: 2.0 },
    hum: { gain: 0.14 },
    click: { gain: 0.8 },
    pinch: { gain: 0.74 },
    merge: { gain: 0.58 },
  },
  sfx: { enter: "squish", exit: "whooshOut", move: "whoosh", land: "bubble", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The bulb clicks on with a short seeded flicker; the liquid glows first, the wax warms over several seconds.",
    "A dome swells on the slab, a sphere emerges from its top on a thinning neck; the neck snaps at the pinch time and the dome recoils.",
    "Freed blobs wobble from teardrop to round and rise on monotone-cubic height keys; they slow, cool and dim at the cap.",
    "Merges: two centres converge, then the volume moves into one blob (r = cbrt(r1^3 + r2^3)).",
    "Brightness follows height: the wax and the liquid glow hottest near the bulb.",
  ],
};
