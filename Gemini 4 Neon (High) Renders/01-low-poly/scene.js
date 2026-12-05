// 01 · Low-Poly Miniature (HIGH) — "How a Neural Network Learns" (Golden-Hour Gradient Descent Archipelago)
import {
  THREE,
  createStage,
  makeRng,
  makeCalloutSprite,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.2, title: 'The Loss Landscape', sub: 'Every summit is high error — every valley is a sharper model' },
  { t: 3.9, dur: 3.2, title: 'Follow the Gradient', sub: 'Each training step rolls downhill along the steepest slope' },
  { t: 7.4, dur: 3.3, title: 'Escape Local Traps', sub: 'Momentum carries weights past shallow basins toward the true valley' },
  { t: 11.0, dur: 3.6, title: 'Global Minimum Reached', sub: 'Lowest loss — the neural network has converged on the pattern' },
];

const stage = createStage({
  bg: 0xcbe5ff,
  fov: 35,
  exposure: 1.06,
  fog: { color: 0xdbeafe, density: 0.011 },
  env: true,
  envOptions: { warm: 0xffe8c2, cool: 0x93c5fd, floor: 0x3b6e8c, intensity: 0.72 },
  bloom: { strength: 0.2, radius: 0.3, threshold: 1.85 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Golden-hour directional sun + crisp sky fill + turquoise bounce
scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x38bdf8, 0.95));
const sun = new THREE.DirectionalLight(0xffe9c4, 2.6);
sun.position.set(16, 20, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15;
sun.shadow.camera.right = 15;
sun.shadow.camera.top = 15;
sun.shadow.camera.bottom = -15;
sun.shadow.bias = -0.0005;
scene.add(sun);

const rim = new THREE.DirectionalLight(0x7dd3fc, 1.0);
rim.position.set(-16, 10, -14);
scene.add(rim);

// Analytic alpine loss-landscape heightfield
function lossHeight(x, z) {
  const r2 = x * x + z * z;
  const mask = Math.max(0, 1 - r2 / 74);
  if (mask <= 0) return -2.0;
  const peakA = 5.4 * Math.exp(-((x + 3.8) ** 2 + (z + 2.8) ** 2) / 9.2);
  const peakB = 4.5 * Math.exp(-((x - 4.0) ** 2 + (z + 2.4) ** 2) / 8.5);
  const ridge = 2.4 * Math.exp(-((x + 0.4) ** 2 + (z - 3.3) ** 2) / 7.5);
  const localDip = -1.65 * Math.exp(-((x + 1.2) ** 2 + (z + 0.4) ** 2) / 2.3);
  const globalDip = -2.65 * Math.exp(-((x - 1.85) ** 2 + (z - 1.1) ** 2) / 4.0);
  return 1.55 * Math.pow(mask, 0.62) + (peakA + peakB + ridge + localDip + globalDip) * Math.pow(mask, 0.45);
}

const rng = makeRng(1001);
const islandGroup = new THREE.Group();
scene.add(islandGroup);

// High-density faceted island terrain with rich terraced alpine palette
const N = 46;
const planeGeo = new THREE.PlaneGeometry(17.5, 17.5, N, N);
planeGeo.rotateX(-Math.PI / 2);
const posAttr = planeGeo.attributes.position;
for (let i = 0; i < posAttr.count; i++) {
  let x = posAttr.getX(i) + (rng() - 0.5) * 0.16;
  let z = posAttr.getZ(i) + (rng() - 0.5) * 0.16;
  const r = Math.hypot(x, z);
  const cliff = r > 7.6 ? -2.8 * smoothstep(7.6, 8.9, r) : 0;
  posAttr.setXYZ(i, x, lossHeight(x, z) + cliff, z);
}
const nonIdx = planeGeo.toNonIndexed();
nonIdx.computeVertexNormals();
const nPos = nonIdx.attributes.position;
const nNorm = nonIdx.attributes.normal;
const colors = new Float32Array(nPos.count * 3);

const cSnow = new THREE.Color(0xf8fafc);
const cSlate = new THREE.Color(0x94a3b8);
const cCliff = new THREE.Color(0xb45309);
const cMeadow = new THREE.Color(0x4ade80);
const cForest = new THREE.Color(0x16a34a);
const cSand = new THREE.Color(0xfde68a);
const cGold = new THREE.Color(0xf59e0b);
const cTrap = new THREE.Color(0xfb7185);

for (let i = 0; i < nPos.count; i += 3) {
  const cx = (nPos.getX(i) + nPos.getX(i + 1) + nPos.getX(i + 2)) / 3;
  const cy = (nPos.getY(i) + nPos.getY(i + 1) + nPos.getY(i + 2)) / 3;
  const cz = (nPos.getZ(i) + nPos.getZ(i + 1) + nPos.getZ(i + 2)) / 3;
  const slope = 1 - Math.abs(nNorm.getY(i));
  const dGlobal = Math.hypot(cx - 1.85, cz - 1.1);
  const dLocal = Math.hypot(cx + 1.2, cz + 0.4);

  let col = cMeadow.clone();
  if (cy > 4.4) col.copy(cSnow);
  else if (cy > 3.1) col.copy(cSlate).lerp(cSnow, smoothstep(3.1, 4.4, cy) * 0.6);
  else if (slope > 0.34 && cy > 0.4) col.copy(cCliff).lerp(cSlate, 0.35);
  else if (dGlobal < 1.85 && cy < 0.6) col.copy(cGold).lerp(cSand, 0.3);
  else if (dLocal < 1.15 && cy < 1.4) col.copy(cTrap).lerp(cSand, 0.45);
  else if (cy > 1.2) col.copy(cMeadow).lerp(cForest, rng() * 0.55);
  else if (cy > -0.1) col.copy(cSand);
  else col.copy(cCliff);

  col.offsetHSL(0, 0, (rng() - 0.5) * 0.04);
  for (let k = 0; k < 3; k++) {
    colors[(i + k) * 3] = col.r;
    colors[(i + k) * 3 + 1] = col.g;
    colors[(i + k) * 3 + 2] = col.b;
  }
}
nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const terrain = new THREE.Mesh(
  nonIdx,
  new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.04 })
);
terrain.castShadow = true;
terrain.receiveShadow = true;
islandGroup.add(terrain);

