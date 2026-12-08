// styles/pneumatic-tubes/spec.js — STYLE_SPEC for "Pneumatic Tubes": a cutaway of a cream 1930s-style office wall
// carrying a pneumatic message system: glass tubes with brass couplings, a brass diverter box with a glass front, teal
// capsules with felt ends, brass catch trays and a desk bell. Plain data only (no THREE, no window): importable from Node.
// Units: metres (toy-scale exaggerated: the capsule is 0.44 m long); Y-up; the wall is the XY plane at z = wall.z;
// tubes run in the plane z = 0 (the express line behind at z = network.crossZ). Colours sRGB hex; angles radians.
export const STYLE_SPEC = {
  id: "pneumatic-tubes",
  name: "Pneumatic Tubes",
  description:
    "A bright cutaway of a cream 1930s-style office wall, three floors high: glass message tubes with brass couplings run " +
    "octilinear routes between stations, through a brass diverter with a swinging flap. Teal capsules with felt ends carry " +
    "rolled notes, pushed by air (blue chevrons), and drop into brass catch trays beside a desk bell.",
  palette: {
    wall: "#f4e9d0",
    wallShade: "#eadbb8",
    wainscot: "#cfe0d4",
    wainscotEdge: "#9fbfae",
    trim: "#8a5a33",
    floor: "#a8703c",
    section: "#e6dbc3",
    sectionHatch: "#c9b48e",
    ceiling: "#fbf4e4",
    brass: "#d6a03c",
    brassDark: "#9a6a22",
    glass: "#e8f6f3",
    teal: "#119c94",
    tealDark: "#0b6f6a",
    coral: "#f2643a",
    felt: "#8c2433",
    paper: "#fffaf0",
    ink: "#1d3a6e",
    air: "#3fb8ff",
    desk: "#b67b43",
    deskDark: "#7d5028",
    sconce: "#ffe3a3",
  },
  world: {
    background: "#f4e9d0",
    sky: null,
    fog: null,
    environment: "room",
    environmentIntensity: 0.55,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    wall: { type: "standard", baseColor: "#f4e9d0", roughness: 0.92, metalness: 0 },
    wainscot: { type: "standard", baseColor: "#cfe0d4", roughness: 0.7, metalness: 0 },
    trim: { type: "standard", baseColor: "#8a5a33", roughness: 0.55, metalness: 0 },
    floor: { type: "standard", baseColor: "#a8703c", roughness: 0.6, metalness: 0 },
    ceiling: { type: "standard", baseColor: "#fbf4e4", roughness: 0.9, metalness: 0 },
    brass: { type: "physical", baseColor: "#d6a03c", roughness: 0.28, metalness: 0.9, clearcoat: 0.4, clearcoatRoughness: 0.2 },
    brassDark: { type: "physical", baseColor: "#9a6a22", roughness: 0.4, metalness: 0.85 },
    teal: { type: "physical", baseColor: "#119c94", roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 },
    tealInside: { type: "standard", baseColor: "#0b5f5b", roughness: 0.8, metalness: 0, side: "double" },
    coral: { type: "physical", baseColor: "#f2643a", roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 },
    felt: { type: "standard", baseColor: "#8c2433", roughness: 1, metalness: 0 },
    desk: { type: "standard", baseColor: "#b67b43", roughness: 0.5, metalness: 0 },
    deskDark: { type: "standard", baseColor: "#7d5028", roughness: 0.6, metalness: 0 },
    dark: { type: "standard", baseColor: "#2a2420", roughness: 0.8, metalness: 0.1 },
    sconce: { type: "standard", baseColor: "#fff2cf", roughness: 0.5, metalness: 0, emission: { color: "#ffe3a3", strength: 1.6 } },
  },
  lights: [
    { id: "sky", type: "hemisphere", color: "#fff8ec", groundColor: "#c9a978", intensity: 1.5 },
    {
      id: "key", type: "directional", color: "#fff3df", intensity: 2.3, position: [-4, 12, 9], target: [-0.6, 4.5, 0],
      shadow: { softness: 3, mapSize: 2048, extent: 6.2, near: 1, far: 40, bias: -0.0004, normalBias: 0.02 },
    },
    { id: "fill", type: "directional", color: "#e2efff", intensity: 0.7, position: [7, 4, 8], target: [0, 4, 0] },
  ],
  post: {
    bloom: { strength: 0.45, radius: 0.35, threshold: 2.2 },
    vignette: { darkness: 0.18, offset: 1.2 },
  },
  camera: { fov: 35, near: 0.05, far: 60, drift: { amp: 0, speed: 0.3 } },
  text: { font: "sans", weight: 800, color: "#ffffff", height: 0.3 },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "chime", ui: "click", bed: "pad" },
  motion: [
    "Capsules follow planned octilinear routes (pathmath.octilinearRoute) with a C1 Hermite speed profile s(t); pose = route.at(s).",
    "Air is a train of blue chevrons streaming up the tube below the capsule, faster than the capsule.",
    "The diverter flap swings with an outBack ease before the capsule arrives; the capsule takes the branch the flap opens.",
    "Arrival: free fall out of the mouth into the catch tray, a bounce, the bell striker, then the lid twists off and the note unrolls.",
  ],

  // ---- the building (style-specific tuning blocks) --------------------------------------------------------------
  wall: { z: -0.5, x0: -6.5, x1: 6.5, y0: -0.4, y1: 10.2 },
  floors: [
    { y: 0, slab: null },
    { y: 3.3, slab: [3.0, 3.3] },
    { y: 6.6, slab: [6.3, 6.6] },
  ],
  slab: { front: 0.32, gap: 0.2, collar: 0.15 },
  wainscotH: 1.05,
  // tube network on a 0.05 m grid in the wall plane (x right, y up): integer waypoints keep the 45° legs exact
  network: {
    grid: 0.05, radius: 0.42, crossZ: -0.27,
    hero: [[0, 22], [0, 88], [-28, 116], [-28, 155], [-55, 155]],        // S1 inlet -> diverter -> left branch -> S3 tray
    right: [[0, 88], [28, 116], [28, 155], [55, 155]],                   // diverter -> right branch -> S2 tray
    cross: [[62, 102], [-62, 102]],                                       // express line behind the diverter (right to left)
    junction: [0, 88],
  },
  tube: { r: 0.112, inner: 0.1, radial: 28, coupling: 0.8, couplingR: 0.13, couplingW: 0.07 },
  capsule: { r: 0.088, len: 0.44, feltR: 0.099, feltW: 0.035, lidH: 0.07 },
  diverter: { w: 0.72, h: 0.7, d: 0.32, cy: 4.42, pivot: 4.2, blade: 0.36, angle: 0.42 },
  note: { w: 0.36, h: 0.55, r0: 0.02, rOuter: 0.046, rows: 90, text: "Lunch at noon?", font: '"Noteworthy", "Bradley Hand", "Chalkboard SE", "Marker Felt", cursive' },
  air: { count: 34, spacing: 0.13, speed: 2.4, size: 0.075, from: 1.47, column: 0.24 },
  stations: {
    s1: { desk: [-1.35, 0.75], top: 0.84, cradleX: -0.6 },
    s3: { desk: [-4.35, -2.2], top: 7.22, tray: [-3.25, 7.45], bell: [-2.5, 7.86] },
    s2: { desk: [2.2, 4.35], top: 7.22, tray: [3.25, 7.45] },
  },
  blower: { y: 1.5, x: 0.62, r: 0.2 },

  // ---- overlay caption: a teal enamel office sign, bottom-left inside the safe margin ------------------------------
  caption: {
    x: 96, y: 918, h: 96, cap: 44, capRatio: 0.71, font: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', weight: 800,
    plate: "#0d5652", edge: "#f3c766", ink: "#fffaf0", maxW: 1080, roll: 0.26,
  },

  sound: {
    bed: { gain: 0.33, root: 174.61, chord: [0, 4, 7, 11], brightness: 900, attack: 1.0, release: 2.4 },
  },
};
