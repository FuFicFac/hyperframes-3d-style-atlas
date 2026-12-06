// styles/tree-rings/spec.js — STYLE_SPEC for "Tree Rings". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a freshly sawn trunk slice on a bright maple workbench. Pale cream sapwood, warm amber heartwood, crisp
// dark latewood lines, a dark pith, an inner-bark cinnamon band, furrowed bark with a rounded bevel, faint bandsaw
// marks and a few radial drying checks. The sawn face is one shader: the ring boundaries are evaluated analytically per
// pixel from the planner's table (dendro.js), so the slice grows outward ring by ring and stays crisp at any zoom.
// The side wall is the same function on a vertex-displaced cylinder (bark outside, char inside the fire wound).

export const STYLE_SPEC = {
  id: "tree-rings",
  name: "Tree Rings",
  description:
    "One ring for every year: a freshly sawn trunk slice on a bright maple bench grows outward ring by ring from a thin stem. A seeded table of yearly widths (wet years wide, dry years thin, one fire year) sets every ring; the sawn face is an analytic shader (eccentric wobbly rings, early/late wood, sapwood and heartwood, pith, bark with a bevel, saw marks, drying checks). A fire leaves a charred arc that later rings curl round and close over. Brass pins count the decades. Soft marimba knocks for each ring, bubbles for the rain gauges, a crackling rumble for the fire.",
  palette: {
    bg: "#efe3cf",
    early: "#f3dfb6",        // sapwood early wood
    late: "#b9814a",         // sapwood late wood
    heartEarly: "#e0b074",
    heartLate: "#9c602f",
    pith: "#5b3518",
    innerBark: "#c46a32",
    bark: "#5a3b29",
    barkLight: "#8a6a52",
    char: "#17110d",
    ember: "#ff5a12",
    brass: "#d8a84a",
    water: "#3d8fe0",
    flag: "#fffaf0",
    flagInk: "#3b2414",
    caption: "#3b2414",
    captionEdge: "#e0b56e",
    captionInk: "#fbefd9",
  },
  world: {
    background: "#efe3cf",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    bench: {
      type: "standard", baseColor: "#ffffff", roughness: 0.78, metalness: 0,
      map: { source: "wood", size: 1024, boards: 4, seed: 158, grainFreq: 18, grainWarp: 1.6, contrast: 0.32, dark: "#dcc29c", mid: "#ecdabd", light: "#f7ecd8", seam: "#c2a37c", repeat: [1.4, 1.4], description: "pale maple bench boards, low contrast (bitrate)" },
    },
    brass: { type: "physical", baseColor: "#e2b04e", roughness: 0.28, metalness: 0.9, clearcoat: 0.3, clearcoatRoughness: 0.25 },
    steel: { type: "standard", baseColor: "#c9ccd0", roughness: 0.35, metalness: 0.85 },
    water: { type: "physical", baseColor: "#3d8fe0", roughness: 0.15, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1, emission: { color: "#2a74c8", strength: 0.25 } },
    rack: { type: "standard", baseColor: "#a06a3c", roughness: 0.6, metalness: 0 },
    flag: { type: "standard", baseColor: "#fffaf0", roughness: 0.85, metalness: 0, side: "double" },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6e8", groundColor: "#c9a27a", intensity: 1.35 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 2.6, position: [-1.1, 2.2, -0.8], target: [0, 0, 0],
      shadow: { softness: 2.5, mapSize: 2048, extent: 0.9, near: 0.3, far: 6, bias: -0.0003, normalBias: 0.01 },
    },
  ],
  post: {
    bloom: { strength: 0.55, radius: 0.5, threshold: 2.6 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.004, far: 30, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#fbefd9", height: 0.3 },

  // ---- the sawn face (shader) ---------------------------------------------------------------------------------------
  face: {
    lateStart: 0.66, lateEnd: 0.9,   // where in each ring the late wood darkens (fraction of the ring width)
    lineDark: 0.55,                   // extra darkening of the last 12 % of each ring: the crisp ring line
    sapRings: 13,                     // the outermost ~13 rings stay pale sapwood; inside them heartwood
    mottle: 0.035,
    sawMarks: 0.03, sawFreq: 260,     // faint bandsaw striations (low contrast: bitrate)
    cracks: [[0.95, 0.24], [2.55, 0.2], [3.85, 0.28], [5.0, 0.17]], // radial checks: [theta, length as fraction of radius]
    crackWidth: 0.0042,
    bevel: 0.006,                     // rounded edge width (m)
    charIn: 0.0065, charOut: 0.0012,  // char band around the scar boundary
    emberLevel: 3.0,                  // HDR: blooms
    envAmb: 0.24,
  },
  pins: { h: 0.05, shaft: 0.0016, head: 0.0085, flagW: 0.05, flagH: 0.034, lean: 0.55 },
  vials: { r: 0.0048, maxH: 0.058, gap: 0.0108, rackH: 0.007, z: -0.04, x0: 0.282 },

  // ---- overlay caption (top centre, fixed walnut plaque; cap height 40 px = 3.7 % of 1080) -------------------------
  caption: {
    cx: 960, y: 54, w: 900, h: 92, cap: 40, capRatio: 0.71,
    font: '"Helvetica Neue", Helvetica, Arial, sans-serif', weight: 800,
    plate: "#3b2414", edge: "#e0b56e", ink: "#fbefd9", roll: 0.2,
  },

  sound: {
    bed: { gain: 0.32, root: 98, chord: [0, 7, 12, 16, 19], brightness: 800, attack: 1.2, release: 2.0 },
    ring: { gain: 0.36 },
    move: { gain: 0.12 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "marimba", emphasis: "chime", ui: "clack", bed: "pad" },
  motion: [
    "years(t) is a monotone cubic through hand-set keys: the slice only ever grows outward, one ring per year.",
    "Ring k is drawn only when k <= years(t); the growing ring is cut at its fraction, so its late wood darkens last.",
    "Ring boundaries are analytic per pixel (eccentric harmonics + per-ring wobble), clamped so rings never cross.",
    "The fire wound narrows each year after the fire; later rings dive onto the scar's edges and close over it.",
    "Camera: follows the growing slice outward, then one move per beat with still holds.",
  ],
};