// Sculpted floating rock underside + hanging crystal shards
const underGeo = new THREE.ConeGeometry(8.4, 5.2, 16, 4);
underGeo.rotateX(Math.PI);
const uPos = underGeo.attributes.position;
for (let i = 0; i < uPos.count; i++) {
  if (uPos.getY(i) < 2.2) {
    uPos.setX(i, uPos.getX(i) + (rng() - 0.5) * 0.65);
    uPos.setZ(i, uPos.getZ(i) + (rng() - 0.5) * 0.65);
  }
}
const underMesh = new THREE.Mesh(
  underGeo,
  new THREE.MeshStandardMaterial({ color: 0x57534e, flatShading: true, roughness: 0.88 })
);
underMesh.position.y = -2.8;
islandGroup.add(underMesh);

// Crystalline animated faceted ocean + shoreline foam ring
const seaGeo = new THREE.PlaneGeometry(76, 76, 48, 48);
seaGeo.rotateX(-Math.PI / 2);
const seaBaseY = new Float32Array(seaGeo.attributes.position.count);
for (let i = 0; i < seaBaseY.length; i++) seaBaseY[i] = (rng() - 0.5) * 0.18;
const seaMat = new THREE.MeshStandardMaterial({
  color: 0x0ea5e9,
  flatShading: true,
  roughness: 0.16,
  metalness: 0.22,
  transparent: true,
  opacity: 0.9,
});
const seaMesh = new THREE.Mesh(seaGeo, seaMat);
seaMesh.position.y = -0.52;
seaMesh.receiveShadow = true;
scene.add(seaMesh);

