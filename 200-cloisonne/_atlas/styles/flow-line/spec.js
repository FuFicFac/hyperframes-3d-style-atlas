// styles/flow-line/spec.js — STYLE_SPEC for "Flow Line" (news-explainer map graphics: a glowing river with downstream
// arrow markers over a dusty terrain slab; dam bars thin what reaches the sea). Plain data only: JSON-serializable, no
// THREE, no window. Importable from Node (export-spec.mjs; scene.config.js builds the plan + score from `plan`) and the
// browser. Units: metres. Y up; north = -z (the mountains, the source), south = +z (the coast, the sea).

export const STYLE_SPEC = {
  id: "flow-line",
  name: "Flow Line",
  description:
    "A dusty, desaturated terrain slab standing in for satellite imagery (sand, pale rock, soft relief, a deep navy sea along the south edge), seen from an oblique camera. A thick glowing mid-blue river ribbon lies in its carved valley from a mountain source to the sea; small solid blue triangles on the banks point downstream; three invented countries are split by hairline borders and named in big semi-transparent wide-tracked white caps floating over the land. Coral dam bars stamp across the river and the ribbon steps thinner below each one (an exact integer flow budget), the dry bed showing either side and the fertile strip fading where less water arrives.",
  palette: {
    bg: "#262626",
    sand: "#d9ceb7",
    sandDark: "#bfb196",
    sandWarm: "#cdbb98",
    rock: "#dedad2",
    rockDark: "#9d9282",
    bed: "#e6dece",         // dry river bed / delta silt
    fertile: "#a3a582",     // the dusty green strip along the water
    beach: "#e2d8c3",
    seaDeep: "#232c3e",
    seaShelf: "#3a5270",
    surf: "#8c9aa6",        // the pale line where the water meets the beach
    water: "#3d9bcb",       // river ribbon (sky)
    waterCore: "#bfe6ff",   // the bright line down the middle
    marker: "#3a8fc4",      // bank triangles
    dam: "#f0645a",         // coral dam bars
    border: "#3a3733",
    name: "#ffffff",
    cream: "#efe9d6",
    accent: "#e88a1c",      // amber, saved for the delta ring in the last beat
    plate: "#262626",
    plateText: "#efe9d6",
  },
  world: {
    background: "#262626",
    sky: null,
    fog: null,
    environment: null,
    toneMapping: "neutral",
    exposure: 1.0,
    shadowType: "auto",
  },
  materials: {
    marker: { type: "standard", baseColor: "#3a8fc4", roughness: 0.5, metalness: 0, emission: { color: "#3a8fc4", strength: 0.35 } },
    dam: { type: "standard", baseColor: "#f0645a", roughness: 0.45, metalness: 0, emission: { color: "#f0645a", strength: 0.3 } },
    ring: { type: "basic", baseColor: "#e88a1c" },
  },
  lights: [
    { id: "fill", type: "hemisphere", color: "#f2efe8", groundColor: "#8f8472", intensity: 0.75 },
    {
      // sun from the west-north-west, fairly high: relief reads left/right, valleys keep their light
      id: "sun", type: "directional", color: "#fff4e2", intensity: 2.45, position: [-9, 9.5, -4.5], target: [0, 0, -0.5],
      shadow: { softness: 2.5, mapSize: 4096, extent: 9.5, near: 2, far: 40, bias: -0.0004, normalBias: 0.02 },
    },
  ],
  // ---------------------------------------------------------------- the plan (river-plan.createRiver reads exactly this)
  plan: {
    seed: 178,
    map: { x0: -10, x1: 12.5, z0: -10.5, z1: 7.2, cell: 0.03 },
    sea: { level: 0, coastZ: 2.75, waves: [[0.3, 0.31], [0.14, 0.83], [0.05, 2.1]], shelf: 0.28, deep: -0.14 },
    plain: { base: 0.016, rise: 0.09, cap: 0.36, noise: { amp: 0.045, scale: 1.4, octaves: 4, seed: 1781 } },
    mountains: { zStart: -2.0, zFull: -4.3, amp: 0.85, base: 0.1, scale: 2.0, octaves: 4, seed: 1782, valleyClear: 0.7, crease: 0.004 },
    hills: [
      { c: [-4.4, -0.3], amp: 0.13, s: [1.0, 0.7] },
      { c: [3.1, -0.7], amp: 0.12, s: [1.2, 0.8] },
      { c: [4.2, 1.5], amp: 0.05, s: [1.1, 0.5] },
      { c: [-4.6, 1.7], amp: 0.06, s: [1.0, 0.5] },
      { c: [-1.2, 2.1], amp: 0.12, s: [0.9, 0.6] },
    ],
    valley: {
      guide: [[-1.6, -4.6], [-1.0, -3.7], [-1.5, -2.8], [-0.7, -1.95], [0.3, -1.45], [0.1, -0.55], [-0.7, 0.15], [-0.4, 0.95], [0.45, 1.5], [0.8, 2.15], [1.0, 2.75], [1.1, 3.5]],
      jitter: 0.14, width: 1.0, widthMtn: 0.55, depth: 0.1, keep: 0.8, thalweg: { width: 0.2, depth: 0.06 },
    },
    search: { flat: 0.06, low: 3.0, rise: 40 },
    path: { extend: 0.45, chaikin: 2, step: 0.01, box: 8, passes: 3, levelBox: 6 },
    channel: { floor: 0.19, bankW: 0.12, bankH: 0.06, under: 0.006, sink: 0.004, dryAboveSea: 0.004, seaLift: 0.002, mouthFan: 0.2, mouthLen: 0.8, outer: 0.8, outerK: 0.45, smooth: 0.04 },
    fertile: { reach: 0.9 },
    ribbon: { w0: 0.28, taper0: 0.55, taperLen: 0.35, lift: 0.0025 },
    budget: {
      start: 100,
      dams: [
        { at: 0.17, keep: 35, country: 0 },
        { at: 0.335, keep: 25, country: 0 },
        { at: 0.585, keep: 25, country: 1 },
      ],
    },
    front: { speed: 2.6, soft: 0.14 },
    reservoir: { len: 0.85, extra: 0.26, rise: 0.045, dur: 0.9, shape: 0.6 },
    borders: [
      { at: 0.45, tilt: 0.08, wiggle: 0.22, scale: 1.1, seed: 21 },
      { at: 0.7, tilt: -0.06, wiggle: 0.2, scale: 1.0, seed: 22 },
    ],
    borderStep: 0.03,
    borderLift: 0.016,
    markers: { every: 0.38, offset: 0.15, size: 0.2, clearDam: 0.24, clearBorder: 0.1, start: 0.3, end: 0.3, lift: 0.012 },
    nameYaw: -0.62,   // names lie flat, turned to read level from the camera's bearing
    names: [
      { text: "TAVRO", x: 2.5, z: -1.8, halfW: 1.05, halfD: 0.18, float: 0.05 },
      { text: "KELMI", x: -2.75, z: -0.4, halfW: 1.05, halfD: 0.18, float: 0.05 },
      { text: "BENNA", x: 2.35, z: 1.85, halfW: 1.05, halfD: 0.18, float: 0.05 },
    ],
  },
  // ---------------------------------------------------------------- how the plan is drawn (style.js reads these)
  look: {
    patch: 1.7, patchMix: 0.85, warmMix: 0.6,            // dusty colour patches (low frequency: cheap to encode)
    rockFrom: 0.32, rockTo: 0.85, steep: [0.45, 1.3], steepMix: 0.65, beach: 0.03,
    fertile: { bed: 0.19, inner: 0.24, outer: 0.62, mix: 0.45, min: 0.12 },  // the green strip shrinks with the flow
    wash: { mix: 0.5, emit: 0.1 },                        // upstream country -> cream
    dim: { mix: 0.6, tone: 0.6 },                         // downstream country -> its own muted mid-tone
    river: { haloWidth: 0.04, halo: 0.018, haloAlpha: 0.45, fade: 0.32, flowSpeed: 0.45, streak: 0.42, streakAmt: 0.3, coreGain: 0.6, emit: 1.3, headGlow: 1.0, lakeDeep: 0.22 },
    sea: { shelf: 0.9, surf: 0.035 },
    beachFlat: 0.03,
    markerThick: 0.018,
    markerDim: 0.6,                                       // after their beat the markers keep ~40 % of their strength
    cavity: { k: 0.035, max: 5.0 },
    detail: { fine: 0.55, coarse: 2.4, fineAmt: 0.075, coarseAmt: 0.08 },
    dam: { overhang: 0.14, height: 0.075, thick: 0.065, radius: 0.012, sink: 0.004, ring0: 0.12, ring1: 0.42, ringDur: 0.55 },
    border: { width: 2.0, level: 1.0 },
    names: { fontPx: 160, tracking: 0.32, height: 0.55, opacity: 0.66, washBoost: 0.35, dimDrop: 0.3 },
    ring: { ahead: 0.12, radius: 0.42, width: 0.12, opacity: 0.95 },
  },
  post: {
    bloom: { strength: 0.55, radius: 0.5, threshold: 1.15 },
    vignette: { darkness: 0.18, offset: 1.15 },
  },
  camera: { fov: 32, near: 0.3, far: 90, drift: { amp: 0, speed: 0.3 } },
  text: { font: "\"Avenir Next Condensed\", \"DIN Condensed\", \"Arial Narrow\", sans-serif", weight: 800, color: "#ffffff", height: 0.4 },
  caption: {
    x: 150, y: 934, w: 820, h: 92, cap: 62, weight: 800,
    font: "\"Avenir Next Condensed\", \"DIN Condensed\", \"Arial Narrow\", sans-serif",
    plate: "#262626", text: "#efe9d6", mark: "#3d9bcb", popRise: 10, popAlpha: 0.6,
  },
  sfx: { enter: "pop", exit: "whooshOut", move: "whoosh", land: "thud", emphasis: "marimba", ui: "tick", bed: "pad" },
  motion: [
    "The river ribbon draws from the source to the sea at an even speed (pure function of t).",
    "Bank triangles pop in (0.3 s soft outBack) in downstream order; their times come from arc length.",
    "Each dam bar drops 0.22 s and lands with a short squash; its cut then travels downstream at a constant speed and the ribbon below steps to the next integer of the budget.",
    "Tints cross-fade over about 1 s: the upstream country washes toward cream, the downstream one dims to its own muted tone.",
    "Camera: slow oblique flyover drifting downstream, a push to the first dam, a settle to a near top-down wide.",
  ],
};
