// styles/coin-relief/spec.js — STYLE_SPEC for "Coin Relief". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a bright mint workshop. A steel coin press with brass collar, yoke and trim stands on a steel pedestal; a
// raking key light from the left makes relief read. The coin is a gold-brass proof strike: mirror field, frosted
// relief (roughness follows the baked height). Original designs: a lighthouse with rays on the obverse (rim lettering
// ONE IDEA), a laurel wreath round a compass star on the reverse. The upper die carries the same design sunk and
// mirrored. Relief height maps are baked once (kit relief.bakeHeightLayers), combined on the CPU into one height +
// roughness texture per face, then used as displacement + bump (hero coin, dies) or bump only (the instanced heap).

export const STYLE_SPEC = {
  id: "coin-relief",
  name: "Coin Relief",
  description:
    "Struck in one blow: a bright steel-and-brass mint press in a pale mint workshop under a raking key light. A plain gold blank slides into the brass collar, the upper die turns to camera to show its sunk, mirrored design, then comes down in slow motion; a flash, and it lifts on a gleaming proof coin — mirror field, frosted relief of a lighthouse throwing rays, ONE IDEA round the rim, a laurel wreath on the reverse, a reeded edge. The coin is raised from the collar, flips out into a bin where a chute pours a stream of identical coins onto a heap.",
  palette: {
    bg: "#d6e8e2",
    wall: "#cfe4dc",
    floor: "#b9c4c0",
    steel: "#c3ccd3",
    steelDark: "#59636d",
    brass: "#d9a948",
    gold: "#f0c25e",
    flash: "#fff3d6",
    caption: "#1f2e3d",
    captionEdge: "#e2b453",
    captionInk: "#ffffff",
  },
  world: {
    background: "#d6e8e2",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.9,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    steel: { type: "physical", baseColor: "#c5ced6", roughness: 0.3, metalness: 0.9, clearcoat: 0.25, clearcoatRoughness: 0.3 },
    steelDark: { type: "standard", baseColor: "#66717c", roughness: 0.45, metalness: 0.75 },
    paint: { type: "standard", baseColor: "#5f9e93", roughness: 0.55, metalness: 0.1 },
    brass: { type: "physical", baseColor: "#dcae52", roughness: 0.28, metalness: 0.95, clearcoat: 0.2, clearcoatRoughness: 0.3 },
    wall: { type: "standard", baseColor: "#cfe4dc", roughness: 0.95, metalness: 0 },
    floor: { type: "standard", baseColor: "#c4ccc8", roughness: 0.85, metalness: 0 },
    binSteel: { type: "standard", baseColor: "#7c8b94", roughness: 0.5, metalness: 0.6 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f4fbff", groundColor: "#a89a7c", intensity: 1.1 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 3.0, position: [-3.2, 2.1, 2.4], target: [1.2, -0.4, -0.2],
      shadow: { softness: 4, mapSize: 2048, extent: 4.2, near: 0.5, far: 14, bias: -0.0004, normalBias: 0.015 },
    },
    { id: "rake", type: "directional", color: "#fff4e2", intensity: 3.2, position: [-3.0, 0.42, 0.9], target: [0, 0, 0] }, // grazing light across the coin face
    { id: "fill", type: "directional", color: "#cfe6ff", intensity: 0.5, position: [3.5, 1.8, 3.0], target: [0.5, -0.3, 0] },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.45, threshold: 2.4 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.03, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the coin (geometry in strike.js COIN) ----------------------------------------------------------------------
  coin: {
    gold: "#f2c763",
    roughField: 0.14,           // mirror field (proof finish)
    roughRelief: 0.5,           // frosted relief
    blankRough: 0.32,           // the plain blank: satin
    bumpBoost: 4.0,
    metalness: 0.72,            // struck faces: some diffuse so the raking light gives a lit side and a shadow side
    faceEnv: 0.45,              // struck faces: less flat room reflection on the field
    fieldTone: 0.42,            // patina: field darker than the frosted relief (map multiplier)
    cavity: 0.6,                // extra darkening in the cavity at the foot of each raised form             // bump scale = relief height x boost (reads under raking light)
    grid: 256,                  // displaced face mesh (hero coin + dies)
    bake: { px: 1024, shoulder: 0.0011, pillowRadius: 0.012 },
    reeds: 120, reedDepth: 0.0011,
    envIntensity: 0.85,
  },
  die: { color: "#d3dbe2", roughField: 0.18, roughRecess: 0.45, envIntensity: 1.1 },
  flash: { color: "#fff3d6", glow: 0.55, light: 1.2, bloom: 0.12, size: 0.3 },

  // ---- overlay caption (bottom centre, fixed plate; cap height 40 px = 3.7 % of 1080) ----------------------------
  caption: {
    x: 450, y: 902, w: 1020, h: 112, cap: 40, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1f2e3d", edge: "#e2b453", ink: "#ffffff", dot: "#f2c763", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.3, root: 82, chord: [0, 7, 12, 16, 19], brightness: 700, attack: 1.2, release: 2.0 },
    strike: { gain: 1.0 },
    clink: { gain: 0.16 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "servo", land: "clack", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The blank slides along the feeder rails and drops into the collar with a small outBounce.",
    "The upper die swings on its trunnions toward the camera while spinning half a turn, so the sunk design reads mirrored left-right.",
    "The stroke creeps, then rushes: the relief appears at the instant of contact (hidden by the die), with a flash and a short shake.",
    "Rim flow: the blank (96 % radius, 108 % thickness) becomes the full coin at impact, filling the reeded collar.",
    "The lower die raises the coin out of the collar; it flips twice in slow-motion gravity and lands on the heap under the pour.",
  ],
};
