// 01 · Low-Poly Miniature — "How a Neural Network Learns" (Gradient Descent Island)
import {
  THREE,
  createStage,
  makeRng,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'The Loss Landscape', sub: 'Every peak is high error — every valley is a better answer' },
  { t: 3.8, dur: 3.2, title: 'Follow the Slope', sub: 'Gradient descent steps downhill, one update at a time' },
  { t: 7.3, dur: 3.4, title: 'Escape Local Traps', sub: 'Momentum carries the model past shallow basins' },
  { t: 11.0, dur: 3.6, title: 'Global Minimum Found', sub: 'Lowest error — the network has learned the pattern' },
];

const stage = createStage({
  bg: 0xdbeafe,
  fov: 36,
  exposure: 1.08,
  fog: { color: 0xdbeafe, density: 0.016 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Studio daylight + crisp warm sun
scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x94a3b8, 1.15));
const sun = new THREE.DirectionalLight(0xfff6e5, 2.3);
sun.position.set(14, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 55;
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.0005;
scene.add(sun);

const rim = new THREE.DirectionalLight(0x7dd3fc, 0.85);
rim.position.set(-14, 9, -12);
scene.add(rim);

// Analytic loss-landscape height function h(x, z)
function lossHeight(x, z) {
  const r2 = x * x + z * z;
  const islandMask = Math.max(0, 1 - r2 / 64);
  if (islandMask <= 0) return -1.8;
  // Two high peaks + one shallow local valley + one deep global minimum lagoon
  const peakA = 4.6 * Math.exp(-((x + 3.4) ** 2 + (z + 2.5) ** 2) / 9.5);
  const peakB = 3.8 * Math.exp(-((x - 3.6) ** 2 + (z + 2.2) ** 2) / 8.0);
  const ridge = 1.9 * Math.exp(-((x + 0.3) ** 2 + (z - 2.6) ** 2) / 7.0);
  const localDip = -1.4 * Math.exp(-((x + 1.1) ** 2 + (z + 0.4) ** 2) / 2.2);
  const globalDip = -2.35 * Math.exp(-((x - 1.55) ** 2 + (z - 0.95) ** 2) / 3.8);
  const base = 1.45 * Math.pow(islandMask, 0.65);
  return base + (peakA + peakB + ridge + localDip + globalDip) * Math.pow(islandMask, 0.45);
}

// Build faceted low-poly island mesh with per-vertex biome colors
const rng = makeRng(101);
const islandGroup = new THREE.Group();
scene.add(islandGroup);

const terrainGeo = new THREE.CylinderGeometry(8.2, 5.2, 2.2, 42, 16, false);
// Replace top cap with rich faceted grid island
const gridSize = 38;
const planeGeo = new THREE.PlaneGeometry(16, 16, gridSize, gridSize);
planeGeo.rotateX(-Math.PI / 2);
const posAttr = planeGeo.attributes.position;
for (let i = 0; i < posAttr.count; i++) {
  let x = posAttr.getX(i);
  let z = posAttr.getZ(i);
  // Subtle seeded jitter for authentic hand-crafted low-poly triangles
  x += (rng() - 0.5) * 0.18;
  z += (rng() - 0.5) * 0.18;
  const r = Math.hypot(x, z);
  const edgeDrop = r > 7.4 ? -2.2 * smoothstep(7.4, 8.6, r) : 0;
  const y = lossHeight(x, z) + edgeDrop;
  posAttr.setXYZ(i, x, y, z);
}
const nonIdx = planeGeo.toNonIndexed();
nonIdx.computeVertexNormals();
const nPos = nonIdx.attributes.position;
const colors = new Float32Array(nPos.count * 3);
const cSnow = new THREE.Color(0xf8fafc);
const cRock = new THREE.Color(0x94a3b8);
const cGrass = new THREE.Color(0x4ade80);
const cMeadow = new THREE.Color(0x22c55e);
const cSand = new THREE.Color(0xfde68a);
const cGold = new THREE.Color(0xf59e0b);
const cClay = new THREE.Color(0xd97706);

for (let i = 0; i < nPos.count; i += 3) {
  const cy = (nPos.getY(i) + nPos.getY(i + 1) + nPos.getY(i + 2)) / 3;
  const cx = (nPos.getX(i) + nPos.getX(i + 1) + nPos.getX(i + 2)) / 3;
  const cz = (nPos.getZ(i) + nPos.getZ(i + 1) + nPos.getZ(i + 2)) / 3;
  const dGlobal = Math.hypot(cx - 1.55, cz - 0.95);
  let col = cMeadow.clone();
  if (cy > 3.9) col.copy(cSnow);
  else if (cy > 2.6) col.copy(cRock).lerp(cSnow, smoothstep(2.6, 3.9, cy) * 0.45);
  else if (cy > 1.0) col.copy(cGrass).lerp(cMeadow, rng() * 0.5);
  else if (dGlobal < 1.9 && cy < 0.4) col.copy(cGold).lerp(cSand, 0.35);
  else if (cy < -0.1) col.copy(cClay);
  else col.copy(cSand);
  // Subtle per-face tint variation
  col.offsetHSL(0, 0, (rng() - 0.5) * 0.045);
  for (let k = 0; k < 3; k++) {
    colors[(i + k) * 3] = col.r;
    colors[(i + k) * 3 + 1] = col.g;
    colors[(i + k) * 3 + 2] = col.b;
  }
}
nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const terrainMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.78,
  metalness: 0.04,
});
const terrainMesh = new THREE.Mesh(nonIdx, terrainMat);
terrainMesh.castShadow = true;
terrainMesh.receiveShadow = true;
islandGroup.add(terrainMesh);

