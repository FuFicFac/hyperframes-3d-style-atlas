// 03 · Neon Sign — "What is a Token?" (Glass-Tube Neon on Dark Painted Brick Wall)
import {
  THREE,
  createStage,
  makeBrickTextures,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Words Break Into Pieces', sub: 'AI does not read letter-by-letter or whole-word' },
  { t: 3.8, dur: 3.2, title: 'Subword Tokens', sub: 'Common roots and prefixes split cleanly into reusable chunks' },
  { t: 7.3, dur: 3.3, title: 'Every Token Has an ID', sub: 'Each glowing chunk maps to a number the model can compute' },
  { t: 10.9, dur: 3.7, title: 'Tokens Are the Currency', sub: 'Prompts, memory, and output are all measured in tokens' },
];

const stage = createStage({
  bg: 0x090b12,
  fov: 36,
  exposure: 1.18,
  fog: { color: 0x090b12, density: 0.024 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Subtle moody night ambiance + brick rim
scene.add(new THREE.AmbientLight(0x1e293b, 0.55));
const moon = new THREE.DirectionalLight(0x475569, 0.65);
moon.position.set(-8, 12, 10);
scene.add(moon);

// Dark painted brick wall
const { map: brickMap, bump: brickBump } = makeBrickTextures({ brick: '#1c202a', mortar: '#0d1016', seed: 303 });
brickMap.repeat.set(3.5, 2.2);
brickBump.repeat.set(3.5, 2.2);
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(32, 20),
  new THREE.MeshStandardMaterial({
    map: brickMap,
    bumpMap: brickBump,
    bumpScale: 0.16,
    roughness: 0.72,
    metalness: 0.08,
  })
);
wall.position.z = -0.35;
wall.receiveShadow = true;
scene.add(wall);

// Steel backing grid & horizontal conduit bars
const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45, metalness: 0.78 });
[-2.6, 0.0, 2.6].forEach((y) => {
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 13.4, 12), metalMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, y, -0.18);
  scene.add(bar);
});
[-5.6, -2.0, 2.0, 5.6].forEach((x) => {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 6.2, 10), metalMat);
  post.position.set(x, 0, -0.2);
  scene.add(post);
});

// Deterministic flicker function
function neonFlicker(t, tOn, seed = 1) {
  if (t < tOn) return 0.04;
  const age = t - tOn;
  if (age < 0.55) {
    const step = Math.floor(age * 28);
    const h = Math.sin(step * 12.9898 + seed * 78.233) * 43758.5453;
    const f = h - Math.floor(h);
    return f > 0.35 ? 1.0 : 0.12;
  }
  return 0.96 + 0.04 * Math.sin(t * 17 + seed);
}

// Helper: glowing glass neon tube + outer bloom halo + point light
function makeNeonTube(curve, colorHex, radius = 0.075) {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    metalness: 0.05,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, radius, 12, false), coreMat);
  const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius * 2.4, 10, false), haloMat);
  g.add(core, halo);
  g.userData = { coreMat, haloMat, setPower(p) {
    coreMat.emissiveIntensity = p * 3.2;
    coreMat.color.setHex(p > 0.3 ? 0xffffff : 0x334155);
    haloMat.opacity = p * 0.34;
  }};
  return g;
}

// Helper: rounded-rect neon tube frame
function roundedRectCurve(w, h, r, z = 0.12) {
  const hw = w / 2;
  const hh = h / 2;
  const pts = [];
  const seg = 6;
  const corners = [
    [hw - r, hh - r, 0, Math.PI / 2],
    [-hw + r, hh - r, Math.PI / 2, Math.PI],
    [-hw + r, -hh + r, Math.PI, Math.PI * 1.5],
    [hw - r, -hh + r, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = lerp(a0, a1, i / seg);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
    }
  }
  pts.push(pts[0].clone());
  return new THREE.CatmullRomCurve3(pts, false);
}

// Neon glowing text plate (crisp tube-style glowing canvas decal over brick)
function makeNeonTextPlate(text, colorHex, w = 3.2, h = 1.25) {
  const cssCol = '#' + colorHex.toString(16).padStart(6, '0');
  const tex = makeCanvasTexture(768, 300, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 132px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.shadowColor = cssCol;
    ctx.shadowBlur = 42;
    ctx.strokeStyle = cssCol;
    ctx.lineWidth = 14;
    ctx.strokeText(text, cw / 2, ch / 2);
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, cw / 2, ch / 2);
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.z = 0.16;
  return { mesh, mat };
}

// Outer giant neon marquee border
const outerFrame = makeNeonTube(roundedRectCurve(12.2, 5.8, 0.55, 0.08), 0x22d3ee, 0.065);
scene.add(outerFrame);

