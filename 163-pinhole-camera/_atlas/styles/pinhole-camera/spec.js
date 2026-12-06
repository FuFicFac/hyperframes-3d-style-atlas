// styles/pinhole-camera/spec.js — STYLE_SPEC for "Pinhole camera" (#163). Plain data only: JSON-serializable, no THREE,
// no window. Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a matte black box (camera obscura) on a warm wooden table, a brass plate with a pinhole in its front wall,
// facing a bright toy diorama (blue sea strip, red sailboat, two green hills, a curved sky backdrop with a yellow sun
// and two clouds). One side wall lifts away (cutaway); inside it is dark and the back wall is a white, slightly
// translucent screen. The image on the screen is the diorama rendered from the pinhole through the screen's exact
// frustum, sampled rotated 180 deg, blurred by a disc sized from the hole diameter and scaled by the hole's area.
// Straight coloured rays (screen-space lines) run from named scene points through the hole to the screen.

export const STYLE_SPEC = {
  id: "pinhole-camera",
  name: "Pinhole camera",
  description:
    "A tiny hole, a whole view: a matte black camera-obscura box with a brass pinhole stands on a wooden table before a bright toy seaside (red sailboat, green hills, yellow sun on a sky backdrop). A side wall lifts away; inside, the white back wall glows with the scene upside down and reversed. The image is the diorama seen from the pinhole through the screen's exact frustum, rotated 180 deg, blurred by a disc sized from the hole and dimmed by its area; coloured straight rays cross at the hole. Warm pad, soft plucks as rays land, a riser and chime as the picture appears, servo glides as the hole opens and closes.",
  palette: {
    bg: "#efe6d8",
    wall: "#f1e7d6",
    table: "#c89463",
    box: "#17171a",
    boxEdge: "#2a2a30",
    brass: "#d8a957",
    screen: "#f4f1ea",
    sea: "#2f8fd8",
    sea2: "#5fb6ee",
    hill: "#4fae46",
    hill2: "#86c95a",
    skyTop: "#5aa6ec",
    skyLow: "#cfe9fb",
    sun: "#ffd43b",
    cloud: "#ffffff",
    hull: "#d9302a",
    sail: "#e8342c",
    sail2: "#fff8ec",
    mast: "#7a5532",
    rayMast: "#ff5a3c",
    rayKeel: "#3fd0ff",
    raySun: "#ffe14d",
    caption: "#141418",
    captionEdge: "#d8a957",
    captionInk: "#fff8ec",
  },
  world: {
    background: "#efe6d8",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    box: { type: "physical", baseColor: "#1b1b1f", roughness: 0.62, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.6 },
    boxInside: { type: "standard", baseColor: "#0c0c0e", roughness: 0.95, metalness: 0 },
    brass: { type: "physical", baseColor: "#d9aa58", roughness: 0.32, metalness: 0.9, clearcoat: 0.3, clearcoatRoughness: 0.3 },
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.72, metalness: 0, map: { source: "wood", size: 512, boards: 5, seed: 163, grainFreq: 9, contrast: 0.4, dark: "#b48a62", mid: "#cfa57a", light: "#e2c29b", grainWarp: 1.2, repeat: [2, 2], description: "warm oak table boards" } },
    wall: { type: "standard", baseColor: "#f1e7d6", roughness: 0.95, metalness: 0 },
    sea: { type: "standard", baseColor: "#2f8fd8", roughness: 0.35, metalness: 0 },
    hill: { type: "standard", baseColor: "#45a83e", roughness: 0.85, metalness: 0 },
    hill2: { type: "standard", baseColor: "#82c858", roughness: 0.85, metalness: 0 },
    hull: { type: "standard", baseColor: "#d9302a", roughness: 0.5, metalness: 0 },
    sail: { type: "standard", baseColor: "#ea3a2e", roughness: 0.7, metalness: 0, side: "double" },
    sail2: { type: "standard", baseColor: "#fff8ec", roughness: 0.7, metalness: 0, side: "double" },
    mast: { type: "standard", baseColor: "#7a5532", roughness: 0.6, metalness: 0 },
    cloud: { type: "standard", baseColor: "#ffffff", roughness: 0.9, metalness: 0 },
    sun: { type: "standard", baseColor: "#ffd43b", roughness: 0.6, metalness: 0, emission: { color: "#ffc61a", strength: 1.1 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff4e4", groundColor: "#b08560", intensity: 1.35 },
    {
      id: "key", type: "directional", color: "#fff2dc", intensity: 3.1, position: [-1.3, 3.2, -0.9], target: [0, 0.2, 0.6],
      shadow: { softness: 3, mapSize: 2048, extent: 2.0, near: 0.5, far: 9, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "rim", type: "directional", color: "#dbe8ff", intensity: 1.2, position: [2.2, 1.6, -2.4], target: [0, 0.15, -0.2] },
  ],
  post: {
    bloom: { strength: 0.42, radius: 0.5, threshold: 2.2 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 35, near: 0.005, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#fff8ec", height: 0.3 },

  // ---- the projected image (screen shader) ---------------------------------------------------------------------------
  image: {
    rt: [1280, 768],       // render target of the scene seen from the pinhole (aspect = screen W/H = 5:3)
    exposure: 0.62,        // linear gain of the image at the reference hole (D0); x (d/D0)^2 elsewhere
    taps: 48,              // blur disc taps (golden-angle spiral)
    paper: [0.018, 0.017, 0.016], // the screen's own faint level in the dark box (linear)
    back: 1.0,             // seen from behind (translucent screen) the image is this bright
    outside: 0.1,          // screen albedo lit by the room, seen from behind
  },
  // ---- the pinhole as seen from outside: the lit screen glows through it ---------------------------------------------
  hole: { plateR: 0.034, glow: 12.0, ringR: 0.0075, halo: 0.03, haloLevel: 6.0 },
  // ---- rays ----------------------------------------------------------------------------------------------------------
  rays: { width: 6, glowWidth: 18, glowLevel: 0.35, dot: 0.006, hiddenWidth: 4, hiddenLevel: 0.85, dash: [0.018, 0.012, 0, 0] },
  // ---- loupe (hole-size gauge, overlay, beat 4) ----------------------------------------------------------------------
  loupe: { x: 96, y: 250, size: 470, pxPerMm: 21, plate: "#121214", brass: "#d8a957", light: "#fff4d8", tick: "#8f7a52" },

  // ---- overlay caption (bottom centre, fixed black plaque with a brass edge; cap height 40 px = 3.7 % of 1080) ------
  caption: {
    cx: 960, y: 930, w: 880, h: 92, cap: 40, capRatio: 0.72,
    font: '"Helvetica Neue", Helvetica, Arial, sans-serif', weight: 800,
    plate: "#141418", edge: "#d8a957", ink: "#fff8ec", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.32, root: 98, chord: [0, 7, 12, 15, 19], brightness: 850, attack: 1.4, release: 2.4 },
    ray: { gain: 0.9 },
    hit: { gain: 0.6 },
    image: { gain: 0.8 },
    servo: { gain: 0.5 },
    move: { gain: 0.2 },
    wall: { gain: 0.6 },
  },
  sfx: { enter: "pluck", exit: "whooshOut", move: "whoosh", land: "click", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Every ray is the straight line scene point -> pinhole -> screen (similar triangles); the image is the same projection.",
    "The image: the diorama rendered from the pinhole through the screen's exact frustum, sampled rotated 180 deg.",
    "Blur = a disc of diameter d (D + f) / D (one reference D); brightness = (d / D0)^2: wide hole bright and soft, small hole dim and sharp.",
    "The hole's diameter, the image fade, the cutaway wall and the rays all follow one plan (rays.js); nothing steps.",
    "Camera: one move per beat, still holds.",
  ],
};
