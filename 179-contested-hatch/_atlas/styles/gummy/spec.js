// styles/gummy/spec.js — STYLE_SPEC for "Gummy". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: translucent jelly sweets in bright fruit colours (stars, rings, domes, worms; original shapes) on polished
// white marble in soft daylight, made in a mint silicone mould. The sweets are opaque meshes with a custom jelly shader:
// a deep saturated core, lighter glowing rims, a back-light transmission lobe from an approximate thickness, Fresnel
// reflection of a soft studio with a window softbox (sharp when wet, broad when set) and coloured contact shadows with
// a bright caustic. Squash and stretch is a per-sweet matrix (y-scale, volume-keeping x/z, shear) from wobble.js.

export const STYLE_SPEC = {
  id: "gummy",
  name: "Gummy",
  description:
    "Squish and spring back: translucent jelly sweets in bright fruit colours — stars, rings, domes and worms — on polished white marble in soft daylight. Warm syrup pours into a mint silicone mould, a cold breath sets it from wet shine to soft sheen, the mould lifts and the sweets drop out and jiggle, a backlight sweeps behind them so each glows like coloured glass, and a wooden stick pokes them in a row for a wave of wobbles. Closed-form damped-spring squash and stretch, a custom jelly shader with back-light transmission, coloured shadows with caustics.",
  palette: {
    bg: "#eef1f4",
    marble: "#f4f2ef",
    vein: "#9aa3ae",
    wall: "#dfe6ee",
    mould: "#86d9c4",
    mouldDeep: "#4fb29a",
    stick: "#e2c08d",
    sweets: ["#ff1f4b", "#ff7a00", "#ffd000", "#5fd11a", "#1e8bff", "#9b3cff"],
    caption: "#3a1446",
    captionEdge: "#ff5c8a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#eef1f4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.7,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    marble: { type: "physical", baseColor: "#f2f0ec", roughness: 0.3, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.18 },
    wall: { type: "standard", baseColor: "#dfe6ee", roughness: 0.95, metalness: 0 },
    mould: { type: "physical", baseColor: "#86d9c4", roughness: 0.55, metalness: 0, sheen: 0.4 },
    stick: { type: "standard", baseColor: "#ffffff", roughness: 0.75, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#d9d2c8", intensity: 1.25 },
    {
      id: "key", type: "directional", color: "#fff4e6", intensity: 2.4, position: [-1.4, 2.6, 1.5], target: [0, 0, 0],
      shadow: { softness: 6, mapSize: 2048, extent: 0.55, near: 0.5, far: 6, bias: -0.0004, normalBias: 0.01 },
    },
    { id: "fill", type: "directional", color: "#dbe8ff", intensity: 0.6, position: [1.8, 1.2, 1.6], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.4, radius: 0.4, threshold: 2.4 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 32, near: 0.03, far: 20, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- set -------------------------------------------------------------------------------------------------------
  marble: { size: 3.2, texPx: 1024, repeat: 1.6, veinWidth: 0.05, veinDark: 0.32, seed: 144 },
  wall: { z: -1.1, h: 1.4 },

  // ---- the jelly shader -----------------------------------------------------------------------------------------
  jelly: {
    core: 0.55,          // how dark/saturated the thick middle is (0 = black, 1 = surface colour)
    rim: 1.2,           // lighter glowing rims (light that crossed less jelly)
    inner: 0.7,         // soft inner glow from the key light scattering inside
    bounce: 0.35,        // white marble lighting the underside
    sigma: 2.4,          // back-light absorption per unit approximate thickness
    backGlow: 3.4,       // back-light transmission strength (bloom carries it past 1)
    backPow: 3.0,        // tightness of the forward-scatter lobe
    wetSpec: [520, 1.9], // [exponent, strength] of the key highlight when wet
    setSpec: [46, 0.38], // when set (soft sheen)
    fresnel: [0.04, 0.45],
    window: { az: -0.75, el: 0.95, w: 0.35, h: 0.28, wet: 3.0, set: 0.5, color: "#ffffff" },
    sheen: 0.1,         // broad pale sheen at grazing angles once set
    frost: "#cfe8ff",
  },
  shadow: { opacity: 0.5, offset: [0.018, -0.016], caustic: 1.1, litSpill: 0.9 },
  backlight: { color: "#fff1d6", size: 0.13, orb: 1.2, point: 0.06, wallGlow: 0.18, bloomThreshold: 1.1, bloomStrength: 0.7 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) -----------------------------
  caption: {
    x: 470, y: 900, w: 980, h: 112, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#3a1446", edge: "#ff5c8a", ink: "#ffffff", dots: ["#ff1f4b", "#ffd000", "#1e8bff"], roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 196, chord: [0, 4, 7, 12, 16], brightness: 1500, attack: 0.8, release: 1.8 },
    pour: { gain: 0.32 },
    land: { gain: 0.5 },
    poke: { gain: 0.42 },
    chime: { gain: 0.3 },
  },
  sfx: { enter: "squish", exit: "whooshOut", move: "whoosh", land: "squish", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Squash and stretch: y-scale 1 - s, x/z scale 1/sqrt(1 - s) (volume kept), plus shear of the top, from closed-form damped springs.",
    "Every impact (fill, landing, poke, a neighbour's poke) is A x (spring(tau) - spring(tau - w)): squash, rebound into a stretch, ring down, exactly zero after 2.6 s.",
    "Pouring is a syrup stream per pocket and the sweet's y-scale rising; setting is a breath front sweeping wet shine to soft sheen.",
    "The backlight is a soft light sweeping behind the tray; each sweet's glow is a gaussian of its distance to the light in x.",
  ],
};