// Underside sculpted floating rock base
const underGeo = new THREE.ConeGeometry(7.9, 4.4, 14, 3);
underGeo.rotateX(Math.PI);
const uPos = underGeo.attributes.position;
for (let i = 0; i < uPos.count; i++) {
  if (uPos.getY(i) < 1.9) {
    uPos.setX(i, uPos.getX(i) + (rng() - 0.5) * 0.5);
    uPos.setZ(i, uPos.getZ(i) + (rng() - 0.5) * 0.5);
  }
}
const underMesh = new THREE.Mesh(
  underGeo,
  new THREE.MeshStandardMaterial({ color: 0x78716c, flatShading: true, roughness: 0.9 })
);
underMesh.position.y = -2.4;
underMesh.castShadow = true;
islandGroup.add(underMesh);

// Stylized low-poly sea plane around the floating island
const seaGeo = new THREE.PlaneGeometry(58, 58, 36, 36);
seaGeo.rotateX(-Math.PI / 2);
const seaBaseY = new Float32Array(seaGeo.attributes.position.count);
for (let i = 0; i < seaBaseY.length; i++) seaBaseY[i] = (rng() - 0.5) * 0.16;
const seaMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  flatShading: true,
  roughness: 0.32,
  metalness: 0.12,
  transparent: true,
  opacity: 0.88,
});
const seaMesh = new THREE.Mesh(seaGeo, seaMat);
seaMesh.position.y = -0.55;
seaMesh.receiveShadow = true;
scene.add(seaMesh);

// Low-poly pine trees & boulders scattered on upper slopes
const treeGroup = new THREE.Group();
islandGroup.add(treeGroup);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, flatShading: true, roughness: 0.9 });
const leafMats = [
  new THREE.MeshStandardMaterial({ color: 0x15803d, flatShading: true, roughness: 0.78 }),
  new THREE.MeshStandardMaterial({ color: 0x16a34a, flatShading: true, roughness: 0.78 }),
  new THREE.MeshStandardMaterial({ color: 0x0f766e, flatShading: true, roughness: 0.78 }),
];

