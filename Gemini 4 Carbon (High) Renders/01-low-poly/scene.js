// 01 · Low-Poly Miniature — Gemini 4 Carbon (High)
// "How a neural network learns" as gradient descent on a carved stone & folded-paper low-poly island.
import {
  THREE,
  initCarbonStage,
  createPrng,
  makeContactDisc,
  makeTagSprite,
  clamp,
  mix,
  smooth,
  quintic,
  springOut,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.2, title: 'The Error Landscape', sub: 'High peaks mean wrong guesses; deep valleys mean accuracy' },
  { t: 3.9, dur: 3.2, title: 'Stepping Down the Gradient', sub: 'Each training batch nudges the weights down the steepest facet' },
  { t: 7.4, dur: 3.3, title: 'Vaulting a Local Basin', sub: 'Momentum carries the crystal out of a shallow crater trap' },
  { t: 11.0, dur: 3.6, title: 'Settled at Global Minimum', sub: 'Lowest loss reached — the carved shrine tarn lights up' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0xd6e6f5,
  fov: 32,
  exposure: 1.0,
  fog: { color: 0xd6e6f5, density: 0.01 },
  ibl: { top: 0xfff8eb, key: 0xffe4bc, fill: 0x90cdf4, ground: 0x2c5268, gain: 0.72 },
  bloom: { strength: 0.24, radius: 0.3, threshold: 1.75 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x3b82f6, 0.88));
const sun = new THREE.DirectionalLight(0xffe9c7, 2.45);
sun.position.set(15, 22, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.0004;
scene.add(sun);

const coolBack = new THREE.DirectionalLight(0x7dd3fc, 0.95);
coolBack.position.set(-14, 9, -12);
scene.add(coolBack);

const rand = createPrng(10101);
const world = new THREE.Group();
scene.add(world);

// Loss landscape surface h(x, z)
function terrainH(x, z) {
  const r2 = x * x + z * z;
  const edge = clamp(1 - r2 / 68);
  if (edge <= 0) return -2.2;
  const summitNW = 5.6 * Math.exp(-((x + 3.6) ** 2 + (z + 2.6) ** 2) / 8.8);
  const summitNE = 4.3 * Math.exp(-((x - 3.9) ** 2 + (z + 2.5) ** 2) / 7.8);
  const southSpur = 2.5 * Math.exp(-((x + 1.8) ** 2 + (z - 3.2) ** 2) / 6.5);
  const localCrater = -1.55 * Math.exp(-((x + 1.05) ** 2 + (z + 0.35) ** 2) / 2.1);
  const globalTarn = -2.55 * Math.exp(-((x - 1.95) ** 2 + (z - 1.15) ** 2) / 3.9);
  return 1.45 * Math.pow(edge, 0.58) + (summitNW + summitNE + southSpur + localCrater + globalTarn) * Math.pow(edge, 0.45);
}

// Sculpted hexagonal-skirted cut-stone island mesh
const SEG = 44;
const topGeo = new THREE.PlaneGeometry(16.8, 16.8, SEG, SEG);
topGeo.rotateX(-Math.PI / 2);
const tp = topGeo.attributes.position;
for (let i = 0; i < tp.count; i++) {
  let x = tp.getX(i) + (rand() - 0.5) * 0.17;
  let z = tp.getZ(i) + (rand() - 0.5) * 0.17;
  const r = Math.hypot(x, z);
  const drop = r > 7.2 ? -3.0 * smooth(7.2, 8.5, r) : 0;
  tp.setXYZ(i, x, terrainH(x, z) + drop, z);
}
const faceted = topGeo.toNonIndexed();
faceted.computeVertexNormals();
const fp = faceted.attributes.position;
const fn = faceted.attributes.normal;
const fcols = new Float32Array(fp.count * 3);

const cPaperSnow = new THREE.Color(0xf8fafc);
const cLimestone = new THREE.Color(0xcbd5e1);
const cTerracotta = new THREE.Color(0xc2593f);
const cSage = new THREE.Color(0x52b788);
const cPine = new THREE.Color(0x2d6a4f);
const cSandstone = new THREE.Color(0xe9c46a);
const cCrater = new THREE.Color(0xe63946);
const cTarn = new THREE.Color(0x2ec4b6);

for (let i = 0; i < fp.count; i += 3) {
  const cx = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3;
  const cy = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3;
  const cz = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
  const steep = 1 - Math.abs(fn.getY(i));
  const dGlobal = Math.hypot(cx - 1.95, cz - 1.15);
  const dLocal = Math.hypot(cx + 1.05, cz + 0.35);

  let col = cSage.clone();
  if (cy > 4.35) col.copy(cPaperSnow);
  else if (cy > 3.05) col.copy(cLimestone).lerp(cPaperSnow, smooth(3.05, 4.35, cy) * 0.65);
  else if (steep > 0.35 && cy > 0.3) col.copy(cTerracotta).lerp(cLimestone, 0.28);
  else if (dGlobal < 1.9 && cy < 0.55) col.copy(cTarn).lerp(cSandstone, 0.25);
  else if (dLocal < 1.1 && cy < 1.35) col.copy(cCrater).lerp(cSandstone, 0.38);
  else if (cy > 1.1) col.copy(cSage).lerp(cPine, rand() * 0.55);
  else if (cy > -0.15) col.copy(cSandstone);
  else col.copy(cTerracotta);

  col.offsetHSL(0, 0, (rand() - 0.5) * 0.038);
  for (let k = 0; k < 3; k++) {
    fcols[(i + k) * 3] = col.r;
    fcols[(i + k) * 3 + 1] = col.g;
    fcols[(i + k) * 3 + 2] = col.b;
  }
}
faceted.setAttribute('color', new THREE.BufferAttribute(fcols, 3));
const islandMesh = new THREE.Mesh(
  faceted,
  new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0.03 })
);
islandMesh.castShadow = true;
islandMesh.receiveShadow = true;
world.add(islandMesh);

