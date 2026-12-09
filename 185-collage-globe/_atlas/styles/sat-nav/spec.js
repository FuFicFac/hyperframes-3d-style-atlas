// styles/sat-nav/spec.js — STYLE_SPEC for "Sat-Nav". Plain data only (JSON-safe, no THREE, no window).
// Units: metres, Y-up right-handed, colours sRGB hex, angles radians, three.js light units.
// A bright, sunny 3D toy city (pale low blocks with pastel roofs, light grey streets, green parks, a river with
// bridges); a thick glowing blue route ribbon lies on the streets, a white arrowhead puck drives it, big white turn
// arrows hover over the junctions. Where everything is and WHEN it happens lives in route-plan.js (the planner).

export const STYLE_SPEC = {
  id: "sat-nav",
  name: "Sat-Nav",
  description:
    "A bright daytime 3D city of pale low blocks with pastel roofs, light grey streets, green park squares and a river with bridges; a thick glowing blue route ribbon lies on the streets, a white arrowhead puck drives it under big hovering turn arrows, and when the puck misses a turn the old line greys and retracts and a new route snaps out from the puck to the flag.",
  palette: {
    bg: "#dfeaf3",
    street: "#c9ced6",
    pavement: "#eceae4",
    kerb: "#f7f6f2",
    wall: ["#f6f2ea", "#efe9df", "#f3eee8", "#e9e5df"],
    roof: ["#f4aaa0", "#9fd9c2", "#f6d27f", "#bfb0ea", "#9fc8ef", "#f5bd8e"],
    window: "#9fb4c8",
    grass: "#97d27c",
    tree: ["#5fb35a", "#79c467", "#4ea457", "#8acb6c"],
    trunk: "#9a7a5a",
    water: "#b4e4e2",
    waterDeep: "#93d3d6",
    bank: "#ddd3c1",
    route: "#1f63ff",
    routeLight: "#79a8ff",
    routeRim: "#ffffff",
    halo: "#3b7bff",
    grey: "#a3aab3",
    greyRim: "#eef0f3",
    ghost: "#8b939d",
    puck: "#ffffff",
    puckSide: "#1f63ff",
    chevron: "#ffffff",
    chevronSide: "#1f63ff",
    amber: "#ffab1a",
    flag: "#ff5a4a",
    pole: "#ffffff",
    gold: "#ffcf4a",
    caption: "#10203f",
    captionInk: "#ffffff",
    accent: "#1f63ff",
  },
  world: {
    background: "#dfeaf3",
    fog: { color: "#dfeaf3", near: 260, far: 980 },
    environment: "room",
    environmentIntensity: 0.25,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    street: { type: "standard", baseColor: "#c9ced6", roughness: 0.95, metalness: 0 },
    pavement: { type: "standard", baseColor: "#eceae4", roughness: 0.9, metalness: 0 },
    wall: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0 },
    roof: { type: "standard", baseColor: "#ffffff", roughness: 0.8, metalness: 0 },
    grass: { type: "standard", baseColor: "#97d27c", roughness: 0.95, metalness: 0 },
    tree: { type: "standard", baseColor: "#ffffff", roughness: 0.85, metalness: 0, flatShading: true },
    trunk: { type: "standard", baseColor: "#9a7a5a", roughness: 0.9, metalness: 0 },
    water: { type: "standard", baseColor: "#79cfd4", roughness: 0.22, metalness: 0 },
    bank: { type: "standard", baseColor: "#ddd3c1", roughness: 0.9, metalness: 0 },
    deck: { type: "standard", baseColor: "#c9ced6", roughness: 0.92, metalness: 0 },
    rail: { type: "standard", baseColor: "#f7f7f5", roughness: 0.6, metalness: 0 },
    puckTop: { type: "physical", baseColor: "#ffffff", roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, emission: { color: "#ffffff", strength: 0.12 } },
    puckSide: { type: "standard", baseColor: "#1f63ff", roughness: 0.4, metalness: 0, emission: { color: "#1f63ff", strength: 0.35 } },
    chevronFace: { type: "standard", baseColor: "#ffffff", roughness: 0.45, metalness: 0, emission: { color: "#ffffff", strength: 0.18 } },
    chevronSide: { type: "standard", baseColor: "#1f63ff", roughness: 0.45, metalness: 0, emission: { color: "#1f63ff", strength: 0.3 } },
    flag: { type: "standard", baseColor: "#ff5a4a", roughness: 0.75, metalness: 0, side: "double", emission: { color: "#ff5a4a", strength: 0.12 } },
    pole: { type: "standard", baseColor: "#ffffff", roughness: 0.4, metalness: 0 },
    gold: { type: "standard", baseColor: "#ffcf4a", roughness: 0.35, metalness: 0.3 },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#f2f7ff", groundColor: "#d6cfc0", intensity: 1.55 },
    // the sun: high, from the south-west, so shadows fall to the north-east, away from the usual camera side
    { id: "sun", type: "directional", color: "#fff3df", intensity: 2.35, position: [-367, 428, 82], target: [0, 0, 0],
      shadow: { softness: 2, mapSize: 4096, extent: 260, near: 100, far: 1200, bias: -0.0004, normalBias: 0.25 } },
  ],
  post: {
    bloom: { strength: 0.32, radius: 0.5, threshold: 1.6 },
    vignette: { darkness: 0.18, offset: 1.15 },
  },
  camera: { fov: 36, near: 1.5, far: 2400, drift: { amp: 0.0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#10203f", height: 4 },

  // ---- the look of each part (read by style.js) -------------------------------------------------------
  city: {
    slab: 0.25, // block / pavement height above the street
    windows: { storey: 3.0, band: [0.34, 0.74], mix: 0.42, from: 1.2 }, // ribbon windows on walls (fraction of a storey)
    roofCap: 0.55, // pastel parapet cap on every roof (m)
    waterY: -2.4, deck: 1.3, rail: 0.9,
    groundPad: 900, // the street plane extends this far past the grid (fog hides it)
  },
  ribbon: {
    y: 0.32, // above the street (blocks are 0.25 high: the ribbon lies on the road only)
    core: 2.9, halo: 6.4, rim: 0.42, // half-widths (m): solid core, glow halo; white rim width
    haloAlpha: 0.42, centre: 0.38, // halo opacity at the core edge; light centre stripe half-width (fraction of core)
    ghost: { core: 1.0, dash: 7, duty: 0.58, alpha: 0.9 },
    glow: 1.45, // core brightness (linear, > 1 reaches the bloom)
    pulse: 3.2, // extra brightness at the snapping head
  },
  puck: { len: 10.2, wid: 8.2, notch: 2.6, thick: 1.2, bevel: 0.4, y: 0.4, glowR: 9.5, ring: 26, spark: 15 },
  chevron: { size: 12, depth: 1.2, bevel: 0.32, y: 8.6, bob: 0.3 },
  flag: { pole: 24, poleR: 0.5, w: 11.5, h: 7.0, ring: 10 },

  // ---- overlay caption (bottom-left, exact colours; the old line rolls up and out as the new one rolls in) ----
  caption: {
    x: 84, y: 912, h: 96, cap: 41, maxW: 980,
    font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#10203f", ink: "#ffffff", accent: "#2f74ff", shadow: "rgba(16,32,63,0.28)",
    roll: 0.22, // seconds of the roll at each beat change (starts AT the beat: a label never runs ahead of its picture)
  },

  sound: {
    bed: { gain: 0.26, root: 131, brightness: 1500 },
    drive: { gain: 0.16 },
    cue: { gain: 0.5 },
    wrong: { gain: 0.85 },
    run: { gain: 0.5 },
    chime: { gain: 0.6 },
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "blip", bed: "pad" },
  motion: [
    "Route: a glowing ribbon drawn along the street centrelines by arc length (rounded head), from a short stub under the puck to the flag.",
    "Puck: a white arrowhead that follows the driven path s(t) (cubic Hermite through timed station keys), heading from a centred chord so it turns smoothly through filleted corners.",
    "Turn arrows: big extruded white arrows hover over the junction ahead (outBack pop); after a missed turn the arrow flashes amber, then shrinks away.",
    "Miss: the part of the old route the puck did not take greys at once, later retracts back to the junction leaving a dashed grey ghost, while the new route snaps out from the puck to the flag (outExpo, bright head).",
  ],
};
