// styles/wind-tunnel/spec.js — STYLE_SPEC for "Wind Tunnel". Plain data only: JSON-serializable, no THREE, no window.
// Importable from Node (export-spec.mjs, the demo's scene.config.js) and the browser. Units: metres.
//
// The look: a white test section on a white plinth, a deep slate-blue back panel and a glass side. Thin white smoke
// lines stream from a rake on the left and bend round a signal-orange model on a steel sting; dashes ride the lines
// at the local air speed. Behind bluff shapes the lines peel off and curl into a churning, hazy wake. A half-round
// drag gauge with a green-to-red band and no numbers sits on the frame. Several sections stack for comparison.

export const STYLE_SPEC = {
  id: "wind-tunnel",
  name: "Wind Tunnel",
  description:
    "Shape decides the drag: a white wind-tunnel test section with a slate-blue back panel and a glass side. White smoke lines (streamlines of closed-form potential flow: a warped cylinder for a brick and a ball, a source-sink body for a teardrop) stream from a rake and bend round a signal-orange model on a sting; dashes travel at the local speed. Bluff shapes shed an art-directed churning wake of planned vortices; the teardrop's lines close up behind it. A drag gauge with no numbers swings high, middle, low. Fan hum, servo whirs, soft flapping ticks, a chime when the wake closes.",
  palette: {
    bg: "#c9d3de",
    frame: "#f1f3f5",
    frameEdge: "#c8d0d9",
    panel: "#23364f",
    panelDeep: "#16243a",
    smoke: "#ffffff",
    model: "#ff5a1f",
    sting: "#8c949e",
    gaugeFace: "#fbfaf6",
    gaugeRim: "#1d2a3d",
    good: "#2fbf5b",
    mid: "#ffc21a",
    bad: "#e8332a",
    needle: "#141a24",
    caption: "#14223a",
    captionEdge: "#ff5a1f",
    captionInk: "#ffffff",
  },
  world: {
    background: "#c9d3de",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.6,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    frame: { type: "standard", baseColor: "#eef1f4", roughness: 0.55, metalness: 0 },
    frameEdge: { type: "standard", baseColor: "#c3ccd6", roughness: 0.5, metalness: 0.1 },
    panel: { type: "standard", baseColor: "#23364f", roughness: 0.85, metalness: 0 },
    rail: { type: "physical", baseColor: "#dfe4ea", roughness: 0.3, metalness: 0.6, clearcoat: 0.3 },
    model: { type: "physical", baseColor: "#ff5a1f", roughness: 0.32, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.18 },
    sting: { type: "physical", baseColor: "#9aa2ac", roughness: 0.28, metalness: 0.85 },
    gaugeRim: { type: "standard", baseColor: "#1d2a3d", roughness: 0.45, metalness: 0.2 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f2f6ff", groundColor: "#8d97a6", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff4e6", intensity: 2.0, position: [-2.0, 3.6, 4.2], target: [0.4, 0.6, 0],
      shadow: { softness: 5, mapSize: 2048, extent: 4.8, near: 0.5, far: 14, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#cfe0ff", intensity: 0.6, position: [3.5, 0.5, 3.0], target: [0.4, 0.6, 0] },
  ],
  post: {
    bloom: { strength: 0.22, radius: 0.35, threshold: 1.6 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 30, near: 0.2, far: 40, drift: { amp: 0, speed: 0.2 } }, // no drift: holds stay still (bitrate)
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },

  // ---- smoke + wake ----------------------------------------------------------------------------------------------
  smoke: {
    widthPx: 8,          // ribbon width on screen (world width follows the camera distance)
    level: 1.35,         // linear brightness of the smoke core (bloom threshold 1.6: only the dashes glow a touch)
    base: 0.55,          // continuous line level between dashes
    duty: 0.55,          // dash length as a fraction of the dash period
    color: "#f4f8ff",
    wakeLevel: 0.62,     // haze / curl brightness in the churning wake
  },
  gauge: { x: 1.12, base: -0.7, r: 0.19, z: 0.47, sweep: [Math.PI, 0] },
  glass: { sheen: 0.05 },

  // ---- overlay caption (bottom-left, fixed plate; cap height 37 px = 3.4 % of 1080) -----------------------------
  caption: {
    x: 150, y: 938, w: 930, h: 80, cap: 37, capRatio: 0.71,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#14223a", edge: "#ff5a1f", ink: "#ffffff", roll: 0.3,
  },

  sound: {
    bed: { gain: 0.3, root: 110, chord: [0, 7, 12, 16], brightness: 700, attack: 1.0, release: 2.0 },
    fan: { gain: 0.16 },
    flap: { gain: 0.16 },
    chime: { gain: 0.75 },
  },
  sfx: { enter: "servo", exit: "whooshOut", move: "whoosh", land: "clack", emphasis: "chime", ui: "tick", bed: "pad" },
  motion: [
    "Smoke dashes ride each streamline at the local speed (travel time T = integral ds/|u|): slow at the nose, fast over the shoulders.",
    "Models rise in on the sting; shapes morph brick -> ball (superellipsoid p 8 -> 2) -> teardrop (source-sink body), and the lines follow.",
    "Bluff wakes: lines held at shoulder height, curled by alternating planned vortices; the haze shows the churn. The teardrop has none.",
    "Drag needle: a planned level per shape plus a flutter at the shedding period.",
  ],
};
