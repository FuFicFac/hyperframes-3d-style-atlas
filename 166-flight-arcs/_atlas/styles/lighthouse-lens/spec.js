// styles/lighthouse-lens/spec.js — STYLE_SPEC for "Lighthouse Lens". Plain data only: JSON-serializable, no THREE.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a brass-framed four-panel Fresnel flash lens (bullseyes + stepped prism rings, cut from the closed-form
// profile in rings.js) round a small glowing mantle, inside a glazed iron lantern room on top of a white-and-red
// tower. Day outside (bright blue sky over the sea) for the inside shots; dusk with haze for the outside shots, where
// the beams leave the lantern as tight cones whose spread comes from the flame size over the focal length.
// Light rays are glowing screen-space ribbons (exact pixel width, additive, fading along their length).

export const STYLE_SPEC = {
  id: "lighthouse-lens",
  name: "Lighthouse Lens",
  description:
    "One flame, twenty miles: a brass-framed Fresnel flash lens of stepped glass rings round a small lamp, in a glazed lantern room on a red-and-white tower. The bare lamp throws a fading fan of light everywhere; the lens lowers round it; a cutaway section shows each prism ring, cut to its closed-form angle, bending its ray level until the whole fan leaves ruler-straight; at dusk a single tight beam cuts the sea haze and sweeps past a boat with a flare.",
  palette: {
    bg: "#7fb4e6",
    skyTop: "#3f86d6", skyHorizon: "#cfe7f7",
    duskTop: "#2c2f78", duskMid: "#6a4f9e", duskHorizon: "#f29a72",
    sea: "#1f6fa8", seaDeep: "#0f3f72", duskSea: "#2a2c62", duskSeaDeep: "#14163c",
    brass: "#c99a3e", brassDark: "#7a5520", iron: "#24443a", ironLight: "#3c6a58",
    floor: "#7a2f24", wallWhite: "#f2efe6", towerRed: "#c8322a", rock: "#5d5650",
    glass: "#d9f4ee", section: "#58c8f0", sectionEdge: "#bff0ff", sectionInk: "#0b4660",
    lamp: "#ffd38a", ray: "#ffcf6e", rayCore: "#ff9a1f", beam: "#ffe2a6",
    ringInk: "#4a3008", ringGlint: "#fff1c8",
    caption: "#14244a", captionEdge: "#e8b04a", captionInk: "#ffffff",
  },
  world: {
    background: "#7fb4e6",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.9,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    brass: { type: "physical", baseColor: "#c99a3e", roughness: 0.3, metalness: 0.95, clearcoat: 0.3, clearcoatRoughness: 0.2 },
    brassDark: { type: "standard", baseColor: "#7a5520", roughness: 0.45, metalness: 0.85 },
    iron: { type: "standard", baseColor: "#24443a", roughness: 0.55, metalness: 0.35 },
    ironLight: { type: "standard", baseColor: "#3c6a58", roughness: 0.5, metalness: 0.3 },
    floor: { type: "standard", baseColor: "#7a2f24", roughness: 0.7, metalness: 0.1 },
    paintWhite: { type: "standard", baseColor: "#f2efe6", roughness: 0.75, metalness: 0 },
    tower: { type: "standard", baseColor: "#ffffff", roughness: 0.8, metalness: 0, vertexColors: true },
    rock: { type: "standard", baseColor: "#5d5650", roughness: 0.95, metalness: 0, flatShading: true },
    copper: { type: "standard", baseColor: "#3f7f6c", roughness: 0.55, metalness: 0.5 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#d8ecff", groundColor: "#4a6a8a", intensity: 1.6 },
    { id: "sun", type: "directional", color: "#fff1d8", intensity: 2.0, position: [6, 34, 10], target: [0, 23.5, 0] },
    { id: "rim", type: "directional", color: "#ffb48a", intensity: 0.0, position: [-30, 26, -40], target: [0, 20, 0] },
  ],
  // light levels by time of day (scaled from t: the dusk switch happens at the cut to the outside)
  daylight: {
    day: { sky: 1.6, sun: 2.0, rim: 0.0, env: 0.9, lampLight: 0.7, bloom: 0.16 },
    dusk: { sky: 0.55, sun: 0.0, rim: 1.1, env: 0.35, lampLight: 14, bloom: 0.55 },
    haze: { day: [80, 2000], dusk: [70, 520] },
  },
  post: {
    bloom: { strength: 0.42, radius: 0.4, threshold: 1.7 },
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 45, near: 0.05, far: 2500, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the set (geometry; the lens itself is in rings.js LENS) -------------------------------------------------
  tower: {
    floorY: 22,          // lantern floor (gallery deck) height above the sea
    lampY: 23.5,         // focal point (lamp) height
    baseR: 4.9, topR: 3.6, bands: [[3, 6.2], [10.2, 13.4], [17.4, 20.0]], // red bands (y0, y1)
    lantern: { R: 3.2, sides: 8, parapet: 0.8, glazeTop: 3.15, roof: 1.5, ball: 0.32, mullion: 0.055, rails: [1.55, 2.35] },
    gallery: { R: 4.15, rail: 1.05, posts: 28 },
    rock: { count: 16, seed: 151, R: 8 },
  },
  glassLook: { envIntensity: 0.45, clearcoat: 0, specular: 0.15, alphaFace: 0.12, alphaRim: 0.55, rimStrength: 0.18 },
  lensLook: {
    pedestal: 0.7,       // lamp height above the lantern floor minus the lens half height (turntable column)
    frame: 0.045,        // brass bar section
    glow: 0.16,          // panel inner glow at full lamp
    backGlow: 0.25,      // the back panel's glow in the cutaway (keeps the section readable)
    inkWidth: 2.2, inkAlpha: 0.62, glintWidth: 1.6, glint: 0.9,
    flash: 1.6,          // section ring flash (emissive multiplier)
    sectionAlpha: 0.82,
  },
  lampLook: { mantle: 0.022, core: 7.5, glow: 0.42, glowSize: 0.55, duskGlow: 1.5, duskSize: 4 },
  rays: { width: 3.4, fanFade: 0.75, beamFade: 9, level: 1.0, fanLevel: 1.0, coreAlpha: 1.0, glow: 0.9 },
  beam: { length: 1200, density: 0.26, decay: 55, start: 3.3, soft: 0.7 },
  flare: { size: 13, streak: 3.4, level: 4.0 },
  sea: { ripple: 0.11, scale: 0.08 },

  // ---- overlay caption (bottom-left, fixed plate, two lines; cap height 42 px = 3.9 % of 1080) --------------------
  caption: {
    x: 84, y: 818, w: 660, h: 192, cap: 42, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#14244a", edge: "#e8b04a", ink: "#ffffff", dot: "#ffd77e", roll: 0.18,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16, 19], brightness: 900, attack: 1.2, release: 2.0 },
    sea: { gain: 0.22 },
    ignite: { gain: 0.7 },
    snap: { gain: 0.42, notes: [0, 2, 4, 7, 9, 12, 14, 16] },
    seat: { gain: 0.6 },
    master: 1.36,       // scales every cue (peaks land near -2 dBFS)
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "The mantle lights with a short stutter; a fan of rays shoots out in every direction and fades within a metre or two.",
    "The lens lowers round the lamp on its suspension rod and seats with a small settle; parallel bundles leave each panel.",
    "Cutaway: rays cross the section ring by ring; each ring's exit ray swings from the unbent fan to its exactly traced level direction.",
    "Outside at dusk the turntable turns with a rising rate; four tight cones (spread = flame / focal length) sweep the haze.",
    "A flare blooms when a beam's azimuth passes the camera's bearing.",
  ],
};