// Cascading low-poly waterfall pouring off the south-east cliff into the sea!
const waterfallDrops = [];
const dropGeo = new THREE.IcosahedronGeometry(0.16, 0);
const dropMat = new THREE.MeshStandardMaterial({
  color: 0xbae6fd,
  emissive: 0x38bdf8,
  emissiveIntensity: 0.45,
  flatShading: true,
  roughness: 0.2,
});
for (let i = 0; i < 26; i++) {
  const d = new THREE.Mesh(dropGeo, dropMat);
  d.userData = { phase: i / 26, xOff: (rng() - 0.5) * 0.55 };
  islandGroup.add(d);
  waterfallDrops.push(d);
}

// Low-poly pine forest + faceted boulders + charming alpine cottages + spinning windmill!
const treeGroup = new THREE.Group();
islandGroup.add(treeGroup);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, flatShading: true, roughness: 0.9 });
const leafMats = [0x15803d, 0x16a34a, 0x0f766e, 0x22c55e].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.76 })
);
const rockMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, flatShading: true, roughness: 0.85 });

for (let i = 0; i < 52; i++) {
  const a = rng() * Math.PI * 2;
  const dist = 2.4 + rng() * 4.8;
  const x = Math.cos(a) * dist;
  const z = Math.sin(a) * dist;
  const y = lossHeight(x, z);
  if (y < 0.7 || y > 3.2) continue;
  if (Math.hypot(x - 1.85, z - 1.1) < 2.2 || Math.hypot(x + 1.2, z + 0.4) < 1.4) continue;

  const tree = new THREE.Group();
  const s = 0.5 + rng() * 0.55;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.12 * s, 0.45 * s, 5), trunkMat);
  trunk.position.y = 0.22 * s;
  trunk.castShadow = true;
  tree.add(trunk);
  const lm = leafMats[i % leafMats.length];
  for (let tier = 0; tier < 3; tier++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry((0.5 - tier * 0.12) * s, (0.65 - tier * 0.08) * s, 6), lm);
    cone.position.y = (0.52 + tier * 0.34) * s;
    cone.rotation.y = rng() * Math.PI;
    cone.castShadow = true;
    tree.add(cone);
  }
  tree.position.set(x, y - 0.05, z);
  tree.userData = { delay: rng() * 1.1 };
  treeGroup.add(tree);
}

// Tiny Low-Poly Mountain Village (3 cottages + wooden windmill on the scenic shoulder)
const cottageWallMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, flatShading: true, roughness: 0.8 });
const cottageRoofMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, flatShading: true, roughness: 0.7 });
const glowWinMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.6 });

[[4.3, -0.4], [5.0, 0.55], [3.7, 2.7]].forEach(([cx, cz], idx) => {
  const cy = lossHeight(cx, cz);
  const house = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, 0.55), cottageWallMat);
  body.position.y = 0.25;
  body.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.42, 4), cottageRoofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.7;
  roof.castShadow = true;
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.06), glowWinMat);
  win.position.set(0, 0.26, 0.27);
  house.add(body, roof, win);
  house.position.set(cx, cy - 0.04, cz);
  house.rotation.y = -0.6 + idx * 0.7;
  islandGroup.add(house);
});

// Windmill on upper ridge
const wmGroup = new THREE.Group();
const wmX = -0.5, wmZ = 3.6;
wmGroup.position.set(wmX, lossHeight(wmX, wmZ) - 0.05, wmZ);
const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.35, 6), cottageWallMat);
wmTower.position.y = 0.67;
wmTower.castShadow = true;
const wmCap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.35, 6), cottageRoofMat);
wmCap.position.y = 1.5;
const wmBlades = new THREE.Group();
wmBlades.position.set(0, 1.15, 0.28);
for (let b = 0; b < 4; b++) {
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.03), new THREE.MeshStandardMaterial({ color: 0xfde68a, flatShading: true }));
  sail.position.y = 0.35;
  const arm = new THREE.Group();
  arm.rotation.z = (b * Math.PI) / 2;
  arm.add(sail);
  wmBlades.add(arm);
}
wmGroup.add(wmTower, wmCap, wmBlades);
islandGroup.add(wmGroup);

