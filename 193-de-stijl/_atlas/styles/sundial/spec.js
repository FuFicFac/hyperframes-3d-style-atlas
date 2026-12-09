// styles/sundial/spec.js — STYLE_SPEC for "Sundial". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a pale limestone garden dial with a bronze gnomon on a turned stone plinth, in a sunny walled garden
// (lawn, gravel circle, box hedge, honey-stone wall, flower borders, a gradient sky with the sun in it). Engraved hour
// lines, half-hour ticks, twin chapter rings, Roman numerals and a motto, all with dark fill in the grooves and a small
// sun-lit bevel. The one key light IS the planner's sun (sunpath.js): its direction, colour and strength follow the
// computed altitude, so the gnomon's shadow sweeps the face exactly as a real dial's would, landing on each engraved
// hour line at that hour. On the dial face the gnomon's shadow is computed exactly in the face shader (a ray from each
// pixel toward a 5-sample sun disc against the gnomon plate, hole included): knife-sharp at any zoom, no acne. Every
// other shadow (gnomon on the plinth rim and lawn, plinth on the gravel) comes from a 4096 shadow map.

export const STYLE_SPEC = {
  id: "sundial",
  name: "Sundial",
  description:
    "Time, told by a shadow: a pale limestone garden dial with a bronze gnomon on a stone plinth in a sunny walled garden. The single sun light follows a closed-form sun path for a fixed latitude and date; the gnomon's knife-sharp shadow (computed exactly in the dial-face shader) sweeps the engraved, dark-filled hour lines and lands on each one at its hour. Low warm morning light, a high white noon, long gold evening. Soft marimba notes as the shadow edge reaches each hour, a warm garden pad, airy whooshes on camera moves.",
  palette: {
    bg: "#bcd7ef",
    skyTop: "#4f8ed6",
    skyHorizon: "#d9e8f4",
    skyWarm: "#ffd2a0",
    stone: "#ebe3d3",
    stone2: "#d9ccb5",
    grooveFill: "#2e2620",
    bronze: "#c08a46",
    lawn: "#6fae4c",
    gravel: "#dccfb6",
    hedge: "#3f7a34",
    wall: "#dcbd8a",
    sunWarm: "#ffc677",
    sunHigh: "#fff3df",
    caption: "#3a2617",
    captionEdge: "#d9a45a",
    captionInk: "#fff4e2",
  },
  world: {
    background: "#bcd7ef",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.45,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    stone: { type: "standard", baseColor: "#e6dccb", roughness: 0.88, metalness: 0 },
    stoneShade: { type: "standard", baseColor: "#d6c9b2", roughness: 0.9, metalness: 0 },
    bronze: { type: "physical", baseColor: "#d29a57", roughness: 0.4, metalness: 0.82, clearcoat: 0.25, clearcoatRoughness: 0.35 },
    lawn: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0, map: { source: "noise", size: 256, scale: 10, octaves: 3, seed: 150, colorA: "#5d9c3f", colorB: "#7cbb55", contrast: 0.8, repeat: [10, 10], description: "soft mottled lawn" } },
    gravel: { type: "standard", baseColor: "#ffffff", roughness: 0.95, metalness: 0, map: { source: "noise", size: 256, scale: 14, octaves: 2, seed: 151, colorA: "#d9cdb4", colorB: "#ebe2cf", contrast: 0.35, repeat: [3, 3], description: "pale gravel, faint mottling (low contrast: bitrate)" } },
    hedge: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0, map: { source: "noise", size: 256, scale: 12, octaves: 3, seed: 152, colorA: "#579a44", colorB: "#78bb5a", contrast: 0.7, repeat: [16, 2], description: "clipped box leaves" } },
    wall: { type: "standard", baseColor: "#ffffff", roughness: 0.92, metalness: 0, map: { source: "noise", size: 256, scale: 6, octaves: 3, seed: 153, colorA: "#e3c590", colorB: "#f2dfb4", contrast: 0.5, repeat: [30, 2], description: "honey stone, soft mottling" } },
    coping: { type: "standard", baseColor: "#efe2c6", roughness: 0.85, metalness: 0 },
    edging: { type: "standard", baseColor: "#b8a98c", roughness: 0.9, metalness: 0 },
    tree: { type: "standard", baseColor: "#5f9a48", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#cfe2ff", groundColor: "#8a9a5c", intensity: 1.15 },
    {
      id: "sun", type: "directional", color: "#fff3df", intensity: 3.0, position: [3, 6, 2], target: [0, 1, 0],
      shadow: { softness: 1.5, mapSize: 4096, extent: 1.15, near: 0.5, far: 16, bias: -0.00025, normalBias: 0.012 },
    },
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.55, threshold: 4.0 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 35, near: 0.02, far: 120, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "serif", weight: 700, color: "#fff4e2", height: 0.3 },

  // ---- the sun light: colour and strength follow the planner's altitude --------------------------------------------
  sun: {
    lightDistance: 6,
    warmAlt: [14, 48],               // degrees: fully warm at or below the first, fully white at or above the second
    intensity: [3.4, 3.5],           // low sun .. high sun (kept strong at low altitude: bright by design)
    hemi: [1.15, 1.25],
    discRadiusDeg: 1.7,              // the sun seen in the sky dome (bigger than the real 0.27 deg so it reads)
    discLevel: 24,                   // HDR: blooms
    sampleRadiusDeg: 0.12,           // face-shadow penumbra: the 5-sample sun disc used for the gnomon's shadow
    edgeSoft: 0.0012,                // metres of ray-in-plate overlap over which a shadow sample fades (anti-aliasing)
  },

  // ---- the dial face (engraving canvas + shader) -------------------------------------------------------------------
  face: {
    texSize: 4096,
    lineW: 0.0034, ringW: 0.0028, tickW: 0.0024, // groove widths (m)
    numeralCap: 0.04, numeralFont: '"Times New Roman", Georgia, serif',
    motto: "TEMPUS FUGIT", mottoR: 0.29, mottoCap: 0.028,
    grooveDepth: 1.2,              // bevel strength (normal tilt from the mask gradient)
    bevelTexels: 2.2,
    mottle: 0.05,                   // stone colour variation (low: bitrate)
    envAmb: 0.3,                    // flat ambient added for the room environment the standard materials get
  },

  // ---- garden ------------------------------------------------------------------------------------------------------
  garden: {
    gravelR: 2.3, stepR: 0.78, stepH: 0.1, hedgeR: 3.5, hedgeTube: 0.36, wallR: 11, wallH: 2.5, bronzeEnv: 1.6,
    flowers: { count: 1100, r: [9.7, 10.6], colors: ["#f06fa7", "#b98be6", "#ffffff", "#f7c948", "#e2557a"] },
    trees: 11, treeR: [16, 20],
  },

  // ---- overlay caption (top centre, fixed bronze plaque; cap height 40 px = 3.7 % of 1080) ------------------------
  caption: {
    cx: 960, y: 56, w: 900, h: 92, cap: 40, capRatio: 0.69,
    font: 'Georgia, "Times New Roman", serif', weight: 700,
    plate: "#3a2617", edge: "#d9a45a", ink: "#fff4e2", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.5, release: 2.2 },
    hour: { gain: 0.72 },
    move: { gain: 0.14 },
  },
  sfx: { enter: "marimba", exit: "whooshOut", move: "whoosh", land: "marimba", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The solar hour is a monotone cubic of demo time: the shadow creeps, swings and eases into near-holds, never reverses.",
    "The sun light's direction is the closed-form sun vector for latitude 40 N, declination +15 deg; colour and strength follow altitude.",
    "Hour lines are drawn from tan(theta) = sin(lat) tan(H); the planner proves they equal the projected style shadow at each hour.",
    "The gnomon's shadow on the face is a per-pixel ray test against the plate (with its round hole) over a 5-sample sun disc.",
    "Camera: one move per beat, still holds; the day's arc is drawn on the sky only in the wide sun shot.",
  ],
};
