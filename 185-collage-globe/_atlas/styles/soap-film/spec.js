// styles/soap-film/spec.js — STYLE_SPEC for "Soap Film". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: black velvet, a pale enamel tray of milky soapy water, a polished steel wand (a wide superellipse loop with
// a bent handle) rim-lit from behind. The film in the loop shows thin-film interference colour computed from its
// thickness (film.js table), lit by one big soft window; it drains (thin on top), the colour bands slide down and
// swirl, a black zone spreads from the top and the film pops into a spray of glinting droplets.

export const STYLE_SPEC = {
  id: "soap-film",
  name: "Soap Film",
  description:
    "Colour from thickness: a polished steel wand lifts out of a pale enamel tray of soapy water on black velvet, carrying a shimmering film. The film's colour is computed, not painted: a thin-film interference table (soap n = 1.33, Airy reflectance integrated over the visible spectrum against CIE colour-matching functions) is looked up per pixel from an analytic thickness field — thin at the top, draining exponentially, stirred by seeded twirls. Horizontal Newton colour bands appear top to bottom, crawl down and swirl; a black film spreads from the top and the film pops: a bright rim races outward and sheds hundreds of glinting droplets. Gentle airy pad, drips, a pop and a crackle of droplets.",
  palette: {
    bg: "#050508",
    velvet: "#0b0a10",
    velvetHi: "#1d1b26",
    steel: "#dfe5ea",
    tray: "#e9edf0",
    liquid: "#9fb4c2",
    plate: "#f7f2e8",
    ink: "#121018",
    accent: "#57d6ff",
  },
  world: {
    background: "#050508",
    sky: null,
    fog: null,
    environment: "room",      // reflections on the steel wand, the enamel tray and the droplets
    environmentIntensity: 0.6,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    steel: { type: "physical", baseColor: "#e4e9ee", roughness: 0.16, metalness: 1.0, clearcoat: 0.3, clearcoatRoughness: 0.1 },
    enamel: { type: "physical", baseColor: "#b9c6d1", roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.15 },
    enamelRim: { type: "standard", baseColor: "#2c3e57", roughness: 0.35, metalness: 0.1 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#dfe8ff", groundColor: "#0a0a10", intensity: 0.35 },
    {
      id: "key", type: "directional", color: "#fff6ea", intensity: 1.0, position: [1.5, 4.5, 3.5], target: [0, 0.3, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 2.2, near: 1, far: 12, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "rimL", type: "directional", color: "#cfe6ff", intensity: 3.2, position: [-4, 2.4, -3], target: [0, 0.8, 0] },
    { id: "rimR", type: "directional", color: "#ffe2c8", intensity: 3.0, position: [4, 2.0, -3], target: [0, 0.8, 0] },
  ],
  post: {
    bloom: { strength: 0.3, radius: 0.32, threshold: 1.35 },
    vignette: { darkness: 0.22, offset: 1.2 },
  },
  camera: { fov: 34, near: 0.05, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#121018", height: 0.3 },

  // ---- the set --------------------------------------------------------------------------------------------------
  velvet: { z: -2.6, w: 14, h: 8, y: 1.2, folds: 9, top: "#0d0c13", bottom: "#050507", hi: "#1b1924", floor: "#08070b" },
  tray: { w: 2.44, d: 1.56, h: 0.13, wall: 0.04, floorY: -0.1, liquidY: 0.0, radius: 0.05 },
  liquid: { base: "#5f7888", deep: "#2f4250", sheen: 0.7, hBase: 1500, hVar: 900, ring: { speed: 0.45, width: 0.06, decay: 1.1, k: 45, amp: 0.45 } },

  // ---- the wand ---------------------------------------------------------------------------------------------------
  wand: { tubular: 260, radial: 14, handle: [[0.9, 0, 0], [1.0, 0, 0], [1.1, 0, 0.14], [3.6, 0, 0.14]], handleR: 0.016 },

  // ---- the film (shader knobs) --------------------------------------------------------------------------------------
  film: {
    gain: 1.28,          // brightness of the reflected colour (table 1 = peak Airy reflectance)
    pow: 1.8,            // contrast curve on the table colour: thick film (table ~0.5 grey) stays clear, low orders stay bright
    sat: 1.05,           // saturation boost of the table colour
    window: { c: [-0.25, 0.22], r: [1.25, 0.8], base: 0.78, peak: 0.4 }, // the soft window reflection across the film
    aa: 0.5,             // box-filter width in units of fwidth(h) per tap (4 taps): fine thick-film bands average out
    rim: { color: "#ffffff", strength: 1.7, width: 0.008, glow: 0.022, glowStrength: 0.3 },
  },
  drops: { gain: 1.0, emissive: 0.6 },

  // ---- overlay caption (bottom-left chip, inside the safe area; cap height 52 px = 4.8 % of 1080) ----------------
  caption: {
    x: 104, y: 902, h: 112, cap: 52, capRatio: 0.72, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#f7f2e8", ink: "#121018", edge: "#ffffff", maxW: 1300, roll: 0.3,
  },
  // ---- the cutaway inset (overlay, right, beat 2) ------------------------------------------------------------------
  inset: { x: 1300, y: 118, w: 520, h: 700, panel: "#0e0d14", edge: "#f7f2e8", wire: "#dfe5ea", scale: 0.05, minW: 5 },

  sound: {
    bed: { gain: 0.42, root: 196, chord: [0, 7, 12, 16, 19], brightness: 1600, attack: 1.5, release: 2.5 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "bubble", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The wand lifts out of the tray lying flat and tilts upright; the film rises out of the liquid with it (thick, pale).",
    "Thickness h(x, y, t) = Hb(t) sqrt((depth + z0)/(1 + z0)), Hb shrinking exponentially: thin on top, draining.",
    "Colour = the thin-film interference table at h: Newton bands appear from the top down and slide down as it thins.",
    "Seeded twirls and drifting waves stir the bands (closed form in t); a black zone (h < 30 nm) spreads from the top.",
    "The pop: a bright rim retracts from one point at constant speed and sheds droplets that fly and fall (closed form).",
  ],
};
