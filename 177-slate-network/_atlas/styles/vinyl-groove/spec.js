// styles/vinyl-groove/spec.js — STYLE_SPEC for "Vinyl Groove". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres (toy scale: the
// record is 3 m across so the groove can be cut ~400x oversize and still read as a groove).
//
// The look: a gloss-black record with a plain tangerine label on a mint lacquer turntable in a bright cream studio.
// The groove is real geometry: one V-shaped valley spiralling from the edge to the middle, swinging left and right with
// the music (groove.js plans it). The vinyl is a custom shader: studio softboxes reflected in the gloss, an anisotropic
// highlight streak across the grooves with a diffraction rainbow, and loud passages scattering light into pale bands.

export const STYLE_SPEC = {
  id: "vinyl-groove",
  name: "Vinyl Groove",
  description:
    "Sound, cut into a spiral: a gloss-black record with a plain tangerine label spins on a mint lacquer turntable in a bright cream studio. The groove is real geometry — one V-shaped valley from the edge to the middle that snakes left and right with a seeded waveform, exaggerated so the relief reads. The vinyl shader reflects the studio softboxes, draws the anisotropic highlight streak and its diffraction rainbow across the grooves, and turns loud passages into pale bands. A tonearm lowers a diamond stylus that rides the exact groove; a scope strip on the plinth draws the same samples as the needle passes them.",
  palette: {
    bg: "#f3ebde",
    floor: "#eadfcd",
    plinth: "#9fdcc8",
    plinthEdge: "#7cc4ad",
    vinyl: "#0b0b0f",
    label: "#ff7a3a",
    labelInk: "#fff1e0",
    labelDeep: "#e0552a",
    metal: "#d8dbe0",
    cart: "#ffc93c",
    trace: "#34e3ff",
    shimmer: "#ffd27a",
    screen: "#10161c",
    caption: "#121216",
    captionEdge: "#ff7a3a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#f3ebde",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.75,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    floor: { type: "standard", baseColor: "#eadfcd", roughness: 0.95, metalness: 0 },
    plinth: { type: "physical", baseColor: "#9fdcc8", roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18 },
    plinthTrim: { type: "standard", baseColor: "#f7f2ea", roughness: 0.4, metalness: 0 },
    metal: { type: "physical", baseColor: "#d9dce2", roughness: 0.26, metalness: 0.95, clearcoat: 0.2 },
    platter: { type: "physical", baseColor: "#cfd3da", roughness: 0.48, metalness: 0.9 },
    metalDark: { type: "standard", baseColor: "#3b3f47", roughness: 0.45, metalness: 0.7 },
    rubber: { type: "standard", baseColor: "#1c1c22", roughness: 0.8, metalness: 0 },
    cart: { type: "physical", baseColor: "#ffc93c", roughness: 0.3, metalness: 0, clearcoat: 0.6 },
    housing: { type: "physical", baseColor: "#2c313b", roughness: 0.35, metalness: 0.1, clearcoat: 0.5 },
    edge: { type: "standard", baseColor: "#131318", roughness: 0.35, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff6ea", groundColor: "#c9b89c", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 2.4, position: [-2.6, 5.2, 3.4], target: [0, 0, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 3.4, near: 0.5, far: 14, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "fill", type: "directional", color: "#e6f0ff", intensity: 0.7, position: [4, 2.5, 3], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.45, threshold: 1.6 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.006, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the set -------------------------------------------------------------------------------------------------
  set: {
    plinth: { x0: -1.95, x1: 2.75, z0: -1.95, z1: 2.2, h: 0.34, radius: 0.12 },
    platter: { r: 1.56, h: 0.1, dots: 90 },
    floorY: -0.34,
  },
  // ---- the vinyl shader -----------------------------------------------------------------------------------------
  vinyl: {
    base: "#08080b",
    f0: 0.05,
    envTop: "#ffffff", envWall: "#f3e6d2", envFloor: "#5b5249",
    softbox: { level: 0.9, dir: [-0.35, 0.86, 0.36], size: 0.5 },    // big soft softbox over the key side
    strip: { level: 0.6, dir: [0.82, 0.4, -0.4], size: 0.25 },       // a soft strip light right-back
    wallLight: { diffuse: 0.32, spec: 0.55, power: 90 },              // key light on the groove walls (reads the V)
    streak: { width: 0.03, level: 0.9 },                            // anisotropic highlight across the grooves
    rainbow: { width: 0.12, level: 0.55, scale: 520 },               // diffraction colours around the streak
    loud: { scatter: 0.09 },                                         // loud bands scatter light (pale rings)
    shimmer: { color: "#ffd27a", level: 3.0, head: 0.35, tail: 4.5 },
    glow: { color: "#34e3ff", level: 3.2 },
    armShadow: { width: 0.05, strength: 0.55 },
  },
  // ---- tonearm and stylus ---------------------------------------------------------------------------------------
  arm: { height: 0.13, tube: 0.022, cart: [0.12, 0.05, 0.065], cantilever: 0.05, stylus: 0.0055 },
  // ---- scope strip ----------------------------------------------------------------------------------------------
  scope: { center: [-0.05, 1.84], len: 1.25, h: 0.24, tilt: 0.62, window: 0.62, amp: 0.085, samples: 300, tube: 0.006 },
  // ---- the lifted trace -----------------------------------------------------------------------------------------
  trace: { samples: 240, tube: 0.0024, lift: 0.07, exag: 3.0 },

  // ---- overlay caption (fixed plate top-left of centre; cap height 40 px = 3.7 % of 1080) ------------------------
  caption: {
    x: 172, y: 44, w: 900, h: 104, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#121216", edge: "#ff7a3a", ink: "#ffffff", dot: "#ff7a3a", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.62, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    note: { gain: 1.3 },
    crackle: { gain: 0.2 },
    drop: { gain: 1.25 },
  },
  sfx: { enter: "thud", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "The record turns by a closed-form angle (constant speeds joined by smoothstep ramps): lively on the wide, slow under the macro lens.",
    "The arm swings in and lowers on eased keys; after the drop the stylus tip IS the groove's centre line under the needle at t.",
    "The cantilever twitches side to side by exactly the groove's lateral swing; the arm only follows the mean spiral.",
    "The groove's centre line lights up, lifts out and turns upright into a glowing waveform.",
    "The scope strip draws the same samples the stylus is passing, newest at the head.",
  ],
};