// Carved basalt inverted stalactite keel underneath the floating island
const keelGeo = new THREE.ConeGeometry(8.1, 5.4, 9, 4);
keelGeo.rotateX(Math.PI);
const kp = keelGeo.attributes.position;
for (let i = 0; i < kp.count; i++) {
  if (kp.getY(i) < 2.2) {
    kp.setX(i, kp.getX(i) + (rand() - 0.5) * 0.75);
    kp.setZ(i, kp.getZ(i) + (rand() - 0.5) * 0.75);
  }
}
const keel = new THREE.Mesh(
  keelGeo.toNonIndexed(),
  new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true, roughness: 0.88 })
);
keel.position.y = -2.85;
world.add(keel);

// Faceted folded-paper ocean below
const seaGeo = new THREE.PlaneGeometry(72, 72, 44, 44);
seaGeo.rotateX(-Math.PI / 2);
const seaOffsets = new Float32Array(seaGeo.attributes.position.count);
for (let i = 0; i < seaOffsets.length; i++) seaOffsets[i] = (rand() - 0.5) * 0.16;
const sea = new THREE.Mesh(
  seaGeo,
  new THREE.MeshStandardMaterial({ color: 0x1d7ea8, flatShading: true, roughness: 0.24, metalness: 0.16 })
);
sea.position.y = -0.68;
sea.receiveShadow = true;
scene.add(sea);

// Glowing glacial tarn pool & carved stone Torii arch at the Global Minimum!
const tarnY = terrainH(1.95, 1.15) + 0.14;
const tarnPool = new THREE.Mesh(
  new THREE.CylinderGeometry(1.35, 1.1, 0.12, 9),
  new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 0.55, flatShading: true, roughness: 0.15 })
);
tarnPool.position.set(1.95, tarnY, 1.15);
world.add(tarnPool);

// Carved vermilion stone Torii gate framing the Global Minimum tarn
const torii = new THREE.Group();
torii.position.set(2.55, tarnY, 1.65);
torii.rotation.y = -0.65;
const toriiMat = new THREE.MeshStandardMaterial({ color: 0xd64045, flatShading: true, roughness: 0.68 });
const stoneCapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true, roughness: 0.75 });
[-0.58, 0.58].forEach((px) => {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.45, 6), toriiMat);
  post.position.set(px, 0.72, 0);
  post.castShadow = true;
  torii.add(post);
});
const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.13, 0.18), stoneCapMat);
lintel.position.y = 1.48;
lintel.castShadow = true;
const tieBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 0.12), toriiMat);
tieBar.position.y = 1.16;
torii.add(lintel, tieBar);
world.add(torii);

// Shockwave ripple ring on the tarn when the weight crystal converges
const rippleRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.95, 0.055, 6, 18),
  new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 2.2, flatShading: true })
);
rippleRing.rotation.x = Math.PI / 2;
rippleRing.position.set(1.95, tarnY + 0.08, 1.15);
world.add(rippleRing);

