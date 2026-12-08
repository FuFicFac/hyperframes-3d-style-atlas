// styles/slate-network/spec.js — STYLE_SPEC for "Slate Network": news-explainer map graphics on a charcoal slab.
// Plain data only (JSON-safe, no THREE, no window): imported by style.js (browser) and by scene.config.js / export-spec
// (Node). Units: metres, y up. The map lies in x-z: x east, z south (toward the default camera), sea level y = 0.
//
// Vertical layout: sea 0 | land plateau `height.plateau` + faint hills | country labels float `labels.hover` above the
// land | link lines + node boxes hover at `plan.net.hover` | the choke island's plate floats `plate.y`.

export const STYLE_SPEC = {
  id: "slate-network",
  name: "Slate Network",
  description:
    "A charcoal slab map under an oblique camera: land only slightly lighter than the ground, faint hillshade, no sea colour, no grid. Two invented rival countries are outlined in glowing coral and sky lines with two-tier condensed-caps labels floating over the land. Small dark node boxes with glowing outlines float over coasts and islands; links between them are thin glowing lines routed with crisp right-angle elbows, in bundles with fixed lane gaps, hovering above the slab and throwing a soft glow onto it. One small island is the choke: every route between the two halves runs through it; it lights amber with a cream plate, then is cut and the dependent lines go dark in a wave outward from it.",
  palette: {
    ground: "#2a2a2a",     // sea / slab albedo (charcoal; on screen ~#2a after the tone curve's toe)
    land: "#343434",       // land: only slightly lighter (~#37 on screen)
    landHi: "#3b3b3b",     // hill tops
    box: "#151515",        // node box body
    boxTop: "#1b1b1b",
    coral: "#f0645a",
    sky: "#3d9bcb",
    amber: "#e88a1c",
    cream: "#efe9d6",
    plateText: "#262626",
    idle: "#8a8a8a",       // node outline before a line reaches it
    caption: "#e4e3df",
    captionText: "#262626",
  },
  world: {
    background: "#282828",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {},
  lights: [
    // levels are high because the neutral tone curve has a strong toe (out ~ 6.25 x^2 below 0.08): these put the sea at
    // ~0.06 linear before tone mapping, i.e. charcoal #2a on screen, not black
    { id: "fill", type: "hemisphere", color: "#dfe3ea", groundColor: "#3a3836", intensity: 2.5 },
    {
      // key from the upper left of the frame (north-west): hillshade + soft shadows of boxes, labels and the plate
      id: "key", type: "directional", color: "#f7f6f3", intensity: 5.4, position: [-9, 13, -7], target: [0, 0, 0],
      shadow: { softness: 3, mapSize: 4096, extent: 14, near: 2, far: 50, bias: -0.0004, normalBias: 0.02 },
    },
  ],
  // ---------------------------------------------------------------- the map + network (network-plan.createPlan reads this block)
  plan: {
    seed: 177,
    coast: {
      west: { x: -2.55, dir: -1, widen: 0.05, zc: 0.2, freq: 0.4, off: 1.7, amp: 0.55 },
      east: { x: 2.55, dir: 1, widen: 0.05, zc: 0.2, freq: 0.4, off: 8.3, amp: 0.55 },
    },
    wobble: { freq: 0.42, amp: 0.4 },
    bays: [],
    blend: 0.6,
    islands: [
      { at: [-0.55, -3.95], r: 0.4 }, { at: [0.95, 3.95], r: 0.44 }, { at: [0.62, -1.75], r: 0.22 },
      { at: [-0.95, 2.75], r: 0.26 }, { at: [-1.9, 4.6], r: 0.3 }, { at: [2.1, -4.4], r: 0.32 },
    ],
    isle: { freq: 1.6, wobble: 0.22 },
    height: { plateau: 0.1, relief: 0.26, inland: 1.6, freq: 0.42, floor: 0.3 },
    // countries: convex polygons seen through a smooth domain warp (+ a fine edge wobble); the coast cuts their sea side
    regions: {
      delva: { poly: [[-9.3, -3.3], [-7.4, -4.45], [-1.0, -4.55], [-1.0, 4.1], [-5.4, 4.3], [-9.0, 3.2]], warp: 0.85, warpFreq: 0.3, edge: 0.16, edgeFreq: 1.1, k: 1 },
      oruma: { poly: [[1.0, -4.4], [5.8, -4.35], [9.1, -3.0], [9.35, 2.7], [7.6, 4.45], [1.0, 4.4]], warp: 0.85, warpFreq: 0.3, edge: 0.16, edgeFreq: 1.1, k: 2 },
    },
    countries: { delva: { side: "coral", startAt: [-9.5, -4.5] }, oruma: { side: "sky", startAt: [9.5, -4.5] } },
    outline: { step: 0.06, inset: 0.1, isleInset: 0.06, eps: 0.01 },
    // node boxes: side coral | sky | choke; box = edge length (m); anchor = headland radius that guarantees land under a
    // coastal node; island = radius of the island built under it
    nodes: [
      { id: "C0", side: "coral", at: [-6.4, -0.6], box: 0.62, capital: true },
      { id: "c1", side: "coral", at: [-4.0, -3.4], box: 0.46, anchor: 0.42 },
      { id: "c2", side: "coral", at: [-8.4, 1.6], box: 0.46 },
      { id: "c3", side: "coral", at: [-3.7, 3.0], box: 0.46, anchor: 0.45 },
      { id: "c5", side: "coral", at: [-3.0, 0.2], box: 0.72, anchor: 0.5 },
      { id: "c4", side: "coral", at: [-1.5, -2.3], box: 0.46, island: 0.5 },
      { id: "S0", side: "sky", at: [6.2, 0.8], box: 0.62, capital: true },
      { id: "s1", side: "sky", at: [3.8, -3.0], box: 0.46, anchor: 0.42 },
      { id: "s2", side: "sky", at: [8.5, -1.6], box: 0.46 },
      { id: "s3", side: "sky", at: [4.0, 3.2], box: 0.46, anchor: 0.45 },
      { id: "s5", side: "sky", at: [3.0, 0.2], box: 0.72, anchor: 0.5 },
      { id: "s4", side: "sky", at: [1.6, 2.4], box: 0.46, island: 0.5 },
      { id: "X", side: "choke", at: [0.0, 0.2], box: 0.7, island: 0.95 },
    ],
    // lines: via = node ids (or [x, z] waypoints); bend per leg "hv" (along x first) | "vh"; stubs start at `start`,
    // trunks are timed by their arrival at the choke node (`meet`)
    lines: [
      // one local stub per side (never touches the island: it survives the cut)
      { id: "cs", side: "coral", via: ["C0", "c2"], bend: "hv", start: 3.04 },
      { id: "ss", side: "sky", via: ["S0", "s2"], bend: "vh", start: 3.1 },
      // trunks fan out from each capital through nearby nodes, then converge on the island
      { id: "ct1", side: "coral", via: ["C0", "c1", "c4", "X"], bend: ["hv", "hv", "vh"], meet: 7.9 },
      { id: "ct2", side: "coral", via: ["C0", "c5", "X"], bend: ["hv", "hv"], meet: 7.0 },
      { id: "ct3", side: "coral", via: ["C0", "c3", "c5", "X"], bend: ["vh", "vh", "hv"], meet: 7.5 },
      { id: "st1", side: "sky", via: ["S0", "s3", "s4", "X"], bend: ["hv", "hv", "vh"], meet: 8.05 },
      { id: "st2", side: "sky", via: ["S0", "s5", "X"], bend: ["hv", "hv"], meet: 7.15 },
      { id: "st3", side: "sky", via: ["S0", "s1", "s5", "X"], bend: ["vh", "vh", "hv"], meet: 7.65 },
    ],
    net: { speed: 3.2, hover: 0.42, gap: 0.15, clear: 0.05 },
    cut: { at: 12.3, wave: 12.35, speed: 8.0 },
  },
  // ---------------------------------------------------------------- look knobs (style.js)
  slab: { x0: -17, x1: 17, z0: -11, z1: 11, step: 0.08, thickness: 0.6 },
  glow: {
    // network lines (hovering): core px, halo sigma px, gains (linear HDR; core > ~3.3 reaches the bloom threshold)
    // dead = 15 % of PERCEIVED brightness: line cores sit in the tone curve's shoulder, so the linear level is lower
    line: { core: 4.6, halo: 5, coreGain: 3.6, haloGain: 0.28, dead: 0.045, flash: 2.4, flashLen: 0.55, soft: 0.25 },
    ground: { halo: 10, gain: 0.12 },        // the soft light the hovering lines throw onto the slab below them
    outline: { core: 3.6, halo: 6, coreGain: 1.9, haloGain: 0.26 },   // stays under the bloom threshold
    box: { core: 3.2, halo: 5.5, coreGain: 2.8, haloGain: 0.45 },
    isle: { core: 4.4, halo: 9, coreGain: 3.8, haloGain: 0.7 },
  },
  labels: {
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif',
    weight: 800,
    hover: 0.14,
    level: 1.0,
    delva: { small: "STATE OF", big: "DELVA", at: [-8.6, -1.45], cap: 0.85, smallCap: 0.3 },
    oruma: { small: "UNION OF", big: "ORUMA", at: [4.5, 3.2], cap: 0.85, smallCap: 0.3 },
    shadow: { opacity: 0.55, blur: 18 },
  },
  plate: { small: "ISLE OF", big: "KAVRI", w: 2.1, d: 1.0, t: 0.07, y: 0.95, at: [0.0, -1.35], tilt: 0.42, cap: 0.42, smallCap: 0.17, face: 0.86 },
  caption: {
    x: 470, y: 934, w: 980, h: 84, cap: 58, weight: 800,
    font: '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif',
    plate: "#e4e3df", text: "#262626", roll: 0.14,
  },
  post: {
    bloom: { strength: 0.42, radius: 0.22, threshold: 0.95 },
    vignette: { darkness: 0.28, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.5, far: 120, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#efe9d6", height: 0.4 },
  sound: {
    bed: { gain: 0.62, root: 55, brightness: 520 },
    tick: { gain: 0.2, coral: 1.35, sky: 0.95, rise: 0.035 },
    node: { gain: 0.14 },
    meet: { gain: 0.3, root: 220 },
    run: { gain: 0.55, hz: 587.33, notes: [0, -2, -5, -7, -9, -12, -14, -17, -19, -21] },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Country outlines stroke on at an even speed along their own coast and border, then the two-tier labels wipe in.",
    "Every link grows from its source at one constant speed, taking right-angle elbows crisply; parallel links keep fixed lanes.",
    "The bundles converge on one small island; it lights amber and takes a cream plate while everything else dims to 35 %.",
    "The cut: the island goes dark and every line through it dies outward from it in a wave (a bright front, 15 % behind).",
  ],
};
