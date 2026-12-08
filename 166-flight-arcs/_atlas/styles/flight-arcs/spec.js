// styles/flight-arcs/spec.js — STYLE_SPEC for "Flight Arcs": a large matte desk globe in bright studio light, great-circle
// routes lifting off it as glowing coral tubes with a tiny white plane at each tip. Plain data only (JSON-serializable,
// no THREE, no window): importable from Node (export-spec.mjs, scene.config.js) and the browser. Units: globe radii
// (the globe has radius 1; treat 1 unit as 1 m when you need metres).

export const STYLE_SPEC = {
  id: "flight-arcs",
  name: "Flight Arcs",
  description:
    "A big matte desk globe filling the frame in bright studio light: pale blue-grey ocean, warm cream land raised a hair above the sea with a soft shadow at the coast, a thin graticule and brass pole caps. Cities are small brass studs; routes are great circles drawn as glowing coral tubes that lift off the surface, highest at mid-route, each with a tiny white plane riding its leading end and a soft shadow on the globe below. A dashed ink line shows the 'straight on a flat map' path for comparison. Coastlines are hand-typed and stylised (world-outline.js), not for navigation.",
  palette: {
    bgTop: "#f6f1e9",
    bgBottom: "#e2dacd",
    ocean: "#9db6c7",
    oceanDeep: "#93adbf",
    shelf: "#b5c8d4",
    coastShadow: "#5f7a8d",
    land: "#f3e5c3",
    landEdge: "#e6d2a6",
    grid: "#5d7789",
    arc: "#ff6a3c",
    arcGlow: "#ff5426",
    arcAlt: "#ff8a3a",
    plane: "#ffffff",
    brass: "#c9a24e",
    ink: "#273444",
    ring: "#ff7a45",
    plate: "#1f2b3a",
    plateEdge: "#ff6a3c",
    plateText: "#fbf6ec",
  },
  world: {
    background: "#ece6dc",
    sky: { top: "#f6f1e9", horizon: "#ece5da", horizonAt: 0.55, bottom: "#dcd4c6" },
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    globe: { type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0 },
    brass: { type: "standard", baseColor: "#e8b955", roughness: 0.32, metalness: 0.45, emission: { color: "#7a5414", strength: 0.5 } },
    arc: { type: "standard", baseColor: "#ff6a33", roughness: 0.55, metalness: 0, emission: { color: "#ff5a1f", strength: 0.8 } },
    plane: { type: "standard", baseColor: "#ffffff", roughness: 0.35, metalness: 0, emission: { color: "#ffffff", strength: 0.35 } },
  },
  // Lights are re-aimed every frame relative to the camera (lightRig): the key comes from the camera's upper left, so the
  // globe reads like a desk globe turning under a fixed studio lamp whichever way the camera orbits.
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffaf2", groundColor: "#c9c2b6", intensity: 1.05 },
    {
      id: "key", type: "directional", color: "#fff5e8", intensity: 2.0, position: [-3, 4, 4], target: [0, 0, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 1.25, near: 2, far: 12, bias: -0.0006, normalBias: 0.012 },
    },
    { id: "rim", type: "directional", color: "#eef3ff", intensity: 0.9, position: [2, 3, -5], target: [0, 0, 0] },
  ],
  // the light rig, in camera space: [right, up, toward-camera] directions, normalised by the style
  shadowLevel: 0.55,       // key-light shadow strength (arc shadows on the globe: a depth cue, not a second line)
  lightRig: { key: [-0.55, 0.62, 0.55], rim: [0.35, 0.45, -0.85], dist: 6 },
  globe: {
    radius: 1,
    segments: [384, 192],
    texture: [4096, 2048],
    heightTexture: [2048, 1024],
    landHeight: 0.0065,     // displacement of the land slab (globe radii)
    bumpScale: 2.2,
    heightBlur: 3,          // px at the height texture: the soft bevel of the coast
    shadowBlur: 9,          // px at the colour texture: the soft coast shadow on the sea
    shadowAlpha: 0.32,
    shelfBlur: 22,          // px: the pale shallow-water band
    shelfAlpha: 0.55,
    grid: { step: 15, width: 2.6, alpha: 0.22, equatorWidth: 4.0 },
    poleCap: { radius: 0.012, height: 0.006 },
    envIntensity: 0.25,    // the room environment on the matte globe (kept low: it greys the land at grazing angles)
  },
  arc: {
    k: 0.10,                // lift per radian of route (globe radii): NY-London peaks 0.087, NY-Beijing 0.17
    r0: 1.006,              // radius at the ends (top of the land slab)
    radius: 0.0052,         // tube radius, network routes
    heroRadius: 0.0078,     // tube radius, the two story routes
    radial: 10,
    perRad: 90,             // samples per radian of arc
    taper: 0.035,           // u over which the growing tip thins to a point
    glowWidth: 0.05,        // u half-width of the bright glint around each plane
    glowGain: 1.2,
    envIntensity: 0.25,
    colors: ["#ff6a3c", "#ff7c3a", "#ff5e48"],
  },
  arcHalo: { inflate: 2.5, color: "#ff7a3c", alpha: 0.5, power: 1.6 },
  plane: { length: 0.05, lift: 0.0095, fade: 0.07 },
  stud: { radius: 0.019, height: 0.0095, pop: 0.35 },
  ring: { life: 0.95, r0: 0.018, r1: 0.085, width: 0.18, alpha: 0.9 },
  flatLine: { width: 6, color: "#24344a", level: 0.9, dash: [0.04, 0.026, 0, 0], lift: 1.0105, bias: 0.012 },
  caption: {
    x: 470, y: 46, w: 980, h: 96, radius: 22, cap: 50, weight: 800,
    font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    plate: "#1f2b3a", edge: "#ff6a3c", text: "#fbf6ec", roll: 0.28,
  },
  post: {
    bloom: { strength: 0.45, radius: 0.4, threshold: 2.0 },
    vignette: { darkness: 0.16, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.02, far: 30, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#273444", height: 0.06 },
  sound: {
    bed: { gain: 0.42, root: 110, brightness: 900 },
    whoosh: { gain: 0.55, netGain: 0.16 },
    chime: { gain: 0.32, netGain: 0.09, scale: [0, 2, 4, 7, 9, 12] },
    wash: { gain: 0.4, root: 220, brightness: 1800 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "chime", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Each route is the great circle between two cities (slerp of unit vectors), lifted by k * theta * sin(pi u): exact geometry.",
    "An arc grows from its origin with an ease-in-out; a tiny plane rides the tip, then keeps flying the finished arc back and forth.",
    "The globe never moves: the camera orbits it and the studio lights follow the camera, so it reads as a globe turning under a lamp.",
    "Network routes start when their midpoint turns toward the camera, so the bloom sweeps across the visible side.",
  ],
};
