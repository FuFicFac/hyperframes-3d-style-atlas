// styles/plasma-globe/spec.js — STYLE_SPEC for "Plasma Globe". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a clear glass sphere on a glossy black base, on a dark desk in a dim violet room. Inside, violet-pink
// streamers with blue-white cores branch from a glowing core electrode to the glass, each ending in a soft pink spot.
// The glass reads as a sphere through a cool rim, a softbox highlight and a Fresnel reflection. The streamers are drawn
// in the glass's own fragment shader (analytic ray-to-segment distance glow; arcs.js plans every point).

export const STYLE_SPEC = {
  id: "plasma-globe",
  name: "Plasma Globe",
  description:
    "Lightning you can touch: a clear glass plasma globe on a glossy black base on a dark desk. A dark core first, then the electrode lights and violet-pink streamers with blue-white cores reach out, wander and fork across the inside of the glass. A metal-tipped probe touches the glass and every streamer swings into one fat twisted arc that follows it; with two probes the arc splits, then jumps to the one still touching. Streamers are analytic glows in the glass shader from a seeded closed-form plan. Plasma buzz, crackle ticks, a zap at each touch.",
  palette: {
    bg: "#0c0716",
    wall: "#1a1030",
    desk: "#120c1c",
    base: "#0b0b10",
    halo: "#a63dff",
    haloPink: "#ff4fcf",
    coreWhite: "#d9e4ff",
    tip: "#ff5ad0",
    haze: "#5a1fa8",
    electrode: "#e8eeff",
    rim: "#b9b3ff",
    caption: "#170b2b",
    captionEdge: "#c27bff",
    captionInk: "#ffffff",
  },
  world: {
    background: "#0c0716",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.35,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    base: { type: "physical", baseColor: "#121218", roughness: 0.28, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.12 },
    collar: { type: "physical", baseColor: "#2a2a33", roughness: 0.3, metalness: 0.85 },
    desk: { type: "physical", baseColor: "#1a1226", roughness: 0.42, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.2 },
    wall: { type: "standard", baseColor: "#241640", roughness: 0.95, metalness: 0 },
    chrome: { type: "physical", baseColor: "#e9e9f2", roughness: 0.12, metalness: 1.0 },
    handle: { type: "physical", baseColor: "#17171c", roughness: 0.45, metalness: 0.0, clearcoat: 0.5, clearcoatRoughness: 0.3 },
    band: { type: "standard", baseColor: "#c8a24a", roughness: 0.35, metalness: 0.9 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#8f86c9", groundColor: "#1a1030", intensity: 0.55 },
    { id: "key", type: "directional", color: "#d8d2ff", intensity: 1.3, position: [-1.2, 1.6, 1.4], target: [0, 0.3, 0] },
    { id: "rim", type: "directional", color: "#b48cff", intensity: 2.2, position: [1.4, 1.0, -1.2], target: [0, 0.3, 0] },
  ],
  post: {
    bloom: { strength: 0.85, radius: 0.55, threshold: 0.62 },
    vignette: { darkness: 0.3, offset: 1.1 },
  },
  camera: { fov: 30, near: 0.05, far: 20, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the set ----------------------------------------------------------------------------------------------------
  room: { wallZ: -0.9, wallW: 6, wallH: 3.2, deskW: 4, deskD: 2.4, glow: { size: 1.7, level: 0.55, y: 0.36 }, pool: { size: 0.9, level: 0.5 } },

  // ---- the globe (geometry in arcs.js GLOBE; colours and shading here) -------------------------------------------
  globe: {
    width: 0.0024,        // streamer core half-width at the electrode (m)
    halo: 0.011,          // streamer halo width (m)
    coreLevel: 2.6,       // streamer core brightness (linear; bloom carries the rest)
    haloLevel: 0.75,      // streamer halo brightness
    tipLevel: 1.6,        // pink spot where a streamer meets the glass
    tipSize: 0.012,
    forkLevel: 0.6,
    electrode: 3.0,       // electrode brightness when on
    electrodeGlow: 1.1,   // violet halo round the electrode
    haze: 0.11,           // thin-gas glow per metre of path
    contact: 3.2,         // the bright spot under a touching probe
    glassF0: 0.04, rimLevel: 0.55, softbox: { az: -0.75, el: 0.55, w: 0.3, h: 0.22, level: 2.4, color: "#efeaff" },
    strip: { az: 1.95, el: 0.15, w: 0.08, h: 0.8, level: 1.4, color: "#a99cff" },
    point: { color: "#b05cff", intensity: 0.9 },
  },
  probe: { shaft: 0.0035, shaftLen: 0.045, handle: 0.0085, handleLen: 0.9, glow: "#ffd4f4" },

  // ---- overlay caption (bottom left, fixed plate; cap height 40 px = 3.7 % of 1080) -------------------------------
  caption: {
    x: 52, y: 866, w: 500, h: 160, cap: 40, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#170b2b", edge: "#c27bff", ink: "#ffffff", spark: "#ff5ad0", spark2: "#d9e4ff", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 55, chord: [0, 7, 12, 19], brightness: 520, attack: 1.2, release: 2.0 },
    buzz: { gain: 0.16 },
    tick: { gain: 0.3 },
    zap: { gain: 0.7 },
  },
  sfx: { enter: "buzz", exit: "whooshOut", move: "whoosh", land: "clack", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The core electrode clicks on with a short table-driven flicker; the thin gas starts to glow with it.",
    "Streamers grow out from the core one after another, then wander: each free end drifts by smooth sums of sines around a seeded direction, leaning upward.",
    "Each streamer wiggles sideways along its length (sums of sines of arc length and t) and forks from its middle; forks come and go.",
    "A probe touch eases every streamer's end (staggered) onto the contact point and tightens the wiggle into a twisted rope: one fat arc that follows the probe.",
    "Two probes split the streamers half and half; when one lifts its half jumps to the other; when the last leaves they spread again.",
  ],
};