// Origami folded-paper cedar trees & cut-stone monoliths
const forest = new THREE.Group();
world.add(forest);
const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, flatShading: true, roughness: 0.9 });
const cedarPalette = [0x1b4332, 0x2d6a4f, 0x40916c, 0x3a7d44].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.76 })
);

for (let i = 0; i < 48; i++) {
  const ang = rand() * Math.PI * 2;
  const rad = 2.5 + rand() * 4.5;
  const x = Math.cos(ang) * rad;
  const z = Math.sin(ang) * rad;
  const y = terrainH(x, z);
  if (y < 0.65 || y > 3.25) continue;
  if (Math.hypot(x - 1.95, z - 1.15) < 2.2 || Math.hypot(x + 1.05, z + 0.35) < 1.35) continue;

  const tr = new THREE.Group();
  const s = 0.52 + rand() * 0.52;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.11 * s, 0.42 * s, 5), barkMat);
  stem.position.y = 0.21 * s;
  stem.castShadow = true;
  tr.add(stem);
  const cm = cedarPalette[i % cedarPalette.length];
  for (let k = 0; k < 3; k++) {
    const tier = new THREE.Mesh(new THREE.ConeGeometry((0.48 - k * 0.11) * s, (0.66 - k * 0.08) * s, 5), cm);
    tier.position.y = (0.52 + k * 0.35) * s;
    tier.rotation.y = k * 0.5 + rand();
    tier.castShadow = true;
    tr.add(tier);
  }
  tr.position.set(x, y - 0.04, z);
  tr.userData = { appearAt: rand() * 0.8 };
  forest.add(tr);
}

// Origami folded-paper birds / clouds orbiting high above
const clouds = [];
const paperCloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true, roughness: 0.9 });
for (let c = 0; c < 6; c++) {
  const cg = new THREE.Group();
  for (let p = 0; p < 4; p++) {
    const block = new THREE.Mesh(new THREE.OctahedronGeometry(0.52 + (p === 1 ? 0.28 : 0), 0), paperCloudMat);
    block.position.set((p - 1.5) * 0.55, (p % 2) * 0.18, (rand() - 0.5) * 0.25);
    block.scale.set(1.35, 0.65, 0.85);
    cg.add(block);
  }
  cg.userData = { a0: (c / 6) * Math.PI * 2, r: 9.0 + (c % 2) * 2.2, y: 5.4 + (c % 3) * 0.8, w: 0.045 + (c % 2) * 0.015 };
  scene.add(cg);
  clouds.push(cg);
}

// Gradient descent trajectory from NW Summit -> Local Crater -> Saddle -> Global Tarn
const WAYPOINTS = [
  new THREE.Vector3(-3.6, 0, -2.6),
  new THREE.Vector3(-2.65, 0, -1.65),
  new THREE.Vector3(-1.65, 0, -0.75),
  new THREE.Vector3(-1.08, 0, -0.36), // Local crater trap
  new THREE.Vector3(-0.92, 0, -0.22),
  new THREE.Vector3(-0.15, 0, 0.25),  // Saddle escape
  new THREE.Vector3(0.75, 0, 0.72),
  new THREE.Vector3(1.5, 0, 1.02),
  new THREE.Vector3(1.95, 0, 1.15),   // Global minimum tarn
];
WAYPOINTS.forEach((p) => { p.y = terrainH(p.x, p.z) + 0.42; });
const pathCurve = new THREE.CatmullRomCurve3(WAYPOINTS, false, 'centripetal', 0.4);

// Discrete stepped gradient tangent chevrons & plumb pins along the slope!
const STEP_MARKERS = 18;
const stepArrows = [];
const arrowMat = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.4,
  flatShading: true,
});
for (let i = 0; i < STEP_MARKERS; i++) {
  const u = i / (STEP_MARKERS - 1);
  const pt = pathCurve.getPoint(u);
  const tan = pathCurve.getTangent(u);
  const arrow = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), arrowMat);
  cone.rotation.x = Math.PI / 2;
  arrow.add(cone);
  arrow.position.set(pt.x, terrainH(pt.x, pt.z) + 0.22, pt.z);
  arrow.lookAt(pt.x + tan.x, pt.y + tan.y, pt.z + tan.z);
  arrow.scale.setScalar(0.001);
  world.add(arrow);
  stepArrows.push({ arrow, u });
}

