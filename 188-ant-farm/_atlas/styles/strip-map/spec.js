// styles/strip-map/spec.js — STYLE_SPEC for "Strip Map". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a soft, slightly rubbery relief map lying on a pale desk in bright, even light. A patchwork of green and
// wheat fields with darker hedges, raised tufts for woods, a blue river in a shallow channel, a sea coast with a sand
// strip, and a bold red road winding through it in an S. Five chunky toy landmarks stand beside the road (stone
// bridge, church tower, windmill, water tower, lighthouse) and a small red car drives it. The map then bends like
// rubber until the road is a straight line: an old-fashioned strip map with the landmarks in a row.

export const STYLE_SPEC = {
  id: "strip-map",
  name: "Strip Map",
  description:
    "Straighten the road: a soft rubber relief map (patchwork fields, raised wood tufts, a river and a coast) with a bold red S-road and five toy landmarks bends like rubber until the road is a straight line and its landmarks stand in order, like an old road strip map. The warp is exact: every map point has road coordinates (arc length s, offset d); the road's headings are scaled down to zero and the centreline re-integrated, so the band rides it without folding (checked: 0 flipped triangles), heights kept.",
  palette: {
    bg: "#eee7da",
    desk: "#f1eadf",
    rubber: "#7f9a58", // the thick map slab's cut edge
    fields: ["#9ccc63", "#b7d67a", "#86bf5c", "#cadf8c", "#a9cb6c", "#e5d48e", "#d8c178"],
    hedge: "#5f8b3f",
    wood: "#4b7d39",
    tufts: ["#3f7c34", "#2f6b2e", "#558f3e"],
    river: "#3f9ee6",
    riverBank: "#bfe5f4",
    sea: "#58aee9",
    shallows: "#8fcff2",
    sand: "#efdfae",
    road: "#dc3a2b",
    roadCasing: "#8d2018",
    roadDash: "#fff4d8",
    stone: "#e8dfcd",
    stoneDark: "#bfb19a",
    slate: "#56657a",
    roof: "#c9553d",
    white: "#f8f5ef",
    red: "#d93a2f",
    steel: "#a9bfcd",
    lantern: "#ffd46a",
    rock: "#9a948a",
    car: "#e8312a",
    glass: "#a8c6d8",
    tyre: "#23262b",
    ghostEdge: "#8d2018",
    caption: "#1e2f29",
    captionEdge: "#f3e7c9",
    captionAccent: "#dc3a2b",
    captionInk: "#ffffff",
  },
  world: {
    background: "#eee7da",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.35,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    desk: {
      type: "standard", baseColor: "#ffffff", roughness: 0.82, metalness: 0,
      map: { source: "wood", size: 1024, boards: 4, seed: 173, grainFreq: 10, grainWarp: 1.2, contrast: 0.18, dark: "#e3d7c3", mid: "#efe6d6", light: "#f8f2e8", seam: "#d6c6ad", repeat: [5, 5], description: "pale birch desk, very low contrast (bitrate)" },
    },
    rubber: { type: "standard", baseColor: "#7f9a58", roughness: 0.7, metalness: 0, side: "double" },
    stone: { type: "standard", baseColor: "#e8dfcd", roughness: 0.85, metalness: 0 },
    stoneDark: { type: "standard", baseColor: "#bfb19a", roughness: 0.85, metalness: 0 },
    slate: { type: "standard", baseColor: "#56657a", roughness: 0.6, metalness: 0 },
    roof: { type: "standard", baseColor: "#c9553d", roughness: 0.7, metalness: 0 },
    white: { type: "standard", baseColor: "#f8f5ef", roughness: 0.6, metalness: 0 },
    red: { type: "standard", baseColor: "#d93a2f", roughness: 0.55, metalness: 0 },
    steel: { type: "standard", baseColor: "#a9bfcd", roughness: 0.4, metalness: 0.35 },
    dark: { type: "standard", baseColor: "#3a3f46", roughness: 0.6, metalness: 0.1 },
    lantern: { type: "standard", baseColor: "#ffe7a6", roughness: 0.3, metalness: 0, emission: { color: "#ffcf5a", strength: 2.2 } },
    rock: { type: "standard", baseColor: "#9a948a", roughness: 0.9, metalness: 0, flatShading: true },
    car: { type: "physical", baseColor: "#e8312a", roughness: 0.32, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2 },
    glass: { type: "standard", baseColor: "#a8c6d8", roughness: 0.15, metalness: 0.1 },
    tyre: { type: "standard", baseColor: "#23262b", roughness: 0.8, metalness: 0 },
    tuft: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0, flatShading: true },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#e3d6bd", intensity: 1.55 },
    {
      id: "key", type: "directional", color: "#fff6e6", intensity: 2.5, position: [-3.4, 8.5, 5.2], target: [0, 0, 0],
      shadow: { softness: 2.2, mapSize: 2048, extent: 5.2, near: 1, far: 22, bias: -0.0004, normalBias: 0.02 },
    },
  ],
  post: {
    bloom: { strength: 0.3, radius: 0.4, threshold: 2.4 },
    vignette: { darkness: 0.14, offset: 1.25 },
  },
  camera: { fov: 32, near: 0.05, far: 60, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.2 },

  // ---- map look -------------------------------------------------------------------------------------------------------
  map: {
    texWidth: 2048,          // map canvas width (px); height follows the map's aspect
    hedge: 0.012,            // hedge half-width (m)
    roughness: 0.62,         // satin rubber
    dashes: [0.13, 0.1],     // centre-line dash / gap (m)
    dashWidth: 0.026,
    casing: 0.022,           // dark red road edge each side (m)
    bank: 0.05,              // pale river bank each side (m)
    sand: 0.075,             // sand strip on the land side of the coast (m)
  },
  ghost: { opacity: 0.9, frame: 0.045, line: 0.012, frameColor: "#f7f0e1" },
  clamp: { color: "#2f4a6b", jaw: "#d9a441", depth: 0.13, height: 0.1, overhang: 0.08 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ---------------------------------
  caption: {
    cx: 960, y: 944, w: 900, h: 92, cap: 40, capRatio: 0.71,
    font: '"Helvetica Neue", Helvetica, Arial, sans-serif', weight: 800,
    plate: "#1e2f29", edge: "#f3e7c9", accent: "#dc3a2b", ink: "#ffffff", roll: 0.22,
  },

  sound: {
    bed: { gain: 0.34, root: 130.81, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    move: { gain: 0.1 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Exact warp: road headings scale by (1 - e) and the centreline is re-integrated from the fixed midpoint; the band rides it, heights kept.",
    "The far field (outside the band) fades and sinks before the pull, so the map becomes a raised rubber ribbon; two bar clamps snap onto the road's ends.",
    "The pull: a skewed smoothstep to straight, then a short rubbery wobble past straight (a thud).",
    "Landmarks ride the warp upright and turn with the road; in the strip each hops as the car passes it.",
    "Camera: high three-quarter, a side slide along the ribbon, then front-on with the ribbon across the frame.",
  ],
};