// Floating low-poly clouds
const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.92 });
for (let c = 0; c < 7; c++) {
  const cg = new THREE.Group();
  for (let p = 0; p < 5; p++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 + (p === 2 ? 0.35 : 0), 0), cloudMat);
    puff.position.set((p - 2) * 0.48, (p % 2) * 0.22, (rng() - 0.5) * 0.35);
    puff.scale.set(1.25, 0.72, 0.95);
    cg.add(puff);
  }
  cg.userData = { angle: (c / 7) * Math.PI * 2 + 0.3, rad: 9.2 + (c % 2) * 2.5, y: 5.5 + (c % 3) * 0.95, speed: 0.04 + (c % 3) * 0.015 };
  scene.add(cg);
  clouds.push(cg);
}

// Gradient descent curve: Peak A -> Local Minimum Trap -> Escape over Saddle -> Golden Global Minimum
const PATH_PTS = [
  new THREE.Vector3(-3.8, 0, -2.8),
  new THREE.Vector3(-2.8, 0, -1.8),
  new THREE.Vector3(-1.75, 0, -0.8),
  new THREE.Vector3(-1.22, 0, -0.4), // Local trap
  new THREE.Vector3(-1.05, 0, -0.25),
  new THREE.Vector3(-0.25, 0, 0.2),
  new THREE.Vector3(0.65, 0, 0.65),
  new THREE.Vector3(1.45, 0, 0.98),
  new THREE.Vector3(1.85, 0, 1.1), // Global minimum
];
PATH_PTS.forEach((p) => { p.y = lossHeight(p.x, p.z) + 0.42; });
const curve = new THREE.CatmullRomCurve3(PATH_PTS, false, 'centripetal', 0.4);

// Hero glowing crystal model-weight orb
const orbMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xff6b1a,
  emissiveIntensity: 2.2,
  flatShading: true,
  roughness: 0.15,
  metalness: 0.2,
});
const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), orbMat);
orb.castShadow = true;
const orbLight = new THREE.PointLight(0xf59e0b, 4.5, 6);
orb.add(orbLight);
islandGroup.add(orb);

// Glowing faceted trail diamonds + full translucent path guide
const guideMesh = new THREE.Mesh(
  new THREE.TubeGeometry(curve, 80, 0.055, 8, false),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.4 })
);
islandGroup.add(guideMesh);

const TRAIL_N = 52;
const trailMeshes = [];
const trailGeo = new THREE.OctahedronGeometry(0.12, 0);
const trailMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xf59e0b,
  emissiveIntensity: 2.1,
  flatShading: true,
});
for (let i = 0; i < TRAIL_N; i++) {
  const m = new THREE.Mesh(trailGeo, trailMat);
  const p = curve.getPoint(i / (TRAIL_N - 1));
  m.position.set(p.x, lossHeight(p.x, p.z) + 0.22, p.z);
  m.scale.setScalar(0.001);
  islandGroup.add(m);
  trailMeshes.push(m);
}

// Crimson Local-Trap indicator ring & Golden Global-Minimum shrine ring + floating 3D callouts
const trapRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.75, 0.06, 8, 24),
  new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.8 })
);
trapRing.rotation.x = Math.PI / 2;
trapRing.position.set(-1.2, lossHeight(-1.2, -0.4) + 0.15, -0.4);
islandGroup.add(trapRing);

const minRingMat = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xf59e0b,
  emissiveIntensity: 2.2,
});
const minRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.09, 10, 32), minRingMat);
minRing.rotation.x = Math.PI / 2;
minRing.position.set(1.85, lossHeight(1.85, 1.1) + 0.14, 1.1);
islandGroup.add(minRing);

const lblTrap = makeCalloutSprite('LOCAL TRAP', 'SHALLOW BASIN', { accent: '#fb7185' });
lblTrap.position.set(-1.2, lossHeight(-1.2, -0.4) + 1.85, -0.4);
lblTrap.scale.set(2.4, 0.72, 1);
islandGroup.add(lblTrap);

const lblGlobal = makeCalloutSprite('GLOBAL MINIMUM', 'LOWEST LOSS', { accent: '#fbbf24' });
lblGlobal.position.set(1.85, lossHeight(1.85, 1.1) + 2.05, 1.1);
lblGlobal.scale.set(2.6, 0.76, 1);
islandGroup.add(lblGlobal);