// Hero Model-Weight Amber Faceted Dodecahedron Crystal
const crystalMat = new THREE.MeshStandardMaterial({
  color: 0xfffbeb,
  emissive: 0xf59e0b,
  emissiveIntensity: 2.1,
  flatShading: true,
  roughness: 0.18,
  metalness: 0.15,
});
const crystal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), crystalMat);
crystal.castShadow = true;
const crystalShadow = makeContactDisc(0.65, 0.42);
crystal.add(new THREE.PointLight(0xf59e0b, 3.8, 5.5));
world.add(crystal, crystalShadow);

// Crisp 3D architectural tags
const tagSummit = makeTagSprite('HIGH LOSS', 'RANDOM WEIGHTS', { color: '#ef4444', dark: true });
tagSummit.position.set(-3.6, terrainH(-3.6, -2.6) + 1.55, -2.6);
const tagLocal = makeTagSprite('LOCAL MINIMUM', 'SHALLOW CRATER', { color: '#fb7185', dark: true });
tagLocal.position.set(-1.05, terrainH(-1.05, -0.35) + 1.65, -0.35);
const tagGlobal = makeTagSprite('GLOBAL MINIMUM', 'CONVERGED SHRINE', { color: '#2ec4b6', dark: true });
tagGlobal.position.set(1.95, tarnY + 2.15, 1.15);
world.add(tagSummit, tagLocal, tagGlobal);

const SHOTS = [
  { t: 0.0, eye: [-13.2, 10.2, 14.0], look: [0.0, 1.4, 0.0], fov: 33 },
  { t: 3.6, eye: [-9.2, 8.4, 10.8], look: [-1.1, 2.0, -0.6], fov: 32 },
  { t: 7.4, eye: [-4.8, 7.2, 11.4], look: [0.1, 1.3, 0.2], fov: 32 },
  { t: 11.2, eye: [6.8, 6.8, 11.2], look: [1.3, 1.0, 0.7], fov: 32 },
  { t: 15.0, eye: [11.8, 9.4, 13.4], look: [0.3, 1.2, 0.2], fov: 34 },
];

function descentU(t) {
  if (t < 1.1) return 0;
  if (t < 6.3) return mix(0, 0.40, quintic(1.1, 6.3, t));
  if (t < 8.3) return mix(0.40, 0.48, quintic(6.3, 8.3, t));
  if (t < 12.0) return mix(0.48, 1.0, quintic(8.3, 12.0, t));
  return 1.0;
}

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  world.position.y = Math.sin(t * 0.8) * 0.12;

  const sp = seaGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i);
    sp.setY(i, seaOffsets[i] + Math.sin(x * 0.38 + t * 1.6) * 0.13 + Math.cos(z * 0.34 - t * 1.25) * 0.1);
  }
  sp.needsUpdate = true;
  seaGeo.computeVertexNormals();

  forest.children.forEach((tr) => {
    tr.scale.setScalar(Math.max(0.001, springOut(clamp((t - tr.userData.appearAt * 0.5) / 0.65))));
  });

  clouds.forEach((cg) => {
    const a = cg.userData.a0 + t * cg.userData.w;
    cg.position.set(Math.cos(a) * cg.userData.r, cg.userData.y + Math.sin(t + a) * 0.18, Math.sin(a) * cg.userData.r);
    cg.rotation.y = -a;
  });

  const u = descentU(t);
  const p = pathCurve.getPoint(u);
  const hop = u >= 0.99 ? Math.abs(Math.sin((t - 12.0) * 5.0)) * Math.exp(-(t - 12.0) * 1.8) * 0.42 : 0;
  const gY = terrainH(p.x, p.z);
  crystal.position.set(p.x, gY + 0.44 + hop, p.z);
  crystal.rotation.set(u * 20, t * 1.1, -u * 15);
  crystalShadow.position.set(p.x, gY + 0.04, p.z);

  stepArrows.forEach(({ arrow, u: au }) => {
    const vis = smooth(au - 0.03, au + 0.02, u);
    arrow.scale.setScalar(Math.max(0.001, vis));
  });

  tagSummit.material.opacity = smooth(0.3, 0.9, t) * (1 - smooth(3.6, 4.3, t));
  tagLocal.material.opacity = smooth(5.8, 6.5, t) * (1 - smooth(9.1, 9.8, t));
  const done = smooth(11.0, 12.1, t);
  tagGlobal.material.opacity = done;
  rippleRing.scale.setScalar(0.5 + done * 0.85 + Math.sin(t * 4) * 0.06 * done);
  rippleRing.material.opacity = done;
});