// Three subword token boxes: "UN" | "BELIEV" | "ABLE"
const tokenSpecs = [
  { word: 'UN', id: '#1942', x: -3.55, w: 2.3, col: 0x22d3ee, on: 0.7, idOn: 7.4 },
  { word: 'BELIEV', id: '#8820', x: 0.0, w: 3.7, col: 0xf43f5e, on: 1.0, idOn: 7.9 },
  { word: 'ABLE', id: '#0417', x: 3.55, w: 2.6, col: 0xfbbf24, on: 1.3, idOn: 8.4 },
];

const tokenGroups = tokenSpecs.map((sp, idx) => {
  const g = new THREE.Group();
  g.position.set(sp.x, 0.85, 0);

  const frame = makeNeonTube(roundedRectCurve(sp.w, 1.75, 0.25, 0.12), sp.col, 0.07);
  g.add(frame);

  const wordPlate = makeNeonTextPlate(sp.word, sp.col, sp.w * 0.92, 1.1);
  g.add(wordPlate.mesh);

  // Jumper wire down to ID badge
  const wireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.92, 0.12),
    new THREE.Vector3(0, -1.55, 0.18),
    new THREE.Vector3(0, -2.0, 0.12),
  ]);
  const wire = makeNeonTube(wireCurve, 0xa855f7, 0.045);
  g.add(wire);

  // Lower ID pill frame + text
  const idGroup = new THREE.Group();
  idGroup.position.set(0, -2.55, 0);
  const idFrame = makeNeonTube(roundedRectCurve(sp.w * 0.82, 1.05, 0.22, 0.12), 0xa855f7, 0.055);
  const idPlate = makeNeonTextPlate(sp.id, 0xe879f9, sp.w * 0.78, 0.82);
  idGroup.add(idFrame, idPlate.mesh);
  g.add(idGroup);

  const light = new THREE.PointLight(sp.col, 0, 9.5);
  light.position.set(0, 0.1, 1.35);
  g.add(light);

  const idLight = new THREE.PointLight(0xc084fc, 0, 7);
  idLight.position.set(0, -2.55, 1.2);
  g.add(idLight);

  scene.add(g);
  return { sp, idx, g, frame, wordPlate, wire, idFrame, idPlate, light, idLight };
});

// Two bright pink vertical neon "slice" bars between the chunks
const sliceBars = [-1.88, 1.92].map((x) => {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 2.3, 0.24),
    new THREE.Vector3(x, -0.55, 0.24),
  ]);
  const tube = makeNeonTube(c, 0xec4899, 0.055);
  scene.add(tube);
  return tube;
});

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 0.2, 12.8], target: [0, 0.1, 0], fov: 37 },
  { t: 3.6, pos: [-2.6, 0.7, 9.2], target: [-0.8, 0.65, 0], fov: 35 },
  { t: 7.4, pos: [2.2, -0.5, 9.4], target: [0.3, -0.55, 0], fov: 35 },
  { t: 11.0, pos: [0.0, 0.1, 12.2], target: [0, -0.1, 0], fov: 38 },
  { t: 15.0, pos: [1.1, 0.35, 13.4], target: [0, -0.05, 0], fov: 38 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Outer frame ignites at t=0.4
  const frameP = neonFlicker(t, 0.35, 11);
  outerFrame.userData.setPower(frameP * (0.65 + 0.35 * smoothstep(10.5, 11.4, t)));

  // Split expansion happens smoothly during Beat 2 (t = 3.8..5.0)
  const splitU = smootherstep(3.8, 5.1, t);

  tokenGroups.forEach((tg) => {
    const pWord = neonFlicker(t, tg.sp.on, 21 + tg.idx * 7);
    tg.frame.userData.setPower(pWord);
    tg.wordPlate.mat.opacity = pWord;
    tg.light.intensity = pWord * 7.5;

    // Pull tokens slightly apart when sliced
    const compactX = tg.sp.x * 0.76;
    tg.g.position.x = lerp(compactX, tg.sp.x, splitU);

    // ID badges ignite during Beat 3
    const pId = neonFlicker(t, tg.sp.idOn, 51 + tg.idx * 9);
    tg.wire.userData.setPower(pId);
    tg.idFrame.userData.setPower(pId);
    tg.idPlate.mat.opacity = pId;
    tg.idLight.intensity = pId * 5.2;
  });

  // Pink slice bars flash on during Beat 2 and pulse softly
  const sliceP = smoothstep(3.8, 4.2, t) * (1 - 0.65 * smoothstep(6.6, 7.3, t));
  sliceBars.forEach((sb, i) => {
    sb.userData.setPower(sliceP * neonFlicker(t, 3.8 + i * 0.12, 90 + i));
  });
});
