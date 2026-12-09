// styles/nixie-tubes/spec.js — STYLE_SPEC for "Nixie Tubes". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (a 10x "toy
// scale": one tube is 22 cm across so wire and glow read at 1080p). Geometry and the digit table live in
// tube-plan.js; colours, light, glow and shading live here.
//
// The look: six glass display tubes in a row, each seated in a polished brass collar on a dark walnut base, on a dim
// workshop bench. Inside each tube a coarse hexagonal anode mesh wraps the front of a stack of ten thin wire numerals
// 0–9 set one behind another; unlit cathodes read as faint grey wires, the lit one glows orange-red with a soft halo,
// a faint violet haze sits near the base, and the glow reflects in the glass and on the wood.

export const STYLE_SPEC = {
  id: "nixie-tubes",
  name: "Nixie Tubes",
  description:
    "Ten digits, one glows: six glass display tubes in brass collars on a dark walnut base on a dim workshop bench. Each tube holds a coarse hexagonal wire mesh in front of ten thin wire numerals stacked one behind another; unlit numerals read as faint grey wires, the lit cathode glows orange-red with a soft halo and a faint violet haze near the base, and the glow reflects in the glass and on the wood. A plain counter drives the tubes from a digit table: a switch kills the old cathode in about 60 ms while the new one strikes, so the lit shape jumps forward or back in the stack.",
  palette: {
    bg: "#140e0b",
    wall: "#2a1f19",
    bench: "#3a2a1e",
    walnut: "#4a2a18",
    brass: "#d9a548",
    wire: "#a49d94",
    glow: "#ff7a2a",
    glowHot: "#ffb26a",
    halo: "#ff5a18",
    violet: "#8a52ff",
    glass: "#e6eef2",
    mica: "#e9e2d2",
    caption: "#140d09",
    captionEdge: "#ff8a3a",
    captionInk: "#fff4e8",
  },
  world: {
    background: "#140e0b",
    sky: null,
    fog: null,
    environment: null,           // style.js bakes its own dim workshop PMREM (see `env`)
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.45, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.25 },
    bench: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0 },
    brass: { type: "physical", baseColor: "#dcb767", roughness: 0.26, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15 },
    wire: { type: "standard", baseColor: "#a3a8ae", roughness: 0.5, metalness: 0.35 },
    mesh: { type: "standard", baseColor: "#9c958c", roughness: 0.45, metalness: 0.6 },
    mica: { type: "standard", baseColor: "#e9e2d2", roughness: 0.7, metalness: 0 },
    stem: { type: "standard", baseColor: "#3a3431", roughness: 0.4, metalness: 0.3 },
    rod: { type: "standard", baseColor: "#c9c3bb", roughness: 0.3, metalness: 0.8 },
  },
  lights: [
    { id: "amb", type: "hemisphere", color: "#c9b8a8", groundColor: "#3a2618", intensity: 0.95 },
    {
      id: "key", type: "directional", color: "#ffe4c8", intensity: 1.45, position: [-1.4, 1.9, 2.3], target: [0, 0.2, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 1.3, near: 0.5, far: 8, bias: -0.0004, normalBias: 0.01 },
    },
    { id: "rim", type: "directional", color: "#c9d2f2", intensity: 0.8, position: [1.8, 1.4, -2.4], target: [0, 0.25, 0] },
  ],
  post: {
    bloom: { strength: 0.55, radius: 0.32, threshold: 1.05 },
    vignette: { darkness: 0.22, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.04, far: 30, drift: { amp: 0, speed: 0.2 } }, // still holds (bitrate)
  text: { font: "sans", weight: 800, color: "#fff4e8", height: 0.05 },

  // ---- the dim workshop baked into the environment map (what the glass and brass reflect) ------------------------
  env: {
    intensity: 0.9,
    sigma: 0.025,
    room: { w: 8, h: 4, d: 8, floorY: -1.0 },
    wall: { color: "#3a2c24", level: 0.35 },
    ceiling: { color: "#2a221d", level: 0.3 },
    floor: { color: "#2a1d14", level: 0.25 },
    softbox: { color: "#fff0dc", level: 4.2, w: 2.2, h: 1.6, pos: [-1.6, 1.4, 3.9] },   // front-left key (vertical streaks on the glass)
    strip: { color: "#dfe8ff", level: 3.2, w: 0.35, h: 2.6, pos: [2.6, 0.9, -3.95] },   // back-right rim strip
    lamp: { color: "#ffcf9a", level: 2.0, w: 0.8, h: 0.5, pos: [3.95, 1.6, 1.2] },     // side bench lamp
  },

  // ---- the set ---------------------------------------------------------------------------------------------------
  room: {
    benchY: -0.085,
    bench: { w: 7, d: 7, repeat: [2.6, 2.6] },
    wallZ: -1.1, wallW: 8, wallH: 3.2,
    pool: { x: 0.45, y: 0.58, r: 0.42, color: "rgba(255,170,110,0.22)" },
  },
  wood: { dark: "#26130a", mid: "#4a2b18", light: "#74482a", seam: "#160a04" },
  // polished brass gets its own, brighter reflection room (a warm lit bench and lamp-lit front wall), so the collars
  // read as brass without washing the glass, which reflects the dim room above
  brassEnv: { intensity: 1.3, front: { color: "#fff0dc", level: 1.8, h: 1.6, y: -0.4 }, floor: { color: "#b08a64", level: 0.9 } },

  // ---- the glow -----------------------------------------------------------------------------------------------------
  glow: {
    core: "#ff7a2a",          // lit cathode emissive colour
    coreStrength: 5.0,        // HDR emissive at level 1 (bloom carries the rest)
    hot: "#ffb26a", hotMix: 0.5,
    halo: "#ff5a18", haloLevel: 0.75, haloPad: 0.05, haloBlur: [4, 18], haloMix: [0.78, 0.22],
    meshTint: 0.12,           // how strongly the anode mesh catches the glow
    wireTint: 0.04,           // unlit cathodes catch a little glow (they sit next to the lit one)
    wireDim: 0.5,             // ... and read darker against it (exposure: the glow sets the eye, unlit wire goes dim)
    glassTint: 0.07,          // orange sheen on the glass near the lit numeral
    floor: { level: 0.13, w: 0.3, d: 0.13, z: 0.19 },  // reflected glow pool on the walnut in front of each tube
    violet: "#8a52ff", violetLevel: 0.26,
  },
  glass: {
    color: "#e6eef2", alphaFace: 0.04, alphaRim: 0.55, fresnelPower: 2.4, rim: "#ffffff", rimStrength: 0.12, envIntensity: 1.2,
  },
  hexMesh: { px: 512, cells: 7.2, line: 0.075, opacity: 0.55, backOpacity: 0.35 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ------------------------------
  caption: {
    x: 500, y: 930, w: 920, h: 96, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "rgba(20,13,9,0.92)", edge: "#ff8a3a", ink: "#fff4e8", roll: 0.12,
  },

  sound: {
    hum: { gain: 0.1 },
    bed: { gain: 0.6, root: 65.41, chord: [0, 7, 12, 16], brightness: 520, attack: 1.0, release: 1.8 },
    tick: { gain: 0.3 },
    carry: { gain: 0.34 },
    strike: { gain: 0.22 },
    chord: { gain: 1.15, root: 130.81, chord: [0, 4, 7, 11, 14], brightness: 1400 },
  },
  sfx: { enter: "buzz", exit: "whoosh", move: "whoosh", land: "click", emphasis: "pad", ui: "tick", bed: "pad" },
  motion: [
    "A plain counter: countTimes[k] is the planned moment the count becomes k; every tube shows one decimal digit of the count.",
    "A switch is not a fade: the old cathode dies away in about 60 ms while the new one strikes, so the glow jumps between depths in the stack.",
    "Tubes strike with a short seeded stutter; when a tube changes faster than ~12 times a second its glow is averaged over the frame (a camera-shutter blur) instead of strobing.",
    "Glow, halo, point light, mesh and glass tint, wood reflection and violet base haze are all read from the same digit table.",
  ],
};
