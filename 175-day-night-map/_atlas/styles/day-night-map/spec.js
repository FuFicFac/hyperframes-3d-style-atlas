// styles/day-night-map/spec.js — STYLE_SPEC for "Day-Night Map": a large wall map as a thick slab, lit by its own day
// and night. The day side is a bright pastel political-style map, the night side deep blue with the land still readable
// in a lighter blue and small warm city lights, and the edge between them a soft orange-pink dusk band whose exact
// curved shape comes from the sun's declination. A small white plane model with a short shadow flies just above it.
// Plain data only (JSON-safe, no THREE, no window): importable from Node (export-spec.mjs, scene.config.js) and the
// browser. Units: metres (the print is 7.2 x 3.6 m: 2 cm per degree). Stylised coastlines, not for navigation.

export const STYLE_SPEC = {
  id: "day-night-map",
  name: "Day-Night Map",
  description:
    "A big equirectangular world map as a thick slab on a wall: pastel continents raised a hair with soft mountain relief, a cream margin with degree ticks. The map carries its own light: the day side bright, the night side deep blue with the land still readable and small warm bead lights at real cities, and between them a soft orange-pink dusk band whose curved shape is the exact solar terminator for a sun at 12 degrees north. A small white plane model flies just above the print, its short shadow on the map. Stylised coastlines, not for navigation.",
  palette: {
    // day print
    ocean: "#a6d6ee",
    oceanPole: "#93c8e4",
    grid: "#4f8bb0",
    coast: "#4d6e66",
    lands: {
      "North America": "#bfe399",
      Greenland: "#9fd9cc",      // a real colour (a white Greenland reads as a hole in the map)
      "South America": "#9edba6",
      Africa: "#f5cd78",
      Eurasia: "#f6e2a0",
      Australia: "#f3bd88",
      Antarctica: "#cdc2ec",     // soft lilac, not ice-white
      islandsNA: "#bfe399",
      islandsEU: "#f6e2a0",
      islandsAF: "#f5cd78",
      islandsAU: "#f3bd88",
    },
    // night print
    nightOcean: "#172f6b",
    nightOceanPole: "#132862",
    nightLand: "#3a5ea6",
    nightCoast: "#86a8e0",
    nightGrid: "#2a4787",
    // the dusk band (ocean / land, warm side / pink side)
    duskOceanWarm: "#f59a7c",
    duskOceanPink: "#d26ca6",
    duskLandWarm: "#ffa477",
    duskLandPink: "#ea8ab4",
    // objects
    cityOn: "#ffc56a",
    cityOff: "#efe6d2",
    halo: "#ffb04d",
    trail: "#fff4dc",
    marker: "#ff7d33",
    plane: "#f7f7f3",
    planeGrey: "#cfd4da",
    planeAccent: "#2f4a7a",
    margin: "#f2e9d7",
    marginInk: "#2c3c5e",
    slab: "#26375a",
    wall: "#e8e3da",
    // caption
    plate: "#1c2742",
    plateAccent: "#ff8a3d",
    plateText: "#fbf6ec",
  },
  world: {
    background: "#e8e3da",
    fog: null,
    environment: "room",
    environmentIntensity: 0.25,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    print: { type: "standard", baseColor: "#ffffff", roughness: 0.74, metalness: 0 },
    margin: { type: "standard", baseColor: "#ffffff", roughness: 0.8, metalness: 0 },
    slab: { type: "standard", baseColor: "#26375a", roughness: 0.42, metalness: 0 },
    wall: { type: "standard", baseColor: "#e8e3da", roughness: 0.95, metalness: 0 },
    plane: { type: "physical", baseColor: "#f7f7f3", roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25 },
    planeGrey: { type: "standard", baseColor: "#cfd4da", roughness: 0.4, metalness: 0.1 },
    planeAccent: { type: "standard", baseColor: "#2f4a7a", roughness: 0.4, metalness: 0 },
    marker: { type: "standard", baseColor: "#ff7d33", roughness: 0.45, metalness: 0, emission: { color: "#ff7d33", strength: 0.35 } },
  },
  // a warm key from the upper left in front (it casts the plane's short shadow) and a soft sky fill; the key's shadow
  // frustum follows the camera's target every frame (style.lightRig)
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffaf2", groundColor: "#d6cfc4", intensity: 1.05 },
    {
      id: "key", type: "directional", color: "#fff3e2", intensity: 1.8, position: [-4.0, 4.2, 4.4], target: [0, 0, 0],
      shadow: { softness: 2.5, mapSize: 4096, extent: 4.4, near: 0.5, far: 20, bias: -0.0004, normalBias: 0.01 },
    },
  ],
  post: {
    bloom: { strength: 0.75, radius: 0.5, threshold: 2.4 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.05, far: 60, drift: null },
  text: { font: "sans", weight: 800, color: "#1c2742", height: 0.08 },

  // ---- the look of each part (read by style.js) ------------------------------------------------------------------
  print: {
    k: 0.02,                    // metres per degree (must equal sun-plan cfg.map.k)
    grid: [720, 360],           // displaced mesh quads (0.5 degree each); positions and normals built once
    dayTexture: [4096, 2048],
    nightTexture: [2048, 1024],
    maskTexture: [2048, 1024],  // R land, G coastline
    heightTexture: [1440, 720],
    coastWidth: 4.5,            // px at 4096
    nightCoastWidth: 2.6,       // px at 2048
    graticule: { step: 15, width: 2.6, alpha: 0.22, equatorWidth: 4.2, equatorAlpha: 0.36, nightAlpha: 0.5 },
    lift: 0.0015,               // ocean surface above the slab face
    relief: { land: 0.019, mountains: 0.042, blur: 2.4 }, // metres: land plateau, extra on the ranges; blur px at 1440
    keyShadeBias: 0.0,
  },
  // the terminator, in units of sin(sun elevation): day above `day`, night below `night`; a gaussian band of width
  // `width` (night side; `widthDay` on the day side: a short golden edge, a long pink afterglow) around `center` tints
  // toward the dusk colours (pink below 0 -> warm above), `glow` adds a little emission there
  band: { day: 0.045, night: -0.08, center: 0.004, width: 0.066, widthDay: 0.03, strength: 0.9, pinkAt: -0.07, warmAt: 0.012, glow: 0.22, coastKeep: 0.35 },
  // ranges drawn into the height map: polylines of [lon, lat], width in degrees, level 0..1 of `relief.mountains`
  mountains: [
    { pts: [[-152, 62], [-140, 60], [-130, 56], [-122, 50], [-115, 45], [-109, 40], [-106, 35], [-105, 30]], w: 5, h: 0.85 },
    { pts: [[-105, 29], [-102, 24], [-99, 19.5], [-96, 17]], w: 3, h: 0.5 },
    { pts: [[-75, 9], [-77, 1], [-78.5, -6], [-75.5, -13], [-70, -18], [-68, -25], [-70, -33], [-71, -40], [-72.5, -47], [-73, -51]], w: 3, h: 0.95 },
    { pts: [[-84, 34], [-79, 38.5], [-73, 43]], w: 3, h: 0.3 },
    { pts: [[5.5, 45], [10, 46.5], [15, 47.2]], w: 2.4, h: 0.5 },
    { pts: [[-8, 31], [0, 34], [9, 36]], w: 2.5, h: 0.35 },
    { pts: [[6, 60], [12, 64], [18, 68.5]], w: 3, h: 0.35 },
    { pts: [[40, 43.5], [48, 41.5]], w: 2, h: 0.45 },
    { pts: [[45, 36], [51, 31], [57, 27]], w: 3, h: 0.35 },
    { pts: [[60, 67], [59, 60], [58, 52]], w: 2, h: 0.28 },
    { pts: [[71, 36.5], [79, 33], [87, 28.5], [95, 28.5]], w: 4.5, h: 1.0 },
    { pts: [[78, 34], [86, 33], [94, 32]], w: 9, h: 0.6 },
    { pts: [[74, 41.5], [82, 43], [92, 46.5], [99, 48]], w: 3, h: 0.5 },
    { pts: [[38.5, 12], [38, 6], [36.5, -1], [34, -8]], w: 5, h: 0.45 },
    { pts: [[146, -17], [150, -28], [147.5, -37]], w: 3, h: 0.3 },
    { pts: [[-46, -12], [-44, -20]], w: 6, h: 0.25 },
    { pts: [[-46, 63], [-41, 70], [-38, 76], [-36, 80]], w: 10, h: 0.9 },
    { pts: [[-180, -84], [180, -84]], w: 14, h: 0.8 },
  ],
  margin: { w: 0.16, h: 0.32, height: 0.03, bevel: 0.009, texture: [2048, 1155], tick: { every: 15, major: 30, len: 0.05, majorLen: 0.085, width: 0.006 }, rule: { inset: 0.025, width: 0.006 } },
  slab: { depth: 0.14, radius: 0.03, wallGap: 0.07 },
  wall: { w: 30, h: 18 },
  cities: { radius: 0.019, flatten: 0.55, offScale: 0.2, onStrength: 5.5, offLevel: 0.75, halo: 0.085, haloStrength: 1.0, twinkle: 0.14, lift: 0.003 },
  trail: { spacing: 0.032, radius: 0.0085, lift: 0.004 },
  marker: { r: 0.052, tube: 0.0075, pop: 0.35 },
  plane: {
    length: 0.3, span: 0.3, radius: 0.019,
    ground: 0.024,              // body centre above the surface on the ground
    cruise: 0.09,               // body centre above the slab face at cruise
    pitchGain: 0.35,            // rad of nose-up per unit/s of climb
    wideScale: 1.4,             // toy-scale exaggeration in the wide shots: scale grows to this as the camera
    wideFrom: 2.3, wideTo: 6.6, //   distance goes from wideFrom to wideTo (m), so the plane still reads in a 640 px still
  },
  shadow: { extentK: 0.62, min: 0.9, max: 4.6, dist: 8 }, // key-light shadow frustum: extent = viewWidth * extentK (clamped)
  caption: {
    x: 104, y: 930, h: 94, radius: 18, cap: 50, weight: 800, padX: 38, accentW: 12,
    font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    roll: 0.16,
  },
  sound: {
    bed: { gain: 0.5, root: 146.83, chord: [0, 7, 12, 16], dayHz: 1700, nightHz: 650 },
    tick: { gain: 0.16 },
    engine: { gain: 0.22, hz: 92 },
    chime: { gain: 0.88 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "chime", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "The sub-solar point moves west at staged speeds; every fragment of the print computes its exact sun elevation, so the terminator is the true curved shape and the dusk band is wide at high latitudes and narrow at the equator.",
    "City lights are raised beads at real cities; each turns on when its sun elevation drops below -3.6 degrees (and off again at dawn).",
    "The plane flies the great circle London - Vancouver; its position is solved so the sun stays on its horizon (band-locked), with eased roll-out at both ends.",
    "The camera is shot keys whose target can follow the plane: wide, push in, tracking, pull back.",
  ],
};
