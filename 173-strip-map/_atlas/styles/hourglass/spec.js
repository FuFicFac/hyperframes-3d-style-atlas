// styles/hourglass/spec.js — STYLE_SPEC for "Hourglass". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a turned-wood hourglass (two discs, three beaded spindles) with clear glass bulbs and warm golden sand,
// standing on a pale oak shelf against a sunlit sage plaster wall. Hard warm sun from the upper left throws the frame's
// shadow onto the wall. The sand is real geometry: two lathes whose profiles come from the planner (pour.js) every
// frame, a thread and instanced grains for the stream, and avalanche lumps on the lower cone.

export const STYLE_SPEC = {
  id: "hourglass",
  name: "Hourglass",
  description:
    "Time you can pour: a turned-wood hourglass with clear glass bulbs and warm golden sand on a sunlit oak shelf. The glass flips end over end and lands, the packed sand slumps to the neck, and a thin stream of individual grains falls at a constant mass rate: a pit opens in the top bulb while a cone at the angle of repose grows in the bottom one, with seeded avalanches running down its sides, until the last grains land. Wood thud, sand hiss, grain ticks, slides, a soft chime.",
  palette: {
    bg: "#cbd8cc",
    wall: "#cfdcd0",
    wallSun: "#fff1cf",
    oak: "#c99c68",
    walnut: "#6e3f22",
    sand: "#e7b866",
    sandLight: "#f6d896",
    sandDark: "#b8823c",
    glass: "#eef7f4",
    caption: "#2b1a10",
    captionEdge: "#f0b54a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#cbd8cc",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.75,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    wall: { type: "standard", baseColor: "#cfdcd0", roughness: 0.95, metalness: 0 },
    oak: { type: "physical", baseColor: "#ffffff", roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4 },
    oakEdge: { type: "standard", baseColor: "#a77a4c", roughness: 0.6, metalness: 0 },
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.36, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.22 },
    sand: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0, vertexColors: true },
    grain: { type: "standard", baseColor: "#ffffff", roughness: 0.7, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6e6", groundColor: "#9b7a58", intensity: 0.82 },
    {
      id: "sun", type: "directional", color: "#ffe1b0", intensity: 4.7, position: [-0.7, 0.5, 0.66], target: [0, 0.12, 0],
      shadow: { softness: 2.5, mapSize: 2048, extent: 0.34, near: 0.05, far: 3, bias: -0.0004, normalBias: 0.004 },
    },
    { id: "fill", type: "directional", color: "#d6e6ff", intensity: 0.4, position: [0.9, 0.35, 0.8], target: [0, 0.12, 0] },
  ],
  post: {
    bloom: { strength: 0.22, radius: 0.35, threshold: 2.6 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.004, far: 6, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.03 },

  // ---- the set -----------------------------------------------------------------------------------------------------
  room: {
    wallZ: -0.18, wallW: 2.4, wallH: 1.4,
    shelf: { w: 1.6, d: 0.36, h: 0.032, z: -0.0 },
    sunPatch: { x: -0.05, y: 0.2, w: 1.1, h: 0.7, level: 0.22 },
  },

  // ---- the hourglass (geometry numbers in pour.js GLASS; look here) -----------------------------------------------------
  glass: { alphaFace: 0.035, alphaRim: 0.24, fresnelPower: 3.5, rimStrength: 0.22, envIntensity: 0.28, color: "#eef7f4" },
  sandLook: {
    cell: 0.0009,          // speckle cell (one grain) in metres, object space
    speckle: 0.34,         // grain-to-grain brightness spread
    grainFade: [0.2, 0.5], // grain pattern fades out between these cell-per-pixel rates (no sub-pixel noise)
    pitShade: 0.58,        // darkening toward the bottom of the pit (cheap occlusion)
    streak: 0.16,          // the slide's track darkens a little (tumbled grains)
    slideGrains: 26,       // beads tumbling at each avalanche front
    grainR: 0.00046,       // stream grain radius (toy-scale: real sand is ~0.2 mm)
    thread: 0.00105,       // radius of the solid thread drawn under the grains
    seg: 72,               // lathe segments
  },

  // ---- overlay caption (bottom-left, fixed plate; cap height 42 px = 3.9 % of 1080) -------------------------------------
  caption: {
    x: 64, y: 832, w: 600, h: 178, cap: 42, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#2b1a10", edge: "#f0b54a", ink: "#ffffff", icon: "#f0b54a", iconSand: "#ffd27a", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16, 19], brightness: 800, attack: 1.2, release: 2.0 },
    hiss: { gain: 0.2 },
    land: { gain: 0.9 },
    slide: { gain: 0.42 },
    tick: { gain: 0.16 },
  },
  sfx: { enter: "thud", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The glass turns end over end about its neck, lifts clear of the shelf and lands with a small settle; the packed sand rides along and then slumps to the neck end.",
    "Grains leave the neck at a constant rate in sim time and fall ballistically from seeded offsets until they meet the cone.",
    "The sim clock runs at real time, slows to 0.3x for the macro and ramps to ~9x for the time-lapse; mass flow is constant in sim time.",
    "Top: the level and a pit over the neck come from the remaining volume (bisection on exact slices). Bottom: a cone at the angle of repose from the volume received.",
    "Seeded avalanches: a steep-fronted tongue with a cluster of tumbling beads runs down one side of the cone, leaving a scar and a slightly darker track that fades.",
  ],
};
