// styles/scratchboard/spec.js — STYLE_SPEC for "Scratchboard". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A hardboard panel coated with white clay and a skin of matte black ink, lying on a warm wooden drawing table under a
// low desk lamp. The drawing, every stroke and every time live in scratch-plan.js; this file holds how it LOOKS/SOUNDS.

export const STYLE_SPEC = {
  id: "scratchboard",
  name: "Scratchboard",
  description:
    "A black-inked clay board on a lamp-lit drawing table: a steel scratch blade moves on its own and every pass cuts a bright white groove, throwing tiny curls of black coating; contours, then feather hatching, then cross-hatching build an owl out of light.",
  palette: {
    bg: "#2a1f17",
    table: "#b07c4c",
    ink: "#0b0b0c",
    clay: "#f2ece0",
    clayWall: "#cfc5b4",
    hardboard: "#6b4a2e",
    steel: "#c9ccd0",
    handle: "#c48b4e",
    brass: "#c9a050",
    plate: "#f3ede1",
    caption: "#101010",
    rule: "#101010",
    lamp: "#2f3b33",
  },
  world: {
    background: "#2a1f17",
    fog: null,
    environment: "room",
    environmentIntensity: 0.32,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    hardboard: { type: "standard", baseColor: "#6b4a2e", roughness: 0.85, metalness: 0 },
    clayEdge: { type: "standard", baseColor: "#ece4d4", roughness: 0.9, metalness: 0 },
    ink: { type: "standard", baseColor: "#0b0b0c", roughness: 0.46, metalness: 0 },
    steel: { type: "standard", baseColor: "#dfe2e6", roughness: 0.22, metalness: 1.0 },
    chrome: { type: "standard", baseColor: "#e2e4e8", roughness: 0.12, metalness: 1.0 },
    handle: { type: "standard", baseColor: "#ffffff", roughness: 0.42, metalness: 0 },
    lampShade: { type: "standard", baseColor: "#2f3b33", roughness: 0.4, metalness: 0.35 },
    lampInner: { type: "standard", baseColor: "#f4efe6", roughness: 0.7, metalness: 0, emission: { color: "#ffe2b8", strength: 0.35 } },
    bulb: { type: "standard", baseColor: "#fff4e0", roughness: 0.3, metalness: 0, emission: { color: "#ffd9a0", strength: 3.2 } },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#ffeedd", groundColor: "#4a3020", intensity: 0.55 },
    // the desk lamp: a warm spot, low and to the left-back, so groove walls light on one side and the ink shows a sheen
    { id: "lamp", type: "spot", color: "#ffe4c2", intensity: 2.6, position: [-0.34, 0.4, -0.3], target: [0.0, 0, 0.0],
      angle: 0.78, penumbra: 0.75, decay: 2,
      shadow: { softness: 2, mapSize: 2048, near: 0.1, far: 2.0, bias: -0.00012, normalBias: 0.0008 } },
    // a soft cool kick from the front-right so the black ink has a faint sheen toward the camera
    { id: "kick", type: "directional", color: "#e8eeff", intensity: 0.35, position: [0.5, 0.35, 0.7], target: [0, 0, 0] },
  ],
  post: {
    bloom: { strength: 0.1, radius: 0.3, threshold: 1.05, glow: 0.12 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 34, near: 0.01, far: 6, drift: { amp: 0, speed: 0.3 } },
  text: { font: "serif", weight: 700, color: "#101010", height: 0.03 },

  // ---- the look of each part (read by style.js) -------------------------------------------------------
  table: { w: 3.0, d: 3.0, woodRepeat: [5, 5] },
  wood: { size: 1024, boards: 6, seed: 198, grainFreq: 24, grainWarp: 1.5, contrast: 0.2, dark: "#9a7a58", mid: "#b39470", light: "#c9ab86", seam: "#7d5f42" },
  board: { w: 0.61, h: 0.46, hardboard: 0.0032, clay: 0.0009, inkMottle: 0.06, mottleFreq: 40, inkEnv: 0.9 },
  groove: {
    clay: "#f5f2eb", wall: "#bdb4a4", // floor and wall tones of the scratched clay
    depth: 0.00035, // visual groove depth (m) used for the wall normals
    floor: 0.45, // flat floor out to this fraction of the half width
    normalGain: 2.0,
    rim: 0.0004, // width of the burnished black lip beside every groove (m)
    rimLift: 0.00006, rimRough: 0.24, // lip height (for its normal) and roughness: the lamp glints along groove edges
    floorRough: 0.86, streak: 0.035, // clay roughness and faint tool streaks along the groove
    lift: 0.00003, // grooves draw this far above the ink plane (no z-fight)
    tipSoft: 0.00025, // the advancing tip is round: soft edge of the cap (m)
    shadowGain: 1.6, shadowK: 0.55, // the lamp-side wall's shadow band on the floor: width x gain, darkness
  },
  blade: {
    // a scratch knife: spear-point steel blade, chrome collet, turned wooden handle; tip at the origin
    blade: { w: 0.0034, len: 0.012, point: 0.0046, th: 0.00045 },
    collet: { r: 0.0034, len: 0.016 },
    handle: { len: 0.11, r0: 0.0042, r1: 0.0058, r2: 0.0044 },
    elevation: 1.1, // axis elevation above the board (rad)
    // horizontal direction of the handle (world x, z), always away from the camera: it leans LEFT while the blade works the
    // left half of the picture and RIGHT on the right half (blend by the smoothed tip x), so it never stands over the face
    headingL: [-0.42, -0.91], headingR: [0.9, -0.43], headingBlend: 0.035,
    wood: { dark: "#8c6b4b", mid: "#a98763", light: "#c6a57e", seam: "#8c6b4b" }, // pale beech handle
  },
  flake: { r: 0.0007, width: 0.0006, turns: 1.35, envBoost: 2.2, under: "#57524b" }, // curls: black ink outside, grey clay dust inside
  lamp: { show: true, pos: [-0.36, 0.42, -0.34], shadeR: 0.075, shadeH: 0.09 },

  // ---- overlay caption (bottom-left, exact colours, engraved-print look; the old line rolls up as the new one rolls in) ----
  caption: {
    x: 80, y: 930, h: 96, cap: 40, maxW: 1000,
    font: '"Baskerville", "Big Caslon", Georgia, serif', weight: 700, size: 60,
    plate: "#f3ede1", ink: "#101010", rule: "#101010", shadow: "rgba(0,0,0,0.45)",
    roll: 0.3, lead: 0.15,
  },

  sound: {
    bed: { gain: 0.34, root: 98, brightness: 420 },
    room: { gain: 0.1 },
    scratch: { gain: 0.62, pitch: 1.15 },
    fast: { gain: 0.32 },
    dot: { gain: 0.34 },
    note: { gain: 0.52, hz: 98, padGain: 0.18 },
  },
  sfx: { enter: "tick", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "Blade: the tip follows each planned stroke at constant speed along its arc length and hops (a low arc) to the next; the handle keeps one lean, as a held tool does.",
    "Grooves: one ribbon per stroke; a fragment is white when its distance to the revealed part of the centre line is under the half width, so the tip is round and advances exactly with the blade.",
    "Tone: line density per region (cross-hatch pitch 4.2 / 6.3 / 12.6 mm) makes the lamp side of the owl brighter.",
    "Flakes: each stroke throws a few curls of coating to the groove edge (closed-form arc), which rest and then shrink away.",
  ],
};
