// styles/fresco/spec.js — STYLE_SPEC for "Fresco". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A rough stone wall with a coarse plaster coat; a wall painting made one wet day-patch at a time. WHAT is painted,
// WHERE the patches and strokes go and WHEN, live in patch-plan.js; this file holds how it LOOKS and SOUNDS.

export const STYLE_SPEC = {
  id: "fresco",
  name: "Fresco",
  description:
    "A rough stone wall with a coarse plaster coat: a red-brown sketch draws itself, a trowel lays one smooth dark wet patch, a broad brush paints earth pigments into it, and the patch dries pale, matte and chalky into the wall; the next patches follow, seams faintly visible under raking light.",
  palette: {
    bg: "#d8ccb8",
    stone: "#b3a58f",
    mortar: "#cdc2b0",
    arriccio: "#a69886",
    sinopia: "#a2462c",
    plasterWet: "#7b7468",
    plasterDry: "#f2ece0",
    steel: "#c8ccd0",
    wood: "#9a6a42",
    bristle: "#d8c39a",
    floor: "#bba98e",
    caption: "#2b1d14",
    plate: "#f4ecdb",
    accent: "#b4532f",
  },
  // dry pigment colours per region (sRGB) — the planner's region order; sky is a gradient top -> horizon
  pigments: {
    sky: "#7aa6d4", sun: "#f3d98f", far: "#8db2aa", cypress: "#4b7048", near: "#86a862", wall: "#dc9364",
    roof: "#b0523a", opening: "#6c3b2d", crown: "#5b8c52", trunk: "#6f4c34", ground: "#ddad58", path: "#eed6a8",
    borderH: "#9e4630", borderV: "#9e4630",
    skyTop: "#6e9fd2", skyHorizon: "#bcd5e8",
  },
  world: {
    background: "#d8ccb8",
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    steel: { type: "standard", baseColor: "#c8ccd0", roughness: 0.28, metalness: 0.92 },
    alu: { type: "standard", baseColor: "#b9bcbf", roughness: 0.4, metalness: 0.85 },
    wood: { type: "standard", baseColor: "#9a6a42", roughness: 0.55, metalness: 0 },
    handleRed: { type: "standard", baseColor: "#9c3b2a", roughness: 0.35, metalness: 0 },
    tin: { type: "standard", baseColor: "#bfc2c4", roughness: 0.3, metalness: 0.9 },
    bristle: { type: "standard", baseColor: "#d8c39a", roughness: 0.85, metalness: 0 },
    wallSide: { type: "standard", baseColor: "#a89a85", roughness: 0.95, metalness: 0 },
    floor: { type: "standard", baseColor: "#bba98e", roughness: 0.9, metalness: 0 },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#fff6e8", groundColor: "#c2ae90", intensity: 1.15 },
    // the raking key: low across the wall from the left, so stones, the coarse coat and the patch edges throw shadows
    { id: "key", type: "directional", color: "#fff0da", intensity: 3.1, position: [-2.6, 1.45, 1.35], target: [0, 0, 0],
      shadow: { softness: 2, mapSize: 4096, extent: 1.75, near: 0.2, far: 8, bias: -0.0003, normalBias: 0.004 } },
    // a soft frontal fill from the right (no shadow) so the painting reads bright
    { id: "front", type: "directional", color: "#ffffff", intensity: 0.7, position: [1.2, 0.5, 2.6], target: [0, 0, 0] },
  ],
  // the key light swings lower in the last beat (raking light shows the seams): azimuth/elevation of its direction
  rake: { t0: 12.3, t1: 14.6, to: { az: -1.38, el: 0.26 }, frontDim: 0.5 }, // from = the key light's spec position
  post: {
    vignette: { darkness: 0.2, offset: 1.15 },
  },
  camera: { fov: 34, near: 0.05, far: 20, drift: { amp: 0.004, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#2b1d14", height: 0.05 },

  // ---- the look of each part (read by style.js) ----------------------------------------------------------
  wall: { w: 8.0, h: 3.1, cy: 0.5, thick: 0.4, segX: 700, segY: 300, bakeX: 1800, bakeY: 700, floorY: -1.05 },
  stone: { course: [0.15, 0.27], len: [0.22, 0.62], joint: 0.02, pillow: 0.024, rough: 0.008, seed: 19,
    tones: ["#b4a48c", "#a29280", "#c0b096", "#968a7a", "#b39f84", "#c6b9a2", "#aa9a7e"], mortar: "#c9bda9" },
  plaster: {
    z0: 0.03, // plaster plane base (stone pillows reach ~0.026)
    arr: 0.013, // rough coat thickness over the base
    drop: 0.065, // where the coat ends it dives behind the stones
    int: 0.0055, // the smooth day-patch layer
    sand: 0.0016, // rough-coat grain relief
    seamK: 0.72, seamW: 0.016, // a laid seam keeps seamK of the thickness (a faint groove); full height seamW in
    soft: 0.05, // s: trowel / paint front softness
    segX: 720, segY: 440, bakeX: 1280, bakeY: 792,
    wetRipple: 0.0002, // wet-surface ripple (normal only)
    roughArr: 0.97, roughWet: 0.2, roughDry: 0.9, roughPaintWet: 0.1, roughPaintDry: 0.86, edgeGloss: 0.45,
    wetSat: 1.12, wetDark: 0.5, // wet pigment = (dry, saturation x wetSat) x wetDark (linear): deeper and darker
    chalk: 0.07, // dry pigment lightens toward the plaster white (chalky)
    freshTau: 0.35, freshDark: 0.25, // a stroke just laid is darker still, then sinks in
    sinopiaK: 0.92,
  },
  trowel: { blade: [0.32, 0.13, 0.0026], radius: 0.02, handleR: 0.019, handleLen: 0.15, handleOff: 0.062, tilt: 0.06 },
  brush: { head: [0.1, 0.055, 0.015], ferrule: [0.105, 0.032, 0.021], handleLen: 0.31, handleR: 0.011, lean: 0.85, press: 0.003 },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 84, y: 914, h: 92, cap: 42, maxW: 900,
    font: '"Optima", "Palatino", "Book Antiqua", Georgia, serif', weight: 700,
    plate: "#f4ecdb", ink: "#2b1d14", accent: "#b4532f", shadow: "rgba(50,30,12,0.35)",
    roll: 0.3, lead: 0.2,
  },

  sound: {
    bed: { gain: 0.27, root: 110, brightness: 820 },
    choir: { gain: 0.13, root: 220, brightness: 1400 },
    room: { gain: 0.16 },
    sketch: { gain: 0.14 },
    trowel: { gain: 0.42 },
    slap: { gain: 0.3 },
    stroke: { gain: 0.2 },
    dry: { gain: 0.16 },
    chord: { gain: 0.76, hz: 220 },
  },
  sfx: { enter: "whoosh", exit: "whooshOut", move: "whoosh", land: "squish", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Sinopia: the red-brown underdrawing sketches itself on the rough coat by arc length (three lines at a time).",
    "Trowel: sweeps the day-patch in horizontal serpentine rows; the smooth wet layer exists exactly where the blade has passed.",
    "Brush: serpentine strokes per region at the region's own angle, revealed by arc length; pigment bleeds sideways into the wet plaster.",
    "Drying: per texel, edges first and the centre last; wet = darker, deeper, glossy; dry = pale, matte, chalky. Closed form of t.",
  ],
};
