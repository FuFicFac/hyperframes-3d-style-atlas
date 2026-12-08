// styles/iron-filings/spec.js — STYLE_SPEC for "Iron Filings". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a sheet of white paper lying over pale birch, seen from above with a slight tilt; about 8,600 dark
// steel filings on it; red-and-blue bar magnets lying under the sheet, seen as a faint ghost through the paper and
// clearly when the paper goes semi-clear (a cutaway). The filings turn into the field of the magnets (field.js).

export const STYLE_SPEC = {
  id: "iron-filings",
  name: "Iron Filings",
  description:
    "See the invisible field: about 8,600 dark steel filings scattered on a sheet of white paper over a pale birch table, seen from above. The paper goes semi-clear like a cutaway to show red-and-blue bar magnets sliding underneath; a tap, and every grain snaps into loops from pole to pole in a ripple that spreads out from the poles, with faint traced field lines drawn over them. A second magnet bridges the gap with opposite poles facing, then flips so like poles push the lines apart around a clear wall. Closed-form pole-model field, instanced rods, rustles, taps and a soft chime.",
  palette: {
    bg: "#e9dcc4",
    paper: "#fbfaf6",
    table: "#d8bf98",
    iron: "#2a2b30",
    ironHi: "#5d6068",
    north: "#d9372b",
    south: "#2f5fd0",
    line: "#21325e",
    caption: "#1c2230",
    captionEdge: "#d9372b",
    captionInk: "#ffffff",
  },
  world: {
    background: "#e9dcc4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.6,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    paper: { type: "standard", baseColor: "#fcfbf8", roughness: 0.92, metalness: 0 },
    table: { type: "standard", baseColor: "#ffffff", roughness: 0.55, metalness: 0 },
    iron: { type: "standard", baseColor: "#ffffff", roughness: 0.42, metalness: 0.75 },
    north: { type: "physical", baseColor: "#d9372b", roughness: 0.35, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.2 },
    south: { type: "physical", baseColor: "#2f5fd0", roughness: 0.35, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.2 },
    peg: { type: "standard", baseColor: "#c9ab7e", roughness: 0.6, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#d9cdb8", intensity: 1.9 },
    {
      id: "key", type: "directional", color: "#fffaf2", intensity: 2.0, position: [-1.4, 3.2, 1.2], target: [0, 0, 0],
      shadow: { softness: 2, mapSize: 4096, extent: 1.1, near: 0.5, far: 8, bias: -0.0002, normalBias: 0.004 },
    },
    { id: "fill", type: "directional", color: "#dfe8ff", intensity: 0.45, position: [1.6, 2.0, -1.0], target: [0, 0, 0] },
  ],
  post: {
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.1, far: 20, drift: { amp: 0, speed: 0.2 } }, // locked: dense detail, no drift
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.06 },

  // ---- the set ---------------------------------------------------------------------------------------------------
  table: { size: [4.2, 3.2], wood: { boards: 4, seed: 140, grainFreq: 10, contrast: 0.32, dark: "#cfb48c", mid: "#e2cfae", light: "#eee2cb", seam: "#bda27a" }, repeat: [1.6, 1.2] },
  paper: { opacity: 0.93, clearOpacity: 0.32 },  // resting ghost of the magnets / cutaway level
  magnet: { letter: 0.042, letterColor: "#ffffff", band: 0.006 },

  // ---- filings (field.js reads these through the demo's plan config) ----------------------------------------------
  filings: {
    count: 8600,
    len: [0.0085, 0.0165],       // rod length range (m) — at the wide framing ≈ 10–19 px
    colorJitter: 0.18,           // per-rod lightness variation
    shadows: true,               // rods cast shadows (measured: no MP4 size cost)
    b0: 2.5, b1: 45,             // |B| (pole-model units) where alignment strength rises from wMin to 1
    wMin: 0.45,
    elK: 0.85, elMax: 1.05,      // standing up near poles (radians cap)
    drift: 0.012, driftReach: 0.07,
    wall: { half: 0.034, reach: 0.26, pair: [0.5, 0.62] }, // like-pole wall: band half-width, extent along it, pole-gap window
    bridge: { pull: 0.45, band: [0.05, 0.12] },             // unlike poles facing: pull toward the axis inside the band
    lag: [0.02, 0.16],
  },
  lines: { width: 3.2, color: "#1f3a8a", level: 0.85, later: 0.7 }, // later = level of the beat-4/5 overlays

  // ---- overlay caption (bottom-left, fixed plate; cap height 40 px = 3.7 % of 1080) --------------------------------
  caption: {
    x: 64, y: 846, w: 560, h: 168, cap: 40, capRatio: 0.71, lineGap: 1.2,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#1c2230", edge: "#d9372b", ink: "#ffffff", north: "#d9372b", south: "#2f5fd0", roll: 0.32,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 14, 19], brightness: 900, attack: 1.2, release: 2.0 },
    sprinkle: { gain: 0.5 },
    tap: { gain: 0.8 },
    slide: { gain: 0.3 },
    snap: { gain: 0.5 },
  },
  sfx: { enter: "rustle", exit: "whooshOut", move: "servo", land: "click", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Filings rain onto the paper in a left-to-right sweep, spinning as they fall; a share is already scattered at t = 0.",
    "The paper goes semi-clear (a cutaway) whenever a magnet moves under it, then settles back to a faint ghost.",
    "Taps make every rod hop a few millimetres; the third tap snaps them to the field in a ripple outward from the poles.",
    "Rods blend toward the field angle in doubled-angle space (they have no head or tail), stand up near the poles and drift into clumps.",
    "Moving magnets drag the pattern with a small per-rod lag; faint traced field lines draw over the first pattern.",
  ],
};