for (let i = 0; i < 34; i++) {
  const angle = rng() * Math.PI * 2;
  const dist = 2.6 + rng() * 4.2;
  const x = Math.cos(angle) * dist;
  const z = Math.sin(angle) * dist;
  const y = lossHeight(x, z);
  if (y < 0.75 || y > 3.1) continue;
  // Keep clear of descent path
  if (Math.hypot(x - 1.55, z - 0.95) < 2.2) continue;

  const tree = new THREE.Group();
  const s = 0.55 + rng() * 0.55;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 0.45 * s, 5), trunkMat);
  trunk.position.y = 0.22 * s;
  trunk.castShadow = true;
  tree.add(trunk);

  const lMat = leafMats[i % leafMats.length];
  for (let tier = 0; tier < 3; tier++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry((0.52 - tier * 0.13) * s, (0.68 - tier * 0.08) * s, 6),
      lMat
    );
    cone.position.y = (0.55 + tier * 0.36) * s;
    cone.rotation.y = rng() * Math.PI;
    cone.castShadow = true;
    tree.add(cone);
  }
  tree.position.set(x, y - 0.06, z);
  tree.userData = { baseScale: 1, delay: rng() * 1.4 };
  treeGroup.add(tree);
}

// Floating low-poly clouds
const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.92 });
for (let c = 0; c < 6; c++) {
  const cg = new THREE.Group();
  for (let p = 0; p < 4; p++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 + (p === 1 ? 0.3 : 0), 0), cloudMat);
    puff.position.set((p - 1.5) * 0.55, (p % 2) * 0.22, (rng() - 0.5) * 0.35);
    puff.scale.set(1.2, 0.72, 0.95);
    cg.add(puff);
  }
  const a = (c / 6) * Math.PI * 2 + 0.4;
  cg.userData = { angle: a, rad: 8.5 + (c % 2) * 2.4, y: 4.8 + (c % 3) * 0.9, speed: 0.04 + (c % 3) * 0.015 };
  scene.add(cg);
  clouds.push(cg);
}

// Gradient descent waypoints (starts on Peak A -> pauses near local dip -> rolls over saddle -> spirals into Global Minimum)
const PATH_PTS = [
  new THREE.Vector3(-3.55, 0, -2.65),
  new THREE.Vector3(-2.65, 0, -1.75),
  new THREE.Vector3(-1.55, 0, -0.75),
  new THREE.Vector3(-1.12, 0, -0.35), // local minimum trap
  new THREE.Vector3(-0.98, 0, -0.22), // slight pause / wobble
  new THREE.Vector3(-0.35, 0, 0.18),  // escapes over lip
  new THREE.Vector3(0.45, 0, 0.55),
  new THREE.Vector3(1.25, 0, 0.85),
  new THREE.Vector3(1.55, 0, 0.95),   // global minimum
];
PATH_PTS.forEach((p) => { p.y = lossHeight(p.x, p.z) + 0.38; });
const curve = new THREE.CatmullRomCurve3(PATH_PTS, false, 'centripetal', 0.4);

// Hero model-weight orb (faceted glowing coral-gold icosahedron)
const orbMat = new THREE.MeshStandardMaterial({
  color: 0xff5a1f,
  emissive: 0xf59e0b,
  emissiveIntensity: 0.65,
  flatShading: true,
  roughness: 0.28,
  metalness: 0.15,
});
const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), orbMat);
orb.castShadow = true;
islandGroup.add(orb);

// Glowing trail markers along the descent path
const TRAIL_N = 44;
const trailMeshes = [];
const trailGeo = new THREE.OctahedronGeometry(0.11, 0);
const trailMat = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xf59e0b,
  emissiveIntensity: 0.9,
  flatShading: true,
});
for (let i = 0; i < TRAIL_N; i++) {
  const m = new THREE.Mesh(trailGeo, trailMat);
  const p = curve.getPoint(i / (TRAIL_N - 1));
  m.position.set(p.x, lossHeight(p.x, p.z) + 0.18, p.z);
  m.scale.setScalar(0.001);
  islandGroup.add(m);
  trailMeshes.push(m);
}

