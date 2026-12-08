// styles/map-projection/spec.js — STYLE_SPEC for "Map Projection": a paper-skinned school globe in a bright studio, a grid
// of equal bold orange discs printed on it; the skin is slit along one meridian, unrolled into a flat sheet and stretched
// toward Mercator, so the discs near the poles balloon. Plain data only (JSON-safe, no THREE, no window): importable from
// Node (export-spec.mjs, scene.config.js) and the browser. Units: globe radii (R = 1; read 1 unit as 1 m when you need
// metres). Coastlines are hand-typed and stylised (world-outline.js, shared with flight-arcs): not for navigation.

export const STYLE_SPEC = {
  id: "map-projection",
  name: "Map Projection",
  description:
    "A paper-skinned school globe on a bright neutral studio wall: pale blue ocean, pastel continents raised a hair, a 15-degree graticule and a regular grid of equal bold orange discs. A dashed red meridian marks the cut; self-moving scissors snip it pole to pole, the skin opens round the back, unrolls flat toward the camera into a gently curled sheet, then stretches from equirectangular toward Mercator: the discs near the poles balloon and blush red while the equator's stay small. A small pale ghost globe and a violet outline of Greenland on both make the comparison. Stylised coastlines, not for navigation.",
  palette: {
    wallTop: "#f7f4ee",
    wallMid: "#efebe3",
    wallBottom: "#dcd5c9",
    ocean: "#acd6ea",
    oceanPole: "#9dcbe2",
    grid: "#4f86aa",
    coast: "#4f6f57",
    lands: {
      "North America": "#c4e39a",
      Greenland: "#e4eef2",
      "South America": "#9fd8a4",
      Africa: "#f4d77c",
      Eurasia: "#f7e6a8",
      Australia: "#f2c98a",
      Antarctica: "#e4eef2",
      islandsNA: "#c4e39a",
      islandsEU: "#f7e6a8",
      islandsAF: "#f4d77c",
      islandsAU: "#f2c98a",
    },
    disc: "#ff7a12",
    discRim: "#d9560a",
    discHot: "#ef1f3d",
    dash: "#e4262c",
    outline: "#5a2fd6",
    paperBack: "#eee8dc",
    steel: "#d3d9de",
    handle: "#22386a",
    plate: "#1d2738",
    plateEdge: "#ff7a12",
    plateText: "#fbf7ef",
  },
  world: {
    background: "#ece7df",
    fog: null,
    environment: "room",
    environmentIntensity: 0.4,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    sheet: { type: "standard", baseColor: "#ffffff", roughness: 0.58, metalness: 0, side: "double" },
    wall: { type: "standard", baseColor: "#ffffff", roughness: 0.96, metalness: 0 },
    steel: { type: "standard", baseColor: "#c9d1d8", roughness: 0.3, metalness: 0.85 },
    handle: { type: "standard", baseColor: "#22386a", roughness: 0.36, metalness: 0 },
    screw: { type: "standard", baseColor: "#b9a56a", roughness: 0.3, metalness: 0.85 },
    ghost: { type: "standard", baseColor: "#ffffff", roughness: 0.6, metalness: 0 },
  },
  // fixed studio lights (world space): a warm key from the upper left in front, a cool rim from behind right
  lights: [
    { id: "fill", type: "hemisphere", color: "#fffaf2", groundColor: "#d3cbbf", intensity: 1.2 },
    {
      id: "key", type: "directional", color: "#fff4e6", intensity: 2.0, position: [-3.4, 4.6, 7.2], target: [0, 0, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 4.6, near: 2, far: 22, bias: -0.0005, normalBias: 0.012 },
    },
    { id: "rim", type: "directional", color: "#eaf1ff", intensity: 0.7, position: [4, 3, -5], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.14, offset: 1.18 },
  },
  camera: { fov: 30, near: 0.05, far: 60, drift: null },
  text: { font: "sans", weight: 800, color: "#1d2738", height: 0.08 },

  // ---- the look of each part (read by style.js) ------------------------------------------------------------------
  sheet: {
    grid: [360, 180],           // mesh: 1 degree per quad (the shape is recomputed on the CPU from the planner each frame)
    texture: [4096, 2048],      // equirectangular colour map
    maskTexture: [2048, 1024],  // R discs, G dashed cut line, B Greenland outline (+ faint fill)
    heightTexture: [2048, 1024],
    bumpScale: 5.5,
    backShade: 0.32,            // brightness of the paper's back while it is still a closed globe
    landHeight: 0.55,           // grey level of land in the bump map (discs sit higher: 1.0)
    heightBlur: 2.2,
    coastWidth: 4,              // px at 4096
    graticule: { step: 15, width: 3, major: 30, majorWidth: 4.5, alpha: 0.26, equatorWidth: 6, equatorAlpha: 0.42 },
    dash: { width: 30, dash: 4.5, gap: 3.0 }, // px at 2048 (both texture edges); dash/gap in degrees of latitude
    outline: { width: 7, ghostWidth: 18, fillLevel: 0.4 },
    hotGain: 0.85,              // how far a fully stretched disc moves toward discHot
    envIntensity: 0.6,
  },
  discs: { radius: 6.5, rimWidth: 7, height: 1.0, shadow: { dx: 7, dy: 10, blur: 9, alpha: 0.34, color: "#16324a" } },
  scissors: {
    blade: 0.4, bladeW: 0.062, thick: 0.01, ringR: 0.068, ringTube: 0.018, ringAt: [-0.17, -0.062],
    tilt: 0.3,                  // rad, tips toward the paper / handles away from it
    hover: 0.05,                // pivot height above the paper (scaled)
    roll: 0.5,                  // rad about the cutting direction: the blades' flat side turns toward the camera
    scale: 1.75,
  },
  // the key light moves from a front-left key on the globe to a raking upper-left key on the flat sheet (relief reads)
  keyMove: { from: [-3.4, 4.6, 7.2], to: [-6.2, 4.4, 5.6], fromI: 2.0, toI: 2.5 },
  ghost: { radius: 0.5, pos: [1.5, 0.78, 2.1], face: { lon: -42, lat: 50 }, spin: 0.06, lighten: 0.2, rim: "#ffffff", rimStrength: 0.6 },
  backdrop: { z: -2.7, w: 40, h: 26, y: 0 },
  caption: {
    x: 104, y: 930, h: 94, radius: 18, cap: 50, weight: 800, padX: 38, accentW: 12,
    font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    plate: "#1d2738", accent: "#ff7a12", text: "#fbf7ef", roll: 0.14,
  },
  sound: {
    bed: { gain: 0.5, root: 146.83, brightness: 950 },
    spin: { gain: 0.32 },
    snip: { gain: 0.42, paper: 0.26 },
    unroll: { gain: 0.6 },
    stretch: { gain: 0.34, hz: 110 },
    chord: { gain: 0.5, hz: 293.66 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "clack", bed: "pad" },
  motion: [
    "One mesh indexed by (lon, lat): its position is an exact closed-form blend sphere -> cylinder -> plane (arc length kept along every latitude) -> Mercator stretch, recomputed from t every frame.",
    "The discs are printed in the texture, so they deform with the paper; their highlight is the exact vertical stretch of their row.",
    "Scissors snip along the dashed meridian at constant speed, one snip cycle per 0.21 s; the slit opens a hair and its edges lift behind them.",
    "The globe turns about its axis; the camera stays front three-quarter and centres as the sheet flattens.",
  ],
};
