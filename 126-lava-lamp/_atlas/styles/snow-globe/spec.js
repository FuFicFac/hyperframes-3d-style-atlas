// styles/snow-globe/spec.js — STYLE_SPEC for "Snow Globe". Plain data only: JSON-serializable, no THREE, no window.
// A glass dome on a turned walnut base, a tiny snowy village inside, on a bright desk by a window. Units: metres in
// globe-local space (the dome has R = 1, so the whole set is toy scale x ~8); colours sRGB hex; three.js light units.
export const STYLE_SPEC = {
  id: "snow-globe",
  name: "Snow Globe",
  description: "A water-filled glass dome on a turned walnut base on a bright window desk; a tiny snowy village inside. A shake whites it out; thousands of planned flakes settle one by one and build caps on the roofs.",
  palette: {
    sky: "#cfe6f7", wall: "#f3ece1", desk: "#d9b48a", walnut: "#5a3622", brass: "#d6aa52",
    snow: "#f6f9fc", snowShade: "#c9d8ea", pine: "#2f6b4b", lamp: "#ffcf6b", ink: "#14213d", plate: "#17305a", edge: "#9fd3ff",
  },
  world: {
    background: "#e9eef2",
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "pcf",
  },
  materials: {
    desk: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0, map: { source: "wood", size: 1024, boards: 4, seed: 41, grainFreq: 18, contrast: 0.35, dark: "#cfa77c", mid: "#e0bf96", light: "#eed6b4", seam: "#b8916a", repeat: [4, 4], description: "light oak desk planks" } },
    walnut: { type: "physical", baseColor: "#ffffff", roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18, map: { source: "wood", size: 1024, boards: 1, seed: 77, grainFreq: 30, grainWarp: 2.6, contrast: 0.55, dark: "#3b2216", mid: "#61402a", light: "#86603f", seam: "#3b2216", repeat: [3, 1], description: "turned walnut, lathe grain round the base" } },
    brass: { type: "physical", baseColor: "#d6aa52", roughness: 0.28, metalness: 1, clearcoat: 0.4 },
    snow: { type: "standard", baseColor: "#f4f8fc", roughness: 0.92, metalness: 0, emission: { color: "#e8f0fa", strength: 0.12 } },
    pine: { type: "standard", baseColor: "#2f6b4b", roughness: 0.8, metalness: 0, flatShading: true },
    trunk: { type: "standard", baseColor: "#6b4a33", roughness: 0.85, metalness: 0 },
    stripeWhite: { type: "standard", baseColor: "#f7f3ec", roughness: 0.55, metalness: 0 },
    stripeRed: { type: "standard", baseColor: "#d63a2f", roughness: 0.5, metalness: 0 },
    iron: { type: "standard", baseColor: "#2b2f36", roughness: 0.5, metalness: 0.6 },
    lamp: { type: "standard", baseColor: "#ffe2a0", roughness: 0.3, metalness: 0, emission: { color: "#ffcf6b", strength: 1.4 } },
    window: { type: "standard", baseColor: "#ffd78a", roughness: 0.4, metalness: 0, emission: { color: "#ffc766", strength: 1.1 } },
    door: { type: "standard", baseColor: "#5a3a26", roughness: 0.7, metalness: 0 },
  },
  lights: [
    { id: "ambient", type: "hemisphere", color: "#eef6ff", groundColor: "#b89a78", intensity: 1.25 },
    // the window is behind the globe: a high cool back-key gives rims and the shadow toward the camera
    { id: "key", type: "directional", color: "#fff6ea", intensity: 2.6, position: [-3.5, 6.5, -4.5], target: [0, 0.8, 0], shadow: { softness: 4, mapSize: 2048, extent: 2.6, bias: -0.0006, normalBias: 0.02 } },
    // room fill from the camera side so the house fronts read
    { id: "fill", type: "directional", color: "#ffe9d2", intensity: 1.5, position: [3, 3.2, 6], target: [0, 0.9, 0] },
    { id: "rim", type: "directional", color: "#d9ecff", intensity: 0.9, position: [4, 4, -5], target: [0, 0.9, 0] },
  ],
  post: {
    bloom: { strength: 0.5, radius: 0.5, threshold: 2.4 },
    vignette: { darkness: 0.22, offset: 1.15 },
  },
  camera: { fov: 30, near: 0.05, far: 60, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#14213d", height: 0.1 },

  // ---- the room ---------------------------------------------------------------------------------------------------
  room: {
    deskSize: 14,
    window: { z: -5.5, w: 16, h: 9, y: 3.2, sill: 0.8, top: 6.6, panes: [5, 2], mullion: 0.07, sky: ["#6fb2ea", "#cfe7f8"], hills: "#ffffff", hillShade: "#d6e6f4", trees: "#7f9fb8", frame: "#ffffff", wall: "#f4ead9", soft: 0.022 },
    contact: { w: 2.7, opacity: 0.42, color: "#4a2f1c" },
  },
  // ---- the globe ---------------------------------------------------------------------------------------------------
  base: {
    // lathe profile (radius, y) from the underside up to the glass seat
    profile: [[0, 0], [1.02, 0], [1.06, 0.03], [1.06, 0.09], [1.01, 0.12], [0.96, 0.15], [0.95, 0.3], [0.9, 0.34], [0.9, 0.37], [0.84, 0.4], [0.8, 0.42], [0, 0.42]],
    ring: { y: 0.4, r: 0.82, tube: 0.022 },
    segments: 96,
  },
  glass: {
    mag: 1.13,            // magnification of the water lens at the centre
    rimPull: 0.18,        // extra inward pull of the refracted image at the rim (fraction of the projected radius)
    tint: "#eef6fb",      // multiplies what is seen through the glass
    reflect: ["#fff8ee", "#cfe6f7"], // fresnel reflection colour (desk side, sky side)
    f0: 0.04, fresPow: 4.0, rimLine: 0.55,
    highlight: { color: "#ffffff", strength: 2.2, box: [-0.72, -0.42, 0.18, 0.66], soft: 0.08 }, // window reflection in normal space
    spot: { dir: [-0.42, 0.52], size: 0.06, strength: 3.0 },
    prepass: 1.0, samples: 4,
  },
  village: {
    ground: { segments: 56 },
    houseCap: 0.03,       // max snow-cap thickness on a roof (globe metres)
    pineCap: 0.05,
  },
  flakes: {
    color: "#ffffff", shade: "#dfeaf6", brightness: 1.25, pxPerMetre: 1, sizeMul: 1.0,
    milk: { color: "#ffffff", shade: "#b9cde3", swirl: 0.2, bright: 1.12 },
    hero: { color: "#ffffff", trail: "#3d8fe0", trailAlpha: 0.95, trailSize: 0.8, dim: 0.55 },
  },
  lamp: { glint: 9.0, power: 18 },

  // ---- overlay caption: right-middle plate, two lines, cap height 40 px (3.7 % of 1080) -----------------------------
  caption: {
    x: 1196, y: 452, w: 628, h: 178, cap: 40, capRatio: 0.71, lineGap: 1.18, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#17305a", edge: "#9fd3ff", ink: "#ffffff", icon: "#9fd3ff", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.42, root: 196, chord: [0, 4, 7, 11, 14], brightness: 1500, attack: 1.5, release: 2.5 },
    pluck: { gain: 0.34 },
    tip: { gain: 0.5 },
    swish: { gain: 0.3 },
    glint: { gain: 0.42 },
  },
  sfx: { enter: "pluck", exit: "whooshOut", move: "whoosh", land: "pluck", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "The globe tips hard twice about its base edge; the water lags the glass, so the cloud sloshes against each tip.",
    "White-out: every flake lifts into a whirling cloud and a milky haze fills the dome completely, then clears.",
    "Each flake follows its own closed-form path: a decaying swirl plus a steady terminal fall, ending exactly on its planned spot.",
    "Settled flakes rebuild white caps on roofs and pine tips; the lighthouse lens turns and glints toward the viewer.",
  ],
};