// Golden beacon ring at Global Minimum
const minRingMat = new THREE.MeshStandardMaterial({
  color: 0xfbbf24,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.1,
  roughness: 0.25,
  metalness: 0.3,
});
const minRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.08, 8, 24), minRingMat);
minRing.rotation.x = Math.PI / 2;
minRing.position.set(1.55, lossHeight(1.55, 0.95) + 0.12, 0.95);
islandGroup.add(minRing);

const minLight = new THREE.PointLight(0xfbbf24, 0, 8);
minLight.position.set(1.55, lossHeight(1.55, 0.95) + 1.1, 0.95);
islandGroup.add(minLight);

// Camera choreography: establishing wide -> follow descent -> close on local trap -> dramatic reveal of global minimum
const CAM_KEYS = [
  { t: 0.0, pos: [-11.5, 9.8, 12.2], target: [0.0, 1.3, 0.0], fov: 36 },
  { t: 3.4, pos: [-7.8, 8.2, 7.6], target: [-2.4, 2.8, -1.5], fov: 34 },
  { t: 7.0, pos: [-3.2, 5.2, 6.2], target: [-1.0, 1.5, -0.3], fov: 32 },
  { t: 10.6, pos: [4.8, 5.8, 7.4], target: [1.3, 0.6, 0.8], fov: 34 },
  { t: 15.0, pos: [9.8, 8.6, 11.4], target: [0.4, 1.1, 0.2], fov: 38 },
];

function progressAt(t) {
  if (t < 1.2) return 0;
  if (t < 6.4) return lerp(0, 0.42, smootherstep(1.2, 6.4, t));
  if (t < 8.4) return lerp(0.42, 0.48, smootherstep(6.4, 8.4, t)); // hesitation in local dip
  if (t < 12.2) return lerp(0.48, 1.0, smootherstep(8.4, 12.2, t));
  return 1.0;
}

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Subtle island float
  islandGroup.position.y = Math.sin(t * 0.85) * 0.12;

  // Animate faceted sea ripples deterministically
  const sp = seaGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const z = sp.getZ(i);
    sp.setY(i, seaBaseY[i] + Math.sin(x * 0.45 + t * 1.6) * 0.14 + Math.cos(z * 0.4 - t * 1.2) * 0.11);
  }
  sp.needsUpdate = true;
  seaGeo.computeVertexNormals();

  // Pop-in trees at opening
  treeGroup.children.forEach((tr) => {
    const sc = easeOutBack(clamp((t - tr.userData.delay * 0.5) / 0.7));
    tr.scale.setScalar(Math.max(0.001, sc));
  });

  // Drift clouds
  clouds.forEach((cg) => {
    const a = cg.userData.angle + t * cg.userData.speed;
    cg.position.set(Math.cos(a) * cg.userData.rad, cg.userData.y + Math.sin(t * 0.9 + a) * 0.18, Math.sin(a) * cg.userData.rad);
    cg.rotation.y = -a;
  });

  // Orb along gradient descent curve
  const u = progressAt(t);
  const p = curve.getPoint(u);
  const bounce = u >= 0.99 ? Math.abs(Math.sin((t - 12.2) * 5.2)) * Math.exp(-(t - 12.2) * 1.8) * 0.45 : 0;
  orb.position.set(p.x, lossHeight(p.x, p.z) + 0.42 + bounce, p.z);
  orb.rotation.x = u * 18;
  orb.rotation.z = -u * 14;

  // Reveal trail markers behind the orb
  for (let i = 0; i < TRAIL_N; i++) {
    const frac = i / (TRAIL_N - 1);
    const s = smoothstep(frac - 0.02, frac + 0.03, u);
    trailMeshes[i].scale.setScalar(Math.max(0.001, s * (0.85 + 0.2 * Math.sin(t * 4 + i))));
  }

  // Global minimum ring glow when reached
  const arrived = smoothstep(11.6, 12.6, t);
  minRing.scale.setScalar(0.85 + arrived * 0.35 + Math.sin(t * 4) * 0.06 * arrived);
  minRingMat.emissiveIntensity = 0.4 + arrived * 1.6;
  minLight.intensity = arrived * 5.5;
});
