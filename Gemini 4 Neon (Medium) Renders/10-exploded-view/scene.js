// 10 · Exploded View — "Inside a Robot Vacuum" (Premium Product Teardown)
import {
  THREE,
  createStage,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 2.9, title: 'Precision Hardware', sub: 'Beneath a single sleek disc sits an autonomous robot' },
  { t: 3.6, dur: 3.5, title: 'Layered Teardown', sub: 'LiDAR optics, AI compute, cyclone suction, and drive train' },
  { t: 7.4, dur: 3.4, title: 'Sensors Meet Compute', sub: '360° laser mapping feeds the onboard neural board in real time' },
  { t: 11.1, dur: 3.5, title: 'Engineered as One', sub: 'Six precision assemblies lock back into one seamless form' },
];

const stage = createStage({
  bg: 0x0b0e14,
  fov: 34,
  exposure: 1.15,
  fog: { color: 0x0b0e14, density: 0.015 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Luxury hardware commercial 3-point + rim lighting
scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.85));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(9, 14, 10);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
scene.add(key);

const cyanRim = new THREE.DirectionalLight(0x38bdf8, 1.8);
cyanRim.position.set(-10, 6, -8);
scene.add(cyanRim);

const warmRim = new THREE.DirectionalLight(0xfbbf24, 0.9);
warmRim.position.set(8, 3, -10);
scene.add(warmRim);

// Reflective dark studio plinth
const studioFloor = new THREE.Mesh(
  new THREE.CylinderGeometry(7.5, 7.5, 0.15, 64),
  new THREE.MeshStandardMaterial({ color: 0x111622, roughness: 0.28, metalness: 0.65 })
);
studioFloor.position.y = -0.5;
studioFloor.receiveShadow = true;
scene.add(studioFloor);

const vacRoot = new THREE.Group();
vacRoot.position.y = 0.25;
scene.add(vacRoot);

// Materials
const matteBlack = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.35, metalness: 0.55 });
const brushedAlu = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
const pcbGreen = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.42, metalness: 0.35 });
const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 });
const cyanGlow = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0x38bdf8,
  emissiveIntensity: 2.4,
  roughness: 0.1,
});
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  roughness: 0.12,
  metalness: 0.2,
  transparent: true,
  opacity: 0.42,
});

// Vertical glowing cyan alignment axis guides (appear while exploded)
const guideMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 });
const guides = [
  [0, 0],
  [2.15, 0],
  [-2.15, 0],
].map(([gx, gz]) => {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 7.2, 8), guideMat);
  rod.position.set(gx, 3.2, gz);
  vacRoot.add(rod);
  return rod;
});

// LAYER 1 (Top): LiDAR Turret + Matte Graphite Top Shell
const layerTop = new THREE.Group();
const topShell = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.65, 0.38, 48), matteBlack);
topShell.castShadow = true;
layerTop.add(topShell);

const topRing = new THREE.Mesh(new THREE.TorusGeometry(2.56, 0.045, 12, 64), brushedAlu);
topRing.rotation.x = Math.PI / 2;
topRing.position.y = 0.18;
layerTop.add(topRing);

const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.46, 32), matteBlack);
turret.position.set(0, 0.4, -0.45);
layerTop.add(turret);

const lidarRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.055, 12, 32), cyanGlow);
lidarRing.rotation.x = Math.PI / 2;
lidarRing.position.set(0, 0.42, -0.45);
layerTop.add(lidarRing);
vacRoot.add(layerTop);

// LAYER 2: AI Compute PCB Motherboard
const layerPcb = new THREE.Group();
const pcbBoard = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.12, 36), pcbGreen);
layerPcb.add(pcbBoard);

const cpuDie = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.95), brushedAlu);
cpuDie.position.y = 0.12;
layerPcb.add(cpuDie);

const cpuGlow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.21, 0.55), cyanGlow);
cpuGlow.position.y = 0.12;
layerPcb.add(cpuGlow);

// Gold capacitors & traces around PCB
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const chip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.18), i % 2 ? copperMat : matteBlack);
  chip.position.set(Math.cos(a) * 1.45, 0.11, Math.sin(a) * 1.45);
  chip.rotation.y = -a;
  layerPcb.add(chip);
}
vacRoot.add(layerPcb);

