// styles/kaleidoscope/spec.js — STYLE_SPEC for "Kaleidoscope". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a brass kaleidoscope with a leather wrap on two small cradles on a white table, in a clean technical
// cutaway (coral section faces, black velvet lining, three long silver mirrors). At the far end a drum cell holds a
// handful of jewel-coloured glass chips and beads on a frosted window. The chips are rendered head-on into a target;
// a shader folds coordinates into the mirror triangle by repeated reflection and samples it (exact symmetry): on the
// eyepiece window, and as a full-frame screen pass that unfolds from the real wedge.

export const STYLE_SPEC = {
  id: "kaleidoscope",
  name: "Kaleidoscope",
  description:
    "Three mirrors, a few beads: a brass-and-leather kaleidoscope on a white table. Through the eyepiece a breathing rosette of jewel colours; turn it and the chips tumble into a new one. Pull out and a clean cutaway shows three long mirrors; the end cell opens on a handful of loose glass chips. Then the one real wedge stays bright while its mirror copies unfold around it and dim to their own mid-tone. The pattern is an exact reflection fold of a render of the real chips.",
  palette: {
    bg: "#eef0f4",
    table: "#f6f4f0",
    brass: "#d9a441",
    leather: "#7b3b22",
    lining: "#121016",
    section: "#ef5a43",
    mirror: "#e9eef3",
    diffuseCentre: "#fff6e6",
    diffuseEdge: "#e9e2f6",
    gold: "#ffd24a",
    caption: "#16213f",
    captionEdge: "#ffd24a",
    captionInk: "#ffffff",
  },
  world: {
    background: "#eef0f4",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.9,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    table: { type: "standard", baseColor: "#f6f4f0", roughness: 0.85, metalness: 0 },
    brass: { type: "physical", baseColor: "#d9a441", roughness: 0.28, metalness: 1.0, clearcoat: 0.4, clearcoatRoughness: 0.2 },
    brassDark: { type: "standard", baseColor: "#8a6424", roughness: 0.45, metalness: 0.9 },
    leather: { type: "physical", baseColor: "#ffffff", roughness: 0.62, metalness: 0 },
    lining: { type: "standard", baseColor: "#121016", roughness: 1.0, metalness: 0 },
    section: { type: "standard", baseColor: "#ef5a43", roughness: 0.7, metalness: 0 },
    mirror: { type: "physical", baseColor: "#eef3f8", roughness: 0.035, metalness: 1.0, emission: { color: "#aab4c2", strength: 0.32 } },
    mirrorBack: { type: "standard", baseColor: "#3a4048", roughness: 0.5, metalness: 0.2 },
    wood: { type: "standard", baseColor: "#9a6a43", roughness: 0.6, metalness: 0 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#ffffff", groundColor: "#d8d2c8", intensity: 1.6 },
    {
      id: "key", type: "directional", color: "#fff1dc", intensity: 2.6, position: [-0.6, 1.4, 0.9], target: [0, 0.06, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 0.34, near: 0.2, far: 4, bias: -0.0004, normalBias: 0.01 },
    },
    { id: "fill", type: "directional", color: "#dfe6ff", intensity: 0.9, position: [1.0, 0.6, 0.8], target: [0, 0.06, 0] },
  ],
  post: {
    bloom: { strength: 0.22, radius: 0.4, threshold: 2.2 },
    vignette: { darkness: 0.16, offset: 1.2 },
  },
  camera: { fov: 35, near: 0.004, far: 6, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- the chips ---------------------------------------------------------------------------------------------
  chips: { opacity: 0.92, emissive: 0.4, roughness: 0.18, clearcoat: 1.0 },
  lift: { dist: 0.062 },                                // the cutaway mirror lifts this far out of the window
  cellTarget: { size: 1024, margin: 1.08 },            // head-on render of the chamber (orthographic)
  diffuser: { level: 0.9 },

  // ---- the pattern (fold shader) -----------------------------------------------------------------------------
  pattern: {
    eyeSide: 0.015,                                    // triangle side on the eyepiece window (m)
    seam: 0.16,                                        // mirror seam darkening (anti-aliased with fwidth)
    inset: 0.006,                                      // barycentric inset away from the chamber walls
    mid: 0.2,                                          // linear mid-tone the copies dim toward
    dim: { desat: 0.5, toMid: 0.6 },
    outline: { px: 8, glow: 26, color: "#ffd24a", level: 1.9 },
    revealStep: 0.11, revealFade: 0.26,                // unfold cascade: one ring of copies per step
  },

  // ---- overlay caption (bottom-left, fixed plate; cap height 42 px = 3.9 % of 1080) ------------------------------
  caption: {
    x: 92, y: 812, w: 560, h: 196, cap: 42, capRatio: 0.71, lineGap: 1.22,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#16213f", edge: "#ffd24a", ink: "#ffffff", accents: ["#e3123f", "#1f5bff", "#0fbf6a"], roll: 0.32,
  },

  sound: {
    bed: { gain: 0.6, root: 147, chord: [0, 7, 12, 16, 19], brightness: 1500, attack: 1.2, release: 2.0 },
    land: { gain: 0.5 },
    turn: { gain: 0.3 },
    ring: { gain: 0.34 },
  },
  sfx: { enter: "sparkle", exit: "whooshOut", move: "whoosh", land: "tick", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Tube angle theta(t): two eased 120-degree turns; the pattern on the eyepiece rotates with it.",
    "Chip poses are a closed form of theta: progress between two seeded rest layouts with a per-chip lag, a bulge along gravity, a spin.",
    "Breathing (beat 1) and jiggle (beat 5) are small closed-form sines in t; every copy follows the real wedge.",
    "The fold is exact: repeated reflection across the three mirror lines, sampled from a head-on render of the real chips.",
  ],
};