// Sweeping aerial diorama framing that ALWAYS keeps the iconic island & turquoise ocean visible
const CAM_KEYS = [
  { t: 0.0, pos: [-13.8, 10.6, 14.5], target: [0.0, 1.4, 0.0], fov: 35 },
  { t: 3.6, pos: [-9.8, 8.8, 10.8], target: [-1.4, 2.2, -0.8], fov: 34 },
  { t: 7.4, pos: [-5.6, 7.6, 11.4], target: [-0.2, 1.4, 0.1], fov: 34 },
  { t: 11.2, pos: [6.4, 7.2, 11.8], target: [1.0, 1.0, 0.6], fov: 35 },
  { t: 15.0, pos: [12.4, 9.8, 13.8], target: [0.2, 1.2, 0.2], fov: 36 },
];

function progressAt(t) {
  if (t < 1.1) return 0;
  if (t < 6.4) return lerp(0, 0.41, smootherstep(1.1, 6.4, t));
  if (t < 8.4) return lerp(0.41, 0.49, smootherstep(6.4, 8.4, t));
  if (t < 12.1) return lerp(0.49, 1.0, smootherstep(8.4, 12.1, t));
  return 1.0;
}

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  islandGroup.position.y = Math.sin(t * 0.85) * 0.14;
  wmBlades.rotation.z = -t * 2.2;

  // Faceted ocean shimmer
  const sp = seaGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const z = sp.getZ(i);
    sp.setY(i, seaBaseY[i] + Math.sin(x * 0.4 + t * 1.7) * 0.15 + Math.cos(z * 0.35 - t * 1.3) * 0.12);
  }
  sp.needsUpdate = true;
  seaGeo.computeVertexNormals();

  // Animated waterfall cascade off SE cliff
  waterfallDrops.forEach((d) => {
    const u = (d.userData.phase + t * 0.55) % 1;
    d.position.set(2.8 + d.userData.xOff, lerp(0.95, -0.58, u * u), 6.9 + u * 0.9);
    d.scale.setScalar(0.65 + 0.55 * Math.sin(u * Math.PI));
  });

  treeGroup.children.forEach((tr) => {
    const sc = easeOutBack(clamp((t - tr.userData.delay * 0.5) / 0.65));
    tr.scale.setScalar(Math.max(0.001, sc));
  });

  clouds.forEach((cg) => {
    const a = cg.userData.angle + t * cg.userData.speed;
    cg.position.set(Math.cos(a) * cg.userData.rad, cg.userData.y + Math.sin(t * 0.9 + a) * 0.2, Math.sin(a) * cg.userData.rad);
    cg.rotation.y = -a;
  });

  const u = progressAt(t);
  const p = curve.getPoint(u);
  const bounce = u >= 0.99 ? Math.abs(Math.sin((t - 12.1) * 5.2)) * Math.exp(-(t - 12.1) * 1.7) * 0.5 : 0;
  orb.position.set(p.x, lossHeight(p.x, p.z) + 0.44 + bounce, p.z);
  orb.rotation.set(u * 18, t * 1.2, -u * 14);

  for (let i = 0; i < TRAIL_N; i++) {
    const frac = i / (TRAIL_N - 1);
    const s = smoothstep(frac - 0.02, frac + 0.03, u);
    trailMeshes[i].scale.setScalar(Math.max(0.001, s * (0.9 + 0.2 * Math.sin(t * 4.5 + i))));
  }

  const trapShow = smoothstep(5.6, 6.4, t) * (1 - smoothstep(9.2, 10.0, t));
  lblTrap.material.opacity = trapShow;
  trapRing.scale.setScalar(0.9 + 0.14 * Math.sin(t * 6) * trapShow);

  const arrived = smoothstep(10.8, 12.2, t);
  lblGlobal.material.opacity = arrived;
  minRing.scale.setScalar(0.88 + arrived * 0.32 + Math.sin(t * 4.2) * 0.07 * arrived);
  minRingMat.emissiveIntensity = 0.8 + arrived * 2.2;
});