// LAYER 3: Cyclone Dustbin & HEPA Filter + Lithium Battery Pack
const layerMid = new THREE.Group();
const dustbin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 1.35), glassMat);
dustbin.position.set(0, 0, -0.65);
layerMid.add(dustbin);

// White pleated HEPA filter fins inside dustbin
for (let f = -4; f <= 4; f++) {
  const fin = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.4, 1.15),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
  );
  fin.position.set(f * 0.22, 0, -0.65);
  layerMid.add(fin);
}

// Lithium battery cells in front half
const battMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.4 });
for (let c = -2; c <= 2; c++) {
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.15, 16), battMat);
  cell.rotation.z = Math.PI / 2;
  cell.position.set(0, 0, 0.45 + c * 0.22);
  layerMid.add(cell);
}
vacRoot.add(layerMid);

// LAYER 4: Turbine Suction Motor + Dual Drive Wheels + Helical Brush
const layerDrive = new THREE.Group();
const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.42, 24), copperMat);
turbine.position.set(0, 0, -0.35);
layerDrive.add(turbine);

const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 24);
wheelGeo.rotateZ(Math.PI / 2);
[-1.95, 1.95].forEach((wx) => {
  const w = new THREE.Mesh(wheelGeo, matteBlack);
  w.position.set(wx, -0.05, 0.15);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.31, 16), brushedAlu);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(wx, -0.05, 0.15);
  layerDrive.add(w, hub);
});

const brush = new THREE.Mesh(
  new THREE.CylinderGeometry(0.22, 0.22, 2.35, 18),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 })
);
brush.rotation.z = Math.PI / 2;
brush.position.set(0, -0.1, 0.85);
layerDrive.add(brush);
vacRoot.add(layerDrive);

// LAYER 5 (Bottom): Lower Chassis Plate + Spinning Side Sweeper
const layerBase = new THREE.Group();
const chassis = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.45, 0.22, 48), matteBlack);
chassis.castShadow = true;
layerBase.add(chassis);

const sweeper = new THREE.Group();
sweeper.position.set(1.65, -0.16, 1.35);
for (let a = 0; a < 3; a++) {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.06), cyanGlow);
  arm.rotation.y = (a / 3) * Math.PI * 2;
  sweeper.add(arm);
}
layerBase.add(sweeper);
vacRoot.add(layerBase);

const LAYERS = [
  { group: layerBase, y0: 0.12, yExp: 0.12 },
  { group: layerDrive, y0: 0.34, yExp: 1.45 },
  { group: layerMid, y0: 0.50, yExp: 2.85 },
  { group: layerPcb, y0: 0.64, yExp: 4.15 },
  { group: layerTop, y0: 0.80, yExp: 5.55 },
];

const CAM_KEYS = [
  { t: 0.0, pos: [6.4, 3.8, 7.6], target: [0, 0.8, 0], fov: 35 },
  { t: 3.4, pos: [7.6, 5.2, 9.8], target: [0, 2.6, 0], fov: 35 },
  { t: 7.4, pos: [-6.4, 5.6, 8.2], target: [0, 3.8, 0], fov: 34 },
  { t: 11.0, pos: [6.8, 4.8, 9.6], target: [0, 2.4, 0], fov: 35 },
  { t: 15.0, pos: [5.8, 3.6, 7.8], target: [0, 0.85, 0], fov: 35 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  // Explode smoothly during Beat 2, hold exploded through Beat 3, reassemble cleanly in Beat 4
  const explodeOut = smootherstep(2.4, 5.2, t);
  const reassemble = smootherstep(10.8, 13.4, t);
  const exp = explodeOut * (1 - reassemble);

  LAYERS.forEach((L, idx) => {
    const float = Math.sin(t * 1.8 + idx * 0.9) * 0.06 * exp;
    L.group.position.y = lerp(L.y0, L.yExp, exp) + float;
  });

  // Gentle showcase rotation + live mechanical spins
  vacRoot.rotation.y = t * 0.32;
  brush.rotation.x = t * 5.0;
  sweeper.rotation.y = -t * 6.5;
  turbine.rotation.y = t * 9.0;
  guideMat.opacity = exp * 0.35;
});
